---
id: 10
type: story
title: "Land the MVP UX handoffs that do not depend on spike results"
parent: epic-platform-baseline
after: []
refined: true
hitl: true
risk: medium
---

# Land the MVP UX handoffs that do not depend on spike results

## Description

Lands the UX decisions MVP screens need. UX-H5 and H7 no longer wait on a spike: the Simplification of 2026-11-07 replaced them with the visibility and removal statuses, which land in the same Update.

## Requirements

1. **Each listed UX handoff is landed through the official workflow** (—)
   **Given** UX-H4 (reduced to the removal statuses), UX-H5 and UX-H7 (replaced by the visibility and removal statuses), H6, H8 and H9 (one 412 with a reason)
   **When** the Owner runs a `bmad-ux` Update and approves it
   **Then** EXPERIENCE.md describes each behaviour with the states and wording the stories will test
   **And** no queue, repair or rollback screen and no `working_copy_replaced` design remains (Simplification 2026-11-07)

## Boundaries

- Must not change DESIGN.md visuals or any approved UX decision outside these handoffs.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The Owner reviewed the UX change before it was saved.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/implementation-readiness.md, §3 handoffs

## Notes

- Risk: medium: editor and auth screens would otherwise invent behaviour.
