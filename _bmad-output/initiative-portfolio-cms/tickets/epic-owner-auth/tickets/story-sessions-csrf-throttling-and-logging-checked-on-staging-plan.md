---
title: 'Sessions, CSRF, throttling and logging, checked on staging'
type: 'feature'
ticket: '4'
created: '2026-12-11'
status: 'done'
baseline_revision: 'ccc5c47e58fdd4f5b66df89ea0ef09928a9e1a84'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-owner-auth/tickets/story-owner-sign-in-with-mfa-better-auth-admin-cli-endpoint-allowl-plan.md'
---

## Intent

**Problem:** 7.1 delivered sign-in, the stamp, replay guard and CLI. It left four things open for M2: CSRF beyond the framework's default check, the rate limiter's storage, structured auth logs, and the real-origin checks (cookies, CSRF, client IP, one CLI rotation, one backup-code sign-in). AD-14 also lists the 12 h expiry and sign-out replay tests, which 7.1 never wrote.

**Approach:** Mostly configuration and tests. Turn on Better Auth's rate limiter explicitly, with database storage, and set its lockout explicitly at the framework defaults. Add one application CSRF guard for every unsafe request on cookie-authenticated routes, because the framework's own check depends on cookies (below). Emit structured events from the five auth routes and the CLI through the existing logging contract. Do not rebuild anything 7.1 already ships.

## Owner Decisions (2026-12-11)

1. **CSRF scope A.** One consistent guard on every state-changing auth and application endpoint: exact Origin, `Sec-Fetch-Site: cross-site` refused, a fixed custom header. AD-14's CSRF bullet is updated to match. The guard only refuses requests. It never authenticates or authorizes, and it never replaces or skips the owner check or the framework's checks.
2. **CLI events A.** Structured JSON lines on the CLI's local stderr only. No Cloud Logging integration.
3. **Staging rotation A.** TOTP re-enrolment, then backup-code rotation, with the Owner guided through updating Authy and replacing the stored codes during the run. The trusted admin CLI stays the recovery path throughout.
4. **Rate-limit growth B (bounded lazy cleanup).** No scheduled job, worker, Cloud Scheduler or new infrastructure. If a safe cleanup turned out disproportionate, the trade-off would be reported instead. It is not: see the Facts section; the framework's own pruning satisfies this decision.

Verification clarifications (Owner):
- Rate limiting may be off in unrelated tests, as long as dedicated tests run the production rate-limit configuration.
- A test proves that an attacker without the Owner's password cannot advance or trigger the second-factor lockout.
- Every 7.1 security guarantee and the staging Owner account are preserved.

## Already delivered by 7.1 (reuse, don't duplicate)

- 12 h `expiresIn`, `disableSessionRefresh`, `cookieCache` off, signed cookies, framework origin check with `trustedOrigins = [AUTH_ORIGIN]` (`auth.ts`).
- Client IP: the mount sets `x-portfolio-client-ip` from Fastify's `request.ip`, with `TRUST_PROXY_HOPS=1` on staging (`auth-routes.ts`, `app.ts`).
- 429 → `rate_limited` with `Retry-After` from the framework's `X-Retry-After` (`relayError`).
- JSON-only bodies (`jsonBodiesOnly`; form and text bodies → 415), 4 KiB limit, strict schemas.
- CLI `sessions revoke` and revocation after every credential change, already tested (`owner-admin.integration.test.ts:397`, plus the per-command tests).
- Lockout columns `failedVerificationCount` and `lockedUntil`, and the `portfolio_api` UPDATE grant on them (0007).
- The logging contract: allowlisted `req`, `res` and `err`, plus sensitive-key redaction (`logging.ts`).

## Facts verified in better-auth 1.7.29 (installed source)

