import styles from "./ExternalMarker.module.scss";

export interface ExternalMarkerProps {
  /** The marker's word in the page's Locale, e.g. "External". */
  text: string;
}

/**
 * The External marker (DESIGN.md, story 14.2): "External ↗" in a line-strong
 * box beside a link to another website. Hidden from assistive tech, because
 * the link's own name says "(external site)".
 */
export function ExternalMarker({ text }: ExternalMarkerProps) {
  return (
    <span className={styles.marker} aria-hidden="true">
      {text} ↗
    </span>
  );
}
