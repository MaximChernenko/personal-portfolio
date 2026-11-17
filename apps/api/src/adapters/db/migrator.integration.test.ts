// Migration runner on real PostgreSQL (story 1.7): one test per row of the
// plan's I/O matrix, every failure path checked for a released lock and closed
// connection, plus the CLI as a separate process.
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { afterEach, describe, expect, it } from "vitest";
import {
  checksumOf,
  migrate,
  MIGRATION_LOCK_NAME,
  MIGRATIONS_DIR,
  MigrationError,
  MIGRATOR_ROLE,
  type MigrateOptions,
} from "./migrator.js";
import {
  ADMIN_URL_VARIABLE,
  adminAddress,
  API_ROLE,
  assertRunnerReleased,
  createTestDatabase,
  dropTestDatabase,
  migrationsWith,
  query,
  removeDir,
  runnerSessions,
  setup,
  type TestDatabase,
} from "./test-harness.js";

const CLI = fileURLToPath(
  new URL("../../../dist/adapters/db/migrate.js", import.meta.url),
);

/** The product migrations, in name order; every fixture sorts after them. */
const PRODUCT_MIGRATIONS = (await readdir(MIGRATIONS_DIR))
  .filter((name) => name.endsWith(".sql"))
  .sort();

const databases: TestDatabase[] = [];
const dirs: string[] = [];

afterEach(async () => {
  await Promise.all(databases.splice(0).map((db) => db.drop()));
  await Promise.all(dirs.splice(0).map(removeDir));
});

async function freshDatabase(): Promise<TestDatabase> {
  const db = await createTestDatabase();
  databases.push(db);
  return db;
}

async function dirWith(...fixtures: string[]): Promise<string> {
  const dir = await migrationsWith(...fixtures);
  dirs.push(dir);
  return dir;
}

function run(
  db: TestDatabase,
  migrationsDir: string,
  options: Partial<MigrateOptions> = {},
) {
  return migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir,
    lockTimeout: "5s",
    statementTimeout: "30s",
    ...options,
  });
}

/** Awaits a run that must fail, and returns its MigrationError. */
async function failure(promise: Promise<unknown>): Promise<MigrationError> {
  const outcome = await promise.then(
    () => new Error("expected the run to fail"),
    (error: unknown) => error,
  );
  if (!(outcome instanceof MigrationError)) throw outcome;
  return outcome;
}

async function ledger(db: TestDatabase): Promise<string[]> {
  const { rows } = await query<{ name: string }>(
    db.admin(),
    "SELECT name FROM portfolio_migrations.applied ORDER BY name",
  );
  return rows.map((row) => row.name);
}

async function relationExists(db: TestDatabase, name: string) {
  const { rows } = await query<{ exists: boolean }>(
    db.admin(),
    "SELECT to_regclass($1) IS NOT NULL AS exists",
    [name],
  );
  return rows[0].exists;
}

async function indexValid(db: TestDatabase, name: string) {
  const { rows } = await query<{ valid: boolean }>(
    db.admin(),
    "SELECT indisvalid AS valid FROM pg_index WHERE indexrelid = to_regclass($1)",
    [name],
  );
  return rows[0]?.valid;
}

/** A session (as the admin) that stays open until `close`. */
async function openSession(db: TestDatabase) {
  const client = new pg.Client(db.admin());
  client.on("error", () => undefined);
  await client.connect();
  return { client, close: () => client.end() };
}

describe("fresh database", () => {
  it("applies and records the product migrations; a rerun is a no-op", async () => {
    expect(PRODUCT_MIGRATIONS[0]).toBe("0001_baseline.sql");
    const db = await freshDatabase();
    const lines: string[] = [];
    await expect(
      run(db, MIGRATIONS_DIR, { log: (line) => lines.push(line) }),
    ).resolves.toEqual({ applied: PRODUCT_MIGRATIONS });
    expect(lines).toEqual(
      PRODUCT_MIGRATIONS.flatMap((name) => [
        `applying ${name} (transactional)`,
        `applied ${name}`,
      ]),
    );

    const { rows } = await query<{ checksum: string }>(
      db.admin(),
      "SELECT checksum FROM portfolio_migrations.applied ORDER BY name",
    );
    const expected = [];
    for (const name of PRODUCT_MIGRATIONS) {
      const contents = await readFile(path.join(MIGRATIONS_DIR, name));
      expected.push({ checksum: checksumOf(contents) });
    }
    expect(rows).toEqual(expected);

    await expect(run(db, MIGRATIONS_DIR)).resolves.toEqual({ applied: [] });
    await assertRunnerReleased(db);
  });
});

