// Real-PostgreSQL test harness (story 1.7). Test-only: excluded from the build.
//
// Reads only TEST_DATABASE_ADMIN_URL, which must point at a throwaway,
// loopback-bound server with `trust` auth (README, "Integration tests"). It is
// Vitest's globalSetup for the integration suite: `setup` checks the URL and
// bootstraps the four roles once, so an unset or unsafe variable fails the run
// before any test connects. Before any role change, CREATE DATABASE or DROP
// DATABASE, `assertExpectedCluster` refuses a server holding databases other
// than postgres, template0, template1 and pf_test_*. Tests work only in
// `pf_test_<random>` databases the harness creates (owned by the migrator) and
// drops.
import { randomBytes } from "node:crypto";
import { copyFile, mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import {
  MIGRATION_LOCK_NAME,
  MIGRATIONS_DIR,
  MIGRATOR_APPLICATION_NAME,
  MIGRATOR_ROLE,
} from "./migrator.js";

export const ADMIN_URL_VARIABLE = "TEST_DATABASE_ADMIN_URL";
export const API_ROLE = "portfolio_api";
/** The admin CLI's role: the auth tables (story 7.1) and post-restore (11.7). */
export const ADMIN_ROLE = "portfolio_admin";
/** The backup job's role (story 11.7): reads everything, writes nothing. */
export const BACKUP_ROLE = "portfolio_backup";
export const FIXTURES_DIR = fileURLToPath(
  new URL("fixtures/", import.meta.url),
);

// URL.hostname keeps the brackets of an IPv6 literal.
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "[::1]", "localhost"]);
const TEST_DATABASE = /^pf_test_[0-9a-f]{12}$/;
// The only other databases a throwaway server may hold.
const EXPECTED_DATABASES = new Set(["postgres", "template0", "template1"]);

export interface ServerAddress {
  host: string;
  port: number;
  user: string;
  password?: string;
  database: string;
}

/**
 * The admin connection from TEST_DATABASE_ADMIN_URL. Throws, naming the
 * variable, when it is unset, not a postgres URL, not on a loopback host, or
 * carries query parameters (which could redirect the host).
 */
export function adminAddress(
  env: NodeJS.ProcessEnv = process.env,
): ServerAddress {
  const value = env[ADMIN_URL_VARIABLE];
  const problem = (reason: string) =>
    new Error(
      `${ADMIN_URL_VARIABLE} ${reason}. Integration tests need a throwaway loopback PostgreSQL with trust auth (README, "Integration tests").`,
    );
  if (!value) throw problem("is not set");
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw problem("is not a valid URL");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw problem("must be a postgres:// URL");
  }
  if (!LOOPBACK_HOSTS.has(url.hostname)) {
    throw problem(
      "must point at a loopback host (127.0.0.1, [::1] or localhost)",
    );
  }
  if (url.search) throw problem("must not carry query parameters");
  return {
    host: url.hostname.replace(/^\[(.*)\]$/, "$1"),
    port: url.port ? Number(url.port) : 5432,
    user: decodeURIComponent(url.username) || "postgres",
    password: url.password ? decodeURIComponent(url.password) : undefined,
    database: decodeURIComponent(url.pathname.slice(1)) || "postgres",
  };
}

/** Runs one query on a fresh connection and closes it. */
export async function query<Row extends pg.QueryResultRow = pg.QueryResultRow>(
  config: pg.ClientConfig,
  sql: string,
  values: unknown[] = [],
): Promise<pg.QueryResult<Row>> {
  const client = new pg.Client(config);
  client.on("error", () => undefined);
  await client.connect();
  try {
    return await client.query<Row>(sql, values);
  } finally {
    await client.end();
  }
}

/**
 * The official image restarts the server once after initdb, so a container
 * reported healthy can still refuse a connection for a moment. Retries for up
 * to 15 s, then rethrows the last error.
 */
