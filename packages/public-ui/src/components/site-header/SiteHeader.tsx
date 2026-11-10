import { clsx } from "clsx";
import styles from "./SiteHeader.module.scss";

export interface SiteHeaderNavItem {
  /** Visible label (localized by the app). */
  label: string;
  /** A real, working destination: a built page or an existing fragment. */
  href: string;
  /**
   * `page`: a nav cell (Work, Profile). `action`: a header control drawn as a
   * secondary button (Contact).
   */
  kind: "page" | "action";
  /** `page` on the exact page, `true` on a section ancestor (page cells only). */
  current?: "page" | "true";
}

export interface SiteHeaderProps {
  /** The Owner's display name; text, never an image. */
  name: string;
  /** Monogram on the signal plate; decorative, hidden from assistive tech. */
  monogram: string;
  /** Homepage path the identity links to. */
  homeHref: string;
  /** Accessible name of the navigation landmark, e.g. "Primary". */
  navLabel: string;
  /** Only items with real destinations; the nav is omitted when empty. */
  items: readonly SiteHeaderNavItem[];
}

/**
 * The persistent full header (DESIGN.md Header): identity link, then a
 * Primary nav of page cells and header actions. One 72px row from bp-medium;
 * below it row 1 holds identity and actions, and a second row appears only
 * when page cells exist. Static, no client JavaScript.
 */
export function SiteHeader({
  name,
  monogram,
  homeHref,
  navLabel,
  items,
}: SiteHeaderProps) {
  const cells = items.filter((item) => item.kind === "page");
  const actions = items.filter((item) => item.kind === "action");

  return (
    <header
      className={clsx(styles.header, cells.length > 0 && styles.hasCells)}
    >
      <a className={styles.identity} href={homeHref}>
        <span className={styles.monogram} aria-hidden="true">
          {monogram}
        </span>
        <span className={styles.name}>{name}</span>
      </a>
      {items.length > 0 && (
        <nav className={styles.nav} aria-label={navLabel}>
          {cells.length > 0 && (
            <ul className={styles.cells}>
              {cells.map((item) => (
                <li key={item.href}>
                  <a
                    className={styles.cell}
                    href={item.href}
                    aria-current={item.current}
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {actions.length > 0 && (
            <ul className={styles.actions}>
              {actions.map((item) => (
                <li key={item.href}>
                  <a className={styles.action} href={item.href}>
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </nav>
      )}
    </header>
  );
}
