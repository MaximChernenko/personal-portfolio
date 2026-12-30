import { clsx } from "clsx";
import type { ReactNode } from "react";
import { ActionArrow } from "#components/action-arrow";
import { LanguageTag } from "#components/language-availability-indicator";
import { newTabAttributes } from "#components/level-nav";
import styles from "./ActionLink.module.scss";

export type ActionLinkVariant = "primary" | "secondary";

export interface ActionLinkProps {
  href: string;
  /** The visible label, e.g. "View work". */
  label: string;
  /** `primary` is a signal plate: one per page (DESIGN.md Signal plate). */
  variant: ActionLinkVariant;
  /**
   * What tells equal labels apart, after the label: visually hidden elements,
   * each hidden itself.
   */
  children?: ReactNode;
  /** The hidden note when it opens in a new tab (CMS Preview). */
  newTab?: string;
}

export interface DownloadLinkProps {
  href: string;
  /** The visible label, e.g. "Download CV". */
  label: string;
  /** What the file is, after the label, e.g. "PDF, 240 KB". */
  detail: string;
  /** The name the browser saves it under. */
  fileName: string;
  /** "англійською": the file is in another language than the page. */
  linkTag?: string;
}

/**
 * A public page's action (DESIGN.md Button): a link in the button's shape
 * with the drawn arrow, as a signal plate or a secondary button.
 */
export function ActionLink({
  href,
  label,
  variant,
  children,
  newTab,
}: ActionLinkProps) {
  return (
    <a
      className={clsx(styles.link, styles[variant])}
      href={href}
      {...newTabAttributes(newTab !== undefined)}
    >
      {label}
      <ActionArrow />
      {children}
      {newTab !== undefined && (
        <span className="visually-hidden"> {newTab}</span>
      )}
    </a>
  );
}

/**
 * A file to take away (story 20.3): always a secondary button, with its type
 * and size beside the label and the drawn arrow pointing down.
 */
export function DownloadLink({
  href,
  label,
  detail,
  fileName,
  linkTag,
}: DownloadLinkProps) {
  return (
    <a
      className={clsx(styles.link, styles.secondary)}
      href={href}
      download={fileName}
    >
      {/* One inline run, so a narrow page wraps it as text. */}
      <span className={styles.file}>
        {label} <span className={styles.detail}>{detail}</span>
        {linkTag !== undefined && <LanguageTag text={linkTag} inline />}
      </span>
      <ActionArrow direction="down" />
    </a>
  );
}
