---
title: 'Publish-readiness check for the publish tier'
type: 'feature'
ticket: '8'
created: '2026-11-21'
status: 'done'
baseline_revision: '2403d6cca34302a9a062df9e58f9aefff90a3a46'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic 9's Publish (9.5) must answer 422 when a Working Copy is not publishable (R3, AD-6, FR-26: required English fields block, missing Ukrainian Tier-1 fields never do), but no API code applies the publish tier yet. If 9.5 wrote its own checks, Save and Publish validation could diverge from `packages/contracts` (AD-6 "Prevents").

**Approach:** One pure, synchronous domain function, `checkProjectPublishReadiness`, in a new `apps/api/src/domain/publish-readiness.ts`. It runs `projectPublishSchema.safeParse` on a Working Copy (`{ body, governance }`) and returns `ready` or the schema's own issues, shaped for the existing `sendValidationProblem` 422. It adds no rule, touches no HTTP, database or auth code, and nothing calls it until 9.5.

## Owner Decisions (2026-11-21, invocation)

1. **Story 5.4 closure approved:** the first, separate `docs(bmad)` commit on this story's branch, only after an explicit commit authorization. Evidence: PR #30 (head `d615d868ed684653b9a358fed1b939994bbf59cc`), merge `2403d6cca34302a9a062df9e58f9aefff90a3a46`, post-merge run `44928728138` (seven jobs green), merged tree equal to the approved head, branch deleted.
2. **Scope:** no Publish endpoint, Published Revision, lifecycle transition, NDA authorization or confirmation, CMS UI, migration, infrastructure or new schema rule.

## Owner Decisions (2026-11-21, plan review)

3. **Optional schema parameter approved** as the minimal AC3 test seam, in the pure domain function at `apps/api/src/domain/publish-readiness.ts`; the production default is `projectPublishSchema`. No generic validator framework, dependency-injection infrastructure or test-only production branching. If TypeScript needs a small change to the parameter's type for Zod compatibility, Build makes it without changing behaviour.
4. **Validation ownership:** every publish-tier rule comes from the supplied schema. The function duplicates no check for English fields, Ukrainian translations, Evidence Label, period order or Commercial/NDA, returns minimal field-level issues (paths and messages preserved) compatible with `sendValidationProblem`, and stays independent of HTTP, PostgreSQL and authentication.
5. **AC3 verification:** exactly the two schema fixtures in the matrix: a stricter schema requiring `technologies` turns a passing check into a failure, and the save-tier schema admits an incomplete Draft the publish tier rejects. No module mocking, no further abstraction.
6. **Epic 9 boundary:** 5.8 delivers only reusable publish readiness. A short handoff records the integration point: the future Publish transaction checks the current version (`If-Match`) first, then validates the locked Working Copy with this function, then applies its further business rules (NDA/Commercial 409 and the rest of AD-10).
7. **Plan approved as one cohesive plan: approve and stop** (`ready-for-dev`). Build, commits, push and PR need separate authorization; Decision 1's closure stays Commit 1 of the next authorized feature PR.

## Boundaries & Constraints

**Always:**
- `projectPublishSchema` is the only source of publish-tier rules; the function adds, removes and reorders no rule, and never converts or defaults a value.
- Issues are returned exactly as Zod reports them (`path` from the Working Copy root, e.g. `["body", "title", "en"]`, `["governance", "evidenceLabel"]`, `["body", "period"]`; `message`), so 9.5 can pass them unchanged to `sendValidationProblem`, which bounds them.
- Save validation stays `projectSaveSchema` in the handlers; nothing in Save changes.
- The domain module imports only `@portfolio/contracts` (no Fastify, Kysely, `pg`, `#api/adapters/*` or `#api/application/*`).

**Never:** a Publish route or use case; NDA/Commercial 409 or confirmation (AD-9, epic 9); FR-18's Ukrainian warning list; `available_locales` persistence; schema-version upgrades; a generic validator, registry, or rule engine; changes to `packages/contracts`; `vi.mock` of contracts.

