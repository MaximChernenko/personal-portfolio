// The content lifecycle both content types share (story 13.1; extracted
// from the Project use cases of stories 5.3, 5.7 and 9.5; AD-4, AD-5, AD-8,
// AD-9, AD-10). Save, Discard and Publish of one `content_item`, each one
// READ COMMITTED transaction that starts with the same row lock and ETag
// comparison (`lockForWrite`), raises `edit_version` by exactly 1, and
// rolls back on every rejection. A `ContentTypeSpec` supplies what differs
// by type: the schema version, the publish tier, the available Locales, the
// slug a revision snapshots, the section numbers a Publish assigns (story
// 14.2), the items its body refers to (story 14.3), the rich text that may
// place media assets (story 15.1), the CV it names (story 20.3) and how the
// item is read; the NDA rule
// (domain/nda.ts) goes by the type itself; nothing else is parameterized.
// Unpublish and Delete (story 12.1) start the same way; only Projects have
// them. Queries run as portfolio_api, within the grants of migrations 0003,
// 0005, 0006, 0012, 0013, 0015, 0016 and 0017.
import type {
  ContentState,
  ItemNda,
  ItemReferrer,
  LocatedRichText,
  Locale,
  NdaConfirmation,
  ReferenceSlot,
} from "@portfolio/contracts";
import {
  confirmsNdaChecklist,
  contentStateSchema,
  NDA_CHECKLIST_VERSION,
} from "@portfolio/contracts";
import { sql, type Kysely, type Transaction } from "kysely";
import type { DB, Json } from "#api/adapters/db/database.js";
import { effectiveSensitivity } from "#api/domain/nda.js";
import type { ReadinessIssue } from "#api/domain/publish-readiness.js";
import {
  clearCv,
  insertCv,
  removeUnreferencedCvs,
  unknownCvIssues,
} from "./cv-references.js";
import {
  clearAssets,
  insertAssets,
  unknownAssetIssues,
} from "./media-references.js";
import {
  itemNda,
  PUBLISHED_REVISIONS,
  reviewOf,
  type PublishedRevision,
} from "./nda-standing.js";

/** An item with the two halves of its ETag, read in one snapshot. */
export interface ItemRecord<Body, Governance> {
  /** The `bigint` id as its decimal string. */
  readonly id: string;
  readonly contentState: ContentState;
  readonly body: Body;
  readonly governance: Governance;
  /**
   * `working_saved_at`, PostgreSQL's clock at the last create or Save, as
   * RFC 3339 UTC with milliseconds; `null` when the item has no Working Copy
   * and `body` and `governance` are its live revision's.
   */
  readonly savedAt: string | null;
  /**
   * What a Publish of this content needs, and when the live revision was
   * approved (story 16.1).
   */
  readonly nda: ItemNda;
  /** `site_state.db_epoch`. */
  readonly dbEpoch: string;
  /** The `bigint` edit_version as its decimal string. */
  readonly editVersion: string;
}

/** The item columns a record is read from. */
export interface ItemRow {
  id: string;
  content_state: string;
  edit_version: string;
  working_body: Json | null;
  working_governance: Json | null;
  working_schema_version: number | null;
  working_saved_at: Date | null;
  db_epoch: string;
  /** `PUBLISHED_REVISIONS`; `[]` for an item just created. */
  published_revisions: readonly PublishedRevision[];
}

/**
 * The item's current live revision, from a LEFT JOIN on its live pointer: all
 * NULL when it has none (a Draft or an Unpublished item).
 */
export interface LiveRevisionColumns {
  live_body: Json | null;
  live_governance: Json | null;
  live_schema_version: number | null;
}

export const ITEM_COLUMNS = [
  "id",
  "content_state",
  "edit_version",
  "working_body",
  "working_governance",
  "working_schema_version",
  "working_saved_at",
] as const;

/**
 * A `timestamptz` as RFC 3339 UTC with milliseconds. pg parses it into a
 * `Date`, truncating PostgreSQL's microseconds to milliseconds; the instant
 * is the database's, never the application clock.
 */
export function toSavedAt(value: Date): string {
  return value.toISOString();
}

/** Raises the type's unreadable-row error (a 500); the message names no content. */
export type Unreadable = (reason: string) => Error;

