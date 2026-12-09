---
type: epic
title: "Profile, Experience and Homepage are managed in the CMS"
parent: initiative-portfolio-cms
covers: [R1, R2, R3, R6, R7, R8, R25, R29, R36]
after: []
refined: true
risk: medium
---

# Profile, Experience and Homepage are managed in the CMS

## Description

The Profile Singleton (identity, Homepage fields, Experience entries with Employer Disclosure, Skills, optional Education, contacts) on the shared content lifecycle, published as one item (Simplification 2); the identity-first Homepage, the Work index and the Profile page with Experience and Skills, and the full header.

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
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Publishing goes through the durable-publication model of epic 9 (no lane); description text updated only.
