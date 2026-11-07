---
id: 6
type: spike
title: "SP-9: is the CI publication workflow secure as designed?"
parent: epic-publishing-hosting-validation
covers: [R7]
after: [2]
refined: true
hitl: true
risk: high
---

# SP-9: is the CI publication workflow secure as designed?

## Description

**Question.** Is the CI publication workflow secure as designed?

**Hypothesis.** GitHub Actions OIDC with immutable-claim checks, a split build/deploy job and content-free logs meet AD-15 and AD-22 without long-lived CI secrets.

**Who waits.** SP-H1, AD-10 executor choice, AD-15 executor identity, epic 9's publish workflow.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/`, then the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 6 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- SP-1's workflow.
- A throwaway token-exchange endpoint that validates the OIDC token, and a throwaway release endpoint that takes the commit from the token's sha claim.

**Experiment:**

1. Validate issuer, audience, ref, environment, repository_id, repository_owner_id and job_workflow_ref; replay a token from another workflow, branch and fork and confirm refusal.
2. Show the deploy credential is absent from install and build steps (environment dump in those steps shows nothing).
3. Search logs, artifacts and caches of 5 runs for content strings; confirm none.
4. Confirm all third-party actions are SHA-pinned and no workflow uses pull_request_target.
5. Call the release endpoint prototype with a commit not reachable from the protected branch; confirm refusal.
6. Run smoke tests with no Owner credential present.

**Rules:**

- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Status: `refined: true` means this plan and its criteria are Owner-approved; it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.
- Progressive elimination: once a host fails an unrecoverable hard gate, stop its remaining experiments and record the failure with evidence; passing SP-2 alone never selects a host; the final choice needs the Owner's approval.

## Acceptance Criteria

1. **Each SP-9 check has pass/fail with the negative attempts recorded**
   Verify: `evidence/sp-9-ci-security.md`
2. **No content string or credential appears in any log, artifact or cache sampled**
   Verify: same file, search results
3. **Pass/fail is stated against the exit criteria above, and "implemented" is never reported as "verified"**
   Verify: the evidence record's verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-10 (job split), AD-15, AD-22; Validation Gates SP-9

## Notes

- On failure: Reopen AD-15 executor identity (Validation Gates SP-9).
- Check beyond the criteria (high risk): Ask an independent AI review of the workflow files against the SP-9 list.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Dropped: 2026-11-07. SP-9 is removed by the Owner-approved Simplification C (2026-11-07): there is no OIDC executor or release policy; the CI hardening checklist is enforced in the site-sync workflow story (9.15, AD-22).
