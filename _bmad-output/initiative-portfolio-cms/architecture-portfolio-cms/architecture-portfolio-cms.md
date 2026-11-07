---
name: 'Portfolio CMS'
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: 'Ports-and-adapters API core with a static publication pipeline (intent/fact reconciliation)'
scope: 'Portfolio CMS initiative: public static site, single-owner CMS, API, data, publishing, auth, media, hosting/ops'
status: final
created: '2026-11-06'
updated: '2026-11-07'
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
---

# Architecture Spine — Portfolio CMS

## Design Paradigm

**Ports-and-adapters API core + static publication pipeline with intent/fact reconciliation.**

| Layer | Lives in | Contract |
| --- | --- | --- |
| Domain core | `apps/api/src/domain` | Lifecycle facts and transitions, NDA evaluation, reference rules, render-model builder. Framework-free where practical. |
| Application | `apps/api/src/application` | Use cases, transaction boundaries, lock ordering, idempotent operations. |
| Adapters (ports) | `apps/api/src/adapters` | Thin Fastify HTTP routes + route policies; Kysely/PostgreSQL; S3-compatible storage; Better Auth integration; publication outbox, executor dispatch, host observation. |
| Shared contracts | `packages/contracts` | Zod schemas, render-model contract versions, rich-text schema, body upgrade functions. Browser-safe. |
| Public rendering | `packages/public-ui` | Components, page compositions, tokens, rich-text renderer. Renders render models only; no data fetching. |
| Static delivery | `apps/site` | Builds one immutable whole-site release from one materialized render-model bundle. |
| Owner surface | `apps/cms` | Dynamic CMS + Preview on the CMS origin; forwards `/api/*` to `apps/api`; holds no DB credentials. |
| Publication pipeline | lane + CI executor + public host | Request → Freeze → Build → Verify (in runner) → Promote-intent → Promote → Confirm → Live. PostgreSQL holds intent; the marker served at the environment's public hostname is fact; a reconciler converges them. |

## Finalization Status

This spine is **final as a conditional architecture**. Every AD is Owner-approved (Finalize decisions D1–D9); an AD marked `Approved-conditional` depends on the named validation gates. Nothing in this document is evidence that a gate has passed.

- **No validation gate has run yet:** SP-1..SP-9, SP-A1..SP-A3, SP-F1..SP-F4 and SP-F4a, SP-M1..SP-M3, SP-H1, MV-5 and the Launch restore drill are all pending. Security, hosting, latency and restore results are unknown.
- **OQ-2 is unresolved:** the ~1-minute NFR-PUB-1 target is approved as a target only, pending SP-1 measurement and tracked as PRD-H6 (AD-10).
- **FR-35 conflict:** AD-9's conservative NDA gate conflicts with FR-35's literal wording and awaits formal reconciliation via PRD-H7.
- **Hosting providers are not selected** (SP-H1; Deferred).
- **Interpretation points E1–E3 are closed** (Owner-approved 2026-11-07, Owner Decisions): Working Copy lifecycle generation (AD-5), a provisional two-release rollback window (AD-24), and promotion fencing (AD-10, AD-11). Their hosting-dependent parts (H-FENCE-1, the window size) stay conditional on SP-8 and SP-H1. The E2 interpretation (code releases only, rebuilt against current authorized Live content) is Owner-confirmed; UX-H9 is approved and UX-H7 extended (repair, code rollback, queue and uncertain-outcome surfaces).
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
  executor["CI executor"] -.->|HTTP, op-scoped token| api
  executor -.->|checks out site_code_ref, builds| site
  deploywf["CI main deploy workflow"] -.->|HTTP, release policy| api
