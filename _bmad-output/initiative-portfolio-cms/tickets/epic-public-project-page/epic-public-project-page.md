---
type: epic
title: "Public Project page rendered as a static release"
parent: initiative-portfolio-cms
covers: [R2, R4, R13, R14, R16, R40, R41, R46, R49, R50, R57, R58, R61, R62]
after: []
refined: true
risk: medium
status: done
---

# Public Project page rendered as a static release

## Description

apps/site builds a static export from the public export (a fixture in CI). Owns the token pipeline (tokens.json -> generated tokens.css and tokens.ts with a CI regeneration check, FE-2) and Dark-only public-ui components in SCSS Modules: basic persistent header and navigation, the Project page, a static Homepage, localized not-found pages, and L1 locale routing with the Language Switch and English Fallback (SP-7 suite permanent; PRD-H8 limitation). Decides locale and theme preference storage together; head scripts proven by SP-F3 against the V1 CSP result (2.1) and fonts settled by the font verdict spike (11); initial JS measured by SP-F2; no CMS code in public bundles; cross-browser Playwright on the public pages. Built from a fixture bundle in CI; served publicly once epic 9 publishes it.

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
- Self-hosted fonts via `next/font/local` after licence and Cyrillic glyph checks (AD-17, font verdict 6.11).
- packages/public-ui renders render models only and fetches nothing (AD-2).
- Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).

## Done when

