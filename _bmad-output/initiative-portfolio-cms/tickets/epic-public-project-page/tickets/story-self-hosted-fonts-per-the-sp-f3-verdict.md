---
id: 10
type: story
title: "Self-hosted fonts per the SP-F3 verdict"
parent: epic-public-project-page
covers: [R12]
after: [3, 4]
refined: false
hitl: false
risk: low
---

# Self-hosted fonts per the SP-F3 verdict

## Description

Lands the brand fonts as product code, after SP-F3 has checked licences, Cyrillic coverage and the delivery shape; until then pages use the system font stack.

## Requirements

1. **Only self-hosted fonts are requested** (R12)
   **Given** the built public pages
   **When** they load in Playwright with network logging
   **Then** only self-hosted font files are fetched and no third-party font host is contacted (NFR-PRIV-1)
2. **Ukrainian text renders in the brand faces** (R12)
   **Given** pages with Ukrainian content
   **When** they render
   **Then** the Cyrillic glyphs come from the self-hosted faces, with no fallback-font substitution
3. **Only critical faces are preloaded** (R12)
   **Given** the document head
   **When** it is inspected
   **Then** only the above-the-fold faces chosen in SP-F3 are preloaded

## Boundaries

- Must not add fonts or weights that SP-F3 did not check.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The font files' licences are recorded beside them in the repository.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17 (fonts); Validation Gates SP-F3

## Notes

- Risk: low: delivery mechanics already proven by SP-F3.
