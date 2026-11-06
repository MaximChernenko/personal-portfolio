---
title: "Hosting, Environments, CI/CD, Operations and Backups — Round 1 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
---

# Hosting, Environments, CI/CD, Operations and Backups — Round 1 proposal

Proposals **HO-1 to HO-10**.

**Ground rule from Calibration (approved constraint):**
- ~$0/month for development and MVP staging.
- Low-cost production at Launch: prefer $0–10, with $20–30 as an upper *reference*.
- Portable, no avoidable lock-in, simple operations for one developer.

**Spike gates that select providers:**
- **PB-13:** SP-2 isolation, SP-1 latency, SP-3 propagation, SP-8 recovery.
- **Auth:** SP-A1 proxy trust.
- **Frontend:** SP-F1 CSP headers.

This round therefore fixes **requirements, structure and policies**, and turns provider choice into an **evidence-based bake-off** (HO-10). It does not pick winners from marketing pages.

**Free-tier facts below were verified 2026-11-06** from official pages unless marked *(third-party)*. Free tiers change; each is re-checked at selection time.

## HO-1. Environments

| Environment | Purpose | Data | Access |
|---|---|---|---|
| **Local** | Development | Disposable seed data; local PostgreSQL 18 and an S3-compatible emulator (Docker Compose) | Developer |
| **CI** | Tests | Ephemeral PostgreSQL per run (Testcontainers or a CI service, as decided in S4) | — |
| **Staging** | MVP proof (FR-42), then pre-production | Real Owner content may exist, so it gets **production-grade protection**: separate database, bucket, auth secret, keys | Restricted to the Owner (genuine access control, not `noindex`); never the primary domain |
| **Production** | Launch | Live | Public site public; CMS and API behind auth |

- No per-pull-request preview environments: cost and exposure surface without a clear need.
- **Every environment has its own credentials. Nothing is shared between staging and production.**

## HO-2. Component placement: requirements, then candidates (no selection yet)

