---
type: epic
title: "Case Studies and Public ADRs are published with their dependencies protected"
parent: initiative-portfolio-cms
covers: [R4, R9, R10, R11, R12, R25, R29, R32, R33, R36]
after: []
refined: true
risk: high
---

# Case Studies and Public ADRs are published with their dependencies protected

## Description

AD-18 rich text with the shared Tiptap editor (delivered by 8.3; inline images follow in 15.1) and, on Project, optional case-study sections rendered outcome-first plus Public ADR sections numbered within the Project, each with its own page (Simplification 2: no separate types, parents or global numbering).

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
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). No longer waits on epic 10 (dropped): there are no superseded Unpublish operations; Unpublish is a transaction with verified removal (epic 12, or here by re-slice if epic 12 is cut).
