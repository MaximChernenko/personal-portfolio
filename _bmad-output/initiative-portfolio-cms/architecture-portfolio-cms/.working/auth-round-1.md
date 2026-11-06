---
title: "Auth, MFA, Sessions and Recovery — Round 1 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
---

# Auth, MFA, Sessions and Recovery — Round 1 proposal

Proposals **AU-1 to AU-11**. Nothing is locked until approved. The mechanisms are explained in depth in the Learning Explainer section "Auth foundations".

## 0. Requirements and constraints

| Source | Requirement |
|---|---|
| FR-19 | Owner-only CMS; every protected operation authorized **on the server**; unauthenticated requests reveal nothing, not even whether an item exists; no non-live content in public responses |
| FR-20 / OQ-1 | Second factor in addition to the primary credential; sign-in impossible with the primary credential alone; generic failure messages. MFA in the MVP unless infeasible; security never weakened for the schedule |
| FR-21 / OQ-4 | Throttle repeated failed sign-in and recovery attempts (Architecture sets thresholds; tests verify); security event log with timestamps, never secrets; Owner reaches it via provider or infrastructure |
| FR-22 / OQ-4 | Idle and absolute limits; explicit sign-out invalidates the session **on the server**; replaying a token after sign-out fails |
| FR-23 / OQ-4 | Recovery needs a factor or secret registered in advance; not completable with public information or **the email provider alone**; documented and tested before MVP is complete |
| FR-27 | After expiry, re-authenticate and save without losing editor content while the browser context exists |
| UX | Password managers and paste work (`username`, `current-password`, `one-time-code`); no CAPTCHA; username kept across steps; expired code says so; throttling says when to retry; idle warning ≥ 2 min before idle expiry with [Stay signed in]; absolute limit evaluated against WCAG 2.2.1 |
| NFR-SEC-1..5 | HTTPS + HSTS + headers; XSS defences; no secrets in repo or client; CI scanning; **ASVS 5.0 L1** verified before Launch |
| NFR-PRIV-2 | Client storage limited to locale, theme and secure Owner authentication |
| Addendum | Avoid unnecessary custom authentication complexity; "a provider rather than custom auth" was the *implied* preference |
| Owner, 2026-11-06 | Learn the mechanisms; use mature security primitives; never implement cryptography or MFA protocols from scratch |
| Standing | AD-1 as amended: the API is the sole database owner; repository may become public; free-first |

## 1. Six words that are easy to mix up

| Concept | Question it answers | In this system |
|---|---|---|
| **Authentication** | *Who are you?* Proven with factors | Password (something you know) + one-time code from an authenticator app (something you have) |
| **Authorization** | *May you do this?* | A server-side policy on every API route: "Owner session required", "executor token for operation N", or "public" |
| **Session** | *How does the server remember that you authenticated?* | A random token in an HttpOnly cookie, matched to a row in PostgreSQL that holds the expiry |
| **CSRF** | *Did you mean to send this request?* | Another site can make your browser send a request *with* your cookie. A per-session token that the other site cannot read proves the request came from the CMS |
| **MFA** | *Is one stolen secret enough?* | No: the password alone never signs you in |
| **Recovery** | *What if you lose a factor?* | Pre-registered one-time recovery codes; a documented break-glass procedure; never email alone |

## AU-1. Who implements authentication

| | A. Hosted identity provider (OIDC) | B. Auth framework inside the API (e.g. Better Auth 1.7) | **C. Compose mature primitives in the API (single-owner flows)** | D. Identity-aware proxy in front of the CMS |
|---|---|---|---|---|
| What we write | OIDC client + our own session | Configuration + glue | Sign-in, session, recovery **flows**; no cryptography | Almost nothing |
| Crypto and protocol code | Provider | Framework | Mature libraries (Node `crypto`, Argon2, `otpauth` for RFC 6238, later `@simplewebauthn/server`) | Proxy + external IdP |
| FR-23 (not email alone) | ⚠ Providers' default recovery is often email-based; needs careful configuration or replacement | Configurable (email reset off) | ✓ Designed for it | ⚠ Defined by the external IdP account |
| Data ownership (AD-1) | Identity outside our DB | Framework-defined tables in our DB, via its own migration CLI | Our schema, hand-written migrations (S3) | Outside |
| Multi-user features we don't need | Many | Many (sign-up, email verification, account linking) | None | — |
| Learning value (backend priority) | OIDC flows | Configuration of concepts | **Highest**: every mechanism is visible | Low |
| Security risk | Provider misconfiguration; vendor account takeover | Framework defaults + upgrade churn | **Our flow bugs** (fixation, enumeration, throttling gaps); mitigated by small scope, tests and the ASVS L1 checklist | IdP account takeover = CMS takeover |
| Cost / lock-in | Free tiers exist; terms change; high lock-in | $0; medium lock-in (schema + API) | $0; low | Host-specific |