| Component | Hard requirements (from approved decisions) | Candidates to evaluate | Known facts and risks |
|---|---|---|---|
| **Public static site** | Atomic switch; H-ISO-1..3 (no reachable candidates or superseded releases); per-path headers or another CSP strategy (FE-7); redirect rules (FR-4); custom 404; HSTS; staging access control | Cloudflare (Workers static assets / Pages), Netlify, Vercel | Cloudflare Pages `_redirects`: 2,000 static + 100 dynamic rules; `_headers`: 100 rules (Pages docs). Vercel Hobby: **personal, non-commercial use only** (Terms). Whether a job-seeking portfolio qualifies is **unanswered** (an open community question has no staff reply), so it's treated as a risk. GitHub Pages is **excluded**: no custom headers (NFR-SEC-1) |
| **`apps/cms`** (dynamic Next.js 16) | Node runtime for Proxy and nonce CSP; same origin forwards `/api/*` (AU-2); no shared caching | (a) A container running `next start` (standalone output) on a container host; (b) Vercel (native; same Hobby-terms risk); (c) Cloudflare Workers via an adapter | Cloudflare's docs now point new Next.js apps to **vinext** rather than OpenNext. Next.js 16 support in the Cloudflare adapters is **unconfirmed**: a maturity risk for a security-critical CMS |
| **`apps/api`** (Fastify) | Node 26 (24 fallback); reachable by the CMS origin and the publish executor; tolerable cold start; Argon2/sharp memory (SP-A2, SP-M2) | Container hosts: Google Cloud Run, Render, others; a small VPS (Launch option) | **Cloud Run** free tier: 180,000 vCPU-s, 360,000 GiB-s, 2 M requests/month (request-based billing); scales to zero; needs a billing account; region eligibility to check. **Render** free: spins down after **15 min** idle, **~1 min** spin-up, 750 h/month; "not for production" (Render docs). A one-minute cold start would hurt the CMS and NFR-PUB-1 |
| **PostgreSQL 18** | Real PostgreSQL; `STORED GENERATED`, partial indexes, row locks; backups meeting NFR-REL-3 | Neon; a small VPS (Launch); others | **Neon Free:** 100 CU-hours/month per project, autoscaling to 2 CU, **suspends after 5 min idle (can't be disabled)**, restore window **6 hours** (capped at 1 GB-month of changes); storage 0.5 GB per project (one Neon FAQ says 1 GB; conflicting). PostgreSQL 18 availability **unverified**. **Supabase Free:** pauses after 7 days of inactivity, no backups *(third-party)*: a poor fit for a rarely used CMS. **Render Free Postgres:** expires after 30 days, no backups: excluded |
| **Object storage** (ME-1) | S3-compatible, private, cheap egress, versioning or replication for backups | Cloudflare R2; others | **R2:** 10 GB-month storage, 1 M Class A and 10 M Class B operations/month free; no egress fees (official pricing) |
| **Staging access control** | Genuine authentication for every staging hostname (FR-42, PB-10) | Cloudflare Access (Zero Trust Free: up to 50 users); host-native protection | Coverage of all staging and per-deployment URLs → SP-2 |
| **CI executor** | PB-4/PB-11 requirements | GitHub Actions (candidate) | Free on public repositories; $12/month included usage for private ones. Scheduled workflows are disabled after 60 days without activity in public repositories |
| **Domain + DNS** | One primary domain; staging on a separate hostname | Any registrar; DNS at the edge provider | **The one unavoidable cost:** an annual domain registration (price depends on the TLD; not estimated here) |

## HO-3. Cost envelopes (to be priced in the bake-off, not assumed)

| Envelope | Shape | Trade-offs |
|---|---|---|
| **P0: all free tiers** (staging; possibly production) | Static host free tier + container host free tier + Neon Free + R2 free + Access free | $0 + domain. Cold starts (API and database both scale to zero), free-tier terms and limits, a 6-hour database restore window (so we need our own daily dumps, HO-7) |
| **P1: low-cost production** | Static site stays free; API + CMS (+ optionally PostgreSQL) on one small always-on server or a paid container tier | Removes cold starts; adds patching and TLS (VPS) or a small monthly fee. **No price is quoted until it is verified** |

**Recommendation:**
- Run **staging on P0** throughout the MVP.
- **Decide production at the Launch gate** from measured staging behaviour (cold starts, NFR-PUB-1, reliability).
- Keep every component portable so moving from P0 to P1 is a configuration change, not a rewrite: OCI images, standard PostgreSQL, the S3 API, plain static files.

## HO-4. Packaging

- **`apps/api` and `apps/cms`:** **OCI container images** (Next.js `standalone` output for the CMS), built once in CI and promoted unchanged from staging to production.
- **Why containers:** we choose the Node version (26, or 24 if needed) regardless of host runtime support, and the same image runs on any container host or a VPS.
- **`apps/site`:** plain static files, produced only by the publication pipeline (PB-3).

## HO-5. CI/CD flow

```text
Pull request ─► typecheck · lint (incl. import boundaries, FE-10) · unit · integration (real PostgreSQL)
               · Playwright smoke · axe baseline · dependency audit · secret scan · bundle budget (FE-8)
               → all blocking (NFR-CI-1)

main ─► build images ─► migrate STAGING (expand-only) ─► deploy api ─► deploy cms
     ─► enqueue a "code release" REBUILD operation in the publication lane (apps/site)
     ─► smoke tests on staging
Launch ─► manual approval ─► same images + same migration steps ─► PRODUCTION
```

**Key rule (new, ties to PB-3):** code changes to `apps/site`, `packages/public-ui` or the render model reach the public site **only through the publication lane**, as a rebuild operation. A separate site deploy could race a content Publish and promote a release built from a different snapshot.

## HO-6. Database migrations

- Hand-written SQL (S3), reviewed, run as a **separate CI step before** the app deploy.
- **Expand/contract:** every migration is compatible with the currently running API version, because the API, CMS and publication lane deploy at different moments. Destructive steps (drop or rename) wait for the following release.
- Better Auth schema changes on upgrade are reviewed as generated SQL and committed like any other migration (AU-1).
- Immutable revision bodies are never migrated in place; `schema_version` + upgrade-on-read handles them (DM-8).
- Every migration runs against the integration test suite on a real PostgreSQL in CI.

## HO-7. Backups and restore (NFR-REL-3, NFR-REL-4, ME-7)

| What | How (proposal) | Retention |
|---|---|---|
| Database | Provider point-in-time restore where available (Neon Free: 6 h) **plus** a daily logical dump (`pg_dump`), encrypted before upload, to private object storage | 30 days (proposal) |
| Media masters (Launch) | Daily copy to a versioned backup bucket | 30 days |
| Variants | Not backed up; regenerated from masters | — |
| Encryption key | In the password manager and the CI secret store; never in the repository | — |

- **Placement:** the backup destination should sit with a **different provider or account** from the primary database where practical, so one account problem can't take both.
- **Scheduling honesty:** scheduled CI is best-effort. So the API exposes **backup freshness**, and the CMS Overview shows "Last successful backup: ‹time›" with a warning past 26 hours. Missed backups surface on the Owner's next visit; they are never silently missed.
- **Restore drill before Launch (NFR-REL-4):**
  1. restore the database and masters into a fresh environment;
  2. verify every referenced master exists (ME-7);
  3. regenerate variants;
  4. rebuild the site from the live set.
  
  A restore without its masters fails the drill. The result is documented.

## HO-8. Operations and observability

- **Logs:** structured JSON (Fastify's logger) with **redaction** of passwords, tokens, cookies, TOTP codes and recovery codes (FR-21, AU-11), using the host's log retention.
- **Security events:** in PostgreSQL (`security_event`, 90 days, AU-11).
- **Publication metrics:** already on the `publication` rows (PB-8).
- **Uptime:** an external free monitor on the public site and the API's health endpoint, with email alerts. The health endpoint returns status only.
- **Error tracking (optional, `apps/api` and `apps/cms` only, never the public site):** a hosted service would receive stack traces and request metadata, so it needs PII scrubbing and a privacy check (NFR-PRIV-4 spirit). **Default: logs only**; revisit after the MVP.
- **Runbooks** (short, versioned in the repository, no secrets): publish stuck or `needs_attention`, rollback by rebuild, break-glass auth, restore, rotating each secret.

## HO-9. Secrets and configuration

- Per-environment secrets in the host's secret store and CI *environment* secrets. **Nothing in the repository** (NFR-SEC-3); `.env.example` only.
- **Inventory, each with a rotation procedure:**
  - database credentials;
  - Better Auth secret (versioned `secrets` rotation);
  - TOTP-replay HMAC key;
  - object-storage keys;
  - static-host deploy token;
  - CI OIDC trust configuration;
  - backup encryption key.
- **Pre-commit and CI secret scanning,** so the repository stays safe to make public later. History is reviewed before any visibility change.

## HO-10. Hosting bake-off (SP-H1): how providers are chosen

One evidence-gathering spike, run **together with** SP-2, SP-1, SP-3, SP-8, SP-A1 and SP-F1, against 2–3 shortlisted combinations. It is scored on:

1. **Hard requirements:** H-ISO-1..3; staging access control; CSP delivery option (FE-7); redirect and header limits; Node 26 via container; PostgreSQL 18 availability.
2. **Measured:** cold-start latency (API, CMS, database resume), request-to-Live p50/p95, propagation.
3. **Cost:** at P0 and P1, from current price pages, with usage estimates shown.
4. **Terms risk:** e.g. Vercel Hobby's non-commercial clause.
5. **Lock-in:** what changes if we leave.
6. **Ops load** for one developer.

**Output:** a short selection record with evidence, presented for approval. Only then are providers locked.

**Proposed shortlist to test** (not a decision):

| Option | Static site | Dynamic parts | Database | Storage |
|---|---|---|---|---|
| A | Cloudflare (static assets) + Access | API + CMS as containers on Cloud Run | Neon | R2 |
| B | Netlify | Containers on Render (paid tier, to avoid the 1-min spin-up) | Neon | R2 |
| P1 reference | Cloudflare | One small VPS (API + CMS, Caddy TLS) | Neon or local | R2 |

Vercel stays an alternative if its terms are clarified in writing.

---

## Round 1b — Owner decisions and mechanisms (2026-11-06)

HO-1 to HO-10 are approved as principles (wording in the memlog). Provider selection, exact costs, deployment implementation and runtime fallbacks stay **conditional on SP-H1**.

**Version gates (targets unchanged: Node 26, PostgreSQL 18):**
- **Hosting gates:** Node, a security-supported LTS ≥ 24; PostgreSQL, a supported major ≥ 17. Our schema uses only features available in 17.
- **Write `GENERATED … STORED` explicitly:** PostgreSQL 18 defaults to VIRTUAL when it's unspecified.
- **Avoid 18-only features** (`uuidv7()`, virtual generated columns, `OLD`/`NEW` in `RETURNING`) unless an explicit decision raises the gate.
- **CI runs the integration suite on 17 and 18** while 17 is a possible production version.
- **Any fallback** is recorded explicitly.

**Cost control:**
- Prefer hard spend caps or free plans that stop rather than bill.
- Where only alerts exist, bound exposure technically: `max-instances = 1`, request and concurrency limits.
- The bake-off records the worst-case monthly cost under abuse.

**HO-5 release identity**, frozen at operation start:

| Field | Meaning |
|---|---|
| `op_id`, `kind` | `content` / `code_release` / `repair` |
| content manifest | The exact revision IDs |
| `site_code_ref` | Git commit of `apps/site` + `public-ui` + `contracts` |
| `render_model_contract_version` | What the bundle conforms to |
| render-model bundle | **Materialized** by the API at operation start; immutable JSON in private storage keyed by `op_id` |

**Ordering:**
- **One FIFO lane.**
- **Content and repair operations use `site_live_code_ref`,** the code of the release currently confirmed Live, **never `main` HEAD**.
- **A code release** carries a new commit plus the current live content, and advances `site_live_code_ref` at Live.
- **Code rollback** is a code release of an older commit.
- **Retries** reuse the same bundle and commit.
- **The build validates the bundle's contract version first**, so a mismatch fails before promotion.
- **Deploy order** is `api → cms → code_release`, so the API can already produce the contract the new site expects.

**HO-7 consistency and protection:**
- Each daily run dumps the database **first**, then syncs masters.
- **Deferred physical deletion of masters** (≥ 2 backup cycles; proposal 72 h).
- **Backup bucket:** a separate account or credentials; the backup key can write but not delete; versioning plus retention.
- **Encryption key** escrowed offline in two places.
- **External heartbeat monitor:** alerts by email if there's no successful backup ping within 26 h.
- **Integrity check:** asset rows without objects fail the drill.
