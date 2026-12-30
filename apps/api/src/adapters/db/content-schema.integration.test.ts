// Schema invariants of migrations 0002 (story 5.2; AD-3, AD-4, AD-5;
// LC-1..LC-3, R9), 0003 (story 5.3) and 0005 (story 5.7), on real
// PostgreSQL. The API role's privileges (column-level INSERT on content_item,
// column-level UPDATE on the Working Copy, discarded_at and edit_version, and
// since 0006 (story 9.5) on the live pointer, first_published_at and
// live_content_version; nothing on its sequence; SELECT only, at table level,
// on the 0004 tables, whose 0006 column grants
// publish-schema.integration.test.ts covers), the site_state
// singleton, the STORED Content State that no one can write, the Working Copy
// and lifecycle checks, the Discard marker's check, the subtype link, and the
// trigger that lets every UPDATE raise edit_version by exactly 1, for every
// role. The four Content States, LC-1 and LC-2 with real published revisions,
// the live pointer and the other 0004 invariants are tested in
// lifecycle-schema.integration.test.ts.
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
  await db?.drop();
  if (dir) await removeDir(dir);
});

const W_COLUMNS =
  "working_body, working_governance, working_schema_version, working_saved_at";
const W_VALUES = `'{}'::jsonb, '{}'::jsonb, 1, now()`;
/** The bump every UPDATE of content_item must carry (0003). */
const BUMP = "edit_version = edit_version + 1";
const STEP_MESSAGE = "edit_version must increase by exactly 1";

function asApi(sql: string, values?: unknown[]) {
  return query(db.as(API_ROLE), sql, values);
}

/**
 * The table owner, for writes the API role may not make: each call here is one
 * statement that PostgreSQL refuses, so nothing is committed.
 */
function asMigrator(sql: string, values?: unknown[]) {
  return query(db.as(MIGRATOR_ROLE), sql, values);
}

async function insertDraft(): Promise<string> {
  const { rows } = await asApi(
    `INSERT INTO content_item (type, ${W_COLUMNS}) VALUES ('project', ${W_VALUES}) RETURNING id`,
  );
  return rows[0].id as string;
}

