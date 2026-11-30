---
title: 'Story 9.5: Publish transaction (revision, slug, NDA/Commercial block, versions)'
type: 'feature'
ticket: '5'
created: '2026-11-29'
status: 'done'
baseline_revision: '362dfced478fe2bcbe1f424593f5ff26ed33b0d4'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'independent-high-risk']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-publish-transaction-revision-slug-nda-commercial-block-and-v.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Projects can be created, saved and discarded, but nothing makes saved content live. Without Publish, the export (9.6), the site build and Unpublish/Delete (12.x) have no revisions, slugs or desired `content_version` to work from.

**Approach:** `POST …/projects/:id/publish` runs one READ COMMITTED transaction, following Discard's pattern. It locks the item, checks the ETag, Content State, the publish tier and the MVP NDA/Commercial block, reserves the slug through the slug registry's primary key, writes the immutable revision, raises `site_state.content_version` (the last lock taken), moves the live pointer and clears the Working Copy. An additive migration `0006` adds the columns, guards and least-privilege grants. The ticket's 15 criteria are the acceptance criteria.

## Boundaries & Constraints

**Always:**
- Owner decisions of 2026-11-29 (ticket Notes):
  - D1: `site_build` belongs to 9.9 and `auto_rebuild_enabled` to 9.18.
  - D2: no Working Copy → 409 `conflict`.
  - D3: new ProblemCode `nda_publish_blocked` (409).
  - D4: the slug rule in criterion 7.
  - D5: the database refuses any decrease of `content_version`; the exact +1 per Publish is an application rule proven by integration tests; AD-21's post-restore advance and `db_epoch` rotation must stay possible.
  - D6: no `content_reference` writes; a working-slot reference fails closed with 500.
  - D7: sensitive = own flag OR Commercial, on the Working Copy or the current live revision; absent or `false` on a Personal Project publishes.
  - D8: the response is the existing `ProjectItem`.
- One transaction. Every rejection or error rolls back everything.
- Lock order: item row `FOR UPDATE` → slug registry insert → `site_state` row, taken last, by its UPDATE.
- The checks read the Working Copy in the transaction, under the item's row lock, never from the request.
- Database clock for every instant.
- Least privilege: column-level grants only.
- Every new function revokes `EXECUTE` from `PUBLIC`.
- Real-PostgreSQL integration tests on 18, and on 17 in the conditional job.
- Independent second review (high risk).
- Plan decisions, Owner 2026-11-29:
  - **P1:** one cohesive plan; no split.
  - **P2:** no staging or commit until Build, Review and the Owner's implementation approval. The Git workflow then creates, in order, the closure commit, the refinement commit and the 9.5 commit. The 9.5 contribution-log entry is written after the first two exist.
  - **P3:** no foreign key from the revision's slug to the registry; at most 1,000 suffix attempts; `effectiveSensitivity(governance)` rather than AD-9's item-id signature (parent walk with epic 14).
- Clarifications, Owner 2026-11-29:
  - **C1:** `content_version` rises in one atomic SQL statement (`UPDATE … SET content_version = content_version + 1 RETURNING content_version`), and that returned value becomes `live_content_version`. There is no read-modify-write in application code.
  - **C2:** slug ownership rests on the existing guarantees: the registry's primary key, no `UPDATE` grant on it, and the item row lock that serializes Publishes of one item. A later Publish reuses the item's existing row. No constraint is added unless the investigation finds a gap.
  - **C3:** the `first_published_at` guard refuses both changing an established value and resetting it to NULL.
  - **C4:** rollback verification covers the revision rows, the slug registry, `site_state.content_version`, the live pointer, the Working Copy, `edit_version` and `live_content_version`.
  - **C5:** concurrent successful Publishes of different items get distinct, gap-free global content versions, each matching its item's `live_content_version`.
  - **C6:** the lock order prevents the wait cycles identified here. It is not a claim that no deadlock can occur anywhere: PostgreSQL still detects any other cycle, which answers 503 `lock_timeout`.
  - **C7:** race tests synchronize on observable lock-wait state, with bounded waits that fail with a clear message; a fixed sleep is never the only synchronization.

**Never:**
- Publish never sets `discarded_at`.
- Never write `content_reference`, `site_build`, `auto_rebuild_enabled`, dispatch, export or CMS code.
- Never change the shapes of Save, Discard, Read or List, the `ProjectItem` contract, the `edit_version` trigger or revision immutability.
- Never edit migrations 0001–0005, or existing `deferred-work.md` entries.
- Never decide a slug by check-then-insert without the primary key.
- Never edit `docs/contribution-log.md`, `epic-publish-project.md` or `tickets/tickets.toml` while their uncommitted docs diffs are pending.
- Never stage, commit or push during this build (P2).
- Never add a transaction abstraction, infrastructure, or schema beyond the migration task.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| First Publish | Draft, ready, Personal, current ETag | 200 Published; revision 1; slug reserved; `first_published_at` set; `content_version` +1 | — |
| Republish | Pending Changes, title changed | 200; revision n+1; slug unchanged; earlier revisions byte-identical | — |
| Nothing to publish | clean Published | 409 `conflict` | rollback |
| Not ready | missing English Tier-1 field | 422 field errors | rollback |
| NDA | Working Copy or live revision Commercial or `ndaSensitive: true` | 409 `nda_publish_blocked`, no content | rollback |
| Stale | old ETag after another Publish / Save / Discard / restore | 412 `published` / `saved_elsewhere` / `discarded` / `restored` + current ETag | rollback |
| Slug collision | title slug taken (live, unpublished or tombstone) | smallest free `-2`, `-3`, … | lost race → next candidate in the same transaction |
| Failure after first write | forced at the live-pointer UPDATE | 500 | rollback |

</frozen-after-approval>

## Code Map

- `apps/api/migrations/0004_published_revision_storage.sql`, `0005_project_discard.sql` -- header style, `LOCK TABLE` up front, grants; not edited.
- `apps/api/src/application/projects.ts` -- reuse:
  - `lockForWrite` (lock plus epoch/version compare, `WRITE_LOCK_TIMEOUT`);
  - the `RejectedWrite` rollback pattern;
  - `findProject(trx, id)` for the response;
  - `WorkingReferencesError`;
  - `toSavedAt`.
  
  `latestChange` falls back to `saved_elsewhere` today: change only that fallback (no Working Copy, NULL marker) to `published`. `StaleReason` gains `published`.
