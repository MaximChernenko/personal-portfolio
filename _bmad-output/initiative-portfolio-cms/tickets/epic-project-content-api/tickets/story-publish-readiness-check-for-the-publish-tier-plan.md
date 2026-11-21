---
title: 'Publish-readiness check for the publish tier'
type: 'feature'
ticket: '8'
created: '2026-11-21'
status: 'ready-for-dev'
baseline_revision: ''
route: 'full'
route_source: 'auto'
risk: 'medium'
review: ''
review_source: ''
lenses_ran: []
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
- [ ] **Commit 1 (`docs(bmad)`), Story 5.4 closure** (Decision 1), on `story/5-8-publish-readiness-check` from `main` at `2403d6cca34302a9a062df9e58f9aefff90a3a46`, only on an explicit commit request. Re-check `git fetch`, `gh pr view 30`, `gh run view 44926106099 44928728138`, `git log -1 --format=%P 2403d6c`. 5.4 plan `status: 'done'` + Completion block in `389edff`'s format; `docs/contribution-log.md` `### 2026-11-21: Completion` under Story 5.4; then delete memory `story-5-4-closure-pending` and its `MEMORY.md` line. `baseline_revision` = that commit. 5.8 planning artifacts go in a separate `docs(bmad)` commit.
- [ ] `apps/api/src/domain/publish-readiness.ts` -- `ReadinessIssue`, `PublishReadiness`, `checkProjectPublishReadiness` (Design Notes), with a doc comment naming the 9.5 call site and that `ready` is not an NDA clearance.
- [ ] `apps/api/src/domain/publish-readiness.test.ts` -- every matrix row; AC1 as `it.each` over the required fields read from `PROJECT_FIELDS`; one test that `validationProblemBody(result.issues)` parses with `problemDocumentSchema` and its `errors` match `fieldErrorSchema` with the expected paths.
- [ ] `deferred-work.md` -- short 9.5 handoff (Decision 6): inside the Publish transaction, compare `If-Match` with the locked row first, then call the check on the Working Copy read under that lock, then apply the further rules (409 NDA/Commercial onward); on `ready: false` roll back and answer `sendValidationProblem(reply, issues)`.
- [ ] Plan and `docs/contribution-log.md` -- implementation entry and Owner Learning Summary (two validation tiers, delegation vs. duplication, why the check must see the locked Working Copy).

**Acceptance Criteria:**
- Given the mutation "the function checks the four English fields itself instead of calling the schema" (or "ignores the `schema` argument"), when the unit tests run, then a looser- or stricter-fixture test fails. Recorded, reverted.
- Given `pnpm lint`, then `apps/api/src/domain` imports only `@portfolio/contracts` and its own directory.

## Implementation Notes

## Plan Change Log

## Review Triage Log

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

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm typecheck && pnpm test` -- expected: exit 0, new tests pass.
- Full CI-order gate from `CLAUDE.md` once stable -- expected: exit 0. Integration (PostgreSQL 18/17) and Playwright are unaffected by a pure, uncalled module; run them in the final gate only, no extra runs.