## I/O & Edge-Case Matrix

| Scenario | Input (Working Copy) | Expected |
|----------|---------------------|----------|
| Complete English (AC2 base) | `title`, `summary`, `role`, `keyOutcomes` with visible English text, `evidenceLabel: "personal"`, no `uk`, no `technologies`/`period` | `{ ready: true }` |
| Each required English field missing (AC1) | the base minus one of the four Tier-1 English values, or minus `evidenceLabel` | `ready: false`; an issue at `["body", <field>, "en"]` or `["governance", "evidenceLabel"]` |
| Blank English value | `title.en` whitespace-only; `summary.en` rich text with no text | not ready, issue at that field's `en` path |
| Ukrainian missing or partial (AC2) | base plus `uk` title only | `{ ready: true }` |
| Empty Draft | `{ body: {}, governance: {} }` | not ready; issues name all four English fields and `evidenceLabel`; the same value passes `projectSaveSchema` |
| Period reversed | base with `end` before `start` | not ready at `["body", "period"]` |
| Commercial without NDA | base with `evidenceLabel: "commercial"`, `ndaSensitive` absent | not ready at `["governance", "ndaSensitive"]` (existing save-tier rule) |
| Commercial with NDA | base with `commercial`, `ndaSensitive: true` | `{ ready: true }` (the 409 block is 9.5's) |
| Stricter fixture (AC3) | base, run with `projectPublishSchema` plus a refinement requiring `technologies` | not ready at `["body", "technologies"]`; the default call on the same input is ready |
| Looser fixture (AC3) | Empty Draft, run with `projectSaveSchema` | `{ ready: true }`: the function holds no rule of its own |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/project.ts:304` -- `projectPublishSchema` (save tier + required English Tier-1 fields via `REQUIRED_TIER1_FIELDS`, required `evidenceLabel`, period order); `projectSaveSchema:291`; `PROJECT_FIELDS:177` (`publish: "required"` = title, summary, role, keyOutcomes, evidenceLabel; `technologies`, `period` optional). In Zod 4 `superRefine` returns the same schema type, so `projectSaveSchema` and `projectPublishSchema.superRefine(...)` are both `typeof projectPublishSchema`. Do not change.
- `packages/contracts/src/project.test.ts:72-250` -- already covers the publish-schema matrix (Empty Draft, Ukrainian missing, period order, save-tier issues with publish issues). Do not duplicate it; the new tests prove delegation and the result shape.
- `apps/api/src/adapters/http/problem.ts:58` -- `ValidationIssue { path: readonly PropertyKey[]; message }`, `validationProblemBody`, `sendValidationProblem`: 9.5's 422 path. Reuse; no change.
- `apps/api/src/adapters/http/projects.ts:100,134` -- the Save-tier pattern (`safeParse` → `sendValidationProblem(reply, parsed.error.issues)`) the readiness result mirrors.
- `apps/api/src/application/projects.ts` -- `ProjectRecord.body`/`governance` (stored values, "never re-validated"), `RejectedWrite`, `saveInTransaction`: where 9.5's use case will call the check. No change.
- `apps/api/src/domain/` -- does not exist; architecture's layer table names it "Domain core … framework-free". `#api/*` already maps `src/`.
- `apps/api` has no `zod` dependency (pnpm strict): the AC3 fixture is built from `projectPublishSchema`'s own `.superRefine`, not by importing Zod.

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), Story 5.4 closure** (Decision 1), on `story/5-8-publish-readiness-check` from `main` at `2403d6cca34302a9a062df9e58f9aefff90a3a46`, only on an explicit commit request. Re-check `git fetch`, `gh pr view 30`, `gh run view 44926106099 44928728138`, `git log -1 --format=%P 2403d6c`. 5.4 plan `status: 'done'` + Completion block in `389edff`'s format; `docs/contribution-log.md` `### 2026-11-21: Completion` under Story 5.4; then delete memory `story-5-4-closure-pending` and its `MEMORY.md` line. `baseline_revision` = that commit. 5.8 planning artifacts go in a separate `docs(bmad)` commit.
- [x] `apps/api/src/domain/publish-readiness.ts` -- `ReadinessIssue`, `PublishReadiness`, `checkProjectPublishReadiness` (Design Notes), with a doc comment naming the 9.5 call site and that `ready` is not an NDA clearance.
- [x] `apps/api/src/domain/publish-readiness.test.ts` -- every matrix row; AC1 as `it.each` over the required fields read from `PROJECT_FIELDS`; one test that `validationProblemBody(result.issues)` parses with `problemDocumentSchema` and its `errors` match `fieldErrorSchema` with the expected paths.
- [x] `deferred-work.md` -- short 9.5 handoff (Decision 6): inside the Publish transaction, compare `If-Match` with the locked row first, then call the check on the Working Copy read under that lock, then apply the further rules (409 NDA/Commercial onward); on `ready: false` roll back and answer `sendValidationProblem(reply, issues)`.
- [x] Plan and `docs/contribution-log.md` -- implementation entry and Owner Learning Summary (two validation tiers, delegation vs. duplication, why the check must see the locked Working Copy).

