"use client";

// The leave warning (story 8.3; EXPERIENCE.md Dialogs, DESIGN.md Dialog):
// a ConfirmDialog. Focus starts on [Stay on page]; Escape stays; closing
// returns focus to where it was. Copy: the action buttons are
// EXPERIENCE.md's; the title and consequence are Draft copy.
import { ConfirmDialog } from "./ConfirmDialog";

export const LEAVE_COPY = {
  title: "Leave without saving?",
  consequence: "Your unsaved changes on this page will be lost.",
  stay: "Stay on page",
  leave: "Leave and lose changes",
} as const;

const BODY = [LEAVE_COPY.consequence];

export interface LeaveDialogProps {
  readonly open: boolean;
  onStay(): void;
  onLeave(): void;
}

export function LeaveDialog({ open, onStay, onLeave }: LeaveDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      title={LEAVE_COPY.title}
      body={BODY}
      cancelLabel={LEAVE_COPY.stay}
      confirmLabel={LEAVE_COPY.leave}
      onCancel={onStay}
      onConfirm={() => void onLeave()}
    />
  );
}
