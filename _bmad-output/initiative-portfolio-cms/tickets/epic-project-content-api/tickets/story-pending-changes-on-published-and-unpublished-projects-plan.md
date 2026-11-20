---
title: 'Pending Changes on Published and Unpublished Projects'
type: 'feature'
ticket: '6'
created: '2026-11-20'
status: 'done'
baseline_revision: 'c29ba3465ae551714c069d928fbff95754ab1549'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'independent-high-risk']
review_loop_iteration: 1
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Since 5.5, Published, Published-with-Pending-Changes and Unpublished items exist (seeded), but Save refuses every non-Draft with 500 (`UnsupportedSaveError`) and Read throws for an item without a Working Copy, so the Owner cannot edit a live Project. R4 requires that editing a Published Project yields Published with Pending Changes while the live revision stays byte-identical, and R5 that state moves only along the Save rows of the transitions table.

**Approach:** Generalize 5.3's Save transaction to every Content State: the same `If-Match` check, `FOR UPDATE` row lock, `lock_timeout`, save-tier validation, RFC 9457 mapping, rollback on 404/412 and single `UPDATE` of the Working Copy columns with `edit_version + 1`. On a Published item that UPDATE creates the Working Copy (state becomes Published with Pending Changes by the generated column); on Pending or Unpublished it replaces it. Read returns the Working Copy when present, otherwise the current live revision (`savedAt: null`), so the Owner can obtain a Published item's ETag. No migration and no new grant: `portfolio_api` already has `UPDATE` on the Working Copy columns and `edit_version` only, `SELECT` only on `published_revision`, `slug_registry`, `content_reference` and `site_state`, so the database refuses any write to live state. Story 5.5's `done` closure is the first, separate `docs(bmad)` commit of this PR.

## Owner Decisions (2026-11-20, planning)

1. **Story 5.5 closure** is the first, separate `docs(bmad)` commit of this PR. Pre-checked 2026-11-20 with `gh` and `git`: PR #27 merged 2026-11-20 18:43:04 UTC as `c29ba3465ae551714c069d928fbff95754ab1549` (parents `d90b81fa0a5e94e88afe55cc75d115b8f0fb1d2c`, `935ffa4958a0d7ca82dcf818b43468542dbb2f22`); PR run `44794515553` on head `935ffa4`, seven jobs green; post-merge run `44795399912` on `c29ba34`, seven jobs green; no GitHub review objects or comments (independent review reported by the Owner); no story branch remains locally or on GitHub.
2. **Internal-reference machinery deferred (Option A).** The v1 Project body has no field that can represent an internal content-item reference. No row-level security, reference-write grants, ordered reference-target locks, test-only API hooks or migration `0005`. Ticket amended with Owner approval: **AC4** — for the current v1 Project body the extracted set of internal references is empty, and Saves leave the working-slot reference set empty; **AC6** — ordered reference-target locking, the missing-target 422 and competing cross-reference Saves are deferred until a content schema supports internal item references. Handoff in `deferred-work.md` (Story 5.6). An intentional scope correction, not a claim that the non-empty scenarios were tested.
3. **Keep `FOR UPDATE` (Option A).** Story 5.3's verified concurrency behaviour and AD-5's lock strategy stay; no `FOR NO KEY UPDATE` without a demonstrated benefit for a real supported operation (`deferred-work.md`, Story 5.6).
4. **Conflict `savedAt` fallback (Option A).** A 412's `savedAt` is `working_saved_at` when a Working Copy exists, otherwise the current live revision's `published_at`: the database instant at which the content the item currently holds was produced (LC-1 guarantees a live revision whenever W is absent). Never the application clock or an invented value; `staleWriteProblemSchema.savedAt` stays non-null. Read: the Working Copy when present, otherwise the current live revision; an unsupported stored `schema_version` (either source) stays an explicit `UnreadableProjectError` (500); the ETag is the current `db_epoch` and `edit_version`, read in the same statement.
5. **Single plan (Option A).** About 4,200 tokens, accepted for this high-risk story; Read and Save stay together.
6. **Plan approved: approve and stop** (`ready-for-dev`). Build runs only after further Owner approval.

