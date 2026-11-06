---
review: security-privacy-integrity
target: architecture-portfolio-cms/architecture-portfolio-cms.md
inputs:
  - architecture-portfolio-cms/.memlog.md
  - architecture-portfolio-cms/.working/auth-round-1.md
  - architecture-portfolio-cms/.working/auth-round-2.md (§7 SP-A3)
  - architecture-portfolio-cms/.working/publishing-round-2.md (PB-10)
  - prd-portfolio-cms/prd-portfolio-cms.md (FR-19..FR-23, FR-27, FR-35..FR-37, FR-42, NFR-SEC-*, NFR-PRIV-*)
lens: 'Ad-hoc: security, privacy and data integrity for a high-stakes single-owner CMS'
date: 2026-11-06
reviewer_mode: read-only
---

# Security, Privacy and Data-Integrity Review: Portfolio CMS Spine

## Verdict

The spine is well above average. Session, MFA-context, CSRF and release-isolation work is careful, and most Owner instructions are carried through faithfully. It is **not yet safe to build from as written**. Eight High findings leave gaps an implementer could follow literally into an insecure system:

- an unenrolled account can get MFA through a password-only "enrolment" path;
- a 2FA lockout "tuned short" makes online TOTP guessing practical;
- immutable CDN caches outlive Unpublish;
- a restore can republish redacted NDA content;
- DB dumps and the deploy token have no protection;
- CI has identities the policy model does not cover;
- the infrastructure accounts that actually cap the CMS's security are out of scope.

There are no Critical findings. Every High finding needs only a small Rule edit. None reopens an approved decision.

| Severity | Count |
| --- | --- |
| Critical | 0 |
| High | 8 |
| Medium | 15 |
| Low | 7 |

## Summary table

