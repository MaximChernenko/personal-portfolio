import { LanguageTag } from "#components/language-availability-indicator";
import { newTabAttributes } from "#components/level-nav";
import styles from "./AdrPort.module.scss";

/** A link to one Public ADR, as every component that lists one takes it. */
export interface AdrLink {
  /** The visible id, e.g. "ADR-001". */
  id: string;
  href: string;
  title: string;
  /** The title's language. */
  lang: string;
  /** The "англійською" tag when the ADR is in English on a Ukrainian page. */
  tag?: string;
  /** The hidden note when the link opens in a new tab (CMS Preview). */
  newTab?: string;
}

export interface AdrPortProps {
  /** Absent: the decision has no ADR. */
  adr?: AdrLink;
  labels: {
    /** The decorative key above the id, e.g. "Record". */
    record: string;
    /** E.g. "No ADR". */
    none: string;
  };
  className?: string;
}

/**
 * The ADR port (DESIGN.md, V2 frame 04a, story 14.2): a chamfered link with
 * the ADR's id, whose accessible name adds the title from DOM text, in its
 * own language. Without an ADR it is plain muted text in a dashed rectangle:
 * no link, no chamfer, no hover.
 */
export function AdrPort({ adr, labels, className }: AdrPortProps) {
  if (adr === undefined) {
    return (
      <div className={className}>
        <p className={styles.none}>{labels.none}</p>
      </div>
    );
  }
  return (
    <div className={className}>
      <a
        className={styles.port}
        href={adr.href}
        {...newTabAttributes(adr.newTab !== undefined)}
      >
        <span className={styles.record} aria-hidden="true">
          {labels.record}
        </span>
        <span className={styles.id} aria-hidden="true">
          {adr.id} →
        </span>
        <span className="visually-hidden">{adr.id}: </span>
        <span className="visually-hidden" lang={adr.lang}>
          {adr.title}
        </span>
        {adr.tag !== undefined && (
          <>
            {" "}
            <LanguageTag text={adr.tag} />
          </>
        )}
        {adr.newTab !== undefined && (
          <span className="visually-hidden"> {adr.newTab}</span>
        )}
      </a>
    </div>
  );
}
