---
title: "Learning Explainer: Portfolio CMS architecture"
audience: "The Owner: an experienced React/TypeScript engineer with a client-side SPA background, expanding into full-stack. Backend and database are the main learning track; Next.js is a second one (no production Next.js experience assumed)"
status: in-progress
updated: 2026-11-07
companion_of: architecture-portfolio-cms.md
---

# Learning Explainer: Portfolio CMS architecture

> **Superseded in part (2026-11-07):** sections on the publication lane, promotion fencing, the reconciler/repair, the Working Copy generation and the code rollback window were superseded by the Owner-approved Simplification of 2026-11-07. See the spine's Owner Decisions (Simplification) and AD-10/AD-11; kept here as history.

This document explains the reasoning behind the architecture spine. The spine says *what* is decided; this says *why*, what else was possible, how each choice fails, and what it costs to run. It grows one section per approved decision. Minor decisions are not explained here.

Each section ends with **Interview angles**: concepts and questions this decision prepares you to discuss.

---

## AD-1 — System shape: a web app and a separate API that alone owns the database

**Approved 2026-11-06.**

### The problem

Four requirements pull against each other:

- **Public pages must survive backend outages** (NFR-REL-1). A visitor must never need the API or database to be up.
- **Preview must use the real public components** (FR-28), but only for you, and never from a cache.
- **Publishing must go live in about a minute** (NFR-PUB-1), and the CMS must tell *requested* apart from *live* (FR-29).
- **The backend is a learning goal**, and the PRD names "frontend gravity" as a risk: effort drifting back to the comfortable frontend.

### The options

| | Shape | Strength | Weakness |
|---|---|---|---|
| A | One full-stack app: pages, admin, API routes and database in one deployable | Cheapest, simplest, Preview is trivial | The backend hides inside a frontend framework's conventions; public code shares a process with admin writes |
| **B** | **Web app (public + admin UI + Preview) and a separate Node API that alone touches the database** | **Clear boundary, least privilege, outage independence you can demonstrate** | **Two deployables; auth between them; Preview needs a fetch from the API** |
| C | Static files on a CDN, rebuilt per publish, plus admin app and API | Strongest outage independence | Preview needs a second renderer; a full rebuild per publish strains the 1-minute target; three deployables |

### Why B

- **The boundary is the learning.** In B you design an HTTP API, own sessions and MFA, write transactions and migrations, and run a publish job, all outside a frontend framework. In A these exist but blur into "server code in the frontend".
- **Single data owner.** Only the API holds database credentials. The web app talks to the API. This is the *database-per-service* rule from service design, applied to two units: when one codebase owns the schema, a schema change cannot silently break another.
- **Least privilege.** Public rendering never holds credentials that can write content. A bug in a public page cannot corrupt the CMS.
- **Separate failure domains.** The API and database can be down, asleep on a free tier, or mid-deploy without visitors noticing, provided published content is delivered without them (see the constraint below).
- **Cheap reversal.** If B proved too heavy, a lean API can be folded into the web app's route handlers. Extracting an API from a grown monolith is much harder. B keeps more options open.

### The constraint you added

"Public page views must not require a live API or database, and ordinary framework caching is not sufficient evidence." This matters because framework caches can be lost: on a restart, a redeploy, or an eviction. If the next request then needs the API to rebuild a page while the API is down, the page fails. The publishing step must therefore pick a delivery mechanism with a *durable* copy of published content, and the test plan must include restarts and empty caches while the API is stopped.

### Failure scenarios to keep in mind

| Scenario | Expected behaviour under B |
|---|---|
| API asleep on a free tier, visitor arrives | Page served; the API is not on the visitor path |
| API down, you click Publish | Publish fails visibly on the item; live site unchanged (FR-29) |
| Web app restarts while API is down | Must still serve published pages; this is what the publishing step must guarantee |
| Web app and API deployed at different versions | Mismatched request shapes; mitigated by a shared contracts package and contract tests |

### Operational cost

Two things to deploy, monitor and keep in version step, instead of one. Free tiers usually sleep idle services, which only slows your own CMS sessions.

### Interview angles

- *Why separate the API if you're the only user?* Learning goal, least privilege, independent failure domains, and a demonstrable outage test, weighed against two deployables.
- *What is a "data owner"?* One service owns a table set; everyone else goes through its API. Prevents shared-schema coupling.
- *Read path versus write path.* Visitors read published content; only you write. Designing them separately is a lightweight form of CQRS (command–query responsibility segregation), without the heavy machinery.
- *Blast radius.* What breaks when each part fails, and how you'd prove it.

---

## Stack — Next.js, Fastify, Kysely, and a monorepo with shared contracts

**Approved 2026-11-06** (S1–S4). Exact versions are revalidated when implementation starts.

### 1. Why Next.js, and what changes compared to a React SPA

In an SPA, the server sends an empty HTML shell and a JavaScript bundle; the browser fetches data and renders everything. Next.js with the App Router moves much of that work to the server. Five ideas carry most of the difference.

**Server Components are the default.** A component in the `app/` directory runs on the server unless its file starts with `"use client"`. It can `await` data directly (no `useEffect` fetching), and its code never reaches the browser. Only components marked `"use client"` (and what they import) are bundled for the browser and hydrated. For this portfolio that matters twice: public pages can ship very little JavaScript (NFR-PERF-4), and CMS code can be kept out of public bundles by route structure (NFR-PERF-3).

**The Server/Client boundary is a serialization boundary.** A Server Component can render a Client Component and pass it props, but only serializable ones (no functions, no class instances). Think of it as an API between two programs that happen to share a file tree. Most bugs for SPA engineers come from forgetting which side a piece of code runs on, for example reading `window` in a Server Component, or importing a server-only module (with secrets) from client code. Next.js provides a `server-only` marker package to make the second mistake a build error.

**Rendering happens at different times.** A route can be:
- *prerendered at build time* (static generation),
- *rendered on each request* (dynamic rendering, needed when a page reads cookies or headers),
- or *prerendered and later regenerated* when told the data changed (on-demand revalidation).

Next.js chooses partly from what your code touches; reading `cookies()` makes a route dynamic. Our publishing step decides which mode public pages use, and Preview will almost certainly be request-time (Draft Mode).

**Caching is layered, and that is why we don't trust it for outages.** Next.js can cache fetch results, rendered page output, and client-side navigations, and it ships a newer "Cache Components" model. These caches are performance tools. They can be emptied by a redeploy, a restart, or eviction. AD-1's constraint means a visitor's page must not depend on the API even when those caches are empty, so the publishing step designs a *durable* published-content source and tests it with the API stopped.

**Routing and metadata are file-based.** `app/[locale]/work/[slug]/page.tsx` becomes a route; `layout.tsx` files nest and persist across navigations (your header lives in a layout and is not re-mounted). Page `<title>`, description, Open Graph tags, `sitemap.xml` and `robots.txt` are generated by exported functions, on the server, which is how localized metadata (FR-16) gets into the initial HTML that crawlers and link previews read. A `proxy.ts` file (called middleware before Next 16) runs before routing and is where "no locale in URL → remembered choice" (FR-12) can be decided.

**What you give up:** the mental model is harder than an SPA's. The same component tree spans two runtimes, and caching behaviour must be understood, not assumed. The payoff is fast first paint, small public bundles, and SEO without extra machinery.

### 2. Why Fastify (and not NestJS, Hono or Express)

An HTTP API framework does four jobs: route a request, run it through a lifecycle (auth, validation, handler, error mapping), serialize the response, and let you split the app into modules.

- **Fastify** makes each of those explicit. A request moves through named hooks (`onRequest` → `preValidation` → `preHandler` → handler → `onSend` → `onResponse`). You attach authentication or rate limiting to a hook and can reason about exactly when it runs. *Plugins* are encapsulated: a plugin registered inside the `content` module cannot leak decorators into the `auth` module unless you choose to. That is a cheap, framework-enforced module boundary. It validates requests against schemas, logs structured JSON (pino) per request, and lets tests send fake requests in-process (`inject`) without opening a port.
- **NestJS** gives modules, dependency injection and decorators out of the box. It is powerful but brings a lot of ceremony; much of what you would learn is Nest itself. Your "no unnecessary frameworks" rule rules it out.
- **Hono** is small, built on web-standard `Request`/`Response`, and runs everywhere (Node, serverless, edge). It is the best choice if the API must run as serverless functions. It feels like Next.js route handlers, so it teaches less that is new.
- **Express** is the historical default. It has no built-in validation or encapsulation, and the newer frameworks address its weaknesses.

**Thin adapters.** The approved rule is that business logic does not import Fastify. A route handler parses the HTTP request, calls an application function such as `publishItem(itemId, actor)`, and maps the result or error to HTTP. The application function talks to the database through Kysely. This keeps rules testable without HTTP, and keeps the exit cost low if hosting later forces Hono.

**Not decided here:** how background work (the publish pipeline) runs. A long-running process makes retries easy, but free hosting may sleep or kill it, so the publishing step designs for that explicitly.

### 3. Why Kysely and SQL-first migrations (deeper)

