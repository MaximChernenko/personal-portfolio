import type { MouseEventHandler } from "react";
import styles from "./SkipLink.module.scss";

/** The id of the page's `main`; the skip link and every page composition share it. */
export const MAIN_CONTENT_ID = "main";

export interface SkipLinkProps {
  /** Visible label, e.g. "Skip to content" (localized by the app). */
  label: string;
  /**
   * For an app that moves the focus itself (the CMS, whose editors guard the
   * browser's history); absent, the browser follows the anchor.
   */
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}

/**
 * First focusable element of every page (WCAG 2.4.1): it moves to the page's
 * `main` (MAIN_CONTENT_ID). Hidden until focused, then shown at the top of the
 * page as a secondary button on surface-raised.
 */
export function SkipLink({ label, onClick }: SkipLinkProps) {
  return (
    <a
      className={styles.skipLink}
      href={`#${MAIN_CONTENT_ID}`}
      onClick={onClick}
    >
      {label}
    </a>
  );
}
