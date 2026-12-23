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
//
// Text fields (refinement 2026-12-19): every engine matches `:focus-visible`
// on a text input, textarea or editable area however it got focus, so a
// tap or click drew the keyboard ring there (checked in Chromium, Firefox
// and WebKit, with WebKit's iPhone touch emulation). A text field that
// takes focus right after a pointer or touch press is marked
// `data-focus-pointer` until it loses focus: it shows the frame's `ink`
// edge without the ring (cms.input-frame, globals.css). Typing keeps the
// mark, since typing is not a focus move; Tab or Shift+Tab moves focus
// with keyboard modality, so the next field shows the ring. An invalid
// field keeps the ring whatever the input: its edge shows the error.

//
// Touch: while the last input was a finger, `<html>` carries
// `data-input="touch"`, so a control made for a mouse or a key can step aside
// (the image in the rich-text editor). A key press, a pen or the first
// movement of a mouse ends it, so a device with both keeps both.

type Modality = "keyboard" | "pointer";

const QUIET = "data-focus-quiet";
const POINTER = "data-focus-pointer";
let modality: Modality | null = null;
let installed = false;

// Inputs a user types into; the others (checkbox, radio, buttons, range,
// colour, file) get the ring only from the keyboard in every engine.
const NOT_TEXT = new Set([
  "button",
  "checkbox",
  "color",
  "file",
  "image",
  "radio",
  "range",
  "reset",
  "submit",
]);

/** Whether `target` is a text field: every engine rings it on any focus. */
function isTextField(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLTextAreaElement) return true;
  if (target instanceof HTMLInputElement) return !NOT_TEXT.has(target.type);
  return target.isContentEditable;
}

const TOUCH = "touch";

/** Whether the last input was a finger. */
export const lastInputIsTouch = (): boolean =>
  typeof document !== "undefined" &&
  document.documentElement.dataset.input === TOUCH;

function onOtherPointer(event: PointerEvent) {
  if (event.pointerType !== TOUCH) endTouch();
}

function endTouch() {
  delete document.documentElement.dataset.input;
  document.removeEventListener("pointermove", onOtherPointer, true);
}

function startTouch() {
  if (lastInputIsTouch()) return;
  document.documentElement.dataset.input = TOUCH;
  // Only while it matters: a mouse moves all the time.
  document.addEventListener("pointermove", onOtherPointer, true);
}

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
      endTouch();
      unquiet();
    },
    true,
  );
  document.addEventListener(
    "pointerdown",
    (event) => {
      modality = "pointer";
      if (event.pointerType === TOUCH) startTouch();
      else endTouch();
    },
    true,
  );
  document.addEventListener(
    "focusin",
    (event) => {
      const target = event.target;
      if (modality !== "pointer" || !isTextField(target)) return;
      const field = target as HTMLElement;
      field.setAttribute(POINTER, "");
      field.addEventListener("blur", () => field.removeAttribute(POINTER), {
        once: true,
      });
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
