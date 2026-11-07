---
id: 6
type: story
title: "Project schemas and render-model v1"
parent: epic-platform-baseline
covers: [R9]
after: [3, 4, 5]
refined: true
hitl: false
risk: high
---

# Project schemas and render-model v1

## Description

Fixes the Project content shape, the two validation tiers and the public render-model contract that epics 5, 6, 8 and 9 build on in parallel.

## Requirements

1. **The save tier accepts safe incomplete Drafts** (R9)
   **Given** a Project body missing required fields but otherwise well formed
   **When** it is validated at the save tier
   **Then** it passes
   **And** a body with a wrong type, an oversize field or a disallowed rich-text node fails with field-level errors
2. **The publish tier enforces required English fields** (R9)
   **Given** a Project body with an empty required English field
   **When** it is validated at the publish tier
   **Then** it fails naming that field
   **And** missing Ukrainian Tier-1 fields never fail the publish tier
3. **Rich text is the constrained subset only** (R9)
   **Given** the rich-text schema
   **When** a body contains HTML, a script-like link scheme, an unknown node or nesting beyond the limit
   **Then** validation rejects it
4. **The render-model schema admits only allowlisted fields** (R9)
   **Given** the Project render-model v1 schema
   **When** a candidate render model carries any key outside the public allowlist, or the Project body schema gains a field not classified public or Owner-only
   **Then** schema validation rejects the key and a contract test fails on the unclassified field
   **And** producing render models stays in the single builder (epic 8, 8.7; AD-24)
5. **Render-model v1 carries availability and whole-item fallback data** (R9)
   **Given** the render-model v1 schema
   **When** its shape is inspected by contract tests
   **Then** it carries `available_locales`, the whole-item English Fallback marker per Locale (AD-6, UX) and internal links as RouteRefs, never URL strings
6. **The export is versioned and validated with Zod** (R9)
   **Given** the export schema (the live set of render models with `content_version`, export schema version and commit) and its Zod validator
   **When** an export with a different export schema version, a missing field or an extra non-allowlisted key is validated
   **Then** validation fails naming the problem, and a valid export passes (AD-24)
7. **Internal references are item IDs and links are validated** (R9)
   **Given** the Project body and rich-text schemas
   **When** a body references another item by slug or URL, or carries a link with a disallowed scheme or malformed URL
   **Then** validation rejects it (AD-7, AD-18)

## Boundaries

- Must not add fields beyond the PRD and landed PRD-H1/H2 decisions.
- Must not depend on any editor library (AD-18).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Every field is classified required/optional and Tier-1/Tier-2/not localized, with the source (PRD or handoff) noted.
- Can-explain-it note: the two validation tiers and why the render model is an allowlist.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (content placement), AD-6, AD-18, AD-24; Consistency Conventions (Validation)
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, FR-24, FR-26

## Notes

- Risk: high: the schema governs persisted content and what can become public.
- Check beyond the criteria: Ask an independent review to try to smuggle an Owner-only value into a render model.
- Decision: 2026-11-07, Owner-approved Simplification (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
