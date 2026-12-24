// The status of an Unpublished item's removal (story 12.1; AD-11): the one
// mapping from what the API observed. Pure and framework-free.
//
// `verified` has exactly one source: the last check from outside, recorded by
// this API for this removal in the current `db_epoch`, said `removed`. A
// deployment that succeeded, or a site that serves a newer version, is no
// evidence that the pages are gone (edge caches keep copies): both only make
// a check due.
import type {
  InconclusiveCause,
  ReachableCause,
  RemovalReason,
  RemovalStatus,
} from "@portfolio/contracts";
import { REMOVAL_REASON_STATUS } from "@portfolio/contracts";
import type { DispatchAttempt, RunState } from "./visibility.js";

/** What a check from outside ended in. */
export type CheckOutcome =
  | { readonly result: "removed" }
  | { readonly result: "reachable"; readonly cause: ReachableCause }
  | { readonly result: "inconclusive"; readonly cause: InconclusiveCause };

/** The last check recorded for a removal, in the current `db_epoch`. */
export type RecordedCheck = CheckOutcome & {
  /** RFC 3339 UTC with milliseconds, the database's clock. */
  readonly at: string;
  /** The dispatch attempt whose deployment it followed. */
  readonly attempt: string;
};

/** What the derivation needs of one removal. */
export interface Removal {
  /** The first content version whose build leaves the item out. */
  readonly contentVersion: bigint;
  readonly check: RecordedCheck | null;
}

export interface RemovalView {
  readonly status: RemovalStatus;
  readonly reason?: RemovalReason;
  readonly cause?: ReachableCause | InconclusiveCause;
}

const because = (reason: RemovalReason): RemovalView => ({
  status: REMOVAL_REASON_STATUS[reason],
  reason,
});

/**
 * Whether the attempt can say anything about the removal: it started after
 * the Unpublish committed, and the database was not restored since. An older
 * attempt, of an earlier removal or before a republish, never counts.
 */
export function coversRemoval(
  attempt: DispatchAttempt | null,
  { contentVersion }: Pick<Removal, "contentVersion">,
): attempt is DispatchAttempt {
  return (
    attempt !== null &&
    attempt.sameEpoch &&
    attempt.contentVersion >= contentVersion
  );
}

export function deriveRemoval(
  removal: Removal,
  {
    attempt,
    run,
  }: { readonly attempt: DispatchAttempt | null; readonly run: RunState },
): RemovalView {
  const { check } = removal;
  if (check?.result === "removed") return { status: "verified" };
  if (!coversRemoval(attempt, removal)) return because("not_started");
  switch (attempt.outcome) {
    case "failed":
      return because("dispatch_refused");
    case "pending":
      return because(
        attempt.pendingExpired ? "dispatch_unconfirmed" : "deploying",
      );
    case "unknown":
      return because("dispatch_unconfirmed");
    case "dispatched":
      break;
  }
  // The check followed this very deployment, so that one had succeeded.
  if (check !== null && check.attempt === attempt.number) {
    return {
      ...because(
        check.result === "reachable" ? "still_reachable" : "check_inconclusive",
      ),
      cause: check.cause,
    };
  }
  if (run.kind !== "run") return because("deployment_unreadable");
  if (!run.completed) return because("deploying");
  return because(run.success ? "check_due" : "deployment_failed");
}

/** Whether deriving the removal needs the attempt's run. */
export function removalNeedsRun(
  removal: Removal,
  attempt: DispatchAttempt | null,
): boolean {
  return (
    removal.check?.result !== "removed" &&
    coversRemoval(attempt, removal) &&
    attempt.outcome === "dispatched" &&
    removal.check?.attempt !== attempt.number
  );
}