describe("held lock", () => {
  it("fails with lock_timeout (55P03) within about the timeout, unrecorded", async () => {
    const db = await freshDatabase();
    await run(db, await dirWith("app-table"));
    const holder = await openSession(db);
    try {
      await holder.client.query("BEGIN");
      await holder.client.query(
        "LOCK TABLE fixture_item IN ACCESS EXCLUSIVE MODE",
      );
      const started = Date.now();
      const error = await failure(
        run(db, await dirWith("app-table", "lock-wait"), {
          lockTimeout: "500ms",
        }),
      );
      const elapsed = Date.now() - started;
      expect(error).toMatchObject({
        kind: "apply",
        file: "9002_alter_fixture_item.sql",
        transactional: true,
        state: "rolled-back",
        sqlState: "55P03",
      });
      expect(error.message).toContain("lock timeout");
      expect(elapsed).toBeLessThan(5_000);
    } finally {
      await holder.close();
    }
    expect(await ledger(db)).toEqual([
      ...PRODUCT_MIGRATIONS,
      "9001_fixture_item.sql",
    ]);
    await assertRunnerReleased(db);
  });
});

describe("long statement", () => {
  it("fails with statement_timeout (57014), unrecorded", async () => {
    const db = await freshDatabase();
    const started = Date.now();
    const error = await failure(
      run(db, await dirWith("statement-timeout"), {
        statementTimeout: "500ms",
      }),
    );
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(error).toMatchObject({
      kind: "apply",
      file: "9001_sleep_past_timeout.sql",
      sqlState: "57014",
    });
    expect(await ledger(db)).toEqual(PRODUCT_MIGRATIONS);
    await assertRunnerReleased(db);
  });

  it("still times out after an earlier file ran SET statement_timeout = 0", async () => {
    const db = await freshDatabase();
    const started = Date.now();
    const error = await failure(
      run(db, await dirWith("timeout-reset"), { statementTimeout: "500ms" }),
    );
    expect(Date.now() - started).toBeLessThan(5_000);
    expect(error).toMatchObject({
      kind: "apply",
      file: "9002_sleep_past_timeout.sql",
      sqlState: "57014",
    });
    expect(await ledger(db)).toEqual([
      ...PRODUCT_MIGRATIONS,
      "9001_disable_statement_timeout.sql",
    ]);
    await assertRunnerReleased(db);
  });
});

describe("SQL error mid-file", () => {
  it("rolls back the whole file and runs nothing after it", async () => {
    const db = await freshDatabase();
    const error = await failure(run(db, await dirWith("mid-file-error")));
    expect(error).toMatchObject({
      kind: "apply",
      file: "9001_second_statement_fails.sql",
      transactional: true,
      state: "rolled-back",
      sqlState: "42P01",
    });
    expect(error.message).toContain("9001_second_statement_fails.sql");
    expect(error.message).toContain("SQLSTATE 42P01");
    expect(await relationExists(db, "fixture_partial")).toBe(false);
    expect(await relationExists(db, "fixture_after_failure")).toBe(false);
    expect(await ledger(db)).toEqual(PRODUCT_MIGRATIONS);
    await assertRunnerReleased(db);
  });
});

describe("CONCURRENTLY", () => {
  it("runs a marked file outside a transaction and records it", async () => {
    const db = await freshDatabase();
    const lines: string[] = [];
    await expect(
      run(db, await dirWith("app-table", "concurrently"), {
        log: (line) => lines.push(line),
      }),
    ).resolves.toEqual({
      applied: [
        ...PRODUCT_MIGRATIONS,
        "9001_fixture_item.sql",
        "9002_label_index_concurrently.sql",
      ],
    });
    expect(lines).toContain(
      "applying 9002_label_index_concurrently.sql (non-transactional)",
    );
    expect(await indexValid(db, "fixture_item_label_idx")).toBe(true);
    await assertRunnerReleased(db);
  });

  it("control: without the marker, PostgreSQL refuses it in the transaction (25001)", async () => {
    const db = await freshDatabase();
    const dir = await dirWith("app-table");
    await writeFile(
      path.join(dir, "9002_unmarked_concurrently.sql"),
      "CREATE INDEX CONCURRENTLY fixture_item_label_idx ON fixture_item (label);\n",
    );
    const error = await failure(run(db, dir));
    expect(error).toMatchObject({
      file: "9002_unmarked_concurrently.sql",
      sqlState: "25001",
    });
    await assertRunnerReleased(db);
  });
});