| ID | Sev | AD | Finding (one line) |
| --- | --- | --- | --- |
| SEC-H1 | High | AD-14 | Password-only sign-in on an unenrolled account yields `enrolment`, which can enrol an attacker's TOTP. Bootstrap and break-glass therefore *can* bypass MFA |
| SEC-H2 | High | AD-14 | "Framework 2FA lockout tuned short" plus the two-step password oracle makes online TOTP guessing practical over months, with no alert |
| SEC-H3 | High | AD-12, AD-16 | Immutable-cached media, hashed assets and RSC payloads stay served by our host/CDN after Unpublish or redaction. SP-2 does not test this |
| SEC-H4 | High | AD-21, AD-11 | A restore (or automatic repair after a restore) republishes content Unpublished or redacted after T. It also resurrects revoked sessions and old factors |
| SEC-H5 | High | AD-21 | DB dump storage has no append-only or immutability rule. The backup credential can overwrite objects or change lifecycle, so backups can be destroyed silently |
| SEC-H6 | High | AD-10, AD-15, AD-22 | Build (third-party code) and deploy token share one job. The deploy token, not A2, is the real authority over public content, and out-of-band deploys go undetected |
| SEC-H7 | High | AD-15, AD-20 | CI-enqueued `code_release` and post-deploy smoke tests need identities outside the public/owner/executor policies. Commit provenance is unchecked, and Owner credentials or a TOTP seed could end up in CI |
| SEC-H8 | High | AD-22 | Provider accounts (GitHub, hosts, DB, storage, backup, DNS/registrar, monitor, email) are not in scope. They set the ceiling for CMS security because break-glass is infrastructure-level |
| SEC-M1 | Med | AD-10 | No retention or purge rule for bundles of failed or superseded operations, which hold never-live candidates |
| SEC-M2 | Med | AD-14, AD-15 | The API has a direct public ingress (the executor needs it), so IP trust is undefined. Throttle-counter storage is unspecified, and "account delays after 5 failures" is ambiguous |
| SEC-M3 | Med | AD-14 | The gate and the framework/forwarder may canonicalize paths differently, so an allowlisted path can be spoofed |
| SEC-M4 | Med | AD-14 | Step-up is undefined: which operations, which factor, and how it squares with "contexts never upgrade in place" |
| SEC-M5 | Med | AD-14 | Backup-code *viewing* is allowed in some context, so a hijacked session can exfiltrate a persistent recovery credential |
| SEC-M6 | Med | AD-22 | Compromise playbooks miss consequences: auth-secret leak means TOTP seeds and backup codes are compromised, DB leak means plaintext tokens. The CI dispatch credential is missing from the inventory |
| SEC-M7 | Med | AD-14, AD-22 | No out-of-band alert on recovery use, factor or password change, break-glass, lockout, or an unknown production marker. The audit log is not tamper-evident |
| SEC-M8 | Med | AD-13, AD-17 | CMS headers are optional ("may"). No `frame-ancestors` (Publish and NDA confirmation can be clickjacked), no CMS-wide `no-store`, no `Clear-Site-Data` on sign-out |
| SEC-M9 | Med | AD-1, AD-14 | Server Actions or Route Handlers in `apps/cms` would add a second mutation path and a second CSRF model |
| SEC-M10 | Med | AD-8 | Mandatory old-slug redirects mean an NDA-leaking slug can never be retired (it always 301s) |
| SEC-M11 | Med | AD-21 | Symmetric backup key implies an online decryption key. The backup job's runtime and credentials are unspecified. Media masters are not client-side encrypted, and dumps carry live session tokens |
| SEC-M12 | Med | AD-24 | No public-field allowlist for render models, so Owner-only data can reach bundles and RSC payloads through client-island props |
| SEC-M13 | Med | AD-20, AD-12 | "Production-grade access protection" for staging is undefined: sign-in page, API, `X-Robots-Tag`, reconciler marker reads, staging data in backups |
| SEC-M14 | Med | AD-17 | NFR-PRIV-1 has no enforcing Rule (third-party badges, embeds and images). Fonts alone are covered |
| SEC-M15 | Med | AD-15, AD-11 | The executor token is called "read-only" but writes status. Validity is checked only at exchange, and an executor-reported failure can void NDA confirmations that an upload could still precede |
| SEC-L1 | Low | AD-14 | The `__Host-` fallback (host-only without prefix) allows cookie tossing from sibling subdomains. Dangling DNS after P0 to P1 migration |
| SEC-L2 | Low | AD-14 | `security_event` fields are not enumerated. Effective retention is 90 d plus 30 d of backups. Rate-limit table and app-log retention are unstated |
| SEC-L3 | Low | several | Wording overclaims (see §4) |
| SEC-L4 | Low | AD-16 | Presigned `incoming/` fallback lacks size-policy and expiry constraints |
| SEC-L5 | Low | AD-24, AD-22 | An MVP "simple static Homepage" in the repo bypasses the NDA gate and the may-become-public constraint |
| SEC-L6 | Low | AD-21 | The BK-INV hash check needs a cross-account read credential that is not specified as read-only |
| SEC-L7 | Low | AD-9 | MVP NDA block: the evaluation point (the candidate's snapshotted governance, rechecked at A1) is not stated |

---

## 1. High findings

### SEC-H1 — Password-only path to MFA enrolment on an unenrolled account (AD-14)

**Rule today.** "Bootstrap: CLI in a trusted environment; the bootstrap session is `enrolment` only; neither bypasses MFA." AM-1 (auth-round-2 §7.2) assigns `enrolment` to "any other session creation: password-only (unenrolled), trusted device, enrolment's replacement session". The `enrolment` allowlist permits TOTP setup and verification. Auth round 1 had a CLI-issued single-use, 15-minute enrolment token (auth-round-1 AU-10, l.169–185). That token was dropped when Better Auth was adopted.

**Exploit.** Whenever the Owner account has no verified TOTP, the password alone yields a session that can enrol a factor:

- the window between bootstrap and first enrolment;
- after break-glass for "lost both factors";
- after any reachable 2FA-disable endpoint.

1. An attacker with the password (phished, reused or leaked: exactly the case MFA exists for) signs in.
2. They get `enrolment` and enrol *their own* authenticator.
3. The gate "revokes all sessions" and then accepts a fresh TOTP sign-in, which gives them `owner`.

Break-glass is the moment the password is most likely to be compromised, so this window is the worst possible one. The spine's "neither bypasses MFA" is therefore an overclaim.

**Minimal Rule fix (AD-14):**

- `enrolment` is granted only when the sign-in presents a single-use, short-TTL (≤ 15 min) enrolment token, issued out of band by the bootstrap or break-glass CLI and stored as a keyed hash. A password-only sign-in without that token is denied. This also applies to unenrolled accounts.
- The framework's 2FA disable endpoint is blocked at the gate in every context. A factor is replaced only by re-enrolment inside `recovery`, or by break-glass with a token.
- Break-glass also revokes all sessions, invalidates backup codes and R2 claims, and writes a `security_event`.
- Add SP-A3 negatives: an unenrolled account plus password without a token is denied; an enrolled account plus a trusted-device cookie cannot reach TOTP setup.

### SEC-H2 — Short 2FA lockout makes online TOTP guessing practical (AD-14)

**Rule today.** "Framework 2FA lockout tuned short". Memlog l.28 notes that the two-step flow reveals password validity, but the spine still claims "generic failure responses".

**Failure scenario.**

- The 2FA step can only be reached after a correct password. A per-account 2FA lockout therefore cannot be triggered by an attacker who lacks the password, so the DoS rationale for keeping it short does not apply.
- An attacker who has the password learns from the two-step response that it is valid, then guesses TOTP codes.
- With ±1 step accepted, each guess succeeds with probability ≈ 3/10⁶.
- Example: 5 failures, then a 15-minute lock, gives ≈ 480 guesses/day, about 0.14 %/day and roughly 40 % within a year.
- Example: a 5-minute lock gives roughly 1,440 guesses/day and ≈ 80 % within a year.
- Nothing alerts the Owner (SEC-M7).

**Minimal Rule fix (AD-14):**

- The 2FA and backup-code verification lockout is progressive (for example doubling) with a daily ceiling of at most 50 failed second-factor attempts per account. The counter is persisted (SEC-M2).
- "Password correct, second factor failed" counts as a password-compromise signal. After N such events, the Owner gets an out-of-band alert and must rotate the password.
- Record the two-step password-validity disclosure as an explicit accepted deviation from FR-20's "do not reveal which factor was wrong". Do not claim generic failure responses at the API level.

### SEC-H3 — Host/CDN caches keep removed content reachable after Unpublish or redaction (AD-12, AD-16)

**Rule today.**

- "HTML is served with revalidation headers; hashed assets are immutable."
- Media goes to `/media/<sha256>/<w>.webp`.
- SP-2 proves only upload, failed, superseded and per-deployment URLs.
- Memlog PB-10 explicitly asked to verify "whether removal prevents access through host and CDN" and "whether old static assets with removed/redacted content stay accessible". Neither check reached SP-2's exit criteria.

**Exploit.**

1. The Owner Unpublishes, or republishes with an image removed, after a PM objection (LR-4).
2. The image's content-addressed variant URL was served with `immutable, max-age=1y`, and the CDN edge keeps serving it for up to a year to anyone holding the URL. Crawlers, chat previews and referrers all hold it.
3. The same applies to:
   - RSC `index.txt` payloads, which are neither HTML nor hashed assets, so their headers are unspecified;
   - OG images, which are added at Launch;
   - any `_next/static` chunk that inlines content.

Purging superseded releases at the origin does not purge edge caches. The CDN is "our infrastructure", so the PB-10 goal fails.

**Minimal Rule fix (AD-12):**

- Classify every output type (HTML, RSC payload, media variant, OG image, hashed JS/CSS, sitemap, robots, marker) with an explicit shared-cache policy. Content-bearing types (media, RSC, OG) get a short `s-maxage` or are purged.
- Every operation whose manifest removes or changes a public path (Unpublish, redaction, a media change) purges the removed paths from the host and CDN. A purge of the whole zone is acceptable at this scale. The operation does not go Live until removed URLs are observed as 404 through the production hostname within the SP-3 bound.
- Extend SP-2 and SP-3: a removed media URL, RSC payload and OG image are unreachable via host and CDN after the purge.

### SEC-H4 — Restore and automatic repair can republish redacted content and resurrect old credentials (AD-21, AD-11)

**Rule today.**

- Restore: "rebuild the public site from the restored Live set". The MV-5 rehearsal also "proves the public site can be rebuilt from the restored Live set".
- AD-11 A6: "repair = rebuild and promote the DB live set". Automatic repair is allowed "with control-plane evidence".

**Failure scenario.**

1. The DB is restored to T (yesterday's dump or PITR) after an incident.
2. Between T and now, the Owner Unpublished a Commercial project or published a redacted revision for NDA reasons.
3. The restored Live set still contains the pre-redaction revision. The restore runbook, or the reconciler seeing a production marker whose operation ID is unknown to the restored DB, rebuilds and promotes it.
4. The NDA content is public again with no Owner review.

The same restore also brings back:

- sessions that were revoked after T (including an attacker's);
- the pre-rotation password hash;
- old TOTP and backup codes.

**Minimal Rule fix (AD-21, AD-11):**

- After any DB restore, the lane starts closed (`needs_attention`).
- A marker operation ID that is absent from the DB, or that is not in `promoting`/`promoted` for an existing operation, always yields `needs_attention` plus an alert. It never triggers automatic repair.
- Restore never auto-publishes. The runbook diffs the restored Live set against the current production release manifest. Every item that is live in the restore but not in production needs explicit Owner confirmation before a repair is enqueued.
- After a restore, all sessions are revoked and the password, TOTP and backup codes rotated if the restore point precedes any credential change.

### SEC-H5 — DB dumps are not protected against deletion or overwrite (AD-21)

**Rule today.** Only the *media* backup bucket is "versioned and append-only for the backup job (its credential cannot delete)". DB dumps go "to private storage at a separate provider or account" with no deletion protection. The Owner's HO-7 instruction covered backup copies generally: "protect backup copies against accidental/malicious deletion (independent credentials, versioning, retention restrictions or equivalent)".

**Failure scenarios.**

- An attacker who compromises the backup job, or wherever its credential lives (see SEC-M11), deletes every DB dump.
- They also drop the primary database, or simply wait. PITR at the same provider does not survive a compromise of the hosting account (SEC-H8).
- Even with the media bucket's "cannot delete" property, a credential that can PUT may *overwrite* every key with garbage. Good versions become noncurrent and expire after 37 days, so backups disappear silently unless overwrites are blocked.
- A credential that can change versioning or lifecycle configuration defeats both buckets.

**Minimal Rule fix (AD-21):**

- DB dumps get the same, or stronger, rules as media:
  - versioned storage, or object-lock/bucket-lock retention ≥ the 30-day retention period where the provider supports it;
  - the backup credential can create new keys only: no delete, no overwrite (unique per-run keys plus a deny-overwrite policy or object lock), no versioning or lifecycle changes;
  - removal happens only through lifecycle.
- Each run records the dump's SHA-256 and verifies it against the stored object.
- The external monitor alerts on a missing heartbeat *and* on a failed integrity check.

### SEC-H6 — The deploy token sits next to untrusted build code, and A2 is an honor system (AD-10, AD-15, AD-22)

**Rule today.**

- "Deployment credentials: environment secret available only to the publish workflow on the protected branch."
- "A2 the executor promotes only after `promoting` is durable."
- AD-12 S2 uploads directly from the runner that built the site.

**Exploit.**

- **Supply chain.** The build step runs `pnpm install`, the Next.js build and every transitive dependency, including install scripts, in the same job that later holds the deploy token. A compromised package can:
  - read the token from a later step's environment (for example through a background process left running);
  - exfiltrate the bundle, including the not-yet-live candidate;
  - push arbitrary content to production at any time, bypassing the lane, A1/A2, the NDA gates and H-ISO.
- **No detection.** The reconciler's evidence rules do not say what happens when the marker shows a release the DB never authorized. The marker itself is written by the build, so a forged marker can carry the current operation ID while serving altered pages.

**Minimal Rule fix (AD-10, AD-22):**

- Split publish into a **build job** (no deploy secret; dependency install with `--frozen-lockfile` and `--ignore-scripts` unless allowlisted) and a **deploy job** (deploy secret; runs no project or dependency code beyond a pinned deploy CLI). Output passes between them encrypted to a key the build job lacks, or through API-held private storage. It is never a plain CI artifact.
- Pin third-party actions by commit SHA.
- Ban `pull_request_target` and `workflow_run` with secrets.
- Protect `.github/workflows` changes with branch protection.
- The OIDC check uses immutable claims (`repository_id`, `repository_owner_id`, `job_workflow_ref`), not names.
- The marker carries the operation ID **and the release manifest digest**. A marker that does not match a `promoting`/`promoted` operation is `needs_attention` plus an alert (deploy-token compromise suspected).
- The secret inventory records that the deploy token is the effective root of public content.

### SEC-H7 — CI identities beyond the executor are undefined, and so is commit provenance (AD-15, AD-20)

**Rule today.**

- AD-15: every endpoint has exactly one policy, `public`, `owner` or `executor` (operation-scoped).
- AD-20: "Main: … deploy cms → enqueue `code_release` → smoke tests. Production: … same order."
- AD-10: "Code rollback is a `code_release` with an older commit."

**Failure scenarios.**

- **Enqueueing a `code_release` from CI** is neither `owner` nor `executor`: the latter is scoped to an existing operation. The path of least resistance is a long-lived CI token with `owner` policy, which contradicts "No long-lived API secret in CI".
- **Smoke tests after deploy** on staging and production: if they exercise the CMS, they need the Owner's password and **TOTP seed in CI**. That is an MFA bypass and puts Production credentials in CI, which AD-20 forbids.
- **Playwright traces and screenshots** from staging or production runs default to being uploaded as artifacts. On a public repository those artifacts can be downloaded.
- **Commit provenance.** `code_release` (CI- or Owner-initiated, including rollback to "an older commit") accepts a SHA. In a public repository, commits from forks are fetchable from the base repository by SHA. A code ref that is not reachable from the protected branch would run unreviewed code with the deploy token.

**Minimal Rule fix:**

- Add a fourth policy, `release` (an OIDC-validated `main` workflow that may only enqueue a `code_release` for its own `github.sha`), or make enqueueing Owner-initiated only.
- Any `code_release` commit must be an ancestor of the protected branch and have a passing CI status, checked by the API before enqueue and again by the executor before build.
- Smoke tests are unauthenticated only: public pages, health, a sign-in page that renders, and 401/404 checks on protected routes. No Owner credential or TOTP seed exists in any CI environment.
- Test artifacts from staging or production runs are never uploaded.

### SEC-H8 — Infrastructure and provider accounts are outside the threat model (AD-22)

**Rule today.** The secret inventory covers runtime secrets only. Break-glass is "infrastructure-level" (auth-round-2: DB credentials behind the hosting account's MFA). Nothing requires MFA or recovery hygiene on the accounts that control:

- the GitHub repository, its workflows and environments;
- the static host, API host and DB provider;
- object storage and backup storage;
- DNS and the registrar;
- the external monitor;
- the email address that receives alerts and provider password resets.

**Exploit.** Compromising the GitHub account, the host or DNS gives full control of public content, or of the deploy token, OIDC trust and break-glass. All of that bypasses the CMS's MFA entirely. Email compromise leads to provider password resets. On a single-owner system these accounts are the real perimeter.

**Minimal Rule fix (AD-22):**

- Add an "account inventory" alongside the secret inventory. For each provider account: phishing-resistant MFA (passkey or security key) where offered, else TOTP; recovery codes stored offline and apart from the CMS backup codes; least-privilege API tokens; and a registrar lock on the domain.
- The account that receives alerts is itself MFA-protected.
- The Launch gate (LR-5, ASVS) checks the inventory.

---

## 2. Medium findings

**SEC-M1 (AD-10): no bundle retention rule.**
- *Problem.* Bundles ("immutable JSON in private storage keyed by operation ID") of failed operations, and of operations that were "exposed, not Live", hold candidate content that never went live, possibly NDA-sensitive and later abandoned. They accumulate indefinitely next to media in the same bucket and may flow into backups. The Owner's PB-3 instruction required "cleanup/retention of failed candidates".
- *Fix.* Delete a bundle once its operation is terminal and no retry can reuse it. Keep only `bundle_digest`. Bundles are excluded from media backups.

**SEC-M2 (AD-14, AD-15): IP trust and throttle storage under-specified.**
- *Problem.* The executor calls the API over HTTP, so the API has a public ingress besides the CMS forwarder. On serverless hosts the forwarder's egress IPs are not stable, so "`trustedProxies` = exact proxy chain" invites trust-all. An attacker can then hit the API host directly with forged `X-Forwarded-For` and rotate IPs past the 10/15-min limit.
- *Problem.* With Better Auth's default `memory` rate-limit storage, counters reset on every cold start and are per instance.
- *Problem.* "Account delays after 5 failures" contradicts auth-round-2 (no password-step account counter) and, if applied to the password step, lets anyone lock the only account (DoS).
- *Fix.*
  - Owner and auth routes accept requests only from the forwarder, authenticated by private networking, mTLS or a forwarder secret header. Only then is the forwarder's client-IP header trusted.
  - The public ingress serves executor and health routes only.
  - Rate-limit and lockout counters are stored in PostgreSQL.
  - The password step gets IP throttling plus a global (all-IP) soft limit, not a per-account lock. The account-level control is the progressive 2FA lockout (SEC-H2).

**SEC-M3 (AD-14): path canonicalization mismatch.**
- *Problem.* The gate is "in front of `/api/auth/*`". The Next.js forwarder, the Fastify router and Better Auth's router each normalize trailing slashes, case, `%2f`, `//`, `..` and `basePath` independently. An allowlist keyed on one form can authorize a request that another layer routes to a blocked endpoint, such as 2FA disable or backup-code view.
- *Fix.* The gate matches method plus canonical path, rejects any non-canonical path (400), and forwards exactly the canonical path it authorized. SP-A3 A3-20 includes path-variant fuzzing through the CMS forwarder.

**SEC-M4 (AD-14): step-up undefined.**
- *Problem.* "Step-up re-authentication for sensitive operations (10 min, provisional)" lists no operations. Better Auth's `freshAge` measures session age since `createdAt`, and several framework endpoints accept the password alone, which is not a second factor. An in-session step-up that refreshes `mfa_verified_at` would contradict "contexts never upgrade in place".
- *Fix.*
  - Enumerate the operations: password change, TOTP re-enrolment, backup-code regeneration, revoke sessions, and optionally Publish of NDA-sensitive content.
  - Step-up = a fresh TOTP verification producing a new session (AU-9 dialog), never the password alone.
  - Freshness is read from `mfa_verified_at`.

**SEC-M5 (AD-14): backup-code viewing.**
- *Problem.* Better Auth supports viewing stored (encrypted, reversible) backup codes. If `owner` may view them, one XSS or hijacked session exfiltrates a recovery credential that survives sign-out and session revocation.
- *Fix.* Codes are shown once at generation. The view endpoint is blocked in all contexts. Regeneration requires step-up and revokes other sessions.

**SEC-M6 (AD-22): compromise playbooks incomplete.**
- *Problem.* One Better Auth secret signs cookies *and* encrypts TOTP seeds and backup codes.
  - If it leaks, rotation alone is insufficient: TOTP must be re-enrolled, codes regenerated and all sessions revoked.
  - A DB read leak exposes plaintext session tokens (forgeable with the secret) and Argon2 hashes, so all sessions must be revoked and a password rotation considered.
- *Problem.* The playbook list omits storage keys, the TOTP-replay HMAC key, OIDC trust, the monitor account and the **GitHub dispatch credential the API uses to trigger the workflow**. That credential is absent from the inventory. A `repo`-scoped PAT there would allow pushing code.
- *Fix.*
  - Add every secret to the inventory with "consequences on compromise".
  - The dispatch credential is a fine-grained token or GitHub App with `actions:write`/`actions:read` on one repository and no `contents:write`.
  - State the auth-secret blast radius explicitly.

**SEC-M7 (AD-14, AD-22): no out-of-band security alerts.**
- *Problem.* UX has no email or push channel, and events land only in `security_event`. Backup-code recovery by an attacker, a factor change, break-glass, lockout or an unknown production marker (SEC-H4, SEC-H6) would go unseen. Break-glass operators can also delete the audit rows.
- *Fix.* Mirror security-critical events to the existing external monitor or email channel: event type and time only, no secrets. Treat that copy as the tamper-evident record.

**SEC-M8 (AD-13, AD-17): CMS header baseline.**
- *Problem.* "The CMS may use nonce CSP." The CMS is the highest-value origin: session, TOTP QR enrolment, backup codes, NDA confirmations. No `frame-ancestors` rule exists, so Publish and the NDA checklist can be clickjacked. Only Preview is `no-store`. After sign-out, Back navigation (bfcache or the Next Router Cache) can redisplay drafts on a shared device.
- *Fix.*
  - Mandatory nonce CSP on `apps/cms`.
  - `frame-ancestors 'none'`.
  - HSTS on every environment.
  - `Referrer-Policy: no-referrer` (Preview links to live pages otherwise leak CMS URLs).
  - `Cache-Control: private, no-store` on all CMS and API responses.
  - Sign-out returns `Clear-Site-Data: "cache", "storage"` and does a full document reload.

**SEC-M9 (AD-1, AD-14): no second mutation path in `apps/cms`.**
- *Problem.* AD-12 bans Server Actions only in `apps/site`. Idiomatic CMS code would use Server Actions or Route Handlers that call the API server-to-server with a forwarded cookie. The API's Origin check then either fails or is satisfied by the CMS server forging `Origin`, which moves CSRF trust onto Next.js Host/`allowedOrigins` handling. That is a second CSRF model, which AU-6 forbids.
- *Fix.* `apps/cms` performs no state change server-side: no Server Actions and no mutating Route Handlers. CMS-server-to-API calls are GET-only. The API rejects unsafe methods that do not arrive via the browser path with a browser `Origin`.

**SEC-M10 (AD-8): NDA slug retirement.**
- *Problem.* "Old slugs of live items redirect to the current slug." The Launch Slug field may be used precisely because the auto-generated slug contains a client or employer name. A permanent 301 keeps confirming that URL forever.
- *Fix.* A slug change may be marked "retire without redirect": the old URL returns 404, and the slug stays reserved in `slug_registry`. Name the choice in the Publish Review.

**SEC-M11 (AD-21): backup confidentiality.**
- *Problem.* "Encryption key escrowed offline … never held *only* in CI or the hosting account" implies a symmetric key that is online where the job runs. Compromising the job host then decrypts 30 days of dumps containing:
  - NDA drafts;
  - Argon2 hashes;
  - encrypted TOTP seeds and backup codes;
  - live plaintext session tokens;
  - IPs.
- *Problem.* Where the job runs, and with which production DB credential, is unspecified. If it runs in CI, AD-20's "CI never inherits Production credentials" is breached.
- *Problem.* Media masters (including never-published NDA images) reach the separate provider without client-side encryption.
- *Fix.*
  - Asymmetric encryption: the job holds only the public key; the private key exists only offline (two escrow copies).
  - Define the job's runtime and give it a read-only DB role.
  - Client-side encrypt masters, keeping the hash over plaintext as metadata for BK-INV, or record provider-side encryption as an explicit accepted risk.
  - Exclude or truncate the session table in dumps.

**SEC-M12 (AD-24): render-model public allowlist.**
- *Problem.* Nothing stops Owner-only data from entering bundles: NDA flags, saved-at/saved-from, internal item UUIDs, governance notes, future private fields. Nothing stops pages passing whole render models to client islands, which serializes everything into the public RSC payload. FR-19 forbids "Owner-only data" in any public response.
- *Fix.*
  - Render models are built from an explicit per-type public-field allowlist in `packages/contracts`. Governance and working metadata never enter a bundle.
  - Client islands receive only the fields they render.
  - The public-bundle CI check also greps release output for known private-field markers.

**SEC-M13 (AD-20, AD-12): staging contract.**
- *Problem.* "Production-grade access protection" is undefined. FR-42 requires every unauthenticated staging request to be denied: the CMS sign-in page, the API, and the staging public site. It also requires `noindex`. The reconciler's O3 marker read and the executor must then pass the access layer without weakening it. Staging can hold real NDA content (HO-1), yet staging backups and retention are unspecified.
- *Fix.*
  - Staging sits entirely behind an identity-aware access layer, in addition to Owner auth.
  - Every response carries `X-Robots-Tag: noindex`.
  - Service access uses scoped service tokens, never path or IP exemptions.
  - State whether staging is backed up; if it is, the same AD-21 rules apply.

**SEC-M14 (AD-17): NFR-PRIV-1 enforcement.**
- *Problem.* Only fonts are covered. Evidence rows (Repository, CI, Accessibility, Performance) invite shields.io-style badges, GitHub avatars or embedded images. These are third-party requests that leak visitor IPs.
- *Fix.*
  - Rule: public pages make no third-party requests.
  - The public CSP sets `default-src 'self'` with no remote `img-src`/`connect-src`/`frame-src`.
  - A CI Playwright network-allowlist test on key pages (NFR-PRIV-1's own test).

**SEC-M15 (AD-15, AD-11): executor token semantics.**
- *Problem.* The token is described as "read-only" yet covers status updates and promote-intent. Validity is checked only at exchange: a cancelled or superseded run keeps a working token until expiry.
- *Problem.* An executor-reported failure before promote-intent voids the pending NDA confirmations. A malicious executor still holding the deploy token (SEC-H6) could upload anyway, giving exposure with voided confirmations and no "exposed, not Live" record.
- *Fix.*
  - Call the token "operation-scoped" and list its exact calls.
  - Validate on every call that the operation is non-terminal and that the presenting run holds the lease.
  - Executor-reported failure is a claim, not A4 certainty. Confirmations are voided only after O2/O3 show the release is not production, or after the SP-3 bound.

---

## 3. Low findings

**SEC-L1 (AD-14): cookie scope and DNS.**
- *Problem.* The fallback "host-only without `__Host-`" does not stop a sibling subdomain from tossing a `Domain=` cookie that shadows the session (DoS or fixation attempts). Dangling CNAMEs after the P0 to P1 move enable subdomain takeover.
- *Fix.* Make A3-15 mandatory or host the CMS on a registrable domain without untrusted subdomains. Add a DNS cleanup step to the migration runbook.

**SEC-L2 (AD-14): event and log retention.**
- *Problem.* The Owner asked for "an explicit review of which event metadata is actually necessary", but the spine does not enumerate `security_event` fields. The effective retention of IPs is 90 d plus up to 30 d in backups. Retention of the Better Auth rate-limit table and of host and app logs is unstated.
- *Fix.* List the fields: time, type, outcome, session-ID hash, IP (or /24 and /64 truncation), UA family. Document effective retention including backups. Apply ≤ 90 d to rate-limit rows and app logs.

**SEC-L3 (several): wording overclaims** (see §4).

**SEC-L4 (AD-16): presigned upload constraints.**
- *Fix.* The `incoming/` fallback uses a POST policy with `content-length-range` ≤ the limit, expiry ≤ 5 min, a single key and no public read. A lifecycle rule deletes `incoming/` objects after 24 h.

**SEC-L5 (AD-24, AD-22): static Homepage in the repo.**
- *Problem.* The PRD lets the MVP use "a simple static Homepage". Any copy hard-coded in `apps/site` bypasses the NDA block and lands in a repository that may become public.
- *Fix.* Hard-coded public copy must be Personal or non-sensitive and is covered by the pre-visibility audit.

**SEC-L6 (AD-21): BK-INV verifier credential.**
- *Problem.* Checking the master "in the media backup by key and content hash" requires the primary-side deleter to read the backup account.
- *Fix.* Use a dedicated read-only credential that is distinct from the backup writer.

**SEC-L7 (AD-9): MVP NDA block evaluation point.**
- *Fix.* The MVP block evaluates the *candidate revision's snapshotted governance* at request time and again in the A1 promote-intent transaction. A test covers Save-to-Commercial during Publishing.

---

## 4. Overclaims against Owner instructions

| Spine text | Owner instruction (memlog) | Issue | Fix |
| --- | --- | --- | --- |
| AD-14 "Bootstrap … neither bypasses MFA" | AU-10: "bootstrap, recovery and factor replacement must never bypass mandatory MFA" | False as written (SEC-H1) | Apply the SEC-H1 Rule, then the claim holds |
| AD-14 "generic failure responses" | FR-20 consequence 2; memlog l.28 "two-step flow reveals password validity" | The API-level password oracle is not recorded as a deviation | Record it as an accepted deviation (SEC-H2) |
| AD-12 "promotion to production is a single switch per release"; Prevents "partial public updates" | PB-3: "Do NOT claim full atomicity until validated; DB transaction atomicity does not extend to the CDN" | "Single switch" is unproven until SP-2/SP-3, and SP-3 itself measures "mixed-release observations" | "Promotion uses one host-level switch where SP-2 proves one exists; edge propagation may briefly mix releases (SP-3 bound)" |
| AD-12 "the goal is no access via our infrastructure" | PB-10 | The goal is right but the CDN-cache path is unaddressed (SEC-H3) | Apply the SEC-H3 Rule |
| AD-15 "short-lived, read-only token" | PB-10 "operation-scoped, short-lived, read-only token for that manifest's render models **and** that operation's status updates" | "Read-only" while it writes status | "Operation-scoped" (SEC-M15) |
| AD-22 Prevents "unrecoverable credential compromise" | HO-9 lists four playbooks | Provider accounts and auth-secret consequences are missing (SEC-H8, SEC-M6) | Soften to "credential compromise without a documented recovery path", or complete the inventory |
| AD-18 Prevents "XSS through links or attributes" | FE-9 "NOT described as automatically eliminating XSS" | The Rule body is correct, but the Prevents line reads as a guarantee | "Reduces XSS risk from links and attributes; the renderer remains responsible" |
| AD-14 "immediate revocation on sign-out" | AU-3 | Accurate server-side (with `cookieCache` off), but browser caches still show content (SEC-M8) | Keep, and add `Clear-Site-Data` |

The spine already honours several Owner instructions correctly:

- "No claim of revoking content already public beyond our infrastructure";
- "Deadlock freedom is never claimed";
- "No formal NIST AAL2 claim";
- "framework caching is never accepted as evidence";
- "Live … not every CDN edge".

---

## 5. Coverage check: what the spine already enforces well

| Area | Status | Notes |
| --- | --- | --- |
| Candidate isolation before promotion | Good | Exposure boundary after promote-intent; candidate only in DB and runner; H-ISO-1..3; S3 fallback. Gaps: SEC-H3 (caches), SEC-M1 (bundles) |
| Preview and draft media | Good | Owner-only, `private, no-store`, `noindex`, no path into `apps/site`. Gap: SEC-M8 (CMS-wide headers) |
| CI logs, artifacts and caches | Good | Operation-ID-only inputs, no build artifacts, dependency-only caches. Gaps: SEC-H6, SEC-H7 (test artifacts, identities) |
| MFA context (AM-1) | Strong | Context is application-owned, set by hooks only, fails closed, never upgrades in place, `trustDevice` overridden; SP-A3 has 22 checks. Gap: SEC-H1 |
| Session lifetimes | Good | 24 h absolute native; idle on declared activity only; polling never extends; `cookieCache` off; raw-token test (A3-4) |
| CSRF | Coherent | One model: framework origin check plus our Origin, Fetch-Metadata, JSON and custom-header checks; no token store. Gaps: SEC-M9 (Server Actions), SEC-M3 |
| TOTP replay | Adequately gated | R2 with keyed HMAC and concurrency test (A3-21) |
| NDA binding | Strong | Revision-exact confirmations, review-set token, PENDING until Live, "exposed, not Live" audit, conservative gate, MVP backend 409. Gaps: SEC-M10 (slugs), SEC-M15 (executor-reported failure), SEC-H4 (restore) |
| BK-INV (media) | Strong for media | 72 h plus backup verification plus 26 h freshness pause plus 37 d noncurrent expiry. Gaps: SEC-H5 (DB dumps, overwrite), SEC-M11 |
| Key escrow | Partial | Offline escrow is present. Gap: online symmetric key (SEC-M11) |
| Privacy | Partial | Self-hosted fonts and licence check, client storage limited to locale and theme, 90-day events, minimal-metadata intent. Gaps: SEC-M14, SEC-L2 |
| Repository may become public | Good | Nothing sensitive committed, scanning, history audit before visibility change. Gaps: SEC-H6/H7 (public-repo Actions hardening), SEC-L5 |

## 6. Suggested SP-A3 / SP-2 / SP-9 additions

- **SP-A3**:
  - an unenrolled account plus password without an enrolment token is denied;
  - an enrolled account plus a trusted-device cookie cannot reach TOTP setup;
  - the 2FA lockout escalates and its daily ceiling holds across cold starts;
  - backup-code view is blocked in all contexts;
  - gate path-variant fuzzing through the CMS forwarder;
  - a direct request to the API host with forged XFF is rejected or ignored.
- **SP-2 / SP-3**:
  - a removed media URL, RSC payload and OG image are 404 via the production hostname after purge;
  - cache headers per output class.
- **SP-9**:
  - build and deploy job separation;
  - no deploy secret visible to install or build steps;
  - actions pinned by SHA;
  - OIDC claims checked by ID;
  - fork-network SHA rejected for `code_release`;
  - smoke tests run without Owner credentials.
- **MV-5 restore rehearsal**: the restored lane starts closed; an unknown marker produces `needs_attention`; there is no automatic republish; sessions are revoked.
