import type { RichText as RichTextDoc } from "@portfolio/contracts";
import {
  AdrSiblingNav,
  type AdrSiblingNavProps,
} from "#components/adr-sibling-nav";
import { LanguageAvailabilityIndicator } from "#components/language-availability-indicator";
import {
  LevelNav,
  type LevelNavAncestor,
  type RouteHref,
  type RouteOpensInNewTab,
} from "#components/level-nav";
import type { PeriodPoint } from "#components/period";
import { RichText, type RichTextMedia } from "#components/rich-text";
import { SectionHead } from "#components/section-head";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TitleBand } from "#components/title-band";
import styles from "./AdrPage.module.scss";

export interface AdrPageLabels {
  context: string;
  decision: string;
  alternatives: string;
  consequences: string;
  /** Visually hidden before the date, e.g. "Date:". */
  date: string;
  newTab: string;
}

export interface AdrPageProps {
  /** The visible id, e.g. "ADR-001". */
  id: string;
  /** The record's language: `"en"` for an English ADR on a Ukrainian page. */
  lang: string;
  title: string;
  date: PeriodPoint;
  context: RichTextDoc;
  decision: RichTextDoc;
  alternatives: RichTextDoc;
  consequences: RichTextDoc;
  labels: AdrPageLabels;
  levelNav: {
    label: string;
    levelKey: string;
    /** Home, Work and the Project. */
    ancestors: readonly LevelNavAncestor[];
  };
  siblings: AdrSiblingNavProps;
  routeHref: RouteHref;
  opensInNewTab?: RouteOpensInNewTab;
  /** The assets its rich text places, and their addressing (story 15.1). */
  media: RichTextMedia;
  /** Only when the record is in English on a page that is not. */
  languageNotice?: { plate: string; text: string };
}

// A Public ADR sits below its Project (Home L0 › Work L1 › Project L2).
const ADR_LEVEL = 3;

// The level of the section headings the rich text renders under.
const SECTION_LEVEL = 2;

/**
 * The page of one Public ADR (EXPERIENCE.md Public ADR, FR-11, story 14.2):
 * level nav › the language notice (an English record on a Ukrainian page) ›
 * the record header (id, date, title as the H1) › §01 Context › §02
 * Decision, the one framed plate › §03 Alternatives considered › §04
 * Consequences › the sibling nav. No status field. Complete without
 * JavaScript.
 */
export function AdrPage({
  id,
  lang,
  title,
  date,
  context,
  decision,
  alternatives,
  consequences,
  labels,
  levelNav,
  siblings,
  routeHref,
  opensInNewTab,
  media,
  languageNotice,
}: AdrPageProps) {
  const sections = [
    { id: "adr-context", heading: labels.context, body: context },
    {
      id: "adr-decision",
      heading: labels.decision,
      body: decision,
      className: styles.plate,
    },
    {
      id: "adr-alternatives",
      heading: labels.alternatives,
      body: alternatives,
    },
    {
      id: "adr-consequences",
      heading: labels.consequences,
      body: consequences,
    },
  ];
  return (
    <>
      <LevelNav
        label={levelNav.label}
        levelKey={levelNav.levelKey}
        ancestors={levelNav.ancestors}
        current={{ label: id, level: ADR_LEVEL }}
        routeHref={routeHref}
        opensInNewTab={opensInNewTab}
        newTab={labels.newTab}
      />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        {languageNotice !== undefined && (
          <div className={styles.column}>
            <LanguageAvailabilityIndicator
              plate={languageNotice.plate}
              text={languageNotice.text}
              className={styles.notice}
            />
          </div>
        )}
        <p className={styles.meta}>
          <span className={styles.id}>{id}</span>
          <span className={styles.date}>
            <span className="visually-hidden">{labels.date} </span>
            <time dateTime={date.dateTime}>{date.text}</time>
          </span>
        </p>
        <TitleBand as="h1" variant="slim" lang={lang}>
          {title}
        </TitleBand>
        <div className={styles.column}>
          {sections.map((section, index) => (
            <section
              key={section.id}
              className={styles.section}
              aria-labelledby={`${section.id}-heading`}
            >
              <SectionHead
                index={index + 1}
                id={`${section.id}-heading`}
                heading={section.heading}
              />
              <RichText
                doc={section.body}
                lang={lang}
                headingLevel={SECTION_LEVEL}
                newTab={labels.newTab}
                media={media}
                first={index === 0}
                className={section.className}
              />
            </section>
          ))}
          <AdrSiblingNav {...siblings} />
        </div>
      </main>
    </>
  );
}
