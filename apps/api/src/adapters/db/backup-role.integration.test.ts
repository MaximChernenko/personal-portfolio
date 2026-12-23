// What the backup job's role can do (story 11.7; AD-21, AD-22, migration
// 0014), on real PostgreSQL: it reads every table and sequence of the
// database, those of later migrations included, and writes none.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate, MIGRATOR_ROLE } from "./migrator.js";
import {
  BACKUP_ROLE,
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
  // The fixture migration stands for any later one: a table with a sequence.
  dir = await migrationsWith("app-table");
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

/** Every relation of these kinds outside PostgreSQL's own schemas. */
async function relations(kinds: string): Promise<string[]> {
  const { rows } = await query<{ name: string }>(
    db.admin(),
    `SELECT format('%I.%I', n.nspname, c.relname) AS name
       FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relkind = ANY(string_to_array($1, NULL)::"char"[])
        AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
      ORDER BY 1`,
    [kinds],
  );
  return rows.map((row) => row.name);
}

describe("portfolio_backup", () => {
  it("reads every table, a later migration's and the ledger included", async () => {
    const tables = await relations("rpvmf");
    expect(tables).toEqual(
      expect.arrayContaining([
        "portfolio_migrations.applied",
        "public.content_item",
        "public.fixture_item",
        "public.session",
        "public.site_state",
      ]),
    );
    for (const table of tables) {
      await expect(
        query(db.as(BACKUP_ROLE), `SELECT * FROM ${table} LIMIT 1`),
        table,
      ).resolves.toBeDefined();
    }
  });

  it("reads every sequence and advances none", async () => {
    const sequences = await relations("S");
    expect(sequences.length).toBeGreaterThan(1);
    for (const sequence of sequences) {
      await expect(
        query(db.as(BACKUP_ROLE), `SELECT last_value FROM ${sequence}`),
        sequence,
      ).resolves.toBeDefined();
      await expect(
        query(db.as(BACKUP_ROLE), "SELECT nextval($1)", [sequence]),
        sequence,
      ).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("holds no write privilege on any table, column, schema or the database", async () => {
    const { rows } = await query(
      db.admin(),
      `WITH relation AS (
         SELECT c.oid, format('%I.%I', n.nspname, c.relname) AS name
           FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
            AND n.nspname !~ '^pg_' AND n.nspname <> 'information_schema'
       )
       SELECT name, privilege FROM relation,
         unnest('{INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN}'::text[]) AS privilege
        WHERE has_table_privilege($1, oid, privilege)
       UNION ALL
       SELECT name, privilege FROM relation,
         unnest('{INSERT,UPDATE,REFERENCES}'::text[]) AS privilege
        WHERE has_any_column_privilege($1, oid, privilege)
       UNION ALL
       SELECT nspname, 'CREATE' FROM pg_namespace
        WHERE has_schema_privilege($1, oid, 'CREATE')
       UNION ALL
       SELECT 'database', privilege FROM unnest('{CREATE,TEMP}'::text[]) AS privilege
        WHERE has_database_privilege($1, current_database(), privilege)
       UNION ALL
       -- A function that runs with its owner's rights would be a way around.
       SELECT p.proname, 'EXECUTE' FROM pg_proc p
         JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE p.prosecdef AND n.nspname !~ '^pg_'
          AND has_function_privilege($1, p.oid, 'EXECUTE')`,
      [BACKUP_ROLE],
    );
    expect(rows).toEqual([]);
  });

  it.each([
    "UPDATE site_state SET content_version = content_version + 1",
    `DELETE FROM "session"`,
    "INSERT INTO portfolio_migrations.applied (name, checksum) VALUES ('x', 'x')",
    "CREATE TABLE backup_made_this (id int)",
  ])("%s is refused", async (statement) => {
    await expect(query(db.as(BACKUP_ROLE), statement)).rejects.toMatchObject({
      code: "42501",
    });
  });
});
