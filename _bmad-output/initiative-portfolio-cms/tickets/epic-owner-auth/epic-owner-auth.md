---
type: epic
title: "Only the Owner gets in, with MFA and safe recovery"
parent: initiative-portfolio-cms
covers: [R20, R21, R22, R23, R24, R28, R58]
after: [epic-auth-validation]
refined: true
risk: high
status: done
---

# Only the Owner gets in, with MFA and safe recovery

## Description

Owner authentication with MFA inside apps/api (Simplification 2, AD-14 rewritten): Better Auth pinned exactly; a small admin CLI manages every credential; the HTTP surface is a fixed allowlist (sign-in, TOTP, backup code, sign-out, get-session); one fail-closed MFA stamp per session; TOTP replay guard; single-use, atomically consumed backup codes; fixed 12-hour sessions; CSRF; framework rate limiting and lockout; structured log events. The SP-A3 invariants become ordinary integration tests.

## Outcome

Only the Owner reaches the CMS, with MFA, and no web request can read or change a credential or factor.

## Requirements

- R1 (parent R20): only a session carrying the MFA stamp reaches owner routes; every protected operation is authorized on the server.
- R2 (parent R21): sign-in needs the password and TOTP or a backup code; failures never reveal which factor failed.
- R3 (parent R22): rate limiting and a bounded second-factor lockout cover sign-in and both second factors; events are logged without secrets.
- R4 (parent R23): fixed 12-hour sessions; sign-out and CLI revocation are server-side.
- R5 (parent R24): recovery with a single-use backup code (password plus one backup code grants an ordinary Owner session, accepted 2026-12-09); factor and password replacement only through the admin CLI; never email.
- R6 (parent R28, server part): after expiry a fresh sign-in is required; the editor keeps unsaved content (FR-27).
- R7 (parent R58, API part): generic failures within each step; throttled responses state the retry time; an expired code or lapsed challenge is distinguishable.
- R8 (AD-14): the allowlist enumeration proves forbidden factor-management endpoints and the existing TOTP secret unreachable over HTTP; the 3.1 recovery finding counts as resolved only when that test passes.

## Constraints

- No auth bypass in any build; tests use the test composition root.
- No hosted IdP, WebAuthn, multi-user, password-reset email, step-up, idle timeout or web credential management (deferred).
- Stories follow the delivery workflow in CLAUDE.md and definition-of-done.md: compact plan, one review, honest implemented vs verified status.

## Done when

- 7.1 and 7.4 are done; the auth integration tests pass in CI; the staging checks are recorded.

## Boundaries

- CMS sign-in screens are 8.1.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14, AD-15; Validation Gates SP-A3 (go/no-go and regression suite), V3
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md

## Notes

- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Re-sliced as above; the merged, removed and replaced entries are dropped through their plans and named in the surviving entries. Older Notes below are history.
- Waits on epic-auth-validation because: the SP-A3 AU-1 go/no-go pass (3.1).
- Waits on epic-publishing-hosting-validation because: V3 (2.9: verified proxy chain and hashing parameters) and the host decision record (2.11).
- Waits on epic-project-content-api because: the fail-closed route-policy framework that the owner policy plugs into.
- Gates: SP-A3 AU-1 go/no-go passed (epic 3); SP-A3 regression suite (7.11, this epic); V3 (none has run; see architecture Validation Gates).
- Decision: 2026-12-07, Owner (SP-A3 verdict, Spike 3.1). AU-1 confirmed on better-auth 1.7.29, so this epic's SP-A3 dependency is met. Mandatory for this epic, not verified by the spike: (a) the recovery context must not expose the existing TOTP secret through `/two-factor/get-totp-uri`; the spike's recovery allowlist is not approved for production; 1.7.29 refuses in-place re-enrolment (`TOTP_ALREADY_ENABLED`), so the recovery re-enrolment flow (re-enrol, verify, rotate codes, revoke sessions per AD-14) is designed and resolved here; (b) 7.11 takes the §7.4 properties and new findings 1–16 from `epic-auth-validation/evidence/sp-a3-go-no-go.md` ("Handed to 7.11"), including the TOTP replay guard (better-auth has no replay memory), cross-scope claims, claim TTL and keying, guard behaviour under lockout, the 24 h absolute lifetime and context age, and gate path-normalisation probes; (c) 7.1 overrides the 7-day session default and adds session invalidation on backup-code regeneration. The spike harness is disposable and is not product code.
- Owns: the SP-A3 regression suite and its re-run on any Better Auth version change (7.11), and the real proxy-chain throttling check that the local harness only simulates.
- Waits on epic-staging-delivery because: staging and the CMS-origin forward for the break-glass drill and staging verification (4.5, 4.7).
- Decision: 2026-11-07, Owner (Simplification C; REPLAN by Sofia). Story 7.11 becomes the permanent SP-A3 regression suite: the checks dropped from epic 3 (groups 2–4) are written here once, against the product, instead of twice; it fixes the thresholds and must pass before the epic counts as verified. 7.1 waits on 3.1 (was 3.5), 7.2 on 2.11 (was 2.10), 7.13 also on 7.11.
