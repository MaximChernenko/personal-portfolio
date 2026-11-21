// Project create and read (story 5.2), Save (story 5.3; on every Content
// State since story 5.6), Discard (story 5.7) and the list (story 5.4; AD-3,
// AD-4, AD-5). Queries run as portfolio_api.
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
  type ProjectListItem,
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

/** One row of the Project list: `ProjectListItem`, as the API sends it. */
export type ProjectListRecord = ProjectListItem;

/**
 * Every Project in one read-only statement (one snapshot, no transaction or
 * lock), last saved first: `working_saved_at` newest first, the items without
 * a Working Copy (clean Published items, `savedAt: null`) after all others,
 * then the higher id first. PostgreSQL orders on microseconds, so the
 * millisecond `savedAt` of two neighbours may be equal; `id DESC` settles
 * exact ties.
 *
 * Each row carries the generated `content_state` as stored and only the
 * `title` of its current editorial content (the Working Copy when present,
 * else the current live revision, as `findProject` reads it); the bodies
 * themselves never leave the database. A row whose current content has a
 * schema version this code does not know throws `UnreadableProjectError`, as
 * a Read does.
 */
export async function listProjects(
  db: Kysely<DB>,
): Promise<ProjectListRecord[]> {
  const rows = await db
    .selectFrom("content_item")
    .innerJoin("project", "project.item_id", "content_item.id")
    .leftJoin("published_revision", (join) =>
      join
        .onRef("published_revision.id", "=", "content_item.live_revision_id")
        .onRef("published_revision.item_id", "=", "content_item.id"),
    )
    .select((eb) => [
      "content_item.id",
      "content_item.content_state",
      "content_item.working_saved_at",
      eb
        .case()
        .when("content_item.working_body", "is not", null)
        .then(eb.ref("content_item.working_schema_version"))
        .else(eb.ref("published_revision.schema_version"))
        .end()
        .as("schema_version"),
      sql<Json | null>`CASE WHEN ${eb.ref("content_item.working_body")} IS NOT NULL
        THEN ${eb.ref("content_item.working_body")}
        ELSE ${eb.ref("published_revision.body")} END -> 'title'`.as("title"),
    ])
    .orderBy("content_item.working_saved_at", (ob) => ob.desc().nullsLast())
    .orderBy("content_item.id", "desc")
    .execute();
  return rows.map((row) => {
    if (row.schema_version === null) {
      // content_item_working_copy_whole: no Working Copy and no live revision.
      throw new UnreadableProjectError("no Working Copy or live revision");
    }
    if (row.schema_version !== PROJECT_BODY_SCHEMA_VERSION) {
      throw new UnreadableProjectError("unknown schema version");
    }
    return {
      id: row.id,
      contentState: contentStateSchema.parse(row.content_state),
      // Stored as validated at save or publish time; deliberately not
      // re-validated. Absent, not null, when the body has no title.
      ...(row.title === null
        ? {}
        : { title: row.title as ProjectBody["title"] }),
      savedAt:
        row.working_saved_at === null ? null : toSavedAt(row.working_saved_at),
    };
  });
}

/** The two halves of an item's ETag. */
export interface ItemVersion {
  /** `site_state.db_epoch`. */
  readonly dbEpoch: string;
  /** The `bigint` edit_version as its decimal string. */
  readonly editVersion: string;
}

/** The item version a Save or Discard expects, from its `If-Match` ETag. */
export type ExpectedVersion = ItemVersion;

/**
 * Why a write's expected version no longer names the stored item: the
 * database was restored from another epoch (`restored`), or the item changed
 * since, its latest change being a Save (`saved_elsewhere`) or a Discard
 * (`discarded`).
 */
export type StaleReason = "restored" | "saved_elsewhere" | "discarded";

/** A Save's or Discard's 412: its ETag names an older version of the item. */
export interface StaleOutcome {
  readonly kind: "stale";
  readonly reason: StaleReason;
  /**
   * The instant of the item's latest change, RFC 3339 UTC, from the
   * database clock: its Working Copy's `working_saved_at`; else, after a
   * Discard, its `discarded_at`; else its current live revision's
   * `published_at`.
   */
  readonly savedAt: string;
  /**
   * The item's current version, as the locking statement read it under the
   * row lock: the values the expected version was compared against. Conflict
   * metadata for the 412's `ETag` header, not an authorization to retry.
   */
  readonly current: ItemVersion;
}

export type SaveOutcome =
  | { readonly kind: "saved"; readonly record: ProjectRecord }
  | { readonly kind: "not_found" }
  | StaleOutcome;

export type DiscardOutcome =
  | { readonly kind: "discarded"; readonly record: ProjectRecord }
  | { readonly kind: "not_found" }
  // The item has no Pending Changes: a Draft, Published or Unpublished item.
  | { readonly kind: "conflict" }
  | StaleOutcome;

