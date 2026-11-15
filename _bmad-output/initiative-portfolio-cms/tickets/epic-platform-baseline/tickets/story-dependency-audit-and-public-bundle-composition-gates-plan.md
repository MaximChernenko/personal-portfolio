---
title: 'Dependency audit and public-bundle composition gates'
type: 'feature'
ticket: '9'
created: '2026-11-14'
status: 'done'
baseline_revision: 'fb580b8a0606e16edbb00df4342935356eda6a92'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Two approved PR gates (AD-2, AD-20; NFR-SEC-4, NFR-PERF-3) do not exist yet. Nothing fails CI when a critical advisory enters the production dependency graph, or when CMS-only, server-only or Node-only code reaches the `apps/site` browser bundle through a path the import lint cannot see.

**Approach:** Two small Node scripts in `tooling/`, using only tools already installed: `pnpm audit` JSON with a written triage rule and a time-boxed allowlist, and Next 16.4.5's own Turbopack analyzer graph (`next analyze -o`, then `next analyze export`) checked against a browser-module policy. Both run in one new CI job. Unit tests cover the rules, and one real-analyzer regression test plants violations.

## Owner Decisions (2026-11-14, planning)

1. **Zod and `@portfolio/contracts` are not in the browser allowlist.** The current browser bundle does not need them. Any future browser-side use is reviewed explicitly and added to the allowlist only when justified.
2. **The bundle check is an allowlist plus a deny list that cannot be overridden.** Every new browser module origin needs explicit approval. The deny list is authoritative: server-only dependencies, `apps/api` and `apps/cms` modules, and Node.js built-ins. Checks use module identity and origin (package name or workspace path), never module counts or numeric module IDs, and do not restrict legitimate changes to Next.js internals.
3. **Real negative-CI verification.** After the normal Story 1.9 PR is green, a temporary branch with a draft PR proves failure detection, as in Story 1.7. That PR never targets `main` (its base is the story branch), is never merged, and is closed and cleaned up (branch deleted) after verification. This approves the strategy only: no failing commit or push happens before Build reaches that step.
4. **Story 1.7 closure authorized.** The Owner authorizes marking Story 1.7 `done` on its confirmed evidence: PR #20 merge commit `b150565b0cb95d2f5e8ad5bd07d79b09a328d57c`, PR run `43530186028`, isolated negative-CI PR #21 run `43532026470`, and post-merge run `43533057060` with all six jobs passing. The closure goes in as a separate `docs(bmad)` commit on the Story 1.9 feature branch, with no standalone docs PR.
5. **Full plan kept, ticket not split** (about 3,200 tokens), because the analyzer and audit evidence is directly relevant to this medium-risk story.
6. **Implementation guidance.**
   - Apply the ticket's dependency-audit blocking rule exactly, with no stricter threshold unless the Owner approves one.
   - Non-blocking findings stay visible and reviewable.
   - Planted-import tests tell build-time rejection by Next.js apart from detection by our bundle check. A check never counts as exercised when the build failed before reaching it.
   - No new services, dependencies or general policy framework.
   - Adding `audit:deps` and `check:bundle` to the CLAUDE.md local verification gate is approved.

## Boundaries & Constraints

**Always:**
- Blocking audit rule: severity `critical` AND in the production graph (`pnpm audit --prod`) AND (a fix exists OR no unexpired allowlist entry). Every other finding (lower severity, dev-only, or allowlisted with no fix) is printed as a non-blocking review finding (`::warning`) and handled by the documented manual review.
- Allowlist entry: `ghsa`, `package`, `reason`, `added`, `expires` (the time box). No maximum length is imposed (Owner Decision 6). An expired entry suppresses nothing. A malformed allowlist fails the gate.
- Non-blocking findings appear in the job log as `::warning` annotations and in the job summary (`$GITHUB_STEP_SUMMARY`), never as artifacts.
- Fail closed: a registry error, unparsable output, a missing analyzer graph, an unexpected `schema_version`, or no browser output for a site route fails the gate with a clear message.
- Every bundle violation names the module, its package or workspace path, and the route.
- The new job follows `check:workflows`: SHA-pinned actions, no cache, no artifacts, `permissions: contents: read`.
- No new dependency. Follow CLAUDE.md conventions.

