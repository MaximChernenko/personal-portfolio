import { clsx } from "clsx";
import type { ReactNode } from "react";
import type { RichText as RichTextDoc } from "@portfolio/contracts";
import type { AdrLink, AdrPortProps } from "#components/adr-port";
import { SectionRail, type SectionStation } from "#components/section-rail";
import {
  CommercialStatement,
  type CommercialStatementProps,
} from "#components/commercial-statement";
import { DecisionList, type DecisionListItem } from "#components/decision-list";
import {
  EvidenceBoard,
  type EvidenceBoardLabels,
  type EvidenceBoardRow,
} from "#components/evidence-board";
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
import { RelatedRecords } from "#components/related-records";
import {
  type HeadingLevel,
  RichText,
  type RichTextMedia,
} from "#components/rich-text";
import { RoleProblemPairs } from "#components/role-problem-pairs";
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
  /** The rail's and mobile TOC's name, e.g. "On this page" (story 14.2). */
  onThisPage: string;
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

/** The labels of a case study's sections (story 14.2). */
export interface CaseStudyLabels {
  problem: string;
  context: string;
  constraints: string;
  architecture: string;
  keyDecisions: string;
  evidence: string;
  port: AdrPortProps["labels"];
  board: EvidenceBoardLabels;
}

/** The Tier-2 part of a case study: one language for all of it (D3). */
export interface ProjectPageCaseStudyDetail {
  lang: string;
  /**
   * Only when the detail is in English on a page that is not: the boundary
   * notice before it, and its sections' station marker.
   */
  boundary?: ProjectPageLanguageNotice;
  constraints?: RichTextDoc;
  architecture?: RichTextDoc;
  keyDecisions: readonly DecisionListItem[];
  evidence: readonly EvidenceBoardRow[];
}

export interface ProjectPageCaseStudy {
  labels: CaseStudyLabels;
  problem: RichTextDoc;
  /** Only on a Commercial case study. */
  statement?: Pick<CommercialStatementProps, "text" | "lang">;
  detail?: ProjectPageCaseStudyDetail;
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
  /** The assets its rich text places, and their addressing (story 15.1). */
  media: RichTextMedia;
  /**
   * The whole-item English Fallback notice, given only when the render model
   * marks the page `fallback`; shown first in the content column.
   */
  languageNotice?: ProjectPageLanguageNotice;
  /** The case study (story 14.2); without one the page is a plain Project. */
  caseStudy?: ProjectPageCaseStudy;
  /** The Public ADRs by number, under their heading; absent without any. */
  records?: { heading: string; adrs: readonly AdrLink[] };
}

// A Project sits at IA level L2 (Home L0 › Work L1 › Project L2).
const PROJECT_LEVEL = 2;

// The level of the section headings the rich text renders under (§NN <h2>).
const SECTION_LEVEL = 2;

// Constraints and Architecture are <h3> parts of Context.
const PART_LEVEL = 3;

// A page of fewer numbered sections needs no table of contents.
const RAIL_MIN_SECTIONS = 3;

interface PageSection {
  id: string;
  heading: string;
  content: ReactNode;
}

