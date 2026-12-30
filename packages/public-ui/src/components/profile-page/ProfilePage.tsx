import { clsx } from "clsx";
import type { ReactNode } from "react";
import type { RichText as RichTextDoc } from "@portfolio/contracts";
import { DownloadLink, type DownloadLinkProps } from "#components/action-link";
import { ContactPlate, type ContactPlateRow } from "#components/contact-plate";
import { LanguageAvailabilityIndicator } from "#components/language-availability-indicator";
import {
  LevelNav,
  type LevelNavAncestor,
  type RouteHref,
  type RouteOpensInNewTab,
} from "#components/level-nav";
import { Period, type PeriodValue } from "#components/period";
import { RichText, type RichTextMedia } from "#components/rich-text";
import { SectionHead } from "#components/section-head";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TechnologyList } from "#components/technology-list";
import { TitleBand } from "#components/title-band";
import styles from "./ProfilePage.module.scss";

export interface ProfilePageExperience {
  role: string;
  /** The employer as the public site names it (Anonymized: the descriptor). */
  employer: string;
  period: PeriodValue;
  summary: RichTextDoc;
}

export interface ProfilePageSkillGroup {
  name: string;
  /** In the Owner's order; never empty. */
  skills: readonly string[];
}

export interface ProfilePageEducation {
  institution: string;
  qualification: string;
  period?: PeriodValue;
}

interface KeyValue {
  key: string;
  value: string;
}

export interface ProfilePageProps {
  /**
   * The content's language (the Profile's `lang`): `"en"` on an English
   * Fallback, while the document and the UI labels keep the page's Locale.
   */
  lang: string;
  /** The Owner's name: the page's H1. */
  name: string;
  /** The lead pairs: the professional title, then primary expertise. */
  professionalTitle: KeyValue;
  primaryExpertise?: KeyValue;
  /** The CV (story 20.3), under the lead; absent when none is published. */
  cv?: DownloadLinkProps;
  /** Each section is given only when it has entries (LR-3, FR-7). */
  experience?: {
    heading: string;
    entries: readonly ProfilePageExperience[];
  };
  skills?: { heading: string; groups: readonly ProfilePageSkillGroup[] };
  education?: { heading: string; entries: readonly ProfilePageEducation[] };
  /** The Contact plate; absent when the Profile has no contact. */
  contact?: { heading: string; rows: readonly ContactPlateRow[] };
  /** The whole-item English Fallback notice, only on a fallback page. */
  languageNotice?: { plate: string; text: string };
  /** The page's Locale's hidden note on a link to another site. */
  newTab: string;
  levelNav: {
    label: string;
    levelKey: string;
    ancestors: readonly LevelNavAncestor[];
    /** The current level's label, e.g. "Profile". */
    current: string;
  };
  routeHref: RouteHref;
  opensInNewTab?: RouteOpensInNewTab;
  /** The assets its rich text places, and their addressing (story 15.1). */
  media: RichTextMedia;
}

// The Profile sits at IA level L1 (Home L0 › Profile L1).
const PROFILE_LEVEL = 1;

// Entry titles are <h3> under the §NN <h2>; a summary's authored
// subheadings render below them.
const ENTRY_LEVEL = 3;

/**
 * The Profile page (story 13.2, D4 and D5; EXPERIENCE.md Profile), in the
 * Engineered Megastructure V2 language of the Project page, with no cards:
 * level nav (Home › Profile) › slim title band with the name as H1 › the
 * English Fallback notice (only on a fallback page) › the lead pairs
 * (professional title, primary expertise) under a frame rule › the CV, a
 * secondary button (story 20.3) › §NN
 * Experience (reverse-chronological), Skills (groups of chips in the
 * Owner's order) and Education, each only when it has entries, as ruled
 * ledger rows with the period in a key column from bp-medium › the
 * Contact plate. The introduction is not repeated (FR-2).
 */
export function ProfilePage({
  lang,
  name,
  professionalTitle,
  primaryExpertise,
  cv,
  experience,
  skills,
  education,
  contact,
  languageNotice,
  newTab,
  levelNav,
  routeHref,
  opensInNewTab,
  media,
}: ProfilePageProps) {
  const sections: { id: string; heading: string; content: ReactNode }[] = [];
  if (experience !== undefined && experience.entries.length > 0) {
    sections.push({
      id: "profile-experience",
      heading: experience.heading,
      content: (
        <ol className={styles.ledger}>
          {experience.entries.map((entry, index) => (
            // Owner content may repeat an entry: keyed by place.
            <li key={index} className={styles.entry}>
              <h3 className={styles.entryTitle} lang={lang}>
                {entry.role}
              </h3>
              <p className={styles.employer} lang={lang}>
                {entry.employer}
              </p>
              <p className={styles.aside}>
                <Period period={entry.period} className={styles.period} />
              </p>
              <RichText
                doc={entry.summary}
                lang={lang}
                headingLevel={ENTRY_LEVEL}
                newTab={newTab}
                media={media}
                className={styles.body}
              />
            </li>
          ))}
        </ol>
      ),
    });
  }
  if (skills !== undefined && skills.groups.length > 0) {
    sections.push({
      id: "profile-skills",
      heading: skills.heading,
      content: (
        <ul className={styles.ledger}>
          {skills.groups.map((group, index) => (
            <li key={index} className={styles.group}>
              <h3 className={styles.groupName} lang={lang}>
                {group.name}
              </h3>
              <div className={styles.body} lang={lang}>
                <TechnologyList items={group.skills} />
              </div>
            </li>
          ))}
        </ul>
      ),
    });
  }
  if (education !== undefined && education.entries.length > 0) {
    sections.push({
      id: "profile-education",
      heading: education.heading,
      content: (
        <ul className={styles.ledger}>
          {education.entries.map((entry, index) => (
            <li key={index} className={clsx(styles.entry, styles.noBody)}>
              <h3 className={styles.entryTitle} lang={lang}>
                {entry.institution}
              </h3>
              <p className={styles.employer} lang={lang}>
                {entry.qualification}
              </p>
              {entry.period !== undefined && (
                <p className={styles.aside}>
                  <Period period={entry.period} className={styles.period} />
                </p>
              )}
            </li>
          ))}
        </ul>
      ),
    });
  }

  return (
    <>
      <LevelNav
        label={levelNav.label}
        levelKey={levelNav.levelKey}
        ancestors={levelNav.ancestors}
        current={{ label: levelNav.current, level: PROFILE_LEVEL }}
        routeHref={routeHref}
        opensInNewTab={opensInNewTab}
        newTab={newTab}
      />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        <TitleBand as="h1" variant="slim" lang={lang}>
          {name}
        </TitleBand>
        <div className={styles.column}>
          {languageNotice !== undefined && (
            <LanguageAvailabilityIndicator
              plate={languageNotice.plate}
              text={languageNotice.text}
              className={styles.notice}
            />
          )}
          <dl className={styles.lead}>
            {[professionalTitle, primaryExpertise].map(
              (pair) =>
                pair !== undefined && (
                  <div key={pair.key} className={styles.pair}>
                    <dt className={styles.pairKey}>{pair.key}</dt>
                    <dd className={styles.pairValue} lang={lang}>
                      {pair.value}
                    </dd>
                  </div>
                ),
            )}
          </dl>
          {cv !== undefined && (
            <p className={styles.cv}>
              <DownloadLink {...cv} />
            </p>
          )}
          {sections.map(({ id, heading, content }, index) => (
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
              {content}
            </section>
          ))}
          {contact !== undefined && contact.rows.length > 0 && (
            <ContactPlate
              heading={contact.heading}
              headingId="profile-contact-heading"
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
