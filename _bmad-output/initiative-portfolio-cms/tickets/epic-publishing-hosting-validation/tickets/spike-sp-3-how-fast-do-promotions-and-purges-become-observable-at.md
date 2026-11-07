---
id: 3
type: spike
title: "SP-3: how fast do promotions and purges become observable at the public hostname?"
parent: epic-publishing-hosting-validation
covers: [R3]
after: [1]
refined: true
hitl: true
risk: high
---

# SP-3: how fast do promotions and purges become observable at the public hostname?

## Description

**Question.** How quickly do promotions and purges become observable at the public hostname, and how consistent are observations?

**Hypothesis.** A marker switch and a purge are consistently observable within a bounded time per host, short enough for the reconciler's evidence rules.

**Who waits.** SP-8a/8b (repair evidence), AD-11 evidence thresholds, epic 9's reconciler, epic 12.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 5 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- SP-2 verdict.
- The SP-2 fixture site with a marker file carrying an operation id and manifest digest.

**Experiment:**

1. Promote alternating releases 20 times; poll the marker at the public hostname with cache-bypassing reads every second; record time to first and to stable observation.
2. Poll from two networks to detect mixed-release observations; record any flip-flop.
3. Where the host offers a control-plane API, read the assigned deployment (O2) alongside the marker (O3) and record disagreements.
4. Measure purge → 404 for removed paths 10 times.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Per host: distributions of promote→marker and purge→404 times**
   Verify: `evidence/sp-3-propagation.md`
2. **Mixed-release observations and O2/O3 disagreements are recorded with their duration**
   Verify: same file
3. **A proposed propagation bound and deadline per host, with the reasoning**
   Verify: same file, bound section
4. **Pass condition: each continuing host shows a stable bound with no marker flip-flop or mixed-release observation beyond it in any run**
   Verify: same file, verdict
5. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-11 (O1–O3, evidence), AD-12 cache policy; Validation Gates SP-3

## Notes

- On failure: No stable bound, or unbounded mixed observations, reopens AD-11's evidence rules (Validation Gates SP-3).
- Check beyond the criteria (high risk): Re-run 5 promotions at a different hour to check the bound is not time-of-day dependent.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-3 is removed by the Owner-approved Simplification C (2026-11-07): no reconciler needs a propagation bound; promotion and purge observation are measured in V1 (2.1) and V2 (2.2).
