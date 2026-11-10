import styles from "./SkipLink.module.scss";

/** The id of the page's `main`; the skip link and every page composition share it. */
export const MAIN_CONTENT_ID = "main";

export interface SkipLinkProps {
  /** Visible label, e.g. "Skip to content" (localized by the app). */
  label: string;
  /** Id of the element to skip to. Defaults to the page's `main`. */
  targetId?: string;
}

/**
 * First focusable element of every page (WCAG 2.4.1). Hidden until focused,
 * then shown at the top of the page as a secondary button on surface-raised.
 */
export function SkipLink({ label, targetId = MAIN_CONTENT_ID }: SkipLinkProps) {
  return (
    <a className={styles.skipLink} href={`#${targetId}`}>
      {label}
    </a>
  );
}
