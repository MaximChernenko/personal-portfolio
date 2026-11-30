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
- Waits on epic-publish-project because: the Publish transaction's revision snapshot and real Publish (9.5), for 8.7 only (Decision 2026-11-30, initiative Notes).
- Decision: 2026-11-07, Owner (Simplification D, D5 amended; REPLAN by Sofia). 8.5 presents one 412 with its reason; 8.7 feeds the export; 8.8 builds the commit-differs notice (completed in 9.14); 8.11 tests each 412 reason. All are unpulled entries (refine = true), so no approved criteria changed.
- Source conflict: R5 and R9 (8.7 refinement, 2026-11-30) — AD-8 and Story 9.5 criterion 7 assign a slug only at first Publish and never in the Working Copy, while render-model v1 requires a slug and per-Locale routes, so a never-published Draft has no slug to build Preview from. Settled by Decision D1 below.
- Source conflict: R5 (8.7 refinement, 2026-11-30) — R5 (parent R29) says Preview renders "the saved non-live content", while render-model v1 admits only publish-tier content (visible title, summary, role and key outcomes, an Evidence Label) and EXPERIENCE.md (UX-H8) forbids a partial render. Settled by Decision D2 below; R5's wording is not changed here.
- Source conflict: R9 (8.7 refinement, 2026-11-30) — AD-6 makes a revision's persisted available Locales authoritative, while the Working Copy path computes them; nothing said which wins if they disagree. Settled by Decision D3 below.
- Source conflict: R9 (8.7 refinement, 2026-11-30) — AD-9 names no export gate, and the MVP Publish block keeps sensitive content off the live set except through writes outside the API (Story 9.5 D7), while Preview must show sensitive Drafts to the Owner. Settled by Decision D4 below.
- Decision: 2026-11-30, Owner (8.7 D1). The render-model builder receives the slug and never derives one. Preview (8.8) passes the registry slug, or for a never-published item a provisional slug from the slug function; the provisional slug is a Preview concern only: it never reserves a public slug, never promises the final public URL, and never resolves to another publicly available item with the same slug (handoff on entry 8).
- Decision: 2026-11-30, Owner (8.7 D2). Content that fails the publish tier produces no render model, and Preview shows its UX-H8 failure state. Accepted product limitation: an incomplete Draft cannot be previewed until it meets the existing publish-tier rules. No partial or relaxed render model is introduced.
- Decision: 2026-11-30, Owner (8.7 D3). A revision's persisted available Locales are authoritative (AD-6); a disagreement with the shared availability function fails the build closed.
- Decision: 2026-11-30, Owner (8.7 D4). The builder makes no NDA or publication decision. Public-field allowlisting is distinct from publication authorization: a successfully built render model is not proof that content is safe for public disclosure. The export (9.6) is recommended to check each live revision's stored governance with the existing effectiveSensitivity function before transformation, without duplicating the NDA policy, and to fail the whole export on a malformed, inconsistent or sensitive live revision; 9.6 refinement finalizes the exact behaviour (handoff on epic-publish-project entry 6).
- Decision: 2026-11-30, Owner (8.7 D5). Source selection, reading and authorization belong to the consumers (8.8 one item; 9.6 the live set in one snapshot transaction); 8.7 ships only the pure, Project-specific builder, independent of database, HTTP, authorization and consumer identity. Story 9.5 is an explicit prerequisite of 8.7.
