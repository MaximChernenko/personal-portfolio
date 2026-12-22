// Image processing (story 15.1; AD-16) on small generated files: what is
// refused and why, and what comes out.
import { createHash } from "node:crypto";
import { MEDIA_LIMITS } from "@portfolio/contracts";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import {
  animatedPng,
  animatedWebp,
  jpeg,
  noise,
  phonePhoto,
  png,
  webp,
} from "#api/testing/images.js";
import {
  imageFormat,
  ImageRefusedError,
  processImage,
  type ImageRefusal,
} from "./image-processing.js";

const refusal = async (file: Buffer, timeoutMs?: number) => {
  const error = await processImage(file, { timeoutMs }).then(
    () => undefined,
    (thrown: unknown) => thrown,
  );
  expect(error).toBeInstanceOf(ImageRefusedError);
  return (error as ImageRefusedError).reason;
};

/** Every output as a picture on its own. */
const outputs = (image: Awaited<ReturnType<typeof processImage>>) => [
  { width: image.width, bytes: image.master },
  ...image.variants,
];

describe("what comes out", () => {
  it("is upright sRGB WebP without EXIF, GPS, XMP or ICC", async () => {
    const file = await phonePhoto();
    const source = await sharp(file).metadata();
    // The fixture really carries all of it.
    expect(source).toMatchObject({ orientation: 6, width: 600, height: 400 });
    expect(source.exif).toBeDefined();
    expect(source.xmp).toBeDefined();
    expect(source.icc).toBeDefined();

    const image = await processImage(file);
    expect([image.width, image.height]).toEqual([400, 600]);
    expect(image.variants.map(({ width }) => width)).toEqual([320, 400]);
    expect(image.contentHash).toBe(
      createHash("sha256").update(image.master).digest("hex"),
    );
    for (const { width, bytes } of outputs(image)) {
      const meta = await sharp(bytes).metadata();
      expect(meta).toMatchObject({ format: "webp", width, space: "srgb" });
      for (const key of [
        "exif",
        "xmp",
        "icc",
        "iptc",
        "orientation",
      ] as const) {
        expect(meta[key], key).toBeUndefined();
      }
      expect(bytes.toString("latin1")).not.toMatch(/Planted|EXIF|XMP |ICCP/);
      expect(bytes.equals(file)).toBe(false);
      // Red on top, blue at the bottom: the camera's turn was applied.
      const { data, info } = await sharp(bytes)
        .raw()
        .toBuffer({ resolveWithObject: true });
      const at = (y: number) => {
        const start = (y * info.width + (info.width >> 1)) * info.channels;
        return [data[start]!, data[start + 2]!] as const;
      };
      const [topRed, topBlue] = at(10);
      const [bottomRed, bottomBlue] = at(info.height - 10);
      expect(topRed).toBeGreaterThan(200);
      expect(topBlue).toBeLessThan(60);
      expect(bottomRed).toBeLessThan(60);
      expect(bottomBlue).toBeGreaterThan(200);
    }
  });

  it("is never larger than the source, nor than the master's limit", async () => {
    const small = await processImage(await png({ width: 50, height: 20 }));
    expect([small.width, small.height]).toEqual([50, 20]);
    expect(small.variants.map(({ width }) => width)).toEqual([50]);

    const tall = await processImage(await jpeg({ width: 1000, height: 3000 }));
    expect([tall.width, tall.height]).toEqual([
      853,
      MEDIA_LIMITS.masterMaxSide,
    ]);
    expect(tall.variants.map(({ width }) => width)).toEqual([320, 640, 853]);
  });

  it("is the same for the same picture, and differs for another", async () => {
    const [first, again, other] = await Promise.all([
      processImage(await webp()),
      processImage(await webp()),
      processImage(await webp({ seed: 2 })),
    ]);
    expect(again.contentHash).toBe(first.contentHash);
    expect(other.contentHash).not.toBe(first.contentHash);
  });

  it("reads 16-bit, grey, transparent and CMYK sources", async () => {
    const files = [
      await noise().toColourspace("rgb16").png().toBuffer(),
      await noise().greyscale().jpeg().toBuffer(),
      await noise().toColourspace("cmyk").jpeg().toBuffer(),
    ];
    for (const file of files) {
      const image = await processImage(file);
      const meta = await sharp(image.master).metadata();
      expect(meta).toMatchObject({ space: "srgb", depth: "uchar", width: 400 });
    }
    const clear = await sharp({
      create: { width: 30, height: 30, channels: 4, background: "#ff000000" },
    })
      .png()
      .toBuffer();
    const image = await processImage(clear);
    expect((await sharp(image.master).metadata()).hasAlpha).toBe(true);
  });

  it("uses a phone JPEG's main picture and ignores what follows it", async () => {
    const main = await jpeg({ width: 200, height: 100 });
    const extra = await jpeg({ width: 40, height: 40, seed: 3 });
    const image = await processImage(
      Buffer.concat([main, extra, Buffer.from("trailing data")]),
    );
    expect([image.width, image.height]).toEqual([200, 100]);
    expect(image.contentHash).toBe((await processImage(main)).contentHash);
  });
});

