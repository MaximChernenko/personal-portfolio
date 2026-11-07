---
id: 7
type: story
title: "Real-PostgreSQL test harness and migration runner"
parent: epic-platform-baseline
covers: [R8]
after: [2]
refined: true
hitl: false
risk: high
---

# Real-PostgreSQL test harness and migration runner

## Description

Gives every data story real-PostgreSQL tests and a safe, separate migration step, which AD-3 requires before the first table exists.

## Requirements

1. **Integration tests run on real PostgreSQL** (R8)
   **Given** a sample integration test
   **When** CI runs
   **Then** it runs against real PostgreSQL 18 on every PR, and against 17 in a conditional job kept only while 17 stays an approved fallback (AD-3, AD-23)
   **And** a deliberately failing integration test blocks the PR
2. **Migrations run as a separate step under their own role, with timeouts** (R8)
   **Given** the baseline migration and a test migration that waits on a held lock
   **When** the runner applies them
   **Then** both run under the migration role separately from any app start with lock_timeout and statement_timeout set, the API runtime role cannot run DDL, and the lock-waiting migration fails with a reported lock_timeout instead of hanging
3. **Generated DB types are checked against the live schema** (R8)
   **Given** a test-only fixture schema with a STORED generated column, plus the committed DB types
   **When** CI regenerates types on PostgreSQL 18 (and 17 in the conditional job)
   **Then** any difference fails CI, and if kysely-codegen cannot represent the STORED column the hand-written fallback types pass the same comparison
4. **Non-transactional steps are run on their own** (R8)
   **Given** a migration needing CREATE INDEX CONCURRENTLY
   **When** the runner applies it
   **Then** it runs as a separate non-transactional step and failures are reported

## Boundaries

- Must not create product tables (epic 5).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- Testcontainers vs CI service is settled as a dated Decision.
- Can-explain-it note: migration roles, expand/contract, and why types derive from the DB.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-1 (named roles), AD-3

## Notes

- Risk: high: every later data story relies on this harness being faithful.
- Decision: 2026-11-07, Owner-approved Simplification (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