**Acceptance Criteria:**
- Given the mutation "the function checks the four English fields itself instead of calling the schema" (or "ignores the `schema` argument"), when the unit tests run, then a looser- or stricter-fixture test fails. Recorded, reverted.
- Given `pnpm lint`, then `apps/api/src/domain` imports only `@portfolio/contracts` and its own directory.

## Implementation Notes

- **Build authorization (Owner, 2026-11-21):** build, tests, documentation, verification and review are authorized; **no commit, push or PR**. Commit 1 (the Story 5.4 closure) and the 5.8 docs commit are therefore not made in this build and stay reserved for the first authorized commit, so `baseline_revision` is `main` at `2403d6cca34302a9a062df9e58f9aefff90a3a46`. Leave the existing uncommitted Story 5.8 contribution-log entry in place and append to it. The `deferred-work.md` handoff goes under a new `## Story 5.8 (Publish-readiness check)` heading, in the file's `source_plan`/`summary`/`evidence` entry format, and says: the future Publish transaction checks `If-Match`, validates the locked Working Copy with this readiness function, and only then applies further Publish-specific business rules.

- Build 2026-11-21 on `story/5-8-publish-readiness-check` at `2403d6c` (`baseline_revision`), planning artifacts uncommitted. No commit was authorized, so Commit 1 (Story 5.4 closure, memory deletion) was skipped and nothing was committed. Implemented, uncommitted, ready for review.
- `apps/api/src/domain/publish-readiness.ts` (new; the first file in `src/domain/`): `ReadinessIssue`, `PublishReadiness` and `checkProjectPublishReadiness` exactly as in Design Notes. The body is `schema.safeParse(workingCopy)`; on failure each Zod issue is mapped to `{ path, message }` (nothing else from Zod leaves the domain), order kept. The parameter type `typeof projectPublishSchema` needed no change: `projectSaveSchema` and `projectPublishSchema.superRefine(...)` both satisfy it. The doc comment names the 9.5 call site (after `If-Match` on the locked row, on the Working Copy read under the lock) and says `ready` is not an NDA clearance. Imports only `@portfolio/contracts`.
- `apps/api/src/domain/publish-readiness.test.ts` (new, 19 tests): AC2 base; a check that the `publish: "required"` fields of `PROJECT_FIELDS` are the expected five; AC1 `it.each` over them (each missing one gives exactly its `["body", f, "en"]` or `["governance", "evidenceLabel"]` issue); whitespace-only `title.en` (spaces and TAB, storable at the save tier, so only the publish-tier blank-text rule fails it: exactly `["body.title.en"]`); text-less rich-text `summary.en`; partial Ukrainian; Empty Draft (passes `projectSaveSchema`, names all five fields in classification order); reversed period; Commercial without and with `ndaSensitive`; the result equals `projectPublishSchema`'s own issues reduced to `path`/`message`; the input is not changed; `validationProblemBody(result.issues)` parses with `problemDocumentSchema` (422, `validation_failed`) and its `errors` with `fieldErrorSchema.array()`, paths as expected. AC3: the stricter fixture `projectPublishSchema.superRefine(...)` requiring `technologies` (default ready, fixture not ready at `body.technologies`) and the save tier admitting the Empty Draft the default rejects. No `vi.mock`, no Zod import.
- `eslint.config.mjs`: a `boundaries/apps/api/domain` block, not named in the Code Map, added because the second acceptance criterion names `pnpm lint` as its check and no existing rule restricted imports inside `apps/api` (the AD-2 rules work between units). It sets `no-restricted-imports` for non-test files under `apps/api/src/domain/` to one `regex` pattern allowing only `@portfolio/contracts`, `./…` and `#api/domain/…`, and refusing any specifier with a `..` segment (`./../adapters/…`, `#api/domain/../…`). In flat config it replaces the `apps/api` package-name patterns for those files, which it subsumes. It checks static imports only: dynamic `import()` and `require()` in the domain are not limited to this set (the inherited selectors cover only other workspace packages). Test files are excluded because the planned test imports `vitest` and the adapter's `validationProblemBody`. Checked: appending `fastify`, `kysely`, `#api/adapters/db/client.js` and `../server.js` imports to the module gave 4 lint errors; after the review patch, `./../adapters/http/problem.js` and `#api/domain/../adapters/db/client.js` gave 2 errors while `./other.js` and `#api/domain/other.js` gave none; each time the file was restored from a copy (`git diff --no-index` empty).
- `deferred-work.md`: `## Story 5.8 (Publish-readiness check)` with the 9.5 handoff (Decision 6) in the `source_plan`/`summary`/`evidence` format.
- No change to `packages/contracts`, Save, handlers, application code, migrations, grants or dependencies.
- Mutation checks (2026-11-21; each applied to `publish-readiness.ts`, the domain tests run, the source restored from a copy and checked with `git diff --no-index`, then the 19 tests passed again):

  | Mutation | Failing tests |
  |----------|---------------|
  | `schema` argument ignored (`projectPublishSchema.safeParse`) | 2 (both AC3 fixtures) |
  | own checks: ready when the four English values and `evidenceLabel` are defined, the schema only otherwise | 6 (both AC3 fixtures, whitespace title, text-less summary, reversed period, Commercial without NDA) |

