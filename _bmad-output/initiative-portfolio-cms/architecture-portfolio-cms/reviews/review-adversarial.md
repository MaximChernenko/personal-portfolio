---
title: 'Adversarial review: Portfolio CMS architecture spine'
reviewer-lens: 'Construct two units one level down that each obey every AD to the letter yet still build incompatibly'
target: architecture-portfolio-cms/architecture-portfolio-cms.md (status draft, updated 2026-11-06)
context: architecture-portfolio-cms/.memlog.md
date: '2026-11-06'
---

# Adversarial review: Portfolio CMS architecture spine

## Verdict

The spine is strong on single-unit invariants such as lifecycle facts, RI slots, isolation and auth properties. Its holes are at the seams. Several rules give the required outcome without saying who owns the mechanism. Examples: "statuses (illustrative)", "finalization must not cause a spurious 412", "contract N and N−1", "slug effective at Live", "parent effective". In each case two units can comply literally and still fail to integrate. Four holes can close the lane for good or let unconfirmed NDA content go Live. They should be fixed before AD-10, AD-11 and AD-24 move from Approved-conditional to Approved and before the first publication-pipeline story.

Units used for the attack: **AUTH-ED** (project authoring: CMS editor and item API), **PUB** (publication lane, executor and Live tx), **REC** (reconciler and repair), **RM** (render-model builder in the API), **PUI** (`packages/public-ui`), **SITE** (`apps/site` build), **PREV** (Preview in `apps/cms`), **SEC** (auth, gate and policies), **MED** (media module), **OPS** (backups, restore, secrets, CI/CD), **I18N**.

Severity scale:

- **Critical:** can close the lane for good, report Live or Failed wrongly, or make unconfirmed NDA or draft content public.
- **High:** two compliant units fail to integrate, or an FR/NFR invariant breaks silently.
- **Medium:** friction that the first integration test is likely to catch, or a Launch-only issue with a limited blast radius.
- **Low:** convention drift.

| # | Severity | Seam | ADs to tighten |
| --- | --- | --- | --- |
| C1 | Critical | Several writers of `publication.status`; enum only "illustrative"; no lease fencing | AD-10, AD-11, AD-15 |
| C2 | Critical | Render-model contract window anchored to the API's N, not to the live site, so repair becomes impossible | AD-24, AD-10, AD-20 |
| C3 | Critical | Repair cannot dequeue under strict FIFO, and no unit resolves the stuck op | AD-10, AD-11 |
| C4 | Critical | Effective NDA sensitivity: persisted revision snapshot vs live recursive computation | AD-9, AD-4 |
| H1 | High | Which writes bump `edit_version`, and the predicate the Live tx uses to clear W | AD-5, AD-11 |
| H2 | High | Slug and ADR number: assigned at request or at Live; the bundle needs URLs at dequeue; Save during Publishing re-slugs | AD-8, AD-4 |
| H3 | High | Unpublish: live pointer and W copy at request vs at Live; Save during Unpublishing is overwritten | AD-4, AD-11 |
| H4 | High | Preview renders with the CMS image's `public-ui`, the public site with `site_live_code_ref` | AD-13, AD-24, AD-20 |
| H5 | High | Render-model addressing: who turns item and asset IDs into hrefs and media URLs | AD-24, AD-16, AD-13 |
| H6 | High | No policy can enqueue a `code_release` from CI | AD-15, AD-20 |
| H7 | High | Host credentials: the API needs O2 and purge, but AD-22 confines the host token to the publish workflow | AD-22, AD-11, AD-12 |
| H8 | High | Orphan sweep bypasses AD-21's master-deletion gate | AD-16, AD-21 |
| M1 | Medium | Locale selection and fallback shape of the render model (per-locale page vs locale maps) | AD-19, AD-24, AD-6 |
| M2 | Medium | Bundle digest canonicalization and bundle envelope (redirects, marker, media manifest) | AD-10, AD-24, AD-12 |
| M3 | Medium | Who dispatches the next queued op, and when dequeue happens | AD-10 |
| M4 | Medium | Executor token is "read-only" but must write status, promote-intent and fetch media | AD-15 |
| M5 | Medium | Whether candidate-slot references block Unpublish or Delete of a target, and how the builder handles a non-live target | AD-7 |
| M6 | Medium | Reference extraction from bodies has no single owner | AD-7, AD-18 |
| M7 | Medium | Problem `code` registry; Better Auth errors not RFC 9457; 401 sub-causes for re-auth | AD-5, AD-14, Conventions |
| M8 | Medium | Body `schema_version` skew across the API → CMS deploy window and old editor tabs | AD-6, AD-20 |
| M9 | Medium | Better Auth paths that mint new sessions (password change, factor change, step-up) vs context hooks | AD-14 |
| M10 | Medium | Restore to time T vs publication rows and host markers from after T | AD-21, AD-11 |
| L1 | Low | Lock-order helper vs per-team JS sorting of IDs | AD-5, Conventions |
| L2 | Low | Timestamp source and wire format | Conventions |
| L3 | Low | Idle expiry: the gate denies but does not revoke the session row | AD-14 |

