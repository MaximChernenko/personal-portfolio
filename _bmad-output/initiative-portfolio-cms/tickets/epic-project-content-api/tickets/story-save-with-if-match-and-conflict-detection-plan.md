---
title: 'Save with If-Match and conflict detection'
type: 'feature'
ticket: '3'
created: '2026-11-19'
status: 'done'
baseline_revision: '3aa6adcb03734bf5dc483ee6587b51a0e41032fc'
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

**Problem:** A Draft can be created and read (5.2) but not saved. Save is the first write to an existing item, so it is where a stale tab or a second device could silently overwrite newer content, and where `portfolio_api` first gets UPDATE on `content_item`, which the 5.2 review showed could rewind `edit_version` and revive an old ETag.

**Approach:** `PUT /api/projects/:id` (owner; public twin on the test root) replaces the Working Copy of an existing Draft. It requires one strong `If-Match` ETag (`"<db_epoch>.<edit_version>"`), validates with `projectSaveSchema`, then in one READ COMMITTED transaction locks the item row `FOR UPDATE`, compares the ETag with the locked row, and either writes the Working Copy with `edit_version + 1` and the DB clock, or answers 412 with nothing written. Migration `0003` grants UPDATE on the Working Copy columns and `edit_version` only, and a trigger makes every UPDATE of `content_item` raise `edit_version` by exactly 1, for every role. Lock timeout and deadlock map to 503 `lock_timeout`. Story 5.2's `done` closure is the first, separate `docs(bmad)` commit of this PR.

## Owner Decisions (2026-11-19, planning)

1. **Story 5.2 closure approved** as the first `docs(bmad)` commit on the Story 5.3 branch, using evidence re-verified with `gh` and `git` before writing it (5.1 pattern, `f9ec807`): PR #25 merged as `227846d378f6e422accd3d256ba7bc9d02817966`; post-merge run `44124170094`, seven jobs green; the independent GitHub review's oversized-422 field-error finding resolved before merge, recorded in the 5.2 plan's Review Triage Log (row 10), not in GitHub review objects. No standalone docs PR. The `story-5-2-closure-pending` memory and its `MEMORY.md` line are removed only after the durable record is written.
2. **`savedFrom` (Option A).** Every 412 carries both `savedAt` and `savedFrom`; `savedFrom` is `null` until a trustworthy source of save-origin metadata exists, typed `string | null` in the contract. No fabricated identity, device label or audit record, and nothing derived from the CMS server's `User-Agent`. Implemented now: the response shape. Deferred: meaningful save-origin metadata, recorded in `deferred-work.md`.
3. **`savedAt` (Option A, lifecycle clarification).** `projectItemSchema` gains `savedAt: string | null`, so Create, Read and Save return it consistently. The value is PostgreSQL's `working_saved_at`, serialized as RFC 3339 UTC with milliseconds. `null` means "no Working Copy exists" (a future Published item), never "save time unknown". In this Draft-only story every successful Create, Read and Save returns a real database timestamp, never `null`. No Save-only response contract, no `Last-Modified`.
4. **Keep the full plan.** Transaction, preconditions, version trigger, privileges, concurrency tests and error mapping are one high-risk data-integrity story; no split.
5. **Implementation choices approved:** 428 for a missing, empty, malformed, weak, wildcard or multiple `If-Match`; `SET LOCAL lock_timeout = '2s'`; a `BEFORE UPDATE` trigger that refuses any `edit_version` other than `OLD.edit_version + 1` and never sets the value itself; UPDATE granted only on the four Working Copy columns and `edit_version`; database clock and opaque ETag semantics unchanged; Draft-only Save; 401 before lookup and the isolated test composition root unchanged.
6. **Plan approved: approve and stop** (`ready-for-dev`). Build runs in a separate session.

## Boundaries & Constraints

**Always:**
- Check order: route policy (401 before any lookup in production) → id syntax (404, no query) → `If-Match` syntax (428, no query) → save-tier validation (422, no query) → one transaction. Rejections before the transaction open no pool connection.
- The ETag comparison and the write happen in one transaction while the item's row lock is held; there is no read-then-write across transactions and no unconditional write.
- A rejected Save (404, 412, 422, 428, 503, 500) leaves `working_*`, `edit_version` and `content_state` byte-identical.
- `edit_version` rises by exactly 1 per successful Save; the database refuses any other change to it from any role.
- `portfolio_api` may UPDATE only `working_body`, `working_governance`, `working_schema_version`, `working_saved_at`, `edit_version`; never `type`, `first_published_at`, `live_revision_id`, `site_state`, or DELETE.
- Saved-at is the database clock, carried as RFC 3339 UTC with milliseconds.
- `SET LOCAL lock_timeout` inside the Save transaction; the server never retries a Save, on 412 or on 503.
- ETag format, `projectSaveSchema`, `PROBLEM_CODES` and `PRECONDITION_REASONS` unchanged; no `working_generation`; problems go through the existing `sendProblem` frame and backstop; no new dependency, no CI or harness change.

**Never:** Save of a Published, Pending or Unpublished item, working-slot references and reference locks (5.6); Discard and 412 `discarded`, and the current ETag on a 412 (5.7); `published`/`unpublished` reasons (9.5, 12.1); Publish, Unpublish, Delete, `content_version`; authentication, CMS editor, render model; a generic concurrency or retry layer; `If-Match: *` or weak ETags as a way to skip the check.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Save, current ETag | Draft at v1, `PUT` valid body, `If-Match` = its ETag | 200, `no-store`, new ETag `"<epoch>.2"`, item with the new content; row at v2, saved-at = DB time | No error expected |
| No usable precondition | No `If-Match`; empty; `*`; `W/"…"`; unquoted; two ETags; not the `"<uuid>.<digits>"` format | 428 `precondition_required`; nothing written; no connection | Handler check before validation |
| Two clients, same ETag (AC2) | A saves with v1, then B saves with v1 | A 200 (v2); B 412 `precondition_failed`, `reason: saved_elsewhere`, `savedAt` = A's DB time, `savedFrom: null`; stored content is A's; v2 | Locked compare, rollback |
| ETag from before a restore (AC5) | Admin rotates `site_state.db_epoch` | 412 `reason: restored`, saved-at; nothing written | Epoch compared first |
| Invalid content (AC3) | Save-tier violations from the 5.2 matrix, with a current ETag | 422 `validation_failed` with `errors`; nothing written; no connection | Zod before the DB |
| Unknown or malformed id | Valid-format ETag; id `999999`, `abc`, `0` | 404 `not_found`; malformed id opens no connection | — |
| Held row lock (AC4) | Admin holds `FOR UPDATE` on the item past `lock_timeout` | 503 `lock_timeout`; nothing written; a later Save with the same ETag succeeds | 55P03 → 503 |
| Deadlock victim (AC4) | Test-only trigger makes Save wait on a lock the admin holds while the admin waits on the item row | Save 503 `lock_timeout`; nothing written | 40P01 → 503 |
| Competing Saves | Concurrent Saves with one ETag (barrier and 50-way) | Exactly one 200; all others 412 `saved_elsewhere`; v2; stored body = the winner's | Row lock serializes |
| App clock skewed (AC6) | App `Date` +6 h | saved-at in the 200 and the later 412 equals the stored DB time | — |
| Production wiring | `PUT /api/projects/:id`, any headers and body, item exists | 401 `unauthenticated`, identical; no connection | 5.1 guard |

