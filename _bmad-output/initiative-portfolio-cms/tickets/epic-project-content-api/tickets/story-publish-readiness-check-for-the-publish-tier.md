---
id: 8
type: story
title: "Publish-readiness check for the publish tier"
parent: epic-project-content-api
covers: [R3]
after: [3]
refined: true
hitl: false
risk: medium
---

# Publish-readiness check for the publish tier

## Description

Gives epic 9's Publish request one tested function for the publish tier, so Publish validation is never re-implemented.

## Requirements

1. **Required English fields block** (R3)
   **Given** a Working Copy missing a required English field
   **When** publish readiness is checked
   **Then** it fails naming that field
2. **Missing Ukrainian fields do not block** (R3)
   **Given** a Working Copy complete in English and missing Ukrainian Tier-1 fields
   **When** publish readiness is checked
   **Then** it passes
3. **The check uses the contracts publish schema** (R3)
   **Given** a modified publish-schema fixture that makes an optional field required
   **When** publish readiness runs with it
   **Then** the result changes accordingly, showing the check calls the contracts schema rather than duplicating rules

## Boundaries

- Must not create a Publish endpoint (epic 9).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-6 (tiers)
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, FR-26

## Notes

- Risk: medium: wrong validation blocks or leaks a publish.
