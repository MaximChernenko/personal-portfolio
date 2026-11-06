---
title: "Data model round 2: proposal for review"
status: "Parts A1-A4, B (except parent rule), C1/C3/C5, D1-D4, E1-E5, F, G1-G3, H, I-1..I-4 approved 2026-11-06 (memlog DM-5..DM-15). Open: C2, C4, slug deletion, E6, I-5, G4/I-6, proposed in Part J"
updated: 2026-11-06
builds_on: DM-1 B, DM-2 B (conceptual), DM-3 B, DM-4 C
---

# Data model round 2: proposal for review

This is a working document for review. The memlog records what gets approved, and the spine is distilled from the memlog at Finalize. Table and column names are illustrative. The invariants, ownership and placement rules are what is being proposed. Exact DDL is implementation work.

Notation: **L** = live revision pointer, **W** = working copy, **P** = ever published (`first_published_at` is set).

---

## Part A — Answers to the open clarifications from round 1

### A1. Refinement: store the working copy on the item row (refines DM-2)

Round 1 drew the working copy as its own table with `item_id` as primary key. I propose storing it instead as nullable columns on `content_item`: `wc_body`, `wc_governance…`, `wc_saved_at` and `wc_saved_from`.

Why this is better:

- **Lifecycle invariants become plain `CHECK` constraints.** Rules that span the live pointer and the working copy sit in one row, so the database can enforce them without triggers. For example, "an item with no live revision always has a working copy" becomes `CHECK (live_revision_id IS NOT NULL OR wc_body IS NOT NULL)`.
- **Content State becomes a `STORED GENERATED` column computed by PostgreSQL from those facts.** It is still derived, as you required: no code can write it, only the facts it is computed from. Unlike a view, it can also be indexed.
- **One row lock covers both.** `SELECT … FOR UPDATE` on the item locks its working copy too, so nothing can slip between them.
- **"At most one working copy per item" is structural.** A row has only one set of columns.

The cost is a wider item row, which doesn't matter at a few dozen items.

### A2. Lifecycle facts, invariants and transitions (DM-2)

| Content State | L | W | P |
|---|---|---|---|
| Draft (never published) | null | present | false |
| Published | set | absent | true |
| Published with Pending Changes | set | present | true |
| Unpublished | null | present | true |

Invariants enforced by the database:

- **LC-1:** `L IS NOT NULL OR W IS NOT NULL`. An item is never without content.
- **LC-2:** `L IS NULL OR P`. A live item has been published.
- **LC-3:** Content State is a generated column over (L, W, P). It is never written directly.
- **LC-4:** Published revisions never change. A `BEFORE UPDATE` trigger raises an error, and the API's database role is not granted `UPDATE`. The only `DELETE` path is the permanent Delete of the whole item.

Transitions. Every one runs in a single transaction that locks the item first and checks and increments `edit_version` (A3):

| Operation | Allowed from | Effect on facts |
|---|---|---|
| Create + Save | — | INSERT item with W set and `edit_version` = 1 |
| Save | Draft, Pending, Unpublished | Replace W |
| Save (first edit after Publish) | Published | Set W, which creates Pending Changes |
| Publish | Draft, Pending, Unpublished | Insert a candidate revision from W. *When L moves and when W is cleared is decided in the publishing step* (see Part H). The rule fixed here: **W is cleared only once the new revision is confirmed Live**, so a failed publish keeps the Draft or Pending Changes (FR-29) |
| Discard Pending Changes | Pending only | Clear W. LC-1 makes Discard on a Draft or Unpublished item impossible at the database level |
| Unpublish | Published | Copy the live revision's body and governance into W, then set L to null |
| Unpublish | Pending | Set L to null and keep W, which becomes the current content (PRD table) |
| Republish | Unpublished | Same as Publish. The slug is reused unless explicitly changed (D3) |
| Delete | Draft, Unpublished, with no inbound references | DELETE the item. Its revisions, outgoing references and NDA confirmations cascade |
| Unpublish or Delete | Singleton | Rejected by the API (409) and covered by tests. A Singleton is unique per type: partial unique index on `content_item(type)` for Singleton types |

**Retention.** Every Published Revision is kept for the item's lifetime, with no history UI. They are needed to link NDA confirmations (FR-37) and for audit. Delete removes them, because Delete is permanent by definition. Revisions are never rendered except the live one. There is no rollback feature.

