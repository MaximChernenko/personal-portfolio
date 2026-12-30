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
// Story 18.2: a version without all its Tier-1 Ukrainian gets a warning above
// the checklist, naming every gap, and its confirm button reads "Publish with
// English fallback". It never blocks a Publish; the API does not ask for it
// (Owner D1, D2). Story 20.3: a Profile version with a CV names the file and
// says what to check in it, after that warning; it blocks nothing either.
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
import { FALLBACK_COPY, type TranslationGap } from "@/lib/translation-status";
import { ConfirmDialog } from "./ConfirmDialog";
import { CvReview } from "./CvReview";
import { FallbackWarning } from "./FallbackWarning";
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
  /** What the saved version under review lacks in Ukrainian. */
  readonly gaps: readonly TranslationGap[];
  /** The CV of the saved version under review (story 20.3), if it has one. */
  readonly cv?: string;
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
  gaps,
  cv,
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
  // An item nothing can publish shows only why (as before story 18.2).
  const fallback = gaps.length > 0 && !unverifiable;
  const fallbackId = `${idPrefix}-fallback`;
  const cvId = `${idPrefix}-cv`;
  const showsCv = cv !== undefined && !unverifiable;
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
        fallback
          ? FALLBACK_COPY.confirm
          : changes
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
      describedBy={
        [fallback && fallbackId, showsCv && cvId].filter(Boolean).join(" ") ||
        undefined
      }
      onCancel={onCancel}
      onConfirm={confirm}
    >
      {fallback && (
        <FallbackWarning noun={noun} gaps={gaps} textId={fallbackId} />
      )}
      {showsCv && <CvReview hash={cv} textId={cvId} />}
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