describe("what is refused", () => {
  const SVG = Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>',
  );
  const GIF = Buffer.from(
    "R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7",
    "base64",
  );
  const HEIC = Buffer.concat([
    Buffer.from([0, 0, 0, 24]),
    Buffer.from("ftypheic0000mif1heic", "latin1"),
  ]);

  it.each<[string, () => Buffer | Promise<Buffer>, ImageRefusal]>([
    ["SVG", () => SVG, "unsupported"],
    ["GIF", () => GIF, "unsupported"],
    ["HEIC", () => HEIC, "unsupported"],
    ["TIFF", () => noise().tiff().toBuffer(), "unsupported"],
    ["an empty body", () => Buffer.alloc(0), "unsupported"],
    ["text", () => Buffer.from("not an image at all"), "unsupported"],
    ["an animated WebP", animatedWebp, "unsupported"],
    ["an animated PNG", animatedPng, "unsupported"],
    [
      "a JPEG signature with nothing behind it",
      () => Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), SVG]),
      "damaged",
    ],
    [
      "a truncated JPEG",
      async () => {
        const file = await jpeg();
        return file.subarray(0, file.length >> 1);
      },
      "damaged",
    ],
    [
      "a truncated PNG",
      async () => {
        const file = await png();
        return file.subarray(0, file.length >> 1);
      },
      "damaged",
    ],
  ])("%s", async (_name, file, reason) => {
    expect(await refusal(await file())).toBe(reason);
  });

  it("a still PNG is not taken for an animated one", async () => {
    // The chunk's name inside the pixels or a text is not a chunk.
    const file = await noise({ width: 40, height: 40 })
      .withExif({ IFD0: { Copyright: "acTL" } })
      .png()
      .toBuffer();
    expect(file.toString("latin1")).toContain("acTL");
    expect((await processImage(file)).width).toBe(40);
  });

  it("over 10 MiB, before it is opened", async () => {
    const file = Buffer.concat([
      await jpeg(),
      Buffer.alloc(MEDIA_LIMITS.maxBytes),
    ]);
    expect(await refusal(file)).toBe("too_large");
  });

  it("over 40 megapixels, from the header alone", async () => {
    // A one-colour image: tiny as a file, 40.01 MP decoded.
    const flat = (width: number, height: number) =>
      sharp({ create: { width, height, channels: 3, background: "#123456" } })
        .png({ compressionLevel: 9 })
        .toBuffer();
    const file = await flat(10_001, 4_000);
    expect(file.length).toBeLessThan(1_000_000);
    const started = performance.now();
    expect(await refusal(file)).toBe("too_large");
    expect(performance.now() - started).toBeLessThan(200);
  });

  it("too slow: the time left is checked before every step", async () => {
    expect(await refusal(await jpeg(), 0)).toBe("damaged");
  });
});

it("the signature names the format", async () => {
  expect(imageFormat(await jpeg())).toBe("jpeg");
  expect(imageFormat(await png())).toBe("png");
  expect(imageFormat(await webp())).toBe("webp");
  expect(imageFormat(Buffer.from("RIFF0000WAVEfmt "))).toBeUndefined();
});

it("libvips opens no other format, whatever asks it", async () => {
  await expect(
    sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')).metadata(),
  ).rejects.toThrow(/unsupported image format/);
});