describe("portfolio_api privileges", () => {
  const PRIVILEGES = [
    "SELECT",
    "INSERT",
    "UPDATE",
    "DELETE",
    "TRUNCATE",
    "REFERENCES",
    "TRIGGER",
  ];
  const EXPECTED: Record<string, string[]> = {
    site_state: ["SELECT"],
    // DELETE since 0016 (story 12.1), for a guarded row only.
    content_item: ["SELECT", "DELETE"],
    project: ["SELECT", "INSERT"],
    published_revision: ["SELECT"],
    slug_registry: ["SELECT"],
    content_reference: ["SELECT", "DELETE"],
    media_asset: ["SELECT", "DELETE"],
    media_reference: ["SELECT", "DELETE"],
    // Story 20.3.
    cv_document: ["SELECT", "DELETE"],
    cv_reference: ["SELECT", "DELETE"],
    item_removal: ["SELECT", "DELETE"],
  };

  it.each(Object.entries(EXPECTED))("%s: exactly %j", async (table, held) => {
    const { rows } = await query<{ privilege: string; has: boolean }>(
      db.admin(),
      `SELECT p AS privilege, has_table_privilege($1, $2, p) AS has
         FROM unnest($3::text[]) AS p`,
      [API_ROLE, `public.${table}`, PRIVILEGES],
    );
    expect(rows.filter((row) => row.has).map((row) => row.privilege)).toEqual(
      held,
    );
  });

  it("content_item: INSERT on the type and Working Copy columns, UPDATE on the Working Copy, discarded_at, edit_version, (0006) the Publish columns and (0016) unpublished_at only", async () => {
    const { rows } = await query<{
      column: string;
      insert: boolean;
      update: boolean;
    }>(
      db.admin(),
      `SELECT attname AS column,
              has_column_privilege($1, attrelid, attname, 'INSERT') AS insert,
              has_column_privilege($1, attrelid, attname, 'UPDATE') AS update
         FROM pg_attribute
        WHERE attrelid = 'public.content_item'::regclass
          AND attnum > 0 AND NOT attisdropped
        ORDER BY attname`,
      [API_ROLE],
    );
    expect(rows.filter((row) => row.insert).map((row) => row.column)).toEqual([
      "type",
      "working_body",
      "working_governance",
      "working_saved_at",
      "working_schema_version",
    ]);
    expect(rows.filter((row) => row.update).map((row) => row.column)).toEqual([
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
    expect(rows.length).toBeGreaterThan(5);
  });

  it("content_item_id_seq: no privilege", async () => {
    const { rows } = await query<{ privilege: string; has: boolean }>(
      db.admin(),
      `SELECT p AS privilege, has_sequence_privilege($1, 'public.content_item_id_seq', p) AS has
         FROM unnest(ARRAY['USAGE', 'SELECT', 'UPDATE']) AS p`,
      [API_ROLE],
    );
    expect(rows.filter((row) => row.has)).toEqual([]);
  });

  it("an app-shaped insert works; every other content_item column is refused", async () => {
    const id = await insertDraft();
    expect(id).toMatch(/^[1-9][0-9]*$/);
    const refused = [
      `INSERT INTO content_item (type, first_published_at, ${W_COLUMNS}) VALUES ('project', now(), ${W_VALUES})`,
      `INSERT INTO content_item (type, edit_version, ${W_COLUMNS}) VALUES ('project', 5, ${W_VALUES})`,
      `INSERT INTO content_item (type, live_revision_id, ${W_COLUMNS}) VALUES ('project', NULL, ${W_VALUES})`,
      `INSERT INTO content_item (id, type, ${W_COLUMNS}) OVERRIDING SYSTEM VALUE VALUES (9223372036854775807, 'project', ${W_VALUES})`,
      `INSERT INTO content_item (type, live_content_version, ${W_COLUMNS}) VALUES ('project', 1, ${W_VALUES})`,
      // Each UPDATE carries the bump, so the missing privilege, not the
      // 0003 trigger, is what refuses it. first_published_at, live_revision_id
      // and live_content_version are updatable since 0006 (story 9.5).
      `UPDATE content_item SET type = 'project', ${BUMP} WHERE id = ${id}`,
      "SELECT nextval('content_item_id_seq')",
    ];
    for (const sql of refused) {
      await expect(asApi(sql), sql).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("cannot change site_state or re-point a subtype row; may delete a Draft", async () => {
    const id = await insertDraft();
    await asApi("INSERT INTO project (item_id) VALUES ($1)", [id]);
    for (const sql of [
      "UPDATE site_state SET db_epoch = gen_random_uuid()",
      "INSERT INTO site_state (singleton) VALUES (true)",
      "DELETE FROM site_state",
      `UPDATE project SET item_id = item_id WHERE item_id = ${id}`,
      `DELETE FROM project WHERE item_id = ${id}`,
    ]) {
      await expect(asApi(sql), sql).rejects.toMatchObject({ code: "42501" });
    }
    await expect(
      asApi(`DELETE FROM content_item WHERE id = ${id}`),
    ).resolves.toMatchObject({ rowCount: 1 });
  });
});

describe("site_state", () => {
  it("holds exactly one row with an epoch", async () => {
    const { rows } = await query(
      db.admin(),
      "SELECT singleton, db_epoch FROM site_state",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].singleton).toBe(true);
    expect(rows[0].db_epoch).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it("refuses a second row, even for the migrator", async () => {
    const migrator = db.as(MIGRATOR_ROLE);
    await expect(
      query(migrator, "INSERT INTO site_state DEFAULT VALUES"),
    ).rejects.toMatchObject({ code: "23505" });
    await expect(
      query(migrator, "INSERT INTO site_state (singleton) VALUES (false)"),
    ).rejects.toMatchObject({ code: "23514" });
  });
});

describe("content_item", () => {
  it("content_state is a STORED generated NOT NULL column", async () => {
    const { rows } = await query(
      db.admin(),
      `SELECT attgenerated AS generated, attnotnull AS "notNull"
         FROM pg_attribute
        WHERE attrelid = 'public.content_item'::regclass
          AND attname = 'content_state' AND NOT attisdropped`,
    );
    // On PostgreSQL 18 an omitted STORED would make it virtual ('v').
    expect(rows).toEqual([{ generated: "s", notNull: true }]);
  });

  it("a new item with a Working Copy is a Draft at edit_version 1", async () => {
    const id = await insertDraft();
    const { rows } = await asApi(
      "SELECT content_state, edit_version FROM content_item WHERE id = $1",
      [id],
    );
    expect(rows).toEqual([{ content_state: "draft", edit_version: "1" }]);
  });

  it("refuses any write of content_state, even by the table owner (LC-3)", async () => {
    const id = await insertDraft();
    const insert = `INSERT INTO content_item (type, ${W_COLUMNS}, content_state) VALUES ('project', ${W_VALUES}, 'draft')`;
    // PostgreSQL rejects the generated column before checking privileges.
    await expect(asApi(insert)).rejects.toMatchObject({ code: "428C9" });
    await expect(asMigrator(insert)).rejects.toMatchObject({ code: "428C9" });
    await expect(
      asMigrator(
        "UPDATE content_item SET content_state = 'published' WHERE id = $1",
        [id],
      ),
    ).rejects.toMatchObject({ code: "428C9" });
  });

  it.each([
    ["no Working Copy (LC-1)", "type", "'project'"],
    [
      "a partial Working Copy",
      "type, working_body, working_governance",
      `'project', '{}', '{}'`,
    ],
    [
      "a JSON null body",
      `type, ${W_COLUMNS}`,
      `'project', 'null'::jsonb, '{}', 1, now()`,
    ],
    [
      "a JSON array body",
      `type, ${W_COLUMNS}`,
      `'project', '[]'::jsonb, '{}', 1, now()`,
    ],
    [
      "a JSON string governance",
      `type, ${W_COLUMNS}`,
      `'project', '{}', '"x"'::jsonb, 1, now()`,
    ],
    [
      "schema version 0",
      `type, ${W_COLUMNS}`,
      `'project', '{}', '{}', 0, now()`,
    ],
    [
      "edit_version 0",
      `type, edit_version, ${W_COLUMNS}`,
      `'project', 0, ${W_VALUES}`,
    ],
    ["an unknown type", `type, ${W_COLUMNS}`, `'case_study', ${W_VALUES}`],
  ])("refuses an insert with %s", async (_name, columns, values) => {
    // Columns the API may not write are tried as the owner, so the check,
    // not the missing privilege, is what refuses them.
    const apiMayWrite = !/edit_version/.test(columns);
    const run = apiMayWrite ? asApi : asMigrator;
    await expect(
      run(`INSERT INTO content_item (${columns}) VALUES (${values})`),
    ).rejects.toMatchObject({ code: "23514" });
  });

  // Each UPDATE carries the 0003 bump, so the named check, not the trigger,
  // is what refuses it.
  it.each([
    [
      "clears the Working Copy (LC-1)",
      "working_body = NULL, working_governance = NULL, working_schema_version = NULL, working_saved_at = NULL",
      "content_item_lc1",
    ],
    [
      "clears part of the Working Copy",
      "working_saved_at = NULL",
      "content_item_working_copy_whole",
    ],
    [
      "stores a JSON null body",
      "working_body = 'null'::jsonb",
      "content_item_working_body_check",
    ],
  ])(
    "refuses an update that %s, even by the table owner",
    async (_name, assignments, constraint) => {
      const id = await insertDraft();
      await expect(
        asMigrator(
          `UPDATE content_item SET ${assignments}, ${BUMP} WHERE id = $1`,
          [id],
        ),
      ).rejects.toMatchObject({ code: "23514", constraint });
    },
  );
});

describe("edit_version step (0003)", () => {
  async function version(id: string): Promise<string> {
    const { rows } = await query(
      db.admin(),
      "SELECT edit_version FROM content_item WHERE id = $1",
      [id],
    );
    return rows[0].edit_version as string;
  }

  it("is a BEFORE UPDATE row trigger, enabled, whose function PUBLIC and portfolio_api cannot execute", async () => {
    const { rows } = await query(
      db.admin(),
      `SELECT t.tgenabled AS enabled,
              (t.tgtype & 1) = 1 AS "forEachRow",
              (t.tgtype & 2) = 2 AS before,
              (t.tgtype & 16) = 16 AS "onUpdate",
              (t.tgtype & (4 | 8 | 32)) = 0 AS "updateOnly",
              p.proname AS function,
              p.prosecdef AS "securityDefiner",
              has_function_privilege($1, p.oid, 'EXECUTE') AS "apiExecute",
              has_function_privilege('public', p.oid, 'EXECUTE') AS "publicExecute"
         FROM pg_trigger t JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE t.tgrelid = 'public.content_item'::regclass AND NOT t.tgisinternal
          AND (t.tgtype & 16) = 16
        ORDER BY t.tgname`,
      [API_ROLE],
    );
    expect(rows).toEqual([
      {
        enabled: "O",
        forEachRow: true,
        before: true,
        onUpdate: true,
        updateOnly: true,
        function: "content_item_edit_version_step",
        securityDefiner: false,
        apiExecute: false,
        publicExecute: false,
      },
      // 0006 (story 9.5): fires after the step, by name order, and writes
      // nothing; publish-schema.integration.test.ts covers it.
      {
        enabled: "A",
        forEachRow: true,
        before: true,
        onUpdate: true,
        updateOnly: true,
        function: "content_item_first_published_at_write_once",
        securityDefiner: false,
        apiExecute: false,
        publicExecute: false,
      },
    ]);
    await expect(
      asApi("SELECT content_item_edit_version_step()"),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("portfolio_api: +1 succeeds, with or without Working Copy changes", async () => {
    const id = await insertDraft();
    const { rows } = await asApi(
      `UPDATE content_item SET working_body = '{"title":{"en":"x"}}', working_saved_at = now(), ${BUMP}
        WHERE id = $1 RETURNING edit_version`,
      [id],
    );
    expect(rows).toEqual([{ edit_version: "2" }]);
    await asApi(`UPDATE content_item SET ${BUMP} WHERE id = $1`, [id]);
    await asApi("UPDATE content_item SET edit_version = 4 WHERE id = $1", [id]);
    expect(await version(id)).toBe("4");
  });

  it.each([
    ["rewinds it", "edit_version = 1"],
    ["rewinds it by one", "edit_version = edit_version - 1"],
    ["keeps it (+0)", "edit_version = edit_version"],
    ["skips one (+2)", "edit_version = edit_version + 2"],
    ["sets it far ahead", "edit_version = 9223372036854775807"],
    ["sets it to NULL", "edit_version = NULL"],
    ["leaves it out (Working Copy only)", "working_saved_at = now()"],
    [
      "leaves it out (whole Working Copy)",
      `working_body = '{}', working_governance = '{}', working_schema_version = 1, working_saved_at = now()`,
    ],
  ])(
    "refuses, as portfolio_api, an UPDATE that %s (23514), writing nothing",
    async (_name, assignments) => {
      const id = await insertDraft();
      await asApi(`UPDATE content_item SET ${BUMP} WHERE id = $1`, [id]);
      await expect(
        asApi(`UPDATE content_item SET ${assignments} WHERE id = $1`, [id]),
      ).rejects.toMatchObject({ code: "23514", message: STEP_MESSAGE });
      expect(await version(id)).toBe("2");
    },
  );

  it("refuses the same rewind as the table owner and as a superuser", async () => {
    const id = await insertDraft();
    await asApi(`UPDATE content_item SET ${BUMP} WHERE id = $1`, [id]);
    for (const config of [db.as(MIGRATOR_ROLE), db.admin()]) {
      await expect(
        query(
          config,
          "UPDATE content_item SET edit_version = 1 WHERE id = $1",
          [id],
        ),
      ).rejects.toMatchObject({ code: "23514", message: STEP_MESSAGE });
      await expect(
        query(
          config,
          "UPDATE content_item SET working_saved_at = now() WHERE id = $1",
          [id],
        ),
      ).rejects.toMatchObject({ code: "23514", message: STEP_MESSAGE });
    }
    expect(await version(id)).toBe("2");
  });

  it("checks each row of a multi-row UPDATE against its own old value", async () => {
    const first = await insertDraft();
    const second = await insertDraft();
    await asApi(`UPDATE content_item SET ${BUMP} WHERE id = $1`, [second]);
    // One statement setting both to 2: right for the first, +0 for the second.
    await expect(
      asApi("UPDATE content_item SET edit_version = 2 WHERE id = ANY($1)", [
        [first, second],
      ]),
    ).rejects.toMatchObject({ code: "23514", message: STEP_MESSAGE });
    expect([await version(first), await version(second)]).toEqual(["1", "2"]);
    await asApi(`UPDATE content_item SET ${BUMP} WHERE id = ANY($1)`, [
      [first, second],
    ]);
    expect([await version(first), await version(second)]).toEqual(["2", "3"]);
  });
});

describe("Discard marker (0005)", () => {
  const MARKER_CHECK = "content_item_discarded_without_working_copy";
  const ROLES = [
    ["portfolio_api", () => db.as(API_ROLE)],
    ["the table owner", () => db.as(MIGRATOR_ROLE)],
    ["a superuser", () => db.admin()],
  ] as const;

  async function marker(id: string) {
    const { rows } = await query<{
      discarded_at: Date | null;
      edit_version: string;
    }>(
      db.admin(),
      "SELECT discarded_at, edit_version FROM content_item WHERE id = $1",
      [id],
    );
    return rows[0];
  }

  it.each(ROLES)(
    "refuses, as %s, a marker beside a Working Copy (23514), writing nothing",
    async (_name, connection) => {
      // A Draft holds a Working Copy.
      const draft = await insertDraft();
      await expect(
        query(
          connection(),
          `UPDATE content_item SET discarded_at = now(), ${BUMP} WHERE id = $1`,
          [draft],
        ),
      ).rejects.toMatchObject({ code: "23514", constraint: MARKER_CHECK });
      expect(await marker(draft)).toEqual({
        discarded_at: null,
        edit_version: "1",
      });

      // A Published item with a marker (no Working Copy, so allowed): adding
      // a Working Copy without clearing the marker is refused.
      const { id } = await seedProject(db.as(MIGRATOR_ROLE), "published");
      await asApi(
        `UPDATE content_item SET discarded_at = now(), ${BUMP} WHERE id = $1`,
        [id],
      );
      const before = await marker(id);
      expect(before.discarded_at).not.toBeNull();
      await expect(
        query(
          connection(),
          `UPDATE content_item
              SET working_body = '{}', working_governance = '{}',
                  working_schema_version = 1, working_saved_at = now(), ${BUMP}
            WHERE id = $1`,
          [id],
        ),
      ).rejects.toMatchObject({ code: "23514", constraint: MARKER_CHECK });
      expect(await marker(id)).toEqual(before);
    },
  );

  it("the edit_version step still refuses a marker write without the bump, for every role", async () => {
    const { id } = await seedProject(db.as(MIGRATOR_ROLE), "published");
    const before = await marker(id);
    for (const [name, connection] of ROLES) {
      for (const sql of [
        "UPDATE content_item SET discarded_at = now() WHERE id = $1",
        "UPDATE content_item SET discarded_at = NULL WHERE id = $1",
      ]) {
        await expect(
          query(connection(), sql, [id]),
          `${name}: ${sql}`,
        ).rejects.toMatchObject({ code: "23514", message: STEP_MESSAGE });
      }
    }
    expect(await marker(id)).toEqual(before);
    // Control: the same write with the bump succeeds as portfolio_api.
    await asApi(
      `UPDATE content_item SET discarded_at = now(), ${BUMP} WHERE id = $1`,
      [id],
    );
    expect(await marker(id)).toMatchObject({
      edit_version: String(Number(before.edit_version) + 1),
    });
  });
});

describe("project", () => {
  it("refuses a row for an unknown item", async () => {
    await expect(
      asApi("INSERT INTO project (item_id) VALUES (9223372036854775807)"),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("refuses a row typed as another content type", async () => {
    const id = await insertDraft();
    await expect(
      asApi(
        "INSERT INTO project (item_id, item_type) VALUES ($1, 'case_study')",
        [id],
      ),
    ).rejects.toMatchObject({ code: "23514" });
  });

  it("refuses a second row for the same item", async () => {
    const id = await insertDraft();
    await asApi("INSERT INTO project (item_id) VALUES ($1)", [id]);
    await expect(
      asApi("INSERT INTO project (item_id) VALUES ($1)", [id]),
    ).rejects.toMatchObject({ code: "23505" });
  });
});
