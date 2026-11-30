---
title: 'Story 8.7: Project render-model builder in the API domain'
type: 'feature'
ticket: '7'
created: '2026-11-30'
status: 'built'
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

*AI-generated learning material (Definition of Done item 11). The Owner does not rewrite or approve it, and it never blocks `done`.*

### 1. What was implemented

- `apps/api/src/domain/project-render-model.ts`: one pure module with two exports. `buildProjectRenderModelFromWorkingCopy` takes a saved Working Copy (`schemaVersion`, `body`, `governance`, `slug`). `buildProjectRenderModelFromRevision` also takes the revision's persisted `availableLocales`. Both return `{ ok: true, model }` or `{ ok: false, reason, issues }`.
- `apps/api/src/domain/project-render-model.test.ts`: 110 unit tests. They cover every matrix row, the marker sweep over models and refusals, the reference walk, determinism, fixture parity, path sanitizing and a seeded 500-case property test.
- `apps/api/src/application/project-render-model.integration.test.ts`: 16 tests on real PostgreSQL. They build models from rows the real Publish wrote, and from revisions corrupted as the migrator.

### 2. How it works

The input flows through a fixed pipeline. The first failure wins:

1. `schemaVersion` must be exactly `1` (`PROJECT_BODY_SCHEMA_VERSION`), else `unsupported_schema_version`. There is no upgrade function yet, so an unknown version cannot be read safely.
2. The slug must pass `slugSchema`, else `invalid_source`. The builder never derives a slug (D1). Preview passes the registry or provisional slug, and the export passes the registry slug.
3. `projectSaveSchema.safeParse({ body, governance })` re-runs the save tier, else `invalid_source`. Its objects are strict, so an unknown key is reported (`unrecognized_keys`) instead of silently dropped. That is the difference between *refusing* and *stripping*. A stripped key would hide corruption, and a future schema could start leaking it.
4. `projectPublishSchema.safeParse(saved)` applies the same publish tier Publish uses, else `not_publishable` with the failing field paths (D2: no partial model).
5. Revision only. The persisted Locales must be exactly `["en"]` or `["en","uk"]` (`invalid_source` otherwise). They must also equal `projectAvailableLocales(body)` (`inconsistent_availability` otherwise). The persisted value is authoritative (AD-6, D3), but a revision whose snapshot contradicts its own body is corrupt, so the builder fails closed.
6. Mapping, field by field. For each Locale, `from` is the Locale itself when available, else `"en"`. Every content field of that page reads from `from`, so fallback is whole-item: a page is never half Ukrainian and half English. `technologies ?? []` is the only default.
7. `projectRenderModelSchema.safeParse(candidate)` validates the output (`invalid_model` on failure). On success the builder returns `result.data`. Zod 4 builds new objects and arrays at every level, so the model shares no reference with the input. A caller mutating its input later cannot change a model it already holds, and the reference-walk test fails if a Zod upgrade ever changes that.

Refusals pass through `sanitize`. It keeps a path segment only when it is a non-negative safe integer (an array index) or one of a fixed set of field names. Anything else becomes `"?"`. A code outside Zod 4's eleven issue codes becomes `"invalid"`. Everything else on a Zod issue (`message`, `input`, `keys`, `values`, nested union `errors`) is dropped unread. This matters because Zod messages can quote content: the duplicate-technology message names the technology, and `unrecognized_keys` carries the unknown key's name in `keys`.

### 3. Why this approach

- **One builder for two consumers (AD-24).** If Preview and the export each mapped content themselves, a fix in one could miss the other, and Preview would stop showing what the public page shows. With one function, "Preview equals the public page" holds by construction. The property test and the real-Publish integration test check the remaining risk: that a Working Copy and the revision Publish made from it produce the same model.
- **Allowlisting is not authorization (D4).** The render-model schema lists the keys a public page may hold. That proves *shape*, not *permission*: a Commercial or NDA-sensitive Project still builds into a perfectly valid model. Whether that content may be shown, and to whom, depends on the source and the caller, which only the consumer knows (8.8 checks the Owner; 9.6 reads only the live set and adds its own sensitivity check). Putting an NDA decision in the builder would mix the two concerns and give a false sense that "built" means "safe".
- **Calling the contracts schemas directly.** The builder reuses `projectSaveSchema`, `projectPublishSchema` and `projectRenderModelSchema` as they are. It does not route through `publish-readiness.ts`, which drops the Zod `code`, so the 9.5 module stays untouched and the rules still have one source.

### 4. Important details, limits and pitfalls

- An incomplete Draft cannot be previewed (D2, accepted limitation). Preview shows its failure state instead.
- `invalid_model` cannot be reached with valid input today. It is a backstop against a future mismatch between the publish tier and the render-model schema.
- Sanitized paths reveal field names and array indexes (for example, that paragraph 3 of the English summary failed), never content. The allowlisted names are fixed strings, so an attacker-chosen key name only ever appears as `"?"`, or not at all for unknown keys.
- Not handled, because stored data is JSON: objects with throwing getters, Proxies, or inherited (prototype) properties. pg's `JSON.parse` never produces these. A `__proto__` key read from jsonb is an own property, and it is refused.
- 9.6 must still decide what the export does when an item is refused. 8.8 must map a refusal to the UX-H8 failure state. Neither is here.

### 5. Verification

- Full gate in CI order on the final tree with PostgreSQL 18, and the integration suite on PostgreSQL 17: all passed (see Verification Results).
- The `bmad-build` quick review and the independent security-focused smuggling pass both ran (see Review Triage Log). Neither found a builder defect for JSON-shaped stored data. One test-gap patch was applied; the contribution-log entry and consumer handoffs were deferred.
- The Owner then reviewed the implementation independently and approved it (see Owner Technical Review).
- Status is *implemented* and *verified*, and the plan stays `built`: `done` needs remote CI, the merge and the Owner's authorization (DoD item 9).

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
