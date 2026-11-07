---
id: 4
type: spike
title: "SP-A3 group 4: does layered throttling stop abuse without locking out the Owner?"
parent: epic-auth-validation
covers: [R4, R5]
after: [1]
refined: true
hitl: true
risk: high
---

# SP-A3 group 4: does layered throttling stop abuse without locking out the Owner?

## Description

**Question.** Does layered throttling stop abuse without letting an attacker lock the Owner out?

**Hypothesis.** Per-IP limits, the framework's bounded second-factor lockout, separate recovery throttling and alerts stop guessing, and no permanent or daily lockout exists.

**Who waits.** Epic 7 throttling and logging stories, verdict (thresholds).

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 8 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- Group 1 harness.
- A local alert sink (mail catcher or webhook receiver) standing in for the external alert channel.
- A simulated proxy chain in front of the harness with trustedProxies set to it; the real-chain check is handed to epic 7's staging drill.

**Experiment:**

1. A3-12: try to bypass per-IP limits (header spoofing, IPv6 within one /64, parallel bursts).
2. Distributed attack: many source IPs against one account; confirm the Owner can still sign in after the bounded window.
3. Lockout abuse and recovery DoS: try to keep the Owner locked out; confirm only short, bounded lockouts.
4. Confirm the alert fires at the provisional threshold and on password-correct-TOTP-wrong.
5. A3-13: confirm every auth event is in security_event with minimal metadata and no secrets; A3-18: confirm Argon2id runs through the supported hooks.

**Rules:**

- The harness pins better-auth 1.7.18 exactly with a committed lockfile; source reads cite the v1.7.18 release tag, never main (AD-14, AD-22).
- Harness secrets are generated locally and never committed; no real Owner credential or TOTP seed is used.
- The harness is throwaway; reuse in epic 7 needs review and tests like product code.

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **Each check passes or fails with its attempts recorded**
   Verify: `evidence/sp-a3-group-4.md`
2. **Proposed thresholds for per-IP, lockout, alert and recovery limits, with the measurements behind them**
   Verify: same file, thresholds section
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/epic-auth-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14 (layered throttling, D9), AD-22 (alerts); Validation Gates SP-A3

## Notes

- On failure: Reopen the corresponding AD-14 throttling rule (D9) (Validation Gates SP-A3).
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-A3 is reduced to the AU-1 go/no-go by the Owner-approved Simplification C (2026-11-07); A3-12, A3-13, A3-18 and the D9 throttling, alerting and abuse negatives move into epic 7's permanent regression suite (7.11), which also fixes the thresholds. No security check is removed.
