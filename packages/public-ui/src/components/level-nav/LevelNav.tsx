import type { RouteRef } from "@portfolio/contracts";
import { clsx } from "clsx";
import styles from "./LevelNav.module.scss";

/**
 * Resolves a typed internal address to its href (AD-24). The app supplies it:
 * the public site its canonical paths, Preview its own (AD-13). A plain
 * function prop, because Server Components cannot read React context.
 */
export type RouteHref = (ref: RouteRef) => string;

export interface LevelNavAncestor {
  /** The ancestor page; its href comes only from `routeHref`. */
  ref: RouteRef;
  /** Visible label, e.g. "Home" (localized by the app). */
  label: string;
  /** IA level of the page (Home = 0), shown as its L-code. */
  level: number;
}

export interface LevelNavCurrent {
  /** The current page's label, e.g. the Project title. Never truncated. */
  label: string;
  /** The label's language when it may differ from the page's. */
  lang?: string;
  level: number;
}

export interface LevelNavProps {
  /** Accessible name of the landmark, e.g. "Breadcrumb". */
  label: string;
  /** Decorative key before the cells, e.g. "Level". */
  levelKey: string;
  /** Ancestors from Home down to the parent, in order. */
  ancestors: readonly LevelNavAncestor[];
  current: LevelNavCurrent;
  routeHref: RouteHref;
}

// IA levels L0–L4: the compact form's decorative scale has one cell each.
const LEVELS = 5;

/**
 * The level nav (DESIGN.md Level nav, EXPERIENCE.md Component Patterns): the
 * breadcrumb drawn as a 34px (minimum) scale strip under the header. Ancestors
 * are links; the current page carries `aria-current="page"`. L-codes, the
 * "Level" key, the compact "‹" and the scale are decorative and hidden from
 * assistive tech. Below bp-medium it shows only "‹ parent | current". No label
 * is truncated: the current label wraps instead.
 */
export function LevelNav({
  label,
  levelKey,
  ancestors,
  current,
  routeHref,
}: LevelNavProps) {
  const parentIndex = ancestors.length - 1;

  return (
    <nav className={styles.levelNav} aria-label={label}>
      <span className={styles.key} aria-hidden="true">
        {levelKey}
      </span>
      <ol className={styles.list}>
        {ancestors.map((ancestor, index) => (
          <li
            key={index}
            className={clsx(
              styles.cell,
              index !== parentIndex && styles.distant,
            )}
          >
            <a className={styles.link} href={routeHref(ancestor.ref)}>
              {/* One inline run, so its spaces survive the flex link. */}
              <span>
                <span className={styles.back} aria-hidden="true">
                  {"‹\u00a0"}
                </span>
                <span aria-hidden="true">L{ancestor.level} </span>
                {ancestor.label}
              </span>
            </a>
          </li>
        ))}
        <li className={clsx(styles.cell, styles.current)}>
          <span aria-current="page">
            <span aria-hidden="true">L{current.level} </span>
            <span lang={current.lang}>{current.label}</span>
          </span>
        </li>
      </ol>
      <span className={styles.scale} aria-hidden="true">
        {Array.from({ length: LEVELS }, (_, level) => (
          <i
            key={level}
            className={clsx(
              styles.scaleCell,
              level === current.level && styles.scaleCurrent,
            )}
          />
        ))}
      </span>
    </nav>
  );
}
