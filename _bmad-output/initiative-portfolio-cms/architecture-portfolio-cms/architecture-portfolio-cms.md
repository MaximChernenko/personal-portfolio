---
name: 'Portfolio CMS'
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: 'Ports-and-adapters API core with a static publication pipeline (transactional publish + idempotent site-sync rebuild)'
scope: 'Portfolio CMS initiative: public static site, single-owner CMS, API, data, publishing, auth, media, hosting/ops'
status: final
created: '2026-11-06'
updated: '2026-12-06'
binds: [FR-1..FR-43, NFR-PERF-1..NFR-PERF-4, NFR-PE-1..NFR-PE-2, NFR-PUB-1, NFR-REL-1..NFR-REL-4, NFR-OPS-1, NFR-COMPAT-1..NFR-COMPAT-2, NFR-A11Y-1..NFR-A11Y-3, NFR-SEC-1..NFR-SEC-5, NFR-CI-1..NFR-CI-2, NFR-PRIV-1..NFR-PRIV-4, LR-1..LR-5]
sources:
  - prd-portfolio-cms/prd-portfolio-cms.md
  - prd-portfolio-cms/addendum.md
  - brief-portfolio-cms/brief-portfolio-cms.md
  - brief-portfolio-cms/addendum.md
  - ux-portfolio-cms/EXPERIENCE.md
  - ux-portfolio-cms/DESIGN.md
  - ux-portfolio-cms/ux-portfolio-cms.md
  - brainstorm-portfolio-cms-product-concept/open-questions-handoff.md
  - architecture-portfolio-cms/.memlog.md
  - architecture-portfolio-cms/.working/simplification-2026-11-07.md
---

# Architecture Spine — Portfolio CMS

## Design Paradigm

**Ports-and-adapters API core + static publication pipeline: transactional publish, idempotent site-sync rebuild.**

| Layer | Lives in | Contract |
| --- | --- | --- |
| Domain core | `apps/api/src/domain` | Lifecycle facts and transitions, NDA evaluation, reference rules, render-model builder. Framework-free where practical. |
| Application | `apps/api/src/application` | Use cases, transaction boundaries, lock ordering. |
| Adapters (ports) | `apps/api/src/adapters` | Thin Fastify HTTP routes + route policies; Kysely/PostgreSQL; S3-compatible storage; Better Auth integration; `site-sync` dispatch; host deployment-metadata reads. |
| Shared contracts | `packages/contracts` | Zod schemas, render-model and export schema versions, rich-text schema, body upgrade functions. Browser-safe. |
| Public rendering | `packages/public-ui` | Components, page compositions, tokens, rich-text renderer. Renders render models only; no data fetching. |
| Static delivery | `apps/site` | Builds one whole-site static export from one export snapshot of the live set. |
| Owner surface | `apps/cms` | Dynamic CMS + Preview on the CMS origin; forwards `/api/*` to `apps/api`; holds no DB credentials. |
| Publication pipeline | PostgreSQL + `site-sync` workflow + public host | Publish commits in one PostgreSQL transaction and raises the desired `content_version`. One idempotent `site-sync` workflow converges production to it (Decide → Build → Deploy → Verify). Production's deployment metadata is the observed fact; CMS visibility is derived from desired vs observed. |

## Finalization Status

This spine is **final as a conditional architecture**. Every AD is Owner-approved (Finalize decisions D1–D9; E1–E3 and the Simplification, 2026-11-07); an AD marked `Approved-conditional` depends on the named validation gates. Nothing in this document is evidence that a gate has passed.

- **Validation gates:** SP-F4a ran and was accepted by the Owner on 2026-11-12 (AD-18). V1–V3, SP-A3 (AU-1 go/no-go), SP-F2, SP-F3, SP-F4, SP-5..SP-7, SP-M1, SP-M2, MV-5, the Launch restore drill and the Launch security gate are all pending. SP-F3 (AD-19 part, accepted 2026-11-27) and SP-7 (2026-11-28) have LOCAL results recorded under AD-19. They are not host-verified, so both stay pending. SP-F2 (accepted 2026-11-28 as LOCAL lab evidence) has its result and the approved Launch JS budget recorded under AD-17. It is not host- or field-verified, so it stays pending.
- **OQ-2 is unresolved:** the ~1-minute NFR-PUB-1 target is approved as a target only, pending V2 measurement and tracked as PRD-H6 (AD-10).
- **FR-35 conflict:** AD-9's conservative NDA gate conflicts with FR-35's literal wording and awaits formal reconciliation via PRD-H7.
- **Hosting providers are not selected** (V1; Deferred).
- **Simplification (Owner-approved 2026-11-07):** durable publication (AD-10, AD-11) replaces the lane, leases, fencing, reconciler and rollback window; code rollback is conventional (AD-24); the ETag is (`db_epoch`, `edit_version`) (AD-5). The check-to-promotion race is an accepted residual risk; no strict non-regression guarantee is claimed unless the host enforces it.
- **Architecture is closed for Implementation Planning (2026-11-07).** Remaining items are tracked gates, handoffs and the PRD conflicts above, not open architecture decisions.
- A failed mandatory gate reopens the AD it names in Validation Gates explicitly; no unreviewed workaround replaces it.

## Invariants & Rules

### Dependency direction

```mermaid
flowchart LR
  site["apps/site (static export)"] --> pui["packages/public-ui"]
  site --> contracts["packages/contracts"]
  pui --> contracts
  cms["apps/cms (dynamic CMS + Preview)"] --> pui
  cms --> contracts
  cms --> cmsonly["CMS-only modules: editor, auth client, CMS widgets"]
  api["apps/api (Fastify, sole DB owner)"] --> contracts
  cms -.->|HTTP via CMS-origin /api forward| api
  sitesync["CI site-sync workflow"] -.->|HTTP, read-only export credential| api
  sitesync -.->|builds| site
  api -.->|dispatch| sitesync
```

Solid arrows are the only permitted import edges. Dotted arrows are runtime HTTP or build relations, never imports.

### AD-1 — System shape and deployables

- **Status:** Approved-conditional (gate: V1, V2 for the static-delivery clause; the NFR-REL-1 drill in the Rule runs before MVP completion); unit shape, ownership and named database roles Approved
- **Binds:** all units; NFR-REL-1, NFR-PERF-3
- **Prevents:** two codebases depending on the schema; public rendering holding write credentials; backend logic drifting into frontend framework conventions; public pages silently depending on a live backend.
- **Rule:**
  - Deployables: `apps/site` (public Next.js app), `apps/cms` (dynamically rendered CMS + authenticated Preview), `apps/api` (independently deployable Fastify app).
  - `apps/site` is delivered as a static export, conditional on V1 and V2 (AD-12 holds the delivery rules); a failed gate reopens this clause, not the unit shape.
  - Packages: `packages/public-ui` (shared public components, compositions, tokens, rendering primitives), `packages/contracts` (shared schemas and contracts).
  - `apps/api` is the sole *application* owner of the database, authentication, authorization, content persistence, revisions and publication operations. `apps/cms` and `apps/site` hold no DB credentials.
  - Migrations, the backup job and the break-glass CLI use separate, named, least-privilege database roles listed in AD-22's inventory; none is an application runtime.
  - Public page requests never require a running API or database. NFR-REL-1 is proven by a drill (API and DB stopped, restart, cache eviction, redeploy); framework caching is never accepted as evidence.
  - No further services or microservices beyond these units.

### AD-2 — Dependency and package boundaries

- **Status:** Approved
- **Binds:** all apps and packages; NFR-PERF-3, NFR-SEC-3
- **Prevents:** CMS-only code, data or secrets entering the public build; Node-only code in client bundles; tangled graphs.
- **Rule:**
  - Imports follow the dependency-direction diagram only. `apps/site` and `packages/public-ui` never import from `apps/cms`, the editor, the auth client or `apps/api`.
  - `packages/public-ui` performs no data fetching. `packages/contracts` stays browser-safe.
  - No Node-only dependency in any client bundle; no `'use client'` on large shared trees; Server Components are the default, client islands are explicit leaves.
  - No circular imports between packages or modules.
  - Enforced in CI by an import-boundary lint and public-bundle analysis showing no CMS-only modules; a violation blocks merge.

### AD-3 — Data access and migrations

- **Status:** Approved
- **Binds:** `apps/api`, PostgreSQL schema, CI
- **Prevents:** ORM-owned schema drift; hand-maintained types diverging from the DB; unsafe migrations under coexisting versions; PG18-only features breaking a PG17 fallback.
- **Rule:**
  - Kysely for queries; no ORM. The database schema is authoritative; TypeScript DB types derive from the DB and are checked against it in CI.
  - kysely-codegen is the candidate generator (its last release predates Kysely 0.29). CI regenerates types on PostgreSQL 17 and 18, including `STORED` generated columns, and fails on any diff. If kysely-codegen fails that check, the fallback is hand-written Kysely table types verified by the same CI check against the live schema.
  - Migrations are hand-written, reviewed SQL, run as a separate controlled deploy step before app deploys, under a dedicated migration role separate from the API runtime role (AD-1).
  - Expand/contract only: every migration is compatible with the API, CMS and publication versions that may coexist; destructive steps wait for a later release.
  - Set `lock_timeout`/`statement_timeout` for migrations; operations that cannot run in a transaction (e.g. `CREATE INDEX CONCURRENTLY`) run as separate steps.
  - PostgreSQL compatibility: always write `GENERATED ALWAYS AS (...) STORED` explicitly; no `uuidv7()`, virtual generated columns or `OLD`/`NEW` in `RETURNING` unless the version gate is raised by an explicit decision.
  - Better Auth schema changes are reviewed as generated SQL and committed like any other migration.
  - Migration compatibility and failure behaviour are tested on real PostgreSQL 17 and 18 in CI.

### AD-4 — Content storage and lifecycle

- **Status:** Approved (amended 2026-11-07, Simplification D; Delete valid only under the D7 guard below, simplified 2026-11-07)
- **Binds:** `apps/api` domain + schema; FR-24, FR-25, FR-29..FR-32, FR-34
- **Prevents:** a mutable state column disagreeing with facts; published content changing after publication; editorial validation duplicated in SQL; a rejected Publish losing the Working Copy.
- **Rule:**
  - Entities: `content_item` supertype; subtype tables `project`, `case_study`, `public_adr`, `experience_entry`; Singletons Profile and Homepage have no subtype table and are unique per type (partial unique index); plus `published_revision`, `content_reference`, `slug_registry`, `media_asset`, `site_state`, `site_build`, `removal_record`, `nda_confirmation` and security tables. Media Asset is a library object without its own lifecycle.
  - Placement: lifecycle-critical facts (identity, parent, uniqueness, references, lifecycle pointers) are relational and DB-enforced; editorial content lives in versioned JSONB bodies validated by Zod at the API write boundary.
  - Field categories are kept distinct: item identity/lifecycle; relational subtype relationships; working-copy governance; immutable revision snapshots (governance + derived facts); editorial body; working/live reference indexes.
  - The Working Copy (W) is a set of nullable columns on `content_item` (body, governance, saved-at, saved-from).
  - Owner-facing Content States: Draft, Published, Published with Pending Changes; Unpublished exists only where Unpublish ships (epic 12 MVP-cuttable; Launch Must). Content State is a `STORED` generated column computed only from the live pointer, W presence and ever-published (`first_published_at`); never written. It is distinct from public visibility status, which is derived and never stored (AD-11).
  - LC-1 live pointer or W always present. LC-2 live implies ever published. LC-3 state is generated, never written. LC-4 Published Revisions are immutable: `BEFORE UPDATE` trigger raises, API role has no `UPDATE` grant; `DELETE` only via permanent item Delete.
  - Governance (slug, Evidence Label / Case Study Class, own NDA flag) is snapshotted into each revision; derived at publish: `available_locales`, effective NDA sensitivity (an audit snapshot only; no gate or listing reads it, AD-9), `schema_version`, `revision_no`.
  - Transitions: Publish clears W in its own transaction (AD-10); a rejected Publish (412/422/409) changes nothing. Discard only from Published with Pending Changes, with `If-Match`: deletes W and its working references; the live revision stays byte-identical. Republish = Publish. Delete only for Draft or Unpublished items with no inbound references. Singletons cannot be Unpublished or Deleted (409).
  - Unpublish is one transaction (AD-11). If W is absent it is materialized from the live body and governance (LC-1); a present W is kept.
  - Delete (D7, simplified) is a guarded database operation, refused (409) while live or working references or any other data-model dependency needs the item. Slug tombstones (AD-8) and audit records stay intact. Anything still publicly reachable is first withdrawn through Unpublish; Delete is never a shortcut around Unpublish.
  - All Published Revisions are retained for the item's lifetime, without history UI or rollback feature.
  - Content-model specifics: optional Owner-authored Project period, Work index sorted by it with `first_published_at` as hidden fallback; Project Evidence Label is Commercial or Personal; Key decisions are embedded in the Case Study body with stable IDs and indexed ADR links; Public ADRs are independent items; Evidence board rows are authored only (Repository, CI, Accessibility, Performance, Process), never auto-generated ADR rows.
  - Case Study / Public ADR parent may change only while `first_published_at IS NULL` (trigger-enforced, under `edit_version`, revalidating parent type, references and NDA inheritance); immutable after first Publish. A Public ADR has exactly one parent (Project or Case Study).
  - MVP implements the Project spine only; other subtypes arrive as expand migrations. A lifecycle transition not shipped in a milestone is rejected by the backend, with no misleading UI.

### AD-5 — Concurrency and HTTP semantics

