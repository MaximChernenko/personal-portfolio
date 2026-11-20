---
title: 'Pending Changes on Published and Unpublished Projects'
type: 'feature'
ticket: '6'
created: '2026-11-20'
status: 'ready-for-dev'
baseline_revision: ''
route: 'full'
route_source: 'auto'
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

**Problem:** Since 5.5, Published, Published-with-Pending-Changes and Unpublished items exist (seeded), but Save refuses every non-Draft with 500 (`UnsupportedSaveError`) and Read throws for an item without a Working Copy, so the Owner cannot edit a live Project. R4 requires that editing a Published Project yields Published with Pending Changes while the live revision stays byte-identical, and R5 that state moves only along the Save rows of the transitions table.

**Approach:** Generalize 5.3's Save transaction to every Content State: the same `If-Match` check, `FOR UPDATE` row lock, `lock_timeout`, save-tier validation, RFC 9457 mapping, rollback on 404/412 and single `UPDATE` of the Working Copy columns with `edit_version + 1`. On a Published item that UPDATE creates the Working Copy (state becomes Published with Pending Changes by the generated column); on Pending or Unpublished it replaces it. Read returns the Working Copy when present, otherwise the current live revision (`savedAt: null`), so the Owner can obtain a Published item's ETag. No migration and no new grant: `portfolio_api` already has `UPDATE` on the Working Copy columns and `edit_version` only, `SELECT` only on `published_revision`, `slug_registry`, `content_reference` and `site_state`, so the database refuses any write to live state. Story 5.5's `done` closure is the first, separate `docs(bmad)` commit of this PR.

## Owner Decisions (2026-11-20, planning)

1. **Story 5.5 closure** is the first, separate `docs(bmad)` commit of this PR. Pre-checked 2026-11-20 with `gh` and `git`: PR #27 merged 2026-11-20 18:43:04 UTC as `c29ba3465ae551714c069d928fbff95754ab1549` (parents `d90b81fa0a5e94e88afe55cc75d115b8f0fb1d2c`, `935ffa4958a0d7ca82dcf818b43468542dbb2f22`); PR run `44794515553` on head `935ffa4`, seven jobs green; post-merge run `44795399912` on `c29ba34`, seven jobs green; no GitHub review objects or comments (independent review reported by the Owner); no story branch remains locally or on GitHub.
2. **Internal-reference machinery deferred (Option A).** The v1 Project body has no field that can represent an internal content-item reference. No row-level security, reference-write grants, ordered reference-target locks, test-only API hooks or migration `0005`. Ticket amended with Owner approval: **AC4** — for the current v1 Project body the extracted set of internal references is empty, and Saves leave the working-slot reference set empty; **AC6** — ordered reference-target locking, the missing-target 422 and competing cross-reference Saves are deferred until a content schema supports internal item references. Handoff in `deferred-work.md` (Story 5.6). An intentional scope correction, not a claim that the non-empty scenarios were tested.
3. **Keep `FOR UPDATE` (Option A).** Story 5.3's verified concurrency behaviour and AD-5's lock strategy stay; no `FOR NO KEY UPDATE` without a demonstrated benefit for a real supported operation (`deferred-work.md`, Story 5.6).
4. **Conflict `savedAt` fallback (Option A).** A 412's `savedAt` is `working_saved_at` when a Working Copy exists, otherwise the current live revision's `published_at`: the database instant at which the content the item currently holds was produced (LC-1 guarantees a live revision whenever W is absent). Never the application clock or an invented value; `staleWriteProblemSchema.savedAt` stays non-null. Read: the Working Copy when present, otherwise the current live revision; an unsupported stored `schema_version` (either source) stays an explicit `UnreadableProjectError` (500); the ETag is the current `db_epoch` and `edit_version`, read in the same statement.
5. **Single plan (Option A).** About 4,200 tokens, accepted for this high-risk story; Read and Save stay together.
6. **Plan approved: approve and stop** (`ready-for-dev`). Build runs only after further Owner approval.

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
- [ ] **Commit 1 (`docs(bmad)`), Story 5.5 closure**, on `story/5-6-pending-changes` from `main` at `c29ba3465ae551714c069d928fbff95754ab1549`, only on the Owner's explicit commit request (re-check `git fetch`, `gh pr view 27`, `gh run view 44794515553 44795399912` first). 5.5 plan: `status: 'done'` and a Completion block in the 5.3 closure format (Decision 1 evidence; accepted residual risks = 5.5 Owner Decisions 8–10 and Review Triage Log rows 5, 10; effort not reported). `docs/contribution-log.md`: `### 2026-11-20: Completion` under Story 5.5. Then delete the memory and its `MEMORY.md` line. `baseline_revision` = this commit. The 5.6 planning artifacts (this plan, ticket amendment, `deferred-work.md` section) go in a separate `docs(bmad)` commit.
- [ ] `apps/api/src/application/projects.ts` -- `saveProject` (rename) accepts every Content State; the locking SELECT also reads the live revision's `published_at` (LEFT JOIN, lock `OF content_item` only); `stale.savedAt` per Decision 4; `findProject`/`toRecord` fall back to the live revision's body, governance and `schema_version` with `savedAt: null`; remove `UnsupportedSaveError`.
- [ ] `apps/api/src/adapters/http/projects.ts` -- call `saveProject`; comments.
- [ ] `apps/api/src/adapters/http/project-pending-changes.integration.test.ts` (new) -- every matrix row on seeded states, a snapshot helper for AC5, the 20-Save live-hash check, AC4 (empty working slot).
- [ ] `apps/api/src/adapters/http/project-save.integration.test.ts` -- replace the non-Draft 500 test by a pointer to the new file; nothing else.
- [ ] `README.md` -- as Code Map.
- [ ] Plan and `docs/contribution-log.md` -- implementation entry, mutation results, can-explain-it note and Owner Learning Summary (Working Copy vs live revision).

