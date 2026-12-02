---
id: 6
type: story
title: "Export endpoint and read-only export credential"
parent: epic-publish-project
covers: [R6, R8, R9]
after: [5, 8.7]
refined: true
hitl: false
risk: high
---

# Export endpoint and read-only export credential

## Description

`GET /api/export` serves the live set of Projects, built by the render-model builder (8.7), together with the desired `content_version`, the export schema version and the API's commit, read in one database snapshot and only to the holder of the read-only export credential. It is the second entry of the epic's tracer (5 → 6 → 15 → 16 → 17): `site-sync` reads it (which of its jobs hold the credential is settled in 9.15 and 9.18), and it never serves a Working Copy, a Draft, Owner-only data, auth data or secrets. When any live revision is malformed, inconsistent or NDA-sensitive, the whole export fails safely and the deployed site keeps serving. API only: no CI workflow, deploy, site build, CMS screen or owner authentication.

## Requirements

1. **The export credential is the only way in** (R9)
   **Given** the production composition root, configured with the SHA-256 digest of one export credential (32 cryptographically random bytes written as 64 lowercase hexadecimal characters)
   **When** `GET` or `HEAD /api/export` arrives with exactly one `Authorization` header whose value is `Bearer` and that credential
   **Then** the request is served (criteria 3–11 and 13)
   **And** only the credential's SHA-256 digest is held in configuration; the credential itself is configured nowhere in the API
   **And** after rotation (the API restarted with a new credential's digest), the old credential gets 401 and the new one is served

2. **Everything else is refused before any lookup** (R9)
   **Given** any composition root
   **When** an export request has no `Authorization` header, more than one, more than one credential in it, another scheme, extra whitespace, a value that is not exactly 64 lowercase hexadecimal characters, the wrong credential, or the credential presented only in a cookie, a query parameter or a header other than `Authorization`
   **Then** it gets the same 401 `unauthenticated` problem as every other refusal, with no hint of what failed, before body parsing, handlers or any database access
   **And** the export credential is refused (401) on every `owner` route and adds nothing on `public` routes
   **And** every composition root, the test root included, answers 401 to an export request without a valid credential, and no route serves the export without the credential

3. **Every export response is uncacheable** (R8, R9)
   **Given** any export request, `GET` or `HEAD`
   **When** it is answered: 200, 401, 500 or 503
   **Then** the response carries `cache-control: no-store`

4. **One consistent snapshot** (R6)
   **Given** the supported lifecycle operations (create, Save, Discard and Publish) running concurrently with an export
   **When** the export reads `site_state.content_version` and the live set
   **Then** a Publish that commits between the version read and the live-set read of the same export is invisible to both: the export shows the state before that Publish, with its version
   **And** for an export at version V, the live set is exactly the Projects whose latest Publish committed at a version up to V, each with the revision it went live with

5. **Live set only** (R6, R8)
   **Given** Drafts, Published Projects with and without Pending Changes, and content planted only in Working Copies
   **When** the export is served
   **Then** it holds exactly one render model per live Project, built from that Project's live revision, and no Draft, Working Copy or Working Copy value appears in it
   **And** a live item whose live revision cannot be read fails the export (criterion 10); the live set is never shortened silently

6. **Only allowlisted public fields leave the API** (R8, R9)
   **Given** one distinct sentinel planted in each place that must never be exported: a Draft, a Working Copy of a live item, and an unknown key in a live revision's body or governance (for example an anonymized employer name)
   **When** the export is requested, whether it succeeds or fails
   **Then** no response body and no log line contains any of the sentinels
   **And** no exported model carries an Owner-only field (today the NDA flag)
   **And** a live revision carrying an unknown body or governance key fails the export (criterion 10) rather than being exported with the key dropped

7. **NDA defence in depth before transformation** (R8, R9)
   **Given** a live revision
   **When** the export prepares it, before any render-model transformation
   **Then** its stored `nda_effective_sensitive` and the effective sensitivity of its stored governance must both be strictly `false`; otherwise the export fails (criterion 10), including when only one of the two says sensitive

8. **Every exported model is the builder's** (R6, R8)
   **Given** a live revision that passed criterion 7
   **When** the export transforms it
   **Then** the exported model equals the Project render-model builder's output for that revision's stored schema version, body, governance, slug and available Locales
   **And** any builder refusal fails the export (criterion 10); a partial model or a skipped item never reaches the response

9. **A complete, valid, deterministic envelope** (R6, R8, R9)
   **Given** the built models, the snapshot's `content_version` and the configured commit
   **When** the response is prepared
   **Then** the envelope `{ exportSchemaVersion, contentVersion, commit, projects }` passes `exportSchema` in full before a 200 is sent; otherwise the export fails (criterion 10), and a duplicate slug fails there
   **And** every exported item's `live_content_version` is at least 1 and at most `contentVersion`; otherwise the export fails
   **And** Projects are ordered by slug in code-point order, and for unchanged committed database state, API commit and configuration, repeated exports are byte-identical
   **And** an empty live set returns 200 with `projects: []` and the current `contentVersion`, while a missing `site_state` row fails the export and is never treated as an empty site

10. **The whole export fails safely** (R8)
    **Given** any failure in criteria 5–9
    **When** the export is requested
    **Then** it answers 500 `internal_error` with only the generic problem body: no source content, builder reason or issue path, raw validation text, governance value, item identity, credential or digest
    **And** the server writes one structured log line naming an allowlisted reason category and, where one applies, the item id and revision id, and nothing else from the content

11. **A lock wait is bounded** (R8, R9)
    **Given** an export whose reads wait on a conflicting lock (for example a migration's table lock) past the existing short `lock_timeout`
    **When** the timeout expires
    **Then** it answers 503 `lock_timeout` with the generic problem body, changes nothing, and logs no content

12. **Required configuration fails startup safely** (R9)
    **Given** the production composition root
    **When** `API_COMMIT_SHA` (40 lowercase hexadecimal characters) or `EXPORT_CREDENTIAL_SHA256` (64 lowercase hexadecimal characters) is missing or malformed
    **Then** startup fails with exit 1 and a message naming the variable, never its value
    **And** the README's API startup documentation and the existing test configuration are updated for both variables

13. **No credential, digest or content in logs** (R9)
    **Given** every request path above, success and failure
    **When** its log lines are captured
    **Then** none holds the credential, its digest or any exported or refused content

14. **Rotation and compromise are documented** (R9)
    **Given** the AD-22 requirement for incident recovery of a compromised export credential
    **When** the story is done
    **Then** a secret-free runbook covers generating a credential, its digest, rotation (new CI secret, new digest, API restart; the old credential then gets 401) and compromise recovery, and states two deployment prerequisites: the credential travels only over HTTPS, and access to API logs is restricted to the Owner

## Constraints

- Tests (DoD item 2, lean strategy): unit tests for the pure parts (credential parsing and digest comparison, configuration parsing, the fold from stored rows to the envelope with every failure category and the ordering); real-PostgreSQL integration tests on PostgreSQL 18 and in the conditional PostgreSQL 17 job for the authorization matrix, live-set isolation, leakage, NDA defence in depth, malformed and inconsistent revisions, the empty live set, `exportSchema` validation of every 200, log capture, and snapshot consistency under a concurrent Publish. No Playwright: nothing here reaches a browser.
- Concurrency tests synchronize deterministically with the existing lock-holder sessions and `pg_stat_activity` polling, or with a narrow test seam; no fixed sleeps and no runtime configuration flag. Implementation verification shows that criterion 4's between-reads test fails when `REPEATABLE READ` is replaced by `READ COMMITTED`.
- The export reads `site_state.content_version` and the live set in one `REPEATABLE READ, READ ONLY` transaction; the snapshot is the one PostgreSQL takes at the transaction's first snapshot-taking statement, not at `BEGIN` (D3).
- The presented credential is hashed with SHA-256 and the fixed-length digests are compared in constant time (D1); the independent security review confirms it.
- The export handler is registered only under the `export` policy in every composition root; the test root gets no `public` twin of it (unlike the Project handlers), so tests reach it with a real test credential.
- Sensitivity is computed only by the existing `effectiveSensitivity` domain function; no other code recomputes it (AD-9; Story 9.5 Constraints; Story 8.7 D4).
- The export reuses `buildProjectRenderModelFromRevision` and passes it the stored values exactly as PostgreSQL returns them (the builder's JSON-shaped input precondition, deferred-work.md, Story 8.7 builder entries); it never re-implements the mapping.
- Safety claims are scoped to the supported lifecycle operations; this story claims no protection from out-of-band writes, database corruption or a compromised database role (deferred-work.md, Story 9.5 grants and hardening entries).

## Boundaries

- Not here: provisioning the credential as a CI secret, the secret inventory and log-access controls (4.6); setting `API_COMMIT_SHA` and HTTPS in deployment (4.5); the `site-sync` workflow, the build from real data, CI-log hygiene for export failures and the empty-export site build (9.15, 9.17); Decide (9.18); deploy (9.16); dispatch and visibility (9.9); owner authentication (epic 7); CMS Preview (8.8); media (AD-16); other content types; rate limiting; a database credential table, rotation endpoint, several active credentials or an export database role; the deferred database hardening from Story 9.5.
- Must not change: the fail-closed route-policy frame (one policy per route, the guard first, no composition root able to weaken a policy); the Project routes' behaviour and responses; the builder's contract; `exportSchema` and export schema version 1; the logging contract.
- Touch point: `apps/api` composition roots and route guard — the `export` policy branch; owner: this story. `packages/contracts` — read only.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies. Every criterion except the runbook's deployment prerequisites is CI-verifiable; HTTPS transport and restricted log access are infrastructure requirements verified with 4.5 and 4.6, never claimed here.
- High risk (publication security and a credential): an independent security review of the credential path, the refusal paths and the leakage suite (DoD item 5).
- Owner Learning Summary: why one `REPEATABLE READ, READ ONLY` transaction makes the version and the live set agree; why a hashed high-entropy credential needs no slow hash; why a refused revision fails the whole export; what the export trusts and what it re-checks.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/epic-publish-project.md, Requirements R6, R8, R9; Notes (Story 9.6 decisions and handoffs)
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-5 (isolation, lock_timeout), AD-9, AD-10 (Decide, deployed commit), AD-12, AD-15 (`export` policy and credential), AD-20, AD-22 (secret inventory, incident recovery, logging), AD-24 (live set, allowlist, export schema version)
- prd — _bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md, FR-19
- handoffs — _bmad-output/initiative-portfolio-cms/deferred-work.md, Story 9.5 entries (export handoff, grants), Story 8.7 builder entries (input precondition, 9.6 diagnostic security), Work index page / 6.1 zero-Projects entry
- prior stories — _bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-publish-transaction-revision-slug-nda-commercial-block-and-v.md, Notes (D5, D7); _bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-render-model-builder-for-project-in-the-api-domain.md, Notes (D1–D5)

## Notes

- Risk: high: a wrong export makes drafts, Owner-only or NDA content public, or leaks a credential that reads the live set.
- Check beyond the criteria: the independent security review named in the Definition of Done, plus a leakage suite that plants one sentinel in every non-exported place (Working Copy, Draft, an unknown body or governance key such as an anonymized employer name) and greps every response and log line for all of them.
- Waits on 5 because: the live set, the revision snapshot columns and `content_version` (done). Waits on 8.7 because: the render-model builder (done).
- Decision: 2026-12-02, Owner (D1, with clarifications). One canonical credential: 32 cryptographically random bytes as 64 lowercase hexadecimal characters. Only its SHA-256 digest is in API configuration (`EXPORT_CREDENTIAL_SHA256`); fixed-length digests are compared in constant time. One active credential; rotation is a new CI secret, a new digest and an API restart, after which the old credential gets 401. No database credential table, rotation endpoint, several active credentials or other authentication infrastructure.
- Decision: 2026-12-02, Owner (D2, with clarifications). `API_COMMIT_SHA` and `EXPORT_CREDENTIAL_SHA256` are required; missing or malformed values fail startup naming the variable, never the value (criterion 12). The deploy step (4.5) sets the commit.
- Decision: 2026-12-02, Owner (D3, with clarifications). `REPEATABLE READ, READ ONLY`. The snapshot is taken at the first snapshot-taking statement, not at `BEGIN`. Ordinary non-locking `SELECT`s do not conflict with Publish's row locks, but other lock conflicts (for example a migration's table lock) remain possible, bounded by `lock_timeout`. SERIALIZABLE adds nothing to a read-only transaction while Publish runs at READ COMMITTED.
- Decision: 2026-12-02, Owner (D4). Both the stored `nda_effective_sensitive` and the recomputed `effectiveSensitivity` must be strictly `false` before transformation (criterion 7).
- Decision: 2026-12-02, Owner (D5, with clarifications). Export integrity failures answer the generic 500 `internal_error`; no new ProblemCode. Server-side diagnostics are minimal: an allowlisted reason category and safe identifiers (item id, revision id) only. Restricted access to API logs is an infrastructure requirement (handoff to 4.6), not assumed verified.
- Decision: 2026-12-02, Owner (D6). Projects are ordered by slug in code-point order.
- Decision: 2026-12-02, Owner (D7). An empty live set is 200 with `projects: []`; the site build's empty-export case stays with 9.15 and 9.17 (deferred-work.md, 6.1 zero-Projects, Owner 2026-11-13).
- Decision: 2026-12-02, Owner (D8). The version consistency check is in (criterion 9). It checks what the export reads; it is not the deferred database hardening.
- Decision: 2026-12-02, Owner (D9). This story writes the rotation and compromise runbook (criterion 14); 4.6 folds it into the secret inventory.
- Decision: 2026-12-02, Owner (D10). The source conflicts found in refinement are recorded in the epic's Notes and settled in 9.15 and 9.18 refinement; the downstream handoffs are recorded on the receiving entries.
- Decision: 2026-12-02, Owner. Story 9.5's accepted database-permission limitations add no concrete risk to this endpoint: it reads as `portfolio_api` in a READ ONLY transaction, a sensitive revision is caught by criterion 7 whatever the live pointer names, and an impossible version by criterion 9. The deferred hardening stays deferred.
- Decision: 2026-12-02, Owner. "The owner session refused on export" (entry verify line) is met by criterion 2 until epic 7 exists: no owner session can be presented today. Story 7.3 keeps the `export` route export-only (handoff on its entry).
- Finding (refinement, 2026-12-02): the live pointer's foreign key `(live_revision_id, id)` → `published_revision (id, item_id)` means every supported write leaves a live item's revision present and of the same item, so a join cannot drop it under supported operations. No constraint requires a `project` row for a `content_item` of type `project`, and `site_state` has at most one row but nothing guarantees one. Criteria 5 and 9 therefore fail the export on a missing revision or `site_state` row rather than relying on either.
- Open question (for the Plan): Node's HTTP parser keeps only the first `Authorization` header and drops repeats, so criterion 2's "more than one header" needs the raw headers. The Plan shows how.
- Open question (for the Plan): the narrow seam or barrier that lets criterion 4's test commit a real Publish between the version read and the live-set read of one export. No table lock can pause the export's reads without also blocking Publish, which reads and writes the same tables.
- Open question (for the Plan): where the runbook lives (no `docs/runbooks/` exists yet) and the exact reason-category list for criterion 10's log line.
