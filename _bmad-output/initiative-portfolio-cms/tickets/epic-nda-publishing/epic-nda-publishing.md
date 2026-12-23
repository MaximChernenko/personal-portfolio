---
type: epic
title: "NDA-sensitive content is published only after the checklist"
parent: initiative-portfolio-cms
covers: [R37, R38, R39]
after: []
refined: true
risk: high
status: done
---

# NDA-sensitive content is published only after the checklist

## Description

One NDA mark per Project and per Experience entry; one rule over the item's version and its published revisions, failing closed on what cannot be verified; the eight-item checklist at Publish, its approval bound to the exact revision and checklist version; visibility derived from the deployed version; replaces the MVP backend block only once verified (Simplification 2).

## Outcome

No unconfirmed NDA-sensitive content becomes publicly visible, and only revisions that became visible count as evidence.

## Done when

- The gate, the export and the image route each refuse an unapproved or unverifiable revision, and the authorized-vs-visible rules pass (a retry of the same revision needs no new confirmation; a revision never visible is never evidence); the MVP backend block is replaced; PRD-H7 landed with the Owner's approved wording.

## Boundaries

- Not here: launch content clearance (epic 20).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-9, AD-11

## Notes

- Waits on epic-case-studies-adrs because: Case Study and ADR parent chains.
- Waits on epic-media because: media covered by the checklist.
- Closed 2026-12-24. Its only story, 16.1 (f67511f), is done. Each criterion:
  - *Refusals:* Publish, the export and the image route each refuse an unapproved or unverifiable revision (integration tests; each safeguard was removed once by hand and a test failed).
  - *Authorized and visible kept apart:* a rebuild of the same revision needed no new confirmation and a new revision did (tests and staging). Whether a revision is public is derived from the deployed version; nothing in the product reports a revision as published evidence, so one that was never visible cannot be reported as such.
  - *MVP block:* replaced after the checks behind it existed.
  - *PRD-H7:* FR-35 has the Owner's approved wording (2026-12-23).
- Decision: 2026-12-23, Owner (story 16.1, D2): no marks on Case Study or ADR sections; the Project's mark covers them.
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). Exposure records and confirmations effective only at Live are replaced by authorized vs visible (AD-9 amended; R39 re-derived).