/**
 * The Project page in the Engineered Megastructure V2 composition
 * (EXPERIENCE.md Project): level nav › Evidence Label chip and period ›
 * slim title band with the H1 › the English Fallback notice (only on a
 * fallback page) › the rail, beside or above them, when there are at least
 * three numbered sections › the numbered sections › the Public ADRs, if any.
 *
 * - A plain Project: §01 Summary › §02 Role › §03 Key outcomes › §04
 *   Technologies (only when there are any).
 * - A case study (story 14.2, V2 frames 04a and 05b): the Commercial
 *   statement (Commercial only) under the title, then §01 Summary
 *   with the Role/Problem pairs › Key outcomes › the boundary notice (only
 *   when the detail is in English on a Ukrainian page) › Context › Key
 *   decisions › Evidence › Technologies, each only when it has content.
 *
 * Rendered after the page's header and before the layout's footer, from one
 * Locale of a Project render model. Complete without JavaScript.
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
  media,
  languageNotice,
  caseStudy,
  records,
}: ProjectPageProps) {
  const text = (
    body: RichTextDoc,
    options: {
      lang?: string;
      level?: HeadingLevel;
      first?: boolean;
      className?: string;
    } = {},
  ) => (
    <RichText
      doc={body}
      lang={options.lang ?? lang}
      headingLevel={options.level ?? SECTION_LEVEL}
      newTab={labels.newTab}
      media={media}
      first={options.first}
      className={options.className}
    />
  );
  const outcomes: PageSection = {
    id: "project-key-outcomes",
    heading: labels.keyOutcomes,
    content: text(keyOutcomes),
  };
  const technologySections: PageSection[] =
    technologies.length === 0
      ? []
      : [
          {
            id: "project-technologies",
            heading: labels.technologies,
            content: <TechnologyList items={technologies} />,
          },
        ];

  const renderSection = (
    { id, heading, content }: PageSection,
    index: number,
  ) => (
    <section
      key={id}
      id={id}
      className={styles.section}
      aria-labelledby={`${id}-heading`}
    >
      <SectionHead index={index + 1} id={`${id}-heading`} heading={heading} />
      {content}
    </section>
  );
  const { detail, statement } = caseStudy ?? {};
  const intro: PageSection[] =
    caseStudy === undefined
      ? [
          {
            id: "project-summary",
            heading: labels.summary,
            content: text(summary, { first: true }),
          },
          { id: "project-role", heading: labels.role, content: text(role) },
          outcomes,
        ]
      : [
          {
            id: "project-summary",
            heading: labels.summary,
            content: (
              <>
                {text(summary, { first: true, className: styles.standfirst })}
                <div className={styles.pairs}>
                  <RoleProblemPairs
                    pairs={[
                      { key: labels.role, value: role },
                      {
                        key: caseStudy.labels.problem,
                        value: caseStudy.problem,
                      },
                    ]}
                    lang={lang}
                    headingLevel={SECTION_LEVEL}
                    newTab={labels.newTab}
                    media={media}
                  />
                </div>
              </>
            ),
          },
          outcomes,
        ];
  const details =
    caseStudy === undefined || detail === undefined
      ? []
      : detailSections(detail, caseStudy.labels, text);
  const marker =
    detail?.boundary === undefined
      ? undefined
      : { text: detail.boundary.plate, lang: detail.lang };
  // Every numbered section the page renders is a station, and no other.
  const stations: SectionStation[] = [
    ...intro.map((section) => ({ section, marker: undefined })),
    ...details.map((section) => ({ section, marker })),
    ...technologySections.map((section) => ({ section, marker: undefined })),
  ].map(({ section, marker }) => ({
    id: section.id,
    title: section.heading,
    marker,
  }));
  const hasRail = stations.length >= RAIL_MIN_SECTIONS;
  const body = details.map((section, index) =>
    renderSection(section, intro.length + index),
  );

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
          {statement !== undefined && (
            <CommercialStatement {...statement} className={styles.notice} />
          )}
          <div className={clsx(hasRail && styles.withRail)}>
            {hasRail && (
              <SectionRail label={labels.onThisPage} stations={stations} />
            )}
            <div className={styles.article}>
              {intro.map(renderSection)}
              {detail?.boundary === undefined ? (
                body
              ) : (
                <>
                  <LanguageAvailabilityIndicator
                    plate={detail.boundary.plate}
                    text={detail.boundary.text}
                    className={styles.tierNotice}
                  />
                  <div className={styles.englishBody}>{body}</div>
                </>
              )}
              {technologySections.map((section, index) =>
                renderSection(section, intro.length + details.length + index),
              )}
              {records !== undefined && records.adrs.length > 0 && (
                <RelatedRecords heading={records.heading} adrs={records.adrs} />
              )}
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

/** Context, Key decisions and Evidence, each only with content (LR-3). */
function detailSections(
  detail: ProjectPageCaseStudyDetail,
  labels: CaseStudyLabels,
  text: (
    body: RichTextDoc,
    options: { lang: string; level: HeadingLevel },
  ) => ReactNode,
): PageSection[] {
  const { lang, keyDecisions, evidence } = detail;
  const parts = [
    { heading: labels.constraints, body: detail.constraints },
    { heading: labels.architecture, body: detail.architecture },
  ].flatMap(({ heading, body }) =>
    body === undefined
      ? []
      : [
          <div key={heading} className={styles.part}>
            <h3 className={styles.partHeading}>{heading}</h3>
            {text(body, { lang, level: PART_LEVEL })}
          </div>,
        ],
  );
  const sections: PageSection[] = [];
  if (parts.length > 0) {
    sections.push({
      id: "project-context",
      heading: labels.context,
      content: parts,
    });
  }
  if (keyDecisions.length > 0) {
    sections.push({
      id: "project-key-decisions",
      heading: labels.keyDecisions,
      content: (
        <DecisionList
          items={keyDecisions}
          lang={lang}
          portLabels={labels.port}
        />
      ),
    });
  }
  if (evidence.length > 0) {
    sections.push({
      id: "project-evidence",
      heading: labels.evidence,
      content: (
        <EvidenceBoard
          rows={evidence}
          lang={lang}
          labels={labels.board}
          labelledBy="project-evidence-heading"
        />
      ),
    });
  }
  return sections;
}
