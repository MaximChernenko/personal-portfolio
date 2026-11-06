---
title: "Publishing, Rendering and Preview — Round 1 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
---

# Publishing, Rendering and Preview — Round 1 proposal

Decisions here are **proposals PB-1 to PB-8**. Nothing is locked until the Owner approves it. No provider is chosen: where a decision depends on a host capability, it is stated as a **host requirement** for the Hosting step.

## 0. What this step must satisfy

| Source | Requirement |
|---|---|
| NFR-REL-1 | Published pages load with CMS, API and database stopped. Framework caching is not evidence (AD-1 constraint). |
| FR-29 | *Publish requested* ≠ *Live*; Live only once actually public; sync or async failure leaves the previous live version and the Draft/Pending Changes unchanged; **visitors never see a partially published item**. |
| NFR-PUB-1 [VALIDATE] / OQ-2 | Change public within 1 minute (provisional). |
| FR-28 / OQ-6 | Preview through the same public components; Owner-only; noindex; excluded from shared caches; never changes the public site. |
| FR-19 | No public page, asset or response contains non-live content or Owner-only data. |
| FR-31 | After Unpublish, public URLs return not-found in every locale. |
| FR-4, FR-40, FR-42 | Slug redirects; sitemap of live, available pages; staging restricted and non-indexable. |
| DM-16 (J1) | Dependent page set accounted for; open questions listed in §9. |
| DM-17, DM-19 | RI-2..RI-4 and NDA-1..NDA-3 hold across asynchronous delivery. |
| UX (EXPERIENCE.md) | Publishing… / Publish failed statuses; in-flight action matrix cells marked "Architecture (OQ-2)". |
| Constraints | Free-first (~$0 dev/staging; lowest practical cost at Launch); portable; simple ops for one developer; background execution model undecided until now. |

## PB-1. Public delivery model

| | A. Next.js server + on-demand revalidation (ISR) | **B. Whole-site static export per publication, immutable deployment, atomic switch** | C. Incremental artefacts + edge manifest switch | D. Full Next.js build per publication on a managed Next platform |
|---|---|---|---|---|
| How it works | Pages rendered by a running Next server from API data; Publish calls `revalidateTag`/`revalidatePath`; pages regenerate on next request | Publish builds the whole public site as plain files from a frozen content snapshot, uploads them as a new deployment, verifies it, then switches production to it | A worker renders only the dependent page set into versioned object storage; an edge function maps URLs through a manifest and the manifest pointer flips | Public routes prerendered at build, CMS routes dynamic, all in one deployment; each Publish redeploys the app |
| NFR-REL-1 | ✗ Depends on the framework cache; a fresh instance, cache eviction or redeploy needs the API | ✓ Page views touch only static files | ✓ | ✓ for prerendered pages, but public delivery shares a deployment with the CMS |
| Dependent set atomic | ✗ Per-page regeneration; stale-while-revalidate | ✓ Whole site switches at once (host property to verify) | ✓ via manifest, custom-built | ✓ (platform) |
| Live verification | Hard: regeneration is lazy | ✓ Deployment marker file | ✓ | ✓ |
| 1-minute risk | Low | **Unmeasured**: full build per publish | Low | Unmeasured, plus platform queue |
| Preview | Draft Mode, same app | Separate dynamic surface (PB-2) | Separate | Draft Mode, same app |
| Portability | Medium (needs a Node host) | **High**: any static host meeting the host requirements | Low (edge runtime + KV specific) | Low–medium (platform runtime; Adapter API helps) |
| Cost | Always-on server, or visitor cold starts on a free sleeping host | Likely $0 (static hosting + CI free tiers) | ~$0, more moving parts | $0 on hobby tiers, subject to their terms |
| Ops for one developer | Low–medium | Low–medium (pipeline + reconciler) | High (router, manifest, garbage collection, RSC payload correctness) | Low |

**Recommendation: B.** It is the only option where NFR-REL-1 and "no partially published item" follow from the delivery mechanism itself rather than from cache behaviour, and it stays portable. Its real risk is build time (PB-8). **C is the migration path** if full rebuilds cannot meet the target: PB-3's operation model stays the same; only the build step changes. D is the honest runner-up: simpler (one app, Draft Mode Preview), but it couples public delivery to the CMS runtime and to one platform.