### A3. Concurrency details (DM-4)

**The token lives on the item, not the working copy.** `content_item.edit_version` (bigint) increases on *every* mutation of the item: Save, Publish request, Discard, Unpublish and Delete. The HTTP ETag is derived from it.

1. **First working copy after Publish, with two competing tabs.** Both tabs loaded the Published item at `edit_version` 7 and both Save with `If-Match: "7"`. Each transaction starts with `SELECT … FROM content_item WHERE id = $1 FOR UPDATE`, so the second waits for the first. The first sees 7, writes W, sets the version to 8 and commits. The second then sees 8 ≠ 7 and gets **412**. There is no window where both succeed, and no special "create" code path.
2. **Status codes.**

   | Status | When |
   |---|---|
   | **412 Precondition Failed** | The `If-Match` token is stale |
   | **428 Precondition Required** | A mutating item request arrives without `If-Match`. This stops any client from falling back to last-write-wins by accident |
   | **409 Conflict** | The request conflicts with a business rule, regardless of version. Examples: parent not live, Published Dependants exist, the item is still referenced, the action is unavailable for a Singleton, or a publication is already in flight |
   | **422 Unprocessable Content** | Validation failure, such as missing required English fields or a bad format |

   Error bodies use the RFC 9457 problem-details shape with a stable machine `code`. The 412 body carries `saved_at` and `saved_from` for the UX conflict banner.
3. **Publish detects changes made after review.** The Publish Review dialog is opened at a known `edit_version`, and Publish sends it in `If-Match`. Any Save, Discard or other mutation since then has incremented the version, so Publish returns 412 and the CMS says the item changed since you reviewed it. **Publish never takes content from the request.** The server builds the revision from the persisted W at that version, so unsaved or unseen content cannot be published.
4. **Lock ordering, deadlocks and uniqueness backstops.**
   - **One rule:** an operation first computes its full lock set (the item, its ancestors, and the items its W references), then acquires row locks in **ascending `content_item.id` order**. The target item is locked `FOR UPDATE`; ancestors and reference targets `FOR SHARE`. When every transaction locks in the same global order, two of them cannot wait on each other in a cycle, so they cannot deadlock.
   - **Parent-check operations read without locking.** Unpublish and Delete only *read* dependants and inbound references. MVCC reads don't block, and a concurrent child publish that holds `FOR SHARE` on the parent makes the parent's `FOR UPDATE` wait until the child has committed. The parent then sees the child as published and blocks correctly.
   - **Safety net:** a short `lock_timeout`. PostgreSQL's deadlock detector stays as a last resort. Both map to a retryable 503 with a stable code.
   - **Uniqueness backstops**, so that even a logic bug cannot create duplicates:
     - the Singleton partial unique index;
     - `UNIQUE (type, slug)` on the slug registry (D3);
     - `UNIQUE (item_id, revision_no)` on `published_revision`;
     - a partial unique index allowing **one in-flight publication per item** (Part H);
     - `UNIQUE (published_revision_id)` on `nda_confirmation`.

### A4. Schema and translation-rule changes versus immutable revisions (DM-3)

- **SV-1:** Every body, in W and in every revision, carries a `schema_version` per content type.
- **SV-2:** Published revisions are **never rewritten** to match a new schema. `packages/contracts` keeps a small chain of pure *upgrade functions* (v1→v2→v3). Reading an old body runs it up to the current shape in memory only.
- **SV-3: A revision keeps the localization meaning it was published with.** Its stored `available_locales` stays authoritative for sitemaps, alternate-language links and fallback. Tier metadata is versioned with the schema, so an old revision is judged by the rules it was published under.
- **SV-4: A rule change affects the *next* Publish, never the current live page.** If a field moves from Tier-2 to Tier-1, the Translation Status Indicator (which evaluates against current rules) starts flagging items that need a Ukrainian value. Nothing already live changes language until it is republished.
- **SV-5:** An upgrade function may be deleted only when a query proves that no W or live revision still uses that `schema_version`.
- **SV-6:** The same versioning applies to the NDA checklist. Each confirmation stores the checklist version it confirmed, so rewording the checklist later doesn't change what an old confirmation meant.

---

## Part B — Entity map and data placement

