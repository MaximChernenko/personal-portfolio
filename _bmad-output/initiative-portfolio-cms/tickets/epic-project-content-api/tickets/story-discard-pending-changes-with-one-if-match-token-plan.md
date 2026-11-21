---
title: 'Discard Pending Changes with one If-Match token'
type: 'feature'
ticket: '7'
created: '2026-11-21'
status: 'done'
baseline_revision: 'b9fb4066d6f9911784bbdffd91c137fe2af2adc3'
route: 'full'
route_source: 'pinned'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'independent-high-risk']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Since 5.6, a Save on a Published Project creates Pending Changes, but nothing removes them, so the item stays Published with Pending Changes until Publish (9.5). R4 and AD-4 require Discard: only from Published with Pending Changes, with `If-Match`, removing the Working Copy (W) and its working references while the live revision stays byte-identical. R8 and AD-5 require that an editor still holding the pre-Discard ETag gets 412 `discarded` and can never bring the discarded draft back.

**Approach:** Add `POST …/projects/:id/discard` (owner policy; test root `public`; no request body read), reusing 5.3/5.6's transaction shape: one READ COMMITTED transaction, `lock_timeout`, the item row `FOR UPDATE`, ETag comparison, then the state rule, a fail-closed working-reference check and one UPDATE that clears W, stamps a new nullable `content_item.discarded_at` marker and raises `edit_version` by 1. A successful Save clears the marker in its existing single UPDATE, and a CHECK makes a marker and a W mutually exclusive, so a set marker always means the last W-changing operation was a Discard. Every 412 from Save and Discard names that latest change (`saved_elsewhere`, `discarded`, `restored`), with its database instant and the current ETag.

## Owner Decisions (2026-11-21)

1. **Story 5.6 closure** is the first, separate `docs(bmad)` commit on the 5.7 feature branch (Owner approval given 2026-11-21). Pre-checked 2026-11-21 with `gh` and `git`: PR #28 merged 2026-11-20 20:07:08 UTC as `b9fb4066d6f9911784bbdffd91c137fe2af2adc3` (parents `c29ba3465ae551714c069d928fbff95754ab1549`, `3bc175a02af033f92783246687893e3a220e470a`); merge tree identical to head `3bc175a`; PR run `44807317838` on `3bc175a`, seven jobs green; post-merge run `44808431956` on `b9fb406`, seven jobs green; no GitHub review objects or comments (independent review done by the Owner through GitHub inspection); only `main` on the remote. Written only on an explicit commit request.
2. **`discarded_at` marker (Q1 A).**
   - Migration `0005` adds nullable `content_item.discarded_at timestamptz` and `GRANT UPDATE (discarded_at)` to `portfolio_api` (no INSERT; create leaves it NULL).
   - Discard clears the four W columns, sets `discarded_at = statement_timestamp()` in the UPDATE after the row lock, and raises `edit_version` exactly once. It leaves the live revision, live pointer, `first_published_at` and `site_state` unchanged.
   - Marker lifecycle, chosen as the Owner prefers: every successful Save sets `discarded_at = NULL` in its existing single UPDATE. The CHECK `content_item_discarded_without_working_copy` (`discarded_at IS NULL OR working_body IS NULL`) makes this a database invariant for every role.
   - A stale request after a Discard gets 412 `discarded` with `savedAt = discarded_at`, never the older `published_at`.
   - No generic last-change infrastructure.
   - Handoff to 9.5 (Publish): Publish never sets the marker, and maps "W absent, marker NULL" to `published`. The CHECK guarantees the marker is NULL whenever a W exists, so no earlier Discard marker can survive into a Publish.
3. **Working references (Q2 A).**
   - AC1 is amended: for the v1 Project body, the working-slot reference set is empty when Discard succeeds. If it is unexpectedly non-empty, Discard fails closed with 500 and changes nothing (one `SELECT … LIMIT 1` in the transaction).
   - No reference-table write grants, deletion machinery, RLS or speculative schema support.
   - Deleting non-empty working references is deferred to the first reference-bearing story; that case is neither implemented nor tested here.
   - Stale-ETag checks precede the state rule and the reference check.
4. **Current ETag on every 412 (Q3 A).**
   - Every 412 `precondition_failed` from Save and Discard carries an `ETag` header built from the `db_epoch` and `edit_version` read by the locking statement: the values the comparison rejected against, under the item lock.
   - The RFC 9457 body and the contract schemas are unchanged.
   - The ETag is conflict metadata, not an authorization to retry. Tests show no rejected operation changes content.
5. **One plan (Q4 A).** About 4,500 tokens, kept as one high-risk story including the property-based test.
6. **Plan finalized as `ready-for-dev`** on the Owner's instruction. Build runs only after further Owner approval.

