import { describe, expect, it } from "vitest";
import { currentStation } from "./current-station";

const at = (
  tops: number[],
  options: { atEnd?: boolean; jumped?: number } = {},
) => currentStation({ tops, line: 240, atEnd: false, jumped: -1, ...options });

describe("currentStation", () => {
  it("is the last section past the reading line, else the first", () => {
    expect(at([600, 900, 1500])).toBe(0);
    expect(at([-400, 240, 900])).toBe(1);
    expect(at([-900, -400, 100])).toBe(2);
  });

  it("is the last section at the end of the page, though it never reached the line", () => {
    expect(at([-900, -100, 500], { atEnd: true })).toBe(2);
    // Scrolled back up from there.
    expect(at([-880, -80, 520])).toBe(1);
  });

  it("is an anchor's target until the reader scrolls, also at the end", () => {
    expect(at([-900, 300, 500], { atEnd: true, jumped: 1 })).toBe(1);
    // A short section: the next one is already past the line.
    expect(at([-300, 0, 180], { jumped: 1 })).toBe(1);
  });

  it("marks the first section of a page that does not scroll", () => {
    expect(at([300, 420, 560])).toBe(0);
  });
});
