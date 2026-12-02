---
title: 'Story 8.7: Project render-model builder in the API domain'
type: 'feature'
ticket: '7'
created: '2026-11-30'
status: 'done'
baseline_revision: 'af1fb10bad0ac2c50239499334f24d60edfbeef7'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'security-smuggling']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/story-render-model-builder-for-project-in-the-api-domain.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Render-model v1 exists only as a schema plus a hand-written site fixture. Nothing turns stored Project content into it, so Preview (8.8) and the export (9.6) have no shared, fail-closed transformation.

**Approach:**
- One pure, Project-specific domain module with two entry points: Working Copy and revision.
- Each entry point validates untrusted stored data and maps explicitly, field by field, onto render-model v1.
- It resolves availability and whole-item English Fallback, validates its output against the render-model schema, and returns either a model or a sanitized refusal.
- No database, HTTP, authorization or consumer identity.

## Boundaries & Constraints

**Always:**
- Implement the ticket's 13 criteria and Owner Decisions D1–D5 (2026-11-30).
- The domain import boundary: `@portfolio/contracts` plus `#api/domain/*` only.
- Untrusted input is typed `unknown`.
- Refusal diagnostics never expose a source value or an unknown key name, including through unusual validation paths: issues nested in unions or arrays, symbol or non-string path segments, issues carrying `keys`, `values` or nested `errors`. Every issue Zod returns is reduced to a sanitized path and code (Owner, 2026-11-30, plan approval).
- Plan approved by the Owner on 2026-11-30, with all its design choices:
  - the epic-level dependency limitation;
  - direct use of the contracts publish schema;
  - `?` and `invalid` sanitizing;
  - the integration test in the application layer;
  - fixture parity;
  - the seeded randomized tests;
  - the plan length.
- The slug comes from the caller.
- Publish-tier rules come only from contracts.
- A revision's persisted availability must equal the computed availability.
- An absent `technologies` becomes `[]`. This is the only default.
- A refusal holds only a reason and sanitized `{path, code}` issues.
- Build on branch `story/8-7-project-render-model-builder`, created from `main` at implementation start. The 9.5 closure files and the 8.7 refinement files travel with it uncommitted and are never edited.

**Never:**
- Changing `packages/contracts`, migrations, `apps/site` (fixture included), `packages/public-ui`, or Publish/Save/Discard/Read/List code (`application/projects.ts`, `domain/publish-readiness.ts`, `domain/nda.ts`).
- A new route, endpoint or source reader.
- An NDA or sensitivity decision in the builder.
- A generic or multi-type framework, or a relaxed preview model.
- Spreading source objects into the output.
- Stripping unknown keys.
- Putting a Zod `message`, `keys`, `input` or value into a refusal.
- Throwing for bad data.
- A new dependency.
- Staging or committing.

## I/O & Edge-Case Matrix

