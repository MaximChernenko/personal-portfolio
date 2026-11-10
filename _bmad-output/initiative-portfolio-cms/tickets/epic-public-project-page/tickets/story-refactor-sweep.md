---
id: 9
type: story
title: "Refactor sweep"
parent: epic-public-project-page
after: [1, 2, 3, 4, 5, 6, 7, 8, 10, 11]
refined: true
hitl: false
risk: low
---

# Refactor sweep

## Description

Bounded cleanup of what this epic deferred.

## Requirements

1. **Deferred findings are resolved or recorded** (—)
   **Given** the epic's deferred findings
   **When** the sweep runs
   **Then** each is fixed or recorded with a reason; a missing requirement becomes a new story
2. **Nothing regresses** (—)
   **Given** site build, SP-7 suite, axe and Playwright
   **When** they run
   **Then** all pass

## Boundaries

- Must not add features or finish incomplete requirements (Owner Decision 2026-11-07).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements

## Notes

- Risk: low: cleanup only.
