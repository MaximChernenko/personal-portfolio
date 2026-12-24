// Lifecycle invariants of migration 0004 (story 5.5; AD-4, AD-5, AD-7, AD-8;
// LC-1..LC-4, R9), on real PostgreSQL: the immutable published_revision (a
// BEFORE UPDATE trigger enabled ALWAYS, plus no UPDATE grant), the same-item
// live pointer that makes LC-1 and LC-2 reachable, slug tombstones, the two
// reference slots with RESTRICT on their target, the grants of the new
// objects, the four Content States reached with real revisions through the
// test-only seeding helper, and the check-beyond matrix: every forbidden
// write tried as portfolio_api, portfolio_migrator and the superuser, each in
// a transaction that is rolled back, recording which ones only grants stop.
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { seedProject } from "#api/testing/lifecycle-seed.js";
import { migrate, MIGRATOR_ROLE } from "./migrator.js";
import {
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "./test-harness.js";

let db: TestDatabase;
let dir: string;
/**
 * The SQLSTATE of an ON DELETE RESTRICT refusal: PostgreSQL 18 answers
 * restrict_violation (23001), 17 foreign_key_violation (23503), the code NO
 * ACTION uses on both. The constraint name is the same.
 */
let restrictCode: string;

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  const { rows } = await query(
    db.admin(),
    "SELECT current_setting('server_version_num')::int AS version",
  );
  restrictCode = rows[0].version >= 180000 ? "23001" : "23503";
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
});

afterAll(async () => {
  await db?.drop();
  if (dir) await removeDir(dir);
});

const W_COLUMNS =
  "working_body, working_governance, working_schema_version, working_saved_at";
const W_VALUES = `'{}'::jsonb, '{}'::jsonb, 1, now()`;
const W_CLEARED =
  "working_body = NULL, working_governance = NULL, working_schema_version = NULL, working_saved_at = NULL";
const W_ASSIGNED =
  "working_body = '{}', working_governance = '{}', working_schema_version = 1, working_saved_at = now()";
/** The bump every UPDATE of content_item must carry (0003). */
const BUMP = "edit_version = edit_version + 1";
/** The snapshot columns every revision carries since 0006 (story 9.5). */
const SNAPSHOT_COLUMNS = "available_locales, nda_effective_sensitive, slug";
const SNAPSHOT_VALUES = "'{en}', false, 'snapshot'";
const IMMUTABLE = "published revisions are immutable";

const api = () => db.as(API_ROLE);
const migrator = () => db.as(MIGRATOR_ROLE);
const superuser = () => db.admin();
const ROLES = [
  ["portfolio_api", api],
  ["portfolio_migrator", migrator],
  ["superuser", superuser],
] as const;

/** "ok", or the refusal's SQLSTATE followed by its constraint, if any. */
type Outcome = string;

function outcomeOf(error: unknown): Outcome {
  const { code, constraint } = error as { code?: string; constraint?: string };
  if (!code) throw error;
  return constraint ? `${code} ${constraint}` : code;
}

/** Runs `work` in a transaction that is always rolled back. */
async function rolledBack<T>(
  config: pg.ClientConfig,
  work: (client: pg.Client) => Promise<T>,
): Promise<T> {
  const client = new pg.Client(config);
  client.on("error", () => undefined);
  await client.connect();
  try {
    await client.query("BEGIN");
    return await work(client);
  } finally {
    await client.query("ROLLBACK").catch(() => undefined);
    await client.end();
  }
}

/**
 * Runs the statements in order in a rolled-back transaction. The first
 * refusal is the outcome; a write that touches no row is reported as such, so
 * an "ok" always means something was written (and then rolled back).
 */
function attempt(config: pg.ClientConfig, statements: string[]) {
  return rolledBack(config, async (client): Promise<Outcome> => {
    for (const sql of statements) {
      try {
        const result = await client.query(sql);
        if (
          ["INSERT", "UPDATE", "DELETE"].includes(result.command) &&
          result.rowCount === 0
        ) {
          return `no row: ${sql}`;
        }
      } catch (error) {
        return outcomeOf(error);
      }
    }
    return "ok";
  });
}

async function insertDraft(): Promise<string> {
  const { rows } = await query(
    api(),
    `INSERT INTO content_item (type, ${W_COLUMNS}) VALUES ('project', ${W_VALUES}) RETURNING id`,
  );
  await query(api(), "INSERT INTO project (item_id) VALUES ($1)", [rows[0].id]);
  return rows[0].id as string;
}

/** The whole revision row as text, to prove a refused write changed nothing. */
async function revisionRow(id: string): Promise<string> {
  const { rows } = await query(
    db.admin(),
    "SELECT row_to_json(r)::text AS row FROM published_revision r WHERE id = $1",
    [id],
  );
  expect(rows).toHaveLength(1);
  return rows[0].row as string;
}

async function item(id: string) {
  const { rows } = await query(
    db.admin(),
    `SELECT content_state, edit_version, live_revision_id,
            first_published_at IS NOT NULL AS "everPublished",
            working_body IS NOT NULL AS "hasWorkingCopy"
       FROM content_item WHERE id = $1`,
    [id],
  );
  return rows[0];
}