| Scenario | Input | Result |
|---|---|---|
| English only | Publish-ready Working Copy, `uk` incomplete | `availableLocales ["en"]`; the `uk` page has `lang "en"`, `fallback true` and English content |
| Bilingual | Every required Tier-1 field has visible text in `uk` | Both pages are their own Locale, `fallback false` |
| Partial `uk` | Some `uk` fields set, some missing | Whole-item fallback, no mixing |
| Revision agrees | Persisted `["en","uk"]` equals the computed availability | Model with the persisted value |
| Revision disagrees | Persisted `["en","uk"]`, `uk` missing | `inconsistent_availability` |
| Malformed availability | `["uk"]`, `["en","en"]`, `["fr"]`, non-canonical order, not an array | `invalid_source` |
| Unknown version | `schemaVersion` ≠ 1 | `unsupported_schema_version` |
| Unknown key | Extra key (or `__proto__`) in body or governance | `invalid_source`, code `unrecognized_keys`; the key name appears nowhere |
| Save-tier violation | Wrong type, forbidden code point, oversize, bad slug | `invalid_source` |
| Not ready | Missing English title, summary, role or key outcomes, or no Evidence Label | `not_publishable` with the field paths |
| Output fails | Mapped model fails `projectRenderModelSchema` | `invalid_model` |
| No technologies | `technologies` absent | `technologies: []` |
| Sensitive | Commercial, or `ndaSensitive: true`, publish-ready | Builds; no NDA key in the model |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/project.ts`: reuse these, do not change them:
  - `PROJECT_BODY_SCHEMA_VERSION`, `projectSaveSchema` (save tier, strict), `projectPublishSchema` (publish tier);
  - `projectAvailableLocales` (in `LOCALES` order);
  - `PROJECT_FIELDS` (exposure classification; `ndaSensitive` is `ownerOnly`).
- `packages/contracts/src/project-render-model.ts`: reuse `projectRenderModelSchema` (strict, with fallback, route, `lang` and English-equality refinements) and `ProjectRenderModel`.
- `packages/contracts/src/routes.ts`: reuse `slugSchema`.
- `packages/contracts/src/locale.ts`: reuse `LOCALES` and `Locale`.
- `packages/contracts/src/rich-text.ts`: node keys are `type`, `content` and `text`, all strict.
- `apps/api/src/domain/publish-readiness.ts`: wraps `projectPublishSchema` but drops the Zod `code`. The builder calls the schema itself (the same rules), so this 9.5 module stays untouched.
- `apps/api/src/domain/nda.ts`: style reference only (framework-free header comment, one exported function). Not called.
- `apps/api/src/application/projects.ts`: `createDraftProject`, `saveProject`, `discardProject`, `publishProject` and `ExpectedVersion` drive the integration test. Read only.
- `apps/api/src/adapters/http/project-publish.integration.test.ts`: copy its `beforeAll`/`afterAll` setup (`createTestDatabase`, `migrate`, `createDatabase` as `portfolio_api`, `db.as(MIGRATOR_ROLE)`, `query`).
- `apps/api/migrations/0006_project_publish.sql`: revision columns `available_locales text[]` (`{en}`, `{uk}`, `{en,uk}`), `slug` and `schema_version`. The migrator role may INSERT corrupted revisions; UPDATE is refused by the immutability trigger.
- `apps/site/fixtures/site-export.json`: 3 Projects, the expected outputs for criterion 12. Read only.
- `eslint.config.mjs` `boundaries/apps/api/domain`: tests are exempt; source is not.
- `vitest.integration.config.mts`: includes `*/src/**/*.integration.test.ts`. The unit config excludes those files.
- Zod 4.6.7, checked during planning:
  - `parse` returns new objects and arrays at every level;
  - unknown keys, `__proto__` from `JSON.parse` included, are reported once as `unrecognized_keys` at the parent path, with their names only in `keys`.

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/src/domain/project-render-model.ts` -- create the builder (Design Notes) -- the single transformation shared by 8.8 and 9.6.
- [x] `apps/api/src/domain/project-render-model.test.ts` -- unit-test every Matrix row and criteria 1–5, 8–13:
  - an exact key-set check against the allowlist;
  - a marker sweep over the serialized models **and refusals**: markers in `ndaSensitive`, unknown key names and values, and failing field contents;
  - a no-shared-reference walk, plus mutating the input after the build;
  - a determinism and no-mutation check;
  - fixture parity: read the fixture JSON with `node:fs`, rebuild sources from its non-fallback pages, expect `toEqual`;
  - path sanitization: an unknown segment becomes `"?"`, an unknown code becomes `"invalid"`;
  - a seeded randomized property test with an inline PRNG, 500 cases: Working Copy model equals revision model, allowlist-only keys.
- [x] `apps/api/src/application/project-render-model.integration.test.ts` -- real PostgreSQL (criteria 7 and 10):
  - create, Publish, then read the revision row and the registry slug; the models built from the Working Copy and from the revision are equal;
  - Save Pending Changes, Discard, rebuild from the revision: the model is unchanged;
  - fixture-equivalent bilingual content round-trips;
  - corrupted revisions INSERTed as the migrator role are each refused with the expected reason: `schema_version 2`, `{en,uk}` with `uk` missing, `{uk}`, an unknown body key, a wrong type.

