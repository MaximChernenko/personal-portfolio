---
title: 'Discard Pending Changes with one If-Match token'
type: 'feature'
ticket: '7'
created: '2026-11-21'
status: 'ready-for-dev'
baseline_revision: 'b9fb4066d6f9911784bbdffd91c137fe2af2adc3'
route: 'full'
route_source: 'pinned'
risk: 'high'
review: ''
review_source: ''
lenses_ran: []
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
- [ ] **Commit 1 (`docs(bmad)`), Story 5.6 closure.**
  - On `story/5-7-discard-pending-changes` from `main` at `b9fb406`, only on an explicit commit request.
  - Re-check `git fetch`, `gh pr view 28`, `gh run view 44807317838 44808431956` and `git log -1 --format=%P b9fb406` first.
  - 5.6 plan: `status: 'done'` and a Completion block in `6d5b4af`'s format: Decision 1 evidence; accepted residual risks = 5.6 Review Triage Log deferred rows 6, 9, 12, 22, plus row 20, which this story resolves; Owner Learning Summary present; effort not reported.
  - `docs/contribution-log.md`: `### 2026-11-21: Completion` under Story 5.6.
  - Then delete the memory and its `MEMORY.md` line.
  - The 5.7 planning artifacts (this plan, the ticket amendment) go in a separate `docs(bmad)` commit.
- [ ] `apps/api/migrations/0005_project_discard.sql`, `database.ts`: as Code Map.
- [ ] `apps/api/src/application/projects.ts`: `discardProject`, the shared lock/compare, the stale-path classification, the Save UPDATE clearing the marker.
- [ ] `apps/api/src/adapters/http/projects.ts`, `problem.ts`, `src/testing/test-app.ts`, `src/route-policies.test.ts`: route, handler, 412 ETag, test-root registration, policy list.
- [ ] `apps/api/src/adapters/http/project-discard.integration.test.ts` (new): every matrix row. The property test uses two tabs, at least 3 seeds × 40 steps, and prints its seed on failure. It is a sequential model check; concurrency is covered by the race rows.
- [ ] `content-schema.integration.test.ts`: privilege list and CHECK tests.
- [ ] `packages/contracts/src/problem.ts`, `README.md`: as Code Map.
- [ ] Plan and `docs/contribution-log.md`: plan-decisions and implementation entries, mutation results, Owner Learning Summary (why one `edit_version` incremented by every change, plus `db_epoch`, detects every stale editor; the marker's lifecycle; why the reason doesn't carry safety).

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

## Plan Change Log

## Review Triage Log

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