Content types: **Profile** (Singleton), **Homepage** (Singleton), **Experience Entry**, **Project**, **Case Study**, **Public ADR**. A **Media Asset** is a library object, not a content item: it has no Draft or Publish lifecycle of its own (Part F).

```text
content_item (supertype: id, type, lifecycle facts, W, edit_version, live_slug)
 ├─ project            (item_id PK/FK)
 ├─ case_study         (item_id PK/FK, project_id FK → project, immutable)
 ├─ public_adr         (item_id PK/FK, parent_project_id | parent_case_study_id — exactly one, immutable; adr_number)
 ├─ experience_entry   (item_id PK/FK)
 ├─ profile            (Singleton, no subtype table needed)
 └─ homepage           (Singleton, no subtype table needed)
published_revision     (id, item_id FK, revision_no, body, governance snapshot, derived facts, published_at)
content_reference      (current reference sets: from W and from the live revision; Part C)
slug_registry          (every slug ever published, per type; Part D)
media_asset            (immutable files; Part F)
publication            (publish operations and their status; Part H)
nda_confirmation       (one per revision that went live as NDA-sensitive; Part E)
```

Placement rule (from DM-1): a fact is relational if the database must enforce it or other items depend on it.

| Category | What | Where | Mutability |
|---|---|---|---|
| **Item-level metadata** | id, type, created_at, first_published_at, edit_version, L, live_slug | `content_item` | Mutable by lifecycle operations only |
| **Relational subtype fields** | Case Study → Project; Public ADR → one parent; adr_number | Subtype tables | **Immutable after creation** (B1) |
| **Governance metadata** | slug, Evidence Label / Case Study Class, own NDA flag | W columns, snapshotted into each revision | Editable in W; frozen in the revision |
| **Derived at publish** | `available_locales`, `nda_sensitive_effective`, `schema_version`, `revision_no` | Revision columns | Immutable |
| **Editorial content** | All text, lists, Key decisions, Evidence rows, Skills, Education, Employer Disclosure and descriptor, Project period, media usages with alt text | JSONB `body` (W and revision) | Editable in W; frozen in the revision |
| **References for protection** | Which items and media a body points to | `content_reference` (Part C) | Rebuilt on each Save (W set) and each Live (live set) |

**B1. The parent is fixed at creation.** The PRD never asks to move a Case Study or ADR to another parent. Allowing it would complicate redirects, NDA inheritance and dependant checks. To move one, create a new item.

**Governance is snapshotted, not referenced.** The revision stores its own copy of the label, class, NDA flag and slug, so editing W can never change what a live revision says.

---

## Part C — References and why published meaning can't drift

- **C1:** References inside bodies are stored as **item or asset IDs**, never as slugs or URLs. Examples: Homepage featured items, a Key decision's link to an ADR, media usages. URLs are computed at render time, so slug changes never break a reference.
- **C2: A reference points to an item, not to a revision.** Rendering resolves the target's *current live revision*. If a featured Project improves its title, the Homepage shows the new title without being republished. This is deliberate. The alternative, pinning to a revision, would show stale titles or require cascading republishes.
- **C3: The live graph is always closed.** Publishing a revision requires every item it references, and its parent, to be live. A target cannot be Unpublished while any *live* revision references it (FR-31). So a live page never links to something that isn't live.
- **C4:** `content_reference` holds two *current* sets, not history:
  - `slot = 'working'`: references from W, replaced on each Save;
  - `slot = 'live'`: references from the live revision, replaced when a revision becomes Live.

  Targets are foreign keys with `ON DELETE RESTRICT`, so **the database itself blocks deleting a referenced item or asset** (FR-32, FR-33). Unpublish protection queries the `live` set (FR-31). Historical revisions keep their IDs inside their bodies but are not indexed. They are never rendered, so they must not block Deletes forever.
- **C5:** Media files are immutable (Part F). A published image can't change under a live page; replacing an image means referencing a new asset.

Together these mean later edits cannot change the meaning of published content:
- The revision's own text and governance are frozen.
- Its references always resolve to live items.
- Its images are immutable files.

---

## Part D — Slugs and redirects

