"use client";

// A short confirmation (story 8.3's leave dialog, generalized in story 8.5;
// EXPERIENCE.md Dialogs, DESIGN.md Dialog): a native modal `<dialog>`, so
// the page behind it is inert and focus stays inside. Focus starts on the
// cancel action; Escape cancels; closing returns focus to where it was.
// After a pointer or touch press neither shows the keyboard ring
// (lib/focus.ts); keyboard use always does. The confirm button is the
// destructive style (DESIGN.md: destructive confirms only), or the primary
// for a confirmation that loses nothing ([Save and preview], story 8.8).
//
// Story 9.12 (Publish Review): a content-first dialog puts initial focus on
// its title instead; while its request runs, the confirm button shows its
// busy label and both buttons are `aria-disabled` (Escape does nothing: the
// request cannot be called back); a refusal stays inside as a message that
// takes focus. As a sheet, below 720px it fills the screen and offers
// Cancel at the top too.
import { clsx } from "clsx";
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
  /** Where focus starts: Cancel (short confirmations) or the title. */
  readonly initialFocus?: "cancel" | "title";
  /** The request runs: the confirm button reads `busyLabel`. */
  readonly busy?: boolean;
  readonly busyLabel?: string;
  /** A refusal shown inside the dialog; a new `key` takes focus. */
  readonly notice?: { readonly key: number; readonly text: string } | null;
  /** A full-screen sheet below 720px, with Cancel at the top as well. */
  readonly sheet?: boolean;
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
  initialFocus = "cancel",
  busy = false,
  busyLabel,
  notice = null,
  sheet = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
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
      focusFor(initialFocus === "title" ? titleRef.current : cancelRef.current);
    } else if (!open && dialog.open) {
      quietIfPointer(opener.current);
      dialog.close();
    }
    // `initialFocus` is fixed per dialog.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const localNotice = useRef<HTMLParagraphElement>(null);
  const noticeKey = notice?.key;
  useEffect(() => {
    if (noticeKey !== undefined) focusFor(localNotice.current);
  }, [noticeKey]);

  const cancel = () => {
    if (!busy) onCancel();
  };
  const cancelButton = (top: boolean) => (
    <button
      ref={top ? undefined : cancelRef}
      type="button"
      aria-disabled={busy ? true : undefined}
      className={clsx(styles.secondary, top && styles.sheetCancel)}
      onClick={cancel}
    >
      {cancelLabel}
    </button>
  );

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      className={clsx(styles.dialog, sheet && styles.sheet)}
      onCancel={(event) => {
        // Escape: cancel. The dialog closes through `open`.
        event.preventDefault();
        cancel();
      }}
    >
      {sheet && cancelButton(true)}
      <h2
        ref={titleRef}
        id={titleId}
        tabIndex={initialFocus === "title" ? -1 : undefined}
        className={styles.dialogTitle}
      >
        {title}
      </h2>
      <div id={bodyId} className={styles.dialogBody}>
        {body.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </div>
      {notice !== null && (
        <p
          key={notice.key}
          ref={localNotice}
          role="alert"
          tabIndex={-1}
          className={styles.dialogNotice}
        >
          {notice.text}
        </p>
      )}
      <div className={styles.dialogActions}>
        {cancelButton(false)}
        <button
          type="button"
          aria-disabled={busy ? true : undefined}
          className={
            confirmTone === "primary" ? styles.primary : styles.destructive
          }
          onClick={() => {
            if (!busy) onConfirm();
          }}
        >
          {busy && busyLabel !== undefined ? busyLabel : confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
