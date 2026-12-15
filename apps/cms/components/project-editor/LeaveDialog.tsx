"use client";

// The leave warning (story 8.3; EXPERIENCE.md Dialogs, DESIGN.md Dialog): a
// native modal `<dialog>`, so the page behind it is inert and focus stays
// inside. Focus starts on [Stay on page]; Escape stays; closing returns
// focus to where it was. Copy: the action buttons are EXPERIENCE.md's; the
// title and consequence are Draft copy.
import { useEffect, useId, useRef } from "react";
import styles from "./ProjectEditor.module.scss";

export const LEAVE_COPY = {
  title: "Leave without saving?",
  consequence: "Your unsaved changes on this page will be lost.",
  stay: "Stay on page",
  leave: "Leave and lose changes",
} as const;

export interface LeaveDialogProps {
  readonly open: boolean;
  onStay(): void;
  onLeave(): void;
}

export function LeaveDialog({ open, onStay, onLeave }: LeaveDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      dialog.showModal();
      stayRef.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className={styles.dialog}
      onCancel={(event) => {
        // Escape: stay. The dialog closes through `open`.
        event.preventDefault();
        onStay();
      }}
    >
      <h2 id={titleId} className={styles.dialogTitle}>
        {LEAVE_COPY.title}
      </h2>
      <p id={bodyId}>{LEAVE_COPY.consequence}</p>
      <div className={styles.dialogActions}>
        <button
          ref={stayRef}
          type="button"
          className={styles.secondary}
          onClick={onStay}
        >
          {LEAVE_COPY.stay}
        </button>
        <button type="button" className={styles.destructive} onClick={onLeave}>
          {LEAVE_COPY.leave}
        </button>
      </div>
    </dialog>
  );
}
