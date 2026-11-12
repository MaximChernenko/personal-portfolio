import { describe, expect, it } from "vitest";
import { projectSaveSchema } from "./project.js";
import {
  FORBIDDEN_CODE_POINT_RANGES,
  codePointLength,
  hasVisibleText,
  safeTextSchema,
} from "./text.js";

/** Each kind of user-controlled string, placed in a save-tier Project. */
const STRING_KINDS: Array<
  [kind: string, wrap: (text: string) => unknown, path: string]
> = [
  [
    "title",
    (text) => ({ body: { title: { en: text } }, governance: {} }),
    "body.title.en",
  ],
  [
    "technologies item",
    (text) => ({
      body: { technologies: ["TypeScript", text] },
      governance: {},
    }),
    "body.technologies.1",
  ],
  [
    "rich-text text node",
    (text) => ({
      body: {
        summary: {
          en: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text }] }],
          },
        },
      },
      governance: {},
    }),
    "body.summary.en.content.0.content.0.text",
  ],
];

function cp(codePoint: number): string {
  return String.fromCodePoint(codePoint);
}

const REJECTED: Array<[string, string]> = [
  ["U+0000", cp(0x0000)],
  ["BEL U+0007", cp(0x0007)],
  ["LF U+000A", "\n"],
  ["CR U+000D", "\r"],
  ["ESC U+001B", cp(0x001b)],
  ["U+001F", cp(0x001f)],
  ["DEL U+007F", cp(0x007f)],
  ["U+0080", cp(0x0080)],
  ["NEL U+0085", cp(0x0085)],
  ["U+009F", cp(0x009f)],
  ["U+2028", cp(0x2028)],
  ["U+2029", cp(0x2029)],
  ["U+202A", cp(0x202a)],
  ["RLO U+202E", cp(0x202e)],
  ["BOM U+FEFF", cp(0xfeff)],
  ["LANGUAGE TAG U+E0001", cp(0xe0001)],
  ["TAG SPACE U+E0020", cp(0xe0020)],
  ["TAG LATIN SMALL LETTER N U+E006E", cp(0xe006e)],
  ["CANCEL TAG U+E007F", cp(0xe007f)],
  ["lone high surrogate", "\ud800"],
  ["lone low surrogate", "\udc00"],
];

const ALLOWED: Array<[string, string]> = [
  ["TAB U+0009", "\t"],
  ["U+0020 after the C0 range", " "],
  ["U+007E before DEL", "~"],
  ["NBSP U+00A0 after the C1 range", cp(0x00a0)],
  ["U+2027 before the separators", cp(0x2027)],
  ["U+202F after the overrides", cp(0x202f)],
  ["LRI U+2066", cp(0x2066)],
  ["RLI U+2067", cp(0x2067)],
  ["FSI U+2068", cp(0x2068)],
  ["PDI U+2069", cp(0x2069)],
  ["LRM U+200E", cp(0x200e)],
  ["RLM U+200F", cp(0x200f)],
  ["ZWJ U+200D", cp(0x200d)],
  ["ZWNJ U+200C", cp(0x200c)],
  ["combining marks", "ẹ́"],
  ["Ukrainian", "Ґанок, «їжак» №5 — 100 ₴, Мʼята"],
  ["NFD Ukrainian й", "й"],
  ["emoji with ZWJ and skin tone", "👩🏽‍💻"],
  ["flag of Ukraine (regional indicators)", "🇺🇦"],
  ["keycap with variation selector", "1\ufe0f\u20e3"],
  ["noncharacter U+FFFE", cp(0xfffe)],
  ["noncharacter U+FDD0", cp(0xfdd0)],
  ["U+FEFE before the BOM", cp(0xfefe)],
  ["U+E0080 after the tags", cp(0xe0080)],
];

describe.each(STRING_KINDS)("text safety in a %s", (_kind, wrap, path) => {
  it.each(REJECTED)("rejects %s", (_name, character) => {
    const result = projectSaveSchema.safeParse(wrap(`a${character}b`));
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path.join("."))).toEqual([
      path,
    ]);
  });

  it.each(ALLOWED)("keeps %s unchanged", (_name, character) => {
    const input = wrap(`a${character}b`);
    const result = projectSaveSchema.safeParse(input);
    expect(result.success).toBe(true);
    expect(result.data).toEqual(input);
  });
});