</frozen-after-approval>

## Code Map

- `apps/api/migrations/0002_content_item_project.sql` -- schema and grants Save builds on; `edit_version bigint NOT NULL DEFAULT 1 CHECK (>= 1)`, `working_saved_at`, `content_item_working_copy_whole`, `live_revision_id` held NULL (only Drafts exist). Never edit.
- `apps/api/src/application/projects.ts` -- `createDraftProject`, `findProject`, `ProjectRecord`, `toRecord`, `ITEM_COLUMNS`, `UnreadableProjectError`. Add `saveDraftProject` beside them; reuse `toRecord`.
- `apps/api/src/adapters/http/projects.ts` -- `projectHandlers` (`create`, `read`), `sendItem`, `jsonBodiesOnly`, `projectRoutes`. Add `save` and `PUT /projects/:id` (owner).
- `apps/api/src/adapters/http/etag.ts` (+ `.test.ts`) -- `formatEtag`; the header comment already promises the parser for Save.
- `apps/api/src/adapters/http/problem.ts` -- `sendProblem`, `problemBody`, `toProblemCode` (every pg error is `internal_error` today), `handleError` (logs non-500 codes at info). `GENERIC_CODES` deliberately excludes 412; keep it so.
- `apps/api/src/testing/test-app.ts:144` -- `publicProjectRoutes`: add the public `PUT`.
- `apps/api/src/route-policies.test.ts:27` -- `TEST_PUBLIC` and the production owner list.
- `apps/api/src/adapters/db/content-schema.integration.test.ts` -- privilege matrix and refused-write patterns (`42501`, `23514`, migrator-owned writes). Extend.
- `apps/api/src/adapters/http/projects.integration.test.ts:1-90` -- setup pattern (`createTestDatabase`, `migrate`, `db.as`/`db.admin`, `pg.Pool.prototype.connect` spy, log sentinel). Copy the setup into a new file; do not grow this one.
- `apps/api/src/adapters/db/test-harness.ts` -- `createTestDatabase`, `query`, `API_ROLE`, `admin()`. No change.
- `packages/contracts/src/problem.ts` -- `problemDocumentSchema` (loose; says the owning story types extension members), `PRECONDITION_REASONS`, `PROBLEM_CODES` (`precondition_failed` 412, `precondition_required` 428, `lock_timeout` 503 exist). Add the typed 412 schema; change nothing existing.
- `packages/contracts/src/content-item.ts` -- `projectItemSchema` (strict): add `savedAt` (Owner Decision 3). `toRecord` in `application/projects.ts` still throws for a row without a Working Copy, so the `null` branch is unreachable here; 5.6's live fallback is where it first applies.
- `deferred-work.md` last entry -- the monotonic `edit_version` deferral this story resolves.
- Commit `f9ec807` -- template for the 5.2 closure.

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.2 closure**, on `story/5-3-save-if-match-conflict-detection` from `main` at `227846d378f6e422accd3d256ba7bc9d02817966` (re-check `git fetch`, `gh pr view 25`, `gh run view 44120246734 44124170094`, `git log -1 --format=%P 227846d` first). In the 5.2 plan: `status: 'done'` and a Completion block in `f9ec807`'s format recording PR #25 (head `7f18334284f0eb8f27e243a7a675cbd935f1ea32`, PR run `44120246734`, seven jobs green); the independent GitHub review and its oversized-422 finding fixed in `6e4ac1f` before merge (Review Triage Log row 10; GitHub holds no review objects or comments on PR #25, so cite the plan); the accepted residual risks (rows 5 and 6) and the `edit_version` deferral handed to 5.3; the merge on 2026-11-17 16:17:59 UTC as `227846d378f6e422accd3d256ba7bc9d02817966` (parents `8bb1e27`, `7f18334`); `main` run `44124170094` (seven jobs green); branch deleted; Owner authorization 2026-11-19; effort not reported. Add `### 2026-11-19: Completion` under Story 5.2 in `docs/contribution-log.md`. Then delete the memory. `baseline_revision` = this commit.
- [x] `apps/api/migrations/0003_project_save.sql` -- column UPDATE grant, the `edit_version` trigger and `REVOKE EXECUTE … FROM PUBLIC` on its function (Design Notes).
- [x] `packages/contracts/src/problem.ts`, `content-item.ts`, `index.ts` (+ tests) -- `staleWriteProblemSchema` (`precondition_failed`, required `reason`, required `savedAt` RFC 3339 UTC milliseconds, required `savedFrom: string | null`; Owner Decision 2); `projectItemSchema.savedAt: string | null` (Owner Decision 3), filled by create, read and Save from `working_saved_at`; 5.2 tests updated to expect a real timestamp.
- [x] `apps/api/src/adapters/http/etag.ts` (+ `.test.ts`) -- `parseIfMatch(header)`: exactly one `"<lowercase uuid>.<[1-9][0-9]{0,18}>"`, else `undefined`. Unit-test every malformed form in the matrix.
- [x] `apps/api/src/application/projects.ts` -- `saveDraftProject(db, id, expected, save)` returning `saved | not_found | stale(reason, savedAt)` (Design Notes).
- [x] `apps/api/src/adapters/http/problem.ts` (+ `.test.ts`) -- `toProblemCode`: pg `55P03` and `40P01` → `lock_timeout`; a sender for the 412 body.
- [x] `apps/api/src/adapters/http/projects.ts` -- `save` handler and `PUT /projects/:id` (owner), in the Always order.
- [x] `apps/api/src/testing/test-app.ts`, `route-policies.test.ts` -- public `PUT` on the test root; production lists `PUT /api/projects/:id` as owner.
- [x] `apps/api/src/adapters/db/content-schema.integration.test.ts` -- privilege matrix for the new grant; as `portfolio_api`: `edit_version` rewind, `+0`, `+2`, a Working-Copy-only UPDATE → `23514`, `+1` succeeds, `first_published_at`/`type`/`live_revision_id` → `42501`; the same rewind as the table owner → `23514`; `portfolio_api` cannot EXECUTE the trigger function.
- [x] `apps/api/src/adapters/http/project-save.integration.test.ts` -- every matrix row, plus "check beyond the criteria": 50 concurrent Saves with one ETag → one winner.
- [x] `README.md` -- the Save endpoint, 428/412/503, `0003` and the role's UPDATE columns.
- [x] `deferred-work.md` -- mark the `edit_version` deferral resolved; add the deferred population of `savedFrom` (Owner Decision 2: shape now, trustworthy save-origin source with epic 7/8).
- [x] Plan and `docs/contribution-log.md` -- decisions, implementation entry, Owner Learning Summary (optimistic concurrency with ETags, READ COMMITTED, row locks and lock ordering, SQL-level version integrity).