- **Origin check is conditional.** `formCsrfMiddleware` validates Origin only if the forwarded request has a cookie, Fetch Metadata, or Origin/Referer. Our mount forwards sign-in with no cookie, so a request that sends none of these headers (a script, or an older client) skips the check. Sign-out and get-session forward the session cookie, so they are checked. This is why the application guard below covers the auth POSTs too.
- **Rate limiter.** `storage: "database"` uses the `rateLimit` table (`key` unique, `count`, `lastRequest` bigint). The check and increment happen in one step, as a compare-and-set on `lastRequest`. The key is `ip|path`. IPv6 is grouped by `advanced.ipAddress.ipv6Subnet` (default 64). Default rules: 100 requests per 10 s; `/sign-in*` 3 per 10 s; the two-factor plugin's `/two-factor/*` 3 per 10 s. The limiter runs inside `auth.handler` only, so the CLI (`auth.api`, in-process) is never throttled.
- **Native lazy pruning (Decision 4).** Each time a key's window resets, `deleteExpiredRows` deletes the rows whose `lastRequest` is older than the *longest* configured window (60 s with the default rules).
  - It cannot reset an active window: any row it deletes has already expired under every rule, and the limiter would have reset it to `count = 1` on the next request anyway.
  - Concurrency stays safe: every update is a compare-and-set on `lastRequest`; a row deleted mid-request is re-read and recreated (`if (!fresh) return consume(...)`); an insert conflict re-reads and retries.
  - It is bounded: one indexed `DELETE` per window reset, running inside the request; no job.
  - Two caveats. Pruning needs `DELETE` on `"rateLimit"`, and a failure is swallowed and logged only through the framework logger, which is disabled here. So a missing grant would fail silently; a test must prove that rows are actually deleted under `portfolio_api`. And pruning runs only when a key comes back after its window. A spray of one-off addresses adds rows until any returning client triggers a prune. That is accepted as bounded.
- **Lockout needs the password.** `verify-two-factor` rejects a missing, forged or expired challenge cookie (`INVALID_TWO_FACTOR_COOKIE`) before it counts a failure, and a challenge is issued only after a correct password.
- **Lockout.** `twoFactor({ accountLockout })` defaults to on, 10 consecutive failures, 900 s, and resets on success. It counts across challenges and factors, and every attempt needs a valid password challenge first. A locked attempt answers `429 ACCOUNT_TEMPORARILY_LOCKED` **without** a retry header.

## Boundaries & Constraints

**Always:**
- Fail closed. The rate limiter is forced on by `production.ts` (a code constant, not an env switch). Only the test root turns it off by default, and opts in for the throttling tests.
- Every throttled response (rate limit or lockout) carries `Retry-After`.
- The staging Owner, factor, backup codes and secrets survive. 0008 is additive only (a new table and grants; no change to `user`, `account`, `twoFactor`, `session` or `session_mfa`). No cookie name or secret changes, no `owner create` re-run, no DB reset. Integration tests run only against the local containers.
- Logs: no password, code, cookie, token, secret, email, user id or IP (the 5.1 contract already bans IPs).

**Never:** alerts or emails; a `security_event` table; idle timeout or step-up; CAPTCHA; custom rate-limit or lockout storage; thresholds other than the framework defaults; new infrastructure (Redis, a WAF, a job or worker); the CMS sign-in UI (8.1); `__Host-` cookie renaming; reopening 7.1 decisions.

## Tasks

