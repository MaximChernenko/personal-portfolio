---
title: 'Contracts baseline: problem codes, status enum and URL paths'
type: 'feature'
ticket: '4'
created: '2026-11-11'
status: 'done'
baseline_revision: '1d5fa3bfb782ff6469bed9f07cb509c8dcb710ea'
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

**Problem:** `packages/contracts` is an empty placeholder. Without it, the API, CMS and site would each invent their own error codes, status values and URL construction, and every later epic (5, 6.1, 6.5–6.7, 8, 9, 12) depends on these staying the same everywhere (R9; AD-8, AD-11, AD-24; Consistency Conventions: Error shape, Visibility status, Public URLs).

**Approach:** Add four browser-safe Zod-backed modules to `packages/contracts`: a closed `ProblemCode` registry with its HTTP status and a problem+json schema; the closed visibility and removal status sets with one CMS presentation mapping; `RouteRef`/`MediaRef` schemas with path functions for the AD-8 flat scheme; and a shared `Locale` set. Unit tests cover them, and a CI-run test bundles the package for the browser and fails if it pulls in a Node built-in.

## Boundaries & Constraints

**Decisions (Owner, 2026-11-11):**
- **Plan length:** keep the full plan as one cohesive baseline. Do not split it to meet the 1,600-token guideline.
- **Problem codes (option A):** add only the generic codes the approved architecture requires, one per HTTP-status convention row. 401 and 403 get the sub-codes the Error-shape convention names. The set is `unauthenticated` 401, `session_expired` 401, `forbidden` 403, `step_up_required` 403, `insufficient_security_context` 403, `not_found` 404, `conflict` 409, `precondition_failed` 412, `payload_too_large` 413, `unsupported_media_type` 415, `validation_failed` 422, `precondition_required` 428, `rate_limited` 429, `internal_error` 500, `upstream_unavailable` 502, `lock_timeout` 503. Each registry description cites its architecture source. Business-rule-specific codes are added, expand-only, by the stories that own those rules. No codes for hypothetical scenarios.
- **`upstream_unavailable` (Owner clarification at plan approval):** HTTP 502. It covers any invalid or unavailable upstream response: unreachable, timed out, malformed, or a response that is not a valid problem document. It is not limited to the last case.
- **Presentation mapping (option A):** each status has its approved EXPERIENCE.md `label`, its supported `action` (`retry_now` | `emergency_takedown` | `null`) and `dated: true` where the label carries a date (`verified`: "Removed — verified", with the date formatted by the CMS). Draft explanation strings and other UX copy stay out of contracts.
- **ADR URLs (option A):** unpadded numeric IDs, per AD-8: `/en/adr/7-static-export/`. "ADR-007" is a presentation concern.
- **Browser safety, proportionate:** one bundle check proves contracts and its dependencies contain no Node-only module. No lint-rule duplicate, no fixture tree, no new CI job, and nothing of 1.9's public-bundle composition gate.

**Always:**
- Zod is the schema library, pinned exactly as `zod@4.6.7` (released 2026-10-12; AD-22, Consistency Conventions "TypeScript types"). It is the package's only runtime dependency.
- Every exported set is closed: a TypeScript union derived from a `const` tuple, plus a Zod enum that rejects unknown values at parse time.
- Problem codes are snake_case. Each one has exactly one HTTP status and a one-line description in the registry. The problem+json schema follows RFC 9457 (`type`, `title`, `status`, `detail`, `instance`) plus `code`. It rejects a `status` that differs from the registry's status for that `code`. A 412 must carry `reason` ∈ `saved_elsewhere | published | discarded | unpublished | restored`, and other codes must not carry it.
- Visibility (`live`, `updating`, `not_confirmed`, `update_failed`) and removal (`requested`, `verified`, `failed`) statuses are derived types. Contracts defines no persisted field, column or DB type for them (AD-11).
- Path functions return the AD-8 form with exactly one trailing slash. They accept only a valid `RouteRef` and throw on invalid input, re-validating at runtime.
- Each new module has named exports and is re-exported by name from `src/index.ts`. No `export *`. Imports follow CLAUDE.md (`./` within the folder).

