// Lifecycle seeding helper (story 5.5). Test-only: excluded from the build,
// never imported by production code (src/testing/isolation.test.ts proves the
// production program does not reach it), and selected by no route, flag or
// env var.
//
// It creates Published, Published-with-Pending-Changes and Unpublished
// Projects without Publish or Unpublish (stories 9.5, 12.1), through every
// constraint and trigger of the real schema: LC-1, LC-2, the same-item live
// pointer, and 0003's rule that every UPDATE of content_item raises
// edit_version by exactly 1. It writes tables portfolio_api may not write, so
// it needs a portfolio_migrator connection; with the API role, grants refuse
// it (42501) and the transaction leaves nothing behind.
import {
  PROJECT_BODY_SCHEMA_VERSION,
  type ProjectBody,
  type ProjectGovernance,
} from "@portfolio/contracts";
import pg from "pg";

export type SeededState =
  "published" | "published_with_pending_changes" | "unpublished";

export interface SeedOptions {
  /** Registers `('project', slug)` for the item. */
  readonly slug?: string;
  /** The body of revision 1 and of any re-added Working Copy. */
  readonly body?: ProjectBody;
  readonly governance?: ProjectGovernance;
}

export interface SeededProject {
  /** `bigint` ids and versions as decimal strings, as pg returns them. */
  readonly id: string;
  /** NULL once unpublished. */
  readonly liveRevisionId: string | null;
  /** Revision 1, which every seeded item has. */
  readonly revisionId: string;
  readonly editVersion: string;
}

const DEFAULT_BODY: ProjectBody = { title: { en: "Seeded project" } };
const DEFAULT_GOVERNANCE: ProjectGovernance = {};

/** Re-adds the Working Copy from the item's live revision, raising edit_version. */
const READD_WORKING_COPY = `
  UPDATE content_item AS item
     SET working_body = revision.body,
         working_governance = revision.governance,
         working_schema_version = revision.schema_version,
         working_saved_at = statement_timestamp(),
         edit_version = item.edit_version + 1
    FROM published_revision AS revision
   WHERE item.id = $1 AND revision.id = item.live_revision_id`;

/**
 * Creates one Project in `state` in one transaction: a Draft and its
 * `project` row, revision 1 copied from the Working Copy, then Published
 * (pointer set, first published, Working Copy cleared). From there,
 * Published with Pending Changes re-adds the Working Copy, and Unpublished
 * re-adds it and then clears the pointer. Each UPDATE raises edit_version by 1.
 */
export async function seedProject(
  connection: pg.ClientConfig,
  state: SeededState,
  options: SeedOptions = {},
): Promise<SeededProject> {
  const client = new pg.Client(connection);
  client.on("error", () => undefined);
  await client.connect();
  try {
    await client.query("BEGIN");
    const item = await client.query<{ id: string }>(
      `INSERT INTO content_item
         (type, working_body, working_governance, working_schema_version, working_saved_at)
       VALUES ('project', $1, $2, $3, statement_timestamp())
       RETURNING id`,
      [
        // As JSON text: pg would turn a JS array into a PostgreSQL array.
        JSON.stringify(options.body ?? DEFAULT_BODY),
        JSON.stringify(options.governance ?? DEFAULT_GOVERNANCE),
        PROJECT_BODY_SCHEMA_VERSION,
      ],
    );
    const id = item.rows[0].id;
    await client.query("INSERT INTO project (item_id) VALUES ($1)", [id]);
    const revision = await client.query<{ id: string }>(
      `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance)
       SELECT id, 1, working_schema_version, working_body, working_governance
         FROM content_item WHERE id = $1
       RETURNING id`,
      [id],
    );
    const revisionId = revision.rows[0].id;
    await client.query(
      `UPDATE content_item
          SET live_revision_id = $2,
              first_published_at = statement_timestamp(),
              working_body = NULL, working_governance = NULL,
              working_schema_version = NULL, working_saved_at = NULL,
              edit_version = edit_version + 1
        WHERE id = $1`,
      [id, revisionId],
    );
    if (state !== "published") {
      await client.query(READD_WORKING_COPY, [id]);
    }
    if (state === "unpublished") {
      await client.query(
        `UPDATE content_item
            SET live_revision_id = NULL, edit_version = edit_version + 1
          WHERE id = $1`,
        [id],
      );
    }
    if (options.slug !== undefined) {
      await client.query(
        "INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', $1, $2)",
        [options.slug, id],
      );
    }
    const final = await client.query<{
      content_state: string;
      live_revision_id: string | null;
      edit_version: string;
    }>(
      "SELECT content_state, live_revision_id, edit_version FROM content_item WHERE id = $1",
      [id],
    );
    const row = final.rows[0];
    if (row.content_state !== state) {
      throw new Error(`seeded ${row.content_state}, expected ${state}`);
    }
    await client.query("COMMIT");
    return {
      id,
      liveRevisionId: row.live_revision_id,
      revisionId,
      editVersion: row.edit_version,
    };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}