describe("published_revision immutability (LC-4, AC1)", () => {
  it("is a BEFORE UPDATE row trigger, enabled ALWAYS, whose function PUBLIC and portfolio_api cannot execute", async () => {
    const { rows } = await query(
      db.admin(),
      `SELECT t.tgname AS name,
              t.tgenabled AS enabled,
              (t.tgtype & 1) = 1 AS "forEachRow",
              (t.tgtype & 2) = 2 AS before,
              (t.tgtype & 16) = 16 AS "onUpdate",
              (t.tgtype & (4 | 8 | 32)) = 0 AS "updateOnly",
              p.proname AS function,
              p.prosecdef AS "securityDefiner",
              has_function_privilege($1, p.oid, 'EXECUTE') AS "apiExecute",
              has_function_privilege('public', p.oid, 'EXECUTE') AS "publicExecute"
         FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE t.tgrelid = 'public.published_revision'::regclass AND NOT t.tgisinternal`,
      [API_ROLE],
    );
    expect(rows).toEqual([
      {
        name: "published_revision_immutable",
        // 'A': fires in every session_replication_role (Decision 3).
        enabled: "A",
        forEachRow: true,
        before: true,
        onUpdate: true,
        updateOnly: true,
        function: "published_revision_immutable",
        securityDefiner: false,
        apiExecute: false,
        publicExecute: false,
      },
    ]);
    await expect(
      query(api(), "SELECT published_revision_immutable()"),
    ).rejects.toMatchObject({ code: "42501" });
  });

  const COLUMN_UPDATES = [
    "item_id = item_id",
    "revision_no = revision_no + 1",
    "schema_version = 2",
    `body = '{"title":{"en":"changed"}}'`,
    `governance = '{"ndaSensitive":true}'`,
    "published_at = now()",
  ];

  it.each(COLUMN_UPDATES)(
    "portfolio_api: UPDATE SET %s is refused by the missing grant (42501), row unchanged",
    async (assignment) => {
      const { revisionId } = await seedProject(migrator(), "published");
      const before = await revisionRow(revisionId);
      await expect(
        query(
          api(),
          `UPDATE published_revision SET ${assignment} WHERE id = $1`,
          [revisionId],
        ),
      ).rejects.toMatchObject({ code: "42501" });
      expect(await revisionRow(revisionId)).toBe(before);
    },
  );

  it.each([
    ...COLUMN_UPDATES.map((assignment) => [
      `UPDATE SET ${assignment}`,
      `UPDATE published_revision SET ${assignment} WHERE id = $1`,
    ]),
    [
      "a no-op UPDATE SET body = body",
      "UPDATE published_revision SET body = body WHERE id = $1",
    ],
    [
      "INSERT ... ON CONFLICT DO UPDATE",
      `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance, ${SNAPSHOT_COLUMNS})
       SELECT item_id, revision_no, schema_version, '{}', '{}', ${SNAPSHOT_COLUMNS} FROM published_revision WHERE id = $1
       ON CONFLICT (item_id, revision_no) DO UPDATE SET body = EXCLUDED.body`,
    ],
  ])(
    "the table owner and a superuser: %s is refused by the trigger (23001), row unchanged",
    async (_name, sql) => {
      const { revisionId } = await seedProject(migrator(), "published");
      const before = await revisionRow(revisionId);
      for (const config of [migrator(), superuser()]) {
        await expect(query(config, sql, [revisionId])).rejects.toMatchObject({
          code: "23001",
          message: IMMUTABLE,
        });
      }
      expect(await revisionRow(revisionId)).toBe(before);
    },
  );

  it("refuses an UPDATE of every row at once, as the table owner", async () => {
    await seedProject(migrator(), "published");
    await expect(
      query(migrator(), "UPDATE published_revision SET body = body"),
    ).rejects.toMatchObject({ code: "23001", message: IMMUTABLE });
  });

  it("still refuses under session_replication_role = replica, where the origin-enabled edit_version step is silent (Decision 3)", async () => {
    const { revisionId } = await seedProject(migrator(), "published");
    const draftId = await insertDraft();
    const before = await revisionRow(revisionId);
    await rolledBack(superuser(), async (client) => {
      await client.query("SET LOCAL session_replication_role = replica");
      const { rows: mode } = await client.query(
        "SELECT current_setting('session_replication_role') AS mode",
      );
      expect(mode).toEqual([{ mode: "replica" }]);
      // Control: 0003's trigger does not fire, so an UPDATE without the bump
      // goes through in this session.
      const control = await client.query(
        "UPDATE content_item SET working_saved_at = now() WHERE id = $1 RETURNING edit_version",
        [draftId],
      );
      expect(control.rows).toEqual([{ edit_version: "1" }]);
      await expect(
        client.query(
          "UPDATE published_revision SET body = body WHERE id = $1",
          [revisionId],
        ),
      ).rejects.toMatchObject({ code: "23001", message: IMMUTABLE });
    });
    expect(await revisionRow(revisionId)).toBe(before);
  });
});

