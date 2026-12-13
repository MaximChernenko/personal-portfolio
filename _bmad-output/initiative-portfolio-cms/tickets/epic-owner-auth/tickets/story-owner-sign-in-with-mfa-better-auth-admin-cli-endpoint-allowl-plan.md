---
title: 'Owner sign-in with MFA: Better Auth, admin CLI, endpoint allowlist, MFA stamp and replay guard'
type: 'feature'
ticket: '1'
created: '2026-12-11'
status: 'done'
baseline_revision: '15d57ac6e7482c0c41682fc7ab7a0ed9596ae9fe'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/sp-a3-go-no-go.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Every `owner` route answers 401 because no authentication exists (5.1). The Owner needs password + TOTP (or one backup code) sign-in, with credentials managed only from a trusted CLI and nothing over HTTP able to read or change a factor (AD-14, AD-15).

**Approach:** Integrate better-auth 1.7.29 (exact pin, email/password + two-factor only) into `apps/api` behind five explicit Fastify routes that forward a re-built, minimal request to `auth.handler`; everything else under `/api/auth/*` stays unmatched and 404s through the existing 5.1 guard. A trusted after-hook writes one MFA stamp per session; the `owner` policy requires it. A before-hook claims each TOTP code once. A small admin CLI drives Better Auth in-process for every credential action.

## Owner Decisions (2026-12-11)

1. **Replay guard A:** atomic HMAC claim, 150 s TTL; AD-14's TOTP bullet reworded narrowly to "a unique claim keyed by (user, factor, keyed digest of the code), held for the whole acceptance window". Small and removable once a stable Better Auth release ships verified native single-use (upstream `be9ef85066`, unreleased); no generic abstraction. A coincidentally repeated numeric code may be refused (accepted).
2. **Staging wiring A:** auth config mandatory and fail closed; targeted, idempotent provisioning of the auth secret and `portfolio_admin` without rotating existing role credentials; executed by the implementer once the Owner approves that step; configuration present before merge; no secret in arguments, logs, history, persistent local files or Git.
3. **CLI role A:** least-privilege `portfolio_admin` (auth tables only); CLI runs from the Owner's machine; the auth secret is held in that process's memory only.
4. **CLI internals A:** `auth.$context` (`password.hash`, `internalAdapter`) and `runWithTransaction` (`@better-auth/core/context`), isolated in `apps/api/src/cli/`, covered by real-PostgreSQL tests; no admin plugin. Concurrent provisioning can never create two Owners; no command can leave a partially configured account or a usable stale session.
5. **Version A:** better-auth 1.7.29 (advisory check 2026-12-11: none applies). Backup-code residuals accepted (false 409 when two different codes race; a code burned without a session) as they fail closed.
6. **One story, one plan;** size accepted. 7.4 boundaries unchanged; no dropped requirement or extra infrastructure returns.

Amended 2026-12-11 after review (Owner):

7. **`.pnpmfile.cjs` approved:** drops only better-auth's optional framework peers (keeps `pg`); compatible with frozen-lockfile installs, the API image and the frontend workspaces.
8. **Failed `totp enrol` leaves no active factor:** accepted, provided every sign-in fails closed and the CLI restores access.
9. **Hard-kill residual in `owner create` accepted:** the partial account cannot obtain an Owner session, and the CLI recovery path (`totp enrol`) works.
10. **Credential-change race closed, not accepted:** no challenge or verification that straddles a CLI credential or factor change may yield a stamped session; expired `totp_claim` rows are purged lazily by an existing database mechanism (no job or worker).

## Boundaries & Constraints

**Always:**
- Fail closed: missing config, a missing/unknown stamp, a guard or hook error → no owner access. Startup fails naming the variable, never its value.
- Only 5 HTTP endpoints: `POST sign-in/email`, `POST two-factor/verify-totp`, `POST two-factor/verify-backup-code`, `POST sign-out`, `GET get-session`. Bodies schema-validated with `additionalProperties: false` (refuses `trustDevice`, `rememberMe`, `callbackURL`) and re-serialized; forwarded cookies allowlisted per route (verify-*: `two_factor` only; get-session/sign-out: session cookie only; sign-in: none), so the re-verify branch and `trust_device` are unreachable.
- Success bodies replaced by fixed projections: no session token, TOTP secret, otpauth URI, backup code, user id, IP or user agent over HTTP.
- Config: `disableSignUp`, `storeBackupCodes: 'encrypted'` explicit, `cookieCache` off, `session.expiresIn` 12 h, `disableSessionRefresh`, `advanced.ipAddress.ipAddressHeaders` = one header the mount sets from Fastify's `request.ip` (client copies stripped).
- Owner session and export credential never cross: the owner check reads only the signed session cookie, the export check only the bearer.
- Reviewed SQL migration (AD-3), least-privilege grants proven by tests; the test root uses the real auth stack.

