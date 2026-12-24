// Migration 0006 (story 9.5; criteria 13 and 14; AD-5, AD-8, AD-10, AD-21),
// on real PostgreSQL: portfolio_api's column grants for Publish, tried as
// every role in rolled-back transactions; the guards every role meets
// (content_version never decreases, first_published_at is write-once, a live
// item has a live_content_version, the slug format, the revision snapshot
// columns); the guard triggers' metadata; and the migration itself, applied
// on a 0001–0005 database while a Save waits on a row lock, and refused on a
// database that already holds a published revision.
import { unlink, readdir } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "#api/adapters/db/client.js";
import { seedProject } from "#api/testing/lifecycle-seed.js";
import { buildTestApp } from "#api/testing/test-app.js";
import { migrate, MigrationError, MIGRATOR_ROLE } from "./migrator.js";
import {
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "./test-harness.js";

const MIGRATION = "0006_project_publish.sql";

let db: TestDatabase;
let dir: string;
const scratch: TestDatabase[] = [];
const dirs: string[] = [];

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
});

afterAll(async () => {
  for (const extra of scratch) await extra.drop();
  await db?.drop();
  for (const extra of [dir, ...dirs]) if (extra) await removeDir(extra);
});

const api = () => db.as(API_ROLE);
const migrator = () => db.as(MIGRATOR_ROLE);
const superuser = () => db.admin();
const ROLES = [
  ["portfolio_api", api],
  ["portfolio_migrator", migrator],
  ["superuser", superuser],
] as const;

const W_COLUMNS =
  "working_body, working_governance, working_schema_version, working_saved_at";
const W_VALUES = `'{}'::jsonb, '{}'::jsonb, 1, now()`;
const BUMP = "edit_version = edit_version + 1";
const REVISION_COLUMNS =
  "item_id, revision_no, schema_version, body, governance, available_locales, nda_effective_sensitive, slug";
const REPLICA = "SET LOCAL session_replication_role = replica";
const WRITE_ONCE = "23514 content_item_first_published_at_write_once";
const MONOTONIC = "23514 site_state_content_version_monotonic";

/** "ok", or the refusal's SQLSTATE followed by its constraint, if any. */
type Outcome = string;

function outcomeOf(error: unknown): Outcome {
  const { code, constraint } = error as { code?: string; constraint?: string };
  if (!code) throw error;
  return constraint ? `${code} ${constraint}` : code;
}

/**
 * Runs the statements in order in a transaction that is always rolled back.
 * The first refusal is the outcome; a write that touches no row is reported
 * as such, so "ok" always means something was written (then rolled back).
 */
async function attempt(
  config: pg.ClientConfig,
  statements: string[],
): Promise<Outcome> {
  const client = new pg.Client(config);
  client.on("error", () => undefined);
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const sql of statements) {
      try {
        const result = await client.query(sql);
        if (
          ["INSERT", "UPDATE", "DELETE"].includes(result.command) &&
          result.rowCount === 0
        ) {
          return "no row";
        }
      } catch (error) {
        return outcomeOf(error);
      }
    }
    return "ok";
  } finally {
    await client.query("ROLLBACK").catch(() => undefined);
    await client.end();
  }
}

async function insertDraft(): Promise<string> {
  const { rows } = await query(
    api(),
    `INSERT INTO content_item (type, ${W_COLUMNS}) VALUES ('project', ${W_VALUES}) RETURNING id`,
  );
  await query(api(), "INSERT INTO project (item_id) VALUES ($1)", [rows[0].id]);
  return rows[0].id as string;
}

async function columnPrivileges(table: string, privilege: string) {
  const { rows } = await query<{ column: string }>(
    db.admin(),
    `SELECT attname AS column FROM pg_attribute
      WHERE attrelid = $2::regclass AND attnum > 0 AND NOT attisdropped
        AND has_column_privilege($1, attrelid, attname, $3)
      ORDER BY attname`,
    [API_ROLE, `public.${table}`, privilege],
  );
  return rows.map((row) => row.column);
}

