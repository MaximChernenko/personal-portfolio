---
id: 5
type: story
title: "Publish transaction: revision, slug, NDA/Commercial block and versions"
parent: epic-publish-project
covers: [R1, R2, R3, R6, R9]
after: [5.5, 5.8]
refined: true
hitl: false
risk: high
---

# Publish transaction: revision, slug, NDA/Commercial block and versions

## Description

The Owner's Publish turns the saved Working Copy into an immutable live revision in one PostgreSQL transaction, or changes nothing and says why. It is the first entry of the epic's tracer (5 → 6 → 15 → 16 → 17): it gives the export endpoint (9.6) a live set and a desired `content_version` to serve, and gives Unpublish and Delete (12.1, 12.3) the revisions and slugs they act on. API only: no CMS screen, dispatch, export or site build.

## Requirements

1. **Publish makes the saved Working Copy the live revision** (R2, R3, R6)
   **Given** a Draft, or a Published Project with Pending Changes, whose Working Copy passes the publish tier and is neither Commercial nor marked NDA-sensitive, and a current ETag
   **When** the Owner sends Publish (`POST …/projects/:id/publish` with `If-Match`; no request body is read)
   **Then** one transaction writes a new published revision from the persisted Working Copy (body, governance, schema version, the item's next revision number, available Locales from the shared availability function, the effective-NDA audit snapshot and the item's slug), moves the live pointer to it, clears the Working Copy, raises `edit_version` by exactly 1 and `site_state.content_version` by exactly 1, and sets the item's `live_content_version` to the new `content_version`
   **And** the revision's `published_at` and the item's `first_published_at` come from the database clock; `first_published_at` is set at the item's first Publish only and never changed by a later Publish
   **And** every earlier revision of the item stays byte-identical
   **And** the response is 200 with the item as Read returns it (Content State Published, the new revision's content, `savedAt: null`) and the new ETag

2. **Publish needs a current If-Match** (R2, R6)
   **Given** any Project
   **When** Publish is sent without a usable `If-Match`, or with a stale ETag
   **Then** the API returns 428, or 412 with its reason (`restored` on a `db_epoch` mismatch; otherwise `saved_elsewhere`, `discarded` or `published` by the item's latest change), saved-at, saved-from and the current ETag
   **And** a malformed id returns 404 before any database call, and an unknown id returns 404

3. **Nothing to publish is refused** (R3)
   **Given** a clean Published Project (no Working Copy) and a current ETag
   **When** Publish is sent
   **Then** the API returns 409 `conflict`

4. **Publish-tier readiness gates Publish** (R2, R6)
   **Given** a Project whose Working Copy fails the publish tier, and a current ETag
   **When** Publish is sent
   **Then** the API returns 422 with the field errors of the existing publish-readiness check, run on the Working Copy read under the item's row lock; Publish adds no publish-tier rule of its own

5. **The MVP NDA/Commercial block** (R9)
   **Given** a Project whose Working Copy, or current live revision, is Commercial or has `ndaSensitive: true`, with a ready Working Copy and a current ETag
   **When** Publish is sent
   **Then** the API returns 409 with the new problem code `nda_publish_blocked`, and the response holds no content
   **And** a Project counts as sensitive when its own NDA flag is set OR it is Commercial; a Personal Project with `ndaSensitive` absent or `false` is not blocked

6. **Every rejection changes nothing, and the first failing check answers** (R2, R6)
   **Given** any rejection in criteria 2–5
   **When** it is returned
   **Then** the Working Copy, the live pointer, the item's revisions, the slug registry, `edit_version`, `content_version` and `live_content_version` are unchanged
   **And** checks run in the order malformed id 404 → 428 → unknown id 404 → 412 → 409 `conflict` → 422 → 409 `nda_publish_blocked`, as Save and Discard order theirs: a request failing two checks gets the earlier one

7. **The slug is assigned at first Publish, by one deterministic rule** (R1, R9)
   **Given** a Project published for the first time
   **When** the Publish commits
   **Then** its slug comes from the English title by the single `slugify` in `packages/contracts`, is inserted into the slug registry for the item in the same transaction and is recorded on the revision; the Working Copy never holds it
   **And** `slugify` is a pure function of the title: Unicode NFKD with combining marks removed; then the fixed folds ß→ss, æ→ae, œ→oe, ø→o, ł→l, đ→d, ð→d, þ→th, ı→i; then lowercase; then every run of characters outside ASCII `a–z` and `0–9` becomes one hyphen, with leading and trailing hyphens removed; an empty result becomes `project`
   **And** a base longer than the existing slug length limit (100) is cut at the last hyphen within the limit, or at the limit when it has none, leaving no trailing hyphen
   **And** the first candidate is the base; while a candidate is taken in the registry by any item or tombstone, the next is `<base>-2`, `-3`, … with the base cut by the same rule so the candidate stays within the limit
   **And** every slug matches the existing slug pattern and limit, which the database also enforces

8. **Later Publishes keep the slug** (R1)
   **Given** a Project that already holds a slug registry entry, whose English title has since changed
   **When** it is Published again
   **Then** the new revision records the existing slug, and no slug registry row is added or changed

9. **PostgreSQL guarantees slug uniqueness under concurrency** (R1, R9)
   **Given** never-published Projects with the same English title
   **When** they are Published concurrently
   **Then** two concurrent Publishes both succeed, with the base and `-2` in commit order; with more, each either succeeds with a distinct slug or gets 503 `lock_timeout` and changes nothing; never a 500 or a duplicate
   **And** uniqueness is enforced by the slug registry's primary key; a candidate that a concurrent transaction reserved first moves the Publish to the next candidate inside the same transaction; no check-then-insert without that key decides it

10. **A stale editor after Publish gets 412 published** (R2, R6)
    **Given** a tab holding the pre-Publish ETag, including after the sequence Discard → Save → Publish
    **When** it Saves, Discards or Publishes
    **Then** the API returns 412 `published` with the new revision's `published_at` and the current ETag, and writes nothing

11. **Races on one item publish exactly what was reviewed** (R6)
    **Given** one Project and one current ETag
    **When** a Publish races a Save, a Discard or another Publish sent with that ETag
    **Then** exactly one write succeeds and the others get 412 with their reason (or 503 `lock_timeout`), and any revision written equals the Working Copy at the ETag's `edit_version`, never a racing Save's content

12. **A failure inside the transaction rolls everything back** (R2, R6)
    **Given** a Publish that fails after its first write (forced in a test at the last write step), or an item whose working slot unexpectedly holds a content reference
    **When** Publish is sent
    **Then** the API returns 500 (503 `lock_timeout` for a lock wait), and the Working Copy, live pointer, revisions, slug registry and both versions are as before

13. **The database lets the API write only what Publish needs** (R6, R9)
    **Given** the expand migration applied
    **When** `portfolio_api` writes
    **Then** besides its existing Save and Discard grants (unchanged), it may insert published revisions (never their `id` or `published_at`) and slug registry rows, and update only `live_revision_id`, `first_published_at` and `live_content_version` on `content_item` and `content_version` on `site_state`
    **And** it is refused any `UPDATE` or `DELETE` of revisions or slug rows, any write to `db_epoch`, and any write to `content_reference`
    **And** for every role: a slug outside the slug pattern or limit is refused; `content_version` starts at 0 and never decreases; `first_published_at`, once set, never changes or clears; a live item always has a `live_content_version`

14. **The migration is additive and compatible with existing data and write paths** (R6)
    **Given** the current schema and API, on PostgreSQL 18 and on PostgreSQL 17 in its conditional job
    **When** the migration runs
    **Then** it adds no destructive step; Save, Discard, Read and List, their ETags, the Discard marker, revision immutability and the `edit_version` step behave as before; and a Save waiting on a row lock while it runs completes or times out with 503, never deadlocks
    **And** on a database that already holds published revisions it fails and changes nothing, rather than inventing snapshot values (every environment today has none: no Publish path existed, and production answers every Project route 401; deferred-work.md, Story 5.5, Owner Decision 1)

15. **Production keeps Publish owner-only** (R9)
    **Given** the production composition root
    **When** Publish is sent without an Owner session
    **Then** it answers 401 before any lookup, like every other Project route

## Constraints

- Tests (DoD item 2, lean strategy): one real-PostgreSQL integration test per failure path in the criteria, plus the success, slug, permission, race and migration tests, on PostgreSQL 18 and in the conditional PostgreSQL 17 job; unit tests for `slugify` and the sensitivity rule; no Playwright (no browser surface).
- Sensitivity is computed by one effective-sensitivity domain function that every gate uses (AD-9); no other code recomputes it.
- Every function the migration creates (for example a guard trigger's) revokes `EXECUTE` from `PUBLIC` (deferred-work.md, Story 5.9 entry on functions).

## Boundaries

- Not here: dispatch to `site-sync`, the `site_build` log (9.9) and `auto_rebuild_enabled` (9.18); the export endpoint and credential (9.6); the render-model builder (8.7); the CMS Publish flow, visibility status and the unsaved-changes block (9.12); the NDA checklist and `nda_confirmation` (epic 16); Unpublish and Delete (12.1, 12.3); the Launch Slug field and old-slug redirects (Launch); working- and live-slot reference machinery (the first reference-bearing story).
- Must not change: Save, Discard, Read and List behaviour and response shapes; the Project item contract (no slug in the item response); the Discard marker rules (Publish never sets `discarded_at`); the `edit_version` step trigger and revision immutability.
- Touch point: `packages/contracts` — `slugify` and the `nda_publish_blocked` ProblemCode, both expand-only; owner: this story.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies. Every criterion is CI-verifiable; this story names no manual check or external gate. Staging verification of publication is 9.13's.
- High risk (DB transactions, migrations and publication security): an independent review pass on the invariants and failure paths above.
- Owner Learning Summary: why one transaction plus `content_version` and `live_content_version` is enough for the site to follow later; how slug reservation stays unique and deterministic under concurrency; how the NDA block stays fail-closed.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/epic-publish-project.md, Requirements R1, R2, R3, R6, R9
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (transitions, LC-1..LC-4), AD-5, AD-6 (publish tier, availability function), AD-7 (live slot), AD-8, AD-9 (Gate, MVP block), AD-10 (Publish transaction, required tests), AD-15 (owner policy), AD-21 (post-restore `content_version`)
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, §4.6 Content State Transitions; FR-4; FR-29
- handoffs — _bmad-output/initiative-portfolio-cms/deferred-work.md, Story 5.5, 5.6, 5.7, 5.8 and 5.9 entries naming 9.5

## Notes

- Risk: high: a wrong Publish corrupts live content or makes NDA-sensitive content public.
- Check beyond the criteria: a property-based test over random Save, Discard and Publish interleavings in two tabs: every revision equals a Working Copy that existed at the published ETag, and `content_version` equals the number of successful Publishes.
- Waits on 5.5 because: revision storage, the live pointer and the slug registry (done). Waits on 5.8 because: the publish-readiness check (done).
- Decision: 2026-11-29, Owner (refinement D1). `site_build` moves to 9.9 and `site_state.auto_rebuild_enabled` to 9.18, their first writer and first reader; nothing in 9.5 reads or writes them. No architecture decision changes: AD-10's state model is built across 9.5, 9.9 and 9.18.
- Decision: 2026-11-29, Owner (D2). Publish of a clean Published item (no Working Copy) answers 409 `conflict`, as Discard does: Publish acts only on saved content (PRD Glossary *Publish*).
- Decision: 2026-11-29, Owner (D3). A new ProblemCode `nda_publish_blocked` (409), so the CMS (9.12) can say why without parsing text (epic R2).
- Decision: 2026-11-29, Owner (D4, with the Owner's clarifications). The slug rule is criterion 7: the existing pattern and 100-character limit, a fixed fold list, the `project` fallback and the smallest free numeric suffix, tombstones included. A title of only non-Latin text gets `project`; the Launch Slug field is the explicit way to change it. Letters outside the fold list (for example Cyrillic) become separators.
- Decision: 2026-11-29, Owner (D5, narrowed by Sofia at finalization; the narrowed rule confirmed by the Owner the same day). The database guards are criterion 13. The approved wording "`content_version` only rises by exactly 1" would block AD-21's post-restore step, which re-enables rebuilds by setting `content_version` above the deployed version (possibly by more than 1), and the `db_epoch` rotation, which updates `site_state` without changing it. So the database refuses any decrease, for every role, and the exact +1 per Publish is criterion 1, tested at the application level. `first_published_at` write-once stays compatible: Save and Discard never write it, Unpublish (12.1) keeps it for LC-2, and Delete removes the row.
- Decision: 2026-11-29, Owner (D6). No reference writes: a working-slot reference fails closed (criterion 12), and the live slot stays empty and unwritable. The reference machinery stays with the first reference-bearing story (Story 5.6 Owner Decision 10; Story 5.7 Owner Decision 3).
- Decision: 2026-11-29, Owner (D7, with the Owner's clarification). Blocking on the Working Copy or the current live revision is AD-9's conservative gate (D4) with the MVP block in place of the checklist: a sensitive live revision is never replaced by a Personal one without NDA review (sensitive-to-nonsensitive transition policy). Recovery implications:
  - No product path makes an item permanently blocked in the MVP. Every sensitive Publish is refused, revision governance is immutable and a Project has no parent, so a live revision can be sensitive only through data written outside the API (migrator, superuser, a restored dump).
  - If that ever happens, Publish of that item stays refused until Unpublish (12.1, or epic 14 if epic 12 is cut) removes the live revision, or epic 16 replaces the block with the checklist. Public exposure meanwhile is handled by the emergency takedown (9.20). The block never deletes, hides or rewrites anything.
  - Marking a live Personal Project as NDA-sensitive or Commercial in the MVP blocks that Publish (the Working Copy clause) but does not withdraw the live revision. The item stays Published with Pending Changes; the Owner can Discard, edit back, or withdraw it through Unpublish or the emergency takedown.
  - The parent-chain walk and AD-9's three-level chain test arrive with the first content type that has a parent (epic 14); Projects have none.
  - Not reopened: the FR-35 vs AD-9 Source conflict (initiative Notes; PRD-H7, Launch). The MVP block applies the safer behaviour it names.
- Decision: 2026-11-29, Owner (D8). The Publish response is the existing Project item shape, with no slug; the slug reaches the CMS and the site through 8.7, 9.6 and 9.12.
- Open question (for the Plan, answered in the work): the slug reservation strategy, concretely. Criterion 9 requires the registry's primary key as the arbiter. Under READ COMMITTED, an insert that meets a concurrent uncommitted reservation of the same key waits for it and then either succeeds (the other rolled back) or moves to the next candidate (the other committed). The Plan shows how the lock order (item row, then slug registry, then `site_state` last, AD-5) avoids a deadlock between concurrent first Publishes.
- Open question (for the Plan): existing test code changes with the guards. The lifecycle seed writes live revisions and live pointers directly and must supply the new snapshot columns and `live_content_version`. The Story 5.5 check-beyond matrix rows that clear `first_published_at`, or insert a slug outside the pattern, flip from allowed to refused, which is intended. A new `BEFORE UPDATE` trigger on `content_item` must not write `edit_version` (the `0003` name-order caveat).
