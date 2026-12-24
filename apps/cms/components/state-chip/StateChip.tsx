// A Content State in words (story 8.1; DESIGN.md State chip): the PRD name,
// never colour alone, on one line and never abbreviated; its container
// sizes to it (the longest, "Published with Pending Changes", fits 320px).
// Story 9.12: the visibility status's chip, dashed, so it never reads as a
// second Content State. Story 12.1: a removal's status, in the same form.
import {
  REMOVAL_PRESENTATION,
  VISIBILITY_PRESENTATION,
  type ContentState,
  type RemovalStatus,
  type VisibilityStatus,
} from "@portfolio/contracts";
import { clsx } from "clsx";
import { CONTENT_STATE_TEXT } from "@/lib/content-states";
import styles from "./StateChip.module.scss";

const STATE_CLASS: Record<ContentState, string | undefined> = {
  draft: styles.draft,
  published: styles.published,
  published_with_pending_changes: styles.pending,
  unpublished: styles.unpublished,
};

export interface StateChipProps {
  readonly state: ContentState;
}

export function StateChip({ state }: StateChipProps) {
  return (
    <span className={clsx(styles.chip, STATE_CLASS[state])}>
      {CONTENT_STATE_TEXT[state].label}
    </span>
  );
}

const STATUS_CLASS: Record<VisibilityStatus, string | undefined> = {
  live: styles.live,
  deploying: styles.deploying,
  not_yet_deployed: styles.attention,
  deployment_failed: styles.failed,
  status_unavailable: styles.unknown,
};

export interface VisibilityChipProps {
  /**
   * `null` renders nothing (no status to show); `"checking"` holds the
   * chip's place while the status is read (refinement 2026-12-21).
   */
  readonly status: VisibilityStatus | "checking" | null;
}

/**
 * A publication visibility status in words (story 9.12; EXPERIENCE.md State
 * chip: the second chip beside the Content State, never in its place).
 */
export function VisibilityChip({ status }: VisibilityChipProps) {
  if (status === null) return null;
  if (status === "checking") {
    // A placeholder as wide as the narrowest status chip ("Live"), so the
    // chip row does not re-wrap when Live arrives; the line beside it says
    // what is happening, so assistive tech skips the ellipsis.
    return (
      <span
        aria-hidden="true"
        className={clsx(
          styles.chip,
          styles.status,
          styles.unknown,
          styles.checking,
        )}
      >
        …
      </span>
    );
  }
  return (
    <span className={clsx(styles.chip, styles.status, STATUS_CLASS[status])}>
      {VISIBILITY_PRESENTATION[status].label}
    </span>
  );
}

const REMOVAL_CLASS: Record<RemovalStatus, string | undefined> = {
  requested: clsx(styles.deploying, styles.sentence),
  verified: styles.unknown,
  failed: styles.failed,
};

/**
 * A removal's status in words (story 12.1), for an Unpublished item. Only the
 * requested one, a sentence, takes two lines (DESIGN.md State chip).
 */
export function RemovalChip({ status }: { readonly status: RemovalStatus }) {
  return (
    <span
      className={clsx(
        styles.chip,
        styles.status,
        styles.removal,
        REMOVAL_CLASS[status],
      )}
    >
      {REMOVAL_PRESENTATION[status].label}
    </span>
  );
}