## PB-2. Web tier shape (consequence of B)

Static export cannot contain dynamic routes, cookies, Draft Mode, Proxy or Server Actions (verified, Next.js docs, updated 2026-08-09). The CMS and Preview therefore need a second, dynamic build.

| | **2a. Two Next.js apps + shared public UI package** | 2b. One app, two build targets |
|---|---|---|
| Shape | `apps/site` (static export, public routes only), `apps/cms` (dynamic: CMS UI + Preview), `packages/public-ui` (page compositions, components, tokens) | One `apps/web`; route files filtered per target (e.g. `pageExtensions`) |
| NFR-PERF-3 (no CMS code on public pages) | Enforced structurally: `apps/site` cannot import CMS modules (dependency rule, lintable) | Relies on build-config discipline |
| Learning clarity | Clear | Build trickery |

**Recommendation: 2a.** This refines AD-1's wording, not its invariant: AD-1 named "a web app (public site, CMS UI, Preview)"; it becomes "a web tier of two deployables sharing one public UI package". The API remains the sole database owner; public views still need no API or database. **Needs your explicit approval as an AD-1 amendment.**

## PB-3. Render models and the publication pipeline

**Render model location.** The API builds render models (DM-15's shared builder lives in the API's domain layer as a pure module). Both apps only render: `model → public-ui components`.
- Site build: fetches the render models for one publication snapshot.
- Preview: fetches one render model built from the item's saved working copy plus the current live revisions of everything else (PUB-REF-2 parity).
- One builder + one component set is the basis of FR-28; the equality test (PB-6) is the proof.

**Operation lifecycle** (one `publication` row per Publish or Unpublish; statuses illustrative):

```text
queued ─► building ─► deployed (not production) ─► verified ─► promoted ─► live
   │          │              │                         │            │
   └──────────┴──────────────┴─────────────────────────┴──► failed  └─► (rollback) ─► failed
                                                                     └─► needs_attention (rollback unconfirmed)
```

1. **Request transaction (API).** Preconditions: If-Match `edit_version`, NDA review token (NDA-1/2), parent live, validation. Then: immutable candidate revision; first-publish slug and ADR number reserved; candidate references (RI-3); NDA confirmations stored **pending, bound to the operation** (NDA-3); publication row `queued`; dispatch record (outbox). Commit. Respond `202` with the operation ID; UI shows Publishing….
2. **Lane.** At most one operation delivers at a time, site-wide. Publish and Unpublish share it. Single owner, so throughput is not a concern; it removes racing promotions.
3. **Snapshot.** When the operation starts, the API freezes its manifest: the exact revision IDs that will be public (current live set ± this operation). Revisions are immutable, so the build is deterministic and retry-safe.
4. **Build.** The executor fetches render models for the manifest with an operation-scoped, short-lived, read-only token; builds the static export; emits host config (FR-4 redirects, locale root redirect, security headers, staging noindex), sitemap, custom 404, and a publish marker containing the operation ID.
5. **Upload as a new immutable deployment, not production.**
6. **Verify on the deployment's own URL:** marker matches; the item's URLs return 200 in each locale (404 for Unpublish); the dependent page set (PUB-REF-4) returns 200. Smoke checks, not a crawl.
7. **Promote** atomically, after recording the previous production deployment for rollback.
8. **Confirm on the production hostname:** marker matches.
9. **Live transaction (API):** RI-4 revalidation; live pointer advances; candidate → live references; pending NDA confirmations become effective; working copy cleared only if `edit_version` is unchanged since the request; first-publish facts finalized; status `live`.

**Failure semantics.**

| Failure point | Public site | Result |
|---|---|---|
| Steps 1–6 | Unchanged; nothing was promoted | `failed`; candidate references, pending confirmations and never-public reservations released; working copy kept (FR-29) |
| Steps 7–8 | Possibly switched | Roll back to the recorded previous deployment, verify, then `failed`. If rollback cannot be confirmed: `needs_attention`, shown on the Overview |
| Step 9 (e.g. database unreachable) | Already shows the new version | Stays `promoted`; the reconciler retries the idempotent Live transaction. CMS keeps showing Publishing… (truthful: not yet confirmed) |