---

## Critical

### C1. Several writers of `publication.status`, enum "illustrative", no lease fencing (AD-10, AD-11, AD-15)

**Build A (PUB/executor team).** AD-15 grants the executor token "status updates". The team exposes `POST /ops/:id/status {status}`. The runner uploads and promotes, and the promote call times out on the client side although the host completed it. Bounded retries run out, and the runner posts `failed`. The team adds `uploading` and `promote_retrying` to the enum because AD-10 calls the statuses "illustrative".

**Build B (REC team).** It follows AD-11 A4: Failed requires certainty. It writes `needs_attention` when the deadline passes and rolls forward when O2 and O3 equal X.

**Collision.**
- The API accepts the executor's `failed`, which is a legitimate executor-policy write. The DB records Failed while production serves the candidate, which violates A4.
- PUB treats `failed` as "before the exposure boundary" and voids the PENDING NDA confirmations (AD-9). Yet the content was exposed.
- The lane reopens, and Try again creates a new op on a base that excludes content the public site is showing.
- In the other order, a late `promoted` callback arrives after REC has set `needs_attention`, and status is no longer monotonic.
- With two runners (duplicate dispatch plus lease expiry), runner 1 is still uploading when runner 2 takes the lease, records promote-intent again and promotes too. Nothing fences the stale lease holder.
- The CMS (UX-H5) maps an unknown `promote_retrying` to "Publish failed".

**Tightened rule (AD-10 Statuses, replacing "illustrative").**
> Operation status is a closed enum defined in `packages/contracts`: `queued | dequeued | building | verified | promoting | promoted | live | failed | needs_attention`, with the CMS presentation mapping in the same module. All status changes go through one domain transition function in `apps/api/src/domain/publication` that applies an explicit allowed-transition table as a compare-and-set on `(status, lease_epoch)`. `live` and `failed` are absorbing.

**Tightened rule (AD-11, new bullet).**
> The executor reports events (`lease_acquired`, `build_failed`, `verified`, `promote_intent_requested`, `promoted`, `promote_error`), never target statuses. The executor can cause `failed` only for events before `promoting` is durable. From `promoting` on, only the reconciler's A4 evidence can produce `failed`. Each lease grant increments `lease_epoch`. Promote-intent records the epoch, and the host upload is allowed only to the run holding that epoch. A request carrying a stale epoch is rejected with 409 `lease_superseded`, and the run stops before any host call.

**Tightened rule (AD-15).** The executor-scoped token may call event endpoints only for its operation and its current `lease_epoch`.

### C2. Contract window anchored to the API's N, not to the live site (AD-24, AD-10, AD-20)

**Build A (RM/API team).** AD-24 says the API can materialize N and N−1, where N is the API's own head contract version. Each contract bump drops N−2.

**Build B (OPS/CI team).** It follows AD-20: on main, deploy the API, deploy the CMS, then enqueue `code_release`.

**Collision.**
- PR 1 bumps the contract N → N+1, and `code_release` c1 is enqueued. Then c1 fails at build, or the lane is closed by a `needs_attention` op.
- PR 2 bumps to N+2. The API now materializes N+2 and N+1, while `site_live_code_ref` still consumes N.
- Every content, unpublish and repair op uses `site_live_code_ref`, so each one fails "before build with an explicit reason".
- Repair is the only op allowed while the lane is closed (A7), and it cannot be materialized. Closing the lane again needs manual DB surgery.
- Both teams complied fully.

**Tightened rule (AD-24, replacing "the API can materialize versions N and N−1").**
> The materializable set of the API is anchored to the environment, not to the API's head. It must always include the contract version of `site_live_code_ref` and of every non-terminal `code_release`, plus its own head version. An API build may drop support for a contract version only when a query against the target environment proves that neither `site_live_code_ref` nor any non-terminal operation uses it. This mirrors the AD-6 rule for upgrade functions. The deploy pipeline runs that query and blocks the API deploy on failure. Repair must always be materializable. A test proves that repair succeeds after two consecutive contract bumps while a `code_release` is failed.

