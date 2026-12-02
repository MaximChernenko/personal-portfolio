---
title: 'Story 9.6: Export endpoint and read-only export credential'
type: 'feature'
ticket: '6'
created: '2026-12-02'
status: 'done'
baseline_revision: 'ef7547bec8c73f7f7c5da7c370b10d239b606b8f'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'security']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-export-endpoint-and-read-only-export-credential.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Publish (9.5) produces a live set and a desired `content_version`, but nothing serves them. `site-sync` (9.15, 9.18) has nothing safe to build from, and the `export` policy still refuses every request.

**Approach:**
- `GET /api/export`, guarded by one hashed export credential that the route guard checks before any lookup.
- It reads `site_state.content_version` and the live set in one `REPEATABLE READ, READ ONLY` transaction.
- A pure domain fold checks NDA sensitivity, runs the 8.7 builder, checks versions, orders the Projects and validates the full envelope with `exportSchema`. Any failure fails the whole export with a generic 500.
- The ticket's 14 criteria are the acceptance criteria.

## Boundaries & Constraints

**Always:**
- **Ticket decisions D1–D10 (Owner, 2026-12-02; ticket Notes), plus the Owner's planning guidance of 2026-12-02:**
  - **Credential:** one canonical credential, 64 lowercase hex characters. Configuration holds only its SHA-256 digest (`EXPORT_CREDENTIAL_SHA256`). The presented credential is hashed and compared to it with `crypto.timingSafeEqual` on two 32-byte buffers. There is one active credential and no overlap window.
  - **Header:** exactly one `Authorization` header, counted from `request.raw.rawHeaders` because Node keeps only the first `authorization` in `headers`. Its value must match `^Bearer [0-9a-f]{64}$` exactly. Anything else is 401. Cookies and the query string are never read. Global HTTP parser options (such as `joinDuplicateHeaders`) stay unchanged.
  - **Configuration:** `API_COMMIT_SHA` (`^[0-9a-f]{40}$`) and `EXPORT_CREDENTIAL_SHA256` (`^[0-9a-f]{64}$`) are required. Missing or malformed values throw `ConfigurationError`, naming the variable and never its value.
  - **Ordering and refusal:** the credential check runs in the root `onRequest` guard, before body parsing, handlers or the database. Every export response, 401 and HEAD included, carries `cache-control: no-store`.
  - **Snapshot:** `db.transaction().setIsolationLevel('repeatable read').setAccessMode('read only')`. The first statement is `SET LOCAL lock_timeout` (reusing `WRITE_LOCK_TIMEOUT`), then the version read, then the live-set read. PostgreSQL takes the snapshot at the first snapshot-taking statement.
  - **Integrity checks:**
    - both the stored `nda_effective_sensitive` and `effectiveSensitivity(governance)` must be strictly `false`;
    - the builder receives the stored values exactly as `pg` returns them;
    - `1 ≤ live_content_version ≤ contentVersion`, compared as `BigInt`, and `contentVersion` must be a safe integer;
    - a missing `site_state` row fails the export;
    - a live pointer with no matching revision fails the export.
  - **Order:** Projects are ordered by slug, using code-unit comparison. Slugs are ASCII, so that is code-point order.
  - **Envelope:** it passes `exportSchema` (with `safeParse`, C2) before any 200 is sent.
  - **Failure response:** 500 `internal_error` with the generic body only. The server logs one `error` line with `{ exportFailure: { reason, itemId?, revisionId? } }`, where `reason` comes from the closed list in Design Notes.
- **Plan decisions, Owner 2026-12-02 (plan approved, "Approve and stop"):**
  - **PD1:** the route guard gains only a required credential digest. There is no injectable authenticator, callback or authorization override.
  - **PD2:** `Bearer` is matched in exact case. The HTTP parser strips whitespace at the start and end of a header value (RFC 9110), so "extra whitespace" means whitespace inside the value.
  - **PD3:** export failures are logged at `error` level, as one structured line with a reason from the closed list.
  - **PD4:** the Owner also approved:
    - duplicate `Authorization` detection through `rawHeaders`, with the real-HTTP tests;
    - the required configuration and the shared test-env helper;
    - `REPEATABLE READ, READ ONLY`;
    - the LEFT JOIN with explicit live-revision checking;
    - the pure domain fold with fixed failure categories;
    - the test-only Kysely plugin and the isolation-level mutation check;
    - the README runbook;
    - the estimated size and the full plan length, as one cohesive story.
- **Clarifications, Owner 2026-12-02:**
  - **C1:** every existing startup and test path handles the required configuration. No production credential default and no authentication bypass anywhere.
  - **C2:** output-schema validation failures are handled explicitly, with `safeParse` and the `invalid_envelope` reason. No raw Zod error, validation payload or source content reaches the shared error handler, the logger or a response.
  - **C3:** integration tests verify `cache-control: no-store` on every export response:
    - early authorization refusals;
    - HEAD;
    - integrity failures;
    - lock timeouts (503);
    - errors answered by the shared error handler.
  - **C4:** the README keeps the rotation procedure's documented limits (no overlap window; the CI secret and the API digest change together, then the API restarts) and the deployment prerequisites (HTTPS-only transport, Owner-only log access) as stated, never as verified.