function currentContent(
  row: ItemRow & Partial<LiveRevisionColumns>,
  unreadable: Unreadable,
): {
  body: Json;
  governance: Json;
  schemaVersion: number | null;
  savedAt: Date | null;
} {
  if (row.working_body !== null) {
    // content_item_working_copy_whole: the Working Copy is all set or all NULL.
    if (row.working_governance === null || row.working_saved_at === null) {
      throw unreadable("incomplete Working Copy");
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
    throw unreadable("no Working Copy or live revision");
  }
  return {
    body: row.live_body,
    governance: row.live_governance,
    schemaVersion: row.live_schema_version ?? null,
    savedAt: null,
  };
}

/**
 * The item as the API returns it: its Working Copy when it has one, otherwise
 * its current live revision with `savedAt: null`. The live columns are absent
 * from rows that always carry a Working Copy (create and Save's RETURNING).
 * Stored content is returned as stored, never re-validated: a rule tightened
 * later must not make an existing item unreadable. An unknown schema version
 * is unreadable.
 */
export function recordFrom<Body, Governance>(
  row: ItemRow & Partial<LiveRevisionColumns>,
  type: ContentType,
  schemaVersion: number,
  unreadable: Unreadable,
): ItemRecord<Body, Governance> {
  const content = currentContent(row, unreadable);
  if (content.schemaVersion !== schemaVersion) {
    throw unreadable("unknown schema version");
  }
  return {
    id: row.id,
    contentState: contentStateSchema.parse(row.content_state),
    // Stored as validated at save or publish time; deliberately not
    // re-validated.
    body: content.body as Body,
    governance: content.governance as Governance,
    savedAt: content.savedAt === null ? null : toSavedAt(content.savedAt),
    nda: itemNda(type, content, row.published_revisions),
    dbEpoch: row.db_epoch,
    editVersion: row.edit_version,
  };
}

/** The two halves of an item's ETag. */
export interface ItemVersion {
  /** `site_state.db_epoch`. */
  readonly dbEpoch: string;
  /** The `bigint` edit_version as its decimal string. */
  readonly editVersion: string;
}

/**
 * The item version a Save, Discard or Publish expects, from its `If-Match`
 * ETag.
 */
export type ExpectedVersion = ItemVersion;

/**
 * Why a write's expected version no longer names the stored item: the
 * database was restored from another epoch (`restored`), or the item changed
 * since, its latest change being a Save (`saved_elsewhere`), a Discard
 * (`discarded`), an Unpublish (`unpublished`) or a Publish (`published`).
 */
export type StaleReason =
  "restored" | "saved_elsewhere" | "discarded" | "unpublished" | "published";

/**
 * A Save's, Discard's or Publish's 412: its ETag names an older version of
 * the item.
 */
export interface StaleOutcome {
  readonly kind: "stale";
  readonly reason: StaleReason;
  /**
   * The instant of the item's latest change, RFC 3339 UTC, from the
   * database clock: after an Unpublish, its `unpublished_at`; else its
   * Working Copy's `working_saved_at`; else, after a Discard, its
   * `discarded_at`; else its current live revision's `published_at`.
   */
  readonly savedAt: string;
  /**
   * The item's current version, as the locking statement read it under the
   * row lock: the values the expected version was compared against. Conflict
   * metadata for the 412's `ETag` header, not an authorization to retry.
   */
  readonly current: ItemVersion;
}

export type SaveOutcome<R> =
  | { readonly kind: "saved"; readonly record: R }
  | { readonly kind: "not_found" }
  // The body refers to an item that does not exist or has another type
  // (story 14.3), or places an asset that is not ready (story 15.1).
  | { readonly kind: "invalid"; readonly issues: readonly ReadinessIssue[] }
  | StaleOutcome;

export type DiscardOutcome<R> =
  | { readonly kind: "discarded"; readonly record: R }
  | { readonly kind: "not_found" }
  // The item has no Pending Changes: a Draft, Published or Unpublished item.
  | { readonly kind: "conflict" }
  | StaleOutcome;

export type PublishOutcome<R> =
  | { readonly kind: "published"; readonly record: R }
  | { readonly kind: "not_found" }
  // The item has no Working Copy: nothing saved to publish (Owner D2).
  | { readonly kind: "conflict" }
  // The Working Copy fails the publish tier, or refers to an item that is
  // not live.
  | { readonly kind: "invalid"; readonly issues: readonly ReadinessIssue[] }
  // The NDA checklist is needed and not confirmed, or the item cannot be
  // verified (story 16.1).
  | { readonly kind: "nda_blocked" }
  | StaleOutcome;

/** Other items refer to this one (story 12.1); nothing changed. */
export interface ReferencedOutcome {
  readonly kind: "referenced";
  readonly referrers: readonly ItemReferrer[];
}

export type UnpublishOutcome<R> =
  | { readonly kind: "unpublished"; readonly record: R }
  | { readonly kind: "not_found" }
  // The item is not live: a Draft, or already Unpublished.
  | { readonly kind: "conflict" }
  // The published version of another item refers to it.
  | ReferencedOutcome
  | StaleOutcome;

export type DeleteOutcome =
  | { readonly kind: "deleted" }
  | { readonly kind: "not_found" }
  // The item is live: it must be unpublished first.
  | { readonly kind: "conflict" }
  // Another item's published version or saved draft refers to it.
  | ReferencedOutcome
  // It was published, and its removal from the public site is not verified.
  | { readonly kind: "removal_unverified" }
  | StaleOutcome;

type RejectedOutcome =
  | Exclude<PublishOutcome<never>, { kind: "published" }>
  | Exclude<UnpublishOutcome<never>, { kind: "unpublished" }>
  | Exclude<DeleteOutcome, { kind: "deleted" }>;

/**
 * How long a Save, Discard or Publish waits for a lock (the item's row lock,
 * a concurrent slug reservation, the site_state row) before PostgreSQL fails
 * it with 55P03. Above `deadlock_timeout` (1 s by default), so a deadlock is
 * detected first and reported as 40P01.
 */
export const WRITE_LOCK_TIMEOUT = "2s";

/**
 * Thrown inside a write transaction for a rejected outcome (404, 409, 412,
 * 422), so Kysely rolls the transaction back; `saveItem`, `discardItem`,
 * `publishItem`, `unpublishItem` and `deleteItem` catch it and return the
 * outcome. Module-private: it never leaves this file.
 */
class RejectedWrite extends Error {
  constructor(readonly outcome: RejectedOutcome) {
    super("write rejected");
    this.name = "RejectedWrite";
  }
}

/**
 * Raised by a Discard or a Publish on an item whose working slot holds
 * content references although its type has none (`references: null`, a
 * Project): its body cannot produce one, so both fail closed: a 500, with the
 * transaction rolled back and nothing changed (deferred-work.md, Story 5.7;
 * story 9.5 Owner D6). The message names no content.
 */
export class WorkingReferencesError extends Error {
  constructor(
    operation: "Discard" | "Publish" = "Discard",
    type: ContentType = "project",
  ) {
    super(
      `${type} has working-slot references; ${operation} cannot handle them`,
    );
    this.name = "WorkingReferencesError";
  }
}

export type ContentType = "project" | "profile";

/** A Working Copy as Save stores it and Publish reads it back. */
export interface WorkingCopy<Body, Governance> {
  readonly body: Body;
  readonly governance: Governance;
}

/**
 * The items a type's body refers to by id (AD-7, story 14.3): one ordered
 * list of ids, all of one type. The lifecycle keeps `content_reference` equal
 * to the bodies it writes and checks the targets; the body stays the only
 * place with the order.
 */
export interface ReferencesSpec<Body> {
  /** The type every referenced item must have. */
  readonly target: ContentType;
  /** The referenced item ids, unique, in the body's order. */
  readonly ids: (body: Body) => readonly string[];
  /** Where the list is, from the request body's root; an issue adds the index. */
  readonly path: readonly string[];
  /** The 422 message of a Save naming no item of the target type. */
  readonly unknown: string;
  /** The 422 message of a Publish naming an item that is not live. */
  readonly notLive: string;
}

/**
 * What differs between the content types the lifecycle serves (story
 * 13.1). No registry: each type's module builds its one spec.
 */
export interface ContentTypeSpec<Body, Governance, R> {
  readonly type: ContentType;
  /** The body `schema_version` Save writes and Publish requires. */
  readonly schemaVersion: number;
  /**
   * The subtype table an item of this type must have a row in (Project:
   * `project`), or `null` (the Profile has none, AD-4).
   */
  readonly subtype: "project" | null;
  readonly unreadable: Unreadable;
  /** The publish tier on the Working Copy (AD-6). */
  readonly readiness: (
    workingCopy: WorkingCopy<Body, Governance>,
  ) =>
    | { readonly ready: true }
    | { readonly ready: false; readonly issues: readonly ReadinessIssue[] };
  /** The shared availability function of the type (AD-6). */
  readonly availableLocales: (body: Body) => readonly Locale[];
  /** The slug the new revision snapshots, inside the Publish transaction. */
  readonly slug: (
    trx: Transaction<DB>,
    id: string,
    body: Body,
  ) => Promise<string>;
  /**
   * Assigns the permanent numbers of the body's sections, inside the Publish
   * transaction, under the item's row lock (AD-8, story 14.2); `null` for a
   * type without numbered sections. It writes its own registry only: the
   * revision stays the SQL copy of the Working Copy.
   */
  readonly numberSections:
    ((trx: Transaction<DB>, id: string, body: Body) => Promise<void>) | null;
  /** The items the body refers to; `null` for a type without references. */
  readonly references: ReferencesSpec<Body> | null;
  /** Every rich-text value of the body, whose images place media assets. */
  readonly richTexts: (body: Body) => readonly LocatedRichText[];
  /**
   * The hash of the CV the body names, if any (story 20.3); `null` for a type
   * that has none.
   */
  readonly cv: ((body: Body) => string | undefined) | null;
  /** The item as Read returns it, inside the write transaction. */
  readonly read: (db: Kysely<DB>, id: string) => Promise<R | undefined>;
}

/**
 * The start of every write transaction of an item (READ COMMITTED):
 *
 * 1. `lock_timeout` for this transaction only;
 * 2. the item row (only it: `published_revision` is immutable), of the
 *    spec's type and with its subtype row when it has one, locked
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
  spec: Pick<
    ContentTypeSpec<unknown, unknown, unknown>,
    "type" | "subtype" | "unreadable"
  >,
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
    .crossJoin("site_state")
    .select([
      "content_item.edit_version",
      "content_item.content_state",
      "site_state.db_epoch",
    ])
    .where("content_item.id", "=", id)
    .where("content_item.type", "=", spec.type)
    .$if(spec.subtype === "project", (query) =>
      query.where((eb) =>
        eb.exists(
          eb
            .selectFrom("project")
            .select("project.item_id")
            .whereRef("project.item_id", "=", "content_item.id"),
        ),
      ),
    )
    // The item row only, never the live revision or site_state.
    .forUpdate("content_item")
    .executeTakeFirst();
  if (locked === undefined) throw new RejectedWrite({ kind: "not_found" });
  const restored = locked.db_epoch !== expected.dbEpoch;
  if (restored || locked.edit_version !== expected.editVersion) {
    const latest = await latestChange(trx, id, spec.unreadable);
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
 * The item's latest change, for a 412: an Unpublish marker means an
 * Unpublish (`unpublished`, its `unpublished_at`; story 12.1: the item then
 * always has a Working Copy, and the next Save or Publish clears the marker);
 * else a Working Copy means a Save
 * (`saved_elsewhere`, its `working_saved_at`); else a Discard marker means a
 * Discard (`discarded`, its `discarded_at`); else the content dates from the
 * current live revision, whose Publish was the latest change (`published`,
 * its `published_at`; story 9.5, 5.7 Decision 2; LC-1 guarantees a live
 * revision whenever the Working Copy is absent). No timestamps are compared:
 * 0005's CHECK allows the marker only without a Working Copy, every Save
 * clears it and Publish starts from a Working Copy and never sets it, so a
 * set marker means no Working Copy has existed since that Discard.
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
  unreadable: Unreadable,
): Promise<{
  reason: Exclude<StaleReason, "restored">;
  at: Date;
}> {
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
      "content_item.unpublished_at",
      "published_revision.published_at",
    ])
    .where("content_item.id", "=", id)
    .executeTakeFirstOrThrow();
  const latest =
    row.unpublished_at !== null
      ? { reason: "unpublished" as const, at: row.unpublished_at }
      : row.has_working_copy
        ? { reason: "saved_elsewhere" as const, at: row.working_saved_at }
        : row.discarded_at !== null
          ? { reason: "discarded" as const, at: row.discarded_at }
          : { reason: "published" as const, at: row.published_at };
  if (latest.at === null) {
    throw unreadable("no Working Copy or live revision");
  }
  return { reason: latest.reason, at: latest.at };
}

/**
 * Writes an item's Working Copy, in any Content State, if, and only if, the
 * stored item still has the expected version. On a Published item this
 * creates the Working Copy, which makes it Published with Pending Changes
 * (the generated `content_state`); on any other state it replaces it. Only
 * the Working Copy columns, `discarded_at` and `unpublished_at` (cleared: the
 * latest change is now this Save) and `edit_version` change: the live revision, the live pointer
 * and `first_published_at` are never written (only Publish writes them, under
 * 0006's grants). One READ COMMITTED transaction: `lockForWrite`, then the
 * UPDATE, raising `edit_version` by exactly 1 (the 0003 trigger refuses
 * anything else) and stamping `working_saved_at` with the database clock at
 * that statement, after the lock was granted. For a type with references,
 * every referenced item must exist with the target type (422 otherwise), and
 * the item's working slot is rebuilt from the saved body; its live slot is
 * not touched. The media assets its images place are treated the same way
 * (story 15.1): each must be ready, and the working slot of
 * `media_reference` is rebuilt; and so is the CV a Profile names (story 20.3),
 * after which files that nothing names any more are deleted (./cv-references.ts).
 *
 * The comparison and the write happen under the same row lock, so there is
 * no gap between check and write. A lock timeout (55P03) or a deadlock
 * (40P01) is thrown, rolling the transaction back. Nothing is retried. `id`
 * must be a valid decimal `bigint`, `save` must already have passed the
 * type's save tier.
 */
export async function saveItem<Body, Governance, R>(
  db: Kysely<DB>,
  spec: ContentTypeSpec<Body, Governance, R>,
  id: string,
  expected: ExpectedVersion,
  save: WorkingCopy<Body, Governance>,
): Promise<SaveOutcome<R>> {
  try {
    return await db
      .transaction()
      .execute(async (trx): Promise<SaveOutcome<R>> => {
        await lockForWrite(trx, spec, id, expected);
        if (spec.references !== null) {
          const targets = spec.references.ids(save.body);
          const found = await lockTargets(trx, spec.references, targets, "key");
          rejectTargets(
            spec.references,
            targets,
            spec.references.unknown,
            (t) => found.has(t),
          );
          await clearReferences(trx, id, ["working"]);
          await insertReferences(trx, id, "working", targets);
        }
        const values = spec.richTexts(save.body);
        const cv = spec.cv?.(save.body);
        const issues = [
          ...(await unknownAssetIssues(trx, values)),
          ...(await unknownCvIssues(trx, cv)),
        ];
        if (issues.length > 0) {
          throw new RejectedWrite({ kind: "invalid", issues });
        }
        await clearAssets(trx, id, ["working"]);
        await insertAssets(trx, id, "working", values);
        if (spec.cv !== null) {
          await clearCv(trx, id, ["working"]);
          await insertCv(trx, id, "working", cv);
          await removeUnreferencedCvs(trx);
        }
        await trx
          .updateTable("content_item")
          .set({
            working_body: JSON.stringify(save.body),
            working_governance: JSON.stringify(save.governance),
            working_schema_version: spec.schemaVersion,
            // This statement's start, after the lock wait: later than the
            // previous write's commit, unlike now() (the transaction's start).
            working_saved_at: sql<Date>`statement_timestamp()`,
            // 0005's CHECK allows a Discard marker only without a Working Copy.
            discarded_at: null,
            unpublished_at: null,
            edit_version: sql<string>`edit_version + 1`,
          })
          .where("id", "=", id)
          .execute();
        const record = await spec.read(trx, id);
        // Unreachable: the row is locked by this transaction.
        if (record === undefined) {
          throw new Error(`saved ${spec.type} not found`);
        }
        return { kind: "saved", record };
      });
  } catch (error) {
    // A Save rejects only with these three; anything else is rethrown.
    if (
      error instanceof RejectedWrite &&
      (error.outcome.kind === "not_found" ||
        error.outcome.kind === "stale" ||
        error.outcome.kind === "invalid")
    ) {
      return error.outcome;
    }
    throw error;
  }
}

/**
 * Locks the referenced items in ascending id order and returns those that
 * exist with the target type, each with whether it is live. Called only while
 * the source item is locked, so a source is always locked before its targets,
 * and nothing may lock them the other way round (AD-5, story 14.3).
 *
 * `key` (Save) is FOR KEY SHARE, the lock the foreign key takes anyway: the
 * item cannot disappear before the row is written. `share` (Publish) is FOR
 * SHARE, so no transaction can change the item's live pointer until this one
 * ends. A concurrent write of the item is waited for (`lock_timeout`, 503),
 * and its committed row is the one read here.
 */
async function lockTargets(
  trx: Transaction<DB>,
  references: Pick<ReferencesSpec<never>, "target">,
  targets: readonly string[],
  strength: "key" | "share",
): Promise<ReadonlyMap<string, { readonly live: boolean }>> {
  if (targets.length === 0) return new Map();
  const rows = await trx
    .selectFrom("content_item")
    .select(["id", "live_revision_id"])
    .where("id", "in", [...targets])
    .where("type", "=", references.target)
    // Rows are locked in this order; an id never changes.
    .orderBy("id")
    .$if(strength === "key", (query) => query.forKeyShare())
    .$if(strength === "share", (query) => query.forShare())
    .execute();
  return new Map(
    rows.map((row) => [row.id, { live: row.live_revision_id !== null }]),
  );
}

/** Rejects (422) every target that fails `accepts`, each on its own entry. */
function rejectTargets(
  references: Pick<ReferencesSpec<never>, "path">,
  targets: readonly string[],
  message: string,
  accepts: (target: string) => boolean,
): void {
  const issues = targets.flatMap((target, index) =>
    accepts(target) ? [] : [{ path: [...references.path, index], message }],
  );
  if (issues.length > 0) throw new RejectedWrite({ kind: "invalid", issues });
}

/** Deletes the item's own references in `slots`. */
async function clearReferences(
  trx: Transaction<DB>,
  id: string,
  slots: readonly ReferenceSlot[],
): Promise<void> {
  await trx
    .deleteFrom("content_reference")
    .where("source_item_id", "=", id)
    .where("slot", "in", [...slots])
    .execute();
}

/** Writes one row per target into an empty slot. */
async function insertReferences(
  trx: Transaction<DB>,
  id: string,
  slot: ReferenceSlot,
  targets: readonly string[],
): Promise<void> {
  if (targets.length === 0) return;
  await trx
    .insertInto("content_reference")
    .values(
      targets.map((target) => ({
        source_item_id: id,
        slot,
        target_item_id: target,
      })),
    )
    .execute();
}

/**
 * Fails closed on working-slot references of a type that has none
 * (`WorkingReferencesError`).
 */
async function refuseWorkingReferences(
  trx: Transaction<DB>,
  id: string,
  operation: "Discard" | "Publish",
  type: ContentType,
): Promise<void> {
  const reference = await trx
    .selectFrom("content_reference")
    .select("slot")
    .where("source_item_id", "=", id)
    .where("slot", "=", "working")
    .limit(1)
    .executeTakeFirst();
  if (reference !== undefined)
    throw new WorkingReferencesError(operation, type);
}

/**
 * Discards an item's Pending Changes if, and only if, the stored item still
 * has the expected version and is Published with Pending Changes. One READ
 * COMMITTED transaction: `lockForWrite` (404, then 412 `restored`, then 412
 * for any other stale version), then the Content State of the locked row (409
 * `conflict` unless Published with Pending Changes), then the working slot:
 * emptied for a type with references, and for any other a fail-closed check
 * that it is empty (`WorkingReferencesError`, a 500), and the working media
 * references are emptied, then one UPDATE that clears the four
 * Working Copy columns, stamps `discarded_at` with the database clock at that
 * statement and raises `edit_version` by exactly 1. The live revision, the
 * live pointer, `first_published_at`, live references, slugs and `site_state`
 * are never written (only Publish writes live state, under 0006's grants);
 * clearing the Working Copy of a live item makes the generated Content State
 * Published.
 *
 * Returns the item as Read would, in the same transaction: its live revision
 * with `savedAt: null` and the new ETag. A rejection rolls the transaction
 * back and changes nothing; a lock timeout (55P03) or a deadlock (40P01) is
 * thrown. Nothing is retried. `id` must be a valid decimal `bigint`.
 */
export async function discardItem<Body, Governance, R>(
  db: Kysely<DB>,
  spec: ContentTypeSpec<Body, Governance, R>,
  id: string,
  expected: ExpectedVersion,
): Promise<DiscardOutcome<R>> {
  try {
    return await db
      .transaction()
      .execute(async (trx): Promise<DiscardOutcome<R>> => {
        const { contentState } = await lockForWrite(trx, spec, id, expected);
        if (contentState !== "published_with_pending_changes") {
          throw new RejectedWrite({ kind: "conflict" });
        }
        if (spec.references === null) {
          await refuseWorkingReferences(trx, id, "Discard", spec.type);
        } else {
          await clearReferences(trx, id, ["working"]);
        }
        await clearAssets(trx, id, ["working"]);
        if (spec.cv !== null) {
          await clearCv(trx, id, ["working"]);
          await removeUnreferencedCvs(trx);
        }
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
        const record = await spec.read(trx, id);
        // Unreachable: the row is locked by this transaction.
        if (record === undefined) {
          throw new Error(`discarded ${spec.type} not found`);
        }
        return { kind: "discarded", record };
      });
  } catch (error) {
    if (
      error instanceof RejectedWrite &&
      (error.outcome.kind === "not_found" ||
        error.outcome.kind === "conflict" ||
        error.outcome.kind === "stale")
    ) {
      return error.outcome;
    }
    throw error;
  }
}

/**
 * Publishes an item's saved Working Copy as its new live revision if, and
 * only if, the stored item still has the expected version (story 9.5;
 * AD-10). One READ COMMITTED transaction, which every rejection or error
 * rolls back:
 *
 * 1. `lockForWrite`: `lock_timeout`, the item row `FOR UPDATE`, 404, then 412
 *    (`restored`, else the latest change's reason);
 * 2. under that lock, the Working Copy, and the last published and the live
 *    revision with their NDA approvals: no Working Copy is 409 `conflict`
 *    (Owner D2); an unknown schema version is the type's unreadable error
 *    (500);
 * 3. the publish tier, on that Working Copy: 422 with its issues;
 * 4. the NDA rule on all three (`domain/nda.ts`, story 16.1): 409
 *    `nda_publish_blocked` when any of them cannot be verified, whatever was
 *    confirmed, and otherwise when a review is needed and `confirmation` does
 *    not hold the whole current checklist;
 * 5. the references: a type with them locks its Working Copy's targets `FOR
 *    SHARE` and refuses one that is not live (422, on its entry), then empties
 *    both slots and rebuilds the live one from that same Working Copy; for any
 *    other type a working-slot reference throws `WorkingReferencesError`
 *    (500; Owner D6). Then the media assets: both slots are emptied and the
 *    live one is rebuilt from the images that same Working Copy places (story
 *    15.2), which is what the export lists and the build may download. The
 *    Profile's CV goes the same way (story 20.3);
 * 6. the slug, from the spec (Project: its registry row or a reservation;
 *    Profile: the fixed `profile`), then the numbers of its new sections
 *    (Project: its ADRs, story 14.2);
 * 7. the revision, copied in SQL from the persisted Working Copy, with the
 *    item's next revision number, the available Locales, the effective-NDA
 *    snapshot and the slug; `published_at` is the database's. When step 4
 *    needed a review, its approval right after it, bound to that revision and
 *    the checklist version, timed by the database;
 * 8. `site_state.content_version` raised by 1 in one atomic statement, the
 *    last lock taken (C1);
 * 9. the item: live pointer, `live_content_version` (step 8's value),
 *    `first_published_at` kept or set from the database clock, Working Copy
 *    and `unpublished_at` cleared, `edit_version` + 1; the item's removal
 *    row, if it was Unpublished, is deleted: it is meant to be public again,
 *    so no check of the earlier removal concerns it any more (story 12.1);
 * 10. the item as Read returns it, in the same transaction.
 *
 * Lock order: item row, referenced items by ascending id (Profile), slug
 * registry and ADR numbers (Project), site_state. A lock timeout (55P03) or
 * deadlock (40P01) is thrown, rolling everything back. Nothing is retried. `discarded_at` is never written: the Working Copy Publish starts
 * from already holds a NULL marker. `id` must be a valid decimal `bigint`.
 */
export async function publishItem<Body, Governance, R>(
  db: Kysely<DB>,
  spec: ContentTypeSpec<Body, Governance, R>,
  id: string,
  expected: ExpectedVersion,
  confirmation?: NdaConfirmation,
): Promise<PublishOutcome<R>> {
  try {
    return await db
      .transaction()
      .execute(async (trx): Promise<PublishOutcome<R>> => {
        await lockForWrite(trx, spec, id, expected);
        // A fresh READ COMMITTED snapshot, after the lock was granted: the
        // row as the last write committed it, held stable by the lock.
        const current = await trx
          .selectFrom("content_item")
          .select([
            "content_item.working_body",
            "content_item.working_governance",
            "content_item.working_schema_version",
            PUBLISHED_REVISIONS.as("published_revisions"),
          ])
          .where("content_item.id", "=", id)
          .executeTakeFirstOrThrow();
        if (current.working_body === null) {
          throw new RejectedWrite({ kind: "conflict" });
        }
        if (current.working_governance === null) {
          throw spec.unreadable("incomplete Working Copy");
        }
        if (current.working_schema_version !== spec.schemaVersion) {
          throw spec.unreadable("unknown schema version");
        }
        const workingCopy: WorkingCopy<Body, Governance> = {
          body: current.working_body as Body,
          governance: current.working_governance as Governance,
        };

        const readiness = spec.readiness(workingCopy);
        if (!readiness.ready) {
          throw new RejectedWrite({
            kind: "invalid",
            issues: readiness.issues,
          });
        }

        const review = reviewOf(
          spec.type,
          workingCopy,
          current.published_revisions,
        );
        // Unverifiable first: no confirmation can settle that.
        if (
          review === "unverifiable" ||
          (review !== "none" && !confirmsNdaChecklist(confirmation))
        ) {
          throw new RejectedWrite({ kind: "nda_blocked" });
        }

        if (spec.references === null) {
          await refuseWorkingReferences(trx, id, "Publish", spec.type);
        } else {
          const targets = spec.references.ids(workingCopy.body);
          const found = await lockTargets(
            trx,
            spec.references,
            targets,
            "share",
          );
          rejectTargets(
            spec.references,
            targets,
            spec.references.notLive,
            (target) => found.get(target)?.live === true,
          );
          await clearReferences(trx, id, ["working", "live"]);
          await insertReferences(trx, id, "live", targets);
        }

        // The Working Copy's own references keep these from being deleted; the
        // lock keeps it so while those references are replaced.
        const values = spec.richTexts(workingCopy.body);
        const cv = spec.cv?.(workingCopy.body);
        const issues = [
          ...(await unknownAssetIssues(trx, values)),
          ...(await unknownCvIssues(trx, cv)),
        ];
        if (issues.length > 0) {
          throw new RejectedWrite({ kind: "invalid", issues });
        }
        await clearAssets(trx, id, ["working", "live"]);
        await insertAssets(trx, id, "live", values);
        if (spec.cv !== null) {
          await clearCv(trx, id, ["working", "live"]);
          await insertCv(trx, id, "live", cv);
          await removeUnreferencedCvs(trx);
        }

        const slug = await spec.slug(trx, id, workingCopy.body);
        await spec.numberSections?.(trx, id, workingCopy.body);

        const revision = await trx
          .insertInto("published_revision")
          .columns([
            "item_id",
            "revision_no",
            "schema_version",
            "body",
            "governance",
            "available_locales",
            "nda_effective_sensitive",
            "slug",
          ])
          .expression((eb) =>
            eb
              .selectFrom("content_item")
              .select((select) => [
                "content_item.id",
                // Serialized by the item's row lock; UNIQUE (item_id,
                // revision_no) is the backstop.
                select
                  .selectFrom("published_revision")
                  .select(
                    sql<number>`coalesce(max(revision_no), 0) + 1`.as("next"),
                  )
                  .whereRef(
                    "published_revision.item_id",
                    "=",
                    "content_item.id",
                  )
                  .$asScalar()
                  .as("revision_no"),
                // Copied in SQL, so the revision is the persisted Working Copy.
                "content_item.working_schema_version",
                "content_item.working_body",
                "content_item.working_governance",
                sql<
                  string[]
                >`${[...spec.availableLocales(workingCopy.body)]}::text[]`.as(
                  "available_locales",
                ),
                sql<boolean>`${effectiveSensitivity(
                  workingCopy.governance,
                  spec.type,
                  workingCopy.body,
                )}::boolean`.as("nda_effective_sensitive"),
                sql<string>`${slug}::text`.as("slug"),
              ])
              .where("content_item.id", "=", id),
          )
          .returning("id")
          .executeTakeFirstOrThrow();

        if (review !== "none") {
          await trx
            .insertInto("nda_confirmation")
            .values({
              revision_id: revision.id,
              checklist_version: NDA_CHECKLIST_VERSION,
            })
            .execute();
        }

        // One atomic statement, the last lock taken: concurrent Publishes
        // queue on the row and each re-reads the committed value, so none is
        // lost.
        const site = await trx
          .updateTable("site_state")
          .set({ content_version: sql<string>`content_version + 1` })
          .returning("content_version")
          .executeTakeFirstOrThrow();

        await trx
          .updateTable("content_item")
          .set({
            live_revision_id: revision.id,
            live_content_version: site.content_version,
            // Database clock; kept from the item's first Publish (0006 guard).
            first_published_at: sql<Date>`coalesce(first_published_at, statement_timestamp())`,
            working_body: null,
            working_governance: null,
            working_schema_version: null,
            working_saved_at: null,
            unpublished_at: null,
            edit_version: sql<string>`edit_version + 1`,
          })
          .where("id", "=", id)
          .execute();
        await clearRemoval(trx, id);

        const record = await spec.read(trx, id);
        // Unreachable: the row is locked by this transaction.
        if (record === undefined) {
          throw new Error(`published ${spec.type} not found`);
        }
        return { kind: "published", record };
      });
  } catch (error) {
    if (
      error instanceof RejectedWrite &&
      error.outcome.kind !== "referenced" &&
      error.outcome.kind !== "removal_unverified"
    ) {
      return error.outcome;
    }
    throw error;
  }
}

/** Forgets the item's removal, verified or not. */
async function clearRemoval(trx: Transaction<DB>, id: string): Promise<void> {
  await trx.deleteFrom("item_removal").where("item_id", "=", id).execute();
}

/**
 * Rejects (409 `item_referenced`) while another item refers to this one from
 * one of `slots`, naming each with the slots it does so from. The referring
 * items are read, never locked (AD-5: a Profile write locks the Profile
 * first, then its Projects). That is enough: this transaction holds the item
 * `FOR UPDATE`, and a Save or Publish must lock a target before it writes the
 * reference, so none can appear before this one ends; and this statement's
 * snapshot is taken after the lock was granted, so it sees every reference
 * committed until then.
 */
async function refuseReferrers(
  trx: Transaction<DB>,
  id: string,
  slots: readonly ReferenceSlot[],
): Promise<void> {
  const rows = await trx
    .selectFrom("content_reference")
    .innerJoin(
      "content_item",
      "content_item.id",
      "content_reference.source_item_id",
    )
    .select([
      "content_item.id",
      "content_item.type",
      "content_item.content_state",
      sql<
        ReferenceSlot[]
      >`array_agg(content_reference.slot ORDER BY content_reference.slot)`.as(
        "slots",
      ),
    ])
    .where("content_reference.target_item_id", "=", id)
    .where("content_reference.slot", "in", [...slots])
    .groupBy([
      "content_item.id",
      "content_item.type",
      "content_item.content_state",
    ])
    .orderBy("content_item.id")
    .execute();
  if (rows.length === 0) return;
  throw new RejectedWrite({
    kind: "referenced",
    referrers: rows.map((row) => ({
      id: row.id,
      type: row.type as ContentType,
      contentState: contentStateSchema.parse(row.content_state),
      slots: row.slots,
    })),
  });
}

/**
 * Withdraws a live item if, and only if, the stored item still has the
 * expected version (story 12.1; AD-4, AD-7, AD-11). One READ COMMITTED
 * transaction, which every rejection or error rolls back:
 *
 * 1. `lockForWrite`: 404, then 412;
 * 2. 409 `conflict` unless the item is live;
 * 3. 409 `item_referenced` while another item's published version refers to
 *    it. A saved draft does not block: publishing that draft is refused later;
 * 4. without a Working Copy, the live revision becomes it, copied in SQL, with
 *    the assets it places in the working slot; an existing one is kept with
 *    its `working_saved_at`. The live media slot is emptied, so the export and
 *    the build no longer have the item's images on its account;
 * 5. `site_state.content_version` raised by 1, the last shared lock taken;
 * 6. the item: live pointer cleared, `unpublished_at` set, `edit_version` + 1.
 *    `first_published_at` stays (0006), and so do its slug and ADR numbers;
 * 7. its removal: the withdrawn revision and step 5's version, unverified.
 *
 * Nothing of another item changes. Returns the item as Read would. The caller
 * dispatches the deployment after the commit. Only a type without references
 * of its own can be unpublished. `id` must be a valid decimal `bigint`.
 */
export async function unpublishItem<Body, Governance, R>(
  db: Kysely<DB>,
  spec: ContentTypeSpec<Body, Governance, R> & { readonly references: null },
  id: string,
  expected: ExpectedVersion,
): Promise<UnpublishOutcome<R>> {
  try {
    return await db
      .transaction()
      .execute(async (trx): Promise<UnpublishOutcome<R>> => {
        await lockForWrite(trx, spec, id, expected);
        // A fresh snapshot, after the lock was granted.
        const current = await trx
          .selectFrom("content_item")
          .select((eb) => [
            "live_revision_id",
            eb("working_body", "is not", null).as("has_working_copy"),
          ])
          .where("id", "=", id)
          .executeTakeFirstOrThrow();
        const revisionId = current.live_revision_id;
        if (revisionId === null) throw new RejectedWrite({ kind: "conflict" });
        await refuseReferrers(trx, id, ["live"]);

        if (!current.has_working_copy) {
          await trx
            .insertInto("media_reference")
            .columns(["source_item_id", "slot", "asset_id"])
            .expression((eb) =>
              eb
                .selectFrom("media_reference")
                .select([
                  "source_item_id",
                  sql<string>`'working'`.as("slot"),
                  "asset_id",
                ])
                .where("source_item_id", "=", id)
                .where("slot", "=", "live"),
            )
            .execute();
        }
        await clearAssets(trx, id, ["live"]);

        const site = await trx
          .updateTable("site_state")
          .set({ content_version: sql<string>`content_version + 1` })
          .returning("content_version")
          .executeTakeFirstOrThrow();

        // The revision's column, for a Working Copy made from it.
        const fromRevision = <T>(column: string) =>
          sql<T>`(SELECT ${sql.ref(column)} FROM published_revision WHERE id = ${revisionId})`;
        await trx
          .updateTable("content_item")
          .set({
            live_revision_id: null,
            ...(current.has_working_copy
              ? {}
              : {
                  working_body: fromRevision<string>("body"),
                  working_governance: fromRevision<string>("governance"),
                  working_schema_version:
                    fromRevision<number>("schema_version"),
                  working_saved_at: sql<Date>`statement_timestamp()`,
                }),
            // 0005's CHECK allows a Discard marker only without a Working Copy.
            discarded_at: null,
            unpublished_at: sql<Date>`statement_timestamp()`,
            edit_version: sql<string>`edit_version + 1`,
          })
          .where("id", "=", id)
          .execute();

        // A row can only be left by an API older than this story (0016).
        await clearRemoval(trx, id);
        await trx
          .insertInto("item_removal")
          .values({
            item_id: id,
            revision_id: revisionId,
            content_version: site.content_version,
          })
          .execute();

        const record = await spec.read(trx, id);
        // Unreachable: the row is locked by this transaction.
        if (record === undefined) {
          throw new Error(`unpublished ${spec.type} not found`);
        }
        return { kind: "unpublished", record };
      });
  } catch (error) {
    if (
      error instanceof RejectedWrite &&
      (error.outcome.kind === "not_found" ||
        error.outcome.kind === "conflict" ||
        error.outcome.kind === "referenced" ||
        error.outcome.kind === "stale")
    ) {
      return error.outcome;
    }
    throw error;
  }
}

/**
 * Deletes an item for good if, and only if, the stored item still has the
 * expected version (story 12.1; AD-4, Owner decision D2, 2026-12-24). One READ
 * COMMITTED transaction: `lockForWrite` (404, 412), then 409 `conflict` for a
 * live item, 409 `item_referenced` while any other item refers to it, from its
 * published version or its saved draft, and, for an item that was ever
 * published, 409 `removal_unverified` unless its removal row holds a
 * verification of the current `db_epoch`; a missing row is no verification.
 * Then one DELETE, whose cascades take the item's revisions and approvals, ADR
 * numbers, own references and removal; its slug stays reserved (0004) and its
 * media assets stay.
 *
 * Nothing public changes, so `content_version` does not either and nothing is
 * deployed. The database refuses a live or referenced item on its own (0016,
 * 0004). `id` must be a valid decimal `bigint`.
 */
export async function deleteItem(
  db: Kysely<DB>,
  spec: Pick<
    ContentTypeSpec<unknown, unknown, unknown>,
    "type" | "subtype" | "unreadable"
  >,
  id: string,
  expected: ExpectedVersion,
): Promise<DeleteOutcome> {
  try {
    return await db.transaction().execute(async (trx) => {
      const { contentState } = await lockForWrite(trx, spec, id, expected);
      if (contentState !== "draft" && contentState !== "unpublished") {
        throw new RejectedWrite({ kind: "conflict" });
      }
      await refuseReferrers(trx, id, ["working", "live"]);
      if (contentState === "unpublished") {
        const verified = await trx
          .selectFrom("item_removal")
          .innerJoin(
            "site_state",
            "site_state.db_epoch",
            "item_removal.checked_db_epoch",
          )
          .select("item_removal.item_id")
          .where("item_removal.item_id", "=", id)
          .where("item_removal.check_result", "=", "removed")
          .executeTakeFirst();
        if (verified === undefined) {
          throw new RejectedWrite({ kind: "removal_unverified" });
        }
      }
      await trx.deleteFrom("content_item").where("id", "=", id).execute();
      return { kind: "deleted" as const };
    });
  } catch (error) {
    if (
      error instanceof RejectedWrite &&
      error.outcome.kind !== "invalid" &&
      error.outcome.kind !== "nda_blocked"
    ) {
      return error.outcome;
    }
    throw error;
  }
}
