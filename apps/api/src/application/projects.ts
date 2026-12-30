// Project create and read (story 5.2), Save (story 5.3; on every Content
// State since story 5.6), Discard (story 5.7), Publish (story 9.5), Unpublish
// and Delete (story 12.1) and the list (story 5.4; AD-3, AD-4, AD-5, AD-10). Queries run as portfolio_api.
// Content State is only ever read from the generated `content_state` column,
// and stored content is returned as stored, never re-validated: a rule
// tightened later must not make an existing item unreadable. Only Publish and
// Unpublish write live state (a new revision, a slug registry row, the live pointer,
// first_published_at, live_content_version, site_state.content_version and
// the numbers of new ADRs), within the column grants of migrations 0006 and
// 0011; nothing ever updates a revision, a slug row or an ADR number, only
// the Delete of the whole Project removes its revisions and ADR numbers (its
// slug stays reserved), and a Project never writes content_reference: it refers to no other
// item.
//
// The writes run the lifecycle shared with the Profile
// (./content-lifecycle.ts, story 13.1) with the Project spec below: the
// `project` subtype row, the Project tiers and sensitivity, the slug registry
// and the ADR number registry (story 14.2), which stay here.
import {
  PROJECT_BODY_SCHEMA_VERSION,
  contentStateSchema,
  projectAvailableLocales,
  projectMissingTier1,
  projectRichTexts,
  slugCandidate,
  slugify,
  type MediaRef,
  type NdaConfirmation,
  type ProjectBody,
  type ProjectListItem,
  type ProjectGovernance,
  type ProjectSave,
} from "@portfolio/contracts";
import { sql, type Kysely, type Transaction } from "kysely";
import type { DB, Json } from "#api/adapters/db/database.js";
import {
  assignAdrNumbers,
  storedAdrIds,
  type AdrNumbers,
} from "#api/domain/adr-numbers.js";
import {
  checkProjectPublishReadiness,
  type ReadinessIssue,
} from "#api/domain/publish-readiness.js";
import {
  deleteItem,
  discardItem,
  ITEM_COLUMNS,
  publishItem,
  recordFrom,
  saveItem,
  toSavedAt,
  unpublishItem,
  type ContentTypeSpec,
  type DeleteOutcome,
  type DiscardOutcome as ItemDiscardOutcome,
  type ExpectedVersion,
  type ItemRecord,
  type ItemRow,
  type LiveRevisionColumns,
  type PublishOutcome as ItemPublishOutcome,
  type SaveOutcome as ItemSaveOutcome,
  type UnpublishOutcome as ItemUnpublishOutcome,
} from "./content-lifecycle.js";
import { insertAssets, unknownAssetIssues } from "./media-references.js";
import { mediaOf } from "./media.js";
import { PUBLISHED_REVISIONS } from "./nda-standing.js";

export {
  WRITE_LOCK_TIMEOUT,
  WorkingReferencesError,
  type ExpectedVersion,
  type ItemVersion,
  type StaleOutcome,
  type StaleReason,
} from "./content-lifecycle.js";

/**
 * A Project item with the two halves of its ETag and its registered ADR
 * numbers, read in one snapshot.
 */
export interface ProjectRecord extends ItemRecord<
  ProjectBody,
  ProjectGovernance
> {
  readonly adrNumbers: AdrNumbers;
}

/**
 * Every ADR number the registry holds for the statement's `content_item`
 * row, removed ADRs included, by ADR id: a scalar subquery, so the numbers
 * come from the statement's own snapshot.
 */
export const ADR_NUMBERS = sql<AdrNumbers>`(
  SELECT coalesce(jsonb_object_agg(adr_id, number), '{}'::jsonb)
    FROM project_adr_number
   WHERE project_adr_number.item_id = content_item.id
)`;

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

const unreadable = (reason: string) => new UnreadableProjectError(reason);

/**
 * The item as the API returns it: its Working Copy when it has one, otherwise
 * its current live revision with `savedAt: null`.
 */
