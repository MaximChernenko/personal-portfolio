---
title: 'Published-revision storage and lifecycle invariants'
type: 'feature'
ticket: '5'
created: '2026-11-20'
status: 'done'
baseline_revision: 'fea0d67e247e297b5299ef6361a71865f7a5b793'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['independent-data-integrity (implementer-run)', 'quick', 'independent-data-integrity']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `content_item.live_revision_id` exists but is held `NULL` by `content_item_live_revision_pending`, so only Draft is reachable, and nothing stores published history, slugs or references. Stories 5.6, 5.7 and 5.4 (and later 9.5 Publish, 12.1 Unpublish) need these structures, and R9 requires their lifecycle invariants to be enforced by PostgreSQL, so later application code cannot break them by mistake.

**Approach:** One expand-only migration `0004` adds `published_revision` (immutable: `BEFORE UPDATE` trigger for every role plus no `UPDATE` grant), replaces the pending guard with a same-item foreign key for the live pointer (so the existing LC-1/LC-2 checks become reachable), adds `slug_registry` tombstones (`ON DELETE SET NULL`) and `content_reference` with exactly two slots (`working`, `live`) and `RESTRICT` to targets. `portfolio_api` gets `SELECT` only on the new tables; write grants arrive with the stories that write. A test-only seeding helper in `src/testing/` creates Published, Published-with-Pending-Changes and Unpublished items through the real constraints, without Publish or Unpublish. Story 5.3's `done` closure is the first, separate `docs(bmad)` commit of this PR.

## Owner Decisions (2026-11-20, planning)

1. **Published Revision fields (Option A).** Store `body`, `governance` (snapshot), `schema_version`, `revision_no` and `published_at` now. `available_locales` and the derived NDA snapshot are deferred to Story 9.5, which owns their computation and the Publish transaction; the design stays compatible with adding them before the first production Publish (the table is empty in production until then). No guessed schema or business rules for them. Revision snapshots stay immutable.
2. **Self-references (Option A).** `content_reference` forbids `source_item_id = target_item_id` with a database CHECK. The working/live slot model and `RESTRICT` on targets are kept; no further reference-graph abstraction.
3. **Immutability trigger (Option A).** `ALTER TABLE published_revision ENABLE ALWAYS TRIGGER …`, so UPDATE is refused even under `session_replication_role = replica`, proven by a focused real-PostgreSQL test (superuser session) without weakening production privileges. Nothing in code, comments, README or the Learning Summary claims an owner or superuser cannot disable, drop or replace the trigger.
4. **Plan size (Option A).** Keep the complete plan; the helper is not split into another story.
5. **Data-integrity clarifications.** (a) Verify the final privileges of `portfolio_api` and `PUBLIC` on every new table, sequence and function, revoking what `0001`'s default privileges grant; `portfolio_api` has no `UPDATE` or `DELETE` on `published_revision`. (b) `live_revision_id` may reference only a revision of the same item, by the smallest relational constraint (composite FK); existence alone is insufficient. (c) LC-1..LC-4 and the `edit_version + 1` guarantee are preserved. (d) The helper stays outside the production build, adds no runtime bypass and needs no migrator credentials in production. (e) No Publish or Unpublish transitions.
6. **Story 5.3 closure** stays the first, separate `docs(bmad)` commit of this PR (no standalone docs PR), recorded only after re-verifying: PR #26 merged; merge commit `d90b81fa0a5e94e88afe55cc75d115b8f0fb1d2c`; post-merge run `44547530024`, seven jobs green; the independent review done by GitHub inspection, no blocking findings, not represented by GitHub review objects; accepted residual risks documented. Pre-checked 2026-11-20 with `gh` and `git`: merged 2026-11-19 14:47:11 UTC (parents `227846d378f6e422accd3d256ba7bc9d02817966`, `04e23e62fe19cf7296e631f124318f0ae30ab5c0`); PR run `44546555951` on head `04e23e6`, seven jobs green; no story branch remains locally or on GitHub.
7. **Plan approved: approve and stop** (`ready-for-dev`). Build runs in a separate session.

