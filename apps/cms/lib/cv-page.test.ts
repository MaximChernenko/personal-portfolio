import { describe, expect, it } from "vitest";
import { PAGE_PIXELS, pictureOf } from "./cv-page";

describe("the size of a CV's picture", () => {
  it.each([
    ["A4", 595, 842, 1047],
    ["US Letter", 612, 792, 958],
    ["landscape", 842, 595, 523],
    // Cut at its foot, however long.
    ["one long page", 595, 20_000, 1047],
    ["a poster", 14_400, 14_400, 740],
    ["a sliver", 14_400, 1, 1],
  ])("%s", (_name, width, height, drawn) => {
    const picture = pictureOf({ width, height });
    expect(picture.width).toBe(PAGE_PIXELS.width);
    expect(picture.height).toBe(drawn);
    expect(picture.scale * width).toBeCloseTo(PAGE_PIXELS.width);
  });
});
