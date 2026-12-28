import type { ReactNode } from "react";
import { clsx } from "clsx";
import {
  ContactDisclosure,
  type ContactDisclosureProps,
} from "#components/contact-disclosure";
import { newTabAttributes } from "#components/level-nav";
import { ThemeAction, ThemeSwitch } from "#components/theme-switch";
import { HeaderBar } from "./HeaderBar";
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
  /** What the control is for, in the page's language, e.g. "Language". */
  label: string;
  /** The page's own language: its Locale, token and name, as the target's. */
  current: { hreflang: string; token: string; name: string };
}

/** The compact bar's Menu, on narrow screens (story 17.2). */
export interface SiteHeaderMenu {
  /** The button's name, e.g. "Menu". */
  label: string;
  /** The sheet's id. */
  id: string;
  /** The language of these strings: the page's. */
  lang: string;
  /** What the Language Switch does, e.g. "Switch to Ukrainian". */
  switchLanguage: string;
  /** What the Theme switch does, by the theme it leads to. */
  switchToLight: string;
  switchToDark: string;
}

export interface SiteHeaderProps {
  /** The Owner's display name; text, never an image. */
  name: string;
  /** The end of `name` the compact bar shows; the whole of a one-word name. */
  surname: string;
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
  menu: SiteHeaderMenu;
}

/**
 * The persistent header (DESIGN.md Header, V2 frames 06a, 06b, 06c and 05a):
 * identity link, the Primary nav of page cells (Work, Profile), the Contact
 * disclosure, then the Language Switch and the Theme switch (story 17.1). One
 * 72px row while the header is wide enough for it; narrower, row 1 holds the
 * identity and Contact, and row 2 the cells, then the two switches. Once it
 * has scrolled away it becomes the compact bar (./HeaderBar, story 17.2).
 *
 * The keyboard follows the visual order in both layouts, so Contact is
 * rendered in both of its places and CSS draws one of them; every other
 * control exists once. The app records an explicit switch through the
 * `data-language-switch` hook.
 */
export function SiteHeader({
  name,
  surname,
  nameLang,
  monogram,
  homeHref,
  homeNewTab,
  navLabel,
  cells,
  contact,
  languageSwitch,
  themeSwitch,
  menu,
}: SiteHeaderProps) {
  const hasCells = cells.length > 0;
  const hasTools = languageSwitch !== undefined || themeSwitch !== undefined;
  const given = name.endsWith(surname)
    ? name.slice(0, name.length - surname.length)
    : "";
  const themeAction = (
    <ThemeAction toLight={menu.switchToLight} toDark={menu.switchToDark} />
  );
  return (
    <HeaderBar
      menuLabel={menu.label}
      menuId={menu.id}
      identity={
        <a
          className={styles.identity}
          href={homeHref}
          {...newTabAttributes(homeNewTab !== undefined)}
        >
          <span className={styles.monogram} aria-hidden="true">
            {monogram}
          </span>
          <span className={styles.name} lang={nameLang}>
            {given !== "" && <span className={styles.given}>{given}</span>}
            {name.slice(given.length)}
          </span>
          {homeNewTab !== undefined && (
            <span className="visually-hidden"> {homeNewTab}</span>
          )}
        </a>
      }
      narrowContact={
        contact !== undefined && (
          <div className={styles.narrowContact}>
            <ContactDisclosure {...contact} />
          </div>
        )
      }
      links={
        hasCells || hasTools || contact !== undefined ? (
          <>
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
                        <span className={styles.cellLabel}>{cell.label}</span>
                        {cell.newTab !== undefined && (
                          <span className="visually-hidden">
                            {" "}
                            {cell.newTab}
                          </span>
                        )}
                      </a>
                    </li>
                  ))}
                </ul>
              </nav>
            )}
            {contact !== undefined && (
              <div className={styles.wideContact}>
                <ContactDisclosure
                  {...contact}
                  panelId={`${contact.panelId}-wide`}
                />
              </div>
            )}
            {hasTools && (
              <div className={styles.tools}>
                {languageSwitch !== undefined && (
                  <div className={styles.setting}>
                    <SettingText>{menu.switchLanguage}</SettingText>
                    <LanguageSwitch {...languageSwitch}>
                      <SettingName lang={menu.lang}>
                        {menu.switchLanguage}
                      </SettingName>
                    </LanguageSwitch>
                  </div>
                )}
                {themeSwitch !== undefined && (
                  <div className={styles.setting}>
                    <SettingText>{themeAction}</SettingText>
                    <ThemeSwitch label={themeSwitch}>
                      <SettingName lang={menu.lang}>{themeAction}</SettingName>
                    </ThemeSwitch>
                  </div>
                )}
              </div>
            )}
          </>
        ) : undefined
      }
    />
  );
}

/** Always in this order, so neither side moves when the language changes. */
const LANGUAGE_ORDER = ["en", "uk"];

/**
 * EN / УКР (story 19.2): the page's language is a filled segment, plain text
 * and marked as current; the other is the link to the same page in it.
 */
function LanguageSwitch({
  href,
  hreflang,
  token,
  name,
  label,
  current,
  children,
}: SiteHeaderLanguageSwitch & { children: ReactNode }) {
  const rest = (option: { token: string; name: string }) => (
    <span className="visually-hidden">
      {option.name.slice(option.token.length)}
    </span>
  );
  const segments = [
    <span
      key={current.hreflang}
      className={clsx(styles.language, styles.currentLanguage)}
      lang={current.hreflang}
      aria-current="true"
    >
      {current.token}
      {rest(current)}
    </span>,
    <a
      key={hreflang}
      className={clsx(styles.language, styles.otherLanguage)}
      href={href}
      hrefLang={hreflang}
      lang={hreflang}
      data-language-switch=""
    >
      {token}
      {rest({ token, name })}
      {children}
    </a>,
  ];
  return (
    <div className={styles.languageSwitch} role="group" aria-label={label}>
      {LANGUAGE_ORDER.indexOf(hreflang) === 0 ? segments.reverse() : segments}
    </div>
  );
}

/**
 * What a setting does, drawn beside its control in the Menu only. The control
 * says it itself (`SettingName`).
 */
function SettingText({ children }: { children: ReactNode }) {
  return (
    <p className={styles.settingText} aria-hidden="true">
      {children}
    </p>
  );
}

/**
 * The same words at the end of the control's name, in the Menu only, so the
 * text a reader sees beside it also names it (WCAG 2.5.3).
 */
function SettingName({
  lang,
  children,
}: {
  lang: string;
  children: ReactNode;
}) {
  return (
    <span className={clsx("visually-hidden", styles.settingName)} lang={lang}>
      {" "}
      {children}
    </span>
  );
}
