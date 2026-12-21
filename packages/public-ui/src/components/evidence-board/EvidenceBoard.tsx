import { ExternalLink } from "#components/external-link";
import { ExternalMarker } from "#components/external-marker";
import styles from "./EvidenceBoard.module.scss";

export interface EvidenceBoardRow {
  /** The type in the page's Locale, e.g. "Repository". */
  type: string;
  label: string;
  /** A validated `https:` resource. */
  href: string;
  /** Where the link goes, e.g. "github.com". */
  destination: string;
}

export interface EvidenceBoardLabels {
  /** The board's title and the evidence column, e.g. "Evidence". */
  evidence: string;
  type: string;
  destination: string;
  /** The visible marker, e.g. "External". */
  external: string;
  /** The hidden note in a link's name, e.g. "(external site)". */
  externalSite: string;
  newTab: string;
}

export interface EvidenceBoardProps {
  rows: readonly EvidenceBoardRow[];
  /** The rows' labels' language. */
  lang: string;
  labels: EvidenceBoardLabels;
  /** The id of the section heading that names the table. */
  labelledBy: string;
}

/**
 * The Evidence board (DESIGN.md, V2 frame 04a, story 14.2): a table of the
 * Owner's evidence rows on a sunken plate, its header strip on `band`.
 * Below bp-medium each row stacks. The layout changes the elements'
 * `display`, so every table role is stated and the semantics survive it.
 */
export function EvidenceBoard({
  rows,
  lang,
  labels,
  labelledBy,
}: EvidenceBoardProps) {
  return (
    <div className={styles.board}>
      {/* The section heading, repeated as the plate's sign. */}
      <p className={styles.strip} aria-hidden="true">
        {labels.evidence}
      </p>
      <table role="table" className={styles.table} aria-labelledby={labelledBy}>
        <thead role="rowgroup" className={styles.head}>
          <tr role="row" className={styles.row}>
            <th role="columnheader" scope="col">
              {labels.type}
            </th>
            <th role="columnheader" scope="col">
              {labels.evidence}
            </th>
            <th role="columnheader" scope="col">
              {labels.destination}
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup" className={styles.body}>
          {rows.map((row, index) => (
            <tr key={index} role="row" className={styles.row}>
              <td role="cell">
                <span className={styles.type}>{row.type}</span>
              </td>
              <th role="rowheader" scope="row" className={styles.evidence}>
                <ExternalLink
                  href={row.href}
                  newTab={labels.newTab}
                  className={styles.link}
                >
                  <span lang={lang}>{row.label}</span>
                  <span className="visually-hidden">
                    {" "}
                    {labels.externalSite}
                  </span>
                </ExternalLink>
              </th>
              <td role="cell" className={styles.destination}>
                <span className={styles.host}>{row.destination}</span>
                <ExternalMarker text={labels.external} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
