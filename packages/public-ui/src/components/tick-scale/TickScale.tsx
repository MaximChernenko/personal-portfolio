import { clsx } from "clsx";
import styles from "./TickScale.module.scss";

export interface TickScaleProps {
  /**
   * `page`: a full-bleed rule whose major ticks are inset to the page content
   * column (the Homepage rule under the header). `inline`: fills its container,
   * majors from the first pixel (beside a label).
   */
  variant?: "page" | "inline";
  className?: string;
}

/**
 * The shared measurement-scale motif (DESIGN.md Tick scale): minor `line`
 * ticks every 8px, major `line-strong` ticks every 80px. Identity, never
 * information, so it is hidden from assistive tech.
 */
export function TickScale({ variant = "page", className }: TickScaleProps) {
  return (
    <div
      className={clsx(styles.tickScale, styles[variant], className)}
      aria-hidden="true"
    />
  );
}
