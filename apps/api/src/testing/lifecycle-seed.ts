// Lifecycle seeding helper (story 5.5). Test-only: excluded from the build,
// never imported by production code (src/testing/isolation.test.ts proves the
// production program does not reach it), and selected by no route, flag or
// env var.
//
// It creates Published, Published-with-Pending-Changes and Unpublished
// Projects without the API's Publish (story 9.5) or Unpublish (12.1), through
// every constraint and trigger of the real schema: LC-1, LC-2, the same-item
// live pointer, 0003's rule that every UPDATE of content_item raises
// edit_version by exactly 1, and 0006's snapshot columns, slug format,
// live_content_version and write-once first_published_at. Like a real
// Publish, revision 1 records the item's registered slug and raises
// site_state.content_version by 1, which becomes the item's
// live_content_version. The media assets its images place are referenced as a
// Publish and a Save would (story 15.2) and must be ready before the seed
// (`seedMediaAsset`). A seeded body need not pass the publish tier, and no API
// check runs. Use a portfolio_migrator connection: since 0006 the
// seed's writes fall within portfolio_api's Publish grants, so grants no
// longer refuse it for the API role; only the application keeps the API from
// writing live state outside Publish.
import {
  placedAssetIds,
  PROJECT_BODY_SCHEMA_VERSION,
  projectAvailableLocales,
  projectRichTexts,
  type MediaRef,
  type ProjectBody,
  type ProjectGovernance,
} from "@portfolio/contracts";
import pg from "pg";
import { effectiveSensitivity } from "#api/domain/nda.js";

export type SeededState =
  "published" | "published_with_pending_changes" | "unpublished";

export interface SeedOptions {
  /**
   * Registers `('project', slug)` for the item and records it on revision 1;
   * `seeded-<id>` when absent.
   */
  readonly slug?: string;
  /** The body of revision 1 and of any re-added Working Copy. */
  readonly body?: ProjectBody;
  readonly governance?: ProjectGovernance;
  /**
   * The ADR numbers earlier Publishes registered (story 14.2), by ADR id;
   * none by default. A gap stands for an ADR removed since.
   */
  readonly adrNumbers?: Readonly<Record<string, number>>;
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
// Explicitly Personal, as every revision a real Publish writes is: a live
// revision with no Evidence Label blocks Publish (fail-closed; story 9.5
// Owner review).
const DEFAULT_GOVERNANCE: ProjectGovernance = { evidenceLabel: "personal" };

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
 * re-adds it, clears the pointer and records the removal (without the
 * `unpublished_at` marker, as if saved since). Each UPDATE raises edit_version by 1.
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
    const slug = options.slug ?? `seeded-${id}`;
    await client.query(
      "INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', $1, $2)",
      [slug, id],
    );
    for (const [adrId, number] of Object.entries(options.adrNumbers ?? {})) {
      await client.query(
        "INSERT INTO project_adr_number (item_id, adr_id, number) VALUES ($1, $2, $3)",
        [id, adrId, number],
      );
    }
    const body = options.body ?? DEFAULT_BODY;
    // A seeded body need not pass the publish tier; a revision still holds
    // at least one Locale (0006), so an incomplete one records English.
    const locales = projectAvailableLocales(body);
    const revision = await client.query<{ id: string }>(
      `INSERT INTO published_revision
         (item_id, revision_no, schema_version, body, governance,
          available_locales, nda_effective_sensitive, slug)
       SELECT id, 1, working_schema_version, working_body, working_governance,
              $2::text[], $3::boolean, $4::text
         FROM content_item WHERE id = $1
       RETURNING id`,
      [
        id,
        locales.length > 0 ? locales : ["en"],
        effectiveSensitivity(options.governance ?? DEFAULT_GOVERNANCE),
        slug,
      ],
    );
    const revisionId = revision.rows[0].id;
    const site = await client.query<{ content_version: string }>(
      `UPDATE site_state SET content_version = content_version + 1
       RETURNING content_version`,
    );
    await client.query(
      `UPDATE content_item
          SET live_revision_id = $2,
              live_content_version = $3,
              first_published_at = statement_timestamp(),
              working_body = NULL, working_governance = NULL,
              working_schema_version = NULL, working_saved_at = NULL,
              edit_version = edit_version + 1
        WHERE id = $1`,
      [id, revisionId, site.rows[0].content_version],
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
      // Its removal, unverified, as a real Unpublish leaves it (story 12.1).
      await client.query(
        `WITH site AS (
           UPDATE site_state SET content_version = content_version + 1
           RETURNING content_version
         )
         INSERT INTO item_removal (item_id, revision_id, content_version)
         SELECT $1, $2, content_version FROM site`,
        [id, revisionId],
      );
    }
    const slots = {
      published: ["live"],
      published_with_pending_changes: ["live", "working"],
      unpublished: ["working"],
    }[state];
    for (const slot of slots) {
      await client.query(
        `INSERT INTO media_reference (source_item_id, slot, asset_id)
         SELECT $1, $2, unnest($3::uuid[])`,
        [id, slot, placedAssetIds(projectRichTexts(body))],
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

/**
 * A `ready` asset with a given id and hash, so a test can hold the assets of
 * the site's fixture (story 15.2). Its objects are the caller's to store. An
 * asset that exists already is left as it is.
 */
export async function seedMediaAsset(
  connection: pg.ClientConfig,
  asset: MediaRef,
): Promise<void> {
  const client = new pg.Client(connection);
  client.on("error", () => undefined);
  await client.connect();
  try {
    await client.query(
      `INSERT INTO media_asset
         (id, content_hash, state, file_name, width, height, variant_widths, ready_at)
       VALUES ($1, $2, 'ready', 'Seeded.webp', $3, $4, $5::integer[], clock_timestamp())
       ON CONFLICT DO NOTHING`,
      [
        asset.assetId,
        asset.sha256,
        asset.width,
        asset.height,
        asset.variantWidths,
      ],
    );
  } finally {
    await client.end();
  }
}