**Never:**
- No JS size budget (SP-F2, story 6.8), no CMS-bundle gate, no Dependabot, Renovate, OSV, dependency-review action or other new service.
- Do not change, reorder or relax an existing job or step, and never use `--ignore-registry-errors` or `--ignore-unfixable`.
- No API routes, persistence, auth, CMS features or deployment work.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Audit clean | no advisories | exit 0 | — |
| Critical, prod, fixable | `patched_versions` ≠ `<0.0.0` | exit 1, names GHSA, package, path | allowlist ignored |
| Critical, prod, no fix, allowlisted | unexpired entry | exit 0, listed as review finding | — |
| Same, entry expired | `expires` < today | exit 1, says entry expired | — |
| Critical, dev-only / high, prod | — | exit 0, review finding | — |
| Registry failure | non-JSON or error body | exit 1 | message, no stack dump |
| Bundle clean | current site | exit 0 | — |
| Denied module in client output | `apps/cms/**`, `apps/api/**`, `pg*`, `kysely*`, `fastify`/`@fastify/*`, `better-auth`/`@better-auth/*`, `@tiptap/*`, `prosemirror-*`, Node built-in | exit 1, "forbidden" | an allowlist cannot override it |
| Package not in browser allowlist | e.g. `@portfolio/contracts` → `zod` | exit 1, "not allowed in the public bundle" | one-line allowlist change, made deliberately |
| Graph unusable | missing, empty, `schema_version` ≠ 1 | exit 1 | fail closed |

</frozen-after-approval>

## Code Map

- `.github/workflows/ci.yml` -- five jobs (`checks`, `tokens`, `browser-a11y`, `integration` matrix, `secret-scan`). Copy the checkout, setup-node and pnpm steps exactly. The `tokens` job's `if: ${{ !cancelled() }}` shows how to run a second step after a failure.
- `tooling/check-workflows.mjs` (+ test) -- the new job must pass it unchanged.
- `tooling/contracts-browser-bundle.test.mjs` -- Story 1.4's Vite check (contracts is browser-safe). Keep it: it is a different property.
- `apps/site/package.json`, `next.config.ts` -- static export, Turbopack (default in Next 16). The analyzer needs `SITE_EXPORT_FILE=fixtures/site-export.json` and a built `packages/contracts/dist`.
- Analyzer evidence (2026-11-14, `main` at `b150565`): `next analyze -o` takes about 2 s and writes `.next/diagnostics/analyze/` (gitignored). It leaves `out/` alone. `next analyze export` prints JSON Lines: `meta` (`schema_version: 1`), `module`, `route`, `output`, `part`, `group`. `output` records whose `filename` starts with `[client-fs]` are browser chunks, each with a `modules` list (`[project]/…/node_modules/.pnpm/<pkg>@…/node_modules/<pkg>/… [app-client]`). Today the browser gets 168 modules: 154 from `next`, 2 from `@swc/helpers`, and CSS from `apps/site` and `packages/public-ui`. No zod, contracts, pg or kysely. `apps/site` has no `"use client"` yet.
- Audit evidence (same tree): `pnpm audit --prod --json` finds 0 advisories (191 deps). The full graph has 1 moderate, `GHSA-g3hv-75wg-m249` `minimatch` (dev-only, through `eslint-plugin-import`). JSON: `advisories[*].{github_advisory_id,severity,module_name,patched_versions,findings[].paths}`. pnpm exits 1 when it finds anything, so classify the JSON, not the exit code.
- `vitest.config.mts` already collects `tooling/**/*.test.mjs`. `vitest.build.config.mts` collects `apps/*/build-tests/**/*.test.ts` (`pnpm test:build`, Checks job). `eslint.config.mjs` ignores `tooling/fixtures/`.
- `README.md`, `docs/contribution-log.md`, `CLAUDE.md` (full-gate line) -- docs to update.
- Story 1.7 closure: plan `story-real-postgresql-test-harness-and-migration-runner-plan.md` (`built`). Format: the 6.1 closure in commit `66ae5db`.
- Do not change: `_bmad/**`, `.claude/**`, ticket files, existing CI steps.

## Tasks & Acceptance

