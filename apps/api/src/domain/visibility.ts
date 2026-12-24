// Publication visibility (story 9.12; AD-11; Owner D4, D6): the one mapping
// from what the API observed to each live item's status. Pure and
// framework-free; the plan's I/O matrix row by row.
//
// O is the `contentVersion` the public site serves (`null`: unreadable), L
// the item's `live_content_version`, and A the last dispatch attempt: the
// desired version V it started at, its outcome and, once dispatched, its
// run. The served version is authoritative: O ≥ L is Live whatever GitHub
// says or fails to say, and on every later read too, since nothing here is
// remembered between reads. A run conclusion is never proof of visibility.
import type { VisibilityReason, VisibilityStatus } from "@portfolio/contracts";

export type DispatchOutcome = "pending" | "dispatched" | "unknown" | "failed";

/** The last dispatch attempt (`site_state`), when there has been one. */
export interface DispatchAttempt {
  /** Its number, as the database's decimal string. */
  readonly number: string;
  /** V: the desired content version when the attempt started. */
  readonly contentVersion: bigint;
  readonly outcome: DispatchOutcome;
  /**
   * A `pending` attempt started 30 s or more ago (database clock): its
   * request cannot still be running, so the process ended mid-request.
   */
  readonly pendingExpired: boolean;
  /** Whether it started in the current `db_epoch` (removals only). */
  readonly sameEpoch: boolean;
}

/** What the API read of the attempt's run. */
export type RunState =
  /** Not read: the attempt has no run, or no item needs it. */
  | { readonly kind: "none" }
  /** GitHub could not be read. */
  | { readonly kind: "unavailable" }
  | {
      readonly kind: "run";
      /** GitHub's `status` is `completed`. */
      readonly completed: boolean;
      /** GitHub's `conclusion` is `success`. */
      readonly success: boolean;
    };

export interface Observation {
  /** O; `null` when the site's `version.json` could not be read. */
  readonly observed: bigint | null;
  readonly attempt: DispatchAttempt | null;
  readonly run: RunState;
}

export interface Visibility {
  readonly status: VisibilityStatus;
  readonly reason?: VisibilityReason;
}

const UNAVAILABLE: Visibility = { status: "status_unavailable" };
const UNCONFIRMED: Visibility = {
  status: "status_unavailable",
  reason: "dispatch_unconfirmed",
};

/** The status of a live item published at content version `live` (L). */
export function deriveVisibility(
  live: bigint,
  { observed, attempt, run }: Observation,
): Visibility {
  if (observed !== null && observed >= live) return { status: "live" };
  // No attempt started after this Publish, or GitHub refused it. With the
  // site unreadable, a main-pipeline deploy may have shipped L: unknown.
  if (
    attempt === null ||
    attempt.contentVersion < live ||
    attempt.outcome === "failed"
  ) {
    return observed === null ? UNAVAILABLE : { status: "not_yet_deployed" };
  }
  switch (attempt.outcome) {
    case "pending":
      return attempt.pendingExpired ? UNCONFIRMED : { status: "deploying" };
    case "unknown":
      // No retry and no run guessing; the Owner may Rebuild (Owner D6).
      return UNCONFIRMED;
    case "dispatched":
      break;
  }
  if (run.kind !== "run") return UNAVAILABLE;
  if (!run.completed) return { status: "deploying" };
  if (!run.success) return { status: "deployment_failed" };
  // A successful run, yet the site does not serve L (D4), or the site is
  // unreadable: never Live from a conclusion.
  return UNAVAILABLE;
}

/**
 * Whether deriving `live` needs the attempt's run: the site does not show
 * L and the attempt covers it with a run id. Only then is GitHub read.
 */
export function needsRun(
  live: bigint,
  observed: bigint | null,
  attempt: DispatchAttempt | null,
): boolean {
  return (
    (observed === null || observed < live) &&
    attempt !== null &&
    attempt.outcome === "dispatched" &&
    attempt.contentVersion >= live
  );
}