**Tightened rule (AD-20).** The deploy pipeline's API step runs the AD-24 contract-window check before migration. If the check fails, the deploy stops before any image is deployed.

### C3. Repair cannot dequeue under strict FIFO, and the stuck op is never resolved (AD-10, AD-11)

AD-10 contains two sentences that together allow two compliant designs:

1. "An operation dequeues only when every earlier operation is terminal (live or failed)."
2. "The lane stays closed while any operation is `needs_attention`; only `repair` may run."

**Build A (PUB lane).** It implements sentence 1 literally. Repair is appended to the FIFO behind the `needs_attention` op, which is not terminal. Repair never dequeues.

**Build B (REC).** It implements sentence 2. Repair runs at once, and its Live tx sets the DB live set's release live. The team leaves the stuck op in `needs_attention`, because nothing says who resolves it and A4 forbids `failed` without certainty. A7 keeps the lane closed.

**Collision.** Under A, repair never starts. Under B, repair goes Live and the lane is still closed. Neither design says what happens to the stuck op's pending NDA confirmations or its candidate references.

**Tightened rule (AD-10 lane).**
> `repair` is not queued in FIFO order. It is the only kind that may dequeue while the head of the lane is `needs_attention`, and at most one repair is non-terminal at any time. Repair's base is the DB live set and `site_live_code_ref` at its own dequeue.

**Tightened rule (AD-11 A6).**
> The Live tx of a repair transitions every `needs_attention` operation to `failed` with reason `superseded_by_repair`. If the operation passed promote-intent, the transition records exposure timestamps, turns its PENDING NDA confirmations into "exposed, not Live" records and deletes its candidate references. All of this happens in the same transaction, after which the lane reopens. If the reconciler instead proves the stuck operation Live (roll forward), any queued repair is cancelled before dequeue.

### C4. Effective NDA sensitivity: persisted snapshot vs live computation (AD-9, AD-4)

AD-4 says the effective NDA sensitivity is derived at publish and persisted on each revision. AD-9 says parent effective is computed from the parent live revision or W.

**Build A (AUTH-ED/NDA gate).** The gate computes `parent effective` by reading the parent live revision's persisted `effective_nda`. This is literally "parent live revision" plus the AD-4 derived fact.

**Build B (Publish Review/LR-4 check).** This unit recomputes recursively up the chain.

**Collision.**
1. Case Study CS (Personal project) is published, and its persisted `effective_nda` is false.
2. The parent Project becomes Commercial through its own Publish. The Publish Review lists live descendants, and ADR-7 is still a Draft, so it is not listed.
3. ADR-7, whose parent is CS, is published. Build A reads CS's persisted false and asks for no checklist.
4. The ADR under a Commercial project goes Live unconfirmed. This breaks LR-4 and FR-35..FR-37.
5. Build B's LR-4 consistency listing flags the ADR only after it is already Live.

The CMS badge team, a third unit, may compute from the parent's live revision only and ignore W, and so show "not sensitive" where the gate requires the checklist.

**Tightened rule (AD-9, replacing the Effective sensitivity bullet).**
> Effective sensitivity is computed only by one domain function `effectiveSensitivity(itemId, subject: 'candidate' | 'live')` in `apps/api/src/domain/nda`. It walks the full parent chain to the root at evaluation time, using each ancestor's current W and current live revision (more sensitive wins). Gates, Publish Review lists, the MVP rejection, the LR-4 check and CMS badges all use this function's result, which the API delivers. No client recomputes it.

**Tightened rule (AD-4).**
> The `effective_nda` persisted on a revision is an audit snapshot taken at that publication. No gate or listing reads it.

**Required test.** Three-level chain, as above, in which the ancestor becomes sensitive after the middle item is published.

---

## High

### H1. `edit_version` scope and the W-clear predicate (AD-5, AD-11)

AD-5 says `edit_version` increments on every item mutation and finalization must not cause a spurious 412. AD-11 says the Live tx clears W only if no Save occurred after the request.

**Build A (PUB).** The Live tx is an item mutation, because it moves the live pointer and clears W. The team bumps `edit_version` so that the ETag reflects the change. A Publish request writes the candidate and locks the item, so it bumps too. "No Save after the request" is checked as `w_saved_at <= publication.requested_at`.

