import { clsx } from "clsx";
import type { ReactNode } from "react";
import { ActionArrow } from "#components/action-arrow";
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
