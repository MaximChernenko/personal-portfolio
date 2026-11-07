---
id: 2
type: story
title: "Tracer: create and read a Draft Project"
parent: epic-project-content-api
covers: [R1, R3, R9, R10]
after: [1, 1.6]
refined: true
hitl: false
risk: high
---

# Tracer: create and read a Draft Project

## Description

Proves the whole API path once, route to database, on the real schema shape before the riskier lifecycle stories build on it.

## Requirements

1. **A Draft is created and read back** (R1, R9)
   **Given** the test composition root
   **When** the client creates a Project with some fields and reads it
   **Then** the response carries the saved fields, Content State Draft and an opaque ETag composed of `site_state.db_epoch` and the item's `edit_version` (AD-5)
   **And** Content State comes from the generated column, never from application code
2. **Save-tier validation applies on create** (R3)
   **Given** a create request with a malformed field
   **When** it is sent
   **Then** the API returns 422 with field errors and writes nothing
3. **Production wiring still refuses** (R10)
   **Given** production wiring
   **When** the same requests are sent
   **Then** they return 401 problem+json
4. **Both PostgreSQL versions agree** (R9)
   **Given** the integration suite
   **When** it runs on PostgreSQL 18, and on 17 in the conditional job while 17 stays an approved fallback
   **Then** it passes on each version run, and the migration writes GENERATED ALWAYS AS (...) STORED explicitly

## Boundaries

- Must not add Save, Publish or list endpoints (stories 3, 4 and epic 9).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Can-explain-it note: supertype/subtype tables and why Content State is generated.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-3, AD-4, AD-5

## Notes

- Risk: high: the first migration fixes the core table.
- Check beyond the criteria: Check the migration under the migration role and the queries under the API role.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
