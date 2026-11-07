---
type: epic
title: "The Owner edits and previews a Project in the CMS"
parent: initiative-portfolio-cms
covers: [R25, R26, R27, R28, R29, R31, R35, R57, R58]
after: []
refined: true
risk: high
---

# The Owner edits and previews a Project in the CMS

## Description

apps/cms (Dark, English) lists Projects with Content State and plain-language state and action explanations (R35 MVP part), edits and Saves with unsaved-changes protection, accessible validation (UX-H8), conflict handling for the single 412 and its reasons (UX-H9, simplified 2026-11-07) and in-place re-authentication (FR-27). Preview renders the last saved Working Copy through the API render-model builder (built here for Project, reused by epic 9's export endpoint) and public-ui on the CMS origin, no-store and noindex, with the 'CMS commit differs from site commit' notice (D5, amended) and the reduced MVP parity suite (SP-6); cross-browser Playwright on the CMS. Screens may be built early against mocks typed from packages/contracts; no API security is weakened for them.

## Outcome

The Owner creates, edits and previews a Project confidently, without losing work to conflicts or session expiry.

## Requirements

- R1 (parent R25): the CMS lists Projects with their Content State.
- R2 (parent R26): explicit Save, unsaved state not by colour alone, leave warning, failed Save keeps content with retry, stale Save never overwrites.
- R3 (parent R27): each validation error names its field in text, is associated and announced; failures never discard content.
- R4 (parent R28): after expiry the editor content survives re-authentication and can be saved while the browser context exists.
- R5 (parent R29): Preview renders the saved non-live content through the public components, Owner-only, no-store and noindex, and never changes the public site.
- R6 (parent R31): the editor shows Pending Changes and offers Discard with confirmation.
- R7 (parent R35, MVP part): every Project state and action has a plain-language explanation on screen.
- R8 (parent R57, R58, CMS part): CMS screens pass on three engines and meet the CMS accessibility baseline.
- R10 (parent R58; architecture AD-14 auth accessibility floor): the sign-in, enrolment and recovery screens work with password managers and paste, use one OTP input, show no CAPTCHA, keep the username for re-authentication and state retry times.
- R9 (architecture AD-13, AD-24): one render-model builder in the API domain serves Preview and the export; Preview shows a 'CMS commit differs from site commit' notice (D5, amended 2026-11-07); the reduced parity suite (SP-6) is permanent.

## Constraints

- Contract-typed mocks only in development and tests; a CI check proves no mock code reaches the production CMS build; no API security is weakened.
- CMS is Dark-only and English (UX).
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.

## Done when

- Implemented: Project list, editor, Save, the 412 conflict presentation with each reason (UX-H9), validation display (UX-H8), re-authentication dialog (FR-27), Preview via the render-model builder; contract-typed mocks only in development and tests.
- Verified: Playwright suites (expiry, network errors, re-authentication, each 412 reason, several tabs) against the real API with a real Owner session; reduced SP-6 parity suite passes in CI; Preview responses are private, no-store and noindex; zero serious/critical axe violations; staging run after epics 4 and 7.
- Teach-back notes exist for the render-model builder and optimistic-concurrency UX.

## Boundaries

- Not here: Publish UI (epic 9), Unpublish and Delete (epic 12), media (epic 15), Light-theme Preview (epic 17).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-5, AD-13, AD-14, AD-24
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md

## Notes

- Waits on epic-project-content-api because: the lifecycle API and ETag contract.
- Waits on epic-public-project-page because: public-ui Project components.
- Waits on epic-owner-auth because: a real Owner session; screens before this use contract-typed mocks only.
- Gates: SP-6 (permanent parity suite) (none has run; see architecture Validation Gates).
- Waits on epic-platform-baseline because: render-model v1 and the UX handoffs (1.6, 1.10); and on epic-staging-delivery because: the CMS-origin forward and staging (4.7, 4.5).
- Decision: 2026-11-07, Owner (Simplification D, D5 amended; REPLAN by Sofia). 8.5 presents one 412 with its reason; 8.7 feeds the export; 8.8 builds the commit-differs notice (completed in 9.14); 8.11 tests each 412 reason. All are unpulled entries (refine = true), so no approved criteria changed.
