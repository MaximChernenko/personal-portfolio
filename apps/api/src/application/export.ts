// The public export read (story 9.6; AD-5, AD-24, R6, Owner D3). One
// REPEATABLE READ, READ ONLY transaction reads `site_state.content_version`,
// the live Projects and the live Profile (story 13.1); the pure fold
// (`buildProjectExport`) then builds the envelope or one failure.
//
// PostgreSQL takes a REPEATABLE READ transaction's snapshot at its first
// snapshot-taking statement, not at BEGIN. `SET LOCAL` takes none, so the
// snapshot is the version read's, and the live-set read sees exactly the
// same committed state: a Publish committing between the two reads is
// invisible to both. The export takes only ACCESS SHARE table locks and no
// row lock, so it never blocks or waits for a Publish; a conflicting table
// lock (a migration's ACCESS EXCLUSIVE) is bounded by `lock_timeout` and
// fails with 55P03, which the root error handler answers with 503.
import { sql, type Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import { readLiveProfile } from "./profile.js";
import { ADR_NUMBERS, WRITE_LOCK_TIMEOUT } from "./projects.js";
import {
  buildProjectExport,
  type LiveProjectRow,
  type ProjectExportResult,
} from "#api/domain/project-export.js";

/**
 * Reads the version and the live set in one snapshot and folds them into the
 * export (`commit` is the API's `API_COMMIT_SHA`). Selects only the pointer
 * and revision columns the export needs: never a Working Copy, `db_epoch` or
 * `discarded_at`. A live item whose pointer names no revision of the item
 * keeps its row (LEFT JOIN) and fails the export, so the live set is never
 * shortened silently. Database errors (55P03 included) are thrown.
 */
export async function readProjectExport(
  db: Kysely<DB>,
  commit: string,
): Promise<ProjectExportResult> {
  const { contentVersion, profile, rows } = await db
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(async (trx) => {
      // A constant, inlined: SET takes no bind parameter.
      await sql`SET LOCAL lock_timeout = ${sql.lit(WRITE_LOCK_TIMEOUT)}`.execute(
        trx,
      );
      const site = await trx
        .selectFrom("site_state")
        .select("content_version")
        .executeTakeFirst();
      const live = await trx
        .selectFrom("content_item")
        .leftJoin("published_revision", (join) =>
          join
            .onRef(
              "published_revision.id",
              "=",
              "content_item.live_revision_id",
            )
            .onRef("published_revision.item_id", "=", "content_item.id"),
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
          // The ADRs' permanent numbers, in the same snapshot (story 14.2).
          ADR_NUMBERS.as("adr_numbers"),
        ])
        .where("content_item.type", "=", "project")
        .where("content_item.live_revision_id", "is not", null)
        .orderBy("content_item.id")
        .execute();
      // The live Profile, in the same snapshot (story 13.1).
      const profile = await readLiveProfile(trx);
      return { contentVersion: site?.content_version, profile, rows: live };
    });
  return buildProjectExport({
    contentVersion,
    commit,
    profile,
    rows: rows.map((row): LiveProjectRow => ({
      itemId: row.item_id,
      liveContentVersion: row.live_content_version,
      revisionId: row.revision_id,
      schemaVersion: row.schema_version,
      body: row.body,
      governance: row.governance,
      slug: row.slug,
      availableLocales: row.available_locales,
      ndaEffectiveSensitive: row.nda_effective_sensitive,
      firstPublishedAt: row.first_published_at,
      adrNumbers: row.adr_numbers,
    })),
  });
}