**Acceptance Criteria:**
- Given the full gate in CI order, when it runs on the final tree, then every step passes, including integration on PostgreSQL 18 and 17.
- Given `git diff af1fb10 --stat`, when it is inspected after the build, then only the 3 new files, this plan, `docs/contribution-log.md` and the BMAD ticket files differ. The two 9.5 closure files are unchanged from their pre-build checksums (`6363c2d…`, `e88d999…`).

## Design Notes

**Exports and results:**
- `buildProjectRenderModelFromWorkingCopy({ schemaVersion, body, governance, slug })` and `buildProjectRenderModelFromRevision({ …, availableLocales })`, both of type `unknown`.
- Each returns `{ ok: true; model: ProjectRenderModel } | { ok: false; reason; issues: readonly { path: readonly (string | number)[]; code: string }[] }`.

**Core steps** (the first failure wins):
1. `schemaVersion !== 1` → `unsupported_schema_version`.
2. `slugSchema` fails → `invalid_source`.
3. `projectSaveSchema.safeParse({ body, governance })` fails → `invalid_source`.
4. `projectPublishSchema.safeParse(saved)` fails → `not_publishable`.
5. Revision only:
   - persisted availability must be one of `["en"]`, `["en","uk"]`, else `invalid_source` (this covers `["uk"]`, a duplicate, an unknown Locale, a wrong order);
   - it must equal `projectAvailableLocales(body)`, else `inconsistent_availability`.
6. Map explicitly, field by field.
7. `projectRenderModelSchema.safeParse(model)` fails → `invalid_model`; success → return `result.data`.

**Mapping:**

```ts
const page = (locale: Locale) => {
  const from: Locale = available.includes(locale) ? locale : "en";
  return { lang: from, fallback: from !== locale,
    route: { kind: "project", locale, slug },
    title: body.title.en/…[from], summary: …[from], role: …[from], keyOutcomes: …[from] };
};
// model: kind, slug, availableLocales: [...available], evidenceLabel: governance.evidenceLabel,
// technologies: body.technologies ?? [], period only when body.period !== undefined, locales: { en, uk }
```

**Fresh output:** Zod 4 parse rebuilds every object and array, so `result.data` shares nothing with the input. The reference-walk test proves it and fails if a Zod upgrade ever changes that.

**Issue sanitizing** (`sanitize(issue)`):
- A path segment is kept when it is a non-negative safe integer, or a string in a fixed set:
  - source keys;
  - `Object.keys(PROJECT_FIELDS)`;
  - `LOCALES`;
  - `type`, `content`, `text`;
  - `start`, `end`, `year`, `month`;
  - the render-model keys.
- Any other segment becomes `"?"`.
- The code is kept only if it is one of Zod 4's issue codes; otherwise it is `"invalid"`.
- Zod reports unknown keys at the parent path, with their names only in `keys`, which is dropped.

**Not an authorization:** the module header states that a built model proves only that fields are on the allowlist and well formed. Publication safety is the consumer's (D4).

## Verification

**Commands:**
- While iterating:
  - `pnpm exec vitest run apps/api/src/domain/project-render-model.test.ts` -- expected: pass.
  - `pnpm lint` -- expected: no domain-boundary violation.
- Integration, once per container (README "Integration tests"): `TEST_DATABASE_ADMIN_URL=<pg18 url> pnpm test:integration` and `TEST_DATABASE_ADMIN_URL=<pg17 url> pnpm test:integration` -- expected: pass on both.
- The full gate on the stable tree: `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` -- expected: all pass.
  - `test:e2e` runs once only: the API change cannot reach a served page, but `pnpm build` rebuilds every app.

**Review:** high risk. Run the `bmad-build` review, plus an independent security-focused pass that tries to smuggle non-public data through a model or a refusal: field values, raw messages, unknown key names, path segments, shared references.

## Implementation Notes

