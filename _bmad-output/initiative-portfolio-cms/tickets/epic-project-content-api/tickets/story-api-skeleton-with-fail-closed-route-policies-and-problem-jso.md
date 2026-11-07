---
id: 1
type: story
title: "API skeleton with fail-closed route policies and problem+json"
parent: epic-project-content-api
covers: [R7, R10]
after: [1.4, 1.2]
refined: true
hitl: false
risk: high
---

# API skeleton with fail-closed route policies and problem+json

## Description

Establishes the API's security boundary before any data exists: no route can exist without a policy, and errors never leak detail.

## Requirements

1. **A route without a policy cannot exist** (R7)
   **Given** the route registration mechanism
   **When** a route is declared without exactly one policy
   **Then** the app refuses to start and names the route
2. **Authentication comes before any lookup, for every non-public policy** (R7)
   **Given** production wiring with an unreachable database
   **When** unauthenticated requests hit owner and export routes for existing and non-existing ids
   **Then** each returns the same 401 problem+json without touching the database
   **And** the only policies are public, owner and export; owner and export deny every request until epic 7 and story 9.6 implement them (AD-15, amended 2026-11-07)
3. **Every error is problem+json** (R10)
   **Given** unknown paths, validation failures and a thrown exception
   **When** they are requested
   **Then** each returns problem+json with a ProblemCode and no stack trace or internal detail
4. **Health reveals nothing** (R7)
   **Given** the public health endpoint
   **When** it is requested
   **Then** it returns status only
5. **Logs are structured and redacted** (R10)
   **Given** requests carrying cookies, authorization headers, passwords, tokens, TOTP codes and recovery codes
   **When** they are logged
   **Then** the log is JSON and every one of those values is redacted (AD-22)
6. **A permanent route-policy enumeration test** (R7)
   **Given** the full route table under production wiring
   **When** CI runs the enumeration test
   **Then** every route is listed with its policy and every non-public route returns 401 unauthenticated; later epics' routes are covered automatically

## Boundaries

- Must not implement authentication or any test-only bypass reachable from production wiring.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- High risk: an independent review pass on the invariants and failure paths above.
- A can-explain-it note is required (significant or unfamiliar work).
- The test composition root is separate from production wiring, and a test proves production wiring cannot select it.
- Can-explain-it note: fail-closed policies and 401-before-lookup.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-project-content-api/epic-project-content-api.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-15; Consistency Conventions (Error shape, HTTP status, Logging)

## Notes

- Risk: high: this is the authorization boundary for every endpoint.
- Check beyond the criteria: Independent review lists every registered route with its policy and tries to register one without.
- Decision: 2026-11-07, Owner-approved Simplification D (REPLAN by Sofia). Criteria amended minimally; re-approved by the Owner 2026-11-07 after the pre-execution consistency check.
