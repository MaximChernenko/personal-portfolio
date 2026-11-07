---
type: epic
title: "Real Launch content is published on production and Launch is signed off"
parent: initiative-portfolio-cms
covers: [R46, R60, R67, R69, R70, R71, R72, R73]
after: []
refined: false
risk: high
---

# Real Launch content is published on production and Launch is signed off

## Description

Complete EN/UK Tier-1 launch content with no English Fallback, a few honest NDA-safe Projects, Experience, Skills, the Deep Case Study of this system with 2-3 Public ADRs, curated evidence, public GitHub links and the contribution-log account of BMAD and Claude Code; every NDA-sensitive item passes the checklist with disclosure confirmed (OQ-7). Sequence: content preparation starts early with no production dependency; publishing waits on epic 19's production environment; the closing sign-off story re-runs epic 19's performance, accessibility (manual NFR-A11Y-3) and link gates against the real published content and checks LR-1..LR-5. Checks run only on placeholder content never count.

## Outcome

Real Launch content is live on production and the Launch is signed off against it.

## Done when

- Content preparation complete in EN and UK (no English Fallback); content published on production; the sign-off re-runs NFR-PERF-1, manual NFR-A11Y-3 and link validation on the real content, and LR-1..LR-5 pass. Checks run only on placeholder content never count.

## Boundaries

- Not here: building the gates (epic 19).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Consistency Conventions (Contribution log, Public evidence)

## Notes

- Waits on epic-nda-publishing because: the NDA gate for any commercial content.
- Waits on epic-production-launch because: the production environment and Launch gates, for the publishing and sign-off stories only; content preparation does not wait.
- Unknown: Requirements and stories are written when this epic is refined. Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
