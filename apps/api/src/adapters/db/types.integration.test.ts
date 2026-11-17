// DB types derive from the live schema (story 1.7, AD-3). kysely-codegen
// regenerates them from a freshly migrated database with `--verify`, so any
// difference from the committed files fails, on PostgreSQL 18 and 17 in CI.
// `pnpm --filter @portfolio/api db:types` (DB_TYPES_WRITE=1) rewrites them.
//
// Decision 3: kysely-codegen 0.20.0 types a STORED generated column as
// `Generated<T>`, which lets an insert write it. The fixture's override
// `GeneratedAlways<T>` fixes that; a test proves each override names a live
// STORED column and is still needed. Every STORED column of the product schema
// must have an entry in PRODUCT_OVERRIDES, or a test fails naming it.
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";
import type { DB as FixtureDB } from "#api/adapters/db/fixtures/fixture-database.js";
import { migrate, MIGRATOR_ROLE } from "./migrator.js";
import {
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "./test-harness.js";

const CODEGEN = path.join(
  path.dirname(createRequire(import.meta.url).resolve("kysely-codegen")),
  "cli",
  "bin.js",
);
const HERE = fileURLToPath(new URL(".", import.meta.url));
const WRITE = process.env.DB_TYPES_WRITE === "1";

/**
 * Hand-written column types, only where kysely-codegen 0.20.0 gets a live
 * column wrong. Keys are `table.column`; each must be a STORED generated column.
 */
const FIXTURE_OVERRIDES: Record<string, string> = {
  "fixture_generated.total_cents": "GeneratedAlways<number>",
};

/** The same for the product schema. */
const PRODUCT_OVERRIDES: Record<string, string> = {
  "content_item.content_state": "GeneratedAlways<string>",
};

function overrideArgs(overrides: Record<string, string>): string[] {
  if (Object.keys(overrides).length === 0) return [];
  return [
    "--overrides",
    JSON.stringify({ columns: overrides }),
    "--custom-imports",
    JSON.stringify({ GeneratedAlways: "kysely" }),
  ];
}

interface TypesTarget {
  outFile: string;
  fixtures: string[];
  args: string[];
}

const PRODUCT: TypesTarget = {
  outFile: "database.ts",
  fixtures: [],
  // The ledger is the migrator's; the API never reads it.
  args: [
    "--exclude-pattern",
    "portfolio_migrations.*",
    ...overrideArgs(PRODUCT_OVERRIDES),
  ],
};

const FIXTURE: TypesTarget = {
  outFile: "fixtures/fixture-database.ts",
  fixtures: ["generated-column"],
  args: [
    "--include-pattern",
    "public.fixture_*",
    ...overrideArgs(FIXTURE_OVERRIDES),
  ],
};

const databases: TestDatabase[] = [];
const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.drop()));
  await Promise.all(dirs.splice(0).map(removeDir));
});

async function migratedDatabase(target: TypesTarget): Promise<TestDatabase> {
  const db = await createTestDatabase();
  databases.push(db);
  const dir = await migrationsWith(...target.fixtures);
  dirs.push(dir);
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  return db;
}

function codegen(
  db: TestDatabase,
  args: string[],
): Promise<{ code: number | null; output: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        CODEGEN,
        "--dialect",
        "postgres",
        "--url",
        db.url(MIGRATOR_ROLE),
        ...args,
      ],
      { cwd: HERE, stdio: ["ignore", "pipe", "pipe"] },
    );
    let output = "";
    child.stdout.on("data", (chunk) => (output += chunk));
    child.stderr.on("data", (chunk) => (output += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, output }));
  });
}

describe.each([
  ["product", PRODUCT],
  ["fixture", FIXTURE],
])("%s DB types", (_name, target) => {
  it(`${target.outFile} matches the live schema`, async () => {
    const db = await migratedDatabase(target);
    const outFile = path.join(HERE, target.outFile);
    const result = await codegen(db, [
      "--out-file",
      outFile,
      ...target.args,
      ...(WRITE ? [] : ["--verify"]),
    ]);
    expect(
      result.code,
      `kysely-codegen ${WRITE ? "write" : "--verify"} failed; run \`pnpm --filter @portfolio/api db:types\` and review the diff:\n${result.output}`,
    ).toBe(0);
  });
});

describe("STORED generated column (Decision 3)", () => {
  it("every STORED column of the product schema has a PRODUCT_OVERRIDES entry", async () => {
    const db = await migratedDatabase(PRODUCT);
    const { rows } = await query<{ key: string }>(
      db.admin(),
      `SELECT c.relname || '.' || a.attname AS key
         FROM pg_attribute a
         JOIN pg_class c ON c.oid = a.attrelid
         JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND a.attgenerated = 's' AND NOT a.attisdropped
        ORDER BY 1`,
    );
    const missing = rows
      .map((row) => row.key)
      .filter((key) => !(key in PRODUCT_OVERRIDES));
    expect(
      missing,
      `STORED columns without a GeneratedAlways<T> entry in PRODUCT_OVERRIDES: ${missing.join(", ")}`,
    ).toEqual([]);
  });

  it.each([
    ["fixture", FIXTURE, FIXTURE_OVERRIDES],
    ["product", PRODUCT, PRODUCT_OVERRIDES],
  ] as const)(
    "every %s override names a live STORED generated NOT NULL column",
    async (_name, target, overrides) => {
      const db = await migratedDatabase(target);
      for (const key of Object.keys(overrides)) {
        const [table, column] = key.split(".");
        const { rows } = await query<{ generated: string; notNull: boolean }>(
          db.admin(),
          `SELECT attgenerated AS generated, attnotnull AS "notNull"
           FROM pg_attribute
          WHERE attrelid = to_regclass($1) AND attname = $2 AND NOT attisdropped`,
          [`public.${table}`, column],
        );
        // The override type has no `| null`, so the column must be NOT NULL.
        expect(rows, key).toEqual([{ generated: "s", notNull: true }]);
      }
    },
  );

  it("the overrides are still needed: kysely-codegen alone types the column as writable", async () => {
    const db = await migratedDatabase(FIXTURE);
    const result = await codegen(db, [
      "--print",
      "--include-pattern",
      "public.fixture_*",
    ]);
    expect(result.code, result.output).toBe(0);
    // If this fails, kysely-codegen now types STORED columns itself: drop the
    // override and this test, and record it.
    expect(result.output).toContain("total_cents: Generated<number>;");
  });

  it("an insert or update of the column fails to compile, and PostgreSQL rejects it too", async () => {
    const db = await migratedDatabase(FIXTURE);
    const kysely = new Kysely<FixtureDB>({
      dialect: new PostgresDialect({ pool: new pg.Pool(db.as(API_ROLE)) }),
    });
    try {
      const row = await kysely
        .insertInto("fixture_generated")
        .values({ price_cents: 250, quantity: 3 })
        .returning(["id", "total_cents"])
        .executeTakeFirstOrThrow();
      expect(row.total_cents).toBe(750);

      await expect(
        kysely
          .insertInto("fixture_generated")
          .values({
            price_cents: 1,
            quantity: 1,
            // @ts-expect-error -- a STORED generated column is never written (Decision 3).
            total_cents: 1,
          })
          .execute(),
      ).rejects.toMatchObject({ code: "428C9" });

      await expect(
        kysely
          .updateTable("fixture_generated")
          // @ts-expect-error -- a STORED generated column is never written (Decision 3).
          .set({ total_cents: 1 })
          .where("id", "=", row.id)
          .execute(),
      ).rejects.toMatchObject({ code: "428C9" });
    } finally {
      await kysely.destroy();
    }
  });
});