**Recommendation: C, with B as the named fallback.**
- A single owner removes most of what auth frameworks exist for: no sign-up, no email verification, no password-reset email, no account linking, no roles.
- What remains is a short list of flows we can test exhaustively: sign in, sign out, renew, recover, change factors. Every cryptographic operation uses a mature library.
- **This departs from the addendum's implied "provider" preference, so I'm raising it explicitly.** The reasons are FR-23's ban on email-only recovery, data ownership under AD-1, and your stated learning goal.
- **Fallback trigger:** if the MVP capacity rule is threatened, switch to B with email reset disabled. Users, sessions and factors still live in our PostgreSQL, so the migration is contained.
- I can't give a reliable effort figure yet. C costs more implementation and test time than B; implementation planning should size it.

## AU-2. Where the session cookie lives (topology)

| | **T1. One CMS origin; API reached through it** | T2. Browser calls the API on a sibling subdomain | T3. Bearer token held by JavaScript |
|---|---|---|---|
| How | The browser talks only to the CMS origin. `/api/*` on that origin is forwarded to `apps/api` (Next rewrite or host proxy). Server Components in `apps/cms` forward the cookie to the API | `cms.` and `api.` subdomains; CORS with credentials | `Authorization: Bearer` from memory or localStorage |
| Cookie | Host-only `__Host-` cookie on the CMS origin | Must be scoped so both the browser *and* `apps/cms` Server Components can send it; Preview SSR becomes awkward | None |
| CORS | None needed | Required, with a credentials allowlist | Required |
| XSS impact | Script can't read the token (HttpOnly) | Same | **Script can read and exfiltrate the token** |
| Preview (server-rendered with Owner data) | ✓ | ✗ awkward | ✗ |

**Recommendation: T1.** The API still validates every session. `apps/cms` never stores sessions or users; it only forwards the cookie. The public site's origin never receives the cookie. Whether the forwarding preserves `Origin` and `Sec-Fetch-*` headers for the API's CSRF checks is a spike item (SP-A1).

## AU-3. Session mechanism

| | **Opaque server-side session (PostgreSQL)** | Stateless JWT | Encrypted cookie session (e.g. iron-session) |
|---|---|---|---|
| FR-22 "sign-out invalidates on the server; replay fails" | ✓ Delete the row | ✗ Needs a server-side denylist, which makes it stateful again | ✗ Same problem |
| Idle timeout with [Stay signed in] | ✓ Update `last_seen_at` | Needs refresh tokens | Re-issue the cookie |
| "Sign out everywhere" | ✓ Delete all rows | Hard | Hard |
| Cost | One indexed lookup per request | None | None |

**Recommendation: opaque server-side sessions.**
- **Token:** 256 bits from Node's `crypto.randomBytes`. Only its **SHA-256 hash** is stored, so a database leak does not yield usable sessions.
- **Cookie:** `__Host-cms_session`; `HttpOnly; Secure; SameSite=Lax; Path=/`; no `Domain`.
- **Rotation:** a new token at sign-in (prevents session fixation) and after step-up re-authentication.
- **Sign-out:** deletes the row. Expiry checks are server-side on every request.
- **Write throttling:** `last_seen_at` is written at most about once a minute, so not every request writes.

## AU-4. Second factor (OQ-1)