type RejectedOutcome =
  { readonly kind: "not_found" } | { readonly kind: "conflict" } | StaleOutcome;

/**
 * How long a Save or Discard waits for the item's row lock before PostgreSQL
 * fails it with 55P03. Above `deadlock_timeout` (1 s by default), so a
 * deadlock is detected first and reported as 40P01.
 */
export const WRITE_LOCK_TIMEOUT = "2s";

/**
 * Thrown inside a Save or Discard transaction for a 404, 409 or 412 outcome,
 * so Kysely rolls the transaction back; `saveProject` and `discardProject`
 * catch it and return the outcome. Module-private: it never leaves this file.
 */
class RejectedWrite extends Error {
  constructor(readonly outcome: RejectedOutcome) {
    super("write rejected");
    this.name = "RejectedWrite";
  }
}

/**
 * Raised by a Discard on an item whose working slot holds content
 * references. A v1 Project body cannot produce one, and deleting them belongs
 * to the first story that adds internal references (deferred-work.md, Story
 * 5.7), so Discard fails closed: a 500, with the transaction rolled back and
 * nothing changed. The message names no content.
 */
export class WorkingReferencesError extends Error {
  constructor() {
    super("project has working-slot references; Discard cannot remove them");
    this.name = "WorkingReferencesError";
  }
}

/**
 * The start of every Save and Discard transaction (READ COMMITTED):
 *
 * 1. `lock_timeout` for this transaction only;
 * 2. the item row (only it: `published_revision` is immutable) locked
 *    `FOR UPDATE`, with its version, its Content State and the current
 *    `db_epoch`, so a concurrent write waits here and then sees the row the
 *    other one committed;
 * 3. the comparison, epoch first (`restored`), then version, against the
 *    locked row; on a mismatch only, a second statement classifies the
 *    item's latest change (`latestChange`), and the 412 carries the locked
 *    row's version as the current one.
 *
 * A missing item or a mismatch throws `RejectedWrite`, which ROLLs BACK the
 * transaction, so a rejected write changes nothing. Returns the locked row's
 * Content State, which is current after a lock wait (a column of the locked
 * row, re-read by PostgreSQL when the lock is granted).
 */
async function lockForWrite(
  trx: Transaction<DB>,
  id: string,
  expected: ExpectedVersion,
): Promise<{ readonly contentState: string }> {
  // set_config(…, true) is SET LOCAL with a bound value.
  await sql`SELECT set_config('lock_timeout', ${WRITE_LOCK_TIMEOUT}, true)`.execute(
    trx,
  );
  // Single-table in what it returns: under READ COMMITTED, a SELECT … FOR
  // UPDATE that waited for the lock re-reads only the locked row's newest
  // version, while rows it merely joins come from its pre-wait snapshot.
  const locked = await trx
    .selectFrom("content_item")
    .innerJoin("project", "project.item_id", "content_item.id")
    .crossJoin("site_state")
    .select([
      "content_item.edit_version",
      "content_item.content_state",
      "site_state.db_epoch",
    ])
    .where("content_item.id", "=", id)
    // The item row only, never the live revision or site_state.
    .forUpdate("content_item")
    .executeTakeFirst();
  if (locked === undefined) throw new RejectedWrite({ kind: "not_found" });
  const restored = locked.db_epoch !== expected.dbEpoch;
  if (restored || locked.edit_version !== expected.editVersion) {
    const latest = await latestChange(trx, id);
    throw new RejectedWrite({
      kind: "stale",
      reason: restored ? "restored" : latest.reason,
      savedAt: toSavedAt(latest.at),
      current: { dbEpoch: locked.db_epoch, editVersion: locked.edit_version },
    });
  }
  return { contentState: locked.content_state };
}