- **Rotation runbook:** it goes in the README "API" section, not a new documentation hierarchy. It covers generation, the digest, provisioning, rotation (no overlap: the CI secret and the API digest must be changed together, then the API restarts, and runs started in between fail with 401 and are retried), compromise recovery, HTTPS-only transport and Owner-only log access as deployment prerequisites.
- **Story size:** one cohesive story, with no split for criteria count or plan length.
- **Review:** high risk, so an independent security-focused review.
- **Tests:** real PostgreSQL 18 and 17 for the integration tests; no fixed sleeps; no runtime flags; no production-only hooks for tests.
- **Git order:** no staging or commit until Build, Review and Owner approval. The order is then:
  1. the 8.7 closure commit (its plan and `docs/contribution-log.md`);
  2. the 9.6 refinement commit (the ticket, epic file and the three `tickets.toml` files);
  3. the 9.6 implementation commit.

  The 9.6 contribution-log entry is written after the first commit exists. Build happens on `story/9-6-export-endpoint` from `main`, carrying those uncommitted files unchanged.

**Never:**
- No database credential table, rotation endpoint, several active credentials, export database role, migration, rate limiting or new authentication infrastructure.
- No public twin of the export handler in the test root.
- No change to the Project routes, the builder, `exportSchema`, `EXPORT_SCHEMA_VERSION`, `effectiveSensitivity` or the logging contract.
- Never log or return the credential, its digest, content values, raw validation errors, builder issue paths or governance values.
- No changes to `deferred-work.md` except entries appended at its end.
- Do not edit the 8.7 closure files, the 9.6 ticket, `epic-publish-project.md`, or any `tickets.toml`.
- No deployment, CI, site-build, Decide, owner-auth or Preview code. No Playwright specs.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected | Error handling |
|---|---|---|---|
| Authorized | one valid `Authorization: Bearer <cred>` | 200 envelope, `no-store` | — |
| Duplicate header | two `Authorization` lines, the valid one first or last | 401 `no-store`, no DB access | guard |
| Malformed | wrong scheme or case, inner double space, upper-case hex, 63/65 characters, a comma list, a cookie or query only | 401, identical body | guard |
| Rotated | old credential after a restart with a new digest | 401; the new credential gets 200 | — |
| Empty live set | no live Project | 200 `projects: []` with the current version | — |
| Sensitive | stored flag `true`, or governance sensitive, or one of the two | 500 generic | logged `nda_*` |
| Malformed revision | schema version, unknown key, availability, publish tier | 500 generic | logged with the builder's reason |
| Inconsistent | `live_content_version > contentVersion`, a duplicate slug, a missing revision or `site_state` row | 500 generic | logged with its reason |
| Publish between reads | Publish commits after the version read | 200 showing the state before that Publish | — |
| Lock wait | a migration's `ACCESS EXCLUSIVE` held past `lock_timeout` | 503 `lock_timeout`, `no-store` | root error handler |

</frozen-after-approval>

## Code Map

- **`apps/api/src/adapters/http/policies.ts`** -- `installRoutePolicies(app)` becomes `installRoutePolicies(app, { exportCredentialDigest })`. It takes a required 32-byte `Buffer`, with no callback or override. Its `export` branch calls the credential check; a refusal sets `no-store` and sends 401. Update the header comment.
- **`apps/api/src/adapters/http/app.ts`** -- `BuildAppOptions` gains a required `exportCredentialDigest` and passes it on. Both composition roots must supply it.
- **`apps/api/src/production.ts`** -- add parsers next to `databaseUrl`: `apiCommit(env)` and `exportCredentialDigest(env)`. `productionRoutes({ database, commit })` registers the export routes. `startupFailureLine` already prints only `ConfigurationError` messages.
- **`apps/api/src/application/projects.ts`** -- reuse `WRITE_LOCK_TIMEOUT` (exported). Do not change `publishProject`.
- **`apps/api/src/domain/project-render-model.ts`** -- `buildProjectRenderModelFromRevision` and its refusal `reason` values. **`apps/api/src/domain/nda.ts`** -- `effectiveSensitivity`.
- **`packages/contracts`** -- read only: `exportSchema`, `EXPORT_SCHEMA_VERSION`, `Export`.
- **`apps/api/src/adapters/http/problem.ts`** -- `sendProblem`. 55P03 and 40P01 already map to 503 through `handleError`.
- **`apps/api/src/testing/test-app.ts`** -- the root needs a digest. The `/__test/export/items/:id` probe stays.
- **Callers of `buildProductionApp`** -- 19 `{ DATABASE_URL: … }` envs in:
  - `production.test.ts`, `route-policies.test.ts`;
  - the 6 `adapters/http/*.integration.test.ts` files.

  `migrator.integration.test.ts` uses `MIGRATION_DATABASE_URL` and is unaffected.
- **`apps/api/src/route-policies.test.ts`** -- the production table gains `GET`/`HEAD /api/export export`, and the test-root protected count changes from 13 to 15.
- **`apps/api/src/testing/lifecycle-seed.ts`** -- `seedProject(connection, state, options)` for the live-set fixtures.
- **Test patterns:**
  - `project-publish.integration.test.ts`: `lockWaiters`, `holdLock`, `statementsOf`, the migrator connection;
  - `policies.integration.test.ts`: the lookup counter and no-connection assertions;
  - `logging.test.ts`: log capture.