**Execution:**
- [x] **Commit 1 (`docs(bmad)`), the Story 1.7 closure.** Re-confirm with `gh pr view 20 21` and `gh run view` 43530186028, 43532026470 and 43533057060. Then set that plan to `done` and add a Completion block. PR #20 merged as `b150565b0cb95d2f5e8ad5bd07d79b09a328d57c`. PR run `43530186028` on head `616f8d2` passed all six jobs. Closed, unmerged PR #21, run `43532026470`, failed only both Integration jobs as intended. `main` run `43533057060` passed all six jobs. Branch deleted. Effort not reported. Mark Review Triage row 18 resolved. Add a contribution-log Completion entry. Commit it separately, before the story work.
- [x] `tooling/dependency-audit.mjs` -- run `pnpm audit --prod --json` and `pnpm audit --json`, apply the rule and the allowlist, print blocking and review findings, exit 0 or 1. Export the pure classifier for tests.
- [x] `tooling/dependency-audit-allowlist.json` -- `[]`.
- [x] `tooling/check-public-bundle.mjs` -- run `next analyze -o`, then `next analyze export`, in `apps/site`. Check the client modules against the deny rules and the browser allowlist (`next`, `react`, `react-dom`, `scheduler`, `@swc/helpers`, `clsx`; workspace `apps/site/`, `packages/public-ui/`). Name each violation with its importer chain when `module.dependencies` provides one. Export the pure classifier. Accept an app directory argument so the regression test can point it at a fixture app.
- [x] `tooling/dependency-audit.test.mjs`, `tooling/check-public-bundle.test.mjs` -- one test per matrix row, using synthetic records.
- [x] `apps/site/build-tests/public-bundle.test.ts` + fixture app under `apps/site/build-tests/fixtures/` -- run the real analyzer on a clean fixture (passes) and on planted `"use client"` leaves that reach `@portfolio/contracts`→`zod` and an `apps/cms/` module through an intermediate file, and import `node:fs`. Each failing case asserts which mechanism stopped it. A Next.js/Turbopack build error makes the script report "analysis failed (build rejected)". A policy violation reported by our check is labelled with "forbidden" or "not allowed". The contracts→zod and `apps/cms/` cases must be caught by our check. The `node:fs` case records whichever mechanism actually fires, and Implementation Notes never claim the classifier ran when the build stopped first. Keep the fixture's `.next/` and generated files out of git, and exclude it from ESLint.
- [x] `package.json` -- add `audit:deps` and `check:bundle`.
- [x] `.github/workflows/ci.yml` -- add the job `supply-chain` ("Dependency audit and public bundle"): install, `build:contracts`, `audit:deps`, then `check:bundle` with `if: ${{ !cancelled() }}`.
- [x] `docs/dependency-review.md` -- the review path: when it runs (any PR whose audit prints review findings), how to judge applicability, the possible outcomes (upgrade, override, accept with a revisit date, allowlist only when no fix exists), and a review log. The current minimatch finding is its first entry.
- [x] `README.md`, `CLAUDE.md` -- describe both gates. Add `pnpm audit:deps && pnpm check:bundle` to the full-gate line after `check:workflows`. `audit:deps` needs network access.
- [x] `docs/contribution-log.md`, this plan -- the LR-2 entry, Implementation Notes and the Owner Learning Summary.

**Acceptance Criteria:**
- Given the current tree, when the full CLAUDE.md gate runs, then every step passes, including both new checks.
- Given a scratch branch adding a dependency with a known critical prod advisory (find one with `pnpm audit` locally; do not guess), when `audit:deps` runs, then it fails and names the advisory. Revert afterwards.
- Given the moderate dev-only finding, when `audit:deps` runs, then it exits 0 and lists the finding for review.
- Given the next PR, when `ci.yml` runs, then all seven jobs pass, the existing six plus `supply-chain` (remote check).
- Given a temporary branch and draft PR whose base is the story branch (never `main`), planting a critical advisory and a client import of a non-allowlisted module, when CI runs, then `supply-chain` fails and names both (remote check, Owner Decision 3). Afterwards the PR is closed unmerged, its branch deleted, and the run ID recorded.

## Implementation Notes

