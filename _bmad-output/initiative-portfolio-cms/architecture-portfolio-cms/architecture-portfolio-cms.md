---
name: 'Portfolio CMS'
type: architecture-spine
purpose: build-substrate
altitude: initiative
paradigm: 'Ports-and-adapters API core with a static publication pipeline (transactional publish + one serialized deploy-site workflow)'
scope: 'Portfolio CMS initiative: public static site, single-owner CMS, API, data, publishing, auth, media, hosting/ops'
status: final
created: '2026-11-06'
updated: '2026-12-30'
binds: [FR-1..FR-44, NFR-PERF-1..NFR-PERF-4, NFR-PE-1..NFR-PE-2, NFR-PUB-1, NFR-REL-1..NFR-REL-4, NFR-OPS-1, NFR-COMPAT-1..NFR-COMPAT-2, NFR-A11Y-1..NFR-A11Y-3, NFR-SEC-1..NFR-SEC-5, NFR-CI-1..NFR-CI-2, NFR-PRIV-1..NFR-PRIV-4, LR-1..LR-5]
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
  - simplification-proposal-2026-12-09.md
---

# Architecture Spine — Portfolio CMS

## Design Paradigm

**Ports-and-adapters API core + static publication pipeline: transactional publish, one serialized `deploy-site` workflow.**

| Layer | Lives in | Contract |
| --- | --- | --- |
| Domain core | `apps/api/src/domain` | Lifecycle facts and transitions, NDA evaluation, reference rules, render-model builder. Framework-free where practical. |
| Application | `apps/api/src/application` | Use cases, transaction boundaries, lock ordering. |
| Adapters (ports) | `apps/api/src/adapters` | Thin Fastify HTTP routes + route policies; Kysely/PostgreSQL; Google Cloud Storage and image processing (AD-16); Better Auth integration and admin CLI; `deploy-site` dispatch, run-status and deployed-version reads. |
| Shared contracts | `packages/contracts` | Zod schemas, render-model and export schema versions, rich-text schema, body upgrade functions. Browser-safe. |
| Public rendering | `packages/public-ui` | Components, page compositions, tokens, rich-text renderer. Renders render models only; no data fetching. |
| Static delivery | `apps/site` | Builds one whole-site static export from one export snapshot of the live set. |
| Owner surface | `apps/cms` | Next.js static-export CMS + Preview, served by `apps/api` on the API's origin; renders client-side against `/api/*`; holds no credentials. |
| Publication pipeline | PostgreSQL + `deploy-site` workflow + public host | Publish commits in one PostgreSQL transaction and raises the desired `content_version`; the API dispatches one serialized `deploy-site` workflow that builds the current export and deploys it. The deployed `version.json` is the observed fact; CMS status is derived from desired vs deployed version plus the dispatch and run outcome (AD-10, AD-11). |

## Finalization Status

- **Simplification 2 (Owner-approved 2026-12-09):** decision record `../simplification-proposal-2026-12-09.md`, including its Owner approval section. Rewritten: AD-10, AD-11, AD-14. Amended: AD-1, AD-4, AD-7, AD-8, AD-9, AD-12, AD-13, AD-15, AD-16, AD-17, AD-18, AD-20..AD-24, Conventions, Stack, Structural Seed, Validation Gates, Deferred, the capacity rule and Open Handoffs. Where older text in this document still conflicts, the rewritten ADs and this bullet win.
This spine is **final as a conditional architecture**. Every AD is Owner-approved (Finalize decisions D1–D9; E1–E3 and the Simplification, 2026-11-07); an AD marked `Approved-conditional` depends on the named validation gates. This document names a gate's result; the evidence is in the record it points to.

- **Validation gates (statuses checked against the records on 2026-12-31; evidence in `docs/staging-checklist.md` unless a row names another):** passed: SP-F4a, SP-A3, MV-5, the Launch restore drill, the NFR-REL-1 check (staging and production) and the emergency takedown drill. Both criteria of the Launch security gate are met. V1 selected the host with an accepted deviation: removal by a new deployment failed. V2 closed without passing. V3, SP-F4, SP-5 and SP-M1..M3 were removed as spikes and their questions settled in the owning stories. SP-F2, SP-F3 and SP-7 have local results, and host evidence as far as their rows in Validation Gates say. **On the real content (20.2, 2026-12-31):** performance, links and the automated accessibility checks passed. The keyboard and VoiceOver passes of 2026-12-28, on test content, are enough for Launch, and NVDA follows after it (Owner, 2026-12-31). The Owner signed off the Launch on 2026-12-31, and the site is open to search engines since then.
- **OQ-2 is closed (2026-12-09):** V2 measured the old three-job design at p50 136.4 s, p95 158.4 s; the PRD revised NFR-PUB-1 to a non-gating ~5-minute expectation (PRD-H6 landed).
- **FR-35 conflict closed (2026-12-23, story 16.1):** the Owner approved FR-35's wording, which states AD-9's conservative gate (PRD-H7).
- **Hosting:** static host Cloudflare Pages + Zero Trust Free selected (V1, 2026-11-26, with recorded deviations, AD-11/AD-12). Story 4.1 chose the API host, Cloud Run, and the PostgreSQL provider, Neon (2026-12-10, AD-23).
- **Simplification (Owner-approved 2026-11-07):** durable publication replaced the lane, leases, fencing, reconciler and rollback window; code rollback is conventional (AD-24); the ETag is (`db_epoch`, `edit_version`) (AD-5). Its `site-sync` catch-up design is itself replaced by Simplification 2.
- **Architecture is closed for Implementation Planning (2026-11-07).** Remaining items are tracked gates, handoffs and the PRD conflicts above, not open architecture decisions.
- A failed mandatory gate reopens the AD it names in Validation Gates explicitly; no unreviewed workaround replaces it.

## Invariants & Rules

### Dependency direction

```mermaid
flowchart LR
  site["apps/site (static export)"] --> pui["packages/public-ui"]
  site --> contracts["packages/contracts"]
  pui --> contracts
  cms["apps/cms (static-export CMS + Preview)"] --> pui
  cms --> contracts
  cms --> cmsonly["CMS-only modules: editor, auth client, CMS widgets"]
  api["apps/api (Fastify, sole DB owner)"] --> contracts
  cms -.->|same-origin HTTP; served by apps/api| api
  deploysite["CI deploy-site workflow"] -.->|HTTP, read-only export credential| api
  deploysite -.->|builds| site
  api -.->|dispatch, run status| deploysite
```

Solid arrows are the only permitted import edges. Dotted arrows are runtime HTTP or build relations, never imports.

### AD-1 — System shape and deployables

- **Status:** Approved (amended Simplification 2, 2026-12-09: CMS served by the API; NFR-REL-1 by a simple check). Static delivery on Cloudflare Pages (V1)
- **Binds:** all units; NFR-REL-1, NFR-PERF-3
- **Prevents:** two codebases depending on the schema; public rendering holding write credentials; backend logic drifting into frontend framework conventions; public pages silently depending on a live backend.
- **Rule:**
  - Deployables: `apps/site` (public Next.js static export) and `apps/api` (Fastify), which also serves `apps/cms` (Next.js static export: CMS + Preview, client-rendered) on its own origin. One API image; no separate CMS deployment or `/api` forwarding layer.
  - `apps/site` is delivered as a static export (AD-12 holds the delivery rules).
  - Packages: `packages/public-ui` (shared public components, compositions, tokens, rendering primitives), `packages/contracts` (shared schemas and contracts).
  - `apps/api` is the sole *application* owner of the database, authentication, authorization, content persistence, revisions and publication operations. `apps/cms` and `apps/site` hold no DB credentials.
  - Migrations, the backup job and the admin CLI (AD-14) use separate, named, least-privilege database roles listed in AD-22's inventory; none is an application runtime.
  - Public page requests never require a running API or database. NFR-REL-1 is checked, not assumed: the published site loads with the API stopped, at milestones M1, M3 and before Launch (`docs/staging-checklist.md`); static hosting alone is not claimed as verification.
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
  - kysely-codegen is the candidate generator (its last release predates Kysely 0.29). CI regenerates types on PostgreSQL 18, including `STORED` generated columns, and fails on any diff. If kysely-codegen fails that check, the fallback is hand-written Kysely table types verified by the same CI check against the live schema.
  - Migrations are hand-written, reviewed SQL, run as a separate controlled deploy step before app deploys, under a dedicated migration role separate from the API runtime role (AD-1).
  - Expand/contract only: every migration is compatible with the API, CMS and publication versions that may coexist; destructive steps wait for a later release.
  - Set `lock_timeout`/`statement_timeout` for migrations; operations that cannot run in a transaction (e.g. `CREATE INDEX CONCURRENTLY`) run as separate steps.
  - PostgreSQL compatibility: always write `GENERATED ALWAYS AS (...) STORED` explicitly; no `uuidv7()`, virtual generated columns or `OLD`/`NEW` in `RETURNING` unless the version gate is raised by an explicit decision.
  - Better Auth schema changes are reviewed as generated SQL and committed like any other migration.
  - Migration compatibility and failure behaviour are tested on real PostgreSQL 18 in CI.
  - Decision 2026-12-16 (Owner, CI simplification): PostgreSQL 18 is the only regularly verified version. Staging runs 18 (story 4.1), which met this AD's condition for removing the PostgreSQL 17 CI job. PostgreSQL 17 is no longer a verified fallback: using it again starts by restoring its CI job.

### AD-4 — Content storage and lifecycle

- **Status:** Approved (amended 2026-11-07, Simplification D; amended Simplification 2, 2026-12-09: two content types, no item parents; Delete valid only under the D7 guard below)
- **Binds:** `apps/api` domain + schema; FR-24, FR-25, FR-29..FR-32, FR-34
- **Prevents:** a mutable state column disagreeing with facts; published content changing after publication; editorial validation duplicated in SQL; a rejected Publish losing the Working Copy.
- **Rule:**
  - Entities: `content_item` supertype; subtype table `project`; the Profile Singleton (identity, Experience entries, Skills, optional Education, contacts) has no subtype table and is unique per type (partial unique index), and the Homepage is rendered from it; plus `published_revision`, `content_reference`, `slug_registry`, `project_adr_number` (AD-8, story 14.2), `media_asset`, `cv_document`, `site_state`, `nda_confirmation` and the auth tables. Media Asset is a library object without its own lifecycle. (Simplification 2 replaced the separate Case Study, Public ADR, Experience Entry and Homepage types.)
  - Placement: lifecycle-critical facts (identity, parent, uniqueness, references, lifecycle pointers) are relational and DB-enforced; editorial content lives in versioned JSONB bodies validated by Zod at the API write boundary.
  - Field categories are kept distinct: item identity/lifecycle; relational subtype relationships; working-copy governance; immutable revision snapshots (governance + derived facts); editorial body; working/live reference indexes.
  - The Working Copy (W) is a set of nullable columns on `content_item` (body, governance, saved-at, saved-from).
  - Owner-facing Content States: Draft, Published, Published with Pending Changes; Unpublished exists only where Unpublish ships (epic 12 MVP-cuttable; Launch Must). Content State is a `STORED` generated column computed only from the live pointer, W presence and ever-published (`first_published_at`); never written. It is distinct from public visibility status, which is derived and never stored (AD-11).
  - LC-1 live pointer or W always present. LC-2 live implies ever published. LC-3 state is generated, never written. LC-4 Published Revisions are immutable: `BEFORE UPDATE` trigger raises, API role has no `UPDATE` grant; `DELETE` only via permanent item Delete.
  - Governance (slug, Evidence Label / Case Study Class, own NDA flag) is snapshotted into each revision; derived at publish: `available_locales`, effective NDA sensitivity (a snapshot the NDA rule compares with the governance and never trusts alone, AD-9), `schema_version`, `revision_no`.
  - Transitions: Publish clears W in its own transaction (AD-10); a rejected Publish (412/422/409) changes nothing. Discard only from Published with Pending Changes, with `If-Match`: deletes W and its working references; the live revision stays byte-identical. Republish = Publish. Delete only for Draft or Unpublished items with no inbound references, and for an Unpublished one only once its removal is verified (AD-11; Owner decision D2, 2026-12-24). Singletons cannot be Unpublished or Deleted (409).
  - Unpublish is one transaction (AD-11). If W is absent it is materialized from the live body and governance (LC-1); a present W is kept.
  - Delete (D7, simplified) is a guarded database operation, refused (409) while live or working references or any other data-model dependency needs the item. Slug tombstones (AD-8) and audit records stay intact. Anything still publicly reachable is first withdrawn through Unpublish; Delete is never a shortcut around Unpublish. The database refuses, for every role, to delete a live item or the Profile (`content_item_delete_guard`, migration `0016`); that an unverified removal blocks Delete (409 `removal_unverified`, also when no removal is recorded) is an application rule. Media assets stay.
  - All Published Revisions are retained for the item's lifetime, without history UI or rollback feature.
  - Content-model specifics: optional Owner-authored Project period, Work index sorted by it with `first_published_at` as hidden fallback; Project Evidence Label is Commercial or Personal; a Project body may hold optional case-study sections (problem, constraints, role, architecture, evidence links with labels) and ADR sections (title, date, context, decision, alternatives, consequences), published with the Project; each ADR section receives a number within its Project at the Project's Publish (AD-8; held in the `project_adr_number` registry, never in the body) and has its own public page; Evidence board rows are authored only (Repository, CI, Accessibility, Performance, Process), never auto-generated.
  - No item-to-item parent relationships: case studies and ADRs are parts of a Project, so a published ADR or case study always has a live Project by construction.
  - MVP implements the Project spine only; the Profile Singleton arrives as an expand migration. A lifecycle transition not shipped in a milestone is rejected by the backend, with no misleading UI.
  - Seed note (story 13.1, Owner D2, 2026-12-19): migration `0010` creates the Profile Singleton already Published, with exactly the public identity the site hardcoded before (name, professional title, introduction, contacts), as one consistent first revision with slug `profile` (never registered in `slug_registry`) and `content_version` raised once; it never overwrites an existing Profile. Its Save, Discard and Publish run the same lifecycle core as Projects, and its governance is `{}` (anything else is NDA-sensitive) until Experience entries arrive (13.3). Story 13.3 (2026-12-20) extends the body additively (primary expertise, Experience entries with Employer Disclosure, grouped Skills, Education; body `schema_version` stays 1, so the seeded body stays valid) and governance to exactly one `{ ndaSensitive }` per Experience entry, keyed by the entry's stable UUID; no migration.

### AD-5 — Concurrency and HTTP semantics

