---
id: 4
type: spike
title: "SP-8a: do executor and database failures at every step reach their stated outcome?"
parent: epic-publishing-hosting-validation
covers: [R4]
after: [2, 3]
refined: true
hitl: true
risk: high
---

# SP-8a: do executor and database failures at every step reach their stated outcome?

## Description

**Question.** Do executor and database failures at every pipeline step reach their stated outcome, and do published pages survive without the API?

**Hypothesis.** With durable intent in PostgreSQL, the marker as fact and a reconciler, every injected failure ends in its stated state (failed before exposure, roll-forward, or needs_attention), and the static site stays up with API and DB stopped.

**Who waits.** SP-8b, AD-1, AD-10, AD-11, AD-12, epics 9 and 10.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 10 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- SP-1's prototype pipeline and SP-3's propagation bound.
- A throwaway prototype of the publication row, lease_epoch and status transition function in a scratch PostgreSQL.
- A throwaway API deployed on the candidate stack (from SP-A1/A2's containers) with a prototype reconciler that reads the marker (O3) and, where available, the control plane (O2).

**Experiment:**

1. Kill the executor after lease, after build, after Verify, after promote-intent, mid-upload and after promotion; record final states and whether anything became public.
2. Stop the DB right after a promotion; restart; observe the reconciler's roll-forward or needs_attention.
3. Run a prototype repair (rebuild and promote the DB live set) from needs_attention.
4. NFR-REL-1 drill: stop API and DB on the candidate stack, restart them, evict caches and redeploy the API; load the published pages throughout.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Each injected failure's observed outcome matches its stated result (AD-11 A1–A7)**
   Verify: `evidence/sp-8a-failure-drills.md`, drill table
2. **No candidate became publicly reachable before promote-intent in any drill**
   Verify: same file
3. **Published pages loaded completely throughout the NFR-REL-1 drill; framework caching was not relied on**
   Verify: same file, drill log
4. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-1, AD-10, AD-11 (A1–A7), AD-12; Validation Gates SP-8

## Notes

- On failure: Reopen AD-11 or AD-12 (Validation Gates SP-8).
- Check beyond the criteria (high risk): Repeat the post-promotion DB-stop drill twice to show the result is deterministic.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-8a is removed by the Owner-approved Simplification C (2026-11-07): there is no executor, lane or repair; V2 (2.2) covers the failure scenarios and the NFR-REL-1 drill moves to epic 9's staging verification (9.13).