**Never:**
- No Project fields, render model, export schema, rich-text schema or `slugify` (stories 1.6 and 5.x).
- No visibility derivation logic, which belongs to the API (AD-11, epic 9). No CMS UI or locale dictionaries (6.6).
- No Node built-ins and no Node-only dependencies in `packages/contracts`.
- No new CI job. The bundle check runs inside `pnpm test`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Project path | `{kind:'project', locale:'uk', slug:'portfolio-cms'}` | `/uk/work/portfolio-cms/` | none |
| ADR path | `{kind:'adr', locale:'en', number:7, slug:'static-export'}` | `/en/adr/7-static-export/` | none |
| Home / work index / profile | `{kind:'home', locale:'en'}` etc. | `/en/`, `/en/work/`, `/en/profile/` | none |
| Invalid ref | unknown kind, locale `de`, slug `Bad Slug`/`a--b`/`-a`, ADR number 0 or 1.5, slug on `home` | rejected | `safeParse` fails; path function throws |
| Media path | `MediaRef` + a width listed in its variant widths | `/media/<sha256>/<w>.webp` | a width outside its variants or a non-hex sha256 throws |
| Unknown problem code | `{code:'oops', status:400}` | rejected | schema error; `@ts-expect-error` proves it at type level |
| Status mismatch | `{code:'not_found', status:500}` | rejected | schema error |
| 412 without reason | `{code:'precondition_failed', status:412}` | rejected | schema error |
| Status presentation | every visibility and removal value | exactly one presentation each | type-level exhaustiveness plus a test that the keys equal the value set |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/index.ts` -- placeholder `export {}`. Replace it with named re-exports.
- `packages/contracts/package.json` -- `build: tsc` emits `dist/`, which consumers import. Add `zod` under `dependencies`.
- `packages/contracts/tsconfig.json` -- `nodenext` (relative imports need `.js` extensions), `types: []`, `include: ["src"]`, and `build: tsc` currently emits everything in `src`. Colocated `*.test.ts` files already match `vitest.config.mts` (`packages/*/src/**/*.test.ts`) and resolve the root `vitest`.
- `apps/site|cms|api/package.json`, `packages/public-ui/package.json` -- already depend on `@portfolio/contracts` (`workspace:*`). Nothing imports it yet, so do not change them.
- `eslint.config.mjs` -- `boundaryConfig()` already gives contracts zero allowed edges. Leave it unchanged.
- `vitest.config.mts` -- includes `tooling/**/*.test.mjs`. That is where the bundle check goes.
- `vite@8.3.6` (root devDependency) -- the browser-bundle check uses it. No new tool or dependency.
- UX labels: `ux-portfolio-cms/EXPERIENCE.md` lines 160–163 (visibility and removal labels), 366–376 (actions).

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/package.json`, `pnpm-lock.yaml` -- add `zod@4.6.7` exactly via `pnpm --filter @portfolio/contracts add zod@4.6.7`.
- [x] `packages/contracts/src/locale.ts` -- `LOCALES = ['en','uk']`, `Locale`, `localeSchema`.
- [x] `packages/contracts/src/problem.ts` -- `PROBLEM_CODES` registry (code → status and description, the Owner's set above), `ProblemCode`, `problemCodeSchema`, `PRECONDITION_REASONS`, `problemDocumentSchema` with the status/code and reason refinements, and the `problemStatus(code)` helper.
- [x] `packages/contracts/src/visibility.ts` -- `VISIBILITY_STATUSES`, `REMOVAL_STATUSES`, schemas and types, plus `VISIBILITY_PRESENTATION` / `REMOVAL_PRESENTATION` typed `satisfies Record<…, StatusPresentation>` (`label`, `action`, `dated`).
- [x] `packages/contracts/src/routes.ts` -- `SLUG_PATTERN`, `routeRefSchema` (discriminated union on `kind`), `routePath(ref)`, `mediaRefSchema`, `mediaPath(ref, width)`.
- [x] `packages/contracts/src/index.ts` -- named re-exports.
- [x] `packages/contracts/tsconfig.build.json`, `packages/contracts/package.json` -- the build config extends `tsconfig.json` and excludes `src/**/*.test.ts`, and `build` becomes `tsc -p tsconfig.build.json`. `typecheck` stays `tsc --noEmit` and covers the tests. Result: `dist` holds no tests, and the `@ts-expect-error` lines are checked by `pnpm typecheck`.
- [x] `packages/contracts/src/{problem,visibility,routes}.test.ts` -- cover every I/O-matrix row, all six route kinds × both locales, and registry invariants (snake_case, valid HTTP status, non-empty description, unique codes). Type-level rejections use `@ts-expect-error`.
- [x] `tooling/contracts-browser-bundle.test.mjs` -- one small test. It runs `vite.build` in lib mode (`write: false`) on `packages/contracts/src/index.ts`, with an inline plugin that fails on any Node built-in specifier (`builtinModules` or a `node:` prefix), and asserts the build succeeds. A second case feeds the same build an inline virtual entry that imports `node:fs` and asserts it fails, so the check cannot pass vacuously. It has no fixture files.

**Acceptance Criteria:**
- Given the registry, when a code outside it is typed or parsed, then `tsc` and `problemDocumentSchema` both reject it, and every code is snake_case with exactly one documented HTTP status.
- Given every visibility and removal value, when the presentation mappings are read, then each value maps to exactly one presentation, and no contracts export defines it as stored state.
- Given each RouteRef kind in `en` and `uk`, when `routePath` runs, then it returns the AD-8 flat path with one trailing slash, and invalid refs are rejected.
- Given `packages/contracts`, when `pnpm test` bundles it for the browser in CI, then the bundle contains no Node built-in, and the `node:fs` fixture makes the check fail.

## Design Notes

- **Slug format:** `SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/`, length 1–100. This is ASCII because MVP slugs come from the English title (PRD-H3). `slugify` (5.x) must produce this form. 1.6 may tighten the limit.
- **Path segments:** `home` → `/<l>/`, `work_index` → `/<l>/work/`, `project` → `/<l>/work/<slug>/`, `case_study` → `/<l>/case-studies/<slug>/`, `adr` → `/<l>/adr/<n>-<slug>/` (unpadded decimal; positive integer), `profile` → `/<l>/profile/`. Locale-less paths and canonical links belong to 6.6, not here.
- **MediaRef:** `{assetId, sha256 (64 lowercase hex), width, height, variantWidths: positive ints}`. The path format follows AD-16's example. 1.6 and epic 15 may extend it, expand-only.
- **Bundle check vs 1.9:** this test only proves contracts is browser-safe, including its transitive dependencies (which is why it bundles rather than lints). Public-bundle composition (no CMS modules in the site) stays with 1.9.
- **`upstream_unavailable` status:** the architecture names the code but not its status. It is 502 (Bad Gateway), and its registry description uses the Owner's broad semantics recorded above.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm build && pnpm tokens:check && pnpm check:workflows` -- expected: all pass.
- `pnpm test:e2e` -- skipped only if no served page or e2e input changed. Contracts is not yet imported by any page, but `pnpm build` rebuilds the site, so run it once on the final tree.

## Implementation Notes

Status: *done* (DoD item 9). The acceptance criteria are all CI-verifiable and passed locally, in CI on the PR and on `main`; the `bmad-build` Quick review is complete with its four patches applied; the Owner accepted the implementation, approved the merge and authorized completion on 2026-11-11; no material blocker remains. The story names no documented manual check or external gate. Branch protection and deployment safety are not verified (no evidence collected; merge blocking stays advisory). See Completion below.

- **Problem codes:** the closed tuple is `PROBLEM_CODE_VALUES` (the union and `problemCodeSchema` derive from it), and `PROBLEM_CODES` is the code → `{status, description}` registry, typed `as const satisfies Record<ProblemCode, ProblemCodeInfo>` so a missing or extra key fails `tsc`. The tuple is separate from the registry so the "union from a const tuple" rule and the "unique codes" test both have something to hold.
- **Problem document shape:** `title`, `status` (integer) and `code` are required; `type`, `detail`, `instance` and `reason` are optional. It uses `z.looseObject`, so RFC 9457 extension members (e.g. a 412's saved-at and saved-from (AD-5), a 429's retry time) pass through parsing untouched; it does not type or validate them. Stories that own an extension member may add it to the schema, expand-only. One `superRefine` checks status against the registry and enforces "412 requires `reason`, others must not carry it".
- **Additional small exports** beyond the plan's list, all closed sets in the same style: `preconditionReasonSchema`, `STATUS_ACTIONS`/`StatusAction`/`statusActionSchema`, `ROUTE_KINDS`/`routeKindSchema`, `slugSchema`, `SLUG_MAX_LENGTH`.
- **Strictness:** each `RouteRef` variant and `MediaRef` is a `z.strictObject`, so a slug on `home` or an extra key is rejected. ADR `number` uses `z.int().positive()` (a safe integer). `MediaRef.variantWidths` must be non-empty; duplicates are not rejected (AD-16's "no duplicate variants" is the upload pipeline's rule).
- **Errors:** `routePath` and `mediaPath` throw Zod's `ZodError` for an invalid ref; `mediaPath` throws `RangeError` for a width that is not a variant.
- **Bundle check:** Vite lib mode (`write: false`, `configFile: false`) bundles `src/index.ts` with zod included. The second case uses a virtual entry served by a tiny `resolveId`/`load` plugin at a non-existent path under `tooling/`; no fixture file is written.
- `zod@4.6.7` was already in the lockfile as a transitive dependency, so the lockfile change is only the new importer entry.

**Verification on the final tree (2026-11-11):**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm build && pnpm tokens:check && pnpm check:workflows`: all passed on the final, review-patched tree (Vitest: 10 files, 226 tests, including 94 contracts tests and 2 bundle-check tests). `packages/contracts/dist` holds only `index`, `locale`, `problem`, `routes` and `visibility` `.js`/`.d.ts`, no tests.
- `pnpm test:e2e` (same tree, same command chain): 56 passed.

**Completion (2026-11-11):**
- **Owner review:** accepted the implementation and the four resolved review findings, including preserving unspecified problem-document extension members on the recorded terms (contribution log, Story 1.4).
- **PR #14** (`story/1-4-contracts-baseline`, commits `5077490`, `621dd13`): PR run `43084899773` on head `621dd13fce25142bbec2016ccb416f5e2021b583`, with Checks, Tokens, Secret scan and Browser and accessibility all successful. Merged on the Owner's explicit approval as merge commit `c19187f4e400fb899ddc3bcadc8452d5bb5046c3` (`feat(contracts): merge problem codes, visibility statuses and route paths (#14)`). No checks or hooks were bypassed.
- **`main`:** the `push` run on `c19187f`, `43085473461`, succeeded in all four jobs: Secret scan 7 s, Tokens 23 s, Checks 74 s, Browser and accessibility 167 s.
- **Branch:** every commit of `story/1-4-contracts-baseline` is in `main`; the branch was deleted locally and on GitHub.
- **Owner authorization:** the Owner authorized marking Story 1.4 `done` on 2026-11-11.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (Claude). It is not Owner-written or Owner-approved, and it does not block `done`.*

**1. What was implemented.** `packages/contracts` went from an empty placeholder to four modules that every app will import from `@portfolio/contracts`:
- `locale.ts`: the `en`/`uk` locale set.
- `problem.ts`: the closed list of API error codes, each with exactly one HTTP status, and a schema for RFC 9457 problem documents (the JSON body of an API error).
- `visibility.ts`: the publication visibility and removal statuses, and how the CMS presents each one (label, action, whether a date is shown).
- `routes.ts`: typed references to public pages (`RouteRef`) and media (`MediaRef`), and the functions that turn them into public URLs.

A Vitest test under `tooling/` bundles the package for the browser and fails if anything in it, or in zod, imports a Node built-in.

**2. How it works.** Each closed set follows one pattern:

```ts
export const LOCALES = ["en", "uk"] as const;     // runtime values
export type Locale = (typeof LOCALES)[number];      // "en" | "uk", for tsc
export const localeSchema = z.enum(LOCALES);        // rejects "de" at runtime
```

The tuple is the single source. The type catches mistakes in our own code at compile time; the Zod schema catches bad data crossing a boundary (an HTTP body, a DB row, a build export) at runtime, where TypeScript cannot help.

For errors, the API will send something like `{ "title": "Item changed elsewhere", "status": 412, "code": "precondition_failed", "reason": "saved_elsewhere" }`. `problemDocumentSchema` checks more than shape: the `status` must be the one the registry gives that `code`, and `reason` is required on a 412 and forbidden elsewhere. So the CMS can branch on `code` (and `reason`) and trust the status, rather than guessing from HTTP status alone, which can't tell "session expired" from "no session".

`routePath({ kind: "adr", locale: "en", number: 7, slug: "static-export" })` returns `/en/adr/7-static-export/`. It re-parses its argument even though TypeScript already typed it, because callers will pass data that came from JSON (an export, an API response), where the static type is only a promise.

The bundle test calls Vite's `build()` in library mode with an extra plugin that hooks `resolveId`, the step where the bundler resolves each `import` specifier, and throws on `node:*` or any name in Node's `builtinModules`. Because it bundles, it sees zod's internals too, which a lint rule on our own source files would not.

**3. Why this approach.**
- *One package as the source of truth* (AD-24, Consistency Conventions): the API, CMS and site would otherwise each type their own strings like `"session_expired"` or build URLs by hand, and drift is silent until production. Now a typo is a compile error.
- *Zod rather than hand-written guards*: one declaration gives both the TypeScript type (`z.infer`) and the runtime validator, so they can't disagree.
- *Statuses are derived, not stored* (AD-11): contracts names the values and their presentation but has no column or persisted field for them. The API computes them from what the public site actually serves; storing them would create a second truth that can go stale.
- *Generic codes only*: business-rule codes arrive with the stories that own the rules, expand-only. A code once shipped is never renamed or removed, because old CMS tabs and logs depend on it.
- *Trade-off*: the problem-code tuple and the registry list each code twice. `satisfies Record<ProblemCode, …>` makes tsc fail if they diverge, and a test checks the keys match.

**4. Important details.**
- **Expand-only.** Adding a code, status or route kind is safe; renaming or removing one is a breaking change for every consumer and for any stored or in-flight data.
- **Extension members in a problem document pass through untouched.** RFC 9457 allows them (a 412's saved-at and saved-from, a 429's retry time), so parsing keeps them, but it neither types nor validates them: a consumer must check one itself until a story adds it to the schema.
- **Path functions throw.** A caller rendering many links should validate the data once earlier (e.g. when loading an export), not rely on catching per link.
- **`upstream_unavailable` (502)** is the CMS's code for any upstream answer it can't trust: unreachable, timed out, malformed, or not a valid problem document.
- **Slugs are ASCII.** `slugify` (story 5.x) must emit `^[a-z0-9]+(?:-[a-z0-9]+)*$`, 1 to 100 characters, or `routePath` will throw on its output.
- **Not covered here:** visibility derivation (epic 9), locale-less URLs and canonical links (6.6), public-bundle composition (1.9).

**5. Verification.** All CI-verifiable: 94 unit tests cover every I/O-matrix row, all six route kinds in both locales, and the registry invariants; `@ts-expect-error` lines prove the type-level rejections and are checked by `pnpm typecheck`; the bundle test passes for contracts and fails, as intended, for a `node:fs` entry. The full local gate and `pnpm test:e2e` passed on the final tree. The `bmad-build` Quick review ran and its four findings were patched. CI passed on PR #14 and on `main` after the merge (Completion, above). Nothing here needs a manual check or an external gate.

## Plan Change Log

## Review Triage Log

Lens: `quick` (loop iteration 0).

| # | Location | Finding | Verdict | Evidence | Route |
|---|----------|---------|---------|----------|-------|
| 1 | `packages/contracts/src/visibility.ts` | `STATUS_ACTIONS`/`StatusAction` exported without a Zod enum | low | Every other exported tuple has a schema; the frozen "Always" rule requires one. One-line conformance fix; the added `statusActionSchema` is surface the frozen rule already mandates. | patch |
| 2 | `docs/contribution-log.md` | No Story 1.4 section; DoD item 7 unmet | medium | Every prior story (6.2, 1.8, 6.4, 6.10) has "Plan decisions" and "(implementation)" entries; the diff added none despite six Owner decisions. | patch |
| 3 | `packages/contracts/src/problem.ts` (`unauthenticated`) | Cites AD-14 for "401 before resource lookup" | low | Architecture line 323 puts that rule in AD-15; AD-14 has no such rule. Direct correction. | patch |
| 4 | `packages/contracts/src/problem.ts` (`problemDocumentSchema`) | `z.object` strips members the architecture says problems carry | medium | AD-5 (412 body carries saved-at/saved-from) and the HTTP status convention (429 with retry time); parsing would drop them. `z.looseObject` keeps them without naming new wire fields. | patch |

Patches applied by the implementer; the full gate and `pnpm test:e2e` passed on the patched tree. Nothing deferred.