**Owner Decisions (2026-11-20, build review; renegotiated by the Owner, recorded here at the Owner's request):**

8. **RESTRICT SQLSTATE (Review Triage Log row 13): keep `ON DELETE RESTRICT`.** PostgreSQL 18 answers `23001` and 17 `23503` for the refused target delete; both are accepted. Tests stay version-aware and also check the constraint name and that nothing was deleted. No switch to `NO ACTION` to normalize the code. This amends the "AC4 RESTRICT" matrix row's `23503` for PostgreSQL 18.
9. **Live revision replaced by a privileged role (row 1): deferred.** The one-statement DELETE plus re-INSERT needs owner or superuser access and is unavailable to `portfolio_api`. The approved live-pointer FK (default `NO ACTION`) stays; no further trigger or constraint now. The limitation is documented; a permanent item Delete workflow belongs to its own story.
10. **TRUNCATE (row 2): no `BEFORE TRUNCATE` triggers.** Runtime privileges and the `UPDATE` immutability trigger stay as built. Privileged `TRUNCATE` and schema changes are outside the runtime immutability guarantee, and nothing claims a database administrator cannot remove or replace published history.

## Boundaries & Constraints

**Always:**
- Every invariant in the ticket is enforced by PostgreSQL (constraint, foreign key or trigger), proven on real PostgreSQL 18 and 17; grants are the second layer, never the only one where the ticket names a trigger.
- `0004` is expand-only: the deployed 5.3 API keeps working unchanged against it; no PG18-only feature (no virtual generated columns, `uuidv7()`, `NOT ENFORCED`, `WITHOUT OVERLAPS`, `OLD`/`NEW` in `RETURNING`).
- No change to `content_state`'s expression, the `edit_version` step trigger, its grant, Save, ETags, HTTP policies or the test-root isolation. Every UPDATE of `content_item`, the helper's included, still raises `edit_version` by exactly 1.
- `portfolio_api` on the new tables: `SELECT` only; nothing on `published_revision_id_seq`; never `UPDATE` on `published_revision`, ever.
- The seeding helper lives under `apps/api/src/testing/`, runs only as `portfolio_migrator` (the API role is refused by grants), uses no route, flag or env var, and passes through every constraint and trigger.
- Each forbidden write is also tried as the migration role, and the plan records which ones only grants prevent (ticket note).

**Never:** Publish or Unpublish transitions, their routes, locks, If-Match handling or `content_version` (9.x, 12.1); write grants for Save-on-Published, Discard or references (5.6, 5.7); reading or rendering live content, list endpoints (5.6, 5.4); `slugify`, slug format rules or ADR numbers (AD-8 owners); `media_asset` or media reference targets; `site_build`, `available_locales` or NDA snapshot columns (Decision 1); a candidate slot; a reference-graph abstraction; migrator credentials in production configuration; a standalone docs PR.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| AC1 UPDATE as API | Any revision; `portfolio_api` UPDATE any column | Refused, row unchanged | `42501` (no grant; checked before the trigger) |
| AC1 UPDATE as owner/superuser | Migrator and admin UPDATE, incl. a no-op `SET body = body` and `INSERT … ON CONFLICT DO UPDATE` | Refused, row unchanged | Trigger: `23001`, "published revisions are immutable" |
| AC1 replica mode (Decision 3) | Superuser session with `SET session_replication_role = replica` issues UPDATE | Refused, row unchanged; control: the `edit_version` step trigger (origin-enabled) does not fire in the same session | Trigger: `23001` |
| AC2 LC-1 | Published item: live pointer cleared with no W; Unpublished item: W cleared | Refused | `23514` `content_item_lc1` |
| AC2 LC-2 | Live pointer set with `first_published_at` NULL; or cleared on a live item | Refused | `23514` `content_item_lc2` |
| Live pointer integrity | Pointer to another item's revision, or to no revision; deleting the live revision | Refused | `23503` |
| AC3 uniqueness | Second `(type, slug)` (also over a tombstone); second `(item_id, revision_no)` | Refused | `23505` |
| AC3 tombstone | Migrator deletes an item owning a slug | Slug row kept, `item_id` NULL, type and slug unchanged; its revisions and subtype row cascade | — |
| AC4 RESTRICT | Target of a `working` row, then of a `live` row, is deleted | Refused, nothing deleted | `23503` |
| Slots | `slot = 'candidate'`; self-reference (Decision 2); duplicate `(source, slot, target)` | Refused | `23514`; `23514`; `23505` |
| AC5 helper | Helper as migrator for each state; same helper with the API role | Correct `content_state`, `edit_version` +1 per UPDATE; API role refused, nothing written | `42501` |
| AC5 production | `tsc --listFilesOnly` on the build config; production route table | Helper absent from the program; routes unchanged | — |

</frozen-after-approval>

## Code Map

- `apps/api/migrations/0002_content_item_project.sql` -- `content_item` (`UNIQUE (id, type)`, LC-1 `content_item_lc1`, LC-2 `content_item_lc2`, `content_item_live_revision_pending`, `content_state` STORED), `project` composite FK pattern, REVOKE pattern for default privileges. Never edit.
- `apps/api/migrations/0003_project_save.sql` -- `content_item_edit_version_step` (BEFORE UPDATE, `23514`) and its header style; `REVOKE EXECUTE … FROM PUBLIC` pattern to copy. Never edit. No referential action in `0004` may UPDATE `content_item` (it would trip this trigger): the only actions are CASCADE deletes and `SET NULL` on `slug_registry`.
- `apps/api/migrations/0001_baseline.sql` -- default privileges give `portfolio_api` SIUD on every new table and USAGE/SELECT on sequences; `0004` must narrow them.
- `apps/api/src/adapters/db/migrator.ts` -- each file runs in one transaction under `lock_timeout`/`statement_timeout`; no `-- migrate:no-transaction` needed.
- `apps/api/src/adapters/db/content-schema.integration.test.ts` -- privilege matrix `EXPECTED` (line ~78), insert-refusal row "a live revision" (expects `23514`; becomes `23503` or moves), update-refusal row "sets a live revision" (`content_item_live_revision_pending`), and the "full Content State expression (migrator, rolled back)" test that drops the guard: all three depend on the removed guard.
- `apps/api/src/adapters/db/test-harness.ts` -- `createTestDatabase`, `db.as(role)`, `db.admin()`, `query`, `API_ROLE`; `MIGRATOR_ROLE` from `migrator.ts`. No change.
- `apps/api/src/adapters/db/database.ts` -- generated; regenerate with `pnpm --filter @portfolio/api db:types` (no new STORED column, so `PRODUCT_OVERRIDES` in `types.integration.test.ts` is unchanged).
- `apps/api/src/testing/isolation.test.ts` -- proves no `testing/` file reaches the build program; `tsconfig.build.json` excludes `src/testing/**`.
- `apps/api/src/route-policies.test.ts` -- production route list; must stay unchanged (no seed route).
- `apps/api/src/application/projects.ts` -- `toRecord` throws for a row without W and `saveDraftProject` throws `UnsupportedSaveError` for non-Drafts; unchanged here (5.6 owns live reads and Save on Published). Production cannot reach non-Draft states: the API has no grant to create them.
- `README.md` -- "Roles" table, "Product migrations" paragraph (drop the "held NULL" sentence), "Integration tests".
- 5.3 plan Completion target and `3aa6adc` -- template for the closure; `docs/contribution-log.md` "Story 5.3" section.

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.3 closure**, on `story/5-5-published-revision-storage` from `main` at `d90b81fa0a5e94e88afe55cc75d115b8f0fb1d2c` (re-check `git fetch`, `gh pr view 26`, `gh run view 44546555951 44547530024`, `git log -1 --format=%P d90b81f` first). 5.3 plan: `status: 'done'` and a Completion block in `3aa6adc`'s format (PR #26 commits and head, both runs and their seven jobs, the Owner-reported independent review with no GitHub review objects, accepted residual risks = Review Triage Log rows 2, 6, 7, 10 and the deferred pool-exhaustion item, Owner Learning Summary present, merge, branch deleted, Owner authorization, effort not reported). `docs/contribution-log.md`: `### 2026-11-20: Completion` under Story 5.3. Then delete the `story-5-3-closure-pending` memory and its `MEMORY.md` line. `baseline_revision` = this commit.
- [x] `apps/api/migrations/0004_published_revision_storage.sql` -- tables, live-pointer FK, trigger, grants per Design Notes, with a header comment in the `0002`/`0003` style naming LC-1..LC-4 and what only grants prevent.
- [x] `apps/api/src/adapters/db/database.ts` -- regenerate; commit with the migration.
- [x] `apps/api/src/testing/lifecycle-seed.ts` -- `seedProject(connection: pg.ClientConfig, state: "published" | "published_with_pending_changes" | "unpublished", options?: { slug?: string; body?; governance? })` returning `{ id, liveRevisionId, revisionId, editVersion }`. One transaction: insert Draft + `project` → insert revision 1 from W → UPDATE pointer, `first_published_at = statement_timestamp()`, clear W (Published) with `edit_version + 1` → per state, re-add W (Pending) or clear the pointer keeping W (Unpublished), each with its own `+1`; optional slug row. Header comment: test-only, never imported by production, needs the migrator.
- [x] `apps/api/src/adapters/db/lifecycle-schema.integration.test.ts` (new) -- every matrix row, including the replica-mode test (Decision 3); the trigger's metadata (BEFORE, ROW, UPDATE-only, enabled `A` (ALWAYS, Decision 3), function not executable by `PUBLIC` or `portfolio_api`); privilege matrix (Decision 5a): `portfolio_api` exactly `SELECT` on each new table, no privilege on `published_revision_id_seq`, no `EXECUTE` on the new function, and `PUBLIC` nothing on any of them; the four Content States reached with real revisions; the check-beyond matrix (below).
- [x] `apps/api/src/adapters/db/content-schema.integration.test.ts` -- `EXPECTED` adds the three tables as `["SELECT"]`; replace the three guard-dependent tests (their LC-1/LC-2/four-state coverage moves to the new file with real revisions); update the header comment.
- [x] `apps/api/src/testing/isolation.test.ts` -- assert by name that `testing/lifecycle-seed.ts` exists on disk and is absent from the build program (non-vacuous AC5 evidence).
- [x] `README.md` -- `0004`, the new grants in "Roles", the helper in "Integration tests".
- [x] `_bmad-output/initiative-portfolio-cms/deferred-work.md` -- handoffs: 5.6 needs `INSERT`/`DELETE` on `content_reference` and a way to keep the `live` slot unwritable outside Publish/Unpublish (column grants cannot restrict values); 5.6 should weigh `FOR NO KEY UPDATE` now that FKs reference `content_item` (5.3 Triage row 13); 9.5 grants `INSERT` on `published_revision`/`slug_registry`, `UPDATE (live_revision_id, first_published_at)` on `content_item`, and adds the `available_locales` and NDA snapshot columns (Decision 1) and the slug format check; media reference targets with `media_asset`.
- [x] Plan and `docs/contribution-log.md` -- implementation entry, check-beyond results, Owner Learning Summary (LC-1..LC-4 and why immutability lives in the database).

**Acceptance Criteria:**
- Given the check-beyond matrix, when each forbidden write runs as `portfolio_api`, `portfolio_migrator` and the superuser (in rolled-back transactions), then its recorded outcome holds; expected grant-only gaps (migrator succeeds): DELETE of a non-live revision, re-pointing or deleting a slug row, clearing `first_published_at` on an Unpublished item, deleting a live item. The plan records the actual table.
- Given mutations (trigger dropped; `ENABLE ALWAYS` removed; self-reference CHECK removed; live-pointer FK made single-column; `ON DELETE SET NULL` removed; target FK made `CASCADE`; the API `UPDATE` revoke removed; helper moved under `src/adapters/`), then a matching test fails each time; results recorded, changes reverted.
- Given the integration suite, when it runs on PostgreSQL 18 and 17, then it passes on both, and the existing Save suite is unchanged and green.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

Built 2026-11-20 on `story/5-5-published-revision-storage` from baseline `fea0d67`. Nothing committed (CLAUDE.md: BMAD workflows never commit).

**Files.** New: `apps/api/migrations/0004_published_revision_storage.sql`, `apps/api/src/testing/lifecycle-seed.ts`, `apps/api/src/adapters/db/lifecycle-schema.integration.test.ts`. Changed: `apps/api/src/adapters/db/database.ts` (regenerated: `PublishedRevision`, `SlugRegistry`, `ContentReference`; no override needed), `apps/api/src/adapters/db/content-schema.integration.test.ts` (`EXPECTED` gains the three tables as `["SELECT"]`; the insert row "a live revision", the update row "sets a live revision" and the rolled-back "full Content State expression" test removed, their coverage now in the new file with real revisions; header and unused `pg` import updated), `apps/api/src/testing/isolation.test.ts` (asserts `testing/lifecycle-seed.ts` exists and is absent from the build program), `README.md`, `_bmad-output/initiative-portfolio-cms/deferred-work.md`, `docs/contribution-log.md`.

**Choices the plan left open.**
- Trigger function `published_revision_immutable()`, trigger of the same name; `ENABLE ALWAYS` applied right after `CREATE TRIGGER`.
- `seedProject` returns ids and `editVersion` as decimal strings (as pg returns `bigint`). Default body `{ title: { en: "Seeded project" } }`, governance `{}`. Published reaches `edit_version` 2; Pending re-adds the Working Copy from the live revision (3); Unpublished goes through Pending and then clears the pointer (4), so every step is a legal transition with its own `+1`. It checks the final `content_state` before committing and has no role check of its own: grants refuse the API role (`42501` at the `published_revision` INSERT, after the `content_item` and `project` inserts, all rolled back).
- **RESTRICT SQLSTATE differs by version.** An `ON DELETE RESTRICT` refusal is `23001` (`restrict_violation`) on PostgreSQL 18.6 and `23503` on 17.12; the I/O matrix's "AC4 RESTRICT … `23503`" holds on 17 only. The tests read `server_version_num` and expect the version's code with the constraint name `content_reference_target_item_id_fkey` on both. RESTRICT stays, as the ticket names it.
- Check-beyond outcomes are recorded as `SQLSTATE constraint`, so a refusal by the wrong constraint fails; an "ok" requires every DML statement to touch at least one row.

**Check-beyond matrix (actual, PostgreSQL 18.6 and 17.12; each write in a rolled-back transaction).** "RESTRICT" = `23001` on 18, `23503` on 17. Rows where the migrator gets `ok` are prevented only by grants.

| # | Forbidden write | `portfolio_api` | `portfolio_migrator` | superuser |
|---|---|---|---|---|
| 1 | UPDATE a revision | 42501 | 23001 | 23001 |
| 2 | UPDATE a revision under `session_replication_role = replica` | 42501 (SET refused) | 42501 (SET refused) | 23001 |
| 3 | DELETE a non-live revision | 42501 | ok | ok |
| 4 | DELETE the live revision | 42501 | 23503 `content_item_live_revision` | 23503 `content_item_live_revision` |
| 5 | DELETE the live revision under replica mode | 42501 | 42501 | ok |
| 6 | INSERT a duplicate revision number | 42501 | 23505 `published_revision_item_id_revision_no_key` | same |
| 7 | INSERT a revision for a Draft | 42501 | ok | ok |
| 8 | TRUNCATE `published_revision` | 42501 | 0A000 | 0A000 |
| 9 | TRUNCATE `published_revision` CASCADE | 42501 | ok | ok |
| 10 | TRUNCATE `content_item` CASCADE | 42501 | ok | ok |
| 11 | Replace the live revision by DELETE and re-INSERT of the same id in one statement | 42501 | ok | ok |
| 12 | Point live at another item's revision | 42501 | 23503 `content_item_live_revision` | same |
| 13 | Point live at no revision | 42501 | 23503 `content_item_live_revision` | same |
| 14 | Point live at its own revision while clearing `first_published_at` | 42501 | 23514 `content_item_lc2` | same |
| 15 | Re-point an Unpublished item at its own revision | 42501 | ok | ok |
| 16 | Clear the live pointer of a Published item | 42501 | 23514 `content_item_lc1` | same |
| 17 | Clear the Working Copy of an Unpublished item | 23514 `content_item_lc1` | 23514 `content_item_lc1` | 23514 `content_item_lc1` |
| 18 | Clear the Working Copy of a Pending item (Discard-shaped) | ok | ok | ok |
| 19 | Clear `first_published_at` on a live item | 42501 | 23514 `content_item_lc2` | same |
| 20 | Set `first_published_at` on a Draft | 42501 | ok | ok |
| 21 | Add a Working Copy to a Published item | ok | ok | ok |
| 22 | Clear `first_published_at` on an Unpublished item | 42501 | ok | ok |
| 23 | DELETE a live item | 42501 | ok | ok |
| 24 | DELETE an item a `working` reference targets | 42501 | RESTRICT | RESTRICT |
| 25 | DELETE an item a `live` reference targets | 42501 | RESTRICT | RESTRICT |
| 26 | INSERT a `candidate`-slot reference | 42501 | 23514 `content_reference_slot_check` | same |
| 27 | INSERT a self-reference | 42501 | 23514 `content_reference_no_self` | same |
| 28 | INSERT a duplicate reference | 42501 | 23505 `content_reference_pkey` | same |
| 29 | INSERT a `live`-slot reference | 42501 | ok | ok |
| 30 | Move a reference from `working` to `live` | 42501 | ok | ok |
| 31 | DELETE a `live`-slot reference | 42501 | ok | ok |
| 32 | INSERT a duplicate `(type, slug)` | 42501 | 23505 `slug_registry_pkey` | same |
| 33 | INSERT a slug over a tombstone | 42501 | 23505 `slug_registry_pkey` | same |
| 34 | Re-point a slug row to another item | 42501 | ok | ok |
| 35 | Reclaim a tombstone | 42501 | ok | ok |
| 36 | DELETE a slug row | 42501 | ok | ok |
| 37 | Rename a slug | 42501 | ok | ok |
| 38 | TRUNCATE `slug_registry` | 42501 | ok | ok |

The acceptance criterion's expected grant-only gaps (rows 3, 34/36, 22, 23) all hold. Beyond them, grant-only: rows 7, 9–11, 15, 20, 29–31, 35, 37, 38, and any DDL by the owner. Superuser-only: under replica mode foreign keys do not fire (row 5); the `ENABLE ALWAYS` trigger and every CHECK still do (row 2). Rows 18 and 21 are writes the API can make today through the 5.3 Working Copy grant (legal transitions; only the application's Draft-only Save stops them), handed to 5.6/5.7 in `deferred-work.md`.