**Owner Decisions (2026-11-21, build review; recorded here at the Owner's request):**

7. **Implementation and deviations accepted.** Approved:
   - the shared Save/Discard locking step, keeping the 5.6 stale-snapshot fix;
   - migration `0005`: the nullable `discarded_at`, the column grant and the CHECK;
   - Save clearing `discarded_at`;
   - the fail-closed working-reference check;
   - the current ETag on every Save and Discard 412;
   - the renames `RejectedWrite` and `WRITE_LOCK_TIMEOUT`;
   - the documentation corrections, and the framework's 422 for a JSON-typed empty body.

   No further architecture changes.
8. **412 ETag regression coverage kept.** The 5.3 and 5.6 assertions that used to require no ETag on a 412 are replaced by assertions on the newly required header. They compare it with the version stored at the rejection point, not with the stale `If-Match`. No extra tests, no broad refactoring.
9. **CMS handoff accepted.** The CMS must never retry a Save or Discard automatically with the ETag of a 412. After a conflict it obtains the current Project state and requires user action before sending a new mutation. Discard is sent without a body. This is recorded in the existing `deferred-work.md` handoff and not implemented in 5.7.
10. **The isolated test anomaly is non-blocking.** The one unreproduced failure of the 5.6 "20 random Saves" test keeps its note (Review Triage Log row 4). Investigate it only if reproducible failures or CI evidence appear. No speculative fix.

The Owner authorized the Story 5.6 closure commit, the Story 5.7 planning and implementation commits, the push, the PR and CI. Merge and `done` need separate approval after an independent GitHub review.

## Boundaries & Constraints

**Always:**
- Check order: 401 before lookup (production) → id syntax 404 → `If-Match` 428 (both before any connection) → one transaction: missing item 404 → `db_epoch` 412 `restored` → `edit_version` 412 → (Discard only) state 409 `conflict` → working-reference check 500 → write. 404/409/412/500 roll back. 55P03/40P01 → 503 `lock_timeout`. Nothing is retried.
- 412 classification, read under the held lock: W present → `saved_elsewhere`, `working_saved_at`; else `discarded_at` set → `discarded`, `discarded_at`; else → `saved_elsewhere`, the live revision's `published_at` (5.6 behaviour; reachable today only by seeding). An epoch mismatch is `restored`, with the same `savedAt`. Every source NULL → `UnreadableProjectError`.
- A successful Discard writes only the W columns (NULL), `discarded_at` and `edit_version` (+1, one UPDATE). A successful Save writes only the W columns, `discarded_at` (NULL) and `edit_version` (+1, one UPDATE). A rejected Save or Discard writes nothing.
- `published_revision` rows, `live_revision_id`, `first_published_at`, every `content_reference` row, `slug_registry` and `site_state` are byte-identical across every Save and Discard, successful or not.
- The client never supplies or skips `edit_version`: the server writes `edit_version + 1`, enforced by the 0003 trigger.
- Lock set: the target row only, `FOR UPDATE` (5.6 Decision 3).
- Existing 5.3, 5.5 and 5.6 tests stay green, changed only by additive assertions and the privilege list.
- Real-PostgreSQL tests on 18 and 17. Seeded states are created only through `seedProject`.

**Never:** Publish, Unpublish, Delete, 412 `published`/`unpublished`; Project listing (5.4); CMS UI; reference extraction, reference writes, reference-table grants, RLS or reference-target locks; `FOR NO KEY UPDATE`; a nullable `savedAt`; populating `savedFrom`; a change to the 412 body or contract schemas; a lifecycle engine, event log, last-change columns, concurrency framework or retry layer; a new runtime dependency; any change to `published_revision`, LC-1..LC-4, the generated `content_state` or migrations 0001–0004.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| AC1 Discard | Pending at vN (W distinct from live), current ETag | 200, `published`, live body, `savedAt: null`, ETag `.N+1`; W NULL; `discarded_at` = DB time later than the W's save; live `md5(row::text)` and `liveSnapshot` equal; working slot empty | — |
| AC1 fail closed | Pending with a synthetic `working` reference (admin), current ETag | 500 `internal_error`; row and references unchanged | rollback |
| AC2 missing If-Match | Pending | 428, no connection, nothing changed | — |
| AC2 stale version | Pending; another tab Saved (vN+1) | 412 `saved_elsewhere`, `savedAt` = that Save's time, ETag `.N+1`; W kept | rollback |
| AC2 restored | Pending; ETag from another `db_epoch` | 412 `restored`, current ETag; nothing changed | rollback |
| AC3 no Pending Changes | Draft, clean Published, Unpublished; current ETag | 409 `conflict`; row incl. `edit_version` unchanged | rollback |
| Order | Stale ETag on a Draft; stale ETag on a Pending item with a synthetic working reference | 412, not 409 or 500 | rollback |
| AC4 stale Save | Tab B holds the pre-Discard ETag; Tab A Discarded | 412 `discarded`, `savedAt` = `discarded_at`, current ETag; nothing written | rollback |
| Discard vs Discard | Both tabs hold one ETag; A Discards first | B: 412 `discarded`, `savedAt` = A's `discarded_at` | rollback |
| Marker lifecycle | Discard → Save with the fresh ETag → Save with an older ETag → Discard again | Fresh Save 200, Pending, only the new body, `discarded_at` NULL; older-ETag Save 412 `saved_elsewhere` with the fresh Save's time; second Discard stamps a new, later marker | — |
| Save vs Discard | A Saves first; B Discards with the old ETag | B: 412 `saved_elsewhere`; A's W kept, marker NULL | rollback |
| AC5 race | Discard + 2 Saves with one ETag, queued on a held row lock | Exactly one 200, `edit_version` +1; the others 412 with the reason matching the winner | row lock |
| AC5 orders | After a Discard, B and C Save in both orders | Both 412 `discarded` | — |
| Check beyond | Seeded-PRNG interleavings of Save, Discard, Read and reload in two tabs | Every response equals a reference model (status, reason, ETag, `savedAt` source); live hash unchanged | — |
| 412 ETag | A stale Save on a Draft; each reason above | Header equals the item's current ETag (checked by Read) | — |
| Lock timeout | Admin holds the row lock | 503 `lock_timeout`; nothing written | 55P03 |
| Ids | Malformed / unknown id | 404 (malformed: no connection) | — |
| Production wiring | `POST /api/projects/:id/discard` | 401, no connection | 5.1 guard |

</frozen-after-approval>

## Code Map

- `apps/api/src/application/projects.ts`:
  - Existing pieces: `saveProject`/`saveInTransaction` (the locking statement returns `edit_version`, `db_epoch`), `RejectedSave`, `SAVE_LOCK_TIMEOUT`, `heldSince`, `findProject`, `toRecord`, `ITEM_COLUMNS`, `StaleReason`, `SaveOutcome`.
  - Add `discardProject`, sharing the lock and compare code (factor it once, no framework). The locking statement also returns `content_state` (a column of the locked row, so it is current after a wait).
  - Replace `heldSince` with a stale-path statement that reads `working_body IS NOT NULL`, `working_saved_at`, `discarded_at` and the pointed-to revision's `published_at`, and returns reason and `savedAt`. The 412 ETag uses the locking statement's values.
  - The Save UPDATE gains `discarded_at: null`.
  - The Discard response comes from `findProject(trx, id)` after its UPDATE, in the same transaction.
  - Read and create are unchanged.
- `apps/api/src/adapters/http/projects.ts`: a `discard` handler (id 404, `If-Match` 428, outcomes 200/404/409/412) and `app.post("/projects/:id/discard", { config: { policy: "owner" } }, …)`. The `save` handler passes the 412 ETag.
- `apps/api/src/adapters/http/problem.ts:141-150`: `sendStaleWriteProblem` takes the current ETag and sets the `etag` header (via `formatEtag`). The body stays the same.
- `apps/api/src/testing/test-app.ts:148-150`: register discard as `public` under `/__test/api/projects`.
- `apps/api/src/route-policies.test.ts`: the production route list gains discard (401).
- `apps/api/migrations/0005_project_discard.sql` (new):
  - One `ALTER TABLE content_item ADD COLUMN discarded_at timestamptz, ADD CONSTRAINT content_item_discarded_without_working_copy CHECK (…)`. A single statement, so one ACCESS EXCLUSIVE acquisition with no upgrade; the CHECK scans a table whose `discarded_at` is all NULL.
  - Then the column grant.
  - Header in the 0003/0004 style: the marker's meaning and lifecycle, why the CHECK exists, the 9.5/12.1 obligations, and that a superuser or the migrator can still write it.
- `apps/api/src/adapters/db/database.ts`: regenerate with `pnpm --filter @portfolio/api db:types`.
- `apps/api/src/adapters/db/content-schema.integration.test.ts:114-127`: the UPDATE privilege list gains `discarded_at` (INSERT list unchanged). Add two tests:
  - the CHECK refuses a marker beside a W for every role (23514);
  - the trigger still refuses a marker write without the `edit_version` bump.
- `apps/api/src/adapters/http/project-pending-changes.integration.test.ts`: helpers to copy: `seed`, `rewriteWorkingCopy`, `stored`, `liveSnapshot`, `liveRevision`, `workingReferences`, `spyConnect`, `expectStale`, `holdRowLock`, `lockWaiters`. Don't grow this file.
- `packages/contracts/src/problem.ts:186-206`: comments only. Say that `savedAt` is the instant of the item's latest change (including a Discard's time) and that a 412 carries the current `ETag` header. No schema change (`discarded` and `conflict` already exist).
- `README.md`: Project routes (Discard paragraph; Save also clears the marker; the 412 classification, `savedAt` and ETag), Roles row, `0005` in Product migrations.
- `_bmad-output/initiative-portfolio-cms/deferred-work.md`: the "Story 5.7" section was already written at planning (9.5 Publish handoff, 12.1 Unpublish clearing the marker, deleting working references for the reference story, 5.6 row 20 resolved). At build, append an entry only if review defers something.
- Story 5.6 plan, `6d5b4af` closure format, `docs/contribution-log.md` "Story 5.6", memory `story-5-6-pr-pending-review`: target of the closure commit.

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.6 closure.**
  - On `story/5-7-discard-pending-changes` from `main` at `b9fb406`, only on an explicit commit request.
  - Re-check `git fetch`, `gh pr view 28`, `gh run view 44807317838 44808431956` and `git log -1 --format=%P b9fb406` first.
  - 5.6 plan: `status: 'done'` and a Completion block in `6d5b4af`'s format: Decision 1 evidence; accepted residual risks = 5.6 Review Triage Log deferred rows 6, 9, 12, 22, plus row 20, which this story resolves; Owner Learning Summary present; effort not reported.
  - `docs/contribution-log.md`: `### 2026-11-21: Completion` under Story 5.6.
  - Then delete the memory and its `MEMORY.md` line.
  - The 5.7 planning artifacts (this plan, the ticket amendment) go in a separate `docs(bmad)` commit.
