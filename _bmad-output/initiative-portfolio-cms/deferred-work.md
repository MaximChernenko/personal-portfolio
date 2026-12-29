# Deferred work: Portfolio CMS

Work deliberately left out of a story, with the reason and what would bring it back.

**Frozen 2026-12-09 (Simplification 2).** Entries below are history. Their still-relevant items are absorbed by the 27 planned stories (for example the Work index F2–F5 in 13.2, the zero-Projects export F6 in 9.15, the canonical link F10 in 18.1, the 3.1 findings in 7.1 and 7.4). New deferrals go into the story plan or a ticket, not here.

## Pre-commit secret scan (story 2, R4)

- **Deferred on**: 2026-11-09, Owner decision at plan approval of story 2 ("Initial CI workflow with secret scanning").
- **What**: R4's "before commit" half, a local hook that refuses a commit containing a secret.
- **Why**: an unmanaged Git hook is not portable (each clone must install it by hand), and no hook manager (husky, lefthook, pre-commit) is wanted now.
- **Current mitigation**: the CI `secret-scan` job scans every commit of every PR with gitleaks; the README documents an optional manual staged scan, `gitleaks git --pre-commit --staged --redact`.
- **Status**: R4 is met for CI only; "the pre-commit hook refusing it locally" is not implemented.
- **Revisit when**: a hook manager is adopted, or a second contributor joins.
- **Resolved**: 2026-11-09, Owner decision. Lefthook 2.2.2 runs a gitleaks scan of staged changes on every commit (`lefthook.yml`, `tooling/pre-commit-secret-scan.sh`), installed by `pnpm install`; it fails closed. R4's "before commit" half is now implemented.

## Work index page (from story 6.4, Owner decision Q1)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-persistent-header-navigation-and-static-homepage-plan.md`
  summary: A small follow-up story, intended after 6.1, that builds the MVP Work index (`/work/`, Projects newest first, the approved "No projects are published yet." empty state) and adds the header Work nav cell and the Homepage "View work" primary button.
  evidence: No ticket in the tree builds the Work index, so 6.4 cannot render a working Work link. The Owner decided on 2026-11-10 to render only real destinations in 6.4 and to track R1's Work navigation as open until this story lands. The 6.6 not-found page's "Work" link depends on it too. The PO adds it to the ticket tree.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-tracer-project-page-from-a-fixture-export-plan.md`
  summary: A schema-valid export with zero Projects makes `build:export` fail, so the site (Homepage included) cannot be published while no Project is live.
  evidence: Verified 2026-11-13 on Next.js 16.4.5: `SITE_EXPORT_FILE=<fixture with projects: []> pnpm run build:export` exits 1 with `Page "/en/work/[slug]" returned an empty array from "generateStaticParams()". With "output: export", at least one route must be generated.` It fails closed (no `out/`). `exportSchema` accepts `projects: []`. Owner Decision 4 of Story 6.1 keeps publication handling with Epic 9 (`site-sync`) or the 6.6 locale routing; the Owner decides where the empty-export case is handled.
  decision: 2026-11-13, Owner (6.1 build review). Deferred to Epic 9, which owns the publication snapshot and site build integration: story 9.15 (site-sync workflow and build job); story 9.17 (Preflight, first deployment with an empty live set) depends on it. A valid export with `projects: []` should eventually publish the Homepage without Project pages. For 6.1 the fail-safe build failure is an accepted limitation: no routing change, no dummy Projects, no special-case build infrastructure. Not assigned to 6.6.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-tracer-project-page-from-a-fixture-export-plan.md`
  summary: Story 6.1 ticket criterion 1 still reads "static HTML with the Project's fields", while Owner Decision 1 renders only title, summary, role and key outcomes; criterion 4 has a dated Decision note but criterion 1 does not.
  evidence: The implementation follows Owner Decision 1. The ticket is Owner-owned and `bmad-build` never writes ticket files, so the Owner (or the PO) adds the matching note to criterion 1.
  resolved: 2026-11-13, Owner (6.1 build review). Criterion 1 now names the four MVP fields, with a dated Decision note in the ticket.