- **Known facts:**
  - `light-my-request` 6.8 reproduces repeated headers in `rawHeaders` but has no `headersDistinct`.
  - Kysely 0.29.8 emits `start transaction isolation level repeatable read read only`.
  - Kysely plugins (`withPlugin`) are kept inside transactions, and `transformResult` is async.
  - Node 24.12 runs locally, with 26.13 pinned in `.nvmrc`; `rawHeaders` is stable on both.

## Tasks & Acceptance

**Execution:**
- [x] **`git switch -c story/9-6-export-endpoint`** from `main`. Confirm the five uncommitted refinement files and two closure files are carried unchanged by checking their checksums before and after.
- [x] **New `apps/api/src/adapters/http/export-credential.ts`** (+ unit test):
  - `parseDigest`;
  - `presentedCredential(rawHeaders)`, which returns the credential or `undefined` from the rules above;
  - `matches(credential, digest)`, using SHA-256 and `timingSafeEqual`.

  The unit test covers every row of the matrix that concerns the header.
- [x] **`policies.ts`, `app.ts`** (+ `policies.test.ts`): the `export` branch and the required digest option. The guard sets `no-store` on export refusals. Every existing probe still gets 401 without a credential.
- [x] **New `apps/api/src/domain/project-export.ts`** (+ unit test): the pure `buildProjectExport({ contentVersion, commit, rows })`, returning `{ ok, export } | { ok: false, failure }`. Unit tests: each reason category, both NDA directions, the ordering, the empty set, safe-integer limits, and that a failure never carries content.
- [x] **New `apps/api/src/application/export.ts`**: `readProjectExport(db, commit)`, the snapshot transaction. It selects only the revision and pointer columns it needs: never `working_*`, `db_epoch` or `discarded_at`. Rows come from `content_item` (`type = 'project'`, live pointer not null) LEFT JOINed to `published_revision` on `(id, item_id)`, ordered by `content_item.id` so the first failure reported is deterministic.
- [x] **New `apps/api/src/adapters/http/export.ts`**: `exportRoutes({ database, commit })`, registering `GET /export` with `policy: 'export'` and a route-scope hook that sets `no-store` on every response. On failure it logs the line and sends `internal_error`; database errors are thrown to the root handler.
- [x] **`production.ts`** (+ `production.test.ts`): parse and wire both variables. Tests: missing, empty, malformed and upper-case values for both, each naming the variable only.
- [x] **`test-app.ts`**: a per-process random test credential and digest, exported as `TEST_EXPORT_CREDENTIAL`, plus a `productionTestEnv(databaseUrl)` helper. Update all 19 call sites and `route-policies.test.ts`.
- [x] **New `apps/api/src/adapters/http/export.integration.test.ts`**, run through the test root on real PostgreSQL:
  - the authorization matrix: the lookup counter stays 0 and the pool is never touched on refusal; the export credential is refused on every owner route; rotation, using two apps with different digests;
  - `no-store` on 200, 401, 500, 503 and HEAD;
  - live-set isolation and the sentinel leakage suite across responses and captured logs;
  - every failure category with its log line;
  - an empty live set, and a missing `site_state` row deleted as the migrator;
  - every 200 response parsed with `exportSchema`;
  - byte-identical repeat exports;
  - the 503 case, with the migrator holding `LOCK TABLE site_state IN ACCESS EXCLUSIVE MODE` and `lockWaiters(1)`;
  - statement capture: `start transaction isolation level repeatable read read only` and both reads inside it;
  - the snapshot tests (Design Notes);
  - the real-HTTP duplicate-header test: `app.listen({ host: '127.0.0.1', port: 0 })` and Node's `http.request` with an array `Authorization` header, valid first and valid last, both answering 401.
- [x] **`README.md` "API"**: the export route, the two variables in the startup paragraph, the credential and rotation runbook, and the policy bullet updated (`export` now accepts the export credential).
- [x] **The plan's `## Implementation Notes`**: the mutation check result, and handoffs. Append `deferred-work.md` entries only if something is deferred.

**Acceptance Criteria:**
- The ticket's criteria 1–14 hold. Each is proven by the tests named above, on PostgreSQL 18 and 17.
- Replacing `REPEATABLE READ` with `READ COMMITTED` makes the between-reads test fail. This is checked in a scratch run and recorded.

## Implementation Notes

**Build, 2026-12-02 (implemented; not yet reviewed).** On `story/9-6-export-endpoint` (at `main` `ef7547b`). The five refinement files and the two 8.7 closure files were checksummed (SHA-256) before the build and after the final gate: all unchanged.

- **What changed.**
  - New: `adapters/http/export-credential.ts` (`parseDigest`, `presentedCredential(rawHeaders)`, `matches`), `adapters/http/export.ts` (`exportRoutes`), `application/export.ts` (`readProjectExport`), `domain/project-export.ts` (`buildProjectExport`, `EXPORT_FAILURE_REASONS`), with `export-credential.test.ts`, `project-export.test.ts` and `export.integration.test.ts`.
  - Changed: `policies.ts` (required 32-byte digest, private copy; `export` branch; `no-store` on export refusals), `app.ts`, `production.ts` (`apiCommit`, `exportCredentialDigest`, all three variables parsed before the pool exists; `productionRoutes({ database, commit })`), `testing/test-app.ts` (`TEST_EXPORT_CREDENTIAL`, `TEST_EXPORT_CREDENTIAL_SHA256`, `TEST_API_COMMIT`, `productionTestEnv`), the `buildProductionApp` callers (`production.test.ts`, `route-policies.test.ts`, the six `adapters/http/*` integration files), `policies.test.ts`, `policies.integration.test.ts`, README "API".
