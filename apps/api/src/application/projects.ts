// Draft Project create, read (story 5.2) and Save (story 5.3; AD-3, AD-4,
// AD-5). Queries run as portfolio_api. Content State is only ever read from
// the generated `content_state` column, and stored content is returned as
// stored, never re-validated: a rule tightened later must not make an
// existing Draft unreadable.
import {
  PROJECT_BODY_SCHEMA_VERSION,
  contentStateSchema,
  type ContentState,
  type ProjectBody,
  type ProjectGovernance,
  type ProjectSave,
} from "@portfolio/contracts";
import { sql, type Kysely } from "kysely";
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
   * RFC 3339 UTC with milliseconds.
   */
  readonly savedAt: string;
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
 * Raised for a row this code cannot read yet: one without a Working Copy (a
 * published item, which only a later story can create) or with a schema
 * version it does not know. The message names no content.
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

function toRecord(row: ProjectRow): ProjectRecord {
  if (
    row.working_body === null ||
    row.working_governance === null ||
    row.working_saved_at === null
  ) {
    throw new UnreadableProjectError("no Working Copy");
  }
  if (row.working_schema_version !== PROJECT_BODY_SCHEMA_VERSION) {
    throw new UnreadableProjectError("unknown schema version");
  }
  return {
    id: row.id,
    contentState: contentStateSchema.parse(row.content_state),
    // Stored as validated at save time; deliberately not re-validated.
    body: row.working_body as ProjectBody,
    governance: row.working_governance as ProjectGovernance,
    savedAt: toSavedAt(row.working_saved_at),
    dbEpoch: row.db_epoch,
    editVersion: row.edit_version,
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
 * `undefined`. `id` must be a valid decimal `bigint`.
 */
export async function findProject(
  db: Kysely<DB>,
  id: string,
): Promise<ProjectRecord | undefined> {
  const row = await db
    .selectFrom("content_item")
    .innerJoin("project", "project.item_id", "content_item.id")
    .crossJoin("site_state")
    .select(ITEM_COLUMNS.map((column) => `content_item.${column}` as const))
    .select("site_state.db_epoch")
    .where("content_item.id", "=", id)
    .executeTakeFirst();
  return row === undefined ? undefined : toRecord(row);
}

/** Raised when Save meets an item that is not a Draft (a later story's case). */
export class UnsupportedSaveError extends Error {
  constructor() {
    super("save of a non-Draft item is not supported");
    this.name = "UnsupportedSaveError";
  }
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
      /** The stored Working Copy's `working_saved_at`, RFC 3339 UTC. */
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
 * rolls the transaction back; `saveDraftProject` catches it and returns the
 * outcome. Module-private: it never leaves this file.
 */
class RejectedSave extends Error {
  constructor(readonly outcome: Exclude<SaveOutcome, { kind: "saved" }>) {
    super("save rejected");
    this.name = "RejectedSave";
  }
}

/**
 * Replaces a Draft Project's Working Copy if, and only if, the stored item
 * still has the expected version. One READ COMMITTED transaction:
 *
 * 1. `lock_timeout` for this transaction only;
 * 2. the item row locked `FOR UPDATE`, with its version, saved-at, state and
 *    the current `db_epoch`, so a concurrent Save waits here and then sees
 *    the row the other Save committed;
 * 3. the comparison, epoch first (`restored`), then version
 *    (`saved_elsewhere`), against the locked row; a mismatch, like a missing
 *    item, ROLLs BACK the transaction, so a rejected Save writes nothing
 *    whatever ran before the comparison;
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
export async function saveDraftProject(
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
    const locked = await trx
      .selectFrom("content_item")
      .innerJoin("project", "project.item_id", "content_item.id")
      .crossJoin("site_state")
      .select([
        "content_item.content_state",
        "content_item.edit_version",
        "content_item.working_saved_at",
        "site_state.db_epoch",
      ])
      .where("content_item.id", "=", id)
      .forUpdate("content_item")
      .executeTakeFirst();
    if (locked === undefined) throw new RejectedSave({ kind: "not_found" });
    if (locked.content_state !== "draft") throw new UnsupportedSaveError();
    if (locked.working_saved_at === null) {
      throw new UnreadableProjectError("no Working Copy");
    }
    if (locked.db_epoch !== expected.dbEpoch) {
      throw new RejectedSave({
        kind: "stale",
        reason: "restored",
        savedAt: toSavedAt(locked.working_saved_at),
      });
    }
    if (locked.edit_version !== expected.editVersion) {
      throw new RejectedSave({
        kind: "stale",
        reason: "saved_elsewhere",
        savedAt: toSavedAt(locked.working_saved_at),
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