**Mutation checks** (PostgreSQL 18.6, on the final tree; each change reverted, `cmp` confirmed the original file):

| Mutation | Result |
|---|---|
| Trigger dropped | 13 tests fail (metadata, every owner/superuser UPDATE row, all-rows UPDATE, replica test, two matrix rows) |
| `ENABLE ALWAYS` removed | 3 fail (metadata `A`, replica test, matrix row 2) |
| Self-reference CHECK removed | 2 fail |
| Live-pointer FK made single-column | 3 fail (insert with pointer, cross-item pointer test, matrix row 12) |
| `ON DELETE SET NULL` removed | 2 fail, and the matrix's `beforeAll` fails (tombstone fixture), skipping 39 |
| Target FK made `CASCADE` | 4 fail (both AC4 tests, matrix rows 24–25) |
| API `UPDATE` revoke removed | 17 fail (six API UPDATE rows, both privilege matrices, five matrix rows) |
| Helper moved to `src/adapters/db/` | `isolation.test.ts` fails |

**Completion (2026-11-20):**
- **PR #27** (`story/5-5-published-revision-storage`, commits `fea0d67` (Story 5.3 closure), `c56d5f1`, `edb3162`, `935ffa4`): PR run `44794515553` on head `935ffa4958a0d7ca82dcf818b43468542dbb2f22`, with all seven jobs successful: Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17) and Dependency audit and public bundle.
- **Independent review of PR #27:** done by the Owner through direct GitHub inspection of head `935ffa4`, approved, with no blocking findings. GitHub holds no review objects or comments for PR #27; this plan is the record. The local build review is the Review Triage Log below. The accepted residual risks stay documented: Owner Decisions 8 (RESTRICT answers `23001` on PostgreSQL 18 and `23503` on 17), 9 (privileged one-statement replacement of the live revision, deferred) and 10 (no `BEFORE TRUNCATE` triggers), and Review Triage Log rows 5 and 10 (RESTRICT delete order, handed to a future Delete story in `deferred-work.md`).
- **Merge:** with the Owner's approval on 2026-11-20 (18:43:04 UTC) as merge commit `c29ba3465ae551714c069d928fbff95754ab1549` (parents `d90b81fa0a5e94e88afe55cc75d115b8f0fb1d2c`, `935ffa4958a0d7ca82dcf818b43468542dbb2f22`; `feat(api): merge published revision storage and lifecycle invariants (#27)`).
- **`main`:** the `push` run on `c29ba34`, `44795399912`, succeeded in all seven jobs.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-20** with `git fetch`, `gh pr view 27`, `gh run view 44794515553` and `gh run view 44795399912`, and `git log -1 --format=%P c29ba34`, before the Story 5.6 commits.
- **Owner:** authorized marking Story 5.5 `done` on this evidence (Story 5.6 Owner Decisions 1 and 9, 2026-11-20), with the closure recorded as its own commit in the Story 5.6 PR under the CLAUDE.md Branches rule.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