describe("the live pointer and LC-1, LC-2 (AC2)", () => {
  it("refuses clearing the live pointer of a Published item, which has no Working Copy (LC-1)", async () => {
    const { id } = await seedProject(migrator(), "published");
    for (const config of [migrator(), superuser()]) {
      await expect(
        query(
          config,
          `UPDATE content_item SET live_revision_id = NULL, ${BUMP} WHERE id = $1`,
          [id],
        ),
      ).rejects.toMatchObject({
        code: "23514",
        constraint: "content_item_lc1",
      });
    }
    expect(await item(id)).toMatchObject({ content_state: "published" });
  });

  it("refuses clearing the Working Copy of an Unpublished item, for every role (LC-1)", async () => {
    const { id } = await seedProject(migrator(), "unpublished");
    // portfolio_api holds UPDATE on the Working Copy, so the check refuses it.
    for (const [, config] of ROLES) {
      await expect(
        query(
          config(),
          `UPDATE content_item SET ${W_CLEARED}, ${BUMP} WHERE id = $1`,
          [id],
        ),
      ).rejects.toMatchObject({
        code: "23514",
        constraint: "content_item_lc1",
      });
    }
    expect(await item(id)).toMatchObject({ content_state: "unpublished" });
  });

  it("refuses a live pointer on an item never published (LC-2)", async () => {
    const draftId = await insertDraft();
    const outcome = await rolledBack(migrator(), async (client) => {
      const { rows } = await client.query(
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance, ${SNAPSHOT_COLUMNS})
         VALUES ($1, 1, 1, '{}', '{}', ${SNAPSHOT_VALUES}) RETURNING id`,
        [draftId],
      );
      return client
        .query(
          `UPDATE content_item SET live_revision_id = $2, live_content_version = 1, ${BUMP} WHERE id = $1`,
          [draftId, rows[0].id],
        )
        .then(() => "ok", outcomeOf);
    });
    expect(outcome).toBe("23514 content_item_lc2");
  });

  it("refuses clearing first_published_at on a live item (LC-2; since 0006 the write-once guard answers first)", async () => {
    const { id } = await seedProject(
      migrator(),
      "published_with_pending_changes",
    );
    await expect(
      query(
        migrator(),
        `UPDATE content_item SET first_published_at = NULL, ${BUMP} WHERE id = $1`,
        [id],
      ),
    ).rejects.toMatchObject({
      code: "23514",
      constraint: "content_item_first_published_at_write_once",
    });
  });

  it("refuses an item inserted with a live pointer (no revision can exist for it yet)", async () => {
    await expect(
      query(
        migrator(),
        `INSERT INTO content_item (type, live_revision_id, live_content_version, first_published_at, ${W_COLUMNS})
         VALUES ('project', 1, 1, now(), ${W_VALUES})`,
      ),
    ).rejects.toMatchObject({
      code: "23503",
      constraint: "content_item_live_revision",
    });
  });

  it("refuses a pointer to another item's revision or to no revision, and deleting the live revision", async () => {
    const own = await seedProject(migrator(), "unpublished");
    const other = await seedProject(migrator(), "published");
    for (const config of [migrator(), superuser()]) {
      // Re-pointing to its own revision is allowed by the schema; the same
      // statement naming another item's revision is not.
      for (const target of [other.revisionId, "9223372036854775807"]) {
        await expect(
          query(
            config,
            `UPDATE content_item SET live_revision_id = $2, ${BUMP} WHERE id = $1`,
            [own.id, target],
          ),
        ).rejects.toMatchObject({
          code: "23503",
          constraint: "content_item_live_revision",
        });
      }
      await expect(
        query(config, "DELETE FROM published_revision WHERE id = $1", [
          other.revisionId,
        ]),
      ).rejects.toMatchObject({
        code: "23503",
        constraint: "content_item_live_revision",
      });
    }
    expect(await item(own.id)).toMatchObject({ live_revision_id: null });
    expect(await item(other.id)).toMatchObject({
      live_revision_id: other.revisionId,
    });
  });

  it("deleting a whole withdrawn item cascades its revisions and subtype row in one statement", async () => {
    const { id } = await seedProject(migrator(), "unpublished");
    await query(migrator(), "DELETE FROM content_item WHERE id = $1", [id]);
    const { rows } = await query(
      db.admin(),
      `SELECT (SELECT count(*)::int FROM published_revision WHERE item_id = $1) AS revisions,
              (SELECT count(*)::int FROM project WHERE item_id = $1) AS projects`,
      [id],
    );
    expect(rows).toEqual([{ revisions: 0, projects: 0 }]);
  });
});

describe("the four Content States with real revisions (AC5 helper)", () => {
  it("reaches each state through the real constraints, raising edit_version by 1 per UPDATE", async () => {
    const body = { title: { en: "Seeded" } };
    const draftId = await insertDraft();
    const published = await seedProject(migrator(), "published", { body });
    const pending = await seedProject(
      migrator(),
      "published_with_pending_changes",
      { body },
    );
    const unpublished = await seedProject(migrator(), "unpublished", { body });

    expect(await item(draftId)).toEqual({
      content_state: "draft",
      edit_version: "1",
      live_revision_id: null,
      everPublished: false,
      hasWorkingCopy: true,
    });
    expect(await item(published.id)).toEqual({
      content_state: "published",
      edit_version: "2",
      live_revision_id: published.revisionId,
      everPublished: true,
      hasWorkingCopy: false,
    });
    expect(await item(pending.id)).toEqual({
      content_state: "published_with_pending_changes",
      edit_version: "3",
      live_revision_id: pending.revisionId,
      everPublished: true,
      hasWorkingCopy: true,
    });
    expect(await item(unpublished.id)).toEqual({
      content_state: "unpublished",
      edit_version: "4",
      live_revision_id: null,
      everPublished: true,
      hasWorkingCopy: true,
    });
    expect(published).toMatchObject({
      liveRevisionId: published.revisionId,
      editVersion: "2",
    });
    expect(pending).toMatchObject({
      liveRevisionId: pending.revisionId,
      editVersion: "3",
    });
    expect(unpublished).toMatchObject({
      liveRevisionId: null,
      editVersion: "4",
    });

    const { rows } = await query(
      db.admin(),
      `SELECT r.item_id, r.revision_no, r.schema_version, r.body, r.governance,
              i.working_body IS NOT DISTINCT FROM r.body AS "workingMatches"
         FROM published_revision r JOIN content_item i ON i.id = r.item_id
        WHERE r.item_id = ANY($1) ORDER BY r.item_id`,
      [[published.id, pending.id, unpublished.id]],
    );
    expect(rows).toEqual(
      [published, pending, unpublished].map((seeded) => ({
        item_id: seeded.id,
        revision_no: 1,
        schema_version: 1,
        body,
        // The seed's default governance: explicitly Personal (story 9.5).
        governance: { evidenceLabel: "personal" },
        // Published has no Working Copy; the others re-added it from the revision.
        workingMatches: seeded !== published,
      })),
    );
  });

  it("registers the slug it is given", async () => {
    const { id } = await seedProject(migrator(), "published", {
      slug: "seeded-slug",
    });
    const { rows } = await query(
      db.admin(),
      "SELECT type, slug, item_id FROM slug_registry WHERE item_id = $1",
      [id],
    );
    expect(rows).toEqual([
      { type: "project", slug: "seeded-slug", item_id: id },
    ]);
  });

  it("since 0006 (story 9.5) stays within portfolio_api's Publish grants: grants no longer refuse it", async () => {
    // Before 0006 the API role was refused (42501). Its column grants now
    // cover a Publish's writes, and Unpublish-shaped pointer clearing, so
    // only the application keeps the API from writing live state outside
    // Publish; publish-schema.integration.test.ts pins those grants.
    for (const state of [
      "published",
      "published_with_pending_changes",
      "unpublished",
    ] as const) {
      const seeded = await seedProject(api(), state, {
        slug: `api-${state.replaceAll("_", "-")}`,
      });
      expect(await item(seeded.id)).toMatchObject({ content_state: state });
    }
  });
});

describe("uniqueness and slug tombstones (AC3)", () => {
  it("refuses a second revision number for the same item", async () => {
    const { id } = await seedProject(migrator(), "published");
    await expect(
      query(
        migrator(),
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance, ${SNAPSHOT_COLUMNS})
         VALUES ($1, 1, 1, '{}', '{}', ${SNAPSHOT_VALUES})`,
        [id],
      ),
    ).rejects.toMatchObject({
      code: "23505",
      constraint: "published_revision_item_id_revision_no_key",
    });
  });

  it("refuses a second (type, slug), also over a tombstone", async () => {
    const live = await seedProject(migrator(), "published", { slug: "taken" });
    const gone = await seedProject(migrator(), "unpublished", {
      slug: "tombstoned",
    });
    await query(migrator(), "DELETE FROM content_item WHERE id = $1", [
      gone.id,
    ]);
    for (const slug of ["taken", "tombstoned"]) {
      await expect(
        query(
          migrator(),
          "INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', $1, $2)",
          [slug, live.id],
        ),
      ).rejects.toMatchObject({
        code: "23505",
        constraint: "slug_registry_pkey",
      });
    }
  });

  it("keeps a deleted item's slug reserved as a tombstone, cascading its revisions and subtype row", async () => {
    const { id, revisionId } = await seedProject(migrator(), "unpublished", {
      slug: "kept-forever",
    });
    await query(migrator(), "DELETE FROM content_item WHERE id = $1", [id]);
    const { rows } = await query(
      db.admin(),
      `SELECT type, slug, item_id,
              (SELECT count(*)::int FROM published_revision WHERE id = $2) AS revisions,
              (SELECT count(*)::int FROM project WHERE item_id = $3) AS projects
         FROM slug_registry WHERE slug = $1`,
      ["kept-forever", revisionId, id],
    );
    expect(rows).toEqual([
      {
        type: "project",
        slug: "kept-forever",
        item_id: null,
        revisions: 0,
        projects: 0,
      },
    ]);
  });

  it.each([
    [
      "an empty slug",
      "('project', '', NULL)",
      "23514 slug_registry_slug_check",
    ],
    [
      "an unknown type",
      "('case_study', 'x', NULL)",
      "23514 slug_registry_type_check",
    ],
    [
      "an unknown item",
      "('project', 'orphan', 9223372036854775807)",
      "23503 slug_registry_item_id_type_fkey",
    ],
  ])("refuses a slug row with %s", async (_name, values, expected) => {
    expect(
      await attempt(migrator(), [
        `INSERT INTO slug_registry (type, slug, item_id) VALUES ${values}`,
      ]),
    ).toBe(expected);
  });
});

