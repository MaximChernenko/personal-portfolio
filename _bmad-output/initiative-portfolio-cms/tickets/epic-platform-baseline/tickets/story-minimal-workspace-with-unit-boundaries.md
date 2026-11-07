---
id: 1
type: story
title: "Minimal workspace with unit boundaries"
parent: epic-platform-baseline
covers: [R11]
after: []
refined: true
hitl: true
risk: medium
---

# Minimal workspace with unit boundaries

## Description

Gives every later story and the early spikes a building workspace on the pinned stack, kept minimal so V1, V2 and V3 (2.1, 2.2 and 2.9) can start on it.

## Requirements

1. **All five units build from a clean checkout with exact pins** (R11)
   **Given** a fresh clone with Node and pnpm at the pinned versions
   **When** the Owner runs the workspace install and build
   **Then** apps/site, apps/cms, apps/api, packages/public-ui and packages/contracts each build without errors
   **And** the lockfile is committed, installs frozen, and no package manifest uses a ^ or ~ range or a git reference (AD-22)
2. **apps/site emits a static export** (R11)
   **Given** the placeholder page in apps/site
   **When** the site is built
   **Then** a static HTML export is produced with no server runtime required
   **And** the starter overrides hold: no Tailwind, no Cache Components, an explicit AGENTS.md choice
3. **The contribution log exists from the first commit** (R11)
   **Given** the repository after this story
   **When** the Owner opens the contribution log
   **Then** it records what the AI proposed for the workspace setup and what the Owner changed or rejected
   **And** no AI attribution appears in any commit message (CLAUDE.md)

## Boundaries

- Must not add CI gates, lint rules or product code here; they belong to stories 2, 7, 8 and 9 and to later epics.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The Owner ran the starter (hitl) and recorded the overrides used.
- Exact versions match the architecture Stack table, or a deviation is recorded as a dated Decision.
- Verification class: criteria 1–3 are documented manual checks (CI arrives in story 2); story 2's first run re-checks them automatically.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Stack; Structural Seed (source tree)

## Notes

- Risk: medium: the workspace layout is hard to change once code accumulates.
