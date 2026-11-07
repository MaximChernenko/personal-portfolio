---
id: 3
type: spike
title: "SP-A3 group 3: are second factors, enrolment and recovery safe under concurrency?"
parent: epic-auth-validation
covers: [R3, R5]
after: [1]
refined: true
hitl: true
risk: high
---

# SP-A3 group 3: are second factors, enrolment and recovery safe under concurrency?

## Description

**Question.** Are second factors, enrolment and recovery safe, including under concurrency?

**Hypothesis.** TOTP replay protection and single-use backup codes hold under concurrent requests; enrolment needs a CLI token; recovery yields only the restricted context; trustDevice and unused 2FA paths cannot bypass the second factor.

**Who waits.** AU-1 (A3-21, A3-22 consequences), epic 7 MFA and recovery stories, verdict.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 12 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- Group 1 harness.

**Experiment:**

1. A3-6 / A3-21: send two simultaneous requests with one valid TOTP code, 100 times; count double successes (R2 mechanism candidate).
2. A3-14 / A3-22: confirm backup codes are stored encrypted; consume one code concurrently twice, 100 times.
3. A3-7: sign in with a backup code; confirm recovery context only and the re-enrol → rotate → revoke → fresh sign-in path.
4. A3-10 and additions: bootstrap with and without a CLI enrolment token; a password alone on an unenrolled account must not open enrolment.
5. A3-17, A3-19 and additions: call unused 2FA endpoints, the 2FA-disable endpoint and the general backup-code viewing endpoint in every context; try trustDevice to skip TOTP.

**Rules:**

- The harness pins better-auth 1.7.18 exactly with a committed lockfile; source reads cite the v1.7.18 release tag, never main (AD-14, AD-22).
- Harness secrets are generated locally and never committed; no real Owner credential or TOTP seed is used.
- The harness is throwaway; reuse in epic 7 needs review and tests like product code.

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **Each check passes or fails with its attempts recorded**
   Verify: `evidence/sp-a3-group-3.md`
2. **Concurrency tests report the double-success count (must be zero)**
   Verify: same file, concurrency table
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/epic-auth-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14 (MFA, backup codes, recovery, enrolment); Validation Gates SP-A3

## Notes

- On failure: A3-21 fail → R1 replay mechanism or an upstream fix; A3-22 fail → reopen backup-code storage; others reopen their rule (Validation Gates SP-A3).
- Check beyond the criteria (high risk): Re-run the concurrency tests with 4 parallel requests instead of 2.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-A3 is reduced to the AU-1 go/no-go by the Owner-approved Simplification C (2026-11-07); A3-21 and A3-22 move into the go/no-go spike (3.1); A3-6, A3-7, A3-10, A3-14, A3-17, A3-19, the enrolment-token and 2FA-disable checks move into epic 7's permanent regression suite (7.11). No security check is removed.
