// SP-F4a provisional candidate of the MVP rich-text subset (AD-18): paragraph +
// plain text only. Disposable spike code, not the production schema (story 1.6).
// Deliberately imports nothing from Tiptap: the stored shape stays
// editor-independent.
//
// Rules fixed BEFORE the run (the plan's matrix), never adjusted to make
// samples pass:
// - strict objects everywhere: unknown nodes, marks, attrs or extra keys fail;
// - doc.content may be empty, paragraph.content is optional and may be empty,
//   any number of text nodes per paragraph (these are the open questions);
// - a text node is non-empty, has no U+0000 and is well-formed UTF-16.
import { z } from "zod";

export const candidateText = z.strictObject({
  type: z.literal("text"),
  text: z
    .string()
    .min(1, "empty text node")
    .refine((s) => !s.includes("\u0000"), "U+0000 in text")
    .refine((s) => s.isWellFormed(), "lone surrogate in text"),
});

export const candidateParagraph = z.strictObject({
  type: z.literal("paragraph"),
  content: z.array(candidateText).optional(),
});

export const candidateDoc = z.strictObject({
  type: z.literal("doc"),
  content: z.array(candidateParagraph),
});

export type CandidateDoc = z.infer<typeof candidateDoc>;

export class OutOfSubsetError extends Error {
  constructor(
    readonly direction: "schema→tiptap" | "tiptap→schema",
    readonly issues: string[],
  ) {
    super(`${direction}: out-of-subset input refused: ${issues.join("; ")}`);
    this.name = "OutOfSubsetError";
  }
}

function issuesOf(error: z.ZodError): string[] {
  return error.issues.map(
    (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
  );
}

// Builds a fresh object from validated data: nothing outside the subset can be
// carried across, and nothing is stripped silently (invalid input throws).
function copy(doc: CandidateDoc): CandidateDoc {
  return {
    type: "doc",
    content: doc.content.map((paragraph) =>
      paragraph.content === undefined
        ? { type: "paragraph" }
        : {
            type: "paragraph",
            content: paragraph.content.map((t) => ({
              type: "text",
              text: t.text,
            })),
          },
    ),
  };
}

/** Stored body → Tiptap JSONContent. Refuses anything outside the subset. */
export function toTiptap(body: unknown): CandidateDoc {
  const parsed = candidateDoc.safeParse(body);
  if (!parsed.success)
    throw new OutOfSubsetError("schema→tiptap", issuesOf(parsed.error));
  return copy(parsed.data);
}

/** Tiptap `editor.getJSON()` → stored body. Refuses anything outside the subset. */
export function fromTiptap(json: unknown): CandidateDoc {
  const parsed = candidateDoc.safeParse(json);
  if (!parsed.success)
    throw new OutOfSubsetError("tiptap→schema", issuesOf(parsed.error));
  return copy(parsed.data);
}
