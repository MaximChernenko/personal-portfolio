import { clsx } from "clsx";
import { AdrPort, type AdrLink, type AdrPortProps } from "#components/adr-port";
import styles from "./DecisionList.module.scss";

export interface DecisionListItem {
  title: string;
  rationale: string;
  /** The ADR that records the decision, if any. */
  adr?: AdrLink;
}

export interface DecisionListProps {
  items: readonly DecisionListItem[];
  /** The titles' and rationales' language. */
  lang: string;
  portLabels: AdrPortProps["labels"];
}

/**
 * The Key decisions of a case study (DESIGN.md Decision item, V2 frame 04a,
 * story 14.2): an ordered list, each item its title, rationale and ADR port.
 * The numeral, the wire and its node are decorative; from bp-medium the wire
 * joins the decision to its own port, below it the port sits under the
 * rationale. Pointing at, focusing or pressing the ADR link lights its wire
 * and edge, in colour only; the decision's own text is not interactive.
 */
export function DecisionList({ items, lang, portLabels }: DecisionListProps) {
  return (
    <ol className={styles.list}>
      {items.map((item, index) => (
        // Owner content may repeat a title: keyed by place.
        <li
          key={index}
          className={clsx(
            styles.item,
            item.adr === undefined && styles.unrecorded,
          )}
        >
          <span className={styles.numeral} aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <div className={styles.text} lang={lang}>
            <h3 className={styles.title}>{item.title}</h3>
            <p className={styles.rationale}>{item.rationale}</p>
          </div>
          <span className={styles.wire} aria-hidden="true" />
          <AdrPort adr={item.adr} labels={portLabels} className={styles.port} />
        </li>
      ))}
    </ol>
  );
}
