---
title: 'Tracer: create and read a Draft Project'
type: 'feature'
ticket: '2'
created: '2026-11-17'
status: 'done'
baseline_revision: 'f9ec807da8a92dda2f7adb29108a1ed2f9535a61'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'independent-data-integrity']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The API has a fail-closed frame (5.1) but no content tables and no data endpoint. Every lifecycle story (Save, Pending Changes, Discard, Publish) builds on the first content migration, so its shape, its generated Content State and its privileges must be right before anything else writes to it.

**Approach:** One transactional migration `0002` creates the `site_state` singleton (`db_epoch`), the `content_item` supertype (Working Copy columns, `edit_version`, `first_published_at`, STORED generated `content_state`, LC checks) and the `project` subtype, with least-privilege grants for `portfolio_api`. `POST /api/projects` validates with `projectSaveSchema` before touching the database, then inserts both rows in one transaction; `GET /api/projects/:id` reads them back. Both answer with the item, its generated Content State and a strong ETag from `db_epoch` and `edit_version`. Production registers both routes as `owner` (401 before lookup). The test root reaches the same handlers over HTTP. Story 5.1's `done` closure rides in this PR as its own `docs(bmad)` commit.

## Owner Decisions (2026-11-17, planning)

1. **Story 5.1 closure approved** as a separate `docs(bmad)` commit, first on the Story 5.2 branch, using evidence re-verified with `gh` and `git`. No standalone docs PR. Do not redo Story 5.1 implementation or verification.
2. **Live pointer now (Option A).** `0002` adds `live_revision_id`, held NULL by a guard check until 5.5 introduces `published_revision`, together with the final four-state Content State expression and the LC-1/LC-2 checks. Published states are unreachable through valid records in 5.2. The full expression is tested only in an isolated, rollback-only migrator scenario. API behaviour stays limited to Draft, and nothing may imply that published lifecycle functionality exists. Make no claim about what 5.5's migration will need (table rewrite or not). 5.5 verifies its own constraints and dependencies.
3. **Test composition root (Option A).** The test root reuses the same create/read handler functions on test-only `public` routes under `/__test/api/projects`. Production routes stay `owner`. No test authenticator, runtime bypass, environment-controlled security override or alternate production behaviour.
4. **Contracts (Option A).** Add `CONTENT_STATES`/`contentStateSchema`, `projectItemSchema` and `fieldErrorSchema`. Field errors are `{ path: (string | int)[], message }`, supporting nested paths and numeric array indices. PostgreSQL bigint IDs travel as decimal strings. Extend shared contracts only: previously approved schemas stay unchanged, and the ProblemCode registry is not duplicated.
5. **Keep the full plan.** The first migration and its create/read slice stay together.
6. **`saved_from` deferred** until a meaningful source exists. No fabricated audit identity or metadata.
7. **Plan approved: approve and stop** (`ready-for-dev`). Build runs in a separate session.

