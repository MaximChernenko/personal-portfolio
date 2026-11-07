---
type: epic
title: "Production is provisioned and every Launch gate is ready to run"
parent: initiative-portfolio-cms
covers: [R35, R45, R46, R47, R49, R55, R56, R58, R65, R67, R68]
after: []
refined: false
risk: high
---

# Production is provisioned and every Launch gate is ready to run

## Description

A V1-style production host check (the V1 host requirements re-run on the production candidate, with measured staging behaviour) and the Owner-approved production environment; the NFR-PERF-1 multi-run and link-validation gates in CI; Launch restore drill (DB + media); external availability monitor; ASVS 5.0 L1 including the NDA flows; privacy inventory; provider-account security; Git-history audit before any visibility change; accessibility statement; FR-34 review across all states and actions; the manual WCAG test plan. R47 (INP) is owned here as conditional and parked: measured only if reliable field data exists, never a pass/fail gate unless the PRD condition applies. The final runs of these gates against real Launch content are epic 20's closing story.

## Outcome

Production is provisioned and every Launch gate is ready to run.

## Done when

- The Owner approved the production environment (V1-style production host check); performance and link gates run in CI; the Launch restore drill (DB + media) is documented within 24 h; the external monitor alerts; ASVS 5.0 L1 documented; provider-account inventory, privacy inventory and Git-history audit complete; accessibility statement drafted.
- R47 (INP) handled as conditional and parked.

## Boundaries

- Not here: the final gate runs against real content (epic 20's sign-off story).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-20, AD-21, AD-22, AD-23; Validation Gates Launch rows

## Notes

- Waits on epic-media because: media backups for the full restore drill.
- Waits on epic-nda-publishing because: the NDA flows for ASVS and FR-34 review.
- Waits on epic-design-system-themes because: the final design for performance and a11y verification.
- Waits on epic-bilingual-discoverable because: the SEO and localization surface.
- Gates: V1-style production host check (production part); Launch restore drill; Launch security gate (none has run; see architecture Validation Gates).
- Unknown: Requirements and stories are written when this epic is refined. Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
- Decision: 2026-11-07, Owner (Simplification C; REPLAN by Sofia). The SP-H1 production part becomes a V1-style production host check; a production candidate that cannot restrict old deployment URLs or remove sensitive content is rejected, not engineered around.