**ORM versus query builder.** An ORM (Prisma, and Drizzle to a degree) lets you describe tables in its own language and work with objects; it generates SQL and migrations. A query builder (Kysely) gives you typed SQL: you still think in tables, joins and `WHERE` clauses, and it checks names and result types at compile time. It does not hide SQL from you.

**Who owns the schema.** There are two workflows:
- *Code-first:* write a schema in TypeScript or Prisma, let the tool diff it and generate a migration. Fast, but the database becomes a by-product, and features the tool doesn't model (partial unique indexes, CHECK constraints across columns, row locks, triggers) end up as escape hatches.
- *Database-first (ours):* write each migration as SQL, apply it, then generate TypeScript types from the live database. The database is the authority. Every rule it can enforce, it enforces, and your application code is typed against what actually exists.

**Why that fits this project.** The content lifecycle has invariants that are cheapest and safest to enforce in the database itself: "at most one set of Pending Changes per item", "a Published Revision never changes", "a Commercial Case Study is always NDA-sensitive", "a child can't reference a deleted parent". When the database enforces a rule, no code path, script or future bug can bypass it. That is the core habit of backend engineering you said you want.

**Migrations and safe schema evolution.** A migration is an ordered, versioned script; the database records which ones have run. Three habits matter:
- *Forward-only in production.* Down-migrations are useful locally, but in production you fix a bad migration with a new one, because data written in between may not survive a rollback.
- *Expand, then contract.* To rename or reshape a column without downtime: add the new shape, deploy code that writes both, backfill, switch reads, then remove the old shape in a later migration. With two deployables (web and API) this matters even for a small site.
- *Test against real PostgreSQL.* Constraints and locks only exist in the real engine; an in-memory fake proves nothing about them.

**What you give up.** More typing than an ORM, no automatic relation loading (you write joins), and you must remember to regenerate types after each migration (a script step in CI catches drift).

### 4. Monorepo boundaries and shared contracts

One repository, three workspace packages:

```text
apps/web          Next.js: public site, CMS UI, Preview
apps/api          Fastify: auth, content, publishing, the only DB access
packages/contracts Zod schemas + inferred TypeScript types shared by both
```

**Dependency direction is the rule.** Apps may depend on packages; packages never depend on apps; `web` never imports from `api` and vice versa. They talk only over HTTP, using shapes defined in `contracts`. A lint rule can enforce this later.

**Why a shared Zod package.** A Zod schema is both a runtime validator and (via inference) a TypeScript type. The API validates incoming requests with it; the CMS uses the same schema for form validation and to type responses. If one side changes a shape, the other fails to compile. That is the main defence against *version skew* between two separately deployed apps. It does not eliminate skew at runtime: during a deploy, an old web build can talk to a new API for a while, so API changes should stay backward-compatible for one release (the same expand/contract habit, applied to HTTP).

**Why not tRPC or server actions for the CMS → API calls.** Both would make the boundary feel like a function call and hide HTTP. The approved goal is to learn HTTP API design (resources, status codes, idempotency, error shapes), so the boundary stays an explicit HTTP API.

### 5. Trade-offs these choices introduce

| Choice | Cost you accept |
|---|---|
| Next.js | A two-runtime mental model and caching you must understand rather than trust |
| Fastify | A long-running-server style that free hosting may not guarantee; background work designed separately |
| Kysely + SQL migrations | More code to write by hand; types regenerated after each migration |
| Separate contracts package | Version skew is reduced but still has to be handled at deploy time |
| No Turborepo | Slower CI builds if the repo grows; easy to add later |

### Interview angles

- *Server vs Client Components:* what runs where, what crosses the boundary, how you keep secrets and admin code out of the browser.
- *Static, dynamic and revalidated rendering:* when each is right, and why caching isn't an availability guarantee.
- *ORM vs query builder vs raw SQL:* what each hides, and when the database should enforce a rule rather than the application.
- *Expand/contract migrations:* how to change a schema without downtime or broken deploys.
- *Contract-first API between separately deployed services:* how you prevent and handle version skew.

---

## Data model foundations — relational vs JSONB, immutable revisions, localized bodies, concurrency

**Approved 2026-11-06** (DM-1 to DM-4). Round 2 refines some details; this section explains the ideas they rest on.

### 1. Relational data versus JSONB

A relational table is a promise the database keeps for you: every row has these columns, these types, these relationships. A foreign key says "this row must point at a row that exists", and the database refuses any write that breaks it, no matter which code path, script or bug attempts it.

`JSONB` is PostgreSQL's binary JSON column. It stores a whole document in one value, can be indexed and queried, but the database knows little about its inner shape. It can check "this is an object" and not much more without extra machinery.

The practical question is therefore **who must keep each rule**:

