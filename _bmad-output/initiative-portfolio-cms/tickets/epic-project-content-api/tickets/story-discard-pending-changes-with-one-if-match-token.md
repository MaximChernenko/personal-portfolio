---
id: 7
type: story
title: "Discard Pending Changes with one If-Match token"
parent: epic-project-content-api
covers: [R4, R5, R8]
after: [6]
refined: true
hitl: false
risk: high
---

# Discard Pending Changes with one If-Match token

## Description

Makes Discard safe across tabs: no stale editor can resurrect a discarded draft.

## Requirements

1. **Discard returns the item to Published** (R4, R5) — amended 2026-11-21, Owner
   **Given** a Published Project with Pending Changes, whose current v1 Project body cannot contain an internal content-item reference, and a current ETag
   **When** the Owner Discards
   **Then** the Working Copy is removed, the item's working-slot reference set is empty, Content State is Published, the live revision is byte-identical and edit_version increments; if the working-slot reference set is unexpectedly non-empty, Discard fails closed with 500 and changes nothing. Deleting a non-empty working-slot reference set is deferred to the first story that adds internal references (deferred-work.md, Story 5.7); not built or tested in this story.
2. **Discard needs a current If-Match** (R8)
   **Given** a Published Project with Pending Changes
   **When** Discard is sent without If-Match, or with a stale ETag
   **Then** the API returns 428, or 412 with its reason (`saved_elsewhere`, or `restored` on a db_epoch mismatch) and saved-at and saved-from, and nothing is discarded
3. **Discard needs Pending Changes** (R4)
   **Given** a Draft or a clean Published Project
   **When** Discard is requested
   **Then** the API returns 409 with a ProblemCode and changes nothing
4. **A stale editor gets 412 discarded** (R8)
   **Given** a second tab holding the pre-Discard ETag with unsaved edits
   **When** it Saves
   **Then** the API returns 412 with reason `discarded` and the current ETag, and writes nothing
5. **Several tabs never overwrite a discarded Working Copy** (R8)
   **Given** three tabs on one item
   **When** one Discards and the others Save in any order
   **Then** no Save succeeds with a pre-Discard ETag

## Boundaries

- Must not let the client choose or skip the new edit_version.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Can-explain-it note: why one edit_version incremented by every change, plus db_epoch, is enough to detect a stale editor (AD-5, amended 2026-11-07).

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (Discard), AD-5 (amended 2026-11-07)
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Risk: high: resurrecting a discarded draft is silent data corruption.
- Check beyond the criteria: Property-based test over random Save/Discard interleavings in two tabs.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
- Decision: 2026-11-21, Owner (Story 5.7 planning, Owner Decision 3 in the plan). The v1 Project body has no field that can represent an internal content-item reference, so criterion 1 is amended to the empty working-slot case with a fail-closed 500 for a non-empty set. This is an intentional scope correction, not a claim that removing non-empty working references was built or tested. No reference-write grants, row-level security or reference-deletion machinery are added by this story.