- 2026-11-20 (build): AC4's SQLSTATE is version-dependent (`23001` on 18, `23503` on 17); tests expect the version's code with the same constraint name. Design unchanged.
- 2026-11-20 (independent review, finding 6): added `CREATE INDEX slug_registry_item_id ON slug_registry (item_id)` for the `SET NULL` action on every item delete. Additive; no grant or invariant change.
- 2026-11-20 (independent review, finding 3): the Design Notes' "Lock impact" is wrong. The same `ALTER TABLE` that adds the foreign key drops the `0002` check, which takes `ACCESS EXCLUSIVE` on `content_item` until commit, so reads (not only Saves) of the running 5.3 API wait for the migration, bounded by the migrator's `lock_timeout`. Corrected in the `0004` header and README; still expand-only and short. Superseded by the next entry.
- 2026-11-20 (orchestrator review, finding D1): `0004` now starts with `LOCK TABLE content_item IN ACCESS EXCLUSIVE MODE`. Without it, `CREATE TABLE published_revision (… REFERENCES content_item)` took `SHARE ROW EXCLUSIVE` and the later `ALTER TABLE content_item` upgraded it, so a Save holding `FOR UPDATE` that then UPDATEd deadlocked with the migration (Save `40P01` → 503; reproduced on 18.6 and 17.12). With the lock up front the in-flight Save finishes, then the migration commits (re-run on the patched file, both versions). `0004` header and README updated. Design Notes' "Lock impact" ("`SHARE ROW EXCLUSIVE` … blocks Saves"), "deleting just the live revision fails" (true only across statements; Triage row 1) and "cannot be bypassed by any role" (the owner can drop a CHECK by DDL) are superseded by the `0004` header, which is authoritative.

