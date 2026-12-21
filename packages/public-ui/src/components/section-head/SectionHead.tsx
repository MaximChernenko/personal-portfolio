import { TickScale } from "#components/tick-scale";
import styles from "./SectionHead.module.scss";

export interface SectionHeadProps {
  /** The section's place on the page, from 1: its decorative §NN key. */
  index: number;
  /** The heading's id, which the section is labelled by. */
  id: string;
  heading: string;
}

/**
 * The V2 section header (`.sec-h`; the Project page, story 8.8, and the
 * Profile page, story 13.2): the decorative §NN key in label-mono, the
 * `<h2>` in heading-section and a tick scale filling the rest of the row,
 * aligned on their bottom edges.
 */
export function SectionHead({ index, id, heading }: SectionHeadProps) {
  return (
    <div className={styles.sectionHead}>
      <span className={styles.sectionKey} aria-hidden="true">
        §{String(index).padStart(2, "0")}
      </span>
      <h2 id={id} className={styles.heading}>
        {heading}
      </h2>
      <TickScale variant="inline" className={styles.sectionScale} />
    </div>
  );
}
