// SQL migration runner (story 1.7, AD-3). Applies apps/api/migrations/*.sql in
// name order as portfolio_migrator, one dedicated connection per run:
//
// 1. refuse any session but a non-superuser portfolio_migrator (session_user
//    and current_user alike, so a superuser cannot connect with `-c role=…`);
// 2. take a session advisory lock covering the whole run (fail at once if held);
// 3. set lock_timeout and statement_timeout, and set them again before each
//    file, so a file that changes them cannot affect the next one;
// 4. validate every file name, checksum and the order against the ledger;
// 5. apply pending files, stopping at the first failure.
//
// A transactional file and its ledger row commit together. A file whose first
// line is `-- migrate:no-transaction` runs alone outside a transaction and is
// recorded afterwards, so it is not atomic: a crash between the two leaves it
// applied but unrecorded, and a failure may leave partial state (README,
// "Database" > "Migrations"). Nothing is cleaned up or rolled back automatically.
import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

export const MIGRATOR_ROLE = "portfolio_migrator";
/** `application_name` of runner sessions, so they can be found in pg_stat_activity. */
export const MIGRATOR_APPLICATION_NAME = "portfolio-migrate";
/** Advisory lock key, hashed with `hashtextextended(name, 0)`. */
export const MIGRATION_LOCK_NAME = "portfolio_migrations";
export const NO_TRANSACTION_MARKER = "-- migrate:no-transaction";
/** apps/api/migrations, from src/adapters/db and dist/adapters/db alike. */
export const MIGRATIONS_DIR = fileURLToPath(
  new URL("../../../migrations/", import.meta.url),
);

const FILE_NAME = /^(\d{4})_[a-z0-9]+(?:_[a-z0-9]+)*\.sql$/;

const LEDGER_DDL = `
CREATE SCHEMA IF NOT EXISTS portfolio_migrations;
CREATE TABLE IF NOT EXISTS portfolio_migrations.applied (
  name text PRIMARY KEY,
  checksum text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);`;

export interface MigrationFile {
  name: string;
  sql: string;
  /** SHA-256 of the file's bytes, lowercase hex. */
  checksum: string;
  transactional: boolean;
}

export interface AppliedMigration {
  name: string;
  checksum: string;
}

export type MigrationErrorKind =
  | "role"
  | "locked"
  | "invalid-name"
  | "duplicate-number"
  | "edited"
  | "missing"
  | "out-of-order"
  | "setup"
  | "apply";

/**
 * Where a failed file was left: rolled back (transactional), possibly partly
 * applied (non-transactional statement failed), or applied but unrecorded
 * (non-transactional statement succeeded, ledger write failed).
 */
export type FailureState = "rolled-back" | "may-be-partial" | "unrecorded";

export class MigrationError extends Error {
  readonly kind: MigrationErrorKind;
  readonly file?: string;
  readonly transactional?: boolean;
  readonly state?: FailureState;
  /** SQLSTATE of the underlying PostgreSQL error, when there is one. */
  readonly sqlState?: string;

  constructor(
    kind: MigrationErrorKind,
    message: string,
    details: {
      file?: string;
      transactional?: boolean;
      state?: FailureState;
      sqlState?: string;
      cause?: unknown;
    } = {},
  ) {
    super(message, { cause: details.cause });
    this.name = "MigrationError";
    this.kind = kind;
    this.file = details.file;
    this.transactional = details.transactional;
    this.state = details.state;
    this.sqlState = details.sqlState;
  }
}

export function checksumOf(contents: Buffer): string {
  return createHash("sha256").update(contents).digest("hex");
}

/** A file is non-transactional only when its first line is exactly the marker. */
export function isTransactional(sql: string): boolean {
  const firstLine = sql.split(/\r?\n/, 1)[0];
  return firstLine.trimEnd() !== NO_TRANSACTION_MARKER;
}

/**
 * Checks the names of a migrations directory: every entry except dotfiles must
 * be `NNNN_snake_name.sql`, and no number may repeat. Returns them in apply
 * order (name order; the fixed-width prefix makes it numeric order too).
 */
export function validateFileNames(names: readonly string[]): string[] {
  const byNumber = new Map<string, string>();
  for (const name of names) {
    if (name.startsWith(".")) continue;
    const match = FILE_NAME.exec(name);
    if (!match) {
      throw new MigrationError(
        "invalid-name",
        `invalid migration file name: ${name} (expected NNNN_snake_name.sql)`,
        { file: name },
      );
    }
    const other = byNumber.get(match[1]);
    if (other) {
      const [first, second] = [other, name].sort();
      throw new MigrationError(
        "duplicate-number",
        `duplicate migration number: ${second} (also ${first})`,
        { file: second },
      );
    }
    byNumber.set(match[1], name);
  }
  return [...byNumber.values()].sort();
}

