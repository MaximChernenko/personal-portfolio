import type { RouteRef } from "@portfolio/contracts";
import { clsx } from "clsx";
import styles from "./LevelNav.module.scss";

/**
 * Resolves a typed internal address to its href (AD-24). The app supplies it:
 * the public site its canonical paths, Preview its own (AD-13). A plain
 * function prop, because Server Components cannot read React context.
 */
export type RouteHref = (ref: RouteRef) => string;

/**
 * Whether a ref's link opens in a new tab (story 8.8): CMS Preview's links
 * that leave the previewed item for the live site; never on the site itself.
 */
export type RouteOpensInNewTab = (ref: RouteRef) => boolean;

export interface LevelNavAncestor {
  /** The ancestor page; its href comes only from `routeHref`. */
  ref: RouteRef;
  /** Visible label, e.g. "Home" (localized by the app). */
  label: string;
  /**
   * The language of an authored label, a Project title above its ADR (story
   * 14.2). Unlike the site's own short labels, it may wrap.
   */
  lang?: string;
  /** IA level of the page (Home = 0), shown as its L-code. */
  level: number;
}

export interface LevelNavCurrent {
  /** The current page's label, e.g. the Project title. Never truncated. */
  label: string;
  /**
   * The language of an authored label, a Project title, as an ancestor's;
   * absent for the site's own labels and an ADR id, which stay on one line.
   */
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
  /** Absent on the public site: every link stays in the tab. */
  opensInNewTab?: RouteOpensInNewTab;
  /** The hidden note of a link that opens in a new tab, in the page's Locale. */
  newTab?: string;
}

// IA levels L0–L4: the compact form's decorative scale has one cell each.
const LEVELS = 5;

/**
 * The level nav (DESIGN.md Level nav, EXPERIENCE.md Component Patterns): the
 * breadcrumb drawn as a 34px (minimum) scale strip under the header. Ancestors
 * are links; the current page carries `aria-current="page"`. L-codes, the
 * "Level" key, the compact "‹" and the scale are decorative and hidden from
 * assistive tech. Below bp-medium it shows only "‹ parent | current". No label
 * is truncated: a Project title, wherever it is, wraps in the space the other
 * cells leave, and they keep their own width.
 */
export function LevelNav({
  label,
  levelKey,
  ancestors,
  current,
  routeHref,
  opensInNewTab,
  newTab,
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
              ancestor.lang !== undefined && styles.title,
            )}
          >
            <a
              className={styles.link}
              href={routeHref(ancestor.ref)}
              {...newTabAttributes(opensInNewTab?.(ancestor.ref) === true)}
            >
              {/* One inline run, so its spaces survive the flex link. */}
              <span>
                <span className={styles.back} aria-hidden="true">
                  {"‹\u00a0"}
                </span>
                <span aria-hidden="true">L{ancestor.level} </span>
                {ancestor.lang === undefined ? (
                  ancestor.label
                ) : (
                  <span lang={ancestor.lang}>{ancestor.label}</span>
                )}
                {opensInNewTab?.(ancestor.ref) === true && (
                  <span className="visually-hidden"> {newTab}</span>
                )}
              </span>
            </a>
          </li>
        ))}
        <li
          className={clsx(
            styles.cell,
            styles.current,
            current.lang !== undefined && styles.title,
          )}
        >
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

/** A new-tab link's attributes (as ExternalLink's), or none. */
export function newTabAttributes(newTab: boolean) {
  return newTab
    ? ({ target: "_blank", rel: "noopener noreferrer" } as const)
    : {};
}
