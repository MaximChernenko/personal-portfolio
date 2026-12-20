import { Fragment } from "react";
import { ExternalLink } from "#components/external-link";
import { LanguageAvailabilityIndicator } from "#components/language-availability-indicator";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TickScale } from "#components/tick-scale";
import { TitleBand } from "#components/title-band";
import styles from "./HomePage.module.scss";

export interface HomeContactRow {
  /** Row key, e.g. "Email" (localized by the app). */
  key: string;
  /** `mailto:` or `https:` destination. */
  href: string;
  /** Visible link text, e.g. the address or `github.com/…`. */
  text: string;
}

export interface HomeContact {
  /** Heading of the Contact plate, e.g. "Contact". */
  heading: string;
  /** Only rows the Owner supplied; the plate is omitted when empty. */
  rows: readonly HomeContactRow[];
  /** Visually hidden note on an `https:` link, e.g. "(opens in a new tab)". */
  newTab: string;
}

export interface HomePageProps {
  /** The Owner's display name: the page's H1. */
  name: string;
  /** Professional title, set in the title band. */
  professionalTitle: string;
  /**
   * The introduction, one string per paragraph (story 8.8); omitted when not
   * supplied or empty.
   */
  introduction?: readonly string[];
  /**
   * The identity's language when the page shows it in another one (a
   * whole-item English Fallback, story 13.1), set on the name, title and
   * introduction; absent otherwise.
   */
  lang?: string;
  /** The English Fallback notice, under the title band, only with `lang`. */
  languageNotice?: { plate: string; text: string };
  contact?: HomeContact;
}

// Lets a narrow plate wrap an email address before its "@" instead of
// mid-domain; overflow-wrap stays the last resort.
function breakBeforeAt(text: string) {
  return text.split(/(?=@)/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/**
 * The static MVP Homepage (Engineered Megastructure V2, no Launch effects):
 * tick rule › H1 name › full-bleed title band › introduction and Contact
 * plate.
 * The app renders the persistent header before it and the footer after it.
 */
export function HomePage({
  name,
  professionalTitle,
  introduction = [],
  lang,
  languageNotice,
  contact,
}: HomePageProps) {
  const paragraphs = introduction.filter((text) => text.trim() !== "");
  const words = name.trim().split(/\s+/);
  const hasContact = contact !== undefined && contact.rows.length > 0;
  const contactHeadingId = "home-contact-heading";

  return (
    <>
      <TickScale />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        <div className={styles.hero}>
          <h1 className={styles.name} lang={lang}>
            {words.map((word, index) => (
              <span key={index}>
                {word}
                {index < words.length - 1 ? " " : null}
              </span>
            ))}
          </h1>
        </div>
        <TitleBand lang={lang}>{professionalTitle}</TitleBand>
        {languageNotice !== undefined && (
          // In the content column, as on a Project page: the indicator keeps
          // its own measure, padding and plate (refinement 2026-12-20).
          <div className={styles.noticeColumn}>
            <LanguageAvailabilityIndicator
              plate={languageNotice.plate}
              text={languageNotice.text}
              className={styles.notice}
            />
          </div>
        )}
        {(paragraphs.length > 0 || hasContact) && (
          <div className={styles.sub}>
            {paragraphs.length > 0 && (
              <div className={styles.lede} lang={lang}>
                {/* Owner content may repeat a paragraph: keyed by place. */}
                {paragraphs.map((text, index) => (
                  <p key={index}>{text}</p>
                ))}
              </div>
            )}
            {hasContact && (
              <section
                className={styles.contact}
                aria-labelledby={contactHeadingId}
              >
                <div className={styles.contactHead}>
                  <h2 id={contactHeadingId} className={styles.contactHeading}>
                    {contact.heading}
                  </h2>
                  <TickScale variant="inline" className={styles.contactScale} />
                </div>
                <dl className={styles.plate}>
                  {contact.rows.map((row) => (
                    <div key={row.href} className={styles.row}>
                      <dt className={styles.key}>{row.key}</dt>
                      <dd className={styles.value}>
                        <ExternalLink
                          className={styles.link}
                          href={row.href}
                          newTab={contact.newTab}
                        >
                          {breakBeforeAt(row.text)}
                        </ExternalLink>
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          </div>
        )}
      </main>
    </>
  );
}