- **Status:** Approved (amended 2026-11-07, Simplification D: ETag = (`db_epoch`, `edit_version`); supersedes E1's `working_generation` and the DM-7 amendment of D1)
- **Binds:** `apps/api` mutation endpoints, `apps/cms` editor; FR-25, FR-27, FR-29
- **Prevents:** silent last-write-wins; publishing unreviewed content; deadlocks from inconsistent lock order; a stale editor overwriting or resurrecting a Working Copy that a Publish, Discard or Unpublish changed; an editor token issued before a DB restore matching after it.
- **Rule:**
  - `edit_version` (bigint on `content_item`) increments in **every** transaction that changes the item: Save, Publish, Discard, Unpublish, republish, parent change, Delete.
  - `db_epoch` is `site_state.db_epoch`: random, regenerated on every DB restore (AD-21).
  - The ETag is one opaque value composed of (`db_epoch`, `edit_version`). Every mutating item request (Save, Publish, Discard, Unpublish, Delete) requires `If-Match`: missing → 428; stale → 412 with `reason` `saved_elsewhere | published | discarded | unpublished | restored` (`restored` = `db_epoch` mismatch) (body carries saved-at and saved-from for the conflict banner); business-rule conflict → 409; validation → 422. Every error is an RFC 9457 problem document with a stable machine-readable `code`.
  - Publish sends the reviewed ETag; the server publishes the persisted W at that `edit_version`, never request content (AD-10).
  - On 412 the CMS keeps local edits, never retries automatically with a new ETag, and re-saves only after the Owner explicitly chooses to (UX-H9). With no unsaved edits it may reload the item and its ETag; that is a read, not a write.
  - Transactions run at READ COMMITTED. Each operation computes its full lock set first and locks in ascending `content_item.id` order: target `FOR UPDATE`, ancestors and reference targets `FOR SHARE`; the `site_state` row is locked last, by its `content_version` increment. Short `lock_timeout`; timeout or deadlock maps to a retryable 503 with a stable code. Deadlock freedom is never claimed without verifying every participating transaction.
  - Uniqueness backstops: Singleton partial unique index; `UNIQUE (type, slug)` on `slug_registry`; `UNIQUE (item_id, revision_no)` on `published_revision`.
  - After re-authentication restores a fully authenticated Owner session (AD-14), the pending Save is retried with its original `If-Match`; a stale token shows normal conflict handling without losing local edits.
  - Required real-PostgreSQL integration tests: competing Save, Publish, Discard, Unpublish, Delete and dependency changes; each 412 reason; 428; Discard in one tab while another edits; several open tabs on one item; an ETag issued before a restore is rejected after it.

### AD-6 — Schema evolution and localization data

- **Status:** Approved (validation tiers per D6)
- **Binds:** `packages/contracts`, `apps/api`; FR-12..FR-18, FR-26
- **Prevents:** published content silently acquiring new schema or localization semantics; rewriting immutable revisions; Save and Publish validation diverging between units.
- **Rule:**
  - Two validation tiers in `packages/contracts` (D6):
    - *Save tier* (draft schema): incomplete Drafts are allowed, but Save enforces valid document shape, data types, safe field values, size and complexity limits, allowed rich-text nodes and attributes (AD-18) and security-relevant invariants. Missing required business fields never block a safe incomplete Draft; Save never accepts malformed or dangerous data. A violation returns 422 with field errors while the editor keeps the content.
    - *Publish tier* (publish schema): required fields, cross-field consistency, valid references and dependencies (AD-7), locale rules, NDA restrictions (AD-9), lifecycle constraints (AD-4) and other release-specific invariants, enforced on Publish.
  - Every body (W and revision) carries a per-type `schema_version`. Revisions are never rewritten. Pure upgrade functions in `packages/contracts` convert old bodies in memory for rendering; the result is never persisted back.
  - An upgrade function may be removed only when a query proves no W or live revision uses that version.
  - Localized fields are locale maps inside the body; tier and required metadata live in contracts; one shared availability function computes `available_locales`, persisted on each revision and authoritative for sitemaps, alternate links and fallback.
  - A rule change (tier, required, checklist) affects the next Publish only. NDA checklist definitions are versioned; each confirmation stores the checklist version it confirmed.
  - English Fallback is whole-item, as specified by UX.
  - Public interface strings live in repository-managed locale files, never in CMS content.

### AD-7 — References and dependency integrity

- **Status:** Approved (amended 2026-11-07, Simplification D: working and live slots only)
- **Binds:** `content_reference`, lifecycle transactions; FR-31, FR-32, FR-33
- **Prevents:** broken live relationships; a target being Unpublished or Deleted between validation and publication.
- **Rule:**
  - Internal references use stable item or asset IDs, never slugs or URLs. References point to items, not revisions; no pinned revisions or snapshot subsystem.
  - PUB-REF-1 an item's own content and governance change only through its own Publish. PUB-REF-2 content shown from related items reflects their current Live revisions. PUB-REF-3 Publish/Unpublish accounts for the item's dependent page set. PUB-REF-4 the dependent page set is computed from relational facts, never by crawling.
  - `content_reference` keeps two slots: working (refs of W, rebuilt on Save) and live (refs of the live revision, rebuilt in the Publish transaction), with FK `RESTRICT` to targets.
  - RI-1 each slot equals the references of its body. RI-3 dependency validation and live-reference insertion are concurrency-safe with no unprotected gap (AD-5 locks). RI-4 the Publish transaction revalidates preconditions atomically.
  - The live graph is closed: Publish requires a live parent; Unpublish or Delete is refused (409) while live dependants or inbound references need the target.
  - Required real-PostgreSQL concurrency tests for RI-3 and RI-4.

### AD-8 — Slugs, URLs and numbering

- **Status:** Approved (amended 2026-11-07, Simplification A: slug assigned in the Publish transaction, no pending rows)
- **Binds:** `slug_registry`, `apps/site` routing, redirects; FR-4, FR-11
- **Prevents:** a published URL resolving to a different item; URL breakage from parent renames; ambiguous ADR identity; colliding or missing URLs.
- **Rule:**
  - One non-localized stable slug per item. MVP slug is generated from the English title at first Publish (PRD-H3) and never changed automatically; the Launch Slug field is the only explicit change path.
  - The slug and a Public ADR's number are assigned in the first Publish transaction: the slug comes from the single `slugify` in `packages/contracts` with a deterministic collision suffix and is inserted directly into `slug_registry` (no pending rows); the number comes from a sequence and is stored immutably on the `public_adr` row; the revision snapshots both. Generated slugs are never written into W; later Publishes reuse the item's registry entry unless W governance holds an explicit Launch Slug override, checked for uniqueness at Save and again in the Publish transaction.
  - `slug_registry` rows are tombstones: `UNIQUE (type, slug)`, item association `ON DELETE SET NULL`. A previously published slug stays reserved forever and never resolves to another item.
  - Unpublished, deleted and never-existing public URLs return 404 (no 410). Old slugs of live items redirect to the current slug via redirects emitted by each site build into host configuration.
  - Flat URL scheme: `/<locale>/`, `/<locale>/work/`, `/<locale>/work/<slug>/`, `/<locale>/case-studies/<slug>/`, `/<locale>/adr/<number>-<slug>/`, `/<locale>/profile/` (Launch). One canonical trailing-slash form. Locale-less paths declare `/en/` as canonical through `<link rel=canonical>` only, never through a host or HTTP redirect (AD-19 owns the early client-side redirect).
  - Public ADR numbers are global, never changed; gaps allowed (PRD-H4).
  - Uniqueness and redirect generation are validated against the selected host's routing rules (V1).

### AD-9 — NDA governance

- **Status:** Approved (D1, D4; amended 2026-11-07, Simplification D: authorization bound to the immutable revision, visibility recorded separately); the conservative gate conflicts with FR-35's literal wording and awaits formal reconciliation via PRD-H7
- **Binds:** `apps/api` publish gates, `nda_confirmation`, Publish Review; FR-35..FR-37, LR-4
- **Prevents:** unconfirmed NDA-sensitive content becoming public; confirmations silently applied to revisions the Owner did not review; revisions that never became publicly visible counted as published evidence; units disagreeing on whether an item is sensitive.
- **Rule:**
  - Own flags: Project owner-marked and locked while Commercial (Commercial is NDA-sensitive by default, PRD-H2); Experience Entry owner-marked; Commercial Case Study always. `CHECK` commercial ⇒ own NDA flag on W and revisions.
  - Effective sensitivity = own OR commercial OR parent effective (more sensitive wins), kept separate from confirmations; media is covered by the using content's checklist.
  - It is computed only by one recursive domain function `effectiveSensitivity(itemId, subject: 'working' | 'live')` in `apps/api/src/domain/nda`, which walks the full parent chain at evaluation time over each ancestor's current W and current live revision. Every gate, Publish Review list, the MVP rejection, the LR-4 check and CMS badges use its result as delivered by the API; no client recomputes it. Values persisted on revisions are audit-only. Required test: a three-level chain whose root becomes sensitive after the middle item is published.
  - Gate (conservative, D4): the checklist is required if the W being published or the current live revision is effectively sensitive. If the currently Live revision is sensitive, changing the next revision to Personal does not bypass NDA protection (sensitive-to-nonsensitive transition policy). This conflicts with FR-35's literal wording ("Personal ... never triggers the checklist") and is awaiting formal reconciliation via PRD-H7, which carries a specific FR-35 amendment for Owner approval; an architecture decision alone never resolves it.
  - A parent Publish Review lists live descendants that become newly sensitive; one checklist covers the parent's new revision and those live revisions; one revision-specific `nda_confirmation` per covered revision with coverage `own` or `inherited`. No cascading publications.
  - NDA-1 a confirmation applies to the exact revision set reviewed (review-set token). NDA-2 any change to that set before confirmation forces server revalidation and renewed review. NDA-3 governance transitions and confirmations become authoritative together in the Publish transaction.
  - A confirmation is recorded in the Publish transaction as an authorization bound to the exact immutable revision and checklist version. First public visibility of that revision is recorded separately, when the API first observes production at or above its `content_version` (AD-11). A rebuild retry of the same revision needs no new confirmation; any new revision needs one. FR-37 and LR-4 count only revisions with recorded visibility (PRD-H5 superseded by the FR-37 amendment).
  - Anonymized employer names and Owner-only governance never reach public output (AD-24 projection).
  - The LR-4 Overview listing stays as a defensive consistency check.
  - MVP (no NDA review gate): the backend rejects Publish of effectively NDA-sensitive or Commercial content (409), covered by tests, never by hiding UI.

### AD-10 — Transactional publication and site rebuild

- **Status:** Approved-conditional (replaced 2026-11-07, Simplification A; gate: V1, V2); NFR-PUB-1 is an approved target pending V2 measurement, OQ-2 unresolved (D3, PRD-H6)
- **Binds:** `site_state`, `published_revision`, `site_build`, the `site-sync` workflow, `apps/site` builds; FR-29, FR-31, NFR-PUB-1, NFR-REL-1
- **Prevents:** a committed Publish that never reaches the public site; partial public updates; build jobs holding deploy or DB credentials; drafts or non-public fields in a build; site code and export disagreeing on shape; claiming a non-regression guarantee the host does not enforce.
- **Rule:**
  - State: `site_state` singleton (`content_version` bigint = desired version, `db_epoch`, `auto_rebuild_enabled`); `content_item.live_content_version`; `site_build`, an append-only log (requested at, content version, commit, CI run ID, result), never a state machine. No candidate, lane, lease, fencing or operation state machine.
  - Publish is one PostgreSQL transaction: `If-Match` on (`db_epoch`, `edit_version`) (AD-5); publish-tier readiness (422, AD-6); MVP NDA/Commercial block (409) or Launch NDA confirmation (AD-9); write the immutable `published_revision` from W; move the live pointer and live references (AD-7); assign the slug and ADR number at first Publish (AD-8); clear W; increment `edit_version` and `content_version`; set `live_content_version`. The public site follows asynchronously.
  - Rebuild triggers all run the one `site-sync` workflow; duplicate runs are harmless: the API dispatches right after commit (a dispatch failure is logged and never fails the Publish); a lazy check on CMS activity re-dispatches when production is behind desired and no run was requested in the last 10 min; an hourly scheduled run; the Owner's "Retry now" (AD-11).
  - Every run builds the commit of the API deployed in the target environment, so export and site share a commit; the main pipeline's run builds the commit it just deployed (AD-20).
  - `site-sync` is a GitHub Actions workflow in one concurrency group per environment (best-effort serialization only):
    - *Decide:* read the desired `content_version`, the export schema version and the deployed commit through the read-only `export` credential (AD-15); read the current production deployment's metadata from the host deployment API (authoritative; never a cached `version.json`). In sync → heartbeat "in sync" and exit. `auto_rebuild_enabled` false → stop and alert. Last 3 runs for the same version and commit failed → skip and alert.
    - *Build job* (no deploy or DB credential): fetch the export (AD-24); Zod-validate it, including the export schema version (a mismatch fails safely and the old site keeps serving); static export plus `version.json` (content version, commit); AD-12 Verify gates. Upload the artifact only after the public-safety scan, with 1-day retention.
    - *Deploy job* (host credential only): upload without promoting where the host supports it; immediately before promotion check that production's content version ≤ ours and production's commit is an ancestor of, or equal to, ours; promote with the host's atomic, non-partial production deploy; verify after promotion and alert on mismatch.
    - *Clean up:* protect or remove superseded deployments through normal host configuration; purge removed paths (AD-12).
  - Residual risk (accepted for a single Owner): without host-side conditional promotion, another run can promote between this run's check and its promotion, so an older build can briefly replace a newer one. Mitigations: best-effort serialization, the version and ancestry checks, the host credential held only by CI, post-promotion detection, correction on the next run. No strict non-regression guarantee is claimed unless the host enforces it. No CAS pointer, distributed locks, fencing or extra orchestration.
  - Code changes to `apps/site`, `packages/public-ui`, `packages/contracts` or the render model reach the public site only through `site-sync`; no other site deploy path.
  - NFR-PUB-1 (D3), kept as four distinct statements; the target is never described as achieved or verified:
    - *Approved target:* about 1 minute from Publish commit to production serving the version (provisional).
    - *Pending measurement (V2):* p50 and p95 over at least 20 representative staging runs covering every step, including CI scheduling and the Verify gates. OQ-2 is unresolved until V2 closes it.
    - *Failure threshold and decision ladder:* if the V2 p50 or p95 misses the approved target, apply in order: (1) caching (CI dependency and build caches proven content-free, Deferred); (2) a reasoned PRD revision of NFR-PUB-1 through PRD-H6; (3) incremental artefact delivery (reopens AD-10 and AD-12). Never weaker security or reliability.
    - *Product reconciliation pending:* the PRD expected NFR-PUB-1 to be validated before Architecture finalization; that is impossible without V2, so the mismatch is tracked as PRD-H6 and the PRD is never silently edited.
  - Required tests: each Publish rejection leaves W, the live pointer and both versions unchanged; duplicate and concurrent runs; a lost dispatch caught up; an old run re-run refused by the check; a forced build failure keeps the old site and reports the failure.

### AD-11 — Public visibility, catch-up and removal

- **Status:** Approved-conditional (replaced 2026-11-07, Simplification A, E; gate: V1, V2)
- **Binds:** API visibility derivation, CMS status display, `site-sync`, `removal_record`, external monitor, emergency-takedown runbook; FR-29, FR-31, NFR-REL-1, NFR-OPS-1
- **Prevents:** reporting Live on guesswork; an unreadable production shown as failed; a lost or failing rebuild going unnoticed; endless automatic retries; a removal reported done before it is verified from outside.
- **Rule:**
  - Production's observed version is the content version in the current production deployment's metadata, read by the API with the read-only `host-observe` credential (AD-22). A DB commit is never proof of public visibility. Live means production's deployment serves the version, not every CDN edge; for the staging-only MVP, production is the staging environment.
  - CMS visibility is derived per item, never stored: **Live** when production's observed version ≥ the item's `live_content_version`; **Published, updating public site** while it is lower; **Not confirmed** when production is unreadable (never shown as failed); **Public site update failed** with the reason and "Retry now", an idempotent rebuild needing no content input.
  - Catch-up: the hourly scheduled run plus the lazy check (AD-10); at most 3 automatic retries per unchanged version and commit; an external alert after 2 h of unresolved divergence through a dead-man heartbeat on the external monitor; Owner-triggered Retry.
  - The API completes `site_build` rows from the CI run status by run ID, read with its `ci-dispatch` credential (AD-22); `site-sync` has no write path into the API.
  - Unpublish (where it ships) is one transaction: `If-Match` (AD-5); refused (409) while live dependants or inbound references need the item (AD-7); state Unpublished; live pointer and live references cleared; W materialized if absent (AD-4); `edit_version` and `content_version` incremented; a `removal_record` listing every public path of the item (both locales, old slugs).
  - `site-sync` deploys without those paths and purges them (AD-12). Verification is external and cache-bypassing: 404 on every listed path, and historical deployment URLs protected or removed. CMS removal states: **Removal requested — still publicly reachable** → **Removed — verified (date)**; not verified 30 min after the request → **Removal failed — act now** with an external alert pointing to the emergency takedown. The `site-sync` clean-up step owns removal verification and reports a failure to the heartbeat as an immediate fail signal; the CMS lazy check raises the same state if no verifying run happened by the deadline.
  - Emergency takedown is a non-cuttable, documented **manual** procedure (epic 9) using normal host capabilities: restrict access or block paths in the host dashboard; purge; verify externally; protect historical URLs; repair and rebuild; lift the restriction after normal removal is verified. No custom edge routing, automated DNS failover or cleanup infrastructure. Drilled on staging before MVP completion. Residual exposure beyond our infrastructure is stated, not hidden.

### AD-12 — Public delivery and deployment isolation

- **Status:** Approved-conditional (amended 2026-11-07, Simplification A, C, G; gate: V1, V2)
- **Binds:** `apps/site`, `site-sync`, public host, staging; FR-3, FR-10, FR-19, FR-42, NFR-REL-1, NFR-SEC-1, NFR-CI-1, NFR-CI-2, NFR-A11Y-2
- **Prevents:** drafts, non-public fields or superseded deployments becoming reachable; removed content staying reachable through host or CDN caches; partial public updates; content builds bypassing deployment quality gates; dependence on CMS/API/DB at view time.
- **Rule:**
  - Public-only builds: each `site-sync` run builds a whole-site static export from the export, which holds only the live set through the public allowlist (AD-24); drafts and Owner data never reach a build, artifact or upload. Promotion uses the host's atomic, non-partial production deploy.
  - Verify runs in the build job on every build, before upload: build success and export schema, an automated accessibility baseline (serious and critical violations block, NFR-A11Y-2), an internal-link check (MVP) and the Anonymized-name and Owner-only-marker scan; evidence and external link validation are added at Launch (NFR-CI-2). Their latency is measured in V2.
  - `apps/site` config: `output: 'export'`; every dynamic route has `generateStaticParams` with `dynamicParams = false`; data read only at build; no ISR, Cache Components, Proxy or Server Actions; headers and redirects emitted as host configuration; sitemap and robots as `force-static` route handlers; localized not-found pages per locale (`/en/` and `/uk/`), with host routing rules that serve each locale's 404 (V1).
  - Host requirements (V1 pass/fail): atomic or non-partial production deploy; authenticated staging, including per-deployment URLs; historical and per-deployment URLs protected or removable; the active deployment's version identifiable from deployment metadata; standard rollback; practical manual emergency access restriction or takedown; HSTS/CSP/noindex headers; per-locale 404. A host that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around.
  - Historical deployment protection: superseded deployments are protected or removed through normal host configuration; in production the production hostname is the only public origin.
  - `noindex` is never access control. No claim of revoking content already public beyond our infrastructure; the goal is no access via our infrastructure and minimal residual exposure.
  - Cache policy: every output type (HTML, RSC payload, media variant, OG image, hashed JS/CSS, sitemap, robots, `version.json`) has an explicit shared-cache policy. Content-bearing types (HTML, RSC payload, media, OG image) are revalidated, carry a short shared-cache lifetime, or are purged; hashed JS/CSS are immutable. Every build whose export removes or changes a public path has the deploy job purge those paths from host and CDN (a whole-zone purge is acceptable); removal is verified per AD-11. Cache policies and purge→404 are verified in V2.
  - Live-referenced media variants are copied into each build.

### AD-13 — Preview

- **Status:** Approved-conditional (gate: SP-6); D5 amended 2026-11-07 (Simplification: commit-differs notice)
- **Binds:** `apps/cms`, render-model builder, `packages/public-ui`; FR-28
- **Prevents:** draft content or media leaking through public URLs, build artefacts, client payloads or caches; Preview and public rendering drifting; the Owner unknowingly previewing with site code that differs from the public site.
- **Rule:**
  - Preview is served only by `apps/cms` on the CMS origin behind an Owner session; responses are `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`; the CMS origin never appears in a sitemap.
  - Preview renders the last saved W through the same render-model builder and `packages/public-ui` components as public delivery. Links leaving the previewed item go to live public pages.
  - `apps/cms` supplies AD-24's addressing context: the public origin for links and the Owner-only, no-store API media route.
  - Renderer awareness (D5, amended 2026-11-07): Preview renders with the `public-ui` of the deployed CMS image. The CMS shows a "CMS commit differs from site commit" notice whenever the CMS image's commit differs from production's site commit (deployment metadata, AD-11). FR-28 parity is defined and tested at one commit; no cross-commit parity claim. No second rendering architecture is built for parity.
  - Draft and unpublished media resolve only through Owner-only, no-store API routes. Draft content has no path into `apps/site`.
  - Launch: theme and locale toggles as Preview route parameters.
  - FR-28 proof is a permanent CI suite: normalized DOM equality (excluding the Preview bar) plus visual and functional checks for tokens, Dark/Light, EN/UK and fallback, fonts, images, client interactivity and responsive layout.

### AD-14 — Authentication and sessions

- **Status:** Approved-conditional (gate: SP-A3 AU-1 go/no-go, V3 (SP-A1, SP-A2); the remaining SP-A3 checks run as the epic 7 regression suite, 2026-11-07); re-authentication per D8, layered throttling per D9 (amended), thresholds provisional until SP-A3
- **Binds:** `apps/api` auth integration and gate, `apps/cms` sign-in and editor; FR-19..FR-23, FR-27
- **Prevents:** Owner access without a verified second factor; sessions outliving limits; email-only or MFA-bypassing recovery, bootstrap or break-glass; online second-factor guessing; parallel, conflicting session or CSRF mechanisms.
- **Rule:**
  - Better Auth pinned exactly at 1.7.29, the latest stable 1.7.x release, frozen at SP-A3 (3.1) Plan start on 2026-12-06 (Owner Decision 2026-12-06; tag v1.7.29, commit 1e479e3ef6690fac21e8e17b81eef2794c808d60); 1.7.18 before that; integrated into Fastify with only email/password and two-factor plugins; `disableSignUp`; no password-reset email configured. SP-A3 (go/no-go subset and the epic 7 regression suite) runs against the exact pinned published version; any later Better Auth version change re-verifies the critical security invariants (the go/no-go checks, and the regression suite once it exists) before it merges; no beta or prerelease is adopted (1.8 is in beta); source reads cite the pinned release tag, never the development branch. The API remains sole owner of auth integration, authorization and DB access. If an essential requirement cannot be met through supported features or defined extension points, AU-1 is reopened; never fall back automatically to a custom auth system.
  - Topology: the CMS origin is the only browser-facing origin; `/api/*` is forwarded to the API; no credentialed cross-origin requests; no JS-readable auth tokens; public site entirely separate from Owner auth.
  - Session properties: server-side DB sessions; HttpOnly, Secure, host-only cookie (`__Host-` prefix if verified, else host-only without it); immediate revocation on sign-out; fixation protection; `cookieCache` off; invalidation of other sessions after credential or factor changes. The raw stored token must not authenticate without the signing secret (verified, not assumed).
  - `session_security_context` (application-owned, FK to the framework session `ON DELETE CASCADE`; context `enrolment | recovery | owner`; MFA method; MFA verified-at; last activity) is written only by trusted server-side after-hooks. `owner` only from TOTP verification on the sign-in path; `recovery` only from backup-code sign-in; `enrolment` only from a sign-in presenting a valid enrolment token; anything else denied. Missing, invalid or stale context fails closed; contexts never upgrade in place.
  - A gate with per-context allowlists sits in front of `/api/auth/*` and every route. Coverage is enumerated and tested: our routes, framework auth and account endpoints, factor enrolment and removal, password change, backup-code generation and regeneration (the framework's general backup-code viewing endpoint is blocked in every context), session management, and every path able to grant or escalate Owner access.
  - `trustDevice` is rejected or overridden on TOTP and backup-code verification; a later sign-in without an actual second-factor verification never gets `owner`.
  - Lifetimes: absolute 24 h natively (24 h expiry, `disableSessionRefresh`); idle 30 min enforced by the gate on last activity, updated only by declared activity routes (mutations, Stay signed in, an input-triggered heartbeat at most once per minute). Passive reads, polling and Server Component requests never extend. Accessible warning at least 2 min before idle expiry. Step-up re-authentication for sensitive operations (10 min, provisional). Values are provisional defaults; the 20-hour WCAG exception is never used to justify the 30-min idle limit.
  - Password + TOTP for the MVP (30 s, 6 digits, ±1 step); verified enrolment; replay protection mandatory and concurrency-safe (two simultaneous requests with one valid code never both succeed). WebAuthn is a later option. No formal NIST AAL2 claim.
  - Backup codes: offline, single-use, `storeBackupCodes = 'encrypted'` set explicitly (the default in 1.7.18 and, by source read at tag v1.7.29, in 1.7.29; confirmed in the SP-A3 evidence; reversible with the secret; conditional on verification); codes are displayed only once, at generation or regeneration (no general viewing endpoint); generation, consumption and regeneration restricted to the right contexts; custody apart from the password manager and authenticator device.
  - Restricted recovery: backup-code sign-in yields `recovery` only → re-enrol TOTP, verify it, rotate codes, revoke all sessions → fresh TOTP sign-in for `owner`.
  - Lost password or lost both factors: documented infrastructure-level break-glass CLI, audited (`security_event`), drilled before MVP completion. Bootstrap: CLI in a trusted environment.
  - Enrolment (AU-10): `enrolment` is granted only when sign-in presents a single-use, CLI-issued enrolment token (TTL at most 15 min, stored as a keyed hash) issued by the bootstrap or break-glass CLI; a password alone, including on an unenrolled account, never opens enrolment. The framework's 2FA-disable endpoint is blocked by the gate in every context; a factor is replaced only by re-enrolment inside `recovery` or via break-glass with a token. Break-glass revokes all sessions and backup codes. To be verified in SP-A3.
  - CSRF: Better Auth origin checks for its endpoints with `trustedOrigins` = CMS origin only; our routes reject unsafe requests whose `Origin` is not the CMS origin or whose `Sec-Fetch-Site` is `cross-site`, require JSON bodies plus a fixed custom header, `SameSite=Lax`, no state change on GET. No token store; no duplicate CSRF implementation.
  - Layered throttling (D9, amended); every threshold is provisional until SP-A3:
    - Per-IP rate limiting on the password and MFA endpoints (provisional: 10 failures per IP per 15 min; IPv6 grouped by /64).
    - Correct, verified proxy and client-IP trust: `trustedProxies` set to the exact proxy chain (to be verified in SP-A1).
    - Short, bounded, framework-supported second-factor lockouts through `accountLockout` (defaults 10 attempts / 900 s in 1.7.18 and, by source read at tag v1.7.29, in 1.7.29; configurable); never permanent.
    - Account-level monitoring and anomaly detection without any permanent or daily account lockout that an attacker could weaponize against the Owner.
    - External alerts (AD-22) on abnormal volumes of authentication failures; "password correct, second factor wrong" raises a `security_event` and an external alert. 50 failed second-factor attempts per day is a provisional alert threshold only, never an automatic full-day denial of Owner access.
    - Separate recovery throttling (provisional: 5 per hour).
    - Generic failure responses within each step; password, MFA and recovery endpoints all covered by actual (tested) throttling and auditing.
    - Negative tests: distributed attacks across many IPs, lockout abuse against the Owner, and recovery denial of service.
    - No fraud-detection platform.
  - The two-step flow discloses password validity; this is recorded as a known FR-20 property.
  - Auth accessibility floor (UX OQ-1): no CAPTCHA or challenge plugin; paste and password managers work on every field (`autocomplete` `username`, `current-password`, `one-time-code`); the one-time code is a single input; the username is kept for re-authentication; throttling responses state the retry time; an expired code or lapsed second-factor challenge says so.
  - Password hashing via the supported hash/verify hooks (Argon2id candidate, cost from SP-A2).
  - `security_event` keeps minimal metadata, 90-day configurable retention, lazy cleanup. Never log passwords, TOTP secrets or codes, session tokens, recovery codes or credentials.
  - FR-27: in-place re-authentication dialog; editor content preserved while the browser context exists; Playwright tests for expiry, network errors, re-authentication and conflicts.
  - Re-authentication during editing (D8): a backup code starts the restricted recovery flow and never silently restores ordinary Owner authorization. An expired session requires a fresh normal sign-in (password + TOTP). An existing session that needs step-up follows the approved recent-authentication policy and its required factors. The editor preserves unsaved content; the pending Save is retried only after a valid, fully authenticated Owner session is restored, and normal optimistic concurrency (AD-5) still applies.

### AD-15 — Authorization and service identity

- **Status:** Approved-conditional (gate: SP-A3 go/no-go and the epic 7 regression suite; amended 2026-11-07, Simplification A, C: `export` replaces the `executor`, `release` and `backup` policies)
- **Binds:** every Fastify route; `site-sync` ↔ API; FR-19
- **Prevents:** unprotected endpoints; resource-existence leaks; CI credentials reaching drafts, Owner data, auth data or secrets; Owner credentials in CI.
- **Rule:**
  - Every endpoint declares exactly one policy: `public`, `owner` (authenticated Owner in `owner` context) or `export`. A missing policy fails closed.
  - Authentication is checked before any resource lookup (401 first).
  - Frontend navigation guards are UX conveniences, never the security boundary.
  - `export` is read-only and serves only the live public projection (AD-24), the desired `content_version`, the export schema version and the deployed commit. It cannot read drafts, Owner data, auth data or secrets. Its credential is stored hashed in the API, held as a CI environment secret, rotated, masked in logs and given to the `site-sync` Decide step and build job only; build jobs get no deploy or DB credential.
  - No CI workflow writes to the API.
  - Post-deploy smoke tests are unauthenticated only (public pages, health, sign-in page renders, 401/404 on protected routes); no Owner credential or TOTP seed exists in any CI environment.
  - Public API endpoints expose no security-sensitive diagnostics (health returns status only).

### AD-16 — Media

- **Status:** Approved-conditional (gate: SP-M1, SP-M2, V1, V2, Launch restore drill); deletion and reference slots aligned 2026-11-07 (Simplification D, F)
- **Binds:** `apps/api` media module, object storage, site builds; FR-33, NFR-SEC-2
- **Prevents:** malicious or metadata-leaking uploads; draft media becoming public; deleting objects another asset needs; a restored DB referencing unrecoverable masters.
- **Rule:**
  - Private S3-compatible object storage; only the API holds application storage credentials and authorizes access.
  - Upload: streamed via the CMS-origin proxy with a hard request-size limit (fallback: short-lived upload to a private `incoming/` prefix, validated server-side before acceptance). File-signature and decoder validation; input pixel limit before decode; auto-orient, then strip metadata; re-encode; raw upload discarded; final dimensions recorded after orientation.
  - Inputs JPEG, PNG, WebP only; no SVG, GIF, HEIC or AVIF input. Provisional limits: 10 MB per upload, 40 MP. Errors are problem documents (413/415/422) that state the supported formats and limits.
  - `media_asset.content_hash` is UNIQUE over the normalized master; an identical normalized result returns the existing asset row.
  - Object keys include the asset ID: `masters/<asset_id>-<sha256>.webp`, `variants/<asset_id>-<sha256>/<w>.webp`. No object is shared by two asset rows; physical deletion touches only the deleted asset's keys.
  - Responsive WebP variants generated at upload (provisional widths 320/640/960/1280/1920); no upscaling, no duplicate variants. AVIF is not generated.
  - Upload lifecycle: row `processing` → objects written → `ready`. Content and references may target only `ready` assets. The orphan sweep deletes only objects of uploads that never reached `ready` (no row, or a row still `processing`) and that are older than a grace period (24 h, provisional).
  - Deletion is `RESTRICT` while working or live references need the asset. The media bucket keeps object versioning with noncurrent-version retention ≥ the DB backup retention, so every master a retained DB backup references stays recoverable (AD-21); no backup-presence deletion gate.
  - Usage-specific alt text, decorative flag and Illustrative label live at the usage site in the body.
  - Builds include only variants of assets in the export's live set, deduplicated within the build (e.g. `/media/<sha256>/<w>.webp`), addressed through `MediaRef` (AD-24). Public URLs carry no raw metadata or original filenames. Build media follow AD-12's cache and purge policy for content-bearing outputs.
  - Milestone: Launch. The MVP documents the `media_asset` design only.

### AD-17 — Frontend conventions

- **Status:** Approved-conditional (gate: V1 (CSP, absorbs SP-F1), SP-F2, SP-F3, font verdict)
- **Binds:** `apps/site`, `apps/cms`, `packages/public-ui`; FR-38, FR-39, FR-41, NFR-PERF-1..4, NFR-PE-1..2, NFR-PRIV-1..2, NFR-SEC-1, NFR-SEC-2, NFR-A11Y-1, NFR-COMPAT-1
- **Prevents:** duplicated or drifting design tokens; wrong-theme or wrong-language first paint; third-party font requests; an unsafe CSP fallback; arbitrary JS budgets; script injection through metadata or JSON-LD; untested browser engines.
- **Rule:**
  - Server Components by default; minimal, explicit client islands; native browser controls on public pages where sufficient; React Aria Components is a candidate for complex CMS widgets only.
  - Styling: `.module.scss` component styles; no Tailwind, no runtime CSS-in-JS. CSS custom properties carry semantic tokens, themes, runtime and inherited values and component token overrides; SCSS variables/mixins carry only compile-time constants, breakpoints and media-query helpers, reusable patterns and calculations. No token duplicated between the two. Sass module system (`@use`/`@forward`) only, never `@import`; no excessive nesting or global leakage.
  - Tokens: `packages/public-ui/tokens/tokens.json` (committed, reviewed) is the implementation source of truth, with `reconciledWith` = hash of the DESIGN.md token sections and an explicit `divergences` list with reasons. `tokens.css` (themes via `data-theme` role mapping) and `tokens.ts` are generated and committed; CI regenerates and fails on mismatch. DESIGN.md drift is a non-blocking PR warning and blocks only at the pre-Launch gate unless listed as a reviewed divergence. A `divergences` entry that changes visuals cites a UX handoff or a DESIGN.md update before the pre-Launch gate.
  - Theme: a small pre-paint script applies the stored manual preference, else system; without JS, CSS follows `prefers-color-scheme`; switching only via custom properties. Public site: Dark-only at MVP, Light + switch at Launch. CMS: Dark-only at both milestones.
  - Fonts self-hosted via `next/font/local` (Fira Sans Extra Condensed 800, Fira Sans 400/600, Martian Mono variable; Latin, Cyrillic, Cyrillic Extended). `next/font/local` has no `subsets` option and sets `preload` per call, so delivery is either one full-coverage WOFF2 per weight or several calls sharing one family; the font verdict (epic 6, 6.11) proves the chosen shape and measures the byte cost. Licences and Ukrainian glyph coverage are verified on the self-hosted files before committing them; only critical above-the-fold faces are preloaded.
  - CSP: aim for a restrictive CSP on the static site; V1 (absorbing SP-F1) compares per-page hash CSP in headers, early meta CSP with ordering verification, and externalizing our bootstrap scripts. Header-only directives stay in HTTP headers. `unsafe-inline` is never an automatic fallback; a limitation is presented for approval. The CMS may use nonce CSP.
  - JS budget: measurement-first. SP-F2 measures initial compressed JS and main-thread cost on Homepage, Work index, Project and Case Study; the budget is set afterwards (candidate: framework baseline + 25 KB compressed). Lighthouse version and mobile lab profile pinned, repeated runs, both locales and themes at Launch. Accessibility and interaction quality are never traded for a KB number.
  - Client-side storage on public pages is limited to the locale and theme preferences.
  - JSON-LD and metadata values from content are serialized only through one audited helper that escapes `</script>` sequences and control characters.
  - NFR-COMPAT-1: a committed browserslist target defines the supported browsers; Playwright covers the Chromium, Firefox and WebKit engines.
- **Results (reference notes; the Rule above and the status are unchanged):**
  - **SP-F2, LOCAL lab.** Spike 6.8, Owner-accepted 2026-11-28 with the documented limitations; PR #38 merged as `85844ac`. Evidence: `../tickets/epic-public-project-page/evidence/sp-f2-js-baseline.md`.
    - **Measured:** 25 cold Lighthouse 13.6.0 mobile runs (simulated throttling) over `/`, `/en/`, `/uk/` and the English and Ukrainian Project pages of the real `apps/site` export, behind a local gzip-6 proxy.
      - NFR-PERF-1 medians were within target on every URL: LCP ≈ 0.90 s, TBT ≤ 8 ms, CLS ≤ 0.0574.
      - NFR-PERF-3 passes.
    - **Initial external JS:** the same 6 scripts on every URL (`noModule` polyfill excluded):
      - 458,396 B measured raw;
      - 137,532 B transferred;
      - 135,668 B estimated offline gzip-6;
      - 115,547 B estimated brotli-11.
    - **Attribution (approximate):** ≈ 99.5 % framework (Next 16.4.5 / React 19.3.1). The application JS is the `LocaleChoice` listener only, 433 B estimated gzip-6.
    - **Launch JS budget (Owner-approved 2026-11-28, Launch-only, not gating the MVP):** initial external JS ≤ **160,835 B**, measured offline as gzip level 6 over the build artifacts.
      - Derivation: framework baseline 135,235 B estimated gzip-6 + the candidate's 25 KiB (25,600 B) application allowance. Headroom today is 25,167 B.
      - It supersedes a transferred-byte method. Transferred bytes, brotli estimates and inline script sizes are reported separately, never budgeted.
      - **Framework upgrades:** any Next.js or React upgrade requires an explicit review of the framework baseline, re-measured with the same method, before the budget is applied again.
      - **No CI gate yet:** enforcement belongs to NFR-CI-2 at Launch.
    - **Lab profile:** the Lighthouse mobile profile used is recorded as the *proposed* NFR-PERF-1 lab profile (PRD OQ-3). OQ-3 stays open, and no real-device equivalence is claimed.
  - **Limits on these results:**
    - LOCAL lab only. Host-delivered compression, HTTP version and CSP were not run (4.4, 9.17, 9.13), and there is no Field data (NFR-PERF-2). Option B stays a candidate (approval in 2.11), and the V1 gate stays pending.
    - Simulated 4× CPU throttling on fast hardware (`benchmarkIndex` ≈ 4,000) understates a mid-range phone. FCP, LCP, Speed Index, TTI and TBT are simulated.
    - **Attribution:** the analyzer build's chunk names differ from the export's. `LocaleChoice` is matched by content and the rest by size; no chunk is mixed. The residual is ≤ 1,568 B raw.
    - **Not covered:** Work index, Case Study, Public ADR and Light theme do not exist yet and are not measured; NFR-PERF-1 at Launch still covers them.
    - **Findings, not fixed:**
      - the `/favicon.ico` 404 console error, assigned to Story 6.9;
      - intermittent font-swap CLS below 0.1, with no change.

### AD-18 — Rich-text contract

- **Status:** Approved-conditional (gate: SP-F4; SP-F4a accepted 2026-11-12 with schema rules R1–R6)
- **Binds:** `packages/contracts`, `packages/public-ui` renderer, `apps/cms` editor; FR-24, NFR-SEC-2
- **Prevents:** stored HTML; editor lock-in in persisted content; XSS through links or attributes; silent data loss on conversion.
- **Rule:**
  - Rich text is stored as a constrained typed JSON tree defined by a Zod schema in `packages/contracts`: explicit node types (paragraphs, subheadings, lists, links, emphasis, inline code), allowed attributes, nesting limits, URL validation and reference validation, enforced server-side. No HTML is stored.
  - The renderer in `packages/public-ui` stays safe against malicious values, links and attributes (no raw HTML injection; link schemes rechecked at render). The schema is not described as eliminating XSS on its own.
  - The stored schema is independent of any editor library. The editor lives only in `apps/cms`; Tiptap is the preferred candidate, not locked.
  - MVP text fields already use this schema with `paragraph` and `text` nodes only, edited via plain inputs; zero conversion for a later editor is not guaranteed without SP-F4a.
  - SP-F4a result (Owner-accepted 2026-11-12; evidence `../tickets/epic-platform-baseline/evidence/sp-f4a-rich-text.md`): on Tiptap 3.33.1 in Chromium, the paragraph/text subset loads and reads back without text loss when stored bodies are canonical. The stored subset enforces R1–R6:
    - R1: at least one paragraph.
    - R2: at most one text node per paragraph.
    - R3: an empty paragraph has no `content`.
    - R4: text is non-empty, has no U+0000 and is well-formed UTF-16.
    - R5: strict objects, with no attrs, marks or unknown keys.
    - R6: no `\r`/`\n` in text.

    The schema encodes this canonical form instead of relying on the editor to repair invalid stored documents. These are provisional schema rules for story 1.6, not verified production editor behaviour. The following stay unverified, and SP-F4 or the owning stories carry them: other engines, real clipboard content, IME input and wider paragraph editing, PostgreSQL's handling of U+0000, pinned transitive ProseMirror versions, and intentional inline line breaks.

### AD-19 — Internationalization

- **Status:** Approved-conditional (gate: SP-7, SP-5, SP-F3)
- **Binds:** `apps/site` routes and head scripts, render-model builder, dictionaries; FR-12..FR-18, FR-16
- **Prevents:** language flash; browser-inferred language; dictionaries shipped to the client; fallback logic duplicated in components.
- **Rule:**
  - Locale-prefixed routes `/en/` and `/uk/` via `generateStaticParams`. Locale-less URLs serve static English pages with a minimal early client-side redirect only when a Ukrainian preference was explicitly stored; explicit locale URLs always win; language is never inferred from the browser. Canonical and alternate-language metadata are correct; the canonical for a locale-less URL is a `<link rel=canonical>` to `/en/`, never a host redirect (AD-8).
  - Documented limitation: with JS disabled after a stored preference, locale-less URLs show English (PRD-H8).
  - Not-found pages are localized per locale (AD-12).
  - Required tests: no visible language flash; Back/Forward; query strings and fragments preserved; JS disabled; preference from a previous session; accessibility and SEO.
  - UI strings: typed repository dictionaries read in Server Components; Client Components receive only the strings they need; plurals and formatting via `Intl`. No i18n library.
  - Content fallback and Language Availability logic live in the render-model builder, never in components.
  - `lang` attributes are set per page and per English-fallback section.
  - The CMS interface is English-only.
- **Results (reference notes; the Rule above is unchanged):**
  - **SP-F3, AD-19 part.** Owner-accepted 2026-11-27, LOCAL only. Evidence: `../tickets/epic-public-project-page/evidence/sp-f3-head-scripts.md`.
    - The L1 early redirect works as specified: `/?q=1#f` → `location.replace('/uk/?q=1#f')`, read from a guarded `localStorage` key `locale` (`en`/`uk`).
    - No paint entry was recorded for `/`: no first paint (FP) or first contentful paint (FCP) on Chromium, and no FCP on Firefox and WebKit, which do not expose FP.
    - Explicit locale URLs never redirect.
    - Storage is decided: `localStorage`, no cookie unless L2 is triggered.
    - SP-F3's AD-17 notes are not applied here.
  - **SP-7, LOCAL result.** Story 6.6, PR #36, merged 2026-11-28 as `87a884d`. Plan: `../tickets/epic-public-project-page/tickets/story-locale-routing-l1-and-localized-not-found-pages-plan.md`.
    - L1 is implemented: an `app/[locale]` root layout, a separate locale-less `/` that carries the only head script, and localized `404.html`, `en/404.html` and `uk/404.html`.
    - The permanent suite (`e2e/site/locale-routing.spec.ts` with `not-found.spec.ts`) passes on Chromium, Firefox and WebKit under a local option-B CSP and host-rule emulation. It covers:
      - Back/Forward with no loop;
      - query and fragment kept;
      - no JS;
      - a preference from a previous session;
      - the crawler view;
      - browser language never used;
      - invalid or unavailable storage;
      - localized 404s;
      - zero CSP violations and no serious or critical axe violation.
    - L2 is not triggered.
  - **Limits on these results:**
    - LOCAL only, not host-verified (4.4, 9.17, 9.13). The test CSP is option B, which stays a candidate (approval in 2.11). The V1 gate stays pending.
    - Paint Timing shows only *reported* entries; a paint queued but not yet reported when `/` unloads would be missed. "No visible language flash" is therefore supported, not established visually.
    - On Firefox, the no-JS row runs without a stored `uk`, because of a Playwright limitation accepted by the Owner.
    - Whether the host answers 200 for an extensionless `/en/404` is unverified (`deferred-work.md`).
    - SP-F3 and SP-7 stay pending in the gate list.

### AD-20 — Environments, packaging and delivery

- **Status:** Approved-conditional (gate: V1; amended 2026-11-07, Simplification A, B)
- **Binds:** CI/CD, all deployables; FR-42, NFR-CI-1..2, NFR-A11Y-2, NFR-SEC-4, NFR-COMPAT-1
- **Prevents:** staging leaking unpublished content; production credentials reaching CI; untested images in production; deploy-order incompatibilities; a site built against an export its code does not understand.
- **Rule:**
  - Environments: Local, CI, Staging, Production. Staging has production-grade access protection. Staging and Production have separate credentials, databases, storage, encryption secrets and auth configuration. CI uses isolated test data and never inherits Production credentials or content. No per-PR preview environments for the MVP.
  - `apps/api` and `apps/cms` (Next.js standalone output) ship as OCI images built once in CI, promoted unchanged Staging → Production, deployed by digest, never by mutable tag; config and secrets stay outside images. `apps/site` exists only as deployments produced by `site-sync` (AD-10).
  - PR gates (blocking): typecheck, lint incl. import boundaries, unit tests, integration tests on real PostgreSQL 17 and 18, Playwright smoke on the Chromium, Firefox and WebKit engines, automated accessibility checks, dependency audit, secret scan, public-bundle composition check. JS size is measured; it gates only once a budget is set. `NEXT_TELEMETRY_DISABLED=1` in CI.
  - Content builds are deployments too: AD-12's Verify step applies the NFR-CI-1 and NFR-A11Y-2 gates to every `site-sync` build.
  - Main: build images → migrate Staging (expand-only) → deploy api → deploy cms → `site-sync` (runs only if the API deploy succeeded, so export and site share a commit) → unauthenticated smoke tests. Production: manual approval, same images, same migration steps, same order.
  - Export compatibility: export changes are expand/contract (AD-3); the site build validates the export schema version and a mismatch fails safely while the old site keeps serving (AD-24). No contract-window check.
  - AD-22's CI hardening applies to every workflow: the host credential only in a deploy job separate from build and dependency code, actions pinned by commit SHA, no `pull_request_target`.
  - Test artifacts from Staging or Production runs are never uploaded.
  - Launch adds link validation and controlled performance-regression checks (NFR-CI-2).

### AD-21 — Backups and recovery

- **Status:** Approved-conditional (gate: MV-5, Launch restore drill; amended 2026-11-07, Simplification F)
- **Binds:** managed PostgreSQL backups, dump job, backup storage, media bucket versioning; NFR-REL-3, NFR-REL-4, LR-5
- **Prevents:** silent backup failure; one provider holding the only backups; a restore republishing withdrawn content or reviving sessions or pre-restore editor tokens; unrecoverable encryption keys; a restored DB referencing unrecoverable masters.
- **Rule:**
  - Provider-managed PostgreSQL backups or PITR with verified recovery capability, meeting NFR-REL-3 (≤ 24 h data loss, restore within 24 h).
  - Plus a lightweight scheduled encrypted `pg_dump`, read through the named read-only backup role (AD-22), to independent storage at a separate provider or account; dump retention 30 days (baseline, subject to cost). The job pings an external monitor on success; the monitor emails the Owner when no ping arrives within 26 h.
  - Encryption key escrowed offline (password manager + a second offline copy); never held only in CI or the hosting account.
  - No backup manifests, backup policy endpoint, deletion gates or custom orchestration.
  - Media (Launch): object versioning on the media bucket with noncurrent-version retention ≥ the DB backup retention (AD-16).
  - Post-restore: regenerate `db_epoch` (every pre-restore ETag becomes stale, AD-5); revoke all sessions; set `auto_rebuild_enabled` false until the Owner reviews a diff of the restored live set against the deployed site; re-enabling sets `content_version` above the deployed version so the reviewed rebuild passes the deploy check (AD-10). Restore never auto-publishes and never republishes content withdrawn after the restore point.
  - MVP: DB restore rehearsal into an isolated scratch PostgreSQL before MVP completion (MV-5). Launch: full DB + media drill, documented. Both drills record elapsed time; exceeding NFR-REL-3's 24 h restore target fails the drill. Nothing counts as verified before it is tested.

### AD-22 — Secrets, observability and operations

- **Status:** Approved-conditional (gate: Launch security gate; CI checklist enforced in the `site-sync` workflow story; amended 2026-11-07, Simplification A, C, F)
- **Binds:** all environments, CI, logging, provider accounts; NFR-SEC-3, NFR-SEC-4, NFR-SEC-5, NFR-OPS-1, LR-2, LR-5
- **Prevents:** secrets or private content in the repository, logs, CI artefacts or caches; health checks that wake and bill free-tier services; unrecoverable credential compromise; dependency code reaching the deploy credential; provider accounts undermining CMS security.
- **Rule:**
  - Environment-specific secret inventory, each entry with owner, storage location and rotation procedure: DB credentials per named role (API runtime, migration, backup reader, break-glass), Better Auth secret, TOTP-replay key, object-storage keys (API), backup-storage writer credential, `host-observe`, host deploy credential, `export` credential, `ci-dispatch` (API: workflow dispatch and run-status read on this repository only), a staging-access read credential for external verification reads (staging only), backup encryption key. Least privilege throughout.
  - Host credentials are split: `host-observe` (held by the API, read-only deployment metadata, AD-11) and the host deploy credential (upload, promote, purge; held only by the `site-sync` deploy job on the protected branch, and the effective root of public content).
  - Documented incident recovery for a compromised DB credential, host deploy credential, `export` credential, auth secret and backup encryption key.
  - Nothing sensitive is committed, even while private (`.env.example` only). Pre-commit and CI secret scanning; full repository and Git-history audit before any visibility change.
  - Assume the repository may be public: no content in CI logs; workflow inputs carry no content; the only CI artifact is the built public site, uploaded after the public-safety scan with 1-day retention and repository access restrictions; CI caches hold dependencies only (the Next.js build cache is not cached unless proven content-free); the host deploy credential never coexists with dependency or project code (the deploy job runs only a pinned deploy CLI).
  - CI hardening checklist (former SP-9, enforced in the `site-sync` workflow story): build and deploy jobs split; third-party actions pinned by commit SHA; no `pull_request_target`; credentials scoped per job; no content in logs, artifacts or caches.
  - Dependencies are pinned to exact published versions with a committed lockfile; nothing is installed from, or verified against, an upstream main branch; verification source reads cite the release tag.
  - Provider-account inventory: GitHub, static and API hosts, database, object storage, backup storage, DNS/registrar and the external monitor, each with phishing-resistant MFA where offered, recovery codes stored offline and apart from the CMS backup codes, and a registrar lock on the domain. Checked at the Launch security gate.
  - Launch security gate: the provider-account inventory is checked and NFR-SEC-5 (OWASP ASVS 5.0 L1) is verified before Launch.
  - Logs are structured JSON with redaction of passwords, tokens, cookies, TOTP codes and recovery codes.
  - Monitoring distinguishes public-site availability, CMS/API availability, backup freshness, site divergence (the 2 h dead-man heartbeat, AD-11) and removal failures. External monitor with email alerts; API checks are low-frequency so they do not wake free-tier services or raise cost. Security alerts (second factor failed after a correct password, post-promotion mismatch, removal failed) use the same external channel with event type and time only.
  - Error tracking is optional; default is logs only.
  - Short versioned runbooks without secrets: public site update failed or divergent, emergency takedown (AD-11), conventional code rollback (AD-24), break-glass auth, restore, rotation of each secret.

### AD-23 — Hosting strategy and cost control

- **Status:** Approved-conditional (gate: V1, V2, V3; amended 2026-11-07, Simplification C)
- **Binds:** provider selection, all environments; NFR-REL-1, NFR-REL-2
- **Prevents:** choosing providers from advertised allowances; uncontrolled charges; vendor lock-in; silent runtime downgrades; a stack that has expired or drifted when the Owner returns after a long gap.
- **Rule:**
  - P0: local dev and MVP staging at about $0/month recurring (excluding domain); staging-only limits accepted if they do not invalidate requirements under verification. P1: cheapest reliable production meeting the PRD; about $20–30/month is an upper planning reference, $0–10 preferred. Production is decided at the Launch gate from measured staging behaviour; no paid production infrastructure provisioned early.
  - Requirements first (V1: two candidate stacks, progressive elimination, ~12 h cap): AD-12's host pass/fail requirements plus managed PostgreSQL backup window, provider inactivity policies, runtime compatibility, provider-terms compliance and acceptable cost, before any weighted scoring on latency, cost, lock-in and ops effort. The host decision record is presented for explicit Owner approval.
  - Bursty use: V1 also covers provider inactivity policies (suspension, expiry, deletion) across the Owner's long gaps between uses, credential and token expiry, and dependency drift between bursts handled by automated update PRs.
  - A host that cannot safely restrict old deployment URLs, remove sensitive content or identify the active deployment's version is rejected, not engineered around.
  - Cost control: prefer free plans that reject work rather than bill; billing alerts are not caps; configure available limits on usage-based providers; record expected and plausible worst-case monthly cost; maintain a P0/P1 monthly estimate (requests, compute, memory, storage, network, CI minutes, backups, supporting services).
  - Version gates: targets Node 26 / PostgreSQL 18; hosting gates Node security-supported LTS ≥ 24, PostgreSQL supported major ≥ 17; any deployed fallback is recorded as an explicit decision.
  - Portability: OCI images, standard PostgreSQL, S3 API, plain static files, so moving P0 → P1 is configuration, not a rewrite.

### AD-24 — Render-model contract, export and builder

- **Status:** Approved-conditional (gate: SP-6); amended 2026-11-07 (Simplification B: rollback and contract-support windows removed; conventional code rollback)
- **Binds:** `apps/api` domain, `packages/contracts`, `packages/public-ui`, `apps/site`, `apps/cms` Preview; FR-5, FR-19, FR-28, FR-29, FR-41
- **Prevents:** Preview and public output diverging; site code consuming an export it does not understand; content semantics living in components; URLs built twice; Owner-only data or Anonymized employer names reaching public output.
- **Rule:**
  - One render-model builder in the `apps/api` domain layer produces render models for both Preview and the site export, including fallback, availability and related-item data (PUB-REF-2).
  - The export is the live set only, through the public allowlist projection, read in one snapshot transaction together with its `content_version`, and served under the `export` policy (AD-15). It never contains Working Copies.
  - The render-model contract is versioned in `packages/contracts` as the export schema version; each site commit declares the version it consumes. The site build validates the export against its own Zod schema and version; a mismatch fails safely before upload and the old site keeps serving.
  - Export changes are expand/contract (AD-3): the version the previously deployed site commit consumes stays servable until a later release removes it.
  - Code rollback is conventional: `git revert` and redeploy through the main pipeline; the API image redeployed by its previous digest; host-level promotion of an older site deployment only if no removal or redaction happened since (otherwise revert and rebuild). While an older site deployment is promoted by hand, `auto_rebuild_enabled` stays false until the revert is deployed, or the next run re-promotes the newer build. No CMS rollback UI, rollback window, contract-support window or code-release operations.
  - Addressing: render models carry no URL strings for internal targets. Internal links are typed `RouteRef` (kind, locale, slug, ADR number) and media usages are `MediaRef` (asset ID, sha256, dimensions, variant widths). `packages/contracts` owns the path functions (AD-8 scheme, canonical trailing slash, build media path). `packages/public-ui` resolves refs only through an addressing context supplied by the app: `apps/site` gives public paths, `apps/cms` gives Owner-only Preview routes (AD-13).
  - Public projection: the builder emits only fields on an explicit per-type public allowlist in `packages/contracts`. Owner-only fields (NDA flags, governance internals, saved-at/saved-from, Owner notes) and Anonymized employer names never enter render models, the export, metadata or JSON-LD; client islands receive only the fields they render. The build job's scan checks built output for Anonymized employer strings and private-field markers before upload (AD-12).
  - Shared code alone is not proof of FR-28 equality; AD-13's parity suite is.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| DB naming | snake_case, singular table names as in AD-4 (`content_item`, `published_revision`, ...). Content State and other derived facts are generated columns, never written. |
| TypeScript types | DB types derived from the schema and CI-checked against it (AD-3); API/CMS/site payload shapes come from Zod schemas in `packages/contracts`; no hand-copied duplicates. |
| Identifiers | References use stable item/asset IDs, never slugs or URLs; render models use `RouteRef`/`MediaRef` (AD-24). Site builds are identified by content version + commit (+ CI run ID in `site_build`). ID generation avoids PG18-only functions (AD-3). |
| Time | All instants are `timestamptz` from the DB clock, never the app clock; wire format RFC 3339 UTC with milliseconds; deadlines compared in SQL. |
| Error shape | RFC 9457 problem details with a stable machine-readable `code`. A closed snake_case `ProblemCode` enum in `packages/contracts` is the only source of codes; the API wraps every response, Better Auth included, as problem+json; 401 and 403 carry sub-codes that tell session expiry, insufficient context and step-up apart; the CMS maps non-problem upstream errors to one `upstream_unavailable` code. |
| HTTP status | 401 before resource lookup; 409 business-rule conflict; 412 stale `If-Match` with `reason` (`saved_elsewhere`, `published`, `discarded`, `unpublished`, `restored`); 413/415/422 upload size/type/validation; 422 validation; 428 missing `If-Match`; 429 throttled, with the retry time (AD-14); 503 retryable lock timeout. |
| Concurrency | One opaque ETag = (`db_epoch`, `edit_version`); `edit_version` increments in every transaction that changes the item; every mutating item request sends `If-Match` (AD-5). Publication has no locks or fencing beyond the Publish transaction; `site-sync` serialization is best-effort (AD-10). |
| Visibility status | Derived, never stored (AD-11): Live / Published, updating public site / Not confirmed / Public site update failed + Retry now; removal: requested / verified (date) / failed. One mapping in `packages/contracts`. `site_build` is a log, not a state machine. |
| Validation | Two tiers in `packages/contracts` (AD-6, D6). Save: incomplete Drafts allowed, but shape, data types, safe values, size and complexity limits, allowed rich-text nodes and attributes and security invariants are enforced. Publish: required fields, cross-field consistency, references and dependencies, locale rules, NDA restrictions, lifecycle constraints and release invariants. |
| Content bodies | Per-type `schema_version`; localized locale maps; rich text as the AD-18 tree; upgrades in memory only. |
| Public URLs | Flat, locale-prefixed, one canonical trailing-slash form, non-localized slugs (AD-8). |
| Styling | `.module.scss` + CSS custom properties for tokens; `@use`/`@forward` only. |
| Client storage | Public pages: locale and theme preferences only. CMS: Owner auth cookie only; no tokens in `localStorage`. |
| Logging | Structured JSON, redacted (passwords, tokens, cookies, TOTP codes, recovery codes); no content in CI logs. |
| Security events | `security_event` with minimal metadata, 90-day configurable retention, lazy cleanup. |
| Config and secrets | Outside images and repository; per-environment stores; `.env.example` only. |
| Migrations | Hand-written SQL, expand/contract, separate step, explicit `STORED`, timeouts set. |
| Test types | Vitest unit; integration on real PostgreSQL 17 and 18 (concurrency, lifecycle, RI, migrations); Playwright E2E on Chromium, Firefox and WebKit incl. AU-9 re-auth; permanent suites: Preview parity (SP-6), locale routing (SP-7), OG images (SP-5), the lifecycle and concurrency suite (AD-5), the publication regression suite (V2 scenarios: duplicate and delayed runs, lost dispatch, forced failure, old-run refusal, removal → 404), the epic 7 auth regression suite (SP-A3 remainder); automated accessibility checks in CI and in the build job's Verify step. |
| Deploy units | api/cms by image digest; site only via `site-sync` builds (AD-10). |
| Definition of Done (teach-back) | Stories that implement or change AD-1, AD-3..AD-5, AD-7, AD-9..AD-16 or AD-21..AD-22, or introduce a concept new to the Owner, carry a short "can explain it" note: how it works, why it was chosen, important failure scenarios. Trivial work is exempt. `learning-explainer.md` is the architecture-level companion. |
| Contribution log | LR-2's honest account of the BMAD and Claude Code contribution is kept in a contribution log (what AI proposed, what the Owner changed or rejected), never in commit trailers (CLAUDE.md forbids AI attribution in commits). |
| Public evidence | Verification evidence (tests, CI, accessibility, performance) is curated, content-free and published deliberately; raw CI logs are never public evidence. |

## Stack

| Name | Version | Notes |
| --- | --- | --- |
| Node.js | 26 LTS | Target; Node 24 LTS is the recorded fallback |
| TypeScript | 6.0.3 | Latest 6.0.x patch; typescript-eslint peer range is below 6.1; TS 7 not used yet |
| Starter: create-next-app | pinned with Next.js 16.4.5 | For `apps/site` and `apps/cms` with overrides: no Tailwind, no Cache Components, Agent feedback off, explicit AGENTS.md choice (no collision with the repo's agent instructions), linter per the Deferred ESLint/Biome decision; `NEXT_TELEMETRY_DISABLED=1` in CI. `apps/api` is assembled by hand |
| Next.js | 16.4.5 | 16.x line, App Router; Cache Components off (revisit only with the CMS CSP choice) |
| React | 19.3.1 | 19.x line |
| Fastify | 5.12.8 | 5.x line |
| Kysely | 0.29.8 | Query builder, no ORM; stay on the range Better Auth accepts |
| kysely-codegen | 0.20.0 | Candidate (last release predates Kysely 0.29); CI regeneration check on PG 17/18; fallback CI-checked hand-written types (AD-3) |
| Zod | 4.6.7 | Shared contracts |
| pnpm | 12.18.0 | Workspaces; no Turborepo |
| Vitest | 5.1.0 | Unit + integration |
| @playwright/test | 1.65.0 | E2E |
| Testcontainers | 12.2.1 | Candidate for real-PostgreSQL CI |
| PostgreSQL | 18.6 | Target; 17.x supported fallback; Neon supports PG 18 (verified 2026-11-06) |
| better-auth | 1.7.29 | Latest stable 1.7.x release, frozen and pinned exactly at SP-A3 (3.1) Plan start on 2026-12-06 (Owner Decision 2026-12-06; was 1.7.18); npm `latest`, published 2026-11-28 with provenance; tag v1.7.29. Conditional on SP-A3; any later version change re-verifies the critical security invariants before it merges. Defaults by source read at tag v1.7.29 (unchanged from 1.7.18; confirmed in the SP-A3 evidence): `storeBackupCodes` 'encrypted', `accountLockout` 10 attempts / 900 s (configurable); accepts Kysely `^0.28.17 \|\| ^0.29.0`. 1.8 still beta (1.8.0-beta.12), not adopted |
| otpauth | 9.6.0 | Optional; only if a replay mechanism needs it |
| @simplewebauthn/server | 14.0.3 | Optional; WebAuthn later |
| argon2 / @node-rs/argon2 | 0.45.2 / 2.2.2 | Candidates for Argon2id hashing |
| sharp | 0.35.5 | Image normalization and variants |
| file-type | 22.3.0 | Candidate for file-signature detection |
| @tiptap/core | 3.33.0 | Candidate editor (SP-F4) |
| react-aria-components | 1.22.1 | Candidate for CMS widgets |

Versions verified 2026-11-06 and revalidated at implementation start. Packages without a verified version (e.g. the Sass compiler) are pinned then. Every dependency is pinned to an exact published version, never to an upstream main branch (AD-22).

## Structural Seed

### Containers and deployment

```mermaid
flowchart TB
  visitor["Visitor browser"]
  owner["Owner browser"]
  subgraph public_edge["Public delivery"]
    host["Public static host / CDN: production deployment + metadata, protected historical deployments"]
  end
  subgraph owner_side["Owner surface"]
    cms["CMS origin: apps/cms container (CMS + Preview)"]
    api["apps/api container (Fastify)"]
  end
  subgraph data["Private data"]
    pg[("PostgreSQL (provider-managed backups)")]
    obj[("Private object storage: masters, variants (versioned)")]
  end
  subgraph ci["CI: GitHub Actions"]
    decide["site-sync Decide"]
    cibuild["Build job: export credential, no deploy or DB credential"]
    cideploy["Deploy job: host deploy credential only"]
    cimain["Main pipeline: migrate, deploy api, cms, then site-sync"]
  end
  backup[("Independent dump storage, separate account")]
  djob["Dump job (pg_dump, read-only role)"]
  monitor["External monitor (heartbeats, alerts)"]

  visitor -->|HTTPS GET static pages| host
  owner -->|HTTPS, session cookie| cms
  cms -->|forwards /api/*| api
  api -->|application role| pg
  api --> obj
  api -->|ci-dispatch: dispatch site-sync, read run status| ci
  api -->|host-observe: production deployment metadata| host
  decide -->|export: desired version, schema version, commit| api
  decide -->|production deployment metadata| host
  cibuild -->|export: live public projection| api
  cideploy -->|upload, check, promote, purge| host
  decide -->|in-sync heartbeat, alerts| monitor
  djob -->|dump| pg
  djob -->|encrypted dump| backup
  djob -->|heartbeat| monitor
  monitor -->|availability check| host
  monitor -->|low-frequency health| api
```

### Publication sequence

```mermaid
sequenceDiagram
  actor Owner
  participant CMS as apps/cms
  participant API as apps/api
  participant DB as PostgreSQL
  participant SS as site-sync (CI)
  participant HOST as Public host
  Owner->>CMS: Publish (reviewed ETag, NDA checklist at Launch)
  CMS->>API: POST publish with If-Match (db_epoch, edit_version)
  API->>DB: one tx: checks (412/422/409), immutable revision from W, live pointer + live refs, slug at first publish, clear W, edit_version++, content_version++, live_content_version
  API-->>CMS: Published, updating public site
  API->>SS: dispatch (failure logged; lazy check and hourly run catch up)
  SS->>API: Decide: desired version, schema version, commit (export credential)
  SS->>HOST: Decide: production deployment metadata
  Note over SS: in sync: heartbeat and exit; disabled or 3 failures: alert
  SS->>API: Build job: fetch export (one snapshot, live public projection)
  SS->>SS: Build job: Zod + schema version, static export + version.json, Verify gates and public-safety scan
  SS->>HOST: Deploy job: upload without promoting
  SS->>HOST: Deploy job: check production version <= ours and commit ancestry, then atomic promote
  Note over SS,HOST: residual race between check and promote accepted (AD-10)
  SS->>HOST: verify after promotion, purge removed paths, protect superseded deployments
  API->>HOST: host-observe: observed version (CMS shows Live when >= live_content_version)
```

### Core entities

```mermaid
erDiagram
  content_item ||--o| project : "subtype"
  content_item ||--o| case_study : "subtype"
  content_item ||--o| public_adr : "subtype"
  content_item ||--o| experience_entry : "subtype"
  project ||--o{ case_study : "parent of"
  project ||--o{ public_adr : "parent of"
  case_study ||--o{ public_adr : "parent of"
  content_item ||--o{ published_revision : "has revisions"
  content_item |o--o| published_revision : "live pointer"
  content_item ||--o{ content_reference : "source of (working, live)"
  content_item ||--o{ content_reference : "target of"
  media_asset ||--o{ content_reference : "target of"
  published_revision ||--o{ nda_confirmation : "authorized by"
  content_item |o--o{ slug_registry : "reserves"
  content_item ||--o{ removal_record : "removed paths"
  site_state ||--o{ site_build : "desired version built by"
  framework_user ||--o{ framework_session : "has"
  framework_session ||--|| session_security_context : "context"
  framework_user ||--o{ security_event : "subject of"
```

### Source tree

```text
apps/
  site/                 # static-export public Next.js app; builds from one export snapshot
  cms/                  # dynamic Next.js CMS + Preview; forwards /api/*; editor; no DB credentials
  api/                  # Fastify; sole DB owner
    src/domain/         # lifecycle, NDA, references, render-model builder
    src/application/    # use cases, transactions, lock ordering
    src/adapters/       # http routes + policies, db (Kysely), storage, auth (Better Auth), site-sync dispatch, host metadata
    src/cli/            # bootstrap and break-glass (trusted environment only)
    migrations/         # hand-written SQL
packages/
  public-ui/            # public components, compositions, rich-text renderer
    tokens/             # tokens.json (source of truth) + generated tokens.css, tokens.ts
  contracts/            # Zod schemas, render-model/export schema versions, rich-text schema, upgrade functions
.github/workflows/      # main pipeline, site-sync
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1..FR-3, FR-5..FR-11 public identity, profile, case studies, evidence, ADRs | `apps/site`, `packages/public-ui`, render-model builder | AD-1, AD-4, AD-7, AD-12, AD-17, AD-24 |
| FR-4 deep links | `slug_registry`, build redirects | AD-8 |
| FR-12..FR-18 localization | `apps/site` routes + head script, contracts, render-model builder | AD-6, AD-19, AD-24 |
| FR-16 localized metadata and Open Graph | `apps/site` build | AD-19, AD-12 |
| FR-19..FR-23 access, MFA, throttling, sessions, recovery | `apps/api` auth integration + gate, `apps/cms` | AD-14, AD-15 |
| FR-24..FR-26, FR-30, FR-34 authoring and lifecycle | `apps/api` domain + schema, `apps/cms` | AD-3, AD-4, AD-5, AD-6, AD-18 |
| FR-27 expiry during editing | `apps/cms` editor, `apps/api` | AD-5, AD-14 |
| FR-28 Preview | `apps/cms`, render-model builder | AD-13, AD-24 |
| FR-29 Publish | Publish transaction, `site-sync`, public host, CMS visibility status | AD-10, AD-11, AD-12 |
| FR-31, FR-32 Unpublish, Delete | lifecycle transactions, `removal_record`, `site-sync`, emergency-takedown runbook | AD-4, AD-7, AD-8, AD-11 |
| FR-33 media | `apps/api` media module, object storage | AD-16, AD-21 |
| FR-35..FR-37 NDA | `apps/api` gates, `nda_confirmation` | AD-9 |
| FR-38, FR-39 themes, motion | `packages/public-ui`, head script | AD-17 |
| FR-40, FR-41 discoverability, structured data | `apps/site` static routes, render-model builder | AD-12, AD-17, AD-19, AD-24 |
| FR-42 restricted staging | environments, host protection | AD-12, AD-20 |
| FR-43 accessibility statement | `apps/site` | AD-17 |
| NFR-PERF-1..4, NFR-PE-1..2, NFR-COMPAT-1..2 | `apps/site`, `packages/public-ui`, CI | AD-2, AD-17, AD-20 |
| NFR-PUB-1 | Publish transaction + `site-sync` | AD-10, Validation Gates V2 |
| NFR-REL-1, NFR-REL-2 | static deployments | AD-1, AD-12, AD-23 |
| NFR-REL-3, NFR-REL-4 | managed backups, dump job, media versioning | AD-21 |
| NFR-OPS-1 | external monitor | AD-11, AD-22 |
| NFR-A11Y-1..3 | `packages/public-ui`, `apps/cms`, CI, build-job Verify step | AD-12, AD-17, AD-20 |
| NFR-SEC-1..5 | headers/CSP, renderer, secrets, CI, Launch security gate | AD-14, AD-17, AD-18, AD-20, AD-22 |
| NFR-CI-1..2 | CI, build-job Verify step | AD-12, AD-20 |
| NFR-PRIV-1..4 | `apps/site`, fonts, storage | AD-17, AD-19, AD-22 |
| LR-1..LR-5 | Launch gate | AD-6, AD-9, AD-21, AD-22, Validation Gates |

## Validation Gates

SP-F4a has run and was accepted by the Owner on 2026-11-12. SP-F3 (AD-19 part) and SP-7 have LOCAL results recorded under AD-19 but stay pending until host-verified. SP-F2 has an accepted LOCAL lab result and the approved Launch JS budget recorded under AD-17, and stays pending until host- or field-verified. No other gate below has run yet. Gates are workstream-specific: work blocked by a gate waits for its exit criteria; independent work proceeds. Mandatory security and reliability checks are never waived. Spike code is disposable unless reviewed and tested like product code. A timebox is a cap: an inconclusive result is recorded as inconclusive or failed with options, never passed. A failed gate reopens the named decision explicitly; no unreviewed workarounds. Capacity pressure never waives a gate guarding a floor of the MVP capacity rule (Deferred).

| Gate | Proves | Gates | Milestone: blocks / can proceed | On failure |
| --- | --- | --- | --- | --- |
| V1 host capabilities (2 candidate stacks, progressive elimination; ~12 h cap) | Atomic or non-partial production deploy; authenticated staging incl. per-deployment URLs; protected or removable historical/per-deployment URLs; the active version identifiable from deployment metadata; standard rollback; practical manual emergency access restriction or takedown; HSTS/CSP/noindex headers and the CSP delivery options (absorbs SP-F1); per-locale 404; managed PostgreSQL backup window; inactivity policies; acceptable cost. Output: the host decision record for Owner approval | AD-1, AD-10, AD-12, AD-17, AD-20, AD-21, AD-23 | MVP. Blocks host-specific integration and the staging host choice. Contracts, UI, tokens, lifecycle proceed | A candidate that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around; next candidate; reopen AD-23 if none passes; CSP limitation presented for approval, no automatic `unsafe-inline` |
| V2 publish→visible, ordering and failure (~10 h) | ≥ 20 staging runs, p50/p95 Publish commit → production serves the version (closes OQ-2, PRD-H6); lost-dispatch catch-up; duplicate and delayed runs; forced build failure (old site keeps serving, failure shown); an old run re-run refused by the check; unreadable production version → "Not confirmed"; Unpublish purge → 404 on public and historical URLs; emergency takedown timing | AD-1, AD-10, AD-11, AD-12, AD-16 | MVP. Blocks final NFR-PUB-1 and publication-pipeline completion; scenarios become the permanent publication regression suite | Latency miss: caching → PRD revision via PRD-H6 → incremental delivery (reopen AD-10, AD-12). Ordering, failure or removal miss: reopen AD-10 / AD-11 |
| V3 proxy trust + hash cost (~4 h) | SP-A1: CMS-origin forwarding preserves Cookie, Origin, Sec-Fetch-*, sets no cache; client IP not spoofable. SP-A2: Argon2id memory and latency on the candidate API host | AD-14, AD-23 | MVP. Blocks auth integration through the CMS origin and hashing parameters | Reopen AD-14 topology; adjust hash parameters or host |
| SP-A3 AU-1 go/no-go (~12 h) | Against the exact pinned better-auth release (1.7.29, the latest stable 1.7.x frozen at Plan start on 2026-12-06; Owner Decision 2026-12-06): A3-1..A3-3 MFA stamp/context only from trusted hooks, unforgeable, enforced on all endpoints; A3-4 raw DB token cannot authenticate; A3-20 full endpoint-policy enumeration; A3-21 TOTP replay under concurrency; A3-22 concurrent backup-code consumption. Every other SP-A3 check (A3-5..A3-19 and the additions: enrolment token required, 2FA-disable blocked, layered throttling and its negative tests) is epic 7's permanent regression suite (story 7.11), which must pass before epic 7 counts as verified and before any Better Auth version change merges. No security check is removed | AD-14, AD-15 | MVP. Go/no-go blocks auth-sensitive implementation; the regression suite blocks epic 7 verification | A3-1..A3-4 or A3-20 fail → reopen AU-1 (Better Auth); A3-21 fail → R1 or upstream fix; A3-22 fail → reopen backup-code storage; a regression-suite failure reopens the corresponding rule |
| SP-F2 JS baseline | Initial compressed JS and main-thread cost on representative routes. **LOCAL lab result 2026-11-28** (spike 6.8, `85844ac`): initial external JS 135,668 B estimated gzip-6, ≈ 99.5 % framework (approximate); NFR-PERF-1 medians within target on Homepage and Project page. Launch JS budget approved: ≤ 160,835 B offline gzip-6. Not host- or field-verified (AD-17 Results) | AD-17 | MVP measurement; budget gates at Launch | Set budget from data |
| SP-F3 head scripts | Theme + locale scripts: ordering, no flash, CSP-compatible | AD-17, AD-19 | MVP | Reopen AD-17 theme/locale delivery |
| Font verdict (6.11) | Licences, Latin and Ukrainian Cyrillic glyph coverage, self-hosting format, `next/font/local` delivery shape (full-coverage file per weight or multi-call) and its byte cost, preload set; needs no CSP or hosting result | AD-17 | MVP, before 6.10 | Reopen the AD-17 font rule; keep the system font stack |
| SP-F4a schema/editor subset | Paragraph/text subset converts bidirectionally with the candidate editor. **Accepted 2026-11-12** (Chromium only): no text loss on load, and stored-schema rules R1–R6 are adopted for 1.6 (AD-18) | AD-18 | MVP, before relying on the long-term schema | Adjust the schema before content accumulates |
| SP-F4 editor PoC | Tiptap ↔ schema round-trip, paste, unsupported nodes, keyboard accessibility, Preview and revision compatibility | AD-18 | Launch | Select another editor; schema unchanged |
| SP-5 Open Graph images | OG images under static export incl. Ukrainian glyphs | AD-19 | Launch (FR-16) | Pre-generation fallback |
| SP-6 Preview parity | DOM + visual + functional parity harness runs in CI | AD-13, AD-24 | MVP permanent test | Reopen AD-13 / AD-24 |
| SP-7 locale routing L1 | No flash, Back, no-JS, crawler view. **LOCAL result 2026-11-28** (story 6.6, `87a884d`): the permanent suite passes on 3 engines under local option-B emulation. Not host-verified, and no visual no-flash claim (AD-19 Results) | AD-19 | MVP permanent test | Choose L2 (host cookie redirect); reopen AD-19 |
| SP-M1 upload path | Proxy size/time limits, streaming | AD-16 | Launch | Presigned `incoming/` fallback |
| SP-M2 processing | Memory/CPU per upload at 40 MP, WebP quality, AVIF affordability | AD-16 | Launch | Lower limits; adjust widths/quality |
| SP-M3 release size | Release size and file count with realistic media; host upload limits; publish→visible latency impact | AD-16, AD-10 | Launch | Move media to a public media bucket with a separate exposure review |
| NFR-REL-1 drill | API and DB stopped, restart, cache eviction, API redeploy: published pages load completely throughout; framework caching never counted as evidence | AD-1, AD-12 | MVP: epic 9 staging verification, then a permanent drill before Launch | Reopen AD-1 / AD-12 |
| MV-5 restore rehearsal | A real backup restored into scratch PostgreSQL, integrity checked; `db_epoch` regenerated, all sessions revoked, `auto_rebuild_enabled` false until the Owner reviews the diff of the restored live set against the deployed site; elapsed time recorded against NFR-REL-3's 24 h target | AD-21 | Before MVP completion | Fix backup/restore before MVP sign-off |
| Launch restore drill | Full DB + masters (object versions) restore, integrity, variants regenerated, site rebuilt after Owner diff review and verified (NFR-REL-4); elapsed time within NFR-REL-3's 24 h target | AD-21, AD-16 | Before Launch | Launch blocked; reopen AD-21 |
| Launch security gate | Provider-account inventory complete (MFA, offline recovery codes, registrar lock); NFR-SEC-5 OWASP ASVS 5.0 L1 verified | AD-22 | Before Launch | Launch blocked until fixed |

Removed 2026-11-07 (Simplification C): SP-1, SP-2, SP-3 (absorbed into V1/V2); SP-4 (a story mitigation); SP-8; SP-9 (its checklist is in the `site-sync` workflow story, AD-22); SP-F1 (absorbed into V1); SP-A1/SP-A2 (now V3); the separate SP-H1 bake-off (the Owner-approved host decision record stays, V1); SP-M3's dependence on the lane (SP-M3 itself stays a Launch gate, above).

## Deferred

| Item | Why it can wait | Revisit when |
| --- | --- | --- |
| Hosting providers (static host, API, DB, storage, dump storage, monitor) | Requirements-first (Neon PG 18 support verified 2026-11-06); shortlist A Cloudflare static + Cloud Run + Neon + R2, B Netlify + Render paid + Neon + R2, VPS fallback | V1 (MVP staging); production part at the Launch gate |
| Host-enforced conditional promotion (strict non-regression) | Not required: the check-to-promotion race is an accepted residual risk (AD-10) | A V1 candidate offers it natively; adopt only as configuration |
| NFR-PUB-1 final value (OQ-2) | Approved target ~1 min (provisional), pending V2 measurement; OQ-2 unresolved; the PRD expected validation before Architecture finalization, a product reconciliation pending as PRD-H6 | V2. On a miss: caching → PRD revision via PRD-H6 → incremental delivery (AD-10) |
| Version-skew mitigation (client navigation across a deployment switch) | Former SP-4; handled as a story mitigation | The `site-sync` / static-site stories |
| Caching the Next.js build cache in CI | May contain content | V2 / the `site-sync` workflow story prove it content-free |
| JS budget number | Measurement-first. Set 2026-11-28 from SP-F2 LOCAL lab data: Launch-only ≤ 160,835 B offline gzip-6 (AD-17 Results); no CI gate yet | Any Next.js or React upgrade (baseline review); the NFR-CI-2 Launch gate |
| CSP delivery mechanism | Three options under investigation | V1 |
| Tiptap lock-in | Candidate only | SP-F4 (Launch) |
| TOTP replay mechanism (R2 vs R1 vs upstream) | R2 is a verification candidate | SP-A3 A3-21 (A3-6 in the epic 7 regression suite) |
| Password hashing parameters | Host-dependent | V3 (SP-A2) |
| Throttling thresholds (per-IP, lockout, alert, recovery) and session limits | Provisional defaults inside the approved layered model (AD-14, D9) | Epic 7 regression suite and Playwright/accessibility verification |
| WebAuthn / passkeys | Optional phishing-resistant upgrade | After MVP, Launch or later |
| Error tracking service | Default logs only | After the MVP |
| i18n library | Requirements small | String volume or ICU message needs grow |
| L2 host cookie redirect | L1 baseline | SP-7 fails or a meaningful benefit appears |
| Locale/theme preference storage (cookie vs localStorage) | Must be decided together | Implementation of FE-3 / PB-12 scripts |
| Repository visibility option (main repo public vs curated public repo) | Both open; history audit required | Before Launch (LR-2) |
| Node 24 / PostgreSQL 17 production fallback | Targets unchanged | Hosting constraints in V1; recorded explicitly |
| TypeScript 7 | Tooling incompatible | typescript-eslint and Next.js support it |
| AVIF variants | Encoding cost on small CPUs | SP-M2 shows it is affordable |
| Public media bucket | Media in builds is baseline | Build size or latency with realistic media becomes a problem at Launch |
| Final media limits and variant widths/quality | Provisional | SP-M1, SP-M2 |
| Cache Components in `apps/cms` | Little benefit for one user | After MVP, and only together with the CMS CSP decision (nonce CSP is incompatible with Partial Prerendering) |
| ESLint vs Biome, formatting | Not architecture-critical | Implementation start |
| Testcontainers vs CI PostgreSQL service | Both meet real-DB testing | Testing-infrastructure decision |
| Turborepo | No proven need | Actual CI/build needs |
| Unpublish/Delete in MVP | Owner capacity decision (PRD §6.1); epic 12 MVP-cuttable, Launch Must | Implementation Planning estimate |
| Backup retention beyond 30-day baseline | Cost vs recovery needs | V1 pricing |
| MVP schedule (10–15 h/week, ~2-month target) | Not asserted before estimation; the 2-month target is not guaranteed. Governed by the MVP capacity rule below | Implementation Planning critical-path estimate; simplifications applied only if the estimate demands |

### MVP capacity rule (D2; floors restated 2026-11-07)

Implementation Planning estimates the true critical path; the ~2-month target is not guaranteed. An unrealistic target is reported as a schedule or capacity trade-off, never resolved by reducing mandatory security or reliability.

- **Never silently cut (floors):** mandatory MFA and server-side authorization (AD-14, AD-15); CSRF protection (AD-14); public-only builds and historical deployment protection (AD-12); durable publication: transactional publish, durable catch-up with capped retry and alert, best-effort non-regressing promotion with detection, honest visibility status, verified removal, manual emergency takedown (AD-10, AD-11); public availability independent of the API (NFR-REL-1, AD-1); backups with independent failure alerting (AD-21, AD-22); the MVP backend block on sensitive and Commercial publishing (AD-9).
- **Approved simplify-first examples,** allowed only while every floor guarantee holds: a conditional PostgreSQL 17 CI job, kept only while PG 17 stays an approved fallback (AD-3, AD-23); reduced but meaningful MVP Preview parity (candidate shape: DOM equality plus one Project visual snapshot, full suite at Launch; AD-13); a timeboxed DB restore rehearsal (MV-5); the PRD capacity rule for Unpublish and Delete (PRD §6.1).
- **Hosts:** a deployment-isolation or removal requirement is never weakened because a host lacks a capability; such a host fails V1 (AD-12, AD-23).


## Owner Decisions (Finalize)

D1–D9 were decided at Finalize from the triage (`reviews/triage.md`); E1–E3 were closed on 2026-11-07 and the Simplification was approved by the Owner on 2026-11-07 (decision record `.working/simplification-2026-11-07.md`). Superseded entries are kept for history; the active rules are in the ADs. All are recorded in the memlog.

| # | Decision outcome | ADs |
| --- | --- | --- |
| D1 | Approved with verification conditions retained: PB-9 evidence model, exposure and NDA audit records, per-asset media keys and orphan cleanup, design-token ownership, release snapshot frozen at dequeue, BK-INV, DM-7 amended (`edit_version` = Working Copy only); one state machine and transition function, executor reports events, contract support window, recursive `effectiveSensitivity()`. **Partly superseded 2026-11-07** (Simplification): the evidence model, exposure records, snapshot at dequeue, BK-INV, DM-7 amendment, state machine, executor events and contract support window are gone; per-asset media keys, token ownership and `effectiveSensitivity()` stand | AD-1, AD-3..AD-5, AD-8..AD-17, AD-20..AD-24, Conventions |
| D2 | Approved: never-cut floors, simplify-first examples, no isolation weakening for hosts lacking APIs; 2-month target not guaranteed (MVP capacity rule). **Floors restated 2026-11-07** (Simplification G) | Deferred, AD-3, AD-12, AD-13, AD-21, AD-23 |
| D3 | Approved: finalize with OQ-2 unresolved (open), tracked as PRD-H6; ~1-minute target never claimed achieved. Gate moved from SP-1 to V2 on 2026-11-07 | AD-10, V2, Deferred |
| D4 | Approved: conservative NDA gate kept; conflicts with FR-35's literal wording, awaiting formal reconciliation via PRD-H7 | AD-9 |
| D5 | Approved (amended): renderer-version awareness and disclosure; no cross-version parity claim; publication verification uses the exact frozen release identity. **Amended 2026-11-07:** a "CMS commit differs from site commit" notice; parity at one commit | AD-13 |
| D6 | Approved: two validation tiers (Save safe-but-incomplete, Publish complete-and-consistent) | AD-6, Conventions |
| D7 | Approved conditionally: Delete is a guarded DB operation outside the queue only when it cannot affect the served site or an in-flight publication; never a shortcut around Unpublish. **Simplified 2026-11-07:** refused while references need the item; no in-flight concept | AD-4 |
| D8 | Approved: backup code starts restricted recovery; expired session needs password + TOTP; Save retries only after a fully authenticated session | AD-5, AD-14 |
| D9 | Approved (amended): layered throttling without weaponizable account lockout; 50 failed MFA/day is an alert threshold only; thresholds provisional until SP-A3 | AD-14, SP-A3 |
| E1 | Approved 2026-11-07: `edit_version` separate from `working_generation`; 412 `working_copy_replaced`. **Superseded 2026-11-07** by the Simplification: ETag = (`db_epoch`, `edit_version`) | AD-4, AD-5 |
| E2 | Approved 2026-11-07 (provisional): rollback window of the current + two previous Live code refs, rebuilt against current Live content; contract support window. **Superseded 2026-11-07** by the Simplification: conventional rollback | AD-24 |
| UX-H9 / UX-H7 | Approved 2026-11-07: UX-H9 for `working_copy_replaced`; UX-H7 extended to queue, repair, code rollback and uncertain outcomes. **Superseded 2026-11-07:** UX-H9 simplified to one 412 with a reason; UX-H7 replaced by removal states and NDA authorized-vs-visible (Open Handoffs) | AD-5, AD-11 |
| E3 | Approved 2026-11-07 (strengthened): `lease_epoch`, lane-wide `promotion_fence`, H-FENCE-1, repair supersession. **Superseded 2026-11-07** by the Simplification: best-effort checks + post-promotion detection | AD-10, AD-11, AD-12 |
| Simplification | **Approved by the Owner 2026-11-07.** Publication = one PostgreSQL transaction + an idempotent `site-sync` rebuild with catch-up; CMS visibility derived from desired vs observed version; the check-to-promotion race is an accepted residual risk and no strict non-regression guarantee is claimed unless the host enforces it (AD-10, AD-11 replaced). Supersedes E1 (generation → `db_epoch` + `edit_version`), E2 (CMS rollback → conventional rollback) and E3 (fencing → best-effort checks + detection). D5 amended (commit-differs notice); D7 simplified; floors restated (public-only builds + historical deployment protection; durable publication). Unpublish = transaction + removal record + external verification; manual emergency takedown. Backups = managed + independent encrypted dump; media object versioning. Gates rewritten (V1–V3, reduced SP-A3) | AD-4, AD-5, AD-7..AD-13, AD-15, AD-16, AD-20..AD-24, Gates, Deferred, Conventions |

## Open Handoffs

Finalized PRD and UX documents are never silently rewritten; each handoff lands through the named `bmad-prd` or `bmad-ux` Update and is reconciled explicitly. On 2026-11-07 the Owner authorized one `bmad-prd` Update and one `bmad-ux` Update carrying the Simplification amendments and the compatible pending handoffs. Both Updates landed on 2026-11-07 (PRD §0.1 change log; EXPERIENCE.md change note): every row marked "in the 2026-11-07 PRD Update" or "in the 2026-11-07 UX Update", and PRD-FR29, PRD-FR31, PRD-FR37 and PRD-REL3, is landed and kept for traceability; PRD-H6, PRD-H7 and the conditional PRD row stay open. Launch-related handoffs stay tracked until Launch.

| Handoff | Status | Owner (lands it) | Content | Needed by | Dependent stories / workstreams | Blocks |
| --- | --- | --- | --- | --- | --- | --- |
| PRD-FR29 | approved 2026-11-07 | `bmad-prd` Update | FR-29: Publish records the saved content as a new immutable published revision and clears Pending Changes in one step; the public site updates afterwards; the CMS shows Live only once the public site serves the version and shows the update pending until then; on a failed or delayed update the public site keeps the previous version, the revision is kept, the CMS states the failure and the automatic retry, and Retry never requires re-entering content. Content State Transitions Publish row aligned | MVP | Publish and visibility-status stories | Workstream: MVP publishing |
| PRD-FR31 | approved 2026-11-07 | `bmad-prd` Update | FR-31: removal is visible after deployment and verification; the CMS separates removal requested from removal verified (404 on public and historical URLs); a failed removal raises an alert and points to the documented emergency takedown. Content State Transitions Unpublish row aligned | When Unpublish ships (epic 12; Launch Must) | Unpublish and removal-status stories | Unpublish workstream at its milestone |
| PRD-FR37 | approved 2026-11-07 | `bmad-prd` Update | FR-37: authorization bound to the exact immutable revision and checklist version; public visibility recorded separately; a rebuild retry of the same revision needs no new confirmation; a new revision needs a new one; a revision that never became visible is never reported as published evidence. Supersedes PRD-H5 | Launch | NDA review and confirmation storage | Workstream: NDA review (Launch) |
| PRD-REL3 | approved 2026-11-07 | `bmad-prd` Update | NFR-REL-3 note: managed backups + independent dump; targets unchanged | MVP | Backup stories | None |
| PRD-H1 | tracked; in the 2026-11-07 PRD Update | `bmad-prd` Update | Addition: optional Owner-authored Project period; Work index sort with first-publish fallback | Before dependent Project stories; latest Launch | Project period field; Work index ordering | Workstream: Project content model |
| PRD-H2 | tracked; in the 2026-11-07 PRD Update | `bmad-prd` Update | Clarification: Project Evidence Label Commercial or Personal; Commercial ⇒ NDA-sensitive, flag locked | Before dependent Project stories; latest Launch | Project governance fields; MVP NDA backend block | Workstream: Project governance and NDA |
| PRD-H3 | tracked; in the 2026-11-07 PRD Update | `bmad-prd` Update | Clarification: MVP slugs generated from English title at first Publish, frozen unless changed via Launch Slug field | MVP | First-Publish slug generation (AD-8) | Milestone: MVP |
| PRD-H4 | tracked; in the 2026-11-07 PRD Update | `bmad-prd` Update | Addition: Public ADR global number at first Publish, never changed, gaps allowed | Launch | Public ADR numbering and URLs | Workstream: Public ADRs (Launch) |
| PRD-H5 | superseded 2026-11-07 | — | Superseded by the PRD-FR37 amendment | — | — | — |
| PRD-H6 | approved | `bmad-prd` Update | OQ-2 / NFR-PUB-1: the PRD expected validation before Architecture finalization; it stays unresolved pending V2, and the result (or the decision ladder's PRD revision) lands here (D3). Not in the 2026-11-07 Update | MVP, at V2 exit | Publication pipeline finalization | Workstream: NFR-PUB-1 (not other MVP work) |
| PRD-H7 | approved | `bmad-prd` Update | Sensitive-to-Personal transition vs FR-35: a specific FR-35 amendment for the conservative NDA gate presented for Owner approval of the exact wording; conflict awaiting formal reconciliation (D4). Not in the 2026-11-07 Update | Launch, before NDA review stories | NDA review gate stories | Workstream: NDA review (Launch) |
| PRD-H8 | approved; in the 2026-11-07 PRD Update | `bmad-prd` Update | FR-12 no-JS locale behaviour: with JavaScript disabled, a stored Ukrainian preference falls back to English; documented as an approved limitation (PB-12) | MVP | Locale routing (SP-7) | Workstream: locale routing |
| PRD-H9 | approved; in the 2026-11-07 PRD Update | `bmad-prd` Update | Auth uses Better Auth inside our API rather than a hosted identity provider, with the reasons, conditional on the AU-1 gate (SP-A3 go/no-go) | Before auth-sensitive implementation (MVP) | Auth integration stories | None directly; SP-A3 blocks auth-sensitive implementation |
| Conditional PRD | tracked | `bmad-prd` Update | NFR-PUB-1 revision (rung 2 of the V2 decision ladder, carried through PRD-H6) | Only if V2 misses the target | Publication pipeline finalization | Workstream: NFR-PUB-1 |
| UX-H5 | replaced 2026-11-07; in the 2026-11-07 UX Update | `bmad-ux` Update | Visibility states: Live / Published, updating public site / Not confirmed (never shown as failed) / Public site update failed with the reason and Retry now (AD-11). No queue, repair or rollback screens | MVP | Publishing status UI; Overview | Milestone: MVP |
| UX-H7 | replaced 2026-11-07; in the 2026-11-07 UX Update | `bmad-ux` Update | Removal states: Removal requested — still publicly reachable / Removed — verified (date) / Removal failed — act now, with emergency-takedown guidance (AD-11); NDA authorized vs visible (Launch, AD-9); MVP backend block (409) for sensitive or Commercial content | Removal: when Unpublish ships. NDA: Launch. 409: MVP | Removal status UI; NDA review; Publish error handling | Workstreams at their milestones |
| UX-H4 | simplified 2026-11-07; in the 2026-11-07 UX Update | `bmad-ux` Update | Reduced to the removal status on the Unpublish flow (states per UX-H7); no Publishing blocking matrix | Only if Unpublish ships in MVP; otherwise Launch | Unpublish UI | Unpublish workstream at its milestone |
| UX-H9 | simplified 2026-11-07; in the 2026-11-07 UX Update | `bmad-ux` Update | One 412 with a reason (`saved_elsewhere`, `published`, `discarded`, `unpublished`, `restored`): keep local edits; never auto-retry; explicit Owner choice; reload only without unsaved edits (AD-5) | MVP | Editor Save and conflict handling | Workstream: MVP editor conflict UI |
| UX-H6 | approved; in the 2026-11-07 UX Update | `bmad-ux` Update | Auth surfaces: TOTP enrolment (bootstrap, enrolment token), backup codes shown only at generation or regeneration, step-up re-authentication, session handling (session list, sign out everywhere), restricted recovery ending in a fresh sign-in, in-place re-authentication dialog (D8); "CMS commit differs from site commit" notice (D5, amended) | MVP | Auth, MFA, recovery, session and re-authentication stories; Preview bar | Workstream: MVP auth UI |
| UX-H8 | approved; in the 2026-11-07 UX Update | `bmad-ux` Update | MVP Preview failure states and Save-time format-validation display (D6); Launch media upload progress and failure | Preview failure and format errors: MVP. Media: Launch | Preview; editor Save; media upload | Workstreams: MVP Preview and editor; Launch media |
| UX-H1 | tracked; in the 2026-11-07 UX Update | `bmad-ux` Update | Publish Review NDA block "These live items become NDA-sensitive" with names and links; eight-item checklist unchanged | Launch | Publish Review NDA block | Workstream: NDA review (Launch) |
| UX-H2 | tracked; in the 2026-11-07 UX Update | `bmad-ux` Update | Parent selector/correction editable only before first publication | Launch (before dependent stories) | Case Study and Public ADR parent selection | Workstream: Case Study and Public ADR authoring |
| UX-H3 | tracked; in the 2026-11-07 UX Update | `bmad-ux` Update | Reconcile DESIGN.md ADR-row / evidence-bus visuals with EXPERIENCE.md authored-only evidence rows (the only DESIGN.md visual change) | Launch | Evidence board UI | Workstream: evidence board (Launch) |
