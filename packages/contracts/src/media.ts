import { z } from "zod";
import { savedAtSchema } from "./content-item.js";
import { mediaAssetIdSchema } from "./media-asset-id.js";
import { mediaRefSchema } from "./routes.js";

/*
 * Media assets as the Owner's API speaks of them (AD-16, story 15.1): the
 * upload's limits, shared so the CMS can check a file before it sends it, and
 * the asset the API answers with. The API decides from the bytes alone: a
 * file's name and its declared type prove nothing.
 */

export const MEDIA_LIMITS = {
  /** Bytes of the uploaded file. */
  maxBytes: 10 * 1_024 * 1_024,
  /** Pixels of the uploaded image, width × height. */
  maxPixels: 40_000_000,
  /** The master's longest side (Owner decision D2, 2026-12-22). */
  masterMaxSide: 2_560,
  /** Code points kept of the original file name. */
  fileNameMaxLength: 255,
} as const;

/** The WebP variants' widths; an image is never scaled up to one. */
export const MEDIA_VARIANT_WIDTHS = [320, 640, 960, 1280, 1920] as const;

/**
 * The widths of the variants of a master this wide, ascending: every standard
 * width it reaches and, when it is narrower than the widest, its own.
 */
export function mediaVariantWidths(masterWidth: number): number[] {
  const widths: number[] = MEDIA_VARIANT_WIDTHS.filter(
    (width) => width <= masterWidth,
  );
  const widest = MEDIA_VARIANT_WIDTHS[MEDIA_VARIANT_WIDTHS.length - 1]!;
  if (masterWidth < widest && !widths.includes(masterWidth)) {
    widths.push(masterWidth);
  }
  return widths;
}

/** What an upload may be, in words: the 413's and the 415's messages. */
export const MEDIA_TOO_LARGE_MESSAGE =
  "The file is larger than 10 MB or 40 megapixels.";
export const MEDIA_TYPE_MESSAGE =
  "The file is not a still JPEG, PNG or WebP image.";
export const MEDIA_DAMAGED_MESSAGE =
  "The image is damaged or takes too long to read.";

/**
 * The upload's request header with the original file name, percent-encoded
 * (`encodeURIComponent`). A header, because a URL is logged by the host.
 */
export const MEDIA_FILE_NAME_HEADER = "x-file-name";

/**
 * A Save's or Publish's refusal of an image whose asset does not exist: it was
 * deleted, perhaps from another tab (story 20.3), or never finished.
 */
export const MEDIA_UNKNOWN_MESSAGE =
  "An image here is no longer available. Remove it or replace it.";

/**
 * One ready asset, for the Owner only: what a page needs to show it, and the
 * original file name, which never enters a render model.
 */
export const mediaAssetSchema = z.strictObject({
  ...mediaRefSchema.shape,
  assetId: mediaAssetIdSchema,
  fileName: z.string().min(1),
  /** When it became ready, the database's clock. */
  uploadedAt: savedAtSchema,
});

export type MediaAsset = z.infer<typeof mediaAssetSchema>;

/**
 * An asset in the library (story 20.3): `inUse` while a draft, a live version
 * or an unpublished Project's last public version places it. Such an image
 * cannot be deleted; the API decides again when one is.
 */
export const libraryAssetSchema = z.strictObject({
  ...mediaAssetSchema.shape,
  inUse: z.boolean(),
});

export type LibraryAsset = z.infer<typeof libraryAssetSchema>;

/** `GET /api/media`: every ready asset, newest first. */
export const mediaListSchema = z.strictObject({
  items: z.array(libraryAssetSchema),
});

export type MediaList = z.infer<typeof mediaListSchema>;

/** `DELETE` removes an unused asset (story 20.3): 204, 404 or 409. */
export const ownerMediaAssetPath = (assetId: string) => `/api/media/${assetId}`;

/** The Owner-only address of one variant: the CMS and Preview use it. */
export const ownerMediaPath = (assetId: string, width: number) =>
  `/api/media/${assetId}/${width}`;