- `apps/api/src/adapters/http/projects.ts` -- copy the `discard` handler shape (id → 428 before any connection, then an outcome switch); `sendItem`, `sendStaleWriteProblem`, `sendValidationProblem`, `sendProblem`.
- `apps/api/src/testing/test-app.ts:146-157` -- `publicProjectRoutes` lists each handler; add `publish`.
- `apps/api/src/domain/publish-readiness.ts` -- call `checkProjectPublishReadiness(workingCopy)` without the `schema` argument.
- `packages/contracts/src/routes.ts` -- `SLUG_PATTERN`, `SLUG_MAX_LENGTH = 100`; add `slugify` beside them.
- `packages/contracts/src/project.ts` -- `projectAvailableLocales`, `PROJECT_BODY_SCHEMA_VERSION`, governance types.
- `packages/contracts/src/problem.ts` -- `PROBLEM_CODE_VALUES`/`PROBLEM_CODES` are expand-only. `apps/api/src/adapters/http/problem.ts` `GENERIC_CODES` stays without the new code, so 409 still maps to `conflict`.
- `apps/api/src/testing/lifecycle-seed.ts` -- seeds live revisions and pointers as the migrator; it must fill the new columns.
- Test patterns:
  - `project-discard.integration.test.ts`: the live-state snapshot, `lockWaiters`, the superuser lock holder and the production-wiring 401;
  - `project-save.integration.test.ts:625`: test-only triggers;
  - `lifecycle-schema.integration.test.ts`, `content-schema.integration.test.ts`: the grant and guard matrices;
  - `test-harness.ts` `migrationsWith`.
- Assertions that flip to `published`: `project-pending-changes.integration.test.ts` around lines 588, 695 and 748 (a seeded Published item, a simulated republish, a simulated first Publish). Each discard and save test whose latest change is a Publish follows the same rule (5.7 Decision 2).
- `README.md` lines 134-136 (Project routes, Discard) and line 197 (migration paragraphs).

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/migrations/0006_project_publish.sql` -- First statement: `LOCK TABLE content_item, published_revision, slug_registry, site_state IN ACCESS EXCLUSIVE MODE`, with `content_item` first, the order every existing statement uses. Then:
  - `site_state.content_version bigint NOT NULL DEFAULT 0 CHECK (>= 0)`, with a trigger that refuses a decrease;
  - `content_item.live_content_version bigint CHECK (>= 1)` and a CHECK that a live pointer requires it;
  - a write-once trigger on `first_published_at`: once it is set, any `NEW IS DISTINCT FROM OLD` is refused, which covers both a change and a reset to NULL (C3); its name sorts after `content_item_edit_version_step`, and it never writes `edit_version`;
  - `published_revision.available_locales text[] NOT NULL` (a non-empty subset of `en`, `uk`), `nda_effective_sensitive boolean NOT NULL` and `slug text NOT NULL`, with the pattern and length CHECK;
  - the slug pattern and length CHECK on `slug_registry`;
  - grants: `INSERT` on the revision columns except `id` and `published_at`; `INSERT (type, slug, item_id)` on `slug_registry`; `UPDATE (live_revision_id, first_published_at, live_content_version)` on `content_item`; `UPDATE (content_version)` on `site_state`;
  - `REVOKE EXECUTE … FROM PUBLIC` on the new functions.
  
  -- criteria 13 and 14.
- [x] `apps/api/src/adapters/db/database.ts` -- regenerate with `pnpm --filter @portfolio/api db:types`; never hand-edit it.
- [x] `packages/contracts/src/routes.ts` (+ `index.ts`, `routes.test.ts`) -- the pure `slugify(title)` (base) and `slugCandidate(base, n)`, exactly per criterion 7. Unit tests: folds, separators, the `project` fallback, truncation at a hyphen and a hard cut, suffix truncation, every output matching `slugSchema`.
- [x] `packages/contracts/src/problem.ts` (+ test) -- `nda_publish_blocked` with status 409 and a one-line description (AD-9).
- [x] `apps/api/src/domain/nda.ts` (+ unit test) -- the framework-free `effectiveSensitivity(governance)`: own flag OR Commercial. It is the only place the rule lives (D7, AD-9).
- [x] `apps/api/src/application/projects.ts` -- `publishProject(db, id, expected)`, sequence below; the `published` reason in `latestChange`; outcomes `published | not_found | stale | conflict | invalid(issues) | nda_blocked`.
- [x] `apps/api/src/adapters/http/projects.ts`, `src/testing/test-app.ts` -- the `publish` handler (no body read) and `POST /projects/:id/publish` as `owner`, and `public` in the test root.
- [x] `apps/api/src/testing/lifecycle-seed.ts` -- live seeds fill the snapshot columns and raise `content_version` to set `live_content_version`, like a real Publish.
- [x] Existing tests -- flip the `published`-reason assertions; update the grant and guard matrix rows that tighten (clearing `first_published_at`, a slug outside the pattern, new API grants). No other expectation changes.
- [x] `apps/api/src/adapters/http/project-publish.integration.test.ts` -- one test per criterion 1–12 and 15. Each rejection is checked against the full live-state snapshot, and the rollback test against the C4 list. Also:
  - the C5 test: N Publishes of different items queued on the held `site_state` lock, then released; the versions are distinct and are start + 1 … start + N;
  - the C2 test: a second Publish reuses the slug row unchanged, and two queued Publishes of one item insert one row;
  - the deterministic races (below);
  - the ticket's check beyond: random Save, Discard and Publish interleavings in two tabs.
- [x] `apps/api/src/adapters/db/publish-schema.integration.test.ts` -- criteria 13 and 14:
  - per-role write matrix;
  - guards (a `content_version` decrease is refused; a jump of more than 1 and a `db_epoch`-only UPDATE as the migrator pass; changing an established `first_published_at` and resetting it to NULL are both refused);
  - migrating 0001–0005, then a Save queued on a held row lock while 0006 runs (the Save completes and nothing deadlocks);
  - 0006 on a database already holding a revision fails and changes nothing.
- [x] `README.md` -- the Publish route bullet, the 0006 paragraph and the `published` 412 reason.
- [x] Plan `## Implementation Notes` -- record the handoffs settled. New `deferred-work.md` entries are appended at its end only.

**Acceptance Criteria:**
- The ticket's criteria 1–15 hold. Each one is proven by the tests named above, on PostgreSQL 18 and 17.

## Implementation Notes

