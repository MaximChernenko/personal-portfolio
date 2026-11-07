---
type: epic
title: "Case Studies and Public ADRs are published with their dependencies protected"
parent: initiative-portfolio-cms
covers: [R4, R9, R10, R11, R12, R25, R29, R32, R33, R36]
after: []
refined: false
risk: high
---

# Case Studies and Public ADRs are published with their dependencies protected

## Description

Case Study and Public ADR types with deep links, Preview, Class and Evidence Labels, parent rules frozen after first Publish (UX-H2), global ADR numbering (PRD-H4), the authored-only evidence board (UX-H3), dependency-protected Unpublish and Delete across types, and the Launch rich-text editor (SP-F4). If epic 12 shipped in the MVP this epic extends it across types; if epic 12 was cut, its Project Unpublish and Delete stories move here by re-slice, ids kept (conditional dependency).

## Outcome

Visitors read Case Studies and Public ADRs with their parents and evidence, and the Owner cannot break a dependency chain.

## Done when

- Parent-live rules enforced; dependency-protected Unpublish and Delete across types tested; SP-F4 passes; global ADR numbering; Project Unpublish/Delete included if epic 12 was cut.

## Boundaries

- Not here: NDA checklist (epic 16), media (epic 15).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4, AD-7, AD-8, AD-18; Validation Gates SP-F4

## Notes

- Waits on epic-profile-homepage because: the multi-type content model pattern.
- Gates: SP-F4 (none has run; see architecture Validation Gates).
- Unknown: Requirements and stories are written when this epic is refined. Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). No longer waits on epic 10 (dropped): there are no superseded Unpublish operations; Unpublish is a transaction with verified removal (epic 12, or here by re-slice if epic 12 is cut).
