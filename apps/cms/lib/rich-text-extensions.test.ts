import {
  RICH_TEXT_MARK_ORDER,
  richTextSchema,
  type RichText,
} from "@portfolio/contracts";
import { getSchema } from "@tiptap/core";
import { history, redo, undo } from "@tiptap/pm/history";
import { Node as PmNode } from "@tiptap/pm/model";
import { describe, expect, it } from "vitest";
import {
  AllSelection,
  EditorState,
  NodeSelection,
  TextSelection,
} from "@tiptap/pm/state";
import {
  checkImageAttrs,
  codeBlockFromLines,
  insertImage,
  listDepth,
  richTextExtensions,
  sanitizePastedHtml,
  setImage,
  storedRichText,
  strayLineBreaks,
  stripForbidden,
  widthFromPixels,
} from "./rich-text-extensions";

const schema = getSchema(richTextExtensions());

/** Load a stored doc into the editor's schema and read it back. */
const roundTrip = (doc: unknown) => {
  const node = PmNode.fromJSON(schema, doc);
  node.check();
  return storedRichText(node.toJSON());
};

const t = (text: string, ...marks: unknown[]) =>
  marks.length === 0 ? { type: "text", text } : { type: "text", text, marks };
const p = (...content: unknown[]) =>
  content.length === 0 ? { type: "paragraph" } : { type: "paragraph", content };
const item = (...content: unknown[]) => ({ type: "listItem", content });
const link = (href: string) => ({ type: "link", attrs: { href } });

const ATTRS = {
  assetId: "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00",
  alt: "A synthetic diagram",
  decorative: false,
  illustrative: true,
};
const image = (attrs: object = {}) => ({
  type: "image",
  attrs: { ...ATTRS, ...attrs },
});

const DOCS: Record<string, unknown> = {
  "images between, before and after text, each with its own settings": {
    type: "doc",
    content: [
      image({ alt: "" }),
      p(t("Between")),
      image(),
      image({ alt: "", decorative: true, illustrative: false }),
      image({ width: 45 }),
      image({ align: "right" }),
      image({ width: 10, align: "center" }),
    ],
  },
  "the canonical empty body": { type: "doc", content: [p()] },
  "empty paragraphs around text, non-BMP and RTL": {
    type: "doc",
    content: [p(), p(t("First 😀")), p(), p(), p(t("مرحبا ⁧x⁩")), p()],
  },
  "every D17 node and mark": {
    type: "doc",
    content: [
      { type: "heading", attrs: { level: 2 }, content: [t("Context")] },
      {
        type: "heading",
        attrs: { level: 3 },
        content: [t("Bold "), t("part", { type: "bold" })],
      },
      { type: "heading", attrs: { level: 3 } },
      p(
        t("Plain, "),
        t("bold", { type: "bold" }),
        t(", "),
        t("both", { type: "bold" }, { type: "italic" }),
        t(", "),
        t(
          "all",
          link("https://example.com/a?b#c"),
          { type: "bold" },
          { type: "italic" },
        ),
        t(" and "),
        t("code()", { type: "code" }),
      ),
      {
        type: "bulletList",
        content: [
          item(p(t("One"))),
          item(
            p(),
            p(t("Second paragraph")),
            {
              type: "orderedList",
              content: [item(p(t("Nested")), p(t("More"))), item(p())],
            },
            p(t("After the nested list")),
          ),
        ],
      },
      {
        type: "orderedList",
        content: [item(p(t("mail", link("mailto:me@example.com"))))],
      },
      { type: "codeBlock", content: [t("const a = 1;\n\tb();\n")] },
      { type: "codeBlock" },
      p(),
    ],
  },
  "whitespace-only and invisible text": {
    type: "doc",
    content: [p(t(" ")), p(t("\t")), p(t("​‍")), p(t("é"))],
  },
};

