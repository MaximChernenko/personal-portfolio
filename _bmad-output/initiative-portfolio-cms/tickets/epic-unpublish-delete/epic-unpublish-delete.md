---
type: epic
title: "The Owner unpublishes and deletes Projects safely (MVP, cuttable)"
parent: initiative-portfolio-cms
covers: [R32, R33, R36]
after: []
refined: true
risk: medium
---

# The Owner unpublishes and deletes Projects safely (MVP, cuttable)

## Description

Unpublish is one transaction that materializes W per AD-4, increments content_version and writes a removal record of every public path; site-sync deploys without those paths, purges them and verifies removal from outside (404 on public and historical URLs), and the CMS shows Removal requested → Removed — verified, or Removal failed — act now with an alert and the emergency-takedown link (re-sliced 2026-11-07, Owner-approved Simplification D, E). Delete is a guarded DB operation for Draft or Unpublished Projects only, refused while references need the item (D7 simplified, no in-flight concept). Cuttable to Launch under the PRD capacity rule.

## Outcome

The Owner withdraws or removes a Project without leaving it reachable or breaking references.

## Requirements

- R1 (parent R32): Unpublish keeps the item Unpublished and requests removal; removal is verified only when every Project URL in both Locales, incl. old slugs, returns 404 from outside with cache bypass and no historical deployment URL serves it; a failed removal raises an alert pointing to the emergency takedown; it never cascades.
- R2 (parent R33): Delete only for Draft or Unpublished Projects after a confirmation naming the item; refused (409, naming the reasons) while any live or working reference or other data-model dependency needs it; slug tombstones and audit records stay.
- R3 (parent R36): the Unpublish and Delete rows of the transitions table hold, incl. Pending Changes becoming the current content.
- R4 (architecture AD-4, AD-11, D7 simplified): Unpublish is one transaction (If-Match; 409 while live dependants or inbound references need the item; live pointer and live references cleared; W materialized if absent; edit_version and content_version incremented; a removal_record listing every public path); site-sync deploys without those paths, purges them and its clean-up step verifies removal, reporting a failure to the heartbeat as an immediate fail; CMS states Removal requested → Removed — verified (date) → Removal failed — act now after 30 min with an external alert; Delete is a guarded DB operation with no in-flight concept.

## Constraints

- Cuttable to Launch under the capacity rule; if cut, these stories move to epic 14 (Owner Decision). The emergency takedown (9.20) is not part of this epic and is never cut.
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.

## Done when

- Verified: after Unpublish every URL in both Locales, incl. old slugs, returns 404 at the staging hostname with cache bypass, historical deployment URLs are protected, and the CMS shows Removed — verified; a forced verification failure raises the alert and Removal failed — act now; Delete is refused under every D7 condition (tested).
- If cut under the capacity rule (dated Decision), its stories move to epic 14 by re-slice, ids kept.

## Boundaries

- Not here: dependency protection across content types (epic 14).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-4, AD-7, AD-8, AD-10, AD-11, AD-12
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Waits on epic-publish-project because: the Publish transaction, purge and catch-up (9.5, 9.11, 9.18), the CMS status block (9.12) and the preflight (9.17).
- Waits on epic-project-content-api because: slug tombstones and reference constraints (5.5).
- Decision: 2026-11-07, Owner (Simplification D, E; REPLAN by Sofia). Epic re-sliced to 12.1 (Unpublish transaction with removal record), 12.7 (removal verification and states, new), 12.3 (guarded Delete, no in-flight concept), 12.4 (CMS with removal states), 12.5 (staging verification). Stays MVP-cuttable; no longer waits on epic 10.
- Dropped: 2026-11-07. 12.6 (UX-H4 handoff: landed, reduced to removal statuses, in the Owner-approved UX Update) and 12.2 (Working Copy materialization: now inside the Unpublish transaction, 12.1).
- Decision: 2026-11-07, Owner. The verified-removal requirements here apply when Unpublish ships; the emergency takedown (9.20) is independent and mandatory for the MVP.
