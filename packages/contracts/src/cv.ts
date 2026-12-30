import { z } from "zod";
import { savedAtSchema } from "./content-item.js";
import { cvRefSchema } from "./cv-ref.js";

/*
 * The downloadable CV (story 20.3; FR-44): one PDF for both languages, stored
 * byte for byte and named by the SHA-256 of its bytes. The Profile's body
 * holds only that hash, so the file follows the Profile's Save, Discard and
 * Publish. The limits and messages are shared, so the CMS can check a file
 * before it sends it; the API decides from the bytes alone.
 */

/** The refusals of a file, in words: 413, 415 and 422. */
export const CV_TOO_LARGE_MESSAGE = "The file is larger than 5 MB.";
export const CV_TYPE_MESSAGE = "The file is not a PDF.";
export const CV_DAMAGED_MESSAGE = "The PDF is cut off: its end is missing.";

/** A Save's or Publish's refusal of a file the API no longer holds. */
export const CV_UNKNOWN_MESSAGE =
  "This file is no longer stored. Choose it again or remove it.";

/** One stored CV, for the Owner only: with the original file name. */
export const cvDocumentSchema = z.strictObject({
  ...cvRefSchema.shape,
  fileName: z.string().min(1),
  /** The last upload of these bytes, the database's clock. */
  uploadedAt: savedAtSchema,
});

export type CvDocument = z.infer<typeof cvDocumentSchema>;

/** The one public address of the published CV. */
export const CV_PATH = "/cv.pdf";

/** The Owner-only file, for the CMS and Preview. */
export const ownerCvPath = (sha256: string) => `/api/profile/cv/${sha256}/file`;

/** The same file for the CMS's own frame, which shows its first page. */
export const ownerCvPreviewPath = (sha256: string) =>
  `/api/profile/cv/${sha256}/preview`;

/**
 * The name the public file is saved under, from the Owner's name:
 * `Maksym-Chernenko-CV.pdf`. ASCII letters, digits and hyphens only, so it is
 * safe in a header and in every file system.
 */
export function cvFileName(name: string): string {
  const words = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return words === "" ? "CV.pdf" : `${words}-CV.pdf`;
}