**Build B (AUTH-ED/CMS).** It avoids spurious 412s by not refreshing the ETag after Publish, trusting AD-5's promise.

**Collision.**
- The editor left open during Publishing gets a 412 on its next Save, which AD-5 forbids.
- If the CMS works around that by re-reading the ETag silently on poll, it also swallows a real conflict from a second tab.
- The timestamp predicate compares the API clock (`requested_at`) with the DB clock (`saved_at`), or two DB values from different transactions with `now()` = tx start. A Save committed in the same millisecond window is misjudged, and W is cleared although it holds a later edit. That is data loss.
- A Publish request that bumps the version leaves the captured `edit_version` ambiguous: before or after the bump?

**Tightened rule (AD-5, replacing the first bullet).**
> `edit_version` versions the item's editable content: W if present, else the live revision's body and governance, plus parent. It increments in, and only in, transactions that change that content: Save, Discard, an Unpublish that keeps W, a parent change, and Delete. Publish requests, publication status changes and Live transactions never increment it. A Live tx may change only how that content is stored (clearing a W equal to the new live revision, or materializing W from the live revision), never what the content is.

**Tightened rule (AD-11 Live tx).**
> W is cleared only if `content_item.edit_version = publication.captured_edit_version`. Timestamps never decide this.

### H2. Slug and ADR-number timing vs URL generation (AD-8, AD-4)

AD-8 says the slug is held in W governance and effective at Live, generated from the English title at first Publish. ADR numbers are assigned at first Publish.

**Build A (AUTH-ED).** It generates the slug at the Publish request and writes it only into the candidate revision snapshot, leaving W governance untouched, because writing W would bump `edit_version` (see H1). The `slug_registry` row is inserted in the Live tx ("effective at Live").

**Build B (RM/SITE).** The bundle is materialized at dequeue and needs `/work/<slug>/` and `/adr/<n>-<slug>/`. RM assigns the ADR number in the Live tx because "first Publish completes at Live".

**Collision.**
- The ADR's bundle has no number at dequeue, so the build fails or emits `adr/null-…`.
- Two Projects titled "Portfolio" are both requested. Each candidate holds `portfolio`, and both appear in one bundle when the second op's base includes the first. `generateStaticParams` collides, or `UNIQUE (type, slug)` fails in the second Live tx after promotion: the site is public and the DB refuses Live, giving a guaranteed `needs_attention`.
- A Save during Publishing keeps W, whose governance has no slug. After Live the item shows Pending Changes. The next Publish generates the slug again from the possibly edited English title, so the public URL changes automatically, which AD-8 forbids.

**Tightened rule (AD-8).**
> The slug and the Public ADR number are fixed in the Publish request transaction:
> - The slug is generated by the single `slugify` function in `packages/contracts` with a deterministic collision suffix.
> - It is inserted into `slug_registry` as `pending`, bound to the operation (`UNIQUE (type, slug)` covers pending rows).
> - The number is taken from a sequence and stored on the `public_adr` row (immutable once set; gaps allowed).
> - The candidate revision snapshots both.
>
> A pending reservation becomes permanent at promote-intent, because the exposure boundary is near and the URL may become public. It is released only if the operation fails before promote-intent.
>
> After the first reservation, later candidates take the slug from the item's latest non-released registry entry, unless W governance holds an explicit Launch Slug override. Generated slugs are never written into W.
>
> The Launch Slug field is checked for uniqueness at Save (422 `slug_unavailable`) and again at request.

### H3. Unpublish timing and Save during Unpublishing (AD-4, AD-11, UX-H4)

AD-4 says Unpublish from Published copies the live body into W and Unpublish from Pending keeps W. AD-5 allows Save while an item is Publishing; whether it is allowed while Unpublishing is not stated.

**Build A (AUTH-ED).** It applies the lifecycle transition at request, the way Discard and Delete work: it nulls the live pointer and copies the live body into W at once, and the `unpublish` op only rebuilds the site.

**Build B (PUB).** It applies the transition in the unpublish op's Live tx (A3: DB commit is not proof of public Live). It classifies "from Published vs from Pending" by the state captured at request.

**Collision.**
- Under A, Content State shows Unpublished while the page is still public. A failed unpublish leaves the DB claiming not-live: a DB/fact divergence that only an Owner-initiated repair would hide.
- Under B, the Owner Saves during Unpublishing, which creates W. The Live tx then runs the "from Published" branch and overwrites that W with the live body. This loses the edit silently, with no 412, because the Live tx has no ETag.

