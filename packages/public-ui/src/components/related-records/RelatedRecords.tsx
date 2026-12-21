import type { AdrLink } from "#components/adr-port";
import { LanguageTag } from "#components/language-availability-indicator";
import { newTabAttributes } from "#components/level-nav";
import styles from "./RelatedRecords.module.scss";

export interface RelatedRecordsProps {
  /** E.g. "Related records". */
  heading: string;
  /** The Project's Public ADRs by number; never empty. */
  adrs: readonly AdrLink[];
}

const HEADING_ID = "project-records-heading";

/**
 * The Related records at the end of a Project page (DESIGN.md, story 14.2):
 * every Public ADR of the Project, its id and title in one link. The caller
 * renders it only when there are any.
 */
export function RelatedRecords({ heading, adrs }: RelatedRecordsProps) {
  return (
    <section className={styles.records} aria-labelledby={HEADING_ID}>
      <h2 id={HEADING_ID} className={styles.heading}>
        {heading}
      </h2>
      <ul className={styles.list}>
        {adrs.map((adr) => (
          <li key={adr.id} className={styles.row}>
            <a
              className={styles.link}
              href={adr.href}
              {...newTabAttributes(adr.newTab !== undefined)}
            >
              <span className={styles.id}>{adr.id}</span>{" "}
              <span className={styles.title}>
                <span lang={adr.lang}>{adr.title}</span>
                {adr.tag !== undefined && (
                  <>
                    {" "}
                    <LanguageTag text={adr.tag} />
                  </>
                )}
                {adr.newTab !== undefined && (
                  <span className="visually-hidden"> {adr.newTab}</span>
                )}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
