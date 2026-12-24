import { describe, expect, it } from "vitest";
import { maySticky, showsCompact } from "./sticky";

describe("maySticky", () => {
  it.each([
    [52, 640, true],
    [56, 224, true],
    // 1280×720 at 400% zoom.
    [52, 180, false],
    [56, 223, false],
    [0, 640, false],
  ])("a %ipx bar in a %ipx viewport: %s", (height, viewport, expected) => {
    expect(maySticky(height, viewport)).toBe(expected);
  });
});

describe("showsCompact", () => {
  it("appears only once the whole header has scrolled away", () => {
    expect(showsCompact({ compact: false, bottom: 1, bar: 52 })).toBe(false);
    expect(showsCompact({ compact: false, bottom: 0, bar: 52 })).toBe(true);
  });

  it("stays until the header fills the bar's place, so nothing flickers between", () => {
    expect(showsCompact({ compact: true, bottom: 51, bar: 52 })).toBe(true);
    expect(showsCompact({ compact: true, bottom: 52, bar: 52 })).toBe(false);
  });
});
