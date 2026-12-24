---
type: epic
title: "The site is fully bilingual and discoverable"
parent: initiative-portfolio-cms
covers: [R5, R15, R16, R17, R18, R19, R42, R43, R62]
after: []
refined: true
risk: medium
status: done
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
- Closed 2026-12-25. Both stories, 18.1 (430492d) and 18.2 (5a713fa, ea6beb1), are done, with the Owner's staging approvals in `docs/staging-checklist.md`. Each requirement:
  - *R5:* **not met here.** The Slug change with its redirects is deferred until after Launch (Owner, 2026-12-09, Simplification 2). Slugs stay frozen, and the sitemap lists canonical URLs only.
  - *R15:* English-only Tier-2 content has its indicator in text and `lang="en"` (13.2, 14.2, 14.3; tests). 18.2 added the missing tag on an ADR's link back to its Project.
  - *R16:* a missing Tier-1 translation shows the English Fallback with its notice (tests; seen on staging, 18.2).
  - *R17:* metadata and preview images use the language shown, and a fallback names the English page as canonical, without alternates (release check; staging).
  - *R18:* the Projects list and both editors name the missing fields; each has a link to its input in the editor (tests; staging).
  - *R19:* Publish Review names them and asks for "Publish with English fallback"; Cancel changes nothing; missing English still blocks (tests; staging).
  - *R42:* canonicals, sitemap and `noindex` are built and checked in every release. The site stays out of search until the Owner turns indexing on (20.2).
  - *R43:* the `Person` data validated without errors on staging and holds no Anonymized name (tests).
  - *R62:* titles, descriptions and structured data are escaped on their way into the page (tests, 18.1).
  - *SP-5:* the preview images are drawn during the build, Ukrainian included, with a static fallback (18.1).