describe("portfolio_api's Publish grants (criterion 13)", () => {
  it("are column grants on exactly the columns Publish writes", async () => {
    expect(await columnPrivileges("published_revision", "INSERT")).toEqual([
      "available_locales",
      "body",
      "governance",
      "item_id",
      "nda_effective_sensitive",
      "revision_no",
      "schema_version",
      "slug",
    ]);
    expect(await columnPrivileges("published_revision", "UPDATE")).toEqual([]);
    expect(await columnPrivileges("slug_registry", "INSERT")).toEqual([
      "item_id",
      "slug",
      "type",
    ]);
    expect(await columnPrivileges("slug_registry", "UPDATE")).toEqual([]);
    // Save's and Discard's grants are unchanged; Publish adds three, and
    // story 12.1 (0016) unpublished_at.
    expect(await columnPrivileges("content_item", "UPDATE")).toEqual([
      "discarded_at",
      "edit_version",
      "first_published_at",
      "live_content_version",
      "live_revision_id",
      "unpublished_at",
      "working_body",
      "working_governance",
      "working_saved_at",
      "working_schema_version",
    ]);
    expect(await columnPrivileges("content_item", "INSERT")).toEqual([
      "type",
      "working_body",
      "working_governance",
      "working_saved_at",
      "working_schema_version",
    ]);
    // Story 9.12 (0009) adds the dispatch attempt's five columns, story 12.1
    // (0016) its epoch.
    expect(await columnPrivileges("site_state", "UPDATE")).toEqual([
      "content_version",
      "dispatch_attempt",
      "last_dispatch_at",
      "last_dispatch_content_version",
      "last_dispatch_db_epoch",
      "last_dispatch_outcome",
      "last_dispatch_run_id",
    ]);
    expect(await columnPrivileges("site_state", "INSERT")).toEqual([]);
    // Story 14.3 (0012): a slot is rebuilt by DELETE and INSERT, never UPDATE.
    expect(await columnPrivileges("content_reference", "INSERT")).toEqual([
      "slot",
      "source_item_id",
      "target_item_id",
    ]);
    expect(await columnPrivileges("content_reference", "UPDATE")).toEqual([]);
    // Story 12.1 (0016): what a check found, never when or in which epoch.
    expect(await columnPrivileges("item_removal", "INSERT")).toEqual([
      "content_version",
      "item_id",
      "revision_id",
    ]);
    expect(await columnPrivileges("item_removal", "UPDATE")).toEqual([
      "check_cause",
      "check_result",
      "checked_attempt",
    ]);
    // No table-level write privilege anywhere Publish writes, but two
    // DELETEs: a reference's, and an item's since story 12.1 (guarded, 0016).
    const { rows } = await query<{ table: string; privilege: string }>(
      db.admin(),
      `SELECT t AS table, p AS privilege
         FROM unnest(ARRAY['published_revision', 'slug_registry', 'content_item',
                           'site_state', 'content_reference']) AS t,
              unnest(ARRAY['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) AS p
        WHERE has_table_privilege($1, 'public.' || t, p)`,
      [API_ROLE],
    );
    expect(rows).toEqual([
      { table: "content_item", privilege: "DELETE" },
      { table: "content_reference", privilege: "DELETE" },
    ]);
  });

  interface Fixtures {
    published: Awaited<ReturnType<typeof seedProject>>;
    draft: string;
  }
  let f: Fixtures;

  beforeAll(async () => {
    const published = await seedProject(migrator(), "published", {
      slug: "grants-published",
    });
    f = { published, draft: await insertDraft() };
  });

  /** [write, statements, portfolio_api, portfolio_migrator, superuser]. */
  const MATRIX: [
    string,
    (f: Fixtures) => string[],
    Outcome,
    Outcome,
    Outcome,
  ][] = [
    [
      "INSERT a revision with the granted columns",
      (f) => [
        `INSERT INTO published_revision (${REVISION_COLUMNS})
           VALUES (${f.draft}, 1, 1, '{}', '{}', '{en}', false, 'grants-a')`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "INSERT a revision with its own id",
      (f) => [
        `INSERT INTO published_revision (id, ${REVISION_COLUMNS}) OVERRIDING SYSTEM VALUE
           VALUES (9000000, ${f.draft}, 1, 1, '{}', '{}', '{en}', false, 'grants-a')`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "INSERT a revision with its own published_at",
      (f) => [
        `INSERT INTO published_revision (published_at, ${REVISION_COLUMNS})
           VALUES ('2000-01-01', ${f.draft}, 1, 1, '{}', '{}', '{en}', false, 'grants-a')`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "UPDATE a revision",
      (f) => [
        `UPDATE published_revision SET slug = slug WHERE id = ${f.published.revisionId}`,
      ],
      "42501",
      "23001",
      "23001",
    ],
    [
      "DELETE a revision",
      (f) => [
        `DELETE FROM published_revision WHERE id = ${f.published.revisionId}`,
      ],
      "42501",
      "23503 content_item_live_revision",
      "23503 content_item_live_revision",
    ],
    [
      "INSERT a slug row",
      (f) => [
        `INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', 'grants-b', ${f.draft})`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "reserve a slug with INSERT … ON CONFLICT DO NOTHING",
      () => [
        `INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', 'grants-published', NULL)
           ON CONFLICT (type, slug) DO NOTHING`,
      ],
      "no row",
      "no row",
      "no row",
    ],
    [
      "UPDATE a slug row",
      (f) => [
        `UPDATE slug_registry SET item_id = ${f.draft} WHERE slug = 'grants-published'`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "DELETE a slug row",
      () => ["DELETE FROM slug_registry WHERE slug = 'grants-published'"],
      "42501",
      "ok",
      "ok",
    ],
    [
      "raise content_version by 1",
      () => ["UPDATE site_state SET content_version = content_version + 1"],
      "ok",
      "ok",
      "ok",
    ],
    [
      "rotate db_epoch",
      () => ["UPDATE site_state SET db_epoch = gen_random_uuid()"],
      "42501",
      "ok",
      "ok",
    ],
    [
      "DELETE site_state",
      () => ["DELETE FROM site_state"],
      "42501",
      "ok",
      "ok",
    ],
    [
      "set live_content_version, keeping first_published_at",
      (f) => [
        `UPDATE content_item
              SET live_content_version = 7, first_published_at = first_published_at, ${BUMP}
            WHERE id = ${f.published.id}`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "write content_item.type",
      (f) => [
        `UPDATE content_item SET type = 'project', ${BUMP} WHERE id = ${f.draft}`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "write a content reference",
      (f) => [
        `INSERT INTO content_reference (source_item_id, slot, target_item_id)
           VALUES (${f.draft}, 'live', ${f.published.id})`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "delete a content reference",
      () => ["DELETE FROM content_reference"],
      "no row",
      "no row",
      "no row",
    ],
  ];

  it.each(MATRIX)("%s", async (_name, statements, ...expected) => {
    const actual: Outcome[] = [];
    for (const [, config] of ROLES) {
      actual.push(await attempt(config(), statements(f)));
    }
    expect(actual).toEqual(expected);
  });
});

describe("guards for every role (criterion 13)", () => {
  it("content_version is 1 after every migration (the 0010 Profile seed) and never decreases; a rise of more than 1 and an epoch-only UPDATE pass", async () => {
    const fresh = await createTestDatabase();
    scratch.push(fresh);
    await migrate({
      connection: fresh.as(MIGRATOR_ROLE),
      migrationsDir: dir,
      lockTimeout: "5s",
      statementTimeout: "30s",
    });
    // 0006 starts it at 0; 0010's Profile seed raises it once (story 13.1).
    const { rows } = await query(
      fresh.admin(),
      "SELECT content_version FROM site_state",
    );
    expect(rows).toEqual([{ content_version: "1" }]);

    for (const [, config] of ROLES) {
      // Raised first, so the decrease does not also cross zero.
      expect(
        await attempt(config(), [
          "UPDATE site_state SET content_version = content_version + 1",
          "UPDATE site_state SET content_version = content_version - 1",
        ]),
      ).toBe(MONOTONIC);
    }
    expect(
      await attempt(superuser(), [
        "UPDATE site_state SET content_version = content_version + 1",
        REPLICA,
        "UPDATE site_state SET content_version = 0",
      ]),
    ).toBe(MONOTONIC);
    // AD-21: the post-restore step may jump; the epoch rotation keeps it.
    for (const config of [migrator, superuser]) {
      expect(
        await attempt(config(), [
          "UPDATE site_state SET content_version = content_version + 5",
          "UPDATE site_state SET db_epoch = gen_random_uuid()",
          "UPDATE site_state SET content_version = content_version",
        ]),
      ).toBe("ok");
    }
    expect(
      await attempt(superuser(), [
        "UPDATE site_state SET content_version = -1",
      ]),
    ).toBe(MONOTONIC);
  });

  it("first_published_at, once set, never changes or clears; setting it from NULL passes", async () => {
    const live = await seedProject(migrator(), "published", {
      slug: "guard-live",
    });
    const unpublished = await seedProject(migrator(), "unpublished", {
      slug: "guard-unpublished",
    });
    const draft = await insertDraft();
    for (const [name, config] of ROLES) {
      for (const id of [live.id, unpublished.id]) {
        expect(
          await attempt(config(), [
            `UPDATE content_item SET first_published_at = first_published_at + interval '1 second', ${BUMP} WHERE id = ${id}`,
          ]),
          `${name} change ${id}`,
        ).toBe(WRITE_ONCE);
        expect(
          await attempt(config(), [
            `UPDATE content_item SET first_published_at = NULL, ${BUMP} WHERE id = ${id}`,
          ]),
          `${name} clear ${id}`,
        ).toBe(WRITE_ONCE);
        // An UPDATE that keeps the value passes.
        expect(
          await attempt(config(), [
            `UPDATE content_item SET first_published_at = first_published_at, ${BUMP} WHERE id = ${id}`,
          ]),
        ).toBe("ok");
      }
      expect(
        await attempt(config(), [
          `UPDATE content_item SET first_published_at = statement_timestamp(), ${BUMP} WHERE id = ${draft}`,
        ]),
      ).toBe("ok");
    }
    // ENABLE ALWAYS: also under replica mode, where 0003's step is silent.
    expect(
      await attempt(superuser(), [
        REPLICA,
        `UPDATE content_item SET first_published_at = NULL WHERE id = ${unpublished.id}`,
      ]),
    ).toBe(WRITE_ONCE);
  });

  it("the write-once guard never writes edit_version: the step still refuses a missing bump, and a bump is exactly 1", async () => {
    const draft = await insertDraft();
    for (const [, config] of ROLES) {
      expect(
        await attempt(config(), [
          `UPDATE content_item SET first_published_at = now() WHERE id = ${draft}`,
        ]),
      ).toBe("23514");
    }
    await query(
      migrator(),
      `UPDATE content_item SET first_published_at = now(), ${BUMP} WHERE id = $1`,
      [draft],
    );
    const { rows } = await query(
      db.admin(),
      "SELECT edit_version FROM content_item WHERE id = $1",
      [draft],
    );
    expect(rows).toEqual([{ edit_version: "2" }]);
  });

  it("a live item always has a live_content_version of at least 1; Unpublish may keep it", async () => {
    const live = await seedProject(migrator(), "published", {
      slug: "guard-lcv",
    });
    for (const [, config] of ROLES) {
      expect(
        await attempt(config(), [
          `UPDATE content_item SET live_content_version = NULL, ${BUMP} WHERE id = ${live.id}`,
        ]),
      ).toBe("23514 content_item_live_content_version_when_live");
      expect(
        await attempt(config(), [
          `UPDATE content_item SET live_content_version = 0, ${BUMP} WHERE id = ${live.id}`,
        ]),
      ).toBe("23514 content_item_live_content_version_check");
    }
    // One-directional: an Unpublished item keeps its value.
    const unpublished = await seedProject(migrator(), "unpublished", {
      slug: "guard-lcv-unpublished",
    });
    const { rows } = await query(
      db.admin(),
      "SELECT live_revision_id, live_content_version IS NOT NULL AS kept FROM content_item WHERE id = $1",
      [unpublished.id],
    );
    expect(rows).toEqual([{ live_revision_id: null, kept: true }]);
  });

  it.each([
    ["an uppercase slug", "Bad"],
    ["a space", "bad slug"],
    ["a double hyphen", "a--b"],
    ["a leading hyphen", "-a"],
    ["a trailing hyphen", "a-"],
    ["a non-ASCII letter", "café"],
    ["an underscore", "a_b"],
    ["101 characters", "a".repeat(101)],
  ])(
    "refuses a slug with %s in the registry and on a revision, for every role",
    async (_name, slug) => {
      const draft = await insertDraft();
      for (const [name, config] of ROLES) {
        expect(
          await attempt(config(), [
            `INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', '${slug}', ${draft})`,
          ]),
          name,
        ).toBe("23514 slug_registry_slug_format");
        expect(
          await attempt(config(), [
            `INSERT INTO published_revision (${REVISION_COLUMNS})
             VALUES (${draft}, 1, 1, '{}', '{}', '{en}', false, '${slug}')`,
          ]),
          name,
        ).toBe("23514 published_revision_slug_format");
      }
    },
  );

  it("accepts a slug of exactly 100 characters", async () => {
    const draft = await insertDraft();
    const slug = `${"a".repeat(49)}-${"b".repeat(50)}`;
    expect(slug).toHaveLength(100);
    expect(
      await attempt(api(), [
        `INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', '${slug}', ${draft})`,
        `INSERT INTO published_revision (${REVISION_COLUMNS})
         VALUES (${draft}, 1, 1, '{}', '{}', '{en}', false, '${slug}')`,
      ]),
    ).toBe("ok");
  });

  it.each([
    ["{}", "23514 published_revision_available_locales_check"],
    ["{de}", "23514 published_revision_available_locales_check"],
    ["{en,en}", "23514 published_revision_available_locales_check"],
    ["{uk,en}", "23514 published_revision_available_locales_check"],
    ["{en,uk,de}", "23514 published_revision_available_locales_check"],
    ["{NULL}", "23514 published_revision_available_locales_check"],
    ["{{en}}", "23514 published_revision_available_locales_check"],
    ["{en}", "ok"],
    ["{uk}", "ok"],
    ["{en,uk}", "ok"],
  ])("available_locales %s: %s", async (locales, expected) => {
    const draft = await insertDraft();
    expect(
      await attempt(migrator(), [
        `INSERT INTO published_revision (${REVISION_COLUMNS})
         VALUES (${draft}, 1, 1, '{}', '{}', '${locales}', false, 'locales')`,
      ]),
    ).toBe(expected);
  });

  it("refuses a revision without its snapshot columns", async () => {
    const draft = await insertDraft();
    for (const column of [
      "available_locales",
      "nda_effective_sensitive",
      "slug",
    ]) {
      const columns = REVISION_COLUMNS.split(", ").filter((c) => c !== column);
      const values: Record<string, string> = {
        item_id: draft,
        revision_no: "1",
        schema_version: "1",
        body: "'{}'",
        governance: "'{}'",
        available_locales: "'{en}'",
        nda_effective_sensitive: "false",
        slug: "'snapshot'",
      };
      expect(
        await attempt(migrator(), [
          `INSERT INTO published_revision (${columns.join(", ")})
           VALUES (${columns.map((c) => values[c]).join(", ")})`,
        ]),
      ).toBe("23502");
    }
  });
});

describe("the guard triggers", () => {
  it("are BEFORE UPDATE row triggers, enabled ALWAYS, whose functions PUBLIC and portfolio_api cannot execute", async () => {
    const { rows } = await query(
      db.admin(),
      `SELECT t.tgrelid::regclass::text AS table,
              t.tgname AS name,
              t.tgenabled AS enabled,
              (t.tgtype & 1) = 1 AS "forEachRow",
              (t.tgtype & 2) = 2 AS before,
              (t.tgtype & (4 | 8 | 16 | 32)) = 16 AS "updateOnly",
              p.prosecdef AS "securityDefiner",
              has_function_privilege($1, p.oid, 'EXECUTE') AS "apiExecute",
              has_function_privilege('public', p.oid, 'EXECUTE') AS "publicExecute"
         FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE t.tgname IN ('site_state_content_version_monotonic',
                           'content_item_first_published_at_write_once')
        ORDER BY t.tgname`,
      [API_ROLE],
    );
    const common = {
      enabled: "A",
      forEachRow: true,
      before: true,
      updateOnly: true,
      securityDefiner: false,
      apiExecute: false,
      publicExecute: false,
    };
    expect(rows).toEqual([
      {
        table: "content_item",
        name: "content_item_first_published_at_write_once",
        ...common,
      },
      {
        table: "site_state",
        name: "site_state_content_version_monotonic",
        ...common,
      },
    ]);
    // Fires after 0003's step, by name order (the 0003 caveat).
    expect(
      "content_item_first_published_at_write_once" >
        "content_item_edit_version_step",
    ).toBe(true);
    for (const fn of [
      "site_state_content_version_monotonic()",
      "content_item_first_published_at_write_once()",
    ]) {
      await expect(query(api(), `SELECT ${fn}`)).rejects.toMatchObject({
        code: "42501",
      });
    }
  });
});

/** A migrations directory holding 0001–0005 only. */
async function migrationsBefore0006(): Promise<string> {
  const before = await migrationsWith();
  dirs.push(before);
  for (const name of await readdir(before)) {
    if (name >= MIGRATION) await unlink(path.join(before, name));
  }
  return before;
}

/** A migrations directory holding 0001–0006 only (later files are other stories'). */
async function migrationsThrough0006(): Promise<string> {
  const through = await migrationsWith();
  dirs.push(through);
  for (const name of await readdir(through)) {
    if (name > MIGRATION) await unlink(path.join(through, name));
  }
  return through;
}

async function freshAt0005(): Promise<TestDatabase> {
  const fresh = await createTestDatabase();
  scratch.push(fresh);
  await migrate({
    connection: fresh.as(MIGRATOR_ROLE),
    migrationsDir: await migrationsBefore0006(),
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  return fresh;
}

async function ledger(target: TestDatabase): Promise<string[]> {
  const { rows } = await query<{ name: string }>(
    target.admin(),
    "SELECT name FROM portfolio_migrations.applied ORDER BY name",
  );
  return rows.map((row) => row.name);
}

/**
 * Waits until a session of `role` waits on a lock, polling every 10 ms;
 * throws after 5 s (C7).
 */
async function waitsOnLock(
  target: TestDatabase,
  role: string,
  count = 1,
): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const { rows } = await query<{ waiting: number }>(
      target.admin(),
      `SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND usename = $1
          AND wait_event_type = 'Lock'`,
      [role],
    );
    if (rows[0].waiting >= count) return;
    if (Date.now() > deadline) {
      throw new Error(
        `only ${rows[0].waiting} of ${count} ${role} sessions waited on a lock within 5 s`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("the migration (criterion 14)", () => {
  // A Discard of a Pending item cannot exist here: a live item needs a
  // revision, and 0006 refuses a database holding one. A stale Discard reads
  // published_revision after its row lock instead (latestChange), so with a
  // LOCK TABLE that took published_revision before content_item it would
  // deadlock against the waiting migration.
  it("runs while a Save and a stale Discard wait on held row locks: both complete first, the migration after, nothing deadlocks", async () => {
    const target = await freshAt0005();
    // Today's Read and Save also read 0011's ADR numbers, which no API of
    // the 0006 release did, and 0015's approvals with a column 0006 itself
    // adds, and today's Save empties 0013's media references and 0016's
    // marker: stand-ins keep this test about 0006's locks.
    await query(
      target.admin(),
      `ALTER TABLE content_item ADD COLUMN unpublished_at timestamptz;
       GRANT UPDATE (unpublished_at) ON content_item TO ${API_ROLE};
       CREATE TABLE project_adr_number (item_id bigint, adr_id uuid, number integer);
       GRANT SELECT ON project_adr_number TO ${API_ROLE};
       CREATE TABLE media_reference (source_item_id bigint, slot text, asset_id uuid);
       GRANT SELECT, DELETE ON media_reference TO ${API_ROLE};
       CREATE TABLE nda_confirmation
         (revision_id bigint, checklist_version integer, confirmed_at timestamptz);
       GRANT SELECT ON nda_confirmation TO ${API_ROLE};
       CREATE SCHEMA today;
       GRANT USAGE ON SCHEMA today TO ${API_ROLE};
       CREATE VIEW today.published_revision AS
         SELECT *, false AS nda_effective_sensitive FROM public.published_revision;
       GRANT SELECT ON today.published_revision TO ${API_ROLE};
       ALTER ROLE ${API_ROLE} IN DATABASE ${target.name} SET search_path = today, public;`,
    );
    const database = createDatabase(target.url(API_ROLE));
    let app: FastifyInstance | undefined;
    const holder = new pg.Client(target.admin());
    holder.on("error", () => undefined);
    try {
      app = await buildTestApp({
        database,
        lookups: { count: 0 },
        logStream: { write: () => undefined },
      });
      const created = await app.inject({
        method: "POST",
        url: "/__test/api/projects",
        headers: { "content-type": "application/json" },
        payload: JSON.stringify({
          body: { title: { en: "x" } },
          governance: {},
        }),
      });
      expect(created.statusCode).toBe(201);
      const { id } = created.json() as { id: string };
      // A second Draft, saved once so its creation ETag is stale.
      const other = await app.inject({
        method: "POST",
        url: "/__test/api/projects",
        headers: { "content-type": "application/json" },
        payload: JSON.stringify({ body: {}, governance: {} }),
      });
      expect(other.statusCode).toBe(201);
      const otherId = (other.json() as { id: string }).id;
      const resaved = await app.inject({
        method: "PUT",
        url: `/__test/api/projects/${otherId}`,
        headers: {
          "content-type": "application/json",
          "if-match": other.headers.etag as string,
        },
        payload: JSON.stringify({
          body: { title: { en: "y" } },
          governance: {},
        }),
      });
      expect(resaved.statusCode).toBe(200);

      await holder.connect();
      await holder.query("BEGIN");
      await holder.query(
        "SELECT 1 FROM content_item WHERE id = ANY($1::bigint[]) FOR UPDATE",
        [[id, otherId]],
      );
      const saving = app.inject({
        method: "PUT",
        url: `/__test/api/projects/${id}`,
        headers: {
          "content-type": "application/json",
          "if-match": created.headers.etag as string,
        },
        payload: JSON.stringify({
          body: { title: { en: "saved during 0006" } },
          governance: {},
        }),
      });
      const discarding = app.inject({
        method: "POST",
        url: `/__test/api/projects/${otherId}/discard`,
        headers: { "if-match": other.headers.etag as string },
      });
      // Both hold their table locks and wait on their rows.
      await waitsOnLock(target, API_ROLE, 2);
      const through0006 = await migrationsThrough0006();
      const migrating = migrate({
        connection: target.as(MIGRATOR_ROLE),
        migrationsDir: through0006,
        lockTimeout: "5s",
        statementTimeout: "30s",
      });
      // 0006 queues its ACCESS EXCLUSIVE lock behind theirs.
      await waitsOnLock(target, MIGRATOR_ROLE);
      await holder.query("ROLLBACK");

      const saved: LightMyRequestResponse = await saving;
      expect(saved.statusCode).toBe(200);
      const discarded: LightMyRequestResponse = await discarding;
      expect(discarded.statusCode).toBe(412);
      expect((discarded.json() as { reason: string }).reason).toBe(
        "saved_elsewhere",
      );
      expect(await migrating).toEqual({ applied: [MIGRATION] });
      const { rows } = await query(
        target.admin(),
        `SELECT working_body->'title'->>'en' AS title, edit_version,
                live_content_version
           FROM content_item WHERE id = $1`,
        [id],
      );
      expect(rows).toEqual([
        {
          title: "saved during 0006",
          edit_version: "2",
          live_content_version: null,
        },
      ]);
      expect(await ledger(target)).toContain(MIGRATION);
    } finally {
      await holder.end().catch(() => undefined);
      await app?.close();
      await database.destroy();
    }
  });

  it("fails on a database that already holds a published revision, changing nothing", async () => {
    const target = await freshAt0005();
    // A live revision written as 0004/0005 allowed (the 5.5 seed's shape).
    const client = new pg.Client(target.as(MIGRATOR_ROLE));
    client.on("error", () => undefined);
    await client.connect();
    try {
      await client.query("BEGIN");
      const item = await client.query<{ id: string }>(
        `INSERT INTO content_item (type, ${W_COLUMNS}) VALUES ('project', ${W_VALUES}) RETURNING id`,
      );
      const id = item.rows[0].id;
      await client.query("INSERT INTO project (item_id) VALUES ($1)", [id]);
      const revision = await client.query<{ id: string }>(
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance)
         VALUES ($1, 1, 1, '{}', '{}') RETURNING id`,
        [id],
      );
      await client.query(
        `UPDATE content_item SET live_revision_id = $2, first_published_at = now(),
                working_body = NULL, working_governance = NULL,
                working_schema_version = NULL, working_saved_at = NULL, ${BUMP}
          WHERE id = $1`,
        [id, revision.rows[0].id],
      );
      await client.query("COMMIT");
    } finally {
      await client.end();
    }
    const state = async () =>
      (
        await query(
          target.admin(),
          `SELECT
             (SELECT array_agg(r::text) FROM published_revision r) AS revisions,
             (SELECT array_agg(i::text) FROM content_item i) AS items,
             (SELECT array_agg(s::text) FROM site_state s) AS site,
             (SELECT array_agg(column_name::text ORDER BY column_name)
                FROM information_schema.columns
               WHERE table_schema = 'public'
                 AND table_name IN ('site_state', 'content_item', 'published_revision')) AS columns,
             (SELECT count(*)::int FROM pg_proc
               WHERE proname IN ('site_state_content_version_monotonic',
                                 'content_item_first_published_at_write_once')) AS functions`,
        )
      ).rows[0];
    const before = await state();
    expect(before.functions).toBe(0);

    const outcome = await migrate({
      connection: target.as(MIGRATOR_ROLE),
      migrationsDir: dir,
      lockTimeout: "5s",
      statementTimeout: "30s",
    }).catch((error: unknown) => error);
    expect(outcome).toBeInstanceOf(MigrationError);
    expect(outcome).toMatchObject({
      kind: "apply",
      file: MIGRATION,
      state: "rolled-back",
      sqlState: "55000",
    });
    expect(await state()).toEqual(before);
    expect(await ledger(target)).not.toContain(MIGRATION);
  });
});
