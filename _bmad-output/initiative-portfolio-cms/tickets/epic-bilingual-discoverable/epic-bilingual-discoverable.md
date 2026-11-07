---
type: epic
title: "The site is fully bilingual and discoverable"
parent: initiative-portfolio-cms
covers: [R5, R15, R16, R17, R18, R19, R42, R43, R62]
after: []
refined: false
risk: medium
---

# The site is fully bilingual and discoverable

## Description

Tier-2 indicators, Translation Status Indicator and the incomplete-Tier-1 warning (added to the Publish Review dialog after epic 16's NDA section), localized metadata and Open Graph images (SP-5), sitemaps, canonical and alternate links, Person JSON-LD through the audited helper, and the Launch Slug change with per-item redirects.

## Outcome

The site is fully bilingual and discoverable.

## Done when

- FR-14..FR-18 behaviours tested; sitemap, canonical and alternate links correct; SP-5 passes; JSON-LD validates without Anonymized names; Slug changes redirect per item.

## Boundaries

- Not here: Launch content translation (epic 20).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-8, AD-17, AD-19, AD-24; Validation Gates SP-5

## Notes

- Waits on epic-profile-homepage because: Profile and Homepage content.
- Waits on epic-case-studies-adrs because: all public content types.
- Waits on epic-nda-publishing because: the Publish Review dialog with its NDA section.
- Gates: SP-5 (none has run; see architecture Validation Gates).
- Unknown: Requirements and stories are written when this epic is refined. Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