```

Solid arrows are the only permitted import edges. Dotted arrows are runtime HTTP or build relations, never imports.

### AD-1 — System shape and deployables

- **Status:** Approved-conditional (gate: SP-1, SP-2 for the static-delivery clause; SP-8 for the NFR-REL-1 drill); unit shape, ownership and named database roles Approved
- **Binds:** all units; NFR-REL-1, NFR-PERF-3
- **Prevents:** two codebases depending on the schema; public rendering holding write credentials; backend logic drifting into frontend framework conventions; public pages silently depending on a live backend.
- **Rule:**
  - Deployables: `apps/site` (public Next.js app), `apps/cms` (dynamically rendered CMS + authenticated Preview), `apps/api` (independently deployable Fastify app).
  - `apps/site` is delivered as a static export, conditional on SP-1 and SP-2 (AD-12 holds the delivery rules); a failed gate reopens this clause, not the unit shape.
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

- **Status:** Approved (Delete approved conditionally: valid only under the D7 guard below)
- **Binds:** `apps/api` domain + schema; FR-24, FR-25, FR-29..FR-32, FR-34
- **Prevents:** a mutable state column disagreeing with facts; published content changing after publication; editorial validation duplicated in SQL; lost Drafts after failed publishes.
- **Rule:**
  - Entities: `content_item` supertype; subtype tables `project`, `case_study`, `public_adr`, `experience_entry`; Singletons Profile and Homepage have no subtype table and are unique per type (partial unique index); plus `published_revision`, `content_reference`, `slug_registry`, `media_asset`, `publication`, `nda_confirmation` and security tables. Media Asset is a library object without its own lifecycle.
  - Placement: lifecycle-critical facts (identity, parent, uniqueness, references, lifecycle pointers) are relational and DB-enforced; editorial content lives in versioned JSONB bodies validated by Zod at the API write boundary.
  - Field categories are kept distinct: item identity/lifecycle; relational subtype relationships; working-copy governance; immutable revision snapshots (governance + derived facts); editorial body; working/candidate/live reference indexes.
  - The Working Copy (W) is a set of nullable columns on `content_item` (body, governance, saved-at, saved-from), plus the non-null `working_generation` that identifies W's current lifecycle instance (AD-5, E1).
  - Content State is a `STORED` generated column computed only from the live pointer, W presence and ever-published (`first_published_at`); never written. It is distinct from publication operation status (Publishing… and Publish failed are operation statuses).
  - LC-1 live pointer or W always present. LC-2 live implies ever published. LC-3 state is generated, never written. LC-4 Published Revisions are immutable: `BEFORE UPDATE` trigger raises, API role has no `UPDATE` grant; `DELETE` only via permanent item Delete.
  - Governance (slug, Evidence Label / Case Study Class, own NDA flag) is snapshotted into each revision; derived at publish: `available_locales`, effective NDA sensitivity (an audit snapshot only; no gate or listing reads it, AD-9), `schema_version`, `revision_no`.
  - Transitions: Discard only from Published with Pending Changes; Republish = Publish; Delete only for Draft or Unpublished items with no inbound references; Singletons cannot be Unpublished or Deleted (409). W is cleared only when the new revision is confirmed Live; a failed publish keeps W.
  - Unpublish: the request writes only the publication row and its outbox entry. The live pointer, live references and any W change happen only in the unpublish operation's Live transaction, which evaluates W at Live time: W absent → W := live body and governance, with a new `working_generation`; W present → kept unchanged, generation unchanged. Neither changes `edit_version` (AD-5). Content State stays Published until that Live transaction; Save is allowed during Unpublishing under the same rules as during Publishing.
  - Delete is a guarded database operation outside the publication queue, valid only when the deletion cannot change the currently served public site or invalidate an in-flight publication. It is refused (409) while live, working or frozen-candidate references, any in-flight publication operation for the item, or any other data-model dependency needs the item. Slug tombstones (AD-8) and audit records stay intact. Anything still publicly reachable is first withdrawn through Unpublish in the serialized lane; Delete is never a shortcut around Unpublish.
  - All Published Revisions are retained for the item's lifetime, without history UI or rollback feature.
  - Content-model specifics: optional Owner-authored Project period, Work index sorted by it with `first_published_at` as hidden fallback; Project Evidence Label is Commercial or Personal; Key decisions are embedded in the Case Study body with stable IDs and indexed ADR links; Public ADRs are independent items; Evidence board rows are authored only (Repository, CI, Accessibility, Performance, Process), never auto-generated ADR rows.
  - Case Study / Public ADR parent may change only while `first_published_at IS NULL` (trigger-enforced, under `edit_version`, revalidating parent type, references and NDA inheritance); immutable after first Publish. A Public ADR has exactly one parent (Project or Case Study).
  - MVP implements the Project spine only; other subtypes arrive as expand migrations. A lifecycle transition not shipped in a milestone is rejected by the backend, with no misleading UI.

### AD-5 — Concurrency and HTTP semantics

- **Status:** Approved (includes the DM-7 amendment, D1, and the Working Copy lifecycle generation, E1)
- **Binds:** `apps/api` mutation endpoints, `apps/cms` editor; FR-25, FR-27, FR-29
- **Prevents:** silent last-write-wins; publishing unreviewed content; deadlocks from inconsistent lock order; spurious conflicts during Publishing; a stale editor silently recreating or overwriting a Working Copy that a Live, Unpublish or Discard transaction cleared or replaced.
- **Rule:**
  - Two concurrency tokens on `content_item`, kept separate (E1):
    - `edit_version` versions editable content. DM-7 (amended, D1) is unchanged: it tracks the editable Working Copy only (W, its governance and parent) and increments only in Owner-initiated transactions that change that content: Save, Discard, parent change, Delete. Publish, Live and Unpublish never increment it unless they actually modify W's editable content.
    - `working_generation` is an opaque lifecycle identifier of the current W instance. Its values are never reused, even across a DB restore (e.g. a random UUID; AD-21), and it is opaque on the wire. It changes in every transaction that clears, materializes or replaces W other than a Save: the Live transaction that clears W, an Unpublish Live transaction that materializes W from the live revision, Discard and Delete. A Save, including one that creates W on a clean Published item, never changes it.
  - A transition that only updates publication state (Publish request, dequeue, promote-intent, a Live or Unpublish Live that keeps W) changes neither token, so an open editor gets no false concurrency conflict; publication status may update independently in the editor UI.
  - The ETag is one opaque value composed of both tokens. Every mutating item request (Save, Publish, Discard, Unpublish, Delete) requires `If-Match` and the server verifies both: missing → 428; stale `edit_version` within the current generation → 412 `version_mismatch` (body carries saved-at and saved-from for the conflict banner); stale `working_generation` → 412 `working_copy_replaced`; business-rule conflict → 409; validation → 422. Every error is an RFC 9457 problem document with a stable machine-readable `code`.
  - `working_copy_replaced` carries the current tokens, the transition reason (`cleared_at_live`, `materialized_at_unpublish`, `discarded`) and a server-computed `base_preserved` flag: true only when one transition separates the client's tokens from the current ones and it did not change the content the client based its edits on (a Live clear at `captured_edit_version`, or an Unpublish materialization of W from the live revision the client was showing). A stale editor never silently overwrites a cleared or replaced W, and never silently resurrects a discarded or replaced draft: the CMS keeps local edits, never retries Save automatically with a new ETag, lets the Owner inspect or copy the local changes, and re-saves with fresh tokens only after the Owner explicitly chooses to (presentation: UX-H9, approved). When the editor holds no unsaved edits, the CMS may reload the item and its tokens after observing the transition; that is a read, not a write.
  - Publish sends the reviewed ETag; the server builds the candidate from the persisted W at that `edit_version` and `working_generation`, never from request content, and records both on the publication row as `captured_edit_version` and `captured_working_generation`. The Live transaction clears W only when both still match (AD-11).
  - Transactions run at READ COMMITTED. Each operation computes its full lock set first and locks in ascending `content_item.id` order: target `FOR UPDATE`, ancestors and reference targets `FOR SHARE`. Short `lock_timeout`; timeout or deadlock maps to a retryable 503 with a stable code. Deadlock freedom is never claimed without verifying every participating transaction.
  - Uniqueness backstops: Singleton partial unique index; `UNIQUE (type, slug)` on `slug_registry`; `UNIQUE (item_id, revision_no)` on `published_revision`; partial unique index allowing one in-flight publication per item.
  - While an item is Publishing or Unpublishing: Save and Preview allowed; Publish, Discard, Unpublish and Delete of that item blocked (409); other items may queue. A Save never alters the frozen candidate; if later Saves exist when the candidate goes Live, W remains as Pending Changes with its generation unchanged, so an editor that saved during the operation gets no spurious 412. An editor whose W was cleared at Live gets `working_copy_replaced` on its next mutation, never a silent write.
  - After re-authentication restores a fully authenticated Owner session (AD-14), the pending Save is retried with its original `If-Match`; a stale token shows normal conflict handling without losing local edits.
  - Required real-PostgreSQL integration tests: competing Save, Publish, Unpublish, Delete and dependency changes; Save during Publishing (W kept, generation unchanged, no 412); successful Live with a clean editor (W cleared, new generation, reload without conflict) and with unsaved edits (412 `working_copy_replaced`, `base_preserved` true, no write); Save during Unpublishing and Unpublish Live with W absent (materialized, new generation) and W present (kept); Discard in one tab while another edits; several open tabs on one item, none overwriting a cleared or replaced W.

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

- **Status:** Approved
- **Binds:** `content_reference`, lifecycle and publication transactions; FR-31, FR-32, FR-33
- **Prevents:** broken live relationships; a target being Unpublished or Deleted between validation and publication; late retries corrupting another operation's references.
- **Rule:**
  - Internal references use stable item or asset IDs, never slugs or URLs. References point to items, not revisions; no pinned revisions or snapshot subsystem.
  - PUB-REF-1 an item's own content and governance change only through its own Publish. PUB-REF-2 content shown from related items reflects their current Live revisions. PUB-REF-3 Publish/Unpublish accounts for the item's dependent page set. PUB-REF-4 the dependent page set is computed from relational facts, never by crawling.
  - `content_reference` keeps three slots: working (refs of W, rebuilt on Save), candidate (owned by one publication operation and revision), live (refs of the live revision, rebuilt in the Live transaction), with FK `RESTRICT` to targets.
  - RI-1 each slot equals the references of its body. RI-2 candidate references belong to one operation and revision; a late or outdated operation never alters another's. RI-3 dependency validation and candidate insertion are concurrency-safe with no unprotected gap. RI-4 the Live transition revalidates preconditions atomically.
  - The live graph is closed: Publish requires a live parent; Unpublish or Delete is refused (409) while live dependants or inbound references need the target.
  - Required real-PostgreSQL concurrency tests for RI-2..RI-4.

### AD-8 — Slugs, URLs and numbering

- **Status:** Approved
- **Binds:** `slug_registry`, `apps/site` routing, release redirects; FR-4, FR-11
- **Prevents:** a published URL resolving to a different item; URL breakage from parent renames; ambiguous ADR identity; colliding or missing URLs in a bundle frozen at dequeue.
- **Rule:**
  - One non-localized stable slug per item. MVP slug is generated from the English title at first Publish (PRD-H3) and never changed automatically; the Launch Slug field is the only explicit change path.
  - The slug and a Public ADR's number are fixed in the Publish request transaction: the slug comes from the single `slugify` in `packages/contracts` with a deterministic collision suffix and is inserted into `slug_registry` as a `pending` row bound to the operation; the number comes from a sequence and is stored immutably on the `public_adr` row; the candidate revision snapshots both. A pending row becomes permanent at promote-intent and is released only if the operation fails before promote-intent. Generated slugs are never written into W; later candidates reuse the item's latest non-released registry entry unless W governance holds an explicit Launch Slug override, checked for uniqueness at Save and again at request.
  - `slug_registry` rows are tombstones: `UNIQUE (type, slug)` (covering pending rows), item association `ON DELETE SET NULL`. A previously published slug stays reserved forever and never resolves to another item.
  - Unpublished, deleted and never-existing public URLs return 404 (no 410). Old slugs of live items redirect to the current slug via redirects emitted per release into host configuration.
  - Flat URL scheme: `/<locale>/`, `/<locale>/work/`, `/<locale>/work/<slug>/`, `/<locale>/case-studies/<slug>/`, `/<locale>/adr/<number>-<slug>/`, `/<locale>/profile/` (Launch). One canonical trailing-slash form. Locale-less paths declare `/en/` as canonical through `<link rel=canonical>` only, never through a host or HTTP redirect (AD-19 owns the early client-side redirect).
  - Public ADR numbers are global, never changed; gaps allowed (PRD-H4).
  - Uniqueness and redirect generation are validated against the selected host's routing rules.

### AD-9 — NDA governance

- **Status:** Approved (D1, D4); the conservative gate conflicts with FR-35's literal wording and awaits formal reconciliation via PRD-H7
- **Binds:** `apps/api` publish gates, `nda_confirmation`, Publish Review; FR-35..FR-37, LR-4
- **Prevents:** unconfirmed NDA-sensitive content becoming Live; confirmations silently applied to revisions the Owner did not review; confirmations counted for content that never went Live; units disagreeing on whether an item is sensitive.
- **Rule:**
  - Own flags: Project owner-marked and locked while Commercial (Commercial is NDA-sensitive by default, PRD-H2); Experience Entry owner-marked; Commercial Case Study always. `CHECK` commercial ⇒ own NDA flag on W and revisions.
  - Effective sensitivity = own OR commercial OR parent effective (more sensitive wins), kept separate from confirmations; media is covered by the using content's checklist.
  - It is computed only by one recursive domain function `effectiveSensitivity(itemId, subject: 'candidate' | 'live')` in `apps/api/src/domain/nda`, which walks the full parent chain at evaluation time over each ancestor's current W and current live revision. Every gate, Publish Review list, the MVP rejection, the LR-4 check and CMS badges use its result as delivered by the API; no client recomputes it. Values persisted on revisions are audit-only. The recursive `effectiveSensitivity()` is authoritative across every publication and NDA check. Required test: a three-level chain whose root becomes sensitive after the middle item is published.
  - Gate (conservative, D4): the checklist is required if the candidate or the current live revision is effectively sensitive. If the currently Live revision is sensitive, changing the next candidate to Personal does not bypass NDA protection (sensitive-to-nonsensitive transition policy). This conflicts with FR-35's literal wording ("Personal ... never triggers the checklist") and is awaiting formal reconciliation via PRD-H7, which carries a specific FR-35 amendment for Owner approval; an architecture decision alone never resolves it.
  - A parent Publish Review lists live descendants that become newly sensitive; one checklist covers the parent candidate and those live revisions; one revision-specific `nda_confirmation` per covered revision with coverage `own` or `inherited`. No cascading publications; confirmations never carry over to future revisions.
  - NDA-1 a confirmation applies to the exact revision set reviewed (review-set token). NDA-2 any change to that set before confirmation forces server revalidation and renewed review. NDA-3 governance transitions and confirmations become authoritative together, with no intermediate unconfirmed sensitive Live state.
  - Confirmations are stored PENDING at request, bound to the operation and exact revisions, and become effective only in the Live transaction. Failure before the exposure boundary (promote-intent, AD-12) voids them. Failure after exposure, including resolution by repair (AD-11), keeps them as an "exposed, not Live" audit record with exposure timestamps on the publication row; they never count toward FR-37.
  - Anonymized employer names and Owner-only governance never reach public output (AD-24 projection).
  - The LR-4 Overview listing stays as a defensive consistency check.
  - MVP (no NDA review gate): the backend rejects Publish of effectively NDA-sensitive or Commercial content (409), covered by tests, never by hiding UI.

### AD-10 — Publication operations, lane and release identity

- **Status:** Approved-conditional (gate: SP-1, SP-4, SP-8, SP-9, SP-M3; promotion fencing also SP-H1 via H-FENCE-1, E3); NFR-PUB-1 is an approved target pending SP-1 measurement, OQ-2 unresolved (D3, PRD-H6)
- **Binds:** `publication`, `publication_lane`, outbox, executor, `apps/site` builds; FR-29, FR-31, NFR-PUB-1
- **Prevents:** a code deploy racing a content publication; a queued operation deploying an outdated snapshot; retries producing different releases; content shipping unreleased code; several writers disagreeing on operation status; a closed lane that nothing can reopen; a stale executor attempt changing state or starting a promotion after it was superseded.
- **Rule:**
  - Operation kinds: `content` (publish), `unpublish`, `code_release`, `repair`. Each is a durable `publication` row with an operation ID used as the idempotency key. Requests write the row and a transactional outbox entry in one transaction.
  - Delete is not an operation: it is a guarded database operation outside the queue only while it cannot change the served public site or invalidate an in-flight publication (AD-4, D7); anything publicly reachable is withdrawn by an `unpublish` operation first.
  - One site-wide FIFO lane. A non-repair operation dequeues only when every earlier operation is terminal (live or failed). `needs_attention` blocks ordinary publishing: the lane stays closed while any operation is `needs_attention`, until the reconciler resolves it (AD-11) or it is explicitly resolved by a repair.
  - `repair` bypasses the FIFO order: it is the only kind that may dequeue while the lane is closed, and it may be requested only while some operation is `needs_attention` or the lane is closed after a restore (AD-21). It is started by the Owner, or automatically only under AD-11's conditions. At most one repair is *active* (non-terminal and not `needs_attention`) at any time; a new Owner-initiated repair may supersede a repair held in `needs_attention`, so the lane never has no exit. Repair may take priority over queued work but never violates exclusive promotion ownership (AD-11).
  - At repair dequeue, in one transaction (E3): the superseded set is fixed as every non-terminal operation that dequeued before the repair (including a superseded repair); each one's `lease_epoch` is incremented, so none of their executors can report an applicable event or start a promotion from then on; and the base is frozen as the DB live set and `site_live_code_ref`. Queued operations that have not dequeued are not superseded and keep their FIFO position. The repair's promote-intent (AD-11 A1) re-checks that the DB live set and `site_live_code_ref` still equal the frozen base; if a roll-forward changed them, the repair fails before exposure and a new repair is needed.
  - At request only the operation's delta is fixed: the immutable candidate revision with its `captured_edit_version` and its slug/ADR-number reservation (AD-8), the target commit (code_release) or the item removal (unpublish).
  - At dequeue: base = current DB live set + `site_live_code_ref`; manifest = base plus delta; code ref = `site_live_code_ref` (content, unpublish, repair) or the operation's commit (code_release). The API materializes the render-model bundle (immutable JSON in private storage keyed by operation ID) and stores `bundle_digest` = SHA-256 of its canonical serialization. From dequeue on, manifest, code ref, contract version and digest are immutable; executor and build verify the digest. The release snapshot is frozen at dequeue.
  - Bundles contain only live revisions plus the operation's own candidate, never Working Copies. Code releases use approved Live content only.
  - Code changes to `apps/site`, `packages/public-ui`, `packages/contracts` or the render model reach the public site only through a `code_release` operation; no standalone site deploy. A `code_release` commit must be an ancestor of the protected branch, checked by the API at enqueue (AD-15 `release` policy) and by the executor before build. The executor checks out the frozen code ref explicitly, never the branch head. `site_live_code_ref` advances only when a `code_release` goes Live. Code rollback is a `code_release` with an older commit inside the rollback window (AD-24, E2), rebuilt from the current DB live set (forward-only history); its eligibility is checked at enqueue, re-checked at dequeue and revalidated at promote-intent (AD-11 A1).
  - Retries reuse the same operation, bundle and commit. Failed operations are terminal; Try again creates a new operation with a fresh base at its own dequeue.
  - One authoritative state machine and one transition function. Statuses are a closed enum in `packages/contracts`: `queued | dequeued | building | verified | promoting | promoted | live | failed | needs_attention`, with the CMS presentation mapping in the same module; `live` and `failed` are absorbing. One transition function in `apps/api/src/domain/publication` is the only writer of `publication.status`; it applies an allowed-transition table as a compare-and-set on `(status, lease_epoch)`, and from `promoting` on also on the operation's `promotion_fence`. The executor reports events only and never decides a terminal status (AD-11).
  - Fencing tokens (E3), both monotonically increasing and never reused:
    - `lease_epoch` (per operation) is the operation attempt generation: every lease grant increments it, and a repair's promote-intent increments it for every operation it supersedes.
    - `promotion_fence` (lane-wide) lives on the singleton `publication_lane` row. Every promote-intent transaction, repair included, locks that row, increments it and records the new value on the operation it grants promotion ownership to.
    - Lock order extends AD-5's: the `publication_lane` row first, then `publication` rows in ascending ID, then `content_item` rows in ascending ID. Repair dequeue, promote-intent and Live transactions follow it.
    - A request or event carrying a stale `lease_epoch` gets 409 `lease_superseded`; one carrying a stale `promotion_fence` gets 409 `fence_superseded`. A stale event never changes state, but it is recorded and triggers a reconciler observation (AD-11), because a stale `promoted` claim is evidence that the host may have changed. The run stops before any further host call.
  - Executor: CI job (GitHub Actions is the candidate) with leases and bounded retries; no always-on worker or separate queue product. Dispatch happens inside the Owner's request and carries only the operation ID; duplicate dispatch is harmless; the reconciler can pull run status; scheduled CI is a best-effort backstop only.
  - The publish workflow is split into a build job (no deploy credential) and a deploy job (holds `host-deploy`, runs only a pinned deploy CLI, no project or dependency code); the deploy credential never coexists with dependency code. Build output passes between them through API-held private storage or encrypted to a key the build job lacks, never as a plain CI artifact. The marker carries the operation ID and the release manifest digest. CI hardening (actions pinned by commit SHA, no `pull_request_target`) is in AD-22.
  - NFR-PUB-1 (D3), kept as four distinct statements; the target is never described as achieved or verified:
    - *Approved target:* about 1 minute request-to-Live (provisional).
    - *Pending measurement (SP-1):* `live_at − requested_at`, p50 and p95, over at least 20 representative staging publications covering every step, including CI scheduling and the Verify gates (AD-12). OQ-2 is unresolved until SP-1 closes it.
    - *Failure threshold and decision ladder:* if the SP-1 p50 or p95 misses the approved target, apply in order: (1) caching (e.g. CI dependency and build caches proven content-free, Deferred); (2) a reasoned PRD revision of NFR-PUB-1 through PRD-H6; (3) option C, incremental artefact delivery (reopens AD-10 and AD-12). Never weaker security or reliability.
    - *Product reconciliation pending:* the PRD expected NFR-PUB-1 to be validated before Architecture finalization; that is impossible without SP-1, so the mismatch is tracked as PRD-H6 and the PRD is never silently edited.
  - Required race tests: code release enqueued during a content operation and vice versa; repair while the lane head is `needs_attention`; a stale `lease_epoch` or `promotion_fence` rejected before any host call; a stale event recorded and observed, never applied; two repair requests and duplicate dispatch of one repair (one non-terminal repair, one promotion owner).

### AD-11 — Authority and reconciliation

- **Status:** Approved-conditional (gate: SP-3, SP-8; deployment-adapter fencing: SP-H1, H-FENCE-1, E3)
- **Binds:** API reconciler, executor, deployment adapter, CMS status display; FR-29, NFR-REL-1
- **Prevents:** reporting Live or Failed on guesswork; destructive repair based on stale observations; DB and public site diverging silently; an executor claim voiding NDA records after exposure; a late external deployment from a superseded attempt overriding a repair that was already marked resolved.
- **Rule:**
  - PostgreSQL records intent and lifecycle state; the marker (a file carrying the release's operation ID and manifest digest) served at the environment's public hostname is fact. No transaction spans both; DB commit is never proof of public Live.
  - Observations: O1 DB intent; O2 host control-plane assignment, where available, read with the API's read-only `host-observe` credential (AD-22); O3 marker read through the environment's public hostname with cache-bypassing reads. One O3 read is evidence, not authority.
  - A1 a promote-intent transaction locks the `publication_lane` row, revalidates every business precondition (RI-4, NDA-1/2, parent live, lane ownership, current `lease_epoch`, for a repair its frozen base still equal to the DB live set (AD-10), and for a code rollback its eligibility, AD-24), increments `promotion_fence` and records `promoting` with that fence before any upload. A2 the executor promotes only after `promoting` is durable and only while holding the recorded `lease_epoch` and `promotion_fence`; the deploy job re-verifies both with the API immediately before the host switch call and passes the fence to the deployment adapter (H-FENCE-1); if it cannot reach the API it does not promote. A3 Live requires the marker showing the operation AND the committed Live transaction. A4 Failed requires certainty that the release can no longer become the environment's live release. A5 unknown is not failure; past the deadline it becomes `needs_attention`. A6 converge by rolling forward (idempotent Live transaction) or by repair = rebuild and promote the DB live set; repair never relies on a retained old release. A7 `needs_attention` keeps blocking ordinary publishing until reconciliation (roll-forward or A4 evidence) or explicit resolution by a repair; only repair may dequeue meanwhile (AD-10).
  - The executor reports events only (`lease_acquired`, `build_failed`, `verified`, `promote_intent_requested`, `promoted`, `promote_error`), never target statuses, and never decides a terminal status; AD-10's single transition function maps them. Before `promoting` is durable an executor event may cause `failed`; from `promoting` on, only the reconciler's A4 evidence can produce `failed`, and an executor-reported error is a claim, not evidence.
  - Evidence (to be verified in SP-3 and SP-8): roll forward needs O2 = X (where a control plane exists) and O3 = X observed consistently. Failed needs O2 ≠ X with no pending deployment for X and O3 consistent with O2 after the measured propagation bound. Disagreement beyond the bound, or unreadable observations past the deadline, → `needs_attention`. Automatic repair only with control-plane evidence AND a host whose H-FENCE-1 mechanism passed SP-H1, and never when the superseded set contains an `unpublish` or another operation that removes public paths; otherwise repair is Owner-initiated from `needs_attention`. An Owner-initiated repair first shows what it will keep public, including items whose pending Unpublish it supersedes, and needs explicit confirmation (UX-H7). Without a trustworthy host deployment record, automatic repair stays conservative (Owner-initiated only), and the host must still pass the security and recovery gates (D2).
  - An operation with uncertain deployment evidence is never marked failed in a way that voids exposure audit records: once past promote-intent, its exposure timestamps and NDA records survive every later resolution, including `superseded_by_repair`.
  - Exclusive promotion ownership: at most one operation may hold promotion ownership (`promoting` under its current `lease_epoch` and the lane's current `promotion_fence`). Repair may take priority over queued work but never violates it: a repair's promote-intent transaction (A1) increments the `lease_epoch` of every operation it supersedes and advances `promotion_fence`, so their executors can no longer start a promotion (A2), and records `promoting` only when no other operation holds the current fence.
  - Database fencing cannot stop an external deployment that has already started. The deployment adapter therefore provides an enforceable guarantee (H-FENCE-1, AD-12): a host-side conditional promotion that rejects a stale fence or an unexpected predecessor, a verified serialized deploy path in which every deploy job re-checks the fence immediately before the switch and the fenced owner's switch is provably the last one, or an equivalent mechanism proven in SP-H1. Which mechanism applies is host-dependent and conditional until tested.
  - A marker whose operation ID is unknown to the DB or not in `promoting`/`promoted`, or whose manifest digest does not match, yields `needs_attention` plus an external alert; it never triggers automatic repair.
  - A repair resolves only when the marker shows the repair operation AND evidence for this incident shows that no superseded attempt can still promote: the adapter's H-FENCE-1 guarantee holds, every superseded deploy run is terminal (pulled from CI), and O2 shows no pending deployment from them, where O2 exists. Without that evidence the repair stays `needs_attention` (reason `late_promotion_not_excluded`) and is never marked repaired automatically or by a manual status override. It resolves when the reconciler later obtains the evidence; if a late promotion did land, the Owner starts a new repair that supersedes it (AD-10). The runbook covers gathering the missing evidence.
  - A repair's Live transaction moves exactly its superseded set (fixed at dequeue, AD-10) to `failed` (reason `superseded_by_repair`); for operations past promote-intent it records exposure timestamps and turns their PENDING NDA confirmations into "exposed, not Live" records; it deletes their candidate references; the lane then reopens. If the reconciler instead proves the stuck operation Live by rolling forward, a queued repair is cancelled before dequeue; once the repair has dequeued, a roll-forward makes its promote-intent base check fail (AD-10).
  - Deadlines are evaluated lazily at the next observation (executor callback, CMS polling, throttled CMS request, API start, optional scheduled CI). No enforceable wall-clock timeout is claimed.
  - The Live transaction is idempotent and moves the live pointer and live references, clears W only if `content_item.edit_version` equals the publication's `captured_edit_version` and `working_generation` equals its `captured_working_generation` (timestamps never decide this), assigning a new `working_generation` when it clears (AD-5), makes pending NDA confirmations effective, advances `site_live_code_ref` for `code_release`, and records `live_at`. For an operation that removes or changes public paths it runs only after those paths return 404 at the environment's public hostname (AD-12).
  - "Live" means the environment's public hostname serves the marker as observed from the API, not every CDN edge. For the staging-only MVP that hostname is the staging public hostname.

### AD-12 — Public delivery and release isolation

- **Status:** Approved-conditional (gate: SP-2, SP-3, SP-4, SP-8, SP-H1)
- **Binds:** `apps/site`, executor, public host, staging; FR-3, FR-10, FR-19, FR-42, NFR-REL-1, NFR-SEC-1, NFR-CI-1, NFR-CI-2, NFR-A11Y-2
- **Prevents:** candidates, NDA-sensitive drafts or superseded releases becoming reachable; removed content staying reachable through host or CDN caches; partial public updates; content publications bypassing deployment quality gates; dependence on CMS/API/DB at view time.
- **Rule:**
  - Each publication builds a whole-site static export as an immutable release. The complete build is verified inside the runner before promotion; promotion to the environment's live release is a single switch per release.
  - Verify runs on every release the lane builds, in the runner, before promote-intent: structural checks (build success, bundle digest and schema), an automated accessibility baseline on the affected page set (serious and critical violations block, NFR-A11Y-2) and an internal-link check (MVP); evidence and external link validation are added at Launch (NFR-CI-2). Their latency is measured in SP-1.
  - `apps/site` config: `output: 'export'`; every dynamic route has `generateStaticParams` with `dynamicParams = false`; data read only at build; no ISR, Cache Components, Proxy or Server Actions; headers and redirects emitted as host configuration; sitemap and robots as `force-static` route handlers; localized not-found pages per locale (`/en/` and `/uk/`), with host routing rules that serve each locale's 404 (to be verified in SP-H1).
  - Exposure boundary = upload/promotion, which starts only after the promote-intent transaction commits. Before it, the candidate exists only in the DB and the ephemeral runner.
  - Host requirements: H-ISO-1 an uploaded release is reachable nowhere until it is the environment's live release, unless behind genuine authentication; H-ISO-2 superseded and failed releases can be deleted via API/CLI or every non-canonical URL is behind genuine authentication; H-ISO-3 in production the production hostname is the only public origin, and staging (including per-deployment URLs) is fully authenticated. H-FENCE-1 (E3) the deployment adapter guarantees that a superseded promotion attempt cannot become or remain the environment's live release after a newer fenced owner promotes (AD-11 lists the acceptable mechanisms), and it can report whether a deployment is still pending. A host or adapter that cannot provide this fails SP-H1. If, during an incident, the guarantee cannot be evidenced (e.g. the host API is unreachable), the affected repair stays in `needs_attention` and is never auto-resolved (AD-11).
  - S2 (verify in runner, direct upload to the environment, purge superseded releases, rollback by rebuild) is the preferred candidate, not proven. If S2 fails on a realistic host, S3 (private release store + router) is compared before a provider is committed.
  - Superseded and failed releases are deleted by a CI purge job holding `host-deploy`, dispatched through the outbox after Live; the purge job carries the current `promotion_fence`, re-verifies it with the API, and never deletes the release the host currently serves (O2/O3); a failed purge is recorded and surfaced, never swallowed. The rollback window (AD-24, E2) never keeps a historical deployment online: a rollback rebuilds an in-window code ref, so historical deployment URLs stay unreachable under H-ISO-2.
  - `noindex` is never access control. No claim of revoking content already public beyond our infrastructure; the goal is no access via our infrastructure and minimal residual exposure.
  - Cache policy: every output type (HTML, RSC payload, media variant, OG image, hashed JS/CSS, sitemap, robots, marker) has an explicit shared-cache policy. Content-bearing types (HTML, RSC payload, media, OG image) are revalidated, carry a short shared-cache lifetime, or are purged; hashed JS/CSS are immutable. Every operation whose manifest removes or changes a public path (Unpublish, redaction, media change) has the deploy job purge the removed paths from host and CDN (a whole-zone purge is acceptable); the operation goes Live only after the removed paths return 404 at the environment's public hostname within the SP-3 bound. Cache policies and purge→404 confirmation are to be verified in SP-2 and SP-3.
  - Never weaken a hard deployment-isolation requirement (H-ISO-1..3) or H-FENCE-1 because a host lacks APIs; such a host fails the gate (D2).
  - Live-referenced media variants are copied into each release.

### AD-13 — Preview

- **Status:** Approved-conditional (gate: SP-6); renderer-version awareness per D5 (amended)
- **Binds:** `apps/cms`, render-model builder, `packages/public-ui`; FR-28
- **Prevents:** draft content or media leaking through public URLs, build artefacts, client payloads or caches; Preview and public rendering drifting; the Owner approving a Preview built from site code that is not live.
- **Rule:**
  - Preview is served only by `apps/cms` on the CMS origin behind an Owner session; responses are `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`; the CMS origin never appears in a sitemap.
  - Preview renders the last saved W through the same render-model builder and `packages/public-ui` components as public delivery. Links leaving the previewed item go to live public pages.
  - `apps/cms` supplies AD-24's addressing context: the public origin for links and the Owner-only, no-store API media route.
  - Renderer-version awareness (D5, amended): the API distinguishes three renderer versions: the active public renderer (`site_live_code_ref`), a newer pending renderer (an unfinished `code_release`), and the exact renderer of the publication candidate (the code ref frozen at dequeue, AD-10). Preview renders with the `public-ui` of the deployed CMS image; when practical it uses the intended publication renderer version. The UI discloses whenever Preview code differs from the selected release renderer (UX-H6). FR-28 parity is defined and tested at one commit; no exact-parity claim is made across renderer versions. Where Preview cannot use the intended publication renderer in the MVP, this is a documented limitation, and publication verification (AD-12 Verify) always uses the exact frozen release identity. No second rendering architecture is built for parity.
  - Draft and unpublished media resolve only through Owner-only, no-store API routes. Draft content has no path into `apps/site`.
  - Launch: theme and locale toggles as Preview route parameters.
  - FR-28 proof is a permanent CI suite: normalized DOM equality (excluding the Preview bar) plus visual and functional checks for tokens, Dark/Light, EN/UK and fallback, fonts, images, client interactivity and responsive layout.

### AD-14 — Authentication and sessions

- **Status:** Approved-conditional (gate: SP-A3, SP-A1, SP-A2); re-authentication per D8, layered throttling per D9 (amended), thresholds provisional until SP-A3
- **Binds:** `apps/api` auth integration and gate, `apps/cms` sign-in and editor; FR-19..FR-23, FR-27
- **Prevents:** Owner access without a verified second factor; sessions outliving limits; email-only or MFA-bypassing recovery, bootstrap or break-glass; online second-factor guessing; parallel, conflicting session or CSRF mechanisms.
- **Rule:**
  - Better Auth 1.7.18, pinned exactly, integrated into Fastify with only email/password and two-factor plugins; `disableSignUp`; no password-reset email configured. SP-A3 runs against the exact pinned published version and re-runs before any Better Auth version change merges (1.8 is in beta and not adopted); source reads cite the release tag. The API remains sole owner of auth integration, authorization and DB access. If an essential requirement cannot be met through supported features or defined extension points, AU-1 is reopened; never fall back automatically to a custom auth system.
  - Topology: the CMS origin is the only browser-facing origin; `/api/*` is forwarded to the API; no credentialed cross-origin requests; no JS-readable auth tokens; public site entirely separate from Owner auth.
  - Session properties: server-side DB sessions; HttpOnly, Secure, host-only cookie (`__Host-` prefix if verified, else host-only without it); immediate revocation on sign-out; fixation protection; `cookieCache` off; invalidation of other sessions after credential or factor changes. The raw stored token must not authenticate without the signing secret (verified, not assumed).
  - `session_security_context` (application-owned, FK to the framework session `ON DELETE CASCADE`; context `enrolment | recovery | owner`; MFA method; MFA verified-at; last activity) is written only by trusted server-side after-hooks. `owner` only from TOTP verification on the sign-in path; `recovery` only from backup-code sign-in; `enrolment` only from a sign-in presenting a valid enrolment token; anything else denied. Missing, invalid or stale context fails closed; contexts never upgrade in place.
  - A gate with per-context allowlists sits in front of `/api/auth/*` and every route. Coverage is enumerated and tested: our routes, framework auth and account endpoints, factor enrolment and removal, password change, backup-code generation and regeneration (the framework's general backup-code viewing endpoint is blocked in every context), session management, and every path able to grant or escalate Owner access.
  - `trustDevice` is rejected or overridden on TOTP and backup-code verification; a later sign-in without an actual second-factor verification never gets `owner`.
  - Lifetimes: absolute 24 h natively (24 h expiry, `disableSessionRefresh`); idle 30 min enforced by the gate on last activity, updated only by declared activity routes (mutations, Stay signed in, an input-triggered heartbeat at most once per minute). Passive reads, polling and Server Component requests never extend. Accessible warning at least 2 min before idle expiry. Step-up re-authentication for sensitive operations (10 min, provisional). Values are provisional defaults; the 20-hour WCAG exception is never used to justify the 30-min idle limit.
  - Password + TOTP for the MVP (30 s, 6 digits, ±1 step); verified enrolment; replay protection mandatory and concurrency-safe (two simultaneous requests with one valid code never both succeed). WebAuthn is a later option. No formal NIST AAL2 claim.
  - Backup codes: offline, single-use, `storeBackupCodes = 'encrypted'` set explicitly (also the 1.7.18 default; reversible with the secret; conditional on verification); codes are displayed only once, at generation or regeneration (no general viewing endpoint); generation, consumption and regeneration restricted to the right contexts; custody apart from the password manager and authenticator device.
  - Restricted recovery: backup-code sign-in yields `recovery` only → re-enrol TOTP, verify it, rotate codes, revoke all sessions → fresh TOTP sign-in for `owner`.
  - Lost password or lost both factors: documented infrastructure-level break-glass CLI, audited (`security_event`), drilled before MVP completion. Bootstrap: CLI in a trusted environment.
  - Enrolment (AU-10): `enrolment` is granted only when sign-in presents a single-use, CLI-issued enrolment token (TTL at most 15 min, stored as a keyed hash) issued by the bootstrap or break-glass CLI; a password alone, including on an unenrolled account, never opens enrolment. The framework's 2FA-disable endpoint is blocked by the gate in every context; a factor is replaced only by re-enrolment inside `recovery` or via break-glass with a token. Break-glass revokes all sessions and backup codes. To be verified in SP-A3.
  - CSRF: Better Auth origin checks for its endpoints with `trustedOrigins` = CMS origin only; our routes reject unsafe requests whose `Origin` is not the CMS origin or whose `Sec-Fetch-Site` is `cross-site`, require JSON bodies plus a fixed custom header, `SameSite=Lax`, no state change on GET. No token store; no duplicate CSRF implementation.
  - Layered throttling (D9, amended); every threshold is provisional until SP-A3:
    - Per-IP rate limiting on the password and MFA endpoints (provisional: 10 failures per IP per 15 min; IPv6 grouped by /64).
    - Correct, verified proxy and client-IP trust: `trustedProxies` set to the exact proxy chain (to be verified in SP-A1).
    - Short, bounded, framework-supported second-factor lockouts through `accountLockout` (1.7.18 defaults 10 attempts / 900 s, configurable); never permanent.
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

- **Status:** Approved-conditional (gate: SP-9, SP-A3)
- **Binds:** every Fastify route; executor ↔ API; CI deploy workflow ↔ API; backup job ↔ API; FR-19
- **Prevents:** unprotected endpoints; resource-existence leaks; long-lived CI secrets; executor access beyond one operation; unreviewed commits reaching the public site; Owner credentials in CI.
- **Rule:**
  - Every endpoint declares exactly one policy: `public`, `owner` (authenticated Owner in `owner` context), `executor` (operation-scoped), `release` or `backup`. A missing policy fails closed.
  - Authentication is checked before any resource lookup (401 first).
  - Frontend navigation guards are UX conveniences, never the security boundary.
  - Executor identity: the CI job presents the provider's short-lived OIDC token; the API validates issuer, audience, ref, environment and immutable claims (`repository_id`, `repository_owner_id`, `job_workflow_ref`), acquires or validates the operation's lease during the exchange, then issues a short-lived operation-scoped token. That token may only read the operation's bundle and the media variants in its manifest and post that operation's executor events for the current `lease_epoch` (AD-11). No long-lived API secret in CI. To be verified in SP-9.
  - `release` is allowed on exactly one endpoint, `POST /publications/code-release`. The caller presents a CI OIDC token from the main deploy workflow on the protected branch and environment; the API takes the commit from the token's `sha` claim, never from the body, requires it to be an ancestor of the protected branch, and creates a `code_release` idempotently per environment and commit. A code rollback to an older commit is Owner-initiated under `owner` with step-up, choosing one of the rollback candidates in the rollback window (AD-24, E2); any other commit is refused (409 `rollback_not_eligible`) before enqueue. To be verified in SP-9.
  - `backup` lets only the backup job report backup-run manifests (AD-21); the API never holds backup-storage credentials.
  - Post-deploy smoke tests are unauthenticated only (public pages, health, sign-in page renders, 401/404 on protected routes); no Owner credential or TOTP seed exists in any CI environment.
  - Public API endpoints expose no security-sensitive diagnostics (health returns status only).

### AD-16 — Media

- **Status:** Approved-conditional (gate: SP-M1, SP-M2, SP-M3, SP-2, SP-3, Launch restore drill)
- **Binds:** `apps/api` media module, object storage, releases; FR-33, NFR-SEC-2
- **Prevents:** malicious or metadata-leaking uploads; draft media becoming public; deleting objects another asset or a publication needs; restores referencing missing masters; a second deletion path bypassing the backup gate.
- **Rule:**
  - Private S3-compatible object storage; only the API holds application storage credentials and authorizes access. The backup job's read-only credential is listed in AD-22.
  - Upload: streamed via the CMS-origin proxy with a hard request-size limit (fallback: short-lived upload to a private `incoming/` prefix, validated server-side before acceptance). File-signature and decoder validation; input pixel limit before decode; auto-orient, then strip metadata; re-encode; raw upload discarded; final dimensions recorded after orientation.
  - Inputs JPEG, PNG, WebP only; no SVG, GIF, HEIC or AVIF input. Provisional limits: 10 MB per upload, 40 MP. Errors are problem documents (413/415/422) that state the supported formats and limits.
  - `media_asset.content_hash` is UNIQUE over the normalized master; an identical normalized result returns the existing asset row.
  - Object keys include the asset ID: `masters/<asset_id>-<sha256>.webp`, `variants/<asset_id>-<sha256>/<w>.webp`. No object is shared by two asset rows; physical deletion touches only the deleted asset's keys.
  - Responsive WebP variants generated at upload (provisional widths 320/640/960/1280/1920); no upscaling, no duplicate variants. AVIF is not generated.
  - Upload lifecycle: row `processing` → objects written → `ready`. Content and references may target only `ready` assets. The orphan sweep deletes only objects of uploads that never reached `ready` (no row, or a row still `processing`) and that are older than a grace period (24 h, provisional); it excludes every asset ID that has or had a `media_deletion` record.
  - Deletion is `RESTRICT` while working, candidate or live references need the asset. Deleting a `media_asset` row writes, in the same transaction, a `media_deletion` record (asset ID, object keys, content hash, deleted-at) that is the outbox entry and is kept until physical deletion completes. Every physical deletion, outbox and orphan sweep alike, passes one gate function. For assets that were ever `ready` it enforces AD-21 (72 h grace, backup presence by key and content hash, 26 h freshness pause). For never-`ready` uploads, which no content or backup can reference, it enforces only the orphan grace period; this never weakens the rules protecting backup-referenced assets.
  - Usage-specific alt text, decorative flag and Illustrative label live at the usage site in the body.
  - Releases include only variants of assets in their authorized snapshot, deduplicated within the release (e.g. `/media/<sha256>/<w>.webp`), addressed through `MediaRef` (AD-24). Public URLs carry no raw metadata or original filenames. Release media follow AD-12's cache and purge policy for content-bearing outputs.
  - Milestone: Launch. The MVP documents the `media_asset` design only.

### AD-17 — Frontend conventions

- **Status:** Approved-conditional (gate: SP-F1, SP-F2, SP-F3)
- **Binds:** `apps/site`, `apps/cms`, `packages/public-ui`; FR-38, FR-39, FR-41, NFR-PERF-1..4, NFR-PE-1..2, NFR-PRIV-1..2, NFR-SEC-1, NFR-SEC-2, NFR-A11Y-1, NFR-COMPAT-1
- **Prevents:** duplicated or drifting design tokens; wrong-theme or wrong-language first paint; third-party font requests; an unsafe CSP fallback; arbitrary JS budgets; script injection through metadata or JSON-LD; untested browser engines.
- **Rule:**
  - Server Components by default; minimal, explicit client islands; native browser controls on public pages where sufficient; React Aria Components is a candidate for complex CMS widgets only.
  - Styling: `.module.scss` component styles; no Tailwind, no runtime CSS-in-JS. CSS custom properties carry semantic tokens, themes, runtime and inherited values and component token overrides; SCSS variables/mixins carry only compile-time constants, breakpoints and media-query helpers, reusable patterns and calculations. No token duplicated between the two. Sass module system (`@use`/`@forward`) only, never `@import`; no excessive nesting or global leakage.
  - Tokens: `packages/public-ui/tokens/tokens.json` (committed, reviewed) is the implementation source of truth, with `reconciledWith` = hash of the DESIGN.md token sections and an explicit `divergences` list with reasons. `tokens.css` (themes via `data-theme` role mapping) and `tokens.ts` are generated and committed; CI regenerates and fails on mismatch. DESIGN.md drift is a non-blocking PR warning and blocks only at the pre-Launch gate unless listed as a reviewed divergence. A `divergences` entry that changes visuals cites a UX handoff or a DESIGN.md update before the pre-Launch gate.
  - Theme: a small pre-paint script applies the stored manual preference, else system; without JS, CSS follows `prefers-color-scheme`; switching only via custom properties. Public site: Dark-only at MVP, Light + switch at Launch. CMS: Dark-only at both milestones.
  - Fonts self-hosted via `next/font/local` (Fira Sans Extra Condensed 800, Fira Sans 400/600, Martian Mono variable; Latin, Cyrillic, Cyrillic Extended). `next/font/local` has no `subsets` option and sets `preload` per call, so delivery is either one full-coverage WOFF2 per weight or several calls sharing one family; SP-F3 proves the chosen shape and measures the byte cost. Licences and Ukrainian glyph coverage are verified on the self-hosted files before committing them; only critical above-the-fold faces are preloaded.
  - CSP: aim for a restrictive CSP on the static site; SP-F1 compares per-page hash CSP in headers, early meta CSP with ordering verification, and externalizing our bootstrap scripts. Header-only directives stay in HTTP headers. `unsafe-inline` is never an automatic fallback; a limitation is presented for approval. The CMS may use nonce CSP.
  - JS budget: measurement-first. SP-F2 measures initial compressed JS and main-thread cost on Homepage, Work index, Project and Case Study; the budget is set afterwards (candidate: framework baseline + 25 KB compressed). Lighthouse version and mobile lab profile pinned, repeated runs, both locales and themes at Launch. Accessibility and interaction quality are never traded for a KB number.
  - Client-side storage on public pages is limited to the locale and theme preferences.
  - JSON-LD and metadata values from content are serialized only through one audited helper that escapes `</script>` sequences and control characters.
  - NFR-COMPAT-1: a committed browserslist target defines the supported browsers; Playwright covers the Chromium, Firefox and WebKit engines.

### AD-18 — Rich-text contract

- **Status:** Approved-conditional (gate: SP-F4a, SP-F4)
- **Binds:** `packages/contracts`, `packages/public-ui` renderer, `apps/cms` editor; FR-24, NFR-SEC-2
- **Prevents:** stored HTML; editor lock-in in persisted content; XSS through links or attributes; silent data loss on conversion.
- **Rule:**
  - Rich text is stored as a constrained typed JSON tree defined by a Zod schema in `packages/contracts`: explicit node types (paragraphs, subheadings, lists, links, emphasis, inline code), allowed attributes, nesting limits, URL validation and reference validation, enforced server-side. No HTML is stored.
  - The renderer in `packages/public-ui` stays safe against malicious values, links and attributes (no raw HTML injection; link schemes rechecked at render). The schema is not described as eliminating XSS on its own.
  - The stored schema is independent of any editor library. The editor lives only in `apps/cms`; Tiptap is the preferred candidate, not locked.
  - MVP text fields already use this schema with `paragraph` and `text` nodes only, edited via plain inputs; zero conversion for a later editor is not guaranteed without SP-F4a.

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

### AD-20 — Environments, packaging and delivery

- **Status:** Approved-conditional (gate: SP-H1)
- **Binds:** CI/CD, all deployables; FR-42, NFR-CI-1..2, NFR-A11Y-2, NFR-SEC-4, NFR-COMPAT-1
- **Prevents:** staging leaking unpublished content; production credentials reaching CI; untested images in production; deploy-order incompatibilities; an API deploy that strands the live site's contract version.
- **Rule:**
  - Environments: Local, CI, Staging, Production. Staging has production-grade access protection. Staging and Production have separate credentials, databases, storage, encryption secrets and auth configuration. CI uses isolated test data and never inherits Production credentials or content. No per-PR preview environments for the MVP.
  - `apps/api` and `apps/cms` (Next.js standalone output) ship as OCI images built once in CI, promoted unchanged Staging → Production, deployed by digest, never by mutable tag; config and secrets stay outside images. `apps/site` exists only as releases produced by the publication lane.
  - PR gates (blocking): typecheck, lint incl. import boundaries, unit tests, integration tests on real PostgreSQL 17 and 18, Playwright smoke on the Chromium, Firefox and WebKit engines, automated accessibility checks, dependency audit, secret scan, public-bundle composition check. JS size is measured; it gates only once a budget is set. `NEXT_TELEMETRY_DISABLED=1` in CI.
  - Content publications are deployments too: AD-12's Verify step applies the NFR-CI-1 and NFR-A11Y-2 gates to every release the lane builds.
  - Main: build images → AD-24 contract-window check → migrate Staging (expand-only) → deploy api → deploy cms → enqueue `code_release` under the `release` policy (AD-15) → unauthenticated smoke tests. A failed contract-window check stops the pipeline before any image is deployed. Production: manual approval, same images, same migration steps, same order.
  - The API supports every render-model contract version required by the current Live release, unfinished `code_release` operations and the rollback window's candidates (AD-24, E2); the deployment compatibility check prevents premature removal of any of them and allows older versions to be retired.
  - AD-22's CI hardening applies to every workflow: deploy credentials only in a deploy job separate from build and dependency code (AD-10), actions pinned by commit SHA, no `pull_request_target`.
  - Test artifacts from Staging or Production runs are never uploaded.
  - Launch adds link validation and controlled performance-regression checks (NFR-CI-2).

### AD-21 — Backups and recovery

- **Status:** Approved-conditional (gate: MV-5, Launch restore drill)
- **Binds:** backup job, primary and backup storage, media deletion; NFR-REL-3, NFR-REL-4, LR-5
- **Prevents:** a restored DB referencing missing masters; silent backup failure; backups destroyed, overwritten or expired by a compromised credential; a restore republishing redacted content or reviving revoked sessions; unrecoverable encryption keys.
- **Rule:**
  - Daily encrypted logical DB dump to private storage at a separate provider or account, from the MVP; provider PITR used where available. A custom dump job is used because candidate providers' PITR windows are too short for 30-day retention; it uses managed primitives only (dump, bucket versioning, lifecycle). DB dump retention 30 days (baseline, subject to cost).
  - Each run: DB dump first, then masters sync. Media backups start at Launch with media.
  - The backup job reads the DB through a named read-only backup role and reports each run's manifest (dump checksum, synced master keys and content hashes) to the API under the `backup` policy (AD-15); the API never needs backup-storage access.
  - DB dump storage is versioned or object-locked; the backup credential cannot delete, overwrite or change versioning or lifecycle; dumps leave only by lifecycle. Each dump's SHA-256 is recorded and verified against the stored object; the external monitor also alerts on a failed check.
  - BK-INV: for every retained DB backup, every master it references is recoverable from the media backup (to be verified in the Launch restore drill).
  - Media backup bucket: versioned and append-only for the backup job (its credential cannot delete); objects leave only by lifecycle expiry 37 days after becoming noncurrent or deleted.
  - Every primary physical deletion of a master passes AD-16's single deletion gate, which requires the row deleted at least 72 h ago AND the object verified in the media backup by key and content hash (from backup manifests); all primary master deletions pause while the latest successful media backup is older than 26 h. Unfinished uploads keep their own orphan grace rule (AD-16), which never weakens these rules.
  - The backup job pings an external monitor on success; the monitor emails the Owner when no ping arrives within 26 h. Never rely solely on scheduled CI or CMS visits; the CMS backup-freshness display is supplementary.
  - Encryption key escrowed offline (password manager + a second offline copy); never held only in CI or the hosting account.
  - Restore: DB to time T; fetch referenced masters from backup; integrity check (any row without its object fails the restore); regenerate variants; verify, then rebuild the public site only as below.
  - After any DB restore the lane starts closed (`needs_attention`), all sessions are revoked, and every `content_item` gets a fresh `working_generation`, so no editor token issued before the restore can match (AD-5). Restore never auto-publishes and never republishes content withdrawn after the restore point: the Owner reviews a diff of the restored Live set against the current public release manifest before the first repair or republish. A marker unknown to the restored DB yields `needs_attention`, never automatic repair (AD-11). To be verified in MV-5 and the Launch restore drill.
  - MVP: DB-only restore rehearsal into an isolated scratch PostgreSQL before MVP completion. Launch: full DB + media drill, documented. Both drills record elapsed time; exceeding NFR-REL-3's 24 h restore target fails the drill.

### AD-22 — Secrets, observability and operations

- **Status:** Approved-conditional (gate: SP-9, Launch security gate)
- **Binds:** all environments, CI, logging, provider accounts; NFR-SEC-3, NFR-SEC-4, NFR-SEC-5, NFR-OPS-1, LR-2, LR-5
- **Prevents:** secrets or private content in the repository, logs, CI artefacts or caches; health checks that wake and bill free-tier services; unrecoverable credential compromise; dependency code reaching the deploy credential; provider accounts undermining CMS security.
- **Rule:**
  - Environment-specific secret inventory, each entry with owner, storage location and rotation procedure: DB credentials per named role (API runtime, migration, backup reader, break-glass), Better Auth secret, TOTP-replay key, object-storage keys (API; backup job read-only), backup-storage writer credential, `host-observe`, `host-deploy`, a staging-access credential for the API's staging marker checker (marker and removed-path reads behind the staging access control; staging only; minimal read-only access, nothing else), CI OIDC trust configuration, backup encryption key. Least privilege throughout.
  - Host credentials are split: `host-observe` (held by the API, read-only: production assignment and deployments, for O2) and `host-deploy` (upload, promote, purge; held only by the CI deploy and purge jobs on the protected branch, and the effective root of public content).
  - Documented incident recovery for a compromised DB credential, deploy token, auth secret and backup encryption key.
  - Nothing sensitive is committed, even while private (`.env.example` only). Pre-commit and CI secret scanning; full repository and Git-history audit before any visibility change.
  - Assume the repository may be public: no content in CI logs; workflow inputs carry only the operation ID; build output never uploaded as a CI artifact; CI caches hold dependencies only (the Next.js build cache is not cached unless proven content-free); `host-deploy` never coexists with dependency or project code (AD-10 job split).
  - CI hardening: build and deploy jobs split so the deploy token never coexists with third-party or dependency code (AD-10); third-party actions pinned by commit SHA; no `pull_request_target`; OIDC trust checks immutable claims (AD-15). To be verified in SP-9.
  - Dependencies are pinned to exact published versions with a committed lockfile; nothing is installed from, or verified against, an upstream main branch; verification source reads cite the release tag.
  - Provider-account inventory: GitHub, static and API hosts, database, object storage, backup storage, DNS/registrar and the external monitor, each with phishing-resistant MFA where offered, recovery codes stored offline and apart from the CMS backup codes, and a registrar lock on the domain. Checked at the Launch security gate.
  - Launch security gate: the provider-account inventory is checked and NFR-SEC-5 (OWASP ASVS 5.0 L1) is verified before Launch.
  - Logs are structured JSON with redaction of passwords, tokens, cookies, TOTP codes and recovery codes.
  - Monitoring distinguishes public-site availability, CMS/API availability, backup freshness, and publishing failures/unresolved operations. External monitor with email alerts; API checks are low-frequency so they do not wake free-tier services or raise cost. Security alerts (second factor failed after a correct password, unknown or foreign marker, failed backup integrity check) use the same external channel with event type and time only.
  - Error tracking is optional; default is logs only.
  - Short versioned runbooks without secrets: publish stuck or `needs_attention` (incl. gathering the evidence that resolves a repair held as `late_promotion_not_excluded`), rollback by rebuild within the rollback window, break-glass auth, restore, rotation of each secret.

### AD-23 — Hosting strategy and cost control

- **Status:** Approved-conditional (gate: SP-H1, SP-1, SP-2, SP-A2, SP-F1)
- **Binds:** provider selection, all environments; NFR-REL-1, NFR-REL-2
- **Prevents:** choosing providers from advertised allowances; uncontrolled charges; vendor lock-in; silent runtime downgrades; a stack that has expired or drifted when the Owner returns after a long gap.
- **Rule:**
  - P0: local dev and MVP staging at about $0/month recurring (excluding domain); staging-only limits accepted if they do not invalidate requirements under verification. P1: cheapest reliable production meeting the PRD; about $20–30/month is an upper planning reference, $0–10 preferred. Production is decided at the Launch gate from measured staging behaviour; no paid production infrastructure provisioned early.
  - Requirements first (SP-H1): pass/fail gates (candidate and historical release isolation, authenticated staging, CSP/security-header support, safe deployment and recovery semantics, backup/restore feasibility, provider-terms compliance, runtime compatibility) before weighted scoring on latency, cost, lock-in and ops effort. Final provider choice is presented for explicit approval.
  - Bursty use: SP-H1 pass/fail also covers provider inactivity policies (suspension, expiry, deletion) across the Owner's long gaps between uses, credential and token expiry, and dependency drift between bursts handled by automated update PRs.
  - A host without a trustworthy deployment record is not excluded for that alone, but automatic repair on it stays conservative (AD-11) and it must still pass every security and recovery gate; no hard isolation requirement is weakened for it (D2).
  - Cost control: prefer free plans that reject work rather than bill; billing alerts are not caps; configure available limits on usage-based providers; record expected and plausible worst-case monthly cost; maintain a P0/P1 monthly estimate (requests, compute, memory, storage, network, CI minutes, backups, supporting services).
  - Version gates: targets Node 26 / PostgreSQL 18; hosting gates Node security-supported LTS ≥ 24, PostgreSQL supported major ≥ 17; any deployed fallback is recorded as an explicit decision.
  - Portability: OCI images, standard PostgreSQL, S3 API, plain static files, so moving P0 → P1 is configuration, not a rewrite.

### AD-24 — Render-model contract and builder

- **Status:** Approved-conditional (gate: SP-6); rollback window approved as provisional (E2), size revisited after SP-8, SP-H1 and the first real deployment and recovery tests
- **Binds:** `apps/api` domain, `packages/contracts`, `packages/public-ui`, `apps/site`, `apps/cms` Preview; FR-5, FR-19, FR-28, FR-29, FR-41
- **Prevents:** Preview and public output diverging; site code consuming a bundle shape it does not understand; content semantics living in components; repair becoming impossible after contract bumps; URLs built twice; Owner-only data or Anonymized employer names reaching public output; contract versions that can never be retired; a rollback that ships current content through older code unsafely.
- **Rule:**
  - One render-model builder in the `apps/api` domain layer produces render models for both Preview and publication bundles, including fallback, availability and related-item data (PUB-REF-2).
  - The render-model contract is versioned in `packages/contracts`. Each site code ref declares the contract version it consumes.
  - Rollback window (E2, provisional; interpretation confirmed by the Owner): the current Live site code ref plus the two previous distinct site code refs that reached Live through a successful `code_release`. The window counts code releases only; content publications do not change the code ref and do not count. A code rollback rebuilds the selected older renderer against the current authorized Live content, never a historical content snapshot; it changes the renderer, not the Live content. Only the two previous refs are rollback candidates; compatibility with every release ever published is not retained. A rollback is an ordinary `code_release` in the FIFO lane; it never bypasses the queue.
  - Rollback eligibility, checked at enqueue (AD-15), re-checked at dequeue and revalidated in the promote-intent transaction (AD-11 A1); an ineligible rollback fails before exposure with an explicit reason:
    - window membership: the commit is a current rollback candidate;
    - schema compatibility: the API supports the candidate's contract version, and the current DB live set projects into it through a declared downgrade projection in `packages/contracts` that covers every live item and public route; without one, or if any live page would be lost, the rollback is ineligible;
    - content safety and NDA rules: the API builds the bundle with the current builder, public allowlist, live set and NDA confirmations; the projection never drops a safety-relevant field silently; the AD-24 release scan and AD-12 Verify run on the rebuilt output with the current executor tooling, not the old commit's;
    - release availability: the commit is still reachable from the protected branch and buildable from its pinned lockfile. A historical deployment is never needed, because the release is rebuilt (AD-12).
  - Contract support window (D1, narrowed by E2): the API supports every render-model contract version required by the current Live release, unfinished `code_release` operations and the rollback window's candidates: the versions of `site_live_code_ref`, of every unfinished `code_release` and of the two rollback candidates, plus its own head. An API build may drop a version only when a query against the target environment proves none of these uses it; the deploy pipeline runs that compatibility check and blocks the API deploy on failure, preventing premature removal (AD-20). Repair is always materializable. If a requested version still cannot be materialized, the operation fails before build with an explicit reason. Required tests: repair succeeds after two consecutive contract bumps while a `code_release` is failed; a rollback to each window candidate is accepted and one outside the window is refused; a contract version used only outside the window can be retired; a rollback without a declared downgrade projection fails before exposure.
  - Addressing: render models carry no URL strings for internal targets. Internal links are typed `RouteRef` (kind, locale, slug, ADR number) and media usages are `MediaRef` (asset ID, sha256, dimensions, variant widths). `packages/contracts` owns the path functions (AD-8 scheme, canonical trailing slash, release media path). `packages/public-ui` resolves refs only through an addressing context supplied by the app: `apps/site` gives public release paths, `apps/cms` gives Owner-only Preview routes (AD-13).
  - Public projection: the builder emits only fields on an explicit per-type public allowlist in `packages/contracts`. Owner-only fields (NDA flags, governance internals, saved-at/saved-from, Owner notes) and Anonymized employer names never enter render models, bundles, metadata or JSON-LD; client islands receive only the fields they render. A release-level test scans built output and bundles for Anonymized employer strings and private-field markers.
  - The site build validates the bundle against its own Zod schema and digest before building; a mismatch fails before promotion.
  - Shared code alone is not proof of FR-28 equality; AD-13's parity suite is.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| DB naming | snake_case, singular table names as in AD-4 (`content_item`, `published_revision`, ...). Content State and other derived facts are generated columns, never written. |
| TypeScript types | DB types derived from the schema and CI-checked against it (AD-3); API/CMS/site payload shapes come from Zod schemas in `packages/contracts`; no hand-copied duplicates. |
| Identifiers | References use stable item/asset IDs, never slugs or URLs; render models use `RouteRef`/`MediaRef` (AD-24). Operation IDs are idempotency keys. ID generation avoids PG18-only functions (AD-3). |
| Time | All instants are `timestamptz` from the DB clock, never the app clock; wire format RFC 3339 UTC with milliseconds; deadlines compared in SQL. |
| Error shape | RFC 9457 problem details with a stable machine-readable `code`. A closed snake_case `ProblemCode` enum in `packages/contracts` is the only source of codes; the API wraps every response, Better Auth included, as problem+json; 401 and 403 carry sub-codes that tell session expiry, insufficient context and step-up apart; the CMS maps non-problem upstream errors to one `upstream_unavailable` code. |
| HTTP status | 401 before resource lookup; 409 business-rule conflict (incl. `lease_superseded`, `fence_superseded`, `rollback_not_eligible`); 412 stale `If-Match` (`version_mismatch` or `working_copy_replaced`); 413/415/422 upload size/type/validation; 422 validation; 428 missing `If-Match`; 429 throttled, with the retry time (AD-14); 503 retryable lock timeout. |
| Concurrency | One opaque ETag composed of `edit_version` (editable content, DM-7) and `working_generation` (W lifecycle, E1); every mutating item request sends `If-Match` and the server verifies both (AD-5). Publication fencing uses `lease_epoch` per attempt and the lane-wide `promotion_fence` (AD-10, E3). |
| Publication status | One authoritative state machine: closed enum in `packages/contracts`; written only by AD-10's single transition function; the executor reports events and never decides a terminal status. |
| Validation | Two tiers in `packages/contracts` (AD-6, D6). Save: incomplete Drafts allowed, but shape, data types, safe values, size and complexity limits, allowed rich-text nodes and attributes and security invariants are enforced. Publish: required fields, cross-field consistency, references and dependencies, locale rules, NDA restrictions, lifecycle constraints and release invariants. |
| Content bodies | Per-type `schema_version`; localized locale maps; rich text as the AD-18 tree; upgrades in memory only. |
| Public URLs | Flat, locale-prefixed, one canonical trailing-slash form, non-localized slugs (AD-8). |
| Styling | `.module.scss` + CSS custom properties for tokens; `@use`/`@forward` only. |
| Client storage | Public pages: locale and theme preferences only. CMS: Owner auth cookie only; no tokens in `localStorage`. |
| Logging | Structured JSON, redacted (passwords, tokens, cookies, TOTP codes, recovery codes); no content in CI logs. |
| Security events | `security_event` with minimal metadata, 90-day configurable retention, lazy cleanup. |
| Config and secrets | Outside images and repository; per-environment stores; `.env.example` only. |
| Migrations | Hand-written SQL, expand/contract, separate step, explicit `STORED`, timeouts set. |
| Test types | Vitest unit; integration on real PostgreSQL 17 and 18 (concurrency, lifecycle, RI, migrations); Playwright E2E on Chromium, Firefox and WebKit incl. AU-9 re-auth; permanent suites: Preview parity (SP-6), failure drills incl. fencing adversarial tests (SP-8), Save-during-Publishing and the Working Copy lifecycle suite (AD-5, E1), locale routing (SP-7); automated accessibility checks in CI and in the lane's Verify step. |
| Deploy units | api/cms by image digest; site only via publication-lane operations. |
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
| better-auth | 1.7.18 | Pinned exactly; conditional on SP-A3, which re-runs on any version change. 1.7.18 defaults: `storeBackupCodes` 'encrypted', `accountLockout` 10 attempts / 900 s (configurable). 1.8 beta noted, not adopted |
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
    host["Public static host / CDN: immutable releases + marker"]
  end
  subgraph owner_side["Owner surface"]
    cms["CMS origin: apps/cms container (CMS + Preview)"]
    api["apps/api container (Fastify)"]
  end
  subgraph data["Private data"]
    pg[("PostgreSQL")]
    obj[("Private object storage: masters, variants, bundles")]
  end
  subgraph ci["CI (ephemeral runners)"]
    cibuild["Build job: no deploy credential"]
    cideploy["Deploy and purge jobs: host-deploy"]
    cimain["Main deploy workflow"]
  end
  backup[("Backup storage, separate account")]
  bjob["Backup job"]
  monitor["External monitor"]

  visitor -->|HTTPS GET static pages| host
  owner -->|HTTPS, session cookie| cms
  cms -->|forwards /api/*| api
  api -->|application role| pg
  api --> obj
  api -->|dispatch op ID via outbox| ci
  cibuild -->|OIDC exchange, bundle fetch, events| api
  cideploy -->|upload, promote, purge| host
  cimain -->|OIDC, release policy: enqueue code_release| api
  api -->|host-observe: marker O3, control plane O2| host
  bjob -->|read-only backup role: dump| pg
  bjob -->|read masters| obj
  bjob -->|dump and masters| backup
  bjob -->|backup policy: run manifest| api
  bjob -->|heartbeat| monitor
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
  participant EX as CI executor
  participant HOST as Public host
  Owner->>CMS: Publish (reviewed edit_version, NDA checklist)
  CMS->>API: POST publish with If-Match
  API->>DB: tx insert candidate revision, publication queued, captured edit_version and working_generation, pending slug, candidate refs, pending NDA, outbox
  API-->>CMS: Publish requested, not confirmed live yet
  API->>EX: dispatch operation ID
  Note over API,DB: Dequeue when lane free, freeze manifest, code ref, contract version, bundle digest
  EX->>API: OIDC token (immutable claims)
  API-->>EX: lease with lease_epoch, op-scoped token
  EX->>API: fetch bundle
  EX->>EX: build job: verify digest, checkout frozen code ref, build, Verify gates
  EX->>API: event promote_intent_requested (lease_epoch)
  API->>DB: tx lock lane, revalidate A1 preconditions, slug permanent, advance promotion_fence, record promoting
  EX->>API: deploy job: re-verify lease_epoch and promotion_fence
  EX->>HOST: deploy job: upload, fenced promote (H-FENCE-1), purge removed paths
  EX->>API: event promoted
  API->>HOST: host-observe: marker (cache-bypassing), control plane, removed paths 404
  API->>DB: Live tx: live pointer, live refs, clear W (new working_generation) if edit_version and working_generation unchanged, NDA effective, live_at
  API->>EX: outbox dispatch of purge job
  EX->>HOST: purge job: delete superseded release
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
  content_item ||--o{ content_reference : "source of"
  content_item ||--o{ content_reference : "target of"
  media_asset ||--o{ content_reference : "target of"
  publication ||--o{ content_reference : "owns candidate slot"
  content_item ||--o{ publication : "targeted by"
  publication ||--o{ nda_confirmation : "binds pending"
  published_revision ||--o{ nda_confirmation : "confirmed by"
  content_item |o--o{ slug_registry : "reserves"
  publication |o--o{ slug_registry : "pending reservation"
  publication ||--o{ outbox : "dispatches"
  publication_lane ||--o| publication : "fences promotion owner"
  framework_user ||--o{ framework_session : "has"
  framework_session ||--|| session_security_context : "context"
  framework_user ||--o{ security_event : "subject of"
```

### Source tree

```text
apps/
  site/                 # static-export public Next.js app; builds from one bundle
  cms/                  # dynamic Next.js CMS + Preview; forwards /api/*; editor; no DB credentials
  api/                  # Fastify; sole DB owner
    src/domain/         # lifecycle, NDA, references, render-model builder
    src/application/    # use cases, transactions, lock ordering
    src/adapters/       # http routes + policies, db (Kysely), storage, auth (Better Auth), publication
    src/cli/            # bootstrap and break-glass (trusted environment only)
    migrations/         # hand-written SQL
packages/
  public-ui/            # public components, compositions, rich-text renderer
    tokens/             # tokens.json (source of truth) + generated tokens.css, tokens.ts
  contracts/            # Zod schemas, render-model contract versions, rich-text schema, upgrade functions
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1..FR-3, FR-5..FR-11 public identity, profile, case studies, evidence, ADRs | `apps/site`, `packages/public-ui`, render-model builder | AD-1, AD-4, AD-7, AD-12, AD-17, AD-24 |
| FR-4 deep links | `slug_registry`, release redirects | AD-8 |
| FR-12..FR-18 localization | `apps/site` routes + head script, contracts, render-model builder | AD-6, AD-19, AD-24 |
| FR-16 localized metadata and Open Graph | `apps/site` build | AD-19, AD-12 |
| FR-19..FR-23 access, MFA, throttling, sessions, recovery | `apps/api` auth integration + gate, `apps/cms` | AD-14, AD-15 |
| FR-24..FR-26, FR-30, FR-34 authoring and lifecycle | `apps/api` domain + schema, `apps/cms` | AD-3, AD-4, AD-5, AD-6, AD-18 |
| FR-27 expiry during editing | `apps/cms` editor, `apps/api` | AD-5, AD-14 |
| FR-28 Preview | `apps/cms`, render-model builder | AD-13, AD-24 |
| FR-29 Publish | lane, executor, reconciler, public host | AD-10, AD-11, AD-12 |
| FR-31, FR-32 Unpublish, Delete | lifecycle transactions, lane | AD-4, AD-7, AD-8, AD-10 |
| FR-33 media | `apps/api` media module, object storage | AD-16, AD-21 |
| FR-35..FR-37 NDA | `apps/api` gates, `nda_confirmation` | AD-9 |
| FR-38, FR-39 themes, motion | `packages/public-ui`, head script | AD-17 |
| FR-40, FR-41 discoverability, structured data | `apps/site` static routes, render-model builder | AD-12, AD-17, AD-19, AD-24 |
| FR-42 restricted staging | environments, host protection | AD-12, AD-20 |
| FR-43 accessibility statement | `apps/site` | AD-17 |
| NFR-PERF-1..4, NFR-PE-1..2, NFR-COMPAT-1..2 | `apps/site`, `packages/public-ui`, CI | AD-2, AD-17, AD-20 |
| NFR-PUB-1 | lane + executor | AD-10, Validation Gates SP-1 |
| NFR-REL-1, NFR-REL-2 | static releases | AD-1, AD-12, AD-23 |
| NFR-REL-3, NFR-REL-4 | backup job, storage | AD-21 |
| NFR-OPS-1 | external monitor | AD-22 |
| NFR-A11Y-1..3 | `packages/public-ui`, `apps/cms`, CI, lane Verify step | AD-12, AD-17, AD-20 |
| NFR-SEC-1..5 | headers/CSP, renderer, secrets, CI, Launch security gate | AD-14, AD-17, AD-18, AD-20, AD-22 |
| NFR-CI-1..2 | CI, lane Verify step | AD-12, AD-20 |
| NFR-PRIV-1..4 | `apps/site`, fonts, storage | AD-17, AD-19, AD-22 |
| LR-1..LR-5 | Launch gate | AD-6, AD-9, AD-21, AD-22, Validation Gates |

## Validation Gates

No gate below has run yet. Gates are workstream-specific: work blocked by a gate waits for its exit criteria; independent work proceeds. Mandatory security and reliability checks are never waived. Spike code is disposable unless reviewed and tested like product code. A failed gate reopens the named decision explicitly; no unreviewed workarounds. Capacity pressure never waives a gate guarding a floor of the MVP capacity rule (Deferred).

| Gate | Proves | Gates | Milestone: blocks / can proceed | On failure |
| --- | --- | --- | --- | --- |
| SP-2 isolation (priority 1) | Upload, failed, superseded and per-deployment URLs are unreachable unauthenticated or deletable via API/CLI on each candidate host (H-ISO-1..3); per-output-type cache headers; removed media URLs, RSC payloads and OG images unreachable via host and CDN after purge | AD-12, AD-16, AD-23 | MVP. Blocks promotion/delivery implementation and staging host choice. Contracts, UI, tokens proceed | Compare S3 before committing a host; reopen AD-12 |
| SP-1 latency (priority 2) | Measures request→Live p50/p95 over ≥ 20 staging publications with step timings incl. CI scheduling and the Verify gates, against the approved ~1-minute target (provisional, never marked achieved before this gate); closes OQ-2, which stays unresolved until then (PRD-H6) | AD-10, AD-23 | MVP. Blocks final NFR-PUB-1 and executor choice | Failure threshold: p50 or p95 misses the approved target. Decision ladder in order: caching → PRD revision of NFR-PUB-1 via PRD-H6 → option C incremental delivery; reopen AD-10 (executor, delivery) |
| SP-8 failure drills (priority 3) | Executor killed at each step, DB down after promotion, repair operation, NFR-REL-1 drill all reach stated results. Adversarial fencing tests (E3): a lease expires while the deploy job runs; delayed `promoted`/`promote_error` callbacks arrive after a repair took over (rejected, recorded, observed); a superseded deploy job promotes late, after the repair promoted (final live release is the repair's, or the repair stays `needs_attention`); concurrent repair attempts (two Owner requests, duplicate dispatch, lease re-grant mid-run) yield one promotion owner; a roll-forward after repair dequeue makes the repair fail before exposure; a new repair supersedes a repair held in `needs_attention`, and the lane reopens; the purge job never deletes the served release. Rollback (E2): a rollback to each window candidate rebuilds and goes Live; an out-of-window or ineligible commit fails before exposure | AD-1, AD-10, AD-11, AD-12, AD-24 | MVP. Blocks reconciler completion; then a permanent suite | Reopen AD-11 / AD-12; a fencing failure also reopens AD-10 |
| SP-3 propagation | Promote→marker visibility, mixed-release observations, repair duration; propagation bound; purge→404 confirmation of removed media, RSC payloads and OG images at the environment's public hostname | AD-11, AD-12, AD-16 | MVP. Blocks reconciler evidence thresholds | Reopen AD-11 evidence rules |
| SP-4 version skew | Client navigation across a release switch under static export | AD-10, AD-12 | MVP. Blocks code_release finalization | Choose a mitigation; reopen AD-10 |
| SP-5 Open Graph images | OG images under static export incl. Ukrainian glyphs | AD-19 | Launch (FR-16) | Pre-generation fallback |
| SP-6 Preview parity | DOM + visual + functional parity harness runs in CI | AD-13, AD-24 | MVP permanent test | Reopen AD-13 / AD-24 |
| SP-7 locale routing L1 | No flash, Back, no-JS, crawler view | AD-19 | MVP permanent test | Choose L2 (host cookie redirect); reopen AD-19 |
| SP-9 CI security | OIDC exchange with claims checked by immutable IDs; no content in logs/artifacts/caches; scoped credentials; build and deploy jobs split with no deploy credential visible to install or build steps; actions pinned by SHA; `release` rejects commits not reachable from the protected branch; smoke tests run without Owner credentials | AD-10, AD-15, AD-22 | MVP. Blocks the publish workflow | Reopen AD-15 executor identity |
| SP-A1 proxy trust | CMS-origin forwarding preserves Cookie, Origin, Sec-Fetch-*, sets no cache; client IP not spoofable | AD-14 | MVP. Blocks auth integration through the CMS origin | Reopen AD-14 topology |
| SP-A2 hash cost | Argon2id memory and latency on the candidate API host | AD-14, AD-23 | MVP. Blocks hashing parameters and API host choice | Adjust parameters or host |
| SP-A3 Better Auth verification (22 checks plus triage additions) | Runs against the exact pinned version (1.7.18) and re-runs before any Better Auth version change merges. A3-1..3 MFA stamp/context only from trusted hooks, unforgeable, enforced on all endpoints; A3-4 raw DB token cannot authenticate; A3-5 cookieCache off; A3-6, A3-21 TOTP replay (R2) under concurrency; A3-7 restricted recovery; A3-8 idle/absolute expiry under polling; A3-9 invalidation after credential changes; A3-10 bootstrap enrolment-only; A3-11 CSRF negatives; A3-12 rate-limit bypass; A3-13 audit coverage; A3-14, A3-22 encrypted backup codes and concurrent consumption; A3-15 `__Host-` cookie; A3-16 step-up; A3-17 unused 2FA paths unreachable; A3-18 Argon2id hooks; A3-19 trustDevice override; A3-20 full endpoint-policy enumeration. Added: password without an enrolment token is denied enrolment, including on an unenrolled account; the 2FA-disable endpoint is blocked in every context; layered throttling (D9): per-IP limits on password and MFA endpoints hold behind the verified proxy chain, the framework second-factor lockout is short and bounded, no permanent or daily account lockout exists, the external alert fires at the provisional alert threshold, recovery throttling is separate; negative tests for distributed attacks, lockout abuse and recovery DoS pass; throttling thresholds are fixed from these results | AD-14, AD-15 | MVP. Blocks all auth-sensitive implementation | A3-1..A3-4 fail → reopen AU-1 (Better Auth); A3-21 fail → R1 or upstream fix; A3-22 fail → reopen backup-code storage; others reopen the corresponding rule |
| SP-F1 CSP | Hash/meta/external-script CSP options against real Next.js inline scripts and our head scripts | AD-17, AD-23 | MVP. Blocks security-header delivery. Components proceed | Present limitation and residual risk for approval; no automatic `unsafe-inline` |
| SP-F2 JS baseline | Initial compressed JS and main-thread cost on representative routes | AD-17 | MVP measurement; budget gates at Launch | Set budget from data |
| SP-F3 head scripts | Theme + locale scripts: ordering, no flash, CSP-compatible; font delivery shape (full-coverage file per weight or multi-call) and its byte cost | AD-17, AD-19 | MVP | Reopen AD-17 theme/locale delivery |
| SP-F4a schema/editor subset | Paragraph/text subset converts bidirectionally with the candidate editor | AD-18 | MVP, before relying on the long-term schema | Adjust the schema before content accumulates |
| SP-F4 editor PoC | Tiptap ↔ schema round-trip, paste, unsupported nodes, keyboard accessibility, Preview and revision compatibility | AD-18 | Launch | Select another editor; schema unchanged |
| SP-M1 upload path | Proxy size/time limits, streaming | AD-16 | Launch | Presigned `incoming/` fallback |
| SP-M2 processing | Memory/CPU per upload at 40 MP, WebP quality, AVIF affordability | AD-16 | Launch | Lower limits; adjust widths/quality |
| SP-M3 release size | Release size/file count with realistic media; host upload dedup; latency impact | AD-16, AD-10 | Launch | Move to public media bucket with separate exposure review |
| SP-H1 hosting bake-off | Pass/fail hard gates incl. bursty use (provider inactivity policies, credential and token expiry, dependency drift between bursts), per-locale 404 routing, cold starts, publication p50/p95, isolation and propagation evidence, pricing, terms, ops (runs with SP-2, SP-1, SP-3, SP-8, SP-A1, SP-F1). H-FENCE-1 pass/fail (E3): on each candidate host, the deployment adapter's fencing mechanism is identified and attacked with the SP-8 adversarial set (expired lease, delayed callback, late deployment, concurrent repair) against the real host; the host reports pending deployments or the adapter proves none can land. Rollback-by-rebuild of a window candidate on the real host without any retained historical deployment (E2) | AD-11, AD-12, AD-20, AD-23, AD-24 | Staging part: MVP, blocks hosting-specific integration. Production part: Launch gate | Next candidate; reopen AD-23 envelope |
| MV-5 restore rehearsal | Real backup restored into scratch PostgreSQL, integrity checked; the restored lane starts closed, all sessions are revoked, an unknown marker yields `needs_attention`, and the Owner reviews a diff of the restored Live set before the first republish; elapsed time recorded against NFR-REL-3's 24 h target | AD-21 | Before MVP completion | Fix backup/restore before MVP sign-off |
| Launch restore drill | Full DB + masters restore, integrity, variants regenerated, site rebuilt after Owner diff review and verified (NFR-REL-4); elapsed time within NFR-REL-3's 24 h target | AD-21, AD-16 | Before Launch | Launch blocked; reopen AD-21 |
| Launch security gate | Provider-account inventory complete (MFA, offline recovery codes, registrar lock); NFR-SEC-5 OWASP ASVS 5.0 L1 verified | AD-22 | Before Launch | Launch blocked until fixed |

## Deferred

| Item | Why it can wait | Revisit when |
| --- | --- | --- |
| Hosting providers (static host, API, DB, storage, backup, monitor) | Requirements-first (Neon PG 18 support verified 2026-11-06); shortlist A Cloudflare static + Cloud Run + Neon + R2, B Netlify + Render paid + Neon + R2, VPS full candidate | SP-H1 staging part (MVP); production part at Launch gate |
| S2 vs S3 delivery | Isolation unproven on real hosts | SP-2 exit |
| Final executor | GitHub Actions is a candidate | SP-1, SP-9, SP-8 |
| Rollback mechanism | Rebuild from the current live set is the mechanism and never needs a retained historical deployment (E2). A host pointer flip to a retained deployment is not used, because it would serve that release's old content | SP-2, SP-3 (revisit only if rebuild latency is unacceptable) |
| Rollback window size | Provisional: current Live code ref + the two previous Live code refs (E2) | After SP-8, SP-H1 and the first real deployment and recovery tests |
| Deployment-adapter fencing mechanism (H-FENCE-1) | Host-dependent: conditional promotion, verified serialized deploy path, or an equivalent; conditional until tested (E3) | SP-H1 with the SP-8 adversarial set |
| NFR-PUB-1 final value (OQ-2) | Approved target ~1 min (provisional), pending SP-1 measurement; OQ-2 unresolved; the PRD expected validation before Architecture finalization, a product reconciliation pending as PRD-H6 | SP-1. On a miss: caching → PRD revision via PRD-H6 → option C incremental delivery (AD-10) |
| Version-skew mitigation | Needs evidence | SP-4 |
| Caching the Next.js build cache in CI | May contain content | SP-1 / SP-9 prove it content-free |
| JS budget number | Measurement-first | SP-F2 |
| CSP delivery mechanism | Three options under investigation | SP-F1 |
| Tiptap lock-in | Candidate only | SP-F4 (Launch) |
| TOTP replay mechanism (R2 vs R1 vs upstream) | R2 is a verification candidate | SP-A3 A3-6, A3-21 |
| Password hashing parameters | Host-dependent | SP-A2 |
| Throttling thresholds (per-IP, lockout, alert, recovery) and session limits | Provisional defaults inside the approved layered model (AD-14, D9) | SP-A3 and Playwright/accessibility verification |
| WebAuthn / passkeys | Optional phishing-resistant upgrade | After MVP, Launch or later |
| Error tracking service | Default logs only | After the MVP |
| i18n library | Requirements small | String volume or ICU message needs grow |
| L2 host cookie redirect | L1 baseline | SP-7 fails or a meaningful benefit appears |
| Locale/theme preference storage (cookie vs localStorage) | Must be decided together | Implementation of FE-3 / PB-12 scripts |
| Repository visibility option (main repo public vs curated public repo) | Both open; history audit required | Before Launch (LR-2) |
| Node 24 / PostgreSQL 17 production fallback | Targets unchanged | Hosting constraints in SP-H1; recorded explicitly |
| TypeScript 7 | Tooling incompatible | typescript-eslint and Next.js support it |
| AVIF variants | Encoding cost on small CPUs | SP-M2 shows it is affordable |
| Public media bucket | Media in releases is baseline | SP-M3 shows release size or latency problems |
| Final media limits and variant widths/quality | Provisional | SP-M1, SP-M2 |
| Cache Components in `apps/cms` | Little benefit for one user | After MVP, and only together with the CMS CSP decision (nonce CSP is incompatible with Partial Prerendering) |
| ESLint vs Biome, formatting | Not architecture-critical | Implementation start |
| Testcontainers vs CI PostgreSQL service | Both meet real-DB testing | Testing-infrastructure decision |
| Turborepo | No proven need | Actual CI/build needs |
| Unpublish/Delete in MVP | Owner capacity decision (PRD §6.1) | Implementation Planning estimate |
| Backup retention beyond 30-day baseline | Cost vs recovery needs | SP-H1 pricing |
| MVP schedule (10–15 h/week, ~2-month target) | Not asserted before estimation; the 2-month target is not guaranteed. Governed by the MVP capacity rule below | Implementation Planning critical-path estimate; simplifications applied only if the estimate demands |

### MVP capacity rule (D2)

Implementation Planning estimates the true critical path; the ~2-month target is not guaranteed. An unrealistic target is reported as a schedule or capacity trade-off, never resolved by reducing mandatory security or reliability.

- **Never silently cut (floors):** mandatory MFA and server-side authorization (AD-14, AD-15); CSRF protection (AD-14); candidate and historical-release isolation (AD-12); publication lane, reconciler and recovery semantics (AD-10, AD-11); public availability independent of the API (NFR-REL-1, AD-1); backups with independent failure alerting (AD-21, AD-22); the MVP backend block on sensitive and Commercial publishing (AD-9).
- **Approved simplify-first examples,** allowed only while every floor guarantee holds: a conditional PostgreSQL 17 CI job, kept only while PG 17 stays an approved fallback (AD-3, AD-23); reduced but meaningful MVP Preview parity (candidate shape: DOM equality plus one Project visual snapshot, full suite at Launch; AD-13); Owner-triggered repair only (AD-11); a timeboxed DB restore rehearsal (MV-5); the PRD capacity rule for Unpublish and Delete (PRD §6.1).
- **Hosts without APIs or deployment records:** a hard deployment-isolation requirement is never weakened because a host lacks APIs. Without a trustworthy host deployment record, automatic repair stays conservative (Owner-initiated), and the host must still pass the security and recovery gates (AD-11, AD-23).

## Owner Decisions (Finalize)

D1–D9 were decided at Finalize from the triage (`reviews/triage.md`); E1–E3 were closed on 2026-11-07. All are recorded in the memlog.

| # | Decision outcome | ADs |
| --- | --- | --- |
| D1 | Approved with verification conditions retained: PB-9 evidence model, exposure and NDA audit records, per-asset media keys and orphan cleanup, design-token ownership, release snapshot frozen at dequeue, BK-INV, DM-7 amended (`edit_version` = Working Copy only); one state machine and transition function, executor reports events, contract support window, recursive `effectiveSensitivity()` | AD-1, AD-3..AD-5, AD-8..AD-17, AD-20..AD-24, Conventions |
| D2 | Approved: never-cut floors, simplify-first examples, no isolation weakening for hosts lacking APIs; 2-month target not guaranteed (MVP capacity rule) | Deferred, AD-3, AD-11, AD-12, AD-13, AD-21, AD-23 |
| D3 | Approved: finalize with OQ-2 unresolved (open), gated by SP-1, tracked as PRD-H6; ~1-minute target never claimed achieved | AD-10, SP-1, Deferred |
| D4 | Approved: conservative NDA gate kept; conflicts with FR-35's literal wording, awaiting formal reconciliation via PRD-H7 | AD-9 |
| D5 | Approved (amended): renderer-version awareness and disclosure; no cross-version parity claim; publication verification uses the exact frozen release identity | AD-13 |
| D6 | Approved: two validation tiers (Save safe-but-incomplete, Publish complete-and-consistent) | AD-6, Conventions |
| D7 | Approved conditionally: Delete is a guarded DB operation outside the queue only when it cannot affect the served site or an in-flight publication; never a shortcut around Unpublish | AD-4, AD-10 |
| D8 | Approved: backup code starts restricted recovery; expired session needs password + TOTP; Save retries only after a fully authenticated session | AD-5, AD-14 |
| D9 | Approved (amended): layered throttling without weaponizable account lockout; 50 failed MFA/day is an alert threshold only; thresholds provisional until SP-A3 | AD-14, SP-A3 |
| E1 | **Approved 2026-11-07:** editable-content versioning (`edit_version`, DM-7 unchanged) is separate from W lifecycle identity (`working_generation`), which changes whenever Live, Unpublish Live, Discard or Delete clears, materializes or replaces W. Publication-state-only transitions change neither token. Every mutating item request verifies both; a stale generation gets 412 `working_copy_replaced` and never silently overwrites W. Live clears W only if both captured tokens still match. Required tests cover Save during Publishing, successful Live, Unpublish, Discard and several tabs | AD-4, AD-5, AD-11, Conventions |
| E2 | **Approved 2026-11-07 (provisional; interpretation confirmed):** rollback window = current Live code version + the two previous successful Live code versions, counting code releases only, never content publications. A rollback rebuilds the older renderer against the current authorized Live content, never a historical content snapshot; no compatibility with every release ever published. Contract support covers the current release, unfinished code releases and the window. Eligibility (window, schema compatibility, content safety and NDA, release availability) is checked before promotion; rollback rebuilds and never keeps a historical deployment online. Schema-compatibility, NDA-safety, release-isolation and fencing requirements stay mandatory. Revisit after real deployment and recovery tests. Owner surface: UX-H7 (extended) | AD-10, AD-12, AD-15, AD-20, AD-24 |
| UX-H9 / UX-H7 | **Approved 2026-11-07:** UX-H9 approved as an MVP handoff (editor presentation of `working_copy_replaced`, distinct from `version_mismatch`). UX-H7 extended, rather than a new handoff, to cover queue status, `needs_attention` and manual repair, code rollback (initiation, eligibility, confirmation, progress, failures; "changes the renderer, not the Live content"), and uncertain outcomes with possible external exposure | AD-5, AD-10, AD-11, AD-15, AD-24 |
| E3 | **Approved 2026-11-07 (strengthened):** repair may precede queued work; promotion stays exclusive. Per-attempt `lease_epoch` plus lane-wide `promotion_fence`; stale callbacks and transitions rejected; lease and fence re-verified before the host switch. DB fencing cannot stop a running external deployment, so the adapter must meet H-FENCE-1; without evidence that no late promotion can land, a repair stays `needs_attention`. After the seam review (`reviews/review-e1-e3.md`): the superseded set is fixed and fenced at repair dequeue; promote-intent re-checks the frozen base; a new repair may supersede one held in `needs_attention`; H-FENCE-1 is a hard SP-H1 requirement. Adversarial tests in SP-8 and SP-H1; host mechanism conditional until tested | AD-10, AD-11, AD-12, SP-8, SP-H1 |

## Open Handoffs

Finalized PRD and UX documents are never silently rewritten; each handoff lands through the named `bmad-prd` or `bmad-ux` Update and is reconciled explicitly. Until then, the memlog records them. `tracked` rows were approved in earlier steps; `approved` rows were approved at Finalize or, where dated, on 2026-11-07. Earlier Project-related handoffs are resolved before their dependent stories; Launch-related handoffs stay tracked until Launch.

| Handoff | Status | Owner (lands it) | Content | Needed by | Dependent stories / workstreams | Blocks |
| --- | --- | --- | --- | --- | --- | --- |
| PRD-H1 | tracked | `bmad-prd` Update | Addition: optional Owner-authored Project period; Work index sort with first-publish fallback | Before dependent Project stories; latest Launch | Project period field; Work index ordering | Workstream: Project content model |
| PRD-H2 | tracked | `bmad-prd` Update | Clarification: Project Evidence Label Commercial or Personal; Commercial ⇒ NDA-sensitive, flag locked | Before dependent Project stories; latest Launch | Project governance fields; MVP NDA backend block | Workstream: Project governance and NDA |
| PRD-H3 | tracked | `bmad-prd` Update | Clarification: MVP slugs generated from English title at first Publish, frozen unless changed via Launch Slug field | MVP | First-Publish slug generation (AD-8) | Milestone: MVP |
| PRD-H4 | tracked | `bmad-prd` Update | Addition: Public ADR global number at first Publish, never changed, gaps allowed | Launch | Public ADR numbering and URLs | Workstream: Public ADRs (Launch) |
| PRD-H5 | tracked | `bmad-prd` Update | FR-37 clarification: one confirmation per covered revision, coverage own or inherited | Launch | NDA review and confirmation storage | Workstream: NDA review (Launch) |
| UX-H1 | tracked | `bmad-ux` Update | Publish Review NDA block "These live items become NDA-sensitive" with names and links; eight-item checklist unchanged | Launch | Publish Review NDA block | Workstream: NDA review (Launch) |
| UX-H2 | tracked | `bmad-ux` Update | Parent selector/correction editable only before first publication | Launch (before dependent stories) | Case Study and Public ADR parent selection | Workstream: Case Study and Public ADR authoring |
| UX-H3 | tracked | `bmad-ux` Update | Reconcile DESIGN.md ADR-row / evidence-bus visuals with EXPERIENCE.md authored-only evidence rows | Launch | Evidence board UI | Workstream: evidence board (Launch) |
| UX-H4 | tracked | `bmad-ux` Update | In-flight matrix cells (blocked-action reasons while Publishing…, incl. Discard), and the asynchronous "Unpublishing…" status with progress and error handling | Matrix cells: MVP. "Unpublishing…": MVP only if Unpublish ships in MVP; otherwise Launch | In-flight action blocking UI; Unpublish UI | Workstream: MVP publishing UI; Unpublish workstream at its milestone |
| UX-H5 | tracked | `bmad-ux` Update | Publishing… copy "Publish requested. Not confirmed live yet."; `needs_attention` presentation with safe recovery actions | MVP | Publishing status UI; `needs_attention` and repair UI | Milestone: MVP |
| Conditional PRD | tracked | `bmad-prd` Update | NFR-PUB-1 revision (rung 2 of the SP-1 decision ladder, carried through PRD-H6) | Only if SP-1 misses the target | Executor and delivery finalization | Workstream: publication pipeline finalization |
| UX-H6 | approved | `bmad-ux` Update | Auth surfaces: TOTP enrolment (bootstrap, enrolment token), backup codes shown only at generation or regeneration (no general viewing endpoint), step-up re-authentication, session handling (session list, sign out everywhere), restricted recovery ending in a fresh sign-in, in-place re-authentication dialog (D8); Preview renderer-version disclosure (D5) | MVP (enrolment and recovery are FR-23 MVP) | Auth, MFA, recovery, session and re-authentication stories; Preview bar | Workstream: MVP auth UI (milestone: MVP) |
| UX-H7 | approved (extended 2026-11-07) | `bmad-ux` Update | Extends UX-H5. Owner-facing behaviour with acceptance criteria for: (a) publication queue status and unresolved operations (queued, lane closed by `needs_attention`); (b) uncertain publication outcomes: a publication that became externally reachable but did not reach confirmed Live, with the possibility of external exposure stated plainly, and no misleading success or failure messages under uncertain evidence; (c) `needs_attention` and manual repair: what the repair will keep public (incl. items whose pending Unpublish it supersedes) with explicit confirmation, progress, and the "repair promoted, late deployment not yet excluded" (`late_promotion_not_excluded`) state (AD-11); (d) code rollback: initiation under step-up, only window candidates offered, eligibility result and refusal reasons (`rollback_not_eligible`), confirmation stating that rollback changes the renderer, not the current authorized Live content, progress and failures (AD-15, AD-24); (e) MVP backend block (409) for sensitive or Commercial content. Existing security and publishing constraints unchanged | MVP | Publishing status UI; Publish error handling; lane status; repair UI; code rollback UI | Milestone: MVP |
| UX-H8 | approved | `bmad-ux` Update | MVP Preview failure states and Save-time format-validation display (D6); Launch media upload progress and failure | Preview failure and format errors: MVP. Media: Launch | Preview; editor Save; media upload | Workstreams: MVP Preview and editor; Launch media |
| PRD-H6 | approved | `bmad-prd` Update | OQ-2 / NFR-PUB-1: the PRD expected validation before Architecture finalization; it stays unresolved pending SP-1, and the result (or the decision ladder's PRD revision) lands here (D3) | MVP, at SP-1 exit | Executor choice; publication pipeline finalization | Workstream: NFR-PUB-1 and executor finalization (not other MVP work) |
| PRD-H7 | approved | `bmad-prd` Update | Sensitive-to-Personal transition vs FR-35: a specific FR-35 amendment for the conservative NDA gate presented for Owner approval; conflict awaiting formal reconciliation (D4) | Launch, before NDA review stories | NDA review gate stories | Workstream: NDA review (Launch) |
| PRD-H8 | approved | `bmad-prd` Update | FR-12 no-JS locale behaviour: with JavaScript disabled, a stored Ukrainian preference falls back to English; documented as an approved limitation (PB-12) without claiming an unavailable capability | MVP | Locale routing (SP-7) | Workstream: locale routing |
| PRD-H9 | approved | `bmad-prd` Update | Record that auth uses Better Auth inside our API rather than a hosted identity provider, with the reasons, conditional on the SP-A3 gate | Before auth-sensitive implementation (MVP) | Auth integration stories | None directly; SP-A3 itself blocks auth-sensitive implementation |
| UX-H9 | approved (2026-11-07) | `bmad-ux` Update | Editor presentation of 412 `working_copy_replaced`, distinct from the ordinary 412 `version_mismatch` ("saved elsewhere"): preserve unsaved local content; explain that the underlying Working Copy was cleared or replaced (published, unpublished or discarded); never auto-retry Save with a new ETag; let the Owner inspect or copy local changes and explicitly choose how to proceed; never silently resurrect a discarded or replaced draft. A reload of item and tokens is allowed only when the editor has no unsaved edits | MVP | Editor Save and conflict handling | Workstream: MVP editor conflict UI (server behaviour fixed by AD-5) |
