"use client";
// Records an explicit Language Switch choice (story 6.7, Owner Decision 1):
// a client island that renders nothing and listens for clicks on
// `a[data-language-switch]` anywhere in the document. Keyboard Enter on a link
// fires `click` with the primary button, so one listener covers mouse and
// keyboard. It stores the link's `hreflang` under the SP-F3/6.6 key, which the
// `/` head script reads on a later visit. It never prevents or changes the
// navigation, ignores a storage failure, and skips any click the browser would
// not treat as a plain activation (a new tab or window leaves the preference
// unchanged). Visiting a URL never writes. Before hydration, or with
// JavaScript off, the switch still navigates but nothing is stored (PRD-H8).
// Only React and a constant: no contracts runtime code reaches the browser.
import { useEffect } from "react";
import type { Locale } from "@portfolio/contracts";
import { LOCALE_STORAGE_KEY } from "./locale-head-script";

/** The click fields that decide whether it is a plain activation. */
export type Activation = Pick<
  MouseEvent,
  "defaultPrevented" | "button" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey"
>;

/**
 * A plain activation: not prevented, the primary button, and no Ctrl, Meta,
 * Shift or Alt key (which open a new tab or window, or download).
 */
export function isPlainActivation(event: Activation): boolean {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

/** The stored values the head script accepts. */
function chosenLocale(value: string | null): Locale | null {
  return value === "en" || value === "uk" ? value : null;
}

function recordChoice(event: MouseEvent): void {
  if (!isPlainActivation(event) || !(event.target instanceof Element)) return;
  const link = event.target.closest("a[data-language-switch]");
  const locale = chosenLocale(link?.getAttribute("hreflang") ?? null);
  if (locale === null) return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Storage is unavailable or full: the switch still navigates.
  }
}

export function LocaleChoice(): null {
  useEffect(() => {
    document.addEventListener("click", recordChoice);
    return () => document.removeEventListener("click", recordChoice);
  }, []);
  return null;
}
