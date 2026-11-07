---
id: 2
type: spike
title: "SP-A3 group 2: do sessions expire, rotate and resist CSRF as required?"
parent: epic-auth-validation
covers: [R2, R5]
after: [1]
refined: true
hitl: true
risk: high
---

# SP-A3 group 2: do sessions expire, rotate and resist CSRF as required?

## Description

**Question.** Do sessions expire, rotate and resist CSRF as required?

**Hypothesis.** With cookieCache off, disableSessionRefresh and a gate-enforced idle limit, sessions meet AD-14 lifetimes under polling; credential changes revoke others; origin and custom-header checks stop CSRF.

**Who waits.** Epic 7 session and CSRF stories, verdict.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 8 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- Group 1 harness.

**Experiment:**

1. A3-5: confirm cookieCache off changes behaviour (revocation is immediate).
2. A3-8: poll passive reads for longer than the idle limit and confirm expiry; confirm absolute expiry at 24 h with a shortened test clock.
3. A3-9: change password and factor; confirm other sessions are invalidated.
4. A3-11: send cross-site, wrong-Origin, missing-header and GET-mutation requests; confirm refusal.
5. A3-15: test the __Host- cookie prefix; A3-16: test step-up on a sensitive operation.

**Rules:**

- The harness pins better-auth 1.7.18 exactly with a committed lockfile; source reads cite the v1.7.18 release tag, never main (AD-14, AD-22).
- Harness secrets are generated locally and never committed; no real Owner credential or TOTP seed is used.
- The harness is throwaway; reuse in epic 7 needs review and tests like product code.

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **Each check passes or fails with its negative cases recorded**
   Verify: `evidence/sp-a3-group-2.md`
2. **Measured idle and absolute behaviour is recorded against the provisional limits**
   Verify: same file
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/epic-auth-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14 (session properties, lifetimes, CSRF); Validation Gates SP-A3

## Notes

- On failure: Reopen the corresponding AD-14 rule (Validation Gates SP-A3).
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-A3 is reduced to the AU-1 go/no-go by the Owner-approved Simplification C (2026-11-07); these checks (A3-5, A3-8, A3-9, A3-11, A3-15, A3-16) move into epic 7's permanent regression suite (7.11). No security check is removed.