describe("the editor schema is the stored canonical form (D13, D17)", () => {
  it.each(Object.entries(DOCS))("round-trips %s exactly", (_name, doc) => {
    expect(richTextSchema.safeParse(doc).success).toBe(true);
    expect(roundTrip(doc)).toEqual(doc);
  });

  it("ranks marks in the contract's order", () => {
    expect(Object.keys(schema.marks)).toEqual([...RICH_TEXT_MARK_ORDER]);
  });

  it("has exactly the contract's nodes, with no hard break", () => {
    expect(Object.keys(schema.nodes).sort()).toEqual(
      [
        "bulletList",
        "codeBlock",
        "doc",
        "heading",
        "image",
        "listItem",
        "orderedList",
        "paragraph",
        "text",
      ].sort(),
    );
  });

  it("gives code blocks no marks and no attrs, links only an href", () => {
    expect(schema.nodes.codeBlock!.spec.marks).toBe("");
    expect(Object.keys(schema.nodes.codeBlock!.spec.attrs ?? {})).toEqual([]);
    expect(Object.keys(schema.nodes.orderedList!.spec.attrs ?? {})).toEqual([]);
    expect(Object.keys(schema.marks.link!.spec.attrs ?? {})).toEqual(["href"]);
    expect(Object.keys(schema.nodes.heading!.spec.attrs ?? {})).toEqual([
      "level",
    ]);
  });

  it("accepts exactly the mark sets the contract accepts", () => {
    const types = [...RICH_TEXT_MARK_ORDER];
    for (let mask = 1; mask < 1 << types.length; mask += 1) {
      const marks = types
        .filter((_type, index) => mask & (1 << index))
        .map((type) =>
          type === "link" ? link("https://example.com") : { type },
        );
      const doc = { type: "doc", content: [p(t("x", ...marks))] };
      let editorAccepts = true;
      try {
        roundTrip(doc);
      } catch {
        editorAccepts = false;
      }
      expect([marks, richTextSchema.safeParse(doc).success]).toEqual([
        marks,
        editorAccepts,
      ]);
    }
  });

  it("merges adjacent text with equal marks, which the contract also forbids", () => {
    const split = {
      type: "doc",
      content: [p(t("a", { type: "bold" }), t("b", { type: "bold" }))],
    };
    expect(richTextSchema.safeParse(split).success).toBe(false);
    expect(roundTrip(split)).toEqual({
      type: "doc",
      content: [p(t("ab", { type: "bold" }))],
    });
  });

  it("refuses a heading in a list item, as the contract does", () => {
    const doc = {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [item(p(t("x")), { type: "heading", attrs: { level: 2 } })],
        },
      ],
    };
    expect(richTextSchema.safeParse(doc).success).toBe(false);
    expect(() => roundTrip(doc)).toThrow();
  });
});

describe("listDepth", () => {
  it("counts nested lists", () => {
    const two = PmNode.fromJSON(
      schema,
      DOCS["every D17 node and mark"] as RichText,
    );
    expect(listDepth(two)).toBe(2);
    const three = PmNode.fromJSON(schema, {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            item(p(t("1")), {
              type: "bulletList",
              content: [
                item(p(t("2")), {
                  type: "bulletList",
                  content: [item(p(t("3")))],
                }),
              ],
            }),
          ],
        },
      ],
    });
    expect(listDepth(three)).toBe(3);
    expect(
      listDepth(PmNode.fromJSON(schema, DOCS["the canonical empty body"])),
    ).toBe(0);
  });
});

describe("stripForbidden (paste and drop only)", () => {
  it.each<[string, string, boolean, string]>([
    ["keeps ordinary text", "Hello, світ 😀", false, "Hello, світ 😀"],
    ["keeps TAB", "a\tb", false, "a\tb"],
    ["drops LF and CR outside code", "a\r\nb\nc", false, "abc"],
    [
      "keeps LF in code, CR LF and lone CR become LF",
      "a\r\nb\rc\nd",
      true,
      "a\nb\nc\nd",
    ],
    [
      "drops controls, BOM, bidi overrides, separators",
      "a\u0000\u0007﻿‮ b",
      false,
      "ab",
    ],
    ["drops tag characters", "a\u{e0041}b", false, "ab"],
    ["drops lone surrogates", "a\ud800b", false, "ab"],
    ["keeps isolates, ZWJ and RLM", "⁧x⁩‍‏", false, "⁧x⁩‍‏"],
  ])("%s", (_name, input, inCode, output) => {
    expect(stripForbidden(input, inCode)).toBe(output);
  });
});

describe("sanitizePastedHtml", () => {
  it.each<[string, string, string]>([
    [
      "keeps text structure and links",
      '<h2>T</h2><p>a <b>b</b> <a href="https://x.example/">l</a></p><ul><li>i</li></ul>',
      '<h2>T</h2><p>a <b>b</b> <a href="https://x.example/">l</a></p><ul><li>i</li></ul>',
    ],
    [
      "drops scripts and styles with their content",
      "<p>a</p><script>alert(1)</script><style>p{color:red}</style><p>b</p>",
      "<p>a</p><p>b</p>",
    ],
    ["drops an unclosed script tag", "<p>a</p><script src=x>", "<p>a</p>"],
    [
      "drops images and media",
      '<p>a<img src="x" onerror="alert(1)"><video src=v></video></p>',
      "<p>a</p>",
    ],
    [
      "drops handlers and inline styles, quoted or not",
      `<p style="color:red" onclick='x()' onmouseover=y()>t</p>`,
      "<p   >t</p>",
    ],
    [
      "drops a handler after a slash",
      '<a/onclick="x()" href="https://x.example/">t</a>',
      '<a/ href="https://x.example/">t</a>',
    ],
    [
      "drops Word's head and conditional styles",
      "<html><head><style>.x{}</style><meta charset=utf-8></head><body><p class=MsoNormal>w</p></body></html>",
      "<html><body><p class=MsoNormal>w</p></body></html>",
    ],
  ])("%s", (_name, input, output) => {
    expect(sanitizePastedHtml(input)).toBe(output);
  });

  it("never reassembles a split tag into a script", () => {
    const out = sanitizePastedHtml("<scr<script>ipt>alert(1)</script>");
    expect(out).not.toMatch(/<script/i);
    expect(
      sanitizePastedHtml("<<script>script>alert(1)<</script>/script>"),
    ).not.toMatch(/<script/i);
  });
});