## Review Triage Log

Independent data-integrity review (DoD item 5), a general-purpose subagent handed the code only, which reproduced its findings on PostgreSQL 18.6 and 17.12 in its own throwaway databases. The `bmad-build` quick review step was not run separately in this session.

| # | Finding | Severity | Decision | Notes |
|---|---|---|---|---|
| 1 | The owner can replace the live revision's content without the trigger: one statement `DELETE … RETURNING` + `INSERT … OVERRIDING SYSTEM VALUE` of the same `(id, item_id)` passes the `NO ACTION` live-pointer FK (checked at statement end) | medium | patch docs + test; raise to Owner | The `0004` comment claimed NO ACTION refuses deleting the live revision; now states the limit. Matrix row 11 records it. Reviewer's fix (`ON DELETE RESTRICT` on the live pointer) closes the one-statement form only: the owner can still do it in a few statements (add a W, clear the pointer, replace, re-point) or by DDL, and non-live revisions stay replaceable. Not applied, since the Design Notes chose NO ACTION. **Owner Decision 9 (2026-11-20): deferred**; documented privileged-operation limitation. `portfolio_api` cannot do any of it. |
| 2 | TRUNCATE (no row triggers) lets the owner empty `published_revision` (CASCADE, also `content_item`) and `slug_registry` (all tombstones); comments overclaimed | medium | patch docs + tests; raise to Owner | Header, README and matrix (rows 8–10, 38) now record it. Hardening option: `BEFORE TRUNCATE … FOR EACH STATEMENT` triggers, `ENABLE ALWAYS`, on `published_revision` and `slug_registry` (the reviewer verified a cascade from `content_item` fires them). Not in the plan. **Owner Decision 10 (2026-11-20): no TRUNCATE triggers**; privileged TRUNCATE and DDL documented as outside the runtime guarantee. `portfolio_api` has no TRUNCATE. |
| 3 | Lock-impact comment wrong: `ACCESS EXCLUSIVE`, not `SHARE ROW EXCLUSIVE` | low | patch | `0004` header, README, Plan Change Log. |
| 4 | "Only grants prevent" list incomplete | low | patch | Header and README now give examples and point to the matrix as the full record. |
| 5 | RESTRICT on the target refuses deleting a source and its target in one statement (and mutual references) | low | defer | Ticket names RESTRICT. Handoff to a future Delete story in `deferred-work.md`: delete reference rows first. |
| 6 | No index on `slug_registry.item_id` | low | patch | Index added; test asserts it. |
| 7 | With live items reachable, the 0003 Working Copy grant lets the API move Published ↔ Pending | low | patch docs + tests | Matrix rows 18, 21; `0004` header, README; handoff to 5.6/5.7. |
| — | Test gaps: no test applying `0004` over existing 5.3 Drafts; LC-1 on insert with `first_published_at` | low | reject | Safe by construction (all pointers NULL, FK skipped by MATCH SIMPLE); LC-1 on insert stays covered by `content-schema`'s "no Working Copy (LC-1)" row and by UPDATE paths. |