- **Input shape.** Each entry point takes one object whose fields are all typed `unknown` (`ProjectWorkingCopySource`, `ProjectRevisionSource`), so the caller states which value is which and the builder validates every one.
- **Issue paths.** Save-tier and publish-tier issues keep Zod's path from the `{ body, governance }` root (`["body", "title", "en"]`). Slug issues are prefixed `["slug"]`. The builder's own issues are `["schemaVersion"]` (`invalid_value`), `["availableLocales"]` (`invalid_value` for a malformed value, `custom` for a disagreement). `invalid_model` paths start at the model root.
- **No spreading.** `period` is assigned only when authored, by a conditional assignment, never by spreading an object into the candidate.
- **`invalid_model` is unreachable with valid input.** Every render-model rule is implied by the publish tier plus availability, so the unit tests reach it by wrapping `projectRenderModelSchema.safeParse` with `vi.spyOn`: once to corrupt the candidate (a real Zod refinement issue, and real union and unknown-key issues), and once to return crafted issues for the path and code sanitizer.
- **Integration.** The Commercial fixture cannot pass through Publish (the NDA/Commercial block), so the round trip covers the two Personal fixtures (the bilingual one included). Commercial parity is proven in the unit tests. Corrupted revisions also cover an unknown governance key, a non-boolean NDA flag, a not-publishable body and a `__proto__` key read back through pg, beyond the five the plan names.
- **Contribution log.** `docs/contribution-log.md` is one of the two 9.5 closure files this plan forbids editing, so no 8.7 entry was added during Build. It was added after Owner approval, in the implementation commit that follows the separate 9.5 closure commit.

## Owner Learning Summary

*AI-generated learning material (Definition of Done item 11). It is not Owner-authored and never blocks `done`. It is written for a senior frontend engineer learning backend development, so each idea is tied to a frontend habit where one fits.*

### 1. What was built

`apps/api/src/domain/project-render-model.ts` is one pure function family:
- `buildProjectRenderModelFromWorkingCopy` takes a saved draft.
- `buildProjectRenderModelFromRevision` takes a published snapshot.

Both turn one Project's stored content into render-model v1, the exact shape the public Project page renders. They return `{ ok: true, model }` or `{ ok: false, reason, issues }`, and they never throw for bad data. Preview (8.8) and the export (9.6) will both call this one function, so the CMS preview and the public site cannot drift apart.

### 2. Domain model versus public render model

The stored Project (the *domain model*) holds everything the Owner edits:
- `title`, `summary`, `role`, `keyOutcomes` and `technologies`, per Locale;
- `governance.evidenceLabel`;
- `governance.ndaSensitive`, which is Owner-only;
- around it, database bookkeeping such as `edit_version` and `revision_no`.

The *render model* is a different type with a different job. It is exactly what one public page needs, already resolved:
- `availableLocales`;
- one page per Locale, carrying its `lang`, `fallback` and `route`;
- no flags and no bookkeeping.

*Frontend analogy:* an API DTO versus the view model a component takes as props. You don't pass the raw API response into `<ProjectPage>`; you map it to exactly the props the page needs. The difference on the backend is that this mapping is also the public boundary: whatever is in the render model can end up on the public internet.

### 3. Explicit allowlisting as a security boundary

The builder writes the output field by field:

```ts
title: body.title?.[from], summary: body.summary?.[from], …
evidenceLabel: governance.evidenceLabel,
technologies: body.technologies ?? [],
```

It never uses `{ ...body }` or `{ ...governance }`, which is why `ndaSensitive` cannot reach the model. A spread is a *denylist by omission*: every field added to the stored schema later would flow to the public site automatically. An explicit mapping is an *allowlist*: a new stored field stays private until someone deliberately maps it.

The output is then parsed with the strict `projectRenderModelSchema`, a second, independent allowlist. The tests check the exact key set at every depth, and a "field classification" test fails if a field the contracts mark `public` is not on the allowlist.

*Frontend analogy:* passing `{...props}` down to a DOM element leaks unknown attributes, and a `pick()` does not.

### 4. Runtime validation of persisted database content

TypeScript types disappear at runtime, and `pg` returns `jsonb` as plain `JSON.parse` output, so the builder types every input as `unknown` and validates it again. Data stored in your own database can still be wrong:
- written by an older schema version;
- edited by hand during an incident;
- restored from a backup;
- written by a bug.

The integration test proves the builder fails closed. It INSERTs corrupted revisions directly as the migrator role, bypassing the API:
- `schema_version 2` → `unsupported_schema_version`;
- `{en,uk}` while the `uk` content is missing → `inconsistent_availability`;
- an unknown body key → `invalid_source`;
- a `__proto__` key read back through `pg` → `invalid_source`.

