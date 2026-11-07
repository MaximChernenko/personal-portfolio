---
id: 8
type: spike
title: "SP-F1: which CSP delivery works with real Next.js inline scripts on the candidate hosts?"
parent: epic-publishing-hosting-validation
covers: [R9]
after: [1, 1.1]
refined: true
hitl: true
risk: medium
---

# SP-F1: which CSP delivery works with real Next.js inline scripts on the candidate hosts?

## Description

**Question.** Which CSP delivery works with real Next.js inline scripts and our head scripts on the candidate hosts?

**Hypothesis.** Per-page hash CSP in host headers, or an early meta CSP, can cover Next.js inline scripts and the theme/locale bootstrap without unsafe-inline.

**Who waits.** Epic 4 header configuration, SP-F3 (epic 6), SP-H1.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 6 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- SP-2 verdict.
- Story 1.1's static export with a stand-in head script.

**Experiment:**

1. Generate per-page script hashes at build and emit them as host headers; load pages and record violations.
2. Try an early meta CSP and verify it precedes every script; record violations.
3. Externalize the bootstrap scripts and measure the first-paint effect.
4. Check header-only directives stay in HTTP headers on each host.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Each option has its resulting CSP, violations and host support recorded**
   Verify: `evidence/sp-f1-csp.md`
2. **A recommended option without unsafe-inline, or a limitation with residual risk presented for Owner approval**
   Verify: same file, recommendation with the Owner's note
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17 (CSP); Validation Gates SP-F1

## Notes

- On failure: Present the limitation and residual risk for approval; never add unsafe-inline automatically (Validation Gates SP-F1).
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-F1 is absorbed into V1 (2.1) by the Owner-approved Simplification C (2026-11-07); the CSP delivery comparison runs there.