export async function readMigrationFiles(
  dir: string,
): Promise<MigrationFile[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const names = validateFileNames(entries.map((entry) => entry.name));
  for (const entry of entries) {
    if (names.includes(entry.name) && !entry.isFile()) {
      throw new MigrationError(
        "invalid-name",
        `migration is not a regular file: ${entry.name}`,
        { file: entry.name },
      );
    }
  }
  return Promise.all(
    names.map(async (name) => {
      const contents = await readFile(path.join(dir, name));
      const sql = contents.toString("utf8");
      return {
        name,
        sql,
        checksum: checksumOf(contents),
        transactional: isTransactional(sql),
      };
    }),
  );
}

/**
 * The files still to apply, after checking the ledger against the directory:
 * every applied file must still exist unchanged, and every pending file must
 * sort after the latest applied one.
 */
export function pendingMigrations(
  files: readonly MigrationFile[],
  applied: readonly AppliedMigration[],
): MigrationFile[] {
  const byName = new Map(files.map((file) => [file.name, file]));
  const appliedNames = applied.map((entry) => entry.name).sort();
  for (const entry of applied) {
    const file = byName.get(entry.name);
    if (!file) {
      throw new MigrationError(
        "missing",
        `applied migration is missing: ${entry.name}`,
        { file: entry.name },
      );
    }
    if (file.checksum !== entry.checksum) {
      throw new MigrationError(
        "edited",
        `applied migration was edited: ${entry.name} (checksum differs from the recorded one)`,
        { file: entry.name },
      );
    }
  }
  const latest = appliedNames.at(-1);
  const recorded = new Set(appliedNames);
  const pending = files.filter((file) => !recorded.has(file.name));
  for (const file of pending) {
    if (latest !== undefined && file.name < latest) {
      throw new MigrationError(
        "out-of-order",
        `pending migration sorts before the latest applied one: ${file.name} (latest applied: ${latest})`,
        { file: file.name },
      );
    }
  }
  return pending;
}

/**
 * `user@host/db` for logs; never the URL, its password or its parameters.
 * The values are the ones pg will connect with, so `?host=` or `?user=` query
 * parameters (which override the URL's authority) are reflected. Throws if
 * the string is not a URL.
 */
export function describeTarget(connectionString: string): string {
  if (!URL.canParse(connectionString)) throw new TypeError("not a URL");
  // Constructing a client parses the string as pg does; it does not connect.
  const client = new pg.Client({ connectionString });
  return `${client.user ?? "(default user)"}@${client.host}/${client.database ?? "(default db)"}`;
}

/** One report line for any error a run can end with. */
export function describeFailure(error: unknown): string {
  if (error instanceof MigrationError) return error.message;
  const sqlState = sqlStateOf(error);
  return `migration run failed: ${sqlState ? `SQLSTATE ${sqlState}: ` : ""}${messageOf(error)}`;
}

export interface MigrateOptions {
  /** Connection settings; the runner adds its own `application_name`. */
  connection: pg.ClientConfig;
  migrationsDir: string;
  /** A PostgreSQL duration with a unit, e.g. `5s`. */
  lockTimeout: string;
  /** A PostgreSQL duration with a unit, e.g. `5min`. */
  statementTimeout: string;
  log?: (line: string) => void;
}

export interface MigrateResult {
  applied: string[];
}

export async function migrate(options: MigrateOptions): Promise<MigrateResult> {
  const log = options.log ?? (() => undefined);
  const client = new pg.Client({
    ...options.connection,
    application_name: MIGRATOR_APPLICATION_NAME,
  });
  // A dropped connection also rejects the pending query, which is what is
  // reported; without a listener the 'error' event would crash the process.
  client.on("error", () => undefined);
  let locked = false;
  try {
    await client.connect();
    await assertMigratorRole(client);
    locked = await tryLock(client);
    if (!locked) {
      throw new MigrationError(
        "locked",
        "migration already running: another session holds the migration lock",
      );
    }
    await setup(client, options);
    const applied = await client.query<AppliedMigration>(
      "SELECT name, checksum FROM portfolio_migrations.applied",
    );
    const files = await readMigrationFiles(options.migrationsDir);
    const pending = pendingMigrations(files, applied.rows);
    for (const file of pending) {
      log(
        `applying ${file.name} (${file.transactional ? "transactional" : "non-transactional"})`,
      );
      // A file may have changed the session's timeouts (SET, RESET ALL).
      await setTimeouts(client, options);
      await apply(client, file);
      log(`applied ${file.name}`);
    }
    return { applied: pending.map((file) => file.name) };
  } finally {
    if (locked) {
      await client
        .query("SELECT pg_advisory_unlock(hashtextextended($1, 0))", [
          MIGRATION_LOCK_NAME,
        ])
        .catch(() => undefined);
    }
    await client.end().catch(() => undefined);
  }
}