- **Decisions made in the build (within the plan).**
  - The digest is SHA-256 of the 64-character credential *text* (UTF-8), not of the 32 bytes it encodes, so `printf '%s' "$cred" | shasum -a 256` produces it; a unit test pins this.
  - `presentedCredential` counts `authorization` names case-insensitively in `rawHeaders` and returns `undefined` unless the count is exactly 1 and the value matches `^Bearer ([0-9a-f]{64})$`.
  - The guard copies the digest at install, so a caller mutating its buffer changes nothing (unit test).
  - The fold treats governance that is JSON `null` or a primitive as sensitive (`nda_effective_sensitive`) without calling `effectiveSensitivity` on it; otherwise only `effectiveSensitivity` decides. Order per row: `live_revision_missing`, `nda_snapshot_sensitive`, `nda_effective_sensitive`, builder, `version_out_of_range`; then the slug sort, `duplicate_slug` (naming the later item in item-id order), then `exportSchema.safeParse` (`invalid_envelope`). A `contentVersion` that is not a safe non-negative integer is `version_out_of_range` without ids.
  - `lock_timeout` is set with `SET LOCAL lock_timeout = '2s'` (`sql.lit(WRITE_LOCK_TIMEOUT)`), not `set_config`, because a `SELECT` would take the snapshot first; the statement-capture test pins the exact sequence.
  - `route-policies.test.ts`, `policies.test.ts` and `policies.integration.test.ts` still require every refusal to be identical except `cache-control`, which they now assert is `no-store` on export refusals and absent on owner refusals.
- **Mutation checks (scratch runs on PostgreSQL 18.6, source restored and confirmed by SHA-256).** The implementer ran them during the build, and the orchestrator reran them on the final, review-patched tree. The rerun results are below; the unmutated baselines with the same filters pass ("one snapshot" 3 passed, "authorization" 5 passed).
  - `setIsolationLevel("read committed")`: all 3 "one snapshot" tests fail.
    - The statement capture fails: it expected `start transaction isolation level repeatable read …`.
    - "a Publish committed between the version read and the live-set read is invisible to both" fails with `expected false to be true`: the export failed `version_out_of_range` because the live set held the new item at `V + 1 > V`.
    - The interleaved-Publishes test fails with `expected 500 to be 200`.
  - Duplicate-header check weakened (`count !== 1` → `count < 1`): the inject refusal matrix fails ("two headers, the valid one last: expected 200 to be 401"), and the real-HTTP duplicate-header test fails ("expected 200 to be 401").