- Verification on the final tree (2026-11-21):
  - Full gate in CI order on PostgreSQL 18.6, `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres`: all 14 steps passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1128 tests in 27 files), `test:integration` (342 tests in 10 files), `test:build` (6 tests), `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory; the known dev-only `minimatch` GHSA-g3hv-75wg-m249 review finding), `check:bundle` and `test:e2e` (98 tests, three engines).
  - `pnpm test:integration` on PostgreSQL 17.12: 342 passed in 10 files. Both containers run the digest-pinned README images.
  - After the gate only this plan and `docs/contribution-log.md` changed; `prettier --check docs/contribution-log.md` passed.
  - Review patch (2026-11-21, after the gate above): the whitespace-title test now uses a storable title and asserts exact paths, the domain lint regex refuses `..` segments, and its comment says it checks static imports only. Rerun: the 19 domain tests, `prettier --check` and `eslint` on the edited files, and both mutation checks (still 2 and 6 failing tests). The full gate on the patched tree is the coordinator's.
  - **Implemented and locally verified, not `done`.** Remote CI runs only on a PR, which needs the Owner's commit and push authorization.
- Build orchestrator, independently (2026-11-21): the full gate in CI order on PostgreSQL 18.6 on the pre-patch tree, all 14 steps passed (1128 unit tests in 27 files, 342 integration, 6 build, 98 e2e on three engines; `audit:deps` only the known dev-only `minimatch` GHSA-g3hv-75wg-m249), and `pnpm test:integration` on 17.12 (342 passed). The `schema`-ignored mutation reproduced (2 failing tests) and the domain lint block rejected a temporary `fastify` and adapter import; the source was restored byte for byte. After the review patch (a unit test, `eslint.config.mjs` and docs only, none reaching a served page or the database): `build:contracts`, `format:check`, `lint`, `typecheck` and `test` (1128) passed, and a temporary `./../adapters/…` and `kysely` import gave 2 lint errors. Integration and Playwright were not rerun, under CLAUDE.md "Local verification". Story `built`, not `done`.
- Owner build review (2026-11-22, Decisions 8–10): accepted the implementation as built, the 19 unit tests, both AC3 fixtures, both mutation checks, the review fixes and the recorded verification (Decision 8); accepted the `boundaries/apps/api/domain` ESLint block as a justified deviation, kept narrow, with the dynamic `import()`/`require()` gap non-blocking and no expansion for hypothetical bypasses (Decision 9); asked for the Story 5.8 plan-decisions entry in `docs/contribution-log.md` to use this plan's decision numbers 1–7, including invocation Decision 2, before commit (Decision 10, done; Review Triage Log row 5 resolved). The dev-only `minimatch` advisory stays non-blocking. Authorized the Story 5.4 closure commit, the Story 5.8 commits, the push, the PR and CI; merge and `done` need separate approval after an independent GitHub review.
- Commit 1 (Story 5.4 closure) was then committed as `83ab6dec65a6b1b4079ac991050a78deb729c4d8`, the first commit on the branch, with the evidence re-checked first (`git fetch`, `gh pr view 30`, `gh run view 44926106099` and `44928728138`, `git log -1 --format=%P 2403d6c`); only its contribution-log hunk was staged, and the `story-5-4-closure-pending` memory and its `MEMORY.md` line were deleted.

**Completion (2026-11-22):**
- **PR #31** (`story/5-8-publish-readiness-check`; commits `83ab6de` (Story 5.4 closure), `7156432`, `f93cb8d`, `410412a`): PR run `44955306055` on head `410412a285b1c2eb901af7b9b43f530dbf690517` passed all seven jobs (Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle).
- **Independent review of PR #31:** the Owner reviewed head `410412a` directly on GitHub and approved it with no blocking findings. GitHub holds no review objects or comments for PR #31, so this plan is the record. The local build review is in the Review Triage Log below.
- **Accepted residual risks:** the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249, and the domain ESLint rule's dynamic `import()`/`require()` gap (Owner Decision 9). The `deferred-work.md` entry for this story is a handoff to 9.5 (Owner Decision 6), not a residual risk.
- **Merge:** approved by the Owner and merged on 2026-11-21 at 22:17:03 UTC as merge commit `04e7c16fb750d061ccb264e5c27fccad76b922c3` (parents `2403d6cca34302a9a062df9e58f9aefff90a3a46`, `410412a285b1c2eb901af7b9b43f530dbf690517`; `feat(api): merge publish-readiness check for project working copies (#31)`). The merge tree is identical to head `410412a` (`3ce9f5c`).
- **`main`:** the `push` run `44955939226` on `04e7c16` passed all seven jobs.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-22** before the Story 5.9 commits, with `git fetch`, `gh pr view 31`, `gh run view 44955306055` and `gh run view 44955939226`, and `git log -1 --format=%P 04e7c16`.
- **Owner:** authorized marking Story 5.8 `done` on this evidence (Story 5.9 Owner Decision 1, 2026-11-22). The closure is its own commit in the Story 5.9 PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

- 2026-11-21 (Build): added the `boundaries/apps/api/domain` ESLint block (Implementation Notes) so that `pnpm lint` can prove the second acceptance criterion; the Code Map did not list `eslint.config.mjs`. Frozen sections unchanged.

## Review Triage Log

Quick lens (iteration 0). Verified by the orchestrator against the code.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Whitespace-title test used `" \t\n "`; LF is a forbidden code point, so the save tier failed it and the test passed without the publish blank-text rule | medium | patch | `FORBIDDEN_CODE_POINT_RANGES` includes `[0x000a, 0x001f]` (`packages/contracts/src/text.ts`). Fixed: `" \t  "`, exact path `["body.title.en"]`. |
| 2 | Plan notes and Learning Summary say a whitespace title fails both tiers | low | rejected (fix edits this plan) | The statement was true only because of the LF; the notes were corrected along with patch 1 so the record matches the test. |
| 3 | Domain lint regex admitted `./../…` and `#api/domain/../…` | low | patch | No `import/no-useless-path-segments` or other rule catches them. Fixed: any `..` segment is restricted; checked with a temporary `./../adapters/http/problem.js` import (error), file restored. |
| 4 | Domain block does not restrict dynamic `import()`/`require()`; its comment claimed otherwise | low | patch (comment only); selector addition rejected | The inherited selectors cover only workspace packages. Adding domain selectors means merging the unit's `no-restricted-syntax` list: more than a direct correction for an unlikely case in a synchronous pure module. Comment and Learning Summary now say static imports only. |
| 5 | Story 5.8 "Plan decisions" contribution-log entry renumbers Owner Decisions 3–7 as (1)–(5) and omits Decision 2 | low | defer, then resolved | Pre-existing planning text the Owner asked the build to preserve, so it was deferred to the Owner. Owner Decision 10 (2026-11-22) had it corrected before commit; the temporary `deferred-work.md` entry was removed before it was committed. |

## Design Notes

```ts
export interface ReadinessIssue {
  readonly path: readonly PropertyKey[];
  readonly message: string;
}
export type PublishReadiness =
  | { readonly ready: true }
  | { readonly ready: false; readonly issues: readonly ReadinessIssue[] };

export function checkProjectPublishReadiness(
  workingCopy: ProjectSave,
  schema: typeof projectPublishSchema = projectPublishSchema,
): PublishReadiness
```

- **Input is `ProjectSave` but still fully parsed.** Stored content is never re-validated on read, so a Working Copy saved before a rule tightened reaches Publish unchecked; the publish schema re-runs the save tier, and Zod's own abort rules decide whether publish issues appear beside save-tier ones (as the contract tests already pin).
- **`ReadinessIssue` mirrors `ValidationIssue`** structurally, because the domain must not import an adapter; the typechecker proves `issues` fits `sendValidationProblem`.
- **AC3 seam:** the optional `schema` parameter exists only so tests can inject a fixture without module mocking (none exists in the repo). Production callers omit it. The two fixtures prove both directions: a stricter schema blocks, a looser one admits, so the function neither ignores the schema nor holds its own rules.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner Learning Summary). Not Owner-approved or Owner-written.*