**Pointer timing.** The live pointer advances **after** production is confirmed. Between steps 7 and 9 the public site is seconds ahead of the database; the reverse never happens. NDA-3 holds because the Owner's confirmations exist (pending, bound to the operation) before anything becomes public.

**Business preconditions cannot fail at step 9 by design:** J2 guards, the lane, and PB-5's in-flight rules block everything that could invalidate an operation after its request. If one fails anyway (a bug), the operation becomes `needs_attention`, never silently Live.

## PB-4. Executor and background execution

| | **E1. CI job dispatched by the API** | E2. Host build hook | E3. Build inside the API process | E4. Dedicated always-on worker |
|---|---|---|---|---|
| Sleeping / serverless API | ✓ Job runs independently; API only orchestrates | ✓ | ✗ Suspension kills long jobs; a full Next build exceeds typical free-tier memory | ✓ |
| Verify-before-promote, rollback on our terms | ✓ Explicit steps | ✗ Hidden in the platform | ✓ | ✓ |
| Cost | $0 within free minutes | $0 within build quotas | $0 but infeasible | Paid, always-on |
| Lock-in | CI-specific workflow file (portable concept) | Host-specific | — | — |

**Recommendation: E1**, with Postgres as the durable source of truth:
- **Outbox:** dispatch intent written in the request transaction; sent after commit; retried. A crash between commit and dispatch leaves a visible, recoverable row, not a lost job.
- **Lease:** the job claims its operation by compare-and-set (`queued → building`, lease expiry, attempt count). A duplicate job finds the claim taken and exits.
- **Idempotency:** the operation ID is the key everywhere: dispatch, deployment tag, promote (no-op if already production), Live transaction (no-op if already live).
- **Reconciler:** runs on API start, on CMS requests (throttled), and on a scheduled CI trigger that also wakes a sleeping API. For each operation past its lease it asks: what does production's marker say, and what does the executor report? Then it drives the operation to `live` or `failed`.
- **Retries:** bounded automatic retries for transient infrastructure steps *within* one operation. A failed operation is never automatically re-run; [Try again] creates a new operation and, for NDA-sensitive content, a new checklist (FR-37).
- **Cold starts:** the Owner is active when publishing, so the API is normally awake. A callback that arrives while it sleeps wakes it; the added latency is measured (PB-8).

## PB-5. In-flight semantics (closes the UX "Architecture (OQ-2)" cells)

| Action on the item while Publishing… | Proposal | Why |
|---|---|---|
| Save | ✓ | Updates the working copy only. The candidate revision is already frozen. After Live: *Published with Pending Changes* if saved after the request; on failure: the edits stay as the Draft/Pending Changes |
| Preview | ✓ last saved | Already in UX |
| Publish | ✗ | Already in UX |
| Discard Pending Changes | ✗ "Publishing is in progress. Wait for the result." | Discarding while the candidate goes live would be misleading |
| Unpublish, Delete | ✗ same reason | Prevents operations racing the lane |
| Other items | Their Publish queues in the lane and shows Publishing… immediately | Copy already says "The live site has not changed yet." |

**State block updates in place** by polling the operation status while Publishing… is shown. Past the target it keeps Publishing… plus elapsed time; the reconciler's hard timeout (proposal: 15 minutes, provisional) resolves it to Live or failed.

**New UX gap (proposed handoff UX-H4).** Under B, Unpublish is also asynchronous (a rebuild without the item), so it needs an operation status ("Unpublishing…"). EXPERIENCE.md defines only Publishing…. Alternative: flip the state immediately and let the site catch up, which violates FR-29/FR-31 truthfulness for up to the delivery time. Recommend the handoff.

## PB-6. Preview and the draft/published security boundary

- Preview is served only by `apps/cms`, on the CMS origin (a different host from the public site), behind the Owner session (auth step).
- Responses: `Cache-Control: private, no-store`; `X-Robots-Tag: noindex, nofollow`; CMS origin never in any sitemap.
- **Draft content cannot enter a public build structurally:** the snapshot endpoint returns only live revisions plus the operation's candidate, authorized by an operation-scoped token. Draft, Unpublished and preview data have no path into `apps/site`.
- Links leaving the previewed item go to live public pages (UX).
- Draft media are never publicly reachable (DM-13); the serving mechanism belongs to the Media step.
- Launch: theme and locale toggles as Preview route parameters.
- **FR-28 proof:** an integration test renders the same revision through the Preview path and through the site build and compares normalized DOM, excluding the Preview bar.

