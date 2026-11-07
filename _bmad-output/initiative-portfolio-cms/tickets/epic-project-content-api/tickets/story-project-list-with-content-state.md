---
id: 4
type: story
title: "Project list with Content State"
parent: epic-project-content-api
covers: [R1, R5]
after: [5, 6]
refined: true
hitl: false
risk: low
---

# Project list with Content State

## Description

Lets the CMS show every Project with its true lifecycle state after long gaps (FR-34).

## Requirements

1. **Each Project shows its true Content State** (R1, R5)
   **Given** seeded Projects in Draft, Published, Published with Pending Changes and Unpublished
   **When** the list is requested
   **Then** each shows the correct generated Content State
2. **Order follows the PRD-H1 rule** (R1)
   **Given** Projects with and without an Owner-authored period
   **When** the list is requested
   **Then** they are ordered by period, then by first-publish date as the hidden fallback

## Boundaries

- Must not expose Owner-only fields beyond what the CMS list needs.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (content-model specifics)

## Notes

- Risk: low: read-only.