- Built 2026-11-29 on `story/9-5-publish-transaction` from `baseline_revision` `362dfce`, with the planning artifacts and the pending docs diffs (`docs/contribution-log.md`, `epic-publish-project.md`, `tickets/tickets.toml`, the Epic 6 closure files) left untouched. Nothing is staged or committed (P2).
- `apps/api/migrations/0006_project_publish.sql`, in order: `LOCK TABLE content_item, published_revision, slug_registry, site_state IN ACCESS EXCLUSIVE MODE`; a `DO` block that refuses (`55000`) a database holding any published revision; `site_state.content_version` with `site_state_content_version_monotonic`; `content_item.live_content_version` with `content_item_live_content_version_check` (`>= 1`) and `content_item_live_content_version_when_live`; `content_item_first_published_at_write_once`; the three revision snapshot columns (`published_revision_available_locales_check` enumerates `{en}`, `{uk}`, `{en,uk}`, so order and duplicates are fixed too; `published_revision_slug_format`); `slug_registry_slug_format`; the four column grants. The slug regex runs with `COLLATE "C"`. Both guard functions raise `check_violation` with `CONSTRAINT = <trigger name>`, so refusals carry a name, and both triggers are `ENABLE ALWAYS` (also under `session_replication_role = replica`).
- `packages/contracts`: `slugify` and `slugCandidate` in `routes.ts` (exported from `index.ts`) and `nda_publish_blocked` (409) in `problem.ts`. Two interpretations of criterion 7, recorded for the Owner:
  - The fold list names lowercase letters; their uppercase forms (`ẞ Æ Œ Ø Ł Đ Ð Þ`) fold the same way, so "Ørsted" is `orsted`, not `rsted`. Applying the folds to the lowercase letters only would turn every uppercase one into a separator.
  - "Cut at the last hyphen within the limit" keeps a whole word that ends exactly at the limit (the hyphen at index 100 counts, leaving 100 characters).
