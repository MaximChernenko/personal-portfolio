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
import { WRITE_LOCK_TIMEOUT } from "./content-lifecycle.js";
import { readLiveProjects } from "./live-projects.js";
import { readLiveProfile } from "./profile.js";
import {
  buildProjectExport,
  type ProjectExportResult,
} from "#api/domain/project-export.js";

/**
 * Reads the version and the live set in one snapshot and folds them into the
 * export (`commit` is the API's `API_COMMIT_SHA`). A live item whose pointer
 * names no revision of the item keeps its row and fails the export, so the
 * live set is never shortened silently. Database errors (55P03 included) are thrown.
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
      const live = await readLiveProjects(trx);
      // The live Profile, in the same snapshot (story 13.1).
      const profile = await readLiveProfile(trx);
      return { contentVersion: site?.content_version, profile, rows: live };
    });
  return buildProjectExport({
    contentVersion,
    commit,
    profile,
    rows,
  });
}