async function assertMigratorRole(client: pg.Client): Promise<void> {
  const { rows } = await client.query<{
    session: string;
    role: string;
    superuser: boolean;
  }>(
    "SELECT session_user AS session, current_user AS role, rolsuper AS superuser FROM pg_roles WHERE rolname = current_user",
  );
  const { session, role, superuser } = rows[0];
  // A session started as another role (a superuser connecting with
  // `-c role=portfolio_migrator`) could `SET ROLE` back to it mid-migration.
  if (session !== role) {
    throw new MigrationError(
      "role",
      `refusing to migrate: the session role "${session}" differs from the current role "${role}"; connect as ${MIGRATOR_ROLE} itself`,
    );
  }
  if (role !== MIGRATOR_ROLE || superuser) {
    throw new MigrationError(
      "role",
      `refusing to migrate as role "${role}"${superuser ? " (superuser)" : ""}: migrations run only as ${MIGRATOR_ROLE}, which must not be a superuser`,
    );
  }
}

async function tryLock(client: pg.Client): Promise<boolean> {
  const { rows } = await client.query<{ locked: boolean }>(
    "SELECT pg_try_advisory_lock(hashtextextended($1, 0)) AS locked",
    [MIGRATION_LOCK_NAME],
  );
  return rows[0].locked;
}

async function setup(
  client: pg.Client,
  options: MigrateOptions,
): Promise<void> {
  try {
    await setTimeouts(client, options);
    await client.query(LEDGER_DDL);
  } catch (error) {
    throw new MigrationError(
      "setup",
      `migration setup failed: ${sqlStateText(error)}${messageOf(error)}`,
      { sqlState: sqlStateOf(error), cause: error },
    );
  }
}

async function setTimeouts(
  client: pg.Client,
  options: MigrateOptions,
): Promise<void> {
  await client.query(
    "SELECT set_config('lock_timeout', $1, false), set_config('statement_timeout', $2, false)",
    [options.lockTimeout, options.statementTimeout],
  );
}

async function record(client: pg.Client, file: MigrationFile): Promise<void> {
  await client.query(
    "INSERT INTO portfolio_migrations.applied (name, checksum) VALUES ($1, $2)",
    [file.name, file.checksum],
  );
}

async function apply(client: pg.Client, file: MigrationFile): Promise<void> {
  if (file.transactional) {
    try {
      await client.query("BEGIN");
      await client.query(file.sql);
      await record(client, file);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK").catch(() => undefined);
      throw applyError(file, "rolled-back", error);
    }
    return;
  }
  try {
    await client.query(file.sql);
  } catch (error) {
    throw applyError(file, "may-be-partial", error);
  }
  try {
    await record(client, file);
  } catch (error) {
    throw applyError(file, "unrecorded", error);
  }
}

const STATE_TEXT: Record<FailureState, string> = {
  "rolled-back": "transactional, rolled back",
  "may-be-partial":
    "non-transactional: may be partially applied, inspect before rerunning",
  unrecorded:
    "non-transactional: applied but not recorded, inspect before rerunning",
};

function applyError(
  file: MigrationFile,
  state: FailureState,
  error: unknown,
): MigrationError {
  return new MigrationError(
    "apply",
    `migration failed: ${file.name} (${STATE_TEXT[state]}) ${sqlStateText(error)}${messageOf(error)}. Later migrations were not run.`,
    {
      file: file.name,
      transactional: file.transactional,
      state,
      sqlState: sqlStateOf(error),
      cause: error,
    },
  );
}

function sqlStateOf(error: unknown): string | undefined {
  // pg's DatabaseError carries the SQLSTATE in `code`; Node system errors use
  // `code` too (ECONNREFUSED), which is not a SQLSTATE.
  if (error instanceof pg.DatabaseError) return error.code;
  return undefined;
}

function sqlStateText(error: unknown): string {
  const sqlState = sqlStateOf(error);
  return sqlState ? `SQLSTATE ${sqlState}: ` : "";
}

function messageOf(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  if (error.message) return error.message;
  // A failed connect to a name with several addresses (localhost) is an
  // AggregateError without a message of its own.
  if (error instanceof AggregateError && error.errors.length > 0) {
    return error.errors.map(messageOf).join("; ");
  }
  const code = (error as { code?: unknown }).code;
  return typeof code === "string" ? code : error.name;
}
