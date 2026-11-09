# Contribution log

This log is the honest account of the BMAD and Claude Code contribution to this project (LR-2). It records what the AI proposed and what the Owner changed or rejected for each significant decision. Commit messages never carry AI attribution (CLAUDE.md); this log replaces that.

## Format

One entry per significant decision, newest story last.

- **Date / story**: when it was decided and which story it belongs to.
- **AI proposed**: what Claude Code or a BMAD agent suggested or implemented.
- **Owner**: `accepted`, `changed` (what changed), `rejected` (why), or `pending review`.
- **Notes**: optional context, such as deviations or follow-ups.

Entries marked _pending review_ were written by the AI during implementation. The Owner sets the outcome when reviewing the story.

## Story 1: Minimal workspace with unit boundaries

### 2026-11-09: Node and pnpm toolchain

- **AI proposed**: Node 26 LTS per the Stack table. Since Corepack is not bundled with Node 25+, install pnpm 12.18.0 explicitly.
- **Owner**: changed. Node 26.13.0 is used for this project only: installed with nvm and selected by `.nvmrc`. The nvm default stays 24.12.0 for other projects, and pnpm 12.18.0 is installed into Node 26's global packages only.

### 2026-11-09: Next.js starter and agent instructions

- **AI proposed**: generate `apps/site` and `apps/cms` with `create-next-app@16.4.5` using the Stack overrides, probed first in a scratch directory.
- **Owner**: accepted. Ran the starter in `apps/` with no prompts and no flag changes:
  `NEXT_TELEMETRY_DISABLED=1 npx create-next-app@16.4.5 <site|cms> --ts --app --empty --no-src-dir --import-alias "@/*" --no-tailwind --no-cache-components --no-react-compiler --no-linter --no-agents-md --no-agent-feedback --use-pnpm --skip-install --disable-git --yes`.
  Explicit AGENTS.md choice: `--no-agents-md`, so the root `CLAUDE.md` stays the only agent instructions.
- **Notes**: unresolved: the linter choice (ESLint or Biome) is deferred to the story that introduces linting (architecture Deferred).

### 2026-11-09: Package build model

- **AI proposed**: three options, recommending (a).
  - (a) Hybrid: `contracts` compiled by `tsc` and `public-ui` source-only, because `public-ui` will need `.module.scss`, which `tsc` cannot emit.
  - (b) Both compiled to `dist/`, deferring Sass handling to epic 6.
  - (c) Both source-only, so the API would need a TS loader or bundler.
- **Owner**: accepted (a). `packages/contracts` compiles with `tsc` to `dist/` (ESM + `.d.ts`, `exports` pointing to `dist`). `packages/public-ui` is source-only (`exports` pointing to `src`), is listed in both Next apps' `transpilePackages`, and its `build` is `tsc --noEmit`.
- **Notes**: the architecture did not specify a package build model, so this was settled in the story.

### 2026-11-09: Workspace assembly (implementation)