**Acceptance Criteria:**
- Given a Draft and two clients with its ETag, when both Save, then exactly one write exists and `edit_version` is 2 (AC2), also under 50 concurrent Saves.
- Given any role, when it changes `edit_version` by anything but +1 or updates the item without changing it, then PostgreSQL refuses with `23514`; `portfolio_api` cannot write `type`, `first_published_at` or `live_revision_id` (`42501`).
- Given mutation checks (`FOR UPDATE` removed; the trigger dropped; the `If-Match` check moved after the transaction; the `55P03`/`40P01` mapping removed; JS `new Date()` used for saved-at), then a matching test fails each time. Results recorded, changes reverted.
- Given the integration suite, when it runs on PostgreSQL 18 and on 17, then it passes on both.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

- **Commit 1 done by the orchestrator (2026-11-19). Do not redo or amend it.** Branch `story/5-3-save-if-match-conflict-detection` created from `main` at `227846d378f6e422accd3d256ba7bc9d02817966` (equal to `origin/main` after `git fetch`). Evidence re-confirmed with `gh pr view 25` (merged 2026-11-17T16:17:59Z as `227846d`, head `7f18334`, no review objects or comments), `gh run view 44120246734` (`pull_request`, head `7f18334`, seven jobs successful), `gh run view 44124170094` (`push` to `main` on `227846d`, seven jobs successful) and `git log -1 --format=%P 227846d` (`8bb1e27`, `7f18334`); no 5.2 branch remains locally or on the remote. Committed as `3aa6adcb03734bf5dc483ee6587b51a0e41032fc` (`docs(bmad): close story 5.2 as done with merge and ci evidence`): 5.2 plan `done` with a Completion block (the oversized-422 finding cited from its Review Triage Log row 10), contribution-log `2026-11-19: Completion` entry. The `story-5-2-closure-pending` memory and its `MEMORY.md` line are deleted. `baseline_revision` is that commit, so the review diff covers only Story 5.3. Story 5.3 work stays uncommitted (CLAUDE.md: BMAD workflows never commit).

- **Implementation (2026-11-19).** Files: `apps/api/migrations/0003_project_save.sql` (new); `apps/api/src/application/projects.ts` (`saveDraftProject`, `SaveOutcome`, `ExpectedVersion`, `SAVE_LOCK_TIMEOUT`, `UnsupportedSaveError`; `ProjectRecord.savedAt`, `working_saved_at` in `ITEM_COLUMNS`); `apps/api/src/adapters/http/{etag,problem,projects}.ts` (`parseIfMatch`, `ItemVersion`; `staleWriteProblemBody`, `sendStaleWriteProblem`, `55P03`/`40P01` → `lock_timeout` in `toProblemCode`; `save` handler and `PUT /projects/:id` as `owner`); `testing/test-app.ts` (public `PUT`); `packages/contracts/src/{content-item,problem,index}.ts` (`savedAtSchema`, `projectItemSchema.savedAt`, `staleWriteProblemSchema`, `StaleWriteProblem`); tests `etag.test.ts`, API `problem.test.ts`, `route-policies.test.ts`, contracts `content-item.test.ts` and `problem.test.ts`, `content-schema.integration.test.ts`, `projects.integration.test.ts` (create now expects `savedAt` equal to the stored `working_saved_at`), new `project-save.integration.test.ts` (47 tests); README; `deferred-work.md`. No new dependency, no CI, runner or harness change, `database.ts` unchanged (a trigger changes no column type), no existing contract shape changed except the planned `projectItemSchema.savedAt`. Choices the plan left open:
  - **`savedAt` serialization.** pg parses `timestamptz` into a `Date` (microseconds truncated to milliseconds); `toISOString()` gives RFC 3339 UTC with exactly three fractional digits. `savedAtSchema` is `z.iso.datetime({ precision: 3 })` (Z only, no offset). Checked that pg's millisecond parsing (`1000 * parseFloat(fraction)`, then `Date.UTC`) truncates every three-digit fraction exactly.
  - **`staleWriteProblemSchema`** is a loose object (RFC 9457 extension members pass through, like `problemDocumentSchema`) with `status: 412`, `code: "precondition_failed"`, required `reason`, `savedAt` (`savedAtSchema`, non-null) and `savedFrom: string | null`. The API always sends `savedFrom: null` and builds the body with the type, so it cannot drift from the schema. 412 stays out of `GENERIC_CODES`.
  - **`parseIfMatch`** accepts exactly one `"<lowercase uuid>.<[1-9][0-9]{0,18}>"` after trimming HTTP optional whitespace (spaces, tabs); a header array (repeated header) is refused. Everything else is `undefined` → 428. The parts stay strings; a 19-digit value above the `bigint` maximum parses but can never equal a stored version, so it ends as 412 `saved_elsewhere`, not an error.
  - **Lock timeout.** `SELECT set_config('lock_timeout', $1, true)` is the transaction-local `SET LOCAL` with a bound value, so no SQL is built from a string.
  - **Draft-only.** The locking `SELECT` also reads `content_state`; anything but `draft` throws `UnsupportedSaveError` (500, rolled back, nothing written). Unreachable through the API today (only Drafts exist), tested with an admin-made `unpublished` row. Save of other states is 5.6.
  - **Lock-failure mapping** is by SQLSTATE in `toProblemCode`, so it applies to every route, and `handleError` logs it at info as a rejected request.
  - **Tests.** Contention is staged with a superuser session holding the item row `FOR UPDATE`; the barrier waits until the expected number of `portfolio_api` sessions show `wait_event_type = 'Lock'` in `pg_stat_activity`. The 50-way race fires 50 Saves under the held lock, waits for the pool's 10 connections to wait on it, then releases. The deadlock test creates `test_save_waits()` and a `BEFORE UPDATE … WHEN (OLD.id = <id>)` trigger as the admin, holds an advisory transaction lock with `SET LOCAL deadlock_timeout = '10s'`, waits until Save waits on it while holding the row lock, then requests the row lock: Save's own 1 s deadlock check makes it the victim (503 in under 1.9 s, before the 2 s lock timeout); trigger and function are dropped in `finally`. The clock-skew test fakes only `Date` (`vi.useFakeTimers({ toFake: ["Date"] })`) six hours ahead. "Nothing written" compares the row's Working Copy, `edit_version`, `content_state` and `working_saved_at::text` (microseconds) before and after.
  - **5.2 schema tests kept meaningful.** With the trigger, every owner-run UPDATE in `content-schema.integration.test.ts` would now fail on the trigger first, making the 5.2 check tests vacuous; each now carries `edit_version = edit_version + 1` and asserts the refusing constraint by name (`content_item_lc1`, `content_item_working_copy_whole`, `content_item_working_body_check`, `content_item_live_revision_pending`). The 5.2 "sets edit_version 0" UPDATE case is dropped: the trigger makes it unreachable (covered by the step tests); the `edit_version 0` INSERT case still proves the CHECK. The 42501 UPDATE cases now carry the bump too, so the missing privilege is what refuses them. The rolled-back four-state test's UPDATE carries the bump.

