import { describe, expect, it } from "vitest";
import { readingLine } from "./editor-sections";

const viewport = 1000;

describe("readingLine", () => {
  it("rests at 30% of the viewport until the last half viewport", () => {
    expect(readingLine({ y: 0, max: 4000, viewport })).toBe(300);
    expect(readingLine({ y: 3500, max: 4000, viewport })).toBe(300);
  });

  it("moves down to the viewport's bottom at the end of the page", () => {
    expect(readingLine({ y: 3750, max: 4000, viewport })).toBe(650);
    expect(readingLine({ y: 4000, max: 4000, viewport })).toBe(1000);
  });

  it("starts at rest on a page that scrolls less than that", () => {
    expect(readingLine({ y: 0, max: 200, viewport })).toBe(300);
    expect(readingLine({ y: 200, max: 200, viewport })).toBe(1000);
  });

  it("stays at rest when the page does not scroll or overscrolls up", () => {
    expect(readingLine({ y: 0, max: 0, viewport })).toBe(300);
    expect(readingLine({ y: -80, max: 4000, viewport })).toBe(300);
  });
});