| | **M1. Password + TOTP (authenticator app)** | M2. Password + WebAuthn key or passkey as the second factor | M3. Passkey only |
|---|---|---|---|
| FR-20 wording | ✓ Literal fit | ✓ | ⚠ Needs a PRD clarification (a passkey is multi-factor by itself, but not "in addition to a primary credential") |
| Phishing resistance | ✗ A code can be relayed by a real-time phishing page | ✓ Bound to the origin | ✓ |
| UX fit (EXPERIENCE.md already specifies `one-time-code`) | ✓ | Needs a UX update | Needs a UX update |
| Library | `otpauth` 9.x (RFC 6238) | `@simplewebauthn/server` 14.x | Same |
| MVP feasibility | High | Medium | Medium |

**Recommendation: M1 for the MVP; M2 as an optional Launch enhancement** (a hardware key or passkey added as a second second factor, which also strengthens recovery). M3 is not proposed.

**TOTP details:**
- 30-second step; accept ±1 step for clock drift.
- Remember the last accepted time step, so a code cannot be replayed.
- Secret encrypted at rest with AES-256-GCM (Node `crypto`), using a key from the secret store (NFR-SEC-3) with a key ID for rotation.
- Enrolment by QR code and manual key; confirmed by entering one valid code.

## AU-5. Authorization: deny by default

- Every API route **declares** its policy: `owner`, `executor(operation)` (the PB-10 operation-scoped token), or `public`. A central Fastify hook enforces it. A route with no declaration fails at startup.
- A test enumerates every registered route and asserts its policy, so a new route can't silently be public.
- **Unauthenticated requests get `401` before any lookup**, so responses never reveal whether an item exists (FR-19).
- `apps/cms` may redirect signed-out visitors to sign-in (Next.js Proxy) for convenience only. **That is not access control**; the API decides.
- Single owner means no roles. "Owner" is the only human principal.

## AU-6. CSRF

OWASP's current guidance:
- **Primary defences:** a synchronizer token for stateful applications, a signed double-submit cookie for stateless ones, or a custom request header for API-driven sites. Fetch Metadata counts as primary only with a fallback.
- **Defence in depth:** SameSite cookies and Origin verification, used alongside a primary control. The cheat sheet recommends at least one.

**Recommendation:**
- **Primary: a synchronizer token.** It is stored in the session row, delivered by `GET /session`, and sent by the CMS in an `X-CSRF-Token` header on every unsafe request. It is compared in constant time (`crypto.timingSafeEqual`).
- **Defence in depth:**
  - `SameSite=Lax`;
  - reject unsafe requests whose `Origin` isn't the CMS origin, or whose `Sec-Fetch-Site` is `cross-site`;
  - JSON-only request bodies;
  - no state changes on `GET`.
- **Enforced in the API.** If `apps/cms` uses Server Actions, Next.js's own origin check is an extra layer, not a replacement.

## AU-7. Brute force and abuse (FR-21; numbers are OQ-4 proposals)

There is one account, so **a hard lockout would let an attacker lock the Owner out**. Use progressive throttling instead.

| Counter | Rule (proposal) |
|---|---|
| Per client IP, sign-in | 10 failures in 15 minutes → that IP is blocked until the window ends |
| Account, sign-in | After 5 consecutive failures: delays of 1, 2, 4, 8, then 15 minutes (cap). A success resets the count |
| Recovery attempts | Stricter: 5 per hour per account, plus the per-IP limit |
| TOTP | A wrong code counts as a sign-in failure; the failure message never says which factor was wrong |

- **Storage:** counters live in PostgreSQL, so they survive restarts and multiple instances. No Redis, in line with free-first.
- **Timing:** an unknown username still performs a password-hash comparison against a dummy hash, so response time doesn't reveal it.
- **UX:** "Too many attempts. You can try again after ‹HH:MM›."
- **Tests verify every threshold.**

## AU-8. Session parameters (OQ-4 proposals)

