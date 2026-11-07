---
id: 10
type: spike
title: "SP-H1 staging: which hosts pass every hard gate, and which do we choose?"
parent: epic-publishing-hosting-validation
covers: [R11]
after: [2, 3, 4, 5, 6, 7, 8, 9]
refined: true
hitl: true
risk: high
---

# SP-H1 staging: which hosts pass every hard gate, and which do we choose?

## Description

**Question.** Which staging hosts pass every hard gate, and which does the Owner choose?

**Hypothesis.** At least one candidate stack passes every hard gate at about $0/month for staging.

**Who waits.** Epic 4 (whole epic), epic 7 (proxy chain and hash parameters), epics 9–11.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 6 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- Verdicts of SP-2, SP-1, SP-3, SP-8a, SP-8b, SP-9, SP-4, SP-F1 and SP-A1/A2.

**Experiment:**

1. Check the remaining hard gates per host: authenticated staging on every origin (CMS, API, static), security-header support (HSTS, CSP from SP-F1, noindex), dependency drift between bursts handled by automated update PRs, provider terms, runtime version gates (Node ≥ 24 LTS, PostgreSQL ≥ 17), backup/restore feasibility, per-locale 404 routing, inactivity suspension/expiry/deletion policies and credential or token expiry across long gaps.
2. Estimate expected and plausible worst-case monthly cost per stack (requests, compute, storage, network, CI minutes, backups).
3. Score passing hosts on latency, cost, lock-in and ops effort.
4. Write the decision record with hosts, H-FENCE-1 mechanism, fallbacks and any recorded runtime fallback; present it to the Owner.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Every hard gate has a pass/fail per host with its source (spike record or provider document, dated)**
   Verify: `evidence/sp-h1-staging-decision.md`, gate table
2. **Expected and worst-case monthly costs and configured limits are recorded per stack**
   Verify: same file, cost section
3. **The Owner approved the chosen staging stack, or asked for another candidate**
   Verify: same file, Owner's dated decision
4. **Each AD named in the epic's gates is marked confirmed or reopened, and PRD-H6 has the SP-1 result**
   Verify: same file, AD status table
5. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-23; Validation Gates SP-H1; Deferred hosting shortlist
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/implementation-readiness.md, §2 open items

## Notes

- On failure: No host passes: try the next candidate (VPS), and reopen AD-23's envelope (Validation Gates SP-H1).
- Check beyond the criteria (high risk): Re-check provider pricing and terms pages on the decision day; cite their dates.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. The separate SP-H1 bake-off is removed by the Owner-approved Simplification C (2026-11-07); the Owner-approved host decision record is 2.11, fed by V1, V2 and V3.