- If breaking a rule would corrupt *the system* (an ADR whose parent was deleted, two live items with one URL, a Commercial Case Study not marked NDA-sensitive), the database should keep it, because only the database sees every write.
- If a rule is about *editorial completeness* (a summary is required before publish, a URL field is well-formed), the application keeps it, because the rule depends on context (Save allows incomplete Drafts, Publish doesn't) and is clearer in Zod than in SQL.

That is why content bodies are JSONB validated by Zod, while identity, parents, lifecycle, slugs, NDA governance and references are relational. A useful test: *"Could another item break if this were wrong?"* If yes, it's relational.

**Common mistake to avoid:** putting IDs of other rows inside JSON and calling it done. The database can't protect JSON references, which is why every reference is also mirrored into an indexed relational table with foreign keys.

### 2. Immutable revisions and derived Content State

Two ideas from data engineering do the heavy lifting here.

**Append-only records.** A Published Revision is written once and never updated. To change live content you write a *new* revision and move a pointer. This gives you three things for free: the exact content an NDA confirmation applied to can never change under it (FR-37); a failed publish can't leave a half-edited live record; and debugging is easy because the past isn't overwritten. The database enforces it: updates to the table are refused.

**Derived state.** "Draft", "Published", "Published with Pending Changes" and "Unpublished" are not stored as a status someone sets. They are *computed* from facts: is there a live pointer, is there a working copy, was it ever published. If state were a separate column, some code path would eventually update the facts and forget the column, and the CMS would show a state that isn't true. When state is a function of facts, it can't drift. PostgreSQL can compute it as a generated column, so it is still queryable and indexable.

**Operations are not states.** "Publishing…" and "Publish failed" describe an *attempt*, not the item. They live in a separate publication record, which keeps the four Content States meaningful and lets a failed attempt be shown without touching the live content.

**Transaction committed ≠ visitors see it.** A database commit means *the database* has recorded something. Visitors are served by a different system. The publishing step decides how the two are reconciled; the model is designed so that the live pointer only moves once delivery is confirmed.

### 3. Localized revision bodies

Each localized field is a small map: `title: { en: "…", uk: "…" }`. Tier-2 fields are English-only by schema. The rules about which fields are Tier-1, which are required, and when an item counts as "available in Ukrainian" live in one place, `packages/contracts`, and are used by both the API (warnings, translation status) and the web app (rendering, fallback, `lang` attributes). One definition, two consumers, no drift.

**Immutable content meets evolving rules.** Published revisions are never rewritten, but the schema will change over 2–3 years. The approach is *schema versioning with upgrade-on-read*: each body records its `schema_version`; small pure functions upgrade old shapes in memory when they're read. Localization meaning is frozen per revision: the `available_locales` computed at publish stays the truth for that revision. A rule change only affects what the *next* Publish requires.

### 4. Optimistic concurrency and transaction locks

There are two families of concurrency control.

**Pessimistic:** lock first, then work. Good when conflicts are frequent and work is short. Bad for editors: a lock held while you think for twenty minutes, then a closed tab leaves it stuck.

**Optimistic:** work freely, and check at the moment of writing that nothing changed underneath you. Each item has a version number. The editor remembers the version it loaded and sends it back with `If-Match`. The database update includes `WHERE version = <what you loaded>`. If someone saved in between, zero rows match, and the API answers `412 Precondition Failed` instead of overwriting. HTTP designed `ETag`/`If-Match` exactly for this. It costs nothing when there's no conflict, which for a single owner is almost always.

**Short row locks inside each operation.** A Publish touches several rows (the item, its parent, items it references). Inside that one transaction, `SELECT … FOR UPDATE` locks the item so a concurrent Save waits a few milliseconds instead of interleaving. `FOR SHARE` on the parent lets other readers continue but stops anyone from unpublishing the parent until the child's publish has committed.

**Why READ COMMITTED plus explicit locks.** PostgreSQL's default isolation level lets each statement see data committed before it started. Combined with explicit row locks, the behaviour is predictable and easy to explain. `SERIALIZABLE` instead detects conflicts after the fact and aborts one transaction, so all code must be written to retry. That is the right tool for many concurrent writers with complex interleavings, which a single-owner CMS doesn't have.

**Deadlocks.** A deadlock is two transactions each holding a lock the other needs. The standard prevention is to always acquire locks in one global order (here: ascending item id). Then no cycle can form. PostgreSQL detects deadlocks anyway and aborts one side, but designing them out is the professional habit.

### Interview angles

- *When would you put data in JSONB rather than columns?* When it's read and written as a unit, its rules are contextual, and nothing else needs referential integrity into it.
- *How do you make a status column impossible to get wrong?* Don't store it; derive it from facts, ideally in the database (generated column or view).
- *Optimistic vs pessimistic locking:* which fits which workload, and how `ETag`/`If-Match` and `412` express optimistic locking over HTTP.
- *Isolation levels:* what READ COMMITTED guarantees, what SERIALIZABLE adds, and the cost of retries.
- *Deadlock prevention:* consistent lock ordering, plus timeouts as a safety net.

---

## Worked examples — integrity, references, NDA inheritance, publication consistency

**Status:** every example here illustrates an approved decision (DM-5 to DM-21). Examples 5 to 8 were added when Round 2b closed. SQL is illustrative, not the final DDL. Where an example touches *delivery* (how pages actually change on the public site), it shows the semantics only; the mechanism belongs to the Publishing step.

### 1. Relational integrity: letting the database say "no"

**A Public ADR has exactly one parent.**

```sql
CREATE TABLE public_adr (
  item_id              bigint PRIMARY KEY REFERENCES content_item(id) ON DELETE CASCADE,
  parent_project_id    bigint REFERENCES project(item_id),
  parent_case_study_id bigint REFERENCES case_study(item_id),
  adr_number           integer UNIQUE,            -- assigned at first publish, NULL before
  CHECK (num_nonnulls(parent_project_id, parent_case_study_id) = 1)
);
```

A bug that tries to save an ADR with two parents, or none, fails at the database. So does deleting a Project that an ADR still points to: the foreign key has no `ON DELETE` action, so it defaults to "refuse".

**Content State can't lie.**

```sql
-- on content_item (simplified)
state text GENERATED ALWAYS AS (
  CASE
    WHEN live_revision_id IS NOT NULL AND wc_body IS NULL     THEN 'published'
    WHEN live_revision_id IS NOT NULL                          THEN 'published_with_pending'
    WHEN first_published_at IS NULL                            THEN 'draft'
    ELSE                                                            'unpublished'
  END) STORED,
CHECK (live_revision_id IS NOT NULL OR wc_body IS NOT NULL)    -- LC-1
```

Try `UPDATE content_item SET state = 'published'`: PostgreSQL refuses, because a generated column can't be written. Try to Discard a Draft by clearing `wc_body`: LC-1 refuses, because a Draft would be left with no content.

**Commercial implies NDA-sensitive.** `CHECK (evidence_label <> 'commercial' OR nda_own)` on both the working copy and each revision. The CMS shows the lock as text; the database guarantees it.

**Only one Homepage.** `CREATE UNIQUE INDEX one_homepage ON content_item (type) WHERE type = 'homepage';` A *partial* unique index applies uniqueness only to rows matching the `WHERE`, which is exactly "unique among Singletons of this type".

### 2. Reference resolution *(approved: DM-16, DM-17)*

1. The Homepage's live revision contains `featured: [{ item: 42 }]`. The reference index has `(source = Homepage, target = 42, slot = live)`.
2. You edit Project 42's title and Publish. The Homepage's own revision is untouched.
3. Rule PUB-REF-3: Project 42's Publish must account for its *dependent page set* (its own page, the Work index, the Homepage because a live reference points at 42, the sitemap). *How* those pages switch, and whether they switch together, is a Publishing-step question; the rule does not by itself prove atomic delivery.
4. You try to Unpublish Project 42. The API finds an inbound `live` reference from the Homepage and returns 409: "The Homepage features this project. Remove it there first." The database foreign key isn't involved here, because Unpublish isn't a delete. It is a rule checked inside the transaction against the indexed reference rows.
5. You try to Delete Project 42 after unpublishing it, while a Homepage *Draft* still features it. The `working` reference row has `ON DELETE RESTRICT`, so even if the API check were missing, PostgreSQL would refuse.

The contrast is pinning (rejected): the Homepage would keep showing the *old* title, or an old summary you redacted for NDA reasons, until you republished the Homepage.

### 3. NDA inheritance

**3a. Inheritance at publish time (approved).** Project P is Commercial (sensitive). Case Study C under P is Personal. ADR A is under C.
- C's effective sensitivity = own (false) OR Commercial (false) OR parent P (true) → **sensitive**.
- A's = own (false) OR parent C (true) → **sensitive**.
- Publishing A therefore shows the checklist, although A itself says nothing about P's class.
- Downgrade: you change P to Personal and untick its flag. P's *current live* revision is still sensitive, so the conservative rule requires one last checklist for that Publish.

**3b. Parent becomes sensitive after children are live (approved: DM-19; see example 8 for the concurrency details).** P was Personal; C is live with no confirmation. You change P to Commercial and Publish.
- The gate finds C as a *newly sensitive live dependant*.
- Publish Review lists C ("This live case study becomes NDA-sensitive") above the eight checklist items. You confirm once.
- At confirmed Live, two confirmation rows are written: one for P's new revision (`own`) and one for C's *existing* live revision (`inherited`).
- Nothing was republished, and every live sensitive revision now has a confirmation. LR-4 holds.

### 4. Publication consistency

**4a. Commit is not Live (approved direction).**

```text
t0  Publish requested   → publication(status=requested), candidate revision R8 inserted; W kept
t1  delivery starts     → public site still serves R7 (live pointer = R7)
t2a delivery confirmed  → one transaction: live pointer R7→R8, W cleared, NDA confirmation written, status=live
t2b delivery fails      → status=failed; pointer stays R7; W kept; nothing recorded; next attempt needs the checklist again
```

The database committed R8 at t0, yet visitors kept seeing R7 until t2a. If the process dies between t1 and t2, the publication stays `requested` and recovery must decide its fate. That is a publishing-step design problem, not a data-model one.

**4b. Two tabs (approved).** Tab A and Tab B load Project 42 at `edit_version = 7`.
- Tab A saves: `UPDATE … WHERE id = 42 AND edit_version = 7` → 1 row; the version is now 8.
- Tab B saves with `If-Match: "7"`: the same statement matches 0 rows → **412**, with "Saved 14:02 from Firefox on macOS". Tab B keeps its text. You choose *Keep my version* (re-save against version 8, after confirmation) or *Load saved version*.
- Tab B opens Publish Review at version 8, and meanwhile Tab A saves again (version 9). Tab B's Publish sends `If-Match: "8"` → **412**. You can never publish a version you didn't review.

### 5. Dynamic references in practice *(DM-16)*

Setup: Project P "Payments platform" is live. Case Study C under P is live. The Homepage features P. The Work index lists P.

You rename P to "Ledger platform" and Publish P. Nothing else is republished.

| Public page | What it shows after P goes Live | Rule |
|---|---|---|
| P's own page | New title | PUB-REF-1: P's own content changes through P's own Publish |
| Work index row for P | New title | PUB-REF-2: derived listing reads P's current live revision |
| Homepage featured card | New title | PUB-REF-2: the Homepage revision stores `{ item: P }`, not P's title |
| C's header "Part of: …" | New title | PUB-REF-2: parent information is resolved, not copied |
| C's body text | Unchanged | PUB-REF-1: C's own content changes only when C is published |

So the Homepage *changed* without a Homepage Publish. That is allowed only because it happened inside P's Publish (PUB-REF-3).

**The boundary you added.** Suppose delivery refreshes the Homepage and Work index, then fails on C's page. The database live pointer for P never moved, yet visitors see "Ledger platform" on two pages and "Payments platform" on a third. The semantic rule is satisfied on paper and violated in the browser. This is why the semantic model is approved, and the delivery mechanism is a separate decision in the Publishing step.

### 6. Candidate dependencies *(DM-17)*

```sql
CREATE TABLE content_reference (
  source_item_id bigint NOT NULL REFERENCES content_item(id) ON DELETE CASCADE,
  target_item_id bigint NOT NULL REFERENCES content_item(id) ON DELETE RESTRICT,
  slot           text   NOT NULL CHECK (slot IN ('working', 'candidate', 'live')),
  publication_id bigint REFERENCES publication(id),
  CHECK ((slot = 'candidate') = (publication_id IS NOT NULL))   -- RI-2: a candidate row always names its operation
);
```

**Closing the gap (RI-3).** You publish the Homepage featuring P42 while, in another tab, you Unpublish P42.

```text
Publish tx                                  Unpublish tx
──────────                                  ────────────
lock Homepage row
lock P42 row (shared)          ──────────►  lock P42 row (exclusive) … waits
check P42 is live ✓
insert (Homepage→P42, candidate, op 31)
COMMIT                                      … lock granted
                                            find inbound candidate row (op 31)
                                            → 409 "The Homepage is being published with this project."
```

Both transactions lock the *same row*, so one must wait for the other. There is no moment where the check has passed but the reservation does not yet exist. If the Unpublish had won the race instead, the Publish would see P42 not live and fail with 409 before anything was reserved.

**Late retries can't clobber (RI-2).** Operation 31 fails and is retried as operation 32. A delayed cleanup from operation 31 then runs:

```sql
DELETE FROM content_reference WHERE slot = 'candidate' AND publication_id = 31;   -- correct
-- never: WHERE source_item_id = :homepage   (would delete op 32's rows)
```

**Live transition (RI-4).** When operation 32 reaches Live, one transaction re-locks the targets, re-checks they are still live, replaces the Homepage's `live` rows with operation 32's `candidate` rows, and advances the pointer. If any precondition failed, nothing changes.

### 7. Permanent slug reservations *(DM-18)*

```sql
CREATE TABLE slug_registry (
  namespace text   NOT NULL,                       -- e.g. 'project'
  slug      text   NOT NULL,
  item_id   bigint REFERENCES content_item(id) ON DELETE SET NULL,   -- NULL = tombstone
  canonical boolean NOT NULL,
  PRIMARY KEY (namespace, slug)                    -- a slug can be registered only once, ever
);
```

1. Project "Payments platform" first publishes as `payments-platform`.
2. At Launch you change the slug to `ledger`. The old row stays and becomes a redirect source (FR-4).
3. You Unpublish, then Delete the Project. Both rows remain, now with `item_id = NULL`.
4. A year later you create another project titled "Payments platform". The primary key refuses `payments-platform`, so it gets a different slug. How that alternative is chosen is an implementation detail.
5. A visitor follows an old link to `/work/payments-platform`. The row exists but points at nothing, so they get the same **404** as a URL that never existed. They never land on the new project.

`ON DELETE SET NULL` is the key move. The item's row can be deleted, and the foreign key no longer blocks it, but the *fact that the slug was used* survives.

### 8. Revision-specific inherited NDA confirmations *(DM-19)*

Setup: Project P (Personal) has live Case Study C (revision R5) and live ADR A under C (revision R9). Neither was ever confirmed. You change P to Commercial.

**Opening Publish Review.** The server computes the *review set*: exactly which revisions this checklist will cover.

```text
P  candidate from working copy at edit_version 12   coverage: own
C  live revision R5                                  coverage: inherited
A  live revision R9                                  coverage: inherited
review token = hash(set above + checklist version)
```

Publish Review shows "These live items become NDA-sensitive: C, A" with links, then the unchanged eight checkboxes.

**Something changes before you confirm (NDA-2).** In another tab you republish C, so C's live revision is now R6. You go back and confirm the checklist for P. The server recomputes the set, finds R6 instead of R5, and rejects the request with **409** "The items covered by this checklist changed. Review again." It never quietly confirms R6, which you didn't review.

**Reaching Live (NDA-1, NDA-3).**

```text
nda_confirmation(revision = P.R13, coverage = own,       publication = op 40)
nda_confirmation(revision = C.R5,  coverage = inherited, publication = op 40)
nda_confirmation(revision = A.R9,  coverage = inherited, publication = op 40)
```

These rows become authoritative *together with* P's new governance. There must be no moment where the public site shows P as Commercial (with C and A newly sensitive) and the database has no confirmations for them. How that is guaranteed when delivery is asynchronous is a Publishing-step requirement.

**Later.** You edit C and publish it as R7. R7 is a new revision, so it needs its own checklist. The `inherited` confirmation on R5 is not reused.

### Interview angles

- *Show me a constraint that encodes a business rule.* The ADR single-parent `CHECK`, the generated state column, the partial unique index.
- *How do you keep derived pages consistent when shared data changes?* A dependency set computed from relational facts, refreshed inside the triggering operation.
- *Why do you distinguish "committed" from "live"?* Because the database and the delivery system are separate systems, and a failure between them must leave visitors on the previous version.
- *How do you stop a check-then-act race?* Make both sides lock the same row (example 6); the loser waits, then sees the winner's facts.
- *Why keep data for something you deleted?* Tombstones (example 7): the slug's history is a fact about public URLs, not about the item.

---

## Publishing primer — rendering, deployments and background work *(PB-1 to PB-8 approved directionally)*

**Status:** PB-1 to PB-8 are approved as a direction, subject to the early spike. Mechanisms that depend on the host are not locked. The atomic switch below is a *host property to verify*, not a guarantee; see the practical examples that follow.

### Three ways Next.js can produce a page

| Mode | When HTML is made | What a page view needs | SPA analogy |
|---|---|---|---|
| Dynamic rendering | On every request | A running server, and usually the API | Like an SPA that fetches on mount, but on the server |
| ISR / on-demand revalidation | On first request, then cached until invalidated | A running server with a warm cache; on a cache miss, the API | A server-side cache in front of the above |
| Static export (`output: 'export'`) | Once, at build | Only static files on a CDN | Like shipping a prebuilt `dist/` folder, but one HTML file per page plus small payloads for client-side navigation |

NFR-REL-1 says pages must load with the API and database stopped. Only the third mode guarantees that by construction. The second *usually* works, but "usually" depends on cache state you don't control: that is what "framework caching is not evidence" means.

### Immutable deployments and the atomic switch

Many static hosts never overwrite files in place. Each upload becomes a new **deployment** with its own URL; "production" is a pointer to one deployment. Switching the pointer changes every page at once, and rolling back is pointing it at the previous deployment. This is the same idea as the database live pointer (DM-2), one level up: build the new version beside the old one, check it, then flip.

### Why the pipeline lives in Postgres, not in a process

Free-tier servers sleep and restart. A publish that exists only in memory disappears with the process. So the *operation* is a database row, and any process can pick it up:

- **Outbox:** the intent to start the job is written in the same transaction as the request, then sent after commit. A crash leaves a row to retry, not a lost job.
- **Lease:** whoever runs the job first claims it with a conditional `UPDATE`; a duplicate finds it claimed and exits.
- **Idempotency key:** the operation ID makes every step safe to repeat ("promote deployment X" twice is the same as once).
- **Reconciler:** a small routine that looks at stuck operations and asks the real world (which deployment is production?) to decide their fate.

### Interview angles

- *How do you guarantee a CMS outage never takes the public site down?* Page views never reach the API: they're static files from an immutable deployment.
- *How do you make an async workflow survive restarts?* Durable state in the database, outbox, leases, idempotency keys and a reconciler.
- *Why did you choose build-time rendering over ISR?* Because reliability and coherent multi-page updates mattered more than publish speed; and here's the measured publish time, and the migration path if it's too slow.

---

## Publishing in practice — six worked examples *(principles approved: PB-1 to PB-13; S2, the CI provider, the host and the rollback mechanism remain provisional until the spike)*

### P1. SSG versus SSR versus ISR, with one page

The page is Project 42, `/en/work/ledger`.

| | SSR (dynamic) | ISR / on-demand revalidation | SSG (static export, chosen) |
|---|---|---|---|
| Visitor request at 10:00 | Next server renders; calls the API; API queries Postgres | Served from the server's cache if warm; a cold instance renders it via the API | CDN returns `en/work/ledger.html`, a file built earlier |
| API down at 10:05 | 500 error page | Works if this instance's cache is warm; fails if the cache is cold or evicted | Works: no API in the request path |
| You publish a new title at 10:10 | Next request shows it | `revalidateTag('project-42')` marks pages stale; each page regenerates **on its next visit**, one at a time | A new release containing every page is built and switched in |
| What "Live" can mean | Immediately | "Some pages regenerated, others on their next visit" | "The release containing it is production" |

ISR isn't wrong. It is designed for large sites where rebuilding everything is too slow. This site has dozens of pages, not millions, so the full rebuild is affordable and buys independence from the API.

### P2. Blue-green and immutable deployments

**Blue-green** keeps two environments: *blue* serves traffic while *green* gets the new version. You test green, then flip the router. **Immutable deployments** generalize this: every release is a new, never-modified copy, and "production" is a pointer.

```text
releases:   R41 (op 40)   R42 (op 41)   R43 (op 42, candidate)
production ─────────────────────▲  (points at R42)
promote op 42:  production ──────────────────────────▲  (now R43)
```

The analogy with the data model is deliberate: the *live revision pointer* (DM-2) does for one item what the *production pointer* does for the whole site. The risk Round 2 adds is that R41 and R42 are still copies of the site. If they stay reachable by URL, they are still public (P5).

### P3. Database consistency versus deployment consistency

In PostgreSQL, the Live transaction either commits completely or not at all. The CDN is a different system: no `BEGIN … COMMIT` covers both.

```text
t0  promote-intent tx    DB: op 42 = promoting (target R43)       Public: R42
t1  host promotes R43                                             Public: R43 (DB still says R42 live)
t2  Live tx              DB: pointer → revision in R43, op = live Public: R43
```

Between t1 and t2 the two systems disagree: this is scenario 3 in PB-9. The design doesn't pretend the gap away. It makes the gap **safe**: everything was validated before t0, the CMS says "not confirmed live yet", and the gap closes on the next observation. If the database is down at t1, the public site is still correct; only the CMS is behind.

### P4. Transactional outbox and idempotency

**The dual-write problem.** The Publish handler must (a) commit the publication row and (b) start a CI job. If it does (b) first and then crashes before (a), a job runs for an operation that doesn't exist. If it does (a) and crashes before (b), the operation waits forever.

**The outbox fix:**

```sql
BEGIN;
  INSERT INTO publication (id, item_id, status, …) VALUES (42, …, 'queued', …);
  INSERT INTO outbox (publication_id, kind, state) VALUES (42, 'dispatch', 'pending');
COMMIT;
-- after commit: call the CI dispatch API with { operation: 42 }, then mark the outbox row 'sent'
```

A crash after `COMMIT` leaves a `pending` outbox row. The next observation (your CMS polling the Publishing… status) sends it.

**Idempotency** makes the duplicates harmless. Suppose the dispatch was in fact sent before the crash, so two CI runs start:

```sql
UPDATE publication
   SET status = 'building', lease_holder = :run_id, lease_expires_at = now() + interval '10 minutes'
 WHERE id = 42 AND status = 'queued';     -- run A: 1 row → proceeds; run B: 0 rows → exits
```

Every later step is keyed by operation 42 as well: "promote R43 for op 42" is a no-op if R43 is already production; "Live transaction for op 42" is a no-op if op 42 is already live.

### P5. Candidate deployment security *(PB-10: requirements approved; S2 is the preferred candidate, not yet proven)*

A Case Study revision is in Publish Review with the NDA checklist done. The build uploads it to the host "for verification". The host gives that upload its own address, like `a1b2c3.example-host.app`.

- The host's default may make that address **public**. `noindex` keeps it out of search results, but anyone with the link can open it: a link in a CI log, a chat preview, a browser history entry.
- The publish then fails. The candidate is still at that address.
- Months later you Unpublish the Case Study for NDA reasons. Release R43, which contains it, is still at its own address.

S2 avoids all three. Verification runs against the built files **inside the CI runner** (served on `localhost`), so nothing is uploaded until promotion. After Live, superseded releases are deleted. Rollback rebuilds the current live set instead of resurrecting an old copy. What remains to prove is host behaviour (SP-2): that an upload is not reachable anywhere before it becomes production, and that old releases really disappear.

### P6. Failure recovery and reconciliation

**Three observations, not one marker (PB-9 qualification).** A single HTTP response from the production domain might come from a stale CDN cache. So the reconciler weighs three sources:

| | Source | Can it be stale? |
|---|---|---|
| O1 | Database: what was intended and recorded | No, but it's intent, not fact |
| O2 | Host control plane: which deployment the platform says is production | Rarely; not every host exposes it |
| O3 | Marker fetched through the production domain | Yes, during CDN propagation |

- **Agreement** decides.
- **Disagreement** beyond the measured propagation bound, or no answer at all, means `needs_attention`.
- **Destructive repair** runs automatically only with control-plane (O2) evidence. Otherwise you start it from the Overview.

The reconciler is a small, idempotent routine. It runs whenever it is *triggered*: CMS polling, CMS requests, executor callbacks, API start. It never needs to run continuously.

```text
for each unresolved operation X past its lease:
  marker = GET https://<production-host>/…/publish-marker.json
  if marker unreadable:                 keep waiting; after the deadline → needs_attention       (A5)
  elif O2 == X and O3 == X (repeated): run Live tx for X (idempotent)                            (A6 forward)
  elif O2 and O3 disagree past bound:   needs_attention                                           (PB-9 qualification)
       if assertions fail:              start repair op (rebuild DB live set); X → failed; needs_attention
  elif host may still promote X:        wait (or cancel X's pending deployment on the host)
  else:                                 X → failed: "The live site is unchanged"                  (A4)
```

**A walk-through** (scenario 5). The executor promotes R43 and the runner is killed before it reports back.
- Ten minutes later you open the CMS. Its poll triggers the reconciler.
- The lease has expired. The marker says op 42.
- The Live transaction runs, and the state block turns to "Live".
- Nothing was guessed: the outcome was read from the public site itself.

### Interview angles

- *How do you keep a database and a CDN consistent?* You don't, transactionally. You order the steps (validate, write-ahead, act), make every step idempotent, and converge with a reconciler that trusts observed fact over recorded intent for "what is public".
- *Why is `noindex` not security?* It is a request to crawlers, not an access check.
- *Why did you choose rollback by rebuild?* Keeping old releases makes rollback faster, but it also keeps withdrawn content reachable.
- *Can you revoke content once it was public?* Not completely: copies and caches outside your infrastructure may keep it. You prevent access through what you control and minimize residual exposure.

### P7. Where exposure starts, and what the NDA record says

```text
request tx      checklist confirmations stored PENDING for op 42 (exact revisions)   not exposed
build + verify  inside the ephemeral CI runner                                       not exposed
promote-intent  A1 re-validation commits; status = promoting                         not exposed
upload/promote  ◄── EXPOSURE BOUNDARY: reachable through our infrastructure
Live tx         confirmations become EFFECTIVE (count for LR-4 / FR-37)              Live
```

- **Fails before the boundary:** the confirmations are voided. The next attempt needs the checklist again (FR-37).
- **Fails after the boundary** (the content was reachable, then repaired away): the confirmation is kept as an audit record, "exposed, not Live", with exposure timestamps. It never counts as a confirmation for a live revision.
- **Either way:** sensitive content is never reachable without your confirmation already recorded (NDA-3).

**Save during Publishing (required test).** The candidate was frozen at `edit_version 12`. You save at 13 while it's in flight. At Live, the candidate from 12 goes live and your edits at 13 stay as Pending Changes. Your open editor must not get a false "saved elsewhere" conflict because of the Live step itself.

---

## Auth foundations — how sign-in, sessions, CSRF and MFA actually work *(principles AU-2 to AU-11 approved; AU-1 implementation open)*

**Status:** the mechanisms are general and hold whichever implementation is chosen. Where this section describes a *custom* implementation detail (hashed session tokens, a synchronizer token), read it as "how the mechanism works". The framework option (Better Auth, under review) meets the same properties differently; see "Auth with a framework" below.

### 1. Authentication versus authorization, in one request

```text
POST /api/items/42/publish        Cookie: __Host-cms_session=7Kq…   X-CSRF-Token: f3a…
  1. Route policy?          "owner"                         ← authorization rule declared on the route
  2. Session valid?         hash(7Kq…) found, not expired   ← authentication happened earlier; the session remembers it
  3. CSRF token matches?    yes                             ← proves the CMS page sent it, not another site
  4. Business rules         If-Match, NDA review token …    ← domain authorization
  → 202 Accepted
```

Authentication happened once, at sign-in. Every later request carries only *evidence* of it: the session cookie. Authorization runs on every request.

### 2. Why passwords are hashed slowly

The database stores `argon2id(password, random salt)`, never the password.
- **The salt** makes identical passwords hash differently, which defeats precomputed tables.
- **"Slow"** is deliberate. Argon2id makes each guess cost memory and time: OWASP's minimum is 19 MiB and 2 passes. Your sign-in pays that cost once; an attacker who steals the table pays it for every guess.
- **Libraries do the work.** You call `argon2.hash()` and `argon2.verify()`; you never write the algorithm.

### 3. Sessions: why a random token beats a JWT here

```text
Sign-in succeeds
  token  = randomBytes(32)                 → sent to the browser in an HttpOnly cookie
  stored = sha256(token)                   → saved in session(id_hash, created_at, last_seen_at, csrf_token, …)
Each request
  look up sha256(cookie) → row exists, now < created_at + 24 h, now < last_seen_at + 30 min → authenticated
Sign-out
  DELETE the row → the same cookie, replayed, finds nothing (FR-22)
```

A **JWT** is a signed statement, "this is the Owner until 18:00", that the server verifies without a database lookup. That is useful across many services. Its weakness is your FR-22: after sign-out the signature is still valid until expiry. To block replay you'd keep a list of revoked tokens, a database lookup again. For one owner and one API, the lookup *is* the simple solution.

**Why only the hash is stored:** if the database leaks, the attacker gets hashes they can't turn back into cookies.

**Cookie attributes:**
- `HttpOnly`: JavaScript can't read the cookie, so an XSS bug can't steal it.
- `Secure`: sent over HTTPS only.
- `SameSite=Lax`: not sent on cross-site sub-requests.
- The `__Host-` prefix: the browser enforces `Secure`, `Path=/` and no `Domain`, so a sibling subdomain can't overwrite the cookie.

**Session fixation:** if an attacker plants a known session ID before you sign in, and the server keeps that ID after sign-in, the attacker is now signed in as you. The fix is a fresh token at sign-in.

### 4. CSRF, concretely

You're signed in to the CMS. You visit `evil.example`, which contains:

```html
<form action="https://cms.yoursite.dev/api/items/42/unpublish" method="POST"><input …></form>
<script>document.forms[0].submit()</script>
```

Your browser attaches cookies to requests based on the *destination*, not on which page started them. Without protection, your session cookie goes along and the API sees a valid Owner. Three layers stop it:

1. **`SameSite=Lax`:** the browser doesn't attach the cookie to cross-site POSTs. This is defence in depth: older browsers and same-site subdomains are edge cases.
2. **The synchronizer token (primary):** the API demands an `X-CSRF-Token` header matching the value stored in your session. `evil.example` can't read it, because the same-origin policy stops it reading responses from your CMS. A plain HTML form also can't set custom headers.
3. **Origin / `Sec-Fetch-Site` checks:** the browser labels where a request came from, and the API rejects `cross-site` unsafe requests.

CSRF protection is needed *because* we chose cookies. A bearer token in JavaScript avoids CSRF, but trades it for token theft through XSS: the worse trade for a CMS.

### 5. TOTP: what your authenticator app really does

At enrolment, server and app share a random secret `K` (the QR code). Then both compute, independently:

```text
T    = floor(unix_time / 30)               ← the same number on both sides for 30 seconds
code = truncate(HMAC-SHA1(K, T)) mod 10^6  ← RFC 6238 / RFC 4226
```

No network connection to the phone is needed: matching codes prove possession of `K`. The server accepts `T-1, T, T+1` for clock drift, and remembers the last accepted `T` so a code can't be used twice.

**Limit:** a real-time phishing page can ask you for the code and use it within 30 seconds. WebAuthn (M2) prevents that, because the browser binds the credential to the real origin.

### 6. Throttling a single account without locking yourself out

Locking the account after 5 failures sounds safe. But with one account, an attacker could keep the Owner locked out forever. Progressive delays (1, 2, 4, 8, then 15 minutes) plus per-IP blocks make online guessing impractically slow while you can always get back in after the delay. The counters live in PostgreSQL because an in-memory counter resets when a free-tier server sleeps.

**Timing leak:** if "unknown username" answers in 2 ms and "wrong password" in 80 ms (the Argon2 cost), the response time reveals the username. Hashing against a dummy value on the unknown-user path equalizes them.

### 7. Recovery without weakening MFA

MFA means "two independent proofs". A recovery path that needs only one proof, like an emailed reset link, quietly turns MFA back into single-factor. So every path here still needs two things, one of them registered in advance:
- **Lost phone:** password + recovery code.
- **Lost password:** TOTP + recovery code.
- **Lost everything:** infrastructure access, itself behind the hosting account's MFA, through a logged break-glass command.

### 8. Deny by default

Each route declares its policy. A startup check refuses any route without one, and a test lists every route with its policy.
- Forgetting the policy fails loudly instead of creating a public endpoint.
- Hiding a button in the UI is never the protection (FR-19).

### Interview angles

- *Session or JWT?* For a single API with server-side revocation requirements: an opaque session. JWTs shine when many services must verify identity without a shared store.
- *Why do cookies need CSRF protection but bearer tokens don't?* Browsers attach cookies automatically; they never attach a header your JavaScript didn't set.
- *How do you protect a single-user login from brute force without enabling lockout attacks?* Progressive delays, per-IP limits, persistent counters, generic messages and timing-safe paths.
- *What makes recovery safe?* It requires a pre-registered secret and never collapses MFA to one factor.

---

## Auth with a framework — what you still own and still learn *(AU-1 = Better Auth, conditionally approved pending SP-A3; AM-1 to AM-4 proposed)*

### What moves into the framework, and what stays with you

| Moves into Better Auth | Stays yours (and is where incidents happen) |
|---|---|
| Password sign-in, the pending second-factor state, TOTP enrolment and verification, backup codes, session issuance and revocation, CSRF on its own routes, IP rate limits, cookie writing | **Configuration** (`cookieCache` off, `trustedOrigins`, `trustedProxies`, `disableSignUp`, timeouts); the **authorization policy** on every route; **defence-in-depth checks** (MFA stamp, absolute expiry); CSRF on *your* routes; **audit logging**; **bootstrap and break-glass**; **upgrades and advisories**; the **tests** that prove all of it |

Most real-world auth incidents in framework-based systems come from the right-hand column: a wrong proxy setting, a forgotten route policy, a cache that outlives revocation. You learn those by owning them.

### 1. The MFA stamp: one line of defence that doesn't trust the framework

Identity standards call this **AMR** (Authentication Methods References): a record of *how* a session was authenticated.

```text
password sign-in, 2FA enrolled   → no session yet (pending state)
verify TOTP / backup code        → session created → after-hook sets session.mfa = 'totp' | 'backup'
password sign-in, not enrolled   → session created, mfa = NULL → policy hook allows only /two-factor/enable…
trusted-device sign-in           → session created at /sign-in, mfa = NULL → policy hook: 401 on every Owner route
```

If a future framework bug made sessions "valid before 2FA completed" (this happened once, see the advisories in auth-round-2), the stamp check still refuses them. This is **defence in depth**: two independent checks, so one bug isn't enough.

### 2. Who is the client? Proxy trust and `X-Forwarded-For`

Behind proxies, the API sees the proxy's address, not the visitor's. Proxies add the original address in `X-Forwarded-For: <client>, <proxy1>, …`. But **a client can send that header itself**:

```text
attacker sends:      X-Forwarded-For: 1.2.3.4
proxy appends:       X-Forwarded-For: 1.2.3.4, 203.0.113.9      ← real client IP is the LAST one added by a trusted proxy
naive server reads:  1.2.3.4  → each request "comes from" a new IP → rate limit bypassed
```

The fix is configuration: list your trusted proxies, and read addresses right to left, skipping only those. Getting this wrong silently disables FR-21. That's why SP-A1 tests it.

### 3. Plaintext session tokens: reading the source, not the brochure

**Update after reading the source:** the session cookie is *signed* with the auth secret and read only through the signature-checking path. So the database stores `token`, but the cookie the browser holds is `token.signature`. Someone with only a database dump has the token but can't produce a valid signature, unless they also have the secret. This is a source reading, not proof. SP-A3 check A3-4 must show it with a test, and the residual risk becomes "database **and** secret compromised together".

The documentation doesn't say how session tokens are stored. The source does: as-is. That's a legitimate design choice, with a consequence: whoever can *read* the session table can act as you until the session expires.
- **What limits it:** database access restricted to the API; a 30-minute idle limit; probably a signed cookie (to verify).
- **Why it matters for you:** "read the critical path in the source" is a professional habit. Frameworks document features, not always their threat model.

### 4. One CSRF model, two places

- **The framework protects its routes:** it checks `Origin` against `trustedOrigins` and requires non-simple requests (JSON).
- **Your Fastify hook mirrors the same model for content routes:** origin and `Sec-Fetch-Site` check, JSON plus a fixed custom header, `SameSite=Lax`, no state change on `GET`.
- **Why it holds:** a cross-site HTML form can't send JSON or custom headers without a CORS preflight, and your API never answers preflights for other origins.
- **One model, so nothing contradicts:** two different CSRF systems (say, a token store *and* origin checks with different rules) are how gaps appear.

### 5. Sliding versus absolute expiry, in configuration

```text
expiresIn = 30 min, updateAge = 1 min   → each request after ≥1 min pushes expiry to now + 30 min (idle timeout)
policy hook: createdAt + 24 h < now      → reject and revoke (absolute timeout the framework doesn't have)
```

Two different clocks protect against two different risks:
- **Idle** protects a walked-away-from laptop.
- **Absolute** limits how long a stolen-but-active session lasts.

### 6. A session's "birth certificate" (AM-1, proposed)

The framework answers "is this a valid session?". The security question is also "**how** was it created?".

| Born from | Context | May do |
|---|---|---|
| Password + TOTP at sign-in | `owner` | Everything |
| Password + backup code | `recovery` | Re-enrol TOTP, new backup codes, revoke sessions. **No content** |
| Password only (not yet enrolled), trusted device, enrolment's replacement session | `enrolment` / none | TOTP setup only |

- **Who writes it:** only server-side hooks, into **our own table**. No framework endpoint can touch it.
- **The gate:** sits in front of every route, the framework's included.
- **No in-place upgrades:** finishing recovery revokes everything, and you sign in again. That is how "recovery never silently becomes full access" is enforced with almost no state machine.

### 7. What counts as "activity"? (AM-2, proposed)

An idle timeout only means something if "idle" is defined. If every background poll counted, a forgotten tab would stay signed in forever.
- **Counts:** saving, publishing, [Stay signed in], and a heartbeat sent at most once a minute *only after real keyboard or pointer input*.
- **Doesn't count:** reads, the Publishing… poll, session checks.
- **The absolute limit** is the framework's own expiry with refresh turned off, so nothing can extend it.

### 8. Replay and race conditions: one problem, two shapes

A TOTP code is valid for about 30–90 seconds. "Single use" means a second submission must fail. Two submissions *at the same moment* must not both pass either: that is the classic check-then-act race (compare example 6 in the data model).
- **Fix:** the database decides atomically, with a unique constraint or a compare-and-set `UPDATE … WHERE last_step < s`.
- **What it rules out:** two concurrent "has this been used?" checks that both say no.

### Interview angles

- *How did you verify a framework's security claims?* Read the source for the critical paths, then wrote negative tests (forge, replay, race) as a gate before adopting it.
- *Why use an auth framework if you wanted to learn auth?* Because the learning is in the boundaries: configuration, authorization, proxy trust, defence in depth, upgrades. Rewriting protocols mostly adds risk.
- *How do you avoid blindly trusting a framework?* Read the critical paths in source, add independent checks (AMR stamp, absolute expiry), pin versions, watch advisories, and keep a security regression suite.
- *What breaks rate limiting behind a proxy?* Trusting a client-controlled `X-Forwarded-For`.

---

## Media primer — uploads you can trust and images that load fast *(proposal under review: ME-1 to ME-8)*

### 1. Never trust the file name or the browser's MIME type

`diagram.png` can contain anything. The server reads the first bytes (the "magic number": PNG files start `89 50 4E 47`) to learn what the file really is, then decodes it with a pixel limit. A tiny file can declare 100,000 × 100,000 pixels and exhaust memory when decoded: a **decompression bomb**.

### 2. Re-encoding is sanitization

Photos carry EXIF metadata: GPS location, camera, sometimes names. A screenshot's metadata can name internal tools.
- **What re-encoding does:** writes fresh pixels to a new file, so the metadata is gone. Sharp drops it by default.
- **The catch:** it also drops the *orientation* flag. So you rotate first, then strip.
- **Why keep only the clean version:** keeping the original "just in case" would keep the metadata too.

### 3. Why SVG is refused

An SVG is an XML document that can contain `<script>`, event handlers and links to external resources. Served from your origin, it is an XSS vector. Raster formats can't execute.

### 4. Responsive images and layout shift

```html
<img src="/media/ab12…/960.webp"
     srcset="/media/ab12…/640.webp 640w, /media/ab12…/960.webp 960w, /media/ab12…/1280.webp 1280w"
     sizes="(min-width: 960px) 60vw, 100vw" width="1280" height="720" alt="…">
```

- **`srcset` + `sizes`** let the browser pick the smallest file that looks sharp on that screen (LCP).
- **`width`/`height`** let it reserve space before the image arrives (CLS).
- **The content hash in the URL** means the file at that address never changes, so it can be cached forever.

### 5. Why images ship *inside* the release

If images lived in a public bucket, unpublishing a Case Study would remove the page but leave its screenshots reachable by URL: the same "historical exposure" problem as old deployments (PB-10). Copying exactly the images the live pages use into each release means images follow the same rules as pages: no draft images, no withdrawn images, and they load even when the API is down.

### Interview angles

- *How do you handle user uploads safely?* Detect the type from bytes, enforce size and pixel limits, re-encode to strip metadata, refuse active formats, store privately, serve only through the publication path.
- *Why not serve uploads straight from a bucket?* Because delivery must obey publication state; a public bucket doesn't know what's live.

---

## Frontend primer — themes, first paint, CSP and rich text *(FE-1 to FE-10 approved as principles; CSP, budget and editor gated by SP-F1/F2/F4)*

### 1. Two themes as one variable swap

```css
:root[data-theme="dark"]  { --color-surface: #0b0d10; --color-ink: #ebece8; }
:root[data-theme="light"] { --color-surface: #e4e6e5; --color-ink: #121417; }
.plate { background: var(--color-surface); color: var(--color-ink); }
```

Components reference *roles*, never hex values. Switching theme changes one attribute on `<html>`, so no component re-renders and no JavaScript styling runs.

**SCSS vs CSS variables (FE-1).** Sass variables vanish at compile time: `$mobile: 720px` becomes a literal in the CSS. CSS custom properties live in the browser, inherit, and can change at runtime (a theme switch). So anything a theme or runtime state can change must be a CSS custom property, while Sass handles build-time helpers (breakpoint mixins, calculations).

```scss
@use '../styles/breakpoints' as bp;
.plate { background: var(--color-surface-raised); padding: var(--space-4);
  @include bp.below(mobile) { padding: var(--space-2); } }
```

**Who owns a token? (FE-2)** DESIGN.md is the approved reference; `tokens.json` in code is the implementation source. CI keeps generated files honest (blocking). It also *reports* when the two disagree, but only blocks at the Launch gate, so design and code reconcile deliberately rather than one silently overwriting the other.

### 2. Why a static site needs a tiny inline script for theme and locale

A server-rendered app can read a cookie and send the right HTML. A static file is the same for everyone, so the correct choice must be made in the browser **before the first paint**:

```html
<head><script>/* read stored theme → else prefers-color-scheme → set data-theme */</script></head>
```

It has to be inline and in `<head>`. A deferred script runs after the browser has already painted the wrong theme.

### 3. CSP on static pages: why nonces don't work

A nonce is a random value the server puts in both the CSP header and each allowed `<script>`, different on every request. A static file is built once, so it can't contain a per-request nonce.
- **The alternative:** hashes. The browser runs an inline script only if its SHA-256 matches one listed in the policy.
- **Why it suits us:** static files are fixed, so their scripts can be hashed after the build. That's FE-7's approach, to be proven in a spike.

**Where the policy lives matters.**
- **An HTTP header** covers everything.
- **A `<meta>` policy** applies only from the point the browser parses it. A script placed before it runs unprotected. It also can't express `frame-ancestors` (clickjacking) or report-only mode.
- **So:** header-only directives always go in real headers, and a meta policy must be the first thing in `<head>`.

### 4. Store a tree, not HTML

If rich text is stored as HTML, every render must sanitize it, and one sanitizer bug is an XSS. If it is stored as a small typed tree:

```json
{ "type": "paragraph", "children": [{ "type": "text", "text": "We chose " },
  { "type": "link", "target": { "item": 42 }, "children": [{ "type": "text", "text": "Kysely" }] }] }
```

then rendering maps each node type to a React component. Unknown types are rejected by the schema, text is escaped by React, and links point to item IDs rather than URLs.

This *reduces* the XSS surface; it doesn't abolish it. A stored `javascript:` link, an over-deep tree or an unexpected attribute is still malicious input, so the schema validates on write *and* the renderer re-checks link schemes and never uses `dangerouslySetInnerHTML`.
- **The editor (Tiptap) is just an input device** for that tree. It's replaceable because our schema is the contract.

### Interview angles

- *How do you avoid a theme flash on a statically generated site?* An inline head script before paint, plus a `prefers-color-scheme` CSS fallback for no-JS.
- *How do you do a strict CSP without a server?* Hash-based CSP computed at build time.
- *Why not store HTML from a WYSIWYG editor?* A constrained AST makes XSS a schema question, not a sanitizer question.

---

## Hosting and operations primer *(HO-1 to HO-10 approved as principles; providers chosen after SP-H1)*

### 1. Scale-to-zero and the cold-start bill

Free tiers save money by stopping your process (and sometimes your database) when nobody uses it. The first request afterwards waits for a **cold start**: the container boots, Node loads, the database compute resumes. Render documents about a minute; other platforms are faster. Measure your own.

For the public site this doesn't matter: it's static files. For the CMS it means the first click after a break can be slow, and for publishing it adds to request-to-Live. That's why production hosting is decided *after* measuring staging, not before.

### 2. Containers as the portability layer

A container image packages your app *and* its runtime (Node 26). Any container host, or a plain server, can run the same image. "Build once, deploy many": the image that passed tests on staging is byte-for-byte the one promoted to production.

### 3. Expand/contract migrations

The API, the CMS and the publication lane deploy at different moments, so for a while old and new code share one database.

```text
Release N   (expand):   ADD COLUMN period_start date NULL;  new code writes it, old code ignores it
Release N+1 (contract): DROP COLUMN legacy_period;          only after no running code reads it
```

Never rename or drop in the same release that stops using a column.

### 4. Backups you can trust

A backup that has never been restored is a hope, not a backup.
- **Scheduled work can silently stop:** the CI schedule may be disabled after 60 days of inactivity. So freshness is *visible*: "Last successful backup" appears in the CMS.
- **The drill restores everything together:** database **and** image masters, checks that every referenced master exists, then rebuilds the site.
- **Two systems must agree:** the same "two systems must agree" lesson as the database and the CDN in publishing.

### 5. Why the site deploys through the publication lane

If a code change to the public UI were deployed by a separate pipeline, it could build from one content snapshot while a Publish promotes another, and the last one to finish would win. Sending code releases through the same single lane as content publishes makes "what's live" a single, ordered history.

### 6. Release identity: pinning code and content together (HO-5)

In a database, "what's live" is one row. In a static site, a release is **content × code × contract**, and each can move independently:

```text
10:00  op 51 content  (Project P edited)   code = site_live_code_ref = c7a1   bundle B51
10:02  op 52 code_release  commit 9f3e     content = live set incl. op 51?  → waits: FIFO
10:03  op 51 Live  → site_live_code_ref still c7a1
10:03  op 52 starts: freezes live set (with P's edit) + 9f3e → Live → site_live_code_ref = 9f3e
10:05  op 51 retried?  No: it's Live. A retry of a FAILED op reuses B51 + c7a1, never 9f3e.
```

Without pinning, a job that started late would check out "whatever is on main". It would then ship unreviewed code with yesterday's content, or a new template against a bundle shaped for the old one. A transaction can't prevent this, because the CI runner, the git repository and the CDN aren't in it. **Recording the exact pair** on the operation, and building only that pair, can.

### 7. Backups across two stores (HO-7)

A database dump is internally consistent: one transaction snapshot. The image bucket is a *different* system with no shared transaction.

```text
02:00  pg_dump (references asset 77)          02:10  masters sync
   ↑ between these, asset 77 is deleted and its object removed → backup has the row, not the image
```

The fixes are ordering and delay, not a transaction:
- **Dump first, then sync.**
- **Never delete a master object until two backup cycles have passed** since its row was deleted.
- **Verify the pair** in the restore drill (rows without objects fail it).
- **Protect the backup bucket:** separate credentials that can write but not delete, plus versioning and retention, so the same mistake or attacker can't erase both copies.

### 8. When exactly is a release frozen? (approved timing)

Freezing too early loses work; freezing too late lets the ground move under a running build.

```text
10:00  op 60 requested (P edited)      → only P's candidate revision is fixed
10:00  op 61 requested (Q edited)      → only Q's candidate revision is fixed; waits in the lane
10:01  op 60 dequeues: base = live set + code c7a1; manifest = base ⊕ P'; bundle digest d60   (frozen)
10:02  op 60 Live
10:02  op 61 dequeues: base = live set (now incl. P') + c7a1; manifest = base ⊕ Q'; digest d61 (frozen)
```

- **Why at dequeue:** if op 61 had frozen at 10:00, its manifest would contain the *old* P, and publishing it would silently undo op 60.
- **Why not later:** after dequeue nothing may change, so a retry rebuilds byte-identical input (checked by the digest).

### 9. Keeping 30-day-old backups restorable (BK-INV)

"Delete the image 72 hours after its row" protects tonight's backup, not last month's.
- **The invariant:** every retained database backup can find its images.
- **How it holds:**
  - the backup bucket is append-only for the backup job;
  - copies expire only 37 days (30 + margin) after they stop being current;
  - the primary copy is deleted only once the backup copy is verified;
  - all deletions pause if backups fall behind.
- **The result:** an image referenced by a 30-day-old dump is always still in the backup bucket.

### Interview angles

- *How do you make a static-site deploy reproducible?* Freeze the content manifest, the code commit and the data contract on the release record; retries rebuild exactly that.
- *How do you back up two systems that can't share a transaction?* Order the steps, delay destructive actions past a backup cycle, and verify consistency in drills.
- *How do you run a production system for near $0?* Static public delivery, scale-to-zero dynamic parts, measured cold starts, and portable packaging, so you can move to a paid tier the day the evidence says so.
- *How do you deploy schema changes without downtime?* Expand/contract, with migrations as a separate, tested step.
- *How do you know your backups work?* Restore drills and visible freshness, never a cron job alone.

---

## Finalize — what independent review found, and why it matters *(recorded 2026-11-06)*

Seven reviewers, each with a fresh context, read the finished spine. Every unit looked right on its own; the holes were at the **seams**, where two parts each followed the rules and still didn't fit:

| Seam | What could go wrong | Rule that closed it (AD) |
|---|---|---|
| Who may change a publication's status | The executor marks "failed" after the host already promoted it, voiding NDA records | One state machine, one transition function; the executor only reports events (AD-10, AD-11) |
| Contract versions | After two upgrades the API can't build the live code's bundle, so even repair fails | The API supports every contract still needed by live or rollback code; deploys check it (AD-24, AD-20) |
| Repair vs the queue | Repair waits behind the stuck operation it should fix | Repair may go first, without breaking exclusive promotion (AD-10) |
| "Parent is sensitive" | Read from a stale copy, so a grandchild skips the NDA checklist | One recursive `effectiveSensitivity()` everywhere (AD-9) |
| Bootstrap | A password alone could open TOTP enrolment | A single-use CLI enrolment token (AD-14) |
| `edit_version` | Publishing bumps it, so an open editor gets a false conflict | It versions only the working copy (DM-7 amended, AD-5) |

**Two lessons for interviews:**
- **Review for integration, not just correctness.** Ask: "can two compliant builds still disagree?" That question found every critical issue here.
- **Verify against the version you'll run.** One of my source readings came from the library's `main` branch, and the pinned release behaved differently (backup codes were already encrypted by default). Pin, then verify against the pin.

---

## Closing E1–E3 — two version numbers, a rollback window, and fencing tokens *(approved 2026-11-07; hosting-dependent parts conditional on SP-8 and SP-H1)*

Three interpretation points were left after Finalize. Each one is a classic distributed-systems question in a small setting, so each is worth understanding on its own.

### E1. Why one version number was not enough

`edit_version` answers *"has the content I'm editing changed?"*. It cannot answer *"is the working copy I'm editing still the same working copy?"*. Those are different questions, and the Live step showed it:

```text
t0  Tab A opens Project 42         W present  edit_version 12  working_generation g7
t1  Publish (captures v12, g7)     status: publishing             tokens unchanged → no conflict
t2  Live: v12 == captured, g7 == captured
    → W equals the new live revision, so W is cleared            edit_version 12  working_generation g8
t3  Tab A types more and saves with If-Match "g7.12"
```

With only `edit_version`, the Save at t3 would match (`12 == 12`) and quietly recreate a working copy the Live step had just retired. With the generation, the server sees `g7 ≠ g8` and answers **412 `working_copy_replaced`**, with `base_preserved: true` (Tab A's edits are based on exactly what went live). The CMS keeps the text, explains that the working copy was cleared, and lets you inspect or copy your changes. It never retries the Save on its own; you choose how to continue (UX-H9).

What stays quiet, on purpose:
- **Save during Publishing.** You save at v13 while v12 is in flight. At Live, `13 ≠ 12`, so W is kept, the generation stays g7, and your editor never sees a conflict.
- **Publication-only transitions** (queued, building, promoting, a Live that keeps W): neither token moves.

What changes the generation: Live clearing W, Unpublish materializing W from the live revision, Discard, Delete. Each of these replaces the *thing* you were editing, not just its content.

**The pattern:** separate a *content version* from an *incarnation* (sometimes called an epoch or generation). Databases, caches and distributed locks use the same split. A version tells you about edits; an incarnation tells you whether the object you hold a reference to was recreated.

### E2. A rollback window, not a museum

"Support every release ever published" sounds safe, but it means the API can never delete old render-model contract code. The window turns that into a bounded promise:

```text
code_release history (reached Live):  c1  c2  c3  c4  [c5 = current]
rollback candidates:                              c3  c4
contract versions the API must keep:  those of c3, c4, c5, any unfinished code_release, and its own head
c1, c2's versions:                    retirable once the deploy-time check proves nothing needs them
```

Content publications don't count: they reuse the current code ref, so counting them would often leave no older code to roll back to.

A rollback **rebuilds**: older code + *today's* authorized live content (never a historical content snapshot), built and verified like any release. It never resurrects an old deployment, so old deployment URLs can stay deleted (H-ISO-2). Because old code meets new content, eligibility is checked three times (enqueue, dequeue, promote-intent): is the commit still in the window, can today's content be projected into that code's contract version without silently dropping something safety-relevant, and is the commit still buildable from its pinned lockfile?

The window size (two) is a guess to revisit after real deployment and recovery tests.

### E3. Fencing tokens, and their limit

A *lease* says "you may work on this until time T". Leases alone are unsafe: a paused process can wake after T and still act. A **fencing token** fixes that. Each new owner gets a strictly larger number, and the resource rejects anything carrying a smaller one. This design uses two:
- **`lease_epoch`**, per operation: which *attempt* of this operation is current.
- **`promotion_fence`**, one per lane: who may *promote* right now. A repair taking over bumps it, and bumps the `lease_epoch` of everything it supersedes.

Stale callbacks are rejected (409) and never change state. They are not ignored: a late "I promoted" from a superseded attempt is a hint that the public site may have changed, so it triggers a fresh observation.

**The limit.** The database can refuse a stale executor's *messages*, but it cannot reach out and stop a deployment that is already running on the host:

```text
t0  op 41's deploy job checks fence 9 → ok, starts host switch (slow)
t1  repair takes over: fence → 10, op 41 superseded
t2  repair promotes its release
t3  op 41's slow switch completes → stale release is live again
```

So the fence has to reach the host side too (H-FENCE-1): a host that only accepts a switch carrying the current fence or the expected predecessor, a deploy path proven to be serialized so the fenced owner's switch always lands last, or an equivalent. Until the bake-off proves which mechanism a host offers, a repair is not marked repaired just because the marker looks right. It also needs evidence that no superseded deployment is still pending. Without that evidence it stays `needs_attention`.

**What the seam review added.** A fresh reviewer found the race the fence alone missed:

```text
t0  op 41 (an Unpublish) stuck in needs_attention; Owner starts a repair
t1  repair dequeues: base frozen = live set WITH the item (Unpublish never reached Live)
t2  op 41's late switch lands; reconciler rolls it forward → item is now unpublished in the DB
t3  repair promotes its t1 base → withdrawn item is public again
```

Two rules close it. First, the repair fixes and fences its superseded set *at dequeue*, not later. Second, its promote-intent re-checks that the frozen base still equals the DB live set; if not, it fails before exposure. A second rule keeps the lane alive: a repair held in `needs_attention` can itself be superseded by a new Owner-initiated repair, so the lane always has an exit. **Lesson:** a snapshot taken at time T plus a guard checked at time T+n leaves a window; re-validate the snapshot at the point of no return.

### Interview angles

- *What's the difference between a version and a generation?* A version counts changes to an object; a generation identifies which incarnation of the object you're talking to.
- *Why isn't a lease enough for mutual exclusion?* Process pauses and network delays let an expired holder act late; fencing tokens make the resource reject it.
- *Can a database lock protect an external system?* Only if the external system checks the token too. Otherwise you need serialization on that side, or you must treat the outcome as unknown.
- *Why bound your rollback window?* Unbounded backward compatibility is a cost that grows forever; a bounded, tested window is a promise you can keep.