describe("FORBIDDEN_CODE_POINT_RANGES", () => {
  const schema = safeTextSchema(1, 10);
  const forbidden = (codePoint: number) =>
    FORBIDDEN_CODE_POINT_RANGES.some(
      ([first, last]) => codePoint >= first && codePoint <= last,
    );

  it("lists the ranges of the plan, in order and without overlap", () => {
    expect(FORBIDDEN_CODE_POINT_RANGES).toEqual([
      [0x0000, 0x0008],
      [0x000a, 0x001f],
      [0x007f, 0x009f],
      [0x2028, 0x2029],
      [0x202a, 0x202e],
      [0xfeff, 0xfeff],
      [0xe0000, 0xe007f],
    ]);
  });

  const hex = (codePoint: number) =>
    codePoint.toString(16).toUpperCase().padStart(4, "0");

  it.each(
    FORBIDDEN_CODE_POINT_RANGES.map(
      ([first, last]) => [hex(first), hex(last), first, last] as const,
    ),
  )(
    "rejects every code point of U+%s..U+%s and allows its outside neighbours",
    (_firstHex, _lastHex, first, last) => {
      for (let codePoint = first; codePoint <= last; codePoint += 1) {
        expect(schema.safeParse(cp(codePoint)).success).toBe(false);
      }
      for (const neighbour of [first - 1, last + 1]) {
        if (neighbour < 0 || forbidden(neighbour)) continue;
        expect(schema.safeParse(cp(neighbour)).success).toBe(true);
      }
    },
  );
});

describe("codePointLength", () => {
  it.each<[string, string, number]>([
    ["ASCII", "abc", 3],
    ["an astral emoji", "😀", 1],
    ["a combining mark", "é", 2],
    ["Ukrainian", "їжак", 4],
    ["the empty string", "", 0],
  ])("counts %s", (_name, value, length) => {
    expect(codePointLength(value)).toBe(length);
  });

  it.each(["\ud800", "a\udc00"])("refuses malformed text %j", (value) => {
    expect(() => codePointLength(value)).toThrow(TypeError);
  });
});

describe("safeTextSchema length", () => {
  const schema = safeTextSchema(1, 3);

  it.each<[string, string, boolean]>([
    ["empty", "", false],
    ["3 ASCII", "abc", true],
    ["4 ASCII", "abcd", false],
    ["3 emoji (6 UTF-16 units)", "😀😀😀", true],
    ["4 emoji", "😀😀😀😀", false],
    ["2 letters with a combining mark", "aé", true],
    ["3 letters with a combining mark", "abé", false],
  ])("%s -> %s", (_name, value, ok) => {
    expect(schema.safeParse(value).success).toBe(ok);
  });

  it("reports a malformed string once, without measuring it", () => {
    const result = schema.safeParse("\ud800\ud800\ud800\ud800");
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0]?.code).toBe("custom");
  });

  it.each<[number, number]>([
    [0, 5],
    [2, 1],
    [1.5, 5],
  ])("refuses bounds %s..%s", (min, max) => {
    expect(() => safeTextSchema(min, max)).toThrow(RangeError);
  });
});

describe("hasVisibleText", () => {
  it.each([
    "",
    " ",
    "\t",
    " ",
    "　",
    "  \t ",
    "​",
    "‌‍",
    "‎‏",
    "⁦⁧⁨⁩",
    "­",
    "⁠",
    "́̈",
    "ᅟᅠㅤﾠ",
    "️",
    "⠀",
    " ​ ́ ",
    "￿",
    "﷐",
    "\u{1fffe}",
    "͸",
  ])("is false for %j", (value) => {
    expect(hasVisibleText(value)).toBe(false);
  });

  it.each([
    "a",
    " a ",
    "ї",
    "Мʼята",
    "-",
    "😀",
    "👩🏽‍💻",
    "🇺🇦",
    "1️⃣",
    "é",
    "́e",
    "⁦abc⁩",
    "‏א",
  ])("is true for %j", (value) => {
    expect(hasVisibleText(value)).toBe(true);
  });
});

describe("Unicode tag characters (Owner decision, 2026-11-12)", () => {
  it("rejects emoji tag sequences such as the Scotland flag", () => {
    // U+1F3F4 followed by tag characters: an accepted consequence of
    // rejecting U+E0000–U+E007F in every string.
    const scotland =
      "\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}";
    expect(safeTextSchema(1, 10).safeParse(scotland).success).toBe(false);
  });
});
