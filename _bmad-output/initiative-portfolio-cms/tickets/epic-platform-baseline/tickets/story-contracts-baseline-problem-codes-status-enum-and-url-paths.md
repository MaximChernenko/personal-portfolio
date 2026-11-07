---
id: 4
type: story
title: "Contracts baseline: problem codes, status enum and URL paths"
parent: epic-platform-baseline
covers: [R9]
after: [1, 2]
refined: true
hitl: false
risk: medium
---

# Contracts baseline: problem codes, status enum and URL paths

## Description

Creates the shared vocabulary every unit uses: error codes, visibility and removal statuses and URL construction, so no unit invents its own. Its tests run in story 2's CI.

## Requirements

1. **Problem codes are a closed registry** (R9)
   **Given** the ProblemCode enum and problem+json schema
   **When** code outside the registry is compiled or parsed
   **Then** the type check and schema validation reject it
   **And** every code is snake_case and documented with its HTTP status
2. **Visibility and removal statuses are closed sets with one presentation mapping** (R9)
   **Given** the visibility values (live, updating, not_confirmed, update_failed) and removal values (requested, verified, failed) of AD-11
   **When** the CMS presentation mapping is generated for every value
   **Then** each value maps to exactly one presentation, and none is stored state (they are derived, AD-11)
3. **Path functions produce one canonical form** (R9)
   **Given** RouteRef values for home, work index, Project, Case Study, ADR and profile in both locales
   **When** the path functions run
   **Then** each returns the AD-8 flat path with one trailing slash, and invalid refs are rejected
4. **Contracts stay browser-safe** (R9)
   **Given** packages/contracts
   **When** it is bundled for the browser in CI
   **Then** the bundle contains no Node-only module

## Boundaries

- Must not define Project fields or the render model (story 6).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- Unit tests cover every route kind in both locales.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Consistency Conventions (Error shape, Publication status, Public URLs); AD-8; AD-24 Addressing

## Notes

- Risk: medium: drift here spreads to every unit.
- Decision: 2026-11-07, Owner-approved Simplification (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
