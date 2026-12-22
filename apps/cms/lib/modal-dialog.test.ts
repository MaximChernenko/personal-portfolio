import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lockPageScroll } from "./modal-dialog";

/* The page behind the CMS's modals (story 15.1). What a browser does with it
 * is e2e/cms/editor-modal.spec.ts; here, the count and the restored styles. */

let style: { overflow: string; paddingInlineEnd: string };
let scrollTo: ReturnType<typeof vi.fn>;
let page: { scrollX: number; scrollY: number };

function setup(scrollbar: number) {
  style = { overflow: "clip", paddingInlineEnd: "3px" };
  scrollTo = vi.fn();
  page = { scrollX: 0, scrollY: 480 };
  vi.stubGlobal("document", {
    documentElement: { style, clientWidth: 1000 - scrollbar },
  });
  vi.stubGlobal("window", Object.assign(page, { innerWidth: 1000, scrollTo }));
}

beforeEach(() => setup(15));
afterEach(() => vi.unstubAllGlobals());

describe("the page's scroll lock", () => {
  it("holds the page and the scrollbar's place, then restores its own styles", () => {
    const release = lockPageScroll();
    expect(style).toEqual({ overflow: "hidden", paddingInlineEnd: "15px" });
    release();
    expect(style).toEqual({ overflow: "clip", paddingInlineEnd: "3px" });
    // It did not move, so nothing moves it.
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("adds nothing where the scrollbar takes no place", () => {
    setup(0);
    const release = lockPageScroll();
    expect(style).toEqual({ overflow: "hidden", paddingInlineEnd: "3px" });
    release();
  });

  it("brings the page back to where it was", () => {
    const release = lockPageScroll();
    page.scrollY = 0;
    release();
    expect(scrollTo).toHaveBeenCalledWith({
      left: 0,
      top: 480,
      behavior: "instant",
    });
  });

  it.each([
    ["the inner one first", [1, 0]],
    ["the outer one first", [0, 1]],
  ])("nests, closed %s; releasing twice counts once", (_name, order) => {
    const releases = [lockPageScroll(), lockPageScroll()];
    releases[order[0]!]!();
    releases[order[0]!]!();
    expect(style.overflow).toBe("hidden");
    releases[order[1]!]!();
    expect(style.overflow).toBe("clip");
  });
});
