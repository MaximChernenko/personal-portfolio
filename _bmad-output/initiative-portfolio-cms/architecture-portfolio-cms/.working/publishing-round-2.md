---
title: "Publishing, Rendering and Preview — Round 2 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
builds_on: publishing-round-1.md (PB-1..PB-8 approved with conditions, see memlog)
---

# Publishing, Rendering and Preview — Round 2 proposal

Round 2 answers the conditions attached to the Round 1 approvals. New proposals are **PB-9 to PB-13**, plus one small UX handoff (**UX-H5**). Nothing here is locked until approved, and no provider is chosen.

## 1. PB-9 — Authority and reconciliation across the database/CDN boundary

### The core statement

**The database transaction does not extend to the CDN.** There are two systems with two different truths:

| Truth | System of record | Question it answers |
|---|---|---|
| **Intent** | PostgreSQL: publication rows, live pointers, the DB live set | What the Owner approved and what the CMS reports |
| **Fact** | The production marker served on the production hostname (`/…/publish-marker.json` containing the release's operation ID) | Which release is actually public |

No transaction spans both. Consistency is reached by **ordering** (validate before the irreversible step), **write-ahead records** (say what you are about to do before doing it), and **convergence** (a reconciler that compares intent with fact and moves one towards the other).

### Rules

- **A1. Validate before the irreversible step.** Immediately before promotion, a *promote-intent transaction* re-validates every business precondition (RI-4, NDA-1/2, parent live, lane ownership) and records `promoting` with the target release. From that point, PB-5's in-flight rules and the J2 guards block every mutation that could invalidate the operation. The Live transaction's checks become **assertions**, not decisions.
- **A2. Write-ahead.** The executor may promote only after `promoting` is durably recorded. If it cannot reach the API (database down), it does not promote; the operation fails before anything public changed.
- **A3. Live requires both truths.** *Live* is reported only when the production marker shows this operation **and** the Live transaction has committed.
- **A4. Failed requires certainty.** *Publish failed* ("the live site is unchanged") is reported only when the marker shows a different release **and** this operation's release can no longer become production (no promotion pending on the host).
- **A5. Unknown is not failure.** If the marker cannot be read, the operation stays in progress. Past its deadline it becomes `needs_attention`, never a guessed Live or Failed.
- **A6. Direction of convergence.**
  - The marker shows this operation and the assertions hold → **roll forward** (run the idempotent Live transaction).
  - Otherwise → **roll back by rebuilding**: a *repair operation* builds and promotes the DB live set (intent). Repairing never depends on retaining an old release (see PB-10).
- **A7. The lane stays closed while any operation is unresolved,** including `needs_attention`. Only a repair operation may run. The public site stays coherent in the meantime: it serves either the old or the new release, never a mixture produced by us.

Statuses (illustrative): `queued → building → verified → promoting → promoted → live`, plus `failed` and `needs_attention`.

### The six scenarios

| # | Situation | Authoritative | Reconciler result |
|---|---|---|---|
| 1 | Production switched; database unavailable | **Fact** (production serves the release); intent recorded `promoting` beforehand (A2) | When the database returns: marker = this operation → Live transaction (roll forward). Until then the CMS is unavailable anyway; nothing claims Live |
| 2 | Production switched; a final business precondition fails | **Intent** (the DB live set) | Prevented by A1. If it happens anyway (a bug or manual DB edit): repair operation rebuilds the DB live set, the operation becomes `failed`, and `needs_attention` remains until the marker shows the repair release |
| 3 | DB shows the old live pointer while the public site serves the new revision | Expected transient state `promoted` between A2 and A3 | Live transaction runs on the next observation. The CMS says Publishing… (not Live); see UX-H5 for exact copy |
| 4 | Rollback attempted, cannot be verified | Neither, yet (A5) | `needs_attention`; the lane stays closed (A7); the reconciler retries the marker check; the Owner can start a repair operation from the Overview |
| 5 | Executor crashes between promotion and confirmation | **Fact**, read by the API itself | The lease expires; the reconciler reads the marker: this operation → roll forward; previous release and nothing pending on the host → `failed`; unreadable → A5 |
| 6 | CDN propagation: clients see different releases briefly | Fact as observed from the API's vantage point | Cannot be prevented by the database. "Live" means "the production hostname serves the marker from the API's vantage point", not "every edge worldwide". Each response comes from one release; different visitors may see different releases for the host's propagation time (measured in SP-3). HTML is served with revalidation headers; hashed assets are immutable |

### Deadlines without an always-on process

A 15-minute automatic timeout **cannot be enforced without an always-on process**, so it is not proposed. Deadlines are **evaluated lazily**: an operation is treated as expired *when it is next observed* after its deadline. Observations happen on:

1. executor callbacks;
2. the CMS polling an in-progress operation (the Owner is normally watching);
3. any CMS request (throttled);
4. API start;
5. optionally, a scheduled CI run. This is **best-effort**: GitHub disables scheduled workflows in public repositories after 60 days without repository activity.

A stuck operation never harms the public site (A7). Its only effects are a closed lane and a stale CMS status until the next observation.

## 2. PB-10 — Candidate isolation (critical security issue)

### Threats

| ID | Threat |
|---|---|
| T1 | Candidate reachable at its own deployment URL **before** promotion |
| T2 | Failed candidate **stays** reachable at its immutable URL |
| T3 | **Superseded** releases stay reachable after promotion. This is broader than candidates: an Unpublished item, or text redacted for NDA reasons, would live on at an old deployment URL (FR-19, FR-31) |
| T4 | Build output, CI logs, inputs or caches expose content or secrets (especially if the repository is public) |
| T5 | The snapshot endpoint or deployment credentials are misused |

**`noindex` is not access control.** It asks well-behaved crawlers not to index a page. Anyone holding the URL can still read it, and URLs leak through logs, referrers, chat previews and browser history.

### What free tiers offer (verified 2026-11-06; to be tested, not trusted)

- **Vercel Hobby:** Standard Protection (Vercel Authentication) is included and protects preview and generated deployment URLs; production custom domains stay public. Community reports describe cases where protection did not apply as expected.
- **Cloudflare Pages:** an optional Access policy restricts *preview* deployment URLs. It does not cover the `*.pages.dev` domain or custom domains unless configured separately. Whether old *production* deployment hash URLs are covered is unconfirmed. Deleting deployments is documented through Wrangler.
- **Conclusion:** protection exists on some free tiers, but its coverage of every URL that serves a release is provider-specific and unproven. It is a capability to **test** (SP-2), not an architecture to rely on.

### Options

| | S1. Host-protected non-production deployments | **S2. Verify in the runner, then upload straight to production; purge superseded releases** | S3. Private release store + tiny router | S4. Small server, private release folders, atomic symlink switch |
|---|---|---|---|---|
| How | Keep Round 1's verify-on-deployment-URL, behind the host's auth | The candidate never exists on the host before promotion. Verification runs against the built files on the CI runner (served locally). After Live, superseded releases are deleted | Releases uploaded to private object storage; an edge router serves only the release the pointer names; old releases are unreachable by construction | Classic release folders; the web server serves only `current` |
| T1 | Depends on host coverage | ✓ Never uploaded before promotion | ✓ | ✓ |
| T2 | Depends on coverage + deletion | ✓ Never uploaded | ✓ | ✓ |
| T3 | Depends on coverage | Requires a host where non-canonical URLs can be disabled/protected **or** superseded releases deleted promptly | ✓ By construction | ✓ |
| Cost | $0 | $0 | ~$0 on edge free tiers | Not $0 (small VPS), plus patching and TLS |
| Portability | Low | Medium–high (two host properties) | Medium (the concept ports; the code is edge-specific) | High |
| Ops | Low | Low | Medium (router, headers, redirects in code) | Medium–high |
| Rollback | Re-promote | **Rebuild** the DB live set (repair operation); no old release is kept | Pointer flip | Symlink flip |

**Recommendation: S2 as the baseline, S3 as the fallback** if SP-2 finds no suitable free host. S4 is noted for the Hosting step, where it could also host the API at Launch.

### What S2 changes in PB-3

`Request → Freeze → Build → **Verify (in runner)** → Promote-intent (A1/A2) → Promote (upload to production) → Confirm (production marker) → Live → Purge superseded releases`

- This still satisfies the approved "complete build staged before production promotion": the complete build is staged and verified in the runner, not on a public URL.
- Host configuration (headers, redirects) can only be checked after promotion. A failure there triggers a repair operation (A6).
- **Rollback by rebuild** is slower than a pointer flip (about one build), but needs no retained release that might carry withdrawn or redacted content. For a single owner, the rare slower rollback buys a smaller exposure surface.

### Host requirements added for the Hosting step

- **H-ISO-1:** Uploading a release does not make it reachable anywhere until it is the production release, or the only other URL it gets is behind genuine authentication.
- **H-ISO-2:** Superseded and failed releases can be deleted via API or CLI, or every non-canonical URL is behind genuine authentication.
- **H-ISO-3:** The production hostname is the only public origin for public content. Staging is entirely behind authentication (FR-42), including any per-deployment URLs.

### Build, CI and credential protection (also answers PB-4's security questions)

- **Assume the repository may be public.** Then workflow logs and run inputs are publicly viewable. Therefore:
  - no content is ever printed to logs;
  - nothing secret goes in run inputs (dispatch carries only the operation ID);
  - build output is never uploaded as a CI artifact.
- **No content in CI caches.** Cache dependencies only. The Next.js build cache may contain fetched or rendered data, so it is **not cached** unless SP-1 proves it contains no content.
- **Executor identity:** the job proves who it is with the CI provider's short-lived OIDC identity token (GitHub Actions supports this). The API validates issuer, audience, repository, workflow file, ref and environment, and checks that this run holds the operation's lease. Only then does it issue an **operation-scoped, short-lived, read-only token** for that manifest's render models and that operation's status updates. No long-lived API secret lives in CI.
- **Deployment credentials:** a host token restricted to deploying this one site, stored as a CI *environment* secret, available only to the publish workflow on the protected branch, never to pull-request workflows.
- **Snapshot contents:** live revisions plus this operation's candidate only (PB-6). The candidate is already Owner-approved for publication, checklist included. That reduces the harm of exposure, but FR-19 still forbids it before Live.
- **Runner disk:** GitHub-hosted runners are ephemeral virtual machines. Self-hosted runners are out of scope.

## 3. PB-11 — Executor validation answers (PB-4 conditions)

| Question | Answer | Status |
|---|---|---|
| How does a sleeping API dispatch? | It doesn't need to: dispatch happens inside the Owner's Publish request, so the API is awake | Design |
| How does it receive events? | The executor calls the API back (waking it if needed); correctness never depends on callbacks: the reconciler can *pull* the CI run status and the production marker | Design |
| Outbox after a crash? | The outbox row stays `pending`; the next observation (§1 list) dispatches it. Duplicate dispatch is harmless: the lease lets only one run claim the operation | Design |
| Scheduled CI reliable? | **No**: best-effort, and disabled after 60 days of inactivity in public repositories. It is a backstop, not the recovery mechanism | Verified (GitHub docs) |
| Operation-scoped snapshot access? | OIDC exchange → operation-scoped token (PB-10) | Design; SP-9 tests it |
| Credentials and candidate content protected? | PB-10 rules | Design; SP-9 |
| 15-minute timeout enforceable? | Not automatically; lazy deadlines (§1) | Design |
| Free-tier limits, queue delays, cost? | GitHub Free: $12/month of included usage for private repositories (≈2,000 standard Linux minutes, my calculation); standard runners free for public repositories. **Queue delay unmeasured** | SP-1 measures |

No queue product and no permanent worker are introduced.

## 4. PB-12 — FR-12 locale-less URLs under static export

**Requirement:** a URL without a locale serves the remembered manual choice if there is one, otherwise English. An explicit locale URL always wins. Never redirect on browser language. No API, no Proxy, no server cookies.

| | **L1. Client-side, in `<head>`** | L2. Host-level cookie-conditioned redirect | L3. Locale-less stub pages |
|---|---|---|---|
| How | Every locale-less URL is a full static **English** page. A tiny inline script in `<head>` runs before the body renders: if a stored choice says Ukrainian, `location.replace()` to the same page under `/uk/`. The Language Switch stores the choice | The host redirects `/work/x` to `/uk/work/x` when a `locale=uk` cookie is present, otherwise to `/en/work/x` | Locale-less URLs are empty pages that redirect by script |
| Stored preference respected | ✓ | ✓ | ✓ |
| No JavaScript | English: correct (nothing could have been stored without JS) | ✓ | ✗ Blank page |
| Flash of the wrong language | None in practice: the script runs before the body is parsed. SP-7 verifies | None | Blank flash |
| Back button | `replace()` adds no history entry | ✓ | Varies |
| SEO | Crawlers store nothing → English, no redirect. `rel=canonical` → `/en/…`; hreflang alternates; sitemap lists only `/en/` and `/uk/` URLs (FR-40) | Clean, but CDN caching needs `Vary: Cookie` | Soft redirects; weak |
| Portability | **Any static host** | Host-specific syntax; some hosts lack cookie conditions on static redirects | Any |
| Precedent in this product | Same technique FR-38 already needs ("never the wrong theme first") | — | — |

**Recommendation: L1.** Store the choice as a first-party cookie (a strictly necessary preference). That keeps L2 open as a later, optional host optimization. The visible fallback is the English page with the Language Switch, so nothing is hidden. Exact URL shapes belong to the Frontend step.

## 5. UX-H5 — Copy precision during Publishing… (small handoff)

The current draft copy, "Publish requested. The live site has not changed yet.", becomes untrue during scenario 3, when the site has switched but the Live transaction has not committed.

Proposed wording for the UX update: **"Publish requested. Not confirmed live yet."** Add a `needs_attention` presentation ("We couldn't confirm what the live site shows. [Check again] [Rebuild live site]") on the item and the Overview.

## 6. PB-13 — Spike plan, carried into the implementation plan

The spike runs early in the MVP, before the full pipeline is built. **Exit criteria decide the conditional items in §7.**

| ID | Spike | Exit criterion |
|---|---|---|
| SP-1 | **Latency**: request→Live with step timings (CI scheduling, cache restore/install, snapshot, build, verify, upload, promote, confirm); p50/p95 over ≥ 20 staging publications | Data recorded; NFR-PUB-1 kept or a reasoned PRD adjustment proposed |
| SP-2 | **Isolation** on each candidate host: are upload, failed, superseded and per-deployment URLs reachable unauthenticated? Can they be protected for free or deleted via API/CLI? | H-ISO-1..3 met (S2) or fallback to S3 |
| SP-3 | **Switch and propagation**: promote→marker visible; mixed-release observations; repair-operation duration | Propagation bound documented |
| SP-4 | **Version skew**: client-side navigation across a release switch, with and without code changes, under static export | Acceptable (hard reload) or a mitigation chosen |
| SP-5 | **Open Graph images** under static export, including Ukrainian glyphs | Works, or a pre-generation fallback |
| SP-6 | **Preview parity**: DOM equality plus visual and functional checks: tokens, Dark/Light, EN/UK and fallback, fonts, images, interactivity, responsive | Harness exists and runs in CI |
| SP-7 | **Locale routing L1**: no flash, Back behaviour, no-JS, crawler view | L1 confirmed or L2 chosen |
| SP-8 | **Failure drills**: kill the executor at each step; database down after promotion; repair operation; NFR-REL-1 drill (API and database stopped) | Every scenario in §1 reaches its stated result |
| SP-9 | **CI security**: OIDC exchange, no content in logs, artifacts or caches, credentials scoped | Checklist passes |

SP-6 and SP-8 then become permanent test suites, together with the PB-5 concurrency test (Save during Publishing stays Pending Changes after Live).

## 7. Classification

### 7.1 Architectural principles: approved, or proposed for locking now

**Approved:**
- Static public delivery independent of CMS/API/DB (PB-1, AD-1 constraint).
- The AD-1 amendment: deployables and package boundaries (PB-2).
- Directional pipeline; immutable candidates; frozen manifests; one lane; operation IDs; working copy kept on failure; pointer after verified delivery (PB-3).
- Durable operation records, outbox, leases, bounded retries, reconciler, no queue product or worker (PB-4 concepts).
- In-flight matrix + UX-H4 (PB-5).
- Separate authenticated Preview + parity checks (PB-6).
- Static/dynamic separation; no ISR or Cache Components in `apps/site` (PB-7).
- Measurement method (PB-8).

**Proposed now:**
- Intent-vs-fact authority, rules A1–A7, lazy deadlines (PB-9).
- No publicly reachable candidate or superseded release; S2 baseline with S3 fallback; rollback by rebuild; build/CI/credential rules (PB-10).
- Executor answers (PB-11).
- L1 locale routing (PB-12).
- Spike plan (PB-13).
- UX-H5.

### 7.2 Implementation mechanisms: conditional on hosting capabilities

- Direct-to-production upload semantics and per-deployment URL behaviour (H-ISO-1..3).
- Deletion of superseded releases, or protection of non-canonical URLs.
- Whether a retained, protected previous release may speed up rollback.
- Headers and redirects file formats; custom 404 handling.
- Propagation behaviour; HTML cache headers per host.
- CI provider specifics (OIDC claims, environment secrets, dispatch API).
- L2 cookie redirects, if ever wanted.

### 7.3 Risks requiring the early spike

SP-1 latency, SP-2 isolation, SP-3 propagation, SP-4 version skew, SP-5 Open Graph images, SP-7 locale flash. SP-6, SP-8 and SP-9 are risks that also become permanent tests.

### 7.4 Decisions that cannot be locked without evidence

- Final NFR-PUB-1 value (SP-1).
- S2 vs S3, and therefore the hosting provider (SP-2).
- Final rollback mechanism (SP-2/SP-3).
- Final executor (CI vs an alternative), if SP-1 shows unacceptable queue delays.
- Version-skew mitigation (SP-4).
- Whether the Next.js build cache may be cached (SP-1/SP-9).

## 8. Does the workflow need more Publishing rounds?

No further rounds are needed. If PB-9 to PB-13 are approved, the Publishing step closes with:
- the principles locked as `AD`s;
- the §7.2 and §7.4 items recorded as **Deferred with revisit conditions** (the spike exit criteria);
- the spike carried into the implementation plan.

Reopening this step is warranted only if a spike fails its exit criterion in a way the fallback doesn't cover.