- [x] `apps/api/migrations/0005_project_discard.sql`, `database.ts`: as Code Map.
- [x] `apps/api/src/application/projects.ts`: `discardProject`, the shared lock/compare, the stale-path classification, the Save UPDATE clearing the marker.
- [x] `apps/api/src/adapters/http/projects.ts`, `problem.ts`, `src/testing/test-app.ts`, `src/route-policies.test.ts`: route, handler, 412 ETag, test-root registration, policy list.
- [x] `apps/api/src/adapters/http/project-discard.integration.test.ts` (new): every matrix row. The property test uses two tabs, at least 3 seeds × 40 steps, and prints its seed on failure. It is a sequential model check; concurrency is covered by the race rows.
- [x] `content-schema.integration.test.ts`: privilege list and CHECK tests.
- [x] `packages/contracts/src/problem.ts`, `README.md`: as Code Map.
- [x] Plan and `docs/contribution-log.md`: plan-decisions and implementation entries, mutation results, Owner Learning Summary (why one `edit_version` incremented by every change, plus `db_epoch`, detects every stale editor; the marker's lifecycle; why the reason doesn't carry safety).

**Acceptance Criteria:**
- Given each of these mutations, applied and then reverted, then a matching test fails each time, and the results are recorded:
  - Discard without the version check
  - Discard without the state check
  - `FOR UPDATE` removed
  - Discard not setting `discarded_at`
  - Save not clearing `discarded_at` (expected: 500 from the CHECK)
  - a 412 `savedAt` from `published_at` after a Discard
  - no `ETag` on a 412
  - the working-reference check removed
  - the state check before the version check
  - an admin write to live state between snapshots
