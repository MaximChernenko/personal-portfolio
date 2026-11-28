import type { RichText } from "@portfolio/contracts";
import { LanguageAvailabilityIndicator } from "#components/language-availability-indicator";
import {
  LevelNav,
  type LevelNavAncestor,
  type RouteHref,
} from "#components/level-nav";
import { MAIN_CONTENT_ID } from "#components/skip-link";
import { TickScale } from "#components/tick-scale";
import { TitleBand } from "#components/title-band";
import styles from "./ProjectPage.module.scss";

export interface ProjectPageLabels {
  /** Section heading, e.g. "Summary" (localized by the app). */
  summary: string;
  role: string;
  keyOutcomes: string;
}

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
  summary: RichText;
  role: RichText;
  keyOutcomes: RichText;
  labels: ProjectPageLabels;
  levelNav: ProjectPageLevelNav;
  /** The app's addressing function: the only source of internal hrefs. */
  routeHref: RouteHref;
  /**
   * The whole-item English Fallback notice, given only when the render model
   * marks the page `fallback`; shown first in the content column.
   */
  languageNotice?: ProjectPageLanguageNotice;
}

// A Project sits at IA level L2 (Home L0 › Work L1 › Project L2).
const PROJECT_LEVEL = 2;

/**
 * Rich text as React text nodes: one paragraph per non-empty paragraph node;
 * an empty paragraph (`{ "type": "paragraph" }`) renders nothing. Text is
 * never parsed as HTML and never becomes a link (AD-18).
 */
function RichTextBody({ doc, lang }: { doc: RichText; lang: string }) {
  return doc.content.map((paragraph, index) =>
    paragraph.content ? (
      <p key={index} className={styles.paragraph} lang={lang}>
        {paragraph.content.map((node) => node.text).join("")}
      </p>
    ) : null,
  );
}

/**
 * The MVP Project page in the Engineered Megastructure V2 composition: level
 * nav › slim title band with the H1 › the English Fallback notice (only on a
 * fallback page) › §01 Summary › §02 Role › §03 Key outcomes, each under a V2
 * section header with its body at the reading measure. Rendered after the
 * page's header and before the layout's footer, from one Locale of a Project
 * render model. No Evidence Label, technologies, period or related records
 * (Launch).
 */
export function ProjectPage({
  lang,
  title,
  summary,
  role,
  keyOutcomes,
  labels,
  levelNav,
  routeHref,
  languageNotice,
}: ProjectPageProps) {
  const sections = [
    { id: "project-summary", heading: labels.summary, body: summary },
    { id: "project-role", heading: labels.role, body: role },
    {
      id: "project-key-outcomes",
      heading: labels.keyOutcomes,
      body: keyOutcomes,
    },
  ];

  return (
    <>
      <LevelNav
        label={levelNav.label}
        levelKey={levelNav.levelKey}
        ancestors={levelNav.ancestors}
        current={{ label: title, lang, level: PROJECT_LEVEL }}
        routeHref={routeHref}
      />
      <main id={MAIN_CONTENT_ID} tabIndex={-1} className={styles.main}>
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
          {sections.map(({ id, heading, body }, index) => (
            <section
              key={id}
              className={styles.section}
              aria-labelledby={`${id}-heading`}
            >
              <div className={styles.sectionHead}>
                <span className={styles.sectionKey} aria-hidden="true">
                  §{String(index + 1).padStart(2, "0")}
                </span>
                <h2 id={`${id}-heading`} className={styles.heading}>
                  {heading}
                </h2>
                <TickScale variant="inline" className={styles.sectionScale} />
              </div>
              <RichTextBody doc={body} lang={lang} />
            </section>
          ))}
        </div>
      </main>
    </>
  );
}
