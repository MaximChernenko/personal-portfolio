import type { RichText as RichTextDoc } from "@portfolio/contracts";
import { ActionArrow } from "#components/action-arrow";
import {
  EvidenceLabel,
  type EvidenceLabelProps,
} from "#components/evidence-label";
import { LanguageTag } from "#components/language-availability-indicator";
import {
  LevelNav,
  type LevelNavAncestor,
  newTabAttributes,
  type RouteHref,
  type RouteOpensInNewTab,
} from "#components/level-nav";
import { Period, type PeriodValue } from "#components/period";
import { RichText } from "#components/rich-text";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TitleBand } from "#components/title-band";
import styles from "./WorkIndex.module.scss";

export interface WorkIndexRow {
  /** The Project's slug: the row's stable key. */
  slug: string;
  /** The Project page in this Locale. */
  href: string;
  /** The hidden note when the link opens in a new tab (CMS Preview). */
  newTab?: string;
  /** The content's language: `"en"` for an English Fallback Project. */
  lang: string;
  title: string;
  /** The Owner's summary, as authored. */
  summary: RichTextDoc;
  evidenceLabel: EvidenceLabelProps;
  /** Only when the Owner supplied one. */
  period?: PeriodValue;
  /**
   * The "англійською" tag at a link to an English Fallback Project in the
   * Ukrainian UI (FR-14); absent otherwise.
   */
  linkTag?: string;
  /**
   * What the Project holds beyond its summary, e.g. "Case study · 3 ADRs"
   * (story 14.2); absent when it holds neither.
   */
  availability?: string;
}

export interface WorkIndexProps {
  /** The H1, e.g. "Work". */
  heading: string;
  /** In the export's Work order, which is kept; may be empty. */
  rows: readonly WorkIndexRow[];
  /** The one plain line shown when no Project is published. */
  empty: string;
  /** The page's Locale's hidden note on a rich-text link to another site. */
  newTab: string;
  levelNav: {
    label: string;
    levelKey: string;
    ancestors: readonly LevelNavAncestor[];
  };
  routeHref: RouteHref;
  opensInNewTab?: RouteOpensInNewTab;
}

// The Work index sits at IA level L1 (Home L0 › Work L1).
const WORK_LEVEL = 1;

// Row titles are <h2>; a summary's authored subheadings render below them.
const ROW_LEVEL = 2;

/**
 * The Work index (story 13.2; EXPERIENCE.md Work index row, DESIGN.md
 * work-row): the level nav (Home › Work), the slim title band with the H1,
 * then one list of the published Projects in the export's order. Each row:
 * the Evidence Label chip, the period (only when supplied) in code-mono and
 * the case-study and ADR availability (story 14.2), the title link in display-plate with a persistent arrow at its
 * right edge (refinement 2026-12-21), and the Owner's summary in
 * rich text; rows divided by `line`. No ranking numbers, no sorting
 * controls. With no Project, one plain line and no list.
 */
export function WorkIndex({
  heading,
  rows,
  empty,
  newTab,
  levelNav,
  routeHref,
  opensInNewTab,
}: WorkIndexProps) {
  return (
    <>
      <LevelNav
        label={levelNav.label}
        levelKey={levelNav.levelKey}
        ancestors={levelNav.ancestors}
        current={{ label: heading, level: WORK_LEVEL }}
        routeHref={routeHref}
        opensInNewTab={opensInNewTab}
        newTab={newTab}
      />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
        <TitleBand as="h1" variant="slim">
          {heading}
        </TitleBand>
        <div className={styles.column}>
          {rows.length === 0 ? (
            <p className={styles.empty}>{empty}</p>
          ) : (
            <ul className={styles.rows}>
              {rows.map((row) => (
                <li key={row.slug} className={styles.row}>
                  <div className={styles.lead}>
                    <p className={styles.meta}>
                      <EvidenceLabel {...row.evidenceLabel} />
                      {row.period !== undefined && (
                        <Period period={row.period} className={styles.period} />
                      )}
                      {row.availability !== undefined && (
                        <span className={styles.availability}>
                          {row.availability}
                        </span>
                      )}
                    </p>
                    <h2 className={styles.title}>
                      <a
                        className={styles.link}
                        href={row.href}
                        {...newTabAttributes(row.newTab !== undefined)}
                      >
                        <span className={styles.label}>
                          <span className={styles.name} lang={row.lang}>
                            {row.title}
                          </span>
                          {row.linkTag !== undefined && (
                            <LanguageTag text={row.linkTag} inline />
                          )}
                        </span>
                        <ActionArrow className={styles.arrow} />
                        {row.newTab !== undefined && (
                          <span className="visually-hidden"> {row.newTab}</span>
                        )}
                      </a>
                    </h2>
                  </div>
                  <RichText
                    doc={row.summary}
                    lang={row.lang}
                    headingLevel={ROW_LEVEL}
                    newTab={newTab}
                    // The Overview's text only (Owner decision D5).
                    media={null}
                    className={styles.summary}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </main>
    </>
  );
}