**Never:** CSRF beyond Better Auth's default origin check, rate-limit storage/thresholds, 12 h expiry and sign-out tests, log events, staging auth checks (7.4); CMS sign-in UI (8.1); recovery context, enrolment tokens, step-up, idle timeout, `security_event`, WebAuthn, email; custom hashing or session format; the admin plugin; a prerelease or unpinned dependency; an auth-disable flag or env switch.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error handling |
|---|---|---|---|
| Sign-in TOTP | password, then valid code on the challenge | 200, session + stamp (`totp`), owner route 200 | — |
| Sign-in backup code | password, then unused code | ordinary stamped session (`backup_code`), code consumed | — |
| Password only | enrolled Owner | `two_factor` challenge cookie, no session | owner route 401 |
| Replay / concurrency | same TOTP code twice, two challenges, concurrent or sequential | exactly one success | loser `401 INVALID_CODE`, no stamp |
| Backup code race | one code on two challenges concurrently | exactly one success | loser 409 (framework CAS) |
| `trustDevice: true` or extra field | verify body | 422 `validation_failed` before the framework | no session, no trust cookie |
| Any other `/api/auth/*` path, method or normalisation variant | `get-totp-uri`, `enable`, `/Sign-In/email`, `//`, `%2F`, trailing `/`, HEAD, OPTIONS | 404 | nothing forwarded |
| Raw DB token | unsigned cookie, bearer, body, query | not authenticated | 401 / `null` |
| Export credential on owner route; session on export | — | 401 each | — |
| Auth DB error in guard or hook | — | never `done()`, no stamp | 500 problem |
| CLI failure mid-command | error or interrupt after the first write; hard kill (Decision 9) | `owner create`: no Owner (after a hard kill, a factor-less Owner that cannot obtain a session until `totp enrol`); `password set`, `backup-codes rotate`: the prior state; `totp enrol`: no active factor, sign-in fails closed until re-enrolment (Decision 8); always every session and pending challenge revoked | non-zero exit, message names the step |

</frozen-after-approval>

## Code Map

