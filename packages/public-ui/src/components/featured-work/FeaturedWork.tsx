import type { RichText as RichTextDoc } from "@portfolio/contracts";
import { clsx } from "clsx";
import { ActionLink } from "#components/action-link";
import { AdrPort, type AdrLink, type AdrPortProps } from "#components/adr-port";
import {
  EvidenceLabel,
  type EvidenceLabelProps,
} from "#components/evidence-label";
import { LanguageTag } from "#components/language-availability-indicator";
import { newTabAttributes } from "#components/level-nav";
import { RichText } from "#components/rich-text";
import { TickScale } from "#components/tick-scale";
import styles from "./FeaturedWork.module.scss";

/** One featured Project, from its public render model. */
export interface FeaturedProject {
  /** The Project's slug: the platform's stable key. */
  slug: string;
  /** The content's language: `"en"` for an English Fallback Project. */
  lang: string;
  title: string;
  /** The Owner's summary, whole, as authored. */
  summary: RichTextDoc;
  evidenceLabel: EvidenceLabelProps;
  /** E.g. "Case study · 5 ADRs"; absent when it holds neither. */
  availability?: string;
  /** The "англійською" tag of an English Fallback Project (FR-14). */
  linkTag?: string;
  /** The ports it shows: its first ADRs by number; may be empty. */
  adrs: readonly AdrLink[];
  /**
   * The Project page, which the title links to as well, and the label of the
   * action: "Read case study" or "View project".
   */
  action: { href: string; label: string; newTab?: string };
}

export interface FeaturedWorkProps {
  /** E.g. "Featured work". */
  heading: string;
  /** In the Owner's order; never empty. */
  projects: readonly FeaturedProject[];
  /** The key above a platform's ports, e.g. "Decision records". */
  recordsLabel: string;
  portLabels: AdrPortProps["labels"];
  /** The hidden note on a rich-text link to another site. */
  newTab: string;
}

const HEADING_ID = "home-featured-heading";

// Platform titles are <h3>; a summary's authored subheadings render below.
const PLATFORM_LEVEL = 3;

/**
 * The Homepage's featured Projects (story 14.3; DESIGN.md Featured platform,
 * V2 frames 02 and 03): one equal plate per Project, one under another, each
 * its Evidence Label and what it holds, the title as a link (as in V2),
 * summary, ADR ports on a wire and the action, both to its page. Only the first action is a signal plate (D2). The
 * numeral, the wire and its node are decorative. From bp-max a plate is V2's
 * one row, with the columns shared by every plate (on a Ukrainian page with
 * English ADRs the link sits under the ports); narrower, the ports and the
 * link follow the text; below bp-medium there is no wire.
 */
export function FeaturedWork({
  heading,
  projects,
  recordsLabel,
  portLabels,
  newTab,
}: FeaturedWorkProps) {
  // Ports with a language tag are a third wider: the link then goes under
  // them, so the text keeps its width.
  const tagged = projects.some(({ adrs }) =>
    adrs.some(({ tag }) => tag !== undefined),
  );
  return (
    <section className={styles.featured} aria-labelledby={HEADING_ID}>
      <div className={styles.head}>
        <h2 id={HEADING_ID} className={styles.heading}>
          {heading}
        </h2>
        <TickScale variant="inline" className={styles.scale} />
      </div>
      <ol className={clsx(styles.platforms, tagged && styles.tagged)}>
        {projects.map((project, index) => (
          <li key={project.slug} className={styles.platform}>
            <div className={styles.lead}>
              <span className={styles.numeral} aria-hidden="true">
                {String(index + 1).padStart(2, "0")}
              </span>
              <p className={styles.meta}>
                <EvidenceLabel {...project.evidenceLabel} />
                {project.availability !== undefined && (
                  <span className={styles.availability}>
                    {project.availability}
                  </span>
                )}
              </p>
            </div>
            <h3 className={styles.title}>
              <a
                className={styles.titleLink}
                href={project.action.href}
                {...newTabAttributes(project.action.newTab !== undefined)}
              >
                <span className={styles.name} lang={project.lang}>
                  {project.title}
                </span>
                {project.linkTag !== undefined && (
                  <LanguageTag text={project.linkTag} inline />
                )}
                {project.action.newTab !== undefined && (
                  <span className="visually-hidden">
                    {" "}
                    {project.action.newTab}
                  </span>
                )}
              </a>
            </h3>
            <RichText
              doc={project.summary}
              lang={project.lang}
              headingLevel={PLATFORM_LEVEL}
              newTab={newTab}
              // The Overview's text only (Owner decision D5).
              media={null}
              className={styles.summary}
            />
            <div className={styles.side}>
              {project.adrs.length > 0 && (
                <div className={styles.records}>
                  <p className={styles.recordsLabel}>{recordsLabel}</p>
                  <ul className={styles.ports}>
                    {project.adrs.map((adr) => (
                      <li key={adr.id} className={styles.port}>
                        <AdrPort adr={adr} labels={portLabels} />
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className={styles.action}>
                <ActionLink
                  href={project.action.href}
                  label={project.action.label}
                  variant={index === 0 ? "primary" : "secondary"}
                  newTab={project.action.newTab}
                >
                  <span className="visually-hidden"> — </span>
                  <span className="visually-hidden" lang={project.lang}>
                    {project.title}
                  </span>
                  {project.linkTag !== undefined && (
                    <span className="visually-hidden"> {project.linkTag}</span>
                  )}
                </ActionLink>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