Re-verification after the patches: lifecycle and content-schema suites on 18.6 and 17.12, all eight mutation checks, and the full gate (below).

**Orchestrator review (2026-11-20).** Lenses: `quick` (Q, inspection-only, given the plan and diff) and a second, fresh independent data-integrity review (D, given the code only, not this plan or the log; it reproduced findings on 18.6 and 17.12 in throwaway `pf_test_*` databases and modified no repository file). Both reported before triage. Rows 1–7 above are the implementer-run review, kept as written; row 3's lock wording is superseded by row 8.

| # | Source | Finding | Verdict | Route | Evidence / outcome |
|---|---|---|---|---|---|
| 8 | D | Applying `0004` deadlocks an in-flight Save: `CREATE TABLE … REFERENCES content_item` takes `SHARE ROW EXCLUSIVE`, the later `ALTER TABLE content_item` upgrades to `ACCESS EXCLUSIVE`, and a Save holding `ROW SHARE` (`FOR UPDATE`) whose UPDATE waits on the migration forms a cycle | medium | patch | Reproduced by D and re-run by the orchestrator: save `40P01` at ~205 ms, migration ok (18.6, 17.12). Fix: `LOCK TABLE content_item IN ACCESS EXCLUSIVE MODE` first; re-run on the patched file: save ok, then migration ok, both versions. Header and README corrected. |
| 9 | D | `TRUNCATE published_revision CASCADE` also empties `content_item`, `project`, `slug_registry` and `content_reference` (the live-pointer FK makes `content_item` reference it); the comment said only `slug_registry` | low | patch | Reproduced (NOTICE "truncate cascades to table content_item", 18.6 and 17.12). Header and README corrected. D also showed a `BEFORE TRUNCATE` statement trigger, `ENABLE ALWAYS`, on `published_revision` refuses both `TRUNCATE published_revision CASCADE` and `TRUNCATE content_item CASCADE`: the hardening is available, declined by Owner Decision 10. |
| 10 | D | `content_reference` RESTRICT is checked per row in processing order: `DELETE … WHERE id IN (source, target)` succeeds or fails by row order; mutual references always fail | low | patch (docs) | Reproduced on 18.6 (`23001`) and 17.12 (`23503`). No dangling reference results either way: when it succeeds the source row goes too. The `deferred-work.md` Delete-story handoff (row 5) said it is always refused; reworded. |
| 11 | D | Matrix rows "… under replica mode" record, for `portfolio_api` and `portfolio_migrator`, the refusal of `SET LOCAL session_replication_role` (42501), not of the write | low | reject | The recorded fact is accurate and the one that matters: neither role can enter replica mode. The same writes in normal mode have their own rows. |
| 12 | D | "portfolio_api can read the new tables" asserts `rowCount 1` from `count(*)`, true on an empty table | low | reject | The test's claim is that SELECT is permitted, which it proves; contents are asserted elsewhere. |
| 13 | Q | Frozen matrix row "AC4 RESTRICT" expects `23503`; PostgreSQL 18 answers `23001` (`restrict_violation`) for `ON DELETE RESTRICT`, and the test picks the code by server version | medium | **Owner Decision 8: accepted** | Confirmed by the orchestrator on 18.6 (`23001`) and 17.12 (`23503`) with a two-table probe. The frozen intent fixes both `RESTRICT` and `23503`; on 18 they cannot both hold. Refusal and the constraint name hold on both versions. Options: accept the version-dependent code (recommended; keeps the approved RESTRICT), or switch the target FK to `NO ACTION` (23503 on both; also makes row 10's combined delete order-independent, but changes Owner Decision 2's "RESTRICT on targets"). Owner Decision 8 (2026-11-20): RESTRICT kept, version-dependent code accepted, assertions stay version-aware with the constraint name and an unchanged row count. |
| 14 | Q | Frozen row "Live pointer integrity" (deleting the live revision refused) holds across statements only; triage rows 1 and 2 were open Owner decisions | — | carried | Same claim as rows 1 and 2; resolved by Owner Decisions 9 and 10. |
| 15 | Q | Design Notes still state the old lock mode, "deleting just the live revision fails" and "cannot be bypassed by any role" | low | reject (plan edit) | The fix is editing this build's plan; the Plan Change Log now records that these Design Notes statements are superseded by the `0004` header. |
| 16 | Q | Owner Learning Summary §3 said the trigger "protects against every caller … a hand-run fix" and "nobody can disable a CHECK without DDL", against Owner Decision 3 | low | patch | Both sentences rewritten: the trigger refuses every UPDATE from every role while enabled (replica mode included), does not see DELETE plus re-INSERT or TRUNCATE, and like a CHECK can be removed only by DDL from the owner or a superuser. |
| 17 | Q | The AC mutation "helper moved under `src/adapters/`" is caught by the by-name `existsSync` assertion and the broken import, not by a content check; a moved helper with updated import would compile into `dist/` unflagged | low | reject (evidence note) | Matches the plan's "assert by name". Read the mutation result as proof that the named file stays out of the program, not that any test-only code would be detected by content. |

