"use client";

// A short confirmation (story 8.3's leave dialog, generalized in story 8.5;
// EXPERIENCE.md Dialogs, DESIGN.md Dialog): a native modal `<dialog>`, so
// the page behind it is inert and does not scroll, and focus stays inside
// (lib/modal-dialog.ts). Focus starts on the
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
// Cancel at the top too. Story 16.1: Publish Review puts the NDA checklist
// under the text, and an item that cannot be published leaves the confirm
// button visibly unavailable, with the reason in the text.
import { clsx } from "clsx";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Held } from "@/components/held/Held";
import { focusFor } from "@/lib/focus";
import { useModalDialog } from "@/lib/modal-dialog";
import styles from "./ProjectEditor.module.scss";

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly title: string;
  /** The consequence: one paragraph per entry. */
  readonly body: readonly string[];
  /** A section under the text, above the refusal and the buttons. */
  readonly children?: ReactNode;
  /** The id of a text in `children` that belongs to the description. */
  readonly describedBy?: string;
  readonly cancelLabel: string;
  readonly confirmLabel: string;
  /** The confirm button's style; destructive unless nothing is lost. */
  readonly confirmTone?: "destructive" | "primary";
  /** Where focus starts: Cancel (short confirmations) or the title. */
  readonly initialFocus?: "cancel" | "title";
  /** The request runs: the confirm button reads `busyLabel`. */
  readonly busy?: boolean;
  readonly busyLabel?: string;
  /** Nothing can be confirmed; `body` says why. */
  readonly unavailable?: boolean;
  /**
   * Something above must be done first: the id of the text that says how far
   * it is. The button looks and reads as disabled and keeps its focus; a press
   * still reaches `onConfirm`, which confirms nothing and shows what is missing.
   */
  readonly waitingFor?: string;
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
  children,
  describedBy,
  cancelLabel,
  confirmLabel,
  confirmTone = "destructive",
  initialFocus = "cancel",
  busy = false,
  busyLabel,
  unavailable = false,
  waitingFor,
  notice = null,
  sheet = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const ref = useModalDialog(
    open,
    initialFocus === "title" ? titleRef : cancelRef,
  );
  const titleId = useId();
  const bodyId = useId();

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
      aria-describedby={clsx(bodyId, describedBy)}
      className={clsx(styles.dialog, sheet && styles.sheet)}
      onCancel={(event) => {
        // Escape, or a press outside: cancel. The dialog closes through `open`.
        event.preventDefault();
        cancel();
      }}
    >
      <Held held={!open}>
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
        {children}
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
            aria-disabled={
              busy || unavailable || waitingFor !== undefined ? true : undefined
            }
            aria-describedby={unavailable ? bodyId : waitingFor}
            className={
              confirmTone === "primary" ? styles.primary : styles.destructive
            }
            onClick={() => {
              if (!busy && !unavailable) onConfirm();
            }}
          >
            {busy && busyLabel !== undefined ? busyLabel : confirmLabel}
          </button>
        </div>
      </Held>
    </dialog>
  );
}
