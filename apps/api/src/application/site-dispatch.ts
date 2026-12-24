// The deploy-site dispatch and the attempt record (story 9.12; AD-10, AD-11;
// Owner D5, D6; migration 0009). Used by Publish and Unpublish (story
// 12.1), after their transaction commits, and by [Rebuild site]. Queries run as portfolio_api, within
// the column grants of 0009 and 0016.
//
// One attempt is three steps, each outside any Publish transaction:
//
// 1. one statement starts the attempt: a new attempt number, the current
//    desired content_version as V, `pending`, the database clock;
// 2. exactly one dispatch request (GitHubPort, 5 s bound, never retried);
// 3. one statement writes the outcome, guarded by the attempt number, so an
//    older response never overwrites a newer attempt.
//
// If the process ends between 1 and 3, or step 3 fails, the attempt stays
// `pending`; after 30 s the status says the dispatch could not be confirmed
// (Owner D6). Nothing is retried, and no run is ever looked up by anything
// but the id in that attempt's own dispatch response.
import { sql, type Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import type { DispatchResult, GitHubPort } from "#api/adapters/github.js";
import type { CheckOutcome, RecordedCheck } from "#api/domain/removal.js";
import type {
  DispatchAttempt,
  DispatchOutcome,
} from "#api/domain/visibility.js";
import { WRITE_LOCK_TIMEOUT } from "./projects.js";

/** A `pending` attempt this old cannot still be running (plan matrix). */
export const PENDING_LIMIT = "30 seconds";

export interface DispatchedAttempt {
  /** The attempt's number, as its decimal string. */
  readonly attempt: string;
  readonly result: DispatchResult;
  /** Whether the outcome was written (false: a newer attempt exists). */
  readonly recorded: boolean;
}

const OUTCOME: Record<DispatchResult["kind"], DispatchOutcome> = {
  dispatched: "dispatched",
  unknown: "unknown",
  failed: "failed",
};

/**
 * Starts an attempt, dispatches deploy-site once and records the outcome.
 * A database error in step 1 is thrown (nothing was dispatched); one in
 * step 3 is thrown too, after the dispatch, and leaves the attempt pending.
 */
export async function dispatchSite(
  db: Kysely<DB>,
  github: GitHubPort,
): Promise<DispatchedAttempt> {
  const attempt = await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL lock_timeout = ${sql.lit(WRITE_LOCK_TIMEOUT)}`.execute(
      trx,
    );
    const started = await trx
      .updateTable("site_state")
      .set({
        dispatch_attempt: sql<string>`dispatch_attempt + 1`,
        last_dispatch_at: sql<Date>`statement_timestamp()`,
        last_dispatch_content_version: sql<string>`content_version`,
        last_dispatch_outcome: "pending",
        last_dispatch_run_id: null,
        // A run requested before a restore proves no removal after it (0016).
        last_dispatch_db_epoch: sql<string>`db_epoch`,
      })
      .returning("dispatch_attempt")
      .executeTakeFirstOrThrow();
    return started.dispatch_attempt;
  });
  const result = await github.dispatch();
  const written = await db.transaction().execute(async (trx) => {
    await sql`SET LOCAL lock_timeout = ${sql.lit(WRITE_LOCK_TIMEOUT)}`.execute(
      trx,
    );
    return trx
      .updateTable("site_state")
      .set({
        last_dispatch_outcome: OUTCOME[result.kind],
        last_dispatch_run_id:
          result.kind === "dispatched" ? result.runId : null,
      })
      .where("dispatch_attempt", "=", attempt)
      .executeTakeFirst();
  });
  return { attempt, result, recorded: written.numUpdatedRows === 1n };
}

/** One live item, as the status needs it. */
export interface LiveItemRecord {
  readonly id: string;
  /** L. */
  readonly liveContentVersion: bigint;
  /** The live revision's `published_at`, RFC 3339 UTC with milliseconds. */
  readonly publishedAt: string;
  readonly slug: string;
}

/** The removal of one Unpublished item (story 12.1), as the status needs it. */
export interface RemovalRecord {
  readonly id: string;
  /** The first content version whose build leaves the item out. */
  readonly contentVersion: bigint;
  /** RFC 3339 UTC with milliseconds, the database's clock. */
  readonly requestedAt: string;
  /** The last check from outside of this `db_epoch`; else `null`. */
  readonly check: RecordedCheck | null;
}

export interface PublicationRecord {
  readonly attempt:
    (DispatchAttempt & { readonly runId: string | null }) | null;
  readonly items: readonly LiveItemRecord[];
  readonly removals: readonly RemovalRecord[];
}

/** A stored check; 0016's CHECKs keep its columns whole and its cause known. */
function recordedCheck(row: {
  readonly check_result: string | null;
  readonly check_cause: string | null;
  readonly checked_attempt: string | null;
  readonly checked_at: Date | null;
}): RecordedCheck | null {
  if (row.checked_at === null || row.checked_attempt === null) return null;
  return {
    ...({
      result: row.check_result,
      ...(row.check_cause === null ? {} : { cause: row.check_cause }),
    } as CheckOutcome),
    at: row.checked_at.toISOString(),
    attempt: row.checked_attempt,
  };
}

const OUTCOMES: readonly DispatchOutcome[] = [
  "pending",
  "dispatched",
  "unknown",
  "failed",
];

/**
 * The attempt record, every live item and every removal, in one REPEATABLE READ, READ ONLY
 * snapshot (as the export reads). Whether a `pending` attempt is older than
 * `PENDING_LIMIT` is decided in SQL on the database clock. Writes nothing.
 */
export async function readPublicationRecord(
  db: Kysely<DB>,
): Promise<PublicationRecord> {
  const { site, items, removals } = await db
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(async (trx) => {
      await sql`SET LOCAL lock_timeout = ${sql.lit(WRITE_LOCK_TIMEOUT)}`.execute(
        trx,
      );
      const site = await trx
        .selectFrom("site_state")
        .select([
          "dispatch_attempt",
          "last_dispatch_content_version",
          "last_dispatch_outcome",
          "last_dispatch_run_id",
          "db_epoch",
          sql<boolean>`coalesce(last_dispatch_db_epoch = db_epoch, false)`.as(
            "same_epoch",
          ),
          sql<boolean>`coalesce(last_dispatch_at < statement_timestamp() - ${sql.lit(PENDING_LIMIT)}::interval, false)`.as(
            "pending_expired",
          ),
        ])
        .executeTakeFirstOrThrow();
      const items = await trx
        .selectFrom("content_item")
        .innerJoin("published_revision", (join) =>
          join
            .onRef(
              "published_revision.id",
              "=",
              "content_item.live_revision_id",
            )
            .onRef("published_revision.item_id", "=", "content_item.id"),
        )
        .select([
          "content_item.id",
          "content_item.live_content_version",
          "published_revision.published_at",
          "published_revision.slug",
        ])
        .where("content_item.live_revision_id", "is not", null)
        .orderBy("content_item.id")
        .execute();
      // Not the row an API older than 0016 left behind on a live item.
      const removals = await trx
        .selectFrom("item_removal")
        .innerJoin("content_item", "content_item.id", "item_removal.item_id")
        .select([
          "item_removal.item_id",
          "item_removal.content_version",
          "item_removal.requested_at",
          "item_removal.check_result",
          "item_removal.check_cause",
          "item_removal.checked_attempt",
          "item_removal.checked_at",
          "item_removal.checked_db_epoch",
        ])
        .where("content_item.live_revision_id", "is", null)
        .orderBy("item_removal.item_id")
        .execute();
      return { site, items, removals };
    });
  const outcome = OUTCOMES.find(
    (value) => value === site.last_dispatch_outcome,
  );
  const attempt =
    site.dispatch_attempt === "0" ||
    outcome === undefined ||
    site.last_dispatch_content_version === null
      ? null
      : {
          number: site.dispatch_attempt,
          contentVersion: BigInt(site.last_dispatch_content_version),
          outcome,
          pendingExpired: site.pending_expired,
          sameEpoch: site.same_epoch,
          runId: site.last_dispatch_run_id,
        };
  return {
    attempt,
    items: items.map((row) => {
      // content_item_live_content_version_when_live (0006).
      if (row.live_content_version === null) {
        throw new Error("live item without a live content version");
      }
      return {
        id: row.id,
        liveContentVersion: BigInt(row.live_content_version),
        publishedAt: row.published_at.toISOString(),
        slug: row.slug,
      };
    }),
    removals: removals.map((row) => ({
      id: row.item_id,
      contentVersion: BigInt(row.content_version),
      requestedAt: row.requested_at.toISOString(),
      check: row.checked_db_epoch === site.db_epoch ? recordedCheck(row) : null,
    })),
  };
}