function toRecord(
  row: ItemRow & Partial<LiveRevisionColumns>,
  adrNumbers: AdrNumbers,
): ProjectRecord {
  return {
    ...recordFrom<ProjectBody, ProjectGovernance>(
      row,
      "project",
      PROJECT_BODY_SCHEMA_VERSION,
      unreadable,
    ),
    adrNumbers,
  };
}

export type CreateOutcome =
  | { readonly kind: "created"; readonly record: ProjectRecord }
  // The body places an asset that is not ready (story 15.1).
  | { readonly kind: "invalid"; readonly issues: readonly ReadinessIssue[] };

/**
 * Creates a Draft Project in one transaction: the `content_item` row with its
 * Working Copy (saved at the database's `now()`, edit_version 1) and the
 * `db_epoch`, read in the same statement, then its `project` row and the
 * media assets its images place. All of it exists or none does. `save` must
 * already have passed `projectSaveSchema`.
 */
export function createDraftProject(
  db: Kysely<DB>,
  save: ProjectSave,
): Promise<CreateOutcome> {
  return db.transaction().execute(async (trx): Promise<CreateOutcome> => {
    const values = projectRichTexts(save.body);
    // Before any write, so there is nothing to roll back.
    const issues = await unknownAssetIssues(trx, values);
    if (issues.length > 0) return { kind: "invalid", issues };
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
    await insertAssets(trx, item.id, "working", values);
    // Nothing is published yet, and only a Publish numbers ADRs.
    const row = { ...item, published_revisions: [] };
    return { kind: "created", record: toRecord(row, {}) };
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
      PUBLISHED_REVISIONS.as("published_revisions"),
      ADR_NUMBERS.as("adr_numbers"),
    ])
    .where("content_item.id", "=", id)
    .executeTakeFirst();
  return row === undefined ? undefined : toRecord(row, row.adr_numbers);
}

/**
 * What Preview (story 8.8) reads of one Project: its Working Copy exactly as
 * stored (never parsed or upgraded here; the render-model builder validates
 * it), its registry slug and its ADR numbers, in one statement, so all come
 * from one snapshot. `undefined` when the item does not exist; `workingCopy: null`
 * when it has none (a Published item). Read-only: nothing is locked, written
 * or registered.
 */
export interface ProjectPreviewRead {
  readonly workingCopy: {
    readonly schemaVersion: unknown;
    readonly body: unknown;
    readonly governance: unknown;
    /** RFC 3339 UTC with milliseconds, the database's clock. */
    readonly savedAt: string;
    /** The assets its images place (story 15.1). */
    readonly media: readonly MediaRef[];
  } | null;
  /** The item's `slug_registry` slug; `null` when it was never published. */
  readonly registrySlug: string | null;
  /** The numbers Publish has assigned (story 14.2); `{}` before the first. */
  readonly registeredAdrNumbers: AdrNumbers;
}

