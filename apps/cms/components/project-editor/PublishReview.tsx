"use client";

// Publish Review (story 9.12; EXPERIENCE.md Publish Review, Dialogs): one
// contextual dialog, a full-screen sheet below 720px, with only its
// applicable sections: what will happen, and the NDA checklist when the API
// says this version needs it (story 16.1). Focus starts on the title. The
// confirm button reads "Publish project" or "Publish changes", and
// "Publishing…" (`aria-disabled`) while the one request runs; the dialog
// then closes on success, or stays open with the refusal and its reason.
// Cancel changes nothing.
//
// The ticks live here and nowhere else: for one saved version (its ETag), in
// one opening of the dialog. A refusal that says nothing about them keeps
// them; a 409 `nda_publish_blocked` clears them. The confirm button is disabled
// until all eight are ticked (Owner, 2026-12-23); a press before that sends
// nothing, says how many are left and moves focus to the first open item. An
// item whose NDA status cannot be verified shows only that, and its confirm
// button is unavailable: no checklist can settle it.
import type {
  ContentState,
  NdaConfirmation,
  NdaReview,
} from "@portfolio/contracts";
import { useId, useState } from "react";
import { focusFor } from "@/lib/focus";
import {
  confirmationOf,
  NDA_COPY,
  NO_TICKS,
  openItems,
  PUBLISH_COPY,
  tick,
  tickedFor,
} from "@/lib/publish-flow";
import { ConfirmDialog } from "./ConfirmDialog";
import { itemInputId, NdaChecklist, progressId } from "./NdaChecklist";

export interface PublishReviewProps {
  readonly open: boolean;
  /** The saved English title, or the untitled placeholder. */
  readonly title: string;
  /** What is published (story 13.1): a Project by default, or the Profile. */
  readonly noun?: "project" | "profile";
  readonly contentState: ContentState;
  /** What the API says a Publish of the saved version needs. */
  readonly nda: NdaReview;
  /** The saved version under review. */
  readonly etag: string | null;
  readonly publishing: boolean;
  /** A refusal (nothing changed); a new key moves focus to it. */
  readonly refusal: {
    readonly key: number;
    readonly text: string;
    readonly ndaBlocked: boolean;
  } | null;
  onCancel(): void;
  /** With the checklist's confirmation when it was needed. */
  onConfirm(ndaConfirmation?: NdaConfirmation): void;
}

export function PublishReview({
  open,
  title,
  noun = "project",
  contentState,
  nda,
  etag,
  publishing,
  refusal,
  onCancel,
  onConfirm,
}: PublishReviewProps) {
  const changes = contentState === "published_with_pending_changes";
  const idPrefix = useId();
  const [ticks, setTicks] = useState(NO_TICKS);
  const [attempted, setAttempted] = useState(false);
  // Each opening starts unticked, and so does what follows a refusal of the
  // checklist itself.
  const clearedBy = refusal?.ndaBlocked === true ? refusal.key : null;
  const [seen, setSeen] = useState({ open, clearedBy });
  if (seen.open !== open || seen.clearedBy !== clearedBy) {
    setSeen({ open, clearedBy });
    if (seen.open !== open || clearedBy !== null) {
      setTicks(NO_TICKS);
      setAttempted(false);
    }
  }

  const unverifiable = nda === "unverifiable";
  const ticked = tickedFor(ticks, etag);
  const needsChecklist = nda === "content" || nda === "previous_version";

  const confirm = () => {
    if (nda === "none") {
      onConfirm();
      return;
    }
    const [first] = openItems(ticked);
    if (first !== undefined) {
      setAttempted(true);
      focusFor(document.getElementById(itemInputId(idPrefix, first)));
      return;
    }
    onConfirm(confirmationOf(ticked));
  };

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
      body={[
        unverifiable
          ? NDA_COPY.unverifiable
          : changes
            ? PUBLISH_COPY.changesPublish
            : PUBLISH_COPY.firstPublish,
      ]}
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
      unavailable={unverifiable}
      waitingFor={
        needsChecklist && openItems(ticked).length > 0
          ? progressId(idPrefix)
          : undefined
      }
      notice={refusal}
      onCancel={onCancel}
      onConfirm={confirm}
    >
      {needsChecklist && (
        <NdaChecklist
          idPrefix={idPrefix}
          review={nda}
          ticked={ticked}
          attempted={attempted}
          onTick={(item, checked) => {
            // What was sent stays what is shown while the request runs.
            if (publishing) return;
            setTicks((current) => tick(current, etag, item, checked));
          }}
        />
      )}
    </ConfirmDialog>
  );
}
