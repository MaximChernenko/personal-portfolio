import {
  ActionLink,
  DownloadLink,
  type DownloadLinkProps,
} from "#components/action-link";
import { ContactPlate, type ContactPlateRow } from "#components/contact-plate";
import {
  FeaturedWork,
  type FeaturedWorkProps,
} from "#components/featured-work";
import { LanguageAvailabilityIndicator } from "#components/language-availability-indicator";
import { ReadoutBay, type ReadoutBayProps } from "#components/readout-bay";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TickScale } from "#components/tick-scale";
import { TitleBand } from "#components/title-band";
import styles from "./HomePage.module.scss";

/** One Contact plate row (story 8.8). */
export type HomeContactRow = ContactPlateRow;

export interface HomeContact {
  /** Heading of the Contact plate, e.g. "Contact". */
  heading: string;
  /** Only rows the Owner supplied; the plate is omitted when empty. */
  rows: readonly HomeContactRow[];
  /** Visually hidden note on an `https:` link, e.g. "(opens in a new tab)". */
  newTab: string;
}

/** "View work" (story 13.2, D1). */
export interface HomeAction {
  href: string;
  label: string;
  /** The hidden note when it opens in a new tab (CMS Preview). */
  newTab?: string;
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
  /** The English Fallback notice, under the readout, only with `lang`. */
  languageNotice?: { plate: string; text: string };
  /**
   * The readout bay docked under the title band (story 13.2); absent when
   * the Profile has neither primary expertise nor Experience.
   */
  readout?: ReadoutBayProps;
  contact?: HomeContact;
  /** The featured Projects (story 14.3); absent when nothing is featured. */
  featured?: FeaturedWorkProps;
  /** "View work" (story 13.2, D1): always a primary action (story 20.3). */
  viewWork?: HomeAction;
  /** The CV (story 20.3), after "View work"; absent when none is published. */
  cv?: DownloadLinkProps;
}

/**
 * The Launch Homepage composition (story 13.2; Engineered Megastructure V2
 * frames 02 and 05a, no Launch effects): tick rule › H1 name › full-bleed
 * title band with the professional title › the readout bay docked under it
 * › the English Fallback notice › the introduction beside the Contact plate
 * › the featured platforms (story 14.3) › "View work" and the CV, always a
 * secondary button (story 20.3). Signal plates: the monogram, the bay tab, the
 * first platform's link and "View work" (DESIGN.md Signal plate, the Homepage
 * exception). The app renders the persistent
 * header before it and the footer after it.
 */
export function HomePage({
  name,
  professionalTitle,
  introduction = [],
  lang,
  languageNotice,
  readout,
  contact,
  featured,
  viewWork,
  cv,
}: HomePageProps) {
  const paragraphs = introduction.filter((text) => text.trim() !== "");
  const words = name.trim().split(/\s+/);
  const hasFeatured = featured !== undefined && featured.projects.length > 0;
  const hasContact = contact !== undefined && contact.rows.length > 0;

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
        {readout !== undefined && (
          <div className={styles.bayColumn}>
            <ReadoutBay {...readout} />
          </div>
        )}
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
              <ContactPlate
                heading={contact.heading}
                headingId="home-contact-heading"
                rows={contact.rows}
                newTab={contact.newTab}
                className={styles.contact}
              />
            )}
          </div>
        )}
        {hasFeatured && (
          <div className={styles.featured}>
            <FeaturedWork {...featured} />
          </div>
        )}
        {(viewWork !== undefined || cv !== undefined) && (
          <p className={styles.actions}>
            {viewWork !== undefined && (
              <ActionLink {...viewWork} variant="primary" />
            )}
            {cv !== undefined && <DownloadLink {...cv} />}
          </p>
        )}
      </main>
    </>
  );
}