The schemas are *strict*: an unknown key is refused (`unrecognized_keys`), never silently stripped. Stripping would hide corruption. It would also mean that a key you didn't expect today could be mapped by accident tomorrow.

*Frontend analogy:* validating a `localStorage` value with Zod before you trust it, even though your own app wrote it.

### 5. Save tier versus publish tier

The contracts define two levels of validity:
- **Save tier** (`projectSaveSchema`): is this a *well-formed* draft? Correct types, length limits, no forbidden code points (NUL, bidi overrides, lone surrogates), and Commercial requires the NDA flag. An incomplete draft is still valid here.
- **Publish tier** (`projectPublishSchema`): is it *complete enough to show*? An English title, summary, role and key outcomes with visible text, and an Evidence Label.

The builder runs both, in that order, and they map to different refusals:
- a broken draft is `invalid_source`;
- an unfinished draft is `not_publishable`, with paths such as `["body","role","en"]`.

It calls the same publish schema Publish uses, so "can be previewed" and "can be published" cannot disagree. The cost was accepted as D2: an incomplete draft cannot be previewed yet.

*Frontend analogy:* "the form autosaves" versus "the Submit button is enabled".

### 6. Deterministic pure functions in a backend

The builder has no database, HTTP, clock, environment, randomness or caller identity. Given the same input it always returns deep-equal output, and it never mutates its input. Practically, that means:
- **Testable without infrastructure.** 113 unit tests, including 500 randomized cases, run in about 0.3 s.
- **Reusable.** 8.8 runs it inside an authenticated request; 9.6 runs it inside a snapshot transaction.
- **No shared references.** It returns Zod's freshly built `result.data`, not an object that points into the input. The test walks every object in the model and checks that none is an input object. It then mutates the input and checks that the model doesn't change.

*Frontend analogy:* a reducer or a selector. The impure work (reading rows, checking the session) lives in the caller, just as `useEffect` and fetches stay outside the reducer.

### 7. Safe validation diagnostics

Error messages are a classic leak. Zod's `message` can quote content: a duplicate-technology message names the technology. Zod's `unrecognized_keys` issue carries the unknown key's name in `keys`, and some issues carry the whole `input`.

The builder reduces every issue to `{ path, code }` and never reads anything else:
- A path segment survives only if it is an array index or one of a fixed list of field names. Anything else becomes `"?"`.
- A code survives only if it is one of Zod 4's 11 codes. Anything else becomes `"invalid"`.

Example: an unknown body key `secretNote: "…"` produces `{ path: ["body"], code: "unrecognized_keys" }`. Neither the name nor the value appears.

Even path and code reveal *structure*. `["governance","ndaSensitive"]` with `custom` says a Commercial item lacks its flag, and `too_big` on `["body","title","uk"]` says an unpublished Ukrainian title exists. So the Owner decided who may see them:
- authorized CMS Preview may use paths and codes;
- the export (9.6) must keep them, and any governance detail, raw error or content, out of public responses and public build or CI logs, and give generic failure information there.

*Frontend analogy:* never render `error.message` from the server in a public UI; map it to a known, safe message.

### 8. Transformation versus authorization and publication policy

A successfully built model proves only that the fields are on the allowlist and well formed. It does **not** prove the content may be shown (D4). A Commercial, NDA-sensitive Project builds a perfectly valid model, because the Owner must be able to preview it. Each consumer decides policy:
- 8.8 checks it is the Owner;
- 9.6 reads only the live set and re-checks `effectiveSensitivity` before transforming.

If the builder also decided "publishable", "built" would start to *feel* like "safe". Then a future consumer could skip its own gate. Keeping one function per concern (transform here, NDA policy in `nda.ts`, authorization in the HTTP layer) keeps each decision visible and testable.

*Frontend analogy:* a component that renders admin data is not the same thing as the route guard that decides who sees it.

### 9. How the tests earn trust