describe("CONCURRENTLY fails", () => {
  it("is reported as possibly partial, not recorded, and leaves the INVALID index", async () => {
    const db = await freshDatabase();
    const error = await failure(
      run(db, await dirWith("app-table", "concurrently-fails")),
    );
    expect(error).toMatchObject({
      kind: "apply",
      file: "9003_unique_label_concurrently.sql",
      transactional: false,
      state: "may-be-partial",
      sqlState: "23505",
    });
    expect(error.message).toContain(
      "non-transactional: may be partially applied",
    );
    expect(await ledger(db)).toEqual([
      ...PRODUCT_MIGRATIONS,
      "9001_fixture_item.sql",
      "9002_duplicate_labels.sql",
    ]);
    expect(await indexValid(db, "fixture_item_label_key")).toBe(false);
    expect(await relationExists(db, "fixture_after_failure")).toBe(false);
    await assertRunnerReleased(db);
  });
});

describe("crash after a non-transactional step", () => {
  it("re-attempts the unrecorded file on the next run and fails", async () => {
    const db = await freshDatabase();
    const dir = await dirWith("app-table", "concurrently");
    await run(db, dir);
    // The state a crash between the statement and its ledger row leaves.
    await query(
      db.admin(),
      "DELETE FROM portfolio_migrations.applied WHERE name = $1",
      ["9002_label_index_concurrently.sql"],
    );
    const error = await failure(run(db, dir));
    expect(error).toMatchObject({
      kind: "apply",
      file: "9002_label_index_concurrently.sql",
      state: "may-be-partial",
      sqlState: "42P07",
    });
    expect(error.message).toContain("already exists");
    await assertRunnerReleased(db);
  });
});

