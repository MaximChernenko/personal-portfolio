import { clsx } from "clsx";
import { newTabAttributes } from "#components/level-nav";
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

export interface SiteHeaderLanguageSwitch {
  /** The same item in the other Locale (from the app's addressing function). */
  href: string;
  /** The target Locale; also the link's `lang`. */
  hreflang: string;
  /** The visible token in the target language, e.g. "УКР" or "EN". */
  token: string;
  /**
   * The accessible name in the target language, starting with `token`, e.g.
   * "УКР — Українська версія". The text after the token is visually hidden.
   */
  name: string;
}

export interface SiteHeaderProps {
  /** The Owner's display name; text, never an image. */
  name: string;
  /**
   * The name's language when it differs from the page's (an English
   * Fallback, story 13.1); absent otherwise.
   */
  nameLang?: string;
  /** Monogram on the signal plate; decorative, hidden from assistive tech. */
  monogram: string;
  /** Homepage path the identity links to. */
  homeHref: string;
  /**
   * The hidden note when the identity link opens in a new tab (CMS Preview,
   * story 8.8); absent on the public site.
   */
  homeNewTab?: string;
  /** Accessible name of the navigation landmark, e.g. "Primary". */
  navLabel: string;
  /** Only items with real destinations; the nav is omitted when empty. */
  items: readonly SiteHeaderNavItem[];
  /** The Language Switch to the other Locale, after the nav. */
  languageSwitch?: SiteHeaderLanguageSwitch;
}

/**
 * The persistent full header (DESIGN.md Header): identity link, a Primary nav
 * of page cells and header actions, then the Language Switch. One 72px row
 * from bp-medium, the switch 8px after Contact; below it row 1 holds identity
 * and actions, and a second row appears only when page cells or the switch
 * exist, the switch at its end. Static, no client JavaScript: the app records
 * an explicit switch through the `data-language-switch` hook.
 */
export function SiteHeader({
  name,
  nameLang,
  monogram,
  homeHref,
  homeNewTab,
  navLabel,
  items,
  languageSwitch,
}: SiteHeaderProps) {
  const cells = items.filter((item) => item.kind === "page");
  const actions = items.filter((item) => item.kind === "action");

  return (
    <header
      className={clsx(
        styles.header,
        cells.length > 0 && styles.hasCells,
        (cells.length > 0 || languageSwitch !== undefined) && styles.hasRow2,
      )}
    >
      <a
        className={styles.identity}
        href={homeHref}
        {...newTabAttributes(homeNewTab !== undefined)}
      >
        <span className={styles.monogram} aria-hidden="true">
          {monogram}
        </span>
        <span className={styles.name}>
          {nameLang === undefined ? name : <span lang={nameLang}>{name}</span>}
          {homeNewTab !== undefined && (
            <span className="visually-hidden"> {homeNewTab}</span>
          )}
        </span>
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
      {languageSwitch !== undefined && (
        <div className={styles.tools}>
          <a
            className={styles.languageSwitch}
            href={languageSwitch.href}
            hrefLang={languageSwitch.hreflang}
            lang={languageSwitch.hreflang}
            data-language-switch=""
          >
            {languageSwitch.token}
            <span className="visually-hidden">
              {languageSwitch.name.slice(languageSwitch.token.length)}
            </span>
          </a>
        </div>
      )}
    </header>
  );
}