## Story 1.7 review (real-PostgreSQL harness and migration runner)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: Database provisioning for staging and production (epic 4) must revoke `TEMP` and `CREATE` on the database from `PUBLIC`, make `portfolio_migrator` the database owner, keep `portfolio_migrator` out of any superuser role, and run migrations over a direct (session-mode) connection.
  evidence: The "no TEMP" guarantee for `portfolio_api` comes from the test harness's `REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC`, not from `0001_baseline.sql` (PostgreSQL grants TEMP to PUBLIC by default). The runner's role check refuses a superuser session and a role-switched session, but not a non-superuser migrator that is a member of a superuser role. Its session advisory lock and session timeouts do not hold through a transaction-mode pooler such as PgBouncer.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: The migration CLI sets no client-side connect or query timeout, so a blackholed host or a network partition can hang a deploy-time migration until the OS TCP timeout.
  evidence: `pg` defaults to `connectionTimeoutMillis: 0` (none) and `migrate()` sets none; `statement_timeout` is server-side and cannot help when the network is gone. Not reproduced. The epic 4 deploy step should bound the migration step with a timeout, or the runner should get a connect timeout then.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: The first story that adds a PostgreSQL function, or an `IDENTITY ALWAYS` column the API writes to, must handle defaults the baseline does not: `EXECUTE` on functions is granted to `PUBLIC` by default, and kysely-codegen 0.20.0 types `GENERATED ALWAYS AS IDENTITY` columns as insertable `Generated<T>`.
  evidence: `0001_baseline.sql` sets default privileges for tables and sequences only, so a `SECURITY DEFINER` function the migrator creates in `public` would be callable by `portfolio_api`. The implementer observed the identity typing while reproducing Decision 3 (PostgreSQL rejects the write with 428C9 unless `OVERRIDING SYSTEM VALUE`).

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: `pnpm check:workflows` does not enforce digest pinning of `services.*.image` or `container.image`, so a later edit that drops `@sha256:` from the integration job's PostgreSQL images would pass.
  evidence: `tooling/check-workflows.mjs` inspects `uses:` only (the plan's Code Map records this); the images are pinned today, via `${{ matrix.image }}`.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-real-postgresql-test-harness-and-migration-runner-plan.md`
  summary: The Owner should say whether the CLAUDE.md "Imports" rule (`./…` only for the same directory; an alias across directories), written under "Frontend conventions", applies to `apps/api`, where `types.integration.test.ts` imports `./fixtures/fixture-database.js`.
  evidence: `apps/api` has no `@/*` alias, and the plan's Design Notes say a tsconfig alias does not resolve in `tsc` output run on Node. Resolving it means editing CLAUDE.md (an agent-context file) or adding an `apps/api` alias convention, both Owner decisions.
  resolved: 2026-11-14, Owner (1.7 build review). The import guidance under "Frontend conventions" does not apply to `apps/api`; the Node.js ESM relative import stays.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-tracer-create-and-read-a-draft-project-plan.md`
  summary: When Save (5.3) grants `portfolio_api` UPDATE on `content_item`, make `edit_version` strictly monotonic (only `+ 1`) in the database and grant only the Working Copy columns and `edit_version`.
  evidence: The Story 5.2 independent review reproduced that, with UPDATE, the API role could rewind `edit_version` (5 → 1) and recreate an old ETag, defeating If-Match; 5.2 closed it by granting no UPDATE (Review Triage Log row 4).
  resolved: 2026-11-19, Story 5.3 (Save with If-Match and conflict detection), built and reviewed; remote CI and Owner approval pending. `0003_project_save.sql` grants `portfolio_api` UPDATE on `working_body`, `working_governance`, `working_schema_version`, `working_saved_at` and `edit_version` only, and the `BEFORE UPDATE` row trigger `content_item_edit_version_step` refuses (23514) any UPDATE of `content_item`, by any role, whose `edit_version` is not `OLD.edit_version + 1`. `content-schema.integration.test.ts` covers rewind, `+0`, `+2`, an UPDATE that leaves it out, the table owner and a superuser; the plan's mutation check (trigger dropped) fails 11 tests. Not covered: the table owner or a superuser can still disable or drop the trigger (`ALTER TABLE … DISABLE TRIGGER`, a superuser's `session_replication_role = replica`), which `portfolio_api` cannot; migrations are reviewed.

## Story 5.3 (Save with If-Match and conflict detection)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-save-with-if-match-and-conflict-detection-plan.md`
  summary: Populate `savedFrom` in the 412 stale-write problem with meaningful save-origin metadata (which session or device saved the newer Working Copy).
  evidence: Owner Decision 2 (2026-11-19, Option A): every 412 carries `savedFrom`, typed `string | null` in `staleWriteProblemSchema`, and it is always `null` today because no trustworthy source exists. No identity, device label or audit record is fabricated, and nothing is derived from the CMS server's `User-Agent`. Implemented now: the response shape only.
  revisit: with authentication and sessions (epics 7 and 8), when a save can be attributed to an authenticated session; the Save path would then record the origin with the Working Copy and return it on a 412.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-save-with-if-match-and-conflict-detection-plan.md`
  summary: A pg-pool acquire timeout (`connectionTimeoutMillis` 5 s, pool `max` 10) answers 500 `internal_error` on every route; under a long-held row lock, Saves queued behind a full pool get 500 instead of the retryable 503 `lock_timeout`.
  evidence: Story 5.3 independent review reproduced it (40 concurrent Saves against a held row lock → 30 × 503, 10 × 500 after 6.1 s, PostgreSQL 18 and 17); nothing was written. The pool error carries no SQLSTATE, so `toProblemCode` maps it to `internal_error`. Pre-existing for every route since 5.1/5.2; single-Owner CMS traffic does not reach it (Review Triage Log row 6).

## Story 5.5 (Published-revision storage and lifecycle invariants)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-published-revision-storage-and-lifecycle-invariants-plan.md`
  summary: Story 5.6 needs `INSERT` and `DELETE` on `content_reference` for the `working` slot, and a way to keep the `live` slot unwritable outside Publish (9.5) and Unpublish (12.1).
  evidence: `0004` grants `portfolio_api` `SELECT` only on `content_reference`. A column grant cannot restrict values, so a plain `INSERT` grant would let the API write `slot = 'live'`; the check-beyond matrix shows the migrator can insert, move and delete `live` rows today (grant-only). Options for 5.6: a trigger refusing `live` writes outside a Publish/Unpublish context, a `SECURITY DEFINER` function owning `live` writes, or separate tables per slot.
  resolved: 2026-12-22, story 14.3 (featured Projects), Owner approval of the implementation the same day. `0012_content_reference_writes.sql` grants both, by the approved plan. The database does not tell the slots apart: only the application (`content-lifecycle.ts`) keeps `live` rows to Publish, proven by the integration tests on both slots after each operation; a trigger or function stays an option for 12.1.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-published-revision-storage-and-lifecycle-invariants-plan.md`
  summary: Story 5.6 should weigh `SELECT … FOR NO KEY UPDATE` instead of `FOR UPDATE` for the Save row lock, now that foreign keys reference `content_item` (Story 5.3 Review Triage Log row 13).
  evidence: `published_revision.item_id`, `slug_registry (item_id, type)` and both `content_reference` columns reference `content_item`; an insert into them takes `FOR KEY SHARE` on the referenced row, which conflicts with `FOR UPDATE` but not with `FOR NO KEY UPDATE`. Save never changes a key column.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-published-revision-storage-and-lifecycle-invariants-plan.md`
  summary: Story 9.5 (Publish) grants `INSERT` on `published_revision` and `slug_registry` and `UPDATE (live_revision_id, first_published_at)` on `content_item`, adds the `available_locales` and derived NDA snapshot columns to `published_revision` (Owner Decision 1), and adds the slug format check (AD-8).
  evidence: Owner Decision 1 (2026-11-20, Option A) deferred both snapshot columns to 9.5, which owns their computation; `published_revision` is empty in production until the first Publish, so adding `NOT NULL` columns then needs no backfill. `slug_registry` checks only `slug <> ''` today. A column `UPDATE` grant on `live_revision_id` cannot restrict values: the same-item foreign key and LC-1/LC-2 still hold, but re-pointing an Unpublished item at an older revision without a new one is DB-permitted (check-beyond matrix, migrator `ok`).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-published-revision-storage-and-lifecycle-invariants-plan.md`
  summary: Media reference targets (`media_asset`) come with the media stories; `content_reference` targets only `content_item` today.
  evidence: Plan "Never" list: no `media_asset` or media reference targets in 5.5.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-published-revision-storage-and-lifecycle-invariants-plan.md`
  summary: Stories 5.6 and 5.7 should know that the database already lets `portfolio_api` add or clear the Working Copy of a live item (Published to Published with Pending Changes and back, with the `edit_version` bump), through the 5.3 Working Copy `UPDATE` grant.
  evidence: Check-beyond matrix rows "add a Working Copy to a Published item" and "clear the Working Copy of a Published-with-Pending-Changes item (Discard-shaped)": `ok` for all three roles (Story 5.5 independent review finding 7). It is a legal state transition (LC-1 holds through the live pointer), and no production path makes it: `saveDraftProject` refuses non-Drafts and no Discard route exists. On an Unpublished item the same write is refused by `content_item_lc1` for every role.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-published-revision-storage-and-lifecycle-invariants-plan.md`
  summary: A future item-Delete story must delete the `content_reference` rows of the items it removes (both directions) before the items: `ON DELETE RESTRICT` on the target is checked per row, in processing order, so one `DELETE … WHERE id IN (source, target)` succeeds or fails depending on row order, and two items referencing each other can never be deleted together.
  evidence: Story 5.5 independent review finding 5 and the coordinator's review: with source 2 → target 3, deleting in order 2, 3 succeeds and 3, 2 fails (23001 on PostgreSQL 18, 23503 on 17); mutual references always fail. `NO ACTION` would allow the combined delete; the ticket names RESTRICT, so it stays.

## Story 5.6 (Pending Changes on Published and Unpublished Projects)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: The first story that adds a content field able to hold an internal content-item reference (for example AD-18 internal links, or a Case Study or Public ADR subtype) owns the working-slot reference machinery deferred from Story 5.6 AC4 (non-empty case) and AC6: extracting the body's references, rebuilding the `working` slot on Save so it equals them (RI-1), computing the full lock set first and locking reference targets `FOR SHARE` in ascending `content_item.id` (AD-5), answering 422 (never a foreign-key 500) for a missing target, real-PostgreSQL tests of competing Saves that reference each other's items, `INSERT`/`DELETE` on `content_reference` for `portfolio_api`, and keeping the `live` slot unwritable outside Publish and Unpublish.
  evidence: Owner Decision 2 of Story 5.6 (2026-11-20, Option A). The v1 Project body cannot represent a reference (rich text is `paragraph`/`text` only under AD-18 R1–R6, and no body field holds an item id), so no request can reach any of these paths. Intentional scope correction: the non-empty reference scenarios were not built or tested in 5.6. Supersedes the Story 5.5 handoff "Story 5.6 needs `INSERT` and `DELETE` on `content_reference` …", which moves to that story unchanged. Reference-write grants are deferred with it: no v1 request can produce a reference, and Save and Publish both run as `portfolio_api`, so a table grant for working-slot writes would also let the API write the `live` slot. How the `live` slot stays writable only by Publish and Unpublish is designed by that first reference-bearing story, together with Publish (9.5) (Story 5.6 Owner Decision 10).
  resolved: 2026-12-22, story 14.3 (featured Projects), Owner approval of the implementation the same day. The Profile's `featuredProjects`: Save checks the targets (422, `FOR KEY SHARE`) and rebuilds the working slot, Publish locks them `FOR SHARE`, refuses one that is not live and rebuilds the live slot. Items cannot refer to each other (Profile to Project only), so there are no competing mutual Saves to test. The grant does not keep the `live` slot to Publish by itself (see the Story 5.5 entry).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: Save keeps `SELECT … FOR UPDATE`; revisit `FOR NO KEY UPDATE` only when a supported write relies on implicit foreign-key locks (`FOR KEY SHARE`) against `content_item` without the explicit AD-5 lock.
  evidence: Owner Decision 3 of Story 5.6 (2026-11-20, Option A), resolving the Story 5.5 handoff on `FOR NO KEY UPDATE`. Under AD-5 every writer that inserts a row referencing an item first locks that item `FOR UPDATE` or `FOR SHARE`, both of which also conflict with `FOR NO KEY UPDATE`, so the weaker mode removes no contention on any current or planned path.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: The Story 5.5 handoff "Stories 5.6 and 5.7 should know that the database already lets `portfolio_api` add or clear the Working Copy of a live item" is half resolved by Story 5.6. Save (`saveProject`, formerly `saveDraftProject`) now adds a Working Copy to Published items on purpose. Clearing one still has no route and stays with Discard (5.7).
  evidence: Story 5.6 review triage row 6. The 5.5 entry's sentence "`saveDraftProject` refuses non-Drafts" is no longer true. The README (its Project routes and its paragraph on `0004`) records the change. The checksum-pinned header of `0004_published_revision_storage.sql` still says Draft-only and cannot be edited. Existing entries are not edited.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: Read, and a Save rejected with 412, now take `ACCESS SHARE` on `published_revision` as well as their `content_item` locks. A future migration that locks `published_revision` and then `content_item` (or the reverse) must check its lock order against an in-flight Save, as `0004` did for `content_item`.
  evidence: Story 5.6 review triage row 9. Unverified, medium if true: it depends on a future migration's lock order. Reproducing a Save waiting on the row lock while that migration runs on PostgreSQL 18 and 17 would settle it.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: The race and lock-timeout integration tests depend on timing. Up to 10 lock waiters must be seen and released within the 2 s `lock_timeout`, and pool-queued Saves within pg-pool's 5 s connection timeout. A slow CI runner would show 500s or 503s rather than 412s.
  evidence: Story 5.6 review triage row 12 (independent review). It is the 5.3 pattern, carried into `project-pending-changes.integration.test.ts`. It has not flaked locally or in CI so far.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: Discard (5.7), and any later route that clears the Working Copy or points an item at an older revision, must decide what a 412's `savedAt` reports. With the Working Copy gone, Save reports the live revision's `published_at`, which can be earlier than the moment that made the client's ETag stale.
  evidence: Story 5.6 review triage row 20 (independent review). Unverified, medium if true: no route in 5.6 clears a Working Copy or re-points an item. A Discard test that checks the 412 sent to an editor holding the pre-Discard ETag would settle it.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-pending-changes-on-published-and-unpublished-projects-plan.md`
  summary: Save compares the ETag's epoch with `site_state.db_epoch` read in the locking statement's pre-wait snapshot (the `site_state` join is not re-read after a lock wait). An epoch rotated while a Save waits would go unnoticed for that Save.
  evidence: Story 5.6 review triage row 22. Pre-existing since 5.3 and unchanged. It matters only if the epoch rotates while the API serves traffic, which AD-21 (restore runbook) forbids.

## Story 5.7 (Discard Pending Changes with one If-Match token)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: Publish (9.5) must never set `content_item.discarded_at`, and must classify a stale write on an item without a Working Copy and with a NULL marker as 412 `published` (with the live revision's `published_at`), replacing the 5.6/5.7 `saved_elsewhere` fallback. A previous Discard marker cannot misclassify a later Publish conflict: the `0005` CHECK `content_item_discarded_without_working_copy` allows a marker only without a Working Copy, Save clears it, and Publish always starts from a Working Copy, so the marker is NULL whenever Publish runs. 9.5 adds a real-PostgreSQL test for Discard → Save → Publish → stale write = `published`.
  evidence: Story 5.7 Owner Decision 2 (2026-11-21, Q1 A, with the Owner's clarification that a successful Save clears the marker). Not built in 5.7: no Publish route exists.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: Unpublish (12.1), when it materializes a Working Copy from the live revision, must set `discarded_at = NULL` in the same UPDATE; the `0005` CHECK refuses the write otherwise (23514).
  evidence: Story 5.7 Owner Decision 2. Unpublish does not exist yet.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: The first story that adds a content field able to hold an internal content-item reference also owns deleting the `working`-slot references on Discard (AD-4), in the Discard transaction, with the reference-write grant design already handed to it by Story 5.6. Until then Discard fails closed (500, nothing changed) when an item's working-slot set is non-empty.
  evidence: Story 5.7 Owner Decision 3 (2026-11-21, Q2 A; ticket criterion 1 amended). Intentional scope correction: removing non-empty working references was not built or tested in 5.7.
  resolved: 2026-12-22, story 14.3 (featured Projects), Owner approval of the implementation the same day. Discard empties the working slot of a type with references in its own transaction; for a Project it still fails closed.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: Resolves the Story 5.6 handoff "Discard (5.7) … must decide what a 412's `savedAt` reports": after a Discard, a 412 reports `discarded` with `discarded_at`, not the live revision's older `published_at`.
  evidence: Story 5.7 Owner Decision 2; covered by the planned `project-discard.integration.test.ts` AC4 and marker-lifecycle tests. Existing entries are not edited.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: The CMS client (the Edit Project and conflict-handling stories) must never retry a Save or Discard automatically with the `ETag` header of a 412. After a conflict it must obtain the current Project state and require the editor's action before sending a new mutation. It must send Discard with neither a body nor a `Content-Type`. Not implemented in Story 5.7 (Owner Decision 9, 2026-11-21).
  evidence: Since Story 5.7 every 412 carries the item's current ETag (Owner Decision 4: conflict metadata, not an authorization to retry). A wrapper that retries blindly on 412 would bring back a discarded draft without the editor seeing the current content (review row 7). Fastify parses a body before the Discard handler, so `application/json` with an empty body gets 422 (review row 2, pinned by a test).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: Any future `content_item` write path other than Discard that raises `edit_version` on an item without a Working Copy (for example a slug change, a live-reference edit or a revert) must clear `discarded_at` in the same UPDATE, or a later 412 will name an old Discard as the latest change.
  evidence: Story 5.7 review row 8 (unverified, no such path exists yet). Writes are still refused, but `reason` and `savedAt` would be wrong. Settled when the first such path is planned.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-discard-pending-changes-with-one-if-match-token-plan.md`
  summary: The 5.6 test "keeps the live revision row's hash across 20 random Saves" failed once during a Story 5.7 mutation run, and its cause is unknown.
  evidence: Story 5.7 review row 4. 0 failures in 30 isolated runs on PostgreSQL 17.12 (0/37 in total). Duplicate UUID segments explain only about 1 in 1,640 runs. To settle it, keep the output of the next failure. A concurrent second Vitest run against the same cluster (the preflight test briefly creates a foreign database) is one untested explanation.

## Story 5.4 (Project list with Content State)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-project-list-with-content-state-plan.md`
  summary: The story that owns the public Work index (see "Work index page" above) orders live Projects by PRD-H1 (FR-24) as the Owner interpreted it: Projects with an Owner-authored period before those without; ongoing Projects (no `end`) first; completed Projects by latest end month, then latest start month; Projects without a period by first-publish date, newest first (never shown); a deterministic final tie-break. Period and first-publish date come from the published content, never the CMS Working Copy.
  evidence: Story 5.4 Owner Decision 3 (2026-11-21, Q2 A and Q3 A). Not built in 5.4: its ticket criterion 2 was amended to the CMS last-saved order (Decision 2), and no public ordering SQL or test was added.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-project-list-with-content-state-plan.md`
  summary: The CMS Projects list story uses `GET /api/projects` as served: already sorted by last saved (items without a Working Copy last, ties by id), with no `ETag` (open the item to get one). A clean Published Project has `savedAt: null`; the List table shows that as no last-save value and never substitutes another date.
  evidence: Story 5.4 Owner Decisions 2 and 4 (2026-11-21). The CMS list UI is out of scope for 5.4.

## Story 5.8 (Publish-readiness check)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-publish-readiness-check-for-the-publish-tier-plan.md`
  summary: Publish (9.5) validates with `checkProjectPublishReadiness` from `apps/api/src/domain/publish-readiness.ts` and writes no publish-tier check of its own. Inside the Publish transaction it first compares `If-Match` with the locked row, then calls the check (without the `schema` argument) on the Working Copy read under that lock, and only then applies its further business rules (the NDA/Commercial 409 and the rest of AD-10). On `ready: false` it rolls back and answers `sendValidationProblem(reply, issues)`. `ready: true` is not an NDA clearance.
  evidence: Story 5.8 Owner Decision 6 (2026-11-21). Not called in 5.8: no Publish route exists. A check on a Working Copy read before the lock could approve content another Save has since replaced.

## Story 5.9 (Refactor sweep)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-refactor-sweep-plan.md`
  summary: The Story 5.6 handoff on `ACCESS SHARE` on `published_revision` versus a future migration's lock order now has its first known owner: Story 9.5 (Publish), whose expand migration adds the `published_revision` snapshot columns and grants (see the Story 5.5 entry). Its plan owns the lock-order check the Story 5.6 entry describes. The Story 5.6 rule still applies to any earlier migration that locks `published_revision` or `content_item`, such as story 9.2's publication, lane and outbox tables.
  evidence: Story 5.9 disposition matrix row D3; Story 5.6 review triage rows 9 and 19; Story 5.5 Owner Decision 1. Still unverified: no such migration exists yet.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-refactor-sweep-plan.md`
  summary: Epic 5's separate "staging-verified" criterion (deployed through epic 4's pipeline, unauthenticated smoke checks answering 401 before lookup) has a proposed owner: story 4.5 (main workflow: expand-only migrate, deploy api and cms, smoke tests), whose verify names 401/404 on protected routes. Epic 5's criterion is 401 before lookup, so the 4.5 smoke set must include an unauthenticated request for a nonexistent Project id that expects 401, never 404. The PO adds the link to the ticket tree. Epic 5 is implementation-complete, not staging-verified: the external gate has not run.
  evidence: Story 5.9 Owner Decision 6 (2026-11-22) and matrix row D13; `epic-project-content-api.md` ("linked when epic 4 is planned"); epic 4 `tickets.toml` entry 5.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-refactor-sweep-plan.md`
  summary: The pg-pool acquire timeout (Story 5.3 entry: 500 `internal_error` instead of a retryable 503 under pool saturation) is an accepted, non-blocking limitation, documented in README "Known limits". No story, contract, ProblemCode or error mapping is added; the acquire error fires when every pool slot stays taken for 5 s, whether by busy connections or by connection attempts still hanging on an unreachable database, and neither it nor the new-connection timeout error (`Connection terminated due to connection timeout`) carries a SQLSTATE or is a lock wait, so neither is mapped to `lock_timeout`, and never by message text. A connection pooler does not by itself fix the classification. Revisit when real production load or concurrent-session behaviour makes it significant, for example in epic 4 deployment capacity planning or epic 8 CMS concurrency work.
  evidence: Story 5.9 Owner Decision 4 (2026-11-22, Option A) and matrix row D15; `pg-pool@3.14.0/index.js:216-225` (the queue timer: a bare `Error` with no `code`) and `:250-277` (the new-connection timeout).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/tickets/story-refactor-sweep-plan.md`
  summary: The Story 1.7 handoff on the first PostgreSQL function and `IDENTITY ALWAYS` column is resolved for the functions `0003` and `0004` create, which revoke `EXECUTE` from `PUBLIC`, and the `Generated<Int8>` typing of `content_item.id` was triaged in Story 5.2 (review row 3, rejected: no code writes `id` and PostgreSQL refuses it). The obligation stays for later functions: `0001_baseline.sql` sets default privileges for tables and sequences only, so `EXECUTE` on any new function still goes to `PUBLIC`, and every later migration that creates a function must revoke it, notably a `SECURITY DEFINER` function (one of the live-slot write options handed to the first reference-bearing story). Existing entries are not edited.
  evidence: Story 5.9 matrix row R10; `apps/api/migrations/0003_project_save.sql:43`, `0004_published_revision_storage.sql:101`; Story 5.2 review triage row 3.

## Story 6.5 (Complete Project page composition)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-complete-project-page-composition-plan.md`
  summary: The Work index story adds the level nav's Work cell (L1). The Project page passes its ancestors from `apps/site/app/en/work/[slug]/page.tsx`; that story adds `{ ref: { kind: "work_index", locale }, label: "Work", level: 1 }` after Home, and the compact form's parent becomes Work. `LevelNav` already renders any number of ancestors (those above the parent appear on the desktop form only).
  evidence: Story 6.5 Owner Decision 1 (2026-11-27, 1A): the level nav is "L0 Home › L2 ‹title›" until a Work index page exists, so no link points at a page that is not built.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-complete-project-page-composition-plan.md`
  summary: Story 6.6 (locale routing) removes the `home` interim from `siteRouteHref` in `apps/site/app/site-addressing.ts`, so `home` resolves through `routePath` to `/en/` like every other kind, and updates `site-addressing.test.ts` and the `ANCESTORS` href in `e2e/site/project-page.spec.ts`.
  evidence: Story 6.5 Owner Decision 1 (2026-11-27): Home resolves to `/` (today's Homepage) until 6.6 serves `/en/`; it is the one recorded exception to "every RouteRef resolves to its canonical AD-8 path".
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-complete-project-page-composition-plan.md`
  summary: The story that adds link nodes to the rich-text schema also adds the render-time link-scheme recheck (only allowed schemes become an `href`; anything else renders as text), with hostile-scheme fixtures and tests. Until then rich text has no link nodes (AD-18 R5), and link-like text such as `javascript:alert(1)` renders as plain text, never as a link.
  evidence: Story 6.5 Owner Decision 3 (2026-11-27, 3A): no URL helper or link renderer is added in 6.5; criterion 2 is proved as "link-like text never becomes a link" on `fixture-complete-project`.
  resolved: 2026-12-15, story 8.3 (D17 adds link marks): `isAllowedLinkHref` (contracts) gates both Save and the public renderer (`packages/public-ui` RichText), with hostile-scheme unit tests; built, not yet merged.

## Story 6.6 (Locale routing L1 and localized not-found pages)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-locale-routing-l1-and-localized-not-found-pages-plan.md`
  summary: The locale-less `/` declares its canonical URL as the relative `<link rel="canonical" href="/en/">` (`apps/site/app/(locale-less)/layout.tsx`). Once the production origin exists, epic 18 (SEO metadata: absolute canonicals, hreflang, sitemaps) makes it absolute, for example through `metadataBase`, together with the other SEO metadata.
  evidence: Story 6.6 Boundaries: "SEO metadata beyond the required canonical, sitemaps, hreflang (epic 18)" is out of scope, and no production origin is decided yet (host decision record, 2.11).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-locale-routing-l1-and-localized-not-found-pages-plan.md`
  summary: The Story 6.5 entries above name files 6.6 moved or changed. The `home` interim is removed (`siteRouteHref` is `routePath` for every kind, `site-addressing.test.ts` and the e2e ancestors resolve Home to `/en/` and `/uk/`). The Project route now lives at `apps/site/app/[locale]/work/[slug]/page.tsx`: the Work index story adds the Work cell (L1) there, labelled from `apps/site/app/dictionaries.ts` in both Locales.
  evidence: Story 6.6 Code Map and Tasks ("remove the interim"; "Delete `app/layout.tsx`, `app/page.tsx`, `app/en/`").
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-locale-routing-l1-and-localized-not-found-pages-plan.md`
  summary: On the real host, check that `/404`, `/en/404`, `/uk/404` (extensionless and with a trailing slash) and `/en/404.html`, `/uk/404.html` never answer 200 with a not-found body, and decide whether the not-found bodies carry `noindex` (epic 18).
  evidence: Unverified (Story 6.6 review finding 7). The local static host serves only exact files and directory indexes, but Cloudflare Pages may serve `en/404.html` at the extensionless `/en/404` with 200. Only a real-host request in 4.4, 9.17 or 9.13 settles it. No 404 body contains `noindex` today.

## Story 6.9 (Refactor sweep)

Every Epic 6 deferred finding (F1–F16), with its disposition and owner (Story 6.9 Design Notes, Owner Decision D6). Existing entries above are not edited.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-refactor-sweep-plan.md`
  summary: Disposition of the Epic 6 deferred findings.
  - **F1 `/favicon.ico` 404** (SP-F2 finding, Spike 6.8): **fixed** in 6.9. `apps/site/app/favicon.ico` is the MC signal plate (16, 32 and 48 px PNG-in-ICO); the export serves it with `image/x-icon`, every page links it, and a `@cross-engine` e2e test checks it under the emulated CSP. Owner visual approval at 16 and 32 px is a documented manual check in the 6.9 plan.
  - **F2 Work index** (Story 6.4 Decision Q1, entry "Work index page" above): **new-story candidate for the PO**, not implemented in 6.9 (D6). R1's Work navigation stays open until it lands. **Resolved by story 13.2** (`/<locale>/work/`).
  - **F3 Work cell** (Story 6.5 entry above: the level nav's L1 Work cell; Story 6.4: the header Work nav cell): goes into the F2 story. **Resolved by story 13.2.**
  - **F4 order** (entry "Work index page" above: Projects newest first): goes into the F2 story. **Resolved by story 13.2** (the Work order, applied by the API export).
  - **F5 header row 2** (Story 6.7 Owner review: mobile row 2 holds only the Language Switch while Work, Profile and Theme are absent; review note on a latent overlap between the switch and page cells in that row): goes into the F2 story, which adds the first page cell to row 2. **Resolved by story 13.2** (row 2 holds the cells, then the switch, each in its own grid area).
  - **F6 zero-Projects export** (Story 6.1 entry above): epic 9 (9.15, with 9.17's empty-live-set preflight), unchanged.
  - **F7 Story 6.1 criterion 1 wording** (entry above): resolved 2026-11-13 by the Owner.
  - **F8 the `home` interim in `siteRouteHref`** (Story 6.5 entry above): resolved by Story 6.6 (Story 6.6 entry above).
  - **F9 link-scheme recheck** (Story 6.5 entry above): the future story that adds link nodes to the rich-text schema, unchanged.
  - **F10 absolute canonical link** (Story 6.6 entry above): epic 18, once the production origin exists. **Resolved by story 18.1** (`SITE_ORIGIN`, a build setting).
  - **F11 real-host 404 status and `noindex`** (Story 6.6 entry above): the real-host checks in 4.4, 9.17 and 9.13; `noindex` is epic 18. **Resolved by story 18.1** (D5): the not-found bodies carry `noindex` and name no canonical, so `/en/404` may keep answering 200 on Pages; unknown paths answer 404.
  - **F12 intermittent font-swap CLS below 0.1** (SP-F2, Spike 6.8): accepted by the Owner on 2026-11-28, no change.
  - **F13 VoiceOver language** ("GitHub" and "LinkedIn" spoken with the Ukrainian voice on Ukrainian pages, Story 6.7 VoiceOver record): accepted by the Owner on 2026-11-28 as non-blocking, no change.
  - **F14 Firefox no-JS row without stored `uk`** (Story 6.6 Decision and review row 4): Playwright's Firefox hangs when seeding `localStorage` into a JavaScript-disabled context, so that one SP-7 row runs without stored `uk` on Firefox; with no script running, the stored value cannot change the result. Accepted by the Owner on 2026-11-28 (Story 6.6 plan, review row 4), no workaround.
  - **F15 rejected low review findings** (the Review Triage Logs of the Epic 6 story and spike plans): kept as rejected with their original reasons; nothing reopened.
  - **F16 theme head script and visual no-flash check** (SP-F3 downstream note, Story 6.6 Decision 1): epic 17. **Resolved by story 17.1**: the script is in every document of both apps, and `e2e/site/theme.spec.ts` and `e2e/cms/theme.spec.ts` sample the ground on every animation frame from the first (a paint before the first frame callback is not seen).
  evidence: Story 6.9 plan, Design Notes "Deferred findings" and Owner Decisions D5 and D6 (2026-11-29).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-refactor-sweep-plan.md`
  summary: Live CI evidence for the docs-only skip of the Browser and accessibility job (D3) is deferred (Owner Decision D8). No standalone docs-only PR is created to demonstrate it; `tooling/ci-scope.test.mjs` verifies the classifier. The first naturally occurring docs-only PR after 6.9 merges records its CI run ID here: the Browser and accessibility job green with its setup and test steps skipped and the reason in the job summary, and the other six jobs run as usual.
  evidence: Story 6.9 Owner Decision D8 (2026-11-29). This never blocks 6.9 `done`. Run ID: not yet recorded.
  resolved: 2026-12-22, obsolete: the Browser and accessibility job left CI (Owner Decision 2026-12-22, AD-20).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/tickets/story-refactor-sweep-plan.md`
  summary: Remove the now-unused `#tokens` subpath import from `packages/public-ui/package.json` and its mention in the CLAUDE.md "Imports" rule, or keep it with a stated reason.
  evidence: Story 6.9 review finding 7. Dropping the root `tokens` re-export from `packages/public-ui/src/index.ts` removed its only importer; `git grep "#tokens"` now finds only `package.json:15`, CLAUDE.md and history. The fix edits CLAUDE.md (agent context), so it is deferred, not patched.

## Story 9.5 (Publish transaction)

Existing entries above are not edited. Settled by 9.5: the Story 5.5 entry on Publish's grants, snapshot columns and slug format (`0006`); the Story 5.7 entry on the `published` 412 and `discarded_at` (Publish never sets it; the Discard → Save → Publish test exists); the Story 5.8 entry on calling `checkProjectPublishReadiness` under the row lock; the Story 5.9 entry on the lock order of the migration that changes `published_revision` (`0006` locks `content_item` first, and a Save waiting on a row lock while it runs completes, on PostgreSQL 18 and 17).

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-publish-transaction-revision-slug-nda-commercial-block-and-v-plan.md`
  summary: Since `0006`, `portfolio_api`'s column grants allow writes that only the application keeps it from making outside Publish: inserting a revision for a Draft, re-pointing an Unpublished item at an older revision without a new one, clearing a live pointer (where LC-1 allows), setting `first_published_at` on a Draft, raising `content_version` without a Publish, and reserving slug rows. Column grants cannot restrict values; the database still enforces the same-item pointer, LC-1, LC-2, the write-once `first_published_at`, the monotonic `content_version`, the slug format and revision immutability. Revisit when a second live-state writer arrives (Unpublish 12.1, Delete 12.3, the reference-bearing story): a `SECURITY DEFINER` function owning live-state writes is the plan's rejected alternative.
  evidence: Story 9.5 check-beyond matrix in `lifecycle-schema.integration.test.ts` (rows now `ok` for `portfolio_api`) and the per-role matrix in `publish-schema.integration.test.ts`; plan "Not chosen". `seedProject` now succeeds as `portfolio_api`.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-publish-transaction-revision-slug-nda-commercial-block-and-v-plan.md`
  summary: Handoffs from Publish. The export (9.6) reads a revision's `available_locales`, `slug` and `nda_effective_sensitive`, and `site_state.content_version` as the desired version; each live item's `live_content_version` names the version its revision went live at. The CMS Publish flow (9.12) handles `409 nda_publish_blocked` (no content in the response), `409 conflict` (nothing saved), `422` with `errors`, and every 412 reason including `published`, never retrying a Publish automatically with a 412's `ETag`, and sends Publish without a body or `Content-Type`. Unpublish (12.1) keeps `first_published_at` (the write-once guard refuses any change) and may keep `live_content_version` when it clears the pointer (the CHECK is one-directional). AD-21's post-restore step may raise `content_version` by any amount; the guard only refuses a decrease.
  evidence: Story 9.5 plan Design Notes "Future compatibility"; `0006_project_publish.sql` header; README "Publish (owner)".
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-publish-transaction-revision-slug-nda-commercial-block-and-v-plan.md`
  summary: Beyond the writes already listed for `0006`'s grants, `portfolio_api` can also set `first_published_at` on a Draft (a permanent false Unpublished state under the write-once guard), set `live_content_version` to any value not tied to `site_state`, raise `content_version` to the bigint maximum (every later Publish then fails, and only DDL can recover it), or insert a second slug row or a revision with `revision_no = 2147483647` for an item (every later Publish of it answers 500, and the API cannot delete either row); decide before Launch whether to harden, e.g. `CHECK (first_published_at IS NULL OR live_content_version IS NOT NULL)` if 12.1's Unpublish keeps `live_content_version`, or a narrower write path.
  evidence: Story 9.5 independent high-risk review, triage row 7; the grants are exactly criterion 13's, and the application never makes these writes; each needs a compromised or buggy API process.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-render-model-builder-for-project-in-the-api-domain-plan.md`
  summary: Handoffs from the render-model builder to Preview (8.8) and the export (9.6), as decided by the Owner on 2026-11-30.
    - **Input precondition (accepted).** The builder supports ordinary JSON-shaped stored data only: values as `pg` returns them from PostgreSQL, or from an equivalent validated JSON boundary. It does not support arbitrary JavaScript objects, getters or Proxies, and adds no ordinary-object guard or catch-all.
    - **9.6 diagnostic security.** Builder refusal paths, governance details, raw validation errors and source content never appear in public export responses, public build logs or CI logs. Outside authorized diagnostic contexts the export gives generic failure information. 9.6 refinement finalizes the exact export error contract.
    - **8.8.** Authorized CMS Preview may use the sanitized field paths and issue codes as appropriate.
    - **Both.** A built model is not a publication authorization (D4); a Commercial model implies the NDA flag is set.
  evidence: Story 8.7 independent security review (triage rows 4–9) and the Owner Technical Review in the 8.7 plan.

## CI performance initiative (2026-12-02, outside BMAD)

- source_plan: none (Owner-approved CI performance proposal, 2026-12-02; README "CI performance budgets")
  summary: PostgreSQL integration file parallelism (proposal R3), deferred by the Owner. The suite keeps running one file at a time (`fileParallelism: false`). To parallelize, `apps/api/src/adapters/db/migrator.integration.test.ts` (its harness-refusal test creates an unexpected database and changes `portfolio_api`'s CREATEDB attribute, both cluster-wide) would run alone first, and the other files at 2 workers.
  evidence: LOCAL measurements on 2026-12-02 (macOS, Docker Desktop, PostgreSQL 18.6 container), at main `3c449b8`, 484 tests: serial `pnpm test:integration` 37.1 s; the 13 other files with `--fileParallelism --maxWorkers=2` 15.0 / 15.2 / 15.2 s, all passing in 3 runs; the migrator file alone 8.5 s; so about 24 s in total (about −35%). At `--maxWorkers=4` two of three runs failed with `Connection terminated unexpectedly` in up to 7 files (54 tests in one run); PostgreSQL logged no crash or termination, and client connections peaked at 22 of 100. The cause is unresolved and not established; it was not investigated further. CI then ran the test step in 30–72 s (342 tests at story 6.9, 484 at 9.6), about 16–20 s of it deliberate 2 s `lock_timeout` waits.
  decision: 2026-12-02, Owner. Deferred: integration jobs are not on the CI critical path, and the four-worker failure does not justify more investigation or complexity now. Revisit when integration becomes a demonstrated CI bottleneck (a sustained test step well above the ~60 s budget, or integration on the critical path); find the four-worker failure's cause before enabling any parallelism (Story 6.9 D2: investigate concurrency failures as isolation, never retry).
- source_plan: none (CI performance initiative)
  summary: Hosted CI evidence for the `backend` and `frontend` scopes and for PR cancel-in-progress is pending, as is the docs-only evidence of the Story 6.9 D8 entry above, which now takes the job-level form in README "Change scope". No experimental PR is created. The first natural PR of each kind records its run ID here, with the jobs and steps that README table says it skips shown as skipped and the rest green; a PR that gets a newer commit while its run is in progress records the cancelled older run. Until then, `tooling/ci-scope.test.mjs` and `tooling/ci-workflow-wiring.test.mjs` cover the classifier, the job and step conditions and the concurrency group.
  evidence: Run IDs: not yet recorded.
- **Closed**: 2026-12-03, Owner. R1 (one browser job per engine), R2 (`scope` job) and R4 (PR-only cancel-in-progress) merged in PR #43 as `044d575` on 2026-12-02. The PR run `46939683188` (head `934789e`) and the post-merge push run `46946708649` (`044d575`, scope `full`) each passed 10 of 10 jobs. Wall time, from the first job's start to the last job's end, fell from a median of 273 s (229–313 s) over eight baseline runs to 181 s in both runs. Coverage is unchanged: browser and axe tests 139 / 68 / 68 (Chromium / Firefox / WebKit), 484 integration tests on each of PostgreSQL 17 and 18, plus the secret scan, dependency audit, public bundle and Tokens jobs. The trade-off is that each engine job repeats setup, so billed minutes rose from 13–16 to 21 on the PR run and 19 on `main`. GitHub's 2026-12-02 "Incident with Webhooks and Actions" delayed the push event, so the post-merge run started about 21 minutes after the merge; the workflow and trigger were unchanged. Branch `ci/performance-optimization` was deleted locally and on the remote once both of its commits were confirmed in `main`. R3 stays deferred (entry above), and the soft budgets in README "CI performance budgets" are unchanged.
  evidence: Baseline runs 46201227092, 46201764509, 46309253216, 46310008592, 46477979183, 46479202885, 46906117241 and 46907693677. Wall times measured from the jobs API; billed minutes are each job rounded up to a whole minute, summed.

## Story 3.1 SP-A3 (2026-12-07, review triage)

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/tickets/spike-sp-a3-group-1-are-the-security-context-and-session-token-unf-plan.md`
  decision: 2026-12-09, Owner (Simplification 2, D2). Addressed by design: credential management is CLI-only and the HTTP allowlist blocks `get-totp-uri`, `enable`, `disable` and backup-code generation in every session. Not verified until 7.1's endpoint-enumeration test shows them unreachable and the existing TOTP secret never returned.
  summary: Owner decision needed. The approved recovery allowlist exposes `/two-factor/get-totp-uri`, which returns the current TOTP secret, while `/two-factor/enable` refuses re-enrolment once TOTP is verified. A backup-code holder can therefore reach `owner` without AD-14's re-enrol/rotate/revoke, and better-auth 1.7.29 has no in-place recovery re-enrolment.
  evidence: better-auth 1.7.29 `dist/plugins/two-factor/totp/index.mjs:70-113` and `dist/plugins/two-factor/index.mjs:185`; triage row 12; evidence "Security finding for the Owner".
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/tickets/spike-sp-a3-group-1-are-the-security-context-and-session-token-unf-plan.md`
  summary: Story 7.11. Replay-guard properties not covered by the spike: cross-scope reuse (a code accepted in enrolment/recovery is accepted once more on sign-in), claim TTL and time-step keying (equal later codes falsely refused), and guard-miss side effects under lockout.
  evidence: triage rows 11, 13, 15; evidence atomicity review and 7.11 handover.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/tickets/spike-sp-a3-group-1-are-the-security-context-and-session-token-unf-plan.md`
  summary: Story 7.1/7.11. AD-14's 24 h absolute session lifetime and any context-age check are untested; the harness ran with the framework's 7-day default and tested idle staleness only.
  evidence: triage row 14; harness `results.json` session `maxAgeSeconds` 604800.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-cms-shell-on-the-api-origin-sign-in-sign-out-and-the-project-plan.md`
  summary: Make the technology names in `project-pending-changes.integration.test.ts` ("keeps the live revision row's hash across 20 random Saves…") deterministic and unique, instead of `randomUUID().split("-")`.
  evidence: PR #52 run 49386144077, Integration (PostgreSQL 18), first attempt: expected 200, got 422 at line 546; it passed on one re-run of the failed job, and PostgreSQL 17 passed. The suspected cause (not confirmed; the log has no response body): a v4 UUID's second segment can equal its third or fourth, and the contracts refuse duplicate technology names (case-insensitive) with 422. The file is unchanged since a8156ee. The Owner accepted it as a suspected pre-existing flake on 2026-12-14.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-cms-shell-on-the-api-origin-sign-in-sign-out-and-the-project-plan.md`
  summary: The exported `<title>` of the CMS root `/` is "Sign in" without the " – Portfolio CMS" suffix until hydration sets it, because Next.js applies a layout's title template only to child segments, not to a page in the layout's own segment.
  evidence: The staging `GET /` after the 9b34213 deploy returned `<title>Sign in`, while `/projects/` returned `<title>Projects – Portfolio CMS`. Cosmetic; the hydrated title is correct, and the e2e tests assert it.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-cms-shell-on-the-api-origin-sign-in-sign-out-and-the-project-plan.md`
  summary: Suspected flaky test, `apps/api/src/cli/owner-admin.integration.test.ts`: "credential commands revoke every session first and last > backup-codes rotate: the old codes stop working, the new ones work; no session remains".
  evidence: `main` run 49397387478 (merge 00293f8), Integration (PostgreSQL 18), first attempt: `ownerSession` threw "sign-in failed: 401" (owner-fixture.ts:183, from the test at line 374). One approved re-run passed, and PostgreSQL 17 and the PR #53 run passed. The test is unchanged since 0e8e8d2, and PR #53 changed nothing under `apps/api`. Root cause not investigated; the logs do not establish one.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-conflict-handling-pending-changes-and-discard-in-the-editor-plan.md`
  summary: Before Story 8.8, refine the CMS background (Owner, 2026-12-17). Add a subtle static technical grid on the CMS ground and a restrained radial glow behind the authentication cards. Keep solid surfaces for forms, editors, the sidebar and dialogs. CSS only, with no animation, JavaScript or new assets. Light-theme support comes in Story 17.1 and final refinement in Story 17.2.
  evidence: Requested at the Story 8.5 approval as the next session's first item; explicitly not implemented in 8.5.
  resolved: 2026-12-19, Owner visual approval on the local review build (sign-in, Projects list, Project editor), intensities as built. The `cms.ground` mixin (`apps/cms/styles/_cms.scss`): the 80px grid mixed from `line` (sign-in 35%, the shell, session loading and the unreachable state 20%) and, on sign-in only, a radial glow mixed from `data` (8% peak) behind the card; dropped under forced colours and `prefers-contrast: more`. DESIGN.md "CMS visual register" updated. Format, lint, motion lint, tokens check, CMS build and the 34 `cms-chromium` tests passed. Not yet merged; it goes into the Story 8.8 PR as its own commit.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-profile-homepage/tickets/story-profile-singleton-on-the-content-lifecycle-plan.md`
  summary: Experience entries with Employer Disclosure and NDA flags, primary expertise, grouped Skills and optional Education in the Profile, now Story 13.3.
  evidence: Owner decision 2026-12-19 at the 13.1 planning checkpoint: the plan was about 3,050 tokens, so 13.1 keeps the Profile lifecycle, identity, Homepage fields and contacts end to end; 13.2 now follows 13.1 and 13.3.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-profile-homepage/tickets/story-identity-first-homepage-work-index-and-profile-page-plan.md`
  summary: The 13.2 entry in `epic-profile-homepage/tickets/tickets.toml` still describes the Homepage as "hero, readout bay, featured content"; featured content moved to 14.3 (Owner decision D1, 2026-12-20), so the ticket text should be brought in line by the Owner or the PO.
  evidence: Found by the 13.2 quick review (triage row 10). The plan and the code follow D1; bmad-build never writes ticket files.
  resolved: 2026-12-21, at the Owner's request; the 13.2 entry now states the approved scope (featured content 14.3; the compact header, Header menu and mobile header keyboard order 17.2).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-profile-homepage/tickets/story-identity-first-homepage-work-index-and-profile-page-plan.md`
  summary: Minor test-reliability follow-up (Owner, 2026-12-21): make the 390 px step of `e2e/cms/profile.spec.ts` "a skill row keeps its labels, inputs and actions aligned whatever feedback sits under a name" deterministic, measuring both inputs in one `evaluate` after the resize settles, without weakening the assertion.
  evidence: PR #63 CI run 50888748778, attempt 1: the step read the Ukrainian input about 150 px above the English input's bottom (the page reflowed between two `boundingBox()` calls after `setViewportSize`); attempt 2 passed unchanged, and every local run passed. It failed again in the `main` run of the 13.2 merge (50890999208, attempt 1) with the same numbers (3581 against 3728, a scroll of about 155 px between the two reads, likely the CMS reacting to the resize: the mobile action bar's re-measure or the focused field scrolled into view), so it fails in roughly two of three CI runs and blocks the staging deploy until re-run. The test predates 13.2 (13.3 refinement) and 13.2 does not touch it.
  planned: Owner approval 2026-12-21: fix it in the next PR (Story 14.1's) as a separate, focused commit, addressing the measurement and layout synchronization without weakening assertions, arbitrary delays or retries; this entry stays open until the fix is verified.
  resolved: 2026-12-21, Story 14.1. The step reads both inputs' `getBoundingClientRect()` in one `group.evaluate`, so a scroll cannot fall between the two reads; both assertions are unchanged, with no delay or retry. 20 of 20 targeted local runs passed (`--repeat-each=20`, one worker). The failure had only ever appeared in CI; there the test passed on the first attempt in both the PR #64 run (50901364806) and the `main` run of its merge 6ad77a0 (50902790112).
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-case-studies-adrs/tickets/story-rich-text-as-a-markdown-subset-plan.md`
  summary: Describe the Work index row's persistent "→" (`signal-text`, the lead's right edge, the whole lead as one link, one underline cue for hover, keyboard focus and press) in DESIGN.md "Work index row" and its `work-row` tokens; it fits Story 17.2's DESIGN.md drift pass.
  evidence: Found by the 14.1 quick review. DESIGN.md lists only the period, Evidence Label, title, summary and availability, while the refinement the Owner approved on 2026-12-21 adds the arrow in `WorkIndex.tsx` and `WorkIndex.module.scss`. Documentation only.
  resolved: 2026-12-24, Story 17.2 (4be2c37). DESIGN.md "Work index row" describes the arrow, and "Interactive states" its hover, focus and press.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-case-studies-adrs/tickets/story-case-study-sections-and-public-adr-pages-on-project-plan.md`
  summary: Minor test-reliability follow-up (Owner, 2026-12-22): find out why `apps/api/src/cli/owner-admin.integration.test.ts` "password set: the old password stops working, the new one works; no session or stamp remains" can fail, and make it deterministic without retries, weaker assertions or a change to the authentication implementation.
  evidence: One failure, in the first local full gate on Story 14.2's final code, while a build ran beside the suite: `ownerSessionWithCode` threw "sign-in failed: 401". The file then passed alone (25 of 25) and the whole suite passed (650 of 650) on the same code; 14.2 does not touch the test or its fixture. Suspected, not reproduced or confirmed: `twoSessions` takes the previous TOTP step's code before the password sign-in, so a 30 s step boundary in between would leave it outside the accepted window.
  resolved: 2026-12-25, with the entry "An Owner sign-in integration test fails intermittently (TOTP)" below: the suspected cause was confirmed and removed.
- source_plan: none (Owner request at the closure of Story 14.2, 2026-12-22)
  summary: Small standalone UX refinement for the next development session, before the next story and not a new BMAD story: in-page section navigation in the CMS Project and Profile editors, so the Owner can jump between the sections of these long forms.
  requirements: fits the existing CMS layout; stays accessible while scrolling; works on desktop and mobile, with the sidebar collapsed too; clearly marks the current section without layout shifts; accounts for sticky headers and action bars; preserves unsaved form state; works the same in Light and Dark; reuses existing navigation patterns and components where practical.
  open: exact placement and interaction design, to be decided in that session. Nothing is implemented.
  resolved: 2026-12-22, Owner approval of the implementation and the visual result. One list of the sections on the page: under the nav column's items from 1280px, behind an icon in the left gutter while the column is hidden, and behind [Jump to section] in the action bar below 1280px (DESIGN.md and EXPERIENCE.md "Section navigation"). On phones the action bar is two rows with the status beside Save, replacing the 2026-12-21 rule that put the status above the buttons. Accepted limitation: at 320px, while the bar also shows a reason, it exceeds the sticky budget and sits in the flow.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-media/tickets/story-media-upload-and-processing-plan.md`
  summary: README "Check it locally" (Staging): the `docker run` recipe for the API image does not start, because it lacks required variables.
  evidence: Found in Story 15.1, not caused by it. `production.ts` has required the sign-in variables since story 7.1 and more since, and `MEDIA_BUCKET` since 15.1; the recipe passes only `DATABASE_URL`, `API_COMMIT_SHA` and `EXPORT_CREDENTIAL_SHA256`.
  resolved: 2026-12-23, in the README simplification. The new recipe was run: the container starts and the smoke checks pass.
- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-media/tickets/story-media-upload-and-processing-plan.md`
  summary: Infrastructure hardening, before any real media is uploaded to staging (Owner, 2026-12-23): remove or narrow the project-level Editor role of the default compute service account in the staging project.
  evidence: Found while verifying `provision.sh media`. The role predates Story 15.1 (Google's default) and is the project's only Editor binding. Google gives a project's Editors access to every new bucket, so that account can read, write and delete media objects. Nothing deployed uses it (the API runs as `api-staging`), and it has no user-managed key. Check that nothing depends on the role before removing it.
  update: 2026-12-26, Owner: staging is decommissioned in Story 19.4, which ends this. Until then it stays open and staging gets no real media. Production is provisioned without the role (19.1).
  resolved: 2026-12-29, Story 19.4: staging's Google Cloud project is deleted.
- source_plan: none (Owner request at the merge of Story 15.1, 2026-12-23)
  summary: Separate pre-launch review of the six development-only advisories that `pnpm audit:deps` reports, by the process in `docs/dependency-review.md`; five of them are not in its review log yet.
  evidence: `main` run 51198488441 and `pnpm audit` on 2026-12-23. None is in the production graph, and none came with Story 15.1. `cross-spawn` 7.0.6 (through ESLint and others): GHSA-ghv9-86vm-4v8m critical (fixed in 7.1.0), GHSA-m6qr-m48x-3xhh high (7.1.0), GHSA-w3gc-668g-rf8f high (7.1.1), all command or argument injection on Windows. `vite` 8.3.6 (through Vitest): GHSA-p4f5-76q4-ffq7 critical (8.3.7), remote code execution through a development server exposed to the network. `minimatch` 10.2.6 (through typescript-eslint and others): GHSA-c859-jr93-m5j4 moderate (11.0.8), and GHSA-g3hv-75wg-m249 moderate (11.0.1), already accepted until 2027-02-14.
- source_plan: `tickets/epic-backups-restore/tickets/story-backups-restore-rehearsal-and-the-ops-runbook-plan.md`
  summary: Ticket 11.7 in `tickets.toml`, and the backups epic, still describe a nightly dump, a 26-hour alert and storage the job can never delete from.
  evidence: The approved plan and AD-21 (2026-12-23) say every 12 h, 15 h, and protection of dumps for the first 30 days. Build does not write ticket files; update the wording when the story is closed.
  resolved: 2026-12-23, at the closure of 11.7: both texts corrected.
- source_plan: none (Owner decision at the closure of Story 11.7, 2026-12-23)
  summary: Preparatory fix for Story 15.2, in its own commit on the 15.2 branch before the story itself: the CMS file-name check refuses about 1 random Next.js build id in 64. No separate story, ADR, CI job or BMAD workflow.
  evidence: `main` run 51249488329, attempt 1, "Build regression": `CmsStaticError: unsafe file name: "_next/-vc4oLcI80xiyM15M4uRu"`. Next.js names a folder of the export after a random id of 21 characters that may start with `-`; `SAFE_SEGMENT` in `apps/api/src/adapters/http/cms-static.ts` does not allow it. The API runs the same check when it starts, so an image built with such an id would not start, and its deployment would fail while the old revision keeps serving. Make the generator (`generateBuildId` in `apps/cms/next.config.ts`) and the check agree, without allowing anything else new, and add a focused test with a fixed id that starts with `-`.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-media/tickets/story-media-in-builds-preview-and-backups-plan.md`
  summary: **Resolved (Owner, 2026-12-24).** After some `deploy-site` runs, requests to the staging site answered Cloudflare's 500, up to 79 s after the upload, on pages, images, JavaScript and fonts. **Strongly supported likely cause:** the superseded deployment was deleted within seconds of the switch, while parts of the edge still served it. `deploy-site` now waits 180 s before the deletion (PR #75, `a174bae`; AD-12). Seven sampled deployments with the wait had no error. The cause is inside Cloudflare and not proven, and Cloudflare guarantees no upper bound for the switch.
  evidence: |
    Observed on `portfolio-site-staging.pages.dev`, 2026-12-23, times in UTC. Every affected run ended in success, and every address answered normally afterwards.

    Story 15.2, one of its three publishes:
    - Run 51426089219: errors. Superseded deployment deleted 20:05:18, last error 20:06:29 (about 70 s), then 35 s without one.
    - Run 51428580565: none in the six minutes after it, sampled every 2 s. The same deletion step ran.

    Story 16.1, three of six deployments (five publishes and one rebuild by hand; before sampling, one copy of the 12 pages and their images, 26 when all pages answered):
    - Run 51450204146 (deploy job ended 22:12:20): one page and one image failed; both answered by 22:12:46.
    - Run 51452392380 (ended 22:24:18): four pages and five images in the first copy; two pages and three images at 22:24:46 to 22:24:51; five images at 22:25:00; none in three samples of all addresses from 22:25:13. So up to about 55 s.
    - Run 51453110512 (ended 22:28:01): two pages and one image in the copy at once after it; none in three samples from 22:28:20.
    - Runs 51449798138, 51450571642 and 51452024726: none seen, but copied only once each, so a short failure could have been missed.

    What the failures looked like: status 500 with Cloudflare's own "Internal Error" HTML page (21,269 bytes), without the site's headers; different addresses at each moment, some of them unchanged by the deployment. The 16.1 requests carried a cache-busting query, so they say little about answers served from the edge cache.

    Unconfirmed hypothesis: the step "Delete superseded deployments" (story 9.15) runs within seconds of the switch, so edge servers may still route to the deleted deployment. Against it: the same step ran after run 51428580565 without an error. Other causes at the host are not ruled out.

    **Diagnostic rebuilds, 2026-12-23 (Owner-approved).** Three `deploy-site` runs of unchanged `main` (`f67511f`), one at a time, with 23 addresses (HTML, unchanged media, JS, CSS, one font) read anonymously at about 12 requests a second, half of them with a cache-busting query, from before each run until three minutes after the deletion. 9,810 requests from one network, all but two through Warsaw. The build id in each page shows which deployment served it.

    | Run | Upload step ended | Superseded deployment deleted | First new page seen | Last old page seen | 500s |
    | --- | --- | --- | --- | --- | --- |
    | 51455734655 | 22:42:56 | 22:42:58.1 | 22:43:01.8 | 22:43:11.2 | 17 of 3,305 |
    | 51456567783 | 22:47:42 | 22:47:44.2 | 22:47:42.6 | 22:47:42.2 | 0 of 3,302 |
    | 51457390955 | 22:52:21 | 22:52:23.3 | 22:52:20.3 | 22:52:32.5 | 0 of 3,203 |

    Confirmed:
    - In the first run no request failed before the deletion; the first failing one was sent 0.5 s after it and the last 12 s after it. All fell while old pages were still being served, and one address could answer old, 500, old, new.
    - HTML (6), media (7), JavaScript (3) and a font (1) failed; no CSS request did. The assets were unchanged by the rebuild.
    - Every error was Cloudflare's own page ("Internal Error", "Runs on Cloudflare Pages"), with a `cf-ray` and without `cf-cache-status` or `age`.
    - The workflow verified the new version about 5 s before the sampling location saw its first new page: the check proves the switch where the runner is, not everywhere.
    - Over all runs on record, the last error came 79 s after the upload step ended (run 51426089219).

    Supports the hypothesis: the errors start with the deletion and end with the old pages; the workflow's root request just before the deletion answered normally in all 36 runs since the root became public; and in V1's switch (C4), where the old deployments were kept, all 400 requests answered 200.

    Does not prove it: in run 51457390955 old pages kept answering 200 for 9 s after the deletion, without an error. The deletion always followed the switch within seconds, so the switch itself is not ruled out. One reproduction in three, seen from one location. Cloudflare documents neither how long a switch takes to reach every server nor when a deletion is safe.

    **The wait (Owner, 2026-12-24).** `deploy-site` waits 180 s between its last check of the served site and the deletion: about twice the 79 s above, not a documented limit. It was merged as an experiment and is kept after the results below.

    **Seven sampled deployments with the wait, 2026-12-23 and 24,** the same method: the merge deployment and six rebuilds of unchanged `main` (`a174bae`), one at a time. 38,216 requests, every answer 200.

    | Run | Upload step ended | Superseded deployment deleted | Last old page seen after the upload | Requests |
    | --- | --- | --- | --- | --- |
    | 51460328455 | 23:14:22 | 23:17:24 | none | 5,602 |
    | 51462483362 | 23:22:19 | 23:25:21 | 17.0 s | 5,367 |
    | 51463735478 | 23:30:12 | 23:33:14 | 1.0 s | 5,544 |
    | 51465044336 | 23:37:55 | 23:40:57 | 43.3 s | 5,434 |
    | 51466297005 | 23:45:32 | 23:48:34 | 4.7 s | 5,358 |
    | 51467519979 | 23:53:18 | 23:56:20 | 4.8 s | 5,443 |
    | 51468702703 | 00:01:04 | 00:04:08 | 14.7 s | 5,468 |

    - The switch alone caused no error: in five of the seven runs old pages were served beyond the 2 s after the upload at which the old workflow deleted, and all 893 requests in those periods answered 200. In run 51455734655, without the wait, 17 of 158 requests in the same kind of period failed.
    - The late deletion caused no error, and no old page appeared after it.
    - Every run waited 180 s directly before the deletion, deleted one deployment, and found Access refusing `version.json` and the new deployment's own address.

    Limits: one network, and only Cloudflare's Warsaw and Kyiv locations. Seven clean runs could be chance, about 2% at the earlier rate of 5 in 12. A switch slower than the wait could still cause errors. If the 500s return, record the `cf-ray` ids and the old and new build ids first, and do not only lengthen the wait.

    Cost: a deployment queued behind another, and Staging smoke in the `main` pipeline, start about three minutes later. The new version is served, and the CMS shows Live, as before. The superseded deployment stays, behind Access, for those three minutes; if a run stops during the wait, until the next run.

    Implications for verified removal (12.1, 19.3; noted in their epics): the wait also holds back the deletion and the purge of a removal run; a 500 is never proof of removal, only a 404 is; one check from one place does not prove removal everywhere; a deletion the API confirms may not take effect at once (community reports, unverified), so per-deployment addresses stay behind Access.

- source_plan: `_bmad-output/initiative-portfolio-cms/tickets/epic-bilingual-discoverable/tickets/story-translation-status-and-tier-1-warning-plan.md`
  summary: An Owner sign-in integration test fails intermittently (TOTP). Resolve before the production launch (Owner, 2026-12-24); tracked in 19.2.
  evidence: |
    **Observed twice on 2026-12-24,** in `apps/api/src/cli/owner-admin.integration.test.ts`, each time `sign-in failed: 401` from `ownerSessionWithCode` and 790 other tests passing:

    - PR #80, run 51669832636, attempt 1: "totp enrol aborted after removing the factor", in its setup (`twoSessions`). Attempt 2, same commit, passed.
    - `main` at 5a713fa, run 51672123189, attempt 1: "totp enrol: a new factor", at `ownerSession(app, next, -1)`. It held back the staging deployment.

    PR #80 changes no authentication code. The two full local runs for this story that day passed.

    **Cause, first a hypothesis, then confirmed the same day.** The tests take the previous 30 s step's code (`codeFromUri(uri, -1)`) and only then sign in with the password. The API accepts one step either way, so a step boundary in between makes the code two steps old and refused. Confirmed with a temporary test of those steps: across a boundary 401, away from one 200, before and after. Counted back from the time each file ended, the failing tests ran at about 21:28:29.8 to 21:28:30.1 and 21:44:59.2 to 21:45:00.1 UTC: both span a boundary. Production sign-in is not at fault.

    **To resolve:** a deterministic fix in the test helpers (take the code after the password step, or wait out a boundary that is near), with every use of the `-1` offset in that file checked. No retries, no weaker assertion, no change to production authentication.
  resolved: |
    2026-12-25, standalone fix (branch `fix/totp-step-boundary`), tests only.

    - `owner-admin.integration.test.ts`: `Date` stands still during each test. The authenticator and the API run in one process and read the same `Date`, so no step can pass between taking a code and verifying it. Two new tests move that clock 1 ms over a boundary: the previous step's code is accepted before it and refused after it; the current step's code is accepted after it, once.
    - A second race of the same kind, found in the review, in the sign-in setup of `project-preview`, `profile`, `profile-featured` and `site-dispatch`: they computed the enrolment's code again afterwards, so a boundary in between made them sign in with the code the enrolment had claimed. The fixture's `recordedEnrolmentCode` now records the code as it is given.

    Checked by holding the tests over real step boundaries, between the code and its check and right after the enrolment: before the fix every affected test failed with `sign-in failed: 401`, after it all passed. No retry, no weaker assertion, no change to production authentication.