describe("content_reference (AC4)", () => {
  it.each(["working", "live"])(
    "a %s reference RESTRICTs deleting its target, for the owner and a superuser",
    async (slot) => {
      const source = await insertDraft();
      const target = await seedProject(migrator(), "unpublished");
      await query(
        migrator(),
        "INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES ($1, $2, $3)",
        [source, slot, target.id],
      );
      for (const config of [migrator(), superuser()]) {
        expect(
          await attempt(config, [
            `DELETE FROM content_item WHERE id = ${target.id}`,
          ]),
        ).toBe(`${restrictCode} content_reference_target_item_id_fkey`);
      }
      const { rows } = await query(
        db.admin(),
        `SELECT (SELECT count(*)::int FROM content_item WHERE id = $1) AS items,
                (SELECT count(*)::int FROM published_revision WHERE item_id = $1) AS revisions,
                (SELECT count(*)::int FROM content_reference WHERE target_item_id = $1) AS refs`,
        [target.id],
      );
      expect(rows).toEqual([{ items: 1, revisions: 1, refs: 1 }]);
    },
  );

  it("deleting the source removes its references", async () => {
    const source = await insertDraft();
    const target = await insertDraft();
    await query(
      migrator(),
      "INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES ($1, 'working', $2), ($1, 'live', $2)",
      [source, target],
    );
    await query(migrator(), "DELETE FROM content_item WHERE id = $1", [source]);
    const { rows } = await query(
      db.admin(),
      "SELECT count(*)::int AS count FROM content_reference WHERE target_item_id = $1",
      [target],
    );
    expect(rows).toEqual([{ count: 0 }]);
  });

  it.each([
    [
      "a candidate slot",
      "'candidate'",
      "other",
      "23514 content_reference_slot_check",
    ],
    [
      "a self-reference (Decision 2)",
      "'working'",
      "self",
      "23514 content_reference_no_self",
    ],
    [
      "a duplicate (source, slot, target)",
      "'working'",
      "duplicate",
      "23505 content_reference_pkey",
    ],
    [
      "an unknown target",
      "'working'",
      "unknown",
      "23503 content_reference_target_item_id_fkey",
    ],
  ])("refuses %s", async (_name, slot, target, expected) => {
    const source = await insertDraft();
    const other = await insertDraft();
    await query(
      migrator(),
      "INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES ($1, 'working', $2)",
      [source, other],
    );
    const targetId = {
      other,
      self: source,
      duplicate: other,
      unknown: "9223372036854775807",
    }[target];
    for (const config of [migrator(), superuser()]) {
      expect(
        await attempt(config, [
          `INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES (${source}, ${slot}, ${targetId})`,
        ]),
      ).toBe(expected);
    }
  });

  it("indexes the columns item deletes look up: reference targets and slug owners", async () => {
    const { rows } = await query(
      db.admin(),
      `SELECT indexdef FROM pg_indexes
        WHERE indexname IN ('content_reference_target_item_id', 'slug_registry_item_id')
        ORDER BY indexname`,
    );
    expect(rows).toEqual([
      {
        indexdef:
          "CREATE INDEX content_reference_target_item_id ON public.content_reference USING btree (target_item_id)",
      },
      {
        indexdef:
          "CREATE INDEX slug_registry_item_id ON public.slug_registry USING btree (item_id)",
      },
    ]);
  });
});