describe("error-path cleanup", () => {
  it("releases the lock and closes the connection when setup fails", async () => {
    const db = await freshDatabase();
    const error = await failure(
      run(db, MIGRATIONS_DIR, { lockTimeout: "not-an-interval" }),
    );
    expect(error).toMatchObject({ kind: "setup", sqlState: "22023" });
    await assertRunnerReleased(db);
  });

  it("releases the lock and closes the connection when the migrations directory is missing", async () => {
    const db = await freshDatabase();
    await expect(run(db, "/nonexistent/migrations")).rejects.toMatchObject({
      code: "ENOENT",
    });
    await assertRunnerReleased(db);
  });

  it("reports a non-transactional file whose ledger write fails as applied but not recorded", async () => {
    const db = await freshDatabase();
    const dir = await dirWith();
    await writeFile(
      path.join(dir, "9001_drop_ledger.sql"),
      "-- migrate:no-transaction\nDROP SCHEMA portfolio_migrations CASCADE;\n",
    );
    const error = await failure(run(db, dir));
    expect(error).toMatchObject({
      kind: "apply",
      file: "9001_drop_ledger.sql",
      transactional: false,
      state: "unrecorded",
    });
    expect(error.message).toContain("applied but not recorded");
    await assertRunnerReleased(db);
  });

  it("rejects promptly when the server cannot be reached", async () => {
    const address = adminAddress();
    const started = Date.now();
    await expect(
      migrate({
        connection: { host: address.host, port: 1, user: MIGRATOR_ROLE },
        migrationsDir: MIGRATIONS_DIR,
        lockTimeout: "5s",
        statementTimeout: "30s",
      }),
    ).rejects.toThrow();
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});

describe("edited applied file", () => {
  it("runs nothing and names the file", async () => {
    const db = await freshDatabase();
    const dir = await dirWith("app-table");
    await run(db, dir);
    await appendFile(path.join(dir, "9001_fixture_item.sql"), "-- edited\n");
    await writeFile(
      path.join(dir, "9002_later.sql"),
      "CREATE TABLE fixture_later (id integer);\n",
    );
    const error = await failure(run(db, dir));
    expect(error).toMatchObject({
      kind: "edited",
      file: "9001_fixture_item.sql",
    });
    expect(error.message).toContain("9001_fixture_item.sql");
    expect(await relationExists(db, "fixture_later")).toBe(false);
    expect(await ledger(db)).toEqual([
      ...PRODUCT_MIGRATIONS,
      "9001_fixture_item.sql",
    ]);
    await assertRunnerReleased(db);
  });
});

describe("out of order or missing", () => {
  it("rejects a pending file that sorts before the latest applied one", async () => {
    const db = await freshDatabase();
    const dir = await dirWith();
    await writeFile(path.join(dir, "9003_third.sql"), "SELECT 3;\n");
    await run(db, dir);
    await writeFile(path.join(dir, "9002_second.sql"), "SELECT 2;\n");
    await writeFile(path.join(dir, "9004_fourth.sql"), "SELECT 4;\n");
    const error = await failure(run(db, dir));
    expect(error).toMatchObject({
      kind: "out-of-order",
      file: "9002_second.sql",
    });
    expect(await ledger(db)).toEqual([...PRODUCT_MIGRATIONS, "9003_third.sql"]);
    await assertRunnerReleased(db);
  });

  it("rejects a run when an applied file is gone", async () => {
    const db = await freshDatabase();
    const dir = await dirWith("app-table");
    await run(db, dir);
    await rm(path.join(dir, "9001_fixture_item.sql"));
    await writeFile(path.join(dir, "9002_later.sql"), "SELECT 2;\n");
    const error = await failure(run(db, dir));
    expect(error).toMatchObject({
      kind: "missing",
      file: "9001_fixture_item.sql",
    });
    expect(await ledger(db)).toEqual([
      ...PRODUCT_MIGRATIONS,
      "9001_fixture_item.sql",
    ]);
    await assertRunnerReleased(db);
  });
});

describe("bad file name", () => {
  it.each(["1_x.sql", "0002-x.sql"])(
    "runs nothing when %s is present and names it",
    async (name) => {
      const db = await freshDatabase();
      const dir = await dirWith();
      await writeFile(path.join(dir, name), "SELECT 1;\n");
      const error = await failure(run(db, dir));
      expect(error).toMatchObject({ kind: "invalid-name", file: name });
      expect(await ledger(db)).toEqual([]);
      await assertRunnerReleased(db);
    },
  );
});

describe("concurrent run", () => {
  it("fails a second runner at once while the first holds the lock", async () => {
    const db = await freshDatabase();
    const dir = await dirWith("slow");
    const first = run(db, dir);
    try {
      const deadline = Date.now() + 5_000;
      for (;;) {
        const { rows } = await query<{ held: boolean }>(
          db.admin(),
          "SELECT EXISTS (SELECT FROM pg_locks l JOIN pg_database d ON d.oid = l.database WHERE l.locktype = 'advisory' AND l.granted AND d.datname = current_database()) AS held",
        );
        if (rows[0].held) break;
        if (Date.now() > deadline)
          throw new Error("the first runner never took the lock");
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const started = Date.now();
      const error = await failure(run(db, dir));
      expect(Date.now() - started).toBeLessThan(1_000);
      expect(error.kind).toBe("locked");
      expect(error.message).toContain("migration already running");
      // Only the first runner's session remains once the second one's backend
      // has exited, which can take a moment after the client closes.
      const sessionsDeadline = Date.now() + 5_000;
      while ((await runnerSessions(db)) !== 1) {
        if (Date.now() > sessionsDeadline) {
          throw new Error("expected exactly the first runner's session");
        }
        await new Promise((resolve) => setTimeout(resolve, 25));
      }
    } finally {
      // Always settle the first run, so a failed assertion leaves nothing behind.
      await expect(first).resolves.toEqual({
        applied: [...PRODUCT_MIGRATIONS, "9001_sleep.sql"],
      });
    }
    await assertRunnerReleased(db);
  });
});

describe("wrong role", () => {
  it("refuses a superuser before reading migrations", async () => {
    const db = await freshDatabase();
    const superuser = adminAddress().user;
    const error = await failure(
      migrate({
        connection: db.admin(),
        migrationsDir: "/nonexistent/migrations",
        lockTimeout: "5s",
        statementTimeout: "30s",
      }),
    );
    expect(error.kind).toBe("role");
    expect(error.message).toContain(`"${superuser}" (superuser)`);
    expect(await relationExists(db, "portfolio_migrations.applied")).toBe(
      false,
    );
    await assertRunnerReleased(db);
  });

  it("refuses a superuser session that switched to the migrator with -c role", async () => {
    const db = await freshDatabase();
    const superuser = adminAddress().user;
    const error = await failure(
      run(db, "/nonexistent/migrations", {
        connection: { ...db.admin(), options: `-c role=${MIGRATOR_ROLE}` },
      }),
    );
    expect(error.kind).toBe("role");
    expect(error.message).toContain(`session role "${superuser}"`);
    expect(await relationExists(db, "portfolio_migrations.applied")).toBe(
      false,
    );
    await assertRunnerReleased(db);
  });

  it("refuses the API runtime role before reading migrations", async () => {
    const db = await freshDatabase();
    const error = await failure(
      run(db, "/nonexistent/migrations", { connection: db.as(API_ROLE) }),
    );
    expect(error.kind).toBe("role");
    expect(error.message).toContain(`"${API_ROLE}"`);
    await assertRunnerReleased(db);
  });
});

describe("runtime role", () => {
  it.each([
    ["CREATE TABLE", "CREATE TABLE fixture_runtime (id integer)"],
    ["CREATE SCHEMA", "CREATE SCHEMA fixture_runtime"],
    // Checks the provisioning step (REVOKE TEMP ON DATABASE … FROM PUBLIC, done
    // by the harness here), not the baseline migration.
    ["CREATE TEMP TABLE", "CREATE TEMP TABLE fixture_runtime (id integer)"],
    ["ALTER", "ALTER TABLE fixture_item ADD COLUMN note text"],
    ["DROP", "DROP TABLE fixture_item"],
    [
      "CREATE INDEX",
      "CREATE INDEX fixture_runtime_idx ON fixture_item (label)",
    ],
    ["TRUNCATE", "TRUNCATE fixture_item"],
    ["read the ledger", "SELECT * FROM portfolio_migrations.applied"],
  ])("cannot %s (42501)", async (_label, sql) => {
    const db = await freshDatabase();
    await run(db, await dirWith("app-table"));
    await expect(query(db.as(API_ROLE), sql)).rejects.toMatchObject({
      code: "42501",
    });
  });

  it("gets DML on a migrator-created table through default privileges", async () => {
    const db = await freshDatabase();
    await run(db, await dirWith("app-table"));
    const api = db.as(API_ROLE);
    await query(api, "INSERT INTO fixture_item (label) VALUES ('a')");
    await query(api, "UPDATE fixture_item SET label = 'b'");
    const { rows } = await query(api, "SELECT label FROM fixture_item");
    expect(rows).toEqual([{ label: "b" }]);
    await query(api, "DELETE FROM fixture_item");
  });
});

describe("harness cluster preflight", () => {
  // Creates a database the harness does not expect, so the suite runs its
  // files one at a time (vitest.integration.config.mts, fileParallelism).
  it("refuses a server holding an unexpected database, changing no role or database", async () => {
    const admin = adminAddress();
    const unexpected = `pf_unexpected_${randomBytes(4).toString("hex")}`;
    const databaseNames = async () =>
      (
        await query<{ name: string }>(
          admin,
          "SELECT datname AS name FROM pg_database ORDER BY datname",
        )
      ).rows.map((row) => row.name);
    const apiRoleCreatedb = async () =>
      (
        await query<{ createdb: boolean }>(
          admin,
          "SELECT rolcreatedb AS createdb FROM pg_roles WHERE rolname = $1",
          [API_ROLE],
        )
      ).rows[0].createdb;

    await query(admin, `CREATE DATABASE ${unexpected}`);
    // An attribute setup() would reset to NOCREATEDB: proof it changed nothing.
    await query(admin, `ALTER ROLE ${API_ROLE} CREATEDB`);
    try {
      const before = await databaseNames();
      await expect(setup()).rejects.toThrow(unexpected);
      await expect(createTestDatabase()).rejects.toThrow(unexpected);
      await expect(dropTestDatabase("pf_test_000000000000")).rejects.toThrow(
        unexpected,
      );
      expect(await databaseNames()).toEqual(before);
      expect(await apiRoleCreatedb()).toBe(true);
    } finally {
      await query(admin, `ALTER ROLE ${API_ROLE} NOCREATEDB`);
      await query(admin, `DROP DATABASE IF EXISTS ${unexpected}`);
    }
  });
});

describe("harness URL guard", () => {
  it("fails, naming the variable, when it is unset", () => {
    expect(() => adminAddress({})).toThrow(`${ADMIN_URL_VARIABLE} is not set`);
  });

  it.each([
    "postgres://postgres@db.example.com/postgres",
    "postgres://postgres@10.0.0.5:5432/postgres",
    "postgres://postgres@127.0.0.1/postgres?host=db.example.com",
    "postgres:///postgres?host=/var/run/postgresql",
    "mysql://root@127.0.0.1/db",
    "not a url",
  ])("refuses %s before connecting", (value) => {
    expect(() => adminAddress({ [ADMIN_URL_VARIABLE]: value })).toThrow(
      ADMIN_URL_VARIABLE,
    );
  });

  it.each([
    "postgres://postgres@127.0.0.1:5432/postgres",
    "postgresql://postgres@localhost/postgres",
    "postgres://postgres@[::1]:5432/postgres",
  ])("accepts the loopback URL %s", (value) => {
    expect(() => adminAddress({ [ADMIN_URL_VARIABLE]: value })).not.toThrow();
  });
});

interface CliResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

function cli(env: Record<string, string>): Promise<CliResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [CLI], {
      env: { PATH: process.env.PATH ?? "", ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}

describe("CLI", () => {
  it("is built (pnpm test:integration builds apps/api first)", () => {
    expect(existsSync(CLI), `${CLI} is missing`).toBe(true);
  });

  it("applies, reruns as a no-op, and prints only user@host/db", async () => {
    const db = await freshDatabase();
    // A password the trust-auth server ignores, to prove it is never printed.
    const url = new URL(db.url(MIGRATOR_ROLE));
    url.password = "redaction-probe";
    const env = { MIGRATION_DATABASE_URL: url.href };

    const first = await cli(env);
    expect(first.code, first.stderr).toBe(0);
    expect(first.stdout).toContain(
      `migrating ${MIGRATOR_ROLE}@${adminAddress().host}/${db.name} (lock_timeout 5s, statement_timeout 5min)`,
    );
    for (const name of PRODUCT_MIGRATIONS) {
      expect(first.stdout).toContain(`applied ${name}`);
    }
    expect(first.stdout).toContain(
      `done: ${PRODUCT_MIGRATIONS.length} migration(s) applied`,
    );

    const second = await cli(env);
    expect(second.code, second.stderr).toBe(0);
    expect(second.stdout).toContain("up to date: nothing to apply");

    for (const output of [first, second]) {
      const text = output.stdout + output.stderr;
      expect(text).not.toContain("redaction-probe");
      expect(text).not.toContain("postgres://");
    }
    await assertRunnerReleased(db);
  });

  it("exits 1, naming the role, for the runtime role", async () => {
    const db = await freshDatabase();
    const result = await cli({ MIGRATION_DATABASE_URL: db.url(API_ROLE) });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      `refusing to migrate as role "${API_ROLE}"`,
    );
  });

  it("exits 1 with 'migration already running' while the lock is held", async () => {
    const db = await freshDatabase();
    const holder = await openSession(db);
    try {
      await holder.client.query(
        "SELECT pg_advisory_lock(hashtextextended($1, 0))",
        [MIGRATION_LOCK_NAME],
      );
      const result = await cli({
        MIGRATION_DATABASE_URL: db.url(MIGRATOR_ROLE),
      });
      expect(result.code).toBe(1);
      expect(result.stderr).toContain("migration already running");
    } finally {
      await holder.close();
    }
  });

  it("exits 2, naming the variable, when MIGRATION_DATABASE_URL is unset or invalid", async () => {
    const unset = await cli({});
    expect(unset.code).toBe(2);
    expect(unset.stderr).toContain("MIGRATION_DATABASE_URL is not set");

    const invalid = await cli({ MIGRATION_DATABASE_URL: "not a url" });
    expect(invalid.code).toBe(2);
    expect(invalid.stderr).toContain(
      "MIGRATION_DATABASE_URL is not a valid URL",
    );
    expect(invalid.stderr).not.toContain("not a url");
  });

  it.each([
    ["MIGRATION_LOCK_TIMEOUT", "soon"],
    ["MIGRATION_LOCK_TIMEOUT", "0"],
    ["MIGRATION_STATEMENT_TIMEOUT", "5"],
    ["MIGRATION_STATEMENT_TIMEOUT", "0"],
  ])("exits 2, naming the variable, when %s is %j", async (variable, value) => {
    const db = await freshDatabase();
    const result = await cli({
      MIGRATION_DATABASE_URL: db.url(MIGRATOR_ROLE),
      [variable]: value,
    });
    expect(result.code).toBe(2);
    expect(result.stderr).toContain(
      `${variable} must be a positive integer with a unit`,
    );
    // Refused before connecting: nothing was created.
    expect(await relationExists(db, "portfolio_migrations.applied")).toBe(
      false,
    );
  });
});
