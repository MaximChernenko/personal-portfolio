import { clsx } from "clsx";
import styles from "./CommercialStatement.module.scss";

export interface CommercialStatementProps {
  text: string;
  /** The text's language when it may differ from the page's. */
  lang?: string;
  /** Placement from the composition: margins only. */
  className?: string;
}

/**
 * The Commercial statement note (DESIGN.md, FR-9, story 14.2): a calm framed
 * note directly under the title of a Commercial case study. Plain text: no
 * redaction clichés, no warning colour.
 */
export function CommercialStatement({
  text,
  lang,
  className,
}: CommercialStatementProps) {
  return (
    <div role="note" className={clsx(styles.note, className)}>
      <p lang={lang}>{text}</p>
    </div>
  );
}
