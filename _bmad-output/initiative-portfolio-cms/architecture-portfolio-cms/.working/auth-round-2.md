---
title: "Auth Round 2 — Better Auth (B) versus composed primitives (C)"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
builds_on: auth-round-1.md (AU-2..AU-11 approved as principles; AU-1 open)
---

# Auth Round 2 — Better Auth (B) versus composed primitives (C)

## How to read this

Every Better Auth statement carries a **source tag**:

- **[Doc]** stated in the official documentation (better-auth.com), read 2026-11-06.
- **[Src]** read in the official repository source (`packages/better-auth/src/db/internal-adapter.ts`, `main` branch, 2026-11-06).
- **[Adv]** a public security advisory (third-party trackers; to confirm against the repository's security page).
- **[Unverified]** not documented; must be verified in spike SP-A3 before relying on it.

Each requirement is classified by **how** B meets it:

| Code | Meaning |
|---|---|
| **N** | Native: works as documented with defaults |
| **Cfg** | Configuration: a documented option |
| **Ext** | Supported extension point: documented hooks, additional fields, or our own Fastify layer around the framework. Small, testable code |
| **Cust** | Custom security-sensitive code we would own |

Version checked: `better-auth` 1.7.18 on npm (published 2026-11-05).

## 1. Requirement-by-requirement evaluation of Better Auth

| Requirement | What Better Auth provides | How | Gap and how we close it |
|---|---|---|---|
| **FR-19** Owner-only; no information disclosure | Protects its own `/api/auth/*` endpoints. Our content routes are outside it | **Ext** | Our AU-5 policy hook calls `auth.api.getSession()` and returns 401 before any lookup. Needed in B *and* C |
| **FR-20** Password alone never yields a full session | With 2FA enabled, password sign-in returns `twoFactorRedirect`; "there is no authenticated session until the user verifies the second factor" [Doc] | **N** | **Three exceptions:** (a) a user who has not enrolled yet gets a full session from password alone; (b) **trusted devices** skip 2FA for 30 days [Doc], with no documented server-side switch to disable them; (c) advisory GHSA-xg6x-h9c9-2m83: "sessions may be considered valid before two-factor authentication is fully completed" under certain configurations, fixed in 1.4.9 [Adv]. **Close with an "MFA stamp"** (Ext): an `additionalFields` flag on the session, set only by an after-hook on the second-factor verify endpoints. Our policy hook rejects any session without the stamp. That one check covers (a), (b) and the (c) class of bug |
| **FR-20** Generic failure messages | Generic password error | **N** (UI) | **Inherent to every two-step flow:** reaching the code step reveals that the password was right. The UI shows one generic message; the API-level signal remains. Accepted, because UX allows one or two steps; documented as a known property |
| **FR-21** Throttling | Per-IP fixed-window limits on all routes; `/sign-in/email` and `/two-factor/*` at 3 requests per 10 s by default; `customRules`; `storage: "database"`; `trustedProxies` and `ipAddressHeaders`; IPv6 limited per /64 [Doc]. Per-account 2FA lockout, "enabled by default", returning 429 `ACCOUNT_TEMPORARILY_LOCKED` [Doc]; **thresholds and configurability not documented** [Unverified] | **N + Cfg** | No progressive per-account delay for the password step. **Proposal:** don't build it. Password-only success yields nothing (FR-20), so the account-level control belongs on the second factor, where the framework already counts failures. Tune the lockout duration short to limit DoS against the only account (SP-A3 confirms it is configurable). AU-7's IP numbers become `customRules` |
| **FR-21** Client IP not spoofable | Default reads `X-Forwarded-For`, which "clients can set themselves" [Doc] | **Cfg** | **Must configure** `trustedProxies`/`ipAddressHeaders` to the exact proxy chain of the T1 topology. Verified in SP-A1 |
| **FR-21** Security event log | Before/after hooks can read path, body and headers and can see the new session [Doc]; `databaseHooks` on user, session and account | **Ext** | Our hooks write `security_event`. Logging code never decides access. Whether hooks see failed attempts (`ctx.context.returned` as an error) and whether they fire for server-side `auth.api` calls are [Unverified] → SP-A3 |
| **FR-22** Server-side revocation on sign-out | Sessions in the database; `revokeSession(s)` [Doc] | **N + Cfg** | **Must disable `cookieCache`:** with it on, "revoked sessions may remain active … until the cookie cache expires" [Doc] |
| **FR-22** Idle expiry | `expiresIn` + `updateAge` give a *sliding* expiry [Doc] | **Cfg** | `expiresIn` = 30 min, `updateAge` ≈ 1 min → 30-minute inactivity timeout. [Stay signed in] = a session read after `updateAge` |
| **FR-22** Absolute expiry | **None**: expiry is sliding only [Doc]; no absolute cap in the internal adapter [Src] | **Ext** | Our policy hook rejects and revokes a session whose `createdAt` + 24 h has passed. Small, testable |
| **FR-22 / AU-3** Fixation protection | A session is created per successful sign-in [Src]; no pre-authentication session exists to fixate | **N** | Confirm rotation after re-authentication in SP-A3 |
| **AU-3** Token at rest | **Stored in plaintext** in the `session` table and looked up by raw value [Src] | — | **Divergence from AU-1-C's hashed tokens.** Mitigations: database access is restricted to the API; 30-minute idle limit. *Probably* the cookie is HMAC-signed with the auth secret, in which case a database leak alone could not forge a cookie [Unverified] → SP-A3. Residual risk: a database read compromise exposes live sessions for up to 30 minutes. **Your call whether to accept it** |
| **AU-3** `__Host-` host-only cookie | Cookie names and attributes customizable; `SameSite=Lax`, `HttpOnly`, `Secure` on HTTPS by default [Doc] | **Cfg** | Whether a `__Host-` name works is [Unverified] → SP-A3. Fallback: host-only without the prefix (no `Domain`) still meets the requirement |
| **FR-23** No email-only recovery | Password reset works only if `sendResetPassword` is provided [Doc] | **Cfg** (by omission) | Don't configure it. **Lost password** therefore has no in-app path → break-glass CLI only (see AU-10 below) |
| **FR-23** Recovery codes | Backup codes: single-use ("removed from the database"), regenerable with the password; viewing is server-side only [Doc]. **Storage format (hashed vs encrypted vs plain) not stated** [Unverified] | **N** | Lost authenticator: password + backup code → stamped session → re-enrol TOTP. SP-A3 confirms storage. If stored plain → reassess |
| **AU-4** Verified TOTP enrolment | Enabling needs the password; stays off until a code is verified; `skipVerificationOnEnable` defaults to `false` [Doc] | **N** | Keep the default |
| **AU-4** TOTP secret storage | "Encrypted with the auth secret"; versioned secret rotation via `secrets` [Doc] | **N + Cfg** | Secret in the secret store (NFR-SEC-3) |
| **AU-4** TOTP replay protection | **Not documented** [Doc]; ±1 period accepted | **Ext** | Single owner simplifies this: a before-hook on TOTP verification rejects any code accepted in the last 90 seconds (an after-hook stores a hash of the accepted code). Small; SP-A3 checks the hooks see the code. Fallback: upstream request; or accept residual risk with an explicit decision (AU-4 currently requires protection) |
| **AU-4** Unwanted 2FA methods | `otp` (email/phone) needs a `sendOTP` function [Doc] | **Cfg** (by omission) | Assumed disabled when not configured [Unverified] → SP-A3. Policy hook accepts stamps only from TOTP and backup-code verification |
| **AU-5** Deny-by-default | Not the framework's job | **Ext** | Ours, as in C |
| **AU-6** CSRF on auth routes | Origin validated against `trustedOrigins`; state changes prefer non-simple requests (JSON or custom header); Fetch Metadata for first-login sign-in; `SameSite=Lax` [Doc] | **N + Cfg** | `trustedOrigins` = the CMS origin only |
| **AU-6** CSRF on our content routes | Not covered | **Ext** | **One coherent model**, mirroring the framework's: reject unsafe requests whose `Origin` isn't the CMS origin or whose `Sec-Fetch-Site` is `cross-site`; require JSON bodies plus a fixed custom header (OWASP's "custom request headers" defence for API-driven apps, combined with origin verification); `SameSite=Lax`; no state change on `GET`. **No separate token store**, so nothing duplicates the framework |
| **AU-8** Sensitive-operation re-auth | `freshAge` (session age since `createdAt`, default 1 day; "some endpoints" require it) [Doc]; not in the options reference | **Cfg + Ext** | `freshAge` = 10 min; our policy hook also requires freshness on our own sensitive routes ("sign out everywhere"). Which framework endpoints honour it → SP-A3 |
| **FR-27 / AU-9** In-place re-authentication | Client-side flow: sign-in, then `twoFactorRedirect`, then verify, all over `fetch` | **N** (+ our UI) | Dialog over the editor; retry Save with the original `If-Match` |
| **Fastify** | Official integration guide: a catch-all `/api/auth/*` route converting requests to Fetch `Request`s; `auth.api.getSession` for other routes [Doc] | **N** | Single origin (T1) → no CORS plugin needed, unlike the guide's cross-origin example |
| **Kysely / PostgreSQL / AD-1** | Kysely is the built-in database layer; `generate` outputs an SQL file; "if you prefer adding tables manually, you can do that as well"; table and field renaming; ID strategy configurable [Doc] | **N + Cfg** | We commit the generated SQL as reviewed, hand-owned migrations (compatible with S3's SQL-first rule; flagged). Tables live in our database, behind the API (AD-1 ✓). Every framework upgrade gets a schema diff review |
| **Disable public sign-up** | `emailAndPassword.disableSignUp` [Doc] | **Cfg** | Plus no social providers, magic links or email OTP configured |
| **Bootstrap** | Not a documented flow | **Cust** (offline) | A CLI script run in a trusted environment creates the Owner through the framework's server API or internal context (whether `disableSignUp` blocks the server-side call is [Unverified] → SP-A3). Until TOTP is verified, the session has no MFA stamp, so it can reach **only** the enrolment endpoints. Bootstrap cannot bypass MFA |
| **Break-glass** | — | **Cust** (offline) | CLI resets password or factors with infrastructure access (database credentials behind the hosting account's MFA); writes a `security_event`; drilled before MVP completion |
| **Rotation** | TOTP re-enrolment; backup-code regeneration; `changePassword` with `revokeOtherSessions` [Doc]; versioned auth-secret rotation [Doc] | **N + Cfg** | — |
| **Password hashing** | Default scrypt; custom `password.hash`/`verify` supported [Doc] | **Cfg** | Plug in Argon2id (OWASP's preferred) via the maintained library. SP-A2 measures cost |

## 2. Maintenance and security risk of B

- **Release cadence:** fast; 1.7.18 on 2026-11-05.
- **Public advisories, 2025–2026 [Adv]:**
  - a 2FA session-validity bug (fixed 1.4.9);
  - an IPv6 rate-limiter bypass;
  - open redirects (2025);
  - HIGH-severity issues in plugins we would **not** use (API keys, device authorization, OAuth provider).
- **Reading:** this is an actively used, actively patched framework with a visible disclosure process. It is also a reminder that a framework is code we depend on, not a guarantee.
- **Mitigations:**
  1. Minimal plugin set: email/password + two-factor only.
  2. Pinned versions, dependency-update automation and advisory alerts (NFR-SEC-4).
  3. Our defence-in-depth checks (MFA stamp, absolute expiry), which don't depend on the framework being bug-free.
  4. A security regression test suite that runs on every upgrade.

## 3. What C would require instead

C needs everything in B's **Ext** and **Cust** rows (policy hook, CSRF hook, bootstrap, break-glass, logging), **plus** our own:
- the pending-second-factor state machine;
- TOTP enrolment and verification flows;
- backup-code generation, verification and regeneration;
- session issuance, refresh, rotation and revocation;
- cookie handling;
- rate limiting and lockout;
- CSRF on the auth endpoints;
- change-password and factor-rotation flows.

Those are exactly the flows where B is **N** or **Cfg**. C's single real advantage in this comparison is hashed session tokens at rest, plus complete control.

## 4. Verdict

**No hard blockers found.** Every requirement is met natively, by configuration, or through a small, documented extension point. The custom security-relevant code that remains is:

1. our authorization policy hook (needed under any option);
2. the MFA stamp and absolute-expiry checks inside it;
3. the TOTP replay guard;
4. the CSRF hook for our own routes;
5. offline bootstrap and break-glass CLIs;
6. logging hooks, which never make access decisions.

This set is much smaller than C's and sits *around* the framework rather than replacing its protocols.

**Recommendation: B (Better Auth), conditional on spike SP-A3.**

**SP-A3 — Better Auth verification** (small and deliberately scoped; runs with SP-A1/SP-A2). Exit criterion: each item ✓, or the decision is reopened.

1. MFA stamp: an after-hook on the second-factor verify endpoints can set a session field, and sessions from password-only paths (non-enrolled user, trusted device) lack it.
2. 2FA lockout thresholds and duration are configurable.
3. Backup-code storage format.
4. Hooks observe failures, and their behaviour on server-side `auth.api` calls.
5. TOTP replay guard feasible via hooks.
6. A `__Host-` cookie name works.
7. Whether the cookie is signed (matters for the plaintext-token risk).
8. `otp` method absent when not configured.
9. Rotation of the session after re-authentication.
10. `freshAge` coverage.
11. Bootstrap works with `disableSignUp`.

**Reassess triggers:**

| Finding | Action |
|---|---|
| Item 1 fails | **Blocker**: FR-20 can't be defended in depth → reassess |
| Item 3 = plaintext codes | Reassess |
| Item 5 infeasible | Explicit risk decision on TOTP replay |
| Item 7 unsigned and you decline the plaintext-token risk | Reassess |
| A reassessment is needed | First consider another maintained framework, then a *narrow* C limited to the failing piece. Never an automatic full custom system |

## 5. Decisions now dependent on AU-1 = B (proposed)

- **AU-3:** use Better Auth's database sessions; `cookieCache` off; `expiresIn` 30 min sliding, `updateAge` ≈ 1 min; absolute 24 h and MFA stamp enforced in our policy hook; host-only cookie (`__Host-` if SP-A3 allows).
- **AU-6:** framework CSRF for `/api/auth/*`; our origin + Fetch Metadata + JSON + custom-header hook for everything else; `SameSite=Lax`; no token store.
- **AU-7:**
  - IP limits via `customRules` with `storage: "database"` and exact `trustedProxies`;
  - per-account control on the second factor via the built-in lockout, tuned short;
  - no custom password-step account counter;
  - provisional numbers: sign-in 10 per IP per 15 min; 2FA lockout after 5 failures, for a short configurable duration; recovery 5 per hour.
- **AU-10:**
  - **Lost authenticator:** password + backup code → stamped session → re-enrol TOTP → regenerate codes → revoke other sessions.
  - **Lost password:** break-glass only (no email reset by design).
  - **Lost both:** break-glass.
  - **Custody rule:** recovery codes stored **offline and apart from** the password manager and the phone, so one lost or compromised device never holds every factor.
- **AU-11:** `security_event` written by hooks; 90-day configurable retention, cleaned up lazily (on API start and sign-in), with no always-on job.
  - **Proposed fields:** event type, outcome, timestamp, client IP, user-agent family.
  - **Not kept:** full user-agent strings, request bodies, anything secret.

## 6. Accessibility note for AU-8 (your qualification)

- The 30-minute **inactivity** limit is justified under WCAG 2.2.1's *extend* option: a warning at least 20 seconds before (we give at least 2 minutes) with a simple action to extend, repeatable at least ten times. [Stay signed in] is that action.
- The 24-hour **absolute** limit is a separate matter. We don't use the 20-hour exception to justify the idle limit.
- At either expiry, FR-27's in-place re-authentication keeps content.
- **No conformance claim.** UX and the ASVS review confirm.

---

## 7. Round 2b — Owner qualifications, source findings, mechanism proposals and the SP-A3 gate

**Recorded (memlog):**
- AU-1 = B, conditionally approved.
- The MFA stamp is a mandatory boundary; failure is a blocker.
- Plaintext-token risk: **not** accepted.
- TOTP replay requirement.
- Restricted recovery context.
- Activity semantics.
- CSRF, throttling and logging must be verified, not assumed.

### 7.1 What the source shows (read 2026-11-06, `main`; source-read, not yet test-verified)

| Topic | Finding | Consequence |
|---|---|---|
| Session cookie | Set with `setSignedCookie(…, ctx.context.secret)`; read **only** via `getSignedCookie`; an invalid signature → no session. No raw or Bearer path in the session routes (the bearer plugin is not used) | A raw database token *without* the secret should not authenticate. SP-A3 must prove it with a test against every endpoint that accepts a token |
| Cookie cache | Separate `session_data` cookie (HMAC-signed, not encrypted, by default); its refresh branch ignores `disableSessionRefresh` | Irrelevant once `cookieCache` is off. SP-A3 checks it is really off |
| TOTP | **No replay tracking**; per-challenge attempt budget only; 30 s / 6 digits | An extension is required (AM-3) |
| TOTP enrolment | A fresh enrolment sets `twoFactorEnabled`, **creates a new session and deletes the old one** | The new session must not inherit Owner rights (AM-1) |
| Backup codes | `storeBackupCodes` is effectively `plain` unless set; `encrypted` or a custom `{encrypt, decrypt}` are available (the interface is reversible, so no hashing option); consumption is an optimistic compare-and-swap; `verify-backup-code` accepts `disableSession` | Set `encrypted` (AM-4). SP-A3 tests concurrent consumption |
| Sign-in vs enrolment | The TOTP sign-in path is the one *without* an existing session | Lets a hook tell sign-in verification from enrolment verification (to verify) |

### 7.2 Mechanism proposals (need your approval; all are validated by SP-A3)

**AM-1. A security-context record we own, plus a gate in front of the framework.** This implements the MFA stamp, enrolment and the restricted recovery context.

`session_security_context` is **our** table, created by our own migration and keyed by the framework session's ID (`ON DELETE CASCADE`). It is deliberately **not** a framework `additionalField`, so no framework endpoint can write it.
- `context`: `enrolment` | `recovery` | `owner`;
- `mfa_method`: `totp` | `backup_code` | NULL;
- `mfa_verified_at`;
- `last_activity_at` (AM-2).

**How each context is created** (only by our server-side after-hooks, from the new session's ID):

| Event | New session's context |
|---|---|
| TOTP verified on the **sign-in path** (no prior session) | `owner` |
| Backup code verified on the sign-in path | `recovery` |
| Any other session creation: password-only (unenrolled), trusted device, enrolment's replacement session | `enrolment`, or no row → denied everywhere except the enrolment allowlist |

**The gate.** Fastify checks *every* request, including `/api/auth/*` before it reaches the framework, against a per-context allowlist:

| Context | Allowed |
|---|---|
| No session | Sign-in, second-factor verification, session read |
| `enrolment` | TOTP setup and verification, sign-out |
| `recovery` | TOTP re-enrolment and verification, backup-code regeneration, revoke other sessions, sign-out. **No content routes** |
| `owner` | Everything configured, subject to route policies |

Sign-up, password reset, email OTP and every unused framework route are blocked at the gate regardless of context.

**Upgrade rule (the minimal state machine):** a context never upgrades in place. To leave `enrolment` or `recovery`, the Owner completes the steps; the gate then revokes **all** sessions, and the Owner signs in normally with the new TOTP, which is the only way to get `owner`.
- This is a classification of *how a session was born*, enforced by an allowlist.
- It is not a second authentication protocol. Credentials and factors are still verified only by the framework.

**Invalidation:** any change to password, TOTP or backup codes revokes all other sessions (framework revoke APIs); their context rows cascade away.

**Limitation stated plainly:** Better Auth has no documented "restricted session" concept. The restricted recovery context therefore needs AM-1's gate, which is our code. It is small and testable, and it doesn't touch verification.

**AM-2. Absolute and idle expiry with an explicit definition of activity.**
- **Absolute (native):** `expiresIn` = 24 h with `disableSessionRefresh: true`. The framework's own `expiresAt < now` check then enforces the absolute limit, and nothing can extend it.
- **Idle (ours):** the gate rejects and revokes a session whose `last_activity_at` is more than 30 minutes old.
- **What counts as activity:** only routes that *declare* `activity: true` update `last_activity_at`:
  1. Owner mutations (Save, Publish, Unpublish, Delete, Discard, uploads);
  2. [Stay signed in];
  3. an **interaction heartbeat** the CMS sends at most once per minute, and only if real keyboard or pointer input happened since the last one.
- **What doesn't:** reads, polling (Publishing… status), session checks, prefetches and Server Component data requests.
- **Trade-off:** reading without touching the keyboard or pointer for 28 minutes brings up the warning. That is the intended meaning of "idle".

**AM-3. TOTP replay: three ways, your choice.**

| | R1. Per-authenticator time-step tracking (your stated preference) | R2. Claim-before-verify | R3. Upstream fix |
|---|---|---|---|
| How | After the framework accepts a code, *our* code re-derives which time step matched, which means decrypting the TOTP secret (using the framework's crypto helper) and running `otpauth`. Then `UPDATE … SET last_step = s WHERE authenticator = a AND last_step < s` | A before-hook atomically inserts `(user, code)` into a table with a unique key and a 90 s TTL. A conflict → reject; a failed verification → the claim is deleted | Contribute replay tracking to Better Auth |
| Concurrency-safe | ✓ (compare-and-set) | ✓ (unique constraint) | Depends on the implementation |
| Security-critical code we own | **Larger:** we handle decrypted TOTP secrets and depend on the framework's storage format | Small: no secrets touched | None, once merged |
| Precision | Exact | Keyed by code value: a legitimate identical code at a different step within 90 s is rejected (rare; retry in 30 s) | — |
| Re-enrolment | Reset `last_step` | Claims cleared | — |

**Recommendation: R2 now, R3 in parallel**, switching to R3 when it lands. R1 meets your preference but expands exactly the code you asked not to own. **Your decision.**

**AM-4. Backup codes stored with `storeBackupCodes: "encrypted"`** (encrypted with the auth secret). Hashing isn't available, because the interface must decrypt. Plain storage is rejected.

### 7.3 SP-A3 verification gate (extended)

**Result values:** **V** = verified by test · **F** = failed (reopens the decision) · **U** = unresolved. Everything starts at **U**. The source findings above inform the tests but don't replace them.

| # | Check | Mandatory | Result |
|---|---|---|---|
| A3-1 | MFA stamp (AM-1) created only by trusted after-hooks on the sign-in verification path; bound to the new session ID | ✓ | U |
| A3-2 | **Negative:** forge, modify, retain or reuse the context: client calls to every framework endpoint (incl. update-user, update-session if present), replayed cookies, a context from a revoked session, enrolment's replacement session | ✓ | U |
| A3-3 | Owner-sensitive framework **and** Fastify endpoints all refuse non-`owner` contexts (allowlist enumeration test) | ✓ | U |
| A3-4 | **Raw database token without the secret cannot authenticate** on any endpoint (cookie with raw value, forged signature, other headers); the cookie format and algorithm are documented | ✓ | U |
| A3-5 | `cookieCache` off: revocation is immediate | ✓ | U |
| A3-6 | TOTP replay (AM-3) under **concurrent** identical requests: exactly one succeeds; drift ±1 step; re-enrolment | ✓ | U |
| A3-7 | Restricted recovery: backup-code sign-in → `recovery` only; content routes denied; completing the steps revokes all sessions; `owner` only after a fresh TOTP sign-in | ✓ | U |
| A3-8 | Idle expiry under passive polling and Server Component reads: the session expires at 30 minutes without activity; the heartbeat extends; the absolute 24 h holds despite activity | ✓ | U |
| A3-9 | Invalidation after a password change, TOTP re-enrolment or backup-code regeneration | ✓ | U |
| A3-10 | Bootstrap with `disableSignUp`: no public sign-up path (framework or gate); bootstrap session is `enrolment` only | ✓ | U |
| A3-11 | CSRF negative tests: cross-site form, wrong `Origin`, missing custom header, `text/plain` body, on framework and content routes | ✓ | U |
| A3-12 | Rate-limit bypass tests: spoofed `X-Forwarded-For`, IPv6 rotation within a /64, the password and second-factor endpoints, the recovery endpoint; 2FA lockout configurable and tuned short | ✓ | U |
| A3-13 | Audit coverage: success, failure, lockout, recovery and break-glass events appear; no secrets in the log; hooks fire for the paths we rely on | ✓ | U |
| A3-14 | Backup codes stored encrypted; concurrent consumption of one code: exactly one success | ✓ | U |
| A3-15 | `__Host-` cookie name works (fallback: host-only without the prefix) | — | U |
| A3-16 | `freshAge` / step-up coverage of sensitive operations | ✓ | U |
| A3-17 | Unused 2FA methods (`otp`) and trusted-device paths unreachable through the gate | ✓ | U |
| A3-18 | Argon2id via `password.hash`/`verify` (with SP-A2 cost) | — | U |

**A failed mandatory check reopens the corresponding decision.** A3-1, A3-2, A3-3 or A3-4 failing reopens AU-1.

### 7.4 Owner decisions on AM-1..AM-4 and added SP-A3 checks

**Owner decisions:**
- **AM-1:** approved conceptually. Context bound to the exact session ID; fails closed; gate coverage enumerated and tested; trustDevice rejected or overridden.
- **AM-2:** approved.
- **AM-3:** R2 is the *verification candidate*; R1 and an upstream fix are retained.
- **AM-4:** approved conditionally.

| # | Check | Mandatory | Result |
|---|---|---|---|
| A3-19 | `trustDevice` on TOTP and backup-code verification is rejected or overridden server-side; a later password-only sign-in on that device never obtains `owner` | ✓ | U |
| A3-20 | Effective endpoint-policy enumeration includes password change, factor enrolment and removal, backup-code generation and viewing, session listing and revocation, and every path that can grant or escalate Owner access | ✓ | U |
| A3-21 | R2 replay guard: raw codes never stored or logged; HMAC (dedicated key outside the database) rather than a plain hash; scoped to user, authenticator version and verification context; release on failure is safe; TTL covers the whole validity window plus skew; concurrent same-code requests → exactly one success; interrupted claims fail closed; re-enrolment and recovery start a new scope; implemented via supported hooks only | ✓ | U |
| A3-22 | AM-4: encrypted backup-code storage verified in the pinned version (algorithm, key source); generation, viewing, consumption and regeneration limited to the right contexts; exposure documented for database-only vs database + key compromise | ✓ | U |