describe("privileges of the new objects (Decision 5a)", () => {
  const PRIVILEGES = [
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "TRUNCATE",
    "REFERENCES",
    "TRIGGER",
  ];

  // Column grants since 0006 (story 9.5): INSERT on revisions and slug rows;
  // since 0012 (story 14.3) INSERT on references, whose DELETE is the one
  // table-level write; publish-schema.integration.test.ts pins the columns.
  const COLUMN_GRANTS: Record<string, string[]> = {
    published_revision: ["INSERT"],
    slug_registry: ["INSERT"],
    content_reference: ["INSERT"],
  };

  it.each(Object.keys(COLUMN_GRANTS))(
    "%s: portfolio_api SELECT at table level (references: and DELETE), column grants only from 0006 and 0012; PUBLIC nothing; owned by the migrator",
    async (table) => {
      const held = async (role: string) =>
        (
          await query<{ privilege: string; has: boolean }>(
            db.admin(),
            `SELECT p AS privilege, has_table_privilege($1, $2, p) AS has
               FROM unnest($3::text[]) AS p`,
            [role, `public.${table}`, PRIVILEGES],
          )
        ).rows
          .filter((row) => row.has)
          .map((row) => row.privilege);
      expect(await held(API_ROLE)).toEqual(
        table === "content_reference" ? ["SELECT", "DELETE"] : ["SELECT"],
      );
      expect(await held("public")).toEqual([]);

      const { rows } = await query(
        db.admin(),
        `SELECT p AS privilege, has_any_column_privilege($1, $2, p) AS has
           FROM unnest(ARRAY['INSERT', 'UPDATE', 'REFERENCES']) AS p`,
        [API_ROLE, `public.${table}`],
      );
      expect(rows.filter((row) => row.has).map((row) => row.privilege)).toEqual(
        COLUMN_GRANTS[table],
      );

      const owner = await query(
        db.admin(),
        "SELECT pg_get_userbyid(relowner) AS owner FROM pg_class WHERE oid = $1::regclass",
        [`public.${table}`],
      );
      expect(owner.rows).toEqual([{ owner: MIGRATOR_ROLE }]);
    },
  );

  it("published_revision_id_seq: no privilege for portfolio_api or PUBLIC; nextval() refused", async () => {
    for (const role of [API_ROLE, "public"]) {
      const { rows } = await query<{ privilege: string; has: boolean }>(
        db.admin(),
        `SELECT p AS privilege, has_sequence_privilege($1, 'public.published_revision_id_seq', p) AS has
           FROM unnest(ARRAY['USAGE', 'SELECT', 'UPDATE']) AS p`,
        [role],
      );
      expect(
        rows.filter((row) => row.has),
        role,
      ).toEqual([]);
    }
    await expect(
      query(api(), "SELECT nextval('published_revision_id_seq')"),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("portfolio_api can read the new tables", async () => {
    await seedProject(migrator(), "published", { slug: "readable" });
    for (const table of [
      "published_revision",
      "slug_registry",
      "content_reference",
    ]) {
      await expect(
        query(api(), `SELECT count(*) FROM ${table}`),
      ).resolves.toMatchObject({ rowCount: 1 });
    }
  });
});

/**
 * Check beyond the criteria (ticket note): each forbidden write, tried as all
 * three roles in rolled-back transactions. Rows where portfolio_migrator gets
 * "ok" are the ones only grants prevent; the story plan records this table.
 */
describe("check-beyond matrix", () => {
  interface Fixtures {
    published: Awaited<ReturnType<typeof seedProject>>;
    pending: Awaited<ReturnType<typeof seedProject>>;
    unpublished: Awaited<ReturnType<typeof seedProject>>;
    draft: string;
  }
  let f: Fixtures;

  beforeAll(async () => {
    const published = await seedProject(migrator(), "published", {
      slug: "cb-published",
    });
    const pending = await seedProject(
      migrator(),
      "published_with_pending_changes",
      {
        slug: "cb-pending",
      },
    );
    const unpublished = await seedProject(migrator(), "unpublished", {
      slug: "cb-unpublished",
    });
    const draft = await insertDraft();
    const gone = await seedProject(migrator(), "unpublished", {
      slug: "cb-tombstone",
    });
    await query(migrator(), "DELETE FROM content_item WHERE id = $1", [
      gone.id,
    ]);
    // The draft references Published in its working slot; Pending references
    // Unpublished in its live slot.
    await query(
      migrator(),
      "INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES ($1, 'working', $2), ($3, 'live', $4)",
      [draft, published.id, pending.id, unpublished.id],
    );
    f = { published, pending, unpublished, draft };
  });

  const REPLICA = "SET LOCAL session_replication_role = replica";

  /**
   * [write, statements, portfolio_api, portfolio_migrator, superuser].
   * "RESTRICT" stands for the version's restrictCode.
   */
  const MATRIX: [
    string,
    (f: Fixtures) => string[],
    Outcome,
    Outcome,
    Outcome,
  ][] = [
    // published_revision
    [
      "UPDATE a revision",
      (f) => [
        `UPDATE published_revision SET body = body WHERE id = ${f.published.revisionId}`,
      ],
      "42501",
      "23001",
      "23001",
    ],
    [
      "UPDATE a revision under replica mode",
      (f) => [
        REPLICA,
        `UPDATE published_revision SET body = body WHERE id = ${f.published.revisionId}`,
      ],
      "42501",
      "42501",
      "23001",
    ],
    [
      "DELETE a non-live revision",
      (f) => [
        `DELETE FROM published_revision WHERE id = ${f.unpublished.revisionId}`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "DELETE the live revision",
      (f) => [
        `DELETE FROM published_revision WHERE id = ${f.published.revisionId}`,
      ],
      "42501",
      "23503 content_item_live_revision",
      "23503 content_item_live_revision",
    ],
    [
      "DELETE the live revision under replica mode",
      (f) => [
        REPLICA,
        `DELETE FROM published_revision WHERE id = ${f.published.revisionId}`,
      ],
      "42501",
      "42501",
      "ok",
    ],
    [
      "INSERT a duplicate revision number",
      (f) => [
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance, ${SNAPSHOT_COLUMNS}) VALUES (${f.published.id}, 1, 1, '{}', '{}', ${SNAPSHOT_VALUES})`,
      ],
      // Since 0006 (story 9.5) portfolio_api holds INSERT on revisions.
      "23505 published_revision_item_id_revision_no_key",
      "23505 published_revision_item_id_revision_no_key",
      "23505 published_revision_item_id_revision_no_key",
    ],
    [
      "INSERT a revision for a Draft",
      (f) => [
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance, ${SNAPSHOT_COLUMNS}) VALUES (${f.draft}, 1, 1, '{}', '{}', ${SNAPSHOT_VALUES})`,
      ],
      // Since 0006 only the application keeps the API from this.
      "ok",
      "ok",
      "ok",
    ],
    [
      "TRUNCATE published_revision",
      () => ["TRUNCATE published_revision"],
      "42501",
      "0A000",
      "0A000",
    ],
    [
      "TRUNCATE published_revision CASCADE",
      () => ["TRUNCATE published_revision CASCADE"],
      "42501",
      "ok",
      "ok",
    ],
    [
      "TRUNCATE content_item CASCADE",
      () => ["TRUNCATE content_item CASCADE"],
      "42501",
      "ok",
      "ok",
    ],
    [
      "replace the live revision by DELETE and re-INSERT in one statement",
      (f) => [
        `WITH gone AS (DELETE FROM published_revision WHERE id = ${f.published.revisionId} RETURNING *)
         INSERT INTO published_revision (id, item_id, revision_no, schema_version, body, governance, published_at, ${SNAPSHOT_COLUMNS})
         OVERRIDING SYSTEM VALUE
         SELECT id, item_id, revision_no, schema_version, '{"title":{"en":"replaced"}}', governance, published_at, ${SNAPSHOT_COLUMNS} FROM gone`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    // content_item lifecycle facts
    [
      "point live at another item's revision",
      (f) => [
        `UPDATE content_item SET live_revision_id = ${f.published.revisionId}, ${BUMP} WHERE id = ${f.unpublished.id}`,
      ],
      "23503 content_item_live_revision",
      "23503 content_item_live_revision",
      "23503 content_item_live_revision",
    ],
    [
      "point live at no revision",
      (f) => [
        `UPDATE content_item SET live_revision_id = 9223372036854775807, ${BUMP} WHERE id = ${f.unpublished.id}`,
      ],
      "23503 content_item_live_revision",
      "23503 content_item_live_revision",
      "23503 content_item_live_revision",
    ],
    [
      "point live at its own revision while clearing first_published_at",
      (f) => [
        `UPDATE content_item SET live_revision_id = ${f.unpublished.revisionId}, first_published_at = NULL, ${BUMP} WHERE id = ${f.unpublished.id}`,
      ],
      // 0006: the write-once guard answers before LC-2, for every role.
      "23514 content_item_first_published_at_write_once",
      "23514 content_item_first_published_at_write_once",
      "23514 content_item_first_published_at_write_once",
    ],
    [
      "re-point an Unpublished item at its own revision",
      (f) => [
        `UPDATE content_item SET live_revision_id = ${f.unpublished.revisionId}, ${BUMP} WHERE id = ${f.unpublished.id}`,
      ],
      // Since 0006 only the application keeps the API from this.
      "ok",
      "ok",
      "ok",
    ],
    [
      "clear the live pointer of a Published item",
      (f) => [
        `UPDATE content_item SET live_revision_id = NULL, ${BUMP} WHERE id = ${f.published.id}`,
      ],
      "23514 content_item_lc1",
      "23514 content_item_lc1",
      "23514 content_item_lc1",
    ],
    [
      "clear the Working Copy of an Unpublished item",
      (f) => [
        `UPDATE content_item SET ${W_CLEARED}, ${BUMP} WHERE id = ${f.unpublished.id}`,
      ],
      "23514 content_item_lc1",
      "23514 content_item_lc1",
      "23514 content_item_lc1",
    ],
    [
      "clear the Working Copy of a Published-with-Pending-Changes item (Discard-shaped)",
      (f) => [
        `UPDATE content_item SET ${W_CLEARED}, ${BUMP} WHERE id = ${f.pending.id}`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "clear first_published_at on a live item",
      (f) => [
        `UPDATE content_item SET first_published_at = NULL, ${BUMP} WHERE id = ${f.published.id}`,
      ],
      // 0006: the write-once guard answers before LC-2, for every role.
      "23514 content_item_first_published_at_write_once",
      "23514 content_item_first_published_at_write_once",
      "23514 content_item_first_published_at_write_once",
    ],
    [
      "set first_published_at on a Draft",
      (f) => [
        `UPDATE content_item SET first_published_at = now(), ${BUMP} WHERE id = ${f.draft}`,
      ],
      // Setting it from NULL stays allowed (a first Publish); since 0006
      // only the application keeps the API from doing it alone.
      "ok",
      "ok",
      "ok",
    ],
    [
      "add a Working Copy to a Published item",
      (f) => [
        `UPDATE content_item SET ${W_ASSIGNED}, ${BUMP} WHERE id = ${f.published.id}`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "clear first_published_at on an Unpublished item",
      (f) => [
        `UPDATE content_item SET first_published_at = NULL, ${BUMP} WHERE id = ${f.unpublished.id}`,
      ],
      // Tightened by 0006: refused for every role.
      "23514 content_item_first_published_at_write_once",
      "23514 content_item_first_published_at_write_once",
      "23514 content_item_first_published_at_write_once",
    ],
    [
      "DELETE a live item",
      (f) => [`DELETE FROM content_item WHERE id = ${f.pending.id}`],
      // Since 0016 (story 12.1): refused for every role.
      "23001 content_item_delete_guard",
      "23001 content_item_delete_guard",
      "23001 content_item_delete_guard",
    ],
    [
      "DELETE a live item under replica mode",
      (f) => [REPLICA, `DELETE FROM content_item WHERE id = ${f.pending.id}`],
      "42501",
      "42501",
      "23001 content_item_delete_guard",
    ],
    [
      "DELETE the Profile",
      () => ["DELETE FROM content_item WHERE type = 'profile'"],
      "23001 content_item_delete_guard",
      "23001 content_item_delete_guard",
      "23001 content_item_delete_guard",
    ],
    [
      "DELETE a Draft",
      (f) => [`DELETE FROM content_item WHERE id = ${f.draft}`],
      "ok",
      "ok",
      "ok",
    ],
    [
      "DELETE an item a working reference targets",
      (f) => [
        `INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES (${f.published.id}, 'working', ${f.draft})`,
        `DELETE FROM content_item WHERE id = ${f.draft}`,
      ],
      "RESTRICT content_reference_target_item_id_fkey",
      "RESTRICT content_reference_target_item_id_fkey",
      "RESTRICT content_reference_target_item_id_fkey",
    ],
    [
      "DELETE an item a live reference targets",
      (f) => [`DELETE FROM content_item WHERE id = ${f.unpublished.id}`],
      "RESTRICT content_reference_target_item_id_fkey",
      "RESTRICT content_reference_target_item_id_fkey",
      "RESTRICT content_reference_target_item_id_fkey",
    ],
    // content_reference: since 0012 (story 14.3) portfolio_api holds INSERT and
    // DELETE, never UPDATE; the constraints hold for every role.
    [
      "INSERT a candidate-slot reference",
      (f) => [
        `INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES (${f.draft}, 'candidate', ${f.pending.id})`,
      ],
      "23514 content_reference_slot_check",
      "23514 content_reference_slot_check",
      "23514 content_reference_slot_check",
    ],
    [
      "INSERT a self-reference",
      (f) => [
        `INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES (${f.draft}, 'working', ${f.draft})`,
      ],
      "23514 content_reference_no_self",
      "23514 content_reference_no_self",
      "23514 content_reference_no_self",
    ],
    [
      "INSERT a duplicate reference",
      (f) => [
        `INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES (${f.draft}, 'working', ${f.published.id})`,
      ],
      "23505 content_reference_pkey",
      "23505 content_reference_pkey",
      "23505 content_reference_pkey",
    ],
    [
      "INSERT a live-slot reference",
      (f) => [
        `INSERT INTO content_reference (source_item_id, slot, target_item_id) VALUES (${f.draft}, 'live', ${f.published.id})`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    [
      "move a reference from working to live",
      (f) => [
        `UPDATE content_reference SET slot = 'live' WHERE source_item_id = ${f.draft}`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "DELETE a live-slot reference",
      (f) => [
        `DELETE FROM content_reference WHERE source_item_id = ${f.pending.id}`,
      ],
      "ok",
      "ok",
      "ok",
    ],
    // slug_registry
    [
      "INSERT a duplicate (type, slug)",
      (f) => [
        `INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', 'cb-published', ${f.draft})`,
      ],
      // Since 0006 portfolio_api holds INSERT on slug rows.
      "23505 slug_registry_pkey",
      "23505 slug_registry_pkey",
      "23505 slug_registry_pkey",
    ],
    [
      "INSERT a slug over a tombstone",
      (f) => [
        `INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', 'cb-tombstone', ${f.draft})`,
      ],
      // Since 0006 portfolio_api holds INSERT on slug rows.
      "23505 slug_registry_pkey",
      "23505 slug_registry_pkey",
      "23505 slug_registry_pkey",
    ],
    [
      "re-point a slug row to another item",
      (f) => [
        `UPDATE slug_registry SET item_id = ${f.draft} WHERE slug = 'cb-published'`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "reclaim a tombstone",
      (f) => [
        `UPDATE slug_registry SET item_id = ${f.draft} WHERE slug = 'cb-tombstone'`,
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "DELETE a slug row",
      () => ["DELETE FROM slug_registry WHERE slug = 'cb-tombstone'"],
      "42501",
      "ok",
      "ok",
    ],
    [
      "rename a slug",
      () => [
        "UPDATE slug_registry SET slug = 'cb-renamed' WHERE slug = 'cb-published'",
      ],
      "42501",
      "ok",
      "ok",
    ],
    [
      "TRUNCATE slug_registry",
      () => ["TRUNCATE slug_registry"],
      "42501",
      "ok",
      "ok",
    ],
  ];

  it.each(MATRIX)("%s", async (_name, statements, ...expected) => {
    const actual: Outcome[] = [];
    for (const [, config] of ROLES) {
      actual.push(await attempt(config(), statements(f)));
    }
    expect(actual).toEqual(
      expected.map((outcome) => outcome.replace("RESTRICT", restrictCode)),
    );
  });

  it("left every fixture as it was", async () => {
    expect(await item(f.published.id)).toMatchObject({
      content_state: "published",
      edit_version: "2",
    });
    expect(await item(f.pending.id)).toMatchObject({
      content_state: "published_with_pending_changes",
      edit_version: "3",
    });
    expect(await item(f.unpublished.id)).toMatchObject({
      content_state: "unpublished",
      edit_version: "4",
    });
  });
});
