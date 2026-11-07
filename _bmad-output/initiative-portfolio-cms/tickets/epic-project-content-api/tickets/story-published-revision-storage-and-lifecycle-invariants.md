---
id: 5
type: story
title: "Published-revision storage and lifecycle invariants"
parent: epic-project-content-api
covers: [R9]
after: [3]
refined: true
hitl: false
risk: high
---

# Published-revision storage and lifecycle invariants

## Description

Puts the database-enforced lifecycle invariants in place, so later code cannot break them even by mistake.

## Requirements

1. **Published revisions are immutable** (R9)
   **Given** a published revision
   **When** any role, including the API role, issues an UPDATE
   **Then** the database refuses it (trigger), and the API role has no UPDATE grant
2. **Lifecycle invariants are DB-enforced** (R9)
   **Given** the content_item table
   **When** a write would leave neither live pointer nor Working Copy, or a live pointer without first_published_at
   **Then** the database rejects it
3. **Uniqueness and tombstones hold** (R9)
   **Given** slug_registry and published_revision
   **When** a duplicate (type, slug) or (item_id, revision_no) is inserted, or an item owning a slug is deleted
   **Then** the duplicate is rejected, and the deleted item's slug row stays reserved with its item link set to null (ON DELETE SET NULL)
4. **References restrict deletion** (R9)
   **Given** content_reference rows in the working slot and in the live slot (the only two slots, AD-7)
   **When** its target is deleted
   **Then** the foreign key refuses it (RESTRICT)
5. **The seeding helper is test-only** (R9)
   **Given** the seeding helper that creates Published and Unpublished items
   **When** production wiring is inspected and exercised
   **Then** the helper is unreachable from it

## Boundaries

- Must not implement Publish or Unpublish transitions (epics 9 and 12).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Can-explain-it note: LC-1..LC-4 and why immutability is enforced in the database.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (LC-1..LC-4), AD-5 (uniqueness backstops), AD-7, AD-8 (slug_registry)

## Notes

- Risk: high: these invariants protect published history.
- Check beyond the criteria: Try each forbidden write as the migration role too, and record which ones only grants (not triggers) prevent.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
