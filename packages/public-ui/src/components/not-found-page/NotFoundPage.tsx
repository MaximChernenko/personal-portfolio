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
  /** The way back: the Homepage of the current Locale. */
  homeLink: NotFoundPageLink;
}

/**
 * The not-found page (EXPERIENCE.md Page compositions): the slim title band
 * with the H1, one line and the link back to the Homepage. The app renders
 * the persistent header before it and the footer after it. Static, no inline
 * style (CSP `style-src 'self'`).
 */
export function NotFoundPage({ heading, line, homeLink }: NotFoundPageProps) {
  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
      <TitleBand as="h1" variant="slim">
        {heading}
      </TitleBand>
      <div className={styles.column}>
        <p className={styles.line}>{line}</p>
        <p className={styles.links}>
          <a className={styles.link} href={homeLink.href}>
            {homeLink.label}
          </a>
        </p>
      </div>
    </main>
  );
}