| Parameter | Proposal | Basis |
|---|---|---|
| Idle timeout | **30 minutes** | NIST SP 800-63B-4 (AAL2): inactivity timeout SHOULD be ≤ 1 hour |
| Idle warning | 2 minutes before idle expiry; [Stay signed in] extends | EXPERIENCE.md |
| Absolute timeout | **24 hours**, not extendable | NIST AAL2: a definite overall timeout SHALL exist and SHOULD be ≤ 24 hours. It is also longer than 20 hours, which is WCAG 2.2.1's "20 hour exception"; confirm in the UX/ASVS review |
| Step-up re-authentication | Password + TOTP within the last 10 minutes before changing factors, regenerating recovery codes, or "sign out everywhere" | ASVS-style sensitive-operation protection |

## AU-9. FR-27: re-authentication without losing editor content

**Re-authenticate in place.** When a request returns `401 session_expired`, the editor opens a sign-in dialog over itself; the page is not navigated away.
- The dialog calls the same sign-in API.
- The new session cookie and CSRF token arrive.
- The pending Save is retried with its original `If-Match`.
- The editor's content never leaves memory.

A redirect-based flow is rejected, because the content would have to survive a navigation (UX permits it only if the content survives).

## AU-10. Recovery and bootstrap (FR-23)

| Situation | Path |
|---|---|
| Lost authenticator | Password + **one recovery code** → a restricted session that can only re-enrol TOTP. Then all other sessions are revoked and new recovery codes are issued |
| Forgotten password | TOTP code + **one recovery code** → set a new password; same follow-ups |
| Lost both, or all codes | **Break-glass:** an operator CLI command run with infrastructure access (database credentials, behind the hosting account's own MFA) resets factors and issues an enrolment token. Documented and drilled before the MVP is complete |
| Email | **Never** a recovery channel (FR-23) |

- **Recovery codes:** 10 single-use codes, high-entropy random. Each is stored as an Argon2id hash, shown once, and regenerable via step-up.
- **Bootstrap:** there is no sign-up endpoint. A CLI command creates the Owner (password entered interactively) and prints a single-use enrolment token valid for 15 minutes. The first sign-in with it enrols TOTP and shows the recovery codes.
- **Logging:** every recovery and break-glass action is logged (AU-11).

## AU-11. Secrets, hashing and the security event log

| Item | Storage |
|---|---|
| Password | **Argon2id**, at least OWASP's minimum (19 MiB, 2 iterations, parallelism 1), tuned upward to what the host allows; via the maintained `argon2` / `@node-rs/argon2` packages |
| Session token | SHA-256 of a 256-bit random token |
| CSRF token | Random, in the session row |
| TOTP secret | AES-256-GCM, key from the secret store, with a key ID |
| Recovery codes | Argon2id per code |
| Enrolment token | SHA-256, single use, 15-minute TTL |

**`security_event` table:**
- **Contents:** event type, outcome, timestamp, client IP and user-agent summary. Never credentials, tokens, codes or secrets (FR-21).
- **Retention proposal:** 180 days, then deleted (IP addresses are personal data).
- **Access:** SQL or a database console in the MVP (FR-21 permits infrastructure access). A CMS viewer is optional later.

## Tests this step adds

Real-PostgreSQL integration tests for:
- session fixation, replay after sign-out, idle and absolute expiry;
- CSRF rejection (missing token, wrong origin, cross-site);
- every throttle threshold, and a timing-safe unknown-user path;
- TOTP replay rejection;
- each recovery path and the break-glass drill;
- the route-policy enumeration;
- FR-27 in-place re-authentication (Playwright).

Plus an ASVS 5.0 L1 checklist maintained from the MVP onward, verified at Launch (NFR-SEC-5).

## Spike additions

- **SP-A1:** the forwarding from the CMS origin to the API preserves `Cookie`, `Origin` and `Sec-Fetch-*`, and sets no cache on API responses.
- **SP-A2:** Argon2id cost on the candidate API host (memory and latency under free-tier limits).

## MVP vs Launch

- **MVP:**
  - password + TOTP;
  - recovery codes and break-glass (documented and tested);
  - opaque sessions, CSRF, throttling, event log;
  - in-place re-authentication;
  - deny-by-default authorization.
- **Launch:**
  - ASVS 5.0 L1 verification;
  - optional WebAuthn second factor (M2);
  - optional log viewer.
