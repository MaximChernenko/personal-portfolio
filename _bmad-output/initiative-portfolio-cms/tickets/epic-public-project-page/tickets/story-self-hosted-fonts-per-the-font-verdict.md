---
id: 10
type: story
title: "Self-hosted fonts per the font verdict"
parent: epic-public-project-page
covers: [R12]
after: [11, 4]
refined: false
hitl: false
risk: low
---

# Self-hosted fonts per the font verdict

## Description

Lands the brand fonts as product code, after the font verdict (11) has checked licences, Cyrillic coverage and the delivery shape; until then pages use the system font stack.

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
   **Then** only the above-the-fold faces chosen in the font verdict (11) are preloaded
4. **The Homepage typography matches V2 in the production fonts** (R1, DESIGN.md hero fit)
   **Given** the Homepage built with the self-hosted fonts
   **When** real-browser screenshots at 1440, 1280, 1024, 768, 390, 360 and 320 (plus 200% zoom) are compared with V2 frames 02, 05a, 05d and 06a
   **Then** the hero name, header identity and title band follow DESIGN.md's fit (one line from the hero switch point, two whole-word lines below it, no word split at default text spacing), any small typography correction is made in this story, the `bp-medium` switch-point assumption from 6.4 is confirmed or corrected, and the Owner records visual approval

## Boundaries

- Must not add fonts or weights that the font verdict (11) did not check.
- Typography corrections only; no change to Homepage functionality, content or components beyond what the fit needs.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The font files' licences are recorded beside them in the repository.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17 (fonts); Validation Gates, font verdict row

## Notes

- Risk: low: delivery mechanics already proven by the font verdict (11).
- Decision: 2026-11-10, Owner (REPLAN by Sofia). The font decisions were split out of SP-F3 (6.3) into the font verdict spike (11); this story now waits on 11 and 6.4 instead of SP-F3, so it no longer depends on 6.1, V1 or the CSP work. Intended order: 6.4, 11, this story.
- Decision: 2026-11-10, Owner (REPLAN by Sofia). The Homepage typography and responsive-composition review against V2, with any small typography corrections, is part of this story (criterion 4), not a separate story; it reopens no unrelated Homepage functionality.
- Decision: 2026-11-10, Owner (font verdict 11 accepted, `evidence/font-verdict.md`). This story implements the verdict's delivery shape. The `next/font/local` CSS variables must be scoped so that the generated design tokens (`tokens.json` `fontStacks`) consume them, including in `packages/public-ui` components. The display-only preload is the starting point; change it only on real browser evidence of a noticeable font-loading problem. Correct DESIGN.md's outdated font-file count ("eight files" becomes four).
