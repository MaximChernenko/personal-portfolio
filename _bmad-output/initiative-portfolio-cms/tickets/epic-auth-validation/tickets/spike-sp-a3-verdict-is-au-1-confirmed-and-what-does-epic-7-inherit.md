---
id: 5
type: spike
title: "SP-A3 verdict: is AU-1 confirmed, and what does epic 7 inherit?"
parent: epic-auth-validation
covers: [R1, R2, R3, R4, R5]
after: [2, 3, 4]
refined: true
hitl: true
risk: high
---

# SP-A3 verdict: is AU-1 confirmed, and what does epic 7 inherit?

## Description

**Question.** Is AU-1 confirmed, and what does epic 7 inherit?

**Hypothesis.** Every mandatory check passes or has an approved mitigation inside the architecture.

**Who waits.** Epic 7 (whole epic), PRD-H9.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 3 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- Groups 1–4 verdicts.

**Experiment:**

1. Tabulate all checks (22 plus additions) with results and evidence links.
2. For each failure, state the triggered decision (AU-1 reopened, R1 replay mechanism, backup-code storage, or the rule reopened).
3. Fix thresholds and session limits from groups 2 and 4.
4. Present to the Owner.

**Rules:**

- The harness pins better-auth 1.7.18 exactly with a committed lockfile; source reads cite the v1.7.18 release tag, never main (AD-14, AD-22).
- Harness secrets are generated locally and never committed; no real Owner credential or TOTP seed is used.
- The harness is throwaway; reuse in epic 7 needs review and tests like product code.

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **Every SP-A3 check appears with its result and evidence link**
   Verify: `evidence/sp-a3-verdict.md`
2. **AU-1 is marked confirmed or reopened by the Owner, dated**
   Verify: same file
3. **Fixed thresholds and limits are listed for epic 7**
   Verify: same file
4. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/epic-auth-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14; Validation Gates SP-A3

## Notes

- On failure: AU-1 reopened: Architecture is revisited for auth before epic 7 starts (AD-14).
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. Merged into the AU-1 go/no-go spike (3.1) by the 2026-11-07 REPLAN (Owner-approved Simplification C): with one spike left, its verdict is part of 3.1; thresholds are fixed by epic 7's regression suite (7.11).
