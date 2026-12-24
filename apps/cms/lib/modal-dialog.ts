// The one way the CMS opens a modal `<dialog>` (stories 8.3 and 15.1;
// EXPERIENCE.md Dialogs). The native modal makes the page behind it inert,
// keeps focus inside and gives it back; this hook adds what it does not do:
// the page behind does not scroll, a press outside closes the dialog as
// Escape does, and focus after a press shows no keyboard ring (lib/focus.ts).
import { useEffect, useRef, type RefObject } from "react";
import { focusFor, quietIfPointer } from "./focus";

/** Open modals: the page stays locked until the last one is gone. */
let locks = 0;
let unlock: (() => void) | null = null;

/**
 * Stops the page from scrolling, by pointer, touch or key, and returns the
 * release. The page keeps its place, and a scrollbar that disappears leaves
 * its width behind, so nothing moves. Locks nest in any order: the first one
 * remembers the page's own styles and position, the last release restores
 * them. Only for modals: a menu, tooltip or popover never locks the page.
 */
export function lockPageScroll(): () => void {
  if (locks === 0) {
    const { documentElement: root } = document;
    const { overflow, paddingInlineEnd } = root.style;
    const { scrollX: left, scrollY: top } = window;
    const scrollbar = window.innerWidth - root.clientWidth;
    root.style.overflow = "hidden";
    if (scrollbar > 0) root.style.paddingInlineEnd = `${scrollbar}px`;
    unlock = () => {
      root.style.overflow = overflow;
      root.style.paddingInlineEnd = paddingInlineEnd;
      if (window.scrollX !== left || window.scrollY !== top) {
        window.scrollTo({ left, top, behavior: "instant" });
      }
    };
  }
  locks += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    locks -= 1;
    if (locks > 0) return;
    unlock?.();
    unlock = null;
  };
}

/**
 * How long after opening a press outside is ignored: the second press of a
 * double click, whose first one opened the dialog.
 */
const DOUBLE_CLICK_MS = 500;

/**
 * Turns a press outside the dialog, on its backdrop, into the `cancel` that
 * Escape sends, so the dialog answers both alike (not at all while a request
 * runs). Press and release must both be outside: selecting text out of a
 * field closes nothing. Returns the removal.
 */
function cancelOnPressOutside(dialog: HTMLDialogElement): () => void {
  const opened = performance.now();
  let pressed = false;
  // The backdrop's events go to the dialog itself, as its own padding's do.
  const outside = (event: MouseEvent) => {
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    const { clientX: x, clientY: y } = event;
    return x < left || x > right || y < top || y > bottom;
  };
  const press = (event: PointerEvent) => {
    pressed = outside(event) && performance.now() - opened > DOUBLE_CLICK_MS;
  };
  const release = (event: MouseEvent) => {
    if (pressed && outside(event)) {
      dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
    }
    pressed = false;
  };
  dialog.addEventListener("pointerdown", press);
  dialog.addEventListener("click", release);
  return () => {
    dialog.removeEventListener("pointerdown", press);
    dialog.removeEventListener("click", release);
  };
}

/** The dialogs open now; Escape is for the last one. */
const stack: HTMLDialogElement[] = [];

/**
 * Escape sends the dialog its `cancel` from here, before anything else on the
 * page sees the key. The browser's own handling does nothing when any other
 * listener, a browser extension's for one, has claimed the key first, and
 * after a few refusals it closes the dialog without asking. Returns the
 * removal.
 */
function cancelOnEscape(dialog: HTMLDialogElement): () => void {
  stack.push(dialog);
  const press = (event: KeyboardEvent) => {
    // While an input method composes, Escape is its own.
    if (event.key !== "Escape" || event.isComposing) return;
    if (stack.at(-1) !== dialog) return;
    event.preventDefault();
    if (event.repeat) return;
    dialog.dispatchEvent(new Event("cancel", { cancelable: true }));
  };
  window.addEventListener("keydown", press, true);
  return () => {
    window.removeEventListener("keydown", press, true);
    stack.splice(stack.lastIndexOf(dialog), 1);
  };
}

/**
 * Shows the dialog as a modal while `open`, with focus on `initialFocus`. Its
 * `cancel` handler closes it, for Escape and for a press outside. Closing it,
 * replacing it or leaving the page all release the lock.
 */
export function useModalDialog(
  open: boolean,
  initialFocus: RefObject<HTMLElement | null>,
): RefObject<HTMLDialogElement | null> {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!open || dialog === null) return;
    // Where focus returns on close (the browser restores it).
    const opener = document.activeElement;
    const release = lockPageScroll();
    const show = () => {
      dialog.inert = false;
      dialog.showModal();
      focusFor(initialFocus.current);
    };
    show();
    // A browser may also close it by itself (Android's Back gesture, refused
    // a few times while a request runs). It is still wanted, so it comes back,
    // with the request's answer. The event comes late: after a quick reopening
    // it is still the last closing's, and must not move the focus.
    const reopen = () => {
      if (!dialog.open) show();
    };
    dialog.addEventListener("close", reopen);
    const ignoreOutside = cancelOnPressOutside(dialog);
    const ignoreEscape = cancelOnEscape(dialog);
    return () => {
      ignoreOutside();
      ignoreEscape();
      dialog.removeEventListener("close", reopen);
      if (dialog.isConnected) {
        quietIfPointer(opener);
        dialog.close();
        // The page has its focus and scrolling back; what still fades away
        // (motion.scss `modal`) takes no key or press.
        dialog.inert = true;
      }
      release();
    };
  }, [open, initialFocus]);
  return ref;
}
