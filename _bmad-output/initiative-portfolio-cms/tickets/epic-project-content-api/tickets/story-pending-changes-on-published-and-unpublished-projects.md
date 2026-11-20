---
id: 6
type: story
title: "Pending Changes on Published and Unpublished Projects"
parent: epic-project-content-api
covers: [R4, R5]
after: [3, 5]
refined: true
hitl: false
risk: high
---

# Pending Changes on Published and Unpublished Projects

## Description

Lets the Owner edit a live Project safely: changes wait as Pending Changes until published.

## Requirements

1. **Editing a Published item never touches Live** (R4)
   **Given** a Published Project
   **When** the Owner Saves edits
   **Then** the live revision is byte-identical, a Working Copy exists, and Content State is Published with Pending Changes
2. **Unpublished items save directly** (R5)
   **Given** an Unpublished Project
   **When** the Owner Saves edits
   **Then** its content updates and Content State stays Unpublished
3. **Every Save increments edit_version** (R4)
   **Given** a Published Project with or without a Working Copy, or an Unpublished Project
   **When** a Save creates or updates the Working Copy
   **Then** edit_version increments exactly once in that transaction and the new ETag is returned (AD-5)
4. **Working-slot references follow the body** (R5) — amended 2026-11-20, Owner
   **Given** a current v1 Project body, whose extracted set of internal references is empty (no v1 field can represent an internal content-item reference)
   **When** it is Saved on an item in any Content State
   **Then** the item's working-slot reference set is empty after the Save, equal to the references in the body (RI-1)
5. **Save never publishes** (R4)
   **Given** a Save on any item
   **When** it succeeds
   **Then** no published revision, live pointer or live-slot reference changes, and the site_state row is untouched
6. **Reference locking is ordered and safe** (R5) — deferred 2026-11-20, Owner
   Ordered reference-target locking (full lock set first, targets FOR SHARE in ascending item id), the 422 for a reference to a non-existent item (never a foreign-key 500) and competing Saves that reference each other's items are deferred until a content schema supports internal item references; the first story that adds such references owns them (deferred-work.md, Story 5.6). Not built or tested in this story.

## Boundaries

- Must not alter the live revision or live references.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Can-explain-it note: Working Copy vs live revision.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4, AD-5, AD-7

## Notes

- Risk: high: a bug here changes what is public.
- Check beyond the criteria: Compare the live revision hash before and after 20 random Saves.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
- Decision: 2026-11-20, Owner (Story 5.6 planning, Owner Decision 2 in the plan). The v1 Project body has no field that can represent an internal content-item reference, so criterion 4 is amended to the empty-reference case and criterion 6 is deferred to the first story that adds such references (deferred-work.md). This is an intentional scope correction, not a claim that the original non-empty reference scenarios were tested. No reference-write grants, row-level security, reference-target locks, test-only API hooks or migration are added by this story.
