---
id: 2
type: story
title: "Design token pipeline"
parent: epic-public-project-page
covers: [R6, R13]
after: [1.2]
refined: true
hitl: false
risk: low
---

# Design token pipeline

## Description

Makes tokens.json the single implementation source of design values, kept honest by CI.

## Requirements

1. **Generated files cannot drift** (R13)
   **Given** tokens.json and its generated tokens.css and tokens.ts
   **When** tokens.json changes without regeneration
   **Then** CI fails
2. **DESIGN.md drift warns without blocking** (R13)
   **Given** the reconciledWith hash
   **When** a DESIGN.md token section changes
   **Then** CI shows a non-blocking warning naming the drift
3. **Dark theme roles are mapped without duplicates** (R6)
   **Given** tokens.css and the SCSS sources
   **When** CI runs the token check
   **Then** Dark role tokens are mapped under data-theme, and a script fails if any token name is also defined as an SCSS variable

## Boundaries

- Must not add the Light theme or toggle (epic 17).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The generator runs in its own CI job.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17 (FE-2)
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md

## Notes

- Risk: low: tooling.
