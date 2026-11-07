---
id: 11
type: spike
title: "Host decision record: which staging host stack do we adopt?"
parent: epic-publishing-hosting-validation
covers: [R11]
after: [1, 2, 9]
refined: true
hitl: true
risk: high
gate_status: pending
---

# Host decision record: which staging host stack do we adopt?

## Description

**Question.** Given the V1, V2 and V3 evidence, which host stack does staging adopt, by which mechanisms, at what cost, and with which fallback?

**Hypothesis.** One candidate passes every V1 requirement and the V2 and V3 checks, so the choice is made on weighted criteria (latency, expected and worst-case cost, lock-in, operations effort) among passing candidates only, with no requirement weakened.

**Who waits.** Epic 4 (4.1 provisioning, 4.4 headers and CSP option), epic 7 (7.2 host for hashing parameters), epic 9 (9.16 deploy job adapter), epic 11 (managed backup configuration). Replaces the separate SP-H1 staging bake-off (dropped 2026-11-07); the production part stays with epic 19.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/host-decision-record.md`, then the epic's Notes and the initiative Notes as a dated Owner Decision.

## Approach

**Timebox:** 2 h of Owner effort (Claude Code assisted), consolidation only. Missing evidence is never filled in here; it sends the question back to the spike that owns it, or is recorded as inconclusive with options.

**Prerequisites:**

- V1 (2.1), V2 (2.2) and V3 (2.9) verdicts, each read and dated by the Owner.

**Experiment:**

1. Tabulate each candidate's V1 requirement results, V2 scenario results and latency, and V3 proxy and hashing results; strike out any candidate that failed a requirement.
2. For each remaining candidate, record the mechanism used for: atomic promotion, reading the active deployment's version, purge, historical-URL protection, manual emergency takedown, staging protection, headers and CSP, per-locale 404, managed backups.
3. Record whether the host enforces conditional promotion (if yes, adopt it as configuration; if not, state the accepted residual check-to-promotion race, AD-10).
4. Score the remaining candidates on latency, expected and worst-case monthly cost, lock-in and operations effort; record runtime version gates and any fallback (Node, PostgreSQL) as explicit decisions.
5. Present the record to the Owner for explicit approval.

**Rules:**

- No requirement is weakened because a host lacks a capability; such a host already failed V1 (AD-12, AD-23).
- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs (AD-22).
- If the timebox is reached without a decision: record it as inconclusive with the remaining uncertainty and options; never extend automatically (Owner Decision 2026-11-07).
- Verification class: every criterion is a documented manual check (the record and the Owner's dated approval); it consolidates the V1–V3 external-gate evidence and adds none of its own.
- Status: `refined: true` means this plan and its criteria are Owner-approved (approved 2026-11-07); it never means a gate passed or the host is chosen. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **Every candidate's requirement results are listed, and only fully passing candidates are scored**
   Verify: `evidence/host-decision-record.md`, comparison table
2. **The chosen stack's mechanisms, residual-race statement, expected and worst-case monthly cost, version gates and fallback are recorded**
   Verify: same file, decision section
3. **The Owner has approved the decision with a date**
   Verify: same file, Owner approval line, and the initiative Notes Decision line

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements R11
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-23; Validation Gates V1 (output: host decision record); AD-10 (residual risk); Deferred (hosting providers, host-enforced conditional promotion)

## Notes

- On failure: no candidate passes → AD-23 is reopened and the VPS fallback is evaluated through V1 first.
- Human step: the Owner approves the record.
- Decision: 2026-11-07, Owner (Simplification C). The host decision record stays and is Owner-approved; the separate SP-H1 bake-off is removed.
