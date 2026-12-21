import { clsx } from "clsx";
import {
  ContactDisclosure,
  type ContactDisclosureProps,
} from "#components/contact-disclosure";
import { newTabAttributes } from "#components/level-nav";
import { ThemeSwitch } from "#components/theme-switch";
import styles from "./SiteHeader.module.scss";

export interface SiteHeaderNavItem {
  /** Visible label (localized by the app), e.g. "Work". */
  label: string;
  /** A real, working destination: a built page. */
  href: string;
  /** `page` on the exact page, `true` within its section (a Project). */
  current?: "page" | "true";
  /**
   * The hidden note when the cell opens in a new tab (CMS Preview's links
   * to the live site, story 13.2); absent on the public site.
   */
  newTab?: string;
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
  /**
   * The page cells, Work then Profile (story 13.2); the nav is omitted when
   * there are none.
   */
  cells: readonly SiteHeaderNavItem[];
  /** The Contact disclosure; absent when the Profile has no contact. */
  contact?: ContactDisclosureProps;
  /** The Language Switch to the other Locale, after the nav. */
  languageSwitch?: SiteHeaderLanguageSwitch;
  /** The Theme switch's fixed name, after the Language Switch. */
  themeSwitch?: string;
}

/**
 * The persistent full header (DESIGN.md Header, V2 frames 06a and 05a):
 * identity link, the Primary nav of page cells (Work, Profile), the Contact
 * disclosure, then the Language Switch and the Theme switch (story 17.1).
 * One 72px row from bp-medium; below it row 1 holds the identity and
 * Contact, and row 2 the cells, then the two switches at its end, in their
 * own grid column so nothing overlaps (story 13.2). The header is
 * positioned so the Contact panel opens under it. The app records an
 * explicit switch through the `data-language-switch` hook.
 */
export function SiteHeader({
  name,
  nameLang,
  monogram,
  homeHref,
  homeNewTab,
  navLabel,
  cells,
  contact,
  languageSwitch,
  themeSwitch,
}: SiteHeaderProps) {
  const hasCells = cells.length > 0;
  const hasTools = languageSwitch !== undefined || themeSwitch !== undefined;
  return (
    <header
      className={clsx(
        styles.header,
        hasCells && styles.hasCells,
        (hasCells || hasTools) && styles.hasRow2,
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
      {hasCells && (
        <nav className={styles.nav} aria-label={navLabel}>
          <ul className={styles.cells}>
            {cells.map((cell) => (
              <li key={cell.label}>
                <a
                  className={styles.cell}
                  href={cell.href}
                  aria-current={cell.current}
                  {...newTabAttributes(cell.newTab !== undefined)}
                >
                  {cell.label}
                  {cell.newTab !== undefined && (
                    <span className="visually-hidden"> {cell.newTab}</span>
                  )}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {contact !== undefined && (
        <div className={styles.contact}>
          <ContactDisclosure {...contact} />
        </div>
      )}
      {hasTools && (
        <div className={styles.tools}>
          {languageSwitch !== undefined && (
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
          )}
          {themeSwitch !== undefined && <ThemeSwitch label={themeSwitch} />}
        </div>
      )}
    </header>
  );
}