- **Mutation checks (2026-11-19, PostgreSQL 18.6, each reverted; files compared byte-identical with backups afterwards).**
  1. `FOR UPDATE` removed from the locking `SELECT`: "two Saves released together", "50 concurrent Saves" and "stamps saved-at after the lock wait" fail (3 failed): two Saves read v1, both pass, the second UPDATE adds 1 to v2.
  2. `CREATE TRIGGER` removed from `0003`: the trigger shape test, all eight portfolio_api step cases, the owner/superuser rewind and the multi-row case fail (11 failed).
  3. `REVOKE EXECUTE … FROM PUBLIC` removed: the trigger shape test fails (`publicExecute: true`, 1 failed).
  4. The ETag comparison moved after the UPDATE in the same transaction: the 200, `saved_elsewhere`, both `restored` and both race tests fail (6 failed).
  5. The `55P03`/`40P01` mapping removed: the lock-timeout and deadlock tests fail with 500 (2 failed).
  6. `working_saved_at: new Date()` (application clock): the six-hour skew test fails (1 failed).
  7. `now()` instead of `statement_timestamp()`: "stamps saved-at after the lock wait" fails (1 failed).

- **Verification (2026-11-19, final tree; implementer).** PostgreSQL containers from README "Integration tests" (`postgres:18.6@sha256:e3d24f…`, `postgres:17.12@sha256:dbb962…`; server versions 18.6 and 17.12). `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18: exit 0 (unit 26 files / 1094 tests, integration 6 files / 187 tests, build tests 6, Playwright 98; `audit:deps` with the one known non-blocking finding `GHSA-g3hv-75wg-m249`). `pnpm test:integration` on PostgreSQL 17: 6 files / 187 tests passed. `project-save.integration.test.ts` run three more times on each version: 47/47 each time. **Not done:** the independent review (DoD item 5, high risk) and the remote seven-job CI run.

- **Review patches (2026-11-19, Review Triage Log rows 1, 3, 5).** Row 1: `saveDraftProject` now rolls the transaction back on the 404 and 412 outcomes. Inside the callback they throw a module-private `RejectedSave` carrying the outcome, so Kysely issues ROLLBACK; `saveDraftProject` catches it outside the transaction and returns the outcome. The public `SaveOutcome` API and the handler are unchanged; the doc comment says a mismatch or a missing item rolls back. Row 3: README item shape now includes `savedAt`. Row 5: the `0003` header comment and README qualify "an old ETag can never become valid again": it holds as long as a restore rotates `db_epoch` before the API takes traffic (AD-21, the restore runbook); no SQL change.
  - **Rollback check (one-off, reverted; PostgreSQL 18.6; superseded as evidence by the regression tests below).** A harmless write placed before the comparison, `UPDATE content_item SET working_saved_at = statement_timestamp(), edit_version = edit_version + 1 WHERE id = $1`, on the patched code: every 412 and 404 row-identity assertion passed (the AC2 loser's `expect(after).toEqual(afterA)`, both `restored` tests, every race loser); the 5 failures were all on success paths, where the probe bumps the winning Save a second time (`edit_version` 3 instead of 2, ETag `.3`). Control, the same probe on the previous COMMIT behaviour: 7 failed, adding both `restored` tests (the probe's write was committed on a 412). File restored byte-identical from a backup.
  - **Scoped re-run on the patched tree:** `project-save.integration.test.ts` and `projects.integration.test.ts` on PostgreSQL 18.6 (87 passed) and `project-save.integration.test.ts` on 17.12 (47 passed); `apps/api` typecheck and ESLint on `application/projects.ts` clean.

- **Acceptance-criterion mutation (2026-11-19, orchestrator; Review Triage Log row 4).** "The `If-Match` check moved after the transaction", as written: the epoch and version comparison removed from the transaction and run on the locked row's values after it committed, so the write always lands. On PostgreSQL 18.6, `project-save.integration.test.ts`: 6 failed, 41 passed (the 200 case, AC2's `saved_elsewhere`, both `restored` cases, both races). `application/projects.ts` restored from a backup and compared byte-identical.

- **Verification (2026-11-19, tree after the review patches; orchestrator; superseded by the final-tree run below).** Containers `portfolio-pg18` (server 18.6) and `portfolio-pg17` (17.12) from README "Integration tests". `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18.6: every step exit 0 (unit 26 files / 1094 tests, integration 6 files / 187 tests including all 47 in `project-save.integration.test.ts`, build tests 6, Playwright 98; `audit:deps` with the one known non-blocking `GHSA-g3hv-75wg-m249`). `pnpm test:integration` on PostgreSQL 17.12: 6 files / 187 tests passed. Every I/O matrix row has a covering test in `project-save.integration.test.ts`, and each ran and passed in these runs. The independent review (DoD item 5) is done: Review Triage Log. **Not verified:** the remote seven-job CI run (needs the Git phase).

**Owner build-review decisions (2026-11-19):** the implementation report, local verification and the independent concurrency/data-integrity review are accepted as sufficient for the local commit phase; this is not final story approval. On the review findings: (1) Fastify rejecting malformed JSON, unsupported media types and oversized bodies before the handler's id and `If-Match` checks is accepted, with production's 401 before parsing preserved, and no extra machinery (Review Triage Log row 2); (2) the `BEFORE UPDATE` trigger stays; the ordering consideration is documented for future migrations, with no claim that a superuser cannot bypass or disable it (row 7); (3) the timing-sensitive concurrency tests stay, revisited only if CI shows real instability (row 10); (4) `statement_timestamp()` and the Draft-only limitation are accepted (Plan Change Log); (5) pool exhaustion stays deferred and non-blocking, with no connection-pool infrastructure in this story (row 6). The 404/412 rollback must stay covered by regression tests. Local commits authorized for the Story 5.3 work, keeping the Story 5.2 closure `3aa6adc` unchanged; push, PR, merge and `done` need separate approvals.

