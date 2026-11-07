---
type: epic
title: "Public Project page rendered as a static release"
parent: initiative-portfolio-cms
covers: [R2, R4, R13, R14, R16, R40, R41, R46, R49, R50, R57, R58, R61, R62]
after: []
refined: true
risk: medium
---

# Public Project page rendered as a static release

## Description

apps/site builds a static export from the public export (a fixture in CI). Owns the token pipeline (tokens.json -> generated tokens.css and tokens.ts with a CI regeneration check, FE-2) and Dark-only public-ui components in SCSS Modules: basic persistent header and navigation, the Project page, a static Homepage, localized not-found pages, and L1 locale routing with the Language Switch and English Fallback (SP-7 suite permanent; PRD-H8 limitation). Decides locale and theme preference storage together; head scripts and fonts proven by SP-F3 against the SP-F1 CSP result; initial JS measured by SP-F2; no CMS code in public bundles; cross-browser Playwright on the public pages. Built from a fixture bundle in CI; served publicly once epic 9 publishes it.

## Outcome

Visitors get a fast, accessible, bilingual-ready Project page that never depends on the API at view time.

## Requirements

- R1 (parent R2, MVP basic): every public page has a consistent header with the Owner's name and main navigation as text, before non-essential assets.
- R2 (parent R4, render part): a Project page opened directly renders complete content, the header and a route to related content; non-existent URLs get the localized not-found page.
- R3 (parent R13): pages exist under `/en/` and `/uk/`; a locale-less URL serves the stored manual choice else English; an explicit locale URL wins; nothing is inferred from browser language (PRD-H8 no-JS limitation applies).
- R4 (parent R14): the Language Switch opens the same item in the other Locale, never a not-found page; the choice is remembered; it is keyboard operable with name and state announced in both Locales.
- R5 (parent R16): a missing Ukrainian Tier-1 field shows the English Fallback with a text indicator and English declared programmatically; nothing renders empty.
- R6 (parent R40, MVP part): theme-ready tokens, Dark only, no toggle.
- R7 (parent R41, MVP part): no decorative motion.
- R8 (parent R46, R49, MVP part): initial JS and lab metrics are measured with a pinned profile and reported, not gating.
- R9 (parent R50): with enhancements blocked, the page still shows its content, navigation and contact links.
- R10 (parent R57, public part): public pages pass Playwright on Chromium, Firefox and WebKit.
- R11 (parent R58, public baseline): semantic HTML, keyboard operation and visible focus; zero serious or critical axe violations.
- R12 (parent R61, R62, public part): head scripts are compatible with the CSP option recommended by V1 and approved in the host decision record; the renderer never injects raw HTML and rechecks link schemes.
- R13 (architecture AD-17 FE-2): `tokens.json` is the implementation source of truth with `reconciledWith` and `divergences`; generated `tokens.css`/`tokens.ts` are committed and CI fails on regeneration mismatch; DESIGN.md drift is a non-blocking warning.
- R14 (architecture AD-12, AD-24): `output: 'export'`, `generateStaticParams` with `dynamicParams = false`, no ISR, Proxy or Server Actions; the build validates the export against its Zod schema and export schema version before building, and a mismatch fails before any page is written.
- R15 (architecture AD-19): typed repository dictionaries, no i18n library; `lang` set per page and per fallback section; fallback logic lives in the render model, never in components.

## Constraints

- SCSS Modules plus CSS custom properties; `@use`/`@forward` only; no Tailwind or runtime CSS-in-JS (AD-17).
- Self-hosted fonts via `next/font/local` after licence and Cyrillic glyph checks (AD-17, SP-F3).
- packages/public-ui renders render models only and fetches nothing (AD-2).
- Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).

## Done when

- Implemented: a static export builds from a fixture export with the Project page, a static Homepage, header and navigation, localized 404s, L1 routing, the Language Switch and English Fallback; the token pipeline and its CI check exist.
- The SP-7 locale-routing suite passes and stays permanent (no flash, Back/Forward, query and fragment kept, no-JS, previous-session preference, explicit URL wins).
- SP-F3 and SP-F2 results recorded; no CMS module in public bundles; zero serious/critical axe violations on three engines.
- Staging-verified (separate criterion): the page is served from a real site-sync deployment once epic 9 publishes it (9.17 preflight, 9.13 staging verification).

## Boundaries

- Not here: Light theme, toggle, motion (epic 17); SEO, Open Graph, JSON-LD, sitemaps (epic 18); CMS and Preview (epic 8); publication (epic 9).
- Contact link values on the static MVP header are static; CMS-managed Profile data arrives in epic 13.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-2, AD-12, AD-17, AD-18, AD-19, AD-24; Validation Gates SP-7, V1 (CSP), SP-F2, SP-F3
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Assumption: locale and theme preference storage (cookie vs localStorage) is decided together inside the SP-F3 spike story (architecture Deferred).
- Waits on epic-platform-baseline because: Project render-model v1 and path functions.
- Waits on epic-publishing-hosting-validation because: the V1 CSP result (2.1), for head scripts only; components proceed.
- Gates: SP-7 (permanent); SP-F2 (measurement); SP-F3 (none has run; see architecture Validation Gates).
- Decision: 2026-11-07, Owner. Tracer bullet is entry 1 (Project page from a fixture bundle), proving the static-export-from-bundle path before styling and locales.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Tracer 6.1 builds from a fixture export validated by Zod and its export schema version instead of a digest-checked bundle (criteria back to `refined: false`); SP-F3 (6.3) waits on V1 (2.1) instead of SP-F1.
