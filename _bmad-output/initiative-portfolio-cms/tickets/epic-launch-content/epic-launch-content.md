---
type: epic
title: "Real Launch content is published on production and Launch is signed off"
parent: initiative-portfolio-cms
covers: [R46, R60, R67, R69, R70, R71, R72, R73]
after: []
refined: true
risk: high
status: done
---

# Real Launch content is published on production and Launch is signed off

## Description

Real EN and UK Launch content on production, including the Deep Case Study of this system with 2–3 Public ADRs, and the Launch sign-off against LR-1..LR-5. Content writing can start now, outside the CMS.

## Outcome

Real Launch content is live on production and the Launch is signed off against it.

## Done when

- Content preparation complete in EN and UK (no English Fallback); content published on production; the sign-off re-runs NFR-PERF-1, the automated accessibility checks and link validation on the real content, and LR-1..LR-5 pass. Checks run only on placeholder content do not count, except the manual keyboard and VoiceOver passes of 2026-12-28, which the Owner accepted for Launch on 2026-12-31; NVDA follows after Launch.

## Boundaries

- Not here: building the gates (epic 19).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Consistency Conventions (Contribution log, Public evidence)

## Notes

- Waits on epic-nda-publishing because: the NDA gate for any commercial content.
- Waits on epic-production-launch because: the production environment and Launch gates, for the publishing and sign-off stories only; content preparation does not wait.
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Closed 2026-12-31. 20.1 and 20.2 (`86fe263`) and 20.3 (`676fa3d`, `4f049ca`) are done, and the Owner signed off the Launch. The evidence is in `docs/staging-checklist.md`; the NVDA pass follows after Launch.