**Owner Decisions (2026-11-20, build review; renegotiated by the Owner, recorded here at the Owner's request):**

7. **Stale-ETag concurrency fix approved (Review Triage Log row 1).** The single-statement design is replaced, as an approved correction of this plan rather than an open deviation: lock `content_item` and read the version data for the comparison; when the ETag is stale, read the current database timestamps (`working_saved_at`, the live revision's `published_at`) in a second statement while the row lock is held. READ COMMITTED, `If-Match` and rollback behaviour are unchanged, and the regression tests reproducing the defect on PostgreSQL 17 and 18 stay. No further redesign unless the final review finds a genuine problem.
8. **Contract comments approved (row 8).** Comment-only clarification of the `savedAt` semantics in `packages/contracts`; no Zod schema or API contract shape changes.
9. **Baseline and Story 5.5 closure.** The branch starts from merged `main` at `c29ba3465ae551714c069d928fbff95754ab1549`. The Story 5.5 `done` closure is the first, separate `docs(bmad)` commit on this branch, on the verified PR #27 and post-merge CI evidence (Decision 1).
10. **Deferred-work correction (row 5).** The Story 5.6 reference handoff's pointer to a live-slot analysis "in the 5.6 plan's Design Notes", which the plan does not contain, is replaced by a short, accurate handoff: why reference-write grants are deferred and which future reference-bearing story owns that design. No added architecture or implementation.

## Boundaries & Constraints

**Always:**
- Check order and rejection behaviour exactly as 5.3: 401 before lookup (production) → id syntax 404 → `If-Match` 428 → save-tier 422 → one READ COMMITTED transaction; 404/412 roll back; 55P03/40P01 → 503 `lock_timeout`; never retried.
- A successful Save on any state changes only the Working Copy columns and `edit_version` (+1, exactly once, one UPDATE). A rejected Save changes nothing.
- `published_revision` rows, `live_revision_id`, `first_published_at`, every `content_reference` row, `slug_registry` and `site_state` are byte-identical across any Save, successful or not.
- Draft Save behaviour and every existing 5.3 test stay unchanged, except the "non-Draft is refused with 500" test, which this story supersedes.
- Content State is only read from the generated column. The live revision is read, never written or locked, and returned as stored (not re-validated).
- Real-PostgreSQL tests on 18 and 17; seeded states only through `seedProject` (`src/testing/`).

**Never:** Publish, Unpublish, Discard, Delete, 412 `published`/`discarded`/`unpublished` (9.5, 5.7, 12.1); Project listing (5.4); CMS UI or render model; any migration; any new grant or row-level security; reference extraction, reference writes or reference-target locks (Decision 2); `FOR NO KEY UPDATE` (Decision 3); a nullable `savedAt` in the stale-write contract; a generic lifecycle engine, concurrency framework or retry layer; populating `savedFrom`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| AC1 Save on Published | Seeded Published at v2 (no W), current ETag, valid body | 200, `published_with_pending_changes`, `savedAt` = DB time, ETag `.3`; live revision row, pointer, `first_published_at` byte-identical | — |
| AC3 Save on Pending | Pending at vN, current ETag | 200, state unchanged, ETag `.N+1`, W replaced; live identical | — |
| AC2 Save on Unpublished | Unpublished at vN | 200, `unpublished`, ETag `.N+1`; pointer stays NULL, `first_published_at` and revision rows unchanged | — |
| Read Published | `GET` a Published item | 200, `published`, live body and governance, `savedAt: null`, ETag `"<db_epoch>.<edit_version>"` | — |
| Read Pending / Unpublished | `GET` | 200, W content, W `savedAt` | — |
| Unsupported schema version | Live revision (no W) or W with an unknown `schema_version` | 500 `internal_error` (`UnreadableProjectError`); nothing written | — |
| AC4 references (amended) | Every successful Save above | Item's `working` slot is empty after the Save | — |
| AC5 Save never publishes | Every successful and rejected Save above | Snapshots of `published_revision`, live pointer, `first_published_at`, `content_reference`, `slug_registry`, `site_state` equal before/after | — |
| Competing Saves on Published | Barrier and 50-way Saves with one ETag | One 200 (creates W), the rest 412 `saved_elsewhere` with the winner's `savedAt`; v+1; live identical | Row lock serializes |
| Stale ETag on Published without W | Wrong version; rotated `db_epoch` | 412 `saved_elsewhere` / `restored`, `savedAt` = live revision `published_at`; nothing written | Locked compare, rollback |
| Rejections on non-Drafts | 428, 422, malformed id 404 on each seeded state | As 5.3; nothing written, no connection | — |
| Lock timeout on Published | Admin holds the row lock | 503 `lock_timeout`; nothing written | 55P03 → 503 |
| Check beyond (ticket) | 20 random valid Saves on one Published item | Live revision `md5(row::text)` equal before/after; each Save +1 | — |
| Production wiring | Save or Read of a seeded Published item | 401, no connection | 5.1 guard |

</frozen-after-approval>

## Code Map

- `apps/api/src/application/projects.ts` -- `saveDraftProject` (locking SELECT `FOR UPDATE OF content_item`, `RejectedSave` rollback, `SAVE_LOCK_TIMEOUT`, `statement_timestamp()`), `UnsupportedSaveError` (remove), `findProject`, `toRecord` (throws without W), `ProjectRecord.savedAt: string` (becomes `string | null`), `ITEM_COLUMNS`. Reuse everything; change only state handling, the 412 `savedAt` source and the live fallback.
- `apps/api/src/adapters/http/projects.ts` -- `save` handler calls `saveDraftProject`; `sendItem` already maps `savedAt`. Rename the call, update doc comments.
- `apps/api/src/adapters/http/problem.ts` -- `sendStaleWriteProblem(reply, reason, savedAt)`; unchanged.
- `packages/contracts/src/content-item.ts` -- `projectItemSchema.savedAt` already nullable and documented for this case; `problem.ts` `staleWriteProblemSchema` unchanged. No contract change.
- `apps/api/src/testing/lifecycle-seed.ts` -- `seedProject(connection, state, { body, governance, slug })`, migrator connection; reuse, no change.
- `apps/api/src/adapters/http/project-save.integration.test.ts` -- setup, barrier (`pg_stat_activity` wait), 50-way race, lock-timeout and "nothing written" (`stored(id)`) patterns to copy; `describe("a non-Draft item")` (line ~753) is superseded and replaced. Do not grow this file.
- `apps/api/src/adapters/db/lifecycle-schema.integration.test.ts`, `content-schema.integration.test.ts` -- privilege matrices that already prove the API cannot write live state; unchanged.
- `apps/api/migrations/0004_published_revision_storage.sql` -- header says only the Draft-only Save keeps the API from adding W to live items; never edit (README records the change).
- `README.md` -- "Project routes" (Save on every state, Read fallback, 412 `savedAt` meaning).
- `_bmad-output/initiative-portfolio-cms/deferred-work.md` -- Story 5.6 section (already written at planning: reference handoff, lock-mode resolution). At build, append only an entry if review defers something.
- 5.5 plan, `935ffa4`/`fea0d67` closure format and `docs/contribution-log.md` "Story 5.5" -- target of the closure commit; memory `story-5-5-closure-pending`.

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.5 closure** (done 2026-11-20 as `6d5b4af8921735e0b5a615627746b02fb05316b8`, after re-checking `git fetch`, `gh pr view 27` and both runs; `baseline_revision` stays `c29ba34`, Owner Decision 9), on `story/5-6-pending-changes` from `main` at `c29ba3465ae551714c069d928fbff95754ab1549`, only on the Owner's explicit commit request (re-check `git fetch`, `gh pr view 27`, `gh run view 44794515553 44795399912` first). 5.5 plan: `status: 'done'` and a Completion block in the 5.3 closure format (Decision 1 evidence; accepted residual risks = 5.5 Owner Decisions 8–10 and Review Triage Log rows 5, 10; effort not reported). `docs/contribution-log.md`: `### 2026-11-20: Completion` under Story 5.5. Then delete the memory and its `MEMORY.md` line. `baseline_revision` = this commit. The 5.6 planning artifacts (this plan, ticket amendment, `deferred-work.md` section) go in a separate `docs(bmad)` commit.
- [x] `apps/api/src/application/projects.ts` -- `saveProject` (rename) accepts every Content State; the locking SELECT stays single-table in what it returns (`edit_version`, `db_epoch`; no `published_revision` join); on an epoch or version mismatch only, a second statement after the lock reads `working_saved_at` and the live revision's `published_at` (Design Notes, Save) for `stale.savedAt` per Decision 4, both NULL → `UnreadableProjectError`; `findProject`/`toRecord` fall back to the live revision's body, governance and `schema_version` with `savedAt: null`; remove `UnsupportedSaveError`.
- [x] `apps/api/src/adapters/http/projects.ts` -- call `saveProject`; comments.
- [x] `apps/api/src/adapters/http/project-pending-changes.integration.test.ts` (new) -- every matrix row on seeded states, a snapshot helper for AC5, the 20-Save live-hash check, AC4 (empty working slot). Also: (a) **pointer moved while a stale Save waits**: an admin transaction holds the row lock and, before committing, republishes a seeded Pending item (inserts revision 2, points the item at it, clears the Working Copy, `edit_version + 1`), and in a second test first-publishes a Draft created through the API; the Save sent with the pre-change ETag waits (barrier on `pg_stat_activity`), then answers 412 `saved_elsewhere` with the **new** revision's `published_at`, and the Save writes nothing; (b) Pending and Unpublished items used by the Read and per-state 412 tests get a Working Copy that differs from the live revision (body and a later `working_saved_at`, rewritten by the admin after seeding), so those tests show which source was read and the `savedAt` precedence; (c) a comment on the bystander `content_reference` fixture rows saying they are synthetic rows that keep the AC5 snapshot non-empty and sensitive, not states a v1 body can produce.
- [x] `apps/api/src/adapters/http/project-save.integration.test.ts` -- replace the non-Draft 500 test by a pointer to the new file; nothing else.
- [x] `README.md` -- as Code Map.
- [x] `packages/contracts/src/problem.ts` and `content-item.ts` -- doc comments only, schemas unchanged: the 412 `savedAt` is when the content the item holds was produced (the Working Copy's save time, or for an item without one its live revision's `published_at`); `projectItemSchema.savedAt` is `null` for an item without a Working Copy (no longer "from a later story").
- [x] Plan and `docs/contribution-log.md` -- implementation entry, mutation results, can-explain-it note and Owner Learning Summary (Working Copy vs live revision).

**Acceptance Criteria:**
- Given mutation checks (Draft-only guard reinstated; Read without the live fallback; 412 `savedAt` from `new Date()` or `null` without W; an admin write to `first_published_at`, a `published_revision` row or a `content_reference` row between the AC5 snapshots, to show the snapshot helper is sensitive; `FOR UPDATE` removed), then a matching test fails each time; results recorded, changes reverted.
- Given the integration suite on PostgreSQL 18 and 17, then it passes on both, with the 5.3 Save suite unchanged apart from the superseded test.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

- Build started 2026-11-20 on `story/5-6-pending-changes`, branched from `main` at `c29ba3465ae551714c069d928fbff95754ab1549` with the planning artifacts uncommitted. The Owner approved the build but has **not** authorized commits: skip the "Commit 1" task entirely (no Story 5.5 closure edits, no memory deletion, no `git commit`); it runs later on an explicit commit request. `baseline_revision` is therefore `c29ba34`, not the closure commit.
- Attempt 1 (2026-11-20) was reverted by review loop 1 (Plan Change Log). Its files were kept outside the repository, in the build session's temporary scratch directory (same relative paths, not committed), with its implementation notes, mutation table and verification in that copy of this plan.
- Implemented 2026-11-20, review loop 1 (uncommitted, ready for review). The "Commit 1" task stays skipped (no commit authorized). Attempt 1's files were restored verbatim as the Plan Change Log KEEP list says, then amended:
  - `application/projects.ts`: from attempt 1, `saveProject` (renamed), `UnsupportedSaveError` removed, `findProject`'s one-statement LEFT JOIN of the live revision, `toRecord`/`currentContent` (Working Copy, else live revision with `savedAt: null`; unknown `schema_version` in either source is `UnreadableProjectError`), `ProjectRecord.savedAt: string | null`. New in loop 1: the locking `SELECT … FOR UPDATE OF content_item` returns only `edit_version` and `db_epoch` (no `published_revision` join); on an epoch or version mismatch only, `heldSince(trx, id)` runs a second statement under the held lock, `content_item` LEFT JOIN `published_revision` on the same-item live pointer, and returns `working_saved_at ?? published_at`; both NULL is `UnreadableProjectError`. The success path runs no extra statement. The UPDATE is unchanged.
  - `adapters/http/projects.ts`: calls `saveProject`; doc comments (attempt 1, verbatim).
  - `packages/contracts/src/problem.ts` and `content-item.ts` (Review Triage Log row 8): doc comments only; schemas unchanged.
  - `project-pending-changes.integration.test.ts` (26 tests; attempt 1's 23 plus three): (a) `describe("a live pointer moved while a stale Save waits on the row lock")`: a superuser transaction locks the row, republishes a seeded Pending item (revision 2 from the Working Copy, pointer moved, Working Copy cleared, `edit_version + 1`), or first-publishes a Draft created through the API; the Save sent with the pre-change ETag waits (`lockWaiters(1)`), the admin commits, and the Save answers 412 `saved_elsewhere` with the **new** revision's `published_at` (asserted later than revision 1's), leaving exactly the admin's committed row, and a Read afterwards returns revision 2's body with `savedAt: null`; (a2) a Published item gets a newer revision 2 (distinct body) from the migrator that is not made live: Read returns revision 1's body with `savedAt: null` and a stale Save's 412 `savedAt` is revision 1's `published_at`, so reading the newest revision instead of the pointed-to one fails; (b) `rewriteWorkingCopy` gives Pending and Unpublished items in the Read and per-state 412 tests a Working Copy (`PENDING`) unlike the live revision, saved one minute after the latest revision's `published_at`, so Read shows which source it returned and the Pending 412 catches swapped precedence (row 11); (c) a comment on the bystander `content_reference` rows: synthetic, keep the AC5 snapshot non-empty and sensitive, not producible by a v1 body, some forbidden by RI-1 (row 3).
  - `project-save.integration.test.ts`, README Project routes and `0004` note: attempt 1, verbatim.
- Mutation checks (2026-11-20, PostgreSQL 18.6, `project-pending-changes.integration.test.ts`, 25 tests; each applied by a script, the file restored afterwards, absence of every mutation re-checked with `grep`):

  | Mutation | Failing tests |
  |----------|---------------|
  | Draft-only guard reinstated (`content_state !== 'draft'` throws) | 15 (every Save on a non-Draft, both pointer-moved tests) |
  | Read without the live fallback | 9 (Published Read, and every test taking a Published ETag from Read) |
  | 412 `savedAt` from `new Date()` | 8 (every 412 test: per-state, `restored`, both races, both pointer-moved) |
  | 412 `savedAt` = `working_saved_at` only (NULL without W) | 5 (Published `saved_elsewhere` and `restored`, Published rollback, both pointer-moved) |
  | 412 `savedAt` precedence swapped (`published_at ?? working_saved_at`) | 3 (Pending `saved_elsewhere`, both races) |
  | `FOR UPDATE` removed | 4 (both races: more than one winner; both pointer-moved: the Save no longer waits) |
  | `published_at` read in the locking statement again (attempt 1's defect) | 2 (both pointer-moved tests: 500 instead of 412) |
  | Admin write to `first_published_at` between the AC5 snapshots | 3 (Save on each state) |
  | Admin DELETE of a non-live `published_revision` row between the snapshots | 1 (Save on Unpublished, the only state with a non-live revision) |
  | Admin DELETE of a `content_reference` row between the snapshots | 3 (Save on each state) |
  | Live revision chosen as the item's newest revision (`max(revision_no)`) instead of the pointer, in Read and `heldSince` (coordinator, on the 26-test file) | 1 (test a2) |

- Coordinator review fix (2026-11-20): test (a2) added and the republish test extended (its item gets a distinct Working Copy first, so revision 2 differs from revision 1); `project-pending-changes.integration.test.ts` 26 passed on 18.6 and 17.12. The mutation table above ran on the 25-test file; the full gate below predates this fix and is rerun by the coordinator.
- Verification on the final tree (2026-11-20, coordinator, after every review patch). These results supersede the implementer's earlier record:
  - Full gate in CI order on PostgreSQL 18.6, `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres`. All 14 steps passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1094 tests), `test:integration` (301 tests in 8 files), `test:build`, `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`, `test:e2e` (98 tests).
  - `pnpm test:integration` on PostgreSQL 17.12: 301 passed.
  - Both containers run the digest-pinned README images (`postgres:18.6@sha256:e3d24f69…`, `postgres:17.12@sha256:dbb9623d…`).
  - Playwright ran although the change is API-only.
  - **Implemented and locally verified, not `done`:** remote CI (all seven jobs) runs on the PR, which the Owner authorized at the build review together with the commits (Owner Decisions 7–10). Merge and `done` need separate approval after an independent GitHub review.
- Review (DoD item 5) ran in two rounds; see the Review Triage Log.
  - **Round 1:** `quick` and an independent high-risk data review given the code only. One defect (row 1), reproduced by the coordinator on 18.6 and 17.12, sent the work back through bad_plan loop 1.
  - **Round 2**, on the re-derived tree: both lenses found no code defect. The test gap (row 24) and two documentation nits (rows 14, 15) were patched.
  - Rows 6, 9, 12, 20 and 22 are deferred to `deferred-work.md`. Row 5 was settled by Owner Decision 10 (corrected handoff).

**Completion (2026-11-21):**
- **PR #28** (`story/5-6-pending-changes`; commits `6d5b4af` (Story 5.5 closure), `3e043f3`, `cfde4d5`, `9e62e53`, `3bc175a`): PR run `44807317838` on head `3bc175a02af033f92783246687893e3a220e470a` passed all seven jobs (Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle).
- **Independent review of PR #28:** the Owner reviewed head `3bc175a` directly on GitHub and approved it with no blocking findings. GitHub holds no review objects or comments for PR #28, so this plan is the record. The local build review is in the Review Triage Log below.
- **Accepted residual risks** (documented in `deferred-work.md`): Review Triage Log rows 6 (the stale 5.5 handoff wording), 9 (`ACCESS SHARE` on `published_revision` and future migration lock order), 12 (timing-sensitive race and lock-timeout tests under CI load), 20 (a 412's `savedAt` after a future Discard or revert; resolved by Story 5.7's `discarded_at` marker) and 22 (`db_epoch` read from the pre-wait snapshot).
- **Merge:** approved by the Owner on 2026-11-20 and merged at 20:07:08 UTC as merge commit `b9fb4066d6f9911784bbdffd91c137fe2af2adc3` (parents `c29ba3465ae551714c069d928fbff95754ab1549`, `3bc175a02af033f92783246687893e3a220e470a`; `feat(api): merge save and read of projects in every content state (#28)`). The merge tree is identical to head `3bc175a`.
- **`main`:** the `push` run `44808431956` on `b9fb406` passed all seven jobs.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub; only `main` remains on the remote.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-21** before the Story 5.7 commits, with `git fetch`, `gh pr view 28`, `gh run view 44807317838` and `gh run view 44808431956`, and `git log -1 --format=%P b9fb406`.
- **Owner:** authorized marking Story 5.6 `done` on this evidence (Story 5.7 Owner Decision 1, 2026-11-21). The closure is its own commit in the Story 5.7 PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

- **2026-11-20, review loop 1 (bad_plan).**
  - **Trigger:** Review Triage Log row 1. The Design Notes prescribed reading the live revision's `published_at` through a LEFT JOIN in the locking `SELECT … FOR UPDATE OF content_item`.
  - **Amended:** Design Notes "Save" (lock statement returns `edit_version` and `db_epoch` only; a second statement on the stale path reads both saved-at sources); the `application/projects.ts` and test-file tasks; a new comment-only contracts task (row 8); test refinements from rows 3 and 11.
  - **Known-bad state avoided:** a stale Save that waited on the row lock while another transaction moved the live pointer answers 500 (`UnreadableProjectError`), or reports a superseded revision's `published_at`, instead of 412 `saved_elsewhere` with the current live revision's `published_at`.
  - **KEEP:** attempt 1 (kept in the build session's scratch directory, outside the repository) is correct apart from the Save SELECT; reuse it rather than rewriting:
    - Read fallback (`findProject` LEFT JOIN, `currentContent`, `toRecord`, `ProjectRecord.savedAt: string | null`), the rename to `saveProject`, the removal of `UnsupportedSaveError` and the handler changes, all verbatim.
    - The test file's structure, helpers, `liveSnapshot`, the 20-Save hash check, the races, the lock-timeout, rejection and production-wiring tests, and the replaced 5.3 test.
    - The README Project routes and `0004` note edits.
    - The contribution-log Story 5.6 "Plan decisions" entry. The implementation entry is rewritten to reflect this loop.
    - The mutation table's checks are rerun on the new tree, plus one for this defect: `published_at` read in the locking statement again fails the pointer-moved tests.
  - **Approved** by the Owner at the build review (Owner Decision 7, 2026-11-20) as a correction of this plan, not an unresolved deviation.

## Review Triage Log

Review loop 1 ran two lenses: `quick` (plan and code) and an independent high-risk data review (code only, DoD item 5). Row 1 was found by both and reproduced by the orchestrator.

| # | Lens | Finding | Verdict | Route | Evidence |
|---|------|---------|---------|-------|----------|
| 1 | quick, independent | `saveInTransaction`: `published_at`, read through the LEFT JOIN of the locking `FOR UPDATE OF content_item` SELECT, comes from the pre-wait snapshot, so a stale Save waiting while the pointer moves answers 500 or reports an old `published_at` | medium | bad_plan | Reproduced on 18.6 and 17.12 with a temporary test, since deleted: an admin transaction holding the row lock republished a Pending item; the Save sent with the old ETag got `UnreadableProjectError` (500) instead of 412 `saved_elsewhere` with revision 2's `published_at`. No API route moves the pointer until Publish (9.5). The single statement came from Design Notes. |
| 2 | quick | The AC4 test cannot fail, because Save neither reads nor clears `content_reference` | false | reject | Amended AC4 asks that, for a v1 body, the working-slot set *remains* empty after Save; the test checks exactly that on items that start empty. Save has no grant to write `content_reference` (Decision 2 forbids adding one), so no in-scope implementation could fill the slot. |
| 3 | quick | The fixture's bystander references model states RI-1 forbids: a working reference from an item without a Working Copy, and references absent from the bodies | low | patch, folded into loop 1 | True by inspection; the rows are deliberate probes that keep the AC5 snapshot sensitive and are unreachable through v1 bodies. Fix: a comment saying so. |
| 4 | quick | The acceptance criterion "the PR's CI passes all seven jobs" is unmet | false | reject | It is a remote check that needs a commit and a PR, which are not authorized yet; it is recorded as open, not a code defect. |
| 5 | quick | The `deferred-work.md` Story 5.6 reference entry says live-slot options were "analysed in the 5.6 plan's Design Notes"; the Design Notes hold no such analysis | low | Owner | Confirmed. The entry itself states the analysis, so only the pointer is wrong. Owner-approved planning text is left unchanged and raised to the Owner. |
| 6 | quick | The 5.5 handoff in `deferred-work.md` (line 84) still says "`saveDraftProject` refuses non-Drafts" | low | defer | Confirmed: Save now adds a Working Copy to Published items, and the clearing path still has no route. Existing entries are not edited; a new Story 5.6 entry records the change. |
| 7 | independent | The `0004` header comment ("only the application's Draft-only Save keeps it from doing so") is stale | false | reject | The applied migration is checksum-pinned and the Code Map forbids editing it; the README records the change, as planned. |
| 8 | independent | Contract doc comments are stale: `problem.ts` `staleWriteProblemSchema` says `savedAt` is "when the item's Working Copy was last saved"; `content-item.ts` says null `savedAt` comes "from a later story" | low | patch, folded into loop 1 | Confirmed at `packages/contracts/src/problem.ts:191-193` and `content-item.ts:55-56`. Clients reading the 412 for a Published item would be misled. Comment-only; schemas unchanged. |
| 9 | independent | Read and Save now take `ACCESS SHARE` on `published_revision`, so a future migration's lock order could deadlock with a Save | maybe-false (medium if true) | defer | It depends on a future migration's lock order; no 5.6 code takes a stronger lock on `published_revision`. |
| 10 | independent | `FOR UPDATE` blocks the `FOR KEY SHARE` that reference inserts' foreign-key checks take | false | reject | Owner Decision 3 keeps `FOR UPDATE`; already in `deferred-work.md`. |
| 11 | independent | The per-state 412 test on Pending cannot reliably catch swapped `savedAt` precedence, and the Pending/Unpublished Read test cannot tell which source it read (the seed copies the live body into the Working Copy with near-equal timestamps) | low | patch, folded into loop 1 | True by inspection of `lifecycle-seed.ts`; precedence was covered only by the race tests. Fix: those tests rewrite the seeded Working Copy with a distinct body and a later save time. |
| 12 | independent | The race and lock-timeout tests are timing-sensitive under CI load (10 waiters inside the 2 s `lock_timeout`; the pool's 5 s connection timeout) | low | defer | It is the 5.3 pattern, carried over and accepted there. |
| 13 | independent | `0004` says "writes come with the stories that make them (5.6 references…)", but 5.6 writes no references | false | reject | Owner Decision 2 deferred the reference machinery; the handoff is in `deferred-work.md`. |

Review after loop 1 (re-derived tree): `quick` and a fresh independent high-risk data review, code only. Neither found a code defect.

| # | Lens | Finding | Verdict | Route | Evidence |
|---|------|---------|---------|-------|----------|
| 14 | quick | The contribution-log 5.6 implementation entry has no `**Owner**` line | low | patch | Confirmed against the log's Format section (`pending review` for AI-written entries). Direct correction. |
| 15 | quick | The `deferred-work.md` row-6 entry says "the README Project routes and `0004` notes record the change", which reads as if the migration header were current | low | patch | Confirmed: only the README, including its `0004` paragraph, records it; the checksum-pinned header still says Draft-only (row 7). Direct correction of an entry this build wrote. |
| 16 | quick | The PR's CI criterion is unmet | false | carried (row 4) | carried: remote check; commits and PR not authorized. |
| 17 | independent | The `0004` header comment is stale, and `portfolio_api` can clear a live item's Working Copy by grant | false | carried (rows 6, 7) | carried: the header is checksum-pinned and the README records the change; clearing has no route and is deferred to 5.7. |
| 18 | independent | For a Published item, Read's `savedAt` is `null` while a 412's `savedAt` is the live revision's `published_at` | false | reject | Intended by Owner Decision 4 (frozen) and documented in the README and the contract comments (row 8). |
| 19 | independent | Every Read, Drafts included, now takes `ACCESS SHARE` on `published_revision`, so a migration's `ACCESS EXCLUSIVE` on it blocks Reads | maybe-false (medium if true) | carried (row 9) | carried: same lock-order concern as the row-9 deferral, which names Read. |
| 20 | independent | A future Discard or revert would make a 412's `savedAt` (the live revision's `published_at`) older than the client's own ETag | maybe-false (medium if true) | defer | No current write path clears the Working Copy or re-points to an older revision. Discard (5.7) decides what a 412 reports then. |
| 21 | independent | `published_at` is publish time, not authoring time | false | reject | Owner Decision 4 defines `savedAt` without a Working Copy as the live revision's `published_at`. |
| 22 | independent | `db_epoch` comes from the pre-wait snapshot (the `site_state` CROSS JOIN is not re-read after a lock wait) | low | defer | Pre-existing since 5.3 and unchanged here. It matters only if the epoch rotates while the API serves traffic, which AD-21 forbids. |
| 23 | independent | `FOR UPDATE` conflicts with the `FOR KEY SHARE` that foreign-key-checked inserts take | false | carried (row 10) | carried: Owner Decision 3. |
| 24 | independent | No test tells "the live pointer's revision" from "the newest revision": in every test the live revision is also the newest, and no positive Read follows a republish | low | patch | True by inspection. Adding a test is cheap and guards the matrix row "Read Published returns the live body" against a `max(revision_no)` implementation. |
| 25 | independent | No test forces a failure after the UPDATE to show rollback | low | reject | Rollback rests on Kysely's transaction semantics, as in 5.3. A test would need a fault-injection hook, which the plan forbids. |
| 26 | independent | The 50-way race can flake if the 10 lock waiters take longer than 2 s to be seen | low | carried (row 12) | carried: deferred. |

## Design Notes

**Save (5.3 transaction, state guard removed; amended by review loop 1):**

```sql
SELECT ci.edit_version, ss.db_epoch
  FROM content_item ci JOIN project p ON p.item_id = ci.id CROSS JOIN site_state ss
 WHERE ci.id = $1 FOR UPDATE OF ci;      -- published_revision is immutable: never locked
-- compare epoch (restored), then version (saved_elsewhere), unchanged.
-- On a mismatch only, a second statement: a fresh READ COMMITTED snapshot, taken while the row lock is held
SELECT ci.working_saved_at, pr.published_at
  FROM content_item ci
  LEFT JOIN published_revision pr ON pr.id = ci.live_revision_id AND pr.item_id = ci.id
 WHERE ci.id = $1;
-- 412 savedAt = working_saved_at ?? published_at; both NULL → UnreadableProjectError; ROLLBACK
UPDATE content_item SET working_* = …, working_saved_at = statement_timestamp(), edit_version = edit_version + 1 …
```

Why two statements: under READ COMMITTED a `SELECT … FOR UPDATE` that waited for the lock re-checks only the locked row's newest version (EvalPlanQual); joined rows it does not lock come from the statement's original snapshot. If another transaction moved the live pointer while the Save waited (Publish, 9.5; today only an admin), a joined `published_revision` would be null-extended or superseded, giving a 500 or an old `published_at` (reproduced on 18.6 and 17.12 in review loop 1). The second statement sees the committed pointer, and the held row lock keeps it stable until the transaction ends. The success path needs neither saved-at value.

The single UPDATE is the whole transition: W absent → present turns Published into Published with Pending Changes through the generated `content_state`; LC-1, LC-2, `content_item_working_copy_whole` and the `edit_version` trigger still apply. Both `savedAt` sources being NULL would break LC-1, so treat it as `UnreadableProjectError`. The API cannot write live state, so AC5 is enforced by grants (proven by 5.5's matrix) and shown here by snapshots.

**Lock set.** One row, the target, `FOR UPDATE` (Decision 3): ascending order holds trivially, two Saves cannot deadlock each other, and 5.3's lock-timeout and deadlock tests stand. Reference targets join the lock set only with the reference story (Decision 2).

**Read.** One statement, as today, with the same LEFT JOIN: W columns when `working_body` is not NULL, else the live revision's `body`, `governance`, `schema_version`; `savedAt` = `working_saved_at` or `null`; `db_epoch` and `edit_version` from the same snapshot.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner Learning Summary). Not Owner-approved or Owner-written.*

**1. What was implemented.** Save now works on every Content State, and Read works on an item that has no Working Copy. Two functions in `apps/api/src/application/projects.ts` changed: `saveProject` (formerly `saveDraftProject`) and `findProject` with its `toRecord` mapper; a small helper, `heldSince`, reads the conflict time. The HTTP handler only calls the renamed function. A new integration test file, `project-pending-changes.integration.test.ts`, proves the behaviour on items seeded in each state. The contracts changed only in doc comments.

**2. How it works.** An item holds up to two copies of its content. The *Working Copy* lives in the `working_*` columns of `content_item` and is what the editor changes. The *live revision* is a row in `published_revision`, which `content_item.live_revision_id` points to; it is what the public site shows, and it is immutable. The Content State is not stored by anyone: PostgreSQL computes it from those facts (Working Copy present? live pointer set? ever published?). So:

- Published = live pointer set, no Working Copy. A Save's single `UPDATE … SET working_* = …, edit_version = edit_version + 1` fills the Working Copy, and the generated column turns the state into Published with Pending Changes. Nothing else is written; there is no "transition" code.
- Published with Pending Changes and Unpublished already have a Working Copy, so the same UPDATE replaces it and the state stays the same.

Read takes one SQL statement: `content_item` LEFT JOIN `published_revision` on the live pointer (and the same item id), plus `site_state` for the ETag's `db_epoch`. If `working_body` is not NULL it returns the Working Copy with its `working_saved_at`; otherwise it returns the live revision's body with `savedAt: null`. One statement means the content and the ETag (`"<db_epoch>.<edit_version>"`) come from the same snapshot, so the editor can open a Published item, get a valid ETag and Save.

Save keeps 5.3's transaction: set `lock_timeout`, `SELECT edit_version, db_epoch … FOR UPDATE OF content_item`, compare `db_epoch` then `edit_version`, then UPDATE. On a mismatch, and only then, a second SELECT reads `working_saved_at` and the live revision's `published_at`; the 412 carries the first non-NULL of the two, both PostgreSQL timestamps. Example: Published item at version 2; two editors read ETag `.2`; A saves (200, version 3, Pending); B saves with `.2`, waits for A's row lock, sees version 3 and gets 412 `saved_elsewhere` with A's `savedAt`.

**Why a second statement (the review-loop lesson).** Under READ COMMITTED each statement takes a snapshot when it starts. A `SELECT … FOR UPDATE` that has to wait for a row lock does something special when the lock is finally granted: it re-reads the *locked row's* newest committed version (PostgreSQL calls this EvalPlanQual), but every other table in the same statement is still seen as of the statement's original snapshot. Attempt 1 read `published_at` through a JOIN inside the locking statement. If a Publish committed while the Save was waiting (new revision inserted, pointer moved, Working Copy cleared), the Save saw the *new* pointer and no Working Copy on the locked row, but could not see the new revision row, which did not exist in its old snapshot: the JOIN came back empty and the Save answered 500 instead of 412. A new statement after the lock is granted gets a fresh snapshot, so it sees the committed revision; the held row lock then keeps the pointer from moving again until the Save's transaction ends. The rule to remember: in a locking statement, trust only the columns of the row you lock; read anything joined to it in a later statement.

**3. Why this approach.** The database already makes live state unwritable for the API role: `portfolio_api` has UPDATE only on the Working Copy columns and `edit_version`, and SELECT only on `published_revision`, `content_reference`, `slug_registry` and `site_state`. So the safest change is to *remove* code (the Draft guard), not add a lifecycle engine. Even a bug in this function could not change the live revision; the grants refuse it with `42501`. `FOR UPDATE` on the one item row (Owner Decision 3) keeps 5.3's proven concurrency: one row, so two Saves cannot deadlock each other. The immutable revision needs no lock. Using `published_at` as the conflict time when there is no Working Copy keeps `savedAt` non-null in the contract and truthful ("the content you are fighting with dates from this instant"), instead of inventing a time from the application clock. Reading it only on the stale path keeps the successful Save at the same two statements as 5.3.

**4. Important details.**
- `savedAt: null` in a Read means "you are looking at the live revision", not "unknown". The editor can use it to show that no unsaved draft exists yet.
- Stored content is returned as stored, never re-validated; only an unknown `schema_version` (in either copy) is a 500. A future schema version needs a reader before it can be stored.
- If an item had neither copy (forbidden by LC-1), both Read and a stale Save answer 500 and write nothing.
- `db_epoch` is still read in the locking statement, as in 5.3; `db_epoch` changes only when a restore rotates it before the API takes traffic (AD-21, the restore runbook).
- References: the v1 Project body has no field that can name another item, so Save writes no `content_reference` rows and the item's `working` slot stays empty (amended AC4). Locking reference targets is deferred with the reference story (Owner Decision 2).
- No route yet removes a Working Copy, so a Pending item stays Pending until Publish (9.5) or Discard (5.7). Today only an admin can move a live pointer; the pointer-moved tests stage that with a superuser transaction so Publish inherits a Save that already handles it.
- Grants are the real guarantee for live state; a superuser or the migrator can still write it, which is outside the API's runtime guarantee (as recorded in 5.5).

**5. Verification.** 26 new real-PostgreSQL tests on seeded states, including a Published item whose newest revision is not the live one, a DB-wide snapshot of all live state around every Save, 20 random Saves with a hash of the live revision row, barrier and 50-way races, and two tests where the live pointer moves while a stale Save waits. Eleven mutation checks each made a matching test fail, including putting `published_at` back in the locking statement and reading the newest revision instead of the pointed-to one. The full local gate passed on PostgreSQL 18.6 and the integration suite on 17.12. The independent review ran in two rounds (Review Triage Log). Still unverified at commit time: remote CI on the PR.

## Verification

**Commands:**
- `docker info`; PostgreSQL 18 and 17 containers from README "Integration tests".
- While iterating: `TEST_DATABASE_ADMIN_URL=… pnpm exec vitest run --config vitest.integration.config.mts apps/api/src/adapters/http/` on 18.
- Full gate in CI order (CLAUDE.md "Local verification") on 18 -- expected: all pass; `pnpm test:integration` also on 17. Playwright may be skipped only if the change demonstrably cannot reach a served page (API-only).

**Manual checks:**
- Mutation checks, recorded.
- Independent review (DoD item 5, high risk), handed the code, not this plan: every path by which a Save could change live state, the live-fallback Read, the stale-ETag paths on items without a Working Copy, concurrency on seeded states.