**Tightened rule (AD-4 Transitions).**
> An Unpublish request writes only the publication row and its outbox entry. The live pointer, live references and any W change happen only in the unpublish op's Live tx. That tx evaluates W at Live time: if W is null, W := live body and governance (no `edit_version` change, per H1); if W exists, it is kept unchanged. Content State stays Published until that Live tx. Save is allowed during Unpublishing under the same rules as during Publishing.

### H4. Preview code version vs public code version (AD-13, AD-24, AD-20)

AD-2 lets `apps/cms` import `packages/public-ui` from the workspace. AD-20 deploys `cms` from main before the `code_release` is even enqueued. AD-10 builds the public site at `site_live_code_ref`.

**Build A (PREV).** It renders with the `public-ui` in the CMS image, which is main.

**Build B (SITE).** It renders with the `public-ui` at `site_live_code_ref`.

**Collision.**
- Between a CMS deploy and its `code_release` going Live, and indefinitely if that `code_release` fails or the lane is closed, Preview shows components, tokens and layout that the public site does not have.
- FR-28 ("Preview matches public rendering") is violated in production, while AD-13's parity suite stays green because it runs both sides at one commit.
- The Owner approves a Preview that will not be what ships.

**Tightened rule (AD-13).**
> Preview renders with the `public-ui` of the deployed CMS image, at the render-model contract version of that image. FR-28 parity is defined and tested at one commit. When the CMS image commit differs from `site_live_code_ref`, the API reports both refs and the Preview bar states "Preview uses site code that is not live yet (code release <status>)". A failed or non-terminal `code_release` older than its deadline is surfaced on the Overview.

The alternative, building a Preview renderer per `site_live_code_ref`, costs more and is not recommended.

### H5. Render-model addressing: hrefs and media URLs (AD-24, AD-16, AD-13)

AD-7 says bodies reference IDs. AD-13 says Preview links leaving the item go to live public pages, and draft media resolve through Owner-only API routes. AD-16 gives release media paths as `/media/<sha256>/<w>.webp`. AD-2 says public-ui does no fetching, but it may construct URLs.

**Build A (RM).** It emits resolved URL strings. Publication bundles get relative release paths. For Preview it emits Owner-only API media URLs and absolute public-origin links.

**Build B (PUI).** It receives `{assetId, sha256}` and `{itemId}` and builds `/media/${sha256}/${w}.webp` and `/${locale}/work/${slug}/` itself, because it owns the rendering primitives.

**Collision.**
- Double resolution, or PUI receiving strings where it expects refs, fails the Zod validation of the bundle or of Preview.
- If RM adapts to PUI, Preview requests `/media/<sha>/…` on the CMS origin, which has no such route, so images break. Alternatively PREV adds a CMS-origin route `/media/*` that proxies the API, creating an Owner-only route outside the declared policy set.
- The parity suite fails on `src` and `href` normalization, or is weakened to ignore them.
- ADR URL formatting (`<number>-<slug>`) and the trailing-slash canonical form get implemented twice.

**Tightened rule (AD-24).**
> Render models carry no URL strings for internal targets. Internal links are typed `RouteRef { kind, locale, slug, adrNumber? }`, resolved by RM from live facts (or from the candidate for the item itself). Media usages are `MediaRef { assetId, sha256, width, height, variantWidths[] }`. `packages/contracts` owns `routePath(RouteRef)`, which applies the canonical trailing slash and the AD-8 scheme, and `releaseMediaPath(MediaRef, w)`. `packages/public-ui` receives an `Addressing` context (`linkBase`, `mediaUrl(ref, w)`):
> - `apps/site` supplies relative paths and `releaseMediaPath`.
> - `apps/cms` supplies the public origin for links and the Owner-only, no-store API media route.
>
> PUI never builds URLs itself. The parity suite normalizes `Addressing` output only.

### H6. No policy can enqueue a `code_release` from CI (AD-15, AD-20)

AD-15 says every endpoint has exactly one policy (`public`, `owner` or `executor`, the last scoped to an operation). AD-20 says the main pipeline enqueues `code_release`. AD-22 forbids long-lived secrets in CI.

**Build A (SEC).** It ships exactly the three policies. `executor` requires an existing operation lease, and `owner` requires an MFA session.

