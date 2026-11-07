---
id: 2
type: story
title: "Initial CI workflow with secret scanning"
parent: epic-platform-baseline
covers: [R4, R6, R7]
after: [1]
refined: true
hitl: false
risk: medium
---

# Initial CI workflow with secret scanning

## Description

Makes the dependency direction and basic quality gates enforceable on every PR from the start, and protects the repository from secrets before anything sensitive exists.

## Requirements

1. **Every forbidden import edge blocks merge** (R7)
   **Given** the allowed edges of the AD-2 diagram
   **When** a PR adds any edge outside them (site or public-ui importing cms, api, the editor or the auth client; cms importing api; api importing anything but contracts; contracts importing anything) or a cycle
   **Then** CI fails and names the violating import
2. **Type, lint, test and build failures block merge** (R6)
   **Given** the PR workflow
   **When** a PR contains a type error, a lint error, a failing Vitest test or a broken build
   **Then** CI fails on that step
   **And** a clean PR passes every step
3. **Secrets are caught before and after commit** (R4)
   **Given** the CI secret scan and the pre-commit hook
   **When** a change contains a planted fake credential
   **Then** the CI scan fails the PR (CI-verifiable); the pre-commit hook refusing it locally is a documented manual check
   **And** only `.env.example` files are tracked
4. **Workflow hardening is enforced automatically** (R6)
   **Given** an automated check over every workflow file, including those later stories add
   **When** a workflow uses an action not pinned by commit SHA, uses `pull_request_target`, uploads build output as an artifact, caches anything but dependencies, or lacks `NEXT_TELEMETRY_DISABLED=1`
   **Then** CI fails and names the workflow and rule (AD-20, AD-22)

## Boundaries

- Must not add accessibility, browser, bundle or dependency-audit gates; stories 8 and 9 own them.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- ESLint vs Biome is settled as a dated Decision in the epic Notes.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-2, AD-20 (PR gates), AD-22 (CI hardening, secret scanning)

## Notes

- Risk: medium: a weak first workflow lets secrets or boundary violations in early.