describe("strayLineBreaks (R6 outside code blocks)", () => {
  it("finds CR and LF in paragraph text, never in a code block", () => {
    const doc = schema.nodeFromJSON({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "a\nb\r\nc" }] },
        { type: "codeBlock", content: [{ type: "text", text: "x\ny" }] },
      ],
    });
    // Positions: the paragraph opens at 0, its text starts at 1.
    expect(strayLineBreaks(doc)).toEqual([
      { from: 2, to: 3 },
      { from: 4, to: 6 },
    ]);
  });
});

describe("codeBlockFromLines", () => {
  const stateOf = (content: unknown[], from: number, to: number) => {
    const doc = PmNode.fromJSON(schema, { type: "doc", content });
    return EditorState.create({
      doc,
      selection: TextSelection.create(doc, from, to),
    });
  };
  const p = (text?: string) =>
    text === undefined
      ? { type: "paragraph" }
      : { type: "paragraph", content: [{ type: "text", text }] };

  it("joins selected paragraphs into one code block's lines, blank lines kept", () => {
    const content = [p("function a() {"), p("  return 1;"), p(), p("}")];
    const doc = PmNode.fromJSON(schema, { type: "doc", content });
    const lines = codeBlockFromLines(stateOf(content, 1, doc.content.size - 1));
    expect(lines).toEqual({
      from: 0,
      to: doc.content.size,
      text: "function a() {\n  return 1;\n\n}",
    });
  });

  it("treats select-all the same way", () => {
    const content = [p("a"), p("b")];
    const doc = PmNode.fromJSON(schema, { type: "doc", content });
    const state = EditorState.create({ doc, selection: new AllSelection(doc) });
    expect(codeBlockFromLines(state)).toEqual({
      from: 0,
      to: doc.content.size,
      text: "a\nb",
    });
  });

  it("leaves a single block and lists to the default command", () => {
    expect(codeBlockFromLines(stateOf([p("one")], 1, 2))).toBeNull();
    const list = {
      type: "bulletList",
      content: [{ type: "listItem", content: [p("item")] }],
    };
    expect(codeBlockFromLines(stateOf([p("a"), list], 1, 8))).toBeNull();
  });
});

