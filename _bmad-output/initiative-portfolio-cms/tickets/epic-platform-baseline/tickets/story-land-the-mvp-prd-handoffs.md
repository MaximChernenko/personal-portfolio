---
id: 3
type: story
title: "Land the MVP PRD handoffs"
parent: epic-platform-baseline
after: []
refined: true
hitl: true
risk: medium
---

# Land the MVP PRD handoffs

## Description

Lands the Owner-approved PRD clarifications that the Project schema and locale stories need, so acceptance criteria rest on the PRD rather than on chat or architecture alone.

## Requirements

1. **Each MVP PRD handoff is landed through the official workflow** (—)
   **Given** the handoffs PRD-H1, H2, H3, H8 and H9 in implementation-readiness §3
   **When** the Owner runs a `bmad-prd` Update and approves the result
   **Then** the PRD states each one, worded for Owner approval, and records the Update
   **And** no other PRD content changes without its own approval
2. **The initiative's source conflicts are settled** (—)
   **Given** the initiative Notes Source conflict lines for H3 and H8
   **When** the PRD update is approved
   **Then** the initiative Notes carry a dated Decision settling each, and SPEC re-derives any affected Requirements line through the memlog

## Boundaries

- Must not edit the PRD by hand or touch UX documents (story 10).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The PRD change is reviewed by the Owner before it is saved.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/implementation-readiness.md, §3 handoffs
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md

## Notes

- Risk: medium: unlanded handoffs leave the schema story guessing.
