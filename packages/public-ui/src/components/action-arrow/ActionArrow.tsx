import { clsx } from "clsx";
import styles from "./ActionArrow.module.scss";

export interface ActionArrowProps {
  /** Placement and colour, from the composition. */
  className?: string;
}

/**
 * The arrow after a display-weight action ("View work", a Work index title;
 * DESIGN.md Button). Drawn, not the "→" character: the text face stops at
 * weight 600, too thin beside the 800 label. It scales with the label and
 * takes one em of the line, as the character did. Hovered, focused or pressed,
 * its host sends it a third of an em ahead, and two ticks of the measurement
 * scale mark where it stood (Owner, 2026-12-24). Decorative.
 */
export function ActionArrow({ className }: ActionArrowProps) {
  return (
    <svg
      className={clsx(styles.arrow, className)}
      viewBox="0 0 17 10"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="miter"
      aria-hidden="true"
      focusable="false"
    >
      <path className={styles.trail} d="M.5 3.25V6.75M3 2V8" />
      <path className={styles.mark} d="M.5 5H15M11.25 1.25L15 5L11.25 8.75" />
    </svg>
  );
}
