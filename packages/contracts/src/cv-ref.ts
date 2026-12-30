import { z } from "zod";

/*
 * What a Profile's body and its render model say about the downloadable CV
 * (story 20.3). Apart from ./cv.ts, which needs the item contracts that the
 * Profile's are part of.
 */

export const CV_LIMITS = {
  /** Bytes of the PDF (also a CHECK of migration 0017). */
  maxBytes: 5 * 1_024 * 1_024,
} as const;

export const cvHashSchema = z.string().regex(/^[0-9a-f]{64}$/);

/** The Profile body's `cv`: which stored file it is. Public, not localized. */
export const cvSchema = z.strictObject({ sha256: cvHashSchema });

/** The CV in a render model: its hash and its size, which the pages show. */
export const cvRefSchema = z.strictObject({
  sha256: cvHashSchema,
  bytes: z.int().min(1).max(CV_LIMITS.maxBytes),
});

export type CvRef = z.infer<typeof cvRefSchema>;