**Build B (OPS/CI).** It needs to create a publication row from a workflow that has no operation yet. It adds a static API key, or labels the route `public` with a shared secret.

**Collision.** Either `code_release` cannot be enqueued at all, so code never reaches the public site, or CI holds a long-lived write credential to the lane in breach of AD-15 and AD-22. Code rollback ("a `code_release` with an older commit") has no defined initiator either.

**Tightened rule (AD-15).**
> A fourth policy, `release`, is allowed on exactly one endpoint, `POST /publications/code-release`. The caller presents a CI OIDC token from the main deploy workflow on the protected branch and environment. The API takes the commit from the token's `sha` claim, never from the body, and creates a `code_release` operation, idempotent per (environment, sha). A code rollback to an older commit is Owner-initiated under the `owner` policy with step-up, choosing from commits the API has seen as `code_release` targets.

### H7. Host credentials for O2 and purge vs AD-22 (AD-22, AD-11, AD-12)

AD-22 says the deploy token is an environment secret available only to the publish workflow. AD-11 has the API read O2 (host control plane). The sequence diagram has the API purge the superseded release, and H-ISO-2 makes deletion of superseded releases a security property.

**Build A (OPS).** The only host credential lives in the publish workflow environment.

**Build B (REC).** It calls the host API for O2 and for `DELETE deployment` from the API.

**Collision.**
- The API has no credential. O2 is always "unavailable", so automatic repair never runs (AD-11 needs control-plane evidence) and every unresolved op waits for the Owner.
- Purge fails. If the failure is logged and swallowed, superseded releases stay reachable, which breaches H-ISO-2 silently.
- If OPS copies the deploy token into the API to fix this, the API can upload and promote, which defeats A2 write-ahead separation.

**Tightened rule (AD-22 inventory and AD-11).**
> Host credentials are split:
> - `host-deploy` (upload and promote) is held only by the publish workflow environment.
> - `host-observe` (read the production assignment and deployments; list and delete non-production deployments; never upload or promote) is held by the API for O2 and purge.
>
> Purge re-reads O2 immediately before each delete and never deletes the production-assigned deployment. If the host cannot scope tokens this way, purge runs as a final step of the publish workflow after the API confirms Live, the API holds read-only credentials, and this is an explicit SP-2/SP-H1 exit criterion. A failed purge is recorded and surfaced; it is never swallowed.

### H8. Orphan sweep bypasses the master-deletion gate (AD-16, AD-21)

AD-16's orphan sweep deletes objects whose asset ID has no row and that are older than 24 h. AD-21 says primary master deletion requires the row deleted at least 72 h ago and the object verified in backup, and it pauses deletions while the backup is stale.

**Build A (MED).** The Owner deletes asset M. MED hard-deletes the `media_asset` row and enqueues an outbox entry `{asset_id}` for physical deletion.

**Build B (OPS/backup gate).** It implements AD-21 inside the outbox consumer. It looks up `content_hash` from the row, finds it gone, and waits forever, or treats "no row" as nothing to verify.

**Collision.**
- The sweep, a third consumer, sees M's objects with no row. They were uploaded weeks ago, so they are well past the 24 h grace, and the sweep deletes them at once.
- That bypasses the 72 h wait, backup verification and the 26 h freshness pause, because the sweep is not "master deletion via outbox".
- If the masters sync had been failing (DB dumps still succeeding), a retained DB dump references M while the media backup lacks it. BK-INV (NFR-REL-4) breaks silently.
- Two owners delete the same objects under different rules.

**Tightened rule (AD-16 and AD-21).**
> Deleting a `media_asset` row writes, in the same transaction, a `media_deletion` record (asset_id, object keys, content_hash, deleted_at) that is retained until physical deletion completes. This record is the outbox entry. The orphan sweep excludes every asset ID that has or had a `media_deletion` record. It may delete only objects of uploads whose row never reached `ready`. Content and references may target only `ready` assets, and restore integrity checks only `ready` rows. Every physical master deletion, the sweep included, goes through one gate function that enforces AD-21.

---

## Medium

**M1. Locale resolution shape (AD-19, AD-24, AD-6).** AD-19 forbids fallback "in components", but `apps/site` route files and the CMS Preview route are not components.
- RM emits one multi-locale model with locale maps plus `available_locales`.
- SITE picks the locale in `[locale]/work/[slug]/page.tsx`, and PREV does the same in its own route. Both comply, and fallback is implemented twice.
- The two implementations differ on related-item cards for EN-only items and on `lang` per fallback section.
- Open questions: does `/uk/…` exist for an EN-only item? What is its canonical?

