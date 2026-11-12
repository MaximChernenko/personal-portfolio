import { describe, expect, it } from "vitest";
import {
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
    "R2: two text nodes",
    { type: "doc", content: [paragraph(text("a"), text("b"))] },
    "content.0.content",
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
    "R5 (N1): heading node",
    {
      type: "doc",
      content: [{ type: "heading", attrs: { level: 2 }, content: [text("H")] }],
    },
    "content.0.type",
  ],
  [
    "R5 (N2): bold mark",
    {
      type: "doc",
      content: [paragraph({ ...text("b"), marks: [{ type: "bold" }] })],
    },
    "content.0.content.0",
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
    "content.0.content.0",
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
    "content.0.content.0",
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
  const { maxParagraphs, maxCharacters } = RICH_TEXT_LIMITS;

  it("has the plan's limits", () => {
    expect(RICH_TEXT_LIMITS).toEqual({
      maxParagraphs: 200,
      maxCharacters: 20_000,
    });
  });

  it.each<[string, RichText, boolean]>([
    ["200 paragraphs", doc(...Array<string>(maxParagraphs).fill("p")), true],
    [
      "201 paragraphs",
      doc(...Array<string>(maxParagraphs + 1).fill("p")),
      false,
    ],
    [
      "201 empty paragraphs",
      doc(...Array<string>(maxParagraphs + 1).fill("")),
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
