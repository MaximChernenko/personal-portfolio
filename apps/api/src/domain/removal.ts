// The status of an Unpublished item's removal (story 12.1; AD-11): the one
// mapping from what the API observed. Pure and framework-free.
//
// `verified` has exactly one source: a verification the database holds for this
// removal, made from outside, in the current `db_epoch`. Nothing records one
// yet. A deployment that succeeded, or a site that serves a newer version, is
// no evidence that the pages are gone (edge caches keep copies), so both leave
// the removal `requested`.
import type { RemovalReason, RemovalStatus } from "@portfolio/contracts";
import type { DispatchAttempt, RunState } from "./visibility.js";

export interface RemovalObservation {
  readonly attempt: DispatchAttempt | null;
  readonly run: RunState;
}

export interface RemovalView {
  readonly status: RemovalStatus;
  readonly reason?: RemovalReason;
  /** The failure is a run's, so its page can be shown. */
  readonly failedRun?: true;
}

/** What the derivation needs of one removal. */
export interface Removal {
  /** The first content version whose build leaves the item out. */
  readonly contentVersion: bigint;
  readonly verifiedAt: string | null;
}

const NOT_STARTED: RemovalView = { status: "requested", reason: "not_started" };
const UNCONFIRMED: RemovalView = {
  status: "requested",
  reason: "dispatch_unconfirmed",
};

/**
 * Whether the attempt can say anything about the removal: it started after
 * the Unpublish committed, and the database was not restored since. An older
 * attempt, of an earlier removal or before a republish, never counts.
 */
function covers(
  attempt: DispatchAttempt | null,
  { contentVersion }: Removal,
): attempt is DispatchAttempt {
  return (
    attempt !== null &&
    attempt.sameEpoch &&
    attempt.contentVersion >= contentVersion
  );
}

export function deriveRemoval(
  removal: Removal,
  { attempt, run }: RemovalObservation,
): RemovalView {
  if (removal.verifiedAt !== null) return { status: "verified" };
  if (!covers(attempt, removal)) return NOT_STARTED;
  switch (attempt.outcome) {
    case "failed":
      return { status: "failed" };
    case "pending":
      return attempt.pendingExpired ? UNCONFIRMED : { status: "requested" };
    case "unknown":
      return UNCONFIRMED;
    case "dispatched":
      return run.kind === "run" && run.completed && !run.success
        ? { status: "failed", failedRun: true }
        : { status: "requested" };
  }
}

/** Whether deriving the removal needs the attempt's run. */
export function removalNeedsRun(
  removal: Removal,
  attempt: DispatchAttempt | null,
): boolean {
  return (
    removal.verifiedAt === null &&
    covers(attempt, removal) &&
    attempt.outcome === "dispatched"
  );
}
