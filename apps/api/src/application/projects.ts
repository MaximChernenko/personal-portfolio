// Project create and read (story 5.2) and Save (story 5.3; on every Content
// State since story 5.6; AD-3, AD-4, AD-5). Queries run as portfolio_api.
// Content State is only ever read from the generated `content_state` column,
// and stored content is returned as stored, never re-validated: a rule
// tightened later must not make an existing item unreadable. The live revision
// is read, never written or locked: portfolio_api has SELECT only on
// published_revision, slug_registry, content_reference and site_state, so the
// database refuses any write to live state.
import {
  PROJECT_BODY_SCHEMA_VERSION,
  contentStateSchema,
  type ContentState,
  type ProjectBody,
  type ProjectGovernance,
  type ProjectSave,
} from "@portfolio/contracts";
import { sql, type Kysely, type Transaction } from "kysely";
import type { DB, Json } from "#api/adapters/db/database.js";

/** A Project item with the two halves of its ETag, read in one snapshot. */
export interface ProjectRecord {
  /** The `bigint` id as its decimal string. */
  readonly id: string;
  readonly contentState: ContentState;
  readonly body: ProjectBody;
  readonly governance: ProjectGovernance;
  /**
   * `working_saved_at`, PostgreSQL's clock at the last create or Save, as
   * RFC 3339 UTC with milliseconds; `null` when the item has no Working Copy
   * and `body` and `governance` are its live revision's.
   */
  readonly savedAt: string | null;
  /** `site_state.db_epoch`. */
  readonly dbEpoch: string;
  /** The `bigint` edit_version as its decimal string. */
  readonly editVersion: string;
}

interface ProjectRow {
  id: string;
  content_state: string;
  edit_version: string;
  working_body: Json | null;
  working_governance: Json | null;
  working_schema_version: number | null;
  working_saved_at: Date | null;
  db_epoch: string;
}

/**
 * The item's current live revision, from a LEFT JOIN on its live pointer: all
 * NULL when it has none (a Draft or an Unpublished item).
 */
interface LiveRevisionColumns {
  live_body: Json | null;
  live_governance: Json | null;
  live_schema_version: number | null;
}

/**
 * Raised for a row this code cannot read: one with neither a Working Copy nor
 * a live revision (which LC-1 forbids), or whose content has a schema version
 * it does not know. The message names no content.
 */
export class UnreadableProjectError extends Error {
  constructor(reason: string) {
    super(`project cannot be read: ${reason}`);
    this.name = "UnreadableProjectError";
  }
}

/**
 * A `timestamptz` as RFC 3339 UTC with milliseconds. pg parses it into a
 * `Date`, truncating PostgreSQL's microseconds to milliseconds; the instant
 * is the database's, never the application clock.
 */
function toSavedAt(value: Date): string {
  return value.toISOString();
}

/**
 * The item as the API returns it: its Working Copy when it has one, otherwise
 * its current live revision with `savedAt: null`. The live columns are absent
 * from rows that always carry a Working Copy (create and Save's RETURNING).
 */
function toRecord(
  row: ProjectRow & Partial<LiveRevisionColumns>,
): ProjectRecord {
  const content = currentContent(row);
  if (content.schemaVersion !== PROJECT_BODY_SCHEMA_VERSION) {
    throw new UnreadableProjectError("unknown schema version");
  }
  return {
    id: row.id,
    contentState: contentStateSchema.parse(row.content_state),
    // Stored as validated at save or publish time; deliberately not
    // re-validated.
    body: content.body as ProjectBody,
    governance: content.governance as ProjectGovernance,
    savedAt: content.savedAt === null ? null : toSavedAt(content.savedAt),
    dbEpoch: row.db_epoch,
    editVersion: row.edit_version,
  };
}

function currentContent(row: ProjectRow & Partial<LiveRevisionColumns>): {
  body: Json;
  governance: Json;
  schemaVersion: number | null;
  savedAt: Date | null;
} {
  if (row.working_body !== null) {
    // content_item_working_copy_whole: the Working Copy is all set or all NULL.
    if (row.working_governance === null || row.working_saved_at === null) {
      throw new UnreadableProjectError("incomplete Working Copy");
    }
    return {
      body: row.working_body,
      governance: row.working_governance,
      schemaVersion: row.working_schema_version,
      savedAt: row.working_saved_at,
    };
  }
  if (
    row.live_body === undefined ||
    row.live_body === null ||
    row.live_governance === undefined ||
    row.live_governance === null
  ) {
    throw new UnreadableProjectError("no Working Copy or live revision");
  }
  return {
    body: row.live_body,
    governance: row.live_governance,
    schemaVersion: row.live_schema_version ?? null,
    savedAt: null,
  };
}

