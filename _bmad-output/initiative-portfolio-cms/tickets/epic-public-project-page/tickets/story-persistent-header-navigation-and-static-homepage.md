---
id: 4
type: story
title: "Persistent header, navigation and static Homepage"
parent: epic-public-project-page
covers: [R1, R7, R9, R10, R11]
after: [2]
refined: true
hitl: false
risk: low
---

# Persistent header, navigation and static Homepage

## Description

Gives every public page the identity-first header and a static Homepage, meeting the MVP's basic FR-2.

## Requirements

1. **Identity and navigation are text, everywhere, before non-essential assets** (R1)
   **Given** any public page with fonts, images and non-essential scripts blocked
   **When** it loads in Playwright
   **Then** the header shows the Owner's name and main navigation as text, and the header markup precedes non-essential assets in source order
2. **Contact links work without JavaScript** (R9)
   **Given** the static Homepage
   **When** it is opened with JavaScript disabled
   **Then** the identity, navigation and contact links are present and usable
3. **Keyboard and focus work** (R11)
   **Given** the header and Homepage
   **When** they are used by keyboard on Chromium, Firefox and WebKit
   **Then** every control is reachable with visible focus, and axe reports no serious or critical violation
4. **No decorative motion** (R7)
   **Given** the public styles
   **When** CI runs the style lint and a computed-style check
   **Then** no animation or transition is declared outside an allowlist of functional ones, and computed animation is none on the public pages

## Boundaries

- Must not add CMS-managed Profile data (epic 13).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Risk: low: presentational.