/**
 * Writes a Project's Working Copy, in any Content State, if, and only if, the
 * stored item still has the expected version. On a Published item this
 * creates the Working Copy, which makes it Published with Pending Changes
 * (the generated `content_state`); on any other state it replaces it. Only
 * the Working Copy columns, `discarded_at` (cleared: the latest change is now
 * this Save) and `edit_version` change: the live revision, the live pointer
 * and `first_published_at` are never written (nor could be, by grant). One
 * READ COMMITTED transaction: `lockForWrite`, then the UPDATE, raising
 * `edit_version` by exactly 1 (the 0003 trigger refuses anything else) and
 * stamping `working_saved_at` with the database clock at that statement,
 * after the lock was granted.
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
    // lockForWrite never rejects with a conflict; anything else is rethrown.
    if (error instanceof RejectedWrite && error.outcome.kind !== "conflict") {
      return error.outcome;
    }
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
    await lockForWrite(trx, id, expected);
    const item = await trx
      .updateTable("content_item")
      .set({
        working_body: JSON.stringify(save.body),
        working_governance: JSON.stringify(save.governance),
        working_schema_version: PROJECT_BODY_SCHEMA_VERSION,
        // This statement's start, after the lock wait: later than the
        // previous write's commit, unlike now() (the transaction's start).
        working_saved_at: sql<Date>`statement_timestamp()`,
        // 0005's CHECK allows a Discard marker only without a Working Copy.
        discarded_at: null,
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
 * Discards a Project's Pending Changes if, and only if, the stored item still
 * has the expected version and is Published with Pending Changes. One READ
 * COMMITTED transaction: `lockForWrite` (404, then 412 `restored`, then 412
 * for any other stale version), then the Content State of the locked row (409
 * `conflict` unless Published with Pending Changes), then a fail-closed check
 * that the item's working slot holds no content reference
 * (`WorkingReferencesError`, a 500), then one UPDATE that clears the four
 * Working Copy columns, stamps `discarded_at` with the database clock at that
 * statement and raises `edit_version` by exactly 1. The live revision, the
 * live pointer, `first_published_at`, references, slugs and `site_state` are
 * never written (nor could be, by grant); clearing the Working Copy of a live
 * item makes the generated Content State Published.
 *
 * Returns the item as Read would, in the same transaction: its live revision
 * with `savedAt: null` and the new ETag. A rejection rolls the transaction
 * back and changes nothing; a lock timeout (55P03) or a deadlock (40P01) is
 * thrown. Nothing is retried. `id` must be a valid decimal `bigint`.
 */
export async function discardProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
): Promise<DiscardOutcome> {
  try {
    return await discardInTransaction(db, id, expected);
  } catch (error) {
    if (error instanceof RejectedWrite) return error.outcome;
    throw error;
  }
}

function discardInTransaction(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
): Promise<DiscardOutcome> {
  return db.transaction().execute(async (trx): Promise<DiscardOutcome> => {
    const { contentState } = await lockForWrite(trx, id, expected);
    if (contentState !== "published_with_pending_changes") {
      throw new RejectedWrite({ kind: "conflict" });
    }
    const reference = await trx
      .selectFrom("content_reference")
      .select("slot")
      .where("source_item_id", "=", id)
      .where("slot", "=", "working")
      .limit(1)
      .executeTakeFirst();
    if (reference !== undefined) throw new WorkingReferencesError();
    await trx
      .updateTable("content_item")
      .set({
        working_body: null,
        working_governance: null,
        working_schema_version: null,
        working_saved_at: null,
        // After the lock wait, like a Save's working_saved_at.
        discarded_at: sql<Date>`statement_timestamp()`,
        edit_version: sql<string>`edit_version + 1`,
      })
      .where("id", "=", id)
      .execute();
    const record = await findProject(trx, id);
    // Unreachable: the row is locked by this transaction.
    if (record === undefined) throw new Error("discarded project not found");
    return { kind: "discarded", record };
  });
}

/**
 * The item's latest change, for a 412: a Working Copy means a Save
 * (`saved_elsewhere`, its `working_saved_at`); else a Discard marker means a
 * Discard (`discarded`, its `discarded_at`); else the content dates from the
 * current live revision (`saved_elsewhere`, its `published_at`; LC-1
 * guarantees a live revision whenever the Working Copy is absent). No
 * timestamps are compared: 0005's CHECK allows the marker only without a
 * Working Copy and every Save clears it, so a set marker means no Working
 * Copy has existed since that Discard.
 *
 * Called inside the write transaction after the row lock is granted: this
 * statement takes a fresh READ COMMITTED snapshot, so it sees what another
 * transaction committed while the write waited (a Save, a Discard, a moved
 * live pointer), and the held lock keeps the row stable until the
 * transaction ends.
 */
async function latestChange(
  trx: Transaction<DB>,
  id: string,
): Promise<{ reason: "saved_elsewhere" | "discarded"; at: Date }> {
  const row = await trx
    .selectFrom("content_item")
    .leftJoin("published_revision", (join) =>
      join
        .onRef("published_revision.id", "=", "content_item.live_revision_id")
        .onRef("published_revision.item_id", "=", "content_item.id"),
    )
    .select((eb) => [
      eb("content_item.working_body", "is not", null).as("has_working_copy"),
      "content_item.working_saved_at",
      "content_item.discarded_at",
      "published_revision.published_at",
    ])
    .where("content_item.id", "=", id)
    .executeTakeFirstOrThrow();
  const latest = row.has_working_copy
    ? { reason: "saved_elsewhere" as const, at: row.working_saved_at }
    : row.discarded_at !== null
      ? { reason: "discarded" as const, at: row.discarded_at }
      : { reason: "saved_elsewhere" as const, at: row.published_at };
  if (latest.at === null) {
    throw new UnreadableProjectError("no Working Copy or live revision");
  }
  return { reason: latest.reason, at: latest.at };
}
