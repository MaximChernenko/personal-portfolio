---
type: epic
title: "Profile, Experience and Homepage are managed in the CMS"
parent: initiative-portfolio-cms
covers: [R1, R2, R3, R6, R7, R8, R25, R29, R36]
after: []
refined: false
risk: medium
---

# Profile, Experience and Homepage are managed in the CMS

## Description

Profile and Homepage Singletons and independently published Experience Entries with Employer Disclosure, Skills, expertise and optional Education, as expand migrations, with their lifecycle and Preview; the identity-first Homepage and full persistent header with contact links.

## Outcome

Visitors meet the Owner's identity, experience and contacts on a CMS-managed Homepage and Profile.

## Done when

- Singletons and Experience Entries are edited, previewed and published through the Publish transaction and site-sync; an Anonymized employer never appears in any output (build-job public-safety scan); R1 holds at 360 px; header and contact tests pass.

## Boundaries

- Not here: Light theme (epic 17), SEO and JSON-LD (epic 18).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4, AD-24
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Waits on epic-publish-project because: the publication pipeline.
- Unknown: Requirements and stories are written when this epic is refined. Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Publishing goes through the durable-publication model of epic 9 (no lane); description text updated only.
