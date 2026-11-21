---
title: 'Project list with Content State'
type: 'feature'
ticket: '4'
created: '2026-11-21'
status: 'done'
baseline_revision: 'a02cdf804b284d9e93dd74c3ebc46613470ec949'
route: 'full'
route_source: 'pinned'
risk: 'low'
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

**Problem:** The API can create, read, Save and Discard one Project but cannot list them. R1/FR-24 require the CMS to list every Project with its generated Content State; UX's List table (`EXPERIENCE.md:291`) shows Title, State and Last saved, sorted by last saved first.

**Approach:** Add `GET …/projects` (owner policy; test root `public`): one read-only `SELECT` as `portfolio_api` over `content_item ⋈ project ⟕ live published_revision`, returning the generated `content_state` as stored, the current editorial content's `title` and `working_saved_at`, ordered `working_saved_at DESC NULLS LAST, id DESC`. Response: a new strict contract `{ items: ProjectListItem[] }`. No migration, grant, index, pagination, filter or sorting option.

## Owner Decisions (2026-11-21)

1. **Story 5.7 closure** (approved): the first, separate `docs(bmad)` commit on this story's feature branch, written only on an explicit commit request (task "Commit 1").
2. **CMS order (Q1 B).** PRD-H1 orders the public Work index, not the CMS list. The CMS list follows UX: `working_saved_at DESC NULLS LAST`, then `content_item.id DESC`. `savedAt` keeps Read's meaning: `null` for an item without a Working Copy (a clean Published item); no other timestamp is substituted. No new timestamp column, no ordering framework. Ticket criterion 2 amended.
3. **Work index order (Q2 A, Q3 A): handoff only.** Dated Projects before undated; ongoing first; completed by latest end month, then latest start month; undated by first-publish date, newest first; a deterministic final tie-break. Recorded in `deferred-work.md` for the story that owns the Work index. Not implemented, tested or added as SQL here.
4. **Current editorial content (Q4 A).** `title` comes from the Working Copy when present, else the current live revision, as Read does. It may be absent in an incomplete Draft.
5. **One plan**, proportionate to a low-risk read-only story; the Work index SQL, examples and mutation checks are removed.
6. **`ready-for-dev`** on the Owner's instruction. Build only after further Owner approval.

## Boundaries & Constraints

**Always:**
- `contentState` is read only from the generated `content_state` column; never derived in TypeScript.
- Each item has exactly `id`, `contentState`, `title` (the stored localized map; key absent when the current body has none), `savedAt` (`working_saved_at`, RFC 3339 ms, or `null`). The top level has only `items`.
- 200, `Cache-Control: no-store`, no `ETag` (the editor reads the item for its ETag).
- An item whose current content has an unknown schema version throws `UnreadableProjectError` (500), as Read does.
- Real PostgreSQL 18 and 17; seeded states only through `seedProject`, API calls through the test root, or (for ties and the unreadable row) a migrator UPDATE that raises `edit_version` by 1.

**Never:** governance, body fields other than `title`, `period`, `first_published_at`, `published_at`, `edit_version`/ETag, slugs, revisions or `db_epoch` in the response; `first_published_at` or any other value as a stand-in for `savedAt`; the PRD-H1/Work index ordering; a migration, index, grant, new column or dependency; pagination, filters, query parameters or a generic sorting layer; writes, locks or transactions; Publish, Unpublish, Delete, CMS UI, the Work index or export changes.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| AC1 states | Draft (API create); Published, Pending, Unpublished (seeded) | Each `contentState` equals its row's `content_state`; all four values present | — |
| AC2 last saved | Items saved at different times; then an API Save on the oldest Draft | Newest `working_saved_at` first; the re-saved Draft moves to the top (order ≠ id order) | — |
| NULL handling | Two clean Published items among saved ones | Both after every saved item, higher id first, `savedAt: null` | — |
| Ties | Two items with identical `working_saved_at` | Higher id first | — |
| Title source | Pending with W title ≠ live title; clean Published; Unpublished; Draft without title | W's title; live title; W's title; `title` key absent | — |
| Shape | Any list | Strict contract parse; exact keys; each `savedAt` equals Read's; no `ETag`; `no-store` | — |
| Empty | No Projects | 200 `{ "items": [] }` | — |
| Unreadable | One item with an unknown schema version | 500 `internal_error`, body names no content | root handler |
| Production | `GET`/`HEAD /api/projects` | 401, no connection | 5.1 guard |

