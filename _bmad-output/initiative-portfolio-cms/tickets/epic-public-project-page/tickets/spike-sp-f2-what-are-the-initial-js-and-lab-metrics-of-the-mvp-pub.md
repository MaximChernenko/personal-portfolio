---
id: 8
type: spike
title: "SP-F2: what are the initial JS and lab metrics of the MVP public pages?"
parent: epic-public-project-page
covers: [R8]
after: [5, 7, 10]
refined: true
hitl: true
risk: low
---

# SP-F2: what are the initial JS and lab metrics of the MVP public pages?

## Description

**Question.** What are the initial JS and lab metrics of the MVP public pages?

**Hypothesis.** The MVP pages stay near the framework baseline and within the candidate budget (baseline + 25 KB compressed).

**Who waits.** The Launch JS budget (NFR-PERF-4), epic 19's performance gate.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/`, then the epic's Notes.

## Approach

**Timebox:** 4 h of Owner effort (Claude Code assisted); a cap, not an estimate.

**Prerequisites:**

- Stories 6.5 and 6.7.

**Experiment:**

1. Pin the Lighthouse version and the mobile lab profile.
2. Measure the Homepage and Project page in both locales, at least 5 runs each.
3. Record initial compressed JS and main-thread cost; propose the budget candidate.

**Rules:**

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically.
- Status: `refined: true` means the plan is approved; evidence status stays **not run, gate pending** until the evidence record says otherwise.
- Spike code is disposable unless later reviewed and tested like product code.

## Acceptance Criteria

1. **The pinned profile and every run are recorded with medians**
   Verify: `evidence/sp-f2-js-baseline.md`
2. **A budget candidate is proposed for Launch, not gating the MVP**
   Verify: same file
3. **The Owner accepts the verdict**
   Verify: same file, dated

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17 (JS budget); Validation Gates SP-F2

## Notes

- On failure: Set the budget from data at Launch (Validation Gates SP-F2); never trade accessibility for bytes.
- Human step: the Owner reviews the evidence and dates the verdict.
