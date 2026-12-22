// The sections of the editor on screen (refinement 2026-12-22): each
// `EditorSection` registers itself while mounted, so the navigation lists
// what the page really has, in page order, and neither editor keeps a list
// of its own. A store outside React: the shell's navigation reads it, and
// the editors never re-render for it. Scrolling only ever reads the page.
import { currentStation } from "@portfolio/public-ui";
import { useSyncExternalStore } from "react";
import { focusFor } from "./focus";

export interface EditorSectionEntry {
  /** The section's element id. */
  readonly id: string;
  readonly name: string;
  readonly element: HTMLElement;
}

const NONE: readonly EditorSectionEntry[] = [];
let sections = NONE;
/**
 * The last jump: its target, and where it left the page. It counts while the
 * page is still there; no event ends it, since nothing listens while a
 * phone's list is closed.
 */
let jump: { readonly id: string; readonly y: number } | null = null;
const listeners = new Set<() => void>();

function change(next: readonly EditorSectionEntry[]) {
  sections = next;
  for (const listener of listeners) listener();
}

/** Adds a section in page order; the result removes it. */
export function registerSection(entry: EditorSectionEntry): () => void {
  change(
    [...sections, entry].sort((a, b) =>
      a.element.compareDocumentPosition(b.element) &
      Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1,
    ),
  );
  return () => {
    if (jump?.id === entry.id) jump = null;
    change(sections.filter((section) => section !== entry));
  };
}

function subscribeSections(onChange: () => void) {
  listeners.add(onChange);
  return () => void listeners.delete(onChange);
}

/** The editor's sections, in page order; empty on every other page. */
export const useEditorSections = () =>
  useSyncExternalStore(
    subscribeSections,
    () => sections,
    () => NONE,
  );

/** The page's scroll position, in pixels. */
export interface ScrollPosition {
  readonly y: number;
  /** The furthest the page scrolls; 0 when it does not. */
  readonly max: number;
  readonly viewport: number;
}

/** A section is current once its top passes this share of the viewport. */
const READING_LINE = 0.3;

/**
 * The line a section's top must pass to be current. It rests at 30% of the
 * viewport and moves down to its bottom over the last half viewport of
 * scrolling: the short sections that end a form can never reach the top, and
 * this gives each its turn instead of skipping to the last one.
 */
export function readingLine({ y, max, viewport }: ScrollPosition): number {
  const rest = viewport * READING_LINE;
  const range = Math.min(viewport / 2, max);
  if (range <= 0) return rest;
  const progress = Math.min(1, Math.max(0, 1 - (max - y) / range));
  return rest + (viewport - rest) * progress;
}

function currentId(): string | undefined {
  const viewport = window.innerHeight;
  const max = Math.max(0, document.documentElement.scrollHeight - viewport);
  const y = window.scrollY;
  const jumped = jump !== null && Math.abs(y - jump.y) <= 1 ? jump.id : null;
  return sections[
    currentStation({
      tops: sections.map(({ element }) => element.getBoundingClientRect().top),
      line: readingLine({ y, max, viewport }),
      // Whole pixels, at any zoom.
      atEnd: max > 0 && y >= max - 2,
      jumped: sections.findIndex(({ id }) => id === jumped),
    })
  ]?.id;
}

function subscribeCurrent(onChange: () => void) {
  const listening = new AbortController();
  const options = { signal: listening.signal, passive: true };
  window.addEventListener("scroll", onChange, options);
  window.addEventListener("resize", onChange, options);
  // A card opened or a message appeared: sections move without a scroll.
  const observer = new ResizeObserver(onChange);
  observer.observe(document.body);
  const unsubscribe = subscribeSections(onChange);
  return () => {
    listening.abort();
    observer.disconnect();
    unsubscribe();
  };
}

/** The id of the section being read, live. */
export const useCurrentSection = () =>
  useSyncExternalStore(subscribeCurrent, currentId, () => undefined);

/**
 * Brings a section to the top, clear of the sticky action bar (the page's
 * scroll padding, EditorActions) and at once (M0), then moves focus to it, so
 * Tab goes on from its first control. The URL and history stay as they are:
 * the unsaved-changes guard owns this page's history entries.
 */
export function jumpToSection(id: string): void {
  const element = sections.find((section) => section.id === id)?.element;
  if (element === undefined) return;
  element.scrollIntoView({ block: "start" });
  jump = { id, y: window.scrollY };
  // Focusable only while it has this focus: a press on empty form space
  // never focuses a section.
  element.tabIndex = -1;
  element.addEventListener("blur", () => element.removeAttribute("tabindex"), {
    once: true,
  });
  focusFor(element, { preventScroll: true });
  for (const listener of listeners) listener();
}
