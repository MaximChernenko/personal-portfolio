---
title: 'Initial CI workflow with secret scanning'
type: 'chore'
ticket: '2'
created: '2026-11-09'
status: 'built'
baseline_revision: '24e96ec14dcb89aac822f1c47bb138c63db1d492'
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

**Problem:** The workspace from story 1.1 has no lint, tests, CI or secret scanning, so AD-2 boundary violations, broken builds and committed secrets would go unnoticed (R4, R6, R7).

**Approach:** One GitHub Actions PR workflow runs a workflow-hardening check, lint with import boundaries, typecheck, Vitest and build; a second job runs gitleaks over every commit reachable from the checked-out commit (a superset of the PR's commit range). No local pre-commit hook in this story.

## Boundaries & Constraints

**Always:**
- Exact pins (AD-22); one root `pnpm-lock.yaml`. Every `uses:` pinned to a full commit SHA with a `# vX.Y.Z` comment; `NEXT_TELEMETRY_DISABLED=1` at workflow level; triggers `pull_request` and `push` to `main` only; `permissions: contents: read`.
- Forbidden edges per story R1: site/public-ui → cms, api, editor (`@tiptap/*`), auth client (`better-auth*`); cms → api; api → any unit but contracts; contracts → any unit; any import cycle. Enforced for both package-name and relative-path imports; the lint message names the import.
- Each CI step fails on its own (lint, typecheck, test, build named separately).
- gitleaks output redacted (`--redact`); no secrets in logs, artifacts or caches; no caching at all in this workflow.

**Decisions (Owner, 2026-11-09):**
- Linter: ESLint 9 + eslint-config-next + typescript-eslint + eslint-plugin-import, plus Prettier (defaults, `eslint-config-prettier` to drop conflicting rules) with a `format:check` CI step. Biome rejected: no Next.js rule set, partial jsx-a11y, boundaries and cycles riskier for R7.
- Merge blocking: advisory CI for now. The repo is private on a plan without required checks; the Owner does not merge a red PR (stated in the README). Branch ruleset added when plan or visibility allows; until then R1–R2's "blocks merge" is *implemented, not verified*.
- Plan kept whole despite exceeding 1600 tokens (one CI deliverable).
- (Approval adjustments) No pre-commit hook: an unmanaged hook is not portable and no hook manager is wanted now. R4's "before commit" half is deferred and recorded in `deferred-work.md`; README documents an optional manual staged scan.
- (Approval adjustments) No dedicated test PRs. gitleaks is verified locally against a synthetic secret in a throwaway repo outside the working tree, never committed. The real workflow runs on the next normal PR; until then remote CI is recorded as *not yet run*.
- (Approval adjustments) Workflow-hardening check stays a small script with the five story rules only; no generic security framework.

**Never:**
- Accessibility, browser, bundle or dependency-audit gates (stories 1.8, 1.9); Playwright, PostgreSQL, deploy or `site-sync` jobs.
- Third-party GitHub actions beyond `actions/checkout` and `actions/setup-node`; hook managers (husky, lefthook, pre-commit); `pull_request_target`; `actions/cache` or `actions/upload-artifact`.
- Commits, editing ticket files (the epic Decision note is an Owner step).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Clean PR | current tree | every step green | No error expected |
| Boundary violation | `apps/site` imports `../../cms/app/page` or `@portfolio/api` | lint fails naming file and import | fix the import |
| Cycle | two modules import each other | lint fails (`import/no-cycle`) | break the cycle |
| Unpinned action | `uses: actions/checkout@v6` | workflow check fails: `<file>: <rule>` | pin SHA |
| `pull_request_target` / cache / upload-artifact / missing telemetry env | any workflow file | workflow check fails naming file and rule | remove or fix |
| Planted fake credential | a commit (not only the last) adds e.g. a fake AWS key | secret-scan exits non-zero with redacted finding | remove and rewrite the branch |
| Tracked env file | `apps/x/.env` tracked | CI step fails listing it | untrack it |

</frozen-after-approval>

## Code Map

- `package.json` (root) -- has only `build`; add `lint`, `typecheck` (`pnpm -r typecheck`), `test` (`vitest run`), `check:workflows`; devDeps live at root.
- `apps/{site,cms}` -- Next 16.4.5 starter, `tsconfig.json` includes `next-env.d.ts` and `.next/types` (both gitignored) -- typecheck must generate them first (`next typegen`) or exclude them; verify.
- `apps/api`, `packages/contracts`, `packages/public-ui` -- `tsc` builds; add `typecheck` = `tsc --noEmit`.
- `.gitignore` -- already ignores `.env*` with `!.env.example`; keep.
- `README.md`, `docs/contribution-log.md` -- extend (commands, optional local gitleaks scan, advisory CI; LR-2 entries).
- Verified versions (npm, 2026-11-09): eslint 9.39.5 (10.x rejected: `eslint-plugin-import`, `-react`, `-jsx-a11y` peers stop at ^9), eslint-config-next 16.4.5 (bundles jsx-a11y, react-hooks, `@next/next`, import), typescript-eslint 8.72.1 (TS peer `<6.1`, fits 6.0.3), eslint-plugin-import 2.32.0, prettier 3.9.10, eslint-config-prettier 10.1.8, vitest 5.1.0, yaml 2.9.1. gitleaks v8.30.1 (2026-03-21). Repo `MaximChernenko/personal-portfolio` is private; GitHub CLI and gitleaks not installed locally.
- Do not change: `_bmad/**`, `.claude/**`, ticket files, `CLAUDE.md`.

## Tasks & Acceptance

**Execution:**
- [x] Orchestrator -- `brew install gitleaks` (Owner-authorized) so the local scan can be verified.
- [x] `eslint.config.mjs` -- flat config: typescript-eslint recommended everywhere; `eslint-config-next/core-web-vitals` scoped to `apps/site`, `apps/cms`, `packages/public-ui`; `import/no-restricted-paths` zones + `no-restricted-imports` patterns per the Always list; `import/no-cycle` with the TS resolver; ignore build output and `tooling/fixtures`.
- [x] `.prettierrc.json` (`{}`), `.prettierignore` -- ignore `_bmad/`, `_bmad-output/`, `.claude/`, `pnpm-lock.yaml`, build output; run `prettier --write` once over the rest; root `format` / `format:check` scripts.
- [x] `vitest.config.ts` -- root config collecting `tooling/**/*.test.mjs` and `{apps,packages}/*/src/**/*.test.{ts,tsx}`.
- [x] `tooling/check-workflows.mjs` -- parses `.github/workflows/*.yml` with `yaml`; rules: SHA pin, no `pull_request_target`, no `actions/upload-artifact`, no `actions/cache` (setup-node `cache` only `npm`/`pnpm`), workflow-level `NEXT_TELEMETRY_DISABLED` = `1`; prints `<file>: <rule>`, exits 1.
- [x] `tooling/*.test.mjs`, `tooling/fixtures/**` -- tests for each workflow rule (inline YAML) and each forbidden edge + one cycle (ESLint Node API, `ignore: false`), each asserting the violating import is named.
- [x] `.github/workflows/ci.yml` -- job `checks`: checkout, setup-node from `.nvmrc`, `npm i -g pnpm@12.18.0`, frozen install, tracked-env-file check, workflow check, format check, lint, typecheck, test, build. Job `secret-scan`: checkout `fetch-depth: 0`, download gitleaks v8.30.1 linux_x64, verify SHA-256 against the release checksums, `gitleaks git --redact --log-opts=HEAD`.
- [x] unit `package.json` files -- add `typecheck`.
- [x] `README.md`, `docs/contribution-log.md` -- commands, optional manual staged scan (`gitleaks git --pre-commit --staged --redact`), advisory-CI rule ("never merge a red PR"); LR-2 entry for the lint, merge-blocking and no-hook decisions.
- [x] `_bmad-output/initiative-portfolio-cms/deferred-work.md` -- one entry for the deferred pre-commit secret scan (R4).

**Acceptance Criteria:**
- Given the current tree, when `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:workflows` runs, then all exit 0.
- Given a scratch branch with a type error, a lint error, a failing test or a broken build, when each command runs, then only that step exits non-zero (documented manual check, recorded in Implementation Notes).
- Given a throwaway git repo outside the working tree whose second-to-last commit adds a synthetic credential, when the CI's gitleaks command runs there, then it exits non-zero with the value redacted; on this repo it exits 0 (local check, recorded).
- Given the next normal PR, when GitHub runs `ci.yml`, then both jobs pass (remote check, recorded as *not yet run* until it happens).

## Implementation Notes

Implemented 2026-11-09 (status: *implemented, not verified*; remote CI not yet run).

**Deviations and additions (none touch the frozen intent):**
- Root devDeps beyond the Code Map list, required by the tools: `typescript` 6.0.3 (typescript-eslint peer), `vite` 8.3.6 (non-optional peer of Vitest 5; 8.3.7 was published the same day and was skipped), `eslint-import-resolver-typescript` 3.10.1 (the "TS resolver"; 3.10.1 matches eslint-config-next's dependency so pnpm resolves one `eslint-plugin-import` instance; 4.4.5 produced a second instance and a flat-config plugin clash).
- Boundaries are the full AD-2 allow-list: any unit edge outside the diagram is an error, so `cms -> site` and `public-ui -> site` are also forbidden (R1: "any edge outside them"). `@better-auth/*` is forbidden with `better-auth*` for site and public-ui.
- Actions: `actions/checkout` v7.0.1 (`3d3c42e5...`), `actions/setup-node` v7.1.0 (`949feb24...`), SHAs resolved from the tags via the GitHub API. `persist-credentials: false`; `package-manager-cache: false` makes "no caching" explicit.
- gitleaks archive SHA-256 is pinned in the workflow (`551f6fc8...`), taken from `gitleaks_8.30.1_checksums.txt` and matching GitHub's asset digest; the job verifies it with `sha256sum --check --strict`. `--verbose` added so the CI log shows each (redacted) finding's rule, file, line and commit; without it gitleaks prints only "leaks found: N".
- Typecheck for the Next apps is `next typegen && tsc --noEmit` (verified: typegen creates `next-env.d.ts` and `.next/types`, after which `tsc` passes from a clean tree).
- `import/no-cycle` crashes (eslint-plugin-import 2.32.0 SCC lookup) on files that are not on disk, so the boundary tests lint virtual files with `no-cycle` off; the cycle test lints the real fixtures in `tooling/fixtures/cycle/`. `no-cycle`'s message does not quote the import; the test asserts the reported line is the `./b` import, which ESLint prints as `file:line:col`.
- `.prettierignore` also excludes `CLAUDE.md` (do-not-change) and `skills-lock.json` (tool-owned). `prettier --write` changed only `README.md` and `docs/contribution-log.md` among pre-existing files.

**Verification (local, 2026-11-09, macOS, Node 26.13.0, pnpm 12.18.0):**
- gitleaks 8.30.1 was already installed at `/opt/homebrew/bin/gitleaks`, so no `brew install` was needed.
- `pnpm install --frozen-lockfile`: success, lockfile unchanged.
- From a clean tree (no `.next`, `dist`, `next-env.d.ts`): `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:workflows` all exit 0; 65 Vitest tests pass (workflow rules, 33 forbidden edges, 11 allowed edges, one cycle).
- `grep -nE 'uses: [^.].*@' .github/workflows/*.yml | grep -vE '@[0-9a-f]{40}'`: no output.
- `gitleaks git --redact --log-opts=HEAD .` on this repo: 28 commits, no leaks, exit 0.
- Tracked-env-file step logic checked against a sample list (`apps/x/.env`, `.env.local` flagged; `.env.example` files pass); on this repo no file is flagged.

**Documented manual check: one failure per step (Claude Code, 2026-11-09).** Each failure was added as a temporary untracked file, all six commands were run, and the file was removed (no branch, nothing committed):

| Injected failure | format:check | lint | typecheck | test | build | check:workflows |
| --- | --- | --- | --- | --- | --- | --- |
| Type error (`apps/api/src`, TS2322) | 0 | 0 | **1** | 0 | **1** | 0 |
| Lint error (`any`, `@typescript-eslint/no-explicit-any`) | 0 | **1** | 0 | 0 | 0 | 0 |
| Failing Vitest test (`tooling/`) | 0 | 0 | 0 | **1** | 0 | 0 |
| Broken build (`dynamic = "force-dynamic"` page under `output: "export"`) | 0 | 0 | 0 | 0 | **1** | 0 |

Observed: lint, test and build failures fail only their own step. A type error also fails `build`, because every unit's build compiles with TypeScript (`tsc` or `next build`); the typecheck step still fails on its own and first, so CI names it.

**Local check: gitleaks on a planted secret (Claude Code, 2026-11-09).** Throwaway repo in the session scratchpad (outside the working tree, never pushed): commit 1 base, commit 2 adds a randomly generated synthetic AWS access key ID, commit 3 deletes it. `gitleaks git --redact --verbose --no-banner --log-opts=HEAD .` exit 1, one `aws-access-token` finding in `config.ini` line 1, secret shown as `REDACTED`; the raw value appears 0 times in the output. On this repo the same command exits 0.

**Review fixes (2026-11-09):**
- Dynamic `import()` and `require()` of a forbidden package are now lint errors (`no-restricted-syntax` selectors that mirror the `no-restricted-imports` groups and name the package). Forbidden relative paths in `import()`/`require()` were already caught by `import/no-restricted-paths`; tests now cover both (79 tests in total, up from 65).
- `import/no-restricted-paths` `basePath` and the TS resolver `project` globs are anchored to the config directory (`import.meta.dirname`). Checked: linting from `apps/site` as cwd still reports a relative import into `apps/cms`.
- `tooling/check-workflows.mjs` compares realpaths in its main-module guard, so it also runs (and exits 1 on a violation) when invoked through a symlink. Checked through a symlinked path.
- ESLint and Prettier ignores are scoped to real build output (`apps/*/.next/`, `apps/*/out/`, `**/dist/`, `apps/*/next-env.d.ts`); `**/build/` dropped.
- Orchestrator: `settings.next.rootDir` anchored to the config directory too (same root cause as finding 2); linting from `apps/site` no longer warns about a missing pages directory.
- Post-patch verification (orchestrator, clean tree: `.next`, `out`, `dist`, `next-env.d.ts` removed): frozen install OK; `format:check`, `lint`, `typecheck`, `test` (79 passed), `build` (`apps/site/out/index.html` present), `check:workflows` all exit 0; pin grep empty; `gitleaks git --redact --log-opts=HEAD .` no leaks.
- Known limitation: `import/no-cycle` (eslint-plugin-import 2.32.0) crashes when linting unsaved stdin text, which some editor integrations do; `pnpm lint` on files is unaffected.

**Not yet run / open:**
- Remote: first GitHub run of `ci.yml` on a normal PR: *not yet run*.
- Merge blocking (R1, R2): advisory only until a branch ruleset exists: *implemented, not verified*.
- R4 pre-commit half: deferred (`_bmad-output/initiative-portfolio-cms/deferred-work.md`).
- Owner: dated ESLint/Biome Decision in the epic Notes.
- `gitleaks dir` over the local working tree reports `generic-api-key` hits in `apps/*/.next/` (Next preview keys in gitignored build output). Not tracked, not scanned by CI; a reason never to cache or upload `.next`.
- `packages/contracts` exports types from `dist/`, and CI runs lint and typecheck before build. The first unit to import `@portfolio/contracts` will need contracts built before typecheck (or a source `types` path).

**After `built` (2026-11-09, Owner request):**
- Contracts build order: root `build:contracts` (`pnpm --filter @portfolio/contracts build`) and a CI step "Build contracts" right after install, before every step that may resolve `@portfolio/contracts`. Reproduced first with a temporary consumer (`apps/api/src/probe.ts` importing a probe export, plus a Vitest test) and no `dist/`: lint 0, typecheck 1, test 1. After a fresh install (`node_modules` and all build output removed) in CI step order (install, `build:contracts`, workflows, format, lint, typecheck, test, build): all exit 0, 80 tests. Probe files removed and contracts source restored; the real tree passes all checks again (79 tests).
- Work moved to feature branch `story/1-2-initial-ci-workflow`, created from `main` at `24e96ec14dcb89aac822f1c47bb138c63db1d492` with the uncommitted changes carried over; story 1.1's commits are unchanged. `origin/main` is at `959f96cec90388fe253f8758073ec4dfc9c67e10`, so story 1.1's two commits are not on GitHub yet.
- ESLint + Prettier Decision recorded in the epic Notes at the Owner's request; can-explain-it note drafted in Design Notes for the Owner to rewrite.

**Remote CI (2026-11-09):** commits `6d1ee4b`, `481358e`, `fcc68a2` on `story/1-2-initial-ci-workflow`; `main` fast-forwarded on GitHub `959f96c..24e96ec` (story 1.1). PR https://github.com/MaximChernenko/personal-portfolio/pull/1, run `42659272983` (`pull_request`): `Checks` success in 46 s, every step green in order (install, build contracts, env-file check, workflow check, format, lint, typecheck, test 79/79, build), Node v26.13.0; `Secret scan` success in 9 s, gitleaks archive checksum OK, 31 commits scanned, no leaks. Non-blocking warning: Vite reports `vitest.config.ts` as ESM syntax loaded as CommonJS (root `package.json` has no `"type": "module"`); a `.mts` rename would silence it. Merge blocking remains *not verified* (advisory CI).

**Final corrections (2026-11-09, Owner-approved):** `vitest.config.ts` renamed to `vitest.config.mts` (no other references); locally the Vite warning is gone and test (79/79), lint, format and typecheck exit 0. Contribution-log entries for the CI implementation and the review fixes accepted by the Owner. The can-explain-it note stays a Claude-written draft pending the Owner's own wording; the effort row stays pending until the Owner reports hours.

## Plan Change Log

## Review Triage Log

Pass 1 (2026-11-09, lens `quick`): high 0, medium 2, low 5, false 1, maybe-false 0. No intent_gap or bad_plan; 4 patches sent to the implementer; 0 deferred.

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | Dynamic `import()` / `require()` of editor, auth client or forbidden unit packages passes lint | medium | patch | Core `no-restricted-imports` visits only static import/export declarations; existing tests only cover static imports. Patch: per-unit check on `ImportExpression` and `require`, plus tests. |
| 2 | `no-restricted-paths` zones and TS resolver `project` are cwd-relative | low | patch | `basePath` defaults to `process.cwd()`; linting from a package dir or an editor with a package cwd misresolves zones. Direct correction: anchor to `import.meta.dirname`. |
| 3 | `check-workflows.mjs` main guard can fail open under a symlinked path | low | patch | `import.meta.url` is the realpath, `argv[1]` is not; a gate that silently exits 0 is worth the one-line fix (compare realpaths). |
| 4a | Local composite actions are not scanned | low | rejected | No local actions exist; scanning `action.yml` adds traversal, beyond a direct correction; the Owner asked for a check specific to the actual workflow. |
| 4b | Job/step `env` can override `NEXT_TELEMETRY_DISABLED` | low | rejected | Real but unlikely; the fix adds traversal of job and step env, beyond a direct correction. |
| 5 | Cycle lint message does not quote the import | false | rejected | ESLint reports `file:line:col` of the import statement (the test asserts the line is `from "./b"`), so the violating import is identified; the rule's message text is not configurable. |
| 6 | AC2 "only that step" fails for type errors; method used temp files, not a scratch branch | low | rejected | Expected behaviour (every build compiles TypeScript; typecheck fails first and separately); the fix is editing this plan's AC, which the triage rules reject. Surfaced to the Owner. |
| 7 | DoD can-explain-it note missing (story touches AD-22) | medium | rejected | Real DoD gap, but the fix is a plan edit in the Owner's own words; surfaced to the Owner as an open DoD item. |
| 8 | `**/out/`, `**/build/` ignores skip any such directory (e.g. a future CMS `build` route) | low | patch | `globalIgnores` and `.prettierignore` match the name anywhere; scope to real build output. |

## Design Notes

Why `--log-opts=HEAD`: gitleaks scans only the ancestry of the checked-out commit, so a planted-secret test branch never breaks other PRs, yet every commit in the PR is scanned (not just the final tree).

Why download gitleaks instead of `gitleaks-action`: no third-party action and no licence question; the checksum check keeps the binary pinned.

Can-explain-it (DRAFT by Claude for the Owner to rewrite in their own words; DoD "Significant or unfamiliar work", AD-22):
- **How it works.** Every PR runs two GitHub Actions jobs. `checks` installs exactly the locked dependencies, builds `packages/contracts` (its `dist/` is what other units import), then runs the workflow-hardening script, Prettier, ESLint, `tsc`, Vitest and the build, each as its own step so the failing gate is named. ESLint knows the AD-2 diagram as an allow-list: any import from one unit into another that the diagram does not draw, by package name, relative path, `import()` or `require()`, is an error naming the import. `secret-scan` downloads a checksum-verified gitleaks and scans every commit reachable from the PR's merge commit, printing findings with the secret redacted.
- **Why this way.** ESLint over Biome because Next's own rule set (with jsx-a11y) and mature boundary and cycle rules matter more than speed here. Actions pinned to commit SHAs because a tag can be moved to malicious code; a SHA cannot. No `pull_request_target`, caches or artifacts, because those are the usual ways secrets or untrusted code leak in CI (AD-20, AD-22). gitleaks is downloaded rather than used through its action to avoid another third-party action and its licence terms.
- **Failure scenarios.** (1) A secret committed and then deleted in a later commit is still caught, because history is scanned, not just the final tree; the fix is rotating the secret and rewriting the branch, since deletion alone leaves it in history. (2) CI is advisory: on this private repo GitHub cannot block a red PR, so the protection is only as good as the "never merge red" rule until a ruleset exists. (3) Lint catches imports, not runtime HTTP calls or bundling; the public-bundle check (story 1.9) covers what lint cannot. (4) A new workflow that adds an unpinned action, a cache or an artifact upload fails `check:workflows`, but a local composite action is not scanned.

## Verification

**Commands:**
- `pnpm install --frozen-lockfile` -- expected: success, lockfile unchanged after the root devDeps are committed
- `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:workflows` -- expected: exit 0
- `gitleaks git --redact --log-opts=HEAD .` -- expected: no leaks in current history
- `grep -nE 'uses: [^.].*@' .github/workflows/*.yml | grep -vE '@[0-9a-f]{40}'` -- expected: no output

**Manual checks (if no CLI):**
- Remote: first real GitHub run of `ci.yml` on PR #1, 2026-11-09: both jobs passed (see Implementation Notes, "Remote CI").
- Owner: add the dated ESLint/Biome Decision to the epic Notes (ticket files are not edited by the build).