const ITEM_COLUMNS = [
  "id",
  "content_state",
  "edit_version",
  "working_body",
  "working_governance",
  "working_schema_version",
  "working_saved_at",
] as const;

/**
 * Creates a Draft Project in one transaction: the `content_item` row with its
 * Working Copy (saved at the database's `now()`, edit_version 1) and the
 * `db_epoch`, read in the same statement, then its `project` row. Either both
 * rows exist or neither does. `save` must already have passed `projectSaveSchema`.
 */
export function createDraftProject(
  db: Kysely<DB>,
  save: ProjectSave,
): Promise<ProjectRecord> {
  return db.transaction().execute(async (trx) => {
    const item = await trx
      .insertInto("content_item")
      .values({
        type: "project",
        // Sent as JSON text: pg would turn a JS array into a PostgreSQL array.
        working_body: JSON.stringify(save.body),
        working_governance: JSON.stringify(save.governance),
        working_schema_version: PROJECT_BODY_SCHEMA_VERSION,
        working_saved_at: sql<Date>`now()`,
      })
      // The epoch in the INSERT's own snapshot, so both ETag halves agree.
      .returning((eb) => [
        ...ITEM_COLUMNS,
        eb
          .selectFrom("site_state")
          .select("db_epoch")
          .$asScalar()
          .$notNull()
          .as("db_epoch"),
      ])
      .executeTakeFirstOrThrow();
    await trx.insertInto("project").values({ item_id: item.id }).execute();
    return toRecord(item);
  });
}

/**
 * The Project with this id and the current `db_epoch`, in one statement, or
 * `undefined`: its Working Copy when present, otherwise its current live
 * revision (a Published item), so the ETag of every item can be read. `id`
 * must be a valid decimal `bigint`.
 */
export async function findProject(
  db: Kysely<DB>,
  id: string,
): Promise<ProjectRecord | undefined> {
  const row = await db
    .selectFrom("content_item")
    .innerJoin("project", "project.item_id", "content_item.id")
    .crossJoin("site_state")
    .leftJoin("published_revision", (join) =>
      join
        .onRef("published_revision.id", "=", "content_item.live_revision_id")
        .onRef("published_revision.item_id", "=", "content_item.id"),
    )
    .select(ITEM_COLUMNS.map((column) => `content_item.${column}` as const))
    .select([
      "site_state.db_epoch",
      "published_revision.body as live_body",
      "published_revision.governance as live_governance",
      "published_revision.schema_version as live_schema_version",
    ])
    .where("content_item.id", "=", id)
    .executeTakeFirst();
  return row === undefined ? undefined : toRecord(row);
}

/** The item version a Save expects, from its `If-Match` ETag. */
export interface ExpectedVersion {
  readonly dbEpoch: string;
  readonly editVersion: string;
}

/** Why a Save's expected version no longer names the stored item. */
export type StaleReason = "restored" | "saved_elsewhere";

export type SaveOutcome =
  | { readonly kind: "saved"; readonly record: ProjectRecord }
  | { readonly kind: "not_found" }
  | {
      readonly kind: "stale";
      readonly reason: StaleReason;
      /**
       * When the content the item holds was produced, RFC 3339 UTC: the
       * stored Working Copy's `working_saved_at`, or, for an item without
       * one, its current live revision's `published_at`.
       */
      readonly savedAt: string;
    };

/**
 * How long a Save waits for the item's row lock before PostgreSQL fails it
 * with 55P03. Above `deadlock_timeout` (1 s by default), so a deadlock is
 * detected first and reported as 40P01.
 */
export const SAVE_LOCK_TIMEOUT = "2s";

/**
 * Thrown inside the Save transaction for a 404 or 412 outcome, so Kysely
 * rolls the transaction back; `saveProject` catches it and returns the
 * outcome. Module-private: it never leaves this file.
 */
class RejectedSave extends Error {
  constructor(readonly outcome: Exclude<SaveOutcome, { kind: "saved" }>) {
    super("save rejected");
    this.name = "RejectedSave";
  }
}

