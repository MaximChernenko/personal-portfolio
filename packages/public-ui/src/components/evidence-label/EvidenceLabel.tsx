import type { EvidenceLabel as EvidenceLabelKind } from "@portfolio/contracts";
import { clsx } from "clsx";
import styles from "./EvidenceLabel.module.scss";

export interface EvidenceLabelProps {
  /**
   * Which label: its colour; the words carry the meaning (FR-9). Illustrative
   * marks an image inside the content, never a Project (story 15.1).
   */
  kind: EvidenceLabelKind | "illustrative";
  /** The label in the page's Locale, e.g. "Personal". */
  text: string;
  /** The visually hidden prefix, e.g. "Evidence label:". */
  prefix: string;
}

/**
 * The Evidence Label chip (DESIGN.md `evidence-label`, story 8.8): a 24px
 * `sm`-chamfered chip in label-mono 600 uppercase, its text, 1px outline and
 * 6px square in the label's colour (Personal `label-personal`, Commercial
 * `label-commercial`, Illustrative `ink-muted` with a dashed outline), read
 * with a hidden prefix. Never colour alone.
 */
export function EvidenceLabel({ kind, text, prefix }: EvidenceLabelProps) {
  return (
    <span className={clsx(styles.chip, styles[kind])}>
      <span className="visually-hidden">{prefix} </span>
      <span className={styles.square} aria-hidden="true" />
      {text}
    </span>
  );
}
