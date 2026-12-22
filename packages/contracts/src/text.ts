import { z } from "zod";

/*
 * One text-safety rule and one length measure for every user-controlled string
 * (story 1.6): plain fields, list items and rich-text text nodes. Invalid text
 * is rejected, never repaired, stripped or normalized.
 */

/**
 * Inclusive code-point ranges no stored string may contain: C0 controls except
 * TAB, DEL and the C1 controls, the Line and Paragraph Separators, and the
 * bidi embeddings and overrides, U+FEFF (BOM / ZWNBSP) and the Unicode tag
 * characters. Everything else is allowed, including TAB, LRM, RLM, the
 * isolates U+2066–U+2069, ZWJ, ZWNJ, NBSP, combining marks and noncharacters.
 * This also forbids U+0000, CR and LF (SP-F4a R4, R6) in every string.
 */
export const FORBIDDEN_CODE_POINT_RANGES = [
  [0x0000, 0x0008],
  [0x000a, 0x001f],
  [0x007f, 0x009f],
  [0x2028, 0x2029],
  [0x202a, 0x202e],
  [0xfeff, 0xfeff],
  [0xe0000, 0xe007f],
] as const satisfies ReadonlyArray<readonly [number, number]>;

function isForbiddenCodePoint(codePoint: number): boolean {
  return FORBIDDEN_CODE_POINT_RANGES.some(
    ([first, last]) => codePoint >= first && codePoint <= last,
  );
}

function formatCodePoint(codePoint: number): string {
  return `U+${codePoint.toString(16).toUpperCase().padStart(4, "0")}`;
}

/**
 * The length of a well-formed string in Unicode code points: an astral
 * character such as an emoji counts as 1 and each combining mark counts
 * separately. Throws a `TypeError` on a lone surrogate, so a length is never
 * measured on malformed text.
 */
export function codePointLength(value: string): number {
  if (!value.isWellFormed()) {
    throw new TypeError("Cannot measure text that is not well-formed UTF-16.");
  }
  // In well-formed text every low surrogate closes a pair: count the others.
  let length = 0;
  for (let index = 0; index < value.length; index += 1) {
    const unit = value.charCodeAt(index);
    if (unit < 0xdc00 || unit > 0xdfff) length += 1;
  }
  return length;
}

/**
 * A code point that shows something on its own: not whitespace, not a
 * default-ignorable or format character (ZWSP, ZWJ, ZWNJ, LRM, RLM, isolates,
 * soft hyphen, Hangul fillers, variation selectors), not a combining mark, not
 * a control, not unassigned or a noncharacter (`\p{Cn}`, which shows nothing
 * or a missing-glyph box), and not the blank Braille pattern U+2800.
 * Noncharacters stay storable; they just never count as text.
 */
const VISIBLE_CODE_POINT =
  /[^\p{White_Space}\p{Default_Ignorable_Code_Point}\p{M}\p{Cc}\p{Cf}\p{Cn}\u2800]/u;

/**
 * `true` when the string has at least one visible character. Invisible
 * characters, joiners, marks and whitespace stay allowed inside meaningful
 * text; they just never count as text on their own.
 */
export function hasVisibleText(value: string): boolean {
  return VISIBLE_CODE_POINT.test(value);
}

/**
 * A safe user-controlled string of `min` to `max` code points. `min` is at
 * least 1: empty strings are never stored, writers omit absent values.
 */
export function safeTextSchema(
  min: number,
  max: number,
  options: {
    /** LF (U+000A) is allowed: only inside a rich-text code block (R6). */
    readonly allowLineFeed?: boolean;
  } = {},
) {
  if (
    !Number.isInteger(min) ||
    min < 1 ||
    !Number.isInteger(max) ||
    max < min
  ) {
    throw new RangeError(`Invalid safe-text bounds ${min}..${max}.`);
  }
  return z.string().superRefine((value, ctx) => {
    if (!value.isWellFormed()) {
      ctx.addIssue({
        code: "custom",
        message: "Text must be well-formed UTF-16 (no lone surrogates).",
      });
      return;
    }
    for (const character of value) {
      const codePoint = character.codePointAt(0) ?? 0;
      if (
        isForbiddenCodePoint(codePoint) &&
        !(options.allowLineFeed === true && codePoint === 0x0a)
      ) {
        ctx.addIssue({
          code: "custom",
          message: `Text contains the disallowed character ${formatCodePoint(codePoint)}.`,
        });
        return;
      }
    }
    const length = codePointLength(value);
    if (length < min) {
      ctx.addIssue({
        code: "too_small",
        origin: "string",
        minimum: min,
        inclusive: true,
        input: value,
        message: `Text must be at least ${min} character${min === 1 ? "" : "s"}.`,
      });
    } else if (length > max) {
      ctx.addIssue({
        code: "too_big",
        origin: "string",
        maximum: max,
        inclusive: true,
        input: value,
        message: `Text must be at most ${max} characters.`,
      });
    }
  });
}

/** Safe text with visible content and no leading or trailing whitespace. */
export function trimmedText(max: number, what: string) {
  return safeTextSchema(1, max)
    .refine(hasVisibleText, `${what} has visible text.`)
    .refine(
      (value) => !/^\s|\s$/u.test(value),
      `${what} has no leading or trailing whitespace.`,
    );
}
