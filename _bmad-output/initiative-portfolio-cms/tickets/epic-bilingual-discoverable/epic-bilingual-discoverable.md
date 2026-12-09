---
type: epic
title: "The site is fully bilingual and discoverable"
parent: initiative-portfolio-cms
covers: [R5, R15, R16, R17, R18, R19, R42, R43, R62]
after: []
refined: true
risk: medium
---

# The site is fully bilingual and discoverable

## Description

Localized metadata, canonical and hreflang links, sitemap and robots, Person JSON-LD, build-time Open Graph images with a static fallback; Tier-2 indicators, the Translation Status Indicator and the incomplete-Tier-1 warning. The Slug change is deferred until after Launch (Simplification 2).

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
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