## Verification Record

Final tree, 2026-11-20, local: Docker Desktop with `portfolio-pg18` (postgres 18.6) and `portfolio-pg17` (17.12) from README.

- Full gate in CI order with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18: all 15 steps pass (exit 0): unit 1094 tests, integration 276 tests in 7 files, build regression 6, dependency audit no blocking advisory (1 existing review finding), bundle check, Playwright 98 across three engines.
- `pnpm test:integration` on PostgreSQL 17: 276 tests in 7 files pass.
- Remote CI (seven jobs): **not run** (no push or PR in this session).
- Independent review: done (Review Triage Log). Owner decisions on rows 1, 2 and 13: Owner Decisions 9, 10 and 8 (2026-11-20).

Re-run after the orchestrator review patches (rows 8–10, 16), final tree, 2026-11-20: the same CI-order gate with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18.6, every step exit 0 (unit 26 files / 1094, integration 7 files / 276, build tests 6, Playwright 98; `audit:deps` with the one known non-blocking `GHSA-g3hv-75wg-m249`); `pnpm test:integration` on 17.12: 7 files / 276 passed. The deadlock reproduction run against the patched `0004` on 18.6 and 17.12: the in-flight Save commits, then the migration. Every I/O matrix row has a covering test in `lifecycle-schema.integration.test.ts` that ran and passed in these runs; AC4's expected code differs on 18 (row 13, accepted by Owner Decision 8). The eight mutation checks were run by the implementer before the up-front `LOCK TABLE`, which none of them touches; not re-run.

