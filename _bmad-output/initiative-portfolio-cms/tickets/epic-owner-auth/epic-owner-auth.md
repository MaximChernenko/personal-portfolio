---
type: epic
title: "Only the Owner gets in, with MFA and safe recovery"
parent: initiative-portfolio-cms
covers: [R20, R21, R22, R23, R24, R28, R58]
after: [epic-auth-validation]
refined: true
risk: high
---

# Only the Owner gets in, with MFA and safe recovery

## Description

Better Auth inside apps/api implementing the owner policy: security-context gate with per-context allowlists in front of every route, bootstrap and break-glass CLIs with enrolment tokens, TOTP with replay protection, backup codes and restricted recovery, idle and absolute sessions, CSRF, layered throttling, security_event logging, and the the API behaviour behind the CMS sign-in, enrolment and recovery screens (screens in epic 8; UX-H6, PRD-H9). Recovery and break-glass are documented and drilled on staging before MVP completion. Implementation counts as done only when verification evidence for each AD-14/AD-15 rule is recorded.

## Outcome

Only the Owner can reach the CMS, with MFA, safe recovery and sessions that cannot be hijacked or outlive their limits.

## Requirements

- R1 (parent R20): only the authenticated Owner in the owner context reaches CMS data or protected operations; every protected operation is authorized on the server.
- R2 (parent R21): sign-in needs password and TOTP; failure messages never reveal which factor failed.
- R3 (parent R22): password, MFA and recovery attempts are throttled in layers at thresholds that stay provisional until the regression suite (7.11) fixes them from measurements; security events are logged without secrets.
- R4 (parent R23): sessions expire at 24 h absolute and 30 min idle (declared activity only); sign-out and credential changes revoke server-side.
- R5 (parent R24): recovery uses pre-registered backup codes into a restricted context and a CLI break-glass, never email; both documented and drilled.
- R6 (parent R28, server part): an expired session needs a fresh sign-in; step-up applies to sensitive operations; a backup code never silently restores owner authorization.
- R7 (parent R58, API part of the auth accessibility floor): auth failures are generic within each step, throttled responses state the retry time, and an expired code or lapsed challenge is distinguishable; the screens themselves are epic 8's story 12.
- R8 (architecture AD-14): Better Auth pinned exactly, at the version SP-A3 (3.1) froze (1.7.29, 2026-12-06), inside apps/api with only email/password and two-factor; the security context is written only by trusted hooks and enforced by a gate on every route; CSRF per AD-14; the SP-A3 regression suite (R9) passes before any Better Auth version change merges.
- R9 (architecture Validation Gates SP-A3, amended 2026-11-07; AD-14, AD-15): the SP-A3 checks outside the go/no-go (A3-5..A3-19, enrolment token required, 2FA-disable blocked, layered throttling and its negative tests for distributed attacks, lockout abuse and recovery DoS), plus the go/no-go checks re-run on the product, form a permanent CI regression suite against the product integration; it must pass before epic 7 counts as verified and before any Better Auth version change merges; a failure reopens the corresponding rule.

## Constraints

- No auth bypass in any build; tests use the test composition root (initiative Decision).
- Implemented vs verified: proxy, session, CSRF, throttling, recovery and break-glass are verified only by staging drills with recorded evidence.
- No hosted IdP, WebAuthn, multi-user or password-reset email (AD-14, PRD §7).
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.

## Done when

- Implementation-complete: owner policy, gate, sign-in, enrolment, TOTP, backup codes, restricted recovery, sessions, CSRF, throttling, security_event logging, bootstrap and break-glass CLIs, CMS auth surfaces (UX-H6); integration and Playwright suites incl. negative tests pass in CI.
- Verified (separate criterion): the SP-A3 regression suite (7.11) passes; proxy, session, CSRF and throttling behaviour re-checked on staging through the CMS origin; recovery and break-glass drilled on staging and documented; every AD-14/AD-15 rule has recorded evidence. Until then the epic reports implemented, not verified.
- No auth bypass exists in any build; tests use a test composition root.
- Teach-back notes exist for sessions, security context, CSRF, throttling and recovery.

## Boundaries

- Not here: hosted IdP, WebAuthn, multi-user (Deferred, PRD §7); CMS editor (epic 8).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14, AD-15; Validation Gates SP-A3 (go/no-go and regression suite), V3
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Waits on epic-auth-validation because: the SP-A3 AU-1 go/no-go pass (3.1).
- Waits on epic-publishing-hosting-validation because: V3 (2.9: verified proxy chain and hashing parameters) and the host decision record (2.11).
- Waits on epic-project-content-api because: the fail-closed route-policy framework that the owner policy plugs into.
- Gates: SP-A3 AU-1 go/no-go passed (epic 3); SP-A3 regression suite (7.11, this epic); V3 (none has run; see architecture Validation Gates).
- Decision: 2026-12-07, Owner (SP-A3 verdict, Spike 3.1). AU-1 confirmed on better-auth 1.7.29, so this epic's SP-A3 dependency is met. Mandatory for this epic, not verified by the spike: (a) the recovery context must not expose the existing TOTP secret through `/two-factor/get-totp-uri`; the spike's recovery allowlist is not approved for production; 1.7.29 refuses in-place re-enrolment (`TOTP_ALREADY_ENABLED`), so the recovery re-enrolment flow (re-enrol, verify, rotate codes, revoke sessions per AD-14) is designed and resolved here; (b) 7.11 takes the §7.4 properties and new findings 1–16 from `epic-auth-validation/evidence/sp-a3-go-no-go.md` ("Handed to 7.11"), including the TOTP replay guard (better-auth has no replay memory), cross-scope claims, claim TTL and keying, guard behaviour under lockout, the 24 h absolute lifetime and context age, and gate path-normalisation probes; (c) 7.1 overrides the 7-day session default and adds session invalidation on backup-code regeneration. The spike harness is disposable and is not product code.
- Owns: the SP-A3 regression suite and its re-run on any Better Auth version change (7.11), and the real proxy-chain throttling check that the local harness only simulates.
- Waits on epic-staging-delivery because: staging and the CMS-origin forward for the break-glass drill and staging verification (4.5, 4.7).
- Decision: 2026-11-07, Owner (Simplification C; REPLAN by Sofia). Story 7.11 becomes the permanent SP-A3 regression suite: the checks dropped from epic 3 (groups 2–4) are written here once, against the product, instead of twice; it fixes the thresholds and must pass before the epic counts as verified. 7.1 waits on 3.1 (was 3.5), 7.2 on 2.11 (was 2.10), 7.13 also on 7.11.
