// Migration CLI (story 1.7): `pnpm --filter @portfolio/api migrate`, a
// separate step that never runs on app start. Applies apps/api/migrations.
//
//   MIGRATION_DATABASE_URL       required; connects as portfolio_migrator
//   MIGRATION_LOCK_TIMEOUT       PostgreSQL duration with a unit, default 5s
//   MIGRATION_STATEMENT_TIMEOUT  PostgreSQL duration with a unit, default 5min
//
// A duration is a positive integer with ms, s, min or h (`0`, which disables
// a timeout in PostgreSQL, is refused).
//
// Exit codes: 0 applied or up to date; 1 the run failed (report on stderr);
// 2 the configuration is missing or invalid. Only `user@host/db` is printed,
// never the URL.
import {
  describeFailure,
  describeTarget,
  migrate,
  MIGRATIONS_DIR,
} from "./migrator.js";

const URL_VARIABLE = "MIGRATION_DATABASE_URL";

function fail(code: number, message: string): never {
  console.error(message);
  process.exit(code);
}

const connectionString = process.env[URL_VARIABLE];
if (!connectionString) fail(2, `${URL_VARIABLE} is not set`);

let target: string;
try {
  target = describeTarget(connectionString);
} catch {
  // The URL error would echo the input, password included.
  fail(2, `${URL_VARIABLE} is not a valid URL`);
}

const DURATION = /^[1-9][0-9]*(ms|s|min|h)$/;

function duration(variable: string, fallback: string): string {
  const value = process.env[variable] || fallback;
  if (!DURATION.test(value)) {
    fail(
      2,
      `${variable} must be a positive integer with a unit (ms, s, min or h), e.g. ${fallback}`,
    );
  }
  return value;
}

const lockTimeout = duration("MIGRATION_LOCK_TIMEOUT", "5s");
const statementTimeout = duration("MIGRATION_STATEMENT_TIMEOUT", "5min");

console.log(
  `migrating ${target} (lock_timeout ${lockTimeout}, statement_timeout ${statementTimeout})`,
);
try {
  const { applied } = await migrate({
    connection: { connectionString },
    migrationsDir: MIGRATIONS_DIR,
    lockTimeout,
    statementTimeout,
    log: (line) => console.log(line),
  });
  console.log(
    applied.length > 0
      ? `done: ${applied.length} migration(s) applied`
      : "up to date: nothing to apply",
  );
} catch (error) {
  console.error(describeFailure(error));
  process.exitCode = 1;
}