**Owner Decisions (2026-11-17, build review; renegotiated by the Owner, added here at the Owner's request):**

8. **Native Node.js package imports.** `apps/api` uses `package.json#imports` with one alias, `#api/*`, for cross-directory imports; same-directory imports stay `./`, with explicit `.js` extensions. No tsconfig `paths` as a runtime-incompatible alias, no `tsconfig-paths`, module-alias packages, bundlers or custom loaders; cross-package boundaries unchanged. CLAUDE.md documents the `apps/api` convention (not an exception for `../`). Applied to the Story 5.2 modules and the existing `apps/api` imports, nothing outside the API. A material tooling incompatibility stops the work for an Owner decision instead of workaround infrastructure.
9. **Database privileges hardened as reviewed.** `portfolio_api` keeps column-level INSERT on the Project-creation columns, the SELECTs create and read need, no UPDATE or DELETE on `content_item`, no id or identity-sequence control, and no write to `site_state` or the lifecycle columns; database-level privilege tests stay. No UPDATE grant ahead of Story 5.3. Recorded for Save: `edit_version` must never be rewound or set arbitrarily once UPDATE is granted; Story 5.3's concurrency logic is not implemented now.
10. **Scope unchanged.** Local commits authorized for the Story 5.2 work; the Story 5.1 closure `f9ec807` stays unchanged. No push, PR, merge or `done` without separate approval.

## Boundaries & Constraints

**Always:**
- Migration `0002` is hand-written SQL, transactional, applied by the existing runner as `portfolio_migrator`. All application queries run as `portfolio_api`. The generated column is written `GENERATED ALWAYS AS (...) STORED` explicitly. No PG18-only feature (no `uuidv7()`, virtual columns, `OLD`/`NEW` in `RETURNING`).
- Content State is computed only by the database. Application code never writes, derives or defaults it; it only reads `content_state`.
- Validation runs before any database call. A rejected request opens no connection and writes nothing.
- Create is one transaction: either the `content_item` row, its `project` row and `edit_version = 1` all exist, or nothing does.
- The ETag is read in the same statement or transaction as the item, so `db_epoch` and `edit_version` describe one snapshot.
- Instants come from the database clock (`now()`), never the app clock.
- Request bodies and stored content never reach a log line (5.1 logging contract).
- The 5.1 frame is unchanged: no authenticator, identity, policy override, env flag or argument. Production registers the project routes only as `owner`.

**Never:**
- Save/update, list, Pending Changes, Discard, Publish, Unpublish, Delete, slugs, references, `published_revision`, `content_version`, `saved_from`, If-Match handling (428/412), lock ordering or 503 mapping.
- CMS UI, authentication, export authorization, the render-model builder.
- Changes to existing contract shapes (`projectSaveSchema`, `problemDocumentSchema`, `PROBLEM_CODES`), the migration runner, the test harness's safety checks or CI workflows. No new dependency.
- Re-validating stored content on read (a later rule change must never make an existing Draft unreadable).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Create, incomplete Draft | Test root, `POST` `{"body":{},"governance":{}}` or some fields | 201, `ETag`, `Location`, `Cache-Control: no-store`; body `{ id, contentState: "draft", body, governance }` deep-equal to the input | No error expected |
| Create, full valid body | Every body field, rich text, Ukrainian and emoji text, Commercial + `ndaSensitive: true` | 201; read-back deep-equal to the input | No error expected |
| Read | `GET` existing id | 200, same body and same ETag as the create response, `no-store` | No error expected |
| Read, missing or malformed id | Unknown id; `abc`, `0`, `-1`, `01`, over int8 max | 404 `not_found`; a malformed id opens no connection | Handler check before the query |
| Save-tier violation | Unknown key at any level, wrong type, title over 200, forbidden code point, Commercial without `ndaSensitive: true`, duplicate technology, missing `body` or `governance`, JSON array or `null` | 422 `validation_failed` with `errors: [{ path, message }]`; zero connections; zero rows | Zod `safeParse` in the handler |
| Malformed or wrong-type body | Broken JSON, empty JSON body, `__proto__` key; `text/plain` body | 422 `validation_failed` (no `errors`); 415 | 5.1 error handler |
| Failure mid-create | `project` insert fails (INSERT revoked in the test DB) | 500 `internal_error`; no `content_item` row remains | Transaction rollback; 5.1 error handler |
| Production wiring | Same requests to `/api/projects` (valid, malformed, existing and missing ids), DB reachable with a seeded Project | Identical 401 `unauthenticated` problem+json; no pool connection | 5.1 guard |

</frozen-after-approval>

## Code Map

- `apps/api/migrations/0001_baseline.sql` -- default privileges give `portfolio_api` SELECT/INSERT/UPDATE/DELETE on every new table. `0002` narrows them with REVOKE. Never edit `0001` (the checksum ledger refuses edited files).
- `apps/api/src/adapters/db/migrator.ts` -- `migrate`, `MIGRATOR_ROLE`. No change.
- `apps/api/src/adapters/db/test-harness.ts` -- `createTestDatabase()`, `db.as(role)`, `db.url(role)`, `db.admin()`, `migrationsWith()`, `query()`, `API_ROLE`. Reuse; no change.
- `apps/api/src/adapters/db/database.ts` -- generated, currently `DB {}`. Regenerate with `pnpm --filter @portfolio/api db:types`. Never hand-edit.
- `apps/api/src/adapters/db/types.integration.test.ts:46` -- `PRODUCT_OVERRIDES` gets `"content_item.content_state": "GeneratedAlways<string>"`. Line 173: run the "live STORED NOT NULL" check for product overrides too.
- `apps/api/src/adapters/db/fixtures/generated-column/` -- reference for STORED syntax and the `428C9` refusal test pattern.
- `apps/api/src/adapters/db/client.ts` -- `createDatabase(url)` → `{ db: Kysely<DB>, pool, destroy }`. pg returns `int8` as a string; keep `id` and `edit_version` as strings end to end.
- `apps/api/src/adapters/http/problem.ts:37` -- `sendProblem`, `PROBLEM_CONTENT_TYPE`. Malformed JSON, `__proto__`, 413 and 415 are already mapped. The `onSend` backstop passes a schema-valid problem with extension members byte-identical.
- `apps/api/src/adapters/http/policies.ts` -- `config.policy` per route. Do not change.
- `apps/api/src/production.ts:45` -- `productionRoutes` registers routes under `/api`. Add the project routes there.
- `apps/api/src/testing/test-app.ts:289` -- `buildTestApp` (production routes plus `/__test` probes). Add the public project routes.
- `apps/api/src/route-policies.test.ts:24-44,128,145-156` -- `PRODUCTION_PUBLIC`, `TEST_PUBLIC` and the test-root expected set. Its 401 loop covers new production routes automatically.
- `apps/api/src/adapters/http/policies.integration.test.ts:44` -- pattern for a real-PG app as `portfolio_api`, a seeded row and the `pg.Pool.prototype.connect` spy.
- `packages/contracts/src/project.ts` -- `projectSaveSchema`, `ProjectSave`, `projectBodySchema`, `projectGovernanceSchema`, `PROJECT_BODY_SCHEMA_VERSION`. Reuse; do not change. `safeTextSchema` already rejects U+0000 and lone surrogates, which jsonb or UTF-8 encoding would otherwise reject or alter.
- `packages/contracts/src/index.ts` -- named re-exports. Add the new ones.
- Commit `a7bc6a5` -- template for the 5.1 closure (plan Completion block plus contribution-log entry).

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.1 closure**, on branch `story/5-2-tracer-create-read-draft-project` from `main` at `8bb1e2794b8e70f88cac57d25a96bf2c5d41449f`. Re-confirm first with `gh pr view 24`, `gh run view 43743372849 43743891671` and `git log -1 --format=%P 8bb1e27` (expected parents `8b0338f`, `774f059`). In the 5.1 plan: `status: 'done'` and a Completion block in `a7bc6a5`'s format. It records PR #24 (head `774f05969c6e36d7a3039159d58f04ba9ab27d32`, PR run `43743372849`, seven jobs green), the independent review of PR #24 with the resolved `routePolicyTable()` finding (Review Triage Log row 27, fixed in `4e271f2`; GitHub itself shows no review objects or comments, so cite the plan), the three residual risks as accepted by the Owner, the merge on 2026-11-15 17:56:18 UTC as `8bb1e2794b8e70f88cac57d25a96bf2c5d41449f`, `main` run `43743891671` (seven jobs green), the branch deleted, Owner authorization 2026-11-17 and effort not reported. Add a `### 2026-11-17: Completion` entry under Story 5.1 in `docs/contribution-log.md`. Then delete the `story-5-1-closure-pending` memory and its `MEMORY.md` line. `baseline_revision` = this commit.
- [x] `apps/api/migrations/0002_content_item_project.sql` -- the schema in Design Notes, with a header comment naming AD-3/AD-4/AD-5 and LC-1..LC-3.
- [x] `apps/api/src/adapters/db/database.ts`, `types.integration.test.ts` -- regenerate the types, add the override and extend the override check.
- [x] `packages/contracts/src/content-item.ts` (+ `.test.ts`), `problem.ts`, `index.ts` -- new exports per Owner Decision 4; unit tests for accepted and rejected values.
- [x] `apps/api/src/application/projects.ts` -- `createDraftProject(db, save)` (one Kysely transaction: insert `content_item` with W columns and `working_schema_version = PROJECT_BODY_SCHEMA_VERSION`, insert `project`, read `db_epoch`; return the record) and `findProject(db, id)` (one query: `content_item` joined to `project`, cross-joined to `site_state`). The record is `{ id, contentState, body, governance, dbEpoch, editVersion }`. A W-less row or an unknown `working_schema_version` throws (unreachable now; 5.6 adds the live fallback).
- [x] `apps/api/src/adapters/http/etag.ts` (+ `.test.ts`) -- `formatEtag(dbEpoch, editVersion)` → `"<uuid>.<edit_version>"`, a strong quoted ETag. No parser (5.3).
- [x] `apps/api/src/adapters/http/problem.ts` -- `sendValidationProblem(reply, issues)`: a 422 problem plus `errors` from Zod issues (`path`, `message`).
- [x] `apps/api/src/adapters/http/projects.ts` -- `projectHandlers({ database })` (`create`, `read`) and `projectRoutes(deps)` registering `POST /projects` and `GET /projects/:id` as `owner`. The id check (`^[1-9][0-9]{0,18}$` and ≤ int8 max) returns 404 before any query. `Location` = route URL + `/<id>`.
- [x] `apps/api/src/production.ts` -- register `projectRoutes` under `/api`.
- [x] `apps/api/src/testing/test-app.ts` -- register the same handlers as `public` under `/__test/api/projects`.
- [x] `apps/api/src/route-policies.test.ts` -- add the test-root project routes to `TEST_PUBLIC`. Assert that production lists `POST /api/projects` and `GET`/`HEAD /api/projects/:id` as `owner`.
- [x] `apps/api/src/adapters/db/content-schema.integration.test.ts` -- schema invariants (Design Notes, "Schema tests").
- [x] `apps/api/src/adapters/http/projects.integration.test.ts` -- every matrix row on the test root as `portfolio_api`: response parsed with `projectItemSchema` or `problemDocumentSchema`; the DB row checked (`edit_version` 1, `content_state` `draft`, schema version 1, `working_saved_at` between DB `now()` before and after); ETag equals `"<site_state.db_epoch>.<edit_version>"` and changes when an admin rotates `db_epoch` or bumps `edit_version`; 422 and malformed-id rows show no `connect` and zero rows; failure-mid-create rolls back; production wiring with a seeded Project gives identical 401s and no `connect`.
- [x] `README.md` -- `apps/api` row and "API" section: the two owner endpoints (401 until epic 7), migration `0002`.
- [x] Plan and `docs/contribution-log.md` -- Story 5.2 decisions, implementation entry, Owner Learning Summary (supertype/subtype tables and why Content State is generated).

**Acceptance Criteria:**
- Given the test root on real PostgreSQL, when a Draft is created and read, then both responses carry the saved fields, `contentState: "draft"` read from `content_state`, and the same ETag composed of `db_epoch` and `edit_version` (ticket AC1).
- Given any save-tier violation, when it is sent, then the API returns 422 with field errors and the database shows no new row and no connection (AC2).
- Given production wiring, when the same requests are sent, then each returns 401 problem+json before any lookup (AC3).
- Given the integration suite, when it runs on PostgreSQL 18 and on 17, then it passes, and `content_state` is `attgenerated = 's'` on both (AC4: on 18 an omitted `STORED` would make it virtual).
- Given the API role, when it tries to write `content_state`, delete an item, change `site_state`, or leave an item without a Working Copy, then PostgreSQL refuses (R9).
- Given mutation checks (`STORED` removed; validation moved after the insert; the transaction split into two autocommit statements; the test-root routes registered in `production.ts`), then a matching test fails each time. Results recorded, changes reverted.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

- **Commit 1 done by the orchestrator (2026-11-17). Do not redo or amend it.** Branch `story/5-2-tracer-create-read-draft-project` created from `main` at `8bb1e2794b8e70f88cac57d25a96bf2c5d41449f` (equal to `origin/main` after `git fetch`). Evidence re-confirmed with `gh pr view 24` (merged 2026-11-15T17:56:18Z as `8bb1e27`, head `774f059`, no review objects or comments), `gh run view 43743372849` (`pull_request`, head `774f059`, seven jobs successful), `gh run view 43743891671` (`push` to `main` on `8bb1e27`, seven jobs successful) and `git log -1 --format=%P 8bb1e27` (`8b0338f`, `774f059`); no 5.1 branch remains locally or on the remote. Committed as `f9ec807da8a92dda2f7adb29108a1ed2f9535a61` (`docs(bmad): close story 5.1 as done with merge and ci evidence`): 5.1 plan `done` with a Completion block (the `routePolicyTable()` finding cited from its Review Triage Log row 27), contribution-log `2026-11-17: Completion` entry. The `story-5-1-closure-pending` memory is deleted. `baseline_revision` is that commit, so the review diff covers only Story 5.2. Story 5.2 work stays uncommitted (CLAUDE.md: BMAD workflows never commit).

- **Implementation (2026-11-17).** Files: `apps/api/migrations/0002_content_item_project.sql`; `apps/api/src/application/projects.ts`; `apps/api/src/adapters/http/{etag,projects}.ts`; `problem.ts` (`ValidationIssue`, `validationProblemBody`, `sendValidationProblem`, `MAX_CHECKED_BODY` exported and moved up); `production.ts`; `testing/test-app.ts`; regenerated `adapters/db/database.ts`; `packages/contracts/src/{content-item,problem,index}.ts`; tests `content-item.test.ts`, contracts `problem.test.ts`, `etag.test.ts`, API `problem.test.ts`, `route-policies.test.ts`, `types.integration.test.ts`, `content-schema.integration.test.ts`, `projects.integration.test.ts`, `migrator.integration.test.ts`; README; contribution log. No new dependency, no CI or runner or harness change, no change to an existing contract shape. Choices the plan left open:
  - **Contracts.** Besides the three planned exports, `contentItemIdSchema` (`^[1-9][0-9]{0,18}$` plus a length-and-string comparison against `CONTENT_ITEM_ID_MAX = "9223372036854775807"`, safe on any string since Zod runs a refinement even when the pattern fails) is exported and used by `projectItemSchema.id` and the read handler's id check, so the pattern is defined once. `projectItemSchema` is a strict object whose `body`/`governance` reuse `projectBodySchema`/`projectGovernanceSchema`; the API never parses its own responses with it (no re-validation on read), only tests and clients do.
  - **Field errors.** Each Zod issue becomes `{ path, message }` (a symbol key, which cannot occur in parsed JSON, becomes its description; an empty message becomes "Invalid value."). Zod reports an unknown key at the parent's path (`["body"]`), not the key's. The body is cut (halving the list) until it fits `MAX_CHECKED_BODY` (16 KiB), so the backstop always passes the 422 byte-identical. Superseded by Review Triage Log row 10: each error is now bounded and the list is never cut below one error.
  - **Body parsing.** Fastify parses `text/plain` by default, which would make a text body a 422; `jsonBodiesOnly(app)` removes that parser inside the project-route scope (production and test root), so it is 415. A body without a content type is also 415. Malformed JSON, an empty JSON body and `__proto__` keep the frame's 422 without `errors`.
  - **Create.** jsonb values are sent as `JSON.stringify` text (pg would turn a top-level JS array into a PostgreSQL array); `working_saved_at` is `now()`. The record comes from `INSERT … RETURNING` (stored body, generated `content_state`, `edit_version`, and `db_epoch` as a scalar subquery, so both ETag halves share the statement's snapshot; review row 7), then the `project` insert, in one Kysely transaction. Read is one statement (`content_item` inner join `project`, cross join `site_state`). `UnreadableProjectError` (constant message) is thrown for a row without a Working Copy or with an unknown `working_schema_version`; `contentStateSchema.parse` narrows the column's text.
  - **Routes.** `projectRoutes(deps)` registers `POST /projects` and `GET /projects/:id` as `owner`; production mounts it under `/api`. The test root mounts `publicProjectRoutes` (same `projectHandlers`, `public`) under `/__test/api`. `Location` is `request.routeOptions.url + "/" + id`.
  - **Migrator test.** `migrator.integration.test.ts` named `0001_baseline.sql` as the only product migration in its expected ledgers and CLI output; it now derives `PRODUCT_MIGRATIONS` from `MIGRATIONS_DIR` (asserting `0001_baseline.sql` comes first), so later migrations do not need edits there. The runner itself is unchanged.
  - **Imports.** New `apps/api` files use relative `../` imports. Correction (review row 1): before this story only test files and the test root (`src/testing/test-app.ts`) used `../`; every production module imported with `./`, so `adapters/http/projects.ts` and `application/projects.ts` are the first production modules with `../` imports. `apps/api` has no `@/*` alias, and a tsconfig `paths` alias would not be rewritten in the `tsc` output Node runs. Resolved by Owner Decision 8: all cross-directory `apps/api` imports now use `#api/*` (Plan Change Log).

- **Mutation checks (2026-11-17, each reverted).**
  1. `STORED` removed from `content_state` (PostgreSQL 18, where it becomes virtual): `content-schema` "content_state is a STORED generated NOT NULL column" and `types` "every product override names a live STORED generated NOT NULL column" fail (2 failed).
  2. Validation moved after `createDraftProject`: all 15 save-tier rows of `projects.integration.test.ts` fail (rows written, connections opened).
  3. The transaction replaced by two autocommit statements on the pool: "rolls the content_item row back when the project insert fails" fails.
  4. The test root's public project routes registered in `production.ts` under `/__test/api`: both `route-policies.test.ts` tests fail.

- **Verification (2026-11-17, final tree after the review patches and the `#api/*` imports; orchestrator).** PostgreSQL containers from README "Integration tests" (`postgres:18.6@sha256:e3d24f…`, `postgres:17.12@sha256:dbb962…`, server versions 18.6 and 17.12). `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18: every step exit 0 (unit 26 files / 1017 tests, integration 5 files / 128 tests, build tests 6, Playwright 98; `audit:deps` with the one known non-blocking finding `GHSA-g3hv-75wg-m249`). `pnpm test:integration` on PostgreSQL 17: 5 files / 128 tests passed. `#api/*` resolution: `tsc --traceResolution` resolves `#api/...` to `src/*.ts` (with `dist/` absent); the unit suite passed 1017/1017 with `apps/api/dist` deleted (Vitest loads source); a planted cycle through `#api` was reported by `import/no-cycle` only once the `types` condition existed; the emitted `dist/` keeps the `#api/...` specifiers, and `node dist/server.js` (plain Node 24.12.0, no flags) served `GET /api/health` 200 and `401` problem+json for `POST /api/projects` and `GET /api/projects/1`; the migrator CLI integration tests spawn `node dist/adapters/db/migrate.js`. Isolation mutation: `import "#api/testing/test-app.js"` added to `production.ts` failed `isolation.test.ts` (`testing/test-app.ts` in the build program); reverted. `apps/api/dist/` after `build` holds `server.js`, `production.js`, `adapters/`, `application/` and no `testing/` file. Mutation 3 re-run on the patched `createDraftProject` (transaction replaced by direct calls on the pool): "rolls the content_item row back when the project insert fails" and the `23514` test fail (2 failed, 37 passed); file restored byte-identical. Mutations 1, 2 and 4 cover code the patches did not change. The independent review (DoD item 5) is done: Review Triage Log. **Not verified:** the remote seven-job CI run (needs the Git phase).
- **Review patches (2026-11-17, triage rows 2, 4, 7, 8).** `0002`: `REVOKE INSERT, UPDATE, DELETE ON content_item`, `GRANT INSERT (type, working_body, working_governance, working_schema_version, working_saved_at)`, `REVOKE ALL ON SEQUENCE content_item_id_seq`. `content-schema.integration.test.ts`: table, column and sequence privilege checks; `42501` for an API insert of `first_published_at`, `edit_version`, `live_revision_id` or an id (`OVERRIDING SYSTEM VALUE`), any API UPDATE, and `nextval()`; an app-shaped insert still works; writes the API may no longer make (`edit_version` 0, a live revision, every UPDATE check, `content_state` update) run as the table owner in single refused statements. An API insert of `content_state` still fails with `428C9`, not `42501`: PostgreSQL rejects a write to a generated column while rewriting the query, before it checks privileges. `application/projects.ts`: `db_epoch` read in the INSERT's `RETURNING` (scalar subquery); the separate select is gone. `projects.integration.test.ts`: the key-order `JSON.stringify` assertion dropped (test renamed to value equality); a create failing with `23514` whose detail holds `CONTENT_SENTINEL` (temporary migrator `CHECK … NOT VALID`, dropped in `finally`) answers 500 `internal_error` with no new row, before the log test. README roles row and "Product migrations" updated. Scoped runs on the patched tree: `content-schema`, `projects` and `types` integration files passed on PostgreSQL 18.6 and 17.12 (76 tests each). The full gate was rerun on the patched tree (Verification above).
- **Local commits (2026-11-17, Owner Decision 10),** on top of the Story 5.1 closure `f9ec807`: `27a5462` `feat(contracts): add content state, project item and field error schemas`; `be1a48a` `feat(api): create and read draft projects on content migration 0002`; `190cdb6` `docs: document project routes, migration 0002 and api role grants`; `fa8bce7` `refactor(api): use native #api/* package imports across directories`; then the `docs(bmad)` commit holding this plan, the contribution log and `deferred-work.md`. The feature commit carries the relative imports and the refactor commit converts them, so each commit holds one change; the intermediate tree passed `typecheck`, ESLint, Prettier and the `apps/api`/`packages/contracts` unit tests (817) before committing. Not pushed; no PR.
- **GitHub review fix (2026-11-17, Review Triage Log row 10), verified on the tree with the fix (uncommitted):** the full CI-order gate with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18.6, every step exit 0 (unit 1019, integration 129, build tests 6, Playwright 98, `audit:deps` with the known non-blocking `GHSA-g3hv-75wg-m249`); `pnpm test:integration` on PostgreSQL 17.12: 129 passed. The CI result for `b1558b5` does not cover this change; a new commit needs a new run.

**Completion (2026-11-19):**
- **PR #25** (`story/5-2-tracer-create-read-draft-project`, commits `f9ec807` (Story 5.1 closure), `27a5462`, `be1a48a`, `190cdb6`, `fa8bce7`, `b1558b5`, `6e4ac1f`, `7f18334`): PR run `44120246734` on head `7f18334284f0eb8f27e243a7a675cbd935f1ea32`, with all seven jobs successful: Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17) and Dependency audit and public bundle.
- **Independent GitHub review of PR #25 (2026-11-17):** one finding, `validationProblemBody()` returning `errors: []` for a single oversized issue, confirmed with failing regression tests and fixed in `6e4ac1f` before merge (Review Triage Log row 10). GitHub itself holds no review objects or comments on PR #25; this plan is the record. The accepted residual risks (Review Triage Log rows 5 and 6) stay documented here. The monotonic `edit_version` requirement for when UPDATE is granted is handed to Story 5.3 (`deferred-work.md`; Owner Decision 9).
- **Merge:** with the Owner's approval on 2026-11-17 (16:17:59 UTC) as merge commit `227846d378f6e422accd3d256ba7bc9d02817966` (parents `8bb1e27`, `7f18334`; `feat(api): merge create and read draft projects on content migration 0002 (#25)`).
- **`main`:** the `push` run on `227846d`, `44124170094`, succeeded in all seven jobs.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub.
- **Re-checked 2026-11-19** with `git fetch`, `gh pr view 25`, `gh run view 44120246734` and `gh run view 44124170094`, and `git log -1 --format=%P 227846d`, before the Story 5.3 work.
- **Owner:** authorized marking Story 5.2 `done` on this evidence (Story 5.3 Owner Decision 1, 2026-11-19), with the closure recorded as its own commit in the Story 5.3 PR under the CLAUDE.md Branches rule.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

- **2026-11-17, build review: `#api/*` native package imports (Owner Decision 8).** Supersedes the deferral in Review Triage Log row 1 and the 2026-11-14 resolution in `deferred-work.md` (Story 1.7 build review: the frontend Imports rule did not apply to `apps/api`). `apps/api/package.json` gets `"imports": { "#api/*": { "types": "./src/*", "development": "./src/*", "default": "./dist/*" } }`, and all 36 cross-directory imports in `apps/api/src` (13 files, Story 5.2 modules, the existing production root, test root and tests) now use `#api/<path from src>.js`. Why three conditions, each found by experiment: with only `"./dist/*"`, `tsc` maps the output path back to `src/` (traced), but Vitest follows it into `dist/` (absent: `Cannot find module`; present: it would run stale compiled code), and ESLint's TypeScript resolver also lands in the absent `dist/`, so a planted cycle through `#api` went undetected by `import/no-cycle`. `types` points TypeScript and the ESLint resolver at `src/` (the planted cycle is then reported), and `development`, a Vite default condition in Vitest, points Vitest at `src/`, where Vite substitutes `.ts` for `.js`; Node uses neither and resolves `default` to `dist/`. No tsconfig `paths`, package, loader or config change in Vitest or ESLint. Limit: a Node process started with `--conditions=development` would resolve to `src/*.js` and fail (`ERR_MODULE_NOT_FOUND`); documented in CLAUDE.md and README. KEEP: every other part of the implementation.

- **2026-11-17, review: `portfolio_api` privileges on `content_item` narrowed to column-level INSERT (triage row 4).** Triggered by the independent data-integrity review (reproduced on PostgreSQL 18.6 and 17.12) and the quick lens: the Design Notes' REVOKE list left `portfolio_api` table-wide INSERT and UPDATE on `content_item` plus `USAGE, SELECT` on `content_item_id_seq`, so the API role could set `first_published_at` (a Draft becomes `unpublished` with no Publish), rewind or choose `edit_version` (an old ETag becomes valid again), choose ids with `OVERRIDING SYSTEM VALUE` (a later create fails 23505), re-key an orphan item, and burn ids with `nextval()`. Story 5.2 issues no UPDATE, so the least-privilege grant the Intent asks for is: no INSERT/UPDATE/DELETE on the table, `INSERT (type, working_body, working_governance, working_schema_version, working_saved_at)` only, and nothing on the sequence (an identity insert does not need it; verified by the reviewer). Amended: Design Notes SQL block and *Privileges* bullet, schema-test description. Known-bad state avoided: lifecycle facts writable by the API role before the stories that own them. Save (5.3) grants UPDATE on the Working Copy columns and `edit_version` in its own expand migration, as *Privileges* already said for later grants. KEEP: everything else in the implementation (migration shape and checks, generated column, contracts, handlers, wiring, tests, README, mutation results).

## Review Triage Log

Lenses: `quick` (Q, pinned, inspection-only) and the independent data-integrity review required by DoD item 5 (D, a second agent given the code, not this plan; it applied `0001`+`0002` to its own `pf_review_*` databases on PostgreSQL 18.6 and 17.12, probed as `portfolio_api`, dropped them, and changed nothing in the repository). Verdicts by the orchestrator, each checked against the code or the reviewer's reproduction.

| # | Source | Finding | Verdict | Route | Evidence / outcome |
|---|---|---|---|---|---|
| 1 | Q | `adapters/http/projects.ts` and `application/projects.ts` use `../` imports against the CLAUDE.md Imports rule; the Implementation Notes claim all `apps/api` code does | low | defer → resolved | Confirmed with `git grep` at `f9ec807`: only tests and `testing/test-app.ts` used `../`. The rule sits under "Frontend conventions" and `apps/api` has no alias; fixing it needs either an alias mechanism that works for `tsc` output under Node and Vitest, or a CLAUDE.md exception, which is an Owner decision. The inaccurate note is corrected; deferred. Resolved in this story by Owner Decision 8 (`#api/*`, Plan Change Log). |
| 2 | Q | The no-content-in-logs test never drives a pg error whose `detail` carries row data (only `42501`), while the Owner Learning Summary says it covers "the 500 path" | low | patch | Confirmed: "failure mid-create" fails with `42501`, which has no `detail`. `serializeError` keeps only type, code, stack frames and cause, so no leak today, but the test does not prove the claim. Add a create that fails with a `23514` whose `detail` contains the sentinel. |
| 3 | Q | `database.ts` types `content_item.id` as `Generated<Int8>`, so inserting an id compiles though PostgreSQL refuses it | low | reject | No code writes `id`; PostgreSQL refuses loudly (`428C9`, and after row 4 also `42501`). Extending the override check to identity columns adds machinery for an unreached path. |
| 4 | Q, D | `portfolio_api` keeps table-wide INSERT/UPDATE on `content_item` and `USAGE, SELECT` on `content_item_id_seq`: it can set `first_published_at` (Draft → `unpublished`, or erase it), set or rewind `edit_version` (old ETag valid again), choose ids with `OVERRIDING SYSTEM VALUE` (later create 23505 → 500), re-key an orphan item, burn ids with `nextval()`, and set `working_schema_version` to an unknown value (item unreadable, 500) | medium | patch | Reproduced by D on both versions (`unpublished` reached, `edit_version` 5 then 1, id `9223372036854775807` inserted, orphan re-keyed 4 → 5). LC-1..LC-3 still hold, but the Intent asks for least-privilege grants and 5.2 issues no UPDATE. D verified that a column-level INSERT grant keeps the app's create working and refuses the rest with `42501`. Fix: three SQL lines plus the privilege tests; plan Design Notes amended (Plan Change Log). Monotonic `edit_version` under UPDATE is noted for Save (deferred). |
| 5 | D | A `project`-typed `content_item` can exist without its `project` row (the read's inner join hides it) | low | reject | Reproduced by D. The plan's Design Notes accept it: only `createDraftProject` writes, both rows in one transaction; a deferred constraint trigger adds machinery for an unreached path. The re-key part is closed by row 4. |
| 6 | D | `working_saved_at` accepts any instant, `'infinity'` included; the database-clock rule holds only because the app writes `now()` | low | reject | Reproduced by D. Reachable only through API code that stops writing `now()`; the integration test asserts the saved instant lies between DB `now()` before and after. A CHECK or stamping trigger adds a guard for an unreached path. |
| 7 | D | The create ETag takes `edit_version` from the INSERT's `RETURNING` and `db_epoch` from a later statement; in READ COMMITTED each statement has its own snapshot, so the two can describe different states | low | patch | Confirmed in `application/projects.ts`; only a restore or the migrator changes `site_state`, so practically unreachable, but the frozen Boundary says "one snapshot". Direct correction: read the epoch in the INSERT's own `RETURNING` (scalar subquery), dropping the separate select. |
| 8 | D | The test "returns the stored text exactly" asserts `JSON.stringify` equality, which holds only because `en` sorts before `uk` in jsonb's key order | low | patch | Reproduced by D (`bytesEqual false`, `deepEqual true` on both versions). jsonb reorders keys by design; the Owner Learning Summary already says clients must not depend on key order. Direct correction: drop the misleading assertion (value equality stays). |
| 9 | Q | Remote seven-job CI and the independent review are not done | false | reject | Not defects: the independent review is this table; CI needs the Git phase and stays an open remote check. |
| 10 | G | `validationProblemBody()` returns `errors: []` when one issue alone exceeds `MAX_CHECKED_BODY`: halving drops the last issue, and `problem.test.ts` accepted that | medium | patch | Independent GitHub review of PR #25 (2026-11-17), confirmed on head `b1558b5`: a single issue with a 16 KiB path segment gave `errors: []`, and it is reachable from a request, since Zod quotes an unknown key's name in its message (a 20,000-character key). That breaks the field-level 422 contract. Fixed in `problem.ts`: each error is bounded (at most 32 path segments, each string segment and the message cut to 64 and 256 code points, ending "…", never splitting a surrogate pair; numeric indices kept), so one error stays far below the limit even when every character needs a six-character JSON escape, and halving never goes below one error. Normal errors are unchanged. Tests: the oversized-issue case now expects one bounded error; new unit cases for the worst-case escape-heavy issue (alone and ×50) and code-point cutting; a new HTTP row in `projects.integration.test.ts` (a 20,000-character unknown key gives 422 with an error at `["body"]`). On the old `problem.ts` the three unit cases and the HTTP row fail; on the fix they pass. |

## Design Notes

**Schema (`0002`), Owner Decision 2:**

```sql
CREATE TABLE site_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  db_epoch  uuid NOT NULL DEFAULT gen_random_uuid()   -- PG13+, not uuidv7
);
INSERT INTO site_state DEFAULT VALUES;
CREATE TABLE content_item (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  type text NOT NULL CHECK (type IN ('project')),     -- widened by later subtypes
  edit_version bigint NOT NULL DEFAULT 1 CHECK (edit_version >= 1),
  first_published_at timestamptz,
  live_revision_id bigint CONSTRAINT content_item_live_revision_pending CHECK (live_revision_id IS NULL),
  working_body jsonb CHECK (jsonb_typeof(working_body) = 'object'),
  working_governance jsonb CHECK (jsonb_typeof(working_governance) = 'object'),
  working_schema_version integer CHECK (working_schema_version >= 1),
  working_saved_at timestamptz,
  content_state text GENERATED ALWAYS AS (CASE
    WHEN live_revision_id IS NOT NULL AND working_body IS NULL THEN 'published'
    WHEN live_revision_id IS NOT NULL THEN 'published_with_pending_changes'
    WHEN first_published_at IS NULL THEN 'draft'
    ELSE 'unpublished' END) STORED NOT NULL,
  UNIQUE (id, type),
  CONSTRAINT content_item_working_copy_whole CHECK (num_nulls(working_body, working_governance, working_schema_version, working_saved_at) IN (0, 4)),
  CONSTRAINT content_item_lc1 CHECK (live_revision_id IS NOT NULL OR working_body IS NOT NULL),
  CONSTRAINT content_item_lc2 CHECK (live_revision_id IS NULL OR first_published_at IS NOT NULL)
);
CREATE TABLE project (
  item_id bigint PRIMARY KEY,
  item_type text NOT NULL DEFAULT 'project' CHECK (item_type = 'project'),
  FOREIGN KEY (item_id, item_type) REFERENCES content_item (id, type) ON DELETE CASCADE
);
REVOKE INSERT, UPDATE, DELETE ON site_state FROM portfolio_api;
REVOKE INSERT, UPDATE, DELETE ON content_item FROM portfolio_api;
GRANT INSERT (type, working_body, working_governance, working_schema_version, working_saved_at)
  ON content_item TO portfolio_api;                -- Plan Change Log 2026-11-17
REVOKE ALL ON SEQUENCE content_item_id_seq FROM portfolio_api;
REVOKE UPDATE, DELETE ON project FROM portfolio_api;
```

**Why each piece (for a frontend engineer):**
- *Supertype/subtype.* `content_item` holds what every content type shares (identity, lifecycle facts, Working Copy, version). `project` holds what only Projects have; today that is just its identity. Later Case Studies point at `project(item_id)` as their parent. The composite FK `(item_id, item_type) → content_item(id, type)` means a `project` row can only belong to a Project item. One transaction inserts both rows. Nothing else enforces "every Project item has a subtype row": a deferred trigger would add machinery for a path that only `createDraftProject` writes, and the read's inner join hides any orphan.
- *Generated state.* `content_state` is a pure function of facts. PostgreSQL recomputes it on every write and refuses any attempt to set it (`428C9`). The UI can never show a state the facts do not support. Think of a derived value that the database, not React, memoizes.
- *Checks.* `jsonb_typeof = 'object'` matters because JSON `null` stored in jsonb is not SQL `NULL`, so it would count as "Working Copy present". `working_copy_whole` keeps the W columns all set or all empty. These are structural checks; editorial rules stay in Zod (AD-4).
- *Privileges.* The API can read the epoch but not change it (only a restore regenerates it, AD-21). It cannot delete items until epic 12 ships Delete, and cannot re-point a subtype row. On `content_item` it may insert only the type and the Working Copy columns, and update nothing (Save adds its UPDATE columns); it cannot choose an id, an `edit_version`, `first_published_at` or `live_revision_id`, nor touch the id sequence. `content_version`, `saved_from` and later grants arrive as expand migrations with their stories.
- *IDs.* `bigint` identity matches the architecture's illustrative DDL and gives the ascending-id lock order AD-5 needs. It travels as a decimal string because pg returns int8 as a string, beyond JS's safe-integer range.
- *ETag.* `"<db_epoch>.<edit_version>"`, strong and quoted. Clients treat it as opaque. It changes when the item changes or the database is restored, which is what 5.3's 412 `saved_elsewhere`/`restored` will compare.
- *No re-validation on read.* Stored content was valid when saved. If a later rule tightens, the Owner must still be able to open the Draft and fix it.

**Schema tests (`content-schema.integration.test.ts`, proportional):** privilege matrix via `has_table_privilege`/`has_column_privilege`/`has_sequence_privilege` for `portfolio_api`, and its refused writes (`42501`); `site_state` has exactly one row, and a second insert fails even for the migrator; writing `content_state` fails (`428C9`); an insert with no W, a partial W, a jsonb `null` or array, `live_revision_id` set, or `edit_version` 0 fails (`23514`); a `project` row with an unknown item fails (`23503`); `attgenerated = 's'` and NOT NULL. All four state branches and LC-2 are checked in a migrator transaction that drops the guard and is rolled back.

**Test-root mounting (Owner Decision 3):**
```ts
// production: projectRoutes → app.post("/projects", { config: { policy: "owner" } }, h.create)
// test root:  app.post("/api/projects", { config: { policy: "public" } }, h.create)  // under /__test
```

## Verification

**Commands:**
- `docker info`, then the PostgreSQL 18 and 17 containers from README "Integration tests".
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` -- expected: all pass; `test:integration` run once per PostgreSQL version.

**Manual checks:**
- Mutation checks from the acceptance criteria, each result recorded.
- `apps/api/dist/` after `build` holds no `testing/` file.
- Independent review (DoD item 5, high risk), handed the code, not this plan's conclusions. Focus: migration correctness on both versions; every write `portfolio_api` can make that breaks LC-1..LC-3, Working Copy wholeness or the subtype link; the privilege matrix; atomicity under injected failure; zero writes on 422; ETag snapshot consistency; jsonb round-trip exactness; 401-before-lookup on production; test-root isolation.

## Owner Learning Summary

_AI-generated learning material (Definition of Done item 11). The Owner does not rewrite or approve it._

### 1. What was implemented

- **Migration `0002_content_item_project.sql`**: three tables. `site_state` is a one-row table holding `db_epoch`, a random UUID. `content_item` is the supertype every content type will share: identity (`id`, `type`), lifecycle facts (`first_published_at`, `live_revision_id`), the Working Copy (`working_body`, `working_governance`, `working_schema_version`, `working_saved_at`), `edit_version`, and `content_state`, which PostgreSQL computes. `project` is the Project subtype; today it holds only the link to its item.
- **`application/projects.ts`**: `createDraftProject` (one transaction: insert the item, insert the project row, read the epoch) and `findProject` (one query joining all three tables). This layer knows SQL but not HTTP.
- **`adapters/http/projects.ts`**: the handlers (`create`, `read`) and `projectRoutes`, which registers them as `owner`. `etag.ts` formats the ETag; `problem.ts` gained the 422 with field errors.
- **Contracts**: `CONTENT_STATES`/`contentStateSchema`, `contentItemIdSchema`, `projectItemSchema` (the response shape) and `fieldErrorSchema` (one entry of a 422's `errors`).
- **Two composition roots**: production mounts the routes as `owner` under `/api`, so today they always answer 401. The test root mounts the same handler functions as `public` under `/__test/api/projects`, which is how the integration tests reach the real code over HTTP.

### 2. How it works

**Create** (`POST /__test/api/projects` with `{ "body": {...}, "governance": {...} }`):

1. The policy guard (5.1) runs first. In production it stops here with 401.
2. Fastify parses the JSON body (only JSON: `text/plain` is 415, malformed JSON 422).
3. The handler runs `projectSaveSchema.safeParse`. On failure it answers 422 with `errors: [{ path: ["body", "title", "en"], message: "…" }]`. No database call has happened, so the pool never opens a connection. The tests prove this by spying on `pg.Pool.prototype.connect`.
4. `createDraftProject` opens a transaction:
   ```sql
   INSERT INTO content_item (type, working_body, working_governance, working_schema_version, working_saved_at)
   VALUES ('project', $1, $2, 1, now())
   RETURNING id, content_state, edit_version, working_body, …,
             (SELECT db_epoch FROM site_state) AS db_epoch;
   INSERT INTO project (item_id) VALUES ($id);
   ```
   `RETURNING` hands back what PostgreSQL stored, including the generated `content_state` (`'draft'`) and the defaulted `edit_version` (`1`), plus the epoch read in the same statement, so the ETag's two halves come from one snapshot. If the second insert fails, the transaction rolls back and the first row disappears too.
5. The response is 201 with `Location: /__test/api/projects/7`, `Cache-Control: no-store`, `ETag: "3f0c…-uuid.1"` and `{ id: "7", contentState: "draft", body, governance }`.

**Read** (`GET …/projects/:id`): the handler first checks the id string (`1`…`9223372036854775807`, no leading zero). Anything else is 404 without a query. Then one `SELECT` joins `content_item`, `project` and `site_state`, so the item and the epoch come from the same snapshot, and the ETag can never mix an old epoch with a new version.

**IDs as strings.** PostgreSQL `bigint` goes up to about 9.2 × 10¹⁸; JavaScript numbers are exact only to about 9 × 10¹⁵. The `pg` driver therefore returns `bigint` as a string, and the API keeps it a string end to end (`"7"`, not `7`).

### 3. Why this approach

**Supertype/subtype tables.** In React terms: `content_item` is the shared base props every content component receives; `project` is the props only a Project has. Every content type (Project now, Case Study later) needs the same lifecycle machinery: Working Copy, publishing, version, state. Putting that once in `content_item` means Save, Publish, Discard and the list view are written once. The subtype table carries the type-specific relations; later a Case Study will point at `project(item_id)` as its parent.

The link uses a composite foreign key, `(item_id, item_type) → content_item(id, type)`, plus `item_type CHECK (item_type = 'project')`. A plain `item_id → id` key would let a `project` row point at a future Case Study item. The `UNIQUE (id, type)` on `content_item` exists only so this composite key has something to reference.

What the schema does not enforce: that every Project item has a `project` row. That would need a deferred constraint trigger. Instead, only `createDraftProject` creates items, inside one transaction, and the read uses an inner join, so an orphan item could never be read as a Project.

**Why Content State is generated.** The state is a pure function of facts:

| `live_revision_id` | Working Copy | `first_published_at` | state |
| --- | --- | --- | --- |
| set | absent | set | `published` |
| set | present | set | `published_with_pending_changes` |
| null | present | null | `draft` |
| null | present | set | `unpublished` |

If the application stored the state in its own column, every write path (Save, Publish, Unpublish, Discard, restore) would have to remember to update it, and one forgotten path would leave the UI showing a state the facts contradict. A `GENERATED ALWAYS AS (…) STORED` column is recomputed by PostgreSQL on every insert and update, and any attempt to write it fails with SQLSTATE `428C9`. Think of it as a `useMemo` that the database owns and nobody can overwrite.

`STORED` is written explicitly because PostgreSQL 18 made *virtual* (computed on read) the default for generated columns. PostgreSQL 17 supports only stored, and the project must work on both. A test checks `pg_attribute.attgenerated = 's'`; the mutation check showed that dropping `STORED` fails it on 18.

**Checks as structural guard rails.** The database enforces shape, Zod enforces editorial rules (AD-4):
- `content_item_lc1`: an item always has a live revision or a Working Copy (LC-1).
- `content_item_lc2`: a live revision implies the item was published (LC-2).
- `content_item_working_copy_whole`: the four Working Copy columns are all set or all null.
- `jsonb_typeof(...) = 'object'`: JSON `null` stored in a `jsonb` column is *not* SQL `NULL`, so without this a body of `null` would count as a present Working Copy.
- `content_item_live_revision_pending`: `live_revision_id` must stay NULL until the published-revision table exists. The full four-state expression is already in place; the published branches are tested in a migrator transaction that drops this guard and rolls back.

**Least privilege.** `0001` gives `portfolio_api` SELECT/INSERT/UPDATE/DELETE on every new table by default; `0002` takes back what it does not need. It can read `site_state` but never change the epoch. On `content_item` it keeps SELECT and a column-level INSERT on `type` and the four Working Copy columns only: it cannot choose an id (`OVERRIDING SYSTEM VALUE`), set `edit_version`, `first_published_at` or `live_revision_id`, update any column (Save adds its UPDATE grant in its own migration), delete an item, or call `nextval()` on `content_item_id_seq` (an identity insert needs no sequence privilege). It cannot update or delete `project` rows. So even a bug or an injection in the API cannot rotate the epoch, fake a publish, rewind a version (which would make an old ETag valid again) or delete content. All of these fail with SQLSTATE `42501`, which the schema tests check; writing `content_state` fails earlier, with `428C9`, for every role.

**The ETag.** `"<db_epoch>.<edit_version>"`. `edit_version` changes when the item is saved (story 5.3); `db_epoch` changes only when the database is restored from a backup. A restored database can contain an older item whose `edit_version` happens to equal the one a browser holds; the epoch makes those ETags differ, so a later Save can tell "someone else saved" from "the database was restored".

### 4. Important details and pitfalls

- **Validation before the database.** The 422 path never touches the pool. A mutation that moved validation after the insert failed all 15 save-tier tests, because rows appeared and connections opened.
- **Atomicity is the transaction, not the code order.** A mutation that replaced the transaction with two separate statements failed the "failure mid-create" test: the test revokes INSERT on `project`, and without the transaction the `content_item` row stayed behind.
- **No re-validation on read.** Stored content is returned as stored. If a rule tightens later, the Owner must still be able to open an old Draft and fix it. `projectItemSchema` uses the save-tier body schemas; a CMS client that parses responses with it would reject such a Draft, so that client may need a looser read schema when a rule tightens.
- **jsonb normalizes.** It reorders object keys and drops duplicate keys; the values round-trip exactly (tests cover Ukrainian, emoji, combining characters and astral code points). Clients must not depend on key order.
- **Sending JSON to `pg`.** The driver turns a JS array into a PostgreSQL array literal, so the code sends `JSON.stringify(body)` text explicitly.
- **Unreachable states throw.** A row without a Working Copy or with an unknown schema version raises `UnreadableProjectError` (a 500). Neither can exist yet; story 5.6 adds the live fallback.
- **Test-root isolation.** The public routes exist only in `src/testing/`, which the build excludes. A mutation that registered them in `production.ts` failed the route enumeration test.
- **`#api/*` imports.** A package.json `imports` entry is resolved by every tool from its own list of conditions, so one alias has to name a target for each: `types` (TypeScript, ESLint's resolver) and `development` (Vitest) point at `src/`, `default` (Node) at `dist/`. With only `dist/`, tests would silently run old compiled code and `import/no-cycle` would stop seeing cycles; both were shown by experiment before the final form.
- **Logging.** Handlers log nothing; the 5.1 error serializer drops pg error messages and `detail` (which can contain row values). A test plants a sentinel in saved content and asserts it never appears in a log line, including a 500 whose pg error `detail` ("Failing row contains (…)") holds the sentinel: a temporary `CHECK … NOT VALID` added by the migrator makes the insert fail with `23514`.

### 5. Verification

- Unit (contracts schemas, ETag, field-error body), route enumeration, schema invariants on real PostgreSQL (privilege matrix, singleton, `428C9`, every check, the subtype link, all four states in a rolled-back transaction), and HTTP integration for every matrix row, all passing on PostgreSQL 18.6 and 17.12, plus the full local gate in CI order.
- Four mutation checks, each failing the matching test and reverted.
- Independent data-integrity review done (Review Triage Log); its privilege finding tightened the grants.
- Not yet done: CI on the PR (seven jobs), the GitHub code review and the Owner's final approval. The story is *built* (implemented and locally verified), not *done*.
