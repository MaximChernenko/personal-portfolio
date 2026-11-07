---
type: epic
title: "Publication failures are recoverable, and code can roll back safely"
parent: initiative-portfolio-cms
covers: []
after: []
refined: true
risk: high
status: dropped
---

# Publication failures are recoverable, and code can roll back safely

## Description

needs_attention closes the lane; the Owner-initiated repair fixes and fences its superseded set at dequeue (including superseded Unpublish operations, shown before confirmation), rebuilds the DB live set and resolves only with H-FENCE-1 evidence (late_promotion_not_excluded otherwise). The purge job never deletes the served release. Code rollback to the two previous Live code refs with eligibility checks and the contract-retirement check. Queue, repair, uncertain-outcome and rollback CMS surfaces (UX-H7). The SP-8 adversarial set becomes a permanent suite. Required for MVP completion: the lane and recovery semantics are a never-cut floor.

## Outcome

When a publication fails or gets stuck, the Owner recovers safely and can roll the renderer back, with no chance of a stale deployment winning.

## Requirements

- R1 (parent R30): an asynchronous failure or uncertain outcome is shown truthfully with safe next steps; the Owner can recover the lane.
- R2 (architecture AD-10, AD-11): repair fixes and fences its superseded set at dequeue, re-checks its frozen base at promote-intent, resolves only with H-FENCE-1 evidence, otherwise stays needs_attention (late_promotion_not_excluded); a new repair can supersede a stuck one.
- R3 (architecture AD-12): the purge job re-verifies the fence and never deletes the served release; failures are surfaced.
- R4 (architecture AD-24, AD-15): code rollback to the two previous Live code refs, Owner-initiated with step-up, with eligibility checked at enqueue, dequeue and promote-intent; ineligible commits get 409 rollback_not_eligible.
- R5 (architecture AD-20, AD-24): the contract-retirement check includes rollback candidates.

## Constraints

- Automatic repair stays off unless the host passed H-FENCE-1 with control-plane evidence (AD-11).
- Exposure timestamps and NDA audit records survive every resolution (AD-11).
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.

## Done when

- Implemented: repair operation with superseded-set fencing at dequeue, frozen-base check, H-FENCE-1 adapter integration, purge-job protections, code rollback within the window with eligibility checks, contract-retirement check, UX-H7 surfaces.
- Verified: the SP-8 adversarial set runs as a permanent suite; AD-24's required tests pass; a repair never resolves without H-FENCE-1 evidence.
- The MVP is complete only with this epic (lane and recovery semantics are a never-cut floor).

## Boundaries

- Automatic repair stays off unless the host passed H-FENCE-1 with control-plane evidence (AD-11).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-10, AD-11, AD-12, AD-15, AD-20, AD-24; Validation Gates SP-8
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Waits on epic-publish-project because: the working publication pipeline and reconciler.
- Gates: SP-8 (permanent suite); H-FENCE-1 (SP-H1) (none has run; see architecture Validation Gates).
- Waits on epic-publishing-hosting-validation for: the SP-H1 decision (2.10) before UX-H7 lands via a `bmad-ux` Update, ahead of this epic's UI stories.
- Waits on epic-owner-auth because: step-up for rollback initiation (7.9).
- Dropped: 2026-11-07. The Owner approved removing this epic with the architecture Simplification (decision record architecture-portfolio-cms/.working/simplification-2026-11-07.md §A, §B): with durable publication there is no lane, needs_attention, repair, fencing, H-FENCE-1, rollback window, contract-retirement check or queue/repair/rollback screens. Every entry (10.1–10.8) is dropped with it.
- Decision: 2026-11-07, Owner (REPLAN by Sofia). Still-required behaviour moved explicitly into epic 9: the guard that clean-up never touches the active deployment (10.3 → 9.11); conventional code rollback and the recovery runbooks with their guard tests (10.4, 10.8 → 9.19); the permanent adversarial suite becomes the V2 publication regression suite (10.7 → 9.13); the emergency takedown runbook and drill are 9.20. 10.1, 10.2, 10.5 and 10.6 have no successor (mechanisms removed). R30 stays covered by epic 9; this epic's covers is emptied. Dependents repointed: epic 12 (12.1, 12.5) and epic 14 no longer wait on this epic.