- **After the build review (2026-11-19, orchestrator).**
  - **Rollback regression tests** (`project-save.integration.test.ts`, "how the Save transaction ends"): the transaction-control statements Kysely sends through the pool client during one Save are recorded with a spy on `pg.Client.prototype.query`; a 200 ends `["begin", "commit"]`, and a 412 `saved_elsewhere`, a 412 `restored` and a 404 for an unknown id each end `["begin", "rollback"]`. Mutation: `saveInTransaction` returning the 404/412 outcomes instead of throwing them (the earlier COMMIT behaviour) fails exactly these three tests (3 failed, 48 passed, PostgreSQL 18.6); `application/projects.ts` restored byte-identical. Without them no test distinguished COMMIT from ROLLBACK, since nothing precedes the comparison.
  - **Trigger documentation** (Owner decision 2): the `0003` header comment and README "Product migrations" now say the table owner or a superuser can drop or disable the trigger (the runtime role cannot), and that BEFORE row triggers fire in name order, so a later migration must not add a `BEFORE UPDATE` trigger writing `edit_version` (an `AFTER ROW` re-check would be needed). Comment and documentation only; no SQL change. The Owner Learning Summary says the same.

- **Verification (2026-11-19, final tree after the rollback regression tests and trigger documentation; orchestrator).** Same containers and CI-order command with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18.6: every step exit 0 (unit 1094, integration 6 files / 191 tests including all 51 in `project-save.integration.test.ts`, build tests 6, Playwright 98; `audit:deps` with the one known non-blocking `GHSA-g3hv-75wg-m249`). `pnpm test:integration` on PostgreSQL 17.12: 191 passed. **Not verified:** the remote seven-job CI run.

**Completion (2026-11-20):**
- **PR #26** (`story/5-3-save-if-match-conflict-detection`, commits `3aa6adc` (Story 5.2 closure), `f4b1486`, `8b86ad5`, `04e23e6`): PR run `44546555951` on head `04e23e62fe19cf7296e631f124318f0ae30ab5c0`, with all seven jobs successful: Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17) and Dependency audit and public bundle.
- **Independent review of PR #26:** done by the Owner through direct GitHub inspection, with no blocking findings. GitHub holds no review objects for PR #26; this plan is the record. The local build review is the Review Triage Log above. The accepted residual risks stay documented: Review Triage Log rows 2 (body-parse errors answer before the 404/428 checks), 6 (pool exhaustion answers 500, deferred in `deferred-work.md`), 7 (a later-named `BEFORE UPDATE` trigger could override the version check) and 10 (timing-sensitive deadlock and clock-skew tests).
- **Merge:** with the Owner's approval on 2026-11-19 (14:47:11 UTC) as merge commit `d90b81fa0a5e94e88afe55cc75d115b8f0fb1d2c` (parents `227846d378f6e422accd3d256ba7bc9d02817966`, `04e23e62fe19cf7296e631f124318f0ae30ab5c0`; `feat: merge save draft projects with if-match and conflict detection (#26)`).
- **`main`:** the `push` run on `d90b81f`, `44547530024`, succeeded in all seven jobs.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-20** with `git fetch`, `gh pr view 26`, `gh run view 44546555951` and `gh run view 44547530024`, and `git log -1 --format=%P d90b81f`, before the Story 5.5 work.
- **Owner:** authorized marking Story 5.3 `done` on this evidence (Story 5.5 Owner Decision 6, 2026-11-20), with the closure recorded as its own commit in the Story 5.5 PR under the CLAUDE.md Branches rule.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

- **2026-11-19, build: Save stamps `working_saved_at` with `statement_timestamp()`, not `now()`.** Design Notes wrote `working_saved_at = now()`. `now()` is the transaction's start, taken before the row-lock wait: a Save that began, waited behind another Save for up to 2 s and then wrote (with an ETag it had re-read meanwhile, or as the first holder after an operator lock) would stamp a time earlier than the commit it waited for, so saved-at could go backwards between successive Saves. `statement_timestamp()` is the start of the UPDATE statement, which runs only after the lock is granted and therefore after the previous holder committed. Still the database clock (Boundary "Saved-at is the database clock"); create keeps `now()` (no wait precedes its INSERT). Test: "stamps saved-at after the lock wait"; mutation 7 shows `now()` fails it. Amended: the Design Notes SQL block. KEEP: everything else in the transaction.
- **2026-11-19, build: a 404 or 412 ends the Save transaction with COMMIT, not ROLLBACK.** Design Notes say "ROLLBACK" on those paths. Kysely's `transaction().execute` commits when the callback returns; on the 404 and 412 paths the transaction has run only `set_config` (transaction-local) and the locking `SELECT`, so the commit writes nothing and releases the lock exactly as a rollback would. Throwing to force a rollback would add a control-flow exception for no observable difference; every "nothing written" test compares the row byte-for-byte. Errors (55P03, 40P01, any other) still throw and roll back.
- **2026-11-19, review: a 404 or 412 rolls the Save transaction back (supersedes the "COMMIT, not ROLLBACK" entry above).** Triggered by Review Triage Log row 1: with COMMIT, "a rejected Save writes nothing" rested on no statement preceding the comparison; a later statement placed there (5.6 reference work, for example) would be committed on a 412. The outcomes are now thrown inside the transaction as a module-private `RejectedSave`, so Kysely rolls back, and returned by `saveDraftProject` after it, matching the frozen matrix ("Locked compare, rollback") and the Design Notes. Proven with a one-off probe write before the comparison (Implementation Notes, Review patches). KEEP: `SaveOutcome`, the handler and every other part of the transaction.
- **2026-11-19, build: Save of a non-Draft is a 500 (`UnsupportedSaveError`).** The plan's Never list excludes Save of Published, Pending or Unpublished items but names no response. The locking `SELECT` reads `content_state` and throws for anything but `draft`, so a later state cannot be saved by accident before 5.6 defines it; unreachable through the API today.

## Review Triage Log

Lenses: `quick` (Q, pinned, inspection-only) and the independent data-integrity and concurrency review required by DoD item 5 (D, a second agent given the code, not this plan; it reproduced its findings with scratch scripts against the built `apps/api/dist` on PostgreSQL 18.6 and 17.12 and modified no repository file). Both reported before triage.

