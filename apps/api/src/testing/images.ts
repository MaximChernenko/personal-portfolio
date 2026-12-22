// Small images made in memory for the media tests (story 15.1), so no image
// file is committed. Test-only, like everything under src/testing/.
import sharp from "sharp";

export interface ImageOptions {
  readonly width?: number;
  readonly height?: number;
  /** Another seed is another picture. */
  readonly seed?: number;
}

/** Repeatable noise, so the picture's bytes depend on the options only. */
export function noise({
  width = 400,
  height = 300,
  seed = 1,
}: ImageOptions = {}) {
  const pixels = Buffer.alloc(width * height * 3);
  let state = seed >>> 0 || 1;
  for (let at = 0; at < pixels.length; at += 1) {
    // xorshift32.
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    pixels[at] = state & 255;
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } });
}

export const jpeg = (options?: ImageOptions) =>
  noise(options).jpeg({ quality: 70 }).toBuffer();
export const png = (options?: ImageOptions) => noise(options).png().toBuffer();
export const webp = (options?: ImageOptions) =>
  noise(options).webp().toBuffer();

/**
 * A phone's photo: its top half red and its bottom half blue once upright,
 * stored on its side (EXIF orientation 6), with a camera name, a GPS position,
 * XMP and an ICC profile.
 */
export async function phonePhoto(): Promise<Buffer> {
  const width = 600;
  const height = 400;
  // Orientation 6 turns the stored picture 90° clockwise: its left half
  // becomes the top.
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      pixels[(y * width + x) * 3 + (x < width / 2 ? 0 : 2)] = 255;
    }
  }
  return sharp(pixels, { raw: { width, height, channels: 3 } })
    .withIccProfile("p3")
    .withExif({
      IFD0: { Make: "PlantedCamera", Copyright: "PlantedOwner" },
      IFD3: {
        GPSLatitudeRef: "N",
        GPSLatitude: "50/1 27/1 0/1",
        GPSLongitudeRef: "E",
        GPSLongitude: "30/1 31/1 0/1",
      },
    })
    .withXmp(
      '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" dc:source="PlantedXmp"/></rdf:RDF></x:xmpmeta>',
    )
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 95 })
    .toBuffer();
}

/** A WebP of two frames. */
export async function animatedWebp(): Promise<Buffer> {
  const frames = await noise({ width: 40, height: 80 }).raw().toBuffer();
  return sharp(frames, {
    raw: { width: 40, height: 80, channels: 3, pageHeight: 40 },
  })
    .webp({ loop: 0, delay: [100, 100] })
    .toBuffer();
}

/** A PNG with an animation control chunk after its header (APNG). */
export async function animatedPng(): Promise<Buffer> {
  const still = await png({ width: 40, height: 40 });
  // Signature (8) and IHDR (25). The CRC is not checked before the chunk's
  // type is, and libpng skips a chunk it does not know.
  const chunk = Buffer.alloc(20);
  chunk.writeUInt32BE(8, 0);
  chunk.write("acTL", 4, "latin1");
  chunk.writeUInt32BE(2, 8);
  return Buffer.concat([still.subarray(0, 33), chunk, still.subarray(33)]);
}