Status: *implemented* locally; not *verified* until remote CI passes; not *done* (DoD item 9 needs the Owner's authorization).

## Owner Learning Summary

*AI-generated learning material (Owner decision 2026-11-09). Not rewritten or approved by the Owner; it never blocks `done`.*

**1. What was implemented.** Migration `0004` adds the storage that Publish (9.5) and Unpublish (12.1) will write, without adding either: `published_revision` (an immutable snapshot of an item's body and governance, numbered per item), a real foreign key behind `content_item.live_revision_id`, `slug_registry` (slugs reserved forever) and `content_reference` (which items an item points at, in a `working` and a `live` slot). The API role can only read them. A test-only helper, `seedProject` in `apps/api/src/testing/lifecycle-seed.ts`, creates Published, Published-with-Pending-Changes and Unpublished Projects so later stories can test those states before Publish exists. `lifecycle-schema.integration.test.ts` proves the invariants on real PostgreSQL 18 and 17.

**2. How it works: LC-1..LC-4.**
- *LC-1, "live pointer or Working Copy".* A CHECK on `content_item`: `live_revision_id IS NOT NULL OR working_body IS NOT NULL`. An item always has something to show the editor: the Working Copy (W) or the live revision. Clearing W on an Unpublished item fails with `23514 content_item_lc1`, for every role, including the API (which has UPDATE on W since 5.3).
- *LC-2, "live implies ever published".* A CHECK: `live_revision_id IS NULL OR first_published_at IS NOT NULL`.
- Both CHECKs existed since `0002`, but a guard CHECK forced `live_revision_id IS NULL`, so they could never be exercised for real. `0004` drops the guard and adds a composite foreign key: `(live_revision_id, id) → published_revision (id, item_id)`. Because `id` (the item's own id) is part of the key, the pointer can only name a revision whose `item_id` is this item. A plain `live_revision_id → published_revision (id)` would accept any item's revision (the mutation check proves the tests catch that). A NULL pointer is not checked (`MATCH SIMPLE`), which is how Draft and Unpublished items exist.
- *LC-3, Content State is generated.* Unchanged: `content_state` is a STORED generated column computed from the pointer, W and `first_published_at`, so it can never disagree with them. The helper reaches all four states only by changing those facts.
- *LC-4, published revisions are immutable.* Two layers. (1) `portfolio_api` has no UPDATE privilege, so PostgreSQL refuses before anything else runs (`42501`). (2) A `BEFORE UPDATE … FOR EACH ROW` trigger raises `23001 published revisions are immutable` for any UPDATE, by any role, even `SET body = body` or the update arm of `INSERT … ON CONFLICT DO UPDATE`.
- *`ENABLE ALWAYS`.* A superuser can `SET session_replication_role = replica` (meant for logical replication), which silences ordinary triggers and foreign keys. The test shows 5.3's `edit_version` trigger stays silent in that mode while the immutability trigger still fires.

Example (as `portfolio_migrator`): `UPDATE published_revision SET body = '{}' WHERE id = 1` → `ERROR: published revisions are immutable (23001)`; as `portfolio_api` the same statement → `permission denied for table published_revision (42501)`.

**Tombstones and references.** `slug_registry`'s primary key is `(type, slug)`, and its link to the item uses `ON DELETE SET NULL (item_id)` (PostgreSQL 15+ syntax that nulls only one column of a composite key). Deleting an item keeps the row with `item_id` NULL, so the slug is never reused and old URLs can't be taken over. `content_reference` uses `ON DELETE RESTRICT` on the target, so an item that another item references can't be deleted, plus CHECKs for exactly two slots and no self-reference.

**3. Why this approach.**
- *Why immutability lives in the database.* A grant protects only one role, and only until someone grants it back. A CHECK sees only the new row, so it can't tell an UPDATE from an INSERT. While it is enabled, the trigger refuses every UPDATE from every role, including a hand-run UPDATE by the owner or a superuser and one under `session_replication_role = replica`; it does not see DELETE plus re-INSERT or TRUNCATE.
- *Why CHECKs for LC-1/LC-2.* They depend only on the new row, so a CHECK is enough. Like the `ENABLE ALWAYS` trigger, a CHECK can only be removed by DDL from the table owner or a superuser.
- *Why the helper is test-only.* Publish and Unpublish need locks, If-Match handling and snapshot rules owned by later stories. A shortcut in production would be a bypass. The helper lives under `src/testing/`, which the build excludes. It needs the migrator's privileges, which production never has, and `isolation.test.ts` proves it is absent from the compiled program.

**4. Important details and limits.**
- *What the owner or a superuser can still do.* The table owner (`portfolio_migrator`) or a superuser can still disable, drop or replace the trigger, run DDL, `TRUNCATE` (row triggers never see it), or delete and re-insert a revision. Reviewed migrations are the control. The check-beyond matrix records every such write. The Owner decided not to add hardening for these now (Owner Decisions 9 and 10): they need privileged access, which `portfolio_api` does not have, and they lie outside the runtime immutability guarantee.
- *SQLSTATE differs by version.* `ON DELETE RESTRICT` reports `23001` on PostgreSQL 18 and `23503` on 17. Code that maps errors should match on the constraint name, not the SQLSTATE alone.
- *Lock during the migration.* Dropping the guard takes an `ACCESS EXCLUSIVE` lock on `content_item` for the migration's duration, so API reads and Saves briefly wait.
- *The API can already change a live item's state.* With live items now reachable, the 5.3 Working Copy grant would let the API add or clear W on a live item. Today only the application's Draft-only Save prevents that; 5.6 and 5.7 must account for it.
- *Deferred to later stories.*
  - 5.6: API write grants for references, and keeping the `live` slot writable only by Publish and Unpublish.
  - 9.5: `available_locales` and the NDA snapshot (Decision 1), and the slug format rule.

**5. Verification.**
- Integration suites green on PostgreSQL 18.6 and 17.12.
- The full local gate passed on 18 (see Verification Record).
- Eight mutation checks each fail the matching tests.
- An independent data-integrity review reproduced its findings on both versions; all were patched, deferred or raised to the Owner.
- Not yet verified: remote CI on the PR, and the Owner's authorization for `done`.

## Design Notes

```sql
CREATE TABLE published_revision (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE CASCADE,
  revision_no integer NOT NULL CHECK (revision_no >= 1),
  schema_version integer NOT NULL CHECK (schema_version >= 1),
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  governance jsonb NOT NULL CHECK (jsonb_typeof(governance) = 'object'),
  published_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  UNIQUE (item_id, revision_no),          -- AD-5 backstop
  UNIQUE (id, item_id)                    -- target of the same-item live pointer
);
-- trigger function raises 'published revisions are immutable' USING ERRCODE = 'restrict_violation';
-- EXECUTE revoked from PUBLIC; BEFORE UPDATE FOR EACH ROW; then ENABLE ALWAYS TRIGGER (Decision 3)
ALTER TABLE content_item
  DROP CONSTRAINT content_item_live_revision_pending,
  ADD CONSTRAINT content_item_live_revision
    FOREIGN KEY (live_revision_id, id) REFERENCES published_revision (id, item_id);
CREATE TABLE slug_registry (
  type text NOT NULL CHECK (type IN ('project')),
  slug text NOT NULL CHECK (slug <> ''),
  item_id bigint,
  PRIMARY KEY (type, slug),
  FOREIGN KEY (item_id, type) REFERENCES content_item (id, type) ON DELETE SET NULL (item_id)
);
CREATE TABLE content_reference (
  source_item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('working', 'live')),
  target_item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE RESTRICT,
  PRIMARY KEY (source_item_id, slot, target_item_id)
  CONSTRAINT content_reference_no_self CHECK (source_item_id <> target_item_id)   -- Decision 2
);  -- + index on (target_item_id) for RESTRICT checks and inbound queries
REVOKE INSERT, UPDATE, DELETE ON published_revision, slug_registry, content_reference FROM portfolio_api;
REVOKE ALL ON SEQUENCE published_revision_id_seq FROM portfolio_api;
```

- **LC-1/LC-2 stay CHECKs.** They need only the new row, so a CHECK is enough and cannot be bypassed by any role; dropping the pending guard is what makes them meaningful.
- **Why a trigger *and* no grant (LC-4).** A grant protects only `portfolio_api` and only while nobody re-grants; a CHECK cannot see the old row. A `BEFORE UPDATE` trigger refuses every UPDATE, by every role, including a "harmless" no-op, while it is enabled. `ENABLE ALWAYS` keeps it firing under `session_replication_role = replica`, which silences ordinary triggers (including the 5.3 `edit_version` step, a superuser-only gap recorded, not changed). The table owner or a superuser can still disable, drop or replace it; reviewed migrations are the control for that. PostgreSQL checks privileges before firing triggers, so the API sees `42501`; tests prove the trigger separately as migrator and superuser. DELETE stays grant-only: revisions go only through the item's CASCADE.
- **Same-item live pointer.** `(live_revision_id, id) → published_revision (id, item_id)` lets the pointer name only one of the item's own revisions. FKs are `MATCH SIMPLE`, so a NULL pointer (Draft, Unpublished) is not checked. The default `NO ACTION` lets a whole-item delete cascade its revisions in one statement, while deleting just the live revision fails.
- **Tombstones.** `ON DELETE SET NULL (item_id)` (PostgreSQL 15+) nulls only the item link of the composite FK, keeping `type`; the PK keeps the slug reserved forever.
- **Lock impact.** Adding the FK briefly takes `SHARE ROW EXCLUSIVE` on `content_item` (blocks Saves for the migration, bounded by the migrator's `lock_timeout`); validation scans an all-NULL column.

## Verification

**Commands:**
- `open -a Docker`, `docker info`, then the PostgreSQL 18 and 17 containers from README "Integration tests".
- While iterating: `TEST_DATABASE_ADMIN_URL=… pnpm exec vitest run --config vitest.integration.config.mts apps/api/src/adapters/db/` on 18.
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` -- expected: all pass on PostgreSQL 18; `pnpm test:integration` also on 17.

**Manual checks:**
- Mutation checks and the check-beyond matrix, each result recorded.
- Independent review (DoD item 5, high risk), handed the code, not this plan: every write each role can make to the four tables; immutability bypasses; live-pointer and tombstone integrity; helper reachability from production.