describe("images (story 15.1)", () => {
  const state = (...content: unknown[]) =>
    EditorState.create({
      doc: PmNode.fromJSON(schema, { type: "doc", content }),
    });
  /** The caret at `pos`. */
  const caret = (from: EditorState, pos: number) =>
    from.apply(from.tr.setSelection(TextSelection.create(from.doc, pos)));
  const insertInto = (from: EditorState) => {
    const next = from.apply(insertImage(from, ATTRS));
    next.doc.check();
    const json = storedRichText(next.doc.toJSON());
    // What it reports is always storable.
    expect(richTextSchema.safeParse(json).success).toBe(true);
    // The caret waits in text, so typing never replaces the image.
    expect(next.selection).toBeInstanceOf(TextSelection);
    expect(next.selection.empty).toBe(true);
    return { json, next };
  };

  it("goes below the caret's paragraph, which stays whole", () => {
    const from = caret(state(p(t("First")), p(t("Second"))), 3);
    const { json, next } = insertInto(from);
    expect(json.content).toEqual([p(t("First")), image(), p(t("Second"))]);
    expect(next.selection.$from.parent.textContent).toBe("Second");
  });

  it("takes an empty paragraph's place, and leaves text to go on in", () => {
    const { json } = insertInto(state(p()));
    expect(json.content).toEqual([image(), p()]);
    const last = insertInto(caret(state(p(t("Only"))), 2));
    expect(last.json.content).toEqual([p(t("Only")), image(), p()]);
  });

  it("goes below a whole list, never into it", () => {
    const list = {
      type: "bulletList",
      content: [item(p(t("One"))), item(p(t("Two")))],
    };
    const { json } = insertInto(caret(state(list, p(t("After"))), 4));
    expect(json.content).toEqual([list, image(), p(t("After"))]);
  });

  it("goes below a selected image, and below everything selected", () => {
    const start = state(image({ alt: "Old" }), p(t("After")));
    const selected = start.apply(
      start.tr.setSelection(NodeSelection.create(start.doc, 0)),
    );
    expect(insertInto(selected).json.content).toEqual([
      image({ alt: "Old" }),
      image(),
      p(t("After")),
    ]);
    const text = state(p(t("a")), p(t("b")));
    const all = text.apply(text.tr.setSelection(new AllSelection(text.doc)));
    expect(insertInto(all).json.content).toEqual([
      p(t("a")),
      p(t("b")),
      image(),
      p(),
    ]);
  });

  it("is refused in a list by the editor's schema too", () => {
    expect(() =>
      roundTrip({
        type: "doc",
        content: [{ type: "bulletList", content: [item(p(t("a")), image())] }],
      }),
    ).toThrow();
  });

  it("checks one placement's settings by the contract", () => {
    expect(checkImageAttrs(ATTRS)).toBeNull();
    expect(checkImageAttrs({ ...ATTRS, alt: "" })).toBeNull();
    expect(checkImageAttrs({ ...ATTRS, decorative: true })).toMatch(/R10/);
    expect(checkImageAttrs({ ...ATTRS, alt: "a\u0000" })).toMatch(/U\+0000/);
    expect(checkImageAttrs({ ...ATTRS, assetId: "/a.png" })).not.toBeNull();
  });

  it("changes one placement's settings as an undo step of its own", () => {
    const start = EditorState.create({
      doc: PmNode.fromJSON(schema, {
        type: "doc",
        content: [p(t("a")), image(), image()],
      }),
      plugins: [history()],
    });
    const stored = (from: EditorState) =>
      storedRichText(from.doc.toJSON()).content;
    // Typed just before, and two changes in a row: three steps.
    let now = start.apply(start.tr.insertText("b", 2));
    now = now.apply(setImage(now, 4, { ...ATTRS, width: 50 }));
    expect(now.selection).toBeInstanceOf(NodeSelection);
    expect(now.selection.from).toBe(4);
    now = now.apply(setImage(now, 4, { ...ATTRS, width: 50, align: "right" }));
    expect(stored(now)).toEqual([
      p(t("ab")),
      image({ width: 50, align: "right" }),
      image(),
    ]);
    const back = (from: EditorState) => {
      let next = from;
      undo(from, (tr) => (next = from.apply(tr)));
      return next;
    };
    now = back(now);
    expect(stored(now)[1]).toEqual(image({ width: 50 }));
    now = back(now);
    expect(stored(now)).toEqual([p(t("ab")), image(), image()]);
    redo(now, (tr) => (now = now.apply(tr)));
    expect(stored(now)[1]).toEqual(image({ width: 50 }));
  });

  it("stores a dragged width as the nearest step, and full size as the default", () => {
    // [pixels, column, natural width]
    expect(widthFromPixels(350, 700, 2400)).toBe(50);
    expect(widthFromPixels(361, 700, 2400)).toBe(50);
    expect(widthFromPixels(370, 700, 2400)).toBe(55);
    // Never under the least, whatever the drag.
    expect(widthFromPixels(3, 700, 2400)).toBe(10);
    expect(widthFromPixels(-200, 700, 2400)).toBe(10);
    // The whole column, or the image's own size.
    expect(widthFromPixels(700, 700, 2400)).toBeUndefined();
    expect(widthFromPixels(690, 700, 2400)).toBeUndefined();
    expect(widthFromPixels(900, 700, 2400)).toBeUndefined();
    expect(widthFromPixels(300, 700, 300)).toBeUndefined();
    expect(widthFromPixels(280, 700, 300)).toBe(40);
    // 45% would be 315 pixels, more than the image has: nothing to store.
    expect(widthFromPixels(299, 700, 300)).toBeUndefined();
  });

  it("copies the width and side with the image", () => {
    const attrsOf = (attrs: object) => {
      const [, markup] = schema.nodes.image!.spec.toDOM!(
        schema.nodes.image!.create({ ...ATTRS, ...attrs }),
      ) as unknown as [string, Record<string, string>];
      return markup;
    };
    expect(attrsOf({ width: 45, align: "center" })).toMatchObject({
      "data-width": "45",
      "data-align": "center",
    });
    expect(Object.keys(attrsOf({}))).not.toContain("data-width");
    expect(Object.keys(attrsOf({}))).not.toContain("data-align");
  });

  it("a pasted picture is dropped, the editor's own markup is not an address", () => {
    expect(
      sanitizePastedHtml('<p>a</p><img src="https://example.org/x.png">'),
    ).toBe("<p>a</p>");
    const node = schema.nodes.image!.create(ATTRS);
    const markup = JSON.stringify(schema.nodes.image!.spec.toDOM!(node));
    expect(markup).toContain(ATTRS.assetId);
    expect(markup).not.toMatch(/src|https?:|\/api\//);
  });
});