- **AI proposed**:
  - Root `package.json` (private, `packageManager: pnpm@12.18.0`, `build` = `pnpm -r build`) and `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `saveExact: true`). The starter's per-app `allowBuilds` (`sharp: false`, `unrs-resolver: false`) moves to the root.
  - Starter output re-pinned to exact versions: `react`/`react-dom` 19.3.0 to 19.3.1, `@types/node` `^20` to 26.6.6, `@types/react` and `@types/react-dom` `^19` to 19.3.0, `typescript` `^5` to 6.0.3.
  - From each app, removed the per-app `pnpm-workspace.yaml`, `README.md` and `packageManager` field. Each app's `tsconfig.json` and placeholder page stay as generated.
  - Review fixes (bmad-build quick review):
    - `!.env.example` added to each app's `.gitignore`, so the env-template policy holds.
    - `apps/site` has no `start` script, because `next start` does not work with a static export.
    - The API falls back to port 3001 when `PORT` is empty.
  - Packages renamed to `@portfolio/*`. Workspace edges follow AD-2 only: site and cms depend on public-ui and contracts, public-ui on contracts, and api on contracts.
  - `apps/site` uses `output: "export"`. Both apps set `transpilePackages: ["@portfolio/public-ui"]`. Placeholder titles are "Portfolio" and "Portfolio CMS".
  - `apps/api`: ESM, Fastify 5.12.8, `tsc` to `dist/`, with explicit `types: ["node"]`. The server enables Fastify's JSON logger and listens on `PORT` (default 3001) on Fastify's default host (localhost). It has no routes.
  - `contracts` and `public-ui` placeholder entry points are an empty module (`export {}`), so no product code is introduced.
- **Owner**: accepted on 2026-11-09 after the bmad-build review and a final diff check.
- **Notes**: unresolved: the review found `packages/public-ui` sets `jsx: react-jsx` but declares no `react` or `@types/react`. This was rejected for this story and must be resolved by the first story that adds a component.

## Story 2: Initial CI workflow with secret scanning

### 2026-11-09: Linter and formatter

- **AI proposed**: three options, recommending (a) ESLint 9 with eslint-config-next, typescript-eslint and eslint-plugin-import, with no formatter gate yet; (b) Biome; (c) option (a) plus Prettier with a `format:check` CI step. Biome was judged weaker: no Next.js rule set, only partial jsx-a11y coverage, riskier import-boundary and cycle checks for R7. ESLint 10 was ruled out because `eslint-plugin-import`, `eslint-plugin-react` and `eslint-plugin-jsx-a11y` support ESLint up to 9 only.
- **Owner**: changed on 2026-11-09 (plan approval): chose (c), adding Prettier (defaults, with `eslint-config-prettier`). The dated Decision was recorded in the epic Notes at the Owner's request.

### 2026-11-09: Advisory CI instead of merge blocking

- **AI proposed**: the repository is private on a plan without required status checks, so CI cannot block a merge. CI stays advisory, the README states the rule "never merge a red PR", and a branch ruleset is added once the plan or visibility allows it.
- **Owner**: accepted on 2026-11-09 (plan approval). Until the ruleset exists, R1–R2's "blocks merge" is _implemented, not verified_.

### 2026-11-09: No pre-commit hook

- **AI proposed**: the draft plan followed R4 and included a local gitleaks pre-commit hook for the "before commit" half.
- **Owner**: changed. No hook: an unmanaged hook is not portable and no hook manager is wanted now. The pre-commit scan is deferred (recorded in `deferred-work.md`), and the README documents an optional manual staged scan. gitleaks is verified locally in a throwaway repository instead of dedicated test PRs.

### 2026-11-09: CI workflow (implementation)

- **AI proposed**:
  - `.github/workflows/ci.yml` with two jobs. `checks` runs each gate as its own step; `secret-scan` downloads gitleaks 8.30.1, verifies the archive against a SHA-256 pinned in the workflow (taken from the release checksums file), and runs `gitleaks git --redact --verbose --log-opts=HEAD`. Actions are pinned by commit SHA (`actions/checkout` v7.0.1, `actions/setup-node` v7.1.0), checkout does not persist credentials, and setup-node's automatic package-manager cache is turned off.
  - Import boundaries implemented as the full AD-2 allow-list (every edge outside the diagram is forbidden), so `cms → site` and `public-ui → site` are also rejected besides the edges R1 names. Package-name imports use `no-restricted-imports`; relative-path imports use `import/no-restricted-paths`.
  - `tooling/check-workflows.mjs` covers the five workflow rules and nothing else.
  - Root devDependencies not named in the plan, added because the tools need them: `typescript` 6.0.3 (peer of typescript-eslint), `vite` 8.3.6 (required peer of Vitest 5), `eslint-import-resolver-typescript` 3.10.1 (the TypeScript resolver; 3.10.1 matches eslint-config-next, so both share one eslint-plugin-import instance).
  - `prettier --write` run once over the repository; it reformatted `README.md` (table alignment, blank line after the title) and this log (emphasis style). `CLAUDE.md`, `_bmad/`, `_bmad-output/`, `.claude/`, `skills-lock.json` and `pnpm-lock.yaml` are excluded.
- **Owner**: accepted on 2026-11-09 after the review and the first GitHub CI run on PR #1.

### 2026-11-09: Review fixes and contracts build order

- **AI proposed**:
  - From the bmad-build quick review: boundary rules also catch `import()` and `require()`; the boundary rules, the TypeScript resolver and the Next.js `rootDir` setting are anchored to the config directory, so linting from a package folder still works; the workflow check compares real paths so it cannot pass without running; ignore lists cover only real build output. Rejected review findings (local composite actions, job-level telemetry overrides) were judged out of proportion.
  - The Owner flagged the contracts build order; the AI added a `build:contracts` root script and a CI step that builds `packages/contracts` before typecheck and tests, because the package exposes compiled `dist/`. Reproduced the failure with a temporary consumer, then verified the fix from a fresh install.
  - After the first GitHub CI run warned that Vite loads `vitest.config.ts` as CommonJS, the Owner approved renaming it to `vitest.config.mts`.
- **Owner**: accepted on 2026-11-09.

### 2026-11-09: Completion rules and Owner Learning Summary

- **Owner decided**: replace the owner-written can-explain-it note with an AI-written Owner Learning Summary after every implementation story, never blocking `done`; make effort tracking optional; define `done` by acceptance criteria, review, applicable gates, no material blocker and Owner authorization; delete merged feature branches automatically after `main` CI passes.
- **AI proposed**: apply the change in `definition-of-done.md` and `CLAUDE.md` with one supersession clause covering every teach-back requirement in the initiative, epic, story and spike tickets, instead of editing about 40 ticket files; the PRD, architecture and UX documents stay unchanged.
- **Owner**: pending review.

### 2026-11-09: Pre-commit secret scan with Lefthook

- **Owner decided**: revisit the deferred pre-commit scan; use Lefthook and the existing gitleaks scanner, installed automatically on local setup, failing closed, with no other checks on commit.
- **AI proposed**: enable Lefthook's own install script in `allowBuilds` instead of a root `prepare` script, because it already skips installation when `CI` is set and never fails `pnpm install`; a small wrapper script that reuses CI's flags (`--redact`, default rules), reads the expected gitleaks version from `ci.yml` and only warns on a mismatch; no `.gitleaks.toml`.
- **Owner**: pending review.

## Story 6.2: Design token pipeline

### 2026-11-09: Plan decisions

- **AI proposed**: in the plan, options for breakpoints, the SCSS proof, font stacks, the duplicate-scan scope and how reconcile treats value mismatches.
- **Owner**: decided on 2026-11-09 (plan approval): breakpoints as a third generated file `_breakpoints.scss`, not custom properties (1a); prove now that Next.js compiles an SCSS Module from package-name imports, on the existing scaffold page (2a); `fontStacks` with system fallbacks, referenced by typography through `var(--font-*)` (3a); generated SCSS excluded from the duplicate scan; reconcile rewrites only the hashes and never hides a value mismatch.

### 2026-11-09: Token pipeline (implementation)

- **AI proposed**:
  - `tooling/tokens.mjs`, one script with `generate`, `check`, `drift` and `reconcile`. It reads `tokens.json` order-preserving through `yaml`'s document API, because `JSON.parse` moves integer-like keys (`spacing.4`) in front of `spacing.0.5`, which would break both the "output follows tokens.json order" rule and reconcile's rewrite of the file.
  - Typography keeps the DESIGN.md family name (`"fontFamily": "Fira Sans"`), so drift compares it by path without a divergence; the generator resolves it to the `fontStacks` entry that starts with that family and emits `var(--font-text)`.
  - Font stack fallbacks (AI choice, not specified by DESIGN.md): display `'Avenir Next Condensed', 'Arial Narrow', sans-serif`; text `system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif`; mono `ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace`.
  - Validation also rejects unknown sections, `light-*` keys, and values containing `;`, `{`, `}`, `<`, `>`, `\`, a newline, `/*` or `*/`. This blocks the obvious ways a value could end its declaration or comment out the rest of `tokens.css`; it is not a full CSS value parser.
  - The duplicate scan covers `.scss` and `.sass` files under `apps/` and `packages/` and also includes the generated `$bp-*` names, so a hand-written `$bp-medium` is caught too.
  - `sass` 1.106.1 pinned as an `apps/site` devDependency (released 2026-10-21; newer 1.107/1.108 releases were days old). Its optional `@parcel/watcher` dependency has a build script; it is denied in `allowBuilds` because prebuilt binaries ship as optional dependencies and only sass's `--watch` uses it.
  - Next.js 16 (Turbopack) resolved `@use "@portfolio/public-ui/breakpoints.scss"` through the package `exports` with no `sassOptions` change.
- **Owner**: accepted on 2026-11-09 (merge approval of PR #4) after the bmad-build review and green PR CI, including the documented limitations. One change before commit: the README now says shared design-system values always come from the tokens, while a genuinely component-specific layout value may be defined locally.

### 2026-11-09: DESIGN.md-only tokens warn (review loop 1)

- **AI proposed**: the first implementation compared values only from `tokens.json` to DESIGN.md, so a token that exists only in DESIGN.md was never named and `tokens:reconcile` silenced it (review finding). Fix: drift also walks DESIGN.md's compared sections and warns for each path missing from `tokens.json`, independently of the hashes; `light-*` keys, typography `note` and the `effects` section are skipped in code; the 5 Launch effect colours are recorded as `divergences` with a reason; only a divergence with a non-empty `reason` suppresses a warning. Held review patches applied in the same pass: `/*` and `*/` rejected in values, `.sass` files scanned for duplicates, README wording.
- **Owner**: decided (Decision 7, 2026-11-09): patch in place, no revert.

## Story 1.8: Browser and accessibility gates

### 2026-11-09: Plan decisions

- **AI proposed**: in the plan, Python's standard-library HTTP server for the static site (alternative: pinned `serve` 14.2.7), `next start` for the CMS, one dedicated CI job, no browser caching, no extra test infrastructure.
- **Owner**: changed on 2026-11-09 (plan approval), adding three clarifications: declared support (browserslist) is not the tested matrix (bundled Chromium, Firefox and WebKit on desktop only); shared test code stays page-agnostic, every run starts its own servers and a busy port fails the run; README and the axe helper say axe is not a complete WCAG 2.2 AA audit. Merge blocking stays advisory, as in story 1.2.

### 2026-11-09: Browser and accessibility gates (implementation)

- **AI proposed**:
  - One root `.browserslistrc`. `tooling/browserslist.test.mjs` proves discovery with Next's own `getSupportedBrowsers`, loaded from each app, instead of a standalone `browserslist` dependency, and fails when Next would silently fall back to its default targets.
  - axe tags `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`; axe-core has no `wcag22a` tag. Only `serious` and `critical` impacts fail.
  - Failure output in the CI log and GitHub annotations only (`github` + `list` reporters); traces, screenshots, videos and HTML reports are off, so nothing can be uploaded.
  - `webServer` uses `port` rather than `url`, so any listener on 3100 or 3101 (HTTP or not) stops the run with the port named. The static server's per-request stderr log is ignored to keep the test log readable; a missing `apps/site/out` fails at config load with "run `pnpm build` first", because the static server would otherwise answer 404 until the start-up timeout.
  - `@types/node` 26.6.6 (the apps' pin) added at the root, not named in the plan: Playwright's type declarations and `tsc -p e2e` need Node types.
- **Owner**: accepted on 2026-11-09 (merge approval of PR #6) after the bmad-build review and green PR CI, including the documented limitations.
