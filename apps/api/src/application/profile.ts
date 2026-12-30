// The Profile Singleton's use cases (story 13.1; AD-4, AD-5, AD-10): Read,
// Save, Discard and Publish through the lifecycle Projects use
// (./content-lifecycle.ts), and the reads Preview and the Project Preview
// need. Queries run as portfolio_api. The Singleton always exists (0010
// seeds it; nothing deletes it), so there is no create, list or id in the
// route: each use case finds the one item of type `profile` first. It has no
// subtype row and no slug registry row: every revision snapshots the fixed
// slug `profile` (AD-8).
import {
  FEATURED_NOT_PUBLISHED_MESSAGE,
  FEATURED_UNKNOWN_MESSAGE,
  PROFILE_BODY_SCHEMA_VERSION,
  PROFILE_SLUG,
  profileAvailableLocales,
  profileRichTexts,
  type CvRef,
  type MediaRef,
  type NdaConfirmation,
  type ProfileBody,
  type ProfileGovernance,
  type ProfileSave,
} from "@portfolio/contracts";
import type { Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import { storedFeaturedProjects } from "#api/domain/profile-preview.js";
import type {
  LiveProfileRow,
  LiveProjectRow,
} from "#api/domain/project-export.js";
import { checkProfilePublishReadiness } from "#api/domain/publish-readiness.js";
import {
  discardItem,
  ITEM_COLUMNS,
  publishItem,
  recordFrom,
  saveItem,
  toSavedAt,
  type ContentTypeSpec,
  type DiscardOutcome,
  type ExpectedVersion,
  type ItemRecord,
  type ItemRow,
  type LiveRevisionColumns,
  type PublishOutcome,
  type SaveOutcome,
} from "./content-lifecycle.js";
import { cvOf } from "./cv.js";
import { readLiveProjects } from "./live-projects.js";
import { mediaOf } from "./media.js";
import { PUBLISHED_REVISIONS } from "./nda-standing.js";

/** The Profile with the two halves of its ETag, read in one snapshot. */
export type ProfileRecord = ItemRecord<ProfileBody, ProfileGovernance>;

/**
 * Raised for a Profile row this code cannot read: one with neither a
 * Working Copy nor a live revision (which LC-1 forbids), or whose content
 * has a schema version it does not know. The message names no content.
 */
export class UnreadableProfileError extends Error {
  constructor(reason: string) {
    super(`profile cannot be read: ${reason}`);
    this.name = "UnreadableProfileError";
  }
}

const unreadable = (reason: string) => new UnreadableProfileError(reason);

function toRecord(row: ItemRow & Partial<LiveRevisionColumns>): ProfileRecord {
  return recordFrom(row, "profile", PROFILE_BODY_SCHEMA_VERSION, unreadable);
}

/** The Profile's id, or `undefined` before 0010 seeded it. */
async function profileId(db: Kysely<DB>): Promise<string | undefined> {
  const row = await db
    .selectFrom("content_item")
    .select("id")
    .where("type", "=", "profile")
    .executeTakeFirst();
  return row?.id;
}

/** The Profile item with this id, as Read returns it, in one statement. */
async function readProfile(
  db: Kysely<DB>,
  id: string,
): Promise<ProfileRecord | undefined> {
  const row = await db
    .selectFrom("content_item")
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
    ])
    .where("content_item.id", "=", id)
    .where("content_item.type", "=", "profile")
    .executeTakeFirst();
  return row === undefined ? undefined : toRecord(row);
}

/**
 * The Profile's lifecycle spec: no subtype, a fixed slug, the featured
 * Projects it refers to (story 14.3) and its CV (story 20.3).
 */
const PROFILE_SPEC: ContentTypeSpec<
  ProfileBody,
  ProfileGovernance,
  ProfileRecord
> = {
  type: "profile",
  schemaVersion: PROFILE_BODY_SCHEMA_VERSION,
  subtype: null,
  unreadable,
  readiness: checkProfilePublishReadiness,
  availableLocales: profileAvailableLocales,
  slug: () => Promise.resolve(PROFILE_SLUG),
  numberSections: null,
  references: {
    target: "project",
    ids: (body) => body.featuredProjects ?? [],
    path: ["body", "featuredProjects"],
    unknown: FEATURED_UNKNOWN_MESSAGE,
    notLive: FEATURED_NOT_PUBLISHED_MESSAGE,
  },
  richTexts: profileRichTexts,
  cv: (body) => body.cv?.sha256,
  read: readProfile,
};

/**
 * The Profile, as Read returns it: its Working Copy when present, otherwise
 * its live revision with `savedAt: null`; `undefined` only before 0010.
 */
export async function findProfile(
  db: Kysely<DB>,
): Promise<ProfileRecord | undefined> {
  const id = await profileId(db);
  return id === undefined ? undefined : readProfile(db, id);
}

/**
 * Writes the Profile's Working Copy if, and only if, it still has the
 * expected version (`saveItem`). `save` must already have passed
 * `profileSaveSchema`.
 */