export async function readProjectPreview(
  db: Kysely<DB>,
  id: string,
): Promise<ProjectPreviewRead | undefined> {
  const row = await db
    .selectFrom("content_item")
    .innerJoin("project", "project.item_id", "content_item.id")
    .select([
      "content_item.working_body",
      "content_item.working_governance",
      "content_item.working_schema_version",
      "content_item.working_saved_at",
      ADR_NUMBERS.as("adr_numbers"),
      mediaOf("working").as("media"),
    ])
    // A scalar subquery: an item holding two slugs (which Publish never
    // writes) fails the statement rather than choosing one.
    .select((eb) =>
      eb
        .selectFrom("slug_registry")
        .select("slug_registry.slug")
        .whereRef("slug_registry.item_id", "=", "content_item.id")
        .where("slug_registry.type", "=", "project")
        .as("registry_slug"),
    )
    .where("content_item.id", "=", id)
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const registrySlug = row.registry_slug ?? null;
  const registeredAdrNumbers = row.adr_numbers;
  if (row.working_body === null) {
    return { workingCopy: null, registrySlug, registeredAdrNumbers };
  }
  // content_item_working_copy_whole: the Working Copy is all set or all NULL.
  if (row.working_governance === null || row.working_saved_at === null) {
    throw new UnreadableProjectError("incomplete Working Copy");
  }
  return {
    workingCopy: {
      schemaVersion: row.working_schema_version,
      body: row.working_body,
      governance: row.working_governance,
      savedAt: toSavedAt(row.working_saved_at),
      media: row.media,
    },
    registrySlug,
    registeredAdrNumbers,
  };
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
 * Each row carries the generated `content_state` as stored and, of its
 * current editorial content (the Working Copy when present, else the current
 * live revision, as `findProject` reads it), only the `title` and the names of
 * the Tier-1 fields missing in Ukrainian (story 18.2; contracts'
 * `projectMissingTier1`, the rule availability uses). The bodies are read for
 * that and never leave the API. A row whose current content has a schema
 * version this code does not know throws `UnreadableProjectError`, as a Read
 * does.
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
        ELSE ${eb.ref("published_revision.body")} END`.as("body"),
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
    // Stored as validated at save or publish time; deliberately not
    // re-validated.
    const body = row.body as unknown as ProjectBody;
    return {
      id: row.id,
      contentState: contentStateSchema.parse(row.content_state),
      // Absent, not undefined, when the body has no title.
      ...(body.title === undefined ? {} : { title: body.title }),
      savedAt:
        row.working_saved_at === null ? null : toSavedAt(row.working_saved_at),
      missingUkrainian: projectMissingTier1(body, "uk"),
    };
  });
}

export type SaveOutcome = ItemSaveOutcome<ProjectRecord>;
export type DiscardOutcome = ItemDiscardOutcome<ProjectRecord>;
export type PublishOutcome = ItemPublishOutcome<ProjectRecord>;
export type UnpublishOutcome = ItemUnpublishOutcome<ProjectRecord>;

/**
 * The Project's lifecycle spec (story 13.1): its subtype row, its schema
 * version, its publish tier, its availability, its slug from the registry (`itemSlug`) and its ADRs'
 * numbers (`numberAdrs`).
 */
const PROJECT_SPEC: ContentTypeSpec<
  ProjectBody,
  ProjectGovernance,
  ProjectRecord
> & { readonly references: null } = {
  type: "project",
  schemaVersion: PROJECT_BODY_SCHEMA_VERSION,
  subtype: "project",
  unreadable,
  readiness: checkProjectPublishReadiness,
  availableLocales: projectAvailableLocales,
  slug: itemSlug,
  numberSections: numberAdrs,
  references: null,
  richTexts: projectRichTexts,
  cv: null,
  read: findProject,
};

/**
 * Writes a Project's Working Copy, in any Content State, if, and only if, the
 * stored item still has the expected version (`saveItem`: the row lock, 404,
 * 412, then one UPDATE of the Working Copy, `discarded_at` and
 * `edit_version`). `id` must be a valid decimal `bigint`, `save` must already
 * have passed `projectSaveSchema`.
 */
export function saveProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
  save: ProjectSave,
): Promise<SaveOutcome> {
  return saveItem(db, PROJECT_SPEC, id, expected, save);
}

/**
 * Discards a Project's Pending Changes if, and only if, the stored item still
 * has the expected version and is Published with Pending Changes
 * (`discardItem`: 404, 412, 409 `conflict`, the working-reference check, then
 * one UPDATE). Returns the item as Read would. `id` must be a valid decimal
 * `bigint`.
 */
export function discardProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
): Promise<DiscardOutcome> {
  return discardItem(db, PROJECT_SPEC, id, expected);
}

/** At most this many slug candidates are tried before Publish fails (P3). */
export const MAX_SLUG_ATTEMPTS = 1_000;

/**
 * Publishes a Project's saved Working Copy as its new live revision if, and
 * only if, the stored item still has the expected version (story 9.5; AD-10;
 * `publishItem`, steps 1–10): 404, 412, 409 `conflict`, 422, 409
 * `nda_publish_blocked`, the working-reference check, the slug (its registry
 * row or a reservation), the numbers of its new ADRs, the revision and its
 * NDA approval, `content_version`, the live pointer. Lock order: item row, slug registry,
 * ADR numbers, site_state. `id` must be a valid
 * decimal `bigint`.
 */
export function publishProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
  confirmation?: NdaConfirmation,
): Promise<PublishOutcome> {
  return publishItem(db, PROJECT_SPEC, id, expected, confirmation);
}

/**
 * Withdraws a live Project from the public site (story 12.1; `unpublishItem`:
 * 404, 412, 409 `conflict`, 409 `item_referenced`, then the writes). It keeps
 * its content as its Working Copy, its slug and its ADR numbers. `id` must be
 * a valid decimal `bigint`.
 */
export function unpublishProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
): Promise<UnpublishOutcome> {
  return unpublishItem(db, PROJECT_SPEC, id, expected);
}

/**
 * Deletes a Draft, or an Unpublished Project whose removal is verified (story
 * 12.1; `deleteItem`: 404, 412, 409 `conflict`, `item_referenced` or
 * `removal_unverified`). `id` must be a valid decimal `bigint`.
 */
export function deleteProject(
  db: Kysely<DB>,
  id: string,
  expected: ExpectedVersion,
): Promise<DeleteOutcome> {
  return deleteItem(db, PROJECT_SPEC, id, expected);
}

/**
 * The item's slug: its existing registry row, unchanged (criterion 8), or,
 * at its first Publish, a new reservation from its English title. Runs under
 * the item's row lock, so two Publishes of one item never both reserve. An
 * item holding more than one row (possible only through out-of-band data)
 * fails closed.
 */
async function itemSlug(
  trx: Transaction<DB>,
  id: string,
  body: ProjectBody,
): Promise<string> {
  const owned = await trx
    .selectFrom("slug_registry")
    .select("slug")
    .where("type", "=", "project")
    .where("item_id", "=", id)
    .execute();
  if (owned.length > 1) throw new Error("project holds more than one slug");
  if (owned.length === 1) return owned[0].slug;
  return reserveSlug(trx, id, slugify(body.title?.en ?? ""));
}

/**
 * Gives every ADR of the body that has no number yet the next one after the
 * highest this Project ever assigned, in authored order (story 14.2; AD-8,
 * `assignAdrNumbers`). Runs under the item's row lock, in a statement
 * snapshot taken after the lock was granted, so two Publishes of one item
 * never number at once; the registry's primary key and UNIQUE (item_id,
 * number) are the backstop.
 */
async function numberAdrs(
  trx: Transaction<DB>,
  id: string,
  body: ProjectBody,
): Promise<void> {
  const ids = storedAdrIds(body);
  if (ids.length === 0) return;
  const rows = await trx
    .selectFrom("project_adr_number")
    .select(["adr_id", "number"])
    .where("item_id", "=", id)
    .execute();
  const { added } = assignAdrNumbers(
    ids,
    Object.fromEntries(rows.map((row) => [row.adr_id, row.number])),
  );
  if (added.length === 0) return;
  await trx
    .insertInto("project_adr_number")
    .values(
      added.map((adr) => ({ item_id: id, adr_id: adr.id, number: adr.number })),
    )
    .execute();
}

/**
 * Reserves the first free candidate of `base` (`slugCandidate(base, 1)`,
 * then `-2`, `-3`, …) for the item. The registry's primary key decides: each
 * `INSERT … ON CONFLICT (type, slug) DO NOTHING RETURNING slug` either
 * inserts the row or returns nothing because the slug is taken, by any item
 * or tombstone. A candidate that a concurrent transaction reserved but has
 * not committed makes the insert wait for it (READ COMMITTED): if it commits,
 * the next candidate is tried; if it rolls back, this insert succeeds. No
 * check-then-insert decides anything. After `MAX_SLUG_ATTEMPTS` candidates it
 * throws (a 500, rolled back).
 */
async function reserveSlug(
  trx: Transaction<DB>,
  id: string,
  base: string,
): Promise<string> {
  for (let n = 1; n <= MAX_SLUG_ATTEMPTS; n += 1) {
    const reserved = await trx
      .insertInto("slug_registry")
      .values({ type: "project", slug: slugCandidate(base, n), item_id: id })
      .onConflict((conflict) => conflict.columns(["type", "slug"]).doNothing())
      .returning("slug")
      .executeTakeFirst();
    if (reserved !== undefined) return reserved.slug;
  }
  throw new Error(`no free slug within ${MAX_SLUG_ATTEMPTS} candidates`);
}