- Branch `story/1-9-dependency-audit-and-bundle-gates` created from `main` at `b150565b0cb95d2f5e8ad5bd07d79b09a328d57c`, and the Story 1.7 closure committed by the orchestrator before implementation: `fb580b8a0606e16edbb00df4342935356eda6a92` (`docs(bmad): close story 1.7 as done with merge and ci evidence`). Evidence was confirmed with `gh pr view 20 21` (PR #20 merged as `b150565`, head `616f8d2`; PR #21 closed unmerged, base the story branch) and `gh run view` (43530186028: six jobs successful on `616f8d2`; 43532026470: only both Integration jobs failed, 1 failed and 57 passed each; 43533057060: six jobs successful on `b150565`); the injected commit `626ae7c` is on no branch, the 1.7 branch is gone from the remote, and the `story-1-7-closure-pending` memory is deleted. Do not redo or amend it. `baseline_revision` is that closure commit, so the review diff covers only Story 1.9. The Story 1.9 work stays uncommitted and unstaged until the Owner authorizes the Git phase; the negative-CI step (Owner Decision 3) is not performed in Build and needs separate approval after the normal PR is green.
- **Analyzer evidence beyond the Code Map (Next 16.4.5).** Production builds merge modules: in the fixture, a `"use client"` leaf's `clsx` import, and in the planted case all of `packages/contracts/dist` and `zod`, appear in no `[client-fs]` output's `modules` list, only as `part` records (`source_path`) and in module `dependencies` (`sync`/`async` lists of idents; `traced` is empty). So the browser set is the union of client output modules, client part sources and the breadth-first `sync`+`async` closure of the output modules; the BFS parent of each module gives the shortest importer chain. Client parts also name `[turbopack]/…` runtime files (classified as `next`, whose runtime they are) and, for fonts, `[client-fs]/_next/static/media/*.woff2` assets, which are skipped as sources because their source modules (`… (static in css, tag client)`) are reached through the dependencies. Module records carry `path`; origins come from it, falling back to the ident without its layer annotation. Today `apps/site` gives 4 routes with browser modules from `@swc/helpers`, `apps/site/`, `next` and `packages/public-ui/`.
- **Stale-graph hazard.** `next analyze -o` exits 1 on a build error (the plan's evidence only covered success) and leaves any earlier `.next/diagnostics/analyze/` in place, which `next analyze export` would then stream. The script deletes that directory before every run and treats a non-zero exit of either command as "analysis failed (build rejected)" / "analysis failed (export)" (after review, a spawn error or a signal, such as a timeout kill, is "analysis failed (could not run next: …)" instead), printing the build's own message without Turbopack's `- Execution of …` trace.
- **Planted-import mechanisms (real analyzer, `pnpm test:build`).** Clean fixture: exit 0, origins include `clsx`. Contracts leaf: exit 1 from our check: "packages/contracts/ is not allowed" and "zod is not allowed", chain `…/app/leaf.jsx -> packages/contracts/dist/locale.js -> node_modules/zod/v4/classic/external.js`, no build rejection. CMS: exit 1 from our check: "apps/cms/ is forbidden …", chain `…/app/leaf.jsx -> …/app/bridge.jsx -> apps/cms/app/page.tsx`, no build rejection. `node:fs`: exit 1 from the **build**: Turbopack fails with "the chunking context (unknown) does not support external modules (request: node:fs)" before any graph exists, so our classifier did not run on it; the Node built-in deny rule is covered by the unit tests only (a synthetic `[externals]/node:fs` record). The test asserts each mechanism and fails if it changes. The fixture is JS-only (`.jsx`, `next.config.mjs`), so it is outside `apps/site`'s TypeScript include and Next writes no `next-env.d.ts` or tsconfig into it; planted copies go to `apps/site/build-tests/fixtures/.work/` (inside the repo so `next`, `clsx` and `@portfolio/contracts` resolve from `apps/site`) and are deleted after the run.
- **Local manual checks (reverted).** Planted critical: in a detached scratch worktree, `minimist` 1.2.5 added to `apps/site` dependencies with `pnpm install --lockfile-only`; `pnpm audit` reported GHSA-xvch-5gv4-984h, `critical`, `patched_versions` `>=1.2.6`, and `audit:deps` exited 1 with `BLOCKING GHSA-xvch-5gv4-984h critical minimist@1.2.5 (production) via apps__site>minimist: a fix exists (>=1.2.6)`; the worktree was removed. Planted import: a temporary `apps/site/app/planted-leaf.tsx` (`"use client"`, imports `LOCALES` from `@portfolio/contracts`) rendered from `page.tsx`; `pnpm check:bundle` exited 1 naming `packages/contracts/` and `zod`, route `/`, with the chain; both files restored (`git status` clean for `apps/site/app`). Registry failure: `PNPM_CONFIG_REGISTRY=http://127.0.0.1:9/ PNPM_CONFIG_FETCH_RETRIES=0 node tooling/dependency-audit.mjs` exited 1 with `Dependency audit failed closed: pnpm audit --prod: output is not JSON: Error: ERR_PNPM_AUDIT_BAD_RESPONSE` (pnpm prints a non-JSON error and exits 1, so the JSON check, not the exit code, catches it). The moderate dev-only minimatch finding: `audit:deps` exits 0 and prints it as a `::warning`.
- **Choices the plan left open.** Allowlist entries must have exactly the five fields (unknown keys, empty strings, a malformed GHSA, an invalid date, `expires` before `added` or a duplicate `ghsa`+`package` fail the gate); an entry is still valid on its `expires` day. Only `patched_versions` `<0.0.0` counts as "no fix". The deny list follows the matrix exactly (`better-auth` exact, not ESLint's `better-auth*`; `pg*` is any package name starting with `pg`). Workspace origins are reported as paths (`packages/contracts/`), packages by name; an unrecognised origin prefix (anything but `[project]/`, `[turbopack]/` or `[externals]/`) is "not allowed", so a format change fails closed. The job summary also lists blocking advisories. `check:bundle` sets `SITE_EXPORT_FILE=fixtures/site-export.json` like the site's `build` script. The new CI job is appended last; no existing job or step changed.
- **Not done in Build.** The remote checks (all seven jobs on the PR: the existing six plus `supply-chain`; and the negative-CI draft PR of Owner Decision 3) need the Git phase and separate approval. The minimatch review-log outcome was written as "accepted, pending the Owner's review" (since accepted, below).

**Owner build-review decisions (2026-11-14):**
- (1) Next.js browser polyfills: the current behaviour is approved. A Node built-in that Turbopack turns into a Next.js-owned browser-compatible module stays allowed under `next`; an explicitly visible built-in (`[externals]/…`), server-only packages and `apps/api`/`apps/cms` modules stay forbidden whatever the allowlist says. No AST analysis, custom module resolution or speculative restriction of Next.js internals. README now states the limitation: the gate validates the browser module composition the analyzer can observe, not every original source-level import.
- (2) `GHSA-g3hv-75wg-m249` (`minimatch` 10.2.6, moderate, dev-only) is accepted as an outstanding non-blocking finding, not a fixed vulnerability, with the revisit date 2027-02-14; `docs/dependency-review.md` updated. The blocking thresholds are unchanged.
- (3) Git phase authorized: scoped commits on the story branch (the Story 1.7 closure `fb580b8` stays separate), push, and the normal PR to `main`; verify all seven jobs. No merge. The negative-CI draft PR (Owner Decision 3) needs a separate authorization after the Owner's review of the green PR, and stays outside the story branch and `main`.

**Completion (2026-11-15):**
- **PR #22** (`story/1-9-dependency-audit-and-bundle-gates`, commits `fb580b8` (Story 1.7 closure), `780d796`, `b147f27`, `52d0a8a`, `683a102`): PR run `43644093441` on head `683a102659bbba55ebb1bf793dde695f4d46f5a3`, with all seven jobs successful: Checks, Tokens, Browser and accessibility, Secret scan, Integration (PostgreSQL 18), Integration (PostgreSQL 17) and Dependency audit and public bundle. The Owner reviewed it with no blocking findings on 2026-11-14. Merged with the Owner's explicit approval on 2026-11-14 (21:55:38 UTC) as merge commit `8b0338fe977326d5d90191f0b0a7175b6423b801` (parents `b150565`, `683a102`; `feat: merge dependency audit and public-bundle composition gates (#22)`).
- **Negative CI (Owner Decision 3):** draft PR #23 (`verify/1-9-supply-chain-red`, base the story branch, never `main`) on head `ee8b4ccd074b609e084524a466cdb13676d0dbe5` planted a client import of `@portfolio/contracts` in `apps/site/app/planted-leaf.tsx` and `minimist@1.2.5`. Its run `43644935160` failed only the "Dependency audit and public bundle" job, in both steps: the audit blocked `GHSA-xvch-5gv4-984h critical minimist@1.2.5`, and the bundle check (our classifier, not a build rejection) reported `packages/contracts/` and `zod` as not allowed on route `/`, with the chain through `planted-leaf.tsx`. The other six jobs passed. The PR was closed unmerged at 21:53:42 UTC, its branch deleted, and its commits are on no branch.
- **`main`:** the `push` run on `8b0338f`, `43645368092`, succeeded in all seven jobs.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub. `planted-leaf.tsx` and `minimist@1.2.5` are absent from `main`.
- **Re-checked 2026-11-15** with `gh pr view 22 23` and `gh run view` on the three runs above, before the Story 5.1 work.
- **Owner:** authorized marking Story 1.9 `done` on this evidence (Story 5.1 Owner Decision 2, 2026-11-15), with the closure recorded as its own commit in the Story 5.1 PR under the CLAUDE.md Branches rule.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

## Review Triage Log

Lenses: `quick` (Q, pinned), inspection-only. The orchestrator (O) added two findings from its own review of the real analyzer output for `apps/site` (3,130 records: 1 meta, 985 module, 4 route, 126 output, 1,969 part, 45 group) and from planted built-in imports in the fixture app. Verdicts by the orchestrator.

| # | Source | Finding | Verdict | Route | Evidence / outcome |
|---|---|---|---|---|---|
| 1 | Q | Advisories keyed by GHSA alone; two packages under one GHSA overwrite each other, so a fixable critical can vanish behind an allowlisted no-fix entry | medium | patch | pnpm keys its report by numeric id and an advisory carries one `module_name`, so one GHSA can appear for several packages; the allowlist already matches `ghsa` + `package`. Fixed: key `<ghsa> <package>`; unit test with two packages under one GHSA. |
| 2 | Q | `moduleOrigin` marks an npm package named like a built-in (`events`, `buffer`, `url`, …) as a built-in, so the non-overridable deny rule fires and it can never be allowlisted | medium | patch | Read in code: the `node_modules/` branch set `builtin`, and `DENIED` checks it before the allowlist. Fixed: branch deleted; only `[externals]/…` built-ins are forbidden; unit test for `events`. |
| 3 | Q, O | `checkGraph` skips `[client-fs]` outputs and parts whose route has no route record, ignores an output whose `modules` is not an array, and never cross-checks `meta.route_count`/`selected_routes`: fail-open on unexpected analyzer data | medium | patch | The real graph satisfies all three today (4/4/4 routes, 0 unattributed client records, 0 non-array lists), so nothing is missed now, but the code ignored records it could not attribute, against the plan's fail-closed rule. Fixed: each case throws `BundleCheckError`; five "fails closed on" cases and a matching-counts case. |
| 4 | Q | `next`'s own runtime dependencies (`@swc/helpers`, potentially `styled-jsx`, `@next/env`) are judged as separate packages, so a Next upgrade shipping a new one to the browser fails the gate | false | reject | Owner Decision 2: "Every new browser module origin needs explicit approval"; files under `node_modules/next/` are unrestricted. A new Next dependency in the browser is a new origin and needs the one-line approval by design. |
| 5 | Q | Every failure of `next analyze -o`, including a spawn error or timeout kill, is labelled "analysis failed (build rejected)" | low | patch | Read in code: `runNext` used the caller's label for `result.error` and signals. Fixed: a spawn error or signal reports "analysis failed (could not run next: …)"; a non-zero exit stays "build rejected". |
| 6 | Q | The build test kills the check at 240 s while each of its two `next analyze` calls may run 300 s, leaving an orphaned build writing into `fixtures/.work` | low | patch | Read in code. Fixed: `runNext` timeout 120 s, so two calls fit inside 240 s. |
| 7 | Q | `appendFileSync(GITHUB_STEP_SUMMARY)` sits outside the `try`, so a failed summary write ends with a stack trace | low | reject | The runner provides the file; the process still exits non-zero (fails closed); the fix needs a new catch branch or a reordering of `main`'s output. |
| 8 | O | README listed "Node.js built-ins" as always forbidden, but in the real analyzer `path`, `node:path`, `buffer`, `events`, `crypto`, `os`, `util` and `stream` in a client leaf resolve to Next's compiled browser polyfills (`next/dist/compiled/crypto-browserify`, `path-browserify`, …) and pass as `next`; `net` compiles to no dependency; only `fs` and `child_process` were rejected by the build | low | patch | Matches the plan (Design Notes: `next` is allowlisted including its own polyfills), so no code change; the docs overclaimed. Fixed: README deny-list bullet and the Owner Learning Summary now say the rule fires only on an `[externals]/…` built-in. Whether an app-level import of a Next polyfill (e.g. `crypto-browserify`) should be denied is raised as an Owner question. |
| 9 | O | 132 browser-layer modules in the real graph are not reached by the check | false | reject | They are 12 `css client reference` modules of `apps/site` and `packages/public-ui` and 120 `[client]`-layer (Pages Router) modules of `next`, `react`, `react-dom`, `scheduler` and `@swc/helpers`; none is listed in any `output` record, so none is emitted to a route, and all are from allowed origins. |

## Design Notes

Why the analyzer and not the emitted JS: production chunks use numeric module IDs, so `out/` cannot name a module. Enabling browser source maps would change the deployable. The analyzer runs the same Turbopack compile and configuration, and it is first-party. Because it does not read the shipped `out/` bytes, the regression test keeps it honest, and the `schema_version` check makes a format change on a Next upgrade fail loudly.

Why an allowlist plus a hard deny list: the allowlist fails closed on anything new, such as a future editor or auth package, and today it costs 6 entries. The deny list keeps server and CMS packages from being allowlisted by accident, and gives a sharper message. `next` is allowlisted as a whole, including its own polyfills, because the framework is responsible for its runtime.

## Verification

**Commands:**
- `pnpm test -- tooling/dependency-audit.test.mjs tooling/check-public-bundle.test.mjs` -- expected: all pass
- `pnpm test:build` -- expected: 2 existing + new analyzer tests pass
- full CLAUDE.md gate (with the new steps) -- expected: exit 0

**Manual checks:**
- Local planted-critical and planted-import runs, recorded in Implementation Notes, then reverted.

**Results (final tree after the review patches, run by the orchestrator, 2026-11-14, Docker server 29.6.1):**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e` with `TEST_DATABASE_ADMIN_URL` on the local PostgreSQL 18.6 container -- exit 0: unit 783 passed (18 files, both new suites included), integration 57 passed, build regression 6 passed (2 existing + 4 real-analyzer cases: clean passes; contracts→zod "not allowed" and `apps/cms/` via an intermediate file "forbidden", both by our check; `node:fs` "analysis failed (build rejected)" by Turbopack), `audit:deps` exit 0 with one review finding (`GHSA-g3hv-75wg-m249` minimatch, moderate, dev-only), `check:bundle` passed (4 routes; origins `@swc/helpers`, `apps/site/`, `next`, `packages/public-ui/`), Playwright 98 passed.
- `pnpm test:integration` on the local PostgreSQL 17.12 container -- 57 passed.
- `GITHUB_STEP_SUMMARY=<file> pnpm audit:deps` -- the summary holds a "Review findings (1, non-blocking)" table with the minimatch row.
- Planted critical (orchestrator, scratch worktree at `fb580b8` with the patched audit script, removed afterwards): `minimist@1.2.5` added to `apps/site` (lockfile only); `audit:deps` exited 1 with `BLOCKING GHSA-xvch-5gv4-984h critical minimist@1.2.5 (production) via apps__site>minimist: a fix exists (>=1.2.6)`, and still listed minimatch as a review finding.
- Built-in probes (orchestrator, fixture copies, deleted afterwards): see Review Triage Log row 8.
- The implementer's planted import in `apps/site` itself and the unreachable-registry check ran on the pre-patch tree and were not repeated; the patches do not change those paths' outcome (the classifier, the policy lists and the audit error path are unchanged there).
- Remote CI: not run (Git phase, needs Owner approval).

## Owner Learning Summary

_AI-generated learning material (Definition of Done item 11). The Owner does not rewrite or approve it._

### 1. What was implemented

- `tooling/dependency-audit.mjs` (`pnpm audit:deps`) and `tooling/dependency-audit-allowlist.json`: a gate over `pnpm audit` that blocks only critical production advisories that can be fixed or are not consciously accepted, and turns everything else into visible review findings.
- `tooling/check-public-bundle.mjs` (`pnpm check:bundle`): a gate that asks Next.js which modules end up in the browser for `apps/site` and rejects any whose origin is deny-listed or not explicitly allowed.
- Tests: unit tests on synthetic data for both rules, and `apps/site/build-tests/public-bundle.test.ts`, which runs the real analyzer on a small fixture app with deliberately planted bad imports.
- CI job **Dependency audit and public bundle**; `docs/dependency-review.md` for the human part of the process.

### 2. How it works

**Audit.** `pnpm audit --json` sends the lockfile's package list to the npm registry's advisory endpoint and returns advisories keyed by ID, each with `severity`, `module_name`, `patched_versions` and `findings[].paths` (the dependency chain, e.g. `apps__site>minimist`). The gate runs it twice: with `--prod` (only `dependencies`, i.e. what ships or runs on a server) and without (everything, including lint and test tools). An advisory present in the `--prod` report is "in the production graph". The rule is then one line: block when `critical && production && (fix exists || no unexpired allowlist entry)`. "Fix exists" means `patched_versions` is not `<0.0.0`, npm's way of saying "no patched version". pnpm exits 1 whenever it finds *anything*, so the script ignores the exit code (beyond 0/1) and classifies the JSON instead. Example: adding `minimist@1.2.5` produces GHSA-xvch-5gv4-984h (critical, prototype pollution, fixed in 1.2.6) in the prod graph, so the gate fails and prints the package, version, path and fix.

**Bundle.** `next analyze -o` runs the same Turbopack production compile as `next build` but writes a module graph to `.next/diagnostics/analyze/` instead of a deployable. `next analyze export` streams it as JSON Lines. The useful records are `output` (an emitted file; `[client-fs]/…` means served to the browser, with the modules in it), `part` (which source contributed bytes to which file) and `module` (an ident like `[project]/node_modules/.pnpm/zod@4.6.7/node_modules/zod/… [app-client] (ecmascript)` with its dependencies). The check collects, per route, everything in browser outputs and parts and everything reachable from them, maps each module to an *origin* (the package name after the last `node_modules/`, or a workspace path like `packages/contracts/`), and classifies: deny list first (always "forbidden"), then the allowlist, else "not allowed". A breadth-first search records who reached each module first, which gives the "imported via" chain.

### 3. Why this approach

- **Origins, not files or counts.** A rule like "no more than 170 modules" breaks on every Next upgrade and says nothing about *what* leaked. Origins are stable across upgrades (`next` stays `next`) and name the problem directly.
- **Allowlist plus deny list.** The allowlist fails closed: any new browser dependency (a date library, an editor) needs a one-line, reviewed change. The deny list is a second, independent net that an allowlist edit cannot undo, for things that must never reach a browser (database drivers, the CMS, the API, and a Node built-in that would reach the browser as an unbundled `[externals]/…` module).
- **The analyzer, not `out/`.** Shipped chunks use numeric module IDs, so the deployable cannot tell you which package a byte came from without source maps, and turning those on would change what is deployed. The analyzer is first-party and runs the same compile; the regression test keeps it honest, and the `schema_version` check makes a format change fail loudly.
- **Allowlisting only "no fix" criticals.** If a fix exists, the right answer is to take it, so an allowlist entry never suppresses a fixable advisory. Entries expire so an accepted risk is re-examined.

### 4. Important details and pitfalls

- **Scope hoisting hides modules.** Production Turbopack merges small modules into their importer. In the fixture, `clsx` and all of zod were *not* in any output's module list, only in `part` records and dependency edges. A naive check of output lists would have passed a real leak; the planted-contracts test exists to catch exactly that regression.
- **Stale analysis.** A failed `next analyze -o` leaves the previous graph on disk, and `next analyze export` happily reads it. The script deletes the analysis directory before running, so a build error can never look like a clean graph.
- **Build rejection is not detection.** `import "node:fs"` in a client component makes Turbopack fail the compile. The gate still fails (fail closed), but it says "analysis failed (build rejected)", and the docs do not claim the classifier caught it. The deny rule for Node built-ins fires only on a built-in that reaches the browser as an `[externals]/…` module, and is exercised only by unit tests on synthetic graphs. A review run by the orchestrator on the fixture app found that the real analyzer resolves `path`, `node:path`, `buffer`, `events`, `crypto`, `os`, `util` and `stream` in a client leaf to Next's compiled browser polyfills (e.g. `next/dist/compiled/crypto-browserify`, `path-browserify`), whose origin is `next` and which are allowed with it (Design Notes); `net` compiles to no dependency; only `fs` and `child_process` were rejected by the build. An npm package named like a built-in (`events` from npm) is an ordinary package, "not allowed" unless allowlisted, never "forbidden".
- **Network dependence.** `audit:deps` needs the registry. A registry outage fails the gate rather than passing silently; that is deliberate (`--ignore-registry-errors` is banned).
- **Not covered here.** JS size budgets (story 6.8), the CMS bundle, Dependabot-style update PRs and dev-only advisories as blockers are out of scope.

### 5. Verification

- Unit tests: every matrix row of the plan for both gates (`tooling/dependency-audit.test.mjs`, `tooling/check-public-bundle.test.mjs`).
- Real analyzer: clean fixture passes; contracts → zod and `apps/cms` through an intermediate file are caught by our check; `node:fs` is rejected by the build.
- Local manual checks: planted critical (`minimist` 1.2.5) blocks; planted contracts import in `apps/site` fails `check:bundle`; registry failure fails closed; the dev-only minimatch finding passes as a review finding. All reverted.
- Full local gate passed on the final tree, with integration on PostgreSQL 18 and 17.
- **Unverified:** the remote seven-job run (the existing six plus `supply-chain`) and the negative-CI draft PR (Owner Decision 3) wait for the Git phase.