| # | Source | Finding | Verdict | Route | Evidence / outcome |
|---|---|---|---|---|---|
| 1 | Q | The 404 and 412 paths of `saveDraftProject` end the transaction with COMMIT, while the frozen matrix says "Locked compare, rollback" and Design Notes say ROLLBACK; the Plan Change Log entry was the implementer's own call | medium | patch | Confirmed: the transaction callback returns `not_found`/`stale`, so Kysely commits. Nothing is written before the comparison today, so the stored row is unchanged, but "a rejected Save writes nothing" then rests on statement order: a statement placed before the comparison (5.6 reference work, for example) would be committed on a 412. The implementer's mutation 4 (compare after the UPDATE) shows exactly that write persisting. Fix: the 404 and 412 outcomes roll the transaction back. |
| 2 | Q, D | Fastify parses the body before the handler, so a body error (415 `text/plain`, 413, 422 broken JSON) answers before the 404 id check and the 428 `If-Match` check, unlike the literal order in the frozen Always list | low | reject (raised to Owner) | Reproduced by D (`order.mjs`: bad id + broken JSON → 422, bad id + `text/plain` → 415, no `If-Match` + no body → 428; zero database calls). No connection opens and nothing is written either way; only the status for a request that is wrong twice differs, which the CMS does not send. Holding the literal order needs a route-level `preParsing` hook that duplicates the handler's id and `If-Match` checks. Recorded as a known deviation for the Owner. |
| 3 | Q | README "Project routes" still gives the item shape as `{ id, contentState, body, governance }`; `projectItemSchema` is strict and now requires `savedAt` | low | patch | Confirmed in `README.md`; direct correction. |
| 4 | Q | The mutation check recorded as 4 ("ETag comparison moved after the UPDATE in the same transaction") is not the acceptance criterion's "the `If-Match` check moved after the transaction" | low | patch | Confirmed against Implementation Notes. Run the criterion's mutation as written on the patched tree and record it (orchestrator). |
| 5 | D | `0003` and README say an old ETag can "never" become valid again; after a backup restore that keeps `db_epoch`, it can | low | patch | Reproduced by D (`restore.mjs`: dump at v1, save to v2, restore, Owner saves to v2, the pre-restore ETag `E.2` overwrote it). The guarantee depends on AD-21's restore step rotating `db_epoch` before the API takes traffic (Design Notes "Restore window"; epic 4). The new wording overstates it: qualify it. |
| 6 | D | With the row lock held and more than 10 Saves waiting, requests queued behind the pool hit pg-pool's 5 s acquire timeout and answer 500 `internal_error`, not 503 | low | defer | Reproduced by D (`exp.mjs` E6: 40 Saves on a held lock → 30 × 503, 10 × 500 after 6.1 s; PostgreSQL 18 and 17). Nothing is written. A pool-acquire timeout is a 500 on every route since 5.1/5.2; Save makes it easier to reach. Single-Owner CMS traffic does not reach it. Deferred: map pool exhaustion to a retryable problem. |
| 7 | D | A later BEFORE UPDATE trigger whose name sorts after `content_item_edit_version_step` can change `NEW.edit_version` after the check | low | reject (raised to Owner) | Reproduced by D with a migrator-created `zz_later` trigger. Only the migrator can create triggers and migrations are reviewed. The robust form is an AFTER ROW check, but Owner Decision 5 fixes a `BEFORE UPDATE` trigger; changing it is the Owner's call. |
| 8 | D | No test detects `lock_timeout` leaking onto a pooled connection; a session-level `SET` would pass every test | low | reject | D verified it does not leak today (`set_config(…, true)`; `current_setting('lock_timeout')` is `0` on the same backend after 200, 412 and 55P03). A guard test needs a single-connection pool fixture for a regression no current code path makes. |
| 9 | D | `working_saved_at` can go backwards (database clock stepped back; the API role may write any value); two Saves in one millisecond share `savedAt` | low | reject | The grant follows Owner Decision 5; arbitrary values are reachable only through API code that stops using the database clock, the risk accepted in Story 5.2 (Review Triage Log row 6). Millisecond precision is Owner Decision 3. |
| 10 | D | The deadlock test needs the holder's `FOR UPDATE` to start waiting within about 1 s, and the skew test assumes the container clock within 60 s of the host | low | reject (residual) | A slow runner makes these fail, never pass falsely. Stable in the implementer's 8 runs and D's runs on both versions. Kept as a known CI-flake risk. |
| 11 | D | A lost connection during COMMIT gives 500 with an unknown outcome, and a retry with the same ETag then gets 412 against the client's own write; a failing ROLLBACK after 55P03 surfaces as 500 | low | reject | Inherent without an idempotency key, which the intent does not include; nothing is written twice. |
| 12 | D | The ETag carries no item id, so item A's ETag is accepted as `If-Match` for item B when both hold the same version | low | reject | The ETag format is frozen (Boundaries: "ETag format … unchanged"); clients treat it as opaque per item, as HTTP allows. |
| 13 | D | `FOR UPDATE` is stronger than the `FOR NO KEY UPDATE` the UPDATE needs and will block future foreign-key checks against `content_item` | low | reject (note for 5.6) | The frozen Approach names `FOR UPDATE`; no table references `content_item` with a foreign key that inserts concurrently today except `project`, written only at create. Story 5.6, which adds reference locks, should weigh `FOR NO KEY UPDATE`. |
| 14 | Q | The acceptance criterion "all seven CI jobs pass" has no evidence | false | reject | A remote check that needs the Git phase; the plan already records it as not done. Not a defect in the change. |

## Design Notes

**Save transaction (READ COMMITTED, the default):**

```sql
BEGIN;
SET LOCAL lock_timeout = '2s';                       -- SAVE_LOCK_TIMEOUT, > deadlock_timeout (1s)
SELECT ci.edit_version, ci.working_saved_at, ss.db_epoch
  FROM content_item ci JOIN project p ON p.item_id = ci.id CROSS JOIN site_state ss
 WHERE ci.id = $1 FOR UPDATE OF ci;                  -- none → 404, ROLLBACK
-- in TS: epoch ≠ ETag epoch → 412 restored; version ≠ ETag version → 412 saved_elsewhere; ROLLBACK
UPDATE content_item SET working_body = $2, working_governance = $3,
       working_schema_version = 1, working_saved_at = statement_timestamp(), edit_version = edit_version + 1  -- after the lock wait (Plan Change Log)
 WHERE id = $1 RETURNING …, (SELECT db_epoch FROM site_state) AS db_epoch;
COMMIT;
```