**1. What was implemented.** One pure function, `checkProjectPublishReadiness`, in `apps/api/src/domain/publish-readiness.ts`, the first file of the API's domain core. Given a Project's Working Copy (`{ body, governance }`) it answers "could this be published?" as `{ ready: true }` or `{ ready: false, issues }`, where each issue is a `path` and a `message`. Nothing calls it yet: Publish (9.5) will. A small ESLint rule keeps the static imports of `src/domain/` free of Fastify, Kysely, `pg` and the adapter and application layers.

**2. How it works.** The project has two validation tiers, both Zod schemas in `packages/contracts`:

- **Save tier** (`projectSaveSchema`): "is this safe to store?" Types, lengths, allowed rich-text nodes, Commercial needs `ndaSensitive: true`. An Empty Draft (`{ body: {}, governance: {} }`) passes, because a Draft may be incomplete.
- **Publish tier** (`projectPublishSchema` = save tier + `.superRefine`): "is this complete enough to show the public?" Title, summary, role and key outcomes must have visible English text, an Evidence Label is required, and the period must not end before it starts. Ukrainian values are never required (FR-26): a Project can publish in English only and appear in Ukrainian later.

The function is essentially `schema.safeParse(workingCopy)`, then a reshape of Zod's issues to `{ path, message }`. Paths start at the Working Copy root, for example `["body", "title", "en"]`, which is exactly what the existing `sendValidationProblem` turns into a 422 body. So 9.5's handler can do:

