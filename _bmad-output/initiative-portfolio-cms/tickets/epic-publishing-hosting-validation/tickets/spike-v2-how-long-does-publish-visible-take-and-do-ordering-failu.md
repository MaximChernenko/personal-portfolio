---
id: 2
type: spike
title: "V2: how long does Publish→visible take, and do ordering, failure and removal behave as designed?"
parent: epic-publishing-hosting-validation
covers: [R2]
after: [1, 1.1]
refined: true
hitl: true
risk: high
gate_status: pending
---

# V2: how long does Publish→visible take, and do ordering, failure and removal behave as designed?

## Description

**Question.** On the host that passed V1, how long does it take from a Publish commit until production serves the new content version (p50, p95), and do the durable-publication rules hold under lost, duplicate, delayed and failing runs and under removal?

**Hypothesis.** With the `site-sync` shape (Decide → build job with Verify gates → deploy job with version and ancestry check → atomic promotion → observation), p50 and p95 stay at or under about one minute (provisional NFR-PUB-1); lost dispatches are caught up, duplicates are harmless, an old run cannot promote over a newer one once checked, a failed build keeps the old site, an unreadable production version is reported as "Not confirmed", and purge plus historical-URL protection gives 404 everywhere after Unpublish.

**Who waits.** OQ-2 and PRD-H6 (the gate verdict; V2 validates the hosting mechanism, and 9.13 verifies the integrated pipeline, reusing this evidence where it is still valid, Owner Decision 2026-11-07); the host decision record (2.11); epic 9's `site-sync` stories, which reuse the scenario scripts as the permanent publication regression suite; the emergency takedown runbook (9.20), which uses the measured takedown timing. Adapted on 2026-11-07 from SP-1 (latency), extended with the ordering, failure and removal scenarios of former SP-3 and SP-8.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v2-publish-visible.md`, then the epic's Notes, the host decision record and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 10 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- V1 verdict (2.1): only a candidate that passed continues.
- Story 1.1's apps/site static-export skeleton, so the build is representative.
- A throwaway prototype outside the product units: a fixture export with a `content_version`, a dispatcher script that records the commit time and dispatches the workflow, a prototype `site-sync` GitHub Actions workflow with one concurrency group, a build job without deploy credential and a deploy job holding only the host credential.

**Experiment:**

1. Instrument timestamps: commit (desired version raised), dispatch, CI queued, build start and end, Verify end, upload, pre-promotion check, promotion, and first observation of the new version in the host's deployment metadata and at the public hostname with cache-bypassing reads.
2. Run at least 20 publications spread over different times of day with realistic content changes; compute p50 and p95 of observed − commit and per-step medians; note cold starts and queueing outliers.
3. Lost dispatch: raise the desired version without dispatching; show the lazy-check or scheduled trigger catches up.
4. Duplicate and delayed runs: start two runs for the same version, and delay one run so that a newer one promotes first; show the duplicate is harmless and the delayed one is refused by the version and ancestry check. Record whether the host offers conditional promotion; if not, record the residual check-to-promotion race window observed.
5. Forced build failure: fail the build job deliberately; show the old site keeps serving and the failure is reported.
6. Re-run an old workflow run after a newer promotion; show the check refuses it.
7. Make production metadata unreadable (revoke the read credential); show the prototype status is "Not confirmed", never "failed".
8. Remove a page in a new build (Unpublish), purge, and verify from outside with cache bypass that every public path and the historical deployment URLs return 404 or are protected; time it.
9. Perform the manual emergency takedown on one path through the host dashboard, verify from outside, lift it; time each step.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests; the scenario scripts are handed to epic 9 as input, not merged as product code.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).
- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, and present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- The 1-minute target is never described as achieved or verified on prototype evidence; R52 is verified only by epic 9's product-pipeline measurement (9.13).
- Verification class: criteria 1–4 are an external real-provider gate (the evidence record names the host, the date and the observations); criteria 5–6 are a documented manual check (the Owner's dated verdict note).
- Status: `refined: true` means this plan and its criteria are Owner-approved (re-approved 2026-11-07); it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **At least 20 runs are recorded with per-step timings, and p50 and p95 are compared with the provisional 1-minute target without rounding in its favour**
   Verify: `evidence/v2-publish-visible.md`, run table and results section
2. **If p50 or p95 misses, the decision ladder (caching → PRD revision via PRD-H6 → incremental delivery) is laid out with the dominating step**
   Verify: same file, decision section
3. **Each ordering and failure scenario (lost dispatch, duplicate, delayed, forced failure, old-run re-run, unreadable version) has a pass/fail result with what was observed, and the residual race is recorded**
   Verify: same file, scenario table
4. **Unpublish purge→404 on public and historical URLs and the manual takedown are timed and verified from outside with cache bypass**
   Verify: same file, removal section
5. **The scenario scripts are stored for epic 9's regression suite, and the Owner has read the verdict and chosen the next ladder step if needed**
   Verify: evidence folder listing and the Owner's dated note
6. **Pass/fail is stated against the criteria above, and "implemented" is never reported as "verified"**
   Verify: the verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements R2
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Validation Gates V2; AD-10 (NFR-PUB-1 statements, residual risk); AD-11 (visibility, catch-up, removal, emergency takedown); AD-12 (purge, historical URLs)
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §A, §C, §E

## Notes

- On failure: a latency miss applies the ladder in order (caching → PRD revision via PRD-H6 → incremental delivery, which reopens AD-10 and AD-12); an ordering, failure or removal miss reopens AD-10 or AD-11. Never trade security or reliability for latency (Validation Gates V2).
- Check beyond the criteria (high risk): repeat 5 runs with the CI dependency cache disabled to show how much of the result depends on caching.
- Human step: the Owner performs the dashboard takedown, reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of desired vs observed version and the residual race.
- Decision: 2026-11-07, Owner (Simplification C). Adapted from SP-1; previous SP-1 plan superseded.