- Given the integration suite on PostgreSQL 18 and 17, then it passes on both.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

- Build started 2026-11-21 on `story/5-7-discard-pending-changes` at `b9fb406` (`baseline_revision`), with the planning artifacts uncommitted. No commit was authorized, so the "Commit 1" task (Story 5.6 closure, memory deletion) is skipped entirely and nothing is committed; it runs later on an explicit commit request. Implemented 2026-11-21, uncommitted, ready for review.
- `apps/api/migrations/0005_project_discard.sql`: one `ALTER TABLE content_item ADD COLUMN discarded_at timestamptz, ADD CONSTRAINT content_item_discarded_without_working_copy CHECK (discarded_at IS NULL OR working_body IS NULL)`, then `GRANT UPDATE (discarded_at) … TO portfolio_api`; header in the 0003/0004 style. `database.ts` regenerated (`discarded_at: Timestamp | null`).
- `application/projects.ts`:
  - `lockForWrite(trx, id, expected)`, shared by Save and Discard: `lock_timeout` (`SAVE_LOCK_TIMEOUT` renamed `WRITE_LOCK_TIMEOUT`, no other user), the `FOR UPDATE OF content_item` statement now also returning `content_state`, the epoch-then-version comparison, and on a mismatch `latestChange` (replaces `heldSince`): a fresh statement reading `working_body IS NOT NULL`, `working_saved_at`, `discarded_at` and the pointed-to revision's `published_at`, classified W → `saved_elsewhere`, else marker → `discarded`, else `published_at` → `saved_elsewhere`; epoch mismatch → `restored` with the same `savedAt`; a NULL chosen source → `UnreadableProjectError`. The 412 outcome carries `current` (the locking statement's `db_epoch` and `edit_version`).
  - `RejectedSave` became `RejectedWrite` (404, 409, 412). New `StaleOutcome`, `DiscardOutcome`, `ItemVersion` (`ExpectedVersion` is now an alias), `StaleReason` gains `discarded`.
  - Save's single UPDATE gains `discarded_at: null`.
  - `discardProject`: `lockForWrite` → `content_state` ≠ `published_with_pending_changes` → 409 → `SELECT slot FROM content_reference WHERE source_item_id = $1 AND slot = 'working' LIMIT 1`, a row → `WorkingReferencesError` (500 via the root error handler, transaction rolled back) → one UPDATE (four W columns NULL, `discarded_at = statement_timestamp()`, `edit_version + 1`) → `findProject(trx, id)` in the same transaction.
