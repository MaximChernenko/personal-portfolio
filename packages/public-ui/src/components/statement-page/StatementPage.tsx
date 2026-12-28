import { ContactPlate, type ContactPlateRow } from "#components/contact-plate";
import {
  LevelNav,
  type LevelNavAncestor,
  type RouteHref,
} from "#components/level-nav";
import { SectionHead } from "#components/section-head";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TitleBand } from "#components/title-band";
import styles from "./StatementPage.module.scss";

export interface StatementSection {
  /** Its heading's id stem, unique on the page. */
  id: string;
  heading: string;
  paragraphs?: readonly string[];
  items?: readonly string[];
}

export interface StatementPageProps {
  /** The page's H1. */
  title: string;
  /** Under the title, e.g. "Last updated: 28 December 2026". */
  updated: string;
  intro: string;
  sections: readonly StatementSection[];
  /** The Contact plate at the end; absent when there is no contact. */
  contact?: { heading: string; rows: readonly ContactPlateRow[] };
  /** The hidden note on a link to another site. */
  newTab: string;
  levelNav: {
    label: string;
    levelKey: string;
    ancestors: readonly LevelNavAncestor[];
  };
  routeHref: RouteHref;
}

// A statement sits at IA level L1 (Home L0 › Accessibility L1).
const STATEMENT_LEVEL = 1;

/**
 * A page of the site's own words (the accessibility statement, FR-43, story
 * 19.2), in the Profile page's language: level nav › slim title band ›
 * its date and introduction › numbered sections of text and lists ›
 * the Contact plate.
 */
export function StatementPage({
  title,
  updated,
  intro,
  sections,
  contact,
  newTab,
  levelNav,
  routeHref,
}: StatementPageProps) {
  return (
    <>
      <LevelNav
        label={levelNav.label}
        levelKey={levelNav.levelKey}
        ancestors={levelNav.ancestors}
        current={{ label: title, level: STATEMENT_LEVEL }}
        routeHref={routeHref}
        newTab={newTab}
      />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        <TitleBand as="h1" variant="slim">
          {title}
        </TitleBand>
        <div className={styles.column}>
          <p className={styles.updated}>{updated}</p>
          <p className={styles.text}>{intro}</p>
          {sections.map(({ id, heading, paragraphs, items }, index) => (
            <section
              key={id}
              className={styles.section}
              aria-labelledby={`${id}-heading`}
            >
              <SectionHead
                index={index + 1}
                id={`${id}-heading`}
                heading={heading}
              />
              {paragraphs?.map((text) => (
                <p key={text} className={styles.text}>
                  {text}
                </p>
              ))}
              {items !== undefined && (
                <ul className={styles.list}>
                  {items.map((text) => (
                    <li key={text} className={styles.text}>
                      {text}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
          {contact !== undefined && contact.rows.length > 0 && (
            <ContactPlate
              heading={contact.heading}
              headingId="statement-contact-heading"
              rows={contact.rows}
              newTab={newTab}
              className={styles.contact}
            />
          )}
        </div>
      </main>
    </>
  );
}
