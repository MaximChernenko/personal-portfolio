// An action over the corner of a picture (story 20.3; DESIGN.md Media field, CV
// field): a 44px target with a smaller solid plate in it, so its icon reads on
// anything, and a tooltip. The control itself, a button or a link with its
// name, is `render`; where it stands is the caller's.
import { Tooltip, TooltipAnchor, TooltipProvider } from "@ariakit/react";
import { clsx } from "clsx";
import type { ReactElement, ReactNode } from "react";
import styles from "./IconAction.module.scss";

export function IconAction({
  tip,
  icon,
  destructive = false,
  className,
  render,
}: {
  /** The action in a word; the control's own name says of what. */
  readonly tip: string;
  readonly icon: ReactNode;
  readonly destructive?: boolean;
  readonly className?: string;
  readonly render: ReactElement;
}) {
  return (
    <TooltipProvider placement="bottom-end" timeout={300}>
      <TooltipAnchor
        className={clsx(
          styles.action,
          destructive && styles.destructive,
          className,
        )}
        render={render}
      >
        <span className={styles.plate}>{icon}</span>
      </TooltipAnchor>
      <Tooltip
        portal={false}
        unmountOnHide
        gutter={4}
        className={styles.tooltip}
      >
        {tip}
      </Tooltip>
    </TooltipProvider>
  );
}
