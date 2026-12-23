// The live Projects as stored (story 9.6; shared since story 14.3 by the
// public export and Profile Preview's featured Projects; AD-5, AD-24). One
// statement in the caller's snapshot. It selects only pointer and revision
// columns: never a Working Copy, `db_epoch` or `discarded_at`, so a Project
// with Pending Changes gives its published revision and a Draft gives no row.
// The images come from the `live` references Publish wrote with that revision
// (story 15.2), in the same statement.
import type { Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import type { LiveProjectRow } from "#api/domain/project-export.js";
import { mediaOf } from "./media.js";
import { ADR_NUMBERS } from "./projects.js";

/**
 * Every live Project, or only those of `ids`, by ascending item id. A live
 * item whose pointer names no revision of the item keeps its row (LEFT JOIN)
 * with `revisionId: null`, so its reader fails closed.
 */
export async function readLiveProjects(
  db: Kysely<DB>,
  ids?: readonly string[],
): Promise<LiveProjectRow[]> {
  if (ids?.length === 0) return [];
  const rows = await db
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
      // The Work order's fallback (story 13.2); sorting only, never
      // exported.
      "content_item.first_published_at",
      "published_revision.id as revision_id",
      "published_revision.schema_version",
      "published_revision.body",
      "published_revision.governance",
      "published_revision.slug",
      "published_revision.available_locales",
      "published_revision.nda_effective_sensitive",
      // Its NDA approval, in the same snapshot (story 16.1).
      "nda_confirmation.checklist_version",
      // The ADRs' permanent numbers, in the same snapshot (story 14.2).
      ADR_NUMBERS.as("adr_numbers"),
      mediaOf("live").as("media"),
    ])
    .where("content_item.type", "=", "project")
    .where("content_item.live_revision_id", "is not", null)
    .$if(ids !== undefined, (query) =>
      query.where("content_item.id", "in", [...(ids ?? [])]),
    )
    .orderBy("content_item.id")
    .execute();
  return rows.map((row) => ({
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
    firstPublishedAt: row.first_published_at,
    adrNumbers: row.adr_numbers,
    media: row.media,
  }));
}
