# Personal Portfolio Simplification: proposal for Owner decision

Date: 2026-12-09. Branch: `chore/portfolio-simplification`. Status: **approved by the Owner on 2026-12-09 with the clarifications below, and applied;** merged as 2f12cca (PR #46), main CI 48369426786 green. This file is the decision record; the rules themselves now live in the canonical documents (PRD change log 2026-12-09, EXPERIENCE.md change note, architecture "Simplification 2", CLAUDE.md "Delivery workflow", `definition-of-done.md`, `tickets.toml`). Sections 1–9 below are the proposal as approved, kept unchanged.

Progress (2026-12-10): **M1 Staging usable reached.** 4.1 is done (PR #47, d3e51d9) and 9.15 is done (PRs #48 and #49, 15d57ac; `main` CI 48631562155 green with the called `deploy-site`); the first site runs proved Access, headers and 404s on staging (`docs/staging-checklist.md`). Two checklist rows tagged M1 belong to later stories: NFR-REL-1 (9.12) and the rate-limiting half of proxy trust (7.4). F11 (extensionless 404 paths answer 200 on Pages) is deferred to 18.1. Next on the critical path: M2, starting with 7.1.

Progress (2026-12-11): **M2 half done.** 7.1 is done (PR #50, ccc5c47; `main` CI 48864766940 green: 0007 applied, API deployed with the auth configuration, `deploy-site` and smoke passed); the Owner signed in on staging with password and a real authenticator app (`docs/staging-checklist.md`, "Owner auth configuration"). The rest of the M2 exit (CLI rotation exercised on staging, cookie, CSRF, throttling and logging checks on the real origin) is 7.4. Next on the critical path: 7.4.

Progress (2026-12-13): **M2 Secure Owner auth reached.** 7.4 is done (PR #51, a21271d; `main` CI 49141081548 green, with 0008 applied, the API deployed, and `deploy-site` and smoke passed), so the Owner Authentication epic is complete. Staging checks on the real origin passed (`docs/staging-checklist.md`, "Auth on the real origin" and "Proxy trust and client IP"):
- cookie attributes;
- CSRF 403s;
- throttling keyed on the trusted client IP;
- a backup-code sign-in;
- TOTP re-enrolment and backup-code rotation through the CLI.

8.1 carries the `CSRF_HEADER` handoff on its ticket entry. Next on the critical path: M3, starting with 8.1. 11.7 is also ready and must be done before any real content is entered.

## Owner approval (2026-12-09)

All five decisions (D1–D5), the S5 changes, the story dispositions, the roadmap and the documentation rules are approved, with these clarifications. Where each now lives:

- **D1 Publishing.** Every production deployment path shares one serialization mechanism and builds current authoritative content; a re-run of an old workflow run must not overwrite a newer release with stale artifacts (the deploy job's version and ancestry check, the simplest safe mechanism; no return to the earlier orchestration); the CMS distinguishes content not yet deployed (including a failed dispatch, which sends no GitHub email) from a deployment in progress or failed; Live is confirmed against the deployed version, never a workflow conclusion; the build job never holds deploy credentials; NFR-REL-1 is checked at milestones, not claimed from static hosting. No latency campaigns, automatic recovery infrastructure or publishing spikes. → AD-10, AD-11; PRD FR-29, NFR-PUB-1; stories 9.15, 9.12; `docs/staging-checklist.md`.
- **D2 Authentication.** Option A (fixed 12-hour sessions, no idle timeout). Framework mechanisms for hashing and credential management wherever practical; the admin CLI stays small and is not a second auth framework. MFA, signed secure sessions, revocation, CSRF, rate limiting, TOTP replay protection and atomic backup-code consumption are preserved. **A backup code plus the password grants an ordinary Owner session**, an accepted change to the recovery model. The 3.1 recovery finding is addressed by design but **not verified** until 7.1 shows the forbidden factor-management endpoints and the existing TOTP secret unreachable over HTTP. Only the relevant SP-A3 findings carry forward, as focused integration tests. → AD-14, AD-15; PRD FR-20..FR-23, FR-27; stories 7.1, 7.4; `deferred-work.md` 3.1 entry.
- **D3 CMS topology.** Static CMS served by Fastify on the API origin; separate CMS deployment, forwarding layer and V3 removed; proxy trust and host configuration verified during implementation; private data, API operations, previews and private media protected by server-side authorization (noindex is not access control); static-export routing and public-ui client rendering resolved in the CMS and Preview stories without lowering the public site's quality. → AD-1, AD-13, AD-14, AD-20; stories 4.1, 8.1, 8.8.
- **D4 Content model.** The public experience is preserved: complete Work index, individual Project pages, substantial case studies, separate ADR URLs, Experience and Skills pages, bilingual support and the approved visual identity; the simpler storage must not force a poorer presentation. NDA handling fails closed; approval binds the exact immutable revision and covers sensitive nested content and media; the existing Publish block and export protection stay until their replacement is implemented and verified. Only referenced, authorized media enter public builds; previously published media stay under the emergency-removal requirements. The V1 removal failure and V2 limits stay explicit; the timeboxed removal drill on the production-relevant configuration, with narrowly scoped purge and deployment credentials, is required before NDA-sensitive material is published; removal safety is never promised without evidence. → AD-4, AD-8, AD-9, AD-11, AD-12, AD-16, AD-18; PRD FR-4..FR-11, FR-24, FR-35, FR-37; stories 13.1, 13.2, 14.1, 14.2, 15.1, 15.2, 16.1, 19.3.
- **D5 Backlog and workflow.** 27 is the current roadmap, not a quota: split a story only when it genuinely helps implementation or review. One session per ordinary story; no mandatory refinement; no separate Plan session or intermediate Owner approval without a material unresolved decision; routine implementation choices are the agent's; one focused review, with more only for a concrete significant risk (a high-risk label alone never triggers a multi-session workflow); deterministic tests over long experiments; no new spikes unless unavoidable; explicit Owner approval before every merge; the CI optimization unchanged; short Owner Learning Summaries; effort tracking entirely optional, no three-story tracking exercise, estimates are not commitments. → CLAUDE.md "Delivery workflow", `definition-of-done.md`.
- **Documentation.** One home per fact; no repetitive epic, initiative, memlog or contribution-log entries for ordinary decisions; history and evidence preserved without rewriting; no migration project or new governance. → `definition-of-done.md` "Documentation".
- **Roadmap retains** the Work index (story 13.2, with deferred findings F2–F5) and the planned final Homepage visual refinement with production typography, mobile composition and reflow (story 17.2).

**Applied differences from the proposal text below:**
- Story 9.20 was moved into epic 19 as **19.3** (`tickets.py move`), because it must follow 12.1 and 19.1 and epic 9 precedes both; it now precedes 19.2.
- §5's "Recommendation: record hours for the first three stories" is withdrawn (D5).
- §6's CLAUDE.md text was applied in an expanded form that carries the clarifications above.
- Final board: 134 entries, 36 done, 71 dropped, **27 planned** (`tickets.py status`, 2026-12-09).


Labels used below: **Fact** means read from the repository or git. **Estimate** means my judgement, with the basis stated.

---

## 0. Step 0: repository safety (read-only)

The brief's Step 0 describes an earlier state. The repository has moved on since it was written.

| Item | Finding |
|---|---|
| V2 experiment | **Fact:** closed early by Owner Decision on 2026-12-09 and merged in PR #45 (`c55844f`), with main CI green. The scheduler is disabled, the Pages project and Access app are deleted, both tokens are revoked (401 confirmed) and the scratch repo is deleted, per the V2 evidence record. I did not query Cloudflare or GitHub again. The harness and the gitignored `v2-harness/.state/` ledger are present locally. |
| `story/2-2-v2-publish-visible` | **Fact:** merged and deleted. There is no running checkout to protect. |
| Story 3.1 closure `dca75d0` | **Fact:** already on `origin/main`, through PR #45. `closure/3-1-sp-a3-done` is deleted. |
| CI optimization closure `a553918` | **Fact:** already on `origin/main`. Nothing to duplicate. |
| Simplification branch | **Fact:** `chore/portfolio-simplification` is at `1649393`, which is `origin/main` (`c55844f`) plus the V2 closure commit. That commit becomes the first, separate commit of the eventual PR. `closure/2-2-v2-done` points at the same commit and is redundant. |
| Worktree | **I did not create one.** The reason for isolating the work, an active V2 checkout, no longer exists, and the main checkout is clean on the right branch. |

---

## 1. Executive summary

The project now has **36 done, 30 dropped and 53 active backlog entries**, plus **8 Launch epics (13–20) not yet sliced** (Fact, `tickets.py status`). The project's own estimate puts the remaining work at about **570–1,000 h** (Estimate, from `implementation-plan-estimate.md` §9 less the completed entries). That estimate already says the 300–400 h goal "is not credible for the current PRD scope".

The biggest sources of unnecessary complexity, in order of cost:

1. **Publication was designed as a distributed system.** Remaining are a Decide step, a lazy check, an hourly cron, a 3-retry cap, a 2 h dead-man alert, the `site_build` log, `host-observe` visibility derivation, the version/ancestry check, a removal record with a 30-minute "act now" state, and the V2 scenario port and 20-run latency campaign. That is 16 active entries across epics 9 and 12. **V2 showed** that GitHub Actions setup dominates latency (p50 136 s) and that GitHub cron is best-effort (11 of 34 slots fired). The 1-minute target and the automatic catch-up machinery both rest on assumptions the evidence does not support.
2. **Owner authentication is built like a multi-user identity platform.** There are three security contexts (enrolment, recovery and owner), a web enrolment-token flow, a restricted recovery context, step-up rules, idle timeout with a heartbeat, a `security_event` table with retention, layered throttling with distributed-attack test suites, a separate regression-suite story, and drills. That is 12 entries in epic 7 plus 3 in epic 8 and the V3 spike. The **Story 3.1 recovery finding is itself caused by this complexity**: the recovery context's allowlist leaks the TOTP secret.
3. **The Launch content model has five content types with cross-type rules:** Case Study, Public ADR (with global numbering), Experience Entry, Profile and Homepage, plus parent-live chains, cross-type dependency protection, a WYSIWYG editor (Tiptap) and four Launch spikes (SP-F4, SP-5, SP-M1..M3). The estimate makes this the largest single cost driver, at 145–250 h.
4. **Process overhead.**
   - 51 of the 53 active entries still need a refinement pass (`refine = true`, Fact).
   - 38 are tagged high risk, so under DoD item 5 each also needs an independent second review.
   - Every done story ran the `full` route.
   - Since 2026-11-08 git shows **96 `docs` commits against 26 `feat` commits** (Fact).
   - About 3.4 MB of planning Markdown sits beside about 37.6k lines of product code and tests (Fact).
5. **Each decision is recorded in many places.** For example, the Better Auth 1.7.29 pin was written into AD-14 (several places), the Stack and Gate rows, epic 3, epic 7, entry 7.1, the top-level `tickets.toml` and three memlogs, about ten places for one version number (Fact, from the 3.1 record).

**Proposal in one line:** keep the stack, the CMS, the themes, the EN/UK support and the security floor. Replace the custom publication, auth and content mechanisms with platform defaults. Turn the 53 active entries plus 8 unsliced epics into **27 vertical-slice stories to Launch**, and run each story in one session.

**Effect (Estimate):**
- remaining effort falls from about 570–1,000 h to about 320–590 h (−42 to −44 %), on the same estimating basis;
- remaining entries fall from 53, plus the unsliced Launch epics, to 27 stories;
- Claude Code usage per story should fall well below today's level, because most refine, plan and review sessions and most documentation closures go away. I cannot measure this, because no usage data exists in the repository.

---

## 2. Product and architecture simplifications

### S1. Publication: transaction plus one serialized deploy workflow (Owner decision D1)

| Today (AD-10, AD-11, AD-12, epic 9) | Proposed |
|---|---|
| `site-sync` with Decide, Build and Deploy jobs; dispatch, lazy check, hourly run and Retry now | **One `deploy-site` workflow** with two jobs. The build job holds no deploy credential; the deploy job runs only `wrangler`. It is triggered by `workflow_dispatch` (Publish, Unpublish or Rebuild) and by the main pipeline. |
| Version/ancestry check before promotion, plus the accepted check-to-promotion race | **A GitHub `concurrency` group (no cancel)** serializes whole runs, and every run builds the latest export, so an older build cannot overtake a newer one. The race and the check go away. |
| 3-retry cap, 2 h dead-man alert, `site_build` log, `auto_rebuild_enabled` | **No automatic retries.** A failed run sends GitHub's own failure email. The CMS shows the status and a **Rebuild site** button. No log table and no flag. |
| Visibility derived through the `host-observe` credential; Live, Updating, Not confirmed and Failed | **Status from the latest run after the item's version:** Updating, Live (the deploy job has verified `version.json`) or Update failed, with Rebuild. The GitHub dispatch token, which is needed anyway, reads the run status. No host credential is held by the API. |
| Cache policy per output type, purge, superseded-deployment clean-up, version-skew mitigation | The Pages `_headers` cache policy. The deploy job **deletes superseded deployments** (the V1 safeguard) and purges the custom-domain zone. Version skew is handled by a full reload on a chunk-load error. |
| NFR-PUB-1: about 1 minute (V2 missed it, p50 136 s) | **Revised:** "normally on the site within about 5 minutes; the CMS shows the status". It is not a gate. Run durations are recorded, with no measurement campaign. |
| NFR-REL-1 drill, V2 scenario regression suite, 20-run latency (9.13) | NFR-REL-1 holds by construction (a static site on Pages). One manual check goes in the milestone checklist. Deterministic workflow tests cover the risky configuration. |

- **Benefit:** epics 9 and 12 drop from 16 entries to 4 stories, roughly 40 h less. The pipeline shrinks to one workflow file, a dispatch call and a status read.
- **Trade-off:**
  - A lost dispatch, or a failed run, is no longer retried automatically. The Owner sees "Updating" or "Failed" in the CMS, gets GitHub's failure email and clicks Rebuild.
  - This changes the MVP capacity-rule floor from "durable catch-up with capped retry and alert" to **"detected, shown and alerted, with a one-click rebuild"**.
  - For one Owner who publishes occasionally, I judge that adequate.

### S2. Owner authentication: CLI-managed credentials, minimal web surface (Owner decision D2)

| Today (AD-14, AD-15, epic 7) | Proposed |
|---|---|
| Enrolment over the web with CLI-issued enrolment tokens, plus an enrolment context | **The admin CLI does all credential management:** create the Owner, set the password, enrol TOTP (QR in the terminal), generate or rotate backup codes, revoke sessions, and the post-restore steps. It runs in a trusted environment. Break-glass uses the same CLI. |
| Security contexts `enrolment`, `recovery` and `owner`, with per-context allowlists | **One fail-closed MFA stamp** per session, written only by our after-hook on TOTP or backup-code verification (the A3-1..A3-3 property). A **fixed allowlist of Better Auth endpoints** over HTTP: sign-in, verify TOTP, verify backup code, sign-out and get session. Everything else returns 404, including `enable`, `disable`, `get-totp-uri` and backup-code generation or viewing. `trustDevice` is refused. |
| Restricted recovery: backup code, then re-enrol, rotate and revoke | **A backup code is a single-use second factor at sign-in.** Replacing a factor is done by the CLI. **This resolves the 3.1 finding:** no web session can read the TOTP secret or change factors. Today's design lets someone with the password and a backup code re-enrol their own TOTP, which is a takeover. The proposal contains that holder to one session with no factor changes, which is stronger containment. |
| Step-up re-authentication (7.9) | **Removed.** No sensitive credential operation is left on the web. |
| 24 h absolute plus 30-minute idle, with declared activity routes, a heartbeat and a warning dialog | **Option A (recommended):** a 12 h absolute session (native expiry with refresh off), no idle timeout, and immediate sign-out revocation. **Option B:** 30-minute sliding idle through native `expiresIn`/`updateAge` plus a 24 h absolute cap checked from `createdAt`, about 2–4 h more, without the declared-activity and heartbeat machinery. |
| In-place re-authentication dialog (8.10, FR-27) | On a 401, the editor keeps its content and shows "Session expired: sign in again (new tab), then Save". That still meets FR-27's "content survives". |
| TOTP replay guard (R2) with HMAC and claim keys (7.11 extras) | **Keep the guard,** keyed by (user, TOTP time step) with a TTL purge. No code value is stored, so no HMAC key is needed. The A3-21 property stays. |
| Layered throttling, distributed-attack suites, alerts, `security_event` table | Better Auth's rate limiter, enabled with database storage, plus the framework's 2FA lockout and correct client-IP trust. **Structured log events** replace the table, which needs no retention job. One per-IP test and one lockout test. Alert emails are deferred. |
| Argon2id with the SP-A2 cost measurement | **Better Auth's default password hashing** (scrypt per its documentation; confirm at implementation). No measurement spike. |
| 7.11 permanent suite, 7.12 drills, 7.13 staging verification | The A3-1..A3-4, A3-20, A3-21 and A3-22 checks become **7.1's ordinary integration tests**, written once. A version change must pass them. One short staging check covers the cookie attributes, CSRF through the real origin and client IP. |

- **Kept:** MFA on every session, server-side authorization with fail-closed policies, the export credential separated from Owner routes, CSRF (`trustedOrigins`, Origin/Sec-Fetch checks, a custom header and JSON-only bodies), the HttpOnly/Secure host-only cookie, replay protection, throttling, no email recovery, the exact version pin, and logs with no secrets.
- **Trade-offs:**
  - Lost authenticator plus no laptop means the Owner waits for a trusted machine. Backup codes still allow sign-in in the meantime.
  - Option A removes the idle timeout: an unattended unlocked device keeps a session for up to 12 h. I have not checked how this maps to ASVS 5.0 L1; check it in the Launch security self-assessment.
  - This **reopens AD-14**, which AD-14 itself reserves to the Owner.

### S3. CMS served as a static app from the API origin (Owner decision D3)

- **Proposal:** `apps/cms` builds as a Next.js static export, and Fastify serves it (`@fastify/static`) on the same origin as `/api/*`.
- **Benefits:**
  - one deployable instead of two, and no CMS OCI image;
  - no CMS-origin `/api` forward (4.7);
  - no V3 proxy spike (2.9): cookies are same-origin and there is a single proxy hop at the host;
  - simpler local development.
- **Preview** fetches the render model from an owner-only, no-store API route and renders it client-side with `public-ui`. The parity test compares that DOM with the static page.
- **Trade-offs:**
  - No server rendering in the CMS, which one admin does not need.
  - Dynamic routes in a static export are awkward, so query parameters or client routing are used.
  - Whether `public-ui` renders cleanly client-side is confirmed in 8.8.
- **If rejected:** keep the current topology and verify the forward inside 4.1. Do not run a separate spike.

### S4. Launch content model: two types instead of five (Owner decision D4)

| Today (FR-5, FR-8, FR-9, FR-11, FR-24, AD-7, AD-8, AD-18) | Proposed |
|---|---|
| Separate Case Study and Public ADR types, each with a parent, parent-live publish rules, global ADR numbers and cross-type dependency protection | **A Project with optional case-study sections** (problem, role, architecture, evidence links) and **ADR sections numbered within the case study**. Each ADR still gets **its own URL** (`/work/<slug>/adr/<n>`), generated from the same document, so the parent-live rule holds by construction. |
| Profile and Homepage singletons, plus independently published Experience Entries | **One Profile singleton:** identity, experience entries with Employer Disclosure, skills, education and contacts, published as a unit. The Homepage reads from it. |
| Tiptap WYSIWYG (SP-F4) on the AD-18 schema | **A Markdown subset** (headings, lists, links, code, emphasis and images), parsed to the stored AD-18 schema on Save, edited in a textarea with Preview. No raw HTML, so XSS stays closed by the renderer. (Estimate option A.) |
| Media: SP-M1..M3, restrict-on-reference delete, object-version retention | Upload, validate, strip metadata and produce WebP variants with sharp, store in a private bucket, copy into builds, and include in the nightly backup. Size and dimension limits are enforced. **No media delete in v1**: orphans are harmless. |
| NDA: recursive sensitivity, review-set tokens, authorized vs visible | A sensitive flag plus the **8-item checklist at Publish**, recorded against the revision ID and the checklist version. With a flat model, sensitivity is no longer recursive. |
| SEO: SP-5 OG spike, per-item Slug change with redirects | Build-time OG images with a static fallback, inside the story. **Slug change is deferred**, and slugs stay frozen. |

- **Benefit:** about 90–150 h less across epics 13–16 and 18 (Estimate). Unpublish and Delete become trivial, because there are no inbound references.
- **Trade-offs:**
  - ADR numbers are per case study, not global.
  - Experience entries cannot be unpublished one by one; the Owner edits and republishes the Profile instead.
  - There is no WYSIWYG editor.
  - This needs PRD wording changes to FR-5, FR-8, FR-9, FR-11, FR-24 and LR-2 ("2–3 ADRs" stays).

### S5. Smaller changes inside the existing decisions (no separate decision needed)

- **Hosting:** pick the API host (Cloud Run or Render, both on the existing shortlist; Neon for PostgreSQL) **inside 4.1**, by deploying to it. There is no separate decision-record ticket. Production uses the same providers on a custom domain, so the "V1-style production host check" goes away.
- **Staging protection:**
  - the static site sits behind Cloudflare Access (V1-verified);
  - the API and CMS origin are protected by Owner auth, noindex and no public links, the same as production;
  - deviation from FR-42's "every origin denies unauthenticated requests": the CMS sign-in shell is reachable. It holds no data.
- **Backups:** one story covering managed backups, a nightly encrypted `pg_dump` (plus media) to separate storage, a heartbeat ping, offline key escrow, and a CLI `post-restore` step that bumps `db_epoch`, revokes sessions and raises `content_version`. After restore, the Owner rebuilds manually, and one timed restore is rehearsed. AD-21's targets are unchanged.
- **Removal safety (V1 R3 FAILED; V2 AC 4 not run):**
  - Kept as a Launch blocker. Before any NDA-sensitive content goes public, 9.20 runs **one timeboxed drill**: an Access path block on stale assets, a custom-domain purge and deletion of old deployments.
  - If the drill fails, NDA-sensitive items stay unpublished until a safe mechanism exists. Removal safety is never claimed without that evidence.
- **Removed outright:** the commit-mismatch notice (9.14), contract-typed CMS mocks (auth now comes before the CMS), and the PostgreSQL 17 CI job once staging confirms PostgreSQL 18 (AD-3's existing condition).

---

## 3. Disposition of every active entry (53)

"→ X" names the surviving story that absorbs the entry's still-needed scope.

| ID | Title (short) | Disposition | Note |
|---|---|---|---|
| 2.9 | V3 proxy trust + Argon2id | **Remove** | Unnecessary under S3. Hashing uses the default (S2). If D3 is rejected, it becomes a staging check in 4.1 |
| 2.11 | Host decision record | **Merge → 4.1** | The API host is chosen in 4.1's plan, with Owner approval |
| 4.1 | Provision staging | **Keep (host)** | Staging API (+ CMS) via the main pipeline |
| 4.2 | API image by digest | Merge → 4.1 | |
| 4.3 | Staging access protection | Merge → 4.1 / 9.15 | Access on the site (9.15); auth and noindex on the API/CMS (S5) |
| 4.4 | HTTPS, HSTS, headers, 404 | Merge → 9.15 / 4.1 | Pages `_headers`; API headers |
| 4.5 | Main workflow: migrate, deploy, smoke | Merge → 4.1 | |
| 4.6 | Secret inventory + rotation runbook | Merge → 4.1 / 11.7 | One table in 4.1; rotation steps in the ops runbook |
| 4.7 | CMS origin forwards `/api` | **Remove** (D3) | Same origin. If D3 is rejected, it merges into 4.1 |
| 7.1 | Better Auth, bootstrap CLI | **Keep, simplify (host)** | Admin CLI, MFA sign-in, endpoint allowlist, stamp, replay guard and the A3 tests |
| 7.2 | Tracer: password + TOTP | Merge → 7.1 | |
| 7.3 | Security-context gate | Simplify → 7.1 | Fixed allowlist plus one stamp; export-credential separation kept |
| 7.4 | Session lifetimes, sign-out | **Keep, simplify (host)** | Option A or B (D2), CSRF, throttling, logs, staging auth check |
| 7.5 | CSRF | Merge → 7.4 | |
| 7.6 | Backup codes, restricted recovery | Simplify → 7.1 | Backup code as a second factor; rotation by CLI; resolves the 3.1 finding |
| 7.7 | Security event log | Simplify → 7.4 | Structured log events, no table |
| 7.8 | Layered throttling + alerts | Simplify → 7.4 | Framework limiter and lockout; alerts deferred |
| 7.9 | Step-up rules | **Remove** | Nothing sensitive is left on the web |
| 7.11 | SP-A3 regression suite, pin guard | **Replace** → 7.1 tests | Written once as integration tests; findings 1–16 triaged in 7.1 and 7.4, where several (2, 9, 12, 15) dissolve |
| 7.12 | Break-glass + recovery drills | Simplify → 7.4 | One CLI rotation and one backup-code sign-in on staging |
| 7.13 | Staging verification of AD-14/15 | Merge → 7.4 | Only the rules that need real infrastructure |
| 8.1 | CMS shell + mocks | **Keep, simplify (host)** | No mocks; adds sign-in and the project list |
| 8.2 | Project list | Merge → 8.1 | |
| 8.3 | Editor, Save, unsaved protection | **Keep (host)** | Adds validation display and the expiry banner |
| 8.4 | Accessible validation display | Merge → 8.3 | |
| 8.5 | Conflict handling (412) | **Keep (host)** | Adds Pending Changes and Discard |
| 8.6 | Pending Changes + Discard UI | Merge → 8.5 | |
| 8.8 | Preview | **Keep (host)** | Adds the parity test |
| 8.9 | Reduced parity suite | Merge → 8.8 | DOM equality plus one visual snapshot (the capacity rule's own example) |
| 8.10 | In-place re-authentication dialog | Simplify → 8.3 | Expiry banner; content kept |
| 8.11 | Real-session e2e + staging run | **Replace** | Playwright against the real API in each story; staging run in the milestone checklist |
| 8.12 | Sign-in, enrolment, recovery screens | Simplify → 8.1 | Sign-in only (password, then TOTP or backup code) |
| 9.9 | Dispatch, `site_build`, derived visibility | Simplify → 9.12 | Dispatch and run status; no log table |
| 9.11 | Cache, purge, clean-up, version skew | Merge → 9.15 | |
| 9.12 | CMS Publish flow, status, Retry | **Keep (host)** | Publish, status and Rebuild site |
| 9.13 | Staging verification, latency, regression | **Replace** | Milestone checklist; run durations recorded; no 20-run campaign |
| 9.14 | Commit-mismatch notice | **Remove** | |
| 9.15 | site-sync build job, Verify gates, scan | **Keep (host)** | `deploy-site` workflow: build, gates and scan, deploy, verify, clean up |
| 9.16 | Deploy job, ancestry check, promotion | Simplify → 9.15 | Concurrency group replaces the check; post-deploy verify kept |
| 9.17 | Preflight | Merge → 9.15 | The first run with an empty live set checks Access, headers and 404s |
| 9.18 | Catch-up: Decide, lazy, hourly, cap, dead-man | **Remove** (D1) | Status plus Rebuild plus GitHub failure email |
| 9.19 | Failed-release + rollback runbooks | Merge → 11.7 | One short ops runbook; no guard tests (no flag) |
| 9.20 | Emergency takedown + drill | **Keep (Launch)** | Runbook plus one drill on stale assets, before NDA content goes live |
| 11.7 | Managed backups | **Keep (host)** | Adds the dump, heartbeat, key escrow, post-restore CLI, rehearsal and ops runbook |
| 11.1 | Encrypted dump + heartbeat | Merge → 11.7 | |
| 11.4 | Key escrow + restore procedure | Merge → 11.7 | |
| 11.6 | Post-restore procedure | Simplify → 11.7 | CLI step; manual rebuild |
| 11.5 | MV-5 restore rehearsal | Merge → 11.7 | One timed restore, kept |
| 12.1 | Unpublish transaction + removal record | **Keep, simplify (Launch host)** | Unpublish and Delete (API and CMS); the workflow verifies 404s for removed paths |
| 12.7 | Removal verification + states | Simplify → 12.1 | No 30-minute timers; run status shows verified or failed |
| 12.3 | Guarded Delete | Merge → 12.1 | Flat model: refused only while published |
| 12.4 | Unpublish/Delete in the CMS | Merge → 12.1 | |
| 12.5 | Staging verification: removal | Merge → 12.1 / 9.20 | |

Epic 3 (`epic-auth-validation`) has nothing active left, so mark it done. Epic 2 keeps its two done spikes, with `gate_status` unchanged.

### New Launch stories (epics 13–20 have no entries today)

| ID | Story | Replaces |
|---|---|---|
| 13.1 | Profile singleton (identity, experience, skills, education, contacts) on a generic content lifecycle; CMS form; Preview | Epic 13 types |
| 13.2 | Identity-first Homepage, full header and contacts, Experience and Skills pages | Epic 13 site |
| 14.1 | Rich text: Markdown subset to the AD-18 schema; renderer; editor textarea with Preview | SP-F4, Tiptap |
| 14.2 | Case-study sections and numbered ADR sub-pages on Project; evidence links and labels | Epic 14 types and rules |
| 15.1 | Media upload and processing (validate, strip, WebP variants, private bucket), alt text in the CMS | Epic 15, SP-M1/M2 |
| 15.2 | Media in builds and Preview; media in the nightly backup | Epic 15, SP-M3 |
| 16.1 | NDA checklist at Publish, recorded per revision; replaces the MVP block | Epic 16 |
| 17.1 | Light theme, no-flash toggle, Preview theme parameter | Epic 17 |
| 17.2 | Responsive (320/360/desktop) and motion polish across all page types | Epic 17 |
| 18.1 | Metadata, canonical and hreflang, sitemap and robots, Person JSON-LD, OG images | Epic 18, SP-5 |
| 18.2 | Translation status, Tier-2 indicators, incomplete-Tier-1 Publish warning | Epic 18 |
| 19.1 | Production: custom domain, production DB and Pages project, manual approval, uptime monitor | Epic 19 |
| 19.2 | Launch checks: perf (multi-run) and link gates, ASVS L1 self-check, provider MFA checklist, Git-history secret audit, manual a11y pass, accessibility statement, DB+media restore drill | Epic 19 |
| 20.1 | Launch content entry and translation (Owner content work starts now, in parallel) | Epic 20 |
| 20.2 | Launch sign-off: gates rerun on real content; LR-1..LR-5 | Epic 20 |

---

## 4. Backlog counts

| | Current | Proposed |
|---|---|---|
| Active entries, MVP epics (2, 4, 7, 8, 9, 11, 12) | **53** (Fact) | **12** surviving hosts |
| ...of which spikes | 2 | 0 (one timeboxed drill inside 9.20) |
| ...still needing refinement | 51 (Fact) | 0 by default |
| Launch epics 13–20 | 8 epics, unsliced | 15 new stories |
| **Stories to Launch** | 53 + unsliced Launch | **27** |
| Technical MVP (edit, preview, publish on staging) | 53 entries incl. epic 12 | **9 stories:** 4.1, 9.15, 7.1, 7.4, 8.1, 8.3, 8.5, 8.8, 9.12 |
| Launch scope after the MVP | epics 13–20 | 18 stories: 11.7, 12.1, 9.20 and the 15 new |
| Deferred until after Launch | — | Listed below |

**Remaining effort, on the project's own estimating basis** (Estimate; story effort only; current = §9 figures less the completed entries, pro rata):

| Area | Current | Proposed |
|---|---|---|
| MVP epics 2, 4, 7, 8, 9, 11, 12 | 195–341 h | 86–156 h |
| Launch epics 13–20 incl. learning | 375–665 h | 235–430 h |
| **Total** | **≈ 570–1,006 h** | **≈ 321–586 h (about −43 %)** |

Most of the cut is in publication, auth and the content model. Themes, bilingual content and launch content are cut least.

**Schedule:**
- On that basis, Launch is 26–47 weeks away at 12.5 h/week, so **spring 2027 needs about 13–24 h/week**.
- The calendar suggests the basis is pessimistic for AI-assisted work. Epics 1, 5 and 6 (estimated 103–180 h) plus three spikes (34 h of caps) were done between 2026-11-09 and 2026-12-09.
- The effort log has one row, so I cannot tell whether that reflects more hours or overestimated work.
- **Recommendation:** record one hours figure for each of the first three stories, then reforecast once.

**Deferred until after Launch:**
- web credential management (password, TOTP and backup codes in the CMS);
- the idle timeout, under option A;
- step-up re-authentication;
- security alert emails and anomaly detection;
- automatic publication catch-up;
- media delete and orphan clean-up, AVIF and a public media bucket;
- per-item Slug change with redirects;
- global ADR numbering, and separate Case Study and ADR types;
- independent Experience Entry lifecycle;
- WebAuthn, error tracking, INP field data and analytics (all already deferred).

**Removed:**
- V3/SP-A1/SP-A2;
- the host decision record ticket;
- the SP-M1..M3, SP-5 and SP-F4 spikes;
- the V2 scenario port and latency campaign;
- the commit-mismatch notice;
- the CMS mocks;
- `security_event`, `site_build`, `auto_rebuild_enabled`, the enrolment token, the recovery context and the `host-observe` credential.

---

## 5. Implementation sequence and critical path

| Milestone | Stories, in order | Exit |
|---|---|---|
| **M1 Staging usable** | 4.1 (host choice, API and CMS image, Neon, migrations, smoke, secrets table), then 9.15 (`deploy-site` to Pages behind Access, with an empty live set) | The pipeline deploys API, CMS and site; the first site run proves Access, headers and 404s |
| **M2 Secure Owner auth** | 7.1, then 7.4 | Owner signs in with MFA through the staging origin; A3 tests in CI; CLI rotation exercised on staging |
| **M3 CMS connected (Technical MVP)** | 8.1, then 8.3, 8.5, 8.8, and 9.12 | Edit, Save, conflict, Preview, Publish, status and Rebuild on staging. Then **11.7** before any real content is entered |
| **M4 Complete portfolio** | 14.1, then 13.1 and 13.2, then 14.2, then 15.1 and 15.2, then 16.1, then 12.1 and 9.20; 17.1, 17.2, 18.1 and 18.2 interleaved after 13.2 | All Launch content types, themes, SEO and removal safety on staging |
| **M5 Production Launch** | 19.1, then 19.2, then 20.1 (entry), then 20.2 | LR-1..LR-5 signed off on production |

- **Critical path:** 4.1 → 7.1 → 7.4 → 8.1 → 8.3 → 8.5 → 9.12 → 13.1 → 14.2 → 16.1 → 12.1/9.20 → 19.1 → 19.2 → 20.2.
- **External-wait risk** sits only in 4.1 (accounts, and an API host never verified) and 19.1 (domain). Start the Owner's account setup for 4.1 at once.
- Launch content writing (20.1) has no dependencies, so it can start now outside the CMS.
- **Sequencing changes from today:**
  - auth comes before the CMS screens, so no mocks are needed;
  - staging comes first, because the API host is the biggest unverified external risk;
  - Unpublish and Delete move to Launch, before production content;
  - backups attach to "before real content" instead of waiting on epic 9.

---

## 6. Proposed workflow (CLAUDE.md and definition-of-done.md)

**Replace CLAUDE.md "BMAD stories" with "Delivery workflow":**

```markdown
## Delivery workflow

- Default: one session per story. Read the story's tickets.toml entry and the ADs it names, write a
  short plan in the plan file (scope, acceptance criteria, test plan, risks; about one screen),
  implement, run the gates per "Local verification", run one `bmad-build` review (quick), fix
  material findings, open the PR. Stop for the Owner at the PR, or earlier only for a scope,
  security, cost, architecture or UX trade-off.
- Use refinement, a separate Plan session, or a thorough or independent review only for auth,
  migrations that touch existing data, deploy credentials or backups, or when the plan exposes an
  open trade-off.
- A spike only for uncertainty that cannot be settled safely inside the story in about 2 h;
  timebox 4 h; prove it in product code where possible, not in a disposable harness.
- Documentation per story: the plan file (with a short Owner Learning Summary) and the ticket
  status. Edit a PRD requirement or an AD in place only when the story changes it. Do not append
  decision notes to epic, initiative or memlog files.
- Done: merged with green CI and the Owner's approval. Keep implemented and verified distinct for
  properties that need real infrastructure; record those in docs/staging-checklist.md, run at
  milestones M1, M3 and M5.
- Effort tracking is optional: one hours figure per story in effort-log.md when the Owner gives it.
```

**Other CLAUDE.md edits:**
- *CI scalability, "Growth":* replace "Record the PR and main CI times of each story" with "Review CI times at each milestone".
- *Git, closure:* closure becomes "set the plan to `done` with the merge commit", one line, in the next story PR. No CI-evidence or contribution-log block.
- Everything else stays: Local verification, the CI gates, commit rules, "BMAD workflows never commit", and Owner merge approval.

**definition-of-done.md:** keep the three verification classes, item 4 (nothing sensitive), item 8 (honest status) and the Learning Summary. Shorten:
- item 2: test levels as in the "CI scalability" rules;
- item 5: one review; an independent pass only for the categories above, which is about 5 of the 27 stories instead of 38 high-risk entries;
- item 7: the contribution log only for significant AI-vs-Owner decisions.

`tickets.toml`: default `refine = false`. The CLAUDE.md and DoD changes are proposed here, not applied.

---

## 7. Owner decisions needed before applying

1. **D1 Publication model (S1).** Accept a single serialized deploy workflow, status plus Rebuild, and GitHub failure email in place of automatic catch-up. Revise NFR-PUB-1 to "normally within about 5 minutes, status shown, non-gating". Restate the capacity-rule floor. **Recommended: yes.**
2. **D2 Auth model (S2).** Accept CLI-only credential management, one MFA stamp, backup code as a second factor (resolving the 3.1 finding), no step-up, and default hashing. **Also choose the session option: A (12 h absolute, no idle timeout; recommended) or B (30-minute sliding idle plus a 24 h cap).** This reopens AD-14.
3. **D3 CMS topology (S3).** Accept a static CMS served by the API on one origin. **Recommended: yes.** If not, the current proxy topology is verified inside 4.1.
4. **D4 Launch content model (S4).** Accept Project with case-study sections and numbered ADR sub-pages, one Profile singleton, Markdown-subset rich text, no media delete in v1, and the flat NDA checklist. Accept the PRD wording changes to FR-5, FR-8, FR-9, FR-11, FR-24 and LR-2. **Recommended: yes.**
5. **D5 Backlog and process package.** Approve the 27-story backlog and the merges, removals and deferrals in §3–4; move epic 12 to Launch; adopt §6 and the documentation rules in §9. **Recommended: yes.**

Not a decision, but a flag: **Launch in spring 2027 is not assured.** On the conservative basis it needs about 13–24 h/week. Calibrate after three stories.

---

## 8. Files to update after approval (one pass, no historical rewrite)

| File | Change |
|---|---|
| `CLAUDE.md` | §6 |
| `_bmad-output/initiative-portfolio-cms/definition-of-done.md` | §6 |
| `prd-portfolio-cms/prd-portfolio-cms.md` | Dated §0.1 change-log entry. NFR-PUB-1; FR-29 and FR-31 status wording; FR-22, FR-23 and FR-27 (D2); FR-5, FR-8, FR-9, FR-11, FR-24 and LR-2 (D4); §6.1 floors and the MVP/cuttable list. PRD-H6 and PRD-H7 closed: H7 needs the Owner's FR-35 wording, now folded into 16.1 |
| `ux-portfolio-cms/EXPERIENCE.md` | Dated change note plus targeted edits: visibility and removal statuses, sign-in only (no enrolment or recovery screens), expiry banner instead of the re-auth dialog and idle warning, content types |
| `architecture-portfolio-cms/architecture-portfolio-cms.md` | Rewrite only AD-10, AD-11, AD-12 (clean-up and purge), AD-13 (Preview topology; D5 notice removed), AD-14, AD-15 (holders and credentials), AD-20 (deployables), AD-21 (post-restore), AD-22 (secret inventory and monitoring), AD-23 (host status). If D4: AD-7, AD-8 and AD-18. Also Validation Gates, Deferred, the capacity rule, one "Simplification 2" row in Owner Decisions, and Open Handoffs |
| `initiative-portfolio-cms.md` | One dated Decision line and a pointer to this proposal |
| `tickets/tickets.toml` | Epic 3 done; epic 12 milestone set to Launch; epic descriptions and `after` for 4, 7, 8, 9, 11, 12 and 13–20 |
| `tickets/epic-{4,7,8,9,11,12}/tickets/tickets.toml` | Mark the merged, removed and replaced entries dropped (`tickets.py mark`); rewrite the host entries' descriptions and `verify`; `refine = false` |
| `tickets/epic-{13..20}/tickets/tickets.toml` (new) | The 15 Launch entries |
| `tickets/epic-*/epic-*.md` (2, 4, 7, 8, 9, 11, 12, 13–20) | Description, Requirements and Done-when only, where scope changed |
| `epic-publishing-hosting-validation/tickets/spike-sp-a1-sp-a2-…`, `spike-host-decision-record-…` | Status set to dropped, with a one-line reason |
| `deferred-work.md` | Freeze-header line. The 3.1 recovery entry is marked "resolved by design in 7.1 (D2)" once 7.1 lands |
| `implementation-plan-estimate.md` | Add §10 Baseline v3 (the table in §4) |
| `docs/contribution-log.md` | One entry for this simplification (LR-2 material) |
| `docs/staging-checklist.md` (new) | The milestone verification list (external gates, drills, manual checks) |
| Claude memory files | Collapse the per-story closure notes into one status note |

**Left unchanged:** memlogs (frozen, not edited), `.working/` and review files, evidence records, done tickets and plans, README CI sections, workflows and code.

---

## 9. Documentation rules going forward

- **One home per kind of fact:**
  - requirements: the PRD;
  - architecture decisions: the AD text, edited in place, with git as history;
  - backlog and status: `tickets.toml` plus plan frontmatter, which the tooling needs;
  - story detail, story decisions and verification: the plan file;
  - external evidence: an `evidence/` record only when a real-infrastructure gate ran.
- **Stop:**
  - appending Decision or Source-conflict notes to epic and initiative files;
  - memlog appends;
  - per-story contribution-log completion blocks;
  - per-story CI timings;
  - copying version pins or thresholds into several documents. Name them once, in the AD or `package.json`, and link to them.
- **No migration project.** Superseded text gets a one-line "replaced by" pointer only where a reader would otherwise act on it.
