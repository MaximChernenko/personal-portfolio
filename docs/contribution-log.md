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
- **Owner**: accepted on 2026-12-31.

### 2026-11-09: Pre-commit secret scan with Lefthook

- **Owner decided**: revisit the deferred pre-commit scan; use Lefthook and the existing gitleaks scanner, installed automatically on local setup, failing closed, with no other checks on commit.
- **AI proposed**: enable Lefthook's own install script in `allowBuilds` instead of a root `prepare` script, because it already skips installation when `CI` is set and never fails `pnpm install`; a small wrapper script that reuses CI's flags (`--redact`, default rules), reads the expected gitleaks version from `ci.yml` and only warns on a mismatch; no `.gitleaks.toml`.
- **Owner**: accepted on 2026-12-31.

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

## Story 6.4: Persistent header, navigation and static Homepage

### 2026-11-10: Plan decisions

- **AI proposed**: in the plan, open questions on the Work link (no Work index exists yet), the header Contact control, the hero band, the Homepage content and the plan length.
- **Owner**: decided on 2026-11-10 (plan approval). (1) Only links with real destinations are rendered: no `/work/` stub; Contact is the header's only navigation item in 6.4; the Work index is a follow-up story after 6.1 (`deferred-work.md`), and R1's Work navigation stays open until it lands. (2) Header Contact is an anchor to `#contact` in the footer, working without JavaScript; the Contact disclosure is later work. (3) The slim V2 title band under the hero name carries the professional title, without Launch effects. (4) Real content only: name, monogram, professional title, email, GitHub, LinkedIn and the lede, nothing else. (5) The plan stays one implementation unit. (6) The visual review judges the shipped build; reference-font screenshots are supplementary only.

### 2026-11-10: Header, Homepage and motion gates (implementation)

