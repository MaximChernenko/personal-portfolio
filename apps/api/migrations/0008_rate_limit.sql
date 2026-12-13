-- Rate-limit storage (story 7.4; AD-3, AD-14, Owner Decision 4). Runs as
-- portfolio_migrator in one transaction. Expand-only: one new table and its
-- grants; no change to "user", "account", "twoFactor", "session",
-- session_mfa or any other existing table.
--
-- "rateLimit" is Better Auth's own `compileMigrations()` output for the
-- configuration in src/adapters/auth/auth.ts at better-auth 1.7.29
-- (`rateLimit.storage: "database"`), reviewed and committed unchanged apart
-- from layout, with the framework's camelCase column names. `key` is
-- `<client IP or its /64>|<path>`; `lastRequest` is the window's last request
-- in milliseconds since the epoch (the API's clock, as the framework writes
-- it).
--
-- Addition of ours: an index on "lastRequest". The framework prunes lazily
-- (no job): each time a key's window resets it deletes every row whose
-- "lastRequest" is older than the longest configured window (60 s), and the
-- compiled output has no index for that predicate.
--
-- Grants: the 0001 default privileges give portfolio_api full DML on every new
-- table, so all of it is revoked first and only what the limiter uses is
-- granted back (README "Roles" lists each grant with the test that needs it):
-- it reads a key's row, inserts a new key, updates `count` and `lastRequest`
-- by compare-and-set, and deletes expired rows when it prunes. A missing
-- DELETE would fail silently (the framework swallows pruning errors), so a
-- test proves that rows are deleted under portfolio_api. portfolio_admin gets
-- nothing: the admin CLI is never throttled (in-process calls bypass the
-- limiter).

CREATE TABLE "rateLimit" (
  "id" text NOT NULL PRIMARY KEY,
  "key" text NOT NULL UNIQUE,
  "count" integer NOT NULL,
  "lastRequest" bigint NOT NULL
);

CREATE INDEX "rateLimit_lastRequest_idx" ON "rateLimit" ("lastRequest");

REVOKE ALL ON "rateLimit" FROM portfolio_api;

GRANT SELECT, INSERT, DELETE ON "rateLimit" TO portfolio_api;
GRANT UPDATE ("count", "lastRequest") ON "rateLimit" TO portfolio_api;
