import type { ReactNode } from "react";
import type { RichText as RichTextDoc } from "@portfolio/contracts";
import {
  EvidenceLabel,
  type EvidenceLabelProps,
} from "#components/evidence-label";
import { LanguageAvailabilityIndicator } from "#components/language-availability-indicator";
import {
  LevelNav,
  type LevelNavAncestor,
  type RouteHref,
  type RouteOpensInNewTab,
} from "#components/level-nav";
import { RichText } from "#components/rich-text";
import { Period, type PeriodPoint, type PeriodValue } from "#components/period";
import { SectionHead } from "#components/section-head";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TechnologyList } from "#components/technology-list";
import { TitleBand } from "#components/title-band";
import styles from "./ProjectPage.module.scss";

export interface ProjectPageLabels {
  /** Section heading, e.g. "Summary" (localized by the app). */
  summary: string;
  role: string;
  keyOutcomes: string;
  /** The technologies section heading (story 8.8). */
  technologies: string;
  /** Visually hidden note on a link that opens in a new tab. */
  newTab: string;
}

/** One end of a Project period (story 8.8). */
export type ProjectPagePeriodPoint = PeriodPoint;

/** A Project period (story 8.8), as the Owner supplied it. */
export type ProjectPagePeriod = PeriodValue;

export interface ProjectPageLevelNav {
  /** Accessible name of the breadcrumb landmark, e.g. "Breadcrumb". */
  label: string;
  /** Decorative key before the cells, e.g. "Level". */
  levelKey: string;
  /** From Home down to the Project's parent. */
  ancestors: readonly LevelNavAncestor[];
}

export interface ProjectPageLanguageNotice {
  /** The content language's token, e.g. "EN"; decorative. */
  plate: string;
  /** The notice in the page's Locale. */
  text: string;
}

export interface ProjectPageProps {
  /**
   * The content's language (the render model's `lang`), set on the title, the
   * current breadcrumb label and the section bodies. On an English Fallback
   * page it is `"en"` while the document and the UI labels keep the page's
   * Locale.
   */
  lang: string;
  /** The Project title: the page's H1 and the current breadcrumb label. */
  title: string;
  summary: RichTextDoc;
  role: RichTextDoc;
  keyOutcomes: RichTextDoc;
  /** The Evidence Label chip above the title (story 8.8). */
  evidenceLabel: EvidenceLabelProps;
  /** Beside the Evidence Label; omitted when the Owner supplied none. */
  period?: ProjectPagePeriod;
  /** In the Owner's order; the section is omitted when there are none. */
  technologies: readonly string[];
  labels: ProjectPageLabels;
  levelNav: ProjectPageLevelNav;
  /** The app's addressing function: the only source of internal hrefs. */
  routeHref: RouteHref;
  /** CMS Preview's links that leave the item open in a new tab (story 8.8). */
  opensInNewTab?: RouteOpensInNewTab;
  /**
   * The whole-item English Fallback notice, given only when the render model
   * marks the page `fallback`; shown first in the content column.
   */
  languageNotice?: ProjectPageLanguageNotice;
}

// A Project sits at IA level L2 (Home L0 › Work L1 › Project L2).
const PROJECT_LEVEL = 2;

// The level of the section headings the rich text renders under (§NN <h2>).
const SECTION_LEVEL = 2;

/**
 * The Project page in the Engineered Megastructure V2 composition
 * (EXPERIENCE.md Project): level nav › Evidence Label chip and period ›
 * slim title band with the H1 › the English Fallback notice (only on a
 * fallback page) › §01 Summary › §02 Role › §03 Key outcomes › §04
 * Technologies (only when there are any), each under a V2 section header
 * with its body at the reading width. Rendered after the page's header and
 * before the layout's footer, from one Locale of a Project render model. No
 * related records or media (Launch).
 */
export function ProjectPage({
  lang,
  title,
  summary,
  role,
  keyOutcomes,
  evidenceLabel,
  period,
  technologies,
  labels,
  levelNav,
  routeHref,
  opensInNewTab,
  languageNotice,
}: ProjectPageProps) {
  const text = (body: RichTextDoc) => (
    <RichText
      doc={body}
      lang={lang}
      headingLevel={SECTION_LEVEL}
      newTab={labels.newTab}
    />
  );
  const sections: { id: string; heading: string; content: ReactNode }[] = [
    { id: "project-summary", heading: labels.summary, content: text(summary) },
    { id: "project-role", heading: labels.role, content: text(role) },
    {
      id: "project-key-outcomes",
      heading: labels.keyOutcomes,
      content: text(keyOutcomes),
    },
  ];
  if (technologies.length > 0) {
    sections.push({
      id: "project-technologies",
      heading: labels.technologies,
      content: <TechnologyList items={technologies} />,
    });
  }

  return (
    <>
      <LevelNav
        label={levelNav.label}
        levelKey={levelNav.levelKey}
        ancestors={levelNav.ancestors}
        current={{ label: title, lang, level: PROJECT_LEVEL }}
        routeHref={routeHref}
        opensInNewTab={opensInNewTab}
        newTab={labels.newTab}
      />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        <p className={styles.meta}>
          <EvidenceLabel {...evidenceLabel} />
          {period !== undefined && (
            <Period period={period} className={styles.period} />
          )}
        </p>
        <TitleBand as="h1" variant="slim" lang={lang}>
          {title}
        </TitleBand>
        <div className={styles.column}>
          {languageNotice !== undefined && (
            <LanguageAvailabilityIndicator
              plate={languageNotice.plate}
              text={languageNotice.text}
              className={styles.notice}
            />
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
        </div>
      </main>
    </>
  );
}
