---
type: epic
title: "NDA-sensitive content is published only after the checklist"
parent: initiative-portfolio-cms
covers: [R37, R38, R39]
after: []
refined: false
risk: high
---

# NDA-sensitive content is published only after the checklist

## Description

Recursive effectiveSensitivity, the eight-item checklist on every sensitive Publish with review-set tokens; each confirmation is recorded at Publish as the authorization of the exact immutable revision and checklist version, and first public visibility is recorded separately (authorized vs visible; FR-37 amended 2026-11-07, PRD-H5 superseded; UX-H1 landed; PRD-H7 pending), replacing the MVP backend block. Owns the Publish Review dialog's NDA section.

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
- Unknown: Requirements and stories are written when this epic is refined. Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Exposure records and confirmations effective only at Live are replaced by authorized vs visible (AD-9 amended; R39 re-derived).
