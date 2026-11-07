---
id: 3
type: story
title: "Save with If-Match and conflict detection"
parent: epic-project-content-api
covers: [R2, R3, R6, R8]
after: [2]
refined: true
hitl: false
risk: high
---

# Save with If-Match and conflict detection

## Description

Delivers the core data-integrity guarantee: no Save is ever silently lost or overwritten, even with several tabs or devices.

## Requirements

1. **Save without If-Match is refused** (R8)
   **Given** an existing Draft
   **When** a Save is sent without If-Match
   **Then** the API returns 428 and writes nothing
2. **A stale Save never overwrites** (R2, R8)
   **Given** two clients holding the same ETag
   **When** both Save, one after the other
   **Then** the first succeeds and gets a new ETag; the second gets 412 with reason `saved_elsewhere`, saved-at and saved-from, and the stored content is the first client's
   **And** edit_version increments exactly once
3. **Invalid content is refused without writing** (R3, R6)
   **Given** a Save with a dangerous or malformed value
   **When** it is sent
   **Then** the API returns 422 with field errors and the stored content is unchanged
4. **Lock contention and deadlocks are retryable, not corrupting** (R8)
   **Given** a held row lock on the item, and an induced deadlock
   **When** a Save hits lock_timeout or is chosen as the deadlock victim
   **Then** the API returns 503 with a stable retryable code and nothing is written
5. **An ETag from before a restore is refused** (R8)
   **Given** an ETag whose db_epoch differs from `site_state.db_epoch`
   **When** a Save is sent with it
   **Then** the API returns 412 with reason `restored` and writes nothing
6. **Saved-at comes from the database clock** (R8)
   **Given** an application clock skewed by hours
   **When** a Save succeeds and a later Save conflicts
   **Then** saved-at in the response and the 412 body equal the database time, not the application time

## Boundaries

- Must not publish: Save never changes the live revision, and Publish later publishes the persisted Working Copy, never request content (AD-5).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Real-PostgreSQL concurrency tests run on PostgreSQL 18, and on 17 in the conditional job while 17 stays an approved fallback.
- Can-explain-it note: optimistic concurrency with ETags, READ COMMITTED and lock ordering.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-5
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, FR-25

## Notes

- Risk: high: lost or overwritten content breaks the PRD's core promise.
- Check beyond the criteria: Run 50 concurrent Saves on one item and assert exactly one winner per ETag value.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