## PB-7. Next.js rendering and caching configuration

- **`apps/site`:** `output: 'export'`; every dynamic route has `generateStaticParams` and `dynamicParams = false`; data read only in Server Components at build; locale-prefixed routes; no ISR, no Cache Components, no Proxy, no Server Actions; redirects and headers emitted as host config; sitemap and robots as static route handlers (`force-static`); custom 404 page.
- **`apps/cms`:** dynamic rendering; Owner data never cached (`no-store`); **Cache Components stays off** (little benefit for a single-user CMS; revisit after MVP).
- NFR-PERF-4's JavaScript budget is set in the Frontend step, now that public pages are static with Server Components.

## PB-8. NFR-PUB-1: how it is measured and what happens if it is missed

- **Metric:** `live_at − requested_at` on the publication row, plus per-step timestamps to show where the time goes. Measured on staging over at least 20 publishes; report p50 and p95. Target: p95 ≤ 60 s (provisional, as the PRD says).
- **Honest risk:** a full static build plus upload per Publish on a free CI runner may exceed 60 s. **No measurement exists yet; no number is claimed.**
- **Spike early in the MVP**, combined with OQ-6 Preview feasibility: minimal `apps/site` + `apps/cms` + API, measured end to end.
- **If missed, in order:** (1) dependency and build caching; (2) propose an NFR-PUB-1 revision via a PRD handoff (it is marked [VALIDATE]); (3) migrate content-only publishes to C (PB-1), keeping PB-3 unchanged.

## Host requirements (for the Hosting step; no provider chosen)

Immutable deployments with a per-deployment URL; atomic promote and rollback via API or CLI; custom headers and redirect rules from files; custom 404; HTTPS with HSTS; access restriction for staging (FR-42); per-deployment URLs non-indexable; free tier sufficient for staging. CI: free minutes sufficient for expected publish volume (GitHub Free includes $12/month of runner usage on private repositories — about 2,000 standard Linux minutes by my calculation — and standard runners are free on public repositories; verify at the Hosting step).

## Cost and operations

- Dev/staging: public delivery $0 (static host + CI free tiers). API and database hosting are decided in the Hosting step.
- Production: public delivery likely $0; any spend goes to the API/database.
- Ops: one CI workflow, one reconciler, a rollback runbook. No queue service, no always-on worker.

## Tests this step adds

- Real-PostgreSQL integration tests: lane serialization; RI-2..RI-4; NDA-1..NDA-3 including the review-set race; Live transaction idempotency; reconciler resolution of every stuck status.
- Executor contract tests against a fake host: failure before promote, after promote, during rollback.
- **NFR-REL-1 drill:** stop API and database on staging; crawl the public site; every published page loads completely.
- FR-28 equality test (PB-6).
- Spike checks: client-navigation **version skew** across deployments under static export (Next.js `deploymentId` behaviour with `output: 'export'` is unverified); Open Graph image generation under static export; CDN propagation after promote for the chosen host.

## §9. Answers to the open questions from J1

| Question | Proposed answer |
|---|---|
| How are public artefacts prepared before becoming visible? | Built from a frozen snapshot into a new immutable, non-production deployment, verified on its own URL (PB-3 steps 3–6) |
| Can an entire dependent set switch atomically? | Yes: the whole site switches by one promotion. Host atomicity and CDN propagation verified per candidate host |
| Is temporary cross-page inconsistency acceptable? | Not needed under B, except seconds of CDN propagation and client version skew (spike) |
| How does a failed refresh avoid partial public content? | Failures before promotion change nothing public; failures after promotion roll back the whole deployment |
| How is delivery confirmation verified? | Publish marker on the deployment URL, then on the production hostname, before the Live transaction |
| How is the ~1-minute target measured? | `live_at − requested_at`, p95 over ≥ 20 staging publishes, with step timings (PB-8) |
| Stale cache/CDN responses? | HTML served with revalidation headers; hashed assets immutable; production marker check; host verified at the Hosting step |
| Concurrent publishing operations? | One site-wide delivery lane; queued operations show Publishing… |
