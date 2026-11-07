---
id: 1
type: spike
title: "SP-A3 AU-1 go/no-go: are the security context, session token, TOTP replay and backup codes safe on better-auth 1.7.18?"
parent: epic-auth-validation
covers: [R1, R3, R5]
after: []
refined: true
hitl: true
risk: high
gate_status: pending
---

# SP-A3 AU-1 go/no-go: are the security context, session token, TOTP replay and backup codes safe on better-auth 1.7.18?

## Description

**Question.** Can better-auth 1.7.18 carry the checks whose failure reopens AU-1 or a core auth decision: an unforgeable security context enforced on every endpoint, a raw stored token that cannot authenticate, TOTP replay refused under concurrency, and backup codes that cannot be consumed twice?

**Hypothesis.** Trusted after-hooks can write `session_security_context` so no client path forges or upgrades it; the gate enforces it on every enumerated endpoint; a raw stored token cannot authenticate without the signing secret; two simultaneous requests with one valid TOTP code never both succeed; one backup code consumed concurrently succeeds at most once.

**Who waits.** AU-1 (Better Auth) and PRD-H9's condition; epic 7 (every auth-sensitive story waits on the verdict, 7.1). Reduced on 2026-11-07 from SP-A3 group 1 plus A3-21 and A3-22 (former group 3); the verdict, formerly 3.5, is part of this spike. Every other SP-A3 check runs as epic 7's permanent regression suite (7.11).

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/sp-a3-go-no-go.md`, then the epic's Notes and the initiative Notes as a dated Decision (AU-1 confirmed or reopened).

## Approach

**Timebox:** 12 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- None: starts on day 1. Local PostgreSQL (container) and Node per the Stack.

**Experiment:**

1. Build the harness: Fastify, Kysely/PostgreSQL, better-auth 1.7.18 with only email/password and two-factor plugins, `disableSignUp`, the gate with per-context allowlists, `session_security_context` written only by after-hooks.
2. A3-1..A3-3: try to obtain the owner context without TOTP on the sign-in path, through other plugins' endpoints, by replaying hook inputs and by in-place upgrade; try stale or missing context.
3. A3-4: copy a raw session token from the DB and try to authenticate with it.
4. A3-20: enumerate every framework and harness endpoint and show each has exactly one policy and the expected per-context result.
5. A3-21: send two simultaneous requests with one valid TOTP code, 100 times; count double successes (testing replay mechanism R2, the verification candidate in the architecture's Deferred table; not this epic's requirement R2).
6. A3-22: consume one backup code concurrently twice, 100 times; count double successes.
7. Write the verdict: each check's result, AU-1 confirmed or reopened, the decision each failure triggers, and the list of checks handed to 7.11.

**Rules:**

- The harness pins better-auth 1.7.18 exactly with a committed lockfile; source reads cite the v1.7.18 release tag, never main (AD-14, AD-22).
- Harness secrets are generated locally and never committed; no real Owner credential or TOTP seed is used.
- The harness is throwaway; reuse in epic 7 needs review and tests like product code.
- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, and present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Verification class: every criterion is a documented manual check: the evidence record names the harness environment (better-auth 1.7.18, PostgreSQL and Node versions), the date and the observed results, and the Owner dates the verdict. The harness is disposable, not CI; the checks become CI-verifiable only in 7.11.
- Status: `refined: true` means this plan and its criteria are Owner-approved (re-approved 2026-11-07); it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **A3-1, A3-2 and A3-3 each pass or fail with the attempted request sequences recorded**
   Verify: `evidence/sp-a3-go-no-go.md`
2. **A3-4 passes or fails with the raw-token attempt recorded**
   Verify: same file
3. **The endpoint enumeration (A3-20) lists every endpoint with its policy and observed result per context**
   Verify: same file, enumeration table
4. **A3-21 and A3-22 each report the number of double successes over 100 concurrent attempts, and pass only at zero**
   Verify: same file, concurrency table
5. **The verdict states AU-1 confirmed or reopened, the decision each failure triggers, and the checks handed to 7.11, and the Owner has accepted it with a date**
   Verify: same file, verdict section with the Owner's dated note
6. **Pass/fail is stated against the criteria above, and "implemented" is never reported as "verified"**
   Verify: the verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/epic-auth-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14, AD-15; Validation Gates SP-A3 AU-1 go/no-go; Deferred (TOTP replay mechanism)
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/auth-round-2.md, §7
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §C

## Notes

- On failure: A3-1..A3-4 or A3-20 fail → reopen AU-1 (Better Auth); A3-21 fail → R1 replay mechanism or an upstream fix; A3-22 fail → reopen backup-code storage. Never fall back automatically to custom auth (AD-14).
- Check beyond the criteria (high risk): an independent AI review of the gate and hooks against AD-14's context rules.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- Decision: 2026-11-07, Owner (Simplification C). SP-A3 reduced to this go/no-go (~12 h cap); groups 2–4 and the separate verdict dropped, their remaining checks moved to 7.11.
