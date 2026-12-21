// Refinement 2026-12-21: a keyboard-focused control is scrolled into view
// unless it already lies wholly inside the viewport.
import { describe, expect, it } from "vitest";
import { isWhollyInView } from "./focus-in-view";

const box = (top: number, bottom: number, left = 16, right = 120) => ({
  top,
  bottom,
  left,
  right,
});

describe("isWhollyInView", () => {
  it("is true inside the viewport, edges included", () => {
    expect(isWhollyInView(box(0, 720), 1280, 720)).toBe(true);
    expect(isWhollyInView(box(672, 716), 1280, 720)).toBe(true);
  });

  it("is false when any edge is outside: the Firefox footer case and the others", () => {
    expect(isWhollyInView(box(678.8, 722.8), 1280, 720)).toBe(false);
    expect(isWhollyInView(box(-2, 42), 1280, 720)).toBe(false);
    expect(isWhollyInView(box(100, 144, -1, 80), 1280, 720)).toBe(false);
    expect(isWhollyInView(box(100, 144, 1200, 1281), 1280, 720)).toBe(false);
  });
});