/**
 * Writes a Project's Working Copy, in any Content State, if, and only if, the
 * stored item still has the expected version. On a Published item this
 * creates the Working Copy, which makes it Published with Pending Changes
 * (the generated `content_state`); on any other state it replaces it. Only
 * the Working Copy columns and `edit_version` change: the live revision, the
 * live pointer and `first_published_at` are never written (nor could be, by
 * grant). One READ COMMITTED transaction:
 *
 * 1. `lock_timeout` for this transaction only;
 * 2. the item row (only it: `published_revision` is immutable) locked
 *    `FOR UPDATE`, with its version and the current `db_epoch`, so a
 *    concurrent Save waits here and then sees the row the other Save
 *    committed;
 * 3. the comparison, epoch first (`restored`), then version
 *    (`saved_elsewhere`), against the locked row; on a mismatch only, a
 *    second statement reads when the content the item holds was produced
 *    (`heldSince`); a mismatch, like a missing item, ROLLs BACK the
 *    transaction, so a rejected Save writes nothing whatever ran before the
 *    comparison;
 * 4. the UPDATE, raising `edit_version` by exactly 1 (the 0003 trigger
 *    refuses anything else) and stamping `working_saved_at` with the
 *    database clock at that statement, after the lock was granted.
 *
 * The comparison and the write happen under the same row lock, so there is
 * no gap between check and write. A lock timeout (55P03) or a deadlock
 * (40P01) is thrown, rolling the transaction back. Nothing is retried. `id`
 * must be a valid decimal `bigint`, `save` must already have passed
 * `projectSaveSchema`.
 */
export async function saveProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
  save: ProjectSave,
): Promise<SaveOutcome> {
  try {
    return await saveInTransaction(db, id, expected, save);
  } catch (error) {
    if (error instanceof RejectedSave) return error.outcome;
    throw error;
  }
}

function saveInTransaction(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
  save: ProjectSave,
): Promise<SaveOutcome> {
  return db.transaction().execute(async (trx): Promise<SaveOutcome> => {
    // set_config(…, true) is SET LOCAL with a bound value.
    await sql`SELECT set_config('lock_timeout', ${SAVE_LOCK_TIMEOUT}, true)`.execute(
      trx,
    );
    // Single-table in what it returns: under READ COMMITTED, a SELECT … FOR
    // UPDATE that waited for the lock re-reads only the locked row's newest
    // version, while rows it merely joins come from its pre-wait snapshot.
    const locked = await trx
      .selectFrom("content_item")
      .innerJoin("project", "project.item_id", "content_item.id")
      .crossJoin("site_state")
      .select(["content_item.edit_version", "site_state.db_epoch"])
      .where("content_item.id", "=", id)
      // The item row only, never the live revision or site_state.
      .forUpdate("content_item")
      .executeTakeFirst();
    if (locked === undefined) throw new RejectedSave({ kind: "not_found" });
    const reason: StaleReason | undefined =
      locked.db_epoch !== expected.dbEpoch
        ? "restored"
        : locked.edit_version !== expected.editVersion
          ? "saved_elsewhere"
          : undefined;
    if (reason !== undefined) {
      throw new RejectedSave({
        kind: "stale",
        reason,
        savedAt: toSavedAt(await heldSince(trx, id)),
      });
    }
    const item = await trx
      .updateTable("content_item")
      .set({
        working_body: JSON.stringify(save.body),
        working_governance: JSON.stringify(save.governance),
        working_schema_version: PROJECT_BODY_SCHEMA_VERSION,
        // This statement's start, after the lock wait: later than the
        // previous Save's commit, unlike now() (the transaction's start).
        working_saved_at: sql<Date>`statement_timestamp()`,
        edit_version: sql<string>`edit_version + 1`,
      })
      .where("id", "=", id)
      .returning((eb) => [
        ...ITEM_COLUMNS,
        eb
          .selectFrom("site_state")
          .select("db_epoch")
          .$asScalar()
          .$notNull()
          .as("db_epoch"),
      ])
      .executeTakeFirstOrThrow();
    return { kind: "saved", record: toRecord(item) };
  });
}

/**
 * When the content the item holds was produced: its Working Copy's
 * `working_saved_at`, else its current live revision's `published_at` (LC-1
 * guarantees a live revision whenever the Working Copy is absent). Called
 * inside the Save transaction after the row lock is granted: this statement
 * takes a fresh READ COMMITTED snapshot, so it sees a live pointer another
 * transaction moved while the Save waited, and the held lock keeps that
 * pointer stable until the transaction ends.
 */
async function heldSince(trx: Transaction<DB>, id: string): Promise<Date> {
  const row = await trx
    .selectFrom("content_item")
    .leftJoin("published_revision", (join) =>
      join
        .onRef("published_revision.id", "=", "content_item.live_revision_id")
        .onRef("published_revision.item_id", "=", "content_item.id"),
    )
    .select([
      "content_item.working_saved_at",
      "published_revision.published_at",
    ])
    .where("content_item.id", "=", id)
    .executeTakeFirstOrThrow();
  const since = row.working_saved_at ?? row.published_at;
  if (since === null) {
    throw new UnreadableProjectError("no Working Copy or live revision");
  }
  return since;
}
