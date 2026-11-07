---
id: 8
type: story
title: "Browser and accessibility gates"
parent: epic-platform-baseline
covers: [R2, R3]
after: [2]
refined: true
hitl: false
risk: low
---

# Browser and accessibility gates

## Description

Turns browser support and the accessibility baseline into blocking checks before any public or CMS screen is built.

## Requirements

1. **Browsers are defined once** (R2)
   **Given** the committed browserslist
   **When** the build targets are read
   **Then** they cover current and previous Chrome, Edge, Firefox and Safari incl. iOS Safari and Android Chrome
2. **Smoke tests run on three engines** (R2)
   **Given** the existing site and CMS pages
   **When** CI runs Playwright
   **Then** the smoke tests run on Chromium, Firefox and WebKit, and a failure in one engine blocks the PR
3. **Accessibility violations block merge** (R3)
   **Given** automated axe checks on the existing pages
   **When** a PR introduces a serious or critical violation
   **Then** CI fails and names the rule and element

## Boundaries

- Must not set a JavaScript budget (SP-F2 and Launch).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- The job runs as its own CI job.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17 (NFR-COMPAT-1), AD-20 (PR gates)

## Notes

- Risk: low: well-trodden tooling.
