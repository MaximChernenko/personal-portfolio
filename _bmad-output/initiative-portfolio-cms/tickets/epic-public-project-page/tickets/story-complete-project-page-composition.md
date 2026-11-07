---
id: 5
type: story
title: "Complete Project page composition"
parent: epic-public-project-page
covers: [R2, R9, R10, R11, R12]
after: [4]
refined: true
hitl: false
risk: medium
---

# Complete Project page composition

## Description

Renders every MVP Project field safely, through the same components Preview will use.

## Requirements

1. **Every field renders in design order** (R2)
   **Given** a fixture Project with every field filled
   **When** its page is built
   **Then** every field appears in the order the design specifies, with a route to related content
2. **Rich text cannot inject** (R12)
   **Given** rich-text values with script-like link schemes, event-handler-like attributes and HTML strings
   **When** they are rendered
   **Then** no raw HTML is injected and unsafe links are neutralized
3. **Internal links resolve canonically** (R12)
   **Given** RouteRefs in the render model
   **When** they are rendered through the site's addressing context
   **Then** each resolves to the canonical AD-8 path
4. **Accessible on three engines** (R10, R11)
   **Given** the Project page
   **When** Playwright and axe run on Chromium, Firefox and WebKit
   **Then** they pass with no serious or critical violation, and the page is usable with JavaScript disabled (R9)

## Boundaries

- Must not fetch data in packages/public-ui (AD-2).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-2, AD-18, AD-24
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md

## Notes

- Risk: medium: the renderer is an XSS surface.
