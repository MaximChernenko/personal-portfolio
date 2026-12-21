"use client";
// A keyboard-focused control is fully in view (R11, WCAG 2.4.11; refinement
// 2026-12-21). Chromium and WebKit scroll a focused control that is only
// partly visible; Firefox scrolls only one that is entirely out of view, so
// after it centred an earlier control near the end of the long Homepage, the
// footer links stayed 2.8px below the viewport with their focus ring cut. A
// client island that renders nothing: after a keyboard focus (`:focus-visible`)
// settles, a control not wholly inside the viewport is scrolled the least
// distance into it, honouring `scroll-padding` (base.css) and the motion
// preference (an instant scroll; the site has no smooth scrolling). Elsewhere
// it is a no-op. Only React: no contracts runtime code reaches the browser.
import { useEffect } from "react";

/** A box in viewport coordinates, as getBoundingClientRect returns it. */
export interface ViewportBox {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

/** Whether `box` lies wholly inside a viewport of `width` × `height`. */
export function isWhollyInView(
  box: ViewportBox,
  width: number,
  height: number,
): boolean {
  return (
    box.top >= 0 && box.left >= 0 && box.bottom <= height && box.right <= width
  );
}

export function FocusInView() {
  useEffect(() => {
    function onFocusIn(event: FocusEvent) {
      const target = event.target;
      if (!(target instanceof HTMLElement)) return;
      // After the browser's own focus scroll, so this only completes it.
      requestAnimationFrame(() => {
        if (document.activeElement !== target) return;
        if (!target.matches(":focus-visible")) return;
        const box = target.getBoundingClientRect();
        const { clientWidth, clientHeight } = document.documentElement;
        if (!isWhollyInView(box, clientWidth, clientHeight)) {
          target.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
    }
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);
  return null;
}