```ts
const readiness = checkProjectPublishReadiness(lockedWorkingCopy);
if (!readiness.ready) return sendValidationProblem(reply, readiness.issues); // after rollback
```

The optional second parameter, `schema`, defaults to `projectPublishSchema`. Production never passes it; tests pass a fixture.

**3. Why this approach.**

- **Delegation, not duplication.** If Publish wrote `if (!body.title?.en) ...` itself, the API and `packages/contracts` (which the CMS also uses to show "required for Publish" hints) would hold two copies of the same rule, and they drift: someone tightens one, forgets the other, and the CMS says "ready" while the API says 422, or worse, the API publishes something the contract forbids. Here the schema is the only place a rule lives.
- **Proving the delegation.** A test that only checks "a missing title fails" cannot tell delegation from duplication: both pass. So the tests swap the schema. A *stricter* schema (requires `technologies`) must make a passing Working Copy fail, which proves the function reads the schema it is given. The *looser* save-tier schema must make an Empty Draft pass, which proves the function adds no rule of its own. The mutation checks confirm it: an implementation that ignores the parameter fails 2 tests, one with its own field checks fails 6.
- **A parameter, not a mock.** Swapping the schema through a default parameter needs no `vi.mock` of the contracts package, no dependency-injection container and no production branch for tests.
- **Why the input is re-validated.** The Working Copy was already save-validated when it was saved, but stored content is never re-validated on read, and rules can tighten between a Save and a Publish. The publish schema re-runs the save tier, so a Working Copy that no longer meets today's save rules cannot be published.

