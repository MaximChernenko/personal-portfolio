---
type: epic
title: "The Owner unpublishes and deletes Projects safely (MVP, cuttable)"
parent: initiative-portfolio-cms
covers: [R32, R33, R36]
after: []
refined: true
risk: medium
status: done
---

# The Owner unpublishes and deletes Projects safely (MVP, cuttable)

## Description

Unpublish and Delete for Projects (Simplification 2: Launch scope, before real production publication; one story, 12.1). Unpublish is one transaction and a `deploy-site` run that deploys without the item, deletes superseded deployments and purges; the API then checks 404s from outside while the CMS is open (Owner, 2026-12-24); the CMS shows Removed — verified or Removal failed — act now. Delete is guarded: Drafts, and Unpublished items whose removal is verified.

## Outcome

The Owner withdraws or removes a Project without leaving it reachable through our infrastructure or breaking references.

## Requirements

- R1 (parent R32): removal is verified only when every URL of the item (both locales, its ADR pages, media only it used) returns 404 from outside, plain and with cache bypass; a failure points to the emergency takedown; nothing cascades.
- R2 (parent R33): Delete only for Draft items, and Unpublished ones whose removal is verified, after a confirmation naming the item; refused while references need it; slug tombstones stay.
- R3 (parent R36): the Unpublish and Delete rows of the transitions table hold.

## Constraints

- The emergency-takedown drill (19.3) is separate and required before NDA-sensitive content.
- Stories follow the delivery workflow in CLAUDE.md and definition-of-done.md: compact plan, one review, honest implemented vs verified status.

## Done when

- 12.1 is done, with one verified removal on staging recorded.

## Boundaries

- None beyond the above.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4, AD-7, AD-8, AD-10, AD-11, AD-12
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Closed 2026-12-24. Its only story, 12.1 (c912124), is done, with one removal on staging recorded in `docs/staging-checklist.md` ("Verified removal"). Each requirement:
  - *R1:* removal is verified only when every address answers 404 from outside, plain and past the cache; a failure names its reason and links the emergency takedown; nothing cascades (tests; staging: 24 addresses from Frankfurt).
  - *R2:* Delete takes Drafts, and Unpublished items after the verification, once confirmed by name and with nothing referring to them; the slug stays reserved (tests and staging; the reserved slug by tests).
  - *R3:* the Unpublish and Delete rows of the transitions table hold (tests and staging).
  - *Accepted by the Owner:* the check covers one place. Cloudflare Kyiv still served cached copies after the verification, for up to about 7 days. 19.3 tested the production purge (2026-12-28): it does not reach these copies either, and the label is now "Removal check passed".
- For 12.1 (2026-12-24, from the 500s investigation, `../../deferred-work.md`):
  - A removal is verified only by a 404. Cloudflare can answer 500 for a while after a deployment: never count it as removed, and check again instead of failing on the first one.
  - `deploy-site` waits 180 s before it deletes superseded deployments and purges (AD-12, kept by the Owner on 2026-12-24), so after an Unpublish both come that much later. The Owner keeps the wait there too (12.1, 2026-12-24).
  - The new version is not served everywhere at once, so one early 404 from one place is not enough.
- Decision: 2026-12-24, Owner. 12.1 does not start before the Cloudflare 500s after site deployments are investigated and resolved (`../../deferred-work.md`). Removal verification needs reliable answers from the same host.
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Re-sliced as above; the merged, removed and replaced entries are dropped through their plans and named in the surviving entries. Older Notes below are history.
- Waits on epic-publish-project because: the Publish transaction, purge and catch-up (9.5, 9.11, 9.18), the CMS status block (9.12) and the preflight (9.17).
- Waits on epic-project-content-api because: slug tombstones and reference constraints (5.5).
- Decision: 2026-11-07, Owner (Simplification D, E; REPLAN by Sofia). Epic re-sliced to 12.1 (Unpublish transaction with removal record), 12.7 (removal verification and states, new), 12.3 (guarded Delete, no in-flight concept), 12.4 (CMS with removal states), 12.5 (staging verification). Stays MVP-cuttable; no longer waits on epic 10.
- Dropped: 2026-11-07. 12.6 (UX-H4 handoff: landed, reduced to removal statuses, in the Owner-approved UX Update) and 12.2 (Working Copy materialization: now inside the Unpublish transaction, 12.1).
- Decision: 2026-11-07, Owner. The verified-removal requirements here apply when Unpublish ships; the emergency takedown (9.20) is independent and mandatory for the MVP.