- Implemented: a static export builds from a fixture export with the Project page, a static Homepage, header and navigation, localized 404s, L1 routing, the Language Switch and English Fallback; the token pipeline and its CI check exist.
- The SP-7 locale-routing suite passes and stays permanent (no flash, Back/Forward, query and fragment kept, no-JS, previous-session preference, explicit URL wins).
- SP-F3, font verdict (11) and SP-F2 results recorded; no CMS module in public bundles; zero serious/critical axe violations on three engines.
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
- Gates: SP-7 (permanent); SP-F2 (6.8) run 2026-11-28, LOCAL lab only, Owner verdict accepted 2026-11-28 with the documented limitations, spike `done` 2026-11-28 (merged in PR #38 as `85844ac`); SP-F3 (6.3) run 2026-11-27, LOCAL only, Owner verdict accepted 2026-11-27 with the documented evidence limitations, spike `done` 2026-11-27 (merged in PR #35 as `4897da1`); the font verdict (11) accepted 2026-11-10 (see architecture Validation Gates).
- Decision: 2026-11-07, Owner. Tracer bullet is entry 1 (Project page from a fixture bundle), proving the static-export-from-bundle path before styling and locales.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Tracer 6.1 builds from a fixture export validated by Zod and its export schema version instead of a digest-checked bundle (criteria back to `refined: false`); SP-F3 (6.3) waits on V1 (2.1) instead of SP-F1.
- Decision: 2026-11-10, Owner (REPLAN by Sofia). The font decisions (approved families, weights and styles, licences, self-hosting format, Unicode coverage, delivery shape, bytes, preloading) are split out of SP-F3 (6.3) into the font verdict spike (11), which needs no CSP, hosting or 6.1 result because self-hosted fonts are same-origin; SP-F3 keeps the head scripts, CSP and preference storage and its prerequisites 6.1 and V1 (2.1). 6.10 waits on 11 and 6.4. SP-F3's 6 h cap is split 4 h / 2 h, so the initiative's spike total is unchanged. Intended order: 6.4, 11, 10, then the Homepage typography and visual fidelity revisited with the production fonts.
- Note: 2026-11-10. Owner decision: the architecture spine (AD-17 status and font rule, Validation Gates: SP-F3 row narrowed, new font verdict row) and `implementation-readiness.md` (fonts row) now assign the font checks to the font verdict (11), through a `bmad-architecture` reference update; the self-hosted font architecture is unchanged and no ADR was added.
- Decision: 2026-11-10, Owner. The Homepage typography and responsive-composition review against V2 in the production fonts, with small typography corrections, belongs to 6.10 (its criterion 4); no separate story.
- Decision: 2026-11-10, Owner. 6.6 does not wait on 6.10: sharing `apps/site/app/layout.tsx` is not a functional dependency; both keep their existing prerequisites. Not to be re-raised without new evidence.
- Decision: 2026-11-10, Owner. The Work index stays deferred (`deferred-work.md`, from 6.4 Q1); no ticket is created or refined until the Project page dependency chain is ready.
- Decision: 2026-11-10, Owner. The font verdict (11) stays focused: families, licences, weights and styles, Latin and Ukrainian Cyrillic coverage, self-hosting formats and practical delivery, as concise source-backed evidence; no extra experiments or documents; the implementation is 10.
- Decision: 2026-11-10, Owner. Font verdict (11) accepted as proposed (`evidence/font-verdict.md`): four self-hosted WOFF2 files, one per face (Fira Sans Extra Condensed 800, Fira Sans 400 and 600, Martian Mono instanced at wdth 87.5 with weight 500–600), each covering Latin, Latin Extended-A, Cyrillic and ₴, 173 KB in total; one `next/font/local` call per family; only Fira Sans Extra Condensed 800 preloaded as the starting point, revisited only on real browser evidence of a noticeable font-loading problem. The 6.11 entry in `tickets.toml` is its tracking record; no ticket file is created.
- Decision: 2026-11-27, Owner (SP-F3 verdict, Spike 6.3). Accepted with the documented evidence limitations.
  - Head scripts: the inline theme and locale scripts in the real `apps/site` export run while `<body>` is null and before **FCP** on Chromium, Firefox and WebKit, under option B (early meta CSP) and with no CSP, and survive hydration (LOCAL only).
  - Not established: execution before first paint (FP); Firefox and WebKit expose no FP, and Chromium FP times exist for 2 loads only. The absence of a visual flash is not established on any engine; the visual no-flash check goes to epic 17.
  - Stored-`uk` redirect: `/?q=1#f` → `/uk/?q=1#f` with no paint entry for `/` (no FP or FCP on Chromium; no FCP on Firefox and WebKit). Explicit locale URLs never redirect.
  - Preference storage (resolves the storage Assumption above): `localStorage`, separate `theme` (`light`/`dark`) and `locale` (`en`/`uk`) keys, allowlisted values, every access guarded, no cookie; revisit only if L2 is triggered.
  - D1: 6.6's localized not-found pages must not use inline styles; the CSP is not weakened for Next's default 404 page.
  - D2: permanent tests may exclude only the expected browser console message tied to the main document's intentional HTTP 404 response, in that test scenario; resource-loading errors, CSP violations, hydration errors and other runtime errors remain failures.
  - Option B stays a candidate: host delivery NOT RUN (4.4, 9.17, 9.13), approval in 2.11. The full V1 gate stays pending.
  - Downstream: 6.6 ships the production head scripts, the `locale` key, D1 and D2; 6.7 writes `locale` on an explicit choice; epic 17 writes `theme` and owns the visual no-flash check; SP-7 still gates L1 routing (Back/Forward, no-JS, crawler view).
  - The AD-17 and AD-19 notes are proposed in the evidence and not applied; they go to the architecture spine through a `bmad-architecture` reference update.
  - Evidence: `evidence/sp-f3-head-scripts.md`.
- Decision: 2026-11-28, Owner (SP-F2 verdict, Spike 6.8). Accepted with the documented limitations, as LOCAL lab evidence only; no real-host or field performance verification is claimed.
  - LOCAL lab: 25/25 clean cold runs (Lighthouse 13.6.0 mobile, simulated throttling). NFR-PERF-1 medians within target on `/`, `/en/`, `/uk/` and both Project pages (LCP ≈ 0.90 s, TBT ≤ 8 ms, CLS ≤ 0.0574); NFR-PERF-3 passes.
  - Initial external JS: 135,668 B estimated gzip-6 (137,532 B transferred), ≈ 99.5 % framework (approximate); `LocaleChoice` 433 B estimated gzip-6 (approximate).
  - **Launch JS budget approved:** Launch-only initial external JS ≤ 160,835 B, measured offline with gzip-6 over the build artifacts (framework baseline 135,235 B + 25 KiB).
    - It supersedes the transferred-byte method.
    - Transferred, brotli and inline sizes are reported separately.
    - Attribution limits are documented.
    - The baseline is reviewed after any Next.js or React upgrade.
    - No performance CI gate yet.
  - The Lighthouse mobile profile is recorded as the proposed NFR-PERF-1 lab profile. OQ-3 stays open, and no real-device equivalence is claimed.
  - **Findings:**
    - the `/favicon.ico` 404 console error goes to 6.9 (Refactor sweep), following the existing MC visual identity, with no separate story;
    - intermittent font-swap CLS below 0.1: no change.
  - No font, framework, dependency or other production change.
  - Option B stays a candidate (host delivery NOT RUN: 4.4, 9.17, 9.13; approval in 2.11). The V1 gate stays pending.
  - The SP-F2 result and the approved budget are recorded as AD-17 reference notes in the architecture spine. The AD-17 Rule and status are unchanged, and no architecture workflow was started.
  - Evidence: `evidence/sp-f2-js-baseline.md`.
- Decision: 2026-11-29, Owner (Story 6.9, Refactor sweep). Public-page Playwright is Chromium-primary (DoD item 2, Owner Decision D1 in the 6.9 plan).
  - **Superseded, not rewritten:** this supersedes the three-engine wording of R10, the Done-when line "zero serious/critical axe violations on three engines", and the three-engine criteria of 1.8, 6.4, 6.5 and 6.7. Those criteria stay as written; they were met when their stories shipped.
  - **From 6.9 on:** Chromium runs every functional and axe test, with axe on every distinct public page. Firefox and WebKit run the tests tagged `@cross-engine`: the whole SP-7 suite, the security checks, and the engine-sensitive checks plus axe on representative pages. Supported browsers and the WCAG 2.2 AA target are unchanged.
  - **Result:** 764 → 275 executions on 2 CI workers. The Browser and accessibility job took 4m10s on the PR and 3m59s on `main`, against 6m53s and 9m41s before; GitHub Actions times, with runner variance noted.
  - **Also delivered:** the MC favicon (the SP-F2 finding), the CSS-identical UI cleanup (one Owner-accepted 12-byte exception), and a fail-closed docs-only skip whose live run is deferred.
  - Story 6.9 `done` 2026-11-29 (merged in PR #39 as `362dfce`). Details and evidence: `tickets/story-refactor-sweep-plan.md`; the deferred findings: `deferred-work.md`, "Story 6.9".
- Decision: 2026-11-29, Owner. **Epic done.**
  - **Entries:** all 11 are `done` (6.1–6.11). The font verdict (11) ran on 2026-11-10 without a build plan; its `done` status is recorded at this closure by a status-only plan, from its accepted evidence.
  - **Done when:**
    - the implemented items are met;
    - the SP-7 suite passes and stays permanent;
    - SP-F3, the font verdict and SP-F2 are recorded;
    - no CMS module reaches the public bundle (`check:bundle`);
    - axe: no serious or critical violation, under the 6.9 matrix above.
  - **Not claimed:** the separate Staging-verified criterion. It is tracked by 9.17 and 9.13 once epic 9 publishes the site.
  - **Limitations kept:**
    - CSP and hosting evidence is LOCAL emulation only (4.4, 9.17, 9.13);
    - option B stays a candidate, and the V1 `gate_status` stays `pending` (approval in 2.11);
    - SP-F2 is lab-only, and OQ-3 stays open;
    - there is no visual no-flash claim (epic 17);
    - the real-host 404 status, `noindex` and canonical checks remain (4.4, 9.17, 9.13, epic 18);
    - the axe checks are an automated subset, not a WCAG 2.2 AA audit.
  - **Remaining work:** in `deferred-work.md`. The Work index (F2, with F3–F5) is a new-story candidate for the PO, not created here.
