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
   **Then** /en/work/<slug>/ exists as static HTML with the Project's fields and nothing is fetched at runtime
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
   **Then** every Project field from the fixture is visible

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
