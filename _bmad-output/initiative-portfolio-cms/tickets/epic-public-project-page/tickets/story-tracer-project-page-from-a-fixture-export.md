---
id: 1
type: story
title: "Tracer: Project page from a fixture export"
parent: epic-public-project-page
covers: [R2, R14]
after: [1.6]
refined: true
hitl: false
risk: medium
---

# Tracer: Project page from a fixture export

## Description

Proves the static-export-from-export path, the core of AD-12 and AD-24, before styling and locales are added.

## Requirements

1. **The page is built from the export only** (R2, R14)
   **Given** a committed fixture export with one Project
   **When** the site is built
   **Then** /en/work/<slug>/ exists as static HTML with the MVP Project page fields (title, summary, role and key outcomes) and nothing is fetched at runtime
2. **Invalid exports fail before any page is written** (R14)
   **Given** a fixture with a different export schema version or a schema violation
   **When** the site is built
   **Then** the build fails before writing pages and names the problem
3. **Only known routes exist** (R14)
   **Given** the static export config
   **When** the built output is checked for a Project slug that is not in the fixture export
   **Then** no page exists for it (generateStaticParams with dynamicParams false)
4. **The page works without JavaScript** (R2)
   **Given** the built page
   **When** it is opened with JavaScript disabled in Playwright
   **Then** the MVP Project page fields from the fixture (title, summary, role and key outcomes) are visible

## Boundaries

- Must not use ISR, Proxy, Server Actions or Cache Components.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- A can-explain-it note is required (significant or unfamiliar work).
- Can-explain-it note: static export from a Zod-validated, versioned export.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-12 (apps/site config), AD-24

## Notes

- Risk: medium: the delivery model depends on it.
- Decision: 2026-11-07, Owner-approved Simplification (AD-24; REPLAN by Sofia). Bundle digest replaced by Zod validation and the export schema version; criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
- Decision: 2026-11-13, Owner (6.1 plan clarification). Criterion 4 changed from "every Project field from the fixture is visible" to the four MVP Project page fields in EXPERIENCE.md (title, summary, role, key outcomes), removing the contradiction with EXPERIENCE.md. The whole fixture export, including fields this story does not render (`evidenceLabel`, `technologies`, `period`), is still validated against `exportSchema`. Evidence Label, technologies and period presentation, and full Project page composition, stay with their later stories (6.5; Launch).
- Decision: 2026-11-13, Owner (6.1 plan clarification). Criterion 2's invariant is that an invalid export or incompatible schema version fails the build and leaves no successfully publishable artifact; the existing `out/` need not stay byte-for-byte unchanged. Real-build regression coverage stays, outside the regular unit-test suite.
- Decision: 2026-11-13, Owner (6.1 build review). Criterion 1 changed from "with the Project's fields" to the same four MVP Project page fields as criterion 4 (title, summary, role, key outcomes), consistent with the criterion 4 Decision above. No scope change: the whole export is still validated, and the other fields stay with their later stories.
