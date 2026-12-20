"use client";

// Publish Review (story 9.12; EXPERIENCE.md Publish Review, Dialogs; the
// MVP shell Launch extends with its FR-18 warning and NDA checklist): one
// contextual dialog, a full-screen sheet below 720px, with only its
// applicable section, what will happen. Focus starts on the title. The
// confirm button reads "Publish project" or "Publish changes", and
// "Publishing…" (`aria-disabled`) while the one request runs; the dialog
// then closes on success, or stays open with the refusal and its reason.
// Cancel changes nothing.
import type { ContentState } from "@portfolio/contracts";
import { PUBLISH_COPY } from "@/lib/publish-flow";
import { ConfirmDialog } from "./ConfirmDialog";

export interface PublishReviewProps {
  readonly open: boolean;
  /** The saved English title, or the untitled placeholder. */
  readonly title: string;
  /** What is published (story 13.1): a Project by default, or the Profile. */
  readonly noun?: "project" | "profile";
  readonly contentState: ContentState;
  readonly publishing: boolean;
  /** A refusal (nothing changed); a new key moves focus to it. */
  readonly refusal: { readonly key: number; readonly text: string } | null;
  onCancel(): void;
  onConfirm(): void;
}

export function PublishReview({
  open,
  title,
  noun = "project",
  contentState,
  publishing,
  refusal,
  onCancel,
  onConfirm,
}: PublishReviewProps) {
  const changes = contentState === "published_with_pending_changes";
  return (
    <ConfirmDialog
      open={open}
      sheet
      initialFocus="title"
      title={
        changes
          ? PUBLISH_COPY.changesTitle(title)
          : noun === "profile"
            ? PUBLISH_COPY.profileReviewTitle(title)
            : PUBLISH_COPY.reviewTitle(title)
      }
      body={[changes ? PUBLISH_COPY.changesPublish : PUBLISH_COPY.firstPublish]}
      cancelLabel={PUBLISH_COPY.cancel}
      confirmLabel={
        changes
          ? PUBLISH_COPY.confirmChanges
          : noun === "profile"
            ? PUBLISH_COPY.confirmProfile
            : PUBLISH_COPY.confirmProject
      }
      confirmTone="primary"
      busy={publishing}
      busyLabel={PUBLISH_COPY.publishing}
      notice={refusal}
      onCancel={onCancel}
      onConfirm={onConfirm}
    />
  );
}