- `apps/api/src/domain/nda.ts`: `effectiveSensitivity(governance)`, own flag OR Commercial. Fail-closed on stored values the save tier refuses: only an absent or `false` flag clears it (D7's wording), so a non-boolean flag written outside the API counts as set.
- `apps/api/src/application/projects.ts`: `publishProject` follows Design Notes steps 1–10. The revision is an `INSERT … SELECT` from the locked item row, so `body` and `governance` are the persisted Working Copy byte for byte; `revision_no` is a scalar subquery; `available_locales`, `nda_effective_sensitive` and `slug` are bound parameters with explicit casts. `PublishOutcome` adds `invalid` and `nda_blocked`; `RejectedOutcome` is derived from it, and Save and Discard now narrow the outcomes they can return. `latestChange` answers `published` for no Working Copy and no marker. `WorkingReferencesError` takes the operation name (its message only).
- HTTP: the `publish` handler (Discard's shape plus `invalid` → `sendValidationProblem`, `nda_blocked` → `sendProblem(reply, "nda_publish_blocked")`) as `owner` in production and `public` in the test root. `GENERIC_CODES` is unchanged.
- `lifecycle-seed.ts`: every seeded live item now registers a slug (`seeded-<id>` unless given), records it with `available_locales` (the availability function's result, `{en}` when a seeded body has no complete Locale) and `nda_effective_sensitive` on revision 1, and raises `content_version` in the pointer step. The number of `content_item` UPDATEs is unchanged, so every seeded `edit_version` is as before.
- Existing tests changed, and why:
  - `project-pending-changes`: three revision `INSERT`s gain the snapshot columns; the two simulated Publishes share a `publishAsAdmin` helper that also raises `content_version` and sets `live_content_version`; four assertions flip from `saved_elsewhere` to `published` (the newest-revision test, the seeded Published row of the `STATES` test, the 412 rollback test, both pointer-moved tests). No Discard or Save test elsewhere had a Publish as the latest change.
  - `content-schema`: the UPDATE privilege list gains the three Publish columns; the refused list drops the two UPDATEs that are now granted and adds an `INSERT` of `live_content_version`; the trigger-metadata test lists both `content_item` triggers by name.
  - `lifecycle-schema`: revision `INSERT`s gain the snapshot columns; "clearing `first_published_at` on a live item" now answers `content_item_first_published_at_write_once` (it fires before the LC-2 CHECK); the item-with-a-live-pointer insert sets `live_content_version` so the foreign key still answers; the 0004 privilege test expects the new column INSERT grants; 12 check-beyond rows change: API `42501` → the constraint or `ok` where a grant now exists, and the three `first_published_at` rows refused for every role. The test "is refused for portfolio_api by grants" became "stays within portfolio_api's Publish grants": the seed now succeeds as the API role (deferred-work.md, Story 9.5).
  - `route-policies`: the two route lists gain Publish and the protected-route count is 13.
- New tests: `project-publish.integration.test.ts` (53) covers criteria 1–12 and 15, C2, C4, C5 and the check beyond (4 seeds × 40 steps); `publish-schema.integration.test.ts` (44) covers criteria 13 and 14; `nda.test.ts` and the `slugify`/`slugCandidate` unit tests (including 2,000 random titles × 8 candidates against `slugSchema`).
  - The rollback-of-a-reservation race uses a test-only trigger that fails Publish A at its pointer UPDATE rather than A's lock timeout, whose margin over B's own timeout would be a few milliseconds.
  - The 503 tests (row lock, `site_state`) wait the full 2 s `lock_timeout`, as the Save and Discard tests do.
- Handoffs settled (recorded at the end of `deferred-work.md`, Story 9.5, existing entries untouched): Story 5.5 (Publish grants, snapshot columns, slug format), Story 5.7 (`published` 412, Publish never sets `discarded_at`, the Discard → Save → Publish test), Story 5.8 (readiness called under the row lock, without `schema`), Story 5.9 / 5.6 (the lock order of the migration that changes `published_revision`: proven by the Save-during-0006 test on 18 and 17). Two new entries: the writes only the application now prevents, and the handoffs to 9.6, 9.12, 12.1 and AD-21.
- Mutation checks (2026-11-29, PostgreSQL 18.6; each applied by a script to a scratch copy, the named files run, the source restored and compared byte for byte with `cmp`):

  | Mutation | Failing tests |
  |----------|---------------|
  | `site_state_content_version_monotonic` trigger dropped | 2 (`content_version` guard, trigger metadata) |
  | `content_item_first_published_at_write_once` trigger dropped | 6 (write-once guard, trigger metadata, 3 check-beyond rows, the LC-2 clearing test) |
  | `content_item_live_content_version_when_live` dropped | 1 (live item guard) |
  | both slug format CHECKs dropped | 8 (every refused-slug row) |
  | `available_locales` CHECK dropped | 7 (every refused value) |
  | the existing-revision `DO` guard dropped | 1 (the migration test; it still fails, with `23502` instead of `55000`) |
  | slug reservation by check-then-insert instead of `ON CONFLICT DO NOTHING` | 2 (the two-Publish race and the burst test, both with a 500) |

- Review fixes (2026-11-29, coordinator review):
  - `effectiveSensitivity` also fails closed on the Evidence Label: any present label other than `personal` counts as Commercial, and an absent one does not. New unit rows, and an integration test in which a live revision stored with `{"evidenceLabel":"Commercial"}` blocks a Personal Working Copy.
  - The burst test now queues its six Publishes on a held `site_state` lock (`lockWaiters(6)`). Both slug-race tests assert that B waits on a `transactionid` lock held by another API session (`slugWaiters`). The four check-order tests compare full snapshots.
  - The 0006 lock-order test adds a stale Discard queued beside the Save. A Pending Discard cannot exist before 0006, because 0006 refuses a database holding any revision. The stale Discard reads `published_revision` after its row lock (`latestChange`).
  - Mutation-checked: with `published_revision` locked before `content_item`, that test fails with `40P01`; with the label rule reverted, the new NDA test fails. Both sources were restored byte for byte.
- Verification on the final tree (2026-11-29; Docker containers from the README's digest-pinned images):
  - `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle`: all passed (`test` 1,248; `test:build` 7; the audit reports its existing review finding only).
  - `pnpm test:e2e`: 275 passed.
  - `pnpm test:integration` on PostgreSQL 18.6 (`127.0.0.1:54318`) and 17.12 (`127.0.0.1:54317`): 438 passed in 12 files on each.
  - `pnpm --filter @portfolio/api db:types` on 18 and 17: `database.ts` byte-identical after both (md5 compared).
  - **Implemented and locally verified, not reviewed and not `done`.** The independent high-risk review (DoD item 5), remote CI and the Owner's authorization are still to come.

## Design Notes

**Transaction sequence:**
1. `SET LOCAL lock_timeout`; `lockForWrite` → 404 or 412.
2. Read, under the lock, the Working Copy and the live revision's governance. No Working Copy → 409 `conflict`. Unknown schema version → 500.
3. `checkProjectPublishReadiness` → 422.
4. `effectiveSensitivity` on the Working Copy, and on the live governance when present → 409 `nda_publish_blocked`.
5. Working-slot reference present → `WorkingReferencesError` (500).
6. Slug: the item's existing registry row, or reservation.
7. `INSERT published_revision`, with `revision_no` = max + 1 (serialized by the row lock; `UNIQUE (item_id, revision_no)` is the backstop).
8. `UPDATE site_state SET content_version = content_version + 1 RETURNING content_version` (the last lock). One statement, so concurrent Publishes serialize on the row, and READ COMMITTED re-evaluates on the committed row; no increment is lost (C1).
9. `UPDATE content_item`: live pointer, `live_content_version` = step 8's returned value, `first_published_at = COALESCE(first_published_at, statement_timestamp())`, the Working Copy cleared, `edit_version + 1`.
10. `findProject(trx, id)`.

**Slug reservation:** try `slugCandidate(base, n)` for n = 1, 2, … with `INSERT … ON CONFLICT (type, slug) DO NOTHING RETURNING slug`, stopping at the first returned row. A cap of 1,000 attempts throws, which gives a 500 and a rollback.
- Under READ COMMITTED, a conflict with another transaction's uncommitted reservation waits for it. If that transaction commits, there's no row, so the Publish tries the next candidate; if it rolls back, the insert succeeds.
- **Wait cycles prevented (C6):** a transaction waiting on a slug has not reserved one yet, and `site_state` is locked only after the slug step, so Publishes cannot form a cycle among themselves, or with Save and Discard (one item row each, no `site_state` lock). This is not a system-wide guarantee: any other cycle, for example with an outside session, is detected by PostgreSQL and answers 503 `lock_timeout`, as on every route. The `ON CONFLICT` path needs only `INSERT`.
- **Slug ownership (C2):**
  - The primary key gives each `(type, slug)` at most one owner.
  - `portfolio_api` cannot `UPDATE` or `DELETE` registry rows, and only an item's deletion sets its owner to NULL, so ownership never moves.
  - The existing-row read and the insert run under the item row lock, so two Publishes of one item cannot both insert.
  - No new constraint is needed. An item holding more than one row (possible only through out-of-band data before Launch) fails closed with 500.

**Race tests, deterministic:**
- *Same title:* a superuser holds the `site_state` row lock. Publish A reserves `x` and waits. Publish B waits on A's reservation (`lockWaiters(2)`). Releasing the lock gives A `x` and B `x-2`.
- *Same item:* the Discard pattern: the row lock is held, and Publish, Save, Discard and Publish are queued with one ETag.
- *Rollback:* a test-only trigger raises on the live-pointer UPDATE, after the revision, slug and `content_version` writes, and the C4 list is compared before and after.
- *Synchronization (C7):* the existing `lockWaiters(n)` (copied from `project-discard.integration.test.ts`) polls `pg_stat_activity` every 10 ms until n `portfolio_api` sessions are in a `Lock` wait, and throws after 5 s with the count it saw. A slug wait shows as a `Lock` wait on the other transaction, so the same helper covers it. Lock holders are released only after it passes; no fixed sleep stands in for it.

**Not chosen:**
- A foreign key from `published_revision.slug` to the registry: it would need a type column or a new unique key, and the tests already prove equality.
- A `SECURITY DEFINER` function for Publish: it's speculative, and the grants are enough.

**Future compatibility:**
- Unpublish keeps `first_published_at` and may clear the live pointer (the CHECK is one-directional).
- Delete removes rows, never updates them.
- A restore inserts rows, so the BEFORE UPDATE guards don't fire. 11.6 can raise `content_version` by any amount and rotate `db_epoch`.
- The export reads `available_locales`, `slug` and `content_version`.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner Learning Summary). It is not Owner-authored and never blocks `done`. It is written for an experienced frontend engineer learning backend development, so each mechanism is tied to a frontend idea you already know where one exists.*

### 1. What was implemented

`POST /api/projects/:id/publish` turns a Project's saved Working Copy into a new, immutable published revision. Production answers it 401 until authentication exists (epic 7). The work sits in five places, each with one responsibility:

| Module | Responsibility |
|---|---|
| `apps/api/migrations/0006_project_publish.sql` | the schema: new columns, CHECK constraints, two guard triggers, column-level grants |
| `apps/api/src/application/projects.ts` (`publishProject`) | the transaction: every read, check and write, in a fixed order |
| `apps/api/src/domain/nda.ts` (`effectiveSensitivity`) | the one NDA rule, framework-free |
| `packages/contracts/src/routes.ts` (`slugify`, `slugCandidate`) | the one slug rule, shared with future consumers |
| `apps/api/src/adapters/http/projects.ts` (`publish`) | HTTP: 404 and 428 before any connection, then a switch from outcome to status code |

### 2. How it works, mechanism by mechanism

**a. Transaction atomicity and rollback.** Publish makes up to four writes: a slug registry row, a revision row, the `site_state` counter and the item row. Either all of them happen or none does. `db.transaction().execute(async (trx) => …)` (Kysely) sends `BEGIN`, runs the callback, and sends `COMMIT` if it returns or `ROLLBACK` if it throws. Every rejection therefore *throws* a private `RejectedWrite` carrying the outcome (412, 409, 422 or the NDA 409). The outer function catches it after the rollback and returns the outcome. An unexpected error (a PostgreSQL error, a forced failure) is not caught, so it rolls back too and becomes a 500, or a 503 for a lock timeout.
- *Frontend analogy:* an optimistic update with a rollback snapshot, except the database does the rollback for you, and no other user ever sees the half-done state.
- *Why it's necessary:* without one transaction, a crash between "insert revision" and "move live pointer" would leave an orphan revision and a consumed `content_version`. The site would chase a version that no item claims.
- *Proven by:* the C4 test installs a test-only trigger that raises at the *last* write (the live-pointer UPDATE). It asserts that all four writes ran in order (`insert into slug_registry`, `insert into published_revision`, `update site_state`, `update content_item`) and that the whole database snapshot afterwards is byte-identical to before.

**b. Row-level locking and lock ordering.** Two Publishes of the *same* item must not both read the same Working Copy and both write a revision. `lockForWrite` runs `SELECT … FROM content_item … FOR UPDATE`, which holds that row's lock until commit. A second writer, whether Save, Discard or Publish, blocks on that line. When it wakes it re-reads the committed row, so it sees the new `edit_version` and answers 412. `SET LOCAL lock_timeout = '2s'` bounds the wait: PostgreSQL raises `55P03`, which the API maps to `503 lock_timeout`.
- *Lock ordering* is the deadlock rule. A deadlock needs two transactions that each hold a lock the other wants. Publish always takes its locks in the same order: item row, then slug registry key, then the `site_state` row last.
  - A Publish waiting on a slug has not touched `site_state` yet.
  - One that holds `site_state` waits for nothing more.
  - Save and Discard take one item row and never touch `site_state`.
  - So none of them can form a cycle.
- C6 is deliberately modest: any *other* cycle, for example with a manual SQL session, is still detected by PostgreSQL (`40P01`) and answered as 503.
- *Frontend analogy:* two async effects that both `await` two mutexes. Acquire them in different orders and they can hang forever.

**c. Concurrent slug reservation with `ON CONFLICT DO NOTHING`.** The obvious code is a race:

```sql
SELECT 1 FROM slug_registry WHERE slug = 'portfolio-cms';  -- both see "free"
INSERT INTO slug_registry … 'portfolio-cms';               -- one wins, one gets 23505 → 500
```

Instead, Publish asks the primary key directly: `INSERT … VALUES ('project', 'portfolio-cms', id) ON CONFLICT (type, slug) DO NOTHING RETURNING slug`. A returned row means "reserved"; no row means "taken, try `portfolio-cms-2`". The useful part is what happens when another transaction has inserted the same key but **not yet committed**: the second insert *waits* for it.
- If the first commits, `DO NOTHING` returns no row and the loop tries the next candidate in the same transaction.
- If the first rolls back, the insert succeeds.

Example from the tests: A and B both publish "Same title"; A gets `same-title-N` and B gets `same-title-N-2`. The mutation check replaced this with check-then-insert, and the concurrent tests then failed with 500s.
- *Why the primary key and not the application:* only the index is shared truth across connections. Any JavaScript check runs on a stale snapshot.

**d. Atomic global version increments and lost updates.** `site_state.content_version` is one global counter, raised once per Publish. It tells the export and the site "the desired content version is N". The bug to avoid is the classic lost update: two transactions `SELECT content_version` (both read 41), each computes 42 in JavaScript, and both write 42.
- Publish uses one statement instead: `UPDATE site_state SET content_version = content_version + 1 RETURNING content_version` (C1). The UPDATE takes the row lock. Under READ COMMITTED, a second UPDATE that waited on that lock *re-evaluates `content_version + 1` against the newly committed row*, so it writes 43.
- The returned value is stored on the item as `live_content_version`: "this item's live revision went live at version 43".
- *Frontend analogy:* exactly `setCount(count + 1)` (stale closure, lost increments) versus `setCount((c) => c + 1)` (functional update against the latest state).
- *Proven by:* the C5 test queues four Publishes of different items on a held `site_state` lock and releases it. The versions come out as exactly `start + 1 … start + 4`, distinct and gap-free, each matching its item.

**e. Immutable published revisions.** A published revision is never edited. A republish *inserts* revision n + 1 and moves the item's pointer.
- Three layers enforce it:
  - a 0004 trigger refuses any UPDATE or DELETE of a revision, for every role;
  - `portfolio_api` has no UPDATE or DELETE grant on revisions;
  - the code only ever inserts.
- The insert is `INSERT … SELECT` from the *locked item row*, so the stored JSON is copied inside PostgreSQL and never round-tripped through JavaScript, where key order or number formatting could drift. The revision is byte-identical to the persisted Working Copy.
- `revision_no = max + 1` is safe because the item row lock serializes Publishes of one item. `UNIQUE (item_id, revision_no)` is the backstop.
- *Why it matters:* the site build, rollback and the future export read history by version. Mutable history makes "what was live at version 43?" unanswerable. The tests compare an md5 of every earlier revision row before and after a republish.

**f. Optimistic concurrency with ETags.** The editor never holds a lock while the Owner thinks. Instead, Read returns `ETag: "<db_epoch>.<edit_version>"`, and every write must send it back as `If-Match`.
- A missing or weak ETag is `428`.
- A stale one is `412` with a `reason`:
  - `restored` when `db_epoch` differs (the database was restored);
  - otherwise the item's latest change: `saved_elsewhere`, `discarded`, or now `published`;
  - plus `savedAt` and the current ETag, so the CMS can tell the Owner what happened.
- `edit_version` rises by exactly 1 on every item UPDATE, enforced by the 0003 trigger, so the ETag is a precise version.
- *Frontend analogy:* the `version` field on a form you reload before saving, or a compare-and-swap. Pessimistic locking (the row lock) protects the milliseconds inside the transaction; optimistic locking (the ETag) protects the minutes between reading the page and pressing Publish.
- Example (criterion 10): tab A holds ETag `.5`, and tab B publishes, which makes it `.6`. Tab A's Save, Discard or Publish all answer `412 published` and write nothing.

**g. Database constraints versus application rules.** The rule of thumb used here: the database guards what must *never* happen, for every role, forever; the application guards the *business process*.
- **Database:**
  - `content_version` never decreases (trigger);
  - `first_published_at` is write-once (trigger);
  - a live item has a `live_content_version` (CHECK);
  - slug format and length (CHECK, in the `C` collation so `[a-z]` means ASCII);
  - `available_locales` is one of `{en}`, `{uk}`, `{en,uk}`;
  - column-level grants.
- **Application:** "exactly +1 per Publish", readiness, the NDA block and the slug derivation.
- *Why "+1" is not a database rule (D5):* AD-21's post-restore step must be able to raise `content_version` by more than 1, and rotating `db_epoch` updates `site_state` without changing it. A stricter trigger would have blocked disaster recovery.
- *The accepted limit:* column grants restrict *which columns* a role may write, never *which values*. Since 0006, `portfolio_api` could, in principle, write live state outside Publish, for example re-pointing an item at an older revision or raising `content_version` without a Publish. Only the application prevents that. The Owner accepted this, and hardening stays deferred to the later live-state writer stories and before Launch (`deferred-work.md`, Story 9.5).

**h. Fail-closed NDA validation.** `effectiveSensitivity(governance)` returns *sensitive* unless the Evidence Label is exactly `"personal"` **and** `ndaSensitive` is absent or `false`. It is an allowlist, not a denylist:
- An absent label blocks. This was the Owner's correction: the first version let it through.
- So do `"Commercial"` (wrong case), `"client"`, and a flag of `"true"` or `1`.
- It runs on the Working Copy *and* on the current live revision. The live revision's governance is stored JSON that is never re-validated, so it could only be wrong through out-of-band data, which is exactly the case fail-closed exists for.
- Order matters: a Working Copy with no label fails the publish tier first (`422` naming `governance.evidenceLabel`), so the Owner gets an actionable field error rather than an opaque block. A *live revision* with no label answers `409 nda_publish_blocked`, whose body is the bare problem with no content.
- *Frontend analogy:* a permission check that defaults to "denied" when the role field is missing, rather than rendering the admin panel because `role !== "viewer"`.

**i. Deterministic concurrency testing and mutation testing.**
- **No sleeps.** A race test needs request B to be *provably waiting* before the lock holder lets go. A `setTimeout(100)` only makes that likely.
  - The tests open a superuser session that holds the lock (`SELECT … FOR UPDATE`) and fire the API requests.
  - `lockWaiters(n)` polls `pg_stat_activity` every 10 ms until n `portfolio_api` sessions show `wait_event_type = 'Lock'`. It fails after 5 s with the count it saw (C7).
  - `slugWaiters` goes further: the wait must be on a `transactionid` (another transaction's uncommitted slug), and `pg_blocking_pids` must name another API session. That proves B waits on A's *reservation*, not on the superuser.
  - *Frontend analogy:* `await waitFor(() => expect(…))` instead of `await sleep(100)`, but polling the database's own view of who waits on whom.
- **A random model check.** Four fixed seeds of a small PRNG drive 40 random Save, Discard, Publish, Read and reload steps across two tabs. Every response is compared with a tiny in-memory model, and the final revisions must equal the Working Copies that were published. A failure names its seed and step, so it replays exactly.
- **Mutation testing.** A test suite is only evidence if it fails when the guarantee is removed. Each guard was deliberately broken in a scratch copy, the named tests were run, and the source was restored byte for byte. All 10 mutations were caught. Examples:
  - dropping the write-once trigger failed 6 tests;
  - check-then-insert slug reservation produced 500s in the race tests;
  - locking `published_revision` before `content_item` in 0006 deadlocked (`40P01`) the "migration runs while a Save and a Discard wait" test;
  - reverting the NDA rule failed the new "live revision without a label" regression test.

### 3. Why this approach

- **READ COMMITTED plus explicit locks, as Save and Discard already do.** The rows that matter are locked explicitly (the item row, the slug key, the `site_state` row). Each statement sees freshly committed data. The global counter is safe because it is a single atomic UPDATE.
  - The general trade-off: SERIALIZABLE would detect conflicts too, but by failing transactions that must then be retried. Here the plan reused one proven pattern, and a conflict becomes an informative 412, not a retry loop.
- **Primary key as the arbiter, no foreign key from revision to slug** (P3). The tests prove the revision's slug equals the registry's. A foreign key would need a type column or a new unique key for no extra guarantee.
- **No `SECURITY DEFINER` function, no extra constraints now** (Owner decision 4). Grants plus application rules are enough for an owner-only API that answers 401 in production. Hardening is revisited with the next live-state writers.
- **One rule per concern** (`slugify`, `effectiveSensitivity`): each lives in exactly one place, so the CMS, the export and future content types cannot drift.

### 4. Important details, limits and pitfalls

- **Residual API-role writes.** See 2g. Accepted and deferred, not fixed.
- **Trigger name order.** PostgreSQL fires BEFORE triggers alphabetically. `content_item_first_published_at_write_once` sorts after `content_item_edit_version_step` and writes nothing, so the `edit_version` rule still holds. A future trigger must follow the same rule.
- **Triggers run before CHECKs.** That is why clearing `first_published_at` on a live item now reports the write-once trigger, not LC-2.
- **The migration refuses existing revisions** (`55000`) rather than inventing snapshot values. Every environment has none today.
- **Timing-dependent tests.** The 503 tests wait the full 2 s `lock_timeout`, like the Save and Discard suites.
- **Slugs are permanent.** A title with no Latin letters gets `project`, and uppercase fold letters fold like lowercase ones (Owner-approved). Renaming a Project never changes its slug; the Launch Slug field is the planned way to change one.
- **The test seed** now defaults to an explicit Personal label, because an unlabelled live revision blocks Publish.

### 5. Verification

- **Local, on the final tree:**
  - format, lint and typecheck pass;
  - unit tests: 1,255;
  - integration: 441 on PostgreSQL 18.6 and 441 on 17.12;
  - `db:types` regeneration is byte-identical on both versions;
  - the full CI-order gate, including 275 Playwright tests, passed before the backend-only NDA correction.
- **CI:**
  - PR run `46309253216` and post-merge `main` run `46310008592`: all seven jobs passed on both;
  - integration: 441 passed on PostgreSQL 17 and on 18 in each run;
  - Browser and accessibility: 275 passed; the job took 3m49s on the PR and 4m24s on `main`.
- **Reviews:**
  - the bmad-build Quick lens and the independent high-risk pass (10 findings: 5 patched, 1 deferred, 2 rejected, 2 settled by the Owner);
  - the Owner's independent source-code review, with its 4 decisions.
- **Not verified here:**
  - publication on staging, which is 9.13's;
  - Publish through the real CMS, which is 9.12's;
  - any branch-protection property: `main` reports `protected: false`.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` -- expected: all pass. The contracts change reaches `apps/site` builds, so Playwright runs once.
- `pnpm test:integration`, with `TEST_DATABASE_ADMIN_URL` set to the PostgreSQL 18 container, then the 17 one (README "Integration tests"; `docker info` first) -- expected: all pass on both, including the existing Save, Discard, List, Read and schema suites.
- `pnpm --filter @portfolio/api db:types` on 18 and 17 -- expected: no diff after the commit of `database.ts`.

**Manual checks:**
- The mutation check: drop each new guard and the ON CONFLICT handling in a scratch run, and confirm the named tests fail. Record it in Implementation Notes.

## Review Triage Log

Lenses: `quick` (bmad-build review) and `independent-high-risk` (DoD item 5 second pass on invariants and failure paths). Both inspection-only, run in parallel on the diff since `362dfced478fe2bcbe1f424593f5ff26ed33b0d4`.

| # | Lens | Finding | Verdict | Evidence | Route |
|---|------|---------|---------|----------|-------|
| 1 | quick | `slugify` folds uppercase `ẞ Æ Œ Ø Ł Đ Ð Þ`, which criterion 7's literal order (folds, then lowercase) would not; "Ørsted" → `orsted`, literally `rsted` | low | Confirmed in `routes.ts` `SLUG_FOLDS`. Frozen D4 text admits two readings; no production slug exists yet (Project routes answer 401 until epic 7), so either reading can still be chosen | Owner decision at Owner Review (intent ambiguity; no revert: a fold-table difference) |
| 2 | quick | `cutSlug` keeps a word ending exactly at character 100 (hyphen at index 100 counts as a cut point) | low | Confirmed: `lastIndexOf("-", max)` can return `max`; the result is 100 characters with no trailing hyphen. "Within the limit" admits both readings | Owner decision at Owner Review |
| 3 | quick + independent | The live revision's governance is cast unvalidated and `effectiveSensitivity` failed closed only on the flag: a stored label such as `"Commercial"` let a Personal Working Copy publish | medium | Confirmed: `current.live_governance as ProjectGovernance`, label test was `=== "commercial"`. Reachable only through out-of-band data, which is exactly why D7 checks the live revision | patch — any present label other than `"personal"` is sensitive; an absent label stays not sensitive (D7 literal; seed default `{}`). Integration test added; mutation (revert to `=== "commercial"`) caught. Absent-label behaviour raised for the Owner. Not adopted: OR-ing `nda_effective_sensitive` (every Publish-written revision stores `false`, a blocked one is never written) |
| 4 | quick + independent | "many concurrent Publishes" fires six requests with no synchronization, so contention is never forced (C7) | medium | Confirmed at the test: `Promise.all` with no holder and no `lockWaiters` | patch — `site_state` held, `lockWaiters(6)`, then release |
| 5 | quick | Four check-order rejection tests assert only the problem code, not an unchanged snapshot | low | Confirmed at lines 927-963 | patch — `snapshot()` before/after in each |
| 6 | quick | Implementation Notes say "four assertions flip" but list five | low | Confirmed (five flips in the diff) | rejected — fix edits this build's plan |
| 7 | independent | Since 0006, `portfolio_api` can write live state outside Publish; the deferred entry omits (d) `first_published_at` on a Draft, (e) arbitrary `live_content_version`, (f) `content_version` raised to the bigint maximum, (h) a second slug row or a huge `revision_no` that makes every later Publish of the item a 500. Includes the inverted `lifecycle-schema` seed assertion | medium | Confirmed against the grants; these are the exact column grants criterion 13 specifies, and a `SECURITY DEFINER` path is "Not chosen". Optional hardening `CHECK (first_published_at IS NULL OR live_content_version IS NOT NULL)` constrains 12.1's Unpublish design | defer — new `deferred-work.md` entry; raised for the Owner |
| 8 | independent | The 0006 lock-order test passes with a wrong `LOCK TABLE` order, since Save never reads `published_revision` after its row lock | low | Confirmed by trace; criterion 14 names Save, but Discard must also "behave as before" | patch — a stale Discard (its `latestChange` reads `published_revision`) queued beside the Save; mutation (`published_revision` first) deadlocks the test (40P01). A Pending-item Discard is impossible here: 0006 refuses a database holding a revision |
| 9 | independent | The slug-race tests do not prove B waits on A's reservation; `lockWaiters` counts any Lock wait | low | Confirmed; step order was already pinned by the C4 `writes()` assertion | patch — `slugWaiters` asserts a `transactionid` wait blocked by another `portfolio_api` session |
| 10 | independent | After 1,000 slug candidates Publish answers 500, against criterion 9's "never a 500" | false | P3 (frozen Owner decision) sets the 1,000-attempt cap and its failure; criterion 9 concerns concurrent same-title Publishes, not a squatted namespace | rejected — sanctioned by P3 |

Areas both reviewers found sound: atomicity of every rejection and error path, `ON CONFLICT` slug reservation under READ COMMITTED, lock order with no cycle among Publish, Save, Discard and 0006, the atomic `content_version` increment and its bigint handling, stale-reason logic and check order, the 409 body carrying no content, migration additivity and trigger order, `REVOKE EXECUTE FROM PUBLIC`, and CLAUDE.md import rules.

## Verification Results

Final tree (after review patches), 2026-11-29, coordinator run. Nothing staged or committed (P2).

| Command | Result |
|---------|--------|
| `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` (integration on PostgreSQL 18.6) | all pass; unit 1,254; integration 439 in 12 files; e2e 275 |
| `pnpm test:integration` on PostgreSQL 17.12 | 439 passed in 12 files |
| `pnpm --filter @portfolio/api db:types` on 18.6 and 17.12 | `database.ts` byte-identical on both |
| Mutation checks | 7 at implementation (Implementation Notes) + 2 after review (`LOCK TABLE` order → 40P01 in the lock-order test; label rule reverted → NDA live-label test fails); all caught, sources restored |

Status at that point: *implemented*. Remote CI, the Owner Review and the Owner's authorization followed; see Owner Technical Review and Completion.

## Owner Technical Review

2026-11-29. The Owner independently reviewed the Story 9.5 bundle (`story-9-5-owner-review.zip`).

**Accepted:** the transaction implementation, concurrency-safe slug reservation, atomic `content_version` increment, migration strategy, lock order, ETag handling, rollback coverage and integration-testing strategy; the remaining documented limitations; and the prior review dispositions.

**Owner decisions:**
1. **Slug folds (criterion 7, triage row 1):** case-independent folding is approved, including `Ørsted` → `orsted`. No code change.
2. **Slug cut (criterion 7, triage row 2):** keeping a complete word that ends exactly at the 100-character limit is approved. No code change.
3. **NDA rule (D7, triage row 3):** `effectiveSensitivity` fails closed on an absent Evidence Label. D7 allows an absent `ndaSensitive` flag on a Personal Project; it does not make a missing label safe. Only an Evidence Label of exactly `personal`, with `ndaSensitive` absent or `false`, is not sensitive. The validation order stays as it was: a Working Copy without a label fails the publish tier with 422, and a stored live revision without a label blocks with 409 `nda_publish_blocked`. This supersedes the interim rule in Implementation Notes (review fixes) and triage row 3, where an absent label did not count as sensitive.
4. **Grants (triage row 7):** the current grants and the documented residual API-role write exposure are accepted. Hardening stays deferred (`deferred-work.md`) for review during later live-state writer stories and before Launch. No `SECURITY DEFINER` function, additional constraint or other schema change now.

**Change for decision 3 (coordinator, 2026-11-29):**
- `apps/api/src/domain/nda.ts`: sensitive = own flag OR the label is not exactly `personal`. The doc comment says so and notes that the publish tier answers 422 first for a Working Copy.
- `apps/api/src/domain/nda.test.ts`: "no label, flag absent" is now `true`, and a new row "no label, flag false" is `true`.
- `apps/api/src/testing/lifecycle-seed.ts`: the default governance is `{ evidenceLabel: "personal" }`, like every revision a real Publish writes.
- `apps/api/src/adapters/db/lifecycle-schema.integration.test.ts`: the seeded-revision expectation follows the new seed default. No other expectation changed.
- `apps/api/src/adapters/http/project-publish.integration.test.ts`, two new tests:
  - A live revision stored with governance `{}` blocks a Personal Working Copy with 409 `nda_publish_blocked`, `["begin","rollback"]`, the bare problem body and an unchanged full snapshot.
  - A Working Copy that is ready except for a missing Evidence Label answers 422 with only `["governance","evidenceLabel"]` and an unchanged snapshot, not 409.
- `README.md`: the Publish bullet states the rule as "has `ndaSensitive` set or is not explicitly Personal", and the Domain core bullet now names `effectiveSensitivity` and drops "will call".

**Verification of the decision 3 change (final tree):**

| Command | Result |
|---------|--------|
| `pnpm format:check`, `pnpm lint`, `pnpm typecheck` | pass |
| `pnpm test` | 1,255 passed (`nda.test.ts` 19) |
| `pnpm test:integration` on PostgreSQL 18.6 | 441 passed in 12 files |
| `pnpm test:integration` on PostgreSQL 17.12 | 441 passed in 12 files |
| Targeted mutation: the previous rule restored in `nda.ts` | the new live-revision regression test fails; source restored byte for byte |

Not re-run, by Owner instruction: the browser suite (`test:e2e`) and the unrelated mutation checks. The change touches only API domain code, API tests, the test seed and `README.md`, none of which reaches a served page. `pnpm build`, `check:bundle` and the other non-API gate steps keep their earlier results on files this change does not touch.

**Commit separation (Owner-confirmed):**
- Closure commit (4 files): `epic-public-project-page.md`, `story-refactor-sweep-plan.md`, `spike-font-verdict-…-plan.md`, `docs/contribution-log.md`.
- Refinement commit (3 files): the Story 9.5 ticket, `epic-publish-project.md`, `tickets/tickets.toml`.
- Implementation commit: the code, the tests, `README.md`, `deferred-work.md` and this plan.

All seven closure and refinement files match their pre-build SHA-256 checksums. Nothing is staged.

Status stays `built`. Git flow waits for the Owner's final approval.

## Completion

2026-11-29. **Story 9.5 is `done`, authorized by the Owner** (DoD item 9) on the evidence below.

- **PR #40** (`story/9-5-publish-transaction`): opened 2026-11-29 20:55:47 UTC. Three commits, in the agreed order:
  1. `6ebad96b231013c6a6daf77fbfb2f493acebece0` `docs(bmad): close story 6.9 and epic 6`: the 4 closure files.
  2. `9388b72df4f48f0da1807f98525bd6aa0b574c45` `docs(bmad): refine story 9.5 publish transaction`: the ticket, `epic-publish-project.md` and `tickets/tickets.toml`.
  3. `16a3a44693d4ca9e5524ddc81b9c29c6527d0c1e` `feat: add the project publish transaction`: the implementation, migration, contracts, tests, `README.md`, `deferred-work.md`, this plan and the contribution-log entry.

  Before each commit, the seven closure and refinement files matched their approved SHA-256 checksums, and gitleaks found no leaks.
- **PR CI run `46309253216`** (`pull_request`, head `16a3a44`): all seven jobs passed.
  - The jobs: Checks, Tokens, Browser and accessibility, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle, Secret scan.
  - Integration: 441 passed in 12 files on PostgreSQL 18 and on 17.
  - The classifier printed `full`. Browser and accessibility: 275 passed; the job took 229 s (3m49s) and the test step 141 s.
- **Merge:** the Owner approved it.
  - Before merging, the head `16a3a44`, all seven checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed, and the merge was pinned to that head (`--match-head-commit`).
  - It merged on 2026-11-29 at 21:03:56 UTC as merge commit `af1fb10bad0ac2c50239499334f24d60edfbeef7`, with subject `feat: merge story 9.5 publish transaction (#40)`.
  - Its parents are `362dfced478fe2bcbe1f424593f5ff26ed33b0d4` and `16a3a44693d4ca9e5524ddc81b9c29c6527d0c1e`. The merge tree equals the head tree (`28eb36d`).
- **`main`:** the `push` run `46310008592` on `af1fb10` passed all seven jobs.
  - Integration: 441 passed on PostgreSQL 18 and on 17.
  - Browser and accessibility: 275 passed; the job took 264 s (4m24s) and the test step 165 s. The classifier step was skipped on the push, as designed, so the full suite ran.
  - The job ran 35 s longer than on the PR with the same 275 tests and no failures. That is within the runner variance recorded in Story 6.9.
- **Local:** `main` equals `origin/main` at `af1fb10`, and the working tree was clean after the merge.
- **Branch and containers:** every branch commit is in `main`. The branch is deleted locally and on GitHub, and the local PostgreSQL 17 and 18 test containers are stopped.
- **Branch protection:** `main` reports `protected: false`. No required checks or reviews were enforced, and no protection property is claimed.
- **Evidence recorded:**
  - **Local:** integration 441 on PostgreSQL 18.6 and 17.12, and `db:types` byte-identical on both.
  - **Mutation checks:** 10 in all (7 at implementation, 2 after review, 1 for the NDA correction), each caught by the named tests, with sources restored byte for byte.
  - **Reviews:** the bmad-build Quick lens and the independent high-risk pass (DoD item 5); 10 findings, triaged in Review Triage Log. Then the Owner's independent source-code review of the implementation bundle and its 4 decisions (Owner Technical Review).
- **Preserved:**
  - Owner Decisions D1–D8, P1–P3 and C1–C7, and the Owner Technical Review decisions: case-independent slug folds; a whole word kept at the 100-character limit; the fail-closed NDA rule (only an explicit `personal` label with the flag absent or `false` is non-sensitive; a Working Copy without a label answers 422 first, and a live revision without one answers 409);
  - the accepted database-permission limitation: since 0006, only the application keeps `portfolio_api` from writing live state outside Publish;
  - the deferred hardening, for review during later live-state writer stories and before Launch (`deferred-work.md`, Story 9.5). No `SECURITY DEFINER` function, extra constraint or architecture change was added.
- **Not claimed:** publication on staging (9.13), the CMS Publish flow (9.12), the export (9.6), and any real-host or branch-protection property.
- **Re-checked 2026-11-29** with `gh pr view 40`, `gh run view 46309253216`, `gh run view 46310008592`, `gh api …/branches/main`, `git log -1 --format=%P af1fb10` and `git ls-remote --heads origin`.
- **Owner:** authorized marking Story 9.5 `done` (2026-11-29). This closure is reserved for the first separate `docs(bmad)` commit of the next appropriate PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.