- **Fixture parity.** The public site renders from `apps/site/fixtures/site-export.json`. The test rebuilds stored content from each of its 3 Projects, runs the builder, and expects `toEqual` with the fixture's model. If the builder and the site's expectations drift, this fails.
- **Integration on real PostgreSQL 17 and 18.** The test creates and Publishes through the real application code, reads the rows back, and checks that the Working Copy model equals the revision model. This holds at first Publish, after Save → Discard, and after a second Publish, so Preview shows what will go live.
- **Seeded randomized test.** mulberry32 with a fixed seed generates 500 publish-ready inputs (Cyrillic, emoji, `<script>`, partial Ukrainian, every governance shape). It checks that the two entry points agree and that only allowlisted keys appear. A fixed seed means a failure reproduces exactly; a test also checks that every availability and governance shape is generated.
- **Security fuzzing** (independent review). 5 seeds × 30,000 mutated, JSON-round-tripped sources on both entry points found 0 throws, 0 marker leaks, 0 path segments outside the allowlist, 0 unknown keys accepted and 0 shared references.
  - The review also found what JSON input cannot produce: inherited prototype values, getters and Proxies.
  - The Owner accepted this as a documented precondition rather than adding guards: consumers pass `pg` rows, or data from an equivalent validated JSON boundary.

### 10. Limits to remember

- **`invalid_model` cannot be reached with valid input today.** It is a backstop if the publish tier and the render-model schema ever disagree; its tests mock the schema.
- **The Commercial fixture is checked only in unit tests**, because Publish blocks Commercial content.
- **A gitleaks false positive was fixed by renaming a test constant.** The old test constant `UNKNOWN_KEY` (a marker string) looked like an API key to the `generic-api-key` rule. It is now `UNKNOWN_FIELD = "unknownFieldMarker"`, which fixes the cause rather than bypassing the hook.

## Verification Results

On the final tree (`af1fb10` plus the 3 new files, this plan, the `deferred-work.md` entries and the review test patch), 2026-11-30, against the digest-pinned README images (`postgres:18.6@sha256:e3d24f69…`, `postgres:17.12@sha256:dbb9623d…`):

- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e`, with `TEST_DATABASE_ADMIN_URL` on PostgreSQL 18.6: exit 0. Unit 34 files / 1368 tests (the builder's file: 113), integration 13 files / 457 tests, build 7 tests, dependency audit passed (1 existing review finding), bundle check passed, Playwright 275 passed.
- `pnpm test:integration` on PostgreSQL 17.12: 13 files / 457 tests passed.
- AC2: `git status --short` lists, besides the 7 files modified before the build, `deferred-work.md` (modified), and untracked only the 3 new source files and the two 8.7 BMAD files (ticket and this plan). The 9.5 closure files are unchanged: SHA-1 `6363c2d…` (9.5 plan) and `e88d999…` (`docs/contribution-log.md`).

## Review Triage Log

Lenses: `quick` (bmad-build, inspection only) and `security-smuggling` (the independent high-risk pass; hand-written probes plus a seeded fuzzer, 5 seeds × 30,000 cases on both entry points, JSON-round-tripped sources: 0 throws, 0 marker leaks, 0 non-allowlisted refusal segments, 0 unknown keys accepted, 0 shared references). Neither found a defect in the builder for JSON-shaped input, which is all `pg` returns from `jsonb`, `text[]` and `integer` columns.

| # | Lens | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | quick | No 8.7 entry in `docs/contribution-log.md` (DoD item 7) | medium | defer | Real: the entry was missing. The Owner froze that file as a 9.5 closure file for this Build. Settled after Owner approval: the entry was added in the implementation commit, after the separate 9.5 closure commit. |
| 2 | quick | `lenses_ran` says both reviews ran; Owner Learning Summary §5 said they had not | low | reject | The fix is an edit to this plan. §5 was a pre-review snapshot; it is brought up to date with the final verification record. |
| 3 | quick | AC2's recorded evidence uses `git diff --stat`, which never lists untracked files | low | reject | The fix is an edit to this plan. Re-recorded in Verification Results with `git status --short`, which lists the untracked files. |
| 4 | security | An inherited (prototype) value, e.g. `Object.create({ title })`, reaches a successful model | low | reject | Real for non-JSON JavaScript values only; `pg`'s `JSON.parse` creates own properties, so stored rows cannot carry one. The fix adds prototype guards. Consumer handoff recorded. |
| 5 | security | A non-enumerable property on a polluted `Object.prototype` reaches every model | low | reject | Needs a prototype-pollution bug elsewhere in the process; an enumerable pollution fails closed. Same guard as row 4. Consumer handoff recorded. |
| 6 | security | Throwing getters or Proxies make the builder throw | low | reject | Not reachable from `pg` rows; "never throws for bad data" covers stored data. The fix adds a catch-all branch. Consumer handoff recorded. |
| 7 | security | Symbol-keyed or non-enumerable own properties are ignored, not refused | low | reject | Nothing reaches the output; not reachable from JSON. |
| 8 | security | Refusal paths and codes reveal the shape of non-public drafts and the NDA flag's state | false | reject | The approved contract allows exactly path and code (criterion 4); no value or name leaks. Who sees a refusal is the consumer's decision (D4, D5). Handoff to 9.6 recorded. |
| 9 | security | A Commercial model implies `ndaSensitive: true` | false | reject | By design (D4, criterion 13): the consumer's NDA/Commercial gate keeps it from the public. |
| 10 | security | The slug is not checked for content | false | reject | The slug is the caller's (D1) and its format is 9.5's; out of the builder's scope by intent. |
| 11 | security | Invisible characters pass through to the model | false | reject | Criterion 8 requires stored content unchanged; the text policy lives in contracts (pre-existing, unchanged). |
| 12 | security | Marker sweep lacks an oversized rich-text case and a Commercial-without-NDA case; the segment-allowlist check runs only on mocked issues | low | patch | Real test gaps; the fix only adds test cases and assertions. Sent to the implementer. |

## Owner Technical Review

2026-11-30. The Owner reviewed the Owner review bundle (`story-8-7-owner-review.zip`) independently and **granted final implementation approval**.

- **Accepted:**
  - the builder implementation;
  - explicit allowlist mapping and strict source validation;
  - output schema validation;
  - localization and availability handling;
  - refusal sanitization;
  - fixture parity;
  - the integration-testing strategy.
- **Decision 1: the JSON-shaped input precondition.**
  - No recursive ordinary-object guard and no catch-all exception handling are added.
  - The builder's documented precondition is accepted: consumers pass ordinary stored data from PostgreSQL, or from an equivalent validated JSON boundary.
  - The builder makes no claim to support arbitrary JavaScript objects, getters or Proxies (triage rows 4–7).
- **Decision 2: the 9.6 diagnostic-security handoff.**
  - Builder refusal paths, governance details, raw validation errors and source content are never exposed through public export responses, public build logs or CI logs.
  - Outside authorized diagnostic contexts, the export gives generic failure information.
  - The precise export error contract is finalized in 9.6 refinement.
  - Authorized CMS Preview (8.8) may use the sanitized field paths and issue codes as appropriate.
  - Recorded in `deferred-work.md` (Story 8.7 handoffs).
- **Accepted as documented:** all remaining limitations and review dispositions (Review Triage Log; Owner Learning Summary §4).
- **Not required:** further production-code changes, additional tests, review-agent cycles or a regenerated bundle.
- **Authorized Git flow.** Three commits on `story/8-7-project-render-model-builder`, then push and a PR:
  1. the 9.5 closure (`2af637c76b7f42ebd3693d54aec3673dc2539bd0`), with both files matching their approved checksums;
  2. the 8.7 refinement (`d41575ba2bcecf205a3c148b9f2068ed32872e5a`);
  3. the implementation, tests, this plan, the `deferred-work.md` entry and the contribution-log entry.
- **Next step:** merge waits for a separate Owner approval. The story stays `built`, and 9.6 is not started.

## Completion

2026-11-30. **Story 8.7 is `done`, authorized by the Owner** (DoD item 9) on the evidence below.

- **PR #41** (`story/8-7-project-render-model-builder`) had three commits, in the agreed order:
  1. `2af637c76b7f42ebd3693d54aec3673dc2539bd0` `docs(bmad): close story 9.5 publish transaction`: both files matched their approved SHA-1 checksums (`6363c2d…`, `e88d999…`).
  2. `d41575ba2bcecf205a3c148b9f2068ed32872e5a` `docs(bmad): refine story 8.7 project render-model builder`: the ticket, Epic 8 Decisions D1–D5, and the `tickets.toml` handoffs.
  3. `64522e4971b77ba27488bb6f109fdf85a221267f` `feat(api): add the project render-model builder`: the builder, tests, this plan, `deferred-work.md` and the contribution-log entry.
- **Gitleaks false positive.** The pre-commit gitleaks scan blocked commit 3 once: its `generic-api-key` rule matched the old test constant `UNKNOWN_KEY` (a marker string). The cause was removed with a test-only rename, to `UNKNOWN_FIELD = "unknownFieldMarker"`, with no change in behaviour.
  - The 113 unit tests, format and lint passed after the rename.
  - The Owner accepted the rename.
  - The hook was never bypassed.
- **PR CI run `46477979183`** (`pull_request`, head `64522e4`): all seven jobs passed.
  - Jobs: Checks, Tokens, Browser and accessibility, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle, Secret scan.
  - Unit tests 1,368; build tests 7; integration 457 on PostgreSQL 18 and 457 on 17.
  - The classifier printed `full`. Browser and accessibility: 275 passed. The job took **4m42s** and the test step 180 s.
- **Merge.** The Owner approved it.
  - Just before merging, the head `64522e4`, all seven checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed. The merge was pinned to that head with `--match-head-commit`.
  - It merged on 2026-11-30 at 17:58:32 UTC as `ef7547bec8c73f7f7c5da7c370b10d239b606b8f`, `feat: merge story 8.7 project render-model builder (#41)`.
  - Its parents are `af1fb10bad0ac2c50239499334f24d60edfbeef7` and `64522e4971b77ba27488bb6f109fdf85a221267f`. The merge tree equals the head tree (`21a944c`).
- **`main`.** The `push` run `46479202885` on `ef7547b` passed all seven jobs.
  - Unit tests 1,368; build tests 7; integration 457 on PostgreSQL 17 and 457 on 18.
  - Browser and accessibility: 275 passed. The job took **4m46s** and the test step 163 s. The classifier step was skipped on the push, as designed, so the full suite ran.
- **Local final verification** (before the PR): the full CI-order gate with PostgreSQL 18.6 passed, and integration on 17.12 passed. Counts were the same as CI, against the digest-pinned README images. The matrix audit found all 13 edge-case rows covered by tests that ran.
- **Reviews.**
  - The bmad-build Quick lens found no code defect.
  - The independent security smuggling pass ran probes and a fuzzer: 5 seeds × 30,000 JSON-round-tripped cases on both entry points. It found 0 throws, 0 marker leaks, 0 refusal segments outside the allowlist, 0 unknown keys accepted and 0 shared references.
  - 12 findings in all (Review Triage Log): 1 patched (test gaps; 110 → 113 unit tests), 1 settled (the contribution-log entry), 10 rejected with evidence.
  - Then came the Owner's independent technical review of the bundle and its two decisions (Owner Technical Review).
- **Repository.**
  - Local `main` equals `origin/main` at `ef7547b`.
  - The merged branch is deleted locally and on GitHub; every branch commit was in `main` first.
  - The local PostgreSQL 17 and 18 test containers are stopped and removed.
- **Preserved:**
  - Owner Decisions D1–D5 and the plan-approval choices;
  - the Owner Technical Review decisions: the JSON-shaped input precondition, with no ordinary-object guard or catch-all and no claim to support arbitrary JavaScript objects, getters or Proxies;
  - the 8.8 and 9.6 security handoffs (`deferred-work.md`, and the `tickets.toml` entry notes): refusal paths, governance details, raw validation errors and source content stay out of public export responses and public build and CI logs; authorized Preview may use the sanitized paths and codes; a built model is not a publication authorization.
- **Not claimed:** the Preview endpoint (8.8), the export (9.6), any staging or real-host behaviour, and any branch-protection property.
- **Owner** authorized marking Story 8.7 `done` (2026-11-30). This closure is reserved for the first separate `docs(bmad)` commit of the next appropriate PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

