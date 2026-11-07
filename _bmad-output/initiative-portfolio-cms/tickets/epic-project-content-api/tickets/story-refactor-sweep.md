---
id: 9
type: story
title: "Refactor sweep"
parent: epic-project-content-api
after: [1, 2, 3, 4, 5, 6, 7, 8]
refined: true
hitl: false
risk: low
---

# Refactor sweep

## Description

Bounded cleanup of what this epic deferred, so epic 9 inherits a clean lifecycle core.

## Requirements

1. **Deferred findings are resolved or recorded** (—)
   **Given** the epic's plans and review findings marked deferred
   **When** the sweep runs
   **Then** each is fixed or recorded with a reason; anything that is a missing requirement becomes a new story instead
2. **Nothing regresses** (—)
   **Given** the full epic suites
   **When** they run on PostgreSQL 17 and 18
   **Then** all pass

## Boundaries

- Must not add features or finish incomplete requirements (Owner Decision 2026-11-07).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements

## Notes

- Risk: low: cleanup only.
