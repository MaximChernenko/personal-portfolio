---
id: 4
type: story
title: "Project list with Content State"
parent: epic-project-content-api
covers: [R1, R5]
after: [5, 6]
refined: true
hitl: false
risk: low
---

# Project list with Content State

## Description

Lets the CMS show every Project with its true lifecycle state after long gaps (FR-34).

## Requirements

1. **Each Project shows its true Content State** (R1, R5)
   **Given** seeded Projects in Draft, Published, Published with Pending Changes and Unpublished
   **When** the list is requested
   **Then** each shows the correct generated Content State
2. **The list is sorted by last saved first** (R1) — amended 2026-11-21, Owner
   **Given** Projects saved at different times, Published Projects without a Working Copy, and Projects with equal last-save times
   **When** the list is requested
   **Then** they are ordered by last Save (`working_saved_at`) newest first, Projects without a Working Copy last, and remaining ties by id newest first; a Project without a Working Copy keeps `savedAt: null`, with no other timestamp substituted. The PRD-H1 period order belongs to the public Work index (deferred-work.md, Story 5.4), not to this list.

## Boundaries

- Must not expose Owner-only fields beyond what the CMS list needs.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (content-model specifics)

## Notes

- Risk: low: read-only.
- Decision: 2026-11-21, Owner (Story 5.4 planning, Owner Decisions 1–3 in the plan). PRD-H1 (FR-24) orders the public Work index, not the CMS list; the CMS List table follows UX EXPERIENCE.md "Sorted by last saved first", so criterion 2 is amended. The approved Work index interpretation of PRD-H1 is handed off in deferred-work.md and is not built or tested in this story. The list shows the current editorial content (Working Copy, else the live revision).
