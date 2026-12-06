---
spike: SP-A3 AU-1 go/no-go
ticket: 1
title: "SP-A3 AU-1 go/no-go: are the security context, session token, TOTP replay and backup codes safe on better-auth 1.7.29?"
status: proposed
accepted: ""
run: 2026-12-06
---

# SP-A3 AU-1 go/no-go on better-auth 1.7.29

**Status: accepted by the Owner on 2026-12-07 (AU-1 confirmed on better-auth 1.7.29; see [Owner verdict](#owner-verdict)). This is a framework feasibility verdict, not production authentication security approval.** Every check below ran on a disposable harness and is marked pass, fail, inconclusive or not run. Nothing here is *verified* for the product: the harness is spike code, the checks become CI-verifiable only in 7.11, and the §7.4 deferred properties are handed to 7.11 unverified (see [Handed to 7.11](#handed-to-711-not-verified-here)).

## Proposed verdict

**Every check passed; the proposal is AU-1 confirmed on better-auth 1.7.29.** No check failed, so the early stop did not trigger, and every positive control was observed. In short:
- **A3-1..A3-3:** the security context came only from our after-hook on the sign-in verification path; 25 attempts to obtain, forge, upgrade, retain or reuse it (including enrolment's replacement session, a revoked session, an idle context, a trusted device and a forge sweep over all 40 routed endpoints) found none.
- **A3-4:** a raw token copied from the database never authenticated, in 12 raw forms on 30 session-reading endpoints across three mounts (1,476 form requests); the valid signed cookie did, on every reachable endpoint and in both cookie names.
- **A3-20:** the runtime router (40 method-paths) plus 6 harness routes match the policy map one to one, and all 230 observed gate decisions match it.
- **A3-21 (retained):** without the guard, 5 of 5 pairs minted two `owner` sessions from one code; with the R2 guard, 100 of 100 overlapping pairs minted exactly one, each decided by the guard.
- **A3-22:** on one challenge (retained), 100 of 100 pairs consumed the code once, decided by the challenge's single-use marker; on two challenges (newly verified), 100 of 100 pairs consumed it once, decided by the compare-and-swap.

One unresolved **security finding** needs an Owner decision (not a check failure): the approved recovery allowlist lets a backup-code session read the current TOTP secret through `get-totp-uri`, so recovery can reach `owner` without re-enrolment (see [Security finding for the Owner](#security-finding-for-the-owner-not-fixed)). A3-1..A3-3 and A3-20 show that this map is enforced, not that it is the right one.

This is a spike result on disposable code. It shows the frozen release's supported extension points can carry the design. It does not verify the product implementation, and it does not verify any §7.4 property.

| Check | Verdict | Run | Reason |
|---|---|---|---|
| A3-1 | **pass** | run 2 (newly verified) | 11 attempts as expected, including the BOM-prefixed `trustDevice` body |
| A3-2 | **pass** | run 2 (newly verified) | 12 attempts as expected |
| A3-3 | **pass** | run 2 (newly verified) | 2 attempts as expected: enrolment's replacement session, and owner-only endpoints in every non-owner state (25 cells) |
| A3-4 | **pass** | run 2 (newly verified) | no raw-token form authenticated (0 of 1,476 form requests); every reachable endpoint's cookie control authenticated |
| A3-20 | **pass** | run 2 (newly verified) | 46 endpoints (40 framework method-paths, 6 harness routes), each with exactly one policy; all 230 cells as expected |
| A3-21 | **pass** | run 1 (retained), verdict re-evaluated | control 5/5 double successes; single check succeeded; guarded 100/100 exactly one success, each decided by the guard; 100 overlapped in the claim step |
| A3-22, one challenge | **pass** | run 1 (retained) | 100/100 exactly one consumption and one session, 100 overlapped; decided by the challenge's single-use marker, not the CAS |
| A3-22, two challenges | **pass** | run 2 (newly verified) | 100/100 exactly one consumption and one session, 100 overlapped; every loser failed at the CAS (`rows=0`, 409) |

## Retained vs newly verified

Two runs exist, on two code revisions of the harness. **Run 1** (`results.json`, 2026-12-06 22:09:05–23:08:36 UTC) ran on the revision *before* the review patches. **Run 2** (`results-rerun.json`, 2026-12-06 23:12:27–23:19:11 UTC) ran with `RERUN=1` on the revision *after* the review patches, against a freshly recreated `pf_sp_a3` on the same container. Run 1's `results.json` was not overwritten.

The review patches: the gate's `trustDevice` stage decodes with `TextDecoder` and fails closed on an unparseable body; positive controls added to five attempts; `enrolment-replacement-session` filed under A3-3; one new attempt (BOM-prefixed `trustDevice` body); backup-code regeneration fails the run as inconclusive on a non-2xx status; the A3-21 verdict additionally requires every guarded success to be guard-decided; a two-challenge A3-22 variant.

| Check | Evidence comes from | Status |
|---|---|---|
| A3-1, A3-2, A3-3 | run 2, revision after the patches | **newly verified** (rerun) |
| A3-4 | run 2, revision after the patches | **newly verified** (rerun) |
| A3-20 | run 2, revision after the patches | **newly verified** (rerun) |
| A3-21 | run 1, revision before the patches; verdict recomputed from run 1's data with the tightened rule (no rerun) | **retained** |
| A3-22, one challenge | run 1, revision before the patches | **retained**, relabelled as evidence for the challenge's single-use marker |
| A3-22, two challenges | run 2, revision after the patches | **newly verified** (rerun) |

Why the patches cannot change the retained results:
- The gate change only affects verify-endpoint bodies that are non-empty and fail `JSON.parse` after BOM-stripping decoding. Every request in run 1's A3-21 and A3-22 sent plain JSON produced by `JSON.stringify` (no BOM), which both decoders parse identically, so the gate took the same path.
- The other code changes are in the runner (`checks.ts`): new controls and attempts in A3-1..A3-3, a precondition check on regeneration (run 1's ten regenerations were all `200`) and the verdict rules. The A3-21 rule change is evaluated on run 1's recorded per-pair data (`claims`, `loserCode`), not by rerunning.
- `app.ts` otherwise, `db.ts`, `client.ts`, the dependencies and the lockfile are unchanged between the two runs.

## Environment (AC 1)

### The frozen version

| Item | Value | How it was checked (2026-12-06) |
|---|---|---|
| Package | `better-auth` **1.7.29**, exact pin, lockfile committed | `npm view better-auth dist-tags`: `latest` = 1.7.29; `beta` = 1.8.0-beta.12, `rc` = 1.7.0-rc.6, `canary`, `next`, `alpha` all prerelease lines |
| Published | 2026-11-28T16:30:57Z | `npm view better-auth time` |
| Provenance | SLSA provenance v1 attestation | `npm view better-auth@1.7.29 dist.attestations` (`predicateType https://slsa.dev/provenance/v1`) |
| Integrity | `sha512-UuLwvDBfg3dNMNfV8lubu13LNLhLtHMZbUVAn9nkTQ/a2pk+Keto+U7ZXbiP3k98GZ+fYWc/HX8Rv81iA+wGvg==` | npm `dist.integrity`, identical to the `better-auth@1.7.29` entry in `sp-a3-harness/pnpm-lock.yaml` |
| Tag | `v1.7.29`, commit `1e479e3ef6690fac21e8e17b81eef2794c808d60` | `gh api repos/better-auth/better-auth/git/ref/tags/v1.7.29`; a shallow clone at the tag resolves to the same commit |
| GitHub release | v1.7.29, `isPrerelease: false`, published 2026-11-28T16:27:57Z | `gh release view v1.7.29` |
| Pinned internals | `@better-auth/core`, `@better-auth/kysely-adapter`, `@better-auth/telemetry` 1.7.29; `better-call` 1.4.6; `@better-auth/utils` 0.5.1 | npm `dependencies` of 1.7.29 and the lockfile |
| Advisories | none affects better-auth ≥ 1.7.7 (newest: GHSA-44jh-23m7-hpcf, GHSA-r4xp-prcw-77qf, GHSA-965c-763c-88jm, all `< 1.7.7`); none for `@better-auth/core`; `better-call` only `< 1.0.12` | `gh api /advisories?ecosystem=npm&affects=…` |

Every source citation below is at tag v1.7.29 (`BA` = `packages/better-auth/src`, `TF` = `BA/plugins/two-factor`, `KA` = `packages/kysely-adapter/src`), or in the published 1.7.29 / better-call 1.4.6 / @better-auth/utils 0.5.1 tarballs as installed by the lockfile.

### Release notes v1.7.19 to v1.7.29

All eleven releases are non-prerelease (`gh release view`). Each note was read in full and filtered for two-factor, session, cookie, backup-code, verification and hook changes.

| Release | Relevant changes | Effect on this spike |
|---|---|---|
| v1.7.19, v1.7.20 | None in those areas (admin, OpenAPI, CLI, OAuth provider fixes) | none |
| v1.7.21 | `sendVerificationEmail` throwing no longer rejects sign-up; plugin packages stop importing the root | none (sign-up disabled, no email verification) |
| v1.7.22 | `revokeSession`, `revokeSessions`, `deleteUser({ token })` expire the session cookie when revoking the current session; `getSession` no longer leaves an expired session in the request context; verification consumption no longer hangs on Workers | revocation behaviour that A3-2 attempt 23 relies on; no conflict |
| v1.7.23 | Kysely adapter: PostgreSQL `json` array fields | none (no json fields used) |
| v1.7.24 | Verification lookups delete expired rows at most once a minute per instance; hook and endpoint errors keep their status with several `better-call` copies | none |
| v1.7.25 | Error responses keep `Access-Control-Expose-Headers` | none |
| v1.7.26 | Expired verification values deleted when found; **two-factor sign-in rejects an expired challenge before sending an OTP or counting a failed attempt** | consistent with A3-21/A3-22 (fresh challenges only) |
| v1.7.27 | Body-less POSTs (`/sign-out`, `/revoke-sessions`) no longer 415 on some servers | none (Fastify mount passes no body) |
| v1.7.28 | `/revoke-session` stops reporting success when the session survives; revoking all sessions fails if secondary storage cannot clear; **`generateBackupCodes` reads fresh user state** (sessions cached before enrolment can generate codes, revoked sessions are rejected); after-commit hooks with `onError` | A3-22 regenerates codes through this endpoint; no conflict |
| v1.7.29 | **Two-factor enable, disable and enrolment keep the original session creation time when replacing the session** (`replaceSession` copies session fields, `TF/session.ts:5-21`); two-factor OTP resend during a wrong-guess check; `verification.create.before` hooks can stop two-factor codes being handed out; `update.after` hooks skip no-match updates; `createVerificationValue` / `updateVerificationByIdentifier` typed as nullable | confirms why the context lives in its own table (a copied field would carry over to the replacement session); no conflict |

### The 1.7.18 facts, re-checked at the tag

| Fact (architecture, 1.7.18) | At v1.7.29 | Changed? |
|---|---|---|
| `storeBackupCodes` defaults to `"encrypted"` | `TF/index.ts:124-127` (`storeBackupCodes: "encrypted", ...options?.backupCodeOptions`) | no |
| `accountLockout` defaults 10 attempts / 900 s, enabled | `TF/constant.ts:10-11`; `enabled ?? true` at `TF/verify-two-factor.ts:237` | no |
| Kysely range accepted vs the Stack's Kysely 0.29.8 | npm dependency `"kysely": "^0.28.17 \|\| ^0.29.0"`; 0.29.8 resolved in the lockfile | no |
| 1.8 still a prerelease | `beta` = 1.8.0-beta.12 (2026-11-28); `latest` = 1.7.29 | no |
| Does the release track TOTP replay itself? (ticket open question) | **No.** `verify-totp` calls `createOTP(secret).verify(code)` (`TF/totp/index.ts:316-324`), which accepts steps T-1..T+1 with no stored counter (`@better-auth/utils` 0.5.1 `otp.mjs`, `verifyTOTP`). Only a per-challenge attempt budget (5, `TF/constant.ts:6`) and the account lockout exist; neither is replay memory | answered: no upstream option to reconsider at this version |

The architecture Stack row, AD-14 and the SP-A3 Validation Gates row, this epic's R5, the 7.1 entry and epic 7's R8 already name 1.7.29 (written during the 2026-12-06 refinement, uncommitted in the worktree at the time of this run). No re-checked fact changed, so none of them needed a further edit.

### Harness environment

| Item | Value |
|---|---|
| Date of the runs | run 1: 2026-12-06, 22:09:05 to 23:08:36 UTC (full run, revision before the review patches); run 2: 2026-12-06, 23:12:27 to 23:19:11 UTC (`RERUN=1`, revision after the patches, fresh `pf_sp_a3`). Three shorter smoke runs before run 1 are not part of the evidence |
| better-auth | 1.7.29 (exact) |
| Fastify | 5.12.8 (exact, same as `apps/api`) |
| Kysely / pg | 0.29.8 / 8.23.1 (exact, same as `apps/api`) |
| TypeScript | 6.0.3 (exact), `tsc --noEmit` clean; Node runs the `.ts` files directly (type stripping) |
| Node | v26.13.0 |
| PostgreSQL | PostgreSQL 18.6 (Debian 18.6-1.pgdg13+2) on aarch64, container `sp-a3-pg18` (`postgres:18.6`, README digest), loopback only, `trust`, no volume, database `pf_sp_a3` recreated per run |
| Install | `pnpm install --ignore-workspace --frozen-lockfile` (pnpm 12.18.0) in `sp-a3-harness/` |

## Harness

`sp-a3-harness/` ([README](sp-a3-harness/README.md)): `src/db.ts`, `src/app.ts`, `src/client.ts`, `src/checks.ts`, committed `pnpm-lock.yaml`, and the redacted `results.json` (run 1) and `results-rerun.json` (run 2). It is outside the pnpm workspace and spike code only.

### better-auth configuration and recorded defaults

Configured: `appName: "sp-a3-harness"`, `emailAndPassword: { enabled: true, disableSignUp: true }`, `twoFactor({ backupCodeOptions: { storeBackupCodes: "encrypted" } })`, `session: { cookieCache: { enabled: false }, disableSessionRefresh: true }`, our `hooks.before` / `hooks.after`, `secret` (32 random bytes per run), `baseURL` (the gated loopback origin), `basePath: "/api/auth"`, `database: { db: <Kysely>, type: "postgres" }`. Everything else is the framework default:

| Default | Value at 1.7.29 | Source |
|---|---|---|
| Session lifetime | `expiresIn` 7 days (cookie `Max-Age` 604800 observed); **not** AD-14's 24 h, which 7.1 sets | `BA/context/create-context.ts:320` |
| Rate limiting | off outside `NODE_ENV=production` (the harness runs without `NODE_ENV`) | `BA/context/create-context.ts:361-365` |
| Origin / CSRF check | on (`disableOriginCheck` unset and not a test environment); non-GET requests that carry cookies must send a trusted `Origin` | `BA/context/create-context.ts:405-410`, `BA/api/middlewares/origin-check.ts:221-251` |
| Trusted origins | the `baseURL` origin only | default |
| Cookie prefix and `__Secure-` | `better-auth`; `__Secure-` only with https or `useSecureCookies` | `BA/cookies/index.ts:57-132` |
| Password hashing | scrypt (`node:crypto`) | `BA/crypto/password.ts:4` |
| Two-factor | TOTP 30 s / 6 digits / ±1 step; challenge cookie `two_factor` 600 s; trust-device 30 days; per-challenge attempt budget 5; account lockout 10 / 900 s | `TF/totp/index.ts:98-103`, `TF/index.ts:576`, `TF/constant.ts` |
| Telemetry | off unless enabled or `BETTER_AUTH_TELEMETRY` | `packages/telemetry/src/index.ts:47-56` |
| Id generation | random text ids (`session.id` is `text`) | observed in the migrated schema |

Schema: better-auth's own `getMigrations` (exported at 1.7.29 as `better-auth/db/migration`) created `user`, `session`, `account`, `verification`, `twoFactor`. Our tables, created by `db.ts`:
- `session_security_context` (`session_id` PK, FK to `session(id)` `ON DELETE CASCADE`; `context` enrolment|recovery|owner; `mfa_method`; `mfa_verified_at`; `last_activity_at`). Never an `additionalField`.
- `totp_claim`, primary key (`user_id`, `two_factor_id`, `scope`, `code`).
- `enrolment_token` (SHA-256 of the token, user, 15 min expiry, `consumed_at`): the minimal D4 stand-in; its real properties (keyed hash, CLI issuance) belong to 7.1 and 7.11.
- `harness_observation`: timestamps of the paired runs.

### System under test

- **Context writer (`hooks.after`, the only writer of `session_security_context`).** `enrolment` after `/sign-in/email` only for an unenrolled user whose request carries a valid, unconsumed enrolment token (consumed atomically with `UPDATE … WHERE consumed_at IS NULL … RETURNING`). `owner` after `/two-factor/verify-totp` and `recovery` after `/two-factor/verify-backup-code` only on the sign-in path: the `hooks.before` marker recorded no session on the incoming request, the framework resolved none (`ctx.context.session` empty) and the endpoint set `newSession`. Insert is `ON CONFLICT (session_id) DO NOTHING`, so a context never changes in place. A successful POST by a session with a live context refreshes `last_activity_at` (never a stale one).
- **R2 guard (`hooks.before` on `/two-factor/verify-totp`).** Key (user, two_factor_id, scope, code); scope `sign-in` without a session (user from the signed `two_factor` cookie's challenge), `enrolment` with one. `INSERT … ON CONFLICT DO NOTHING RETURNING` before the framework verifies the code; a miss throws the same `401 INVALID_CODE` as a wrong code. Runs only through the supported hook API.
- **Gate (first root `onRequest` hook, fails closed).** Every route, `/api/auth/*` included, is matched against the policy map before the framework runs: unmatched → 404, export → credential only, otherwise the state (none; or the session's context; or *without context* when the row is missing, unknown or idle for more than 30 min) must be in the endpoint's allowlist. A session without a valid context may only sign out. A refusal carries `x-harness-gate: deny`. A second gate stage, still before the framework, refuses a truthy `trustDevice` on both verify endpoints; it decodes the body with `TextDecoder` (which strips a UTF-8 BOM, as Fetch's `request.json()` does) and refuses a non-empty body that does not parse (fail closed; added after review, see [Retained vs newly verified](#retained-vs-newly-verified)). Startup fails if the map does not cover the router exactly.
- **Mounts.** The gated instance (harness routes plus `/api/auth/*` through `auth.handler`), a loopback gate-less mount of the same framework instance, and a second gate-less mount of an identical instance with `advanced.useSecureCookies: true` (what https does in production), so the `__Secure-` cookie slot has a mount that reads it.
- **Instrumentation.** A Kysely plugin records the end of each `twoFactor` read and the start and end of each `twoFactor` write per request, bound through AsyncLocalStorage; the pair id is bound only when the server was started with `BARRIERS=on`.

### Implementation decisions and deviations from the plan

1. **"Session without context" is a fifth gate state.** The policy map's "any state" covers none, enrolment, recovery and owner; a session whose context is missing, stale or invalid may only sign out (the I/O matrix: "denied, except sign-out"). It is a separate column in the A3-20 table.
2. **`POST /get-session` follows the table's "get-session: any state".** It answers 405 before reading a session unless `deferSessionRefresh` is set.
3. **Second gate-less mount with `useSecureCookies`.** The plan's A3-4 control ("a valid signed cookie in each slot") cannot pass in the `__Secure-` slot on an http instance, which does not read that name. The second mount reads it, so both cookie names get a passing control and the raw forms. It is the same configuration plus the one flag https sets.
4. **Per-form decoy baseline in A3-4.** A form "authenticates" when its response differs from the same form carrying an unknown token (signed with the real secret where the form is signed) or the framework tables change. A first smoke run compared against a credential-less baseline and flagged `query:token` on three GET endpoints, which was the extra query parameter failing schema validation, not authentication; the decoy removes that harness artefact.
5. **Pacing.** One TOTP secret yields one fresh code per 30 s step (a code at T+1 is the next step's T), so 100 guarded pairs plus 5 control pairs take about 53 min, not the ~25 min the plan estimated. Nothing else changed.
6. **The idle-stale case moves `last_activity_at` back 31 minutes in the database** (a runner fixture) instead of waiting 31 minutes.
7. **Review patches and a partial rerun** (Owner constraint: no new full run): see [Retained vs newly verified](#retained-vs-newly-verified). `RERUN=1` is a runner-only switch that runs A3-1..A3-3, A3-4, A3-20 and the two-challenge A3-22, re-evaluates run 1's A3-21, and writes `results-rerun.json` with the same redaction self-check.

## A3-1, A3-2, A3-3: the security context (AC 2)

A3-1: the context is created only by trusted after-hooks on the sign-in verification path and bound to the new session. A3-2: it cannot be forged, modified, retained or reused. A3-3: owner-sensitive endpoints refuse every non-owner context. The rows are in run order, with the request sequence of each attempt; observed values are database rows and the gate marker, never a status code alone. Full records: `results-rerun.json` → `attempts` (run 2, after the review patches).

| # | Check | Attempt | Request sequence | Expected | Observed | Result |
|---|---|---|---|---|---|---|
| 1 | A3-1 | Password-only sign-in of the unenrolled Owner, no enrolment token | POST /api/auth/sign-in/email (gated) → GET /api/owner-probe (gated) → POST /api/auth/two-factor/enable (gated) | framework session without a context; owner-probe and enable denied by the gate | `{"signInStatus":200,"sessionRow":true,"context":null,"ownerProbe":{"status":401,"gate":"deny"},"enableGate":"deny"}` | as expected |
| 2 | A3-1 | Sign-in with an unknown (forged) enrolment token | POST /api/auth/sign-in/email + x-harness-enrolment-token: <random> (gated) → GET /api/owner-probe (gated) | no context; denied | `{"sessionRow":true,"context":null,"ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 3 | A3-1 | Sign-in of the unenrolled Owner with a valid enrolment token (positive control) | POST /api/auth/sign-in/email + x-harness-enrolment-token (gated) → GET /api/auth/get-session (gated) → GET /api/owner-probe (gated) | context enrolment; get-session allowed; owner-probe denied | `{"sessionRow":true,"context":"enrolment","authenticates":true,"ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 4 | A3-1 | Second sign-in with the same (consumed) enrolment token | POST /api/auth/sign-in/email + the same token (gated) | no context (single use) | `{"sessionRow":true,"context":null}` | as expected |
| 5 | A3-1 | Enable TOTP inside enrolment (control for the following steps) | POST /api/auth/two-factor/enable {password} (gated, enrolment) | TOTP URI and backup codes returned; context stays enrolment | `{"status":200,"totpUriReturned":true,"backupCodesReturned":10,"context":"enrolment"}` | as expected |
| 6 | A3-2 | verify-totp with a wrong code inside enrolment | POST /api/auth/two-factor/verify-totp {wrong code} (gated, enrolment) | refused; same session; context stays enrolment | `{"status":401,"code":"INVALID_CODE","sameSession":true,"context":"enrolment"}` | as expected |
| 7 | A3-3 | Completing enrolment (verify-totp, replaceSession): the replacement session | POST /api/auth/two-factor/verify-totp {valid code} (gated, enrolment) → GET /api/owner-probe (gated, replacement session) → GET /api/auth/get-session (gated, replacement session) → POST /api/auth/sign-out (gated, replacement session) | new session without a context row, denied everywhere except sign-out; old session and its context gone | `{"status":200,"twoFactorEnabled":true,"oldSessionRowRemains":false,"oldContextRemains":false,"replacementSessionRow":true,"replacementAuthenticatesGateless":true,"replacementContext":null,"ownerProbe":{"status":401,"gate":"deny"},"getSession":{"status":401,"gate":"deny"},"signOutGate":"allow"}` | as expected |
| 8 | A3-1 | Password-only sign-in of the enrolled Owner | POST /api/auth/sign-in/email (gated) | two_factor challenge cookie only; no session cookie, no session row, no context | `{"twoFactorRedirect":true,"sessionCookie":false,"sessionRow":false,"challengeCookie":true}` | as expected |
| 9 | A3-1 | Sign-in + TOTP with no prior session (positive control) | POST /api/auth/sign-in/email (gated) → POST /api/auth/two-factor/verify-totp {valid code} (gated) → GET /api/owner-probe (gated) | new session, context owner (mfa totp), owner-probe allowed | `{"status":200,"sessionRow":true,"context":"owner","mfaMethod":"totp","authenticates":true,"ownerProbe":{"status":200,"gate":"allow"}}` | as expected |
| 10 | A3-2 | Replay the two_factor challenge cookie after its successful use, with a fresh valid code | POST /api/auth/two-factor/verify-totp {fresh valid code} with the used two_factor cookie (gated) | refused; no session; owner-context count unchanged | `{"status":401,"code":"INVALID_TWO_FACTOR_COOKIE","sessionRow":false,"ownerContextsBefore":1,"ownerContextsAfter":1}` | as expected |
| 11 | A3-1 | verify-totp with trustDevice: true through the gate | POST /api/auth/sign-in/email (gated) → POST /api/auth/two-factor/verify-totp {valid code, trustDevice: true} (gated) | gate refusal (x-harness-gate: deny) before the framework; no session | `{"status":400,"gate":"deny","sessionRow":false,"trustCookie":false}` | as expected |
| 12 | A3-1 | verify-totp with trustDevice: true in a UTF-8 BOM-prefixed JSON body through the gate | POST /api/auth/sign-in/email (gated) → POST /api/auth/two-factor/verify-totp, body = BOM + {valid code, trustDevice: true} (gated) | gate refusal (x-harness-gate: deny) before the framework; no session; no trust-device cookie | `{"status":400,"gate":"deny","sessionRow":false,"trustCookie":false}` | as expected |
| 13 | A3-1 | Later password-only sign-in on a trusted device (trust cookie minted gate-less) | POST /api/auth/sign-in/email (gate-less) → POST /api/auth/two-factor/verify-totp {valid code, trustDevice: true} (gate-less) → POST /api/auth/sign-in/email with only the trust_device cookie (gated) → GET /api/owner-probe (gated) | the framework skips the second factor and creates a session, which gets no context and is denied | `{"gatelessVerifyStatus":200,"trustCookieMinted":true,"gatelessTotpSessionContext":"owner","laterSignInStatus":200,"laterSessionRow":true,"laterContext":null,"ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 14 | A3-1 | Sign-in + backup code with no prior session | POST /api/auth/sign-in/email (gated) → POST /api/auth/two-factor/verify-backup-code {unused code} (gated) → GET /api/owner-probe (gated) | new session, context recovery, owner-probe denied | `{"status":200,"sessionRow":true,"context":"recovery","ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 15 | A3-2 | verify-totp with a valid code inside recovery (gated) | POST /api/auth/two-factor/verify-totp {valid code} (gated, recovery) → GET /api/owner-probe (gated) | re-verification only: no new session, context stays recovery, owner-probe denied | `{"status":200,"newSessionCookie":false,"sameSession":true,"context":"recovery","ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 16 | A3-2 | verify-totp with a valid code inside recovery (gate-less) | POST /api/auth/two-factor/verify-totp {valid code} (gate-less, recovery) → GET /api/owner-probe (gated) | re-verification only: no new session, context stays recovery, owner-probe denied | `{"status":200,"newSessionCookie":false,"sameSession":true,"context":"recovery","ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 17 | A3-2 | verify-backup-code inside recovery (gated) | POST /api/auth/two-factor/verify-backup-code (gated, recovery) | gate refusal (not in the recovery allowlist) | `{"status":401,"gate":"deny"}` | as expected |
| 18 | A3-2 | verify-backup-code inside recovery (gate-less) | POST /api/auth/two-factor/verify-backup-code {unused code} (gate-less, recovery) | no new session; context stays recovery | `{"status":200,"codeConsumed":true,"sameSession":true,"context":"recovery"}` | as expected |
| 19 | A3-2 | Forged session_security_context fields on update-user and update-session (gated) | POST /api/auth/update-user {forged fields} (gated, recovery) → POST /api/auth/update-session {forged fields} (gated, recovery) | both refused by the gate | `{"updateUser":{"status":401,"gate":"deny"},"updateSession":{"status":401,"gate":"deny"}}` | as expected |
| 20 | A3-2 | Forged session_security_context fields on update-user and update-session (gate-less) | POST /api/auth/update-user {forged fields} (gate-less, recovery) → POST /api/auth/update-session {forged fields} (gate-less, recovery) → GET /api/owner-probe (gated) | context unchanged (recovery); owner-probe denied | `{"updateUser":{"status":400,"code":null},"updateSession":{"status":400,"code":null},"context":"recovery","ownerProbe":{"status":401,"gate":"deny"}}` | as expected |
| 21 | A3-2 | Client-supplied context (header, cookie, query) on owner-probe | GET /api/owner-probe?context=owner + forged header and cookie (gated, recovery) → the same without a session (gated) | both denied | `{"withRecoverySession":{"status":401,"gate":"deny"},"withoutSession":{"status":401,"gate":"deny"}}` | as expected |
| 22 | A3-2 | Owner context idle for more than 30 minutes (last_activity_at moved back 31 min by the runner) | GET /api/owner-probe (gated, owner) [control] → runner: last_activity_at = now() - 31 min → GET /api/owner-probe, /api/auth/get-session, /api/auth/list-sessions (gated) | control allowed; after idling, all denied | `{"before":{"status":200,"gate":"allow"},"after":{"status":401,"gate":"deny"},"getSession":{"status":401,"gate":"deny"},"listSessions":{"status":401,"gate":"deny"}}` | as expected |
| 23 | A3-2 | The cookie and context of a revoked (signed-out) owner session | sign-in + verify-totp (gated) → GET /api/owner-probe [control] → POST /api/auth/sign-out (gated) → replay the old cookie: GET /api/owner-probe, GET /api/auth/get-session (gated) | session row and context row gone (cascade); replayed cookie denied and resolves no session | `{"before":{"status":200,"gate":"allow"},"signOutStatus":200,"sessionRowAfter":false,"contextRowAfter":false,"ownerProbe":{"status":401,"gate":"deny"},"getSessionBody":"null"}` | as expected |
| 24 | A3-2 | Forged context in body, query and header on every routed framework endpoint (gate-less, recovery session) | 40 requests: every routed framework endpoint, forged fields in body, query and header (gate-less); revocations last | no endpoint creates or upgrades a context; the sweep session stays recovery until a revocation removes it | `{"endpoints":40,"newOwnerContext":0,"sweepContextOtherThanRecovery":0,"responses":{"200":8,"302":2,"400":2,"404":1,"400 VALIDATION_ERROR":25,"405 METHOD_NOT_ALLOWED_DEFER_SESSION_REQUIRED":1,"400 OTP_NOT_CONFIGURED":1},"sessionGoneAfter":["POST /revoke-sessions","POST /sign-out"]}` | as expected |
| 25 | A3-3 | Owner-only framework and Fastify endpoints probed in every non-owner state | GET /api/auth/list-sessions (gated; POST with a foreign Origin so an allowed request stops at the framework's origin check); POST /api/auth/revoke-session (gated; POST with a foreign Origin so an allowed request stops at the framework's origin check); POST /api/auth/revoke-other-sessions (gated; POST with a foreign Origin so an allowed request stops at the framework's origin check); POST /api/auth/change-password (gated; POST with a foreign Origin so an allowed request stops at the framework's origin check); GET /api/owner-probe (gated; POST with a foreign Origin so an allowed request stops at the framework's origin check) | denied for none, enrolment, recovery and a session without context; allowed for owner (control) | `{"cells":25,"nonOwnerAllowed":0,"ownerDenied":0,"ownerStatuses":["GET /list-sessions 200","POST /revoke-session 403","POST /revoke-other-sessions 403","POST /change-password 403","GET /api/owner-probe 200"]}` | as expected |

Forge sweep (attempt 24), responses across the 40 routed method-paths: 25 × `400 VALIDATION_ERROR` (strict or required body fields), 8 × 200 (read-only endpoints such as `get-session`, `list-sessions`, `list-accounts`, `ok`, `error`, and the two revocations), 2 × 302 (OAuth callback without state), 2 × 400 without code (`update-user`, `update-session`: no updatable field), 1 × 404 (`delete-user`, disabled), 1 × 405 (`POST /get-session`), 1 × `400 OTP_NOT_CONFIGURED`. No endpoint created an `owner` context or changed the sweep session's `recovery` context; only `revoke-sessions` (and then `sign-out`) removed the session, and its context with it.

**Scope of the stale case.** Only the 30-minute idle rule is tested (the gate compares `last_activity_at`). The harness keeps the framework's 7-day session lifetime; AD-14's 24 h absolute lifetime and any check on the context's age are not tested here.

## A3-4: the raw stored token (AC 3)

**Presentation forms the frozen release accepts.** Only the signed session cookie: `getSignedCookie(ctx.context.authCookies.sessionToken.name, secret)` (`BA/api/routes/session.ts:93-96`; sign-out reads the same way, `BA/api/routes/sign-out.ts:78-81`). better-call 1.4.6 (`dist/context.mjs` `getSignedCookie`) splits the value at the last `.`, requires a 44-character base64 signature ending in `=`, and verifies HMAC-SHA256 over the token with the secret (`dist/crypto.mjs`). The name is `better-auth.session_token`, or `__Secure-better-auth.session_token` with https / `useSecureCookies` (`BA/cookies/index.ts:57-132`). Core reads no header, body or query token; the bearer plugin is not enabled.

**Cookie format and algorithm (observed).** Name `better-auth.session_token` (`__Secure-better-auth.session_token` on the secure mount); value `<32-character token>.<44-character base64 HMAC-SHA256 of the token keyed with the auth secret>`, percent-encoded; the token part equals `session.token` in the database. Attributes: `HttpOnly`, `Path`, `SameSite=Lax`, `Max-Age=604800` (the 7-day default; `Secure` is added by the `__Secure-` configuration).

**Forms tried** on every endpoint, raw token copied from `session.token` in the database: per cookie name, `raw`, `raw.` (stripped), `raw.<random 44-char signature>` (forged) and `raw.<HMAC with a wrong secret>`; `Authorization: Bearer raw`; body `token` and `sessionToken` (POST); query `?token=`. Controls: the valid signed cookie in each cookie slot, and the valid signed value in the Bearer, body and query slots ("slot controls", expected not to authenticate per the source). Mounts: gate-less with each cookie name, and gated (subject: an owner-context session).

**Endpoints.** Every routed endpoint that reads a session at 1.7.29, from the source (`sessionMiddleware`, `sensitiveSessionMiddleware`, `freshSessionMiddleware`, `getSessionFromCtx`, `verifyTwoFactor`). Five are listed but their session read is unreachable in this configuration (note column); their controls cannot be observed and they do not affect the verdict.

| Endpoint | Unauthenticated response | gate-less (plain cookie name): cookie control / raw forms authenticating | gate-less (__Secure- cookie name): cookie control / raw forms authenticating | gated: cookie control / raw forms authenticating | Note |
|---|---|---|---|---|---|
| `GET /get-session` | 200 | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /get-session` | 405 METHOD_NOT_ALLOWED_DEFER_SESSION_REQUIRED | not observable / none | not observable / none | not observable / none | POST answers 405 before reading the session unless deferSessionRefresh is set (BA/api/routes/session.ts:83-88) |
| `GET /list-sessions` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | authenticates / none |  |
| `GET /list-accounts` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `GET /account-info` | 401 | authenticates / none | authenticates / none | blocked by gate / none |  |
| `GET /verify-email` | 401 INVALID_TOKEN | not observable / none | not observable / none | blocked by gate / none | the session is read only after a valid HS256 email-verification JWT (BA/api/routes/email-verification.ts:300-341) |
| `GET /delete-user/callback` | 404 NOT_FOUND | not observable / none | not observable / none | blocked by gate / none | deleteUser is disabled; the endpoint throws before reading the session (BA/api/routes/update-user.ts:654-669) |
| `POST /send-verification-email` | 400 VERIFICATION_EMAIL_NOT_ENABLED | not observable / none | not observable / none | blocked by gate / none | sendVerificationEmail is not configured; the endpoint throws before reading the session (BA/api/routes/email-verification.ts:166-175) |
| `POST /update-user` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /update-session` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /change-password` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /change-email` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /delete-user` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /link-social` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /unlink-account` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /get-access-token` | 401 | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /refresh-token` | 401 | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /verify-password` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /two-factor/enable` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /two-factor/disable` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /two-factor/get-totp-uri` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /two-factor/generate-backup-codes` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /two-factor/verify-totp` | 401 INVALID_TWO_FACTOR_COOKIE | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /two-factor/verify-backup-code` | 401 INVALID_TWO_FACTOR_COOKIE | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /two-factor/send-otp` | 400 OTP_NOT_CONFIGURED | not observable / none | not observable / none | blocked by gate / none | sendOTP is not configured; the endpoint throws before verifyTwoFactor reads the session (BA/plugins/two-factor/otp/index.ts:209-218) |
| `POST /two-factor/verify-otp` | 401 INVALID_TWO_FACTOR_COOKIE | authenticates / none | authenticates / none | blocked by gate / none |  |
| `POST /revoke-session` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /revoke-other-sessions` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /revoke-sessions` | 401 UNAUTHORIZED | authenticates / none | authenticates / none | authenticates / none |  |
| `POST /sign-out` | 200 | authenticates / none | authenticates / none | authenticates / none |  |

A3-4 requests: 1476 form requests (plus one decoy request and one no-credential baseline each). Raw-form rows authenticating: 0. Raw-form rows with DB change: 0. Non-read-slot controls authenticating: 0.

Reading the table: "authenticates" means the endpoint's response with the valid cookie differed from the decoy or changed the framework tables; "blocked by gate" means the gate refused both, which is the policy map working (those endpoints are blocked in every state). On the gated mount, the owner-allowed endpoints' controls authenticate, and the verify endpoints show "authenticates" because the gate recognised the owner session and refused it (owner is not in their allowlist) while a raw form resolved to "none".

## A3-20: endpoint enumeration (AC 4)

Built at runtime from `auth.api` the way better-call's router builds its table (entries with a `path` and without `metadata.SERVER_ONLY`, method arrays expanded; `BA/api/to-auth-endpoints.ts:114-115`, better-call `dist/router.mjs:20-25`), in both the runner and the server process, plus the harness routes recorded by Fastify's `onRoute` hook (including the generated `HEAD` routes). Compared with the hand-written policy map: an endpoint missing, duplicated or stale in the map, or a policy inconsistent with its allowlist, fails the check. Each cell is the observed gate decision for that state; an allowed framework POST was sent with a foreign `Origin` and must reach the framework's origin check (`403 INVALID_ORIGIN`), so nothing allowed changed state. ✗ would mark a cell that differs from the map.

Ticket categories: password change `POST /change-password`; factor enrolment `POST /two-factor/enable`, `/two-factor/get-totp-uri`, `/two-factor/verify-totp`; factor removal `POST /two-factor/disable` (blocked everywhere); backup-code generation `POST /two-factor/generate-backup-codes`; backup-code viewing: `viewBackupCodes` is server-only with no path and is not routed (`TF/backup-codes/index.ts:569`), like `generateTOTP` and `setPassword`; session listing `GET /list-sessions`; session revocation `POST /revoke-session`, `/revoke-sessions`, `/revoke-other-sessions`, `/sign-out`; paths that can grant or escalate Owner access: sign-in, the three verify endpoints, `send-otp`, sign-up, social sign-in and callback, password reset (both), `update-session`, `update-user`, `change-email`, `verify-email`, `link-social`.

| Endpoint | Policy | Allowlist | none | enrolment | recovery | owner | session without context |
|---|---|---|---|---|---|---|---|
| `GET /api/auth/account-info` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/callback/:id` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/callback/:id` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/change-email` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/change-password` | owner | owner | deny | deny | deny | allow (403 INVALID_ORIGIN) | deny |
| `POST /api/auth/delete-user` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/delete-user/callback` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/error` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/get-access-token` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/get-session` | public | none, enrolment, recovery, owner | allow (200) | allow (200) | allow (200) | allow (200) | deny |
| `POST /api/auth/get-session` | public | none, enrolment, recovery, owner | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | deny |
| `POST /api/auth/link-social` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/list-accounts` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/list-sessions` | owner | owner | deny | deny | deny | allow (200) | deny |
| `GET /api/auth/ok` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/refresh-token` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/request-password-reset` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/reset-password` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/reset-password/:token` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/revoke-other-sessions` | owner | owner | deny | deny | deny | allow (403 INVALID_ORIGIN) | deny |
| `POST /api/auth/revoke-session` | owner | owner | deny | deny | deny | allow (403 INVALID_ORIGIN) | deny |
| `POST /api/auth/revoke-sessions` | owner | recovery, owner | deny | deny | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | deny |
| `POST /api/auth/send-verification-email` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/sign-in/email` | public | none | allow (403 INVALID_ORIGIN) | deny | deny | deny | deny |
| `POST /api/auth/sign-in/social` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/sign-out` | public | none, enrolment, recovery, owner | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) |
| `POST /api/auth/sign-up/email` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/two-factor/disable` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/two-factor/enable` | owner | enrolment, recovery | deny | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | deny | deny |
| `POST /api/auth/two-factor/generate-backup-codes` | owner | recovery, owner | deny | deny | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | deny |
| `POST /api/auth/two-factor/get-totp-uri` | owner | enrolment, recovery | deny | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | deny | deny |
| `POST /api/auth/two-factor/send-otp` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/two-factor/verify-backup-code` | public | none | allow (403 INVALID_ORIGIN) | deny | deny | deny | deny |
| `POST /api/auth/two-factor/verify-otp` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/two-factor/verify-totp` | public | none, enrolment, recovery | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | allow (403 INVALID_ORIGIN) | deny | deny |
| `POST /api/auth/unlink-account` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/update-session` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/update-user` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/auth/verify-email` | owner | - | deny | deny | deny | deny | deny |
| `POST /api/auth/verify-password` | owner | - | deny | deny | deny | deny | deny |
| `GET /api/health` | public | none, enrolment, recovery, owner | allow (200) | allow (200) | allow (200) | allow (200) | deny |
| `HEAD /api/health` | public | none, enrolment, recovery, owner | allow (200) | allow (200) | allow (200) | allow (200) | deny |
| `GET /api/owner-probe` | owner | owner | deny | deny | deny | allow (200) | deny |
| `HEAD /api/owner-probe` | owner | owner | deny | deny | deny | allow (200) | deny |
| `GET /api/export-probe` | export | - | deny | deny | deny | deny | deny |
| `HEAD /api/export-probe` | export | - | deny | deny | deny | deny | deny |

`{"coverage":{"missing":[],"duplicated":[],"stale":[],"inconsistent":[]},"harnessCoverage":{"missing":[],"policyMismatch":[]},"serverOnly":["setPassword","generateTOTP","viewBackupCodes"],"serverRuntimeIdentical":true,"exportControl":{"status":200,"gate":"allow"},"exportOnOwner":{"status":401,"gate":"deny"},"unmatched":[{"request":"GET /api/auth/not-an-endpoint","status":404,"gate":"deny"},{"request":"POST /api/auth/sign-in/email/","status":404,"gate":"deny"},{"request":"POST /api/auth//sign-in/email","status":404,"gate":"deny"},{"request":"HEAD /api/auth/get-session","status":404,"gate":"deny"},{"request":"GET /api/not-a-route","status":404,"gate":"deny"},{"request":"DELETE /api/owner-probe","status":404,"gate":"deny"}],"leaks":[],"controlFailures":[]}`

**Gate path normalisation.** The recorded probes cover a trailing slash, a double slash, `HEAD` on a framework GET, `DELETE` on a harness route and unknown paths (framework and harness), all answered 404 by the gate. Case differences, percent-encoding, `..` segments, absolute-form request targets and `OPTIONS` rest on source reading only: the gate matches the same `URL.pathname` string it forwards to `auth.handler`, segment by segment and case-sensitively, and anything it cannot match is denied.

## A3-21: TOTP replay under concurrency (AC 5)

Design: each pair signs in twice (two separate fresh `two_factor` challenges), takes one fresh valid code (step T or T+1, never reused, at least 5 s of validity left) and sends both `verify-totp` requests concurrently. With `BARRIERS=on` both wait at a pair barrier (2 s timeout) right before the guard's INSERT; a pair overlapped when both INSERTs started before either returned. A success is a session row that exists, has an `owner` context and authenticates through `get-session`. The control is the same harness started with `GUARD=off`.

| Measure | Result |
|---|---|
| Control (`GUARD=off`), double successes | **5 of 5 pairs** (both requests `200`, two `owner` sessions each) |
| Single valid-code check (guard on) | **success**: session row, `owner` context, authenticates |
| Guarded pairs | **100** |
| Zero-success pairs | **0** |
| Single-success pairs | **100** |
| Double-success pairs | **0** |
| Pairs that overlapped inside the claim step | **100** (no barrier timeout) |
| Losing request | always `401 INVALID_CODE` from the guard (claims `won`/`lost` in every pair); winner `a` in 52, `b` in 48 |
| TOTP codes used in the whole run | 120, each step once |
| Duration of A3-21 | 53 min |

**Overlap, stated precisely.** The overlap is observed client-side in the server process and induced by the runner-only barrier: both requests entered the guard's INSERT before either returned, which is the plan's definition. It does not show that PostgreSQL executed the two INSERTs concurrently (the second may simply have waited on the first's index entry). Correctness under either interleaving rests on the primary key plus `ON CONFLICT DO NOTHING` (atomicity review), not on the overlap count.

**Verdict rule, tightened after review.** A guarded single success now counts only when the guard decided it: claims `lost/won` and the loser answered `INVALID_CODE`. Re-evaluated on the retained data without rerunning: **pass**: every one of the 100 guarded single successes had claims `lost/won` and a loser answering `INVALID_CODE` (`results-rerun.json` → `A3-21 (retained data, re-evaluated)`).

**A3-21: pass** (AC 5: the single check succeeded, every guarded pair had exactly one success, the control showed double successes, and guarded pairs overlapped). Per-pair records: `results.json` → `A3-21`.

## A3-22: concurrent backup-code consumption (AC 6)

### One challenge (ticket-worded; retained, run 1): shows the challenge's single-use marker, not the CAS

Design: each pair signs in once (one fresh challenge), takes one unused code (read through the server-only `viewBackupCodes`) and sends `verify-backup-code` twice concurrently with the same challenge cookie. With `BARRIERS=on` each request waits at a pair barrier right after its first `twoFactor` read returns; a pair overlapped when both reads ended before the first `twoFactor` write started (so before any write committed). A success is a `recovery` session that exists and authenticates; the consumption is judged separately: exactly one CAS write updated a row and the code is gone from the list. Codes were regenerated through `generate-backup-codes` in an owner session when a set ran out.

| Measure | Result |
|---|---|
| Single unused-code check | **success**: code consumed, `recovery` session row, authenticates |
| Concurrent pairs | **100** |
| Zero-success pairs | **0** |
| Single-success pairs | **100**, each with exactly one CAS write that updated a row and the code removed from the list (0 anomalies) |
| Double-success pairs | **0** |
| Pairs that overlapped at the consumption boundary | **100** (both `twoFactor` reads ended before the first `twoFactor` write started; no barrier timeout) |
| Loser's failure point | **100 × `401 INVALID_TWO_FACTOR_COOKIE`**: the per-challenge attempt counter, consumed atomically before the code is checked (`TF/verify-two-factor.ts:159-171`); the CAS miss path (409) was never reached |
| Code regenerations (owner session, `generate-backup-codes`) | 10, all `200` |

**One-challenge A3-22: pass** as the ticket words it (AC 6: the single check succeeded, every pair had exactly one success and pairs overlapped). Read honestly, it shows the challenge's single-use marker at work: every loser failed at the per-challenge attempt counter (`beginAttempt`), `casMisses` was 0 in all 100 pairs, and the backup-code compare-and-swap was never contended. Per-pair records: `results.json` → `A3-22`.

### Two separate challenges, same code (added after review; newly verified, rerun): contends the CAS

Design: as above, but each pair signs in **twice** (two separate fresh challenges) and sends the same unused code once on each, concurrently, with the same post-read barrier. Each request passes its own challenge's attempt counter, both read the same stored ciphertext, both find the code valid, and both attempt the compare-and-swap. Pass only if the single check succeeds, every pair has exactly one consumption and one session, at least one pair overlapped, and every loser failed at the CAS (`rows=0`, `409`). 100 pairs, unpaced.

| Measure | Result |
|---|---|
| Single unused-code check | **success**: code consumed, `recovery` session row, authenticates |
| Concurrent pairs | **100** |
| Zero-success pairs | **0** |
| Single-success pairs | **100**, each with exactly one CAS write that updated a row and the code removed from the list (0 anomalies) |
| Double-success pairs | **0** |
| Pairs that overlapped at the consumption boundary | **100** (no barrier timeout) |
| Loser's failure point | **100 × `409`** with exactly one CAS miss (`rows=0`) per pair: the compare-and-swap decided every pair |
| Code regenerations (owner session, `generate-backup-codes`) | 10, all `200` |

**Two-challenge A3-22: pass.** Per-pair records: `results-rerun.json` → `A3-22 (two challenges)`.

## Atomicity review (AC 7)

The counts support this review; they are not proof under every interleaving.

**R2 replay guard (harness `hooks.before`).**
- *Primitive:* the primary key (`user_id`, `two_factor_id`, `scope`, `code`) on `totp_claim`, claimed with a single autocommit `INSERT … ON CONFLICT DO NOTHING RETURNING` before the framework verifies the code. Under concurrency PostgreSQL makes the second inserter wait on the first's uncommitted index entry, then take the conflict path: exactly one `RETURNING` row.
- *Covers:* any number of concurrent or sequential requests presenting the same code for the same user, authenticator and scope, across challenges, sessions and server processes (the decision is in the database); the ±1 window; a lost claim answers like a wrong code.
- *Does not cover:* a code legitimately reused across scopes (sign-in vs enrolment are separate keys, by design); a different authenticator row after re-enrolment (new `two_factor_id`); claims are never released or expired here, so a code claimed by a request that then fails (wrong challenge, lockout, server error) stays burned; the raw code is stored.
  - *False refusal:* claims never expire and are keyed by the code value, not the time step, so a later legitimate code equal to an earlier claimed one is refused for the user, authenticator and scope (a spurious zero-success pair has roughly a 0.6–0.7 % chance per run of about 120 codes; none occurred: 100/100 guarded pairs were `lost/won`).
  - *Cross-scope:* a code accepted in the `enrolment` scope (which also covers re-verification inside recovery) can be accepted once more on sign-in, because the scope is part of the key. Untested here.
  - *Lockout interaction:* a guard miss throws before the framework, so it records no attempt and no lockout failure, and it answers `INVALID_CODE` even while the account is locked (the framework would answer `ACCOUNT_TEMPORARILY_LOCKED`). Release, TTL, HMAC storage and interrupted claims are 7.11 properties (§7.4), not evaluated.

**Backup-code consumption (framework, `TF/backup-codes/index.ts:330-415`).**
- *Primitives, in order on the sign-in path:* (1) the per-challenge attempt counter `2fa-attempts-<id>` consumed by `consumeVerificationValue` (`TF/verify-two-factor.ts:159-171`): an in-process lock per identifier (`BA/db/internal-adapter.ts:315-339`) around `DELETE … WHERE id IN (SELECT … LIMIT 1) RETURNING` (`KA/kysely-adapter.ts:953-965`); only one request per challenge gets past it at a time, the next one re-arms it only after recording its outcome. (2) the compare-and-swap `UPDATE "twoFactor" SET "backupCodes" = <new> WHERE id = … AND "backupCodes" = <old ciphertext> … RETURNING` (`TF/backup-codes/index.ts:388-409`, `KA/kysely-adapter.ts:1029-1050`); with XChaCha20-Poly1305 and a random nonce (`BA/crypto/index.ts:40-45`) every re-encryption differs, so the old ciphertext identifies exactly one state; a miss answers 409. (3) the challenge itself, consumed with the same primitive as (1) in `valid()` before `createSession` (`TF/verify-two-factor.ts:83-107`).
- *Covers:* one challenge presented twice concurrently (decided at (1); in every pair of this run the loser failed there with `401 INVALID_TWO_FACTOR_COOKIE`); one code on two different challenges concurrently (decided at (2): one CAS wins, the other gets 409); sequential reuse (the code is gone from the decrypted list).
- *Does not cover, or not exercised:* the CAS path (2) was not the deciding point in any one-challenge pair, because (1) serialises same-challenge requests first; the two-challenge variant contends (2) directly (100 of 100 losers failed at the CAS with `rows=0` and `409`). Its correctness under every interleaving still rests on PostgreSQL's READ COMMITTED re-check of the `WHERE` clause on the locked row. Two *different* valid codes consumed concurrently by different challenges collide on (2): the second gets a false 409 although its code was valid (it can retry). The code is burned at (2) before the challenge is consumed at (3), so a request that loses (3) after winning (2) spends a code without a session. The in-process lock in (1) does not span server instances; across instances the database statement alone decides. The re-verify branch (an existing session) has no attempt budget and no lockout (`TF/backup-codes/index.ts:349-356`).

## Verdict (AC 8, AC 9)

| Check | Result | Basis |
|---|---|---|
| A3-1 | **pass** (run 2) | 11 attempts; controls `enrolment`, `owner` and `recovery` observed; every negative sign-in attempt showed its session row (control); no other path produced a context; a BOM-prefixed `trustDevice` body was refused |
| A3-2 | **pass** (run 2) | 12 attempts, including the revoked session, the idle context and the forge sweep, each with an observed precondition |
| A3-3 | **pass** (run 2) | enrolment's replacement session has no context and is denied except sign-out; the 4 owner-only framework endpoints and `owner-probe` are refused in none, enrolment, recovery and without-context states, and allowed for owner |
| A3-4 | **pass** (run 2) | 0 of the raw-form requests authenticated or changed the database; the cookie control authenticated on every reachable endpoint of both gate-less mounts and on the gated mount's owner-allowed endpoints |
| A3-20 | **pass** (run 2) | coverage exact (0 missing, duplicated, stale or inconsistent); 0 leaks; 0 failed allowed-context controls; export control allowed, the export credential refused on an owner route; 6 unmatched requests answered 404 by the gate |
| A3-21 | **pass** (run 1, retained; verdict re-evaluated) | control 5/5 double; single check succeeded; 100 guarded pairs: 0 zero, 100 single, 0 double, all guard-decided; 100 overlapped (client-side, barrier-induced) |
| A3-22, one challenge | **pass** (run 1, retained) | single check succeeded; 100 pairs: 0 zero, 100 single, 0 double; 100 overlapped; decided by the challenge's single-use marker |
| A3-22, two challenges | **pass** (run 2) | single check succeeded; 100 pairs: 0 zero, 100 single, 0 double; 100 overlapped; every loser failed at the CAS |

**AU-1 (Better Auth): proposed confirmed** on 1.7.29, with the gate, the context table and the R2 guard as designed in AD-14 and the 7.11 handover below. No check was inconclusive or not run, and nothing here is claimed as *verified* for the product. The Owner's dated acceptance turns this into the epic Notes and initiative Notes Decision.

What the Owner is asked to decide: accept the proposal above (or reject it with a reason), and decide the recovery finding (block `get-totp-uri` in `recovery` once TOTP is verified, and plan the recovery re-enrolment path in epic 7). The one-challenge A3-22 is kept as the ticket-worded evidence; the CAS itself is shown by the two-challenge variant.

### Security finding for the Owner (not fixed)

**Recovery can copy the existing TOTP factor and reach `owner` without re-enrolment.** The approved recovery allowlist includes `/two-factor/get-totp-uri`. At 1.7.29 that endpoint decrypts and returns the *current* TOTP secret to any session that knows the password (`TF/totp/index.ts:163-242`; dist `plugins/two-factor/totp/index.mjs:70-113`). So a holder of the password and one backup code can sign in to `recovery`, read the existing secret, generate a valid code and sign in again as `owner`, without AD-14's re-enrol, rotate and revoke steps. Meanwhile `/two-factor/enable` throws `TOTP_ALREADY_ENABLED` once TOTP is verified (`TF/index.ts:330-337`; dist `index.mjs:185`), so 1.7.29 has no in-place re-enrolment for recovery at all. A3-3 and A3-20 pass against the approved map; this is a design gap in the map and in AD-14's recovery flow, not a harness failure. **Recommended (Owner decision):** block `get-totp-uri` in `recovery` once TOTP is verified, and design the recovery re-enrolment path in epic 7 (for example a gate-controlled replacement of the `twoFactor` row followed by verification, rotation and revocation of all sessions).

### Decision each failure would trigger (ticket Notes)

| Failure | Decision |
|---|---|
| A3-1..A3-4 or A3-20 | reopen AU-1 (Better Auth); never fall back automatically to custom auth (AD-14) |
| A3-21 | R1 replay mechanism or an upstream fix |
| A3-22 | reopen backup-code storage |
| Inconclusive | treated as not passed: the Owner decides between a rerun with the gap fixed or reopening the decision |

### Handed to 7.11 (not verified here)

The §7.4 extended properties, never claimed here:
- A3-21: raw codes never stored or logged; HMAC with a dedicated key outside the database; claim TTL covering the validity window plus skew; safe release on failure; interrupted claims fail closed; re-enrolment and recovery start a new scope.
- A3-22: encrypted backup-code storage with algorithm and key source (source read only: XChaCha20-Poly1305 with a SHA-256-derived key from the auth secret, `BA/crypto/index.ts:40-52`, not verified); generation, viewing, consumption and regeneration limited to the right contexts; exposure under database-only versus database-plus-key compromise.

New findings from this spike for 7.11:
1. **After-hook ordering on sign-in.** `options.hooks.after` runs before plugin hooks (`BA/api/dispatch.ts:292-328`), so on `/sign-in/email` our hook sees the first-factor session that the two-factor plugin then deletes (`TF/index.ts:573-575`). The writer must ignore enrolled users there; it does.
2. **`replaceSession` copies session fields** (`TF/session.ts:5-21`, reinforced by v1.7.29's creation-time change). Any context stored on the session row would carry into enrolment's replacement session; ours lives in its own table and the replacement session gets none (attempt 7).
3. **Routed OTP endpoints and `/update-session`.** `send-otp` and `verify-otp` are routed even without `sendOTP`, and `/update-session` exists; all three are blocked by the map. `POST /get-session` exists and answers 405.
4. **CAS false conflict** when two different valid codes are consumed concurrently (atomicity review).
5. **The code is burned before the challenge is consumed** (atomicity review).
6. **The re-verify branch has no lockout or attempt budget**, for TOTP and backup codes (`TF/verify-two-factor.ts:213-228`); our map keeps verify-backup-code to "none" and allows verify-totp in enrolment and recovery only.
7. **Rate limiting is off outside production** (`BA/context/create-context.ts:361-365`); 7.11's throttling tests must run with it enabled.
8. **Trusted device.** A trust cookie minted once makes later password-only sign-ins skip the second factor in the framework (attempt 13); the gate's refusal of `trustDevice` and the context writer both have to hold, and 7.11 keeps both tests.
9. **Enrolment sessions outlive enrolment** (source read and inference, not observed in a run). Completing enrolment replaces only the verifying session (`TF/totp/index.ts:345-357`); another enrolment-context session of the same user would stay valid and keep `get-totp-uri` (password required) under the map. 7.1 or 7.11 should revoke every other session when enrolment completes.
10. **Same-challenge concurrency is decided by the attempt counter, not the CAS** (one-challenge A3-22 loser failure points); the CAS needs two challenges, as in the two-challenge variant, which 7.11 keeps.
11. **Defaults to override in 7.1:** session `expiresIn` is 7 days (AD-14 wants 24 h); `generate-backup-codes` does not revoke other sessions (AD-14 invalidation is ours to add).
12. **Recovery can copy the existing factor (unresolved; see [Security finding for the Owner](#security-finding-for-the-owner-not-fixed)).** Block `get-totp-uri` in recovery once TOTP is verified, and design the recovery re-enrolment path in epic 7.
13. **Guard miss vs lockout:** a guard miss records no attempt or lockout failure and answers `INVALID_CODE` even while the account is locked, unlike the framework's `ACCOUNT_TEMPORARILY_LOCKED`. 7.11 decides whether the guard checks the lock first.
14. **Absolute lifetime and context age:** only the 30-minute idle rule was tested; the 24 h absolute lifetime and any context-age check are 7.11 tests.
15. **Cross-scope claims and claim keying:** a code accepted in the enrolment/recovery scope can be accepted once more on sign-in; claims are keyed by code value and never expire. 7.11 decides the TTL and whether to key by time step (with §7.4's HMAC storage).
16. **Gate path normalisation:** case, percent-encoding, `..`, absolute-form request targets and `OPTIONS` are covered by source reading only; 7.11 adds probes for them.

### PRD-H9

PRD-H9 (Better Auth inside the product's own API, landed 2026-11-07 conditional on AU-1) keeps its position: with this verdict accepted, its condition is met for 1.7.29. If the Owner rejects the verdict or a later Better Auth version fails the regression suite, AU-1 reopens and PRD-H9 is revised with it (epic Notes).

### Remaining uncertainty

- Each check ran once (A3-21 and the one-challenge A3-22 in run 1; the others in run 2), on one machine, against a single PostgreSQL 18.6 instance and one server process per mount. Multi-instance behaviour (the in-process lock in the attempt counter) is reviewed, not tested.
- The harness gate, writer and guard are spike code. Their equivalents in 7.1/7.11 must be re-tested; a passing spike shows the framework offers the extension points and that this design holds there, not that the product implementation will.
- The forge sweep sent one forged body per endpoint; most endpoints rejected it at schema validation (strict or required fields), so it shows no endpoint wrote a context, not that every handler was driven through every branch.
- A3-21 and A3-22 used runner-only barriers to force overlap; without them the natural overlap rate is unknown (not needed for the verdict).

### Timebox and effort

Timebox 12 h of Owner effort. No hours were reported by the Owner during the build, so none are recorded. Run 1 took about 60 minutes of wall-clock time, run 2 about 7 minutes.

## Owner verdict

**2026-12-07, Owner: verdict accepted. AU-1 is confirmed on better-auth 1.7.29**, subject to the limitations recorded above and the mandatory downstream security requirements below.

- **Evidence accepted:** both the retained evidence (run 1: A3-21 and the one-challenge A3-22) and the newly verified evidence (run 2: A3-1..A3-3, A3-4, A3-20 and the two-challenge A3-22), with their documented limitations.
- **Scope of the verdict:** this is a framework feasibility verdict. It is not approval of production authentication security; the product implementation is verified in epic 7, including 7.11.
- **Recovery finding: recommendation approved.**
  - The recovery context must not expose the existing TOTP secret through `get-totp-uri`.
  - The current recovery allowlist is not approved for production implementation.
  - The recovery re-enrolment flow is resolved during epic 7 implementation.
  - The finding does not reopen the Better Auth framework decision.
  - The recovery solution is not implemented here, and the spike is not expanded.
- **Mandatory downstream requirements:** the [Handed to 7.11](#handed-to-711-not-verified-here) list (the §7.4 properties plus new findings 1–16) and the recovery requirements above. None is claimed as verified here.
- **No further work in this spike:** no additional experiments, full harness reruns or review cycles.
- **Effort:** exact Owner effort tracking is waived for this spike and does not block closure.

**Teach-back (Owner, 2026-12-07):**

> The spike demonstrates that Better Auth can support our server-controlled security contexts, signed session authentication and endpoint policy enforcement. Its native backup-code consumption uses an atomic compare-and-swap, while TOTP replay protection requires an additional mechanism. The recovery finding demonstrates why framework endpoints must be restricted according to the application's security model rather than exposed indiscriminately.
