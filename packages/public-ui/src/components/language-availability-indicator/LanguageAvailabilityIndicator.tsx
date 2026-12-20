import { clsx } from "clsx";
import styles from "./LanguageAvailabilityIndicator.module.scss";

export interface LanguageAvailabilityIndicatorProps {
  /** The content language's token, e.g. "EN"; decorative. */
  plate: string;
  /** The notice in the page's Locale (localized by the app). */
  text: string;
  /**
   * Placement from the composition: margins only. The indicator sits inside
   * the page's content column (a wrapper's job); a class that sets its
   * width, padding or edge would make a page-specific variant.
   */
  className?: string;
}

/**
 * The Language Availability Indicator (DESIGN.md), whole-item English
 * Fallback notice form only (MVP): an informational note on a raised plate
 * with the boxed language plate, hidden from assistive tech, and the notice
 * text. No signal, warning or error styling. The Tier-2 boundary and link-tag
 * forms are Launch.
 */
export function LanguageAvailabilityIndicator({
  plate,
  text,
  className,
}: LanguageAvailabilityIndicatorProps) {
  return (
    <div role="note" className={clsx(styles.indicator, className)}>
      <span className={styles.plate} aria-hidden="true">
        {plate}
      </span>
      <p className={styles.text}>{text}</p>
    </div>
  );
}
