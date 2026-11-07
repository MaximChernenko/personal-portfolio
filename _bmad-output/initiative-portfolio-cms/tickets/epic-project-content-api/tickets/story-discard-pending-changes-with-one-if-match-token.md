---
id: 7
type: story
title: "Discard Pending Changes with one If-Match token"
parent: epic-project-content-api
covers: [R4, R5, R8]
after: [6]
refined: true
hitl: false
risk: high
---

# Discard Pending Changes with one If-Match token

## Description

Makes Discard safe across tabs: no stale editor can resurrect a discarded draft.

## Requirements

1. **Discard returns the item to Published** (R4, R5)
   **Given** a Published Project with Pending Changes and a current ETag
   **When** the Owner Discards
   **Then** the Working Copy and its working-slot references are removed, Content State is Published, the live revision is byte-identical and edit_version increments
2. **Discard needs a current If-Match** (R8)
   **Given** a Published Project with Pending Changes
   **When** Discard is sent without If-Match, or with a stale ETag
   **Then** the API returns 428, or 412 with its reason (`saved_elsewhere`, or `restored` on a db_epoch mismatch) and saved-at and saved-from, and nothing is discarded
3. **Discard needs Pending Changes** (R4)
   **Given** a Draft or a clean Published Project
   **When** Discard is requested
   **Then** the API returns 409 with a ProblemCode and changes nothing
4. **A stale editor gets 412 discarded** (R8)
   **Given** a second tab holding the pre-Discard ETag with unsaved edits
   **When** it Saves
   **Then** the API returns 412 with reason `discarded` and the current ETag, and writes nothing
5. **Several tabs never overwrite a discarded Working Copy** (R8)
   **Given** three tabs on one item
   **When** one Discards and the others Save in any order
   **Then** no Save succeeds with a pre-Discard ETag

## Boundaries

- Must not let the client choose or skip the new edit_version.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Can-explain-it note: why one edit_version incremented by every change, plus db_epoch, is enough to detect a stale editor (AD-5, amended 2026-11-07).

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4 (Discard), AD-5 (amended 2026-11-07)
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Risk: high: resurrecting a discarded draft is silent data corruption.
- Check beyond the criteria: Property-based test over random Save/Discard interleavings in two tabs.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
