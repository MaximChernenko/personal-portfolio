---
id: 5
type: spike
title: "SP-8b: does fencing hold against adversarial timing on the real host, and does rollback by rebuild work?"
parent: epic-publishing-hosting-validation
covers: [R5, R6]
after: [4]
refined: true
hitl: true
risk: high
---

# SP-8b: does fencing hold against adversarial timing on the real host, and does rollback by rebuild work?

## Description

**Question.** Does promotion fencing hold against adversarial timing on each real host (H-FENCE-1), and does rollback by rebuild work?

**Hypothesis.** Each remaining host offers a conditional promotion, a verified serialized deploy path, or an equivalent, so a superseded attempt cannot become or stay live after a newer fenced owner promotes; and an in-window code rollback rebuilds and goes Live without a retained historical deployment.

**Who waits.** SP-H1 (hard gate), AD-10, AD-11, AD-12, AD-24, epic 10.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 12 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- SP-8a.
- Prototype lease_epoch and lane-wide promotion_fence in the scratch DB, with the deploy job re-checking both before the switch.

**Experiment:**

1. Let a lease expire while the deploy job runs; confirm the stale job cannot promote.
2. Deliver delayed promoted/promote_error callbacks after a repair took over; confirm they are rejected, recorded and observed.
3. Make a superseded deploy job promote late, after the repair promoted; confirm the final live release is the repair's, or the repair stays needs_attention.
4. Fire concurrent repairs (two requests, duplicate dispatch, lease re-grant mid-run); confirm one promotion owner.
5. Roll forward after repair dequeue; confirm the repair fails before exposure. Supersede a repair held in needs_attention; confirm the lane reopens.
6. Confirm the purge job never deletes the served release.
7. Rollback: rebuild each of two prior code refs against current content and promote; try an out-of-window commit and an in-window commit made ineligible (no declared downgrade projection) and confirm both fail before exposure.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Each adversarial case has a pass/fail result per host**
   Verify: `evidence/sp-8b-fencing-rollback.md`, case table
2. **Each host's H-FENCE-1 mechanism is named and shown to work, or the host is marked failing SP-H1**
   Verify: same file, mechanism section
3. **Rollback by rebuild succeeds for both window candidates without any retained historical deployment; the out-of-window and ineligible in-window attempts fail before exposure with an explicit reason**
   Verify: same file, rollback section
4. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-10 (fencing tokens), AD-11, AD-12 (H-FENCE-1), AD-24; Validation Gates SP-8, SP-H1; Owner Decisions E2, E3

## Notes

- On failure: A host without a working H-FENCE-1 mechanism fails SP-H1; a fencing failure reopens AD-10 and AD-11; a rollback failure reopens AD-24 (Validation Gates SP-8, SP-H1).
- Check beyond the criteria (high risk): Run the late-deployment case three times with different delays.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-8b is removed by the Owner-approved Simplification C (2026-11-07): fencing and the rollback window are gone (best-effort checks with post-promotion detection; conventional rollback, AD-10, AD-24).
