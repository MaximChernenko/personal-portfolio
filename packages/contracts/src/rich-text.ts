import { z } from "zod";
import { codePointLength, hasVisibleText, safeTextSchema } from "./text.js";

/*
 * The MVP rich-text subset (AD-18): a ProseMirror-like `doc` of `paragraph`
 * and `text` nodes only, in the canonical form accepted by SP-F4a (R1–R6):
 *
 * - R1 a doc has at least one paragraph;
 * - R2 a paragraph has at most one text node;
 * - R3 an empty paragraph is `{ "type": "paragraph" }`, with no `content`;
 * - R4 text is non-empty, has no U+0000 and is well-formed UTF-16;
 * - R5 strict objects: no `attrs`, `marks` or unknown keys or nodes;
 * - R6 no CR or LF in text.
 *
 * R4 and R6 are part of the shared text-safety rule in `text.ts`. Invalid input
 * is rejected, never repaired, stripped or normalized. No editor library is
 * imported here: the stored shape stays editor-independent.
 */

/** Limits for one rich-text value (one field in one locale). */
export const RICH_TEXT_LIMITS = {
  /** Paragraphs per doc. */
  maxParagraphs: 200,
  /** Code points, summed over every text node of the doc. */
  maxCharacters: 20_000,
} as const;

const textNodeSchema = z.strictObject({
  type: z.literal("text"),
  text: safeTextSchema(1, RICH_TEXT_LIMITS.maxCharacters),
});

const paragraphSchema = z.strictObject({
  type: z.literal("paragraph"),
  content: z
    .array(textNodeSchema)
    .min(1, "R3: an empty paragraph has no content key.")
    .max(1, "R2: a paragraph has at most one text node.")
    .optional(),
});

export const richTextSchema = z
  .strictObject({
    type: z.literal("doc"),
    content: z
      .array(paragraphSchema)
      .min(1, "R1: a doc has at least one paragraph.")
      .max(
        RICH_TEXT_LIMITS.maxParagraphs,
        `A doc has at most ${RICH_TEXT_LIMITS.maxParagraphs} paragraphs.`,
      ),
  })
  .superRefine((doc, ctx) => {
    let characters = 0;
    for (const paragraph of doc.content) {
      for (const node of paragraph.content ?? []) {
        // A malformed node already has its own issue; it is not measured.
        if (node.text.isWellFormed()) characters += codePointLength(node.text);
      }
    }
    if (characters > RICH_TEXT_LIMITS.maxCharacters) {
      ctx.addIssue({
        code: "too_big",
        origin: "string",
        maximum: RICH_TEXT_LIMITS.maxCharacters,
        inclusive: true,
        input: doc,
        message: `Rich text has at most ${RICH_TEXT_LIMITS.maxCharacters} characters.`,
      });
    }
  });

export type RichText = z.infer<typeof richTextSchema>;

/** `true` when any text node holds a visible character (see `hasVisibleText`). */
export function richTextHasText(doc: RichText): boolean {
  return doc.content.some((paragraph) =>
    (paragraph.content ?? []).some((node) => hasVisibleText(node.text)),
  );
}
