---
title: 'Project list with Content State'
type: 'feature'
ticket: '4'
created: '2026-11-21'
status: 'ready-for-dev'
baseline_revision: 'a02cdf804b284d9e93dd74c3ebc46613470ec949'
route: 'full'
route_source: 'pinned'
risk: 'low'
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
- [ ] **Commit 1 (`docs(bmad)`), Story 5.7 closure** (Decision 1), on `story/5-4-project-list-with-content-state` from `main` at `a02cdf8`, only on an explicit commit request. Re-check `git fetch`, `gh pr view 29`, `gh run view 44837750811 44838477564`, `git log -1 --format=%P a02cdf8`. 5.7 plan: `status: 'done'` + Completion block in `2e8fa19`'s format: PR #29, head `1396b532e798dde68e62579e9d3c08ef850705f2`, PR run `44837750811` (seven jobs green); merge `a02cdf804b284d9e93dd74c3ebc46613470ec949` 2026-11-20 23:40:09 UTC, parents `b9fb406…`/`1396b53…`, tree identical to head; post-merge run `44838477564` (seven green); independent review by the Owner on GitHub (no review objects); accepted residual risks = Review Triage Log rows 4, 7, 8 and the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249; branch deleted; effort not reported. `docs/contribution-log.md`: `### 2026-11-21: Completion` under Story 5.7. Then delete memory `story-5-7-closure-pending` and its `MEMORY.md` line. The 5.4 planning artifacts (this plan, the ticket and `tickets.toml` amendment, `deferred-work.md`, the contribution-log plan entry) go in a separate `docs(bmad)` commit.
- [ ] `packages/contracts/src/content-item.ts`, `index.ts`, `content-item.test.ts` -- list contract.
- [ ] `apps/api/src/application/projects.ts` -- `listProjects`: the Design Notes statement; map rows; schema-version check.
- [ ] `apps/api/src/adapters/http/projects.ts`, `src/testing/test-app.ts`, `src/route-policies.test.ts` -- route, handler, test-root registration, policy list.
- [ ] `apps/api/src/adapters/http/project-list.integration.test.ts` (new) -- every matrix row.
- [ ] `README.md` -- Project routes: list paragraph (fields, order, `savedAt: null` meaning, no ETag); test-root paragraph.
- [ ] Plan and `docs/contribution-log.md` -- implementation entry and Owner Learning Summary.

**Acceptance Criteria:**
- Given each mutation, applied then reverted — `NULLS LAST` removed (PostgreSQL's `DESC` default puts NULLs first) and the id tie-break flipped to `ASC` — then a matrix test fails each time.
- Given the integration suite on PostgreSQL 18 and 17, then it passes on both.
- Given the PR, when CI runs, then all seven jobs pass (remote check).

## Implementation Notes

## Plan Change Log

## Review Triage Log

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

## Verification

**Commands:**
- `docker info`; PostgreSQL 18 and 17 containers from README "Integration tests".
- While iterating: `TEST_DATABASE_ADMIN_URL=… pnpm exec vitest run --config vitest.integration.config.mts apps/api/src/adapters/http/project-list.integration.test.ts` on 18.
- Full gate in CI order (CLAUDE.md "Local verification") on 18, including `test:e2e` (contracts change) -- expected: all pass; `pnpm test:integration` also on 17.

**Manual checks:**
- The two mutation checks, recorded.
- `bmad-build` quick review (low risk: no independent pass under DoD item 5): no field outside the Boundaries leaves the API; `content_state` is never recomputed; `savedAt` is never substituted.