**Tightened (AD-24/AD-19):**
> RM emits one fully resolved page model per (route, locale): `{ locale, contentLocale, isFallback, lang per section, alternates, canonical }`. Related-item cards carry their own `contentLocale`. Route files do no locale selection. The availability function lives in `packages/contracts` so that the CMS can display it, but only RM applies it.

**M2. Bundle digest and envelope (AD-10, AD-24, AD-12).** "SHA-256 of its canonical serialization" does not say whether bytes or semantics are hashed.
- The API hashes its RFC 8785 serialization but stores pretty JSON. SITE parses with Zod, which strips unknown keys, and re-serializes. The digests never match, or they match only by luck.
- Redirects (from `slug_registry` history), the marker file (path, content, no-store header) and the media manifest have no owner in the bundle shape.
- If SITE emits the marker and the executor also writes one, the paths differ and O3 reads the wrong file.

**Tightened (AD-10):**
> The bundle is stored as exactly its RFC 8785 canonical bytes. The executor and SITE hash the raw downloaded bytes before parsing. The bundle envelope `{ contractVersion, opId, pages[], redirects[], mediaManifest[], sitemapFacts }` is defined in `packages/contracts`. SITE alone emits the marker at a fixed path from `opId`, with no-store headers, and in-runner verification asserts it.

**M3. Dispatch and dequeue trigger (AD-10).** "Dispatch happens inside the Owner's request" does not cover the next queued op. A `code_release` enqueued by CI while a content op is in flight starts a run that exits because the lane is busy. When the content op goes Live, nobody re-dispatches, and the `code_release` waits for a CMS visit or scheduled CI. It is also unstated whether dequeue (freeze and materialize) happens at the predecessor's Live tx or at lease acquisition.

**Tightened:**
> Dequeue happens when the head-of-lane operation's run acquires its lease, idempotently. Every transaction that makes an operation terminal writes an outbox dispatch for the next queued operation, delivered after commit in the same request. A run whose operation is not head-of-lane exits with no side effects.

**M4. Executor token scope (AD-15).** "Short-lived, read-only token scoped to that operation's bundle and status updates" contradicts itself: status updates and promote-intent are writes. It also omits media variants, which SITE must copy into the release at Launch (AD-12, AD-16). One team builds GET-only, another builds writes.

**Tightened:**
> The token reads only that operation's bundle and the media variants in its `mediaManifest`, and writes only that operation's executor events (C1). Nothing else.

**M5. Candidate references vs Unpublish or Delete of targets (AD-7).**
- One team counts only the live slot as "inbound references need the target", so Unpublish of B is accepted while A's queued Publish references B.
- Another team counts the candidate slot too.
- RM, materializing A at dequeue, finds B not live. It may drop the link (PUB-REF-2), throw, or render plain text. RI-4 at promote-intent then fails A after a full build.

**Tightened:**
> Candidate-slot references block Unpublish and Delete of their target (409 `target_has_pending_dependants`) exactly like live references. RM treats a reference to a non-live target in a bundle as an invariant violation and fails the operation before build.

**M6. Reference extraction ownership (AD-7, AD-18).** RI-1 says each slot equals its body's refs, but nobody owns extraction. The API writes a walker over current types. A later contracts PR adds a link-to-item variant or an image block, and the walker misses it. RESTRICT no longer protects those targets, and Delete leaves broken live links.

**Tightened:**
> Reference-bearing schema fields are branded (`ItemRef`, `AssetRef`) in `packages/contracts`. A single `extractRefs(body, schemaVersion)` in contracts is derived from the schema, and a test fails if any branded field is unvisited. Refs are extracted from the stored version, not from the upgraded form.

**M7. Error codes across apps (AD-5, AD-14, Conventions).**
- The API invents `PUBLISH_LANE_CLOSED`, and the CMS matches `publish.lane-closed`.
- Better Auth returns `{ code, message }` rather than RFC 9457, and the CMS parses only `application/problem+json`, so sign-in, TOTP and throttling errors break.
- A 401 for idle expiry, absolute expiry, insufficient context or step-up required all trigger the FR-27 re-auth dialog, including for an enrolment session, where that is wrong.
- The status table omits 429, and a cold-start 502/504 from the CMS forward is not a problem document.

