"use client";

// The station rail and mobile table of contents of a Project page, case study
// or not (DESIGN.md Case Study rail and Mobile TOC, story 14.2): one list, drawn by CSS as a sticky
// column from bp-wide and as a row of squares below it. A client leaf that
// takes strings only and imports React, its styles and the language
// tag's markup, never contracts or zod (`check:bundle`).
//
// The server and the first client render are the no-JavaScript form: a
// complete table of contents of in-page links with no current station. Only
// the highlight (`aria-current="location"`) needs scripts. Nothing scrolls,
// focuses or animates from here (M0).
import { useSyncExternalStore } from "react";
import { LanguageTag } from "#components/language-availability-indicator";
import { currentStation } from "./current-station";
import styles from "./SectionRail.module.scss";

export interface SectionStation {
  /** The section's element id: the link's target. */
  id: string;
  title: string;
  /** The compact "EN" of a section shown in English on a Ukrainian page. */
  marker?: { text: string; lang: string };
}

export interface SectionRailProps {
  /** E.g. "On this page". */
  label: string;
  /** The page's numbered sections, in order. */
  stations: readonly SectionStation[];
}

/** A section is current once its top passes this share of the viewport. */
const READING_LINE = 0.3;

const readingLine = () => window.innerHeight * READING_LINE;

/** An anchor jump: its target, and where it left the page. */
let jump: { readonly id: string; readonly y: number } | null = null;

/** The page scrolls and is at its end (whole pixels, at any zoom). */
function atPageEnd(): boolean {
  const { scrollHeight } = document.documentElement;
  return (
    scrollHeight > window.innerHeight &&
    window.scrollY + window.innerHeight >= scrollHeight - 2
  );
}

/**
 * Records a jump to `id` if the page is where one leads: the section near
 * the top, or lower down on a page that can scroll no further. A reload that
 * restored another position is no jump.
 */
function recordJump(id: string): void {
  const top = document.getElementById(id)?.getBoundingClientRect().top;
  const { scrollHeight } = document.documentElement;
  const noFurther = window.scrollY + window.innerHeight >= scrollHeight - 2;
  jump =
    top !== undefined && top >= -1 && (top <= readingLine() || noFurther)
      ? { id, y: window.scrollY }
      : null;
}

function subscribe(onChange: () => void): () => void {
  const listening = new AbortController();
  const options = { signal: listening.signal };
  const arrive = (id: string) => {
    if (listening.signal.aborted) return;
    recordJump(id);
    onChange();
  };
  const arriveAtHash = () => arrive(window.location.hash.slice(1));

  window.addEventListener(
    "scroll",
    () => {
      // The reader moved on from the jump.
      if (jump !== null && Math.abs(window.scrollY - jump.y) > 1) jump = null;
      onChange();
    },
    { ...options, passive: true },
  );
  window.addEventListener("resize", onChange, options);
  window.addEventListener("hashchange", arriveAtHash, options);
  // Opened at an anchor: the browser scrolls there by `load` at the latest.
  window.addEventListener("load", arriveAtHash, options);
  // Following an anchor again fires no `hashchange`.
  document.addEventListener(
    "click",
    (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        return;
      }
      const link =
        event.target instanceof Element && event.target.closest('a[href^="#"]');
      if (!link) return;
      const id = link.getAttribute("href")!.slice(1);
      // Two frames: after the browser's own scroll in every engine.
      requestAnimationFrame(() => requestAnimationFrame(() => arrive(id)));
    },
    options,
  );
  arriveAtHash();
  return () => {
    listening.abort();
    jump = null;
  };
}

/** The current section now; see `currentStation` for the rule. */
function currentIndex(ids: readonly string[]): number {
  return currentStation({
    tops: ids.map(
      (id) =>
        document.getElementById(id)?.getBoundingClientRect().top ?? Infinity,
    ),
    line: readingLine(),
    atEnd: atPageEnd(),
    jumped: jump === null ? -1 : ids.indexOf(jump.id),
  });
}

export function SectionRail({ label, stations }: SectionRailProps) {
  const ids = stations.map((station) => station.id);
  const current = useSyncExternalStore(
    subscribe,
    () => currentIndex(ids),
    () => -1,
  );
  return (
    // Named by `aria-label`, as the other navs are: Playwright's Firefox 159
    // crashes when a script resolves this nav's `aria-labelledby` twice.
    <nav className={styles.rail} aria-label={label}>
      <div className={styles.inner}>
        <p className={styles.label} aria-hidden="true">
          {label}
        </p>
        <ol className={styles.stations}>
          {stations.map((station, index) => (
            <li key={station.id} className={styles.item}>
              <a
                className={styles.link}
                href={`#${station.id}`}
                aria-current={index === current ? "location" : undefined}
              >
                <span className={styles.square}>
                  {String(index + 1).padStart(2, "0")}
                </span>{" "}
                <span className={styles.text}>
                  <span className={styles.title}>{station.title}</span>
                  {station.marker !== undefined && (
                    <LanguageTag
                      text={station.marker.text}
                      lang={station.marker.lang}
                      inline
                      className={styles.marker}
                    />
                  )}
                </span>
              </a>
            </li>
          ))}
        </ol>
        {/* The row's squares hide their titles, so it names the current one;
            a box kept free, not an empty paragraph, until scripts run. */}
        <div className={styles.current} aria-hidden="true">
          {stations[current]?.title}
        </div>
      </div>
    </nav>
  );
}
