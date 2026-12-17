"use client";

// The sign-out confirmation (story 8.5, Owner request): the shared
// ConfirmDialog, so focus starts on [Cancel], Escape cancels and closing
// returns focus to Sign out. While the editor holds unsaved changes the
// same dialog adds the leave dialog's data-loss line, so Sign out never
// asks twice. Copy: the Owner's title, message and actions.
import { ConfirmDialog } from "@/components/project-editor/ConfirmDialog";
import { LEAVE_COPY } from "@/components/project-editor/LeaveDialog";

export const SIGN_OUT_COPY = {
  title: "Sign out?",
  consequence:
    "You will need to sign in again using your password and two-factor authentication.",
  cancel: "Cancel",
  signOut: "Sign out",
} as const;

const CLEAN = [SIGN_OUT_COPY.consequence];
const UNSAVED = [SIGN_OUT_COPY.consequence, LEAVE_COPY.consequence];

export interface SignOutDialogProps {
  readonly open: boolean;
  /** The editor holds unsaved changes: they are lost too. */
  readonly unsaved: boolean;
  onCancel(): void;
  onSignOut(): void;
}

export function SignOutDialog({
  open,
  unsaved,
  onCancel,
  onSignOut,
}: SignOutDialogProps) {
  return (
    <ConfirmDialog
      open={open}
      title={SIGN_OUT_COPY.title}
      body={unsaved ? UNSAVED : CLEAN}
      cancelLabel={SIGN_OUT_COPY.cancel}
      confirmLabel={SIGN_OUT_COPY.signOut}
      onCancel={onCancel}
      onConfirm={onSignOut}
    />
  );
}