**Tightened (Conventions):**
> A closed `ProblemCode` enum in `packages/contracts` (snake_case) is the only source of codes. The API wraps every response, Better Auth included, as problem+json in an `onSend` hook. 401 carries `session_missing | session_idle_expired | session_absolute_expired`, and 403 carries `context_insufficient | step_up_required`. 429 carries `throttled`. The CMS maps non-problem upstream errors to `upstream_unavailable`.

**M8. Body schema-version skew (AD-6, AD-20).** The API deploys before the CMS (AD-20), and an editor tab can run old JS for hours. If the API accepts only the head `schema_version`, Saves from the old CMS and old tabs fail with 422 during the window. AD-6 also never says whether the API returns W upgraded for the editor.

**Tightened (AD-6):**
> Item GET returns bodies upgraded in memory to the head `schema_version`. Save accepts the head and the previous version, upgrades the body and persists it at the head. Persisting is allowed because W changes only through Save. An older version gets 422 `schema_version_unsupported`, and the CMS prompts a reload while keeping local edits.

**M9. Session-minting paths vs context hooks (AD-14).** Better Auth paths such as password change with `revokeOtherSessions` and factor changes can issue a new session.
- The hook team writes context only on sign-in TOTP, backup-code and bootstrap paths. A new session from password change therefore has no context and fails closed, which silently signs the Owner out (or leaves an enrolment session).
- Step-up through `verify-totp` outside sign-in is ignored by the "owner only on sign-in path" hook, so step-up is never satisfied.

**Tightened:**
> Enumerate every framework path that creates a session or verifies a factor (part of A3-20). Each is either blocked by the gate or mapped to a context. Sessions minted by credential or factor changes get `enrolment` and force a fresh sign-in. Step-up updates `mfa_verified_at` in place on an `owner` context through one declared step-up route, which does not change the context.

**M10. Restore vs publication state (AD-21, AD-11).** A DB restored to time T holds the non-terminal ops of T and `site_live_code_ref` at T. The host serves a marker whose op ID came after T and is unknown to the DB. The reconciler may treat that as "unknown → needs_attention", or it may roll back. The restore runbook says "rebuild via…" without stating whether it goes through the lane, which the restored rows may be blocking.

**Tightened (AD-21 Restore):**
> After restore, a CLI step marks every non-terminal op `failed (restored)` and enqueues a repair. The reconciler treats a marker op ID unknown to the DB as `needs_attention` evidence that only repair resolves.

## Low

- **L1. Lock ordering (AD-5).** Different teams sort ID arrays in JS. A bigint-as-string sort puts `"10"` before `"9"`, and the mixed `FOR UPDATE`/`FOR SHARE` passes end up in different orders. **Tightened:** one `lockItemSet(updateIds, shareIds)` helper in `application/` acquires locks in a single DB-ordered pass (`ORDER BY id`). No other code takes item locks.
- **L2. Time (Conventions).** All instants are `timestamptz` from the DB clock (`now()` or `clock_timestamp()`, named per column), never the app clock. Wire format is RFC 3339 UTC with milliseconds. Deadlines are compared in SQL.
- **L3. Idle expiry (AD-14).** The gate denies after idle expiry, but the Better Auth row stays valid until 24 h. "Stay signed in" after idle expiry must refuse. **Tightened:** the gate deletes the framework session when idle expiry is detected (cascading to the context), and "Stay signed in" requires an unexpired context.

## Pairs attacked and found closed

- **Two asset rows sharing an object.** Asset-ID-keyed object names (AD-16) prevent cross-row physical deletion.
- **Late operation corrupting another's references.** The RI-2 candidate slot is bound to an operation and revision.
- **Code deploy racing a content publish.** There is no standalone site deploy, and the content code ref is pinned to `site_live_code_ref` (AD-10). C2 and H6 remain on the same path.
- **Parent change racing publish.** Parent changes are allowed only while `first_published_at IS NULL`, are trigger-enforced and run under `edit_version`.
- **Client-side CSRF or token duplication.** There is a single mechanism and no token store (AD-14).

## Suggested order

1. C1–C3 together, since one PR to AD-10 and AD-11 covers the status machine, lane and repair.
2. C2's contract-window query.
3. H1 + H2 + H3 as one "item versioning and Live tx" amendment.
4. H5 + M1 + M2 as one "render-model envelope" amendment to AD-24.
5. H6 + H7 + M4 as one "service identities and host credentials" amendment.
6. C4, H8, and the remaining Medium items.

Each of steps 1–5 should come with the integration test named in its rule.