- **D1: One slug per item, not localized.** It is lowercase ASCII kebab-case, and the locale lives in the path prefix (the URL scheme is decided in the routing step). Localized slugs would double the redirect matrix for little benefit.
- **D2:** The slug is governance metadata. It is edited in W and takes effect when the revision goes Live (FR-4).
- **D3: Slug registry.** `slug_registry(type, slug, item_id, first_live_at)` has `UNIQUE (type, slug)` and gains a row whenever an item goes Live under a new slug.
  - **A published slug is never reassigned to another item**, even after Delete. The registry row keeps the slug reserved, so a reused slug can never hijack an old redirect.
  - The item's canonical URL is its `live_slug`. Every other registry row for the same item is a permanent redirect target, in every locale (FR-4).
  - Uniqueness per *type* (not per parent) keeps this correct whatever URL nesting the routing step chooses.
  - *Open detail:* what a deleted item's old URLs return, 404 or 410. The PRD only requires not-found.
- **D4: Slugs in the MVP,** where the Slug field ships only at Launch. The slug is generated from the English title on first publish and never changes automatically afterwards. This is a product decision to confirm (Part I).

---

## Part E — NDA-sensitive metadata and inheritance

- **E1: Own flags.**
  - Project: Owner-marked. Locked to true while its Evidence Label is Commercial.
  - Experience Entry: Owner-marked.
  - Case Study: Class Commercial ⇒ sensitive.

  Database rule on W and each revision: `CHECK (label <> 'commercial' OR nda_own)`.
- **E2: Effective sensitivity** = own flag, OR Commercial class, OR the parent's effective sensitivity (recursively: ADR → Case Study → Project). For the parent, the rule uses **the live revision OR the working copy, whichever is more sensitive**, so a protection is never weakened by an unpublished edit.
- **E3: Conservative publish rule.** The checklist is required if *the revision being published* **or** *the currently live revision* is effectively sensitive. Removing sensitivity (Commercial → Personal, or unticking the flag) therefore needs one last confirmed checklist, matching UX: "changing the Evidence Label never removes NDA safeguards".
- **E4:** Each revision stores `nda_sensitive_effective`. `nda_confirmation(published_revision_id UNIQUE, confirmed_at, checklist_version, …)` is written **only when that revision is confirmed Live** (FR-37). It is never copied to a later revision.
- **E5:** Media has no flag of its own; it is covered by the checklist of the content that uses it (FR-35).
- **E6: LR-4 support.** If a parent becomes sensitive after its children went live, those children's live revisions have no confirmation. A query lists "live, effectively sensitive, unconfirmed" items for the Overview, as UX specifies. The children are not republished automatically.
- **E7:** Experience Entry sensitivity is independent. Publishing the Profile or another entry never triggers the checklist (FR-35).

---

## Part F — Media

- **F1:** `media_asset` records the storage key, MIME type, byte size, pixel dimensions, a content hash and upload time. **The file is immutable**; replacing an image means uploading a new asset.
- **F2: Usage metadata lives at the usage site,** in the referencing body: alt text per locale, the decorative flag and the Illustrative label. Alt text follows the Tier of the content it supports (FR-33), and one asset can carry different alt text in different contexts.
- **F3:** Delete is blocked while any `working` or `live` reference exists (foreign key `RESTRICT`). Unused uploads can be deleted.
- **F4: Implication for the media step.** A file referenced only by drafts must not be publicly reachable (FR-19). Public delivery therefore covers only assets referenced by live revisions. Storage and delivery are decided in the media step.

---

## Part G — Key decisions and Public ADRs

- **G1: A Key decision is embedded in the Case Study body** as an ordered array: `{ id (stable UUID), title, rationale, adr_item_id? }`. It has no URL and no lifecycle, so it doesn't need its own table. A link to an ADR is indexed in `content_reference` with `kind = 'decision_adr'`, so C3 applies: an ADR can't be unpublished while a live decision links to it.
- **G2: A Public ADR is a content item** with its own URL and lifecycle. It has exactly one immutable parent (Project or Case Study), and all its content is Tier-2.
- **G3: ADR numbering.** A global sequence assigned **at first publish** and immutable afterwards ("ADR-007"). Drafts show "number assigned on publish", so deleted drafts leave no public gaps. "ADR n of m" among siblings is computed for display. *Alternatives:* numbering at creation (simpler, but deleted drafts leave gaps) or per-parent numbering (no stable global identity).
- **G4:** The Evidence board's ADR rows (a DESIGN vs EXPERIENCE tension) can be derived at render time from the decision links and published child ADRs. The model supports either reading. Flagged for confirmation, not decided here.