- **AI proposed**:
  - Six public-ui Server Components (`SkipLink`, `SiteHeader`, `TickScale`, `TitleBand`, `SiteFooter`, `HomePage`), SCSS Modules on the token custom properties, and `base.css` as an exported shared floor. Shared mixins: `_geometry.scss` (chamfer plate/band/frame drawn on pseudo-elements, tick scale), `_layout.scss` (content-column inset for full-bleed parts) and `_type.scss` (`label-mono`, `data-link`). The inner cut of a chamfered frame is `size − width × (2 − √2)`, so the diagonal edge is as thick as the straight ones (DESIGN.md's "chamfer − border width" would draw it thinner; the drawing method is non-binding).
  - Header page cells (for the Work story) are implemented but not rendered in 6.4: on narrow screens the nav spans both header rows on a CSS subgrid, so actions stay beside the identity and cells fill row 2. Checked once visually with a temporary cell, then reverted; not covered by an automated test until a cell exists.
  - Contact plate rows put the key above the value, and beside it only when the plate is at least 30rem wide (container query): the 392px desktop column could not hold a key cell beside the email address without breaking it mid-word.
  - Full-bleed header, rules, band and footer keep their content in the `page-max` column (`max(gutter, (100% − page-max) / 2 + gutter)`), so at 1440px the identity, hero name and band text line up.
  - `tooling/motion-lint.mjs` reuses the comment stripper and file walker of `tokens.mjs` (now exported as `stripComments` and `styleFiles`). It reports every motion declaration, `none` resets included; plain CSS strips only block comments, so `url(//host)` does not hide a declaration.
  - `e2e/site/pages.ts` holds the `PAGES` list and the Owner's expected content, shared by `pages.spec.ts`, `header.spec.ts` and `motion.spec.ts` (a spec file must not import another spec file).
  - `playwright.config.ts`, not named in the plan: the site server now starts Python's `ThreadingHTTPServer` with a listen backlog of 128. `python3 -m http.server` listens with a backlog of 5; with parallel workers macOS reset the overflow, so pages occasionally loaded without their stylesheet and the new focus-ring checks failed. Reproduced with 10 parallel navigations before the fix.
  - Keyboard tests press `Alt+Tab` in WebKit on macOS only (WebKit follows Safari's default of skipping links on Tab there); CI on Linux presses Tab.
  - After the shipped-build screenshots: the Contact plate's email wraps before "@" (`<wbr>`) instead of mid-domain at 320px. A local `$fallback-fit: 0.86` on the hero sizes (Avenir Next Condensed and Arial Narrow measured 12–14% wider than Fira, breaking the name mid-word) was tried and reverted at review, because it departs from the token-only type rule; the Owner then rejected it (see the next section). The "Missing contact value" case gained unit tests (`apps/site/app/site-identity.test.ts`).
- **Owner**: suggested during implementation, when rejecting a permission prompt, a class-name package instead of hand-joined class strings ("maybe, we should use cn package or similar"); the AI added `clsx` 2.1.1 (exact pin, released 2024-04-23) as a public-ui runtime dependency, confirmed by the frontend conventions below. Everything else pending review.

### 2026-11-10: Hero typography under fallback fonts (Option C)

- **Owner**: rejected both review options (pure tokens with mid-word breaks; a flat 0.86 hero scale) and asked for fallback-aware typography: never split "MAKSYM" or "CHERNENKO", two intentional lines on narrow screens, the V2 composition and tokens kept, verified on the real shipped stacks including Linux and Android, without 6.10's scope.
- **AI proposed**: a width-matched fallback family. The code-only display stack (`tokens.json` `fontStacks`) gains `'Fira Sans Extra Condensed Fallback'` after Fira; `base.css` builds it from six `local()` system fonts (Avenir Next Condensed, Arial Narrow, Roboto, Noto Sans, Arial/Liberation Sans, DejaVu Sans), each scaled with `size-adjust` to Fira's measured width. DESIGN.md values and the hero tokens are unchanged. Measured the widths in three engines; rejected a font-agnostic cap (≈66% of the designed size everywhere) and `font-size-adjust: ch-width` (31% residual spread). Verified on real Linux in Playwright's Ubuntu image; that run caught WebKit on Linux matching `local()` by family name only. Android is not verified on a device.
- **Owner**: rejected Option C on 2026-11-10 as disproportionate for temporary fonts; it was reverted (tokens, `@font-face` rules, word-wrap tests). The planned tokens stay with `overflow-wrap: anywhere` as the guard, the limitation is recorded, and final typography decisions wait for 6.10.

### 2026-11-10: Frontend conventions

- **Owner**: set four frontend conventions and asked for them to be applied to the story and recorded in `CLAUDE.md`: `clsx` for class composition; same-directory `./` imports only, aliases within a unit and public package exports across units; a named-export `index.ts` per component folder re-exported from `@portfolio/public-ui`; components under `packages/public-ui/src/components/`.
- **AI proposed**: package.json subpath imports (`#components/*`, `#tokens`) as public-ui's internal alias, because the apps compile its source and tsconfig `paths` would not resolve there; a tsconfig alias `@e2e/*` for the e2e project, and a root `workspace:*` dependency on `@portfolio/public-ui` so e2e imports `@portfolio/public-ui/tokens` instead of a relative path into the package; Sass `@use` stays relative, because Turbopack's Sass resolver does not read subpath imports (a test build failed). Pending review.

### 2026-11-11: Completion

- **Owner**: authorized marking Story 6.4 `done` on 2026-11-11, on the recorded evidence: PR #8 merged as `0ce5991` on 2026-11-10 with CI successful on the PR and on `main`; the visual approval of 2026-11-10; the deferred typography refinements completed and accepted in Story 6.10. R1's Work navigation stays open until the Work index follow-up story (Decision 1). The implementation and frontend-conventions entries above marked _pending review_ were not reviewed item by item and keep their recorded status.

## Spike 6.11: Font verdict

### 2026-11-10: Self-hosted font files and delivery

- **AI proposed**: keep the AD-17 families. Ship four WOFF2 files, one per face, subset from the Google Fonts repository builds to Latin, Latin Extended-A, Cyrillic and ₴ (173 KB in total). Instance Martian Mono to wdth 87.5 with a 500–600 weight axis (23 KB instead of 59 KB). Use one `next/font/local` call per family and preload only Fira Sans Extra Condensed 800. Rejected per-range Latin/Cyrillic files, because English pages show Cyrillic in the Language Switch. Flagged that next/font hashes family names, so the token font stacks must consume its CSS variables.
- **Owner**: accepted as proposed. The display-only preload is a starting point, revisited only on real browser evidence. 6.10 must scope the next/font variables so the generated tokens and `packages/public-ui` components use them, and must correct DESIGN.md's font-file count. No separate 6.11 ticket file.

## Story 6.10: Self-hosted fonts per the font verdict

### 2026-11-10: Plan decisions

- **AI proposed**: in the plan, three `next/font/local` calls with the FSEC-only preload, the font variables on `<html>` feeding `tokens.json` `fontStacks` through `var(--font-face-*, '<Family>')`, a `firstFamily` change in the token generator, a Ukrainian glyph check and the Homepage typography review in the same story.
- **Owner**: decided on 2026-11-10 (plan approval): (1) plan approved, including the typography refinement and visual review despite its length; (2) the Ukrainian check uses an isolated test-time DOM fixture on a built page, with no test content in shipped files; (3) the hero size may shrink and the responsive hero tokens may change to keep `CHERNENKO` intact, visual balance over the prototype's exact size, still never `nowrap`, transform scaling or fallback-metric hacks; (4) final screenshots go to the Owner before any Git stage.

### 2026-11-10: Fonts, tokens and hero fit (implementation)

- **AI proposed**:
  - The four WOFF2 files regenerated once with the verdict's fontTools 4.60.1 commands from source TTFs whose SHA-256 match the verdict; provenance, output hashes and commands in `apps/site/app/fonts/README.md`, licences as `OFL-fira.txt` (Fira Sans and Fira Sans Extra Condensed ship byte-identical `OFL.txt` files) and `OFL-martian-mono.txt`. The output is 224 bytes smaller in total than the verdict's run (cause not established; the verdict did not record its brotli version).
  - `firstFamily` in `tooling/tokens.mjs` reads the family from a leading `var(--x, '<Family>')` fallback, so typography tokens keep resolving to their stack; a stack starting with a `var()` without that fallback still fails generation.
  - Hero fit corrected under Decision 3: measured in the real fonts, the 99% fit left 0.9px spare for English at the 148px cap and 3px at 320, and a simulated 17px classic scrollbar wrapped the one-line name at 720–1280. All four `display-hero.fluid` tokens are refitted to 96% of the measure with a 142px cap on the one-line size (62px floor unchanged; the stacked size stays uncapped, 145px at 719), in `tokens.json` and DESIGN.md together. Rejected: switching the hero to container query units (exact, but a larger token and component change than a size correction) and capping the stacked size.
  - The hero and header switch points stay at `bp-medium` (720), confirmed for English; the Ukrainian header switch is left to 6.6, the rail switch stays an assumption.
  - The Ukrainian check reads the fonts Chromium actually drew per role through CDP `CSS.getPlatformFontsForNode`; Firefox and WebKit have no such API and assert the brand faces loaded.
- **Owner**: accepted on 2026-11-10 (final visual approval): the production fonts, responsive hero typography, header, Contact panel and desktop layout are approved; the 720px switch point stays, and the change from the two-line to the one-line hero is intentional; the deferred Story 6.4 typography refinements are accepted as complete within 6.10; no further visual adjustments.

## Story 1.4: Contracts baseline

### 2026-11-11: Plan decisions

- **AI proposed**: in the plan, four browser-safe Zod-backed modules in `packages/contracts` (a closed `ProblemCode` registry with a problem+json schema, the visibility and removal status sets with one CMS presentation mapping, `RouteRef`/`MediaRef` with AD-8 path functions, a shared `Locale` set), unit tests, and a browser-bundle check inside `pnpm test`; options for the problem-code set, the presentation mapping and ADR URLs.
- **Owner**: decided on 2026-11-11 (plan approval): (1) keep the full plan as one baseline rather than splitting it to meet the token guideline; (2) problem codes option A: only the generic codes the architecture requires, one per HTTP-status row, with the named 401 and 403 sub-codes (16 codes); business-rule codes come expand-only with the stories that own them; (3) `upstream_unavailable` is 502 and covers any invalid or unavailable upstream response (unreachable, timed out, malformed or not a valid problem document), not only the last case; (4) presentation mapping option A: approved EXPERIENCE.md `label`, `action` (`retry_now` | `emergency_takedown` | `null`) and `dated`, with explanation copy kept out of contracts; (5) ADR URLs option A: unpadded numeric IDs (`/en/adr/7-static-export/`); (6) browser safety proportionate: one bundle check, no lint duplicate, fixture tree or new CI job. Zod is pinned exactly as `zod@4.6.7`.

### 2026-11-11: Contracts baseline (implementation)

- **AI proposed**:
  - `locale.ts`, `problem.ts`, `visibility.ts` and `routes.ts` in `packages/contracts/src`, re-exported by name from `index.ts`; every set is a const tuple, its derived union and a Zod enum. `tsconfig.build.json` keeps tests out of `dist` while `pnpm typecheck` still checks the `@ts-expect-error` lines.
  - Problem codes live in a tuple (`PROBLEM_CODE_VALUES`) and a registry (`PROBLEM_CODES`) typed `satisfies Record<ProblemCode, ProblemCodeInfo>`, so the two cannot diverge. `problemDocumentSchema` requires `title`, `status` and `code`, checks status against the registry and enforces the 412 `reason` rule; it is a loose object, so RFC 9457 extension members pass through untouched (changed from stripping them after the bmad-build review).
  - Small extra exports beyond the plan's list: `preconditionReasonSchema`, `STATUS_ACTIONS`/`StatusAction`/`statusActionSchema`, `ROUTE_KINDS`/`routeKindSchema`, `slugSchema`, `SLUG_MAX_LENGTH`.
  - `RouteRef` variants and `MediaRef` reject extra keys; `MediaRef.variantWidths` must be non-empty but duplicates are not rejected. `routePath`/`mediaPath` re-validate and throw (`RangeError` for a width that is not a variant).
  - `tooling/contracts-browser-bundle.test.mjs` bundles contracts with zod in Vite lib mode and fails on any Node built-in; a virtual `node:fs` entry proves it can fail. `zod@4.6.7` was already in the lockfile as a transitive dependency.
- **Owner**: accepted on 2026-11-11 (Owner review): the implementation and the four resolved Quick review findings are accepted. Preserving error-document extension members not yet specified by their owning stories is approved, on these terms: required fields, the code-to-status mapping and the 412 `reason` rule stay strictly validated; a preserved member is not validated and must not be trusted without further checks; each owning story adds an explicit schema for its members once their contract is defined. Merge approved on 2026-11-11: PR #14 merged as `c19187f`, with CI successful on the PR and on `main`. The Owner authorized marking Story 1.4 `done` on 2026-11-11.

## Spike SP-F4a: paragraph/text subset round-trip

### 2026-11-12: Candidate, schema rules and verdict

- **AI proposed**:
  - A disposable harness in `evidence/sp-f4a-harness/`, outside the workspace and the repo gates. It has a provisional Zod candidate (ProseMirror-like `doc`/`paragraph`/`text`, strict objects, non-empty text, no U+0000, well-formed UTF-16), `toTiptap`/`fromTiptap` converters that refuse out-of-subset input, and a Vite page with Tiptap 3.33.1 (Document, Paragraph, Text, `enableContentCheck: true`). Playwright drives it on Chromium.
  - Proposed verdict _pass with a schema adjustment_: on the load path, 17/20 samples exact, 2 normalized (adjacent text merged, `content: []` omitted), 1 unsupported (an empty doc fails the content check and loads as an invalid doc). An edit-path probe found that typing in a paragraph silently turns stored `\r`/`\n` into spaces. Every paste result was schema-valid, with no surviving markup and no script run; text-fidelity losses (`<br>` → space, glued table cells, Word bullets) go to SP-F4.
  - Schema rules for 1.6: R1 ≥1 paragraph, R2 no adjacent same-mark text nodes, R3 an empty paragraph has no `content`, R4 keep the text rules, R5 keep strict objects. R6 (no `\r`/`\n` in text) is left to the Owner, with the edit-path loss as its main evidence. Classing blank lines dropped by plain-text paste as `normalized` is open to the Owner's reclassification. The targeted manual paste check is proposed as not needed for this gate.
- **Owner**: accepted with schema adjustments on 2026-11-12 (Owner verdict in `evidence/sp-f4a-rich-text.md`). The ProseMirror-like structure is the basis for 1.6, as a provisional schema direction, not the production editor. All six rules R1–R6 are approved, including R6; intentional inline line breaks belong to SP-F4. 1.6 encodes the canonical structure and does not rely on Tiptap to repair invalid stored documents. The Owner changed one AI proposal: blank lines dropped by plain-text paste are not harmless normalization, so P2 and P3 are reclassed `loss/unsupported`, and `normalized` is reserved for transformations that keep meaningful content and paragraph structure. The observed outputs are unchanged. The four expected failing assertions stay documented as findings, distinct from harness defects. The manual paste check was skipped with approval. Chromium-only coverage, synthetic clipboard fixtures, untested IME and paragraph editing, unverified PostgreSQL U+0000 handling and unpinned transitive ProseMirror versions are acknowledged as unverified. Owner effort hours: not reported.

### 2026-11-12: Completion

- **Owner**: authorized marking SP-F4a `done` on 2026-11-12, on the recorded evidence: PR #16 merged as `dee4e58` with CI successful on the PR and on `main`, and the merged branch deleted. The Owner also authorized syncing AD-18 and the Validation Gates row to the accepted result (R1–R6), recorded as a provisional schema direction, not verified production behaviour.

## Story 1.6: Project schemas and render-model v1

### 2026-11-12: Plan decisions

- **AI proposed**: in the plan, three browser-safe Zod modules in `packages/contracts` (the AD-18 paragraph/text subset with SP-F4a R1–R6; the Project body and governance schemas with a save tier, a publish tier and one field classification table; Project render-model v1 with the versioned export schema), contract tests for the tiers, the allowlist and the classification, and options for the field set, size limits, text safety and the Evidence Label.
- **Owner**: decided on 2026-11-12 (plan approval): (1) keep the three schemas in one plan; (2) field set option A, camelCase: `title`, `summary`, `role`, `keyOutcomes` (Tier-1, required in English), `technologies` and `period` (optional, not localized), governance `evidenceLabel` (required, public) and `ndaSensitive` (Owner-only, `true` while Commercial); Media excluded; (3) `keyOutcomes` are qualitative-friendly, with no numeric or format rule; (4) size limits option A, per field and per locale, counted in Unicode code points after a well-formed check; (5) text safety option A for every user-controlled string, extended at approval to reject C1 controls and U+2028/U+2029 as general text-safety policy, with R1–R6 unchanged; (6) Evidence Label option A: required by the publish tier from the MVP, never converted or defaulted; the 409 Commercial block stays story 9.5's.

### 2026-11-12: Project schemas and render model (implementation)

- **AI proposed**:
  - `text.ts` (one forbidden-code-point table, `codePointLength`, `hasNonWhitespace`, `safeTextSchema(min, max)`), `rich-text.ts` (`RICH_TEXT_LIMITS`, `richTextSchema`, `richTextHasText`), `project.ts` (body and governance schemas, `PROJECT_FIELDS`, save and publish tiers, `projectAvailableLocales`, `PROJECT_BODY_SCHEMA_VERSION`) and `project-render-model.ts` (`projectRenderModelSchema`, `EXPORT_SCHEMA_VERSION`, `exportSchema`), re-exported by name from `index.ts`. No editor package and no new dependency.
  - Choices the plan left open: `ndaSensitive` is optional at the save tier (the Commercial lock still fails when it is absent); a `period` needs both `start` and `end`; `technologies` duplicates are exact-string; the export's array is named `projects`, `contentVersion` is a non-negative safe integer and `commit` a full 40-character lowercase SHA-1; the render model's `technologies` is a required (possibly empty) array.
  - Render-model refinements beyond the Design Notes: a non-fallback page's `lang` must equal its Locale; a fallback page's title and rich text must equal the English page's (whole-item fallback); published title and rich-text fields must hold non-whitespace text, and the period must be ordered.
  - Small extra exports: `PROJECT_LIMITS`, `EVIDENCE_LABELS`/`EvidenceLabel`/`evidenceLabelSchema`, `projectPeriodSchema`/`projectPeriodIsOrdered`, `projectTechnologiesSchema`, `projectRenderLocaleSchema`, `FORBIDDEN_CODE_POINT_RANGES`, `codePointLength`, `hasNonWhitespace`, and the inferred types.
  - Review (`thorough` plus an independent Owner-only smuggling pass): no leak found; four test-hardening fixes (fallback equality for every localized field, required `evidenceLabel` and `technologies` in the render model, a strict-object assertion in the allowlist walk, publish reporting save-tier issues together with publish issues). Five product questions were raised for the Owner and left unchanged (see the plan's Review Triage Log).
  - After the Owner's build-review decisions: `period.end` optional (ongoing), `technologies` reject blank and padded names and case-insensitive duplicates, required Publish text needs visible content (`hasVisibleText` replaces `hasNonWhitespace`), and text safety also rejects U+FEFF and U+E0000–U+E007F (which also rejects the England, Scotland and Wales flag emoji).
- **Owner**: on 2026-11-12, after the build review: (1) allow an omitted `period.end` for ongoing Projects, with no flag or sentinel; (2) reject blank, padded and case-insensitive-duplicate technology names without trimming or deduplicating; (3) require visible content for Publish-tier text, keeping Drafts saveable; (4) also reject U+FEFF and U+E0000–U+E007F, with no blanket noncharacter ban; (5) keep empty objects and arrays valid at Save. Confirmed `ndaSensitive` optional at Save (absence is never an NDA clearance), a 40-character SHA-1 `commit`, a present, possibly empty render-model `technologies`, the reviewed render-model invariants, and that 8.7 serializes the parsed result. On 2026-11-13 the Owner approved the implementation for the Git phase (commit, push, PR, CI) and accepted as non-blocking limitations: the England, Scotland and Wales flag emoji are rejected by the tag-character rule; no Unicode-normalized or invisible-character-insensitive technology deduplication; technology-name boundaries checked for whitespace only; private-use characters allowed. Merge and `done` await explicit Owner approval.

### 2026-11-13: Completion

- **Owner**: authorized marking Story 1.6 `done`, on the recorded evidence: PR #18 merged as `3da4bd4` on 2026-11-12 with CI successful on the PR (run `43317013980`) and on `main` (run `43318100727`), and the merged branch deleted. The closure rides in the Story 6.1 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 6.1: Tracer: Project page from a fixture export

### 2026-11-13: Plan decisions

- **AI proposed**: in the plan, the shortest working path to a static page built from a versioned, Zod-validated export: one committed synthetic fixture, a cached loader that validates the whole export with `exportSchema` before any page is generated, `/en/work/<slug>/` with `dynamicParams = false` through a minimal `public-ui` `ProjectPage`, a `build:export` script that deletes `out/` before `next build`, and a separate real-build regression suite in CI. The plan also carried the Story 1.6 closure as its own commit.
- **Owner**: decided on 2026-11-13 (planning): (1) fields option A: the page shows the four MVP Project page fields from EXPERIENCE.md (`title`, `summary`, `role`, `keyOutcomes`) while the whole export, including `evidenceLabel`, `technologies` and `period`, is still validated; ticket criterion 4 updated with a dated Decision note; (2) keep the full plan, including the Story 1.6 closure; (3) the invariant for invalid builds is that an invalid export or incompatible version fails the build and leaves no successfully publishable artifact, `out/` need not stay byte-for-byte unchanged, Next.js behaviour is verified rather than assumed, and real-build regression coverage stays outside the regular unit suite in the existing CI structure; (4) plan approved (Approve and stop): the fixture-oriented `pnpm build` is acceptable for this story but never a production publication entry point; the future pipeline uses `build:export` with its own `SITE_EXPORT_FILE` (Epic 9), with no extra safeguards or deployment infrastructure here.

### 2026-11-13: Tracer Project page (implementation)

- **AI proposed**:
  - `apps/site/app/site-export.ts` (`readSiteExport`, `siteExportFile`, memoized `siteExport`), the route `apps/site/app/en/work/[slug]/page.tsx`, `ProjectPage` in `packages/public-ui` (H1 `display-title`, `h2` `heading-section`, `body-long` paragraphs; empty paragraphs not rendered), section labels in `site-identity.ts`, `trailingSlash: true`, and the synthetic fixture `apps/site/fixtures/site-export.json`.
  - `build:export` (`rmSync` of `out/`, then `next build`) with no default export file; `build` and `dev` set `SITE_EXPORT_FILE` to the fixture. `pnpm test:build` (`vitest.build.config.mts`) runs two real failing builds and is a CI "Build regression" step between Test and Build; the CLAUDE.md full gate includes it.
  - E2E: `PAGES` gains the Project path from the parsed fixture (root devDependency `@portfolio/contracts`), and `project-page.spec.ts` covers the four fields without JavaScript, the absence of technologies, period and Evidence Label, no runtime fetch, and the unknown-slug 404.
  - Choices the plan left open: a slug missing from the export calls `notFound()` (unreachable with `dynamicParams = false`); the loader resolves `SITE_EXPORT_FILE` against `process.cwd()`; the `content-column` mixin moved from `HomePage.module.scss` to the shared `styles/_layout.scss` instead of being duplicated.
  - Review (Quick lens): three low findings patched (README scripts, CI, components and `apps/site` build notes; a `spawnSync` timeout and `NODE_ENV=production` in the build regression test). Deferred to the Owner: a schema-valid export with zero Projects fails `build:export` (Next.js rejects an empty `generateStaticParams` under `output: "export"`; fails closed), and ticket criterion 1 still says "the Project's fields" without a Decision note.
- **Owner**: on 2026-11-13, after the build review, approved the Git phase (commit, push, PR, CI); merge and `done` need separate approval after post-merge CI. (1) Zero-Project exports are deferred to Epic 9 (story 9.15, the site-sync build job), not 6.6; the fail-safe build failure is an accepted 6.1 limitation, with no routing change, dummy Projects or special-case build infrastructure. (2) Ticket criterion 1 was corrected to the four MVP fields, consistent with criterion 4.

### 2026-11-14: Completion

- **Owner**: authorized marking Story 6.1 `done`, on the recorded evidence: PR #19 merged as `4a84421` on 2026-11-13 with CI successful on the PR (run `43490089927`) and on `main` (run `43490660534`), and the merged branch deleted. The closure rides in the Story 1.7 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Accepted open limitation: zero-Project exports fail the build, deferred to Epic 9 (story 9.15). Owner effort hours: not reported.

## Story 1.7: Real-PostgreSQL test harness and migration runner

### 2026-11-14: Plan decisions

- **AI proposed**: in the plan, a small hand-written SQL migration runner on `pg` in `apps/api` (no framework, ORM or Kysely `Migrator`), a baseline migration that only sets schema privileges, a Vitest integration suite on real PostgreSQL behind a loopback-only harness, a kysely-codegen check against the live schema, and a CI `integration` job on PostgreSQL 18 with the 17 fallback. Options were offered for provisioning, the PostgreSQL 17 job, STORED generated columns, the plan length and the runner's failure semantics. The plan also carried the Story 6.1 closure as its own commit.
- **Owner**: decided on 2026-11-14 (planning): (1) provisioning option A, the Definition of Done's dated Decision: GitHub Actions `services: postgres` in CI and the same digest-pinned images with `docker run` locally; Testcontainers rejected; PostgreSQL 18 primary, 17 the approved fallback; (2) PostgreSQL 17 option A: a matrix entry on every PR while 17 stays an approved fallback, removed only by a dated Decision, and both versions must pass before a merge is approved; (3) STORED generated columns option B, only on a real reproduction: add the smallest `GeneratedAlways<T>` override plus a test that it names a live `attgenerated = 's'` column only if kysely-codegen's insert type permits the write, and record the observed output; (4) keep the full plan; (5) runner semantics: a transactional migration and its history entry are atomic; non-transactional migrations are not atomic and their crash and failure semantics are documented, never presented as atomic; on failure the runner stops and reports enough for manual inspection and recovery, with no automatic cleanup or rollback; one session-level advisory lock on a dedicated connection covers the whole run; tests prove the lock is released and connections are closed on every error path. (6) Plan approved (approve and stop): keep the runner focused, with no general-purpose recovery framework; the deliberately failing CI test lives only on the feature branch, needs separate approval to push and never reaches `main`; an independent review runs in addition to the regular BMAD review.

### 2026-11-14: Harness, runner and type check (implementation)

- **AI proposed**:
  - `apps/api/migrations/0001_baseline.sql`; `migrator.ts` (role check, try-lock, timeouts, ledger `portfolio_migrations.applied`, validation of names, checksums and order, per-file apply) and the CLI `migrate.ts` (`MIGRATION_DATABASE_URL`, `MIGRATION_LOCK_TIMEOUT` 5s, `MIGRATION_STATEMENT_TIMEOUT` 5min; exit codes 0/1/2; logs `user@host/db` only); `test-harness.ts` as Vitest `globalSetup` (URL guard, role bootstrap) with `pf_test_<random>` databases; fixture migration directories numbered from 9001; unit, integration and type tests; `vitest.integration.config.mts` and `pnpm test:integration`; the CI `integration` matrix job; README "Database" and the CLAUDE.md gate.
  - Decision 3 reproduction: kysely-codegen 0.20.0 emitted `Generated<number | null>` for a STORED column on PostgreSQL 18.6 (17.12 identical), so an insert type-checked. The fixture got the override `GeneratedAlways<number>` (with `--custom-imports`), a test that it names a live `attgenerated = 's'` column, a test that it is still needed, and `@ts-expect-error` checks that an insert or update fails to compile (PostgreSQL also rejects both with 428C9).
  - Choices the plan left open (details in the plan's Implementation Notes): `kysely` 0.29.8 per the Stack row rather than 0.29.9; the PostgreSQL 18.6 image per the Stack row although 18.7 exists, and 17.12; a loopback-only CI service port; a password-less trust-auth admin URL committed in the workflow; generated type files excluded from Prettier and ESLint; `db:types` as a write mode of the type test.
  - Review (`quick` plus the Owner-required independent review, in parallel): twelve findings patched (role check also requires `session_user` = `current_user`, closing a reproduced `-c role=` superuser bypass; timeouts re-applied before every file; timeout variables validated before connecting, exit 2; `describeTarget` reports what pg actually connects to; a `PRODUCT_OVERRIDES` guard for future STORED columns; tests for the `unrecorded` and post-lock error paths, a de-flaked concurrent-run check and elapsed-time assertions; README and CI health-check fixes). Five items deferred (epic 4 provisioning and connection obligations, function and identity defaults, service-image pin checking, the `apps/api` import rule); two Owner questions raised (the committed loopback URL; loopback versus throwaway in the harness guard); seven rejected. See the plan's Review Triage Log.
- **Owner**: on 2026-11-14, after the build review: (1) the password-less loopback test URL is acceptable in CI and README (no credential); documentation clarified which URLs are secret; runtime logs keep the sanitized `user@host/db` target. (2) Loopback-only is not sufficient for harness safety: a fail-closed preflight must refuse a server holding unexpected user databases before any role change, `CREATE DATABASE` or `DROP DATABASE`, with a focused integration test (implemented as `assertExpectedCluster`; minimal, no provisioning framework, and not claimed to prove the server disposable). (3) The CLAUDE.md import guidance under "Frontend conventions" does not apply to `apps/api`; the relative import stays. (4) Git phase approved after the correction passes on PostgreSQL 18 and 17: commit, push and open the PR, keeping the Story 6.1 closure commit; no merge before the Owner's PR review. (5) The deliberately failing CI test is not approved yet: not in the Story 1.7 PR, since merge commits would keep it reachable from `main`; first the normal Integration matrix must pass in GitHub Actions, then a separate procedure is proposed for approval.

### 2026-11-14: Completion

- **Owner**: authorized marking Story 1.7 `done`, on the recorded evidence: PR #20 merged as `b150565` on 2026-11-14 with all six CI jobs successful on the PR (run `43530186028`, head `616f8d2`) and on `main` (run `43533057060`); the isolated negative-CI draft PR #21 (base the story branch, closed unmerged, branch deleted) failed only both Integration jobs on the injected test (run `43532026470`); the merged branch deleted. The closure rides in the Story 1.9 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 1.9: Dependency audit and public-bundle composition gates

### 2026-11-14: Plan decisions

- **AI proposed**: in the plan, two small Node scripts in `tooling/` with no new dependency or service: a `pnpm audit` gate (blocking rule plus a time-boxed allowlist, every other finding a non-blocking review finding) and a public-bundle check built on Next.js 16.4.5's own Turbopack analyzer (`next analyze -o`, `next analyze export`) against a browser-module policy, both in one new CI job, with unit tests and a real-analyzer regression test. Questions were raised on Zod and `@portfolio/contracts` in the browser, the shape of the bundle policy, negative-CI verification, the Story 1.7 closure and the plan length.
- **Owner**: decided on 2026-11-14 (planning): (1) Zod and `@portfolio/contracts` are not in the browser allowlist; any future browser use is reviewed and added only when justified. (2) An allowlist plus a deny list that cannot be overridden (server-only dependencies, `apps/api` and `apps/cms` modules, Node.js built-ins), checked by module identity and origin, never counts or numeric IDs, without restricting legitimate changes to Next.js internals. (3) Real negative-CI verification on a temporary draft PR whose base is the story branch, never `main`, closed unmerged and cleaned up; strategy approved only, no failing push before Build reaches that step. (4) Story 1.7 closure authorized, as a separate `docs(bmad)` commit on the Story 1.9 branch. (5) Full plan kept. (6) Apply the blocking rule exactly; keep non-blocking findings visible; planted-import tests must tell a Next.js build rejection apart from our check; no new services, dependencies or policy framework; `audit:deps` and `check:bundle` join the CLAUDE.md gate.

### 2026-11-14: Audit and bundle gates (implementation)

- **AI proposed**:
  - `tooling/dependency-audit.mjs` (+ empty `dependency-audit-allowlist.json`): classifies the JSON of `pnpm audit --prod` and `pnpm audit`, never pnpm's exit code; blocking = critical AND production AND (fix exists OR no unexpired entry); review findings as `::warning` lines and job-summary rows; fails closed on a registry error, non-JSON output, an unexpected report shape or a malformed allowlist.
  - `tooling/check-public-bundle.mjs`: runs the analyzer on `apps/site` (or a given app directory) after deleting any earlier analysis, checks `schema_version` 1 and that every route has browser output, then classifies every browser module by origin against the deny list first and the allowlist second, naming the origin, a module, the routes and the importer chain.
  - Browser modules are taken from `[client-fs]` outputs **and** parts **and** the dependency closure of those outputs. A finding the plan's evidence did not cover: in production builds Turbopack merges modules (a `"use client"` leaf's `clsx` import, and the whole of contracts and zod), so they appear only as `part` sources and module dependencies, not in any output's `modules` list. A check on outputs alone would have passed the planted contracts case.
  - Second finding: `next analyze -o` exits 1 on a build error but leaves an earlier analysis on disk, which `next analyze export` would read; the script deletes `.next/diagnostics/analyze` first.
  - Unit tests per matrix row (`tooling/*.test.mjs`); `apps/site/build-tests/public-bundle.test.ts` with the fixture app `apps/site/build-tests/fixtures/public-bundle-app` (JS only, so it stays out of the site typecheck; excluded from ESLint; analyzer output and planted copies gitignored). Recorded mechanisms: contracts → zod and the `apps/cms` module through an intermediate file are caught by our check; `node:fs` in a client leaf is rejected by Turbopack itself ("analysis failed (build rejected)"), so our classifier never sees it.
  - CI job `supply-chain` ("Dependency audit and public bundle"); `docs/dependency-review.md` with the minimatch finding (GHSA-g3hv-75wg-m249, dev-only) as its first log entry, outcome "accepted, pending the Owner's review", revisit 2027-02-14; README, CLAUDE.md gate line.
  - Review (`quick` plus the orchestrator's own pass over the real analyzer output and planted built-in imports): five findings patched (advisories keyed by GHSA plus package, so two packages under one GHSA cannot hide each other; an npm package named like a Node built-in, such as `events`, is an ordinary package, not a non-overridable denial; the bundle check now fails closed on browser records naming an unknown route, an output without a modules list, or meta route counts that disagree with the route records; a spawn error or timeout is no longer labelled "build rejected"; inner analyzer timeout fits the build test's limit) and one docs overclaim corrected: most Node built-ins in a client component (`path`, `buffer`, `events`, `crypto`, `os`, `util`, `stream`) resolve to Next's compiled browser polyfills and pass as `next`, `net` compiles to nothing, and only `fs` and `child_process` were rejected by the build, so the deny rule fires only on an `[externals]/…` built-in. Three rejected (Next's own new browser dependencies need approval by Owner Decision 2; a failed job-summary write; unreached browser-layer modules that are emitted to no route). See the plan's Review Triage Log.
- **Owner**: on 2026-11-14, after the build review: (1) approved the current handling of Next.js browser polyfills: a Node built-in that Turbopack turns into a Next.js-owned browser module stays allowed under `next`, while explicitly visible built-ins, server-only packages and API/CMS workspace modules stay forbidden regardless of the allowlist; no AST analysis, custom module resolution or speculative restrictions on Next.js internals; the README states that the gate validates observable browser module composition, not every source-level import. (2) Accepted `GHSA-g3hv-75wg-m249` (`minimatch` 10.2.6, moderate, dev-only) as an outstanding non-blocking finding, revisit 2027-02-14; blocking thresholds unchanged. (3) Authorized the Git phase: scoped commits (keeping the Story 1.7 closure separate), push, and the normal PR to `main` with all seven jobs verified; no merge; negative-CI verification needs a separate authorization after the Owner's review of the green PR.
- **Notes**: the negative-CI draft PR (Owner Decision 3) and the remote six-job run are not done in Build; both need the Git phase and separate approval.

### 2026-11-15: Completion

- **Owner**: authorized marking Story 1.9 `done`, on the recorded evidence: PR #22 merged as `8b0338f` on 2026-11-14 with all seven CI jobs successful on the PR (run `43644093441`, head `683a102`) and on `main` (run `43645368092`); the isolated negative-CI draft PR #23 (base the story branch, closed unmerged, branch deleted) failed only the "Dependency audit and public bundle" job, in both its audit and bundle steps (run `43644935160`); the merged branch deleted. The closure rides in the Story 5.1 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.1: API skeleton with fail-closed route policies and problem+json

### 2026-11-15: Plan decisions

- **AI proposed**: in the plan, one security frame (`buildApp`) for both composition roots: a root `onRoute` hook that validates and records exactly one policy per route (`public`, `owner`, `export`) and fails startup naming the route, a root `onRequest` guard that enforces the recorded policy before parsing, validation, child hooks, handlers or the database (`owner` and `export` deny everything until epic 7), problem+json for every error from the contracts registry with an `onSend` backstop, allowlist log serializers with key-based redaction, production wiring serving only `GET /api/health`, and a test root under `src/testing/` excluded from the build and proven unreachable from the production program. The plan also carried the Story 1.9 closure as its own commit.
- **Owner**: decided on 2026-11-15 (planning): (1) keep the full plan; (2) Story 1.9 closure approved as a separate `docs(bmad)` commit in the Story 5.1 PR, with the evidence re-verified with `gh`; (3) targeted review points resolved without changing the architecture, the three-policy model or the scope: test-root isolation by a restrictive frame plus the build-program check plus the enumeration test's exact public list; error-message secrecy by a restrictive logging contract, not a string sanitizer; the backstop passes valid problem documents unchanged and normalizes other error responses by status; explicit enumeration assertions for plugin-registered and generated `HEAD` routes; (4) plan approved (approve and stop), Build in a separate session.

### 2026-11-15: Fail-closed API frame (implementation)

- **AI proposed**:
  - `apps/api/src/adapters/http/` (`app`, `policies`, `problem`, `logging`, `health`), `adapters/db/client.ts`, `production.ts`, a thin `server.ts`, the test root `src/testing/test-app.ts` (excluded in `tsconfig.build.json`), unit, integration, enumeration and isolation tests, README "API" section. No new dependency, contract or CI change.
  - Three gaps found by probing Fastify 5.12.8 and pino 10.4.0 and closed within the plan's model (plan Change Log): pino's `msg = err.message` fallback for lines that carry an error without a message (Fastify logs one warning that way, with the URL) gets a constant message through a `logMethod` hook; a child plugin's own not-found handler would have run without a policy, so the guard answers unmatched requests itself; errors nested in ad hoc log objects are reduced by the `err` allowlist.
  - Mutation checks recorded in the plan: removing the guard, the `onRoute` validation, the `req` or `err` serializer or the backstop, or importing the test root from `production.ts`, each fails the matching tests.
  - Review patches (plan Implementation Notes): a callback-style guard that answers every unmatched request with 404; one policy for a `GET` and its `HEAD`; the 500 problem written to the socket when an `onSend` hook fails after the backstop, with the same error handler one level above the routes; `FST_ERR_MAX_PARAM_LENGTH` as 404; web `Response` payloads judged by their own status; `allowErrorHandlerOverride: false`; redaction of child-logger bindings, `toJSON()` results, cross-realm errors and more sensitive keys; the constant message for any error-carrying line; a prefix check for `DATABASE_URL` instead of URL parsing.
  - Review (`quick` plus the independent security review required for this high-risk story, in parallel; the orchestrator added one finding from its own probe): 16 findings patched, among them a reproduced leak of an exception message into the response body and a log line when a plugin's `onSend` hook throws (Fastify's fallback handler), a `HEAD` twin served after a later `onRoute` hook changed the `GET`'s policy, a web `Response` error body passing the backstop, and child-logger bindings bypassing redaction; ten rejected with evidence. Residuals raised to the Owner: child or later `onSend` hooks still run after the backstop (and response-phase hooks run for denied requests), so later stories must not rewrite error bodies or do authorization-dependent work there; malformed HTTP below Fastify gets Fastify's generic JSON (a problem body needs a 400 code the registry lacks); Fastify's "Reply was already sent" warning logs the raw URL on a handler bug. See the plan's Review Triage Log.
  - GitHub review of PR #24: `routePolicyTable()` exposed the private policy records the guard reads, so mutating a returned record could weaken a policy. Confirmed with a failing regression test; fixed by returning copies (plan Review Triage Log row 27).
- **Owner**: on 2026-11-15, after the build review: accepted the implementation and local verification report as sufficient for the Git phase, not as final story approval; authorized local commits on the story branch, keeping the Story 1.9 closure `a7bc6a5` separate; push, PR and merge need separate approvals; the three residual risks stay visible for the independent GitHub code review, especially later plugin response hooks altering protected responses. Final approval pending.

### 2026-11-17: Completion

- **Owner**: authorized marking Story 5.1 `done`, on the recorded evidence: PR #24 merged as `8bb1e27` on 2026-11-15 with all seven CI jobs successful on the PR (run `43743372849`, head `774f059`) and on `main` (run `43743891671`); the independent review's one finding (`routePolicyTable()` exposing the guard's policy records) fixed in `4e271f2` with a regression test (plan Review Triage Log row 27); the three residual risks accepted and documented; the merged branch deleted. The closure rides in the Story 5.2 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.2: Tracer: create and read a Draft Project

### 2026-11-17: Plan decisions

- **AI proposed**: in the plan, one transactional migration `0002` with the `site_state` singleton (`db_epoch`), the `content_item` supertype (Working Copy columns, `edit_version`, `first_published_at`, a STORED generated `content_state`, the lifecycle checks) and the `project` subtype, with narrowed `portfolio_api` grants; `POST /api/projects` validating with `projectSaveSchema` before any database call and inserting both rows in one transaction, `GET /api/projects/:id`, both answering with the item, its generated Content State and a strong ETag from `db_epoch` and `edit_version`; production registering both as `owner`, the test root reaching the same handlers over HTTP. The Story 5.1 closure rides in the PR as its own commit.
- **Owner**: decided on 2026-11-17 (planning): (1) Story 5.1 closure approved as a separate `docs(bmad)` commit, first on the branch; (2) live pointer now: `live_revision_id` held NULL by a guard check, with the final four-state expression and LC-1/LC-2, published states tested only in a rolled-back migrator scenario, and no claim about what the published-revision migration will need; (3) the test root reuses the same handlers on test-only `public` routes, with no test authenticator or override; (4) contracts extended only: `CONTENT_STATES`/`contentStateSchema`, `projectItemSchema`, `fieldErrorSchema` (`{ path: (string | int)[], message }`), bigint ids as decimal strings; (5) keep the full plan; (6) `saved_from` deferred; (7) plan approved (approve and stop), Build in a separate session.

### 2026-11-17: Create and read a Draft Project (implementation)

- **AI proposed**:
  - `apps/api/migrations/0002_content_item_project.sql` as designed; regenerated `database.ts` with the `content_item.content_state` `GeneratedAlways<string>` override; `application/projects.ts` (`createDraftProject`, `findProject`), `adapters/http/etag.ts`, `adapters/http/projects.ts` (handlers and `owner` routes), `sendValidationProblem` in `problem.ts`, the public test-root routes, contracts `content-item.ts` and `fieldErrorSchema`; schema and HTTP integration tests, unit tests, README. No new dependency, no CI change.
  - Choices the plan left open (plan Implementation Notes): `contentItemIdSchema` and `CONTENT_ITEM_ID_MAX` exported beside `projectItemSchema` and reused for the handler's id check; `text/plain` removed from the project routes' body parsers so a text body is 415 rather than 422; a 422's `errors` cut to fit the size the `onSend` backstop checks; the migrator integration test now derives the product migration list from the directory instead of naming `0001` alone.
  - Mutation checks recorded in the plan: removing `STORED`, validating after the insert, splitting the transaction, and registering the public project routes in `production.ts` each fail the matching tests.
  - Review (`quick` plus the independent data-integrity review required for this high-risk story, in parallel; the second reviewer reproduced its findings as `portfolio_api` on PostgreSQL 18.6 and 17.12): four findings patched. The main one: the planned REVOKE list left `portfolio_api` table-wide INSERT and UPDATE on `content_item` and the id sequence, so it could set `first_published_at` (a Draft becomes `unpublished`), rewind `edit_version` (an old ETag becomes valid again) or choose ids; `0002` now grants only column-level INSERT on the type and Working Copy columns, no UPDATE, and nothing on the sequence (plan Change Log). Also: the create ETag's epoch read in the INSERT's own snapshot, a test where a PostgreSQL error carrying row data is not logged, and a key-order assertion jsonb only met by chance removed. One raised to the Owner (the CLAUDE.md `../` import rule in `apps/api`); four rejected with evidence. See the plan's Review Triage Log.
  - After the build review: `#api/*` native package imports (`package.json#imports` with `types`/`development` → `src/`, default → `dist/`) for all 36 cross-directory `apps/api` imports, with CLAUDE.md and README updated; each condition was needed in an experiment (Vitest and ESLint's resolver otherwise follow `dist/`, and a planted `#api` cycle went unreported). Verified with `tsc`, the unit suite with `dist/` deleted, the compiled server under plain `node`, the isolation test catching a planted `#api/testing` import, and the full gate.
- **Owner**: on 2026-11-17, after the build review: accepted the implementation, independent data-integrity review and local verification as sufficient for the local commit phase, not as final approval; decided (8) native Node.js package imports with one `#api/*` alias for `apps/api`, documented in CLAUDE.md, superseding the Story 1.7 ruling that the Imports rule did not apply to `apps/api`; (9) approved the hardened `portfolio_api` privileges (column-level INSERT, no UPDATE or DELETE, no id or sequence control) with no UPDATE ahead of Story 5.3, recording that `edit_version` must never be rewound once Save grants UPDATE; (10) authorized local commits, keeping the Story 5.1 closure `f9ec807` unchanged; push, PR, merge and `done` need separate approvals. Final approval pending.
- **AI proposed** (after the independent GitHub review of PR #25, 2026-11-17): the review found that `validationProblemBody()` returned `errors: []` when a single validation issue alone exceeded the backstop's 16 KiB limit (reachable with one very long unknown key, which Zod quotes in its message). Fixed by bounding each field error (32 path segments; string segments and messages cut to 64 and 256 code points with "…") and never cutting the list below one error; normal errors are unchanged. Regression tests at unit and HTTP level fail on the old code and pass on the fix (plan Review Triage Log row 10). Uncommitted until the Owner approves the commit.

### 2026-11-19: Completion

- **Owner**: authorized marking Story 5.2 `done`, on the recorded evidence: PR #25 merged as `227846d` on 2026-11-17 with all seven CI jobs successful on the PR (run `44120246734`, head `7f18334`) and on `main` (run `44124170094`); the independent GitHub review's one finding (`validationProblemBody()` returning `errors: []` for one oversized issue) fixed in `6e4ac1f` before merge with unit and HTTP regression tests (plan Review Triage Log row 10); the residual risks accepted and documented (rows 5 and 6); the monotonic `edit_version` requirement handed to Story 5.3; the merged branch deleted. The closure rides in the Story 5.3 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.3: Save with If-Match and conflict detection

### 2026-11-19: Plan decisions

- **AI proposed**: in the plan, `PUT /api/projects/:id` (owner; public twin on the test root) requiring one strong `If-Match` ETag, validating with `projectSaveSchema`, then one READ COMMITTED transaction that locks the item row `FOR UPDATE`, compares the ETag with the locked row and either writes the Working Copy with `edit_version + 1` and the database clock or answers 412 with nothing written; migration `0003` granting UPDATE on the Working Copy columns and `edit_version` only, with a trigger making every UPDATE raise `edit_version` by exactly 1; lock timeout and deadlock mapped to 503 `lock_timeout`. The Story 5.2 closure rides in the PR as its own commit.
- **Owner**: decided on 2026-11-19 (planning): (1) Story 5.2 closure approved as the first `docs(bmad)` commit on the Story 5.3 branch; (2) every 412 carries `savedAt` and `savedFrom`, `savedFrom` `null` until a trustworthy save-origin source exists (deferred); (3) `projectItemSchema` gains `savedAt: string | null` for Create, Read and Save, `null` only for "no Working Copy"; (4) keep the full plan, no split; (5) 428 for a missing, empty, malformed, weak, wildcard or multiple `If-Match`, `SET LOCAL lock_timeout = '2s'`, a checking (not setting) `BEFORE UPDATE` trigger, column-level UPDATE only, Draft-only Save; (6) plan approved (approve and stop), Build in a separate session.

### 2026-11-19: Save with If-Match (implementation)

- **AI proposed**:
  - `apps/api/migrations/0003_project_save.sql` as designed (column UPDATE grant, `content_item_edit_version_step` trigger, `EXECUTE` revoked from `PUBLIC`); `saveDraftProject` in `application/projects.ts`; `parseIfMatch`, the `save` handler and `PUT /projects/:id` (`owner`), the 412 body and the `55P03`/`40P01` → 503 mapping in `adapters/http`; the public `PUT` on the test root; contracts `savedAtSchema`, `projectItemSchema.savedAt`, `staleWriteProblemSchema`; schema and HTTP integration tests (new `project-save.integration.test.ts`: every matrix row, a deadlock built with a test-only trigger, a barrier race and a 50-way race), unit tests, README, `deferred-work.md` (the `edit_version` deferral resolved; `savedFrom` population deferred). No new dependency, no CI or harness change.
  - Three changes to the plan's Design Notes, recorded in its Plan Change Log: `working_saved_at` stamped with `statement_timestamp()` instead of `now()`, so a Save that waited for the row lock never stamps a time before the commit it waited for; the 404 and 412 paths end the (write-free) transaction with COMMIT rather than ROLLBACK; Save of a non-Draft throws (500, nothing written) until 5.6.
  - The 5.2 schema tests whose owner-run UPDATEs the trigger would now refuse first were adjusted to carry the bump and assert the refusing constraint by name, so they still prove the 5.2 checks.
  - Seven mutation checks recorded in the plan (`FOR UPDATE` removed, trigger dropped, `REVOKE EXECUTE` removed, comparison after the write, lock mapping removed, application `new Date()`, `now()`), each failing the matching tests. Full local gate in CI order on PostgreSQL 18.6 and the integration suite on 17.12 passed.
- **AI proposed** (after the build review, 2026-11-19): the 404 and 412 outcomes now roll the Save transaction back instead of committing (superseding the COMMIT choice above), proven with a one-off probe write placed before the comparison; README item shape gains `savedAt`; the `0003` comment and README qualify the "old ETag never valid again" guarantee on a restore rotating `db_epoch` (AD-21). See the plan's Review Triage Log rows 1, 3 and 5.
  - Review (`quick` plus the independent data-integrity and concurrency review required for this high-risk story, in parallel; the second reviewer reproduced its findings with scratch scripts on PostgreSQL 18.6 and 17.12): 14 findings. Patched: the 404/412 rollback, the README item shape, the restore qualification, and the acceptance criterion's literal mutation run and recorded (6 tests fail). Deferred: a pg-pool acquire timeout answers 500, not 503, on every route, more reachable under a held row lock. Raised to the Owner: body-parse errors (415/413/broken JSON) answer before the 404/428 checks; a later-named BEFORE trigger could override the version check (an AFTER ROW check would close it but changes Owner Decision 5); timing-sensitive deadlock and skew tests. The rest rejected with evidence. See the plan's Review Triage Log. Full gate rerun on the final tree: PostgreSQL 18.6 all steps green, integration on 17.12 green.
- **Owner**: on 2026-11-19, after the build review: accepted the implementation, local verification and the independent concurrency/data-integrity review as sufficient for the local commit phase, not as final approval; accepted Fastify's body-parse rejections (malformed JSON, unsupported media type, oversized body) before the handler's id and `If-Match` checks, keeping production's 401 before parsing; kept the `BEFORE UPDATE` trigger, asking for the trigger-ordering consideration to be documented and for no claim that a superuser cannot bypass or disable it; kept the timing-sensitive tests unless CI shows instability; accepted `statement_timestamp()` and the Draft-only limitation; kept pool exhaustion deferred and non-blocking; required the 404/412 rollback to stay covered by regression tests; authorized local commits, keeping the Story 5.2 closure `3aa6adc` unchanged. Push, PR, merge and `done` need separate approvals. Final approval pending.
- **AI proposed** (after the Owner's build review, 2026-11-19): regression tests that record how each Save transaction ends (`commit` on 200, `rollback` on both 412 reasons and on 404), failing when the rollback reverts to COMMIT; the trigger's limits (owner or superuser can disable it) and BEFORE-trigger name ordering documented in `0003` and README.

### 2026-11-20: Completion

- **Owner**: authorized marking Story 5.3 `done`, on the recorded evidence: PR #26 merged as `d90b81f` on 2026-11-19 with all seven CI jobs successful on the PR (run `44546555951`, head `04e23e6`) and on `main` (run `44547530024`); the independent review, done by the Owner through direct GitHub inspection, found nothing blocking (GitHub holds no review objects for it); the residual risks accepted and documented (plan Review Triage Log rows 2, 6, 7 and 10, with pool exhaustion deferred); the merged branch deleted. The closure rides in the Story 5.5 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.5: Published-revision storage and lifecycle invariants

### 2026-11-20: Published-revision storage (implementation)

- **AI proposed**:
  - `apps/api/migrations/0004_published_revision_storage.sql` as designed: `published_revision` with the `published_revision_immutable` `BEFORE UPDATE` row trigger (`23001`), `ENABLE ALWAYS`, `EXECUTE` revoked from `PUBLIC`; the `0002` guard replaced by the same-item foreign key `(live_revision_id, id) → published_revision (id, item_id)`; `slug_registry` with `ON DELETE SET NULL (item_id)` tombstones; `content_reference` with the `working`/`live` slots, `content_reference_no_self` and `RESTRICT` on its target, indexed; `portfolio_api` narrowed to `SELECT` on the three tables and nothing on `published_revision_id_seq`. Regenerated `database.ts`; test-only `seedProject` in `src/testing/lifecycle-seed.ts`; new `lifecycle-schema.integration.test.ts` (every I/O matrix row, the replica-mode test, trigger metadata, privileges, the four Content States with real revisions, and a 38-row check-beyond matrix for `portfolio_api`, `portfolio_migrator` and the superuser); `content-schema.integration.test.ts` and `isolation.test.ts` updated; README; `deferred-work.md` handoffs to 5.6, 5.7, 9.5 and a future Delete story. No new dependency, no CI or harness change.
  - Found while building: an `ON DELETE RESTRICT` refusal is `23001` on PostgreSQL 18 and `23503` on 17; the tests expect the version's code with the same constraint name (plan Change Log).
  - Eight mutation checks recorded in the plan, each failing the matching tests.
  - Independent data-integrity review (code only, reproduced on 18.6 and 17.12): seven findings. Patched: the `0004` and README comments overclaimed (one-statement DELETE plus re-INSERT of a revision, TRUNCATE, an incomplete grant-only list, and the lock taken by the migration, which is `ACCESS EXCLUSIVE`, not `SHARE ROW EXCLUSIVE`); an index on `slug_registry.item_id`; matrix rows for the newly recorded writes. Deferred: the RESTRICT delete order for a future Delete story. Raised to the Owner: whether to make the live-pointer FK `ON DELETE RESTRICT` and whether to add `ENABLE ALWAYS` `BEFORE TRUNCATE` triggers on `published_revision` and `slug_registry` (plan Review Triage Log rows 1 and 2). Full gate on 18.6 and integration on 17.12 passed on the final tree. Remote CI not yet run.
  - Orchestrator review (`quick` plus a second, fresh independent data-integrity review given the code only, reproduced on 18.6 and 17.12): patched a deadlock between an in-flight Save and the migration's lock upgrade on `content_item` (`0004` now takes `ACCESS EXCLUSIVE` up front; reproduced before, clean after, on both versions), the TRUNCATE CASCADE wording (it empties every item), the row-order dependence of RESTRICT in the Delete handoff, and two Owner Learning Summary sentences that overstated the trigger. Raised to the Owner: the frozen AC4 code `23503`, which PostgreSQL 18 reports as `23001` (plan Review Triage Log row 13). Full gate on 18.6 and integration on 17.12 green on the final tree.
- **Owner**: on 2026-11-20, after the build review: accepted the Build results and review findings for the PR checkpoint; decided (8) keep `ON DELETE RESTRICT` on reference targets and accept `23001` on PostgreSQL 18 and `23503` on 17, with version-aware assertions on the constraint name and the refused delete, no switch to `NO ACTION`; (9) defer extra protection of the live revision against a privileged one-statement DELETE plus re-INSERT, keeping the approved FK and documenting the limit, with permanent item deletion left to its own story; (10) no `BEFORE TRUNCATE` triggers: privileged TRUNCATE and schema changes are outside the runtime immutability guarantee. Authorized the Story 5.5 commits, push, PR and CI; merge and `done` need separate approval after an independent GitHub review.

### 2026-11-20: Completion

- **Owner**: authorized marking Story 5.5 `done`, on the recorded evidence: PR #27 merged as `c29ba34` on 2026-11-20 with all seven CI jobs successful on the PR (run `44794515553`, head `935ffa4`) and on `main` (run `44795399912`); the independent review, done by the Owner through direct GitHub inspection, found nothing blocking (GitHub holds no review objects for it); the residual risks accepted and documented (Owner Decisions 8–10 and plan Review Triage Log rows 5 and 10, with the RESTRICT delete order handed to a future Delete story); the merged branch deleted. The closure rides in the Story 5.6 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.6: Pending changes on Published and Unpublished projects

### 2026-11-20: Plan decisions

- **AI proposed**: in the plan, generalize 5.3's Save transaction to every Content State (same checks, `FOR UPDATE` row lock, rollback and single UPDATE of the Working Copy columns), so a Save on a Published item creates the Working Copy and the generated state becomes Published with Pending Changes; Read falls back to the current live revision with `savedAt: null`; no migration and no new grant. Options for internal-reference machinery, the lock mode, the 412 `savedAt` source without a Working Copy and plan size.
- **Owner**: decided on 2026-11-20 (planning): (1) the Story 5.5 closure is the first, separate `docs(bmad)` commit of this PR; (2) internal-reference machinery deferred, ticket AC4 and AC6 amended (the v1 body has no internal reference field); (3) keep `FOR UPDATE`; (4) a 412's `savedAt` is `working_saved_at`, else the live revision's `published_at`, never the application clock, and stays non-null; (5) single plan; (6) plan approved (approve and stop).

### 2026-11-20: Save on every Content State (implementation)

- **AI proposed**:
  - `saveDraftProject` renamed `saveProject` in `application/projects.ts`, with the Draft guard and `UnsupportedSaveError` removed; the locking `SELECT … FOR UPDATE OF content_item` returns only `edit_version` and `db_epoch`, and on an epoch or version mismatch only a second statement, run under the held lock, reads `working_saved_at ?? published_at` (the current live revision) for the 412 `savedAt`; `findProject` LEFT JOINs the live revision in its one statement and `toRecord` returns the Working Copy, else the live revision with `savedAt: null`, an unknown schema version from either source staying a 500. The handler calls the renamed function. Contract doc comments updated; no schema, migration, grant, harness or dependency change.
  - New `project-pending-changes.integration.test.ts` (26 tests on items seeded with `seedProject`): every I/O matrix row, a DB-wide live-state snapshot around every Save (revision rows, live pointers, `first_published_at`, references, slugs, `site_state`), 20 random Saves with the live row's hash, barrier and 50-way races on a Published item, a Published item with a newer revision that is not live (Read and the 412 use the revision the pointer names), and two tests where an admin moves the live pointer (republishing a Pending item, first-publishing a Draft) while a stale Save waits on the row lock. The superseded 5.3 "non-Draft is refused with 500" test replaced by a pointer. README Project routes and the `0004` Working Copy note updated.
  - Eleven mutation checks recorded in the plan, each failing matching tests. Full local gate in CI order on PostgreSQL 18.6 and the integration suite on 17.12 passed on the final tree (301 integration tests). Remote CI runs on the PR.
  - Review loop 1 (quick and independent high-risk lenses) reverted attempt 1: its locking statement read `published_at` through a JOIN, which a `SELECT … FOR UPDATE` that waited for the lock evaluates against its pre-wait snapshot, so a stale Save racing a pointer move answered 500 (reproduced on 18.6 and 17.12). The Design Notes were amended (two statements) and attempt 1 was rebuilt with that fix, a distinct Working Copy in the Read and per-state 412 tests, a comment on the synthetic bystander references and contract doc comments. A second review round (both lenses, on the rebuilt tree) found no code defect; a test that tells the pointed-to revision from the newest one and two documentation fixes were added. Deferred to `deferred-work.md`: plan Review Triage Log rows 6, 9, 12, 20 and 22.
- **Owner**: on 2026-11-20, after the build review: accepted the implementation, the PostgreSQL 18.6 and 17.12 results, the mutation checks and the independent review findings for the PR checkpoint; decided (7) approve the stale-ETag fix (lock `content_item` for the version comparison, read the current save times in a second statement under the held lock when the ETag is stale) as an approved correction of the plan, keeping the regression tests on 17 and 18; (8) approve the comment-only clarification of `savedAt` in the contracts, with no Zod schema or shape change; (9) keep the baseline `c29ba34` and record the Story 5.5 `done` closure as the first, separate `docs(bmad)` commit of this PR; (10) replace the `deferred-work.md` pointer to a live-slot analysis the plan does not contain with a short, accurate handoff. Authorized the Story 5.6 commits, push, PR and CI; merge and `done` need separate approval after an independent GitHub review.

### 2026-11-21: Completion

- **Owner**: authorized marking Story 5.6 `done` on the recorded evidence:
  - PR #28 merged as `b9fb406` on 2026-11-20, with all seven CI jobs successful on the PR (run `44807317838`, head `3bc175a`) and on `main` (run `44808431956`).
  - The independent review, done by the Owner through direct GitHub inspection, found nothing blocking. GitHub holds no review objects for it.
  - The residual risks are accepted and documented: plan Review Triage Log rows 6, 9, 12, 20 and 22. Row 20 is resolved by Story 5.7's `discarded_at` marker.
  - The merged branch is deleted.
  - The closure rides in the Story 5.7 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.7: Discard Pending Changes with one If-Match token

### 2026-11-21: Plan decisions

- **AI proposed**: in the plan, `POST …/projects/:id/discard` reusing Save's transaction shape (one READ COMMITTED transaction, `lock_timeout`, the item row `FOR UPDATE`, ETag comparison before the state rule), one UPDATE clearing the Working Copy and raising `edit_version`; options for how a later stale write learns that the latest change was a Discard (Q1), for working-slot references with a v1 body that cannot hold any (Q2), for an `ETag` on every 412 (Q3), and for plan size (Q4).
- **Owner**: decided on 2026-11-21 (planning): (1) the Story 5.6 closure is the first, separate `docs(bmad)` commit of this branch, written only on an explicit commit request; (2) Q1 A: a nullable `content_item.discarded_at` marker in migration `0005`, set by Discard, cleared by every successful Save, with a CHECK allowing it only without a Working Copy; a stale request after a Discard gets 412 `discarded` with `savedAt = discarded_at`; Publish (9.5) never sets it; (3) Q2 A: ticket criterion 1 amended to the empty working-slot case, with a fail-closed 500 for a non-empty set and no reference grants or deletion machinery; (4) Q3 A: every 412 from Save and Discard carries the current `ETag` from the locking statement, body and contract schemas unchanged; (5) Q4 A: one high-risk plan including the property test; (6) plan finalized as `ready-for-dev`, build only after further approval.

### 2026-11-21: Discard (implementation)

- **AI proposed**:
  - Migration `0005_project_discard.sql` (column, CHECK `content_item_discarded_without_working_copy` in one `ALTER TABLE`, `GRANT UPDATE (discarded_at)`), regenerated DB types.
  - In `application/projects.ts`, Save and Discard share `lockForWrite` (lock timeout, `FOR UPDATE OF content_item` returning `edit_version`, `content_state` and `db_epoch`, epoch-then-version comparison). On a mismatch, a second statement under the lock classifies the latest change (Working Copy → `saved_elsewhere`; marker → `discarded`; else the live revision's `published_at`). The 412 carries the locked row's version as `current`.
  - `discardProject` adds the 409 state rule, a fail-closed `content_reference` working-slot check (500) and one UPDATE, then reads the item back in the same transaction. Save's UPDATE clears the marker. The HTTP `discard` handler and owner route are added, and `sendStaleWriteProblem` sets the `ETag` header.
  - New `project-discard.integration.test.ts` (27 tests, every matrix row, a Discard with a JSON content type refused by the frame, including a 4-seed × 40-step two-tab reference-model test and Discard-plus-two-Saves races in both queue orders). Four schema tests cover the CHECK for three roles and the trigger on marker writes. Existing tests change only by additive ETag assertions on 412s and the privilege and route lists. Contracts change in doc comments only; README is updated.
  - Ten mutation checks, each failing matching tests, are recorded in the plan. The full local gate in CI order passed on PostgreSQL 18.6, and the integration suite passed on 17.12 (331 integration tests). A possible pre-existing flake in a 5.6 test (random UUID segments as duplicate technologies) is noted in the plan, unconfirmed.
  - Not committed; the Story 5.6 closure commit was skipped because no commit was requested. Review loop 1 (quick and independent high-risk lenses): 12 findings, 5 patched (0005 header on expand/contract and the 9.5 mapping, README test-root and Discard body wording, a test pinning the frame refusal of a JSON-typed empty body, microsecond timestamp comparisons in the tests), 3 deferred to `deferred-work.md` (CMS must never auto-retry with a 412 ETag and must send Discard without a body; future write paths must clear the marker; the unreproduced 5.6 test failure), 4 rejected with evidence. Final tree: full gate on 18.6 (332 integration tests) and integration on 17.12 passed. Remote CI pending a PR.
- **Owner**: on 2026-11-21, after the build review, accepted the Build report for PR preparation and decided:
  - (7) accept the implementation and its deviations: the shared locking step, `0005` with its column grant and CHECK, Save clearing the marker, the fail-closed reference check, the current ETag on every 412, the renames, and the documented 422 for a JSON-typed empty body;
  - (8) replace the removed "no ETag on a 412" assertions in the 5.3 and 5.6 tests with assertions that the header equals the version stored at the rejection point, which the AI did: 15 call sites, and a mutation echoing the stale `If-Match` fails 19 tests;
  - (9) the CMS must never auto-retry with a 412's ETag, must re-read the Project and require user action, and must send Discard without a body, recorded in `deferred-work.md`;
  - (10) the unreproduced 5.6 test failure is non-blocking.

  The Owner authorized the Story 5.6 closure commit, the 5.7 commits, the push, the PR and CI. Merge and `done` need separate approval after an independent GitHub review.

### 2026-11-21: Completion

- **Owner**: authorized marking Story 5.7 `done` on the recorded evidence:
  - PR #29 merged as `a02cdf8` on 2026-11-20, with all seven CI jobs successful on the PR (run `44837750811`, head `1396b53`) and on `main` (run `44838477564`).
  - The independent review, done by the Owner through direct GitHub inspection, found nothing blocking. GitHub holds no review objects for it.
  - The residual risks are accepted and documented: plan Review Triage Log rows 4, 7 and 8, and the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249.
  - The merged branch is deleted.
  - The closure rides in the Story 5.4 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.4: Project list with Content State

### 2026-11-21: Plan decisions

- **AI proposed**: `GET …/projects` as one read-only `SELECT` returning the generated `content_state`, the current content's `title` and `savedAt`, with no migration; ordering by the PRD-H1 period rule, as the ticket's criterion 2 then said, while flagging that UX sorts the CMS List table by last saved (Q1, recommended A: keep PRD-H1); an interpretation of "newest first by period" (Q2) and of dated versus undated Projects (Q3); the Working Copy as the source of the title and period (Q4).
- **Owner**: decided on 2026-11-21 (planning): (1) the Story 5.7 closure is the first, separate `docs(bmad)` commit of this branch, on an explicit commit request; (2) Q1 B, rejecting the AI's recommendation: PRD-H1 governs the public Work index only, so the CMS list sorts by `working_saved_at DESC NULLS LAST, id DESC`, `savedAt` stays `null` without a Working Copy, and ticket criterion 2 is amended; (3) Q2 A and Q3 A approved as the Work index interpretation, handed off in `deferred-work.md` and not built here; (4) Q4 A: the title comes from the current editorial content; (5) one proportionate plan with the Work index SQL, examples and mutation checks removed; (6) plan finalized as `ready-for-dev`, build only after further approval.

### 2026-11-21: Project list (implementation)

- **AI proposed**:
  - `projectListItemSchema` and `projectListSchema` in `packages/contracts` (strict; `title` reuses the body's title schema and is optional; `savedAt` nullable), with 15 contract tests.
  - `listProjects` in `application/projects.ts`: the plan's single read-only statement over `content_item ⋈ project ⟕ live published_revision`, only the current content's `title` extracted in SQL, ordered `working_saved_at DESC NULLS LAST, id DESC`; rows mapped field by field, `content_state` parsed as stored, `savedAt` from `working_saved_at` or `null`, an unknown schema version a 500 as in Read. `GET /projects` registered as `owner` in production and `public` in the test root; route-policy list and protected count (10 → 12) updated. README "List (owner)" bullet.
  - New `project-list.integration.test.ts` (10 tests, a fresh database per test, every matrix row). Two mutation checks recorded in the plan, each failing matching tests. Full local gate in CI order on PostgreSQL 18.6 and the integration suite on 17.12 passed on the final tree (342 integration tests). Not committed during the build; the Story 5.7 closure (Commit 1) was skipped because no commit was requested. Remote CI runs on the PR. `bmad-build` quick review: one finding (the contract-test count, corrected to 15), no code defect.
- **Owner**: on 2026-11-21, after the build review, accepted the implementation, the PostgreSQL 18.6 and 17.12 results, the 15 contract and 10 integration tests, both mutation checks, the quick review and the test-count correction; the dev-only `minimatch` advisory stays acknowledged and non-blocking, with no dependency change. Authorized the Story 5.7 closure commit (committed first, as `389edff`), the Story 5.4 commits, the push, the PR and CI. Merge and `done` need separate approval after an independent GitHub review.

### 2026-11-21: Completion

- **Owner**: authorized marking Story 5.4 `done` on the recorded evidence:
  - PR #30 merged as `2403d6c` on 2026-11-21, with all seven CI jobs successful on the PR (run `44926106099`, head `d615d86`) and on `main` (run `44928728138`).
  - The independent review, done by the Owner through direct GitHub inspection, approved the PR with no blocking findings. GitHub holds no review objects for it.
  - The residual risk is accepted and documented: the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249. Nothing was deferred from review.
  - The merged branch is deleted.
  - The closure rides in the Story 5.8 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.8: Publish-readiness check for the publish tier

### 2026-11-21: Plan decisions

- **AI proposed**: one pure, synchronous domain function, `checkProjectPublishReadiness(workingCopy, schema = projectPublishSchema)`, in a new `apps/api/src/domain/publish-readiness.ts`, returning `{ ready: true }` or the schema's own issues for the existing `sendValidationProblem` 422; AC3 proven with two schema fixtures (a stricter one requiring `technologies`, and the save tier) instead of module mocking; a short 9.5 handoff in `deferred-work.md`; the Story 5.4 closure as the first, separate `docs(bmad)` commit.
- **Owner**: decided on 2026-11-21. At invocation: (1) the Story 5.4 closure is approved as the first, separate `docs(bmad)` commit on this story's branch, written only after an explicit commit authorization; (2) scope: no Publish endpoint, Published Revision, lifecycle transition, NDA authorization or confirmation, CMS UI, migration, infrastructure or new schema rule. At plan review: (3) the optional schema parameter is approved as the minimal test seam, with `projectPublishSchema` as the production default and no validator framework, dependency injection or test-only branching; (4) every publish-tier rule comes from the supplied schema, with no duplicated checks and no HTTP, PostgreSQL or authentication dependency; (5) the two AC3 fixtures are approved; (6) the Epic 9 boundary holds, with the handoff stating version check, then readiness on the locked Working Copy, then further business rules; (7) plan approved as `ready-for-dev`, Build and commits only after separate authorization.

### 2026-11-21: Publish-readiness check (implementation)

- **AI proposed**:
  - `apps/api/src/domain/publish-readiness.ts` (the first module in `src/domain/`): `checkProjectPublishReadiness(workingCopy, schema = projectPublishSchema)` runs `schema.safeParse` and returns `{ ready: true }` or `{ ready: false, issues }` with each Zod issue's `path` and `message` only; `ReadinessIssue` mirrors the adapter's `ValidationIssue` structurally. No rule of its own, no HTTP, database or authentication import, no caller.
  - `publish-readiness.test.ts` (19 tests): every matrix row, AC1 as `it.each` over the `publish: "required"` fields of `PROJECT_FIELDS`, the result shape against `projectPublishSchema`'s own issues, input immutability, and `validationProblemBody(issues)` parsed with `problemDocumentSchema` and `fieldErrorSchema`. AC3 with the two approved fixtures (a stricter schema requiring `technologies`; the save tier). Two mutation checks recorded in the plan (ignoring the `schema` argument: 2 failing tests; own English-field checks: 6).
  - Not named in the plan's Code Map: a `boundaries/apps/api/domain` ESLint block (`no-restricted-imports`: the static imports of non-test domain files may name only `@portfolio/contracts`, `./…` and `#api/domain/…`, never a `..` segment; dynamic `import()` and `require()` are not covered), because the second acceptance criterion names `pnpm lint` as its check and no existing rule restricted imports inside `apps/api`. Checked by adding Fastify, Kysely, `#api/adapters/…` and `../server.js` imports (4 errors) and, after the review patch, `./../adapters/…` and `#api/domain/../…` imports (2 errors), restoring the file each time.
  - The 9.5 handoff in `deferred-work.md` (Decision 6). Full local gate in CI order on PostgreSQL 18.6 and the integration suite on 17.12 passed on the final tree. Not committed; the Story 5.4 closure (Commit 1) stays reserved for the first authorized commit.
- **Owner**: on 2026-11-22, after the build review: (8) accepted the implementation as built (delegation to the supplied schema, `{ ready: true }` or `{ ready: false, issues }` with paths and messages unchanged, no mutation, no Fastify, PostgreSQL, HTTP or authentication dependency, no production caller yet), the 19 unit tests, both AC3 fixtures, both mutation checks, the review fixes, the local gate and the PostgreSQL 18 and 17 results; (9) accepted the `apps/api/src/domain` ESLint boundary rule as a justified deviation, kept narrow (static imports, `@portfolio/contracts` allowed, no `..` escape), with the dynamic `import()`/`require()` gap accepted as non-blocking and no expansion for hypothetical bypasses; (10) asked for the plan-decisions entry above to use the plan's decision numbers and to include invocation Decision 2, done before commit. The dev-only `minimatch` advisory stays acknowledged and non-blocking. Authorized the Story 5.4 closure commit (committed first, as `83ab6de`), the Story 5.8 commits, the push, the PR and CI. Merge and `done` need separate approval after an independent GitHub review.

### 2026-11-22: Completion

- **Owner**: authorized marking Story 5.8 `done` on the recorded evidence:
  - PR #31 merged as `04e7c16` on 2026-11-21, with all seven CI jobs successful on the PR (run `44955306055`, head `410412a`) and on `main` (run `44955939226`).
  - The independent review, done by the Owner through direct GitHub inspection, approved the PR with no blocking findings. GitHub holds no review objects for it.
  - The residual risks are accepted and documented: the pre-existing dev-only `minimatch` advisory GHSA-g3hv-75wg-m249 and the domain ESLint rule's dynamic `import()`/`require()` gap (Decision 9). Nothing was deferred from review.
  - The merged branch is deleted.
  - The closure rides in the Story 5.9 PR as its own commit, as the CLAUDE.md Branches rule allows. The implementation entry above keeps its recorded status. Owner effort hours: not reported.

## Story 5.9: Refactor sweep

### 2026-11-22: Plan decisions

- **AI proposed**: a documentation-only sweep. The audit of every deferred or Owner-raised Epic 5 finding found 12 already resolved, 14 intentionally deferred with an owner or a revisit trigger, no actionable production-code defect and no unresolved requirement gap. Three README corrections (`apps/api/src/domain/` and its static-import boundary, the pg-pool saturation limit, "Queries use Kysely"); a short `deferred-work.md` section with only the new ownership facts; the full CI-order gate on PostgreSQL 18 and the integration suite on 17; the Story 5.8 closure as the first, separate `docs(bmad)` commit.
- **Owner**: decided on 2026-11-22. At invocation: (1) the Story 5.8 `done` closure is approved as the first, separate `docs(bmad)` commit of this story's PR, written only after an explicit commit authorization (PR #31, merge `04e7c16`, post-merge run `44955939226`); (2) scope: no endpoint, feature, lifecycle behaviour, migration, infrastructure change, broad refactor, abstraction, test framework or new documentation process. At plan review: (3) one complete plan; `deferred-work.md` records only new dispositions, ownership clarifications and handoffs; (4) the pg-pool acquire timeout (some requests may get 500 rather than a retryable 503 under artificial pool saturation) is accepted as a documented, non-blocking limitation, with no new story, no contract or error-mapping change, and a revisit trigger for real load or concurrent-session behaviour; a connection pooler is not assumed to fix it; (5) the three README corrections are approved, with no code, contract, migration, dependency or test change unless a concrete defect appears; (6) Story 4.5 is the proposed owner of Epic 5's staging smoke verification, recorded through the existing handoff convention, and the external staging gate is not claimed as passed. Plan approved as `ready-for-dev`, with risk `low` and the full route. Build, commits, push and PR need separate authorization.

### 2026-11-22: Refactor sweep (implementation)

- **AI proposed**:
  - `README.md`, the three approved corrections (Decision 5): an API **Domain core** bullet (`apps/api/src/domain/` and its static-import boundary, with the dynamic `import()`/`require()` gap stated); the pg-pool acquire limit in API **Known limits** (some requests may get 500 `internal_error` rather than a retryable 503, nothing is written, accepted and non-blocking; neither pg-pool's acquire error, raised when every pool slot stays taken by busy or still-connecting clients, nor its new-connection timeout error carries a SQLSTATE or is a lock wait, so neither is mapped to `lock_timeout`, never by message text); "Queries use Kysely".
  - `deferred-work.md`: `## Story 5.9 (Refactor sweep)` with four new facts only (Decision 3): D3 owner 9.5; D13 proposed owner 4.5, the PO links it, the external staging gate has not run (Decision 6); D15 accepted limitation with its revisit trigger, a pooler is not a fix (Decision 4); R10 the Story 1.7 handoff resolved by `0003`/`0004`.
  - No change under `apps/`, `packages/` or `apps/api/migrations/`, and no test. Full local gate in CI order on PostgreSQL 18.6 and the integration suite on 17.12 (342 tests) passed on the final tree. Not committed: no commit was requested, so the Story 5.8 closure (Commit 1) stays reserved for the first authorized commit.
- **Owner**: on 2026-11-22, after the build review: (7) accepted the documentation-only implementation (the three README corrections, the four `deferred-work.md` entries, the inventory of 12 resolved and 14 intentionally deferred findings, no actionable production-code defect, no unresolved requirement gap, no runtime, contract, migration, test, dependency or infrastructure change), the local verification on PostgreSQL 18.6 and 17.12, and the seven quick-review fixes, including the distinction between pg-pool acquire timeouts, connection failures and PostgreSQL lock timeouts; (8) changed AC1's wording to "every finding is either resolved, explicitly accepted with a documented rationale, or deferred with a named owner or revisit trigger", with no artificial owner or trigger for the accepted findings R8, R9 and R11. The dev-only `minimatch` advisory stays acknowledged and non-blocking. Authorized the Story 5.8 closure commit, the Story 5.9 commits, the push, the PR and CI. Merge and `done` need separate approval after an independent GitHub review.

### 2026-11-26: Completion

- **Owner**: authorized the Story 5.9 closure on the recorded evidence (the Story 2.1 post-review instruction, 2026-11-26):
  - PR #32 merged as `fd7a74e` on 2026-11-21, with all seven CI jobs successful on the PR (run `44959889320`, head `c0f526e`) and on `main` (run `44960335549`).
  - The independent review, done by the Owner through direct GitHub inspection, approved the PR with no blocking findings. GitHub holds no review objects for it.
  - The residual risks and deferrals are accepted and documented: the dev-only `minimatch` advisory, the accepted findings R8, R9 and R11, and the 14 deferred findings with their owners or revisit triggers (Decisions 7 and 8).
  - The merged branch is deleted.
  - The closure rides in the Story 2.1 PR as its own first commit, as the CLAUDE.md Branches rule allows. Epic 5's status is unchanged; its recording stays a separate Owner decision. Owner effort hours: not reported.

## Spike 2.1: V1 host capabilities

### 2026-11-24: Plan decisions

- **AI proposed**: 2.1 V1 as the next ticket. It is the only ready ticket on the critical path to staging (V1 → V2 and V3 → 2.11 → epic 4), with 9.5 and 3.1 as alternatives. A plan that keeps the ticket's ACs, Rules and 12 h cap. A disposable Next.js 16.4.5 fixture site in `evidence/v1-harness/` (the SP-F4a precedent; a top-level `spikes/` folder would fail CI lint and format). Elimination per static host with the rejection steps first: no-account CSP work, then Netlify Free, then Cloudflare Pages, then steps 3–7 on survivors only, then Neon step 8, then step 9 per stack. VERIFIED, DOC and NOT RUN evidence labels, with redaction of every account, site and deployment identifier. Provider research (read 2026-11-24, documentation only): no V1 check needs Render Starter; Cloud Run needs a billing account even on its free tier; Cloudflare Zero Trust may ask for a card (unconfirmed); Neon Free keeps 6 h of point-in-time history. Four open questions on payment methods, Render, Cloud Run and the Cloudflare product.
- **Owner**: decided on 2026-11-24. Selected Spike 2.1 V1 as the next task. At plan review: (plan size) keep one plan of about 2,900 tokens, no split; (Q1) no payment method, billing account, subscription or usage-based spend; a provider that asks for one stops at that step pending a separate Owner Decision, and no paid service is substituted; (Q2) Render is documentation-only in V1, its experiments belong to V3; (Q3) Cloud Run is documentation-only, with no billing account and no deployment; (Q4) Cloudflare Pages first, with Workers Static Assets only if Pages fails the historical-URL or removal gate and a documented normal Workers capability addresses that exact failure, inside the cap, inheriting no Pages result. Clarifications: Netlify private visibility counts only when the real permanent deploy URLs are refused unauthenticated; Neon's actual retention, recovery and any NFR-REL-3 gap are recorded, and neither the 6 h window nor a daily dump is assumed sufficient without evidence, with no backup system built; the static-host verdict stays separate from the host-stack verdict, untested API-host requirements are never verified, and the V3 requirements are listed; documentation, local harness and real-provider results stay distinct, and a local CSP pass is not a host-delivered pass. Risk stays `high` and HITL unchanged. Plan approved as `ready-for-dev`. The spike, provider contact, accounts, commits, push and PR need separate authorization; `gate_status` stays pending.

### 2026-11-24 to 2026-11-26: Spike run, verdict and cleanup

- **AI proposed**:
  - Harness and phases: the disposable harness (fixture, CSP generator and 3-engine spec, Netlify and Cloudflare drivers, redacted probe, 1 s watcher, HTML byte comparison), and each provider phase announced before it ran. Every result is labelled VERIFIED, LOCAL, DOC or NOT RUN.
  - Netlify: passed steps 1–7 with caveats, but injects a `<head>` comment that breaks React hydration (#418) and the pre-paint theme.
  - Cloudflare Pages:
    - wrangler now delegates project creation to Workers;
    - old deployment URLs stay public until deleted, and API deletion makes them 404 (two networks);
    - "Restrict previews" puts every deployment URL, including historical production, behind Access;
    - whole-site and path restriction work by adding destinations to that application;
    - HTML is served unmodified.
    - **Removal by deployment fails:** edge "Asset retention" keeps removed files public for up to a week, with no `pages.dev` purge. The run stopped under the elimination rules and presented the options without a workaround.
  - Option B (early meta CSP) proposed. An acceptance-criteria reconciliation with follow-ups mapped to existing tickets. A cleanup scope.
- **Owner**: decided:
  - (1) Netlify's missing single-path dashboard restriction is an accepted limitation.
  - (2–3) Netlify steps 3–7 approved.
  - (4) Netlify Free on the default hostname rejected for the host HTML modification; no workaround.
  - (5) Cloudflare's classic Pages project created in the dashboard instead of through the hidden `--force`.
  - (6) Cloudflare step 1 accepted as passed by deletion, with deletion as a mandatory publishing step.
  - (7) A scoped exception to Q1: a payment method added for Zero Trust Free ($0) only. Then authorized Access experiments A–D one at a time, each confirmed before any save and restored after.
  - (8–9) Stopped the provider comparison and selected Cloudflare Pages with Zero Trust Free despite the VERIFIED removal failure: asset retention accepted for ordinary content, the failure kept as FAILED, the AD-12/AD-23 deviation recorded explicitly, and NDA-safe removal a mandatory follow-up.
  - Rollback, the host CSP, Neon backup and restore, and the API host deferred to existing tickets, not passed or selected.
  - Authorized cleanup:
    - the Pages project deleted through the API, and the old token rejected with 401;
    - no test Access application or token remains;
    - account and Zero Trust Free kept.
  - Dated the V1 verdict on 2026-11-26.
  - After the BMAD Review (10 findings: documentation and harness patches, no loopback), authorized the post-review Git flow: the Story 5.9 closure as its own first commit (`5b9f843`), then this spike's commit, push, PR and CI. Story 2.1 stays `built` and `gate_status` stays `pending` until merge and post-merge verification; merge and `done` need separate approval.
  - Owner effort hours: not reported.

### 2026-11-26: Completion

- **Owner**: authorized marking Spike 2.1 `done` on the recorded evidence:
  - PR #33 merged as `f9adece` on 2026-11-25, with all seven CI jobs successful on the PR (run `45715024108`, head `a37d3b1`) and on `main` (run `45715684947`).
  - The BMAD Review (quick lens, 10 findings patched, none blocking) was accepted by the Owner, who approved the merge after reviewing the final checkpoint. GitHub holds no review objects for it.
  - The V1 `gate_status` stays `pending`: the full hosting stack is not validated. Preserved:
    - the dated Cloudflare Pages with Zero Trust Free selection;
    - the accepted AD-12/AD-23 deviation (removal by deployment FAILED);
    - the mandatory NDA-safe publishing follow-ups;
    - the deferrals to existing tickets.
  - The merged branch is deleted.
  - The closure rides in the next authorized story PR as its own first commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Story 6.5: Complete Project page composition

### 2026-11-27: Plan decisions

- **AI proposed**: a plan for the complete Engineered Megastructure V2 Project page in `packages/public-ui`: header › level nav › slim title band with the H1 › summary › role › key outcomes as V2 sections › footer. Internal links come only from an app-supplied addressing function applied to `RouteRef`s (AD-24). A second fixture Project fills every field and carries hostile rich text, to prove order, safety, canonical links and accessibility. One `react/no-danger` ESLint rule guards the public units. The plan raised open questions on the route to related content, the field set, links in rich text and the plan size.
- **Owner**: decided on 2026-11-27:
  - (1, 1A) The level nav is "L0 Home › L2 ‹title›" now; the deferred Work index story adds the Work cell. Home resolves through the site's addressing function to `/` until 6.6 serves `/en/`, the one recorded interim exception, which 6.6 removes.
  - (2, 2A) "Every field" means the EXPERIENCE.md MVP field set: title, summary, role and key outcomes. Evidence Label, technologies and period stay Launch (FR-8, FR-9).
  - (3, 3A) The MVP schema has no link nodes (AD-18 R5), so criterion 2 means link-like text never becomes a link. The render-time scheme recheck lands with the story that adds link nodes, recorded in `deferred-work.md`; no helper is added now.
  - (4) The plan stays whole, above the 1600-token guideline.
  - (5) 6.5 delivers the complete V2 page language (level nav, slim band, V2 section headers and reading measure), focused, with no unnecessary abstractions or tooling, not a repeat of the tracer.

### 2026-11-27: Complete Project page composition (implementation)

- **AI proposed**:
  - `LevelNav` in `packages/public-ui` (breadcrumb `nav` › `ol`, `aria-current="page"`, decorative L-codes, key, "‹" and five-cell scale `aria-hidden`, compact form below `bp-medium`, no truncation), a `slim` `TitleBand` variant with the H1 in `display-title`, and `ProjectPage` composed as level nav › slim band › §01–§03 V2 sections at the reading measure.
  - `siteRouteHref` in `apps/site/app/site-addressing.ts`: `routePath` for every kind, `/` for `home` (Decision 1 interim), with a unit test over every route kind; the level-nav labels in `site-identity.ts`.
  - The fixture `fixture-complete-project` (every field, end-dated period, 200-code-point title with a long word, empty paragraphs, the matrix's hostile strings).
  - `react/no-danger` for `PUBLIC_UNITS` with `customComponentNames: ["*"]`: the default options did not fire on the polymorphic `<Text>` in `TitleBand` (probe verified, then reverted).
  - E2E over both Projects (order, breadcrumb semantics, hrefs, inert and escaped hostile text, keyboard focus ring, reflow at 320 and 640, JavaScript disabled); the reflow and Tab helpers moved to `e2e/support/`; three `deferred-work.md` entries.
- **Owner**: on 2026-11-27, approved the shipped-build visuals (criterion 5). The Owner reviewed the Chromium and WebKit screenshots against the V2 reference frames, including the mobile, zoom and stress-test cases, and required no visual changes. The Owner also authorized two separate commits, the Story 2.1 closure first and then Story 6.5, and asked to stop before push and PR. Owner effort hours: not reported.

### 2026-11-27: Completion

- **Owner**: authorized marking Story 6.5 `done` on the recorded evidence:
  - The Owner gave visual approval (criterion 5) on 2026-11-27, before any Git stage.
  - PR #34 merged as `b596dc8` on 2026-11-27, with all seven CI jobs successful on the PR (run `46059365854`, head `b695d28`) and on `main` (run `46060421725`).
  - The bmad-build review (quick lens, 4 findings: 3 patched, 1 rejected, no loopback) is recorded in the plan. GitHub holds no review objects for it.
  - `main` has no branch protection available on the repository's current plan, so no protection property is claimed.
  - The merged branch is deleted.
  - The closure rides in the next authorized story PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Spike 6.3: SP-F3 theme and locale head scripts

### 2026-11-27: Plan decisions

- **AI proposed**: a LOCAL spike on the real `apps/site` export, through a disposable head-script patch kept in the harness, served by V1's policy builder and local server. Playwright runs it on Chromium, Firefox and WebKit, under option B and a no-CSP control. A missing FCP is never a pass, and `apps/` and `packages/` stay unchanged. The matrix covers:
  - stored and system theme;
  - invalid and unavailable storage;
  - the stored-`uk` redirect from `/`, with a paint-probe positive control;
  - explicit locale URLs and the 404 body.
- **Owner**: decided on 2026-11-27 (plan Owner Decisions):
  - (1) Option B plus a no-CSP control; A and C not re-run. B stays a candidate, approval belongs to 2.11, and real-host verification (4.4, 9.17, 9.13) and the full V1 gate stay pending.
  - (2) Preference storage: `localStorage`, one theme key and one locale key, allowlisted values only, no cookie unless L2 is triggered.
  - (3) The target is the real export through a disposable patch; product code unchanged.
  - (4) AC 1 is measured by Paint Timing FCP and script timestamps, plus the `/` document's paint entries at `pagehide`. A "hard reload" is a fresh context with a stored `storageState`, then `page.reload()`. No traces or video.
  - (5) The plan stays whole.

### 2026-11-27: Spike run, verdict and closure

- **AI proposed**:
  - The harness: `head-scripts.patch`, `prepare.mjs`, the 3-engine spec and `report.mjs`. The run: 60 rows, 55 pass, 5 fail, 0 inconclusive; both scripts ran before FCP on 66 of 66 loads, and the stored-`uk` redirect showed no paint entry for `/`.
  - Two deviations on the `/x` 404 body, recorded as FAILED:
    - D1: Next's default not-found page has inline styles that B's `style-src 'self'` blocks;
    - D2: Chromium and WebKit log the document's own 404 status as a console error.
  - After the BMAD Review (quick lens: 5 findings, 3 patched with a full rerun, 2 rejected, no loopback), proposed accepting the verdict, the storage decision and B as a candidate.
  - A FP/FCP distinction in the evidence. A two-commit split: the Story 6.5 closure (`c0d2435`) first, then this spike (`428740c`).
- **Owner**: decided on 2026-11-27:
  - Required the evidence to separate first paint from FCP before the verdict was recorded. Execution before FCP is shown on all three engines. Execution before FP and the absence of a visual flash are not established, and no FP criterion is claimed where FP is unavailable.
  - Accepted the verdict with the documented evidence limitations.
  - D1 approved: 6.6's localized not-found pages use no inline styles, and the CSP is not weakened for Next's default 404 page.
  - D2 approved: permanent tests may exclude only the browser console message tied to the main document's intentional HTTP 404, in that test scenario. Resource-loading errors, CSP violations, hydration errors and other runtime errors remain failures.
  - Preference storage approved as proposed.
  - B stays a candidate, the V1 gate stays pending, and AD-17 and AD-19 are unchanged for now, with no architecture workflow started.
  - Approved the commits, push, PR #35 and its merge. Deferred this contribution-log entry to the `done` closure.
  - Owner effort hours: not reported.

### 2026-11-27: Completion

- **Owner**: authorized marking Spike 6.3 `done` on the recorded evidence:
  - PR #35 merged as `4897da1` on 2026-11-27, pinned to head `428740c`. All seven CI jobs were successful on the PR (run `46071579898`) and on `main` (run `46072271505`).
  - The BMAD Review is recorded in the plan. GitHub holds no review objects for it.
  - Preserved:
    - the accepted verdict and every evidence limitation (LOCAL only; before FP and no visual flash not established);
    - D1 and D2;
    - the `localStorage` decision;
    - option B as a candidate;
    - the V1 `gate_status` pending;
    - AD-17 and AD-19 unchanged.
  - The merged branch is deleted.
  - The closure rides in the next authorized story PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Story 6.6: Locale routing L1 and localized not-found pages

### 2026-11-28: Plan decisions

- **AI proposed**: a plan with these parts:
  - locale-prefixed static routes under an `app/[locale]/` root layout, with per-page `lang` and typed per-locale dictionaries (no i18n library);
  - a separate locale-less root for `/`, which serves English, declares `/en/` canonical and carries SP-F3's locale head script;
  - per-locale not-found bodies, moved to `404.html`, `en/404.html` and `uk/404.html` after the build;
  - the permanent SP-7 suite on three engines, run against the export under local host-rule and option-B CSP emulation;
  - open questions on the theme script, Ukrainian Project routes, Ukrainian copy, locale-less URLs, test serving, architecture updates, paint evidence, plan size, the layout spike and the default `/` behaviour.
- **Owner**: decided on 2026-11-28 (plan Owner Decisions):
  - (1) The theme head script is deferred to epic 17.
  - (2) Every Project is built in both locales from `locales[locale]`; English content on `/uk/` carries `lang="en"`, and the Fallback notice stays in 6.7.
  - (3) The Ukrainian copy was approved as listed in the plan.
  - (4) Locale-less URLs: `/` only; every other locale-less path gets the root English 404.
  - (5) One minimal test-only Node server over an option-B copy of `out/`.
  - (6) No spine edit during implementation. One narrow `bmad-architecture` reference update at closure.
  - (7) The SP-F3 `pagehide` Paint Timing probe with its positive control is the paint evidence; no trace files.
  - (8) The plan stays whole.
  - (9) The two-root layout is validated first on Next 16.4.5, with no experimental flag, upgrade or spike without approval.
  - (10) Option A: `/` renders English in place; only a valid stored `uk` redirects early to `/uk/`.

### 2026-11-28: Locale routing and localized not-found pages (implementation)

- **AI proposed**:
  - **Layout check:** the two-root layout (`app/[locale]/`, `app/(locale-less)/`, no `app/layout.tsx`), validated to export on Next 16.4.5 with no flag.
  - **Shared shell and strings:** `site-document.tsx`, `route-locale.ts` and `dictionaries.ts`. `site-identity.ts` keeps only locale-independent identity. The 6.5 `home → /` interim is removed.
  - **Locale script:** the constant `locale-head-script.ts`, with a `node:vm` matrix test. It is the first inline script in `<head>` of `/`, after Next's own tags, the order SP-F3 tested.
  - **Not-found bodies:** `scripts/finalize-export.mjs` moves them into place and deletes Next's default 404 routes.
  - **public-ui:** a new `NotFoundPage`; a content `lang` on `ProjectPage`, `TitleBand` and `LevelNav`; the existing `-uk` hero tokens under `:lang(uk)`.
  - **Fixture:** `fixture-bilingual-project` with real Ukrainian content.
  - **Test server:** `e2e/support/static-host.mjs` and `csp-emulation.mjs` port V1's logic and replace the Python server.
  - **New tests:** CSP-violation capture and a not-found health check that ignores only the D2 message. The SP-7 suite (`locale-routing.spec.ts`) and `not-found.spec.ts` are new.
  - **Two test adaptations:** the text-spacing test uses `bypassCSP`, and the Firefox no-JS row runs without stored `uk` because Playwright hangs when seeding storage into a JS-disabled Firefox context.
  - **bmad-build review:** quick lens, 7 findings.
    - Patched: the README, the `SiteDocument` comment, and `finalize-export.mjs`, which now deletes `out/` on failure and has a new build test.
    - Deferred: real-host 404 behaviour (4.4, 9.17, 9.13).
    - Rejected: one finding.
    - Taken to the Owner: three findings, including this log entry.
  - **Regression check:** English pages are pixel-identical to `main` on Chromium and WebKit.
- **Owner**: on 2026-11-28:
  - Granted visual approval (criterion 3) for the Ukrainian pages and responsive layouts as implemented, with no typography, design or word-wrapping change, before any Git stage.
  - An independent technical review found no blocking defects.
  - Accepted the head-script position and asked that the code comments match the actual placement and the pre-content execution requirement (done).
  - Accepted the Firefox no-JS storage-seeding limitation, with no workaround.
  - Kept the existing hydration test helper.
  - Required the SP-7 evidence to keep the Paint Timing limitations, including paint entries that may go unreported before unload (done).
  - Authorized the Spike 6.3 closure commit, this commit, the push, the PR and CI verification, and asked to stop before merge.
  - Story 6.6 stays `built`. Owner effort hours: not reported.

### 2026-11-28: Completion

- **Owner**: authorized marking Story 6.6 `done` on the recorded evidence:
  - The Owner gave visual approval (criterion 3) on 2026-11-28, before any Git stage. An independent external technical review found no blocking defects.
  - PR #36 merged as `87a884d` on 2026-11-28, pinned to head `2a1f116`. All seven CI jobs were successful on the PR (run `46086447108`) and on `main` (run `46087098594`).
  - The bmad-build review (quick lens, 7 findings: 3 patched, 1 deferred, 1 rejected, 2 accepted by the Owner, no loopback) is recorded in the plan. GitHub holds no review objects for it.
  - `main` has no branch protection available on the repository's current plan, so no protection property is claimed.
  - The merged branch is deleted.
  - Per Owner Decision 6, one narrow `bmad-architecture` reference update recorded AD-19 Results notes: SP-F3's AD-19 part and SP-7's LOCAL result, with their evidence limits. It also synchronized the SP-7 gate row and the status lines. There was no rule change and no broad review, and AD-17 is unchanged.
  - Preserved:
    - LOCAL evidence only;
    - the Paint Timing limits;
    - the Firefox no-JS limitation;
    - option B as a candidate;
    - the V1 `gate_status` pending.
  - The closure and the architecture update ride in the next authorized story PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Story 6.7: Language Switch and English Fallback

### 2026-11-28: Plan decisions

- **AI proposed**: a plan for a header Language Switch to the same item in the other Locale, persistence of an explicit choice in the SP-F3/6.6 `locale` key, and DESIGN's whole-item English Fallback notice on fallback Project pages, with open questions on persistence, not-found targets, mobile placement, notice placement, the VoiceOver check, copy, header structure and plan size.
- **Owner**: decided on 2026-11-28 (plan Owner Decisions):
  - (1) Persistence through an `apps/site` client island that renders nothing, with one delegated `click` listener; public-ui stays Server Components only and the bundle allowlist is unchanged.
  - (2) On not-found pages the switch links to the other Locale's Homepage.
  - (3) Mobile placement at the end of header row 2; the visual review looks closely at that row while Work, Profile and Theme are absent.
  - (4) The notice directly under the slim title band, first in the content column, at the reading measure.
  - (5) The Owner runs a five-step VoiceOver and Safari script that Claude provides; Claude records the observations.
  - (6) Copy approved: the notice, the tokens EN and УКР, and the names "УКР — Українська версія" and "EN — English version".
  - (7) `SiteHeader` stays the single header; pages pass only the switch target through one app wrapper, with no client-side route detection.
  - (8) The plan stays whole.

### 2026-11-28: Language Switch and English Fallback (implementation)

- **AI proposed**:
  - **Header in pages:** `apps/site/app/site-header.tsx` (`SitePageHeader`) is the one wrapper around `SiteHeader`, rendered first by each page with its `RouteRef` target; `SiteDocument` keeps the skip link, footer, `lang` and fonts and mounts the island.
  - **Targets:** Projects use the render model's `locales[other].route` (checked like the page's own route); the Homepages, `/` and the not-found bodies use the other Locale's Homepage. `otherLocale` is in `route-locale.ts`.
  - **public-ui:** an optional `languageSwitch` on `SiteHeader` (a native link with `hreflang`, `lang`, the visible token and a visually hidden name suffix, `data-language-switch`), at the end of mobile row 2 and 8px after Contact from `bp-medium`; a new `LanguageAvailabilityIndicator` (whole-item notice form only) and an optional `languageNotice` on `ProjectPage`.
  - **Island:** `locale-choice.tsx` with a pure `isPlainActivation` check and a guarded write of `en`/`uk` from `hreflang`; it imports only React, the storage-key constant and the type-only `Locale`.
  - **Strings:** `languageSwitch` per Locale and the uk-only `englishFallbackNotice`; a fallback page in a Locale without a notice string throws at build time.
  - **Tests:** dictionary and `isPlainActivation` unit tests; the new `language-switch.spec.ts`; SP-7 rows in `locale-routing.spec.ts` (remembered, switch back, keyboard Enter, modified click with a positive control, unavailable storage, JS disabled); the notice and never-empty checks in `project-page.spec.ts`, replacing the 6.6 "no notice" assertion. Specs wait for the island through a probe click whose navigation is cancelled, so no row races hydration.
  - **bmad-build review:** quick lens, 7 findings.
    - Patched: the `ProjectPage` doc comment, and the notice's reading-measure and column assertions.
    - Rejected: five, two of them the pending Owner checkpoints. Three were raised with the Owner: closure staging, a latent overlap between the switch and page cells in mobile row 2, and the Chromium regression differences below 720px.
  - **Regression check:** English `main` and footers match an `87a884d` build at 1280px. Footers match everywhere. Below 720px the new 48px header row moves `main`; Chromium matches once that shift is offset.
- **Owner**: `accepted`, on 2026-11-28:
  - Granted visual approval before any Git stage.
  - Ran the Safari VoiceOver check and reported that content, the switch links and the fallback notice are generally announced correctly, with Ukrainian and English speech switching appropriately. "GitHub" and "LinkedIn" are spoken with the Ukrainian voice on Ukrainian pages; this was accepted as non-blocking, with no change.
  - An independent technical and visual review found no blocking defects.
  - Accepted the mobile header composition, the expected 48px mobile content displacement and all documented limitations. No further code or design changes.
  - Authorized the Story 6.6 closure commit, this commit, the push, the PR and CI verification, and asked to stop before merge.
  - Story 6.7 stays `built`. Owner effort hours: not reported.

### 2026-11-28: Completion

- **Owner**: authorized marking Story 6.7 `done` on the recorded evidence:
  - The Owner gave visual approval (criterion 4) on 2026-11-28, before any Git stage. It accepted the mobile header composition, the expected 48px mobile content displacement and all documented limitations.
  - The Owner ran the Safari VoiceOver check (criterion 3) on 2026-11-28. Content, the switch links and the fallback notice are generally announced correctly, with Ukrainian and English speech switching appropriately. "GitHub" and "LinkedIn" are spoken with the Ukrainian voice on Ukrainian pages; this was accepted as non-blocking, with no change. Only this qualitative report is recorded.
  - An independent technical and visual review found no blocking defects.
  - PR #37 merged as `cbd53e5` on 2026-11-28, pinned to head `2baffb0`. It carried the Story 6.6 closure (`fb2cb85`, byte-identical to the approved snapshot) and the story (`2baffb0`). All seven CI jobs were successful on the PR (run `46184112230`) and on `main` (run `46185280495`).
  - The bmad-build review (quick lens, 7 findings: 2 patched, 5 rejected with three raised with the Owner, no loopback) is recorded in the plan. GitHub holds no review objects for it.
  - `main` has no branch protection, so no protection property is claimed.
  - The merged branch is deleted.
  - Preserved:
    - LOCAL evidence only (4.4, 9.17, 9.13);
    - option B as a candidate;
    - the V1 `gate_status` pending;
    - no visual no-flash claim;
    - the PRD-H8 no-JavaScript limitation;
    - the regression record as measured;
    - the latent row-2 overlap with future page cells.
  - No architecture change.
  - The closure rides in the next authorized story PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Spike 6.8: SP-F2 initial JS and lab metrics

### 2026-11-28: Plan decisions

- **AI proposed**: a LOCAL lab spike on the real `apps/site` export, served by the unchanged option-B static host behind a disposable gzip proxy. It measures initial JS in three separate size classes, attributes it approximately to the framework, the application and `LocaleChoice` through Next's analyzer, reports font loading, and proposes a Launch JS budget for the Owner's dated verdict.
- **Owner**: decided on 2026-11-28 (plan Owner Decisions 1–7):
  - (1) A disposable Node-only gzip proxy that preserves status, headers and host rules.
  - (2) gzip level 6 on the wire and for the budget; KB means KiB; gzip-9 and brotli-11 shown offline.
  - (3) The framework baseline is the framework share of the real export, with no empty-app build.
  - (4) 5 URLs × 5 cold runs.
  - (5) `pnpm dlx lighthouse@13.6.0` driving Playwright's `chromium-1254`, with no repo dependency.
  - (6) One cohesive plan.
  - (7) Size classes never mixed, attribution approximate, the budget a proposal, every run cold, the full setup recorded, scores and fonts reported only.
  - Approved the plan and stopped before Build.

### 2026-11-28: Spike run, verdict and merge

- **AI proposed**:
  - The harness (`proxy.mjs`, `run.mjs`, `report.mjs`) and the trimmed `results.json`.
  - The run: 25/25 clean cold runs, proxy fidelity pass, NFR-PERF-1 medians within target, NFR-PERF-3 pass.
    - Initial external JS: 137,532 B transferred, 135,668 B estimated gzip-6.
    - ≈ 99.5 % framework (approximate); `LocaleChoice` 433 B.
  - Findings: the `/favicon.ico` 404 console error and intermittent font-swap CLS below 0.1.
  - After the BMAD Review (quick lens: 9 findings triaged as 10 rows, 7 patched, 2 rejected, 1 intent gap on the NFR-PERF-1 lab profile), proposed accepting the result with limitations.
  - The Launch budget as the plan's transferred derivation, ≤ 162,389 B transferred, with ≤ 160,835 B offline gzip-6 as an alternative.
  - A two-commit split: the Story 6.7 closure (`ee9033c`) first, then this spike (`dd73083`).
- **Owner**: decided on 2026-11-28:
  - Accepted the verdict with the documented limitations, as LOCAL lab evidence only. No real-host or field verification is claimed.
  - **Changed the budget basis.** The Owner approved the alternative: Launch-only ≤ 160,835 B, offline gzip-6 (framework baseline 135,235 B + 25 KiB; headroom 25,167 B).
    - It explicitly supersedes the transferred-byte method.
    - Transferred, brotli and inline sizes are reported separately.
    - Attribution limits are documented.
    - The baseline is reviewed after Next.js or React upgrades.
    - No CI gate now.
  - Resolved the intent gap: the Lighthouse mobile profile is recorded as the proposed NFR-PERF-1 / OQ-3 lab profile. OQ-3 stays open, and no real-device equivalence is claimed.
  - Assigned the favicon fix to Story 6.9 Refactor sweep, following the existing MC visual identity.
  - Before finalizing, required the FCP and main-thread breakdown from the existing data and a reconciled review count, with no rerun.
  - Kept AD-17, option B and V1 unchanged at the verdict. No font, framework, dependency or production change.
  - Approved the commits, push, PR #38 and its merge. Deferred this contribution-log entry, the Completion block, the epic Notes update and the AD-17 reference update to the `done` closure.
  - Owner effort hours: not reported.

### 2026-11-28: Completion

- **Owner**: authorized marking Spike 6.8 `done` on the recorded evidence:
  - PR #38 merged as `85844ac` on 2026-11-28, pinned to head `dd73083`. All seven CI jobs were successful on the PR (run `46191275942`) and on `main` (run `46192042859`).
  - The BMAD Review is recorded in the plan. GitHub holds no review objects for it.
  - Applied at Done:
    - the epic Notes Decision line and Gates line;
    - the narrow AD-17 / SP-F2 architecture reference update: an AD-17 Results note, the SP-F2 gate row, the Deferred row and the memlog. The AD-17 Rule and status are unchanged, and no architecture workflow was started.
  - Preserved:
    - the accepted LOCAL lab verdict and every measurement limitation;
    - the approved Launch-only budget and its framework-upgrade review;
    - no performance CI gate;
    - OQ-3 open;
    - option B as a candidate;
    - the V1 `gate_status` pending;
    - the favicon follow-up in Story 6.9.
  - `main` has no branch protection, so no protection property is claimed.
  - The merged branch is deleted.
  - The closure rides in the Story 6.9 PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Story 6.9: Refactor sweep

### 2026-11-29: Plan decisions

- **AI proposed**: a refactor-sweep plan whose primary objective is to cut unnecessary E2E executions and CI duration (764 Playwright executions, a 6.9–9.7 min browser job on 1 worker), plus a docs-only skip for the browser job, the `/favicon.ico` fix, CSS-identical public-UI cleanups and a record of every Epic 6 deferred finding.
- **Owner**: decided on 2026-11-29 (plan Owner Decisions):
  - (D1) A lean, Chromium-primary coverage matrix: the whole SP-7 suite, the security and browser-specific checks and axe on representative pages stay on all three engines; browser support and WCAG 2.2 AA unchanged; historical acceptance criteria are not rewritten.
  - (D2) Two CI workers, no retries; a concurrency failure is investigated before any fallback to 1.
  - (D3) A fail-closed docs-only classifier inside the existing job; `main` always runs the full suite.
  - (D4) All listed UI cleanups, with byte-identical compiled CSS for the SCSS refactors.
  - (D5) `favicon.ico` only, approved visually at 16 and 32 px.
  - (D6) The Work index (F2) is a new-story candidate for the PO, not implemented.
  - (D7) One story, separate commits per deliverable; the ~270 executions and 3–3.5 min job are goals, not thresholds.
  - (D8) No standalone docs-only PR; the first natural one is deferred live evidence.

### 2026-11-29: Refactor sweep (implementation)

- **AI proposed**:
  - **Coverage matrix:** `site-firefox` and `site-webkit` `grep` the `@cross-engine` tag; `cms-firefox` and `cms-webkit` are removed; `workers: CI ? 2 : undefined`, `retries: 0`. `e2e/site/pages.ts` gains `CROSS_ENGINE`, `onEngines`, `REPRESENTATIVE_PAGES` and `REPRESENTATIVE_NOT_FOUND`. Listed executions 764 → 275 (Chromium 252 → 135, Firefox and WebKit 252 → 68 each, CMS 6 → 2, axe-gate 2). The removed / consolidated / retained summary is in the plan's Implementation Notes.
  - **Docs-only classifier:** `tooling/ci-scope.mjs` (Node built-ins only, a pure `classify` plus a CLI that diffs the merge commit against its first parent with `--no-renames -z`) and 14 Vitest cases; the browser job checks out with `fetch-depth: 2` and gates its pnpm, install, build, browser and test steps on `steps.scope.outputs.run != 'false'`.
  - **Favicon:** a 16/32/48 px PNG-in-ICO MC signal plate rendered once in Playwright Chromium from the self-hosted FSEC 800 WOFF2 by a scratch script (not committed), placed as Next's top-level `apps/site/app/favicon.ico`. Because Next serves it as a route with no browser JavaScript, `tooling/check-public-bundle.mjs` gained `FILE_ROUTES = ["/favicon.ico"]` (not in the Code Map); every other route without browser output still fails closed.
  - **UI cleanup:** `role`, `reading-body` and `page-main` mixins; the unused `band` branch of `chamfer-frame`; `targetId`, the `"h2"` option and the root `tokens` re-export dropped; stale comments fixed; `finalize-export.mjs` reads `LOCALES` from `@portfolio/contracts`. Compiled CSS stayed byte-identical after each SCSS refactor; dropping the duplicate `LevelNav` `min-width` removes exactly that redundant declaration from the CSS.
  - **Docs:** DoD item 2, README (matrix, adding a page, the docs-only skip), the CLAUDE.md CI line, the `deferred-work.md` Story 6.9 section (F1–F16 and the D8 evidence slot).
- **Owner**: reviewed on 2026-11-29 and accepted the 764 → 274 reduction and the local timings. Decisions:
  - the 12-byte `LevelNav` CSS difference is an explicit exception to byte-identical CSS, and the original acceptance criterion is unchanged;
  - representative-page font own-origin and privacy coverage, the other coverage reductions, and the `FILE_ROUTES` favicon exception (every other route stays fail-closed) are accepted;
  - the 320px reflow check is restored on Chromium for one English Project page, `/en/work/fixture-complete-project/` (275 executions), not the full page matrix;
  - the unused `#tokens` alias stays for now.

  Final approval on 2026-11-29: the favicon is approved at 16 and 32 px (light and dark tab backgrounds), the F4 and F5 wording and the 275-execution suite are accepted, and the commit split and PR are authorized. Merge waits for a separate Owner approval; the story stays `built`. Owner effort hours: not reported.

### 2026-11-29: Completion

- **Owner**: authorized marking Story 6.9 `done` on the recorded evidence:
  - Final Owner approval on 2026-11-29: the favicon at 16 and 32 px (light and dark tab backgrounds), the F4 and F5 wording, the 275-execution suite and every coverage decision. The 12-byte `LevelNav` CSS difference stays an accepted exception; the acceptance criterion is unchanged.
  - **PR #39** merged as `362dfce` on 2026-11-29 (23:28 UTC on 2026-11-28), pinned to head `669de9d`. It has five commits:
    - the Spike 6.8 closure (`5ffc57e`, diff equal to the approved fingerprint `4fce965e…adb7`);
    - E2E and CI (`631b65a`);
    - the UI cleanup (`f33830a`);
    - the favicon (`353203f`);
    - the docs (`669de9d`).
  - **CI:** all seven jobs were successful on the PR (run `46201227092`) and on `main` (run `46201764509`).
  - **Browser and accessibility job:** 275 tests on 2 workers. Runner variance is noted (the two baselines differ by 168 s), the roughly 1.5 min uncached setup is accepted, and there is no further CI tuning within 6.9.

    | Run                  | Job   | Test step |
    | -------------------- | ----- | --------- |
    | PR                   | 4m10s | 157 s     |
    | `main`               | 3m59s | 147 s     |
    | Baseline 46191275942 | 6m53s | 338 s     |
    | Baseline 46192042859 | 9m41s | 477 s     |

  - The bmad-build review (quick lens, 15 findings: 9 patched, 5 rejected, 1 deferred, no loopback) is recorded in the plan. GitHub holds no review objects for it.
  - `main` has no branch protection, so no protection property is claimed. The merged branch is deleted.
  - Deferred: the live docs-only skip (D8), recorded on the first natural docs-only PR; the `#tokens` alias.
  - Preserved:
    - LOCAL evidence only (4.4, 9.17, 9.13);
    - option B as a candidate;
    - the V1 `gate_status` pending;
    - SP-F2 lab-only.
  - The epic Notes record the three-engine supersession; completed stories are not rewritten. No architecture change.
- **Owner**: authorized closing Epic 6 on 2026-11-29.
  - All 11 entries are `done`. The font verdict (6.11), accepted on 2026-11-10 without a build plan, had its `done` status recorded at this closure by a status-only plan from `tickets.py mark`.
  - The separate Staging-verified criterion stays with 9.17 and 9.13.
- The closure rides in the next appropriate PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Story 9.5: Publish transaction

### 2026-11-29: Refinement and plan decisions

- **AI proposed**: a refined ticket with 15 criteria, then a single high-risk plan: one READ COMMITTED transaction following Discard's pattern, slug reservation decided by the slug registry's primary key, the lock order item row → slug registry → `site_state` (last), an additive migration `0006` with column-level grants, and real-PostgreSQL tests on 18 and 17.
- **Owner**: decided on 2026-11-29:
  - (D1) `site_build` moves to 9.9 and `auto_rebuild_enabled` to 9.18.
  - (D2) No Working Copy → 409 `conflict`. (D3) A new ProblemCode `nda_publish_blocked` (409).
  - (D4) The slug rule of criterion 7.
  - (D5) Narrowed at finalization and confirmed: the database refuses any decrease of `content_version`; the exact +1 per Publish is an application rule proven by tests, so AD-21's post-restore step stays possible.
  - (D6) No `content_reference` writes; a working-slot reference fails closed with 500. (D7) Sensitive = own flag OR Commercial, on the Working Copy or the live revision. (D8) The response is the existing `ProjectItem`.
  - Plan decisions P1–P3 (one plan; no staging until Owner approval; no slug foreign key, at most 1,000 suffix attempts) and clarifications C1–C7 (atomic increment, slug ownership, write-once `first_published_at`, rollback scope, gap-free concurrent versions, the lock-order claim's limits, lock-wait synchronization in race tests).

### 2026-11-29: Publish transaction (implementation)

- **AI proposed**:
  - **Migration `0006_project_publish.sql`:** `site_state.content_version` with a monotonic trigger; `content_item.live_content_version`, required while live; a write-once `first_published_at` trigger; the revision snapshot columns `available_locales`, `nda_effective_sensitive` and `slug`; the slug format CHECK on the registry and revisions; column-level grants; `REVOKE EXECUTE … FROM PUBLIC` on both new functions. It refuses, changing nothing, a database that already holds a revision.
  - **API:** `publishProject` in 10 steps (`ON CONFLICT DO NOTHING` slug reservation, the revision copied in SQL from the locked row, one atomic `content_version + 1 … RETURNING`), the `published` 412 reason, and `POST /api/projects/:id/publish` as `owner`.
  - **Contracts and domain:** `slugify` and `slugCandidate`, `nda_publish_blocked`, and `effectiveSensitivity` as the one place of the NDA rule.
  - **Tests:** `project-publish` (criteria 1–12 and 15, the C2, C4 and C5 checks, lock-wait-synchronized races, the random two-tab check) and `publish-schema` (criteria 13 and 14) integration suites; the lifecycle seed fills the new columns.
  - **Reviews:** the bmad-build quick lens and an independent invariants and failure-path pass (DoD item 5). 10 findings: 5 patched, 1 deferred (the residual API-role write exposure), 2 rejected, 2 raised as Owner questions.
- **Owner**: reviewed the implementation bundle independently on 2026-11-29 and accepted the transaction, slug reservation, atomic increment, migration, lock order, ETag handling, rollback coverage and test strategy. Decisions:
  - case-independent slug folding (`Ørsted` → `orsted`) and keeping a word that ends exactly at character 100 are approved;
  - **changed:** `effectiveSensitivity` must fail closed on an absent Evidence Label (only an explicit `personal` label with the NDA flag absent or `false` is non-sensitive). Applied, with the seed default made explicitly Personal and two integration regression tests (a live revision without a label → 409; a Working Copy without one → 422);
  - the current grants and the documented residual API-role write exposure are accepted; hardening stays deferred to later live-state writer stories and before Launch, with no `SECURITY DEFINER` function or extra constraint now.

  Final approval on 2026-11-29: the corrected NDA rule, both regression tests, the mutation verification and the PostgreSQL 17 and 18 results are accepted, and the commit split and PR are authorized. Merge waits for a separate Owner approval; the story stays `built`. Owner effort hours: not reported.

### 2026-11-29: Completion

- **Owner**: authorized marking Story 9.5 `done` on the recorded evidence:
  - **PR #40** merged as `af1fb10` on 2026-11-29 (21:03:56 UTC), pinned to head `16a3a44`. It has three commits:
    - the Story 6.9 / Epic 6 closure (`6ebad96`);
    - the 9.5 refinement (`9388b72`);
    - the implementation (`16a3a44`).
  - **CI:** all seven jobs were successful on the PR (run `46309253216`) and on `main` (run `46310008592`). Integration: 441 passed on PostgreSQL 18 and on 17 in both runs.
  - **Browser and accessibility job:** 275 tests on 2 workers, with runner variance noted.

    | Run    | Job   | Test step |
    | ------ | ----- | --------- |
    | PR     | 3m49s | 141 s     |
    | `main` | 4m24s | 165 s     |

  - **Locally:** integration 441 on PostgreSQL 18.6 and 17.12, `db:types` byte-identical on both, and 10 mutation checks, all caught.
  - **Reviews:** the bmad-build quick lens and the independent high-risk pass (10 findings: 5 patched, 1 deferred, 2 rejected, 2 settled by the Owner), then the Owner's independent source-code review. All are recorded in the plan.
  - `main` has no branch protection, so no protection property is claimed. The merged branch is deleted, and the local PostgreSQL test containers are stopped.
  - **Preserved:**
    - D1–D8, P1–P3, C1–C7 and the Owner review decisions, including the corrected fail-closed NDA rule;
    - the accepted database-permission limitation;
    - the database hardening deferred to later live-state writer stories and before Launch, with no `SECURITY DEFINER` function, extra constraint or architecture change.
  - **Not claimed:** staging publication (9.13), the CMS flow (9.12) and the export (9.6).
- The closure rides in the next appropriate PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows. Owner effort hours: not reported.

## Story 8.7: Project render-model builder

### 2026-11-30: Refinement and plan decisions

- **AI proposed**: a refined ticket with 13 criteria, then a single high-risk plan. It proposed one pure Project-specific domain module with a Working Copy entry point and a revision entry point. It would call the contracts' save, publish and render-model schemas directly, map fields one by one, sanitize refusals to `{path, code}`, and keep the 9.5 Publish code untouched.
- **Owner**: decided on 2026-11-30:
  - (D1) The builder receives the slug and never derives one. A provisional slug is a Preview concern only (handoff on 8.8).
  - (D2) Content that fails the publish tier produces no model; Preview shows UX-H8. An incomplete Draft cannot be previewed (accepted limitation).
  - (D3) A revision's persisted available Locales are authoritative; a disagreement fails closed.
  - (D4) No NDA or publication decision in the builder; allowlisting is not publication authorization. The 9.6 recommendations are recorded on entry 6.
  - (D5) Source selection, reading and authorization belong to the consumers; 8.7 ships only the pure builder. 9.5 is an explicit prerequisite.
  - Plan approval kept these design choices:
    - the epic-level dependency limitation of the ticket tool;
    - direct use of the contracts publish schema;
    - `?` and `invalid` sanitizing, which reduces every Zod issue to a sanitized path and code;
    - the integration test in the application layer;
    - fixture parity;
    - seeded randomized tests;
    - the plan's length.

### 2026-11-30: Render-model builder (implementation)

- **AI proposed**:
  - **The builder.** `apps/api/src/domain/project-render-model.ts` exports `buildProjectRenderModelFromWorkingCopy` and `buildProjectRenderModelFromRevision`. It runs a seven-step fail-closed pipeline:
    - schema version;
    - slug;
    - strict save tier, which refuses unknown keys and never strips them;
    - publish tier;
    - for a revision, canonical and consistent persisted availability;
    - explicit mapping with whole-item English Fallback;
    - output validation, returning Zod's freshly built `result.data`.
  - **Refusal sanitizing.** A path segment is kept only if it is an array index or a fixed field name, otherwise `"?"`. A code is kept only if it is a Zod 4 code, otherwise `"invalid"`. Messages, inputs, keys, values and nested errors are never read.
  - **Tests.**
    - 113 unit tests: every matrix row; a marker sweep over models and refusals, with segment checks on real refusals; a reference walk; determinism; fixture parity for all 3 Projects; 500 seeded randomized cases.
    - 16 integration tests on real PostgreSQL 18 and 17: the Working Copy and revision models are equal through the real Publish, also after Save and Discard; corrupted revisions are refused.
  - **Reviews** (DoD item 5): the bmad-build quick lens, then an independent smuggling pass (probes, plus a fuzzer with 150,000 JSON-round-tripped cases: no leak, throw, accepted unknown key or shared reference). 12 findings: 1 patched (test gaps), 1 deferred (this entry, while its file was frozen), 10 rejected. Non-JSON values (prototype, getter, Proxy) were recorded as consumer handoffs.
- **Owner**: reviewed the bundle independently on 2026-11-30 and granted final implementation approval. Accepted the builder, mapping, validation, localization and availability handling, refusal sanitization, fixture parity and testing strategy. Decisions:
  - **rejected the optional hardening:** no recursive ordinary-object guard or catch-all; the JSON-shaped input precondition is accepted, and support for arbitrary JavaScript objects, getters or Proxies is not claimed;
  - **9.6 diagnostic security:** refusal paths, governance details, raw validation errors and source content stay out of public export responses and public build and CI logs. Outside authorized diagnostic contexts the export gives generic failure information. The exact contract is set in 9.6 refinement. Authorized CMS Preview may use the sanitized paths and codes;
  - all remaining limitations and review dispositions are accepted.

  The commit split, push and PR are authorized. Merge waits for a separate Owner approval, and the story stays `built`. Owner effort hours: not reported.

### 2026-11-30: Completion

- **Owner**: authorized marking Story 8.7 `done`, based on the evidence below.
  - **PR #41:** merged as `ef7547b` on 2026-11-30 (17:58:32 UTC), pinned to head `64522e4`. Its three commits:
    - the 9.5 closure (`2af637c`);
    - the 8.7 refinement (`d41575b`);
    - the implementation (`64522e4`).
  - **Gitleaks:** a false positive on a test constant was fixed by a test-only rename (`UNKNOWN_KEY` → `UNKNOWN_FIELD`). The Owner accepted it, and the hook was never bypassed.
  - **CI:** all seven jobs passed on the PR (run `46477979183`) and on `main` (run `46479202885`).
    - Integration: 457 passed on PostgreSQL 17 and on 18 in both runs.
    - Unit tests: 1,368; build tests: 7.
  - **Browser and accessibility job:** 275 tests.

    | Run    | Job   | Test step |
    | ------ | ----- | --------- |
    | PR     | 4m42s | 180 s     |
    | `main` | 4m46s | 163 s     |

  - **Reviews:**
    - the bmad-build Quick lens;
    - the independent security smuggling pass. Its fuzzing ran 150,000 JSON-round-tripped cases with 0 throws, leaks, out-of-allowlist segments, accepted unknown keys or shared references;
    - 12 findings: 1 patched, 1 settled, 10 rejected;
    - the Owner's independent technical review. All are recorded in the plan.
  - **Repository:** the merged branch is deleted, and the local PostgreSQL test containers are removed. `main` has no branch protection, so no protection property is claimed.
  - **Preserved:**
    - D1–D5 and the plan-approval choices;
    - the JSON-shaped input precondition, with no ordinary-object guard or catch-all;
    - the 8.8 and 9.6 security handoffs: refusal diagnostics stay out of public export responses and public logs, and a built model is not a publication authorization.
  - **Not claimed:** Preview (8.8), the export (9.6), and staging or real-host behaviour.
- **Commit timing:** the closure goes into the next appropriate PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows.
- **Effort:** Owner effort hours not reported.

## Story 9.6: Export endpoint and read-only export credential

### 2026-12-02: Refinement and plan decisions

- **AI proposed**:
  - a refined ticket with 14 criteria;
  - a single high-risk plan with these parts:
    - one hashed bearer credential, checked by the existing route guard before any lookup;
    - one `REPEATABLE READ, READ ONLY` snapshot transaction;
    - a pure domain fold that reuses `effectiveSensitivity` and the 8.7 builder, with a closed list of failure reasons;
    - a test-only Kysely plugin for the between-reads snapshot test, plus an isolation-level mutation check;
    - the rotation runbook in the README.
- **Owner**: decided on 2026-12-02:
  - (D1) One 64-hex-character credential. The API holds only its SHA-256 digest and compares in constant time. There is one active credential, no credential table and no rotation endpoint.
  - (D2) `API_COMMIT_SHA` and `EXPORT_CREDENTIAL_SHA256` are required at startup.
  - (D3) `REPEATABLE READ, READ ONLY`. (D4) The stored NDA snapshot and `effectiveSensitivity` must both be strictly `false`.
  - (D5) Integrity failures are a generic 500 `internal_error`, with no new ProblemCode, and minimal diagnostics.
  - (D6) Projects are ordered by slug in code-point order. (D7) An empty live set is 200 `projects: []`. (D8) The version consistency check is in. (D9) The runbook is written here.
  - (D10) The source conflicts are recorded in the epic Notes and settled in 9.15 and 9.18, and the handoffs are recorded on 9.15, 9.18, 4.5, 4.6 and 7.3.
  - Plan decisions PD1–PD4:
    - (PD1) the guard takes only a required digest, with no authenticator or override;
    - (PD2) `Bearer` in exact case, with whitespace at the start and end of the value stripped by the HTTP parser;
    - (PD3) failures are logged at `error` level;
    - (PD4) the duplicate-header detection through `rawHeaders` and the remaining plan choices.
  - Clarifications C1–C4: no defaults or bypasses; `safeParse` with `invalid_envelope`; `no-store` on every export response path; the runbook's limits stated, never as verified.

### 2026-12-02: Export endpoint (implementation)

- **AI proposed**:
  - **Credential.** `export-credential.ts` counts `Authorization` headers in `rawHeaders` and requires exactly one, matching `^Bearer [0-9a-f]{64}$`. It compares SHA-256 digests with `timingSafeEqual`. The guard's `export` branch keeps a private copy of the required 32-byte digest and sets `no-store` on refusals.
  - **Read.** `readProjectExport` runs `SET LOCAL lock_timeout` first, then the version read, then the live-set read: a LEFT JOIN that selects no Working Copy columns.
  - **Fold.** `buildProjectExport` makes the checks in this order: revision present, NDA snapshot, effective sensitivity, builder, the version range compared as `BigInt`, then the slug order, duplicate slugs and `exportSchema.safeParse`.
  - **Route.** `GET /api/export` under the `export` policy, with a route-scoped `no-store` hook. A failure logs one `exportFailure` line.
  - **Startup.** `production.ts` parses all three variables before the pool exists. The test root uses a random per-process credential and `productionTestEnv`.
  - **Tests.**
    - unit tests for the credential, the fold (every reason) and the configuration;
    - integration tests on PostgreSQL 18.6 and 17.12: the 18-case refusal matrix with no lookup or connection, duplicate headers over real HTTP, rotation, owner-route refusal, `no-store` on 200, 401, 500, 503 and HEAD, live-set isolation, sentinel leakage in responses and logs (an exported title included), every failure category, the 503 lock wait, the statement capture, and the between-reads and interleaved-Publish snapshot tests.
  - **Mutation checks.** With `READ COMMITTED`, the 3 snapshot tests fail. With the duplicate-header check removed, both duplicate-header tests fail.
  - **Reviews** (DoD item 5): the bmad-build quick lens and an independent security review (no Critical, High or Medium findings). 13 findings: 7 patched (two import-rule fixes, a comment, an `invalid_model` unit test, an exported-content log check, two README accuracy fixes) and 6 rejected with evidence.
- **Owner**: reviewed the bundle independently on 2026-12-02 and granted final implementation approval.
  - **Accepted:** the credential, guard, configuration, snapshot, integrity and NDA checks, builder reuse, envelope, failure handling, verification and runbook. AC14 was accepted after a manual runbook review.
  - **Limitations accepted:**
    - Fastify's shutdown and malformed-HTTP responses without `no-store` or problem+json, with no global framework change;
    - the header whitespace behaviour;
    - one active credential, rotation without overlap, and revocation per instance;
    - the S-I2 logging limitation for credentials placed in unmatched URL paths.
  - **Preserved:**
    - the HTTPS and restricted-log-access prerequisites;
    - credential provisioning with 4.6;
    - immutable live revisions, with Unpublish and the downstream rebuild required before public Launch.
  - **Changed:** no claim that `site-sync` retry behaviour exists. The README now says a run started during rotation has to be run again, and that retry behaviour arrives with 9.15 and 9.18.
  - **Commit split:** the commit split, push and PR are authorized. A gitleaks false positive on the 8.7 closure plan (an old test-constant literal quoted in prose) was fixed by removing the literal, with Owner approval; the hook was never bypassed. Merge waits for a separate Owner approval, and the story stays `built`. Owner effort hours: not reported.

### 2026-12-02: Completion

- **Owner**: authorized marking Story 9.6 `done`, based on the evidence below.
  - **PR #42:** merged as `3c449b8` (`3c449b832b675e3e0160617f0c915f985b24a83d`) on 2026-12-02 (14:52:19 UTC), pinned to head `081e492`. Its three commits:
    - the 8.7 closure (`aa518ab`);
    - the 9.6 refinement (`78e2538`);
    - the implementation (`081e492`).
  - **Gitleaks:** the pre-commit scan blocked the 8.7 closure once. The old test-constant literal quoted in the 8.7 plan's prose was removed (documentation only), the Owner accepted it, and the hook was never bypassed.
  - **CI:** all seven jobs passed on the PR (run `46906117241`) and on `main` (run `46907693677`).
    - Integration: 484 passed on PostgreSQL 17 and on 18 in both runs.
    - Unit tests: 1,489; build tests: 7; browser: 275.

    | Job                                | PR            | `main`        |
    | ---------------------------------- | ------------- | ------------- |
    | Checks                             | 2m8s          | 2m15s         |
    | Tokens                             | 24s           | 25s           |
    | Browser and accessibility          | 5m13s (196 s) | 4m51s (187 s) |
    | Integration (PostgreSQL 18)        | 1m42s         | 1m26s         |
    | Integration (PostgreSQL 17)        | 1m58s         | 1m26s         |
    | Dependency audit and public bundle | 35s           | 32s           |
    | Secret scan                        | 9s            | 16s           |

    The browser figure in brackets is the test step.

  - **Local verification and mutation checks:**
    - the full gate passed, and integration passed on PostgreSQL 18.6 and 17.12;
    - `READ COMMITTED` makes the 3 snapshot tests fail, and removing the duplicate-header check makes both duplicate-header tests fail;
    - the built server exits 1 on missing or malformed configuration, naming the variable only.
  - **Reviews:**
    - the bmad-build Quick lens;
    - the independent security review: no Critical, High or Medium findings;
    - 13 findings: 7 patched, 6 rejected;
    - the Owner's independent technical review. All are recorded in the plan.
  - **Documentation-only corrections the Owner approved:** the 8.7 closure literal removal, and the README rotation wording, which no longer claims any `site-sync` retry behaviour.
  - **Repository:** the merged branch is deleted, and the local PostgreSQL test containers are removed. `main` has no branch protection, so no protection property is claimed.
  - **Preserved:**
    - D1–D10, PD1–PD4, C1–C4 and the Owner Technical Review decisions;
    - the accepted limitations: Fastify's responses below the frame, header whitespace, a single credential with no overlap and revocation per instance, and S-I2;
    - the HTTPS and Owner-only log-access prerequisites, and credential provisioning with 4.6;
    - the handoffs on 4.5, 4.6, 7.3, 9.15 and 9.18;
    - Unpublish (12.1) and the downstream rebuild, required for content withdrawal before public Launch.
  - **Not claimed:** `site-sync`, its retries, Decide or the site build (9.15, 9.17, 9.18); deployment, HTTPS, log access and secret provisioning (4.5, 4.6); and any staging or real-host behaviour.
- **Commit timing:** the closure goes into the next appropriate PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows.
- **Effort:** Owner effort hours not reported.

## Story 3.1: SP-A3 AU-1 go/no-go on better-auth 1.7.29

### 2026-12-06: Refinement and plan decisions

- **AI proposed**:
  - re-pin better-auth from 1.7.18 to the latest stable 1.7.x at Plan start;
  - an unguarded positive control for A3-21 and overlap evidence for both concurrency checks;
  - hand the working notes' extra A3-21/A3-22 properties to 7.11;
  - an isolated harness on PostgreSQL 18 with a committed lockfile.
  - At Plan, AI froze **1.7.29** (npm `latest`, SLSA provenance, tag `v1.7.29` at `1e479e3e`, 1.8 still beta) and proposed:
    - two fresh challenges per A3-21 pair;
    - runner-only pair barriers;
    - A3-4 run through the gate and gate-less;
    - a minimal enrolment-token stand-in.
- **Owner**:
  - approved D1–D4 with clarifications (overlap at the consumption boundary, atomicity review, A3-4 on every session path, no deferred property claimed);
  - tightened AC5/AC6: exactly one success per guarded pair, a single valid-code check, and success judged from observed state;
  - approved the 1.7.29 freeze, all four plan choices and the full plan.

### 2026-12-06 to 2026-12-07: Harness, checks and review (spike)

- **AI proposed**:
  - **Harness:** a disposable Fastify 5.12.8 + Kysely 0.29.8 + better-auth 1.7.29 harness (`evidence/sp-a3-harness/`) on PostgreSQL 18.6, containing:
    - a first-hook, fail-closed gate with a per-context policy map;
    - an after-hook-only `session_security_context` table;
    - an R2 claim-before-verify TOTP guard;
    - a Kysely plugin observing `twoFactor` reads and writes.
  - **Run 1 (full):** every check passed.
  - **Reviews:** the bmad-build Quick lens plus the independent AD-14 security review (DoD item 5). 16 findings in total:
    - patched in one batch:
      - the `trustDevice` gate stage failed open on a BOM-prefixed body;
      - the one-challenge A3-22 never contended the backup-code compare-and-swap, so a two-challenge variant was added;
      - missing positive controls;
      - the A3-21 guard-decided rule;
      - a regeneration status check;
      - evidence wording;
    - recorded as limitations or 7.11 handover: client-side overlap, cross-scope claims, claim keying and TTL, lockout side effects, absolute lifetime, path probes;
    - one high-severity design finding for the Owner: the approved recovery allowlist exposes `get-totp-uri`, which returns the current TOTP secret.
  - **Run 2 (focused, after the patches):** A3-1..A3-3, A3-4, A3-20 and the two-challenge A3-22 passed, with every loser failing at the compare-and-swap (409). Run 1's A3-21 and one-challenge A3-22 were retained, and the A3-21 verdict was re-evaluated under the tightened rule.
  - **Proposed verdict:** AU-1 confirmed.
- **Owner** (2026-12-07):
  - **Verdict:** accepted; **AU-1 confirmed on better-auth 1.7.29**, subject to the recorded limitations and the mandatory downstream security requirements. It is a framework feasibility verdict, not production authentication security approval.
  - **Evidence:** the retained and newly verified evidence is accepted with its limitations.
  - **Recovery finding:** recommendation approved, with no implementation in the spike:
    - no TOTP secret exposure through `get-totp-uri` in recovery;
    - the current recovery allowlist is not approved for production;
    - re-enrolment is resolved in epic 7;
    - AU-1 is not reopened.
  - **Teach-back:** written by the Owner in the evidence record.
  - **Scope:** no further experiments, reruns or review cycles. Effort tracking is waived.
  - **Repository:** commit, push and PR are authorized; the merge waits for a separate Owner approval.

### 2026-12-07: Completion

- **Owner** approved the merge of PR #44 at the reviewed head `f198005417fe8d981e0680cdf0006d77a6d432ff` and authorized marking Spike 3.1 `done`, with `gate_status: passed`: the value the project uses for a passed gate. No new schema value was added, and no historical spike was changed.
- **AI** carried out the merge and closure:
  - **Merge:** reconfirmed the head, the ten passing checks and `MERGEABLE`/`CLEAN`, then merged with a merge commit pinned to the head: `d22aa8d1148ac1a9a0e7eea5a1ece8d869473995` (parents `044d575`, `f198005`; merge tree equals the head tree).
  - **CI:** all ten jobs passed on the PR (run `47717345023`, classifier `full`, 2m38s) and on `main` (run `47717926175`, 2m44s).

    | Job                                  | PR    | `main` |
    | ------------------------------------ | ----- | ------ |
    | Change scope                         | 11s   | 13s    |
    | Checks                               | 2m3s  | 1m34s  |
    | Tokens                               | 23s   | 23s    |
    | Secret scan                          | 7s    | 9s     |
    | Dependency audit and public bundle   | 35s   | 34s    |
    | Integration (PostgreSQL 18)          | 1m47s | 1m41s  |
    | Integration (PostgreSQL 17)          | 1m55s | 1m51s  |
    | Browser and accessibility (chromium) | 1m49s | 2m1s   |
    | Browser and accessibility (firefox)  | 2m18s | 1m56s  |
    | Browser and accessibility (webkit)   | 1m53s | 2m24s  |

  - **Repository:** the merged branch is deleted locally and on GitHub, and the temporary worktree is removed. The closure is kept on the local branch `closure/3-1-sp-a3-done` for the next appropriate PR. The V2 checkout and experiment are untouched.
  - **Preserved:**
    - the verdict's limitations;
    - the recovery decision for epic 7;
    - the mandatory 7.11 handover and the 7.1 defaults;
    - the deferred items.
  - **Not claimed:**
    - production authentication security;
    - any §7.4 property;
    - multi-instance behaviour;
    - any branch-protection property.
- **Commit timing:** the closure goes into the next appropriate PR as its own first `docs(bmad)` commit, as the CLAUDE.md Branches rule allows; no standalone documentation PR.
- **Effort:** waived by the Owner for this spike.

## Spike 2.2: V2 Publish→visible on Cloudflare Pages

### 2026-12-03 to 2026-12-09: Refinement, harness and latency window

- **AI proposed**:
  - the refinement and plan, with an unattended, auto-stopping scheduler under 450 billed minutes;
  - a disposable harness in `evidence/v2-harness/`;
  - G1–G3 provisioning checks;
  - the budget recalibration from the dry runs.
- **Owner**:
  - approved the refinement with Q1–Q8 (2026-12-03);
  - did every dashboard, token, secret and arming step;
  - set the 2026-12-16 hard stop at G3;
  - told Claude not to optimize on the 132 s dry-run reading.

### 2026-12-09: Early closure (reduced scope)

- **AI proposed**:
  - closing early: 11 of 11 runs, p50 136.4 s and p95 158.4 s, already establish the miss, and the calendar rule was likely unreachable because GitHub cron fired 11 of 34 slots;
  - dropping the remaining latency, cache-off, watcher and scenario work;
  - deciding the AC 4 removal test separately;
  - the cleanup order: collect before deleting anything, `verify-revoked` before deleting the repository.
- **Owner**:
  - approved the early closure and also dropped AC 4;
  - deferred the removal safeguards to the Personal Portfolio Simplification, keeping the V1 removal failure and the stale-cache risk;
  - selected the PRD revision as the ladder rung;
  - wrote the teach-back;
  - revoked both tokens and deleted the Access application and the scratch repository;
  - authorized `done` (early closure). AI kept `gate_status: pending`, following the V1 precedent, because the gate did not pass.
- **AI** carried out the scheduler stop, the final collect, the project deletion, the 401 check and the evidence. Every AC is marked met, partial or not run.
- **Not claimed:** NFR-PUB-1; removal safety; the AD-10 and AD-11 behaviour on the host.
- **Effort:** not reported.

### 2026-12-09: Merge

- **Owner** approved merging PR #45 at the reviewed head `2efd913`.
- **AI** carried out the merge:
  - reconfirmed the head, the ten passing checks and `MERGEABLE`/`CLEAN`;
  - merged with a merge commit pinned to the head: `c55844f3cde3f2530bfdb6824cde970fdb5805a2`.
- **CI:**
  - The PR run `48353858244` (classifier `full`, 2m25s) passed all ten jobs.
  - The `main` run `48354685973` (3m11s) passed all ten jobs. Job times are in the plan's Completion section.
- **Repository:** the merged V2 branch and the local `closure/3-1-sp-a3-done` were deleted after their commits were confirmed in `main`.
- **Commit timing:** this record goes into the next appropriate PR as its own `docs(bmad)` commit.

## Simplification 2 (2026-12-09, outside BMAD)

### 2026-12-09: project simplification

- **AI proposed**: an audit of the remaining scope with five decisions: one serialized `deploy-site` workflow with status and Rebuild site instead of automatic catch-up; CLI-only credential management with one MFA stamp and backup codes as an ordinary second factor; the static CMS served by the API; two content types (Project with case-study and ADR sections, the Profile Singleton) with Markdown-subset editing; a 27-story backlog and a one-session delivery workflow. Estimated remaining effort ≈ 321–586 h instead of ≈ 570–1,006 h.
- **Owner**: changed. Approved all five, choosing fixed 12-hour sessions, and added safeguards: stale workflow re-runs must never overwrite a newer release; a failed dispatch is shown; Live is confirmed against the deployed version; NFR-REL-1 is checked, not assumed; the 3.1 recovery finding counts as resolved only when tested; NDA approval covers nested content and media, and the existing Publish and export protections stay until their replacement is verified; the removal drill runs on the production-relevant configuration before NDA-sensitive content; the Work index and the final Homepage visual refinement stay on the roadmap; 27 is a roadmap, not a quota.
- **Notes**: decision record `_bmad-output/initiative-portfolio-cms/simplification-proposal-2026-12-09.md`. From here on this log records only significant AI-vs-Owner decisions, not per-story completion details.

## Decisions of 10 to 24 December 2026

Added on 2026-12-30 from the plans and records named in each entry: a selection of significant decisions, not a history of every story. Claude Code wrote these entries. The approvals are the ones those records hold; where a record does not say who proposed something, the entry says so.

### 2026-12-10 and 2026-12-19: what a deployment may do and claim

- **AI proposed**: the plans of 9.15 and 9.12. One serialized workflow builds and deploys the site, the API starts it once after a Publish, and the CMS derives its status from the version the site really serves.
- **Owner**: approved both with decisions of their own:
  - the repository is public, so the built site is encrypted between the build and the deploy job, and the deploy job's token can only edit Pages;
  - a finished run that contradicts the served version shows "Status unavailable", never "Live";
  - when the answer to a start is lost, the outcome is called unknown. It is never guessed and never retried blindly;
  - no queues, background workers or other new infrastructure.
- **Notes**: plans of stories 9.15 and 9.12; AD-10, AD-11.

### 2026-12-15: a full text editor instead of a Markdown subset

- **AI proposed**: editing in a Markdown subset (Simplification 2), then plain paragraphs for story 8.3. Checking the Owner's request below against the content security policy, it found that the preferred select component, Radix, adds styles that the policy blocks.
- **Owner**: changed. Asked for a real editor in this story, chose Tiptap with the full set of nodes in AD-18 for every rich-text field, and chose Ariakit for the select instead of loosening the policy. Content already stored had to stay valid and unchanged.
- **Notes**: plan of story 8.3, D13 and D17 to D19; AD-18.

### 2026-12-16 and 2026-12-22: what belongs in CI

- **Owner**: decided on 2026-12-16 that regular CI runs one browser and one PostgreSQL version. On 2026-12-22 the Owner replaced the browser part: no browser or automated accessibility tests in CI at all, because their cost and instability on hosted runners are out of proportion to this project. They run locally instead, and in full before Launch. A new CI job or gate needs the Owner's approval.
- **AI** carried it out. The release dry run moved into the Checks job, so its link and public-safety checks stayed in CI.
- **Accepted cost:** a green CI run is no evidence of browser behaviour or accessibility.
- **Notes**: AD-20; CLAUDE.md "CI Philosophy". Confirmed on 2026-12-28 for story 19.2: the JavaScript budget is a gate, Lighthouse and the check of external links are run by hand.

### 2026-12-23: backups

- **AI proposed**: the plan of 11.7, a scheduled, encrypted backup outside the hosting providers that restores each dump before it counts as complete. Its review also found that CI's deploy account could run the backup job with settings of its own.
- **Owner**: approved a run every 12 hours, 90 days of retention with 30 days of protection from deletion, and a separate account for the backups. Approved narrowing the deploy account's rights.
- **Accepted limit:** the completion marker proves that a backup is complete and undamaged. It is not a signature, and no signing infrastructure was added.
- **Notes**: plan of story 11.7; AD-21.

### 2026-12-23: publishing content under an NDA

- **AI proposed**: the plan of 16.1. The eight confirmations travel in the Publish request and are stored as the approval of exactly the revision it creates.
- **Owner**: decided on one mark for a whole Project instead of marks on its sections. Real commercial content stays unpublished until the removal drill has passed. The Owner kept that as a rule for themselves that no code enforces, and the documents have to say so.
- **Notes**: plan of story 16.1, D2 and D3; AD-9, AD-11.

### 2026-12-24: waiting before old deployments are deleted

- **AI** measured the errors that Cloudflare answered with after some deployments, found that they began when the old deployment was deleted, and added a wait of 180 seconds before the deletion as an experiment.
- **Owner**: approved the test runs, and kept the wait after seven deployments without an error.
- **Not claimed:** the cause. It is strongly supported but not proven, and Cloudflare guarantees no upper limit.
- **Notes**: `_bmad-output/initiative-portfolio-cms/deferred-work.md`; AD-12.

### 2026-12-24: checking a removal

- **AI proposed**: the plan of 12.1. Its record does not separate the AI's proposals from the Owner's.
- **Owner**: decided that the API checks from outside, and only while the CMS is open: no background worker, no scheduled check, no automatic e-mail. An address counts as gone only when it answers 404 both plainly and past the cache. A Project that was published can be deleted only after this check has passed.
- **Accepted limit:** nothing is checked while the CMS is closed. The check also covers one place only, which the drill of 19.3 below confirmed.
- **Notes**: plan of story 12.1, D1, D2 and D4; AD-11.

## Story 19.1: Production environment

### 2026-12-26: the plan and the code

- **AI proposed**: production that depends on staging for nothing; CI running the release image as the proof that staging gives today; one approval for the migration and the deployment of one digest; the site built from the commit its API runs; a ruleset for one person.
- **Owner**: approved it and decided what AI had left open or proposed differently:
  - production is the only permanent environment, and staging is removed before the Launch sign-off, on evidence instead of a waiting period;
  - every existing account is reused, against a second Cloudflare account; the separate backup account stays;
  - Neon Free, the CMS on its `run.app` address, a one-year dispatch token with a reminder;
  - added two rules: staging keeps its own registry until production's is ready and checked, and the dispatch token must not get around the approval, by a re-run either.
- **AI** implemented Part A, code only. Nothing is provisioned, bought or switched on.
- **Owner**, reviewing it, replaced a proposed limit of 20 images and 90 days for production's registry: count and age alone must not put the running release at risk, so nothing is deleted there. They also asked that a contradictory indexing switch stops before the deployment, and that the runbook covers the first release and a failed one. Part A approved 2026-12-26.
- **Not claimed:** that GitHub asks for a new approval on a re-run; anything about production's real behaviour.

## Story 19.3: Removal safety drill

### 2026-12-28: the drill and what follows from it

- **AI proposed** that both a normal removal and the emergency takedown have to pass, and ran the measurements. The normal removal failed: Cloudflare Pages kept serving the withdrawn pages after the purge.
- **Owner**: approved the rule, then replaced it on that evidence. Eventual removal is enough for a personal portfolio; what has to work at once is the takedown. No other host and no new infrastructure. The failure stays recorded as a failure, and the CMS must not claim more than its check shows.
- **Owner** also required that the site opens again with only the withdrawn addresses closed, and that these restrictions end on evidence, not on a date.

## Story 20.3: Downloadable CV

### 2026-12-29 and 2026-12-30: where the CV is stored, and how it is shown

- **Owner**: asked for the CV before Launch. With the plan, approved keeping the file in PostgreSQL instead of beside the images, as the ticket had said; the record does not say who proposed the change. A CV that is not published must not be reachable by the public.
- **Accepted limit:** a replaced or removed CV can still be served from caches for a while, and the CMS says so.
- **AI proposed**, after the Owner had seen dark areas and flicker in the CMS preview on production: drawing the first page once with `pdfjs-dist` instead of keeping the browser's PDF viewer in the page.
- **Owner**: approved the dependency for the CMS only, and amended the plan's rule against a PDF parser.
- **Notes**: plan of story 20.3; AD-12, AD-16.

## Story 20.1: Launch content

### 2026-12-30: public evidence

- **AI proposed**: one short document of evidence, `docs/public-evidence.md`, instead of links to the long internal records or to single CI runs.
- **Owner**: approved it with changes: a more exact statement of what can reach the database, more significant examples of the Owner's decisions, and this selection of missing entries instead of a full history. Confirmed that the repository is public on purpose and stays public.

## Story 20.2: Launch sign-off

### 2026-12-31: accessibility checks before Launch

- **Owner**: accepted the keyboard and VoiceOver passes of 28 December, done on test content, for Launch without a repeat, and moved the NVDA check until after Launch, because no Windows computer is at hand. Both gaps stay public in the accessibility statement and in `docs/public-evidence.md`, and conformance is not claimed.
- **AI** repeated the automated checks on the real content and found that the CV is a PDF without accessibility tags; the statement now says so.
