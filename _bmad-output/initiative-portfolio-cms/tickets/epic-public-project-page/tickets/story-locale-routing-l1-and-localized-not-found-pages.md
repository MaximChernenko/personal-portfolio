---
id: 6
type: story
title: "Locale routing L1 and localized not-found pages"
parent: epic-public-project-page
covers: [R3, R15]
after: [3, 4, 1.3]
refined: true
hitl: false
risk: medium
---

# Locale routing L1 and localized not-found pages

## Description

Delivers L1 locale routing with its permanent tests, the PRD's bilingual foundation for the MVP.

## Requirements

1. **Explicit locale URLs win** (R3)
   **Given** a visitor with a stored Ukrainian preference
   **When** they open an /en/ URL
   **Then** they get English
2. **Locale-less URLs follow the stored choice only, without flash** (R3)
   **Given** a locale-less URL
   **When** it is opened with no preference, then with a stored Ukrainian preference
   **Then** the first shows English with a canonical link to /en/; for the second, first contentful paint of the locale-less document never occurs before navigation to /uk/ commits (Playwright trace: no paint event of the locale-less page), with the redirect done by location.replace so Back does not loop
3. **Browser language is never used** (R3)
   **Given** a browser with navigator.languages set to Ukrainian and no stored preference
   **When** a locale-less URL is opened
   **Then** English is shown with no prompt and no redirect
4. **Navigation state survives** (R3)
   **Given** a locale-less URL with a query string and fragment
   **When** the early redirect runs
   **Then** both are preserved and Back/Forward behave normally
5. **No-JS behaviour is the documented limitation** (R3)
   **Given** JavaScript disabled with a stored Ukrainian preference
   **When** a locale-less URL opens
   **Then** English is shown (PRD-H8)
6. **Not-found pages are localized** (R15)
   **Given** the static export
   **When** CI inspects it and serves it under local host-rule emulation
   **Then** a 404 page exists per locale with the right lang and is served for unknown /en/ and /uk/ paths locally; served routing on the real host is an external gate verified in 4.4, 9.17 and 9.13
7. **The head script fits the chosen CSP** (R3, R15)
   **Given** the V1/SP-F3 CSP shape emulated locally (SP-F1 was absorbed into V1 on 2026-11-07)
   **When** pages load in Playwright on three engines
   **Then** zero CSP violations are reported and no unsafe-inline is used

## Boundaries

- Must not add an i18n library or infer locale from the browser.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies.
- A can-explain-it note is required (significant or unfamiliar work).
- The SP-7 suite is marked permanent in CI.
- Can-explain-it note: why the redirect is client-side and preference-only.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-8, AD-19; Validation Gates SP-7
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, FR-12, FR-13

## Notes

- Risk: medium: routing mistakes break every shared link.
