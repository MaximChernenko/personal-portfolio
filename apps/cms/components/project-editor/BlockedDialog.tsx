"use client";

// The blocked-operation dialog (story 12.1; EXPERIENCE.md "Blocked
// operation"): an Unpublish or a Delete that other content prevents. It names
// each referring item with its state and [Open], says that nothing was
// changed, and offers only [Close]. Content first: focus starts on the title.
import type { ItemReferrer } from "@portfolio/contracts";
import Link from "next/link";
import { useId, useRef, type MouseEvent } from "react";
import { StateChip } from "@/components/state-chip/StateChip";
import { Held } from "@/components/held/Held";
import { useModalDialog } from "@/lib/modal-dialog";
import {
  BLOCKED_COPY,
  blockedBody,
  referrerPath,
  referrerText,
} from "@/lib/removal-flow";
import styles from "./ProjectEditor.module.scss";

export interface BlockedDialogProps {
  readonly open: boolean;
  readonly title: string;
  readonly referrers: readonly ItemReferrer[];
  onClose(): void;
  /**
   * A press on [Open]: a plain one leaves for the referring item through the
   * unsaved-changes guard; a new tab or window leaves this dialog as it is.
   */
  onOpen(event: MouseEvent<HTMLAnchorElement>, href: string): void;
}

export function BlockedDialog({
  open,
  title,
  referrers,
  onClose,
  onOpen,
}: BlockedDialogProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ref = useModalDialog(open, titleRef);
  const titleId = useId();
  const bodyId = useId();
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className={styles.dialog}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <Held held={!open}>
        <h2
          ref={titleRef}
          id={titleId}
          tabIndex={-1}
          className={styles.dialogTitle}
        >
          {title}
        </h2>
        <ul className={styles.referrers}>
          {referrers.map((referrer) => {
            const href = referrerPath(referrer);
            const name =
              referrer.type === "profile"
                ? BLOCKED_COPY.profile
                : `${BLOCKED_COPY.project} ${referrer.id}`;
            return (
              <li key={referrer.id} className={styles.referrer}>
                <span className={styles.referrerName}>{name}</span>
                <StateChip state={referrer.contentState} />
                <Link
                  href={href}
                  aria-label={`${BLOCKED_COPY.open} ${name}`}
                  className={styles.referrerLink}
                  onClick={(event) => onOpen(event, href)}
                >
                  {BLOCKED_COPY.open}
                </Link>
                <p className={styles.referrerText}>{referrerText(referrer)}</p>
              </li>
            );
          })}
        </ul>
        <p id={bodyId}>{blockedBody(referrers)}</p>
        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondary} onClick={onClose}>
            {BLOCKED_COPY.close}
          </button>
        </div>
      </Held>
    </dialog>
  );
}