**Acceptance Criteria:**
- Given mutation checks (Draft-only guard reinstated; Read without the live fallback; 412 `savedAt` from `new Date()` or `null` without W; an admin write to `first_published_at`, a `published_revision` row or a `content_reference` row between the AC5 snapshots, to show the snapshot helper is sensitive; `FOR UPDATE` removed), then a matching test fails each time; results recorded, changes reverted.
- Given the integration suite on PostgreSQL 18 and 17, then it passes on both, with the 5.3 Save suite unchanged apart from the superseded test.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

## Plan Change Log

## Review Triage Log

## Design Notes

**Save (5.3 transaction, state guard removed):**

```sql
SELECT ci.edit_version, ci.working_saved_at, pr.published_at, ss.db_epoch
  FROM content_item ci JOIN project p ON p.item_id = ci.id CROSS JOIN site_state ss
  LEFT JOIN published_revision pr ON pr.id = ci.live_revision_id AND pr.item_id = ci.id
 WHERE ci.id = $1 FOR UPDATE OF ci;      -- published_revision is immutable: never locked
-- compare epoch, then version (unchanged); 412 savedAt = working_saved_at ?? published_at
UPDATE content_item SET working_* = …, working_saved_at = statement_timestamp(), edit_version = edit_version + 1 …
```

The single UPDATE is the whole transition: W absent → present turns Published into Published with Pending Changes through the generated `content_state`; LC-1, LC-2, `content_item_working_copy_whole` and the `edit_version` trigger still apply. Both `savedAt` sources being NULL would break LC-1, so treat it as `UnreadableProjectError`. The API cannot write live state, so AC5 is enforced by grants (proven by 5.5's matrix) and shown here by snapshots.

**Lock set.** One row, the target, `FOR UPDATE` (Decision 3): ascending order holds trivially, two Saves cannot deadlock each other, and 5.3's lock-timeout and deadlock tests stand. Reference targets join the lock set only with the reference story (Decision 2).

**Read.** One statement, as today, with the same LEFT JOIN: W columns when `working_body` is not NULL, else the live revision's `body`, `governance`, `schema_version`; `savedAt` = `working_saved_at` or `null`; `db_epoch` and `edit_version` from the same snapshot.

## Verification

**Commands:**
- `docker info`; PostgreSQL 18 and 17 containers from README "Integration tests".
- While iterating: `TEST_DATABASE_ADMIN_URL=… pnpm exec vitest run --config vitest.integration.config.mts apps/api/src/adapters/http/` on 18.
- Full gate in CI order (CLAUDE.md "Local verification") on 18 -- expected: all pass; `pnpm test:integration` also on 17. Playwright may be skipped only if the change demonstrably cannot reach a served page (API-only).

**Manual checks:**
- Mutation checks, recorded.
- Independent review (DoD item 5, high risk), handed the code, not this plan: every path by which a Save could change live state, the live-fallback Read, the stale-ETag paths on items without a Working Copy, concurrency on seeded states.
