---
type: epic
title: "Project content persists with a correct lifecycle"
parent: initiative-portfolio-cms
covers: [R25, R26, R27, R31, R36, R62]
after: []
refined: true
risk: high
---

# Project content persists with a correct lifecycle

## Description

The API, as sole DB owner, stores Projects (site_state with db_epoch, content_item supertype, project subtype, published_revision, slug_registry, content_reference with working and live slots) through hand-written expand-only migrations with CI-checked DB types. It serves create, Save, list-with-Content-State, Pending Changes and Discard with If-Match ETags (db_epoch + edit_version; one 412 with a reason; amended 2026-11-07, E1 superseded), the two validation tiers, RFC 9457 errors and the fail-closed route-policy framework (every endpoint declares one policy: public, owner or export; independent of any auth library; the owner policy denies everything until epic 7 implements it). The real-PostgreSQL concurrency and Working Copy lifecycle suites pass. Tests use a test composition root, never a runtime bypass. Verified in CI; deployed to staging once epic 4 lands.

## Outcome

The Owner's Project content is stored and versioned correctly, so no edit is ever silently lost or overwritten.

## Requirements

- R1 (parent R25): the Project type defines each field as required or optional and Tier-1, Tier-2 or not localized; the API lists Projects with their generated Content State; content is stored independent of layout.
- R2 (parent R26, server part): a successful Save persists across sessions and devices; a stale Save is detected and refused without writing, never last-write-wins; Save never publishes.
- R3 (parent R27, server part): Save applies the save tier (incomplete Drafts allowed, malformed or dangerous data refused with 422 field errors); a domain publish-readiness check applies the publish tier (required English fields) for epic 9's Publish request to call.
- R4 (parent R31, server part): saving edits to a Published Project gives Published with Pending Changes with the live revision unchanged; Discard removes them and returns Published.
- R5 (parent R36, Draft/Save/Pending/Discard/Unpublished-save rows): state moves only along those rows of the transitions table; the Publish, Unpublish and Delete rows belong to epics 9 and 12.
- R6 (parent R62, input part): every write path validates shape, types, sizes and the allowed rich-text nodes at the API boundary.
- R7 (architecture AD-15, amended 2026-11-07): every endpoint declares exactly one policy (public, owner or export); a missing policy fails closed; authentication is checked before any resource lookup (401 first); the owner policy denies every request until epic 7 implements it and the export policy until 9.6 does.
- R8 (architecture AD-5, amended 2026-11-07): one opaque ETag combines `site_state.db_epoch` and `edit_version`, which increments in every transaction that changes the item; every mutating request needs If-Match: missing → 428; stale → 412 with reason `saved_elsewhere | published | discarded | unpublished | restored` (`restored` = db_epoch mismatch) and saved-at and saved-from; rule conflict → 409; validation → 422; lock timeout or deadlock → retryable 503. This epic produces `saved_elsewhere`, `discarded` and `restored`; `published` comes with 9.5 and `unpublished` with 12.1.
- R9 (architecture AD-4 LC-1..LC-4): live pointer or Working Copy always present; live implies ever published; Content State is generated, never written; published revisions are immutable (trigger and no UPDATE grant).
- R10 (architecture Consistency Conventions, Error shape and Time): every error is RFC 9457 problem+json with a ProblemCode; all instants come from the DB clock.

## Constraints

- Kysely, no ORM; hand-written expand/contract migrations under the migration role; DB types CI-checked on PostgreSQL 18, and on 17 in the conditional job while 17 stays an approved fallback (AD-3, DoD).
- READ COMMITTED; full lock set computed first, ascending `content_item.id`; short lock_timeout; deadlock freedom never claimed unverified (AD-5).
- No runtime auth bypass: tests reach owner routes only through a test composition root that production wiring cannot select (initiative Decision 2026-11-07).
- MVP implements the Project spine only; other subtypes arrive later as expand migrations (AD-4).
- Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).

## Done when

- Implementation-complete: the endpoints and migrations exist and the real-PostgreSQL suites pass in CI (PostgreSQL 18; 17 conditional): Save conflicts, Discard in one tab while another edits, several tabs on one item, lock ordering and 503 mapping, LC-1..LC-4 enforcement, route-policy fail-closed.
- Staging-verified (separate criterion): deployed through epic 4's pipeline, with unauthenticated smoke checks returning 401 before lookup; owned by epic 4's smoke-test story, linked when epic 4 is planned.
- Teach-back notes exist for AD-3, AD-4 and AD-5.

## Boundaries

- Not here: auth (epic 7), CMS UI and the render-model builder (epic 8), the Publish transaction that fills the live reference slot (epic 9), Unpublish and Delete (epic 12).
- Must not change: the contracts v1 shapes from epic 1 without updating them there first.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-3, AD-4, AD-5, AD-6, AD-7 (working slot), AD-15; Consistency Conventions
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/implementation-readiness.md, §1 rows Data model and Lifecycle API
- learning — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/learning-explainer.md, Data model foundations; Worked examples 1–8; Closing E1–E3

## Notes

- Assumption: Pending Changes and Discard are tested by seeding a live revision through a test-only DB helper, because Publish arrives in epic 9; competing Save/Publish/Discard tests that produce 412 `published` land with 9.5.
- Waits on epic-platform-baseline because: Project draft/publish schemas, ProblemCode registry and the real-PostgreSQL CI harness.
- Decision: 2026-11-07, Owner. Tracer bullet is entry 2 (create and read a Draft through every layer); entry 1 is its setup (skeleton and fail-closed policies). Next is entry 3, the riskiest (Save conflicts).
- Decision: 2026-11-07, Owner (Simplification D; REPLAN by Sofia). 5.1 (policies public, owner, export), 5.2 (site_state.db_epoch, no working_generation), 5.3 (412 reasons incl. `restored`), 5.5 (working and live slots, no candidate), 5.6 (Save increments edit_version) and 5.7 (Discard with one token, 412 `discarded`) amended; their criteria went back to `refined: false` for Owner re-approval. 5.4, 5.8 and 5.9 unchanged.
- Decision: 2026-11-07, Owner (DoD proportionality). Mentions of "PostgreSQL 17 and 18" in this epic's entries mean PostgreSQL 18 plus the conditional PostgreSQL 17 job while 17 stays an approved fallback (1.7).