</frozen-after-approval>

## Code Map

- `apps/api/src/application/projects.ts` -- reuse `UnreadableProjectError`, `toSavedAt`, `PROJECT_BODY_SCHEMA_VERSION`, `contentStateSchema` and `findProject`'s live LEFT JOIN (`id` + `item_id`). Add `listProjects(db)` and a `ProjectListRecord`. Don't touch `toRecord`, Save, Discard or `lockForWrite`.
- `apps/api/src/adapters/http/projects.ts` -- `list` handler; `app.get("/projects", { config: { policy: "owner" } }, …)` (Fastify adds `HEAD`); update the header comment and `ProjectHandlers` docs.
- `apps/api/src/testing/test-app.ts:139-152` -- register `list` as `public`.
- `apps/api/src/route-policies.test.ts:28-32, 138-142, 178` -- `GET`/`HEAD` for both roots; protected count 10 → 12.
- `packages/contracts/src/content-item.ts`, `index.ts`, `content-item.test.ts` -- `projectListItemSchema` (strict; `title` reuses the body's title schema, optional; `savedAt` nullable) and `projectListSchema`, with types and tests. Doc comment names the order and `savedAt`'s meaning.
- `apps/api/src/adapters/http/project-discard.integration.test.ts` -- harness to copy (test-root setup, `seed`, `spyConnect`). `seedProject` (`src/testing/lifecycle-seed.ts`) is reused unchanged.
- No change to `apps/api/migrations/*`, `database.ts` or grants: `portfolio_api` already reads all three tables (Read).

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.7 closure** (Decision 1), on `story/5-4-project-list-with-content-state` from `main` at `a02cdf8`, only on an explicit commit request. Re-check `git fetch`, `gh pr view 29`, `gh run view 44837750811 44838477564`, `git log -1 --format=%P a02cdf8`. 5.7 plan: `status: 'done'` + Completion block in `2e8fa19`'s format: PR #29, head `1396b532e798dde68e62579e9d3c08ef850705f2`, PR run `44837750811` (seven jobs green); merge `a02cdf804b284d9e93dd74c3ebc46613470ec949` 2026-11-20 23:40:09 UTC, parents `b9fb406…`/`1396b53…`, tree identical to head; post-merge run `44838477564` (seven green); independent review by the Owner on GitHub (no review objects); accepted residual risks = Review Triage Log rows 4, 7, 8 and the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249; branch deleted; effort not reported. `docs/contribution-log.md`: `### 2026-11-21: Completion` under Story 5.7. Then delete memory `story-5-7-closure-pending` and its `MEMORY.md` line. The 5.4 planning artifacts (this plan, the ticket and `tickets.toml` amendment, `deferred-work.md`, the contribution-log plan entry) go in a separate `docs(bmad)` commit.
- [x] `packages/contracts/src/content-item.ts`, `index.ts`, `content-item.test.ts` -- list contract.
- [x] `apps/api/src/application/projects.ts` -- `listProjects`: the Design Notes statement; map rows; schema-version check.
- [x] `apps/api/src/adapters/http/projects.ts`, `src/testing/test-app.ts`, `src/route-policies.test.ts` -- route, handler, test-root registration, policy list.
- [x] `apps/api/src/adapters/http/project-list.integration.test.ts` (new) -- every matrix row.
- [x] `README.md` -- Project routes: list paragraph (fields, order, `savedAt: null` meaning, no ETag); test-root paragraph.
- [x] Plan and `docs/contribution-log.md` -- implementation entry and Owner Learning Summary.

**Acceptance Criteria:**
- Given each mutation, applied then reverted — `NULLS LAST` removed (PostgreSQL's `DESC` default puts NULLs first) and the id tie-break flipped to `ASC` — then a matrix test fails each time.
- Given the integration suite on PostgreSQL 18 and 17, then it passes on both.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

- Build started 2026-11-21 on `story/5-4-project-list-with-content-state` at `a02cdf8` (`baseline_revision`), with the planning artifacts uncommitted. No commit was authorized during the build, so the "Commit 1" task (Story 5.7 closure, memory deletion) was skipped then and nothing was committed. Implemented 2026-11-21, uncommitted, ready for review.
- `packages/contracts/src/content-item.ts`: `projectListItemSchema` (strict: `id`, `contentState`, `title: projectBodySchema.shape.title` (the body's optional localized title schema, reused, not copied), `savedAt: savedAtSchema.nullable()`) and `projectListSchema` (strict `{ items }`), with `ProjectListItem` and `ProjectList`; doc comments name the order and `savedAt`'s meaning. Exported by name from `index.ts`. `content-item.test.ts`: 15 new tests (accepts a row, a null `savedAt`, a row without `title`, an empty list; rejects a numeric id, an unknown state, an unknown member, a `body`, an unknown locale, an empty title, a missing or offset `savedAt`, a missing `items`, an extra top-level member, an invalid row).
- `apps/api/src/application/projects.ts`: `listProjects(db)` and `ProjectListRecord` (an alias of the contract's `ProjectListItem`, the exact shape sent). The Design Notes statement in Kysely: `content_item ⋈ project ⟕ published_revision` on the same live-pointer condition as `findProject` (`id` + `item_id`), a `CASE` for the current content's schema version, a raw `sql` fragment for `CASE … END -> 'title'` (only the title leaves the database), `orderBy(working_saved_at, desc().nullsLast())`, `orderBy(id, desc)`. Rows map to `{ id, contentState: contentStateSchema.parse(content_state), title?, savedAt }`: `title` is omitted (not `null`) when the JSON path is SQL NULL; `savedAt` is `toSavedAt(working_saved_at)` or `null`. A NULL schema version (no Working Copy and no live revision, which LC-1 forbids) throws `UnreadableProjectError("no Working Copy or live revision")`, any other unknown version `UnreadableProjectError("unknown schema version")`. `toRecord`, Save, Discard and `lockForWrite` are untouched.
- `apps/api/src/adapters/http/projects.ts`: `list` handler (200, `cache-control: no-store`, no `ETag`, request not read) and `GET /projects` as `owner` (Fastify adds `HEAD`); header comment and `ProjectHandlers` docs updated. `src/testing/test-app.ts` registers it as `public`. `src/route-policies.test.ts`: production lists `GET`/`HEAD /api/projects owner` (the route table orders them before `POST /api/projects`), the test root's public list gains `GET`/`HEAD /__test/api/projects`, protected count 10 → 12.
- New `project-list.integration.test.ts` (10 tests). The list returns every Project in the database, so each test gets its own freshly migrated `pf_test_*` database (`beforeEach`), unlike the per-file database of the older HTTP suites. Matrix rows: empty (`{ "items": [] }`); AC1 (an API Draft and seeded Published, Pending, Unpublished: each `contentState` equals the stored `content_state`, all four present); AC2 (two API Drafts, a seeded Pending and Unpublished listed newest first, then an API Save on the oldest Draft moves it to the top, and the order is not id order); NULL handling (two clean Published items after the three saved ones, higher id first, `savedAt: null`); ties (a migrator UPDATE gives the lower id the higher one's exact `working_saved_at` and raises `edit_version` by 1: higher id first, equal `savedAt`); title source (Pending: W's title ≠ live; clean Published: live title; Unpublished: W's title after an API Save; untitled Draft: no `title` key); shape (strict parse, top-level keys exactly `items`, each item's keys exactly the contract's, `savedAt`, `contentState` and `title` equal to a Read's, `no-store`, no `ETag`); unreadable (migrator UPDATE sets `working_schema_version = 99` with the bump: 500 `internal_error`, body names neither title); production `GET` and `HEAD /api/projects` (401, no pool connection). `seedProject` reused unchanged.
- README: a "List (owner)" bullet in the API section (fields, order, `savedAt: null` meaning, no ETag, no pagination or options, 500 on an unknown schema version); the test-root paragraph names list.
- No migration, grant, index, column, dependency or `database.ts` change.
- Mutation checks (2026-11-21, PostgreSQL 18.6; each applied with `sed` to `application/projects.ts`, `project-list.integration.test.ts` run, the source restored from a copy and the restore checked with `grep`/`git diff --stat`):

  | Mutation | Failing tests |
  |----------|---------------|
  | `NULLS LAST` removed (`ob.desc()`) | 1 (NULL handling) |
  | id tie-break flipped to `ASC` | 2 (NULL handling, ties) |

- Implementer self-check against the plan's quick-review focus (not the `bmad-build` review itself): the response is built field by field (`id`, `contentState`, `title`, `savedAt`; top level `items`), so no governance, other body field, period, publication time, version, slug or revision can leave the API; `contentState` is parsed from the generated column, never computed; `savedAt` is `working_saved_at` or `null`, nothing substituted; no transaction, lock or write.
- Verification on the final tree (2026-11-21):
  - Full gate in CI order on PostgreSQL 18.6, `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres`. All 14 steps passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1109 tests in 26 files), `test:integration` (342 tests in 10 files), `test:build`, `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory; the known dev-only `minimatch` GHSA-g3hv-75wg-m249 review finding), `check:bundle` and `test:e2e` (98 tests, three engines).
  - `pnpm test:integration` on PostgreSQL 17.12: 342 passed in 10 files.
  - Both containers run the digest-pinned README images.
  - **Implemented and locally verified, not `done`.** Remote CI (all seven jobs) runs only on a PR, which needs the Owner's commit and push authorization.
- Build orchestrator, independently on the same code tree (2026-11-21): the full gate in CI order on PostgreSQL 18.6 and `pnpm test:integration` on 17.12 rerun with the same results (1109 unit, 342 integration on each version, 98 e2e); both mutation checks reproduced (1 and 2 failing tests), the source restored byte for byte. The review patch changed only the test count in this plan and `docs/contribution-log.md`; `pnpm format:check` passed after it, and no other gate covers those files.
- `bmad-build` quick review (2026-11-21): one finding, patched (Review Triage Log); no code finding. Story `built`, not `done`.
- Owner build review (2026-11-21): accepted the Build report, the verification and the test-count correction; the dev-only `minimatch` advisory stays acknowledged and non-blocking, with no dependency change. Authorized the Story 5.7 closure commit, the Story 5.4 commits, the push, the PR and CI; merge and `done` need separate approval after an independent GitHub review.
- Commit 1 (Story 5.7 closure) was then committed as `389edff50fd9d342b34c36d70f0469e7217a6e56`, the first commit on the branch, with the evidence re-checked first (`git fetch`, `gh pr view 29`, `gh run view 44837750811` and `44838477564`, `git log -1 --format=%P a02cdf8`); the `story-5-7-closure-pending` memory and its `MEMORY.md` line were deleted.

**Completion (2026-11-21):**
- **PR #30** (`story/5-4-project-list-with-content-state`; commits `389edff` (Story 5.7 closure), `5cf8c4b`, `1fb943a`, `d9bd18e`, `d615d86`): PR run `44926106099` on head `d615d868ed684653b9a358fed1b939994bbf59cc` passed all seven jobs (Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle).
- **Independent review of PR #30:** the Owner reviewed head `d615d86` directly on GitHub and approved it with no blocking findings. GitHub holds no review objects or comments for PR #30, so this plan is the record. The local build review is in the Review Triage Log below.
- **Accepted residual risks:** the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249. Nothing was deferred from review; the `deferred-work.md` entries for this story are handoffs (Owner Decisions 2 and 3), not residual risks.
- **Merge:** approved by the Owner and merged on 2026-11-21 at 17:11:58 UTC as merge commit `2403d6cca34302a9a062df9e58f9aefff90a3a46` (parents `a02cdf804b284d9e93dd74c3ebc46613470ec949`, `d615d868ed684653b9a358fed1b939994bbf59cc`; `feat(api): merge project list with content state (#30)`). The merge tree is identical to head `d615d86`.
- **`main`:** the `push` run `44928728138` on `2403d6c` passed all seven jobs.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-22** before the Story 5.8 commits, with `git fetch`, `gh pr view 30`, `gh run view 44926106099` and `gh run view 44928728138`, and `git log -1 --format=%P 2403d6c`.
- **Owner:** authorized marking Story 5.4 `done` on this evidence (Story 5.8 Owner Decision 1, 2026-11-21). The closure is its own commit in the Story 5.8 PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

## Review Triage Log

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Implementation Notes, Owner Learning Summary §5 and the contribution-log entry said 14 new contract tests | low | patch (fixed) | `content-item.test.ts` adds 3 accept tests and 8 `it.each` reject rows for `projectListItemSchema`, 1 accept test and 3 reject rows for `projectListSchema`: 15. Corrected to 15 in all three places. |

## Design Notes

```sql
SELECT ci.id, ci.content_state, ci.working_saved_at,
       CASE WHEN ci.working_body IS NOT NULL THEN ci.working_schema_version ELSE pr.schema_version END AS schema_version,
       CASE WHEN ci.working_body IS NOT NULL THEN ci.working_body ELSE pr.body END -> 'title' AS title
  FROM content_item ci
  JOIN project p ON p.item_id = ci.id
  LEFT JOIN published_revision pr ON pr.id = ci.live_revision_id AND pr.item_id = ci.id
 ORDER BY ci.working_saved_at DESC NULLS LAST, ci.id DESC;
```

- `working_saved_at` is NULL only without a Working Copy (`content_item_working_copy_whole`), which LC-1 allows only on a live item: a clean Published Project. Drafts, Pending and Unpublished items always have one.
- Only `title` leaves the database; the full bodies are never fetched. One statement is one snapshot: no transaction or lock. No index: an Owner-only list of tens of rows.
- Ordering uses PostgreSQL's microseconds, while `savedAt` is sent with milliseconds, so two items can show the same `savedAt` in a fixed order; `id DESC` settles exact ties.
- `id DESC` = newest created first (identity order); no `created_at` exists or is added.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner Learning Summary). Not Owner-approved or Owner-written.*

**1. What was implemented.** A read-only list route, `GET /api/projects` (Fastify adds `HEAD`), that returns every Project as `{ items: [{ id, contentState, title, savedAt }] }`. The contract lives in `packages/contracts` (`projectListSchema`, `projectListItemSchema`), the query in `apps/api/src/application/projects.ts` (`listProjects`), the handler and route registration in `apps/api/src/adapters/http/projects.ts`. Like every Project route, production registers it as `owner`, so it answers 401 until authentication exists; the test root serves the same handler as `public` for the integration tests.

**2. How it works.** One SQL statement does all the work:

```sql
SELECT ci.id, ci.content_state, ci.working_saved_at,
       CASE WHEN ci.working_body IS NOT NULL THEN ci.working_schema_version ELSE pr.schema_version END AS schema_version,
       CASE WHEN ci.working_body IS NOT NULL THEN ci.working_body ELSE pr.body END -> 'title' AS title
  FROM content_item ci
  JOIN project p ON p.item_id = ci.id
  LEFT JOIN published_revision pr ON pr.id = ci.live_revision_id AND pr.item_id = ci.id
 ORDER BY ci.working_saved_at DESC NULLS LAST, ci.id DESC;
```

- `JOIN project` keeps only Project items (later content types share `content_item`).
- `LEFT JOIN published_revision` brings in the live revision when there is one; for a Draft or an Unpublished item its columns are NULL.
- The `CASE` picks the "current editorial content" exactly as Read does: the Working Copy if present, else the live revision. `-> 'title'` is a PostgreSQL JSONB operator that extracts one key, so only the title travels over the wire, not whole bodies. If the body has no title, the result is SQL NULL, and the API omits the key rather than sending `null`.
- `content_state` is a generated column: PostgreSQL computes it from the lifecycle facts on every write, and the API passes it through. TypeScript never decides an item's state.

In TypeScript the rows are mapped to the contract shape one field at a time. That is the safety property for "no extra fields leak": nothing is spread from the row.

**Ordering, with an example.** Suppose: Draft A saved at 10:00, Draft B at 10:05, Pending C at 10:10, and two clean Published items P1 (id 4) and P2 (id 6) with no Working Copy. The list is C, B, A, P2, P1. Re-save A at 10:15 and it jumps to the top: A, C, B, P2, P1.
- `DESC` alone would put P1 and P2 *first*: in PostgreSQL, NULL sorts as larger than any value, so `DESC` defaults to `NULLS FIRST`. That is why `NULLS LAST` is explicit, and the mutation test proves it matters.
- `id DESC` is the tie-break: identity ids grow with creation, so "higher id" means "created later". It decides the order of the NULL group and of exact timestamp ties.
- PostgreSQL stores microseconds, while the API sends milliseconds (`Date` in JavaScript cannot hold more). Two items saved 300 µs apart show the same `savedAt` but still sort deterministically.

**3. Why this approach.** One statement means one consistent snapshot without a transaction or lock: a Save running concurrently is either fully visible or not at all. No index was added: this is an Owner-only list of tens of rows, where an index would buy nothing measurable. No pagination, filters or sort options were added because nothing needs them yet (the Owner's decision). The response is an object (`{ items }`) rather than a bare array, so a later cursor can sit beside `items`; because the contract is strict, that change updates the schema and its clients together. The list carries no ETag because an ETag protects one item's writes: the editor reads the item it opens and gets that item's ETag there.

**4. Important details.**
- `savedAt: null` means exactly "no Working Copy" (a clean Published item). It is never replaced by `first_published_at` or any other time, so the CMS must render it as such (for example "Published, no pending changes") rather than as an unknown date.
- One unreadable item (a stored schema version this code does not know) makes the whole list a 500, the same rule as Read. That is fail-closed: better a visible error than a list that silently drops an item. The error body names no content.
- The CMS list order is not the public Work index order (PRD-H1). That one is handed off in `deferred-work.md` to the story that owns the Work index.
- The integration tests create a fresh database per test, because the list returns everything in the database and tests would otherwise see each other's items.

**5. Verification.** 10 new real-PostgreSQL tests cover every matrix row, and 15 new contract tests cover the schema. Two mutation checks (removing `NULLS LAST`; flipping the id tie-break to `ASC`) each made matching tests fail. The full gate passed on PostgreSQL 18.6, and the integration suite passed on 17.12. The `bmad-build` quick review found one documentation error (this test count) and no code defect. Still unverified: remote CI on a PR.

## Verification

**Commands:**
- `docker info`; PostgreSQL 18 and 17 containers from README "Integration tests".
- While iterating: `TEST_DATABASE_ADMIN_URL=… pnpm exec vitest run --config vitest.integration.config.mts apps/api/src/adapters/http/project-list.integration.test.ts` on 18.
- Full gate in CI order (CLAUDE.md "Local verification") on 18, including `test:e2e` (contracts change) -- expected: all pass; `pnpm test:integration` also on 17.

**Manual checks:**
- The two mutation checks, recorded.
- `bmad-build` quick review (low risk: no independent pass under DoD item 5): no field outside the Boundaries leaves the API; `content_state` is never recomputed; `savedAt` is never substituted.