- **Status:** Approved (amended 2026-11-07, Simplification D: ETag = (`db_epoch`, `edit_version`); supersedes E1's `working_generation` and the DM-7 amendment of D1)
- **Binds:** `apps/api` mutation endpoints, `apps/cms` editor; FR-25, FR-27, FR-29
- **Prevents:** silent last-write-wins; publishing unreviewed content; deadlocks from inconsistent lock order; a stale editor overwriting or resurrecting a Working Copy that a Publish, Discard or Unpublish changed; an editor token issued before a DB restore matching after it.
- **Rule:**
  - `edit_version` (bigint on `content_item`) increments in **every** transaction that changes the item: Save, Publish, Discard, Unpublish, republish, Delete.
  - `db_epoch` is `site_state.db_epoch`: random, regenerated on every DB restore (AD-21).
  - The ETag is one opaque value composed of (`db_epoch`, `edit_version`). Every mutating item request (Save, Publish, Discard, Unpublish, Delete) requires `If-Match`: missing → 428; stale → 412 with `reason` `saved_elsewhere | published | discarded | unpublished | restored` (`restored` = `db_epoch` mismatch) (body carries saved-at and saved-from for the conflict banner); business-rule conflict → 409; validation → 422. Every error is an RFC 9457 problem document with a stable machine-readable `code`.
  - Publish sends the reviewed ETag; the server publishes the persisted W at that `edit_version`, never request content (AD-10).
  - On 412 the CMS keeps local edits, never retries automatically with a new ETag, and re-saves only after the Owner explicitly chooses to (UX-H9). With no unsaved edits it may reload the item and its ETag; that is a read, not a write.
  - Transactions run at READ COMMITTED. Each operation computes its full lock set first and locks in ascending `content_item.id` order: target `FOR UPDATE`, ancestors and reference targets `FOR SHARE`; the `site_state` row is locked last, by its `content_version` increment. Short `lock_timeout`; timeout or deadlock maps to a retryable 503 with a stable code. One stated exception to the ascending order (story 14.3): a Profile Save or Publish locks the Profile first, whatever its id, then its featured Projects in ascending order (Publish `FOR SHARE`; Save only the foreign key's `FOR KEY SHARE`), then `site_state`. That is safe only while no transaction locks a Project and then the Profile, so Unpublish and Delete (12.1) lock the Project alone and read `content_reference` without locking its sources. Deadlock freedom is never claimed without verifying every participating transaction.
  - Uniqueness backstops: Singleton partial unique index; `UNIQUE (type, slug)` on `slug_registry`; `UNIQUE (item_id, revision_no)` on `published_revision`.
  - After the Owner signs in again (AD-14, FR-27), the pending Save is sent with its original `If-Match`; a stale token shows normal conflict handling without losing local edits.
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
  - Localized fields are locale maps inside the body; tier and required metadata live in contracts; one shared availability function computes `available_locales`, persisted on each revision and authoritative for sitemaps, alternate links and fallback. It is "no Tier-1 field is missing" (story 18.2): the function per type that names the missing fields is the only rule, and the CMS shows its answer (list, editors, Publish Review) without storing it. A missing translation never refuses a Save or a Publish; the warning is the CMS's alone.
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
  - The live graph is closed: Unpublish or Delete is refused (409) while live dependants or inbound references need the target. After Simplification 2, 2026-12-09 there are no item parents; the references are media usages and, since story 14.3, one item reference: the Profile's featured Projects (`featuredProjects` in its body, one to three Project ids in the Owner's order; no key means none). Save rebuilds the working slot and refuses an id that names no Project; Discard empties it; Publish refuses a Project that is not live, empties the working slot and rebuilds the live one, so a Project removed in a draft stays referenced until that draft is published. The rows are a set: only the body holds the order. An Unpublish is refused (409 `item_referenced`, naming the referring items) while a `live` row targets the item, a Delete while a row in either slot does (story 12.1).
  - Media usages have their own table, `media_reference` (story 15.1), with the same two slots, because `content_reference` targets items only. Its foreign key includes the asset's state `ready`, so an unfinished asset cannot be referenced and a referenced one can neither leave that state nor be deleted. Create and Save rebuild the working slot and refuse an unknown or unfinished asset (422, on the field); Discard empties it. Publish empties both slots and rebuilds the live one from the body it publishes (story 15.2), in the same transaction: the live slot is what the export lists and what the site build may download. Unpublish empties it, and moves the assets to the working slot when it makes the live content the Working Copy (story 12.1).
  - Required real-PostgreSQL concurrency tests for RI-3 and RI-4.

### AD-8 — Slugs, URLs and numbering

- **Status:** Approved (amended 2026-11-07, Simplification A: slug assigned in the Publish transaction; amended Simplification 2, 2026-12-09: frozen slugs, ADR numbers per Project)
- **Binds:** `slug_registry`, `apps/site` routing, redirects; FR-4, FR-11
- **Prevents:** a published URL resolving to a different item; URL breakage from parent renames; ambiguous ADR identity; colliding or missing URLs.
- **Rule:**
  - One non-localized stable slug per item, generated from the English title at first Publish (PRD-H3) and frozen. A Slug change field with per-item redirects is deferred until after Launch.
  - The slug is assigned in the first Publish transaction: it comes from the single `slugify` in `packages/contracts` with a deterministic collision suffix and is inserted directly into `slug_registry` (no pending rows); the revision snapshots it. Generated slugs are never written into W; later Publishes reuse the item's registry entry. ADR sections are numbered within their Project in the Publish transaction that first publishes them (1, 2, 3, ...); a number is never reused or changed within that Project, and gaps are allowed. It is stored in the append-only registry `project_adr_number` (item, ADR id, number; unique per item and ADR, and per item and number), not in the body: the API role may only select and insert, a trigger refuses every update, and Publish assigns `max + 1` in authored order under the item's row lock, so removing an ADR keeps its number reserved and no Save can carry one (story 14.2, Owner decision D4, 2026-12-21).
  - `slug_registry` rows are tombstones: `UNIQUE (type, slug)`, item association `ON DELETE SET NULL`. A previously published slug stays reserved forever and never resolves to another item.
  - Unpublished, deleted and never-existing public URLs return 404 (no 410). Old-slug redirects arrive with the deferred Slug change field.
  - Flat URL scheme: `/<locale>/`, `/<locale>/work/` (Work index), `/<locale>/work/<slug>/` (Project, with its case-study sections), `/<locale>/work/<slug>/adr/<n>/` (ADR page, linking back to its Project), `/<locale>/profile/` (Experience and Skills, Launch). One file has a fixed address without a Locale, `/cv.pdf` (story 20.3): one CV for both languages, whose shared links keep working when it is replaced; it is not in the sitemap. One canonical trailing-slash form. Locale-less paths declare `/en/` as canonical through `<link rel=canonical>` only, never through a host or HTTP redirect (AD-19 owns the early client-side redirect).
  - ADR numbers are per Project (PRD-H4's global numbering superseded by Simplification 2).
  - Uniqueness and redirect generation are validated against the selected host's routing rules (V1).

### AD-9 — NDA governance

- **Status:** Approved (D1, D4; amended 2026-11-07, Simplification D; amended Simplification 2, 2026-12-09: flat, revision-bound approval; amended 2026-12-23, story 16.1, Owner D1 to D4: FR-35's wording agrees with this gate (PRD-H7), one mark per item, unverifiable content kept apart from sensitive content)
- **Binds:** `apps/api` publish gate, export and build image route, `nda_confirmation`, Publish Review; FR-35..FR-37, LR-4
- **Prevents:** unconfirmed NDA-sensitive content becoming public; confirmations silently applied to revisions the Owner did not review; a checklist waving through content whose status nobody can know; units disagreeing on whether an item is sensitive.
- **Rule:**
  - Three things are kept apart. *Confidential source material* is never published, marked or not. *NDA-sensitive* is a classification that asks for a review. An *approved revision* is one immutable Published Revision with the whole checklist confirmed for it; only that may become public.
  - Marks: one per Project, owner-set and locked while Commercial (Commercial ⇒ NDA-sensitive, PRD-H2), covering its Case Study, ADRs and images; one per Experience entry, and any marked entry makes the whole Profile sensitive. Case Study and ADR sections and images have no mark of their own (Owner D2). An image is judged by each item that places it.
  - Profile flags (story 13.3, 2026-12-20): an Experience entry's flag lives in the Profile's governance as `experience.<entry id>.ndaSensitive`, never in the body, so no builder or render model can read it. The save tier refuses (422) duplicate entry ids, a flag without an entry and an entry without a flag. Separately, the Profile publish tier refuses (422) any public value, in either Locale, that contains an Anonymized entry's employer name (NFKC, case-insensitive substring, whitespace runs collapsed; rich text joined per block, link hrefs as written and percent-decoded), naming only the field; the build scan's markers and denylist stay as the backstop.
  - One rule, in `apps/api/src/domain/nda.ts`, used by Publish, the export, the build's image route and the item reads; no SQL, unit or client repeats it. Content is `clear`, `sensitive` or `unverifiable`. A stored revision is `clear`, `approved` (sensitive, its snapshot says so, and it has an approval of a known checklist version) or `unverifiable`.
  - *Unverifiable* means nothing can be known: stored governance without the exact shape Save writes (for a Project also a missing or unknown label, or Commercial without the mark), an unknown schema version, a snapshot that disagrees with the governance, or a sensitive published revision without a valid approval. The checklist never settles it. If the version being published, the last published or the live revision is unverifiable, Publish answers 409 `nda_publish_blocked` whatever was confirmed; the export fails (500) and the image route answers 404, approval row or not. The way out is a repair or a restore. One exception answers 500 instead, as before: a Working Copy of an unknown schema version, which this code cannot read at all; nothing changes either.
  - Gate (conservative, D4, FR-35): the checklist is needed if the version being published is sensitive, or if the item's last published revision was, live or not. Relabelling as Personal is therefore reviewed once more; the Publish after it is not. The API decides and returns the answer with the item (`nda.review`); no client computes it.
  - A pending confirmation is only the body of one Publish request: the checklist version and the confirmed items. Nothing stores it. It holds for the version its `If-Match` names, so a Save, Discard, Publish or restore ends it (412), and a newer checklist version refuses it (409). Without all eight items of the current version, once each, the answer is 409 and nothing changes; a malformed one is 422 before any connection.
  - The approval is one row of `nda_confirmation` (revision, checklist version, the database's time), written in the Publish transaction right after its revision, only when a review was needed. The API role can add a row and neither change, date nor delete one. It lasts as long as the revision: a later draft, a Discard, a Publish of another item, a rebuild, a failed deployment, a new checklist version or a restore holding both changes nothing. Any new revision needs its own.
  - The checklist's items and texts are versioned in `packages/contracts` and never edited once confirmed: a rewording is a new version.
  - Whether an approved revision is publicly visible is derived from the deployed version (AD-11), not stored; FR-37 and LR-4 count only revisions observed as deployed. No separate LR-4 listing exists: the export refuses sensitive content without an approval, so none can be live unnoticed.
  - Anonymized employer names, Owner-only governance, the marks, the approval and its time never reach public output (AD-24 projection; the release scan's markers).
  - Defence in depth: Publish, the export and the image route each check for themselves, so a fault in one does not make content public. Only media referenced by the live set and allowed with it enter public builds (AD-16).

### AD-10 — Transactional publication and site deployment

- **Status:** Approved (rewritten 2026-12-09, Simplification 2, D1; replaces the 2026-11-07 `site-sync` catch-up design). NFR-PUB-1 is a non-gating expectation (PRD, revised 2026-12-09); V2 measured the old three-job design at p50 136.4 s and p95 158.4 s and ran none of its ordering, failure or removal scenarios.
- **Binds:** `site_state`, `published_revision`, the `deploy-site` workflow, `apps/site` builds; FR-29, FR-31, NFR-PUB-1, NFR-REL-1
- **Prevents:** a committed Publish that never reaches the site without the Owner seeing it; partial public updates; a stale build or a re-run of an old workflow run replacing a newer release; build jobs holding deploy or DB credentials; drafts or non-public fields in a build; site code and export disagreeing on shape.
- **Rule:**
  - State: `site_state` singleton (`content_version` bigint = desired version, `db_epoch`, the last dispatch attempt with its time and outcome); `content_item.live_content_version`. No build log table, catch-up state, rebuild flag, lane, lease or fencing.
  - Publish is one PostgreSQL transaction: `If-Match` on (`db_epoch`, `edit_version`) (AD-5); publish-tier readiness (422, AD-6); the NDA rule (409, AD-9); write the immutable `published_revision` from W, and its NDA approval when a review was needed; move the live pointer and live references (AD-7); assign the slug and new ADR numbers (AD-8); clear W; increment `edit_version` and `content_version`; set `live_content_version`. The public site follows asynchronously.
  - After commit the API dispatches `deploy-site` (`workflow_dispatch`) and records the attempt and its outcome in `site_state`; a dispatch failure never fails the Publish and is shown in the CMS (AD-11). The Owner's **Rebuild site** action dispatches the same workflow. No lazy check, scheduled run or automatic retry; a failed run raises GitHub's failure notification.
  - Every production deployment path is `deploy-site`: the API's dispatch, Rebuild site, and the main pipeline after a successful API deploy (as a called workflow). All runs share one `concurrency` group per environment with `cancel-in-progress: false`, so runs never overlap, and each run's build job fetches the current export when it starts, so it builds current authoritative content.
  - The run's input names the environment; the API sends its own (`DEPLOY_ENVIRONMENT`). The site is built from the commit that environment's API runs, read from the export and refused unless it is on `main` (story 19.1): a dispatch always runs on `main`, so otherwise a Publish would ship merged site code that production has not approved. Only the workflow file comes from `main`, and it must keep working with the released commit. After an API rollback, runs are refused until the API moves forward.
  - *Build job* (export credential only; no deploy or DB credential): fetch the export (AD-24); Zod-validate it including the export schema version (a mismatch fails and the old site keeps serving); static export plus `version.json` (`content_version`, commit); AD-12 Verify gates; upload the artifact only after the public-safety scan, with 1-day retention. A valid export with no live Project still builds the Homepage (deferred finding F6).
  - *Deploy job* (host deploy credential only; a pinned `wrangler`, no project dependencies installed): read the currently deployed `version.json` and refuse if the artifact's `content_version` is lower or its commit is neither equal to nor a descendant of the deployed commit, so re-running an old workflow run cannot replace a newer release with stale artifacts; deploy atomically; verify that the served `version.json` matches the artifact; on production also refuse to deploy while the project's `pages.dev` address is public, and verify that the domain serves the release's own bytes, because a zone setting can rewrite pages; delete superseded deployments and purge as AD-12 requires.
  - Code changes to `apps/site`, `packages/public-ui`, `packages/contracts` or the render model reach the public site only through `deploy-site`; no other site deploy path.
  - NFR-PUB-1: the public site normally reflects a Publish within about 5 minutes and the CMS shows the status; non-gating. Run durations are noted, never measured in a campaign.
  - Required tests: each Publish rejection leaves W, the live pointer and both versions unchanged; a dispatch failure leaves the Publish committed and reported; the deploy job's version and ancestry refusal (a small tested script); a forced build failure keeps the old site serving.

### AD-11 — Public visibility, deployment status and removal

- **Status:** Approved (rewritten 2026-12-09, Simplification 2, D1, D4). The V1 R3 removal failure and V2's unrun removal scenarios stand. Removal after an Unpublish is eventual, an accepted limitation; the emergency takedown is the measure that closes content at once (Owner, 2026-12-28, story 19.3).
- **Binds:** API status derivation, CMS status display, `deploy-site`, emergency-takedown runbook; FR-29, FR-31, NFR-REL-1, NFR-OPS-1
- **Prevents:** reporting Live from a DB commit or a workflow conclusion; a failed dispatch looking like a deployment in progress; a failed deployment going unnoticed; a removal reported done before it is verified from outside.
- **Rule:**
  - Observed version: the `content_version` in the deployed site's `version.json`, read by the API with cache bypass, through Access with its own read-only service token (AD-22). Neither a DB commit nor a successful workflow conclusion is proof of visibility.
  - CMS status per item, derived and never stored:
    - **Live** when the observed version ≥ the item's `live_content_version`;
    - **Not yet deployed** when it is lower and no `deploy-site` run started after the Publish (the dispatch failed or was never made), with Rebuild site;
    - **Deploying** while the latest run started after the Publish is queued or running;
    - **Deployment failed** when that run failed, with a link to it and Rebuild site;
    - **Status unavailable** when neither the site nor GitHub can be read (never shown as failed).
  - The API reads run status with the same fine-grained GitHub token it dispatches with (Actions on this repository only); `deploy-site` has no write path into the API.
  - Unpublish (Launch, before real production publication) is one transaction: `If-Match` (AD-5); refused (409) while inbound references need the item (AD-7); state Unpublished; live pointer and live references cleared; W materialized if absent (AD-4); `edit_version` and `content_version` incremented. The same transaction writes the item's row in `item_removal`: the withdrawn revision and the raised `content_version`. It holds no paths, because an image can come back into use by another live item. Publish deletes the row. One `deploy-site` run is dispatched after the commit; it needs no addresses. It deploys the site without the item, waits 180 s, deletes the superseded deployments and purges, in that order, so nothing can refill a cache after the purge.
  - Removal check (story 12.1; Owner decisions D1, D4, D5, 2026-12-24; replaces the check inside the run). The API asks the public site from outside, and only for a removal whose covering deployment has succeeded, its deletion and purge included, and whose version the site serves. The addresses are the API's own: in both locales the Project page and the page of every registered ADR number, each with its data files and its link preview image (`og.png`, story 18.1), and every width of the withdrawn revision's images that no live item uses at that moment. They are asked anonymously on the configured public origin, each in its plain form and with a cache-busting query; redirects are not followed. *Verified* needs two passes in a row, 10 s apart, with 404 everywhere; limits: 5 s per request, 10 at once, 4 passes, 60 s. Any 2xx or redirect is *reachable* and ends the check; it is called an old cached copy only when the same address is known to be gone past the cache. A 5xx, no answer in time, an Access refusal or anything else is *inconclusive*, never a removal.
  - Who may say *verified*: this server-side check only. The request names an item; a result, an address or a status in it is ignored. `portfolio_api` may write a check's result, cause and attempt; the database sets its time and epoch, and refuses a result for a live item, for another attempt than the last one, for one from before the Unpublish or a restore, and after a verification (`item_removal_check_guard`, migration `0016`).
  - Operational limit, accepted by the Owner on 2026-12-24: the check runs inside a request of the CMS, whose Projects list or editors send it once when it is due, while they are open in the foreground; [Check again] repeats it on demand, without a deployment. There is no background worker, no schedule and no automatic e-mail for it. While the CMS is closed nothing is checked, and a removal that is waiting or has failed its check is seen only in the CMS. A failed deployment still sends GitHub's notification.
  - The CMS shows **Removal check passed (date)** (the stored status is still `verified`), **Removal requested** or **Removal failed — act now** with the emergency-takedown link, each of the last two with its reason and what the Owner has to do. A successful deployment or a newer served version is never evidence of removal. A passed check is evidence for the asked addresses from the asked place at that time: Cloudflare caches per location, so a copy can last elsewhere for up to about two weeks (19.3).
  - Removal limits stay explicit: on Cloudflare Pages, removal by a new deployment alone FAILED in V1 (R3); `*.pages.dev` has no purge; and the custom domain's purge FAILED to remove withdrawn pages and images (19.3, 2026-12-28). For an address that the serving version does not have, Pages looks into a cache of its own and serves the old file for up to a week per location; that cache is not in our zone. The zone can then keep an image for another week. The Owner accepted this as a known limitation (2026-12-28): removal after an Unpublish is eventual, and content that must go at once is closed with Access. Story 19.3's drill of that takedown must pass before real Commercial content is published. This is an Owner operational rule, not an enforced technical restriction: no code checks it and there is no environment switch (story 16.1, Owner D3, 2026-12-23). Access keeps `version.json` and every per-deployment and alias hostname restricted. If the takedown fails, real NDA-sensitive content stays unpublished until a safe mechanism is verified. Previously published media are covered by the same removal and takedown requirements.
  - Emergency takedown is a documented **manual** procedure using normal host capabilities: close the domain with Cloudflare Access; withdraw the content; replace the restriction by one on the withdrawn addresses only, or keep the domain closed if that does not hold; check from more than one location; and lift it after at least eight days, a final purge and a controlled check. `deploy-site` deletes the older deployments. No custom edge routing, automated DNS failover or cleanup infrastructure. Residual exposure beyond our infrastructure is stated, not hidden.

### AD-12 — Public delivery and deployment isolation

- **Status:** Approved (amended 2026-11-07, Simplification A, C, G; amended Simplification 2, 2026-12-09). Host: Cloudflare Pages + Zero Trust Free (V1, Owner Decisions 8 and 9, 2026-11-26, with recorded deviations)
- **Binds:** `apps/site`, `deploy-site`, public host; FR-3, FR-10, FR-19, FR-42, NFR-REL-1, NFR-SEC-1, NFR-CI-1, NFR-CI-2, NFR-A11Y-2
- **Prevents:** drafts, non-public fields or superseded deployments becoming reachable; removed content staying reachable through host or CDN caches; partial public updates; content builds bypassing deployment quality gates; dependence on CMS/API/DB at view time.
- **Rule:**
  - Public-only builds: each `deploy-site` run builds a whole-site static export from the export, which holds only the live set through the public allowlist (AD-24); drafts and Owner data never reach a build, artifact or upload. Promotion uses the host's atomic production deploy.
  - Verify runs in the build job on every build, before upload: build success and export schema, an internal-link check (MVP), the images (every address has its file and every file is on a page, AD-16), the host's limits on files, the SEO check (story 18.1: canonical, alternate and preview addresses, and the sitemap, `robots.txt` and `noindex` header in agreement), and the Anonymized-name and Owner-only-marker scan; evidence and external link validation are added at Launch (NFR-CI-2). The same tool's accessibility gate (axe, status and CSP on every page) needs a browser and is run locally (AD-20, Decision 2026-12-22).
  - `apps/site` config: `output: 'export'`; every dynamic route has `generateStaticParams` with `dynamicParams = false`; data read only at build; no ISR, Cache Components, Proxy or Server Actions; headers and redirects emitted as host configuration; sitemap and robots as `force-static` route handlers; localized not-found pages per locale (`/en/` and `/uk/`), with host routing rules that serve each locale's 404 (V1).
  - Host requirements (V1 pass/fail): atomic or non-partial production deploy; authenticated staging, including per-deployment URLs; historical and per-deployment URLs protected or removable; the active deployment's version identifiable; standard rollback; practical manual emergency access restriction or takedown; HSTS/CSP/noindex headers; per-locale 404. Cloudflare Pages failed immediate removal by deployment (R3) and was accepted by Owner Decision 8 (2026-11-26) with Access restriction and deployment deletion as mitigations (AD-11).
  - Historical deployment protection: Access protects every preview, per-deployment and alias URL at all times; the deploy job deletes superseded deployments, always those holding removed content, 180 s after its last check of the served site, because parts of the edge can still serve the old deployment after the switch and Cloudflare guarantees no upper bound (2026-12-24, `../deferred-work.md`); in production the custom domain is the only public origin.
  - Search engines (story 18.1, Owner decisions D1, D4, D5, 2026-12-24): two build settings are all that differs between environments. `SITE_ORIGIN`, required, is the site's own origin in every absolute address. `SITE_INDEXABLE` is `true` or absent, and absent means `noindex` on every response, an empty sitemap and a `robots.txt` that names none; crawling stays allowed, because a blocked crawler never sees `noindex`. The build refuses `true` for a `pages.dev`, loopback or non-HTTPS origin; the release refuses an indexable build for staging and a `pages.dev` origin for production, and takes the header from the build's own files. An indexable site still sends `noindex` on its `*.pages.dev` addresses. No workflow or script sets the switch: the Owner did at Launch sign-off (20.2, 2026-12-31). `deploy-site` fails when the served Homepage and the switch disagree, in either direction.
  - `noindex` is never access control. No claim of revoking content already public beyond our infrastructure; the goal is no access via our infrastructure and minimal residual exposure.
  - Cache policy: every output type (HTML, RSC payload, media variant, OG image, hashed JS/CSS, sitemap, robots, `version.json`) has an explicit shared-cache policy. Content-bearing types (HTML, RSC payload, media, OG image) are revalidated, carry a short shared-cache lifetime, or are purged; hashed JS/CSS are immutable. The policy is emitted in the Pages `_headers` file. Every build whose export removes or changes a public path has the deploy job purge (a whole-zone purge on the custom domain is acceptable, with a purge-only token); removal is checked per AD-11. The purge reaches the zone's cache, not the copies Pages keeps itself (19.3).
  - Only variants of media referenced by the live set and authorized with it (AD-9) are copied into each build.
  - The CV (story 20.3): the release holds `/cv.pdf` exactly when its export lists a CV, with the hash the export names, and then a `_headers` rule of its own: an attachment under a name made from the Owner's English name, revalidated on every request, and `noindex`, which stays when the site becomes indexable. Verify checks the file, a link to it and the rule together. Its text scan cannot read a PDF, and says so. A replaced file at the same address can still be served by caches for a while: an accepted limitation (Owner, 2026-12-29).

### AD-13 — Preview

- **Status:** Approved (amended Simplification 2, 2026-12-09: static CMS on the API origin; no commit notice; parity tested in story 8.8)
- **Binds:** `apps/cms`, render-model builder, `packages/public-ui`; FR-28
- **Prevents:** draft content or media leaking through public URLs, build artefacts, client payloads or caches; Preview and public rendering drifting; the Owner unknowingly previewing with site code that differs from the public site.
- **Rule:**
  - Preview is part of the static CMS served by `apps/api`. Its render model comes from an `owner`-policy API route with `Cache-Control: private, no-store`; every CMS and API response carries `X-Robots-Tag: noindex, nofollow`, but access control is the server-side `owner` policy, never noindex. The CMS origin never appears in a sitemap.
  - Preview renders the last saved W through the same render-model builder and `packages/public-ui` components as public delivery. Links leaving the previewed item go to live public pages.
  - `apps/cms` supplies AD-24's addressing context: the public origin for links and the Owner-only, no-store API media route.
  - Preview renders client-side with the `public-ui` built into the deployed CMS. FR-28 parity is defined and tested at one commit; no cross-commit parity claim and no commit-mismatch notice (Simplification 2).
  - Draft and unpublished media resolve only through `owner`-policy, no-store API routes. Draft content has no path into `apps/site`.
  - Launch: theme and locale toggles as Preview query parameters (story 17.1: `theme=light`, Dark otherwise; an editor opens Preview with the CMS's current theme, story 14.2, after which the two are independent).
  - FR-28 proof is a browser test (story 8.8), run locally and not in CI since 2026-12-22 (AD-20): normalized DOM equality with the static page (excluding the Preview bar) plus one visual snapshot per page type; theme and locale variants are added by the stories that add them. Static-export routing and client-rendering compatibility of `public-ui` are resolved in 8.1 and 8.8 without lowering the public site's rendering or visual quality.

### AD-14 — Authentication and sessions

- **Status:** Approved (rewritten 2026-12-09, Simplification 2, D2; AU-1 confirmed on better-auth 1.7.29 by SP-A3 3.1, 2026-12-07). Replaces the enrolment, recovery and owner contexts, web enrolment tokens, restricted recovery, step-up, idle timeout and the `security_event` table.
- **Binds:** `apps/api` auth integration, gate and admin CLI; `apps/cms` sign-in; FR-19..FR-23, FR-27
- **Prevents:** Owner access without a verified second factor; sessions outliving their limit; credential or factor changes over the web; an existing TOTP secret readable over HTTP; second-factor replay; email-based recovery; CSRF; online guessing.
- **Rule:**
  - Better Auth pinned exactly (version in `package.json`; 1.7.29 at SP-A3) with only the email/password and two-factor features; `disableSignUp`; no password-reset email; no prerelease. A version change merges only when the auth integration tests below pass. If an essential requirement cannot be met through supported features or extension points, AU-1 is reopened; never fall back automatically to custom auth.
  - Topology: the CMS is served by `apps/api` on the same origin as `/api/*` (AD-1); no credentialed cross-origin requests; no JS-readable auth tokens; the public site is entirely separate. Fastify's proxy trust is set to the actual host's proxy hop and verified on staging (4.1, 7.4), so throttling sees the real client IP.
  - Credential management is CLI-only (`apps/api/src/cli`, trusted environment, admin database role, AD-22): create the Owner, set the password, enrol TOTP (otpauth URI or QR in the terminal), generate or rotate backup codes, revoke all sessions, and the post-restore steps (AD-21). The CLI uses Better Auth's supported APIs wherever practical and stays small; it is not a second authentication framework. Break-glass is the same CLI.
  - HTTP surface: a gate in front of `/api/auth/*` allows only email/password sign-in, TOTP verification, backup-code verification, sign-out and get-session. Every other Better Auth endpoint, including `two-factor/enable`, `disable`, `get-totp-uri`, backup-code generation and viewing, OTP, `update-session`, password change and session management, answers 404. `trustDevice` is refused. Coverage is enumerated in a test.
  - MFA stamp: one application-owned record per session (`session_mfa`: `session_id` primary key, `method` `totp` or `backup_code`, `verified_at`; FK to the framework session `ON DELETE CASCADE`), written only by our trusted after-hook on a successful TOTP or backup-code verification. The `owner` policy (AD-15) requires it; missing or invalid fails closed.
  - Backup codes: a single-use second factor at sign-in, consumed atomically (concurrent use of one code succeeds at most once), stored with `storeBackupCodes: 'encrypted'` set explicitly. **The password plus one backup code grants an ordinary Owner session** (accepted change to the earlier restricted-recovery model, Owner approval 2026-12-09). Replacing a lost factor is a CLI action.
  - TOTP: 30 s, 6 digits, ±1 step. Replay protection is ours (the framework has none): a unique claim keyed by (user, factor, keyed digest of the code), held for the whole acceptance window; two concurrent requests with one valid code never both succeed. (Reworded 2026-12-11, story 7.1, Owner Decision 1: an atomic HMAC claim with a 150 s TTL, removable once a stable Better Auth release ships verified native single-use; a coincidentally repeated code may be refused.)
  - Sessions: server-side DB sessions; signed HttpOnly, Secure, host-only cookie with `SameSite=Lax`; `cookieCache` off; **fixed 12 h lifetime with no refresh and no idle timeout** (Option A); immediate revocation on sign-out; a completed sign-in ends the session its browser had, and deletes expired ones (story 19.2); the CLI revokes all sessions after any credential or factor change. The raw stored token does not authenticate without the signing secret (A3-4).
  - CSRF: Better Auth origin checks with `trustedOrigins` = the CMS/API origin stay on as a second layer. One application guard covers every state-changing auth and application endpoint (any method but GET and HEAD on the auth routes and on every `owner` route): it requires that exact Origin, rejects `Sec-Fetch-Site: cross-site`, and requires a fixed custom header (`CSRF_HEADER` in `packages/contracts`), even on bodyless requests; JSON bodies are required wherever a body is read. The guard is a refusal filter only (403): it never authenticates or authorizes, and never replaces or skips the owner check or the framework's checks. No state change on GET. (Reworded 2026-12-11, story 7.4, Owner Decision 1.)
  - Throttling: Better Auth's rate limiter enabled in every deployed environment with database storage (per IP; IPv6 grouped by /64), plus the framework's bounded second-factor lockout, never permanent. Throttled responses state the retry time. Thresholds start at the framework defaults and change only on evidence. The framework prunes expired `rateLimit` rows lazily, when a key's window resets; no job or worker (story 7.4, Owner Decision 4).
  - Logging: sign-in success and failure, backup-code use and CLI actions are structured log events with minimal metadata and no secrets (AD-22). Alert emails are deferred.
  - Password hashing: Better Auth's supported default mechanism; no custom hashing.
  - Auth accessibility floor: no CAPTCHA; paste and password managers work (`autocomplete` `username`, `current-password`, `one-time-code`); one OTP input; generic failure messages within each step; an expired code or lapsed challenge says so.
  - FR-27: on a 401 the editor keeps its unsaved content in the open tab and asks the Owner to sign in again in a new tab, then Save; the Save keeps its original `If-Match` (AD-5).
  - Required auth integration tests (the SP-A3 invariants carried forward, written once in 7.1 and 7.4; deterministic, no repetitive campaigns): no `owner` route without the MFA stamp; the stamp is written only by the trusted hook and cannot be forged through any endpoint (A3-1..A3-3); the raw stored token does not authenticate (A3-4); the endpoint enumeration, including that `get-totp-uri`, `enable`, `disable` and backup-code generation are unreachable over HTTP and that the existing TOTP secret is never returned (A3-20; the 3.1 recovery finding counts as resolved only once this passes); concurrent TOTP replay and concurrent backup-code consumption with exactly one success (A3-21, A3-22); `trustDevice` refused; expiry at 12 h and revocation at sign-out; CSRF negatives; one per-IP limit and one lockout test with rate limiting enabled. The relevant 3.1 findings handed to 7.11 (`epic-auth-validation/evidence/sp-a3-go-no-go.md`) are triaged in 7.1 and 7.4; those about enrolment and recovery contexts no longer apply.

### AD-15 — Authorization and service identity

- **Status:** Approved (amended 2026-11-07, Simplification A, C; amended Simplification 2, 2026-12-09: MFA stamp, build job only)
- **Binds:** every Fastify route; `deploy-site` ↔ API; FR-19
- **Prevents:** unprotected endpoints; resource-existence leaks; CI credentials reaching drafts, Owner data, auth data or secrets; Owner credentials in CI.
- **Rule:**
  - Every endpoint declares exactly one policy: `public`, `owner` (a session carrying the MFA stamp, AD-14) or `export`. A missing policy fails closed. An Owner session is refused on the export route and the export credential on every `owner` route.
  - Authentication is checked before any resource lookup (401 first).
  - Frontend navigation guards are UX conveniences, never the security boundary.
  - `export` is read-only and serves only the live public projection (AD-24), the desired `content_version`, the export schema version and the deployed commit. It cannot read drafts, Owner data, auth data or secrets. Its credential is stored hashed in the API, held as a CI environment secret, masked in logs and given to the `deploy-site` build job only; build jobs get no deploy or DB credential.
  - No CI workflow writes to the API.
  - Post-deploy smoke tests are unauthenticated only (public pages, health, sign-in page renders, 401/404 on protected routes); no Owner credential or TOTP seed exists in any CI environment.
  - Public API endpoints expose no security-sensitive diagnostics (health returns status only).

### AD-16 — Media

- **Status:** Approved (amended Simplification 2, 2026-12-09: no ordinary deletion in v1; limits checked in stories 15.1 and 15.2, no SP-M spikes; amended 2026-12-22, story 15.1, Owner D1, D2: Google Cloud Storage through its native API, master at most 2560 px; amended 2026-12-23, story 15.2, Owner D1, D5: the site build downloads its images through the API; amended 2026-12-29, story 20.3: deletion of unused images, the CV in PostgreSQL; gate: Launch restore drill, passed 2026-12-28)
- **Binds:** `apps/api` media module, object storage, site builds; FR-33, FR-44, NFR-SEC-2
- **Prevents:** malicious or metadata-leaking uploads; draft media becoming public; deleting objects another asset needs; a restored DB referencing unrecoverable masters.
- **Rule:**
  - One private Google Cloud Storage bucket per environment (`europe-west3`), used through its native JSON API with `fetch`: no S3 API, no storage SDK, no stored key. The bucket enforces public access prevention and uniform access. The API reaches it as the service account it runs as, whose role on that bucket holds `storage.objects.create`, `get` and `delete` and nothing else (so an overwrite and the clean-up need the exact keys, never a listing). No signed or public URL is made: bytes leave through two API routes only, the Owner's `GET /api/media/:id/:width` (`private, no-store`) and the site build's `GET /api/export/media/:id/:width` (below).
  - Upload: `POST /api/media`, the raw file as the body, on the API's own origin with a hard size limit counted while it is read. Each API instance has one upload slot, taken after the CSRF and Owner checks and before the body is read, and held until the work has really ended; a second upload gets 429 with a retry time at once. The slot protects one instance's memory (a worst-case file peaks at about 500 MB of the 1 GiB), not the data. File-signature and decoder validation; input pixel limit before decode; auto-orient, then strip metadata; re-encode; raw upload discarded, never written anywhere; final dimensions recorded after orientation. sharp (libvips) runs with one thread, no cache and only its JPEG, PNG and WebP loaders, off the event loop, for at most 30 s. The master's longest side is at most 2560 px.
  - Inputs JPEG, PNG, WebP only; no SVG, GIF, HEIC or AVIF input, and no animated file (APNG is recognized by its own header check). Limits: 10 MiB per upload, 40 MP. Errors are problem documents (413/415/422) that state the supported formats and limits.
  - `media_asset.content_hash` is UNIQUE over the normalized master; an identical normalized result returns the existing asset row.
  - Object keys include the asset ID: `masters/<asset_id>-<sha256>.webp`, `variants/<asset_id>-<sha256>/<w>.webp`. No object is shared by two asset rows; physical deletion touches only the deleted asset's keys.
  - Responsive WebP variants generated at upload at 320, 640, 960, 1280 and 1920 px, plus the master's own width when it is below 1920; no upscaling, no duplicate variants. AVIF is not generated.
  - Upload lifecycle: row `processing` → objects written → `ready`. Content and references may target only `ready` assets (AD-7). PostgreSQL decides what exists; an object without a `ready` row means nothing. Repeating an upload is the recovery: it takes over the `processing` row and rewrites every object.
  - Clean-up: there is no sweep job. Each upload first removes at most one `processing` row whose last claim is 24 h old: it locks the row, deletes its objects, deletes the row.
  - Several API instances may do all of this at once. Row locks, the unique hash and the database clock decide; no instance trusts its own memory or clock. An upload writes and finishes only within 5 minutes of its own claim, asked of the database before every write. A row old enough for a clean-up to have begun on it gets a new id, and so new keys, when it is claimed again, so a clean-up that stalled and lost its lock cannot delete the replacement's objects. A write that was already under way when its instance stalled can at most leave a private object under a dead id.
  - Deletion (story 20.3; it replaces Simplification 2's "no ordinary deletion"): only by the Owner, one unused asset at a time, after a confirmation (`DELETE /api/media/:id`; 409 `media_in_use`). In one transaction the row leaves `ready`, which the foreign key of `media_reference` refuses for every role while a Working Copy or a live revision places the asset; then the last public version of every unpublished Project is checked, because the removal check (AD-11) needs its image addresses and no reference holds them. After the commit the row is an abandoned upload: the clean-up above removes its objects at once or, if that fails, with a later upload. Create, Save and Publish lock the assets they place before they write the references, so of a Save and a deletion of the same image exactly one wins (422 on the field, or 409). `GET /api/media` says `inUse` for each asset; the editor adds what its own unsaved text places. Another tab's unsaved text is not known: that tab's Save is refused on the field and keeps everything entered. There is no bulk or scheduled deletion.
  - The CV is not in the bucket (Owner, 2026-12-29, story 20.3): `cv_document` in PostgreSQL holds the PDF byte for byte under its SHA-256, and the database checks the hash, the `%PDF-` start and the 5 MB limit. The Profile's body names it by hash (`cv`), and `cv_reference` mirrors that with a working and a live slot, written as `media_reference` is (AD-7). Save, Discard and Publish of the Profile also delete files that nothing references and that are a day old. `POST /api/profile/cv` and the two reads are Owner-only, and no answer of the API may be framed; the site build gets `GET /api/export/cv/:sha256` under the `export` policy, for the live Profile's file only and by the NDA rule that images follow. No server, build or release step parses the PDF. The CMS alone does, in the Owner's browser, to show the first page as a still picture (Owner, 2026-12-30): `pdfjs-dist`, loaded with the first CV that has to be shown, its worker served by the API as the CMS's own file, without the PDF's scripts, forms or annotations, without WebAssembly and within the unchanged CSP. `check:bundle` denies it to the public site, and `audit:deps` covers it.
  - Masters and variants are included in the encrypted backup (AD-21). Media published earlier stay covered by the removal and takedown rules (AD-11).
  - Usage-specific alt text, decorative flag and Illustrative label live at the usage site in the body.
  - Builds include only variants of assets referenced by the export's live set and authorized with it (AD-9), deduplicated within the build (e.g. `/media/<sha256>/<w>.webp`), addressed through `MediaRef` (AD-24). Public URLs carry no raw metadata or original filenames. Build media follow AD-12's cache and purge policy for content-bearing outputs.
  - Delivery to the site (story 15.2): the export lists in `media` the assets its pages show (AD-24). `deploy-site` downloads every variant of exactly those from `GET /api/export/media/:id/:width`, under the `export` policy with the export's own credential (AD-15), so GitHub has no access to the bucket. The route decides again at each request: it answers only for a `ready` asset, one of its widths, and a live reference from an item whose current live revision may be public by the NDA rule (clear, or sensitive with its approval, AD-9); anything else is a 404 without bytes. The files are served from the static host, so a deployed page needs neither the API nor the bucket.
  - Every media failure is closed and stops the build before upload: an image that was withdrawn (404), a refusal, or a missing or damaged file after three tries. An image is never skipped. The release must hold exactly the files the export lists, and every one of them must be on a page: nothing missing, nothing extra, never a master.
  - Accepted limitation (Owner D5): content withdrawn while a build runs may be deployed by that build and stays public until the next successful deployment, the same window as for text.
  - Milestone: Launch.

### AD-17 — Frontend conventions

- **Status:** Approved-conditional (gates: V1 (CSP, absorbs SP-F1), SP-F2, SP-F3, font verdict; the font verdict was accepted 2026-11-10, option B's CSP is on the real host since story 9.15; the others as in Validation Gates)
- **Binds:** `apps/site`, `apps/cms`, `packages/public-ui`; FR-38, FR-39, FR-41, NFR-PERF-1..4, NFR-PE-1..2, NFR-PRIV-1..2, NFR-SEC-1, NFR-SEC-2, NFR-A11Y-1, NFR-COMPAT-1
- **Prevents:** duplicated or drifting design tokens; wrong-theme or wrong-language first paint; third-party font requests; an unsafe CSP fallback; arbitrary JS budgets; script injection through metadata or JSON-LD; untested browser engines.
- **Rule:**
  - Server Components by default; minimal, explicit client islands; native browser controls on public pages where sufficient; React Aria Components is a candidate for complex CMS widgets only.
  - Styling: `.module.scss` component styles; no Tailwind, no runtime CSS-in-JS. CSS custom properties carry semantic tokens, themes, runtime and inherited values and component token overrides; SCSS variables/mixins carry only compile-time constants, breakpoints and media-query helpers, reusable patterns and calculations. No token duplicated between the two. Sass module system (`@use`/`@forward`) only, never `@import`; no excessive nesting or global leakage.
  - Tokens: `packages/public-ui/tokens/tokens.json` (committed, reviewed) is the implementation source of truth, with `reconciledWith` = hash of the DESIGN.md token sections and an explicit `divergences` list with reasons. `tokens.css` (themes via `data-theme` role mapping) and `tokens.ts` are generated and committed; CI regenerates and fails on mismatch. DESIGN.md drift is a non-blocking PR warning and blocks only at the pre-Launch gate unless listed as a reviewed divergence. A `divergences` entry that changes visuals cites a UX handoff or a DESIGN.md update before the pre-Launch gate.
  - Theme: a small pre-paint script applies the stored manual preference, else system; without JS, CSS follows `prefers-color-scheme`; switching only via custom properties. Public site and CMS: Dark-only at MVP, Dark and Light with a switch at Launch (story 17.1; the Owner replaced "CMS: Dark-only at both milestones" on 2026-12-21). One theme module, `@portfolio/public-ui/theme`, holds the script, the `localStorage` key and the store for both apps; they are two origins, so each remembers its own choice.
  - Fonts self-hosted via `next/font/local` (Fira Sans Extra Condensed 800, Fira Sans 400/600, Martian Mono variable; Latin, Cyrillic, Cyrillic Extended). `next/font/local` has no `subsets` option and sets `preload` per call, so delivery is either one full-coverage WOFF2 per weight or several calls sharing one family; the font verdict (epic 6, 6.11) proves the chosen shape and measures the byte cost. Licences and Ukrainian glyph coverage are verified on the self-hosted files before committing them; only critical above-the-fold faces are preloaded.
  - CSP: aim for a restrictive CSP on the static site; V1 (absorbing SP-F1) compares per-page hash CSP in headers, early meta CSP with ordering verification, and externalizing our bootstrap scripts. Header-only directives stay in HTTP headers. `unsafe-inline` is never an automatic fallback; a limitation is presented for approval. The static CMS gets its CSP from Fastify response headers (story 8.1).
  - JS budget: measurement-first. SP-F2 measures initial compressed JS and main-thread cost on Homepage, Work index, Project and Case Study; the budget is set afterwards (candidate: framework baseline + 25 KB compressed). Lighthouse version and mobile lab profile pinned, repeated runs, both locales and themes at Launch. Accessibility and interaction quality are never traded for a KB number.
  - Client-side storage on public pages is limited to the locale and theme preferences.
  - JSON-LD and metadata values from content are serialized only through one audited helper that escapes `</script>` sequences and control characters.
  - NFR-COMPAT-1: a committed browserslist target defines the supported browsers; Playwright covers the Chromium engine, and Firefox and WebKit with the `@cross-engine` tests, in local runs during Build and Review and before Launch, never in CI (AD-20).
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
      - **Enforced** by the release's Verify step since story 19.2 (NFR-CI-2), in CI and in every deployment.
    - **Lab profile:** the Lighthouse mobile profile used is recorded as the *proposed* NFR-PERF-1 lab profile (PRD OQ-3). OQ-3 was closed with it on 2026-12-28 (story 19.2); no real-device equivalence is claimed.
    - **Images and LCP (story 19.2):** every image is lazy but one: the first image of a Project's Summary or an ADR's Context can be the largest thing in the first screen, so it loads at once and at high priority. Lazy, it missed the 2.5 s on production by 60 ms.
  - **Limits on these results:**
    - The spike was LOCAL lab only: host-delivered compression, HTTP version and CSP were not run in it. Later evidence: the site serves option B's CSP (story 9.15), and NFR-PERF-1 was measured on production with test content, in both Themes and Locales (story 19.2, 2026-12-28 and 29). There is no Field data (NFR-PERF-2).
    - Simulated 4× CPU throttling on fast hardware (`benchmarkIndex` ≈ 4,000) understates a mid-range phone. FCP, LCP, Speed Index, TTI and TBT are simulated.
    - **Attribution:** the analyzer build's chunk names differ from the export's. `LocaleChoice` is matched by content and the rest by size; no chunk is mixed. The residual is ≤ 1,568 B raw.
    - **Not covered by the spike:** Work index, Case Study, Public ADR and Light theme, which did not exist yet. Story 19.2 measured them on production with test content, story 20.2 on the real content (2026-12-31: all within NFR-PERF-1).
    - **Findings, not fixed:**
      - the `/favicon.ico` 404 console error, assigned to Story 6.9;
      - intermittent font-swap CLS below 0.1, with no change.

### AD-18 — Rich-text contract

- **Status:** Approved (SP-F4a accepted 2026-11-12 with schema rules R1–R6; amended Simplification 2, 2026-12-09: SP-F4 removed; amended story 8.3, 2026-12-15, Owner decisions D17 and D19: the full node set below is live for Project rich text, and Tiptap is the CMS editor for every rich-text field, replacing the Markdown subset; amended story 14.1, 2026-12-21, Owner decision D1: inline images move to story 15.1 as one shared capability; amended story 15.2, 2026-12-23: images are in the live set)
- **Binds:** `packages/contracts`, `packages/public-ui` renderer, `apps/cms` editor; FR-24, NFR-SEC-2
- **Prevents:** stored HTML; editor lock-in in persisted content; XSS through links or attributes; silent data loss on conversion.
- **Rule:**
  - Rich text is stored as a constrained typed JSON tree defined by a Zod schema in `packages/contracts`: explicit node types (paragraphs, subheadings, lists, links, emphasis, inline code), allowed attributes, nesting limits, URL validation and reference validation, enforced server-side. No HTML is stored.
  - The renderer in `packages/public-ui` stays safe against malicious values, links and attributes (no raw HTML injection; link schemes rechecked at render). The schema is not described as eliminating XSS on its own.
  - The stored schema is independent of any editor. The CMS edits rich text with Tiptap (story 8.3 D19), configured so its JSON is exactly the stored canonical form: the converter is an identity behind `richTextSchema`, and the editor's schema is proved equal to the contract's in `apps/cms/lib/rich-text-extensions.test.ts`. Pasted HTML is reduced to the schema (scripts, styles, media and handlers dropped first), raw HTML is never stored, Tab always leaves the field, and Tiptap's injected stylesheet is off (CSP). Every rich-text field uses this one editor, schema and renderer; no field has its own.
  - Inline images (story 14.1 D1, Owner requirement; delivered by stories 15.1 and 15.2 together, live since 15.2): one shared capability for every current and future rich-text field (Project Overview, Role and Key Outcomes; Experience summaries; Case Study sections; ADR content), built on the shared editor, schema, validation, media reference resolution and renderer, with no field-specific implementation. An image references a managed media asset (AD-16, `MediaRef` in render models, AD-24), at each usage carries localized alt text (a meaningful image, required at Publish) or an explicit decorative mark with empty alt text (AD-16, FR-33), and behaves the same in CMS editing, Preview and published content. The rich-text safety, localization, accessibility, publication and NDA rules apply unchanged; plain-text fields do not change. Story 15.1 owns upload and storage, the schema node, editing, validation, reference resolution and the renderer; story 15.2 owns delivery in site builds (AD-16). No Publish or site build may put a broken or unresolved image reference on the public site: an image whose asset is not in the export's snapshot fails the export, and one without its file fails the build.
  - Live node set (story 8.3 D17): `paragraph`; `heading` with `attrs.level` 2 or 3 (levels relative to a document titled by an h1; a renderer offsets them below the heading the field renders under, so a Project field's subheadings are h3 and h4; a level 3 with no level 2 before it in the field is an h3 too, so no level is skipped, and keeps its own style); `bulletList` and `orderedList` (numbered from 1) of `listItem`, at most two levels; `codeBlock`; text marks `link` (`attrs.href`), `bold`, `italic`, `code`; since story 15.1, `image` (`attrs`: `assetId`, `alt`, `decorative`, `illustrative`, and optional `width`, 10 to 95 percent of the content column in steps of 5, and `align`, `center` or `right`; the defaults, the whole column and left, are never stored, so each placement has one stored form), a block of the doc itself, never inside a list, that names an asset and never a URL. A decorative image has empty alt text and no Illustrative label. A meaningful one without alt text can be saved, not published; nor can a value that holds an image and no text. The body `schema_version` stays 1. Not in the set: underline, strikethrough, blockquote, hard breaks.
  - SP-F4a result (Owner-accepted 2026-11-12; evidence `../tickets/epic-platform-baseline/evidence/sp-f4a-rich-text.md`): on Tiptap 3.33.1 in Chromium, the paragraph/text subset loads and reads back without text loss when stored bodies are canonical. The stored subset enforces R1–R6:
    - R1: at least one paragraph.
    - R2: at most one text node per paragraph.
    - R3: an empty paragraph has no `content`.
    - R4: text is non-empty, has no U+0000 and is well-formed UTF-16.
    - R5: strict objects, with no attrs, marks or unknown keys.
    - R6: no `\r`/`\n` in text.

    Story 8.3 (D17) generalizes them and adds R7–R9, all in `packages/contracts/src/rich-text.ts`: R1 at least one block; R2 adjacent text nodes have different marks (a code block has one text node); R3 an empty paragraph, subheading or code block has no `content`; R5 only the listed nodes, marks and attrs; R6 no CR/LF in text except LF inside a code block; R7 marks unique, ordered link, bold, italic, code, and inline code alone; R8 lists nest at most two levels and a list item starts with a paragraph; R9 a link is an `https://` URL with a host and no credentials, or `mailto:`, rechecked at render (`isAllowedLinkHref`; anything else renders as text). Every stored R1–R6 doc stays valid, so no data migration exists. The limits are 200 text blocks and 20,000 code points per value.

    The schema encodes this canonical form instead of relying on the editor to repair invalid stored documents. These are provisional schema rules for story 1.6, not verified production editor behaviour. The following stay unverified, and SP-F4 or the owning stories carry them: other engines, real clipboard content, IME input and wider paragraph editing, PostgreSQL's handling of U+0000, pinned transitive ProseMirror versions, and intentional inline line breaks.

### AD-19 — Internationalization

- **Status:** Approved-conditional (gates: SP-7, SP-F3, as in Validation Gates; SP-5 closed by story 18.1)
- **Binds:** `apps/site` routes and head scripts, render-model builder, dictionaries; FR-12..FR-18, FR-16
- **Prevents:** language flash; browser-inferred language; dictionaries shipped to the client; fallback logic duplicated in components.
- **Rule:**
  - Locale-prefixed routes `/en/` and `/uk/` via `generateStaticParams`. Locale-less URLs serve static English pages with a minimal early client-side redirect only when a Ukrainian preference was explicitly stored; explicit locale URLs always win; language is never inferred from the browser. Canonical and alternate-language metadata are correct; the canonical for a locale-less URL is a `<link rel=canonical>` to `/en/`, never a host redirect (AD-8). A page counts for a locale only with content of its own there (story 18.1, D2, D3): a Ukrainian address that shows English content names the English page as canonical and describes itself in English; alternates (`en`, `uk`, `x-default` as the English page) exist only where both languages do and are reciprocal; the sitemap lists exactly the pages that are their own canonical. The Work index is the site's own copy and counts in both.
  - Link previews (story 18.1, D6; closes SP-5): one PNG per page at `<page>og.png`, rendered in the build with two of the site's own faces and no network request; signs those faces lack are replaced by near ones and emoji left out, and text they still cannot draw gives a fixed card.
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
    - Both spike results are LOCAL. The test CSP is option B, which the real host serves since story 9.15. Themes were checked on the real host, on staging, on 2026-12-22 (story 17.1). The early redirect of a stored Ukrainian preference has no record of its own on the real host.
    - Paint Timing shows only *reported* entries; a paint queued but not yet reported when `/` unloads would be missed. "No visible language flash" is therefore supported, not established visually.
    - On Firefox, the no-JS row runs without a stored `uk`, because of a Playwright limitation accepted by the Owner.
    - The host answers 200 for an extensionless `/en/404` (seen 2026-12-10). Accepted: the page carries `noindex`, and unknown paths answer 404 (story 18.1, D5).

### AD-20 — Environments, packaging and delivery

- **Status:** Approved (amended 2026-11-07, Simplification A, B; amended Simplification 2, 2026-12-09: one API image serves the CMS; `deploy-site`)
- **Binds:** CI/CD, all deployables; FR-42, NFR-CI-1..2, NFR-A11Y-2, NFR-SEC-4, NFR-COMPAT-1
- **Prevents:** staging leaking unpublished content; production credentials reaching CI; untested images in production; deploy-order incompatibilities; a site built against an export its code does not understand.
- **Rule:**
  - Environments: Local, CI, Production. Production is the only permanent cloud environment (Owner, 2026-12-26); story 19.4 removed staging on 2026-12-29. The provisioning scripts can still make a temporary non-production one: it has production-grade access protection (FR-42) and its own credentials, databases, storage, encryption secrets and auth configuration, and production never depends on it. CI uses isolated test data and never inherits Production credentials or content. No per-PR preview environments for the MVP.
  - `apps/api` ships as one OCI image that includes the built static `apps/cms` export; built once in CI, run there on a throwaway PostgreSQL 18 with the real roles before any push credential exists (migrations, start, smoke checks, one export; `tooling/check-image.sh`, story 19.1), pushed only when it passes, deployed unchanged to each environment by digest, never by mutable tag; config and secrets stay outside the image. `apps/site` exists only as deployments produced by `deploy-site` (AD-10).
  - PR gates (blocking): typecheck, lint incl. import boundaries, unit tests, integration tests on real PostgreSQL 18, production builds, the release dry run (internal links, images, host limits and public-safety scan), dependency audit, secret scan, public-bundle composition check. JS size gates since story 19.2 (budget: AD-17). `NEXT_TELEMETRY_DISABLED=1` in CI.
  - Decision 2026-12-22 (Owner, replacing the 2026-12-16 one): no workflow runs browser or automated accessibility tests. Playwright on three engines and axe stay in the repository and run locally, during Build and Review when a change can reach a served page and in full before Launch; the plan and the PR record the result. Reason: their cost and the instability of browser installs on hosted runners. A PR, a `main` run or a deployment is therefore no evidence of browser behaviour or accessibility. New CI jobs, workflows or mandatory gates need a concrete justification and the Owner's approval (CLAUDE.md "CI Philosophy"). A push to `main` re-runs every PR gate on the merge commit before any delivery; nothing reuses a PR result.
  - Content builds are deployments too: AD-12's Verify step applies the NFR-CI-1 gates to every `deploy-site` build.
  - Main: build and check the image, then, once `PRODUCTION_ENABLED` is `true` and the Owner has approved: migrate production (expand-only) → deploy api → `deploy-site` (called workflow; runs only if the API deploy succeeded, so export and site share a commit) → unauthenticated smoke tests.
  - Release authorization (story 19.1): one approval covers the migration and the deployment of one digest, in one job, the only one in the `production` environment. After the approval the job checks again that its commit is the head of `main`, and that the image is a digest in production's own registry; otherwise nothing changes. Production's registry has no clean-up policy, so the running image and every earlier release stay available for a restart, a restore or a rollback. `ci.yml` has no dispatch trigger, so the API's GitHub token can start no release. A Publish needs no approval and changes content only (AD-10). Credentials usable without approval reach the public site or add an image, never the API or the database.
  - `main` is protected by a ruleset that works for one person (story 19.1, `provision.sh ruleset`; active since 2026-12-27): a pull request without required approvals, the six checks every pull request runs, no force push, no deletion, nobody exempt.
  - Export compatibility: export changes are expand/contract (AD-3); the site build validates the export schema version and a mismatch fails safely while the old site keeps serving (AD-24). No contract-window check.
  - AD-22's CI hardening applies to every workflow: the host credential only in a deploy job separate from build and dependency code, actions pinned by commit SHA, no `pull_request_target`.
  - The API runs with 1 vCPU, 1 GiB and a 120 s request timeout since story 15.1 (AD-16), and its image sets the C allocator to return freed memory (`Dockerfile`), without which a few uploads in a row exhaust it. Google's default compute account holds no role in production.
  - Test artifacts from runs against a cloud environment are never uploaded.
  - Since story 19.2 the release's Verify step, in CI and in every deployment, also holds the JavaScript budget (AD-17). Page speed (`tooling/lighthouse.mjs`) and external links (`tooling/check-links.mjs`) are checked by hand: no browser in CI, and no Publish that depends on other websites (NFR-CI-2).

### AD-21 — Backups and recovery

- **Status:** Approved-conditional (MV-5 passed 2026-12-23, story 11.7; gate: Launch restore drill, passed 2026-12-28 with test content, story 19.2; amended 2026-11-07, Simplification F; amended Simplification 2, 2026-12-09: CLI post-restore, media in the dump; amended 2026-12-23, story 11.7, Owner D1 to D3: Cloud Run job every 12 h, R2 in a separate account, 90 days, completion marker)
- **Binds:** managed PostgreSQL backups, dump job, backup storage, media bucket soft delete; NFR-REL-3, NFR-REL-4, LR-5
- **Prevents:** silent backup failure; one provider holding the only backups; a restore republishing withdrawn content or reviving sessions or pre-restore editor tokens; unrecoverable encryption keys; a restored DB referencing unrecoverable masters.
- **Rule:**
  - Provider-managed PostgreSQL PITR for recent mistakes: Neon's Free plan, 6 h, on both environments (production: Owner, 2026-12-26). Recovery never depends on a provider feature that has not been tried on our account; Neon's manual snapshot is one until 19.1 records a trial. Older restores, and NFR-REL-3 (≤ 24 h data loss, restore within 24 h), rest on the independent backup below.
  - Plus a scheduled encrypted `pg_dump`, read through the named read-only backup role (AD-22), by a Cloud Run job that Cloud Scheduler starts every 12 h (`tooling/backup`). It writes to a Cloudflare R2 bucket (EU jurisdiction) in an account used only for backups. Dumps are kept 90 days and locked against deletion and overwriting for the first 30; images are locked indefinitely. The job pings an external monitor on success; the monitor emails the Owner after 15 h without one.
  - A dump counts only after it has been restored into a scratch PostgreSQL inside the job. Session, verification, rate-limit and TOTP-claim rows are left out.
  - Encryption key escrowed offline (password manager + a second offline copy); never held only in CI or the hosting account.
  - One completion marker (`complete.json`) beside each dump, written last and never reported to the API; a folder without a valid one is an incomplete backup and cannot be restored. It is not a signature: its SHA-256 is compared with the job's log, kept 90 days. No backup policy endpoint, deletion gates or custom orchestration.
  - A production release with migrations is approved only after a backup made for it is complete; a migration that rewrites existing data is first rehearsed on a restored production backup (story 19.1).
  - Media: masters and variants are copied by the same job, each once; a backup is complete only when the bucket holds every image its dump names. An image deleted between the dump and the copy fails that run, and the job's one retry starts from a new dump (story 20.3). The backup bucket keeps every image, so an older dump still restores; a deleted object stays recoverable in the media bucket for 7 days, longer than Neon's 6 hours of history. The CV is in the dump itself.
  - Post-restore (admin CLI `post-restore`): regenerate `db_epoch` (every pre-restore ETag becomes stale, AD-5); revoke all sessions; raise `content_version` above the deployed version. The Owner reviews the restored live set against the deployed site before pressing Rebuild site; nothing rebuilds automatically, so a restore never auto-publishes and never republishes content withdrawn after the restore point. A revision and its NDA approval are in one dump and return together or not at all, so an approval stays valid and needs no new review; nothing creates or backfills one (story 16.1). A restore can bring back an approved revision withdrawn since, so the Owner checks NDA-sensitive items first.
  - MVP: DB restore rehearsal into an isolated scratch PostgreSQL before MVP completion (MV-5). Launch: full DB + media drill, documented. Both drills record elapsed time; exceeding NFR-REL-3's 24 h restore target fails the drill. Nothing counts as verified before it is tested.

### AD-22 — Secrets, observability and operations

- **Status:** Approved-conditional (gate: Launch security gate, criteria met 2026-12-28, story 19.2; CI checklist enforced in the `deploy-site` workflow (9.15); amended 2026-11-07, Simplification A, C, F; amended 2026-12-09, Simplification 2)
- **Binds:** all environments, CI, logging, provider accounts; NFR-SEC-3, NFR-SEC-4, NFR-SEC-5, NFR-OPS-1, LR-2, LR-5
- **Prevents:** secrets or private content in the repository, logs, CI artefacts or caches; health checks that wake and bill free-tier services; unrecoverable credential compromise; dependency code reaching the deploy credential; provider accounts undermining CMS security.
- **Rule:**
  - Environment-specific secret inventory, each entry with owner, storage location and rotation procedure: DB credentials per named role (API runtime, migration, backup reader, admin CLI), Better Auth secret, backup-storage writer credential, the backup monitor's ping address, host deploy credential (Pages deploy and deployment deletion), a purge-only zone token, `export` credential, the GitHub dispatch token (fine-grained: Actions read and write on this repository only; held by the API; one year on production, with a recorded expiry date and a reminder), an Access read credential (each environment: the API and the deploy job read the deployed `version.json`), backup encryption key. Least privilege throughout. The media bucket needs no entry: the API uses its Cloud Run service account's short-lived token (AD-16).
  - Host credentials are narrow: the deploy credential (deploy, delete deployments) and the purge-only token are held only by the `deploy-site` deploy job on the protected branch; the deploy credential is the effective root of public content. A Pages token covers its whole Cloudflare account, so there is only one; staging's was revoked with story 19.4. The API holds no host credential.
  - CI's Google Cloud accounts and the API's runtime account hold roles on named resources only, never on the project (story 11.7): the deploy account is Cloud Run Developer on the API's service, so it cannot run, change or act as the backup job.
  - Documented incident recovery for a compromised DB credential, host deploy credential, `export` credential, auth secret and backup encryption key.
  - Nothing sensitive is committed, even while private (`.env.example` only). Pre-commit and CI secret scanning; full repository and Git-history audit before any visibility change.
  - Assume the repository may be public: no content in CI logs; workflow inputs carry no content; the only CI artifact is the built public site, uploaded after the public-safety scan with 1-day retention and repository access restrictions; CI caches hold dependencies only (the Next.js build cache is not cached unless proven content-free); the host deploy credential never coexists with dependency or project code (the deploy job runs only a pinned deploy CLI).
  - CI hardening checklist (enforced in the `deploy-site` workflow, story 9.15): build and deploy jobs split; third-party actions pinned by commit SHA; no `pull_request_target`; credentials scoped per job; no content in logs, artifacts or caches.
  - Dependencies are pinned to exact published versions with a committed lockfile; nothing is installed from, or verified against, an upstream main branch; verification source reads cite the release tag.
  - Provider-account inventory: GitHub, static and API hosts, database, object storage, backup storage, DNS/registrar and the external monitor, each with phishing-resistant MFA where offered, recovery codes stored offline and apart from the CMS backup codes, and a registrar lock on the domain. Checked at the Launch security gate.
  - Launch security gate: the provider-account inventory is checked and NFR-SEC-5 (OWASP ASVS 5.0 L1) is verified before Launch.
  - Logs are structured JSON with redaction of passwords, tokens, cookies, TOTP codes and recovery codes.
  - Monitoring: Google Cloud Monitoring checks the production site every 5 minutes with a text of its own page (story 19.1) and an external monitor checks backup freshness (heartbeat, AD-21), with email alerts; the site check never calls the API; API checks are low-frequency so they do not wake free-tier services. Deployment failures arrive as GitHub failure notifications and in the CMS status; a removal whose check did not pass is shown in the CMS only (AD-11). Security alert emails are deferred (AD-14).
  - Error tracking is optional; default is logs only.
  - One short versioned ops runbook without secrets (story 11.7, takedown section in 19.3): deployment failed, emergency takedown (AD-11), conventional code rollback (AD-24), credential recovery with the admin CLI, restore, rotation of each secret.

### AD-23 — Hosting strategy and cost control

- **Status:** Approved (amended 2026-11-07, Simplification C; amended Simplification 2, 2026-12-09: API host chosen in story 4.1; production on the same providers)
- **Binds:** provider selection, all environments; NFR-REL-1, NFR-REL-2
- **Prevents:** choosing providers from advertised allowances; uncontrolled charges; vendor lock-in; silent runtime downgrades; a stack that has expired or drifted when the Owner returns after a long gap.
- **Rule:**
  - P0: local dev and MVP staging at about $0/month recurring (excluding domain); staging-only limits accepted if they do not invalidate requirements under verification. P1: cheapest reliable production meeting the PRD; about $20–30/month is an upper planning reference, $0–10 preferred. Production is decided at the Launch gate from measured staging behaviour; no paid production infrastructure provisioned early.
  - Since 2026-12-29 production is the only environment that costs anything (story 19.4); P0 is history.
  - Static host selected by V1 (Cloudflare Pages + Zero Trust Free, 2026-11-26). Story 4.1 chose Cloud Run and Neon from the shortlist (2026-12-10); its plan has the expected and worst-case cost and the inactivity policies. Production uses the same providers and the same accounts, the separate backup account included, on a custom domain from Cloudflare Registrar, with the CMS on its `run.app` address (Owner, 2026-12-26); no separate production host evaluation.
  - Bursty use: V1 also covers provider inactivity policies (suspension, expiry, deletion) across the Owner's long gaps between uses, credential and token expiry, and dependency drift between bursts handled by automated update PRs.
  - A host that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around; for Cloudflare Pages the Owner accepted the recorded removal deviation with the AD-11 mitigations and the 19.3 drill (Owner Decision 8, 2026-11-26).
  - Cost control: prefer free plans that reject work rather than bill; billing alerts are not caps; configure available limits on usage-based providers; record expected and plausible worst-case monthly cost; maintain a P0/P1 monthly estimate (requests, compute, memory, storage, network, CI minutes, backups, supporting services).
  - Version gates: targets Node 26 / PostgreSQL 18; hosting gates Node security-supported LTS ≥ 24, PostgreSQL supported major ≥ 17; any deployed fallback is recorded as an explicit decision.
  - Portability: OCI images, standard PostgreSQL and plain static files, so moving P0 → P1 is configuration, not a rewrite. The one exception since story 15.1 is media: another object store needs another implementation of the API's small storage port (put, get, delete).

### AD-24 — Render-model contract, export and builder

- **Status:** Approved-conditional (gate: SP-6, implemented in story 8.8; published parity checked on staging 2026-12-19); amended 2026-11-07 (Simplification B: rollback and contract-support windows removed; conventional code rollback)
- **Binds:** `apps/api` domain, `packages/contracts`, `packages/public-ui`, `apps/site`, `apps/cms` Preview; FR-5, FR-19, FR-28, FR-29, FR-41
- **Prevents:** Preview and public output diverging; site code consuming an export it does not understand; content semantics living in components; URLs built twice; Owner-only data or Anonymized employer names reaching public output.
- **Rule:**
  - One render-model builder in the `apps/api` domain layer produces render models for both Preview and the site export, including fallback, availability and related-item data (PUB-REF-2).
  - The export is the live set only, through the public allowlist projection, read in one snapshot transaction together with its `content_version`, and served under the `export` policy (AD-15). It never contains Working Copies. Export v4 (story 14.2) adds each Project's case study and Public ADRs: the builder takes the ADR numbers with the content, in the same snapshot (Preview passes provisional ones for unnumbered ADRs and writes nothing), resolves a decision's ADR to its number, and refuses an ADR without one; entry ids never enter a render model. Export v5 (story 14.3) adds `featured`, the Homepage's featured Projects as ordered slugs, each one of the export's Projects: the Profile's item ids are resolved against the live set of the same snapshot, a dangling one fails the whole export, and no id leaves the API. Profile Preview returns the same Projects' render models, built from their live revisions by the same function, and is unavailable as a whole while the saved selection holds a Project that is not live. Export v6 (story 15.2) admits images: each model's optional `media` holds the `MediaRef`s of exactly the assets its pages place, read with the revision from its live references in the same snapshot, so an image only in a draft, or only in Ukrainian text that is not shown, is in no export. `exportMediaFiles` derives the one file list that the download, the copy into the build and the release check share. Export v7 (story 20.3) adds the Profile's optional `cv`, its hash and size, read with the revision; the build stops when the API no longer gives exactly that file.
  - The render-model contract is versioned in `packages/contracts` as the export schema version; each site commit declares the version it consumes. The site build validates the export against its own Zod schema and version; a mismatch fails safely before upload and the old site keeps serving.
  - Export changes are expand/contract (AD-3): the version the previously deployed site commit consumes stays servable until a later release removes it.
  - Code rollback is conventional: `git revert` and redeploy through the main pipeline; the API image redeployed by its previous digest; host-level promotion of an older site deployment only if no removal or redaction happened since (otherwise revert and rebuild). While an older site deployment is promoted by hand, do not press Rebuild site until the revert is deployed; the deploy job's version check refuses older content regardless. No CMS rollback UI, rollback window, contract-support window or code-release operations.
  - Addressing: render models carry no URL strings for internal targets. Internal links are typed `RouteRef` (kind, locale, slug, ADR number) and media usages are `MediaRef` (asset ID, sha256, dimensions, variant widths). `packages/contracts` owns the path functions (AD-8 scheme, canonical trailing slash, build media path). `packages/public-ui` resolves refs only through an addressing context supplied by the app: `apps/site` gives public paths, `apps/cms` gives Owner-only Preview routes (AD-13).
  - Public projection: the builder emits only fields on an explicit per-type public allowlist in `packages/contracts`. Owner-only fields (NDA flags, governance internals, saved-at/saved-from, Owner notes) and Anonymized employer names never enter render models, the export, metadata or JSON-LD; client islands receive only the fields they render. The build job's scan checks built output for Anonymized employer strings and private-field markers before upload (AD-12).
  - Shared code alone is not proof of FR-28 equality; AD-13's parity suite is.

## Consistency Conventions

| Concern | Convention |
| --- | --- |
| DB naming | snake_case, singular table names as in AD-4 (`content_item`, `published_revision`, ...). Content State and other derived facts are generated columns, never written. |
| TypeScript types | DB types derived from the schema and CI-checked against it (AD-3); API/CMS/site payload shapes come from Zod schemas in `packages/contracts`; no hand-copied duplicates. |
| Identifiers | References use stable item/asset IDs, never slugs or URLs; render models use `RouteRef`/`MediaRef` (AD-24). Site builds are identified by content version + commit (in `version.json`). ID generation avoids PG18-only functions (AD-3). |
| Time | All instants are `timestamptz` from the DB clock, never the app clock; wire format RFC 3339 UTC with milliseconds; deadlines compared in SQL. |
| Error shape | RFC 9457 problem details with a stable machine-readable `code`. A closed snake_case `ProblemCode` enum in `packages/contracts` is the only source of codes; the API wraps every response, Better Auth included, as problem+json; 401 and 403 carry sub-codes that tell session expiry and a missing MFA stamp apart; the CMS maps non-problem upstream errors to one `upstream_unavailable` code. |
| HTTP status | 401 before resource lookup; 409 business-rule conflict; 412 stale `If-Match` with `reason` (`saved_elsewhere`, `published`, `discarded`, `unpublished`, `restored`); 413/415/422 upload size/type/validation; 422 validation; 428 missing `If-Match`; 429 throttled, with the retry time (AD-14); 503 retryable lock timeout. |
| Concurrency | One opaque ETag = (`db_epoch`, `edit_version`); `edit_version` increments in every transaction that changes the item; every mutating item request sends `If-Match` (AD-5). Publication has no locks or fencing beyond the Publish transaction; `deploy-site` runs are serialized by one concurrency group plus the deploy job's version check (AD-10). |
| Visibility status | Derived, never stored (AD-11): Live / Not yet deployed / Deploying / Deployment failed (+ Rebuild site) / Status unavailable; removal: requested / verified (date) / failed — act now, each with its reason. One mapping in `packages/contracts`. |
| Validation | Two tiers in `packages/contracts` (AD-6, D6). Save: incomplete Drafts allowed, but shape, data types, safe values, size and complexity limits, allowed rich-text nodes and attributes and security invariants are enforced. Publish: required fields, cross-field consistency, references and dependencies, locale rules, NDA restrictions, lifecycle constraints and release invariants. |
| Content bodies | Per-type `schema_version`; localized locale maps; rich text as the AD-18 tree; upgrades in memory only. |
| Public URLs | Flat, locale-prefixed, one canonical trailing-slash form, non-localized slugs (AD-8). |
| Styling | `.module.scss` + CSS custom properties for tokens; `@use`/`@forward` only. |
| Client storage | Public pages: locale and theme preferences only. CMS: Owner auth cookie, and the theme and navigation preferences in `localStorage`; no tokens there. |
| Logging | Structured JSON, redacted (passwords, tokens, cookies, TOTP codes, recovery codes); no content in CI logs. |
| Security events | Structured log events with minimal metadata, no secrets, no table (AD-14). |
| Config and secrets | Outside images and repository; per-environment stores; `.env.example` only. |
| Migrations | Hand-written SQL, expand/contract, separate step, explicit `STORED`, timeouts set. |
| Test types | Vitest unit; integration on real PostgreSQL (concurrency, lifecycle, RI, migrations, auth invariants); Playwright, run locally: Chromium, with `@cross-engine` tests for Firefox and WebKit (AD-20); standing tests: Preview parity (8.8), locale routing (SP-7), the lifecycle and concurrency suite (AD-5), the auth invariants (AD-14); automated accessibility checks run locally with Playwright. Each lives with the story that builds its feature. |
| Deploy units | The API image (with the static CMS) by digest; the site only via `deploy-site` builds (AD-10). |
| Definition of Done (learning) | The Owner Learning Summary in each story plan (`definition-of-done.md`), short and proportional to the work. `learning-explainer.md` is the architecture-level companion. |
| Contribution log | LR-2's honest account of the BMAD and Claude Code contribution is kept in a contribution log (what AI proposed, what the Owner changed or rejected), never in commit trailers (CLAUDE.md forbids AI attribution in commits). |
| Public evidence | Verification evidence (tests, CI, accessibility, performance) is curated, content-free and published deliberately; raw CI logs are never public evidence. |

## Stack

| Name | Version | Notes |
| --- | --- | --- |
| Node.js | 26 LTS | Target; Node 24 LTS is the recorded fallback |
| TypeScript | 6.0.3 | Latest 6.0.x patch; typescript-eslint peer range is below 6.1; TS 7 not used yet |
| Starter: create-next-app | pinned with Next.js 16.4.5 | For `apps/site` and `apps/cms` (both static exports) with overrides: no Tailwind, no Cache Components, Agent feedback off, explicit AGENTS.md choice; `NEXT_TELEMETRY_DISABLED=1` in CI. `apps/api` is assembled by hand |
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
| otpauth | 9.6.0 | Optional; only if the admin CLI needs it for the TOTP URI |
| @simplewebauthn/server | 14.0.3 | Optional; WebAuthn later |
| argon2 / @node-rs/argon2 | — | Not used (Simplification 2: Better Auth's default hashing) |
| sharp | 0.35.5 | Image normalization and variants |
| file-type | 22.3.0 | Candidate for file-signature detection |
| @tiptap/core, @tiptap/pm, @tiptap/react | 3.35.2 | CMS rich-text editor (story 8.3 D19, AD-18), with only the extensions it uses (document, paragraph, text, heading, bold, italic, code, code-block, link, list, extensions); CMS only; `injectCSS: false` |
| @ariakit/react | 0.4.44 | CMS select, popovers, menus and toolbar focus (story 8.3 D18); injects no style elements, so it runs under `style-src 'self'` (Radix Select and Base UI Select inject `<style>` and were rejected) |
| @dnd-kit/core, @dnd-kit/sortable, @dnd-kit/utilities | 6.3.1, 10.0.0, 3.2.2 | CMS technology chips reordering (story 8.3); pointer and touch drag, with a menu as the keyboard and single-pointer path |
| react-aria-components | — | Not used (story 8.3 D18: Ariakit) |

Versions verified 2026-11-06 and revalidated at implementation start. Packages without a verified version (e.g. the Sass compiler) are pinned then. Every dependency is pinned to an exact published version, never to an upstream main branch (AD-22).

## Structural Seed

### Containers and deployment

```mermaid
flowchart TB
  visitor["Visitor browser"]
  owner["Owner browser"]
  subgraph public_edge["Public delivery"]
    host["Cloudflare Pages: production deployment + version.json; Access on previews and per-deployment URLs"]
  end
  subgraph owner_side["Owner surface"]
    api["apps/api container (Fastify): /api/* + static CMS and Preview"]
  end
  subgraph data["Private data"]
    pg[("PostgreSQL (provider-managed backups)")]
    obj[("Private object storage: masters, variants")]
  end
  subgraph ci["CI: GitHub Actions"]
    cibuild["deploy-site build job: export credential only"]
    cideploy["deploy-site deploy job: deploy and purge credentials only"]
    cimain["Main pipeline: migrate, deploy api, then deploy-site"]
  end
  backup[("Independent encrypted backup storage, separate account")]
  djob["Backup job, Cloud Run, every 12 h (pg_dump with read-only role, media copy)"]
  monitor["External monitor (backup heartbeat, site availability)"]

  visitor -->|HTTPS GET static pages| host
  owner -->|HTTPS, session cookie, same origin| api
  api -->|application role| pg
  api --> obj
  api -->|GitHub token: dispatch deploy-site, read run status| ci
  api -->|read deployed version.json| host
  cibuild -->|export: live public projection| api
  cideploy -->|version check, deploy, verify, delete superseded, purge| host
  djob -->|dump| pg
  djob -->|read images| obj
  djob -->|encrypted dump and media| backup
  djob -->|heartbeat| monitor
  monitor -->|availability check| host
```

### Publication sequence

```mermaid
sequenceDiagram
  actor Owner
  participant CMS as CMS (static, served by apps/api)
  participant API as apps/api
  participant DB as PostgreSQL
  participant DS as deploy-site (CI, serialized)
  participant HOST as Cloudflare Pages
  Owner->>CMS: Publish (reviewed ETag, NDA checklist at Launch)
  CMS->>API: POST publish with If-Match (db_epoch, edit_version)
  API->>DB: one tx: checks (412/422/409), immutable revision from W, live pointer + live refs, slug and ADR numbers at first publish, clear W, edit_version++, content_version++, live_content_version
  API->>DS: dispatch (attempt and outcome recorded; a failure shows "Not yet deployed")
  API-->>CMS: Published; status derived from dispatch, run and deployed version
  DS->>API: build job: fetch current export (export credential)
  DS->>DS: build job: Zod + schema version, static export + version.json, Verify gates and public-safety scan
  DS->>HOST: deploy job: read deployed version.json; refuse older version or non-descendant commit
  DS->>HOST: deploy job: deploy, verify served version.json, delete superseded deployments, purge
  API->>HOST: read deployed version.json (CMS shows Live when >= live_content_version)
```

### Core entities

```mermaid
erDiagram
  content_item ||--o| project : "subtype (body holds case-study and ADR sections)"
  content_item ||--o{ published_revision : "has revisions"
  content_item |o--o| published_revision : "live pointer"
  content_item ||--o{ content_reference : "source of (working, live)"
  content_item ||--o{ media_reference : "places (working, live)"
  media_asset ||--o{ media_reference : "target of"
  published_revision ||--o| nda_confirmation : "approved by"
  content_item |o--o{ slug_registry : "reserves"
  framework_user ||--o{ framework_session : "has"
  framework_session ||--o| session_mfa_stamp : "MFA verified"
  framework_user ||--o{ totp_claim : "replay guard"
```

The Profile Singleton is a `content_item` without a subtype table (AD-4).

### Source tree

```text
apps/
  site/                 # static-export public Next.js app; builds from one export snapshot
  cms/                  # static-export Next.js CMS + Preview, served by apps/api; no credentials
  api/                  # Fastify; sole DB owner
    src/domain/         # lifecycle, NDA, references, render-model builder
    src/application/    # use cases, transactions, lock ordering
    src/adapters/       # http routes + policies, db (Kysely), storage, auth (Better Auth), deploy-site dispatch and status
    src/cli/            # admin CLI: owner, credentials, sessions, post-restore (trusted environment only)
    migrations/         # hand-written SQL
packages/
  public-ui/            # public components, compositions, rich-text renderer
    tokens/             # tokens.json (source of truth) + generated tokens.css, tokens.ts
  contracts/            # Zod schemas, render-model/export schema versions, rich-text schema, upgrade functions
.github/workflows/      # main pipeline, deploy-site
tooling/backup/         # the backup job's image, restore tool and local rehearsal
```

## Capability → Architecture Map

| Capability / Area | Lives in | Governed by |
| --- | --- | --- |
| FR-1..FR-3, FR-5..FR-11 public identity, profile, Work index, case studies, evidence, ADRs | `apps/site`, `packages/public-ui`, render-model builder | AD-1, AD-4, AD-12, AD-17, AD-24 |
| FR-4 deep links | `slug_registry`, build redirects | AD-8 |
| FR-12..FR-18 localization | `apps/site` routes + head script, contracts, render-model builder | AD-6, AD-19, AD-24 |
| FR-16 localized metadata and Open Graph | `apps/site` build | AD-19, AD-12 |
| FR-19..FR-23 access, MFA, throttling, sessions, recovery | `apps/api` auth integration, gate and admin CLI; `apps/cms` sign-in | AD-14, AD-15 |
| FR-24..FR-26, FR-30, FR-34 authoring and lifecycle | `apps/api` domain + schema, `apps/cms` | AD-3, AD-4, AD-5, AD-6, AD-18 |
| FR-27 expiry during editing | `apps/cms` editor, `apps/api` | AD-5, AD-14 |
| FR-28 Preview | `apps/cms`, render-model builder | AD-13, AD-24 |
| FR-29 Publish | Publish transaction, `deploy-site`, Cloudflare Pages, CMS status | AD-10, AD-11, AD-12 |
| FR-31, FR-32 Unpublish, Delete | lifecycle transactions, `deploy-site`, the API's removal check, emergency-takedown runbook | AD-4, AD-7, AD-8, AD-11 |
| FR-33 media | `apps/api` media module, object storage | AD-16, AD-21 |
| FR-35..FR-37 NDA | `apps/api` gates, `nda_confirmation` | AD-9 |
| FR-38, FR-39 themes, motion | `packages/public-ui`, head script | AD-17 |
| FR-40, FR-41 discoverability, structured data | `apps/site` static routes, render-model builder | AD-12, AD-17, AD-19, AD-24 |
| FR-42 restricted non-production environments | environments, host protection | AD-12, AD-20 |
| FR-43 accessibility statement | `apps/site` | AD-17 |
| FR-44 downloadable CV | `apps/api` CV routes, `cv_document`, `deploy-site`, `_headers` | AD-8, AD-12, AD-16, AD-21, AD-24 |
| NFR-PERF-1..4, NFR-PE-1..2, NFR-COMPAT-1..2 | `apps/site`, `packages/public-ui`, CI | AD-2, AD-17, AD-20 |
| NFR-PUB-1 | Publish transaction + `deploy-site` (non-gating expectation) | AD-10 |
| NFR-REL-1, NFR-REL-2 | static deployments | AD-1, AD-12, AD-23 |
| NFR-REL-3, NFR-REL-4 | managed backups, dump job, media in the backup | AD-21 |
| NFR-OPS-1 | external monitor | AD-22 |
| NFR-A11Y-1..3 | `packages/public-ui`, `apps/cms`, local browser suite | AD-12, AD-17, AD-20 |
| NFR-SEC-1..5 | headers/CSP, renderer, secrets, CI, Launch security gate | AD-14, AD-17, AD-18, AD-20, AD-22 |
| NFR-CI-1..2 | CI, build-job Verify step | AD-12, AD-20 |
| NFR-PRIV-1..4 | `apps/site`, fonts, storage | AD-17, AD-19, AD-22 |
| LR-1..LR-5 | Launch gate | AD-6, AD-9, AD-21, AD-22, Validation Gates |

## Validation Gates

**Simplification 2 (2026-12-09):** V2 closed early and did not pass (latency missed; ordering, failure and removal scenarios not run); no further V2 work. V3, SP-F4, SP-5 and SP-M1..M3 are removed; what they checked is verified inside the owning stories. SP-A3's go/no-go passed (2026-12-07); its remaining checks are the auth integration tests (AD-14). Milestone checks that need real infrastructure (NFR-REL-1, staging auth, headers) are listed in `docs/staging-checklist.md`. The removal drill (story 19.3) is added as a Launch gate for NDA-sensitive content. Rows below keep their original wording where unchanged.

Results are in the rows, checked against the records on 2026-12-31. "Passed" on production means with test content, unless a row names the real content. Gates are workstream-specific: work blocked by a gate waits for its exit criteria; independent work proceeds. Mandatory security and reliability checks are never waived. Spike code is disposable unless reviewed and tested like product code. A timebox is a cap: an inconclusive result is recorded as inconclusive or failed with options, never passed. A failed gate reopens the named decision explicitly; no unreviewed workarounds. Capacity pressure never waives a gate guarding a floor of the MVP capacity rule (Deferred).

| Gate | Proves | Gates | Milestone: blocks / can proceed | On failure |
| --- | --- | --- | --- | --- |
| V1 host capabilities (2 candidate stacks, progressive elimination; ~12 h cap) | **Ran 2026-11-24 to 26; Cloudflare Pages selected by the Owner with an accepted deviation: removal by a new deployment failed** (`evidence/v1-host-capabilities.md`, epic-publishing-hosting-validation). The ticket's `gate_status` still says `pending`; setting it is the Owner's decision. Later: headers and option B's CSP on the real host (9.15), API host and database chosen (4.1), takedown passed (19.3). Scope: Atomic or non-partial production deploy; authenticated staging incl. per-deployment URLs; protected or removable historical/per-deployment URLs; the active version identifiable from deployment metadata; standard rollback; practical manual emergency access restriction or takedown; HSTS/CSP/noindex headers and the CSP delivery options (absorbs SP-F1); per-locale 404; managed PostgreSQL backup window; inactivity policies; acceptable cost. Output: the host decision record for Owner approval | AD-1, AD-10, AD-12, AD-17, AD-20, AD-21, AD-23 | MVP. Blocks host-specific integration and the staging host choice. Contracts, UI, tokens, lifecycle proceed | A candidate that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around; next candidate; reopen AD-23 if none passes; CSP limitation presented for approval, no automatic `unsafe-inline` |
| V2 publish→visible (closed early 2026-12-09, not passed) | Measured p50 136.4 s, p95 158.4 s on the old three-job design; scenarios not run | AD-10, AD-11, AD-12 | Closed | Owner selected the PRD-revision rung; NFR-PUB-1 revised; Simplification 2 |
| V3 proxy trust + hash cost | Removed 2026-12-09: the CMS is same-origin and hashing uses the framework default; proxy trust is verified on staging in 4.1 and 7.4 | AD-14, AD-23 | — | — |
| SP-A3 AU-1 go/no-go | **Passed 2026-12-07** on better-auth 1.7.29 (A3-1..A3-4, A3-20..A3-22). The remaining invariants are AD-14's auth integration tests in 7.1 and 7.4, required before any Better Auth version change merges | AD-14, AD-15 | Done | A failing invariant test reopens the corresponding AD-14 rule |
| SP-F2 JS baseline | Initial compressed JS and main-thread cost on representative routes. **LOCAL lab result 2026-11-28** (spike 6.8, `85844ac`): initial external JS 135,668 B estimated gzip-6, ≈ 99.5 % framework (approximate); NFR-PERF-1 medians within target on Homepage and Project page. Launch JS budget approved: ≤ 160,835 B offline gzip-6. **On production, 2026-12-28 and 29, with test content** (19.2): the budget is a gate of every release, and all six kinds of page meet NFR-PERF-1. Repeated on the real content on 2026-12-31 (20.2): all within the limits. No field data (AD-17 Results) | AD-17 | MVP measurement; budget gates at Launch | Set budget from data |
| SP-F3 head scripts | Theme + locale scripts: ordering, no flash, CSP-compatible. **LOCAL result accepted 2026-11-27.** Themes checked on the real host, on staging, 2026-12-22 (17.1): no other ground in any sampled frame, no CSP violation. Locale script: see SP-7 | AD-17, AD-19 | MVP | Reopen AD-17 theme/locale delivery |
| Font verdict (6.11) | **Accepted 2026-11-10.** Licences, Latin and Ukrainian Cyrillic glyph coverage, self-hosting format, `next/font/local` delivery shape (full-coverage file per weight or multi-call) and its byte cost, preload set; needs no CSP or hosting result | AD-17 | MVP, before 6.10 | Reopen the AD-17 font rule; keep the system font stack |
| SP-F4a schema/editor subset | Paragraph/text subset converts bidirectionally with the candidate editor. **Accepted 2026-11-12** (Chromium only): no text loss on load, and stored-schema rules R1–R6 are adopted for 1.6 (AD-18) | AD-18 | MVP, before relying on the long-term schema | Adjust the schema before content accumulates |
| SP-F4 editor PoC | Removed 2026-12-09; the Tiptap round-trip (every stored doc loads and reads back exactly) is tested in story 8.3 (`rich-text-extensions.test.ts`, `project-form.test.ts`, the editor browser specs) | AD-18 | — | — |
| SP-5 Open Graph images | Removed as a spike 2026-12-09: build-time OG images with a static fallback in 18.1, Ukrainian glyphs checked there | AD-19 | Launch | Static per-locale OG image |
| SP-6 Preview parity | A browser test since story 8.8 (DOM equality + one visual snapshot per page type), run locally and not in CI since 2026-12-22. **Published parity passed on staging 2026-12-19** (Owner-reported) | AD-13, AD-24 | MVP | Reopen AD-13 / AD-24 |
| SP-7 locale routing L1 | No flash, Back, no-JS, crawler view. **LOCAL result 2026-11-28** (story 6.6, `87a884d`): the permanent suite passes on 3 engines under local option-B emulation. The routes are live on the real host, but the redirect of a stored preference has no record of its own there, and there is no visual no-flash claim (AD-19 Results) | AD-19 | MVP permanent test | Choose L2 (host cookie redirect); reopen AD-19 |
| SP-M1 upload path | Removed as a spike 2026-12-09: size and streaming limits enforced and tested in 15.1 | AD-16 | Launch | Presigned `incoming/` fallback |
| SP-M2 processing | Removed as a spike 2026-12-09: memory and quality checked in 15.1 at the upload limit | AD-16 | Launch | Lower limits; adjust widths/quality |
| SP-M3 release size | Removed as a spike 2026-12-09: release size and upload limits checked in 15.2 | AD-16, AD-10 | Launch | Public media bucket with a separate exposure review |
| NFR-REL-1 check | With the API stopped, the published site loads completely; framework caching never counted as evidence. Run at M1, M3 and before Launch (`docs/staging-checklist.md`). **Passed on staging 2026-12-19 and on production 2026-12-28** | AD-1, AD-12 | MVP and Launch | Reopen AD-1 / AD-12 |
| MV-5 restore rehearsal | **Passed 2026-12-23 on staging (`docs/staging-checklist.md`).** A real backup restored into scratch PostgreSQL, integrity checked; the CLI `post-restore` step regenerates `db_epoch`, revokes sessions and raises `content_version`; elapsed time recorded against NFR-REL-3's 24 h target (story 11.7) | AD-21 | Before real content is entered | Fix backup/restore before real content |
| Launch restore drill | **Passed 2026-12-28 with a production backup and test content, about 12 minutes** (19.2). Full DB + masters (from the backup) restore, integrity, variants regenerated, site rebuilt after Owner diff review and verified (NFR-REL-4); elapsed time within NFR-REL-3's 24 h target | AD-21, AD-16 | Before Launch | Launch blocked; reopen AD-21 |
| Emergency takedown drill (19.3) | **Takedown passed 2026-12-28; the normal removal measured beside it failed, accepted by the Owner as eventual.** Timeboxed, on production: Access keeps anonymous visitors from a withdrawn item's pages and media at every public URL, old cached copies included. A normal removal is measured too; it is eventual (Owner, 2026-12-28) | AD-11, AD-12 | Before real NDA-sensitive content is published (an Owner rule, not enforced; AD-11) | Real NDA-sensitive content stays unpublished; removal safety not claimed |
| Launch security gate | **Criteria met: accounts 2026-12-27 (Owner-reported), ASVS self-assessment 2026-12-28 (`docs/security-asvs-l1.md`).** Provider-account inventory complete (MFA, offline recovery codes, registrar lock); NFR-SEC-5 OWASP ASVS 5.0 L1 verified | AD-22 | Before Launch | Launch blocked until fixed |

Removed 2026-11-07 (Simplification C): SP-1, SP-2, SP-3 (absorbed into V1/V2); SP-4 (a story mitigation); SP-8; SP-9 (its checklist is in the `site-sync` workflow story, AD-22); SP-F1 (absorbed into V1); SP-A1/SP-A2 (now V3); the separate SP-H1 bake-off (the Owner-approved host decision record stays, V1); SP-M3's dependence on the lane (SP-M3 itself stays a Launch gate, above).

## Deferred

| Item | Why it can wait | Revisit when |
| --- | --- | --- |
| Hosting providers (API host, DB, storage, dump storage, monitor) | Closed: static host by V1, the rest by stories 4.1 and 11.7; production uses the same providers (AD-23) | — |
| Host-enforced conditional promotion | Not needed: `deploy-site` runs are serialized and the deploy job refuses older versions (AD-10) | Never, unless runs stop being serialized |
| NFR-PUB-1 final value (OQ-2) | Closed 2026-12-09: non-gating ~5-minute expectation (PRD) | — |
| Version-skew mitigation (client navigation across a deployment switch) | Full reload on a chunk-load error | Story 9.15 |
| Caching the Next.js build cache in CI | May contain content | Only if `deploy-site` duration becomes a problem and the cache is proven content-free |
| JS budget number | Measurement-first. Set 2026-11-28 from SP-F2 LOCAL lab data: ≤ 160,835 B offline gzip-6 (AD-17 Results), a gate of every release since story 19.2 | Any Next.js or React upgrade (baseline review) |
| CSP delivery mechanism | Closed: option B, on the real host since story 9.15 (AD-12, AD-17) | — |
| Rich-text inline images | Closed by stories 15.1 and 15.2 (AD-16, AD-18, AD-24) | — |
| TOTP replay mechanism | Decided: our (user, factor, keyed code digest) claim (AD-14, story 7.1) | A stable Better Auth release with verified native single-use |
| Password hashing | Decided: Better Auth's default (AD-14) | — |
| Throttling thresholds | Framework defaults (AD-14) | Real evidence of a problem |
| WebAuthn / passkeys | Optional phishing-resistant upgrade | After MVP, Launch or later |
| Error tracking service | Default logs only | After the MVP |
| i18n library | Requirements small | String volume or ICU message needs grow |
| L2 host cookie redirect | L1 baseline | SP-7 fails or a meaningful benefit appears |
| Locale/theme preference storage (cookie vs localStorage) | Must be decided together | Implementation of FE-3 / PB-12 scripts |
| Repository visibility option (main repo public vs curated public repo) | Closed: this repository is public and stays public (Owner, 2026-12-30). The history audit passed on 2026-12-28 (19.2) | — |
| Node 24 / PostgreSQL 17 production fallback | Targets unchanged; PostgreSQL 17 left CI 2026-12-16 (AD-3) | Hosting constraints in V1; restore the PostgreSQL 17 CI job first |
| TypeScript 7 | Tooling incompatible | typescript-eslint and Next.js support it |
| AVIF variants | Encoding cost on small CPUs | SP-M2 shows it is affordable |
| Public media bucket | Media in builds is baseline | Build size or latency with realistic media becomes a problem at Launch |
| Final media limits and variant widths/quality | Set by story 15.1 (AD-16): 10 MiB, 40 MP, five widths, WebP quality 90 for the master and 80 for variants | Real content at Launch looks wrong or builds grow too large |
| Cache Components in `apps/cms` | Little benefit for one user | After MVP, and only together with the CMS CSP decision (nonce CSP is incompatible with Partial Prerendering) |
| ESLint vs Biome, formatting | Not architecture-critical | Implementation start |
| Testcontainers vs CI PostgreSQL service | Both meet real-DB testing | Testing-infrastructure decision |
| Turborepo | No proven need | Actual CI/build needs |
| Unpublish/Delete | Moved to Launch, before real production publication (Simplification 2) | Story 12.1 |
| Web credential management (password, TOTP, backup codes in the CMS) | CLI-only is enough for one Owner (AD-14) | After Launch |
| Idle session timeout and step-up re-authentication | Fixed 12 h sessions; no sensitive web operation left (AD-14) | After Launch, if web credential management arrives |
| Security alert emails, anomaly detection | Logs only (AD-14) | After Launch |
| Automatic publication catch-up (scheduled runs, retries) | Status, Rebuild site and GitHub notifications suffice (AD-10, AD-11) | Repeated real misses |
| Ordinary media deletion, orphan clean-up of `ready` assets | Unreferenced private assets are harmless (AD-16) | After Launch |
| Slug change with per-item redirects | Slugs frozen (AD-8) | After Launch |
| Separate Case Study and Public ADR types, global ADR numbering, independently published Experience entries | Project sections and the Profile Singleton cover the public experience (AD-4) | After Launch, only on a real need |
| Schedule | Estimates are not commitments; roadmap in `simplification-proposal-2026-12-09.md` §5 | Milestone reviews |

### MVP capacity rule (D2; floors restated 2026-11-07)

Implementation Planning estimates the true critical path; the ~2-month target is not guaranteed. An unrealistic target is reported as a schedule or capacity trade-off, never resolved by reducing mandatory security or reliability.

- **Never silently cut (floors, restated 2026-12-09):** mandatory MFA and server-side authorization (AD-14, AD-15); CSRF protection, session revocation, rate limiting, TOTP replay protection and atomic backup-code consumption (AD-14); public-only builds and historical deployment protection (AD-12); publication: transactional publish, serialized deployments that never let a stale artifact replace a newer release, failures detected and shown (including a failed dispatch) with one-click Rebuild site, visibility confirmed against the deployed version, verified removal and the manual emergency takedown with its drill before NDA-sensitive content (AD-10, AD-11); public availability independent of the API, checked (NFR-REL-1, AD-1); backups with independent failure alerting (AD-21, AD-22); the NDA rule in Publish, the export and the image route, which replaced the MVP block (AD-9).
- **Approved simplifications:** Simplification 2 (2026-12-09) applied the capacity rule; further cuts follow the same rule.
- **Hosts:** a deployment-isolation or removal requirement is never weakened because a host lacks a capability; such a host fails V1 (AD-12, AD-23).


## Owner Decisions (Finalize)

D1–D9 were decided at Finalize from the triage (`reviews/triage.md`); E1–E3 were closed on 2026-11-07 and the Simplification was approved by the Owner on 2026-11-07 (decision record `.working/simplification-2026-11-07.md`). Superseded entries are kept for history; the active rules are in the ADs. All are recorded in the memlog.

| # | Decision outcome | ADs |
| --- | --- | --- |
| D1 | Approved with verification conditions retained: PB-9 evidence model, exposure and NDA audit records, per-asset media keys and orphan cleanup, design-token ownership, release snapshot frozen at dequeue, BK-INV, DM-7 amended (`edit_version` = Working Copy only); one state machine and transition function, executor reports events, contract support window, recursive `effectiveSensitivity()`. **Partly superseded 2026-11-07** (Simplification): the evidence model, exposure records, snapshot at dequeue, BK-INV, DM-7 amendment, state machine, executor events and contract support window are gone; per-asset media keys, token ownership and `effectiveSensitivity()` stand | AD-1, AD-3..AD-5, AD-8..AD-17, AD-20..AD-24, Conventions |
| D2 | Approved: never-cut floors, simplify-first examples, no isolation weakening for hosts lacking APIs; 2-month target not guaranteed (MVP capacity rule). **Floors restated 2026-11-07** (Simplification G) | Deferred, AD-3, AD-12, AD-13, AD-21, AD-23 |
| D3 | Approved: finalize with OQ-2 unresolved (open), tracked as PRD-H6; ~1-minute target never claimed achieved. Gate moved from SP-1 to V2 on 2026-11-07 | AD-10, V2, Deferred |
| D4 | Approved: conservative NDA gate kept; FR-35 reworded to match (PRD-H7, 2026-12-23) | AD-9 |
| D5 | Approved (amended): renderer-version awareness and disclosure; no cross-version parity claim; publication verification uses the exact frozen release identity. **Amended 2026-11-07:** a "CMS commit differs from site commit" notice; parity at one commit | AD-13 |
| D6 | Approved: two validation tiers (Save safe-but-incomplete, Publish complete-and-consistent) | AD-6, Conventions |
| D7 | Approved conditionally: Delete is a guarded DB operation outside the queue only when it cannot affect the served site or an in-flight publication; never a shortcut around Unpublish. **Simplified 2026-11-07:** refused while references need the item; no in-flight concept | AD-4 |
| D8 | Approved: backup code starts restricted recovery; expired session needs password + TOTP; Save retries only after a fully authenticated session | AD-5, AD-14 |
| D9 | Approved (amended): layered throttling without weaponizable account lockout; 50 failed MFA/day is an alert threshold only; thresholds provisional until SP-A3 | AD-14, SP-A3 |
| E1 | Approved 2026-11-07: `edit_version` separate from `working_generation`; 412 `working_copy_replaced`. **Superseded 2026-11-07** by the Simplification: ETag = (`db_epoch`, `edit_version`) | AD-4, AD-5 |
| E2 | Approved 2026-11-07 (provisional): rollback window of the current + two previous Live code refs, rebuilt against current Live content; contract support window. **Superseded 2026-11-07** by the Simplification: conventional rollback | AD-24 |
| UX-H9 / UX-H7 | Approved 2026-11-07: UX-H9 for `working_copy_replaced`; UX-H7 extended to queue, repair, code rollback and uncertain outcomes. **Superseded 2026-11-07:** UX-H9 simplified to one 412 with a reason; UX-H7 replaced by removal states and NDA authorized-vs-visible (Open Handoffs) | AD-5, AD-11 |
| E3 | Approved 2026-11-07 (strengthened): `lease_epoch`, lane-wide `promotion_fence`, H-FENCE-1, repair supersession. **Superseded 2026-11-07** by the Simplification: best-effort checks + post-promotion detection | AD-10, AD-11, AD-12 |
| Simplification 2 | **Approved by the Owner 2026-12-09** (`../simplification-proposal-2026-12-09.md`, Owner approval section). D1 publication: one serialized `deploy-site` workflow, status, Rebuild site, no automatic catch-up, NFR-PUB-1 non-gating. D2 auth: CLI-only credential management, one MFA stamp, backup code as an ordinary second factor, fixed 12 h sessions, no step-up or `security_event` table. D3: static CMS served by the API. D4: Project with case-study and ADR sections, Profile Singleton, Markdown subset, no media deletion in v1, flat revision-bound NDA approval, frozen slugs. D5: 27-story backlog and the lighter workflow. Supersedes D8 and parts of D9, the 2026-11-07 publication catch-up design, UX-H2, UX-H6 and PRD-H4 | AD-1, AD-4, AD-7..AD-18, AD-20..AD-24, Conventions, Gates, Deferred |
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
| PRD-H4 | superseded 2026-12-09 | — | Global ADR numbering replaced by per-Project numbering (Simplification 2, AD-8) | — | — | — |
| PRD-H5 | superseded 2026-11-07 | — | Superseded by the PRD-FR37 amendment | — | — | — |
| PRD-H6 | landed 2026-12-09 | `bmad-prd` Update | NFR-PUB-1 revised to a non-gating ~5-minute expectation after V2 (decision-ladder rung 2) | — | — | — |
| PRD-H7 | landed 2026-12-23 (story 16.1) | Story 16.1 | Sensitive-to-Personal transition vs FR-35: the Owner approved the exact FR-35 wording | Launch | Story 16.1 | NDA checklist |
| PRD-H8 | approved; in the 2026-11-07 PRD Update | `bmad-prd` Update | FR-12 no-JS locale behaviour: with JavaScript disabled, a stored Ukrainian preference falls back to English; documented as an approved limitation (PB-12) | MVP | Locale routing (SP-7) | Workstream: locale routing |
| PRD-H9 | approved; in the 2026-11-07 PRD Update | `bmad-prd` Update | Auth uses Better Auth inside our API rather than a hosted identity provider, with the reasons, conditional on the AU-1 gate (SP-A3 go/no-go) | Before auth-sensitive implementation (MVP) | Auth integration stories | None directly; SP-A3 blocks auth-sensitive implementation |
| Conditional PRD | landed 2026-12-09 (as PRD-H6) | — | — | — | — | — |
| UX-H5 | replaced 2026-12-09 | EXPERIENCE.md change note | Visibility states per AD-11 (Live / Not yet deployed / Deploying / Deployment failed + Rebuild site / Status unavailable) | MVP | Story 9.12 | — |
| UX-H7 | replaced 2026-12-09 | EXPERIENCE.md change note | Removal states: Removal verified (date) / Removal failed — act now with the emergency-takedown link (AD-11); the MVP backend block (409) was replaced by the checklist in 16.1 | Launch | Stories 12.1, 16.1 | — |
| UX-H4 | simplified 2026-11-07; in the 2026-11-07 UX Update | `bmad-ux` Update | Reduced to the removal status on the Unpublish flow (states per UX-H7); no Publishing blocking matrix | Only if Unpublish ships in MVP; otherwise Launch | Unpublish UI | Unpublish workstream at its milestone |
| UX-H9 | simplified 2026-11-07; in the 2026-11-07 UX Update | `bmad-ux` Update | One 412 with a reason (`saved_elsewhere`, `published`, `discarded`, `unpublished`, `restored`): keep local edits; never auto-retry; explicit Owner choice; reload only without unsaved edits (AD-5) | MVP | Editor Save and conflict handling | Workstream: MVP editor conflict UI |
| UX-H6 | superseded 2026-12-09 | EXPERIENCE.md change note | Auth surfaces reduced to sign-in (password, then TOTP or backup code) and sign-out; enrolment, recovery, step-up, session list and the re-authentication dialog are not built (AD-14) | MVP | Story 8.1 | — |
| UX-H8 | approved; in the 2026-11-07 UX Update | `bmad-ux` Update | MVP Preview failure states and Save-time format-validation display (D6); Launch media upload progress and failure | Preview failure and format errors: MVP. Media: Launch | Preview; editor Save; media upload | Workstreams: MVP Preview and editor; Launch media |
| UX-H1 | landed 2026-12-23 (story 16.1) | Story 16.1 | Publish Review NDA section for the whole item, its images included; eight-item checklist unchanged | Launch | Story 16.1 | — |
| UX-H2 | superseded 2026-12-09 | — | No item parents (AD-4) | — | — | — |
| UX-H3 | tracked; in the 2026-11-07 UX Update | `bmad-ux` Update | Reconcile DESIGN.md ADR-row / evidence-bus visuals with EXPERIENCE.md authored-only evidence rows (the only DESIGN.md visual change) | Launch | Evidence board UI | Workstream: evidence board (Launch) |