- `apps/api/src/adapters/http/policies.ts` -- 5.1 guard. Add a required `ownerAuthenticated(request): Promise<boolean>`; `owner` passes only on `true`; errors go to the 500 handler. Recorder, 404-first and export logic unchanged.
- `apps/api/src/adapters/http/app.ts` -- `buildApp` takes the auth dependency (required) and hands the owner check to `installRoutePolicies`.
- `apps/api/src/production.ts` -- required `BETTER_AUTH_SECRET` (≥ 32 bytes) and `AUTH_ORIGIN` (https; http only for loopback) via `ConfigurationError`; registers the auth routes.
- `apps/api/src/testing/test-app.ts` -- real auth with a per-process random secret; existing `/__test` probes unchanged.
- `apps/api/src/adapters/db/test-harness.ts` -- creates `portfolio_admin` like the other roles.
- `apps/api/src/adapters/http/export-credential.ts`, `export.ts` -- reuse; cross-refusal tests only.
- `apps/api/migrations/0006_project_publish.sql` -- style reference. `src/adapters/db/database.ts` -- regenerate via `pnpm --filter @portfolio/api db:types`.
- `tooling/staging/neon-roles.sql`, `provision.sh`, `.github/workflows/ci.yml:629-644`, `tooling/ci-workflow-wiring.test.mjs` -- staging wiring.
- Spike `sp-a3-harness/src/app.ts:240-410` -- hook API reference only (`createAuthMiddleware`, `ctx.context.newSession`, `returned`); disposable.
- Verified at v1.7.29: `signUpEmail` refuses under `disableSignUp` even server-side (`api/routes/sign-up.ts:191-198`); `internalAdapter.createUser/linkAccount/updatePassword/deleteSessions`; `runWithTransaction` exported from `@better-auth/core/context` only; lockout on `twoFactor.failedVerificationCount/lockedUntil`; `getMigrations().compileMigrations()`; `createOTP().verify` accepts steps T-1..T+1, period 30 s; rate limiter on under `NODE_ENV=production` (the image sets it), memory storage.

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/package.json`, `pnpm-lock.yaml` -- `better-auth` and `@better-auth/core` `1.7.29` exact; integrity matches the spike evidence; re-run the advisory check.
- [x] `apps/api/migrations/0007_owner_auth.sql` -- reviewed `compileMigrations()` tables with `ON DELETE CASCADE` from `user`; unique index on `"user" ((true))`; `session_mfa` (`session_id` PK FK → `session(id)` cascade, `method` CHECK `totp|backup_code`, `verified_at` default `now()`); `totp_claim` (`user_id`, `two_factor_id`, `code_mac bytea`, `claimed_at`; PK on the first three); `portfolio_api` grants per table/column (only `SELECT, INSERT` on `session_mfa`); `portfolio_admin` grants on auth tables only.
- [x] `apps/api/src/adapters/auth/auth.ts` -- `createAuth({ db, secret, origin })` with the config above and hooks.
- [x] `apps/api/src/adapters/auth/totp-claim.ts` -- HKDF key derivation, HMAC, the one claim statement; nothing else.
- [x] `apps/api/src/adapters/auth/hooks.ts` -- before (verify-totp): claim, record the win on a per-request marker, else throw `INVALID_CODE`; after (verify-*, success, no incoming session, `newSession`): insert the stamp, for TOTP only when this request's marker shows a won claim, else throw.
- [x] `apps/api/src/adapters/http/auth-routes.ts` -- five routes, schemas, header/cookie allowlist, client-IP header, fixed-URL forwarding, projections, `set-cookie` passthrough.
- [x] `apps/api/src/adapters/auth/owner-session.ts` -- `auth.api.getSession` with the cookie header only, then stamp lookup.
- [x] `apps/api/src/cli/admin.ts` (+ script `admin`) -- `owner create` (create, set password, enrol, verify, print codes), `password set`, `totp enrol`, `backup-codes rotate`, `sessions revoke`; hidden prompts; prints the otpauth URI and codes once to the terminal; env `ADMIN_DATABASE_URL`, `BETTER_AUTH_SECRET`, `AUTH_ORIGIN`.
- [x] `tooling/staging/provision.sh` (+ SQL) -- new `auth` step (Secret Manager `staging-auth-secret` from generated bytes via stdin, accessor `api-staging`, no new version if one exists) and `admin-role` step (create `portfolio_admin` if missing, set its password only on creation, store `staging-admin-database-url` readable by the Owner only); existing roles untouched.
- [x] `.github/workflows/ci.yml` -- deploy adds `BETTER_AUTH_SECRET=staging-auth-secret:latest` and `AUTH_ORIGIN=$STAGING_URL`; wiring test updated.
- [x] Tests -- unit: config, schemas, projections, header/cookie filtering, HMAC/HKDF; integration (PG 17/18): every AC and matrix row; test-only RFC 6238 helper `src/testing/totp.ts` (node:crypto).
- [x] Docs -- AD-14 TOTP bullet (Decision 1); `README.md` (API, Roles, Staging, Secret inventory with rotation, CLI run procedure); `docs/staging-checklist.md` provisioning row.
- [x] Provisioning run -- ask the Owner to approve that step, execute `provision.sh auth` and `admin-role`, record the results, all before merge (0007's grants need the role before the staging migrate job).

**Acceptance Criteria:**
- Given an empty database, when `owner create` runs twice concurrently, then exactly one fully enrolled Owner exists and the other run exits non-zero with nothing left behind.
- Given a failure injected after the user row is written (account insert refused, enrolment aborted), when `owner create` exits, then no user row remains.
- Given the CLI enrolled TOTP, when signing in over HTTP, then password + TOTP or password + backup code yields a stamped session reaching an owner route, and nothing else does (A3-1..A3-3).
- Given every routed Better Auth endpoint enumerated at runtime from `auth.api`, when each is requested with every method, then only the five routes are reachable and no response contains the TOTP secret, an otpauth URI, a backup code or a session token (A3-20; resolves the 3.1 recovery finding).
- Given a valid session, when its raw DB token is presented in any form, then it does not authenticate (A3-4).
- Given `password set`, `totp enrol` or `backup-codes rotate`, when it completes or fails after its first write, then no session or stamp predating the command (nor the CLI's own) remains.
- Given the API without `BETTER_AUTH_SECRET` or `AUTH_ORIGIN`, when it starts, then startup fails naming the variable.

## Design Notes

**Claim statement:** `INSERT INTO totp_claim … ON CONFLICT (user_id, two_factor_id, code_mac) DO UPDATE SET claimed_at = now() WHERE totp_claim.claimed_at < now() - interval '150 seconds' RETURNING 1`; no row ⇒ `INVALID_CODE`. Autocommitted before the framework verifies.

**TTL 150 s:** a code of step T is accepted while the verifying server's step is T-1, T or T+1, i.e. during 90 s of that server's clock. The first claim happens no earlier than the first acceptance, so every later acceptance falls within 90 s of it. Both claims are timed by the one database clock, so a fixed API/DB offset cancels; what remains is request latency between the time read and the INSERT, and offsets between API instances (each judges acceptance on its own clock). 60 s of margin covers both far beyond NTP-level skew (< 1 s). It matches upstream's own expiry (window + one period).

**Key separation:** HMAC-SHA256 key = HKDF-SHA256(`BETTER_AUTH_SECRET`, info `portfolio/totp-claim/v1`), derived once at startup; never stored; independent of Better Auth's own derived keys. Rotating the auth secret only invalidates claims younger than 150 s, which then refuse, never accept.

**Why replay cannot follow a success:** the claim commits before verification; there is no release path; a failed, crashed or interrupted request leaves its claim burned (the Owner waits ≤ 30 s for the next code). Re-claiming happens only after 150 s, when the code no longer verifies. The stamp needs this request's own won claim; the CLI's in-process verify goes through the same hooks.

**CLI safety:** every command revokes the Owner's sessions first and last (stamps cascade), the last in `finally`. `owner create` writes user + credential in one `runWithTransaction`; any later failure deletes the user (cascade), so the outcome is a fully enrolled Owner or none; the unique index decides concurrent runs. `totp enrol` deletes the old factor first (1.7.29 refuses re-enable); an aborted enrolment leaves no usable factor, which fails closed (unstamped sessions only). Backup codes print only after TOTP verification. The CLI's session cookie is never printed or persisted.

**SP-A3 triage:** 1, 2, 12 N/A (no sign-in writer, no recovery or enrolment context; `get-totp-uri` 404). 3, 16 → enumeration and normalisation probes. 4, 5 accepted residuals. 6, 8 → unreachable (cookie allowlist, schema); tested. 9, 11 → CLI revocation; 12 h set here. 10 → two-challenge race test. 13 accepted: a replay while locked answers `INVALID_CODE`; new codes still count. 15 → single scope, key includes `two_factor_id`, TTL. 7, 14 → 7.4. §7.4: no raw code stored; backup codes XChaCha20-Poly1305 under the auth secret (database-only compromise reveals none, database + secret does; documented).

## Implementation Notes (2026-12-11)

Routine choices made during implementation (no Owner decision reopened):

- **Install hook.** better-auth declares every framework it integrates with as an optional peer, and pnpm resolved the workspace's `next`, `react`, `react-dom` and `vitest` for it, which put Next.js, Babel, SWC and sharp into the API's production deploy (383 MB of `node_modules`). `.pnpmfile.cjs` drops better-auth's optional peers except `pg` (35 MB); the Dockerfile and `.dockerignore` carry it, since a frozen install needs it.
- **Request and response shapes** live in `packages/contracts/src/auth.ts` (strict Zod objects), so 8.1's sign-in UI uses the same contract; Fastify's AJV would strip unknown members rather than refuse them.
- **Error mapping:** framework 400/401 → `unauthenticated`, 403 → `forbidden`, 409 → `conflict`, 429 → `rate_limited` (with `Retry-After`), anything else 500; no framework error code or message reaches a response.
- **get-session projection:** `null`, or `{ session: { expiresAt }, user: { name, email } }`.
- **Fail closed on unenrolled accounts:** a password sign-in that yields a session (no verified factor, e.g. after an aborted `totp enrol`) is answered 401 and the session deleted, so no session without a second factor leaves the API.
- **Framework logger off:** its messages can echo request values; the mount logs 5xx statuses only. Log events stay 7.4's.
- **CLI:** `totp enrol` and `backup-codes rotate` ask for the Owner's current password (the framework's `enable` and `generate-backup-codes` require it) and check it before the first write; CLI sessions are created with `internalAdapter.createSession` and a cookie signed with `better-auth/crypto`'s `makeSignature`, never stamped, printed or persisted. An enrolment accepts 3 codes. Secrets are read only from a TTY.
- **Grants narrowed by test:** `portfolio_admin` needs nothing on `verification` or `session_mfa` (cascades need no privilege on the referencing table) and no `DELETE` on `account`; `totp_claim` needs table `SELECT` for `ON CONFLICT`.
- **Not done in this session (Owner constraint):** the provisioning run and its `docs/staging-checklist.md` row; the scripts are implemented and checked locally only.

## Verification

**Commands:**
- `pnpm --filter @portfolio/api build && pnpm exec vitest run apps/api` -- unit tests pass.
- `pnpm test:integration` against the PostgreSQL 18 and 17 containers -- pass, including ≥ 5 forced-overlap pairs per race and one deterministic interleaving test of the claim SQL.
- Full CI-order gate from CLAUDE.md on the final tree, including `pnpm test:e2e` and `pnpm audit:deps`.

**Manual checks:**
- `0007_owner_auth.sql` diffed against `compileMigrations()` output; README Roles lists each new grant and the test that needs it.
- One local CLI run against the PG 18 container with a real authenticator app: create, sign in via `curl`, rotate codes.
- Staging provisioning recorded in `docs/staging-checklist.md` before merge.

## Review Triage Log

Quick lens (context-free subagent) plus the orchestrator's own diff reading (marked *own*). Iteration 0.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | *own* — CLI revocation leaves pending sign-in challenges: a challenge obtained with the old password before `password set` completes with a valid TOTP after the final revocation, giving a fresh stamped session | medium | Challenges are `verification` rows `2fa-<random>` with value = user id, 600 s (two-factor `index.mjs:329-351`); `revokeAll` deletes sessions only; `portfolio_admin` has no grant on `verification` | patch |
| 2 | *own* + lens — interrupting `owner create` (Ctrl-C at a prompt, SIGTERM, SIGHUP) skips the cleanup and leaves a password-only Owner; a rerun only says "An Owner already exists" | medium | readline in raw mode swallows Ctrl-C without a `SIGINT` listener, so `question()` never settles and no `catch`/`finally` runs; SIGTERM/SIGHUP default to termination | patch |
| 3 | lens — `enrolTotp` factor delete runs outside `runWithTransaction` | low | Only `internal-adapter.mjs` reads `getCurrentAdapter`; the kysely adapter does not, so `context.adapter.deleteMany` autocommits | patch |
| 4 | lens — otpauth URI and backup codes print to a non-TTY stdout (pipe, `tee`, redirect) and can persist in a file | low | `terminalIo().print` writes to `stdout` unchecked; only `secret()` checks stdin | patch |
| 5 | lens — AD-14 MFA-stamp bullet still names `mfa_verified_at` | low | Migration implements `session_mfa(session_id, method, verified_at)` | patch |
| 6 | lens — raw token in a request body not tested | low | A3-4 test covers cookie, bearer and query forms only | patch |
| 7 | lens — `totp enrol` failure leaves no factor, not "the prior factor state" | false | Design Notes "CLI safety" (Owner-approved) specify this; restoring a factor that is being replaced, possibly because it is compromised, would be less safe; fails closed. Surfaced to the Owner | reject |
| 8 | lens — Provisioning and Docs tasks open; merge would break staging | false | Not a defect: the Owner stopped this run before provisioning; reported as a merge prerequisite | reject |
| 9 | lens — `totp_claim` rows never purged | low | Real, but each new row needs the password and passes the rate limiter and the framework lockout; bounded by 10^6 codes per factor and cascades on re-enrolment; a purge needs a DELETE grant or RLS design. Reported as a residual | reject |
| 10 | lens — no Owner Learning Summary | false | The Owner waived it for this story | reject |

## Verification Results (2026-12-11, final tree after review patches)

- Full CI-order gate (CLAUDE.md), integration on PG 18.6: exit 0. Unit 1859, integration 563, build regression 9, e2e 276 passed; `audit:deps` passed (5 pre-existing dev-only review findings); `check:bundle` passed.
- `pnpm test:integration` on PG 17.12: 563 passed.
- Not run: real-authenticator manual check (Owner), staging provisioning (awaiting Owner approval).

## Owner Follow-ups (2026-12-11)

- **Credential-change race:** real, closed without timing assumptions (Decision 10). `credential-marker.ts`: every CLI revocation is one transaction holding an exclusive advisory lock that advances `"user"."updatedAt"` and deletes challenges and sessions; the sign-in route and the stamp writer re-read the marker after a shared-lock wait and refuse on change (401, no cookie; session deleted). Deterministic parked-request tests for sign-in, TOTP and backup-code verify, plus 5 forced-overlap old-password sign-in vs `password set` pairs.
- **Lazy claim cleanup:** `purge_expired_totp_claims` (PL/pgSQL, SECURITY DEFINER, migrator-owned, fixed `search_path`), EXECUTE to `portfolio_api` and `portfolio_admin` only; called before each claim; no role holds DELETE on `totp_claim`.
- **`.pnpmfile.cjs`:** `pnpm install --frozen-lockfile --offline` clean (lockfile records `pnpmfileChecksum`; diff additions only); API image built, 38 MB `node_modules`, no next/react/vitest/babel/sharp, refuses to start without `BETTER_AUTH_SECRET`; frontend builds and e2e green.
- **Staging provisioning (executed 2026-12-11, Owner-approved):** `provision.sh auth` created `staging-auth-secret` v1 (44-char base64, europe-west3), accessor `api-staging` and the Owner only. `provision.sh admin-role` (Neon owner password via a hidden macOS dialog piped to `read -rs`) created `portfolio_admin` and `staging-admin-database-url` v1, readable by the Owner only. Verified as `portfolio_admin`: plain role (no superuser, createdb, createrole, replication, bypassrls, memberships), no table grants, no schema USAGE, no TEMP until 0007. Existing roles untouched; staging `/api/health` 200. Recorded in `docs/staging-checklist.md` ("Owner auth configuration"), after the separate 9.15 closure commit dd38714.
- **Final verification:** full CI-order gate on PG 18.6 exit 0 (unit 1859, integration 569, build 9, e2e 276; `audit:deps` 5 pre-existing dev-only findings); PG 17.12 integration 569 passed.
- **Pending:** real authenticator-app check by the Owner with the CLI (after 0007 reaches staging).

## Closure (2026-12-11)

`done`, confirmed by the Owner on 2026-12-11. Merged as ccc5c47 (PR #50: dd38714 the 9.15 closure, 0e8e8d2 the story), pinned to the approved head. `main` run 48864766940: all 16 jobs passed; Staging migrate applied `0007_owner_auth.sql` (1 migration); Staging deploy put revision `portfolio-api-staging-00005-hr5` (100 % of traffic, `API_COMMIT_SHA` ccc5c47) on `AUTH_ORIGIN` = `STAGING_URL` and `BETTER_AUTH_SECRET` from `staging-auth-secret:latest`; Deploy site (build and deploy) and Staging smoke passed. Deployed grants match 0007 (README "Roles"). Staging Owner created with the admin CLI from the Owner's machine (secrets in process memory only); a real-authenticator sign-in through the staging origin passed (details in `docs/staging-checklist.md`, "Owner auth configuration"). Owner Decisions 1–10 and the accepted residuals (backup-code false 409 and burned code, coincidental TOTP refusal, hard-kill partial Owner recovered by `totp enrol`, failed `totp enrol` leaving no factor) stand as recorded above. Follow-ups outside 7.1: cookie attributes, CSRF negatives, throttling and logging on the real origin, and one CLI rotation on staging (7.4); the CMS sign-in UI (8.1).
