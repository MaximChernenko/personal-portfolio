---
id: 7
type: spike
title: "SP-4: what happens to client navigation across a release switch under static export?"
parent: epic-publishing-hosting-validation
covers: [R8]
after: [1, 1.1]
refined: true
hitl: true
risk: medium
---

# SP-4: what happens to client navigation across a release switch under static export?

## Description

**Question.** What happens to client navigation across a release switch under static export?

**Hypothesis.** Client-side navigation after a release switch can request missing RSC payloads or chunks; a mitigation (e.g. hard navigation on a version mismatch) keeps visitors on working pages.

**Who waits.** AD-10 code_release finalization, epic 9.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 4 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- SP-2 verdict.
- Story 1.1's site skeleton; the spike adds a second page and client navigation in its own throwaway code.

**Experiment:**

1. Open a page on release R1, promote R2 with renamed chunks, navigate client-side; record errors and visible behaviour.
2. Try at least two mitigations and record their behaviour and cost.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **The observed failure modes are recorded per host**
   Verify: `evidence/sp-4-version-skew.md`
2. **A mitigation is chosen with a test that reproduces the switch**
   Verify: same file
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-10, AD-12; Validation Gates SP-4

## Notes

- On failure: Choose a mitigation; reopen AD-10 if none works (Validation Gates SP-4).
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-4 is removed by the Owner-approved Simplification C (2026-11-07): version skew becomes a story mitigation in 9.11 (architecture Deferred).
