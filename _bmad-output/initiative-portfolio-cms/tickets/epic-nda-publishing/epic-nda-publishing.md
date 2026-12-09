---
type: epic
title: "NDA-sensitive content is published only after the checklist"
parent: initiative-portfolio-cms
covers: [R37, R38, R39]
after: []
refined: true
risk: high
---

# NDA-sensitive content is published only after the checklist

## Description

Sensitive flags on Projects, sections and Experience entries; effectiveSensitivity over the item, its nested sections and media, failing closed; the eight-item checklist at Publish, bound to the exact revision and checklist version; visibility derived from the deployed version; replaces the MVP backend block only once verified (Simplification 2).

## Outcome

No unconfirmed NDA-sensitive content becomes publicly visible, and only revisions that became visible count as evidence.

## Done when

- The three-level chain test, NDA-1..NDA-3 and the authorized-vs-visible rules pass (a retry of the same revision needs no new confirmation; a revision never visible is never evidence); the MVP backend block is replaced; PRD-H7 landed with the Owner's approved wording.

## Boundaries

- Not here: launch content clearance (epic 20).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-9, AD-11

## Notes

- Waits on epic-case-studies-adrs because: Case Study and ADR parent chains.
- Waits on epic-media because: media covered by the checklist.
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Exposure records and confirmations effective only at Live are replaced by authorized vs visible (AD-9 amended; R39 re-derived).
