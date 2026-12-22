// Uploaded images (story 15.1; AD-16): from the raw bytes of one file to a
// master and its WebP variants, in memory, with sharp (libvips). What comes
// out is re-encoded from decoded pixels: upright, sRGB, 8 bits a channel, no
// EXIF, GPS, XMP or ICC, and nothing of the raw file.
//
// The bytes decide what a file is, never its name or declared type: first the
// signature, then the header (still image, pixel count), then the decoder.
// libvips may open JPEG, PNG and WebP buffers and nothing else, so its other
// loaders (SVG, PDF, TIFF, HEIF and more) are out of an upload's reach.
//
// Memory: one library thread, no operation cache, and one image at a time (the
// caller's upload slot, http/media.ts). The file is decoded once, into the
// master's pixels; the master and every variant are encoded from those. With
// the allocator settings in the Dockerfile the worst file peaks at about
// 555 MB; without them the C allocator keeps freed memory and the container is
// killed after a few uploads.
//
// The work runs on libuv's thread pool, off the event loop. The timeout stops
// libvips itself, so when `processImage` settles the work has really ended.
import { createHash } from "node:crypto";
import { MEDIA_LIMITS, mediaVariantWidths } from "@portfolio/contracts";
import sharp, { type Metadata } from "sharp";

sharp.concurrency(1);
sharp.cache(false);
sharp.block({ operation: ["VipsForeignLoad"] });
sharp.unblock({
  operation: [
    "VipsForeignLoadJpegBuffer",
    "VipsForeignLoadPngBuffer",
    "VipsForeignLoadWebpBuffer",
  ],
});

/** How long one image may take, from its header to its last variant. */
export const PROCESSING_TIMEOUT_MS = 30_000;

/** WebP settings: the master feeds later re-encodes, so it keeps more. */
const MASTER_WEBP = { quality: 90, smartSubsample: true } as const;
const VARIANT_WEBP = { quality: 80, smartSubsample: true } as const;

/**
 * Why a file is refused: over the size or pixel limit, not a still JPEG, PNG
 * or WebP, or damaged or too slow to read.
 */
export type ImageRefusal = "too_large" | "unsupported" | "damaged";

/**
 * A refused file. It carries the reason and, as its `cause`, the decoder's
 * error, of which the logging contract keeps the type and code only.
 */
export class ImageRefusedError extends Error {
  constructor(
    readonly reason: ImageRefusal,
    cause?: unknown,
  ) {
    super(`image refused: ${reason}`, { cause });
    this.name = "ImageRefusedError";
  }
}

export interface ProcessedImage {
  /** SHA-256 of the master, lowercase hexadecimal. */
  readonly contentHash: string;
  /** The master's size. */
  readonly width: number;
  readonly height: number;
  readonly master: Buffer;
  /** By width, ascending: `mediaVariantWidths` of the master. */
  readonly variants: readonly {
    readonly width: number;
    readonly bytes: Buffer;
  }[];
}

/** Processes one file, or rejects with `ImageRefusedError`. */
export type ImageProcessor = (file: Buffer) => Promise<ProcessedImage>;

type ImageFormat = "jpeg" | "png" | "webp";

const PNG_SIGNATURE = Buffer.from("89504e470d0a1a0a", "hex");

/** The format the file's first bytes name, or `undefined`. */
export function imageFormat(file: Buffer): ImageFormat | undefined {
  if (file.length < 12) return undefined;
  if (file[0] === 0xff && file[1] === 0xd8 && file[2] === 0xff) return "jpeg";
  if (file.subarray(0, 8).equals(PNG_SIGNATURE)) return "png";
  if (
    file.toString("latin1", 0, 4) === "RIFF" &&
    file.toString("latin1", 8, 12) === "WEBP"
  ) {
    return "webp";
  }
  return undefined;
}

/**
 * Whether a PNG is animated: an `acTL` chunk before the image data (APNG).
 * libvips reads such a file as its first frame, a still image.
 */
export function isAnimatedPng(file: Buffer): boolean {
  let at = PNG_SIGNATURE.length;
  while (at + 8 <= file.length) {
    const type = file.toString("latin1", at + 4, at + 8);
    if (type === "acTL") return true;
    if (type === "IDAT" || type === "IEND") return false;
    // Length, type, data, CRC. Always moves forward.
    at += 12 + file.readUInt32BE(at);
  }
  return false;
}

/** Damaged, or too slow: libvips reports both as a failed operation. */
const damaged = (cause?: unknown) => new ImageRefusedError("damaged", cause);

export interface ProcessImageOptions {
  readonly timeoutMs?: number;
}

export async function processImage(
  file: Buffer,
  { timeoutMs = PROCESSING_TIMEOUT_MS }: ProcessImageOptions = {},
): Promise<ProcessedImage> {
  if (file.length > MEDIA_LIMITS.maxBytes) {
    throw new ImageRefusedError("too_large");
  }
  const format = imageFormat(file);
  if (format === undefined) throw new ImageRefusedError("unsupported");

  // The header only: nothing is decoded yet.
  let header: Metadata;
  try {
    header = await sharp(file, { limitInputPixels: false }).metadata();
  } catch (error) {
    throw damaged(error);
  }
  if (
    header.format !== format ||
    (header.pages ?? 1) > 1 ||
    (format === "png" && isAnimatedPng(file))
  ) {
    throw new ImageRefusedError("unsupported");
  }
  if (header.width * header.height > MEDIA_LIMITS.maxPixels) {
    throw new ImageRefusedError("too_large");
  }

  const deadline = performance.now() + timeoutMs;
  /** Whole seconds left for the next step, as libvips counts them. */
  const timeout = () => {
    const left = deadline - performance.now();
    if (left <= 0) throw damaged();
    return { seconds: Math.ceil(left / 1_000) };
  };

  try {
    const side = MEDIA_LIMITS.masterMaxSide;
    const { data, info } = await sharp(file, {
      limitInputPixels: MEDIA_LIMITS.maxPixels,
      // Truncated or corrupt data fails; a decoder's mere warning (a phone
      // JPEG with more pictures after its main one) does not.
      failOn: "error",
    })
      .timeout(timeout())
      .autoOrient()
      .resize({
        width: side,
        height: side,
        fit: "inside",
        withoutEnlargement: true,
      })
      .toColourspace("srgb")
      .raw({ depth: "uchar" })
      .toBuffer({ resolveWithObject: true });
    const { width, height, channels } = info;
    const pixels = () =>
      sharp(data, { raw: { width, height, channels } }).timeout(timeout());

    const master = await pixels().webp(MASTER_WEBP).toBuffer();
    const variants: { width: number; bytes: Buffer }[] = [];
    for (const variant of mediaVariantWidths(width)) {
      variants.push({
        width: variant,
        bytes: await pixels()
          .resize({ width: variant })
          .webp(VARIANT_WEBP)
          .toBuffer(),
      });
    }
    return {
      contentHash: createHash("sha256").update(master).digest("hex"),
      width,
      height,
      master,
      variants,
    };
  } catch (error) {
    throw error instanceof ImageRefusedError ? error : damaged(error);
  }
}