export async function saveProfile(
  db: Kysely<DB>,
  expected: ExpectedVersion,
  save: ProfileSave,
): Promise<SaveOutcome<ProfileRecord>> {
  const id = await profileId(db);
  if (id === undefined) return { kind: "not_found" };
  return saveItem(db, PROFILE_SPEC, id, expected, save);
}

/** Discards the Profile's Pending Changes (`discardItem`). */
export async function discardProfile(
  db: Kysely<DB>,
  expected: ExpectedVersion,
): Promise<DiscardOutcome<ProfileRecord>> {
  const id = await profileId(db);
  if (id === undefined) return { kind: "not_found" };
  return discardItem(db, PROFILE_SPEC, id, expected);
}

/** Publishes the Profile's saved Working Copy (`publishItem`). */
export async function publishProfile(
  db: Kysely<DB>,
  expected: ExpectedVersion,
  confirmation?: NdaConfirmation,
): Promise<PublishOutcome<ProfileRecord>> {
  const id = await profileId(db);
  if (id === undefined) return { kind: "not_found" };
  return publishItem(db, PROFILE_SPEC, id, expected, confirmation);
}

/**
 * What Profile Preview reads: the Working Copy exactly as stored (never
 * parsed here; the builder validates it), or `null` when there is none.
 * `undefined` only before 0010. Read-only.
 */
export interface ProfilePreviewRead {
  readonly workingCopy: {
    readonly schemaVersion: unknown;
    readonly body: unknown;
    readonly governance: unknown;
    /** RFC 3339 UTC with milliseconds, the database's clock. */
    readonly savedAt: string;
    /** The assets its images place (story 15.1). */
    readonly media: readonly MediaRef[];
    /** The CV it names (story 20.3). */
    readonly cv: CvRef | null;
  } | null;
  /**
   * The Projects that Working Copy features which are live, from their live
   * revisions, in no particular order (story 14.3).
   */
  readonly featured: readonly LiveProjectRow[];
}

/**
 * One REPEATABLE READ, READ ONLY transaction, so the selection and the
 * Projects it names come from one snapshot, as in the export.
 */
export function readProfilePreview(
  db: Kysely<DB>,
): Promise<ProfilePreviewRead | undefined> {
  return db
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(readPreview);
}

async function readPreview(
  db: Kysely<DB>,
): Promise<ProfilePreviewRead | undefined> {
  const row = await db
    .selectFrom("content_item")
    .select([
      "working_body",
      "working_governance",
      "working_schema_version",
      "working_saved_at",
      mediaOf("working").as("media"),
      cvOf("working").as("cv"),
    ])
    .where("type", "=", "profile")
    .executeTakeFirst();
  if (row === undefined) return undefined;
  if (row.working_body === null) return { workingCopy: null, featured: [] };
  // content_item_working_copy_whole: the Working Copy is all set or all NULL.
  if (row.working_governance === null || row.working_saved_at === null) {
    throw unreadable("incomplete Working Copy");
  }
  return {
    workingCopy: {
      schemaVersion: row.working_schema_version,
      body: row.working_body,
      governance: row.working_governance,
      savedAt: toSavedAt(row.working_saved_at),
      media: row.media,
      cv: row.cv,
    },
    featured: await readLiveProjects(
      db,
      storedFeaturedProjects(row.working_body),
    ),
  };
}

/**
 * The live Profile, in the caller's snapshot (the export's REPEATABLE READ
 * transaction, or one statement). A live pointer that names no revision of
 * the item keeps its row (LEFT JOIN) with `revisionId: null`, so it fails
 * closed rather than disappearing.
 */
export async function readLiveProfile(
  db: Kysely<DB>,
): Promise<LiveProfileRow | null> {
  const row = await db
    .selectFrom("content_item")
    .leftJoin("published_revision", (join) =>
      join
        .onRef("published_revision.id", "=", "content_item.live_revision_id")
        .onRef("published_revision.item_id", "=", "content_item.id"),
    )
    .leftJoin(
      "nda_confirmation",
      "nda_confirmation.revision_id",
      "published_revision.id",
    )
    .select([
      "content_item.id as item_id",
      "content_item.live_content_version",
      "published_revision.id as revision_id",
      "published_revision.schema_version",
      "published_revision.body",
      "published_revision.governance",
      "published_revision.slug",
      "published_revision.available_locales",
      "published_revision.nda_effective_sensitive",
      // Its NDA approval, in the same snapshot (story 16.1).
      "nda_confirmation.checklist_version",
      mediaOf("live").as("media"),
      cvOf("live").as("cv"),
    ])
    .where("content_item.type", "=", "profile")
    .where("content_item.live_revision_id", "is not", null)
    .executeTakeFirst();
  if (row === undefined) return null;
  return {
    itemId: row.item_id,
    liveContentVersion: row.live_content_version,
    revisionId: row.revision_id,
    schemaVersion: row.schema_version,
    body: row.body,
    governance: row.governance,
    slug: row.slug,
    availableLocales: row.available_locales,
    ndaEffectiveSensitive: row.nda_effective_sensitive,
    approvedChecklistVersion: row.checklist_version,
    media: row.media,
    cv: row.cv,
  };
}
