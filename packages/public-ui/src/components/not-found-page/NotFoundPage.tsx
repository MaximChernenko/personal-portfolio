import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TitleBand } from "#components/title-band";
import styles from "./NotFoundPage.module.scss";

export interface NotFoundPageLink {
  /** Visible link text, e.g. "Back to homepage" (localized by the app). */
  label: string;
  href: string;
}

export interface NotFoundPageProps {
  /** The page H1, e.g. "Page not found" (localized by the app). */
  heading: string;
  /** One line under the heading. */
  line: string;
  /**
   * The ways on, in the current Locale: the Homepage, then the Work index
   * (story 13.2).
   */
  links: readonly NotFoundPageLink[];
}

/**
 * The not-found page (EXPERIENCE.md Page compositions): the slim title band
 * with the H1, one line and the links to the Homepage and the Work index
 * (story 13.2). The app renders
 * the persistent header before it and the footer after it. Static, no inline
 * style (CSP `style-src 'self'`).
 */
export function NotFoundPage({ heading, line, links }: NotFoundPageProps) {
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
      <TitleBand as="h1" variant="slim">
        {heading}
      </TitleBand>
      <div className={styles.column}>
        <p className={styles.line}>{line}</p>
        <ul className={styles.links}>
          {links.map((link) => (
            <li key={link.href}>
              <a className={styles.link} href={link.href}>
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