1. **`auth.ts` config.** `rateLimit: { enabled, storage: "database", window: 10, max: 100 }` (defaults written out); `advanced.ipAddress.ipv6Subnet: 64`; `twoFactor({ accountLockout: { enabled: true, maxFailedAttempts: 10, durationSeconds: 900 } })`. `createAuth` takes a required `rateLimit: boolean`: `production.ts` passes `true`, the test root passes `false` by default.
2. **`migrations/0008_rate_limit.sql`.** `"rateLimit"` exactly as `compileMigrations()` emits it, reviewed and diffed. `portfolio_api`: `SELECT, INSERT, UPDATE, DELETE` (`DELETE` for the framework's pruning; the set is narrowed by test, as in 7.1). Nothing for `portfolio_admin`. Confirm that the `lastRequest` index the pruning needs is in the compiled output, or add one. Regenerate `database.ts`.
3. **Lockout retry time.** In `relayError`, when a `verify-*` route gets a 429 with no `X-Retry-After`, set `Retry-After = ceil(max("lockedUntil") − now)` from `"twoFactor"` (single Owner; existing SELECT grant). If that read fails, send 429 without the header and log a 5xx-style error; the request is still refused.
4. **CSRF guard (`adapters/http/csrf.ts`, installed with the route policies).** For `POST`, `PUT`, `PATCH` and `DELETE` on `public` auth routes and on `owner` routes, before the owner check and before any DB work:
   - `Origin` must equal `AUTH_ORIGIN` exactly (missing or `null` → refused);
   - `Sec-Fetch-Site: cross-site` → refused;
   - a fixed custom header (Decision 1) must be present.

   Refusals answer `403 forbidden`. GET, HEAD and the export route (bearer, no cookie) are exempt. AD-14's "JSON bodies" rule is already met by `jsonBodiesOnly`; the guard enforces the custom header and Origin even on bodyless POSTs (sign-out, discard, publish). The header name becomes a contracts constant for 8.1. The framework's check stays on as a second layer. The guard is a refusal filter only: passing it grants nothing, and every route still applies its own policy (Decision 1). A route test asserts that no GET route changes state (an inventory of registered routes).
5. **Structured events (`adapters/http/auth-events.ts`).** One named JSON log line per outcome via `request.log.info`, with fields `event` (`auth.sign_in.password`, `auth.sign_in.second_factor`, `auth.sign_out`), `outcome` (`success` / `refused` / `throttled` / `locked`), `method` (`totp` / `backup_code`) and `reqId`. A backup-code success is its own event (`auth.backup_code.used`). CLI actions: one JSON line on stderr per command (`cli.<command>`, `outcome`), with no value (Decision 2).
6. **Tests (unit first; integration on PG 17/18).**
   - Unit: config values; CSRF matrix (each negative, legitimate pass, exempt methods and routes); event shapes; Retry-After computation.
   - Integration:
     - `expiresAt − createdAt = 12 h`. With `Date` faked to +11 h 59 m, get-session does not move `expiresAt`; at +12 h + 1 s the session gives get-session `null` and an owner route 401.
     - Sign-out, then a replay of the captured cookie → `null` / 401.
     - The CSRF negatives through `buildApp` on an owner POST and on sign-in, plus one legitimate request that succeeds.
     - With the limiter on: one per-IP limit (the 4th sign-in from one `remoteAddress` → 429 with `Retry-After`, while another address passes; a spoofed `X-Forwarded-For` does not change the bucket under `trustProxyHops: 1`; two IPv6 addresses in one /64 share a bucket).
     - One lockout test: 10 failures across challenges from rotating addresses → 429 with `Retry-After` ≤ 900; a correct code is refused while locked.
    - No lockout without the password: wrong-password sign-ins, plus verify requests with a missing, forged or expired challenge cookie, leave `failedVerificationCount` at 0 and `lockedUntil` null, and the correct password + TOTP still signs in.
    - Pruning under `portfolio_api`: an expired row (backdated `lastRequest`, older than the longest window) is deleted when another key's window resets; a row inside the window keeps its count; a concurrent prune and consume of one key still allows at most `max` requests (forced-overlap pairs).
    - The throttling tests build the app with the same `createAuth` rate-limit configuration that `production.ts` uses: one shared constant, not a test copy.
     - Logs: drive every outcome, capture the stream, and assert that no submitted password, code, cookie value, email or secret appears.
   - The existing CLI revocation tests stand; no new ones.
7. **Docs.** AD-14:
   - CSRF bullet: the guard applies to every state-changing auth and application endpoint, as a refusal filter that never authenticates (Decision 1).
   - Throttling bullet: the framework prunes `rateLimit` rows lazily (Decision 4).

   README: auth section (limiter, lockout, CSRF header) and Roles (0008 grant); the staging sign-in procedure gains the header. `docs/staging-checklist.md`: fill the "Auth on the real origin" row and the rate-limit half of "Proxy trust and client IP".
8. **Staging verification (after merge and the post-merge deploy; the Owner runs the steps that need their credentials).** Order:
   1. **Cookie attributes** from the real sign-in `Set-Cookie` headers, values redacted at capture: `__Secure-` prefix, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`, `Max-Age` 43200 on the session cookie.
   2. **CSRF negatives** through the real origin with no session: foreign Origin, missing Origin, `Sec-Fetch-Site: cross-site`, missing custom header, each on sign-in and on `POST /api/projects` → 403. A legitimate sign-in succeeds.
   3. **Client IP:** 4 sign-ins with a **non-existent email** within 10 s, each with a different spoofed `X-Forwarded-For` → the 4th answers 429 with `Retry-After`. The Owner reads the `rateLimit` key in the Neon console and confirms it holds their public address (or its /64), not `no-trusted-ip`. The Owner's account and lockout counter are never touched.
   4. **Backup-code sign-in** with an existing code from the `owner create` set (it is consumed). If that set is unavailable, run this step after 5 with a new code.
   5. **TOTP re-enrolment, guided** (Decision 3). Before starting, confirm the current password works.
      1. Keep the existing Authy entry until the new one has been verified.
      2. Run `totp enrol` from the Owner's machine; it revokes every session and prints the otpauth URI once, to the terminal.
      3. Add a **new** Authy entry from that URI (manual key entry); the CLI verifies a code from it.
      4. Sign in through the real origin with the new code, and confirm that a code from the old entry is refused.
      5. Only then delete the old Authy entry.
   6. **Backup-code rotation, guided.** `totp enrol` already issued a set; `backup-codes rotate` replaces it.
      1. Store the new set offline, by the Owner's chosen method, never in Git, chat or a synced plain file.
      2. Destroy the earlier sets.
      3. Confirm that one old code is refused. Spend no new code; the step 4 sign-in already proved the backup-code path.

   **Recovery throughout:** if enrolment aborts, sign-in fails closed and `totp enrol` is re-run with the password. If the password is lost, `password set` works from the trusted CLI. The admin database URL and the auth secret stay in Secret Manager, read into process memory only. Any lockout clears within 15 min. Record the outcomes in `docs/staging-checklist.md` with no value, code or cookie.

## Acceptance Criteria

- Given a fresh session, when 12 h pass, it no longer authenticates; before that, no request extends it.
- Given sign-out, when the old cookie is replayed, then get-session is `null` and owner routes answer 401.
- Given each CSRF negative (foreign, missing or `null` Origin; `Sec-Fetch-Site: cross-site`; missing custom header) on an auth POST or an owner mutation, it answers 403 with no state change and no DB access; the legitimate request succeeds.
- Given the limiter on, the per-IP limit and the lockout each answer 429 with `Retry-After`. A spoofed forwarding header does not escape the limit. The lockout always expires.
- Given no correct password, when second-factor verification is attempted any number of times, then the Owner's lockout state is unchanged.
- Given expired `rateLimit` rows, when a window resets, then they are deleted and no active window loses its count.
- Given every auth outcome, one structured event is logged per outcome, and no secret, code, cookie, email or IP appears in any line.
- Staging: all six checks recorded in `docs/staging-checklist.md`; the Owner can still sign in afterwards.

## Risks

| Risk | Mitigation |
|---|---|
| Losing the staging Owner's access during the rotation | The rotation is the last step, after a successful backup-code sign-in. Break-glass is the same CLI (`totp enrol`, with the password). Any lockout ends within 15 min. |
| 0008 or the deploy disturbs auth data | Additive migration, expand-only (AD-3); no cookie or secret change, so live sessions survive the deploy. |
| The limiter keys every request to one shared bucket (IP missing) | The `no-trusted-ip` key is checked on staging; the integration test covers the spoofed header. |
| The limiter breaks existing tests (127.0.0.1 shared) | Off by default in the test root; on only in the throttling tests, with distinct `remoteAddress` values. |
| Pruning fails silently (missing grant; the framework logger is off) | `DELETE` grant in 0008; the integration test asserts that rows are deleted under `portfolio_api`. |
| Pruning waits for a returning key | Accepted: one-off addresses add small rows until any repeat client prunes them; no job (Decision 4). |
| The Owner loses the authenticator during rotation | The old Authy entry is kept until the new one is verified; CLI recovery is available. |
| A stricter CSRF guard breaks the 7.1 staging sign-in procedure | The procedure is updated in the same PR; 8.1 uses the contracts constant. |
| Faked `Date` interacts with the PG client and timers | Fake `Date` only (`toFake: ['Date']`); assert on DB `expiresAt` too. |

## Verification

- While iterating: the API unit tests and the integration files touched, on PG 18.
- Final tree: the full CI-order gate from CLAUDE.md, with integration on PG 18 and PG 17; e2e because `contracts` changes (the header constant).
- Before merge: `0008` diffed against `compileMigrations()`; the grants proved by tests.
- After merge: staging steps 1–6 recorded in `docs/staging-checklist.md`; `main` CI green.

**Estimate:** 1–1.5 days implementation and tests, plus about 1 h of staging checks with the Owner (range assumes no framework surprise in the database storage or the lockout path). Commit layout per CLAUDE.md: the three 7.1 closure files go first, as their own commit, on `story/7-4-sessions-csrf-throttling-logging`.

## Implementation Notes (2026-12-13)

Routine choices made during implementation (no Owner decision reopened):

- **CSRF header** `x-portfolio-csrf: 1` (`CSRF_HEADER` in `packages/contracts`): the exact value is required, not only presence; a repeated header or `Origin` (joined by Node) is refused.
- **Guard scope and placement** (`csrf.ts`, called from the route guard in `policies.ts`): every method but `GET` and `HEAD` (a superset of POST, PUT, PATCH, DELETE) on `owner` routes and on `public` routes under `/api/auth/`. It runs after the 404 check and before any policy, so it precedes the owner check, body parsing and every query. `buildApp` and `installRoutePolicies` take a required `csrfOrigin` (AUTH_ORIGIN). Since the guard refuses foreign origins first, Better Auth's own origin check is no longer observable over HTTP for them; it stays configured as the second layer.
- **Lockout `Retry-After`** uses the API's clock, because the framework judges `lockedUntil` against `Date.now()`; clamped to 1..900 s. Unit-tested as `lockoutRetrySeconds`.
- **0008**: the compiled `rateLimit` table plus an index on `"lastRequest"` (the compiled output has none). `portfolio_api` gets table `SELECT, INSERT, DELETE` and column `UPDATE ("count", "lastRequest")`.
- **Events** come from route-level `onResponse` hooks, so every response of the three routes yields exactly one line: CSRF 403s, 415 and 422 are `refused`, and so is a 500 (which keeps its existing error line). A backup-code success logs `auth.sign_in.second_factor success backup_code` and then `auth.backup_code.used`.
- **CLI events**: `outcome` is `success`, `failure` or `interrupted`; a terminal refusal and a configuration failure also log `failure`; an unparsable command logs nothing (no command to name).
- **Wiring**: the admin CLI and the test fixture pass `AUTH_RATE_LIMIT` too (in-process calls are never throttled). `buildTestApp` takes `rateLimit` (default `false`) and `trustProxyHops`, and exports `TEST_CSRF_HEADERS`.
- **Existing tests**: tests that meant to reach a policy with a mutation (the production-wiring 401 tests, route enumeration, policy unit tests, the 7.1 sign-out and form-body tests) now send the CSRF headers; the route enumeration also asserts the 403 without them and keeps the reviewed GET inventory.
- **Test replaced**: a planned integration test of a failed lockout read (by revoking a column grant) made the framework itself fail first (500), so that path is covered by a unit test with a stand-in framework and an unreachable database.
- **Docs**: the README had no curl sign-in procedure; "Staging > Admin CLI" now has one, with `Origin` and the CSRF header. The checklist rows hold the 7.4 pass criteria; their records stay pending until the post-merge staging run.

## Verification Results (2026-12-13, local, final tree after review patches)

- Full CI-order gate (CLAUDE.md), integration on PG 18: exit 0. Unit 1938, integration 591, e2e 276 passed; `audit:deps` passed (the 5 existing dev-only review findings); `check:bundle` passed.
- `pnpm test:integration` on PG 17: 591 passed.
- `0008` diffed against `compileMigrations()`: on an empty database the compiled `rateLimit` DDL equals 0008's table; on a database migrated through 0008 (PG 17), `getMigrations` reports nothing to create or add (implementer's run; 0008 unchanged since).
- `database.ts` regenerated with `db:types` (adds `RateLimit`).
- Quick review: 6 findings; 4 patched (see the triage log), 2 rejected, none deferred.
- Not run: staging steps 1–6 (after merge, with the Owner).

## Review Triage Log (2026-12-13, quick)

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | `docs/staging-checklist.md` holds 7.1 closure and 7.4 rows, re-padded by Prettier; a path split cannot separate them | low | rejected (no code fix) | Real. The pre-build closure diff is saved and is applied to the index for the first commit, so the split happens at commit time. |
| 2 | `csrf.ts`: repeated `Sec-Fetch-Site` arrives joined (`"same-origin, cross-site"`) and passes the cross-site check | low | patch | Node joins repeated headers outside its special list with `", "`; `[site].flat()` never splits. Browsers cannot forge Fetch Metadata and the Origin and custom-header checks still apply, but the code does not do what its comment says. Fix: split on `,`. |
| 3 | `auth-routes.integration.test.ts` "a foreign Origin is refused on the verifications" now exercises the new guard, not the framework's origin check | low | patch | Confirmed: `sameOrigin()` now carries the CSRF header, so the guard answers 403 in `onRequest`. The framework's check (a 7.1 guarantee and the documented second layer) has no runtime evidence left. Fix: rename the test, and add one direct `auth.handler` call with a foreign Origin. |
| 4 | `route-policies.test.ts` `PRODUCTION_READS` comment omits get-session's rate-limit bookkeeping writes | low | patch | Confirmed: with the limiter on, every HTTP get-session writes `rateLimit`. A comment correction only. |
| 5 | `auth-sessions.integration.test.ts`: at +12 h + 1 s, get-session deletes the expired row before the owner route is called, so the owner-route 401 does not prove that the owner check enforces expiry | medium | patch | Confirmed at lines 160–164. Fix: call the owner route first at +12 h + 1 s, and assert that the row still exists before that call. |
| 6 | `auth-routes.ts`: a throttled sign-in still reads the credential marker before the limiter (inside `auth.handler`) refuses it | low | rejected | Real but by design: 7.1's mount reads the marker first, and the plan places the limiter in the framework. It costs one indexed read per request, with no user harm; moving it would add complexity. |

## Merge and staging verification (2026-12-13)

Merged as a21271d (PR #51: 93e7f01 the 7.1 closure, a8156ee the story, 9609e98 the 8.1 CSRF handoff note), pinned to the approved head. All 16 jobs of `main` run 49141081548 passed:
- Staging migrate applied `0008_rate_limit.sql` (1 migration).
- Staging deploy put revision `portfolio-api-staging-00006-l48` on 100 % of traffic (`API_COMMIT_SHA` a21271d, `TRUST_PROXY_HOPS=1`).
- Deploy site and Staging smoke passed.

The merged branch is deleted locally and on the remote.

Staging checks 1–6 all passed on the real origin. The evidence is in `docs/staging-checklist.md` ("Auth on the real origin" and "Proxy trust and client IP"):
1. Cookie attributes as specified.
2. The CSRF negatives returned 403 on sign-in and on `POST /api/projects`.
3. The 4th spoofed sign-in returned 429 with `Retry-After`, and the bucket holds the Owner's public address (checked by hash in the Neon SQL Editor).
4. A backup-code sign-in succeeded.
5. TOTP re-enrolment: the new entry signs in, a code from the old entry is refused, and the old entry is deleted.
6. Backup-code rotation: a code from the replaced set is refused, the new set is stored offline, and the final sign-in succeeded.

## Closure (2026-12-13)

`done`, confirmed by the Owner on 2026-12-13. Merged as a21271d (PR #51), pinned to the approved head 9609e98. All 16 jobs of `main` run 49141081548 passed, and staging checks 1–6 passed on the real origin (above). Every acceptance criterion is met.

Owner Decisions 1–4 stand as recorded above:
1. one CSRF guard on every state-changing auth and application endpoint;
2. CLI events on local stderr only;
3. TOTP re-enrolment, then backup-code rotation, both done on staging;
4. the framework's native lazy `rateLimit` pruning, with no job.

So do the accepted residuals:
- pruning waits for a key that comes back after its window;
- a throttled sign-in still reads the credential marker before the limiter refuses it;
- Better Auth's own origin check is reachable only by a direct call, as a second layer behind the guard;
- the 7.1 residuals, unchanged.

Handoff to 8.1, recorded on its ticket entry: the CMS client imports `CSRF_HEADER` from `@portfolio/contracts` and sends it, with the exact `Origin`, on every state-changing request. With 7.1 and 7.4 done, the Owner Authentication epic and milestone M2 are complete.
