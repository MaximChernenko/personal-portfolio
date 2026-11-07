---
id: 9
type: story
title: "Dependency audit and public-bundle composition gates"
parent: epic-platform-baseline
covers: [R1, R5]
after: [2]
refined: true
hitl: false
risk: medium
---

# Dependency audit and public-bundle composition gates

## Description

Adds the security scanning and public-bundle checks the MVP requires, so CMS code can never ship to visitors unnoticed.

## Requirements

1. **Critical applicable findings block by a mechanical rule** (R5)
   **Given** the dependency audit with a written rule: severity critical, in the production dependency graph, and either a fix available or no time-boxed allowlist entry
   **When** an advisory meeting the rule is introduced
   **Then** CI fails and names it
   **And** findings outside the rule go to the documented review path without blocking; the review itself is a documented manual check
2. **CMS-only and Node-only code never reaches the public bundle** (R1)
   **Given** the public-bundle analysis
   **When** a planted CMS-only, editor, auth-client or Node-only module reaches apps/site through a transitive dependency that passes the import lint
   **Then** the bundle analysis fails and names the module

## Boundaries

- Must not weaken any earlier gate.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The review path for non-blocking findings is documented in the repository.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-2, AD-20 (PR gates)
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, NFR-SEC-4, NFR-PERF-3

## Notes

- Risk: medium: a missed critical advisory or CMS module is a real exposure.