- *Why the lock.* Under READ COMMITTED each statement sees what was committed when it started. Without `FOR UPDATE`, two Saves could both read v1, both pass the check, and the second `UPDATE` (after waiting for the first) would add 1 to v2: two winners, a lost update. `FOR UPDATE` makes the second Save wait at the `SELECT`; when the first commits, PostgreSQL hands the waiter the *new* row (v2), so its comparison fails and it answers 412. Check and write are covered by the same lock: no time-of-check/time-of-use gap.
- *Lock set and order.* Save's lock set is one row, the target, so ascending-id order holds trivially and two Saves cannot deadlock each other; Save never locks `site_state` (only Publish increments `content_version`). 5.6 adds reference targets `FOR SHARE` in ascending id. AD-5's "deadlock freedom never claimed unverified" stands: the deadlock test injects a second lock through a test-only trigger (created by the admin, dropped in `finally`, like 5.2's `NOT VALID` check); the admin session raises its own `deadlock_timeout` so Save is the victim.
- *Errors.* A thrown pg error rolls the Kysely transaction back; `55P03` and `40P01` become 503 `lock_timeout` in the root handler for every route. The client may retry with the same ETag; nothing was written.
- *`If-Match`.* Strong, exactly one ETag in the API's own format. `*` would mean "overwrite whatever is there", which is last-write-wins; a weak or foreign value cannot identify a version. All are 428, never 412, because a 412 must carry a reason. Comparison is per part, as strings, so no bigint parsing.
- *Version integrity in the database:*

```sql
GRANT UPDATE (working_body, working_governance, working_schema_version, working_saved_at, edit_version)
  ON content_item TO portfolio_api;
CREATE FUNCTION content_item_edit_version_step() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.edit_version IS DISTINCT FROM OLD.edit_version + 1 THEN
    RAISE EXCEPTION 'edit_version must increase by exactly 1' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION content_item_edit_version_step() FROM PUBLIC;
CREATE TRIGGER content_item_edit_version_step BEFORE UPDATE ON content_item
  FOR EACH ROW EXECUTE FUNCTION content_item_edit_version_step();
```

  A grant decides *which columns* a role may write, never *which values*; a `CHECK` sees only the new row. A `BEFORE UPDATE` row trigger sees `OLD` and `NEW`, so it is the smallest mechanism that can enforce "+1". It also refuses an UPDATE that forgets the bump, so later stories (Publish, Discard) fail loudly instead of silently reusing an ETag. Trade-offs: the rule is per UPDATE statement, not per transaction (a later transaction updating one item twice must bump twice, still monotonic); the table owner could drop the trigger (migrations are reviewed). Alternative considered: a trigger that *sets* `NEW.edit_version = OLD + 1` with no grant on `edit_version`; rejected because it rewrites values silently and hides the increment from the Save SQL.
- *Restore window.* The epoch is read in the locking statement. A Save racing an operator's epoch rotation can still pass; AD-21 rotates the epoch as part of the restore before the API takes traffic, which epic 4's runbook must state.

## Verification

**Commands:**
- `docker info`, then the PostgreSQL 18 and 17 containers from README "Integration tests".
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` -- expected: all pass; `test:integration` run once per PostgreSQL version.

**Manual checks:**
- Mutation checks from the acceptance criteria, each result recorded.
- Independent review (DoD item 5, high risk), handed the code, not this plan: atomicity of check and write under READ COMMITTED; every write `portfolio_api` can make to `content_item` and `edit_version`; lock-timeout and deadlock paths leaving no write; 401 before lookup; test-root isolation.

## Owner Learning Summary

_AI-generated learning material (Definition of Done item 11). The Owner does not rewrite or approve it._

### 1. What was implemented

- **`PUT /api/projects/:id` (Save)**, `owner` in production (so 401 today), `public` on the test root. It replaces a Draft's Working Copy only if the client proves, with `If-Match`, that it edited the version currently stored.
- **Migration `0003_project_save.sql`**: `portfolio_api` may now UPDATE five columns of `content_item` (the four Working Copy columns and `edit_version`), and a trigger makes every UPDATE of that table raise `edit_version` by exactly 1.
- **`application/projects.ts`**: `saveDraftProject`, the one transaction that locks, compares and writes. It returns `saved`, `not_found` or `stale` (with the reason and the stored saved-at); lock failures are thrown.
- **`adapters/http`**: `parseIfMatch` (etag.ts), the `save` handler (projects.ts), the 412 body and the `55P03`/`40P01` → 503 mapping (problem.ts).
- **Contracts**: `savedAtSchema`, `projectItemSchema.savedAt` (Create, Read and Save all return it) and `staleWriteProblemSchema` for the 412.

### 2. How it works

**Optimistic concurrency with ETags.** Every item response carries `ETag: "<db_epoch>.<edit_version>"`. A client that wants to save sends that value back as `If-Match`: "write this only if the item is still the version I read". Nobody holds a lock while a person is typing; the check happens only at the moment of the write. That is *optimistic*: it assumes conflicts are rare and detects them instead of preventing them with long-held locks. A React analogy: it is like a `setState(prev => …)` that refuses to apply when `prev` is not the state you rendered from.

The handler checks cheap things first, without touching the database: the id's syntax (404), the `If-Match` syntax (428), then `projectSaveSchema` (422). Only then does it open a connection and run:

```sql
BEGIN;                                                   -- READ COMMITTED
SELECT set_config('lock_timeout', '2s', true);           -- = SET LOCAL
SELECT ci.content_state, ci.edit_version, ci.working_saved_at, ss.db_epoch
  FROM content_item ci JOIN project p ON p.item_id = ci.id CROSS JOIN site_state ss
 WHERE ci.id = $1 FOR UPDATE OF ci;                      -- waits if another Save holds the row
-- in TypeScript: epoch differs → 412 restored; version differs → 412 saved_elsewhere; either one ROLLBACK
UPDATE content_item SET working_body = $2, …, working_saved_at = statement_timestamp(),
       edit_version = edit_version + 1
 WHERE id = $1 RETURNING …;
COMMIT;
```

**Why `FOR UPDATE` is essential under READ COMMITTED.** PostgreSQL's default isolation, READ COMMITTED, gives each *statement* a fresh snapshot of committed data. Without the lock, two Saves holding v1 could both run the `SELECT`, both see v1, both pass the check, and both `UPDATE`: the second UPDATE waits for the first, then re-reads the row (now v2) and adds 1 again, giving v3. Two "successful" Saves, the first one's content silently overwritten: a *lost update*. With `FOR UPDATE`, the second Save's `SELECT` itself waits for the first transaction to finish, and then PostgreSQL hands it the *new* row (v2), so its comparison fails and it answers 412. The check and the write sit under the same row lock: no time-of-check/time-of-use gap. Mutation 1 removed `FOR UPDATE` and both race tests failed with two winners.

**Lock ordering and deadlocks.** A deadlock needs two transactions each waiting for a lock the other holds. Save locks exactly one row (its item) and never `site_state`, so two Saves can only queue, never deadlock. When later stories lock more rows (5.6 locks reference targets), they must lock in one global order (ascending id) so no cycle can form. Deadlock-freedom is not assumed: the test builds a real cycle (a test-only trigger makes Save wait for an advisory lock the test session holds, while the test session asks for the row Save holds) and checks Save loses cleanly. PostgreSQL detects the cycle after `deadlock_timeout` (1 s), aborts one transaction with `40P01`, and the other continues.

**Timeouts and 503.** `lock_timeout = 2s` (transaction-local, so it never leaks to the pooled connection's next user) bounds how long a Save waits; PostgreSQL then aborts it with `55P03`. It is set above `deadlock_timeout` so a real deadlock is reported as a deadlock first. Both errors roll the transaction back, so nothing is written, and both become `503 lock_timeout`: retry is safe, with the same ETag. The server itself never retries: a retry policy belongs to the client, which knows whether the user is still there.

**The 412 body.** `{ title, status: 412, code: "precondition_failed", reason, savedAt, savedFrom: null }`. `reason` is `restored` when the ETag's epoch is not the database's (the database was restored from a backup; epoch compared first) and `saved_elsewhere` when only the version differs. `savedAt` is when the stored Working Copy was saved, so the editor can say "saved elsewhere at 10:15". `savedFrom` is `null` until authentication can say *who or what* saved (deferred-work).

**Version integrity in the database.** A column grant decides *which* columns a role may write, never *which values*; a `CHECK` constraint sees only the new row. A `BEFORE UPDATE … FOR EACH ROW` trigger sees `OLD` and `NEW`, so it can enforce "`NEW.edit_version = OLD.edit_version + 1`" for every UPDATE, by every role, superuser included, while the trigger is enabled (see the limits in section 4). A rewind (which would make an old ETag valid again), a `+0`, a `+2` or an UPDATE that forgets the bump all fail with `23514`. The trigger only checks; it never sets the value, so the increment stays visible in Save's SQL. `EXECUTE` on the function is revoked from `PUBLIC` (PostgreSQL grants it by default); firing a trigger needs no `EXECUTE`.

### 3. Why this approach

- **Optimistic over pessimistic locking.** A pessimistic editor lock ("Anna is editing") needs lock expiry, stealing and crash recovery, and blocks a second tab for the whole editing session. ETags cost one integer comparison at write time and detect every conflict; the row lock lasts milliseconds.
- **Why 428, never 412, for a missing or odd `If-Match`.** `*` means "overwrite whatever is there" (last write wins), and a weak or foreign ETag cannot name a version. Refusing them with 428 keeps every 412 meaningful: a 412 always carries a reason.
- **Strings, not numbers.** `edit_version` is a `bigint`; the ETag parts are compared as strings, so no JavaScript number ever rounds a version.
- **`statement_timestamp()` instead of `now()`.** `now()` is frozen at the transaction's start, *before* the lock wait; the UPDATE's statement time comes after the previous Save committed, so saved-at never goes backwards across Saves (Plan Change Log; mutation 7).
- **Trigger that checks vs trigger that sets.** A trigger that silently set `edit_version = OLD + 1` would also work, but it would hide the increment from the reader of the Save SQL and accept wrong values silently. The checking trigger makes a later write path (Publish, Discard) that forgets the bump fail loudly in tests.

### 4. Important details and pitfalls

- **The rule is per statement.** A transaction that updates one item twice must bump twice; that is still monotonic.
- **Limits of the trigger.** The table owner (the migrator) or a superuser can drop or disable it (`ALTER TABLE … DISABLE TRIGGER`, or a superuser's `session_replication_role = replica`); the runtime role can do neither, and migrations are reviewed. So the guarantee covers `portfolio_api`, not a database administrator.
- **Restore window.** The epoch is read in the locking statement. A Save racing an operator's epoch rotation could still pass; the restore runbook (epic 4) must rotate the epoch before the API takes traffic.
- **Rejecting means rolling back.** The 404 and 412 outcomes are thrown inside the transaction and caught outside it, so Kysely issues ROLLBACK. Returning them would COMMIT; that writes nothing today, but any statement later added before the comparison would then be committed on a 412 (Review Triage Log row 1).
- **Body parsing comes first.** Fastify parses JSON before the handler, so broken JSON, a `text/plain` body or an oversized body is 422/415/413 even with a bad id or no `If-Match`. Everything the handler checks follows the planned order; no connection opens either way (Review Triage Log row 2, raised to the Owner).
- **Trigger order.** PostgreSQL fires BEFORE row triggers in name order, so a later BEFORE trigger sorting after `content_item_edit_version_step` could change `edit_version` after the check. Only the migrator can add triggers; an AFTER ROW check would close it, but that changes Owner Decision 5 (Review Triage Log row 7).
- **Pool exhaustion.** Under a long-held row lock, Saves queued behind the 10-connection pool can hit pg-pool's 5 s acquire timeout and get 500 instead of 503; nothing is written (deferred, row 6).
- **Pool queueing.** In the 50-way test only 10 Saves (the pool size) reach PostgreSQL at once; the rest wait for a connection. Each still sees the committed v2 and answers 412.
- **No content in logs.** A sentinel planted in saved content never appears in a log line, across the 200, 412, 428, 500 and 503 paths.
- **Faking the clock in tests.** Only `Date` is faked (`toFake: ["Date"]`); faking timers too would freeze pg's and Fastify's own timeouts.

### 5. Verification

- Unit: the `If-Match` parser (every malformed form), the 412 body, the SQLSTATE mapping, the contract schemas, route enumeration (production lists `PUT /api/projects/:id` as `owner`).
- Integration on PostgreSQL 18.6 and 17.12 (187 tests each, Save file repeated three times per version): every matrix row, the privilege matrix and trigger cases, lock timeout, a real deadlock, a two-way barrier race and a 50-way race with exactly one winner, a six-hour clock skew, and production's 401 before any lookup. The full local gate in CI order passed.
- Seven mutation checks, each failing the matching tests and reverted.
- The acceptance criterion's own mutation (the `If-Match` check after the transaction) fails 6 tests.
- The independent data-integrity and concurrency review (DoD item 5) reproduced its findings against real PostgreSQL 18.6 and 17.12; three were patched (rollback on 404/412, README shape, restore wording), one deferred, the rest rejected or raised to the Owner (Review Triage Log). After the patches the full gate was rerun.
- Not yet done: CI on the PR (seven jobs) and the Owner's approval. The story is `built`: implemented and locally verified, not `done`.