---

## Part H — Implications for Preview and publishing

- **H1: One render-model builder (proposed invariant).** A single pure function in shared code turns (an item's body, its resolved references, a locale) into the view model the public components render. Published delivery and Preview call the same function; only the source differs:
  - **Preview:** the previewed item from **W**, every other item from its live revision.
  - **Published delivery:** everything from live revisions.

  This is what makes FR-28's "Preview matches the published page" a structural property rather than a hope. Where the builder runs (API, web, or at publish time) is a publishing-step decision.
- **H2:** If the previewed item's parent or a referenced item isn't live, Preview still renders and the Preview bar warns that Publish will be blocked. This is a UX detail inside the existing bar, not a new screen.
- **H3: Preview of a Published item without W** returns "Nothing to preview", as UX specifies, and the API exposes this explicitly.
- **H4: A publication record** keeps operation status apart from Content State: `publication(id, item_id, candidate_revision_id, requested_edit_version, status: requested | live | failed, failure_code, requested_at, resolved_at)`, with a partial unique index allowing one `requested` row per item. It gives Publishing… and Publish failed (FR-29) a home, and gives retries an idempotency anchor.
- **H5: Directional, decided in the publishing step:**
  - L advances only when delivery is **confirmed Live**, never merely at database commit.
  - W is cleared at that same moment.
  - The NDA confirmation is written at that same moment.

  Until then the previous live revision stays authoritative for visitors. What Save and Discard do while a publication is in flight (UX OQ-2) is also decided there.

---

## Part I — Product decisions to confirm (Product Owner items, owned by you)

| # | Item | Proposal |
|---|---|---|
| I-1 | Project period (not in FR-24) | An optional Owner-authored month/year range in the Project body. The Work list sorts by it, with `first_published_at` as a hidden fallback |
| I-2 | Project Evidence Label options | Commercial or Personal only. Illustrative applies to examples *inside* content. Commercial ⇒ NDA-sensitive (the E1 CHECK) |
| I-3 | MVP slugs | Generated from the English title at first publish, then frozen; editable from Launch (D4) |
| I-4 | ADR numbering | Global, assigned at first publish (G3) |
| I-5 | Parent immutability | Fixed at creation (B1) |
| I-6 | Evidence board ADR rows | Derived from decision links and child ADRs (G4), or confirm with UX |

---

## Part J — Round 2b: proposed resolutions for the open items

### J1. C2 — When a published page may change because of another item

**What actually shows another item's content.** A public page often displays other items. In the approved UX:
- a Project page lists its live Case Studies and ADR ports;
- a Case Study shows its parent and its ADRs;
- the Homepage featured platform shows a Project's label, title, summary and ADR ports;
- the Homepage readout and the Profile page are built from Profile plus Experience Entries;
- the Work index lists every live Project;
- ADR sibling navigation lists sibling titles.

Most of these are *derived listings* that FR-8 and FR-11 require to stay current ("the parent lists its published Public ADRs"). Explicit references, such as featured items and decision → ADR links, are the minority.

| Criterion | **1. Dynamic** (resolve the target's current live revision) | **2. Pinned** (reference a specific revision) | **3. Item refs + resolved snapshots + dependency refresh** |
|---|---|---|---|
| Meaning of a revision | Its own text and governance are frozen; what it shows *from others* follows them | Fully frozen | Same as 1 at the content level; delivered pages are frozen until refreshed |
| Derived listings (FR-8, FR-11) | Natural | **Breaks:** a parent would need republishing whenever a child is published | Natural |
| Site-wide consistency | One truth per item | Homepage could show "old title" while the Project page shows the new one | One truth per item, once the refresh completes |
| NDA corrections (e.g. a summary is redacted) | Propagates immediately | **Hazard:** a pinned stale excerpt could keep showing redacted text | Propagates as part of the redacting Publish |
| NFR-REL-1 | Depends on delivery | Depends on delivery | Strong: delivered pages are durable artefacts |
| FR-29 | Only if delivery refreshes dependants before reporting Live | Simple, but forces cascading publications | Built in: Live is reported after the dependent set is refreshed |
| Invalidation | Needed anyway | Cascading republishes instead | Explicit dependency set |
| Complexity | Low | Medium–high (cascades) | Low *extra* complexity, because publishing must produce durable delivered pages anyway (AD-1 constraint) |

**Proposed rule (Option 1 semantics, delivered through Option 3's refresh; no separate snapshot system):**

- **PUB-REF-1:** An item's *own* content (revision body and governance) changes only through its own Publish.
- **PUB-REF-2:** Content a page displays *from other items* always reflects those items' current live revisions. This covers titles, summaries, labels, child listings, featured cards, ADR ports, the Work index and the Profile readout.
- **PUB-REF-3: A published page may change because of another item only as part of that other item's Publish or Unpublish.** That operation is reported Live only after **every delivered page that displays the item** reflects it (its *dependent page set*). If the refresh fails, the operation fails and the previous live state stays authoritative (FR-29).
- **PUB-REF-4:** The dependent page set is computed from relational facts, not discovered by crawling:
  - the item's own pages, in every available locale;
  - its parent's pages and its siblings' pages (sibling navigation);
  - items whose `live` reference set targets it;
  - collection pages that list its type (Work index, Profile, Homepage readout);
  - the sitemap.
- **For the publishing step:** whether the dependent set must switch *atomically* or may update page by page during the ~1-minute window. FR-29 forbids a *partially published item*; a short cross-page mix during Publishing… may be acceptable, but that is decided there.

### J2. C4 — Reference indexes and transactional consistency

**Three slots instead of two:** `working` (from W), `candidate` (from an in-flight publication's candidate revision) and `live` (from the live revision).

- The `candidate` slot is what lets a target's Unpublish or Delete see an in-flight dependency without holding database locks across an asynchronous publication.
- *Alternative:* no candidate slot, and re-check targets when the pointer advances. That is correct but fails late. The candidate slot fails early with a clear 409.

Every slot change happens **inside the same transaction as the lifecycle fact it mirrors**. Only the lifecycle functions in the API's content module write `content_reference`.

| Operation | Reference rows changed in the same transaction |
|---|---|
| Save | Replace the item's `working` rows with refs(new W) |
| Discard | Delete the item's `working` rows |
| Publish requested | Insert `candidate` rows from refs(candidate body) |
| Publish confirmed Live | Replace `live` rows with the candidate's rows; delete `candidate`; delete `working` (W cleared) |
| Publish failed | Delete `candidate` rows; `working` and `live` unchanged |
| Unpublish | Delete the item's `live` rows. If W was created from the live body, insert matching `working` rows |
| Delete | The item's outgoing rows cascade (source FK `ON DELETE CASCADE`). Inbound rows in any slot block it (target FK `ON DELETE RESTRICT`) |

Guards:

| Guard | Checks |
|---|---|
| Unpublish | No inbound `live` or `candidate` rows. No Published Dependants (parent foreign keys) |
| Delete | No inbound rows in any slot. The foreign key is the backstop; the API pre-checks to name each referencing item |
| Publish confirmation | Every target of the candidate rows is still live (`FOR SHARE` in id order) |

- **RI-1:** For every item and slot, the stored rows equal `refs()` of the corresponding body. `refs()` is one pure function in `contracts`. An integration test, and an optional admin consistency query, recompute and compare.

### J3. Slug reservations and Delete

- `slug_registry(type, slug, item_id NULL REFERENCES content_item ON DELETE SET NULL, first_live_at, released_at NULL)` with `UNIQUE (type, slug)`.
- **Delete leaves a tombstone:** `item_id` becomes NULL and `released_at` is set. The slug stays reserved for that type permanently. Choosing a reserved slug for another item is rejected with a clear message.
- **URL resolution:**
  1. no registry row → 404;
  2. tombstone → 404;
  3. item not live → 404;
  4. slug ≠ the item's `live_slug` → 301 to the canonical URL in the same locale;
  5. otherwise render.

  All non-live cases return the same not-found response the PRD requires (FR-4). 410 Gone is not used, so deleted, Unpublished and never-existing URLs all behave alike.
- *Alternative rejected:* releasing the slug on Delete. Old external links would then silently show a different item.

### J4. E6 — Parent governance change versus already-live dependants

**Definitions kept separate:**
- **Effective sensitivity** is a computed property of an item at a point in time.
- **A confirmation** is a record bound to one specific Published Revision.

**Problem:** a Personal Project with a live, unconfirmed Case Study is changed to Commercial and republished. The live Case Study becomes effectively sensitive without ever passing a checklist. LR-4 and the intent of FR-36 are broken.

| Option | Effect | Assessment |
|---|---|---|
| a. Overview listing only | Unconfirmed sensitive content goes live | Fails LR-4 |
| b. Block the parent's Publish until each dependant is handled separately | Needs a new per-dependant "confirm live revision" action or a forced republish of unchanged content | New UX action plus friction |
| **c. Extend the parent's checklist to the affected dependants** | Publish Review names each newly sensitive live dependant; the single checklist covers the parent and those dependants | One review, no cascading publications |
| d. Require Unpublishing the dependants first | Damages the live site | Disproportionate |
| e. Auto-Unpublish dependants | — | Forbidden by FR-31 (no automatic cascades) |

**Proposed: option c.**

- **NDA-6a:** At the publish gate, compute the **newly sensitive live dependants**: descendants whose *live* revision would become effectively sensitive given the candidate and has no confirmation.
- **NDA-6b:** If any exist, the NDA section of the Publish Review lists them by title, with links, above the same eight items. The checklist then covers the parent's candidate *and* each listed live revision. The Publish is blocked until it is confirmed, which is the same gate as FR-36.
- **NDA-6c:** At confirmed Live, one `nda_confirmation` row is written **per covered revision**:
  - `coverage = 'own'` for the revision this Publish made live;
  - `coverage = 'inherited'` for each dependant's existing live revision, with the same publication id.

  This answers "Is this live revision covered?" uniformly.
- **NDA-6d:** Nothing is carried over. When a dependant is later republished, it needs its own fresh checklist (FR-37).
- **NDA-6e:** The LR-4 Overview listing stays as a safety net for data created outside this gate (imports, migrations). It is computed from live revisions only.
- **Impact on other documents:**
  - **UX:** a "These live items become NDA-sensitive" block inside the existing Publish Review NDA section. This is an addition to the approved UX, needing a `bmad-ux` Update.
  - **PRD:** FR-37 clarification. A confirmation is linked to each Published Revision it covers: the one the Publish made live, or a live dependant newly made sensitive by it.

### J5. I-5 — Correcting a parent before first publish

- **Data model:** the parent columns (`case_study.project_id`; `public_adr` parent pair) may change **only while `content_item.first_published_at IS NULL`**.
  - A `BEFORE UPDATE` trigger rejects any change after first publish; the API returns 409.
  - The change is an item mutation: it checks and bumps `edit_version`, and locks the old and new parents `FOR SHARE` in id order.
  - An ADR may move between a Project and a Case Study parent; the exactly-one `CHECK` still holds.
- **Why it is cheap:** a never-published item has no slugs in the registry, no ADR number, no confirmations, no live references and no redirects. Effective sensitivity is simply recomputed.
- **UX gap:** today a child gets its parent from "New case study for this project" (Linked content), and the child editor shows the parent's *state*, not a parent selector. Exposing the correction needs a small UX addition: a parent field, editable only before first publish. That needs a `bmad-ux` Update.
- **Recommendation:** approve the data-level rule now. Until the UX update lands, the workaround is the existing one: delete the Draft and recreate it under the right parent.

### J6. G4 / I-6 — Evidence board and ADRs

- **EXPERIENCE.md is authoritative for behaviour:**
  - Evidence board rows are **authored**.
  - The type vocabulary is fixed: Repository, CI, Accessibility, Performance, Process.
  - "Missing evidence = no row".
- **ADRs are reached through three defined paths, each with its own purpose:**
  - Decision-item ADR ports: *why this decision*.
  - Related records: *everything linked to this item*.
  - Featured-platform ports.
- **Proposal:** no derived or automatic ADR rows on the Evidence board. Evidence row `type` is an enum of the five types only.
- **Tension to raise with UX, not resolve here:** DESIGN.md says "ADR rows carry a 3px `data` inset and a connector stub", and the Decision item's "data bus joins linked rows to the evidence board". Neither matches EXPERIENCE.md's vocabulary. Raise it for a `bmad-ux` Update; Architecture changes nothing in the UX.
