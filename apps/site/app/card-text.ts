// The words of a link preview card, in characters it can draw (story 18.1,
// D6, G1). Apart from the renderer (./og-card), so a page's metadata
// describes the card that is really drawn.
import { hasVisibleText } from "@portfolio/contracts";

/** The words of a page's card. */
export interface CardText {
  /** The line above the title; absent when the title is the section. */
  readonly section?: string;
  readonly title: string;
  /** The Owner's name; absent on the Homepage's card, whose title it is. */
  readonly name?: string;
  readonly professionalTitle: string;
}

/**
 * The characters both of the card's faces have a glyph for, as inclusive
 * ranges; og-card.test.ts compares them with the font files. The renderer
 * would ask a third party for any other.
 */
const DRAWABLE_RANGES = [
  [0x0020, 0x007e],
  [0x00a0, 0x017f],
  [0x02bb, 0x02bc],
  [0x02c6, 0x02c6],
  [0x02da, 0x02da],
  [0x02dc, 0x02dc],
  [0x0301, 0x0301],
  [0x0304, 0x0304],
  [0x0308, 0x0308],
  [0x0329, 0x0329],
  [0x0400, 0x045f],
  [0x0490, 0x0491],
  [0x04b0, 0x04b1],
  [0x2007, 0x2008],
  [0x200b, 0x200f],
  [0x2012, 0x2016],
  [0x2018, 0x201a],
  [0x201c, 0x201e],
  [0x2020, 0x2022],
  [0x2026, 0x2026],
  [0x2030, 0x2030],
  [0x2039, 0x203a],
  [0x203f, 0x203f],
  [0x2044, 0x2044],
  [0x204a, 0x204a],
  [0x20ac, 0x20ac],
  [0x20b4, 0x20b4],
  [0x2116, 0x2116],
  [0x2122, 0x2122],
  [0x2191, 0x2191],
  [0x2193, 0x2193],
  [0x2212, 0x2212],
  [0x2215, 0x2215],
] as const;

/** Every character a card can draw. */
export function drawableCharacters(): string[] {
  return DRAWABLE_RANGES.flatMap(([first, last]) =>
    Array.from({ length: last - first + 1 }, (_, index) =>
      String.fromCodePoint(first + index),
    ),
  );
}

const DRAWABLE: ReadonlySet<string> = new Set(drawableCharacters());

/** Every word of `card`, in reading order. */
export function cardWords(card: CardText): string {
  return [card.section, card.title, card.name, card.professionalTitle]
    .filter((text) => text !== undefined)
    .join(" — ");
}

/** Common signs the faces lack, as the nearest ones they have. */
const REPLACEMENTS: ReadonlyMap<string, string> = new Map(
  (
    [
      ["→⇒⟶➔➜➡", "›"],
      ["←⇐⟵⬅", "‹"],
      ["↔⇔⟷", "–"],
      ["\u2010\u2011", "-"],
      ["≤", "<="],
      ["≥", ">="],
      ["≠", "!="],
      ["≈", "~"],
      ["′", "'"],
      ["″", '"'],
      ["⋅∙", "·"],
    ] as const
  ).flatMap(([signs, sign]) => [...signs].map((from) => [from, sign] as const)),
);

/** Emoji and the joiners, selectors and tones they are composed with. */
const EMOJI =
  /[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200d\u20e3\ufe0e\ufe0f]/u;

/**
 * `text` in characters a card can draw, or `undefined` when a character that
 * may carry meaning, such as a CJK one, has none, or nothing is left. Letters
 * are composed ("й", not "и" and a breve), common signs replaced, and emoji
 * dropped with the space or separator they leave behind.
 */
export function drawableText(text: string): string | undefined {
  let out = "";
  let dropped = false;
  for (const character of text.normalize("NFC").replace(/\s+/gu, " ")) {
    const drawn = REPLACEMENTS.get(character) ?? character;
    if (character !== "\u200d" && [...drawn].every((c) => DRAWABLE.has(c))) {
      out += drawn;
    } else if (EMOJI.test(character)) {
      dropped = true;
    } else {
      return undefined;
    }
  }
  if (dropped) {
    out = out
      .replace(/ +/g, " ")
      .replace(/ (?=[,.;:!?)](?: |$))/g, "")
      .trim()
      .replace(/^[–—:|·-] | [–—|·-]$|:$/g, "");
  }
  return hasVisibleText(out) ? out.trim() : undefined;
}

/** `card` as it can be drawn, or `undefined` for the fixed card. */
export function drawableCard(card: CardText): CardText | undefined {
  const words = Object.entries(card).map(
    ([key, text]) => [key, drawableText(text)] as const,
  );
  return words.every(([, text]) => text !== undefined)
    ? (Object.fromEntries(words) as unknown as CardText)
    : undefined;
}