- `adapters/http/projects.ts`: `discard` handler (id 404, `If-Match` 428, then 200/404/409/412; no body read) and `POST /projects/:id/discard` as `owner`; Save's 412 passes `outcome.current`. `problem.ts`: `sendStaleWriteProblem(reply, reason, savedAt, current)` sets `etag` via `formatEtag`; body unchanged. `test-app.ts` registers discard as `public`; `route-policies.test.ts` lists it (production 401, test root public, protected count 9 → 10).
- Existing tests (additive only): `expectProblem` in `project-save` and `project-pending-changes` no longer asserts "no ETag" for `precondition_failed` (every 412 now carries one), and their `expectStale` asserts an ETag-shaped header. `content-schema.integration.test.ts`: UPDATE privilege list gains `discarded_at` (INSERT list unchanged); new `describe("Discard marker (0005)")`: the CHECK refuses a marker beside a W, and a W beside a marker, for `portfolio_api`, the migrator and a superuser (23514, constraint named, nothing written), and the 0003 trigger refuses setting or clearing the marker without the bump for all three roles, with a positive control.
- New `project-discard.integration.test.ts` (27 tests), every matrix row: AC1 (an API-saved W, live hash and DB-wide live snapshot, `discarded_at` within the request's DB-time window and later than the W's save, Read afterwards; a seeded Pending item), fail closed (synthetic working reference: 500, `begin`/`rollback` only, nothing changed), 428 (five `If-Match` forms) and malformed-id 404 with no connection, unknown id 404, stale version and `restored` (current ETag), AC3 409 on Draft, Published and Unpublished (`begin`/`rollback`, `edit_version` unchanged), check order (stale Draft → 412 not 409; stale Pending with a working reference → 412 not 500), AC4 stale Save → 412 `discarded` with `discarded_at` (not `published_at`), Discard vs Discard, Saves after a Discard in both orders, the marker lifecycle (Discard → fresh Save clears it → older-ETag Save 412 `saved_elsewhere` with the fresh Save's time → second Discard stamps a later marker), Save vs Discard, 412 ETag on a stale Draft Save, 503 `lock_timeout`, the race (Discard + 2 Saves with one ETag queued in a fixed order behind a held row lock, both orders: exactly one 200, `edit_version` +1, losers 412 with the winner's reason, time and ETag), the check-beyond model test (4 seeds × 40 steps, mulberry32, two tabs, Save/Discard/Read/reload; each response and the stored row compared with a reference model; the failure message names seed, step, tab and op; one sampled run covered 200, 409 and 412 `discarded`/`saved_elsewhere` outcomes), and production wiring (401, no connection). Every 412 assertion compares the `ETag` header with a Read's.
- `packages/contracts/src/problem.ts`: doc comment only (`savedAt` names the latest change including a Discard; a 412 carries the current `ETag`). README: Save clears the marker, new Discard and "Stale-write 412" bullets, Roles row (`0005`), `0005` in Product migrations, the `0004` note's "no route clears it yet" updated.
- Mutation checks (2026-11-21, PostgreSQL 18.6; each applied by a script, the four affected test files run (`project-discard`, `project-pending-changes`, `project-save`, `content-schema`; 147 tests), the source restored afterwards and the absence of every mutation re-checked with `grep`):

  | Mutation | Failing tests |
  |----------|---------------|
  | Discard without the version check (current version passed to the compare) | 10 (stale Discard, both check-order tests, Discard vs Discard, Save vs Discard, the unknown-id test, all 4 model seeds) |
  | Discard without the state check | 7 (409 on Draft, Published, Unpublished; all 4 model seeds) |
  | `FOR UPDATE` removed | 9 (both Discard races; 7 existing Save race and pointer-moved tests) |
  | Discard not setting `discarded_at` | 10 (AC1, AC4 ×3, marker lifecycle, Discard-first race, 4 model seeds) |
  | Save not clearing `discarded_at` (500 from the CHECK) | 6 (marker lifecycle, Save vs Discard, 4 model seeds) |
  | 412 `savedAt` from `published_at` after a Discard | 8 (AC4 ×3, Discard-first race, 4 model seeds) |
  | No `ETag` on a 412 | 35 (every 412 test in the three HTTP files) |
  | Working-reference check removed | 1 (fail closed) |
  | State check before the version check (an extra pre-lock state read in Discard) | 6 (stale Draft order test, Discard vs Discard, 4 model seeds) |
  | Admin write to live state (`first_published_at` of the bystander) after every Discard request | 18 (every Discard test with a live snapshot) |

  In the first run of the working-reference mutation, the existing 5.6 test "keeps the live revision row's hash across 20 random Saves" also failed once; it passed in the rerun of that mutation and in 3 + 3 further runs. Probable cause (a guess, not confirmed: the run's output was not kept): that test builds `technologies` from `randomUUID().split("-")`, and two equal 4-hex segments (superseded: see Review Triage Log row 4, about 1 in 1,640 runs, not reproduced in 30 isolated runs) are a case-insensitive duplicate that `projectSaveSchema` refuses with 422. Pre-existing since 5.6 and not touched here.
- Review fixes (2026-11-21, coordinator review): the `0005` header explains why the CHECK is acceptable under expand/contract (no pre-5.7 API serves a Project Save on production data: every Project route answers 401 until epic 7) and states that 9.5 changes the no-W, no-marker 412 to `published` (today `saved_elsewhere`); README adds Discard to the test-root paragraph and says Discard takes neither a body nor a `Content-Type` (the frame's content-type parsing answers 422/415/413 first, without a connection); a new test shows a Discard with `content-type: application/json` and an empty body gets 422 with no connection and nothing changed; the strict "later than" assertions (AC1, marker lifecycle, model check) compare the stored instants in PostgreSQL at microsecond precision instead of millisecond `Date`s. `project-discard` (27) and `content-schema` passed on 18.6 and 17.12 after these fixes; the full-gate counts below predate them and are rerun by the coordinator.
- Verification on the final tree (2026-11-21, after the review fixes; this replaces the implementer's earlier pre-fix counts):
  - Full gate in CI order on PostgreSQL 18.6, `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres`. All 14 steps passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1094 tests), `test:integration` (332 tests in 9 files), `test:build`, `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle` and `test:e2e` (98 tests). Playwright ran even though the change is API-only.
  - `pnpm test:integration` on PostgreSQL 17.12: 332 passed.
  - Both containers run the digest-pinned README images (`postgres:18.6@sha256:e3d24f69…`, `postgres:17.12@sha256:dbb9623d…`).
  - The coordinator independently re-ran 3 mutations on the final tree against `project-discard` and `project-pending-changes` (53 tests), restoring the source byte-identical each time:
    - Save not clearing `discarded_at`: 6 failed.
    - `FOR UPDATE` removed: 6 failed.
    - The state check before the version check: 6 failed.
  - Independent high-risk review (DoD item 5) ran in review loop 1 (Review Triage Log); its patches are applied and verified above.
  - **Built and locally verified, not `done`.** Remote CI (all seven jobs) runs only on a PR, which needs the Owner's commit and push authorization. Commit 1 (the Story 5.6 closure) was later committed as `2e8fa19d20192eb9a893595b82d973a0b24d178e` on the Owner's commit authorization (Decisions 7–10), with the evidence re-checked first.
- Owner build review (2026-11-21, Decision 8):
  - `expectStale` in `project-save.integration.test.ts` (8 call sites) and `project-pending-changes.integration.test.ts` (7 call sites) is now `async`, takes the item `id`, and asserts that the 412's `ETag` equals `"<db_epoch>.<edit_version>"` read from the stored row after the rejection. A rejected write changes nothing, so this is the version the stale ETag was compared against. It replaces the shape-only check.
  - `expectProblem` still requires no ETag on every other problem.
  - Evidence:
    - Both files passed on PostgreSQL 18.6 and 17.12 (76 tests each).
    - A mutation in which the 412 echoes the stale `If-Match` version (`current: expected`) made 19 of the 76 tests fail; the source was restored byte-identical.
    - `lint`, `format:check` and `typecheck` passed.
  - No new tests and no production code change.

**Completion (2026-11-21):**
- **PR #29** (`story/5-7-discard-pending-changes`; commits `2e8fa19` (Story 5.6 closure), `405d4bd`, `28c72e4`, `cd5bada`, `1396b53`): PR run `44837750811` on head `1396b532e798dde68e62579e9d3c08ef850705f2` passed all seven jobs (Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle).
- **Independent review of PR #29:** the Owner reviewed head `1396b53` directly on GitHub with no blocking findings. GitHub holds no review objects or comments for PR #29, so this plan is the record. The local build review is in the Review Triage Log below.
- **Accepted residual risks** (documented in `deferred-work.md`): Review Triage Log rows 4 (the unreproduced 5.6 test failure), 7 (a client that blindly retries with a 412's `ETag`; the CMS must never auto-retry) and 8 (future write paths on an item without a Working Copy must clear the `discarded_at` marker), and the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249.
- **Merge:** approved by the Owner and merged on 2026-11-20 at 23:40:09 UTC as merge commit `a02cdf804b284d9e93dd74c3ebc46613470ec949` (parents `b9fb4066d6f9911784bbdffd91c137fe2af2adc3`, `1396b532e798dde68e62579e9d3c08ef850705f2`; `feat(api): merge discard of pending project changes (#29)`). The merge tree is identical to head `1396b53`.
- **`main`:** the `push` run `44838477564` on `a02cdf8` passed all seven jobs.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-21** before the Story 5.4 commits, with `git fetch`, `gh pr view 29`, `gh run view 44837750811` and `gh run view 44838477564`, and `git log -1 --format=%P a02cdf8`.
- **Owner:** authorized marking Story 5.7 `done` on this evidence (Story 5.4 Owner Decision 1, 2026-11-21). The closure is its own commit in the Story 5.4 PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

## Review Triage Log

Review loop 1 ran two lenses, launched together: `quick` (plan and code) and an independent high-risk review (code only, no `_bmad-output/`, DoD item 5). Rows found by both are merged by root cause. The orchestrator re-ran the integration suite on PostgreSQL 18.6 and 17.12 (331/331 each) before the review.

| # | Lens | Finding | Verdict | Route | Evidence |
|---|------|---------|---------|-------|----------|
| 1 | both | `0005`'s CHECK makes a pre-5.7 API's Save (which never clears `discarded_at`) fail with 23514 on a discarded item, against README's AD-3 expand/contract rule, and the header doesn't say why that is acceptable. | low | patch | Real for a pre-5.7 Save on a migrated database. Not reachable in production: every Project route answers 401 before any lookup until epic 7 (`route-policies.test.ts`), and nothing is deployed. Only the justification was missing, so the fix adds it to the `0005` header. The CHECK itself is Owner-approved. |
| 2 | both | Discard's "no request body is read" and its documented check order don't hold for requests with a body: Fastify's content-type parsing runs first, so `application/json` with an empty body gets 422, a body with no parser 415 and an oversize body 413, all before the 404 and 428 checks. | medium | patch | Verified: `jsonBodiesOnly` and `toProblemCode` (`problem.ts`) run before the handler; the test `discard()` sends no content type. The client gets a wrong status but nothing reaches the database, so safety is unaffected. Fix: accurate README wording, plus a test that pins the frame refusal with no connection and nothing changed. The CMS sending rule is handed off in `deferred-work.md`. |
| 3 | quick | The README "Test root" paragraph still lists only create, read and Save. | low | patch | `README.md:135` vs `test-app.ts`. A direct correction. |
| 4 | quick | The Implementation Notes' explanation for the one failure of the 5.6 "20 random Saves" live-hash test doesn't fit the numbers. | maybe-false | defer | Recomputed: a v4 UUID's 3rd segment starts with `4` and its 4th with `8`–`b`, so only segment 2 can collide, with 2/65,536 per UUID, about 1/1,640 per 20-Save run. That is far too rare to explain one failure in about 8 runs. The failing run was the working-reference mutation, which doesn't touch Save. Settling run: the test alone, 30 times on PostgreSQL 17.12, gave 0 failures (0/37 with the implementer's reruns). The cause is unknown and the failure could not be reproduced. If the test is flaky, CI turns red intermittently (medium, unverified), so the entry is deferred with what would settle it. The plan's earlier "1 in 4,096" figure is superseded by this row. |
| 5 | quick | `expectStale` in the 5.3 and 5.6 files checks only the 412 ETag's shape, not that it equals the current ETag. | low | reject | Save and Discard share `lockForWrite` and `sendStaleWriteProblem`. Equality is asserted in the new file for a stale Save on a Draft, the AC4 Saves, Save vs Discard, the races and the model check. The "no `ETag` on a 412" mutation failed 35 tests. Asserting equality in those files would mean threading `id` through every call site, so this is not a direct correction. |
| 6 | quick | The acceptance criterion "CI runs on the PR, all seven jobs pass" is unmet, and Commit 1 is open. | false | reject | Both are by design: the Owner withheld commits, the push and the PR at this checkpoint, and remote CI needs a PR. Not a build defect. |
| 7 | independent | The 412's current `ETag` header lets a client that retries blindly bring back a discarded draft with one more PUT, without reading the item. | medium | defer | Real misuse path, but the header is Owner Decision 4 (frozen intent: "conflict metadata, not an authorization to retry"). The server cannot tell a retry from a deliberate [Keep my version]. The client obligation (never auto-retry with a 412's ETag) is handed to the CMS stories in `deferred-work.md`, and the Owner is told at the checkpoint. |
| 8 | independent | The marker means "latest change was a Discard" only while no other write raises `edit_version` on an item without a Working Copy; the stated obligations name only 9.5 and 12.1. | maybe-false | defer | No such write path exists today; with one, writes would still be refused and only `reason`/`savedAt` would be wrong. Settled when the first such path (slug change, live-reference edit, revert) is planned. Handed off as a general rule in `deferred-work.md`. |
| 9 | independent | The `0005` header says a stale write with no Working Copy and no marker "is then `published`", but the code answers `saved_elsewhere`. | low | patch | The header describes 9.5's planned mapping (Owner Decision 2, `deferred-work.md`), but it reads as current behaviour. Reworded. |
| 10 | independent | `db_epoch` comes from the joined, unlocked `site_state` in its pre-wait snapshot, so a rotation during a lock wait would misreport the reason and the ETag's epoch. | false | reject | The epoch changes only on a restore, while the API takes no traffic (AD-21). The write is still refused in that case, and the pattern is unchanged from 5.6. |
| 11 | independent | Strict `>` assertions on millisecond-truncated `Date`s (AC1, marker lifecycle, model check) can fail when two writes land in the same millisecond. | medium | patch | Verified: `stored()` returns pg `Date`s, which keep milliseconds only; on fast CI a seed or Save and the next Discard can share a millisecond. Fix: compare microseconds in PostgreSQL. |
| 12 | independent | The tests cannot tell `statement_timestamp()` from `now()` for the marker, or `content_state` read before or after the wait; no Discard test moves the live pointer during a lock wait. | false | reject | The reviewer shows both choices are unobservable when the ETag matches after a wait, so no behaviour differs. `latestChange` is shared with Save, and the 5.6 tests cover the pointer moving during a wait. |

## Design Notes

```sql
-- Discard, one READ COMMITTED transaction
SELECT set_config('lock_timeout', '2s', true);
SELECT ci.edit_version, ci.content_state, ss.db_epoch
  FROM content_item ci JOIN project p ON p.item_id = ci.id CROSS JOIN site_state ss
 WHERE ci.id = $1 FOR UPDATE OF ci;
-- epoch → 412 restored; version → 412 (classification statement); state ≠ pending → 409; ROLLBACK each
SELECT 1 FROM content_reference WHERE source_item_id = $1 AND slot = 'working' LIMIT 1;  -- a row → 500
UPDATE content_item SET working_body = NULL, working_governance = NULL, working_schema_version = NULL,
       working_saved_at = NULL, discarded_at = statement_timestamp(), edit_version = edit_version + 1
 WHERE id = $1;
-- findProject(trx, id): live body, savedAt null, new ETag
```

**Why the marker always names the latest change.** The CHECK allows a marker only on an item without W. So:
- Every operation that creates or replaces W must clear the marker: Save today, Unpublish (12.1) later.
- Every operation that removes W either sets it (Discard) or starts from a W, so from a NULL marker (Publish, 9.5).
- After a Discard, the only successful item changes are a Save, which clears the marker, and, later, Unpublish and Delete. Discard on Published is refused (409), and Publish needs a W.

A set marker therefore means "no W has existed since that Discard", and W present means "the newest change was a Save". The classification needs no ordering of timestamps. Under the held row lock nothing else can change the row, so the classification statement (a fresh snapshot after the lock wait, as in 5.6) sees the latest committed operation. Keeping the marker while a W exists would have needed the classification to compare timestamps from two sources, which is rejected.

**Safety vs. reporting.** `edit_version` only says that something changed since the client's ETag, not how many changes there were. Every stale ETag is refused whatever the reason says. The reason and `savedAt` describe the item's current content, which is what [Keep my version] would overwrite.

**LC and state.** Clearing W on a Pending item keeps the live pointer (LC-1) and `first_published_at` (LC-2), and the generated column becomes `published`. On Draft or Unpublished the 409 comes first, and LC-1 would also refuse the UPDATE.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner Learning Summary). Not Owner-approved or Owner-written.*

**1. What was implemented.** A Discard route, `POST /api/projects/:id/discard`, that throws away an item's Pending Changes: the Working Copy goes, the item is Published again and the live revision is untouched. Migration `0005` adds one nullable column, `content_item.discarded_at`, a CHECK and a one-column grant. In `apps/api/src/application/projects.ts`, Save and Discard now share their opening steps (`lockForWrite`), and a stale write's 412 is classified by `latestChange`. The HTTP layer adds the handler and puts the item's current `ETag` on every 412. Tests: a new `project-discard.integration.test.ts`, four schema tests and additive assertions in the older files.

**2. How it works.** Discard is one READ COMMITTED transaction, like Save:

1. `SET LOCAL lock_timeout = 2s`.
2. `SELECT edit_version, content_state, db_epoch … FOR UPDATE OF content_item`. This locks the item's row, so a concurrent Save or Discard waits here.
3. Compare the client's ETag (`"<db_epoch>.<edit_version>"`) with the locked row: the epoch first (412 `restored`), then the version (412). Only after that comes the state rule: anything other than Published with Pending Changes is 409 `conflict`. Then the fail-closed check: if the item has any `working`-slot reference, throw, which gives a 500 and a rollback.
4. One `UPDATE`: the four `working_*` columns become NULL, `discarded_at = statement_timestamp()` and `edit_version = edit_version + 1`. PostgreSQL's generated `content_state` becomes `published` on its own.
5. `findProject` in the same transaction returns the live revision, `savedAt: null` and the new ETag.

Example: two tabs hold ETag `.5` on a Pending item. Tab A Discards and gets 200 with ETag `.6`. Tab B Saves with `.5`. It waits for the lock if A is still running, then sees version 6 and is refused. A second statement under the lock finds no Working Copy and a set `discarded_at`, so B gets 412 `discarded` with `savedAt` = A's Discard time and `ETag: ".6"`. B's draft never reaches the database.

**Why one counter catches every stale editor.** `edit_version` goes up by exactly 1 on every change of the row: create, Save, Discard and, later, Publish and Unpublish. The 0003 trigger refuses any UPDATE that does not do this, for every role. An ETag therefore names exactly one state of the item, and any change since then, of any kind, makes it stale. `db_epoch` covers the one thing the counter cannot: a restore from backup would bring old version numbers back, so the restore rotates the epoch and every pre-restore ETag fails as `restored`. Safety comes from this comparison alone. The reason and `savedAt` are only a report for the editor: they describe what the item holds now, which is what "Keep my version" would overwrite.

**The marker's lifecycle.** `discarded_at` answers one question: "was the last change to the Working Copy a Discard?" A CHECK keeps it honest. `discarded_at IS NULL OR working_body IS NULL` means a marker can exist only while there is no Working Copy. So:

- Discard sets it, in the same UPDATE that removes the Working Copy.
- Every Save clears it, in its single UPDATE. Without that, the CHECK refuses the Save; the mutation test proved this as a 500.
- Publish (9.5) always starts from a Working Copy, so it starts from a NULL marker and must not set it. Unpublish (12.1) must clear it if it re-creates a Working Copy. Both are recorded in `deferred-work.md`.

The classification therefore never compares two timestamps. If a Working Copy exists, the newest change was a Save. If not and the marker is set, it was a Discard. Otherwise the content is the live revision.

**3. Why this approach.** The alternatives were a generic "last change" column or an event log, which would be a framework for one question, or comparing `working_saved_at` with a Discard time from somewhere else, which needs two clocks to agree. A single marker plus a CHECK makes the rule a database invariant that holds for every role, the migrator and a superuser included. Putting the current ETag on the 412 lets the CMS show "the item is now at version 6" without a second request. It is conflict metadata, not a retry token, and the tests show that a rejected write changes nothing. The working-reference check costs one indexed `LIMIT 1` and turns a state that cannot happen today into a loud 500 instead of silently leaving references behind.

**4. Important details.**
- Check order matters. A stale ETag on a Draft is 412, not 409, so an editor whose view is out of date is told to reload first. The mutation that moved the state check ahead of the version check failed the tests.
- `content_state` is read in the locking statement because it is a column of the locked row, and PostgreSQL re-reads the locked row after a lock wait. Joined tables (the live revision) are read only in the later classification statement, as in 5.6.
- `portfolio_api` can write `discarded_at` but not insert it, and every write still needs the `edit_version` bump. The migrator or a superuser can still write it, or drop the CHECK; reviewed migrations are the control for that.
- Deleting non-empty working references is not built. Today Discard refuses such an item with a 500 and changes nothing. The first reference-bearing story owns the deletion.
- A pre-existing 5.6 test may be flaky (Implementation Notes): random UUID segments can collide as duplicate technologies.

**5. Verification.** 27 new real-PostgreSQL tests cover every matrix row. They include a reference-model check over 4 seeds × 40 random steps in two tabs, comparing every status, reason, ETag and `savedAt`, and races of one Discard and two Saves queued behind a held row lock, in both orders. Four new schema tests cover the CHECK and the trigger for three roles. Ten mutation checks each made at least one matching test fail. The full gate passed on PostgreSQL 18.6, and the integration suite passed on 17.12. Still unverified: the independent high-risk review and remote CI on a PR.

## Verification

**Commands:**
- `docker info`; PostgreSQL 18 and 17 containers from README "Integration tests".
- While iterating: `TEST_DATABASE_ADMIN_URL=… pnpm exec vitest run --config vitest.integration.config.mts apps/api/src/adapters/` on 18.
- Full gate in CI order (CLAUDE.md "Local verification") on 18 -- expected: all pass; `pnpm test:integration` also on 17. Playwright may be skipped only if the change demonstrably cannot reach a served page (API-only).

**Manual checks:**
- Mutation checks, recorded.
- Independent review (DoD item 5, high risk), given the code rather than this plan. Focus:
  - every path by which Save or Discard could change live state or bring back a discarded W;
  - the marker lifecycle and the 412 classification under concurrency;
  - the check order;
  - migration `0005`: its lock, CHECK and grant.
