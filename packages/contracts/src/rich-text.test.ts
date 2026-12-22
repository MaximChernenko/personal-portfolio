import { describe, expect, it } from "vitest";
import {
  isAllowedLinkHref,
  RICH_TEXT_LIMITS,
  type RichText,
  richTextHasText,
  richTextSchema,
} from "./rich-text.js";

/** A canonical doc: `""` is an empty paragraph, anything else one text node. */
function doc(...paragraphs: string[]): RichText {
  return {
    type: "doc",
    content: paragraphs.map((text) =>
      text === ""
        ? { type: "paragraph" }
        : { type: "paragraph", content: [{ type: "text", text }] },
    ),
  };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe("canonical docs", () => {
  it.each<[string, RichText]>([
    ["the canonical empty body", doc("")],
    ["one paragraph", doc("Hello")],
    ["an empty paragraph between two", doc("One", "", "Two")],
    ["whitespace-only text", doc(" ", "\t", " ", "　")],
    [
      "HTML-like text, kept literally",
      doc("<script>x</script> &amp; javascript:"),
    ],
  ])("accepts %s unchanged", (_name, value) => {
    const result = richTextSchema.safeParse(value);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(value);
  });
});

const text = (value: string) => ({ type: "text", text: value });
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });

/** SP-F4a's negative set, plus the out-of-subset cases of story 1.6. */
const INVALID: Array<[string, unknown, string]> = [
  ["R1: empty doc content", { type: "doc", content: [] }, "content"],
  ["R1: doc without content", { type: "doc" }, "content"],
  [
    "R2: two text nodes without marks",
    { type: "doc", content: [paragraph(text("a"), text("b"))] },
    "content.0.content.1",
  ],
  [
    "R3: content: [] paragraph",
    { type: "doc", content: [paragraph()] },
    "content.0.content",
  ],
  [
    "R4 (N5): empty text node",
    { type: "doc", content: [paragraph(text(""))] },
    "content.0.content.0.text",
  ],
  ["R4 (N6): U+0000", doc("a\u0000b"), "content.0.content.0.text"],
  ["R4 (N7): lone high surrogate", doc("a\ud800"), "content.0.content.0.text"],
  ["R4 (N8): lone low surrogate", doc("\udc00a"), "content.0.content.0.text"],
  [
    "R5 (N1): heading level 1",
    {
      type: "doc",
      content: [{ type: "heading", attrs: { level: 1 }, content: [text("H")] }],
    },
    "content.0.attrs.level",
  ],
  [
    "R5: heading level 4",
    {
      type: "doc",
      content: [{ type: "heading", attrs: { level: 4 }, content: [text("H")] }],
    },
    "content.0.attrs.level",
  ],
  [
    "R5: heading without attrs",
    { type: "doc", content: [{ type: "heading", content: [text("H")] }] },
    "content.0.attrs",
  ],
  [
    "R5 (N2): underline mark",
    {
      type: "doc",
      content: [paragraph({ ...text("b"), marks: [{ type: "underline" }] })],
    },
    "content.0.content.0.marks.0.type",
  ],
  [
    "R5: strike mark",
    {
      type: "doc",
      content: [paragraph({ ...text("b"), marks: [{ type: "strike" }] })],
    },
    "content.0.content.0.marks.0.type",
  ],
  [
    "R5: blockquote node",
    {
      type: "doc",
      content: [{ type: "blockquote", content: [paragraph(text("q"))] }],
    },
    "content.0.type",
  ],
  [
    "R5: attrs on a bold mark",
    {
      type: "doc",
      content: [
        paragraph({ ...text("b"), marks: [{ type: "bold", attrs: {} }] }),
      ],
    },
    "content.0.content.0.marks.0",
  ],
  [
    "R5: orderedList with a start",
    {
      type: "doc",
      content: [
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [paragraph(text("x"))] }],
        },
      ],
    },
    "content.0",
  ],
  [
    "R5: codeBlock with a language",
    {
      type: "doc",
      content: [
        { type: "codeBlock", attrs: { language: "ts" }, content: [text("x")] },
      ],
    },
    "content.0",
  ],
  [
    "R5: a mark inside a code block",
    {
      type: "doc",
      content: [
        {
          type: "codeBlock",
          content: [{ ...text("x"), marks: [{ type: "bold" }] }],
        },
      ],
    },
    "content.0.content.0",
  ],
  [
    "R5: link mark with target and rel",
    {
      type: "doc",
      content: [
        paragraph({
          ...text("x"),
          marks: [
            {
              type: "link",
              attrs: { href: "https://example.com", target: "_blank" },
            },
          ],
        }),
      ],
    },
    "content.0.content.0.marks.0.attrs",
  ],
  [
    "R2: adjacent text nodes with equal marks",
    {
      type: "doc",
      content: [
        paragraph(
          { ...text("a"), marks: [{ type: "bold" }] },
          { ...text("b"), marks: [{ type: "bold" }] },
        ),
      ],
    },
    "content.0.content.1",
  ],
  [
    "R2: two text nodes in a code block",
    {
      type: "doc",
      content: [{ type: "codeBlock", content: [text("a"), text("b")] }],
    },
    "content.0.content",
  ],
  [
    "R3: empty heading content",
    {
      type: "doc",
      content: [{ type: "heading", attrs: { level: 2 }, content: [] }],
    },
    "content.0.content",
  ],
  [
    "R3: empty code block content",
    { type: "doc", content: [{ type: "codeBlock", content: [] }] },
    "content.0.content",
  ],
  [
    "R6: LF in a heading",
    {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [text("a\nb")] },
      ],
    },
    "content.0.content.0.text",
  ],
  [
    "R6: CR in a code block",
    {
      type: "doc",
      content: [{ type: "codeBlock", content: [text("a\r\nb")] }],
    },
    "content.0.content.0.text",
  ],
  [
    "R7: marks out of order",
    {
      type: "doc",
      content: [
        paragraph({
          ...text("x"),
          marks: [{ type: "italic" }, { type: "bold" }],
        }),
      ],
    },
    "content.0.content.0.marks",
  ],
  [
    "R7: a repeated mark",
    {
      type: "doc",
      content: [
        paragraph({
          ...text("x"),
          marks: [{ type: "bold" }, { type: "bold" }],
        }),
      ],
    },
    "content.0.content.0.marks",
  ],
  [
    "R7: inline code with bold",
    {
      type: "doc",
      content: [
        paragraph({
          ...text("x"),
          marks: [{ type: "bold" }, { type: "code" }],
        }),
      ],
    },
    "content.0.content.0.marks",
  ],
  [
    "R8: an empty list",
    { type: "doc", content: [{ type: "bulletList", content: [] }] },
    "content.0.content",
  ],
  [
    "R8: a list item starting with a list",
    {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                {
                  type: "bulletList",
                  content: [
                    { type: "listItem", content: [paragraph(text("x"))] },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    "content.0.content.0.content.0.type",
  ],
  [
    "R8: a heading in a list item",
    {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                paragraph(text("x")),
                { type: "heading", attrs: { level: 2 } },
              ],
            },
          ],
        },
      ],
    },
    "content.0.content.0.content.1.type",
  ],
  [
    "R8: a third list level",
    {
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                paragraph(text("1")),
                {
                  type: "orderedList",
                  content: [
                    {
                      type: "listItem",
                      content: [
                        paragraph(text("2")),
                        {
                          type: "bulletList",
                          content: [
                            {
                              type: "listItem",
                              content: [paragraph(text("3"))],
                            },
                          ],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    "content.0.content.0.content.1.content.0.content.1.type",
  ],
  [
    "R5 (N3): attrs on a paragraph",
    {
      type: "doc",
      content: [{ type: "paragraph", attrs: { textAlign: "left" } }],
    },
    "content.0",
  ],
  [
    "R5 (N4): paragraph in a paragraph",
    { type: "doc", content: [paragraph(paragraph(text("x")))] },
    "content.0.content.0.type",
  ],
  [
    "R5 (N9): text directly in the doc",
    { type: "doc", content: [text("x")] },
    "content.0.type",
  ],
  [
    "R5 (N10): hardBreak node",
    { type: "doc", content: [paragraph({ type: "hardBreak" })] },
    "content.0.content.0.type",
  ],
  ["R5 (N11): unknown key on the doc", { ...doc("x"), version: 1 }, ""],
  ["R5: attrs on the doc", { ...doc("x"), attrs: {} }, ""],
  [
    "R5: empty marks",
    { type: "doc", content: [paragraph({ ...text("x"), marks: [] })] },
    "content.0.content.0.marks",
  ],
  [
    "R5: link mark with a javascript: href",
    {
      type: "doc",
      content: [
        paragraph({
          ...text("x"),
          marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
        }),
      ],
    },
    "content.0.content.0.marks.0.attrs.href",
  ],
  [
    "R5: link node with a javascript: href",
    {
      type: "doc",
      content: [
        paragraph({
          type: "link",
          attrs: { href: "javascript:alert(1)" },
          content: [text("x")],
        }),
      ],
    },
    "content.0.content.0.type",
  ],
  ["R6: LF in text", doc("line one\nline two"), "content.0.content.0.text"],
  ["R6: CRLF in text", doc("windows\r\nline"), "content.0.content.0.text"],
  ["R6: lone CR in text", doc("old\rmac"), "content.0.content.0.text"],
  ["an HTML string", "<p>Hello</p>", ""],
  ["a doc of another type", { type: "html", content: [] }, "type"],
];

describe("out-of-subset and non-canonical docs", () => {
  it.each(INVALID)("rejects %s without changing it", (_name, value, path) => {
    const input = deepFreeze(JSON.parse(JSON.stringify(value)) as unknown);
    const result = richTextSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.data).toBeUndefined();
    expect(input).toEqual(value);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toContain(
      path,
    );
  });
});

describe("limits", () => {
  const { maxBlocks, maxCharacters } = RICH_TEXT_LIMITS;

  it("has the plan's limits", () => {
    expect(RICH_TEXT_LIMITS).toEqual({
      maxBlocks: 200,
      maxCharacters: 20_000,
      maxAltLength: 500,
      maxListDepth: 2,
      maxLinkLength: 2_048,
    });
  });

  it.each<[string, RichText, boolean]>([
    ["200 paragraphs", doc(...Array<string>(maxBlocks).fill("p")), true],
    ["201 paragraphs", doc(...Array<string>(maxBlocks + 1).fill("p")), false],
    [
      "201 empty paragraphs",
      doc(...Array<string>(maxBlocks + 1).fill("")),
      false,
    ],
    ["20,000 characters in one node", doc("a".repeat(maxCharacters)), true],
    [
      "20,001 characters in one node",
      doc("a".repeat(maxCharacters + 1)),
      false,
    ],
    [
      "20,000 characters over 200 nodes",
      doc(...Array<string>(200).fill("a".repeat(100))),
      true,
    ],
    [
      "20,001 characters over 200 nodes",
      doc(...Array<string>(199).fill("a".repeat(100)), "a".repeat(101)),
      false,
    ],
    [
      "20,000 emoji (40,000 UTF-16 units)",
      doc(...Array<string>(100).fill("😀".repeat(200))),
      true,
    ],
    [
      "20,001 emoji",
      doc(...Array<string>(99).fill("😀".repeat(200)), "😀".repeat(201)),
      false,
    ],
    [
      "10,000 letters with a combining mark (20,000 code points)",
      doc(...Array<string>(100).fill("é".repeat(100))),
      true,
    ],
    [
      "a combining mark counted separately over the limit",
      doc(...Array<string>(100).fill("é".repeat(100)), "é"),
      false,
    ],
  ])("%s -> %s", (_name, value, ok) => {
    expect(richTextSchema.safeParse(value).success).toBe(ok);
  });
});

describe("richTextHasText", () => {
  it.each<[string, RichText, boolean]>([
    ["the canonical empty body", doc(""), false],
    ["several empty paragraphs", doc("", "", ""), false],
    ["whitespace-only paragraphs", doc(" ", "\t", "  　"), false],
    [
      "a qualitative outcome",
      doc("Shipped the first accessible release."),
      true,
    ],
    ["text after empty paragraphs", doc("", " ", "ї"), true],
    [
      "invisible characters only",
      doc("\u200b", "\u200d\u2066\u2069", "\u0301"),
      false,
    ],
    ["an emoji ZWJ sequence", doc("👩🏽‍💻"), true],
    ["a letter with a combining mark", doc("e\u0301"), true],
  ])("%s -> %s", (_name, value, hasText) => {
    expect(richTextHasText(value)).toBe(hasText);
  });
});

// ------------------------------------------------- story 8.3 D17 node types

const t = (value: string, ...marks: unknown[]) =>
  marks.length === 0
    ? { type: "text", text: value }
    : { type: "text", text: value, marks };
const p = (...content: unknown[]) =>
  content.length === 0 ? { type: "paragraph" } : { type: "paragraph", content };
const item = (...content: unknown[]) => ({ type: "listItem", content });
const link = (href: string) => ({ type: "link", attrs: { href } });

/** Every node type and mark of D17, in canonical form. */
const FULL = {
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
      t("a link", link("https://example.com/path?q=1#f"), { type: "italic" }),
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
      content: [item(p(t("mailto", link("mailto:me@example.com"))))],
    },
    {
      type: "codeBlock",
      content: [{ type: "text", text: "const a = 1;\n\tb();\n" }],
    },
    { type: "codeBlock" },
    p(),
  ],
} as unknown as RichText;

describe("D17 node types", () => {
  it("accepts every node type and mark unchanged", () => {
    const input = deepFreeze(JSON.parse(JSON.stringify(FULL)) as unknown);
    const result = richTextSchema.safeParse(input);
    expect(result.error?.issues).toBeUndefined();
    expect(result.data).toEqual(FULL);
  });

  it("counts text blocks inside lists and code blocks against the limit", () => {
    const many = (count: number) => ({
      type: "doc",
      content: [
        {
          type: "bulletList",
          content: Array.from({ length: count - 1 }, () => item(p(t("x")))),
        },
        { type: "codeBlock", content: [{ type: "text", text: "y" }] },
      ],
    });
    expect(
      richTextSchema.safeParse(many(RICH_TEXT_LIMITS.maxBlocks)).success,
    ).toBe(true);
    const over = richTextSchema.safeParse(many(RICH_TEXT_LIMITS.maxBlocks + 1));
    expect(over.success).toBe(false);
    expect(over.error?.issues).toContainEqual(
      expect.objectContaining({
        code: "too_big",
        origin: "array",
        path: ["content"],
      }),
    );
  });

  it("counts characters in every text node, code blocks included", () => {
    const half = "a".repeat(RICH_TEXT_LIMITS.maxCharacters / 2);
    const doc2 = (extra: string) => ({
      type: "doc",
      content: [
        { type: "bulletList", content: [item(p(t(half, { type: "bold" })))] },
        { type: "codeBlock", content: [{ type: "text", text: half + extra }] },
      ],
    });
    expect(richTextSchema.safeParse(doc2("")).success).toBe(true);
    expect(richTextSchema.safeParse(doc2("a")).success).toBe(false);
  });

  it.each<[string, unknown, boolean]>([
    [
      "text only in a nested list item",
      {
        type: "doc",
        content: [
          {
            type: "bulletList",
            content: [
              item(p(), { type: "bulletList", content: [item(p(t("x")))] }),
            ],
          },
        ],
      },
      true,
    ],
    [
      "text only in a code block",
      {
        type: "doc",
        content: [
          { type: "codeBlock", content: [{ type: "text", text: "\n x" }] },
        ],
      },
      true,
    ],
    [
      "a whitespace-only code block",
      {
        type: "doc",
        content: [
          { type: "codeBlock", content: [{ type: "text", text: "\n \t\n" }] },
        ],
      },
      false,
    ],
    [
      "an empty heading and an empty list item",
      {
        type: "doc",
        content: [
          { type: "heading", attrs: { level: 2 } },
          { type: "orderedList", content: [item(p())] },
        ],
      },
      false,
    ],
  ])("richTextHasText: %s -> %s", (_name, value, hasText) => {
    expect(richTextHasText(value as RichText)).toBe(hasText);
  });
});

describe("isAllowedLinkHref (R9)", () => {
  it.each([
    "https://example.com",
    "https://example.com/",
    "HTTPS://Example.COM/a?b=c#d",
    "https://sub.example.co.uk:8443/path",
    "https://приклад.укр/шлях",
    "https://[2001:db8::1]/",
    "https://localhost",
    "https://example.com:65535/",
    "mailto:me@example.com",
    "MAILTO:me@example.com?subject=Hi",
  ])("allows %s", (href) => {
    expect(isAllowedLinkHref(href)).toBe(true);
  });

  it.each([
    "",
    "javascript:alert(1)",
    "JavaScript:alert(1)",
    " javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:x",
    "http://example.com",
    "//example.com",
    "/relative",
    "#fragment",
    "example.com",
    "https:example.com",
    "https:/example.com",
    "https://",
    "https:///path",
    "https://user:pass@example.com",
    "https://user@example.com",
    "https://example.com\\@evil.com",
    "https://exa mple.com",
    "https://example.com/a b",
    "https://example.com/\n",
    "https://example.com/‮",
    "https://-example.com",
    "https://example..com",
    "https://example.com:65536/",
    "https://example.com:99999",
    "mailto:",
    "https://example.com/" + "a".repeat(RICH_TEXT_LIMITS.maxLinkLength),
  ])("refuses %j", (href) => {
    expect(isAllowedLinkHref(href)).toBe(false);
  });

  it("refuses non-strings and lone surrogates", () => {
    expect(isAllowedLinkHref(undefined)).toBe(false);
    expect(isAllowedLinkHref(42)).toBe(false);
    expect(isAllowedLinkHref("https://example.com/\ud800")).toBe(false);
  });
});