**4. Important details.**

- **Check the locked copy.** In 9.5 the check must run *inside* the Publish transaction, on the Working Copy read after locking the row and after the `If-Match` comparison. Checked before the lock, a concurrent Save could replace the content between the check and the publish, and unchecked content would go live (a time-of-check/time-of-use race). The handoff in `deferred-work.md` records this order.
- **`ready` is not permission.** A Commercial, NDA-sensitive Project is `ready`, because the MVP NDA/Commercial block is a separate business rule (409, AD-9/AD-10) that 9.5 applies after this check. Readiness is about completeness and validity only.
- **Issue order and count belong to Zod.** A storable whitespace-only title (spaces, TAB) passes the save tier and fails only the publish rule, giving one issue at `body.title.en`. A Working Copy that breaks a save rule and a publish rule gets both issues; the function passes every issue through in Zod's order, and `sendValidationProblem` bounds the list.
- **The domain must not import adapters.** `ReadinessIssue` repeats the shape of the adapter's `ValidationIssue` rather than importing it. TypeScript compares shapes, not names, so the test call `validationProblemBody(result.issues)` type-checks and proves they fit. The new ESLint rule keeps it that way for static imports (dynamic `import()` and `require()` are not covered); test files are exempt because they legitimately import `vitest` and the adapter.

**5. Verification.** 19 unit tests cover every matrix row, the result shape and the 422 body; both AC3 fixtures pass and both mutation checks fail as expected. The lint rule was shown to reject four forbidden imports and both `..` escapes. The full local gate passed in CI order on PostgreSQL 18.6, and the integration suite on 17.12. Not yet run: remote CI (needs a PR) and the `bmad-build` review. The function itself is unverified in a real Publish flow until 9.5 calls it.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test` -- expected: exit 0, new tests pass.
- Full CI-order gate from `CLAUDE.md` once stable -- expected: exit 0. Integration (PostgreSQL 18/17) and Playwright are unaffected by a pure, uncalled module; run them in the final gate only, no extra runs.
