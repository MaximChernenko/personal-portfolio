---
title: 'Real-PostgreSQL test harness and migration runner'
type: 'feature'
ticket: '7'
created: '2026-11-14'
status: 'done'
baseline_revision: '66ae5db844d1bc6e5c48031e64f2b05c0484603a'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No database code exists yet. AD-3 requires real-PostgreSQL tests, a separate SQL migration step under its own role with timeouts, and DB types checked against the live schema before the first table lands (epic 5). Every later data story relies on this harness being faithful.

**Approach:** Add a small hand-written SQL migration runner on `pg` in `apps/api`, a baseline migration that only sets up schema privileges, a Vitest integration suite on real PostgreSQL behind a loopback-only harness, a kysely-codegen check against the live schema, and a CI `integration` job on PostgreSQL 18 plus the 17 fallback. Story 6.1's `done` closure rides as its own `docs(bmad)` commit in this PR.

## Owner Decisions (2026-11-14, planning)

1. **Provisioning: option A (the DoD's dated Decision; Testcontainers rejected).** CI uses GitHub Actions `services: postgres`. Locally, the same digest-pinned images run with `docker run`. PostgreSQL 18 is primary and 17 the approved fallback. Before integration tests, Docker Desktop is started from the terminal if needed, and the engine is confirmed ready.
2. **PostgreSQL 17: option A.** A matrix entry runs on every PR while 17 stays an approved fallback. It is removed only by a dated Decision. Both versions must pass before the Owner approves a merge.
3. **STORED generated columns: option B, only on a real reproduction.** First reproduce how the pinned kysely-codegen types a STORED column on live PostgreSQL. If its insert type permits writing the column, add the smallest typed override (`GeneratedAlways<T>`), plus a test that the override names a live `attgenerated = 's'` column. If the generated type is already correct, add no override. Record the observed output.
4. **Plan length: keep the full plan.** No split.
5. **Runner semantics.**
   - A transactional migration and its history entry are atomic.
   - Non-transactional migrations are not atomic. Their crash and failure semantics are documented, never presented as atomic.
   - On failure, the runner stops and reports enough for safe manual inspection and recovery, with no automatic cleanup or rollback.
   - One session-level advisory lock, on a dedicated connection, covers the whole run, including non-transactional files.
   - Tests prove that the lock is released and connections are closed on every error path.
6. **Plan approval (2026-11-14): approve and stop.**
   - Keep the runner focused: no general-purpose migration recovery framework.
   - The deliberately failing CI test lives only on the feature branch. Pushing it needs separate Owner approval, and it is never merged into `main`.
   - An independent review runs in addition to the regular BMAD review.

## Boundaries & Constraints

**Always:**
- Migrations are `apps/api/migrations/NNNN_snake_name.sql`, applied in name order, each recorded with its SHA-256 in `portfolio_migrations.applied`, a schema the runtime role cannot read.
- The runner runs only as `portfolio_migrator`, never as a superuser. On one dedicated connection, it takes a session advisory lock that covers the whole run and sets `lock_timeout` and `statement_timeout` before any migration. On success and on every failure, it releases the lock and closes the connection (`finally`).
- A transactional migration and its record commit together or not at all.
- A file whose first line is `-- migrate:no-transaction` runs alone, outside a transaction. Its history entry is written afterwards, so a crash between the two leaves the change applied but unrecorded. A failure may leave partial state, such as an INVALID index. Both are documented in the README and the Owner Learning Summary.
- The runner stops at the first failure and exits non-zero. It reports the file, whether it was transactional, the SQLSTATE and the message, and for a non-transactional file that it may be partially applied. Nothing after the failure runs. There is no automatic cleanup or rollback.
- `portfolio_api` gets DML on tables only through default privileges. It has no CREATE on the database or schema and no TEMP.
- The harness reads only `TEST_DATABASE_ADMIN_URL`, refuses any host but loopback, fails when the variable is unset (no silent skip), and works only in `pf_test_<random>` databases it creates and drops.
- Logs show the target only as `user@host/db`. No URL, password or other secret is committed or logged. Local and CI use `trust` auth on a loopback-bound, throwaway server.
- CI: a separate job, actions pinned by SHA, service images pinned by digest, no cache, no artifacts.
- The Story 6.1 closure records only facts confirmed with `git` and `gh`.

**Never:**
- No product tables, Project persistence, API endpoints, auth or CMS work (epic 5 onward). Test-only fixture schemas live only in fixture migration directories.
- No U+0000 test. AD-18 hands it to the Project persistence story.
- No migration framework, ORM, Kysely `Migrator`, docker-compose file or extra service. No migration on app start.
- No down migrations. Expand/contract is a review rule, not enforced by the runner.
- No staging or production role provisioning or deploy step (epic 4).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Fresh DB | baseline pending | applied and recorded; rerun is a no-op, exit 0 | none |
| Held lock | fixture migration `ALTER`s a table another session holds `ACCESS EXCLUSIVE` | fails within about the lock timeout, not recorded | reports 55P03 `lock_timeout` |
| Long statement | fixture `SELECT pg_sleep` past `statement_timeout` | fails, not recorded | reports 57014 |
| SQL error mid-file | second statement invalid | whole file rolled back, later files not run | file + SQLSTATE |
| CONCURRENTLY | `-- migrate:no-transaction` + `CREATE INDEX CONCURRENTLY` | applied outside a transaction, recorded | none |
| CONCURRENTLY fails | duplicate values under a UNIQUE index | not recorded; run stops; the INVALID index stays for manual inspection | file, SQLSTATE, "non-transactional: may be partially applied" |
| Crash after non-tx step | step applied, history entry missing | the next run re-attempts the file and fails (e.g. "already exists") | reported like any failure; manual recovery documented |
| Error-path cleanup | after any failure above | an immediate new run gets the lock; no runner session remains in `pg_stat_activity` | none |
| Edited applied file | checksum differs | nothing runs | names the file |
| Out of order / missing | pending name sorts before the latest applied, or an applied file is gone | nothing runs | names the file |
| Bad file name | `1_x.sql`, `0002-x.sql` | nothing runs | names the file |
| Concurrent run | second runner while the first holds the lock | second exits non-zero at once | "migration already running" |
| Wrong role | superuser or `portfolio_api` | refuses before reading migrations | names the role |
| Runtime DDL | `portfolio_api`: CREATE TABLE/SCHEMA/TEMP TABLE, ALTER, DROP | each rejected | 42501 |
| Unsafe harness URL | non-loopback host or unset variable | suite fails before connecting | names the variable |

</frozen-after-approval>

## Code Map

- `apps/api/package.json` -- only `fastify`. Add `pg` 8.23.1, `kysely` (exact; stack 0.29.8, latest 0.29.9; better-auth 1.7.18 accepts `^0.29.0`), dev `@types/pg` 8.23.1, `kysely-codegen` 0.20.0 (peers `kysely <1`, `pg 8`; has `--verify`, `--overrides`). Scripts `migrate`, `db:types`. Build via a new `tsconfig.build.json`.
- `packages/contracts/tsconfig.build.json` -- the pattern for excluding tests from `dist/`.
- `apps/api/src/server.ts` -- no DB access; it must stay free of runner imports.
- `vitest.config.mts` -- its `{apps,packages}/*/src/**/*.test.{ts,tsx}` pattern also matches `*.integration.test.ts`, so exclude those. `vitest.build.config.mts` is the pattern for a separate config.
- `.github/workflows/ci.yml` -- jobs `checks`, `tokens`, `browser-a11y`, `secret-scan`; copy their setup steps. `tooling/check-workflows.mjs` checks `uses:` pins only, not service images.
- `eslint.config.mjs:28` -- `apps/api` may import only `packages/contracts`. npm packages are fine.
- `pnpm-workspace.yaml` `allowBuilds` -- check whether new packages want install scripts.
- `README.md`, `CLAUDE.md` (full-gate command), `docs/contribution-log.md`.
- Story 6.1 closure: `tickets/epic-public-project-page/tickets/story-tracer-project-page-from-a-fixture-export-plan.md` (`built`), memory `story-6-1-closure-pending`. The 1.6 closure in commit `3922523` shows the format.
- Facts: CI is advisory, with no required checks on this private repo (story 1.2), so "blocks" means a red check. Local Node is 24.12, `.nvmrc` says 26.13: run `nvm use`.

## Tasks & Acceptance

**Execution:**
- [x] Branch `story/1-7-real-postgresql-harness-and-migrations` from `main`; set `baseline_revision`.
- [x] **Commit 1 (`docs(bmad)`), the Story 6.1 closure.** Confirm with `git rev-parse 4a84421`, `gh pr view 19`, and `gh run view` for `43490660534` and `43490089927`. Set the plan to `done` with a Completion block (PR, merge, CI, branch deleted, effort not reported, open limitation: zero-Project exports deferred to 9.15), add a contribution-log Completion entry, then delete the memory.
- [x] `apps/api/migrations/0001_baseline.sql` -- `REVOKE ALL ON SCHEMA public FROM PUBLIC`; `GRANT USAGE` to `portfolio_api`; default privileges for DML on tables and USAGE/SELECT on sequences.
- [x] `apps/api/src/adapters/db/migrator.ts` -- discovery, validation and apply, per the matrix.
- [x] `apps/api/src/adapters/db/migrate.ts` -- CLI: `MIGRATION_DATABASE_URL`, `MIGRATION_LOCK_TIMEOUT` (default `5s`) and `MIGRATION_STATEMENT_TIMEOUT` (default `5min`); exit codes.
- [x] `apps/api/src/adapters/db/test-harness.ts` -- URL guard, role bootstrap, DB create/drop (`WITH (FORCE)`), connect-as-role.
- [x] `apps/api/src/adapters/db/migrator.test.ts` -- unit tests: names, ordering, checksum, marker.
- [x] `apps/api/src/adapters/db/migrator.integration.test.ts` -- every matrix row, plus the CLI run as a separate process.
- [x] `apps/api/src/adapters/db/fixtures/` -- fixture migration dirs, including a generated-column schema, and its committed `fixture-database.ts`.
- [x] **Reproduce first (Decision 3):** generate types for the generated-column fixture on PostgreSQL 18 and record the emitted type and whether an insert type-checks against it in Implementation Notes.
- [x] `apps/api/src/adapters/db/database.ts` + `types.integration.test.ts` -- regenerate with `kysely-codegen --verify` for product and fixture schemas. Add an override and its `attgenerated` test only if the reproduction shows the insert type permits the write. Include a type-level test that inserting the STORED column fails to compile.
- [x] `vitest.integration.config.mts`, root `test:integration` script, `vitest.config.mts` exclusion.
- [x] `.github/workflows/ci.yml` -- `integration` job with a `postgres: [18, 17]` matrix on every PR. Digest-pinned `postgres` images (same digests documented for local use), `trust` auth, `pg_isready` health check, `build:contracts`, `test:integration`.
- [x] `README.md` (local `docker run`, env vars, runner rules, non-transactional failure and recovery), `CLAUDE.md` (gate command and local DB start), contribution log (Owner Decisions 1–5), this plan's Owner Learning Summary (roles, expand/contract, why types derive from the DB, non-atomic steps).

**Acceptance Criteria:**
- Given PostgreSQL 18 and 17 in CI on every PR, when `pnpm test:integration` runs, then every matrix row passes on both, and an injected failing test turns the job red: once locally, and once on the feature branch's PR only after separate Owner approval. It is reverted before merge and never reaches `main`.
- Given the baseline and the lock-wait fixture, when the runner applies them as `portfolio_migrator`, then the baseline applies, the lock-wait migration reports `lock_timeout` within the timeout, and `portfolio_api` cannot run DDL.
- Given the generated-column fixture and the committed types, when CI regenerates types on 18 and 17, then any difference fails the job, and an insert into the STORED column does not type-check.
- Given a `CREATE INDEX CONCURRENTLY` migration, when applied, then it runs outside a transaction and its failure is reported and not recorded.

## Implementation Notes

- Branch `story/1-7-real-postgresql-harness-and-migrations` created from `main` at `4a84421af38958feebeb104a775dbeef12755ec1`, and the Story 6.1 closure committed by the orchestrator before implementation: `66ae5db` (`docs(bmad): close story 6.1 as done with merge and ci evidence`). Evidence was confirmed with `git rev-parse 4a84421`, `gh pr view 19`, `gh run view 43490660534` (main, all four jobs successful) and PR run `43490089927`, and the `story-6-1-closure-pending` memory is deleted. Do not redo or amend it. `baseline_revision` is that closure commit, so the review diff covers only Story 1.7. The Story 1.7 work stays uncommitted and unstaged until the Owner authorizes the Git phase.
- Docker Engine confirmed ready (`docker info`: Docker Desktop, server 29.6.1).
- **Versions.** `pg` 8.23.1, `kysely` 0.29.8 (the Stack row; 0.29.9 exists but was not adopted without a Stack change), dev `@types/pg` 8.23.1 and `kysely-codegen` 0.20.0. None requests an install script, so `allowBuilds` is unchanged. Images: `postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42` (the Stack's 18.6; 18.7 was published on 2026-11-12 and is not adopted here) and `postgres:17.12@sha256:dbb9623d5121b5d2c2c9e2fba56e40193cbb3510d4af7f035b1ab1823aff3205` (latest 17.x), both multi-arch index digests, the same in CI and README.
- **Decision 3 reproduction (PostgreSQL 18.6, kysely-codegen 0.20.0, before any override).** For `total_cents integer GENERATED ALWAYS AS (price_cents * quantity) STORED` (`attgenerated = 's'`, `atthasdef = t`), kysely-codegen emitted `total_cents: Generated<number | null>;` (with `NOT NULL`: `Generated<number>`), i.e. `ColumnType<T, T | undefined, T>`: an insert or update that writes the column type-checks, while PostgreSQL rejects it (428C9). kysely-codegen decides `Generated` only from `column_default`/`atthasdef` and never reads `attgenerated`. So the smallest override was added: `{"columns":{"fixture_generated.total_cents":"GeneratedAlways<number>"}}` plus `--custom-imports {"GeneratedAlways":"kysely"}` (without it the override references an unimported type). The fixture column is `NOT NULL` so the override needs no `| null`. Side observation, not in scope: a `GENERATED ALWAYS AS IDENTITY` column is also emitted as `Generated<…>` (insertable in the types, rejected by PostgreSQL); no override was added for it.
- **Type check results.** With the override, `tsc` reports the insert and the update of `total_cents` (the `@ts-expect-error` lines in `types.integration.test.ts`), and both also fail at run time with 428C9 as `portfolio_api`. Mutation check: reverting the override to `Generated<number>` makes `pnpm typecheck` fail (two unused `@ts-expect-error`) and `kysely-codegen --verify` fail on PostgreSQL 17. A further test asserts the override is still needed (codegen alone still prints `total_cents: Generated<number>;`), so a fixed kysely-codegen release would surface. PostgreSQL 17.12 produced the same output as 18.6.
- **Choices the plan left open.**
  - Fixture migrations are numbered from 9001 and copied into a temporary directory beside the product migrations (`migrationsWith`), so they always sort after product files and never reach `apps/api/migrations`. The fixture types are generated with `--include-pattern public.fixture_*`, the product types with `--exclude-pattern portfolio_migrations.*`; codegen introspects as `portfolio_migrator`.
  - The ledger is `portfolio_migrations.applied (name, checksum, applied_at)`, created by the runner after the role check and lock. Dotfiles in a migrations directory are ignored; any other entry must be a regular file named `NNNN_snake_name.sql`, and a repeated number is rejected.
  - The lock key is `hashtextextended('portfolio_migrations', 0)`, taken with `pg_try_advisory_lock`. Runner sessions carry `application_name = portfolio-migrate`, which the cleanup checks look for in `pg_stat_activity`.
  - CLI exit codes: `0` applied or up to date, `1` run failed, `2` configuration missing or invalid. `MIGRATION_LOCK_TIMEOUT` and `MIGRATION_STATEMENT_TIMEOUT` must match `^[1-9][0-9]*(ms|s|min|h)$` (so `0`, which disables a timeout, is refused) and are checked before connecting. `describeTarget` reads user, host and database from a non-connecting `pg.Client`, so query parameters that override the URL authority are what gets logged. The CLI runs the compiled `dist/adapters/db/migrate.js` (`migrate` script), so `test:integration` builds `apps/api` first; it applies `apps/api/migrations`, resolved from the module location.
  - Roles are bootstrapped once in Vitest `globalSetup` (`test-harness.ts` `setup`), which also checks the URL, so an unset or non-loopback variable fails the whole run before any test connects. `setup` retries the first connection for up to 15 s because the official image restarts once after initdb.
  - `db:types` (`DB_TYPES_WRITE=1`) runs `types.integration.test.ts` in write mode instead of `--verify`. Both generated files are excluded from Prettier and ESLint, since `--verify` compares them exactly (ignoring only leading and trailing whitespace) and the empty product `interface DB {}` would trip `no-empty-object-type`.
  - The CI service port is `127.0.0.1:5432:5432` (loopback only). This syntax is passed through to `docker run -p`; it has not yet run on GitHub (no push without Owner approval).
  - `TEST_DATABASE_ADMIN_URL` is set in the workflow as `postgres://postgres@127.0.0.1:5432/postgres`: a password-less, trust-auth, loopback URL for a throwaway service, read as compatible with "no URL, password or other secret is committed". gitleaks finds nothing in the diff.
  - Role check: the runner refuses unless `session_user` equals `current_user`, so a superuser connecting with `-c role=portfolio_migrator` (which could `SET ROLE` back) is refused, naming the session role.
  - Timeouts are set once before the ledger DDL and again before each file, so a file that runs `SET statement_timeout = 0` or `RESET ALL` cannot disable them for later files.
  - A migration must not change session settings (timeouts, role, `RESET ALL`), call advisory-lock functions, use `DISCARD`, or contain transaction control; this is a documented review rule, not detected by the runner.
  - `PRODUCT_OVERRIDES` (empty) in `types.integration.test.ts` is passed to the product codegen run when non-empty; a test fails, naming the column, for any product `STORED` column without an entry.
  - `REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC` is a provisioning step (harness for tests, epic 4 for real environments), not part of the baseline; the runtime-role `CREATE TEMP TABLE` test checks that step.
  - The CI health check is `pg_isready -h 127.0.0.1 -U postgres`, so it tests TCP rather than the Unix socket the image's temporary initdb server also answers.

**Owner build-review decisions (2026-11-14):**
- (1) The password-less loopback URL `postgres://postgres@127.0.0.1:5432/postgres` is acceptable in CI and README; it carries no credential. README now says which URLs are secret (a password or a real server) and which are not. Runtime logs keep the sanitized `user@host/db` target and never show passwords or credential-bearing URLs.
- (2) Loopback-only is necessary but not sufficient (an SSH tunnel can expose a remote server on localhost). Correction implemented: `assertExpectedCluster` in `test-harness.ts` runs before every role change (`setup`), `CREATE DATABASE` (`createTestDatabase`) and `DROP DATABASE` (`dropTestDatabase`), and refuses, fail-closed, a server holding any database other than `postgres`, `template0`, `template1` and `pf_test_*`; a failed inspection throws before anything changes. The integration test "harness cluster preflight" creates an unexpected database and shows `setup`, `createTestDatabase` and `dropTestDatabase` all refuse, the database list is unchanged and a role attribute `setup` would reset (`portfolio_api` `CREATEDB`) is untouched. Because that test briefly creates a refused database, `vitest.integration.config.mts` sets `fileParallelism: false` (suite ~6.6 s). Mutation check: without the call in `setup` the test fails. The check does not prove a server disposable.
- (3) The CLAUDE.md import guidance under "Frontend conventions" does not apply to `apps/api`; the relative `./fixtures/fixture-database.js` import stays.
- (4) Git phase approved once the correction passes on PostgreSQL 18 and 17 and the local verification: commit, push, open the normal PR, keep `66ae5db`; no merge before the Owner's own PR review.
- (5) The deliberately failing CI test is not approved. Not in this PR: first the normal Integration matrix must pass on 18 and 17 in GitHub Actions; then a separate temporary procedure that keeps the failing commit out of `main` history is proposed and needs explicit approval.

**Completion (2026-11-14):**
- **PR #20** (`story/1-7-real-postgresql-harness-and-migrations`, commits `66ae5db` (Story 6.1 closure), `0a34be6`, `77be708`, `616f8d2`): PR run `43530186028` on head `616f8d21c640141bc6b8af89b350d64bd3079c44`, with all six jobs successful: Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18) and Integration (PostgreSQL 17). Merged with the Owner's explicit approval, after an independent PR review, on 2026-11-14 (00:16 UTC) as merge commit `b150565b0cb95d2f5e8ad5bd07d79b09a328d57c` (`feat(api): merge real-postgresql test harness and migration runner (#20)`).
- **Negative CI (AC1, CI half):** draft PR #21 (`verify/1-7-integration-red`, base the story branch, never `main`) carried one injected failing integration test in commit `626ae7c235dcb0f45d71ef2c6e073830b72656de`. Its run `43532026470` failed only the two Integration jobs, each with 1 failed and 57 passed; Checks, Tokens, Browser and accessibility and Secret scan passed. The PR was closed unmerged, its branch deleted, and the commit is not reachable from `main` or any branch.
- **`main`:** the `push` run on `b150565`, `43533057060`, succeeded in all six jobs.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub.
- **Owner:** authorized marking Story 1.7 `done` on this evidence (Story 1.9 Owner Decision 4), with the closure recorded as its own commit in the Story 1.9 PR under the CLAUDE.md Branches rule.
- **Carried forward:** the deferred-work entries from the Review Triage Log (epic 4 provisioning and connection obligations, function and identity defaults, service-image pin checking).
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

## Review Triage Log

Lenses: `quick` (Q, pinned) and the Owner-required independent review (I), both inspection-only and run in parallel on the same diff. Verdicts by the orchestrator, who reproduced the role-switch bypass on the local PostgreSQL 18.6 container (`PGOPTIONS='-c role=portfolio_migrator'` as `postgres`: `current_user` portfolio_migrator, `rolsuper` false, then `SET ROLE postgres` succeeds).

| # | Source | Finding | Verdict | Route | Evidence / outcome |
|---|---|---|---|---|---|
| 1 | I | Role check reads only `current_user`; a superuser session started with `-c role=portfolio_migrator` passes and a migration can `SET ROLE` back to superuser | medium | patch | Reproduced. Fixed: `session_user` must equal `current_user`; integration test with `options: "-c role=portfolio_migrator"`. |
| 2 | I | Timeouts set once per session; a migration's `SET statement_timeout = 0`/`RESET ALL` disables them for later files | medium | patch | Standard PostgreSQL behaviour. Fixed: timeouts re-applied before every file; `timeout-reset` fixture test (57014 under 5 s); README review rule now forbids session-setting changes, advisory-lock functions, `DISCARD` and transaction control. |
| 3 | Q, I | Concurrent-run `runnerSessions(db) === 1` read once; the closed runner's backend can linger, and a 1 s fixture can finish first | medium | patch | The harness's own `assertRunnerReleased` polls for this. Fixed: poll with a deadline, `pg_sleep(2)`, `first` always awaited. |
| 4 | Q, I | Owner Decision 5 asks for cleanup proof on every error path; `unrecorded` and a non-`MigrationError` after the lock were untested; "rejects promptly" checked no time | medium | patch | Verified by grep. Fixed: `DROP SCHEMA portfolio_migrations CASCADE` no-transaction test (`unrecorded`), missing-directory test (ENOENT), both with `assertRunnerReleased`; elapsed < 5 s. |
| 5 | I | Long-statement test would pass at ~30 s if the 500 ms override were ignored (fixture 30 s, default 30 s) | low | patch | Fixed: elapsed < 5 s asserted. |
| 6 | Q, I | Invalid timeout variables exit 1 (not the documented 2); `0` silently disables a timeout; "PostgreSQL interval" wording is wrong | medium | patch | Fixed: `^[1-9][0-9]*(ms\|s\|min\|h)$` checked before connecting, exit 2 naming the variable; four CLI cases; wording "duration with a unit". |
| 7 | Q, I | `describeTarget` prints the URL authority, but `?host=`/`?user=` override what pg connects to | low | patch | Verified in pg-connection-string. Fixed: values read from an unconnected `pg.Client`; unit test. |
| 8 | I | STORED-column protection covers only the fixture; a product STORED column would get insertable `Generated<T>` and `--verify` would pass | medium | patch | Fixed: `PRODUCT_OVERRIDES` (empty) and a test that every live product `attgenerated = 's'` column has an entry (implementer checked it fails on a temporary STORED column). |
| 9 | Q, I | "No TEMP" for `portfolio_api` holds only through the harness's database-level revoke, not the baseline; README overclaimed | medium | patch + defer | A database-level revoke in the baseline would constrain epic 4's ownership model, so the migration is unchanged. README Roles and the TEMP test now name it a provisioning step; epic 4 obligation in deferred-work. |
| 10 | Q | migrator.ts header points to a nonexistent README section | low | patch | Fixed. |
| 11 | I | `pg_isready` without `-h` answers on the socket during the image's temporary initdb server | low | patch | Fixed: `-h 127.0.0.1`. `waitUntilReady` already covered the window. |
| 12 | I | README/`.prettierignore` say `--verify` is byte for byte; kysely-codegen's DiffChecker trims both sides | low | patch | Verified by the reviewer in kysely-codegen source. Wording fixed. |
| 13 | Q, I | `./fixtures/fixture-database.js` import vs the CLAUDE.md Imports rule (written under "Frontend conventions") | low | defer | Whether the rule applies to `apps/api` is ambiguous; resolving it edits CLAUDE.md or adds an alias convention (Owner). Deferred-work entry. Owner (build review): the rule does not apply to `apps/api`; the import stays. |
| 14 | Q | CI `TEST_DATABASE_ADMIN_URL` (and README examples) commit a URL, and job-level `env` prints it in step logs, against "No URL, password or other secret is committed or logged" | low | Owner question | The URL is password-less, trust-auth, loopback, for a throwaway service; gitleaks finds nothing. The frozen boundary has two readings (URL as a secret, or any URL). Owner (build review): approved; README clarified which URLs are secret. |
| 15 | I | Loopback is not throwaway: an SSH tunnel or port-forward to a real server on 127.0.0.1 passes the guard, and `setup` alters the two roles there | medium (unverified use) | Owner question | The frozen boundary defines safety as loopback-only; a stronger positive check (for example refusing when non-test databases exist) would extend the intent. Owner (build review): correction required. Implemented as `assertExpectedCluster` with a focused integration test (see the Owner build-review decisions). |
| 16 | I | Superuser-role membership, transaction-mode poolers, missing client connect timeout, function `EXECUTE` default, `IDENTITY ALWAYS` typing | low–medium | defer | Later-story or deployment concerns (epic 4 / first function or identity-write story). Deferred-work entries. |
| 17 | I | `check:workflows` does not enforce digest pinning of service images | low | defer | Pre-existing tool scope (recorded in the Code Map). Deferred-work entry. |
| 18 | Q, I | AC1 (CI half) and AC3 (CI on 18 and 17) not yet met: the job, its loopback port syntax and the PR red-check have never run on GitHub | — | resolved | Not a code defect; needed a push with separate Owner approval. Resolved 2026-11-14: PR run `43530186028` and `main` run `43533057060` passed the Integration jobs on 18 and 17, and negative-CI PR #21 run `43532026470` failed both Integration jobs on the injected test only (see Completion). |
| 19 | I | A transactional failure is reported "rolled back" even when a dropped connection leaves `COMMIT`'s outcome unknown | low | reject | Rare; the ledger row shares the transaction, so a rerun stays correct; the fix adds a branch. |
| 20 | I | Role memberships not reset by the harness on a reused local server | low | reject | Affects only reused local servers; fix adds guards. |
| 21 | I | pg fills unset fields from `PG*` variables, so the harness reads more than `TEST_DATABASE_ADMIN_URL` | low | reject | The host is always passed explicitly, so the loopback guard holds; fix adds complexity. |
| 22 | I | A test database leaks if the `REVOKE` after `CREATE DATABASE` fails | low | reject | Not destructive; unlikely. |
| 23 | I | Running Vitest directly without the build tests a stale CLI | low | reject | `pnpm test:integration` always builds first. |
| 24 | I | `kysely` is a runtime dependency used only by tests and types so far | false | reject | The plan's Code Map adds it as a runtime dependency for the API's queries. |
| 25 | I | pg's parsed `?application_name=` overrides `portfolio-migrate` | low | reject | Requires a deliberately odd URL; only weakens the test-side session lookup. |

## Design Notes

- **Layout:** all DB code lives in `apps/api/src/adapters/db/`, so imports stay `./`. `apps/api` runs `tsc` output on Node, where a tsconfig `@/*` alias does not resolve. An `apps/api` alias convention waits until code needs one.
- **No `Migrator`:** Kysely's `Migrator` takes TS migrations and one transaction mode for the whole run, while AD-3 needs SQL files with per-file non-transactional steps.
- **Single statement:** PostgreSQL rejects a multi-statement `CONCURRENTLY` file by itself (an implicit transaction block, 25001), so no SQL parser is needed.
- **Role bootstrap** (harness only, as the admin): roles `NOSUPERUSER NOCREATEDB NOCREATEROLE`; the database is owned by the migrator; `REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC`.

## Verification

**Commands:**
- `docker info` -- engine ready (start Docker Desktop with `open -a Docker` if not).
- Full CLAUDE.md gate plus `pnpm test:integration` against the local PostgreSQL 18 and 17 containers -- all pass on both.
- `pnpm --filter @portfolio/api build && ls apps/api/dist` -- no test or harness files.

**Results (final tree after the review patches and the Owner's harness correction, run by the orchestrator, 2026-11-14, Node 26.13.0):**
- `docker info` -- Docker Desktop, server 29.6.1, ready.
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm test:e2e` with `TEST_DATABASE_ADMIN_URL` on the local PostgreSQL 18.6 container -- exit 0: unit 727 passed (16 files), integration 57 passed (2 files, run one at a time), build regression 2 passed, Playwright 98 passed.
- `pnpm test:integration` on the local PostgreSQL 17.12 container -- 57 passed. Before the harness correction, three further back-to-back runs on 18.6 passed 56 each. After all runs both servers hold only `postgres`, `template0` and `template1`, and `portfolio_api` is `NOCREATEDB`.
- Harness preflight mutation check (reverted): without `assertExpectedCluster` in `setup`, the "harness cluster preflight" test fails (`setup()` resolves instead of rejecting).
- `ls -R apps/api/dist` -- `server.js`, `adapters/db/{database,migrate,migrator}.js` only.
- Red checks (reverted): an injected `expect(1).toBe(2)` integration test makes the suite exit 1 (AC1, local half); an unset or non-loopback `TEST_DATABASE_ADMIN_URL` exits 1 before connecting. The implementer's mutation checks (skipping `client.end()` fails 17 tests; reverting the override fails `pnpm typecheck` and `--verify`; a temporary product STORED column fails the `PRODUCT_OVERRIDES` test) ran on earlier trees and were not repeated.
- `gitleaks stdin --redact` over the full diff since `baseline_revision`, new files included -- no leaks.
- Not run: the CI `integration` job and the injected failing test on the PR (AC1, second half; AC3 in CI), which need a push with separate Owner approval.

## Owner Learning Summary

_AI-generated learning material (Definition of Done item 11). The Owner does not rewrite or approve it._

### 1. What was implemented

- `apps/api/migrations/0001_baseline.sql`: the first migration. No tables; it locks down the `public` schema and sets the default privileges that will give the API runtime role DML on every future table.
- `apps/api/src/adapters/db/migrator.ts`: a small migration runner on the `pg` driver. `migrate.ts` is its command-line entry point (`pnpm --filter @portfolio/api migrate`).
- `apps/api/src/adapters/db/test-harness.ts`: test-only code that creates roles and throwaway databases on a local PostgreSQL and checks it is safe to do so.
- Tests: `migrator.test.ts` (pure logic, in `pnpm test`), `migrator.integration.test.ts` (every scenario of the plan's matrix against real PostgreSQL, plus the CLI as a child process), `types.integration.test.ts` (DB types against the live schema).
- `database.ts` (product DB types, empty for now) and `fixtures/fixture-database.ts` (types for a test-only table with a STORED generated column), both generated by kysely-codegen.
- CI: a new `integration` job that runs the suite on PostgreSQL 18 and 17 as service containers.

### 2. How it works

**Two roles, two jobs.** `portfolio_migrator` owns the database and runs DDL. `portfolio_api` is what the API will use at runtime: it can read and write rows but cannot create, alter or drop anything. The trick that connects them is *default privileges*: `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO portfolio_api` means every table the migrator creates later automatically gets those grants, so no migration has to remember a `GRANT`. In PostgreSQL 15+, the `public` schema belongs to whoever owns the database (`pg_database_owner`), which is why the migrator, as owner, may `REVOKE ALL ON SCHEMA public FROM PUBLIC`.

**A run, step by step.** The runner opens one connection and:

1. checks the session is `portfolio_migrator` and not a superuser, so a misconfigured deploy cannot run migrations with god rights or with the API's credentials. Both `session_user` (who logged in) and `current_user` (whose privileges apply now) must be the migrator: a superuser can log in and switch with `-c role=portfolio_migrator`, and could then `SET ROLE` back to superuser in the middle of a migration;
2. calls `pg_try_advisory_lock(...)`. An advisory lock is a named mutex inside PostgreSQL. It is *session-level*, so it lasts across the transactions of the run and dies with the connection. "Try" means a second runner fails immediately instead of queueing behind the first;
3. sets `lock_timeout` (how long a statement may wait for a table lock) and `statement_timeout` (how long it may run), and sets them again before every file, because a migration that runs `SET statement_timeout = 0` would otherwise switch them off for every later file;
4. validates file names, checksums and order against `portfolio_migrations.applied` before running anything;
5. applies each pending file, then in `finally` unlocks and closes the connection, whatever happened.

**Why `lock_timeout` matters most.** An `ALTER TABLE` needs an `ACCESS EXCLUSIVE` lock. If a long query holds the table, the `ALTER` waits, and *every query that arrives after it queues behind the waiting `ALTER`*, so the whole API stalls even though the migration has not started. With `lock_timeout = 5s`, the migration gives up with SQLSTATE 55P03 instead. The test reproduces this: one session holds `ACCESS EXCLUSIVE`, and the runner fails within about the 500 ms test timeout.

**Transactional files** run as `BEGIN; <file>; INSERT INTO ledger …; COMMIT`. PostgreSQL has transactional DDL, so a failing second statement rolls back the first one *and* the ledger row: the file is either fully applied and recorded or not at all.

**Non-transactional files** exist because some operations refuse to run in a transaction, notably `CREATE INDEX CONCURRENTLY`, which builds an index without blocking writes. The runner runs such a file on its own, then writes the ledger row. That is two separate steps, so it is not atomic, and the runner says so rather than pretending otherwise.

**Types from the database.** kysely-codegen connects to a freshly migrated database and writes TypeScript interfaces for its tables. With `--verify` it compares instead of writing, and the test fails on any difference. The schema is the source of truth, and the types follow it.

### 3. Why this approach

- **A hand-written runner instead of Kysely's `Migrator` or a framework.** Kysely's `Migrator` runs TypeScript migrations with one transaction mode for the whole run; AD-3 wants reviewed `.sql` files with per-file non-transactional steps. The runner is about 400 lines including comments, and every behaviour is pinned by a test.
- **Real PostgreSQL instead of mocks.** Every interesting behaviour here (lock waits, timeouts, `CONCURRENTLY`, permission errors, generated columns) is PostgreSQL's, not ours. A mock would test our assumptions about PostgreSQL rather than PostgreSQL.
- **CI service containers instead of Testcontainers** (Owner Decision 1). Fewer dependencies; locally the same digest-pinned image runs with `docker run`.
- **Why types derive from the DB.** Hand-written types drift silently: a column becomes nullable, the types still say `string`, and the bug appears at run time. Generating from the live schema, and failing CI on any difference, makes the database the single truth.
- **Expand/contract** (a review rule, not enforced by the runner). During a deploy, the old API version keeps running against the new schema. So a migration only *adds* (a nullable column, a new table) in one release, and the *contract* step (drop the old column) waits for a later release, once no running code uses it. That is also why there are no down migrations: rollback is a new forward migration.
- **Two PostgreSQL versions.** 18 is the target, and 17 stays tested while it is an approved fallback (Owner Decision 2), so a PostgreSQL 18-only feature cannot slip in unnoticed.

### 4. Important details and pitfalls

- **Generated columns and kysely-codegen (Decision 3).** kysely-codegen 0.20.0 types a `STORED` generated column as `Generated<T>`, which TypeScript lets you insert, while PostgreSQL rejects the write. The fixture therefore overrides it with Kysely's `GeneratedAlways<T>`. Tests prove the override points at a real `STORED` column, that it is still needed, and that both the compiler and PostgreSQL reject a write. When epic 5 adds the first product STORED column (Content State, AD-4), it needs the same override in `database.ts`'s codegen options.
- **Non-transactional recovery is manual.** A failed `CREATE INDEX CONCURRENTLY` leaves an `INVALID` index; a crash between the statement and the ledger row leaves an unrecorded change, and the next run fails with "already exists". README "Migrations" gives the recovery steps. The runner deliberately does not guess.
- **One statement per non-transactional file.** If such a file has two statements, PostgreSQL wraps them in an implicit transaction and rejects `CONCURRENTLY` (25001). This is safe, but it means "split it into two files".
- **Migrations must leave the session alone.** A `COMMIT` would end the runner's transaction early and break atomicity; `SET ROLE`, `RESET ALL`, `DISCARD` or advisory-lock calls would interfere with the runner's own role, timeouts or lock. Review catches these, not the runner (the timeouts are re-set before each file as a safety net).
- **No `TEMP` for the runtime role is a provisioning step.** PostgreSQL grants `TEMP` on every new database to `PUBLIC`; the baseline does not revoke it. The test harness does, and the epic 4 deployment stories must, or `portfolio_api` can create temporary tables.
- **Never edit an applied migration.** Its checksum is recorded; an edited file stops every later run.
- **Harness safety.** The tests create roles and drop databases, so the harness accepts only a loopback URL without query parameters, refuses a server holding any database other than `postgres`, `template0`, `template1` and `pf_test_*` before it changes a role or creates or drops a database (a loopback URL can still be an SSH tunnel to a real server), and only drops databases named `pf_test_<12 hex>`. That check refuses a server that visibly holds other data; it does not prove a server disposable. The URL is never logged; logs show `user@host/db`.
- **Trust auth is a local and CI convenience only.** It works because the server is throwaway and bound to `127.0.0.1`. Real environments get passwords or other credentials per role, which epic 4 provisions.

### 5. Verification

Locally on PostgreSQL 18.6 and 17.12, on the final tree: all 57 integration tests on both versions, the full CLAUDE.md gate, and red checks (an injected failing test, an unsafe URL, a runner that skips closing its connection, a removed type override, a harness without its cluster preflight), each of which failed as intended and was reverted. **Still unverified:** the CI `integration` job has not run on GitHub yet, including the loopback port syntax of the service container. A deliberately failing test in CI is not part of this PR: the Owner approves a separate procedure only after the normal matrix passes, so that the failing commit never becomes reachable from `main`. CI is advisory on this repository, so "a failing test blocks the PR" means a red check, not an enforced merge block. Staging and production roles and the deploy-time migration step are epic 4.
