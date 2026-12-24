"use client";

// How the persistent header is drawn now: in full at the page's top or as the
// compact bar, in one row or in the narrow layout. The value changes whenever
// either does, which is when an open Contact panel or Menu closes (EXPERIENCE.md
// Header, compact sticky): its place on the screen is gone.
import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";

export const HeaderLayout = createContext("");

export interface HeaderDisclosure {
  readonly open: boolean;
  readonly setOpen: (open: boolean) => void;
  /**
   * Opened since the layout last changed: it moves in and out. Otherwise it is
   * drawn as it is, so the header's swap never shows a closed panel leaving.
   */
  readonly moves: boolean;
}

/**
 * A disclosure of the header: its state, closed again, at once, by a change of
 * the header's layout. Focus inside the closing panel goes to `trigger`, so it
 * is not lost; when that trigger has left the screen with its layout, nothing
 * takes focus.
 */
export function useHeaderDisclosure(
  panel: { readonly current: HTMLElement | null },
  trigger: { readonly current: HTMLElement | null },
): HeaderDisclosure {
  const layout = useContext(HeaderLayout);
  const [open, setOpenState] = useState(false);
  const [moves, setMoves] = useState(false);
  const [seen, setSeen] = useState(layout);
  if (seen !== layout) {
    setSeen(layout);
    setOpenState(false);
    setMoves(false);
  }
  const setOpen = useCallback((next: boolean) => {
    if (next) setMoves(true);
    setOpenState(next);
  }, []);
  const before = useRef(layout);
  useLayoutEffect(() => {
    if (before.current === layout) return;
    before.current = layout;
    if (panel.current?.contains(document.activeElement) === true) {
      trigger.current?.focus({ preventScroll: true });
    }
  }, [layout, panel, trigger]);
  return { open, setOpen, moves };
}
