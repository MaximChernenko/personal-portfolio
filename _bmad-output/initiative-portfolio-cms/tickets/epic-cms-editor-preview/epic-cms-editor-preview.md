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

The static CMS (Simplification 2, served by apps/api) lets the Owner sign in, list Projects with their Content State, edit and Save with validation and unsaved-changes protection, handle conflicts, Pending Changes and Discard, and Preview through the render-model builder (8.7, done) and public-ui with a parity test. Built against the real API through the test composition root; no mocks.

## Outcome

The Owner creates, edits and previews a Project confidently, without losing work to conflicts or session expiry.

## Requirements

- R1 (parent R25): the CMS lists Projects with their Content State and plain-language explanations (R35, MVP part).
- R2 (parent R26): explicit Save, unsaved state not by colour alone, leave warning, a failed Save keeps content, a stale Save never overwrites.
- R3 (parent R27): each validation error names its field in text, is associated and announced.
- R4 (parent R28): after expiry the editor content stays and can be saved after signing in again.
- R5 (parent R29): Preview renders saved non-live content through the public components, Owner-only, no-store, and never changes the public site.
- R6 (parent R31): Pending Changes are shown, and Discard needs confirmation.
- R7 (parent R57, R58): CMS screens meet the CMS accessibility baseline (axe clean, keyboard, focus).
- R8 (AD-13, AD-24): one render-model builder serves Preview and the export; the parity test is permanent.

## Constraints

- The CMS is Dark and Light (story 17.1, Owner decision D2 of 2026-12-21) and English; no API security is weakened for the UI.
- Stories follow the delivery workflow in CLAUDE.md and definition-of-done.md: compact plan, one review, honest implemented vs verified status.

## Done when

- 8.1, 8.3, 8.5 and 8.8 are done.

## Boundaries

- Publish UI is 9.12; Unpublish and Delete are 12.1; media is epic 15.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-5, AD-13, AD-14, AD-24
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md

## Notes

- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Re-sliced as above; the merged, removed and replaced entries are dropped through their plans and named in the surviving entries. Older Notes below are history.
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
