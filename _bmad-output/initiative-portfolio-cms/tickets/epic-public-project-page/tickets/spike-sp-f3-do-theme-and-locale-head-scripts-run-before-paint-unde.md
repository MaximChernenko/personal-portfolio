---
id: 3
type: spike
title: "SP-F3: do theme and locale head scripts run before paint under the chosen CSP?"
parent: epic-public-project-page
covers: [R3, R12]
after: [1, 2.1]
refined: true
hitl: true
risk: medium
---

# SP-F3: do theme and locale head scripts run before paint under the chosen CSP?

## Description

**Question.** Do the theme and locale pre-paint scripts run before paint under the chosen CSP?

**Hypothesis.** Small head scripts can apply stored preferences before first paint within the CSP option recommended by V1.

**Who waits.** Stories 6.6 and 6.7, epic 17 (theme toggle), AD-17, AD-19.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/`, then the epic's Notes.

## Approach

**Timebox:** 4 h of Owner effort (Claude Code assisted); a cap, not an estimate.

**Prerequisites:**

- Story 6.1's page.
- V1's CSP verdict (2.1; SP-F1 was absorbed into V1 on 2026-11-07).

**Experiment:**

1. Implement minimal theme and locale head scripts; test hard reloads with stored preferences on three engines under the V1 CSP option; record any flash or violation.
2. Decide locale and theme preference storage together (cookie vs localStorage) against NFR-PRIV-2 and the redirect needs.

**Rules:**

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically.
- Status: `refined: true` means the plan is approved; evidence status stays **not run, gate pending** until the evidence record says otherwise.
- Spike code is disposable unless later reviewed and tested like product code.

## Acceptance Criteria

1. **No flash on hard reload with stored preferences under the chosen CSP, measured as: first contentful paint occurs only after the theme attribute and locale decision are applied (Playwright trace), on three engines; the CSP is emulated locally and headers as served are evidenced in 4.4, 9.17 and 9.13**
   Verify: `evidence/sp-f3-head-scripts.md`
2. **The storage decision is recorded with its reasons**
   Verify: same file and epic Notes as a dated Decision
3. **The Owner accepts the verdict**
   Verify: same file, dated

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/epic-public-project-page.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17, AD-19; Validation Gates SP-F3; Deferred (preference storage)

## Notes

- On failure: Reopen AD-17 theme/locale delivery (Validation Gates SP-F3).
- Human step: the Owner reviews the evidence and dates the verdict.
- Decision: 2026-11-07, Owner-approved Simplification C (REPLAN by Sofia). Prerequisite repointed from SP-F1 (2.8, dropped) to V1 (2.1); criteria unchanged, so `refined` stays true.
- Decision: 2026-11-10, Owner (REPLAN by Sofia). The font question (licences, glyph coverage, delivery shape, bytes) moved to the font verdict spike (11), which needs no CSP, hosting or 6.1 result; this spike keeps the head scripts, CSP and preference storage with its prerequisites 6.1 and V1. Criterion 3 (font record) removed and the timebox cut from 6 h to 4 h (2 h moved to 11). Only scope was removed, so `refined` stays true.