async function waitUntilReady(config: pg.ClientConfig): Promise<void> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    try {
      await query(config, "SELECT 1");
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

function adminConfig(database?: string): pg.ClientConfig {
  const address = adminAddress();
  return { ...address, database: database ?? address.database };
}

/**
 * Fail-closed preflight before any role change, CREATE DATABASE or DROP
 * DATABASE: a loopback URL can still reach a real server through an SSH tunnel
 * or a port-forward, so the server must hold only the maintenance and template
 * databases and the harness's own `pf_test_*` databases. A failed inspection
 * throws too, so nothing is changed. It does not prove the server is
 * disposable; it only refuses one that visibly holds other data.
 */
export async function assertExpectedCluster(
  config: pg.ClientConfig = adminConfig(),
): Promise<void> {
  const { rows } = await query<{ name: string }>(
    config,
    "SELECT datname AS name FROM pg_database ORDER BY datname",
  );
  const unexpected = rows
    .map((row) => row.name)
    .filter(
      (name) => !EXPECTED_DATABASES.has(name) && !TEST_DATABASE.test(name),
    );
  if (unexpected.length > 0) {
    throw new Error(
      `refusing to use this PostgreSQL server: it holds databases the harness does not expect (${unexpected.join(", ")}). ${ADMIN_URL_VARIABLE} must point at a throwaway server holding only postgres, template0, template1 and pf_test_* databases.`,
    );
  }
}

/** Vitest globalSetup: checks the URL and the server, then creates the four roles once. */
export async function setup(): Promise<void> {
  const config = adminConfig();
  await waitUntilReady(config);
  await assertExpectedCluster(config);
  for (const role of [MIGRATOR_ROLE, API_ROLE, ADMIN_ROLE, BACKUP_ROLE]) {
    // Identifiers are fixed constants, never input.
    await query(
      config,
      `DO $$ BEGIN
         IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${role}') THEN
           CREATE ROLE ${role} LOGIN;
         END IF;
       END $$;
       ALTER ROLE ${role} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;`,
    );
  }
}

export interface TestDatabase {
  name: string;
  /** Connection settings for a role (no password: the server uses trust auth). */
  as(role: string): pg.ClientConfig;
  /** A postgres:// URL for a role, for the CLI. */
  url(role: string): string;
  admin(): pg.ClientConfig;
  drop(): Promise<void>;
}

/** Creates `pf_test_<random>`, owned by the migrator, with no TEMP or CREATE for PUBLIC. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const address = adminAddress();
  const name = `pf_test_${randomBytes(6).toString("hex")}`;
  const admin = adminConfig();
  await assertExpectedCluster(admin);
  await query(admin, `CREATE DATABASE ${name} OWNER ${MIGRATOR_ROLE}`);
  await query(admin, `REVOKE TEMP, CREATE ON DATABASE ${name} FROM PUBLIC`);
  return {
    name,
    as: (role) => ({
      host: address.host,
      port: address.port,
      user: role,
      database: name,
    }),
    url: (role) => {
      const host = address.host.includes(":")
        ? `[${address.host}]`
        : address.host;
      return `postgres://${role}@${host}:${address.port}/${name}`;
    },
    admin: () => adminConfig(name),
    drop: () => dropTestDatabase(name),
  };
}

export async function dropTestDatabase(name: string): Promise<void> {
  if (!TEST_DATABASE.test(name)) {
    throw new Error(
      `refusing to drop a database the harness did not create: ${name}`,
    );
  }
  const admin = adminConfig();
  await assertExpectedCluster(admin);
  await query(admin, `DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
}

/**
 * A temporary migrations directory holding the product migrations plus the
 * files of the named fixture directories (numbered 9001 and up, so they sort
 * after every product migration).
 */
export async function migrationsWith(...fixtures: string[]): Promise<string> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "pf-migrations-"));
  const sources = [
    MIGRATIONS_DIR,
    ...fixtures.map((name) => path.join(FIXTURES_DIR, name)),
  ];
  for (const source of sources) {
    for (const entry of await readdir(source, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith(".sql")) {
        await copyFile(
          path.join(source, entry.name),
          path.join(dir, entry.name),
        );
      }
    }
  }
  return dir;
}

export async function removeDir(dir: string): Promise<void> {
  await rm(dir, { recursive: true, force: true });
}

/** Runner sessions currently connected to the test database. */
export async function runnerSessions(db: TestDatabase): Promise<number> {
  const { rows } = await query<{ count: number }>(
    db.admin(),
    "SELECT count(*)::int AS count FROM pg_stat_activity WHERE datname = current_database() AND application_name = $1",
    [MIGRATOR_APPLICATION_NAME],
  );
  return rows[0].count;
}

/**
 * Waits until no runner session remains (a closed client's backend exits
 * shortly after), then proves the migration lock is free: a new session gets
 * it at once. Throws otherwise.
 */
export async function assertRunnerReleased(db: TestDatabase): Promise<void> {
  const deadline = Date.now() + 5_000;
  while ((await runnerSessions(db)) > 0) {
    if (Date.now() > deadline) {
      throw new Error(
        "a runner session is still connected after the run ended",
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  const { rows } = await query<{ locked: boolean }>(
    db.admin(),
    "SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked",
    [MIGRATION_LOCK_NAME],
  );
  if (!rows[0].locked) throw new Error("the migration lock is still held");
}