- **Coverage notes.** `invalid_model` and `invalid_envelope` cannot be produced from stored rows (the builder's own model check and a configured, validated commit), so they are covered by unit tests only: `invalid_model` by a fold test that makes the spied builder refuse with it (`vi.mock` with `spy: true`), `invalid_envelope` by fold tests with an invalid commit. Over real HTTP, leading and trailing whitespace around the header value is stripped by Node's parser and the credential is served (PD2); the test records that, and inner whitespace is 401.
- **Handoffs.** None new beyond the ticket's (4.5 `API_COMMIT_SHA` and HTTPS; 4.6 CI secret, inventory and log access; 9.15/9.18 which jobs hold the credential). Nothing deferred; `deferred-work.md` unchanged.
- **Verification (final tree, after the review patches; run by the orchestrator on 2026-12-02).**
  - `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e`: exit 0.
    - Unit tests: 36 files, 1,489 tests.
    - `test:build`: 2 files, 7 tests.
    - Playwright: 275 passed.
  - `pnpm test:integration` on PostgreSQL 18.6 and on 17.12 (digest-pinned containers): exit 0 on each, 14 files and 484 tests passed.
  - Credential leakage:
    - After every test, `export.integration.test.ts` checks every captured line of every app it built (the test root and the production roots). No line may hold the test credential, its digest, the rotated credential or its digest, any sentinel, or `EXPORTED_SENTINEL` (the title of a Project that is actually served).
    - The outputs of the gate and of both integration runs contain no 64-character hex string, `Bearer`, `EXPORT_CREDENTIAL` or `exportFailure`.
- **Status.** Implemented and verified locally, not merged and not `done`. CI on the PR has not run. The deployment prerequisites (HTTPS-only transport, Owner-only log access, `API_COMMIT_SHA` set at deploy time) are documented and not verified: they belong to 4.5 and 4.6.
- **Owner review.** Done on 2026-12-02; see `## Owner Technical Review`. The contribution-log entry is written after the 8.7 closure commit, per the git order.

## Plan Change Log

## Review Triage Log

**Lenses:** `quick` (the bmad-build review) and `security` (the DoD item 5 independent pass on the credential, snapshot, NDA, leakage and `no-store` invariants). Both were inspection-only and ran in parallel on the implementation diff since `ef7547bec8c73f7f7c5da7c370b10d239b606b8f` (`apps/`, `README.md`; the carried closure and refinement files were excluded). The security lens reported no Critical, High or Medium defect. No finding routed to intent_gap, bad_plan or defer, so there was no loopback (`review_loop_iteration` 0). The review patches were applied by the implementer, after which the full gate and both integration runs were repeated.

| # | Lens | Finding | Verdict | Evidence | Route |
|---|------|---------|---------|----------|-------|
| Q1 | quick | `application/export.ts:16` imports its sibling `projects.ts` through `#api/application/projects.js` | low | Confirmed. CLAUDE.md requires `./…` for same-directory imports, and no baseline file in `application/` imports a sibling through `#api` | patch: `./projects.js` |
| Q2 | quick | `export.integration.test.ts:55` imports its sibling `policies.ts` through `#api/adapters/http/policies.js` | low | Confirmed. Same rule, and no baseline file in `adapters/http/` does this | patch: `./policies.js` |
| Q3 | quick | The test root's `/__test/export/items/:id` probe answers 200/500 without `no-store` once the credential opens it | low, rejected | Confirmed, but the probe is test-only scaffolding that production never registers, so no user or caller meets it. The fix adds a hook to test scaffolding, not a direct correction. Production `/api/export` carries `no-store` on every handler and guard path (tests for C3) | reject |
| Q4 | quick | No fold unit test drives `invalid_model`, although the Implementation Notes claimed one | medium | Confirmed. Only the closed-list check named it; DoD item 2 asks for one test per failure path | patch: spied-builder unit test, and the Notes corrected |
| Q5 | quick | Criterion 13: the log grep covered only sentinels planted in places that are never exported, so logging the served envelope on a 200 would pass | medium | Confirmed. `NEVER_LOGGED` held only the credentials and non-exported sentinels | patch: `EXPORTED_SENTINEL` in a served title, asserted present in the 200 and absent from every log line |
| Q6 | quick | The plan's status is inconsistent between frontmatter and Notes | rejected | The fix edits this build's plan. The stale Notes line was removed while recording, and the status is set by the workflow | reject |
| Q7 | quick | The `export.ts:1` header calls the route "public" | low | Confirmed. The route is `export`-policy, and a direct wording correction fixes it | patch |
| S1 | security | Fastify's default `return503OnClosing` answers during shutdown with a raw 503 before any hook: no `no-store`, not problem+json; the README promised `no-store` on every export response | low | Confirmed at `fastify@5.12.8/lib/route.js:500` (default `true`), and `app.ts` doesn't change it. The body holds no content, and caches don't store 503 heuristically. Changing the frame-wide shutdown behaviour is outside this story | patch: README qualifies the promise and adds the case to "Known limits" |
| S2 | security | Runbook accuracy: Generate printed the credential while warning against terminal logs; Compromise implied API logs can attribute export calls; Rotate ignored multi-instance restarts | low | Confirmed against `logging.ts` (request id, method, route, status only) | patch: README runbook (variable capture and history note, attribution needs the 4.5/4.6 access logs (not verified), per-process note) |
| S-I1 | security | Over `maxHeadersCount` (2,000) header lines, Node drops the rest, so a second `Authorization` after them is invisible | rejected | Reachable only by a sender who already presents the valid credential first; no privilege is gained | reject (informational) |
| S-I2 | security | A credential misplaced in a URL path segment of an unmatched route would be logged by `routePattern` | rejected | It needs client misuse; it's pre-existing request logging, not caused by this change, and criterion 13's placements (cookie, query, other headers) are covered | reject (informational) |
| S-I3 | security | The credential and its digest have the same format, so a swapped configuration passes startup | rejected | It fails closed: every request gets 401 and the API stops serving `site-sync`, which surfaces at once | reject (informational) |
| S-I4 | security | The export serves the live revision even after its Working Copy is marked NDA-sensitive; there is no Unpublish yet | rejected | By design (criterion 5, live set only). Withdrawal belongs to Unpublish (12.1), which the intent excludes. Raised for Owner awareness | reject (out of scope by intent) |

## Design Notes

**Snapshot test seam (test layer only).**
- The test calls `readProjectExport(database.db.withPlugin(pause), commit)`.
- The test-local `KyselyPlugin`'s `transformQuery` marks the query that selects from `site_state`. Its async `transformResult` for that query resolves a `reached` promise, then awaits a `release` promise.
- While the export is paused, inside its transaction after the version read, the test runs a real `publishProject` on a second `Database` and waits for it to commit. Publish does not block: the export holds only `ACCESS SHARE` table locks and no row locks.
- On release, the export must return the version from before the Publish and the live set from before it.
- Under READ COMMITTED, the live-set read would see the new item with `live_content_version = V + 1 > V`. The version check then fails the export with 500, so the test fails. That is the mutation check.
- A second test runs exports interleaved with N concurrent Publishes, queued with `holdLock` and `lockWaiters` as in 9.5. Each 200 satisfies: live set = the items whose `live_content_version` is at most `contentVersion`.

**Integrity facts (confirmed in investigation):**
- `content_item_live_revision`: `FOREIGN KEY (live_revision_id, id) → published_revision (id, item_id)`. A live pointer always names a revision of the same item under supported writes.
- The LEFT JOIN plus the `live_revision_missing` failure keeps a missing revision from ever shortening the export silently.
- No constraint requires a `project` row, so the live set is chosen by `content_item.type`.
- `site_state` holds at most one row through its `singleton` primary key, but nothing guarantees one exists. That case is `site_state_missing`.

**Reason categories (closed list):**
- `site_state_missing`, `live_revision_missing`;
- `nda_snapshot_sensitive`, `nda_effective_sensitive`;
- `unsupported_schema_version`, `invalid_source`, `not_publishable`, `inconsistent_availability`, `invalid_model` (the builder's own reasons, never its issues);
- `version_out_of_range`, `duplicate_slug`, `invalid_envelope`.

`itemId` and `revisionId` are decimal `bigint` strings.

**Header whitespace:** the HTTP parser strips leading and trailing whitespace from a header value (RFC 9110). "Extra whitespace" therefore means whitespace inside the value. The unit tests and `inject` cover both.

**Not chosen:**
- `headersDistinct`: `inject` doesn't provide it.
- A database seam or SQL hook for the snapshot test.
- A new ProblemCode (D5).
- A separate runbook file: the README holds it, per the Owner's planning guidance.

## Owner Learning Summary

*AI-generated learning material, under the Definition of Done's Owner Learning Summary rule. The Owner did not write it, and it never blocks `done`. It is written for an experienced frontend engineer learning backend development.*

### 1. What was implemented

`GET /api/export` (and its `HEAD`) is the one door through which `site-sync` will read published content. Each module has one job:

- **`adapters/http/export-credential.ts`:** reads and checks the credential. It answers "is this the one valid Bearer header?"
- **`adapters/http/policies.ts`:** the route guard. Its `export` branch now calls that check, and it still runs before anything else.
- **`application/export.ts`:** the database read. It runs one transaction and returns raw rows.
- **`domain/project-export.ts`:** a pure function that turns the rows into the envelope or one named failure.
- **`adapters/http/export.ts`:** the route. It wires the pieces together, logs a failure, and adds `no-store`.
- **`production.ts`:** startup. Two new required variables, `API_COMMIT_SHA` and `EXPORT_CREDENTIAL_SHA256`.

### 2. How it works

**Request flow.**

1. The guard runs first, before routing hooks, body parsing or the database. For an `export` route it walks `request.raw.rawHeaders`, a flat `[name, value, …]` list. It needs that list because `request.headers` keeps only the first `Authorization` line and would hide a duplicate.
2. There must be exactly one such header, and it must match `^Bearer [0-9a-f]{64}$` exactly.
3. The presented text is hashed with SHA-256 and compared to the configured digest with `timingSafeEqual`.
   - Both sides are always 32 bytes, so the comparison takes the same time whichever byte differs.
   - The server stores only the digest. Someone who reads the configuration still cannot call the endpoint.
4. Anything else gets the same 401, with no hint of what failed. The handler never runs, and the pool never connects.

**Snapshot.** Think of a React render that must read two pieces of state from the same commit: you don't want `version` from one commit and `items` from the next. PostgreSQL's `REPEATABLE READ` provides that.

- The transaction's snapshot is taken at its first snapshot-taking statement.
- `SET LOCAL lock_timeout` doesn't take one, so the first is the `site_state` version read.
- The live-set read then sees exactly the same committed world.
- A Publish that commits between the two reads is invisible to both, and the export simply describes the state before that Publish.
- `READ ONLY` adds a guarantee: this path can never write.

**Fold.** `buildProjectExport` is like a pure reducer. It takes the rows in and returns `{ ok, export }` or `{ ok: false, failure: { reason, itemId?, revisionId? } }`. For each row it checks, in order:

1. the revision exists;
2. the stored NDA snapshot is `false`;
3. `effectiveSensitivity` on the stored governance is `false`;
4. the 8.7 builder accepts the revision;
5. `1 ≤ live_content_version ≤ contentVersion`, compared as `BigInt`.

Then it sorts the Projects by slug, rejects duplicate slugs, and validates the whole envelope with `exportSchema.safeParse`.

### 3. Why this approach

- **A hashed bearer token, not an account system.** Scope D1 fixes one machine caller, one credential and no database table.
  - A 256-bit random value can't be guessed, so a fast hash is enough. A slow hash (bcrypt, argon2) protects low-entropy human passwords, which this isn't.
  - The trade-off is that rotation has no overlap window, as described in the README runbook.
- **The guard takes only a digest.** It gets no injectable authenticator or "allow" callback, so no composition root, the test root included, can loosen the policy.
  - That is why the test root uses a random per-process credential instead of a bypass.
- **The whole export fails instead of skipping items.** If one bad row were skipped, the deployed site would quietly lose a page, or an NDA row would be one bug away from publication.
  - A whole-export 500 stops `site-sync`, and the previous deployment stays live.
- **A LEFT JOIN plus `live_revision_missing`.** An INNER JOIN would silently drop an item whose revision is missing.

### 4. Important details

**Pitfalls and limits.**

- Node strips whitespace at the start and end of a header value before the guard sees it, so `Bearer <cred> ` with a trailing space is served (PD2). Whitespace inside the value is refused.
- During shutdown Fastify answers with a raw 503 before any hook. That response has no `no-store`, but it carries no content (README "Known limits").
- Rotation is per process. With more than one instance, the old credential works until the last instance restarts.
- API logs can't attribute an export call to a client. Attribution needs the host or proxy logs (4.5/4.6).
- `invalid_model` and `invalid_envelope` can't be produced from stored rows, so only unit tests cover them.

**Failure behaviour.**

- A lock wait past 2 s (for example a migration's `ACCESS EXCLUSIVE` lock) returns 503 `lock_timeout`.
- Every integrity failure returns a generic 500 and logs one line with a reason code. No content, Zod text or builder issue path is logged.

**The tests' pause trick.** A test-only Kysely plugin holds the export after its `site_state` read, inside the transaction. While it waits, the test runs a real Publish on a second pool. Under `READ COMMITTED` that test fails, which is the mutation check: it proves the test actually detects the isolation level.

### 5. Verification

- The full gate passed, and so did the integration suites on PostgreSQL 18.6 and 17.12.
- Both mutation checks failed the expected tests: `READ COMMITTED`, and the duplicate-header check removed.
- The log leakage checks found nothing.
- Two reviews ran: `quick` and an independent security review. Seven findings were patched and six were rejected with evidence (Review Triage Log).
- **Not verified here:** HTTPS-only transport, Owner-only log access, CI secret provisioning, and `API_COMMIT_SHA` set by the deploy step. Those belong to stories 4.5 and 4.6. CI on the PR has not run yet.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` -- expected: all pass. Playwright runs only as part of the full gate; nothing here reaches a served page.
- `pnpm test:integration`, with `TEST_DATABASE_ADMIN_URL` set to the PostgreSQL 18 container and then the 17 one (`docker info` first; README "Integration tests") -- expected: all pass, the existing suites included.

**Manual checks:**
- The `READ COMMITTED` mutation check (above), and removing the duplicate-header check: both tests must fail. Recorded in Implementation Notes.
- A grep of the captured logs from the full integration run for the test credential and its digest: no hits.

## Owner Technical Review

2026-12-02. The Owner reviewed the Story 9.6 bundle (`story-9-6-owner-review.zip`) independently and granted final implementation approval.

**Accepted:**
- the credential implementation and the route guard extension;
- the required configuration;
- the `REPEATABLE READ, READ ONLY` snapshot transaction;
- the live-set integrity checks and NDA defence in depth;
- reuse of the 8.7 builder and the deterministic envelope;
- failure handling and the verification strategy;
- the README runbook. AC14 is accepted after a manual runbook review;
- the existing review dispositions (Review Triage Log).

**Owner decisions:**
1. **Framework limits.** Fastify's shutdown 503 and the malformed-HTTP responses rejected below Fastify carry neither `no-store` nor problem+json. This is accepted, and global framework behaviour is not changed.
2. **Credential model.** Accepted as documented:
   - the header whitespace behaviour (PD2);
   - one active credential;
   - rotation without an overlap window;
   - revocation per instance when several instances run.
3. **S-I2.** A credential wrongly placed in an unmatched URL path can reach the request log. This existing logging limitation is accepted. No claim is made that client misuse can never expose a credential in logs.
4. **Deployment prerequisites.** HTTPS-only transport and Owner-only log access stay prerequisites. Credential provisioning and verification of safe secret transfer stay with Story 4.6.
5. **Withdrawal.** Changing a Working Copy's governance does not change an existing immutable live revision, and this is accepted. Unpublish (12.1) and the downstream rebuild requirements for withdrawing content stay required before public Launch.
6. **`site-sync`.** No claim is made that downstream `site-sync` retry behaviour is implemented or verified.

**Change after the review (coordinator, 2026-12-02; documentation only).** README "Export credential and rotation", _Rotate_: "fails with `401` and is retried" became "fails with `401` and has to be run again". A new sentence says `site-sync` and any retry behaviour arrive with stories 9.15 and 9.18 and are not implemented or verified here. This follows decision 6. No code, test or served page is affected. `pnpm format:check` was rerun.

**No further work required:** no production-code change, additional test, review cycle or regenerated ZIP.

**Commit separation:**
1. **8.7 closure** (`aa518ab`): its plan and `docs/contribution-log.md`, checked against their pre-build SHA-256 checksums.
   - The contribution log matched (`a1b9ff3…`).
   - The gitleaks pre-commit scan blocked the first attempt. Its `generic-api-key` rule matched the old 8.7 test-constant literal that the plan quoted in prose (lines 320 and 387). With Owner approval (2026-12-02), both lines now name the constant without its value; no other line changed.
   - The plan's SHA-256 went from `b455f6d…` to `fdb4d45…`. The hook was never bypassed.
2. **9.6 refinement** (`78e2538`): the ticket, `epic-publish-project.md`, and the `tickets.toml` files of epics 9, 4 and 7, checked against their pre-build checksums.
3. **9.6 implementation:** the code, the tests, `README.md`, this plan and the 9.6 contribution-log entry.

Status was `built` at this review. The merge and `done` followed with separate Owner approvals (see Completion).

## Completion

2026-12-02. **Story 9.6 is `done`, authorized by the Owner** (DoD item 9) on the evidence below.

- **PR #42** (`story/9-6-export-endpoint`) had three commits, in the agreed order:
  1. `aa518ab1c8555c518c72f06ce130e081277b522d` `docs(bmad): close story 8.7 project render-model builder`.
     - The contribution log matched its approved checksum.
     - The 8.7 plan had a documentation-only correction, approved by the Owner. Gitleaks' `generic-api-key` rule flagged an old test-constant literal quoted in prose, and the literal was removed. The hook was never bypassed.
  2. `78e2538531ede571f034155023910438420d3c43` `docs(bmad): refine story 9.6 export endpoint and export credential`: the ticket, the Epic 9 Notes and the downstream handoffs. All five files matched their approved checksums.
  3. `081e492039ec38e687f70d81362d7a9025975103` `feat(api): add the export endpoint and read-only export credential`: the code, the tests, the README runbook, this plan and the contribution-log entry.
- **PR CI run `46906117241`** (`pull_request`, head `081e492`): all seven jobs passed. The classifier printed `full`.

  | Job | Result | Duration |
  | --- | --- | --- |
  | Checks | 1,489 unit and 7 build tests | 2m8s |
  | Tokens | pass | 24s |
  | Browser and accessibility | 275 passed | 5m13s (test step 196 s) |
  | Integration (PostgreSQL 18) | 484 passed | 1m42s |
  | Integration (PostgreSQL 17) | 484 passed | 1m58s |
  | Dependency audit and public bundle | pass | 35s |
  | Secret scan | pass | 9s |

- **Merge.** The Owner approved it.
  - Just before merging, the head `081e492`, all seven checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed. The merge was pinned to that head with `--match-head-commit`.
  - It merged on 2026-12-02 at 14:52:19 UTC as `3c449b832b675e3e0160617f0c915f985b24a83d`, `feat: merge story 9.6 export endpoint and read-only export credential (#42)`.
  - Its parents are `ef7547bec8c73f7f7c5da7c370b10d239b606b8f` and `081e492039ec38e687f70d81362d7a9025975103`. The merge tree equals the head tree (`b94e2fc`).
- **`main`.** The `push` run `46907693677` on `3c449b8` passed all seven jobs. The classifier step was skipped on the push, as designed, so the full suite ran.

  | Job | Result | Duration |
  | --- | --- | --- |
  | Checks | 1,489 unit and 7 build tests | 2m15s |
  | Tokens | pass | 25s |
  | Browser and accessibility | 275 passed | 4m51s (test step 187 s) |
  | Integration (PostgreSQL 18) | 484 passed | 1m26s |
  | Integration (PostgreSQL 17) | 484 passed | 1m26s |
  | Dependency audit and public bundle | pass | 32s |
  | Secret scan | pass | 16s |

- **Local final verification** (before the PR, on the reviewed tree):
  - The full CI-order gate passed (1,489 unit, 7 build, 275 e2e). Integration passed on PostgreSQL 18.6 and 17.12, 484 tests each, against the digest-pinned README images. Counts were the same as CI.
  - The matrix audit found all 10 edge-case rows covered by tests that ran.
  - The built `server.js` exits 1 on missing or malformed `API_COMMIT_SHA` or `EXPORT_CREDENTIAL_SHA256`, and the message names the variable only.
  - The log grep found no credential-shaped strings.
- **Mutation checks**, rerun by the orchestrator on the final tree; the source was restored and confirmed by SHA-256:
  - `READ COMMITTED` in place of `REPEATABLE READ` makes all 3 snapshot tests fail, including the between-reads Publish test.
  - Removing the duplicate-header check makes the injected and the real-HTTP duplicate-header tests fail.
  - The unmutated baselines pass.
- **Reviews.**
  - The bmad-build Quick lens, and the independent security review (DoD item 5), which found no Critical, High or Medium findings.
  - 13 findings in all (Review Triage Log): 7 patched (import rules, a comment, the `invalid_model` unit test, the exported-content log check, two README accuracy fixes) and 6 rejected with evidence.
  - Then came the Owner's independent technical review of the bundle, its decisions and accepted limitations (Owner Technical Review).
- **Documentation-only corrections the Owner approved:**
  - the 8.7 closure literal removal (above);
  - the README rotation wording: a run started mid-rotation "has to be run again", and `site-sync` and any retry behaviour arrive with 9.15 and 9.18, not implemented or verified here.
- **Repository.**
  - Local `main` equals `origin/main` at `3c449b8`.
  - The merged branch is deleted locally and on GitHub; every branch commit was in `main` first.
  - The local PostgreSQL 17 and 18 test containers are stopped and removed.
- **Preserved:**
  - Owner Decisions D1–D10, PD1–PD4 and C1–C4, and the Owner Technical Review decisions;
  - the accepted limitations:
    - Fastify's shutdown and malformed-HTTP responses without `no-store` or problem+json;
    - the header whitespace behaviour (PD2);
    - one active credential, rotation without overlap, and revocation per instance;
    - the S-I2 logging limitation for credentials placed in unmatched URL paths;
  - the deployment prerequisites: HTTPS-only transport and Owner-only log access, verified with 4.5 and 4.6, never here;
  - credential provisioning and safe secret transfer with 4.6;
  - the downstream handoffs on 4.5, 4.6, 7.3, 9.15 and 9.18, including the AD-15 vs R9 credential-holder conflict and 9.15's `"6.7"` → `"6.1"` prerequisite correction;
  - immutable live revisions, with **Unpublish (12.1) and the downstream rebuild required for content withdrawal before public Launch**.
- **Not claimed:**
  - `site-sync`, its retry behaviour, Decide or the site build from real data (9.15, 9.17, 9.18);
  - deployment, HTTPS, log access or secret provisioning (4.5, 4.6);
  - owner authentication (epic 7);
  - Preview (8.8);
  - any staging or real-host behaviour;
  - any branch-protection property.
- **Owner** authorized marking Story 9.6 `done` (2026-12-02). This closure is reserved for the first separate `docs(bmad)` commit of the next appropriate PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.
