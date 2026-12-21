// The page's theme after the head script (story 17.1): one store per
// document, outside React, so a switch changes one attribute on <html> and
// re-renders only the switches. Only `chooseTheme` writes the stored choice.
// While anything listens (`ThemeSync` is on every page), the page also
// follows: a system change, when nothing is stored; a choice made in another
// tab; and, restored by Back or Forward, a choice made since it was left.
import { THEME_STORAGE_KEY } from "./head-script";

export type Theme = "dark" | "light";

/** Dark is the default of tokens.css, and of the server's markup. */
export const DEFAULT_THEME: Theme = "dark";

const LIGHT_QUERY = "(prefers-color-scheme: light)";

const listeners = new Set<() => void>();
let current: Theme | null = null;
// The one list listened to: every `matchMedia()` call returns another.
let system: MediaQueryList | null = null;
// The choice of a page whose storage refused the write: it lasts for the page.
let unstored: Theme | null = null;

const isTheme = (value: unknown): value is Theme =>
  value === "light" || value === "dark";

function storedTheme(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_STORAGE_KEY);
    return isTheme(value) ? value : null;
  } catch {
    return null;
  }
}

const systemTheme = (): Theme =>
  window.matchMedia(LIGHT_QUERY).matches ? "light" : "dark";

function apply(theme: Theme): void {
  const before = pageTheme();
  const root = document.documentElement;
  if (root.getAttribute("data-theme") !== theme) {
    root.setAttribute("data-theme", theme);
  }
  if (before === theme) return;
  current = theme;
  for (const listener of listeners) listener();
}

const sync = () => apply(unstored ?? storedTheme() ?? systemTheme());

function onStorage(event: StorageEvent): void {
  // `null`: the whole storage was cleared.
  if (event.key !== null && event.key !== THEME_STORAGE_KEY) return;
  unstored = null;
  sync();
}

function onPageShow(event: PageTransitionEvent): void {
  if (event.persisted) sync();
}

/** Listens for theme changes; the page follows them from the first listener. */
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener);
  if (listeners.size === 1) {
    system = window.matchMedia(LIGHT_QUERY);
    system.addEventListener("change", sync);
    window.addEventListener("storage", onStorage);
    window.addEventListener("pageshow", onPageShow);
    // Whatever changed between the head script and this moment.
    sync();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    system?.removeEventListener("change", sync);
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("pageshow", onPageShow);
  };
}

/** The page's theme: what the head script set, then every later change. */
export function pageTheme(): Theme {
  if (current === null) {
    const set = document.documentElement.getAttribute("data-theme");
    current = isTheme(set) ? set : DEFAULT_THEME;
  }
  return current;
}

/** An explicit choice: applied at once, and remembered when storage allows. */
export function chooseTheme(theme: Theme): void {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    unstored = null;
  } catch {
    unstored = theme;
  }
  apply(theme);
}
