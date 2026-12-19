"use client";

// A short confirmation (story 8.3's leave dialog, generalized in story 8.5;
// EXPERIENCE.md Dialogs, DESIGN.md Dialog): a native modal `<dialog>`, so
// the page behind it is inert and focus stays inside. Focus starts on the
// cancel action; Escape cancels; closing returns focus to where it was.
// After a pointer or touch press neither shows the keyboard ring
// (lib/focus.ts); keyboard use always does. The confirm button is the
// destructive style (DESIGN.md: destructive confirms only), or the primary
// for a confirmation that loses nothing ([Save and preview], story 8.8).
import { useEffect, useId, useRef } from "react";
import { focusFor, quietIfPointer } from "@/lib/focus";
import styles from "./ProjectEditor.module.scss";

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  /** The consequence: one paragraph per entry. */
  readonly body: readonly string[];
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  /** The confirm button's style; destructive unless nothing is lost. */
  readonly confirmTone?: "destructive" | "primary";
  onCancel(): void;
  onConfirm(): void;
}

export function ConfirmDialog({
  open,
  title,
  body,
  cancelLabel,
  confirmLabel,
  confirmTone = "destructive",
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  // Where focus returns on close (the browser restores it).
  const opener = useRef<Element | null>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (open && !dialog.open) {
      opener.current = document.activeElement;
      dialog.showModal();
      focusFor(cancelRef.current);
    } else if (!open && dialog.open) {
      quietIfPointer(opener.current);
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
        // Escape: cancel. The dialog closes through `open`.
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId} className={styles.dialogTitle}>
        {title}
      </h2>
      <div id={bodyId} className={styles.dialogBody}>
        {body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      <div className={styles.dialogActions}>
        <button
          ref={cancelRef}
          type="button"
          className={styles.secondary}
          onClick={onCancel}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={
            confirmTone === "primary" ? styles.primary : styles.destructive
          }
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
