// Programmatic focus and visual focus are separate concerns (maintenance
// 2026-12-16; DESIGN.md "Focus ring"). The CMS moves focus by script to a
// page heading after navigation, to a dialog's safe action, to a message
// after Save: assistive tech needs that whatever the input. The keyboard
// ring only helps keyboard users, and some engines (WebKit on iPad) draw it
// for script focus after a tap too. So after a pointer or touch press, the
// element focused by `focusFor` is marked `data-focus-quiet`, which hides
// its `:focus-visible` ring (globals.css); the next key press removes every
// mark, so a keyboard user always sees where focus is. Native focus
// behaviour (Tab, clicks, text fields) is never changed.

type Modality = "keyboard" | "pointer";

const QUIET = "data-focus-quiet";
let modality: Modality | null = null;
let installed = false;

function unquiet() {
  for (const element of document.querySelectorAll(`[${QUIET}]`)) {
    element.removeAttribute(QUIET);
  }
}

function install() {
  if (installed || typeof document === "undefined") return;
  installed = true;
  document.addEventListener(
    "keydown",
    () => {
      modality = "keyboard";
      unquiet();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    () => {
      modality = "pointer";
    },
    true,
  );
}

// From the first evaluation in the browser, so the press that leads to a
// focus move is always seen.
install();

/** The input the Owner used last, or `null` before any. */
export const lastModality = (): Modality | null => modality;

/**
 * Hides `element`'s keyboard ring until it loses focus or a key is
 * pressed, when the last input was a pointer or touch press.
 */
export function quietIfPointer(element: Element | null | undefined): void {
  if (element == null || modality !== "pointer") return;
  element.setAttribute(QUIET, "");
  element.addEventListener("blur", () => element.removeAttribute(QUIET), {
    once: true,
  });
}

/** Moves focus by script; the ring shows only for keyboard use. */
export function focusFor(
  element: HTMLElement | null | undefined,
  options?: FocusOptions,
): void {
  if (element == null) return;
  install();
  quietIfPointer(element);
  element.focus(options);
}
