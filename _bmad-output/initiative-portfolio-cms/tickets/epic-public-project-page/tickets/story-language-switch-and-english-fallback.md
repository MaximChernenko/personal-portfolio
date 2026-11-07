---
id: 7
type: story
title: "Language Switch and English Fallback"
parent: epic-public-project-page
covers: [R4, R5, R10, R15]
after: [6, 5]
refined: true
hitl: false
risk: medium
---

# Language Switch and English Fallback

## Description

Lets visitors change language on any page and never see an empty or broken translation.

## Requirements

1. **Switching keeps the item** (R4)
   **Given** a Project page in English
   **When** the visitor uses the Language Switch
   **Then** the same Project opens in Ukrainian, or its English Fallback with the indicator, never a not-found page
2. **The choice is remembered** (R4)
   **Given** a manual switch to Ukrainian
   **When** the visitor later opens a locale-less URL
   **Then** it opens in Ukrainian
3. **The switch is accessible in both locales** (R4, R10)
   **Given** the Language Switch
   **When** Playwright inspects the accessibility tree and operates it by keyboard on three engines
   **Then** its accessible name and current state are correct in both locales (CI); the screen-reader announcement is a documented manual check with VoiceOver
4. **Fallback is marked and never empty** (R5, R15)
   **Given** a Project missing Ukrainian Tier-1 fields
   **When** its Ukrainian page is opened
   **Then** English content shows with a text indicator and lang=en, and no empty field, section or placeholder key renders

## Boundaries

- Must not compute fallback in components; it comes from the render model (AD-19).

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-19, AD-24
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Risk: medium: visible to every Ukrainian visitor.
