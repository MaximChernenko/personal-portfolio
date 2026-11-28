---
title: 'Story 6.9: Refactor sweep (E2E/CI optimization, public UI cleanup, favicon, deferred findings)'
type: 'refactor'
ticket: '9'
created: '2026-11-28'
status: 'built'
baseline_revision: '85844ac7f626d8d9b35b0f578cbbfd4756a2269a'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Browser and accessibility job grew from 41 to 764 Playwright executions in 2.5 weeks and now runs 6.9–9.7 min, 4–6× longer than any other job, on 1 worker. 82% of its test time is Firefox and WebKit re-running Chromium's page × locale × viewport products. Epic 6 also left a `/favicon.ico` 404, small public-UI debt, and deferred findings the sweep must settle.

**Approach (primary objective: cut unnecessary E2E executions and CI duration):**
- Chromium runs the complete functional and axe suite. Firefox and WebKit run only tests tagged `@cross-engine`: the whole SP-7 suite, plus engine-sensitive, security and axe checks on representative pages.
- Two CI workers.
- Docs-only PRs skip the browser job, using a fail-closed classifier.
- Concise testing rules in the existing DoD and README.
- Separately: an MC favicon, CSS-identical UI cleanups, and a record of every Epic 6 deferred finding.

## Owner Decisions (2026-11-29)

- **D1 Coverage matrix: lean, Chromium-primary (option 1A).**
  - Keep the complete SP-7 suite on all three engines.
  - Keep the security and browser-specific checks.
  - Keep axe on the representative pages on all three engines.
  - Browser support (R57, `.browserslistrc`) and WCAG 2.2 AA are unchanged.
  - Update the active rules: DoD item 2, README, and the CI and Playwright comments.
  - The acceptance criteria and evidence of completed stories are not rewritten. A narrow supersession reference to 6.9 goes in the epic Notes Decision at Done closure.
  - A concise removed / consolidated / retained summary, not a governance artifact.
- **D2 Workers: 2 in CI (2A).** On a concurrency failure, investigate isolation and shared state before falling back to 1. No retries.
- **D3 Docs-only classification (3A).** It lives inside the existing job.
  - Conservative file allowlist. Whole `docs/` or `_bmad-output/` directories are never allowlisted by path.
  - Deletions, renames, mixed diffs and detection failures are all handled. Fail closed: when classification is uncertain, the full job runs.
  - A docs-only PR skips setup and test steps, and the job still ends green and reports why.
  - A push to `main` always runs the full suite. All other jobs are untouched.
  - The classifier gets a lightweight test.
- **D4 UI cleanup (4A).** All listed items, with byte-identical compiled CSS for the SCSS refactors. Behaviour is unchanged, with no speculative abstraction or unrelated churn.
- **D5 Favicon (5A).** `favicon.ico` only. The Owner approves it visually at 16 and 32 px.
- **D6 Work index (6A).** F2 is recorded as a new-story candidate for the PO. It is not implemented, and no other workflow starts during 6.9.
- **D7 Scope.** One cohesive story with separate commits per deliverable. About 270 executions and a 3–3.5 min job are goals, not thresholds. Evidence keeps local execution time apart from GitHub Actions wall-clock time. Final CI timing may be recorded at PR and post-merge verification.
- **D8 Classifier evidence (Owner, 2026-11-29, at plan approval).**
  - No standalone docs-only PR is created to demonstrate the classifier. The planned unit tests verify it.
  - The first naturally occurring docs-only PR is recorded as deferred live CI evidence. This never blocks 6.9 Done.
  - Kept: the coverage guarantees, fail-closed behaviour, 2 workers, zero retries, the historical acceptance criteria, and separate deliverable commits.

## Boundaries & Constraints

**Always:**
- The SP-7 browser rows and the hostile-text DOM checks run on all three engines.
- CSP and console checks, the Tab walk, the skip link, Ukrainian font rendering, hero fit, no-JS behaviour and axe run on the representative pages on every engine.
- axe runs on every distinct public page on Chromium, with unchanged tags and threshold.
- The Spike 6.8 closure (6 files, diff SHA-256 `4fce965e…adb7`) is the first separate `docs(bmad)` commit, unchanged.
- SP-F2, CSP and real-host evidence limitations are preserved. Everything remains LOCAL emulation.

**Never:**
- New features, a performance CI gate, or an SP-F2 Lighthouse rerun.
- New dependencies, CI caching (story 1.2), new workflows, or third-party actions.
- Retries.
- Writes to ticket files.
- Removing component exports that Preview may use (AD-13).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Docs-only PR | Every added, modified, deleted or renamed path (old and new) is an allowlisted `.md` | Setup and test steps skipped; job green; summary names the reason and the files | — |
| Mixed PR | Any non-allowlisted path, e.g. `_bmad-output/**/*.mjs`, `*.png`, `apps/**/*.md` | Full job | — |
| Detection failure | No merge parent, git error, empty list, or unknown status | Full job | Fail closed |
| Push to `main` | Any change | Full job, classifier not consulted | — |
| Favicon | GET `/favicon.ico` on the static host | 200 `image/x-icon`, MC signal plate, no CSP violation or console error | — |

</frozen-after-approval>

## Code Map

- `playwright.config.ts` -- add `grep: /@cross-engine/` to the `site-firefox` and `site-webkit` projects. Remove `cms-firefox` and `cms-webkit` (DoD: CMS screens other than critical flows run on one engine plus axe). Set `workers: CI ? 2 : undefined` and keep `retries: 0`. Update the header comment.
- `e2e/site/pages.ts` -- next to `PAGES` (9) and `NOT_FOUND` (5 URLs, 3 distinct bodies), add:
  - `REPRESENTATIVE_PAGES`: `/`, `/uk/`, `/uk/work/fixture-complete-project/` (fallback notice, long title, hostile text) and `/uk/work/fixture-bilingual-project/` (Cyrillic);
  - `REPRESENTATIVE_NOT_FOUND`: `/x`, `/en/work/not-in-fixture/`, `/uk/work/not-in-fixture/`.

  Update the "add each new page here" comment.
- Specs, executions now → target (Chromium / each of Firefox and WebKit), dispositions per Design Notes:
  - `pages.spec.ts`: 27 → 18 / 8
  - `header.spec.ts`: 54 → 27 / 14
  - `language-switch.spec.ts`: 35 → 17 / 5
  - `locale-routing.spec.ts` (SP-7): 21 → 21 / 19. The browser-free rows :332 (request) and :345 (file system) are Chromium-only.
  - `not-found.spec.ts`: 13 → 11 / 6
  - `project-page.spec.ts`: 70 → 30 / 6
  - `fonts.spec.ts`: 23 → 9 / 7
  - `motion.spec.ts`: 9 → 2 / 2
- `e2e/support/*` -- reuse; no new helpers. The `page-health.ts` D2 rule is unchanged.
- `tooling/ci-scope.mjs` (new, Node built-ins only) -- an exported pure `classify(entries)` plus a CLI.
  - The CLI runs `git diff --name-status --no-renames -z HEAD^1 HEAD` after checking that HEAD has 2 parents, and prints `docs-only` or `full`. Any error prints `full`.
  - Allowlist: a path ending in `.md` and not under `apps/`, `packages/`, `e2e/`, `tooling/` or `.github/`. Only the Tokens job reads a `.md` file (the DESIGN.md drift warning), and that job still runs. With `--no-renames`, a rename appears as a delete plus an add, and both paths must pass.
- `tooling/ci-scope.test.mjs` (new) -- picked up by the existing `tooling/**/*.test.mjs` Vitest include.
- `.github/workflows/ci.yml`, browser-a11y job (lines 111-145):
  - Checkout uses `fetch-depth: 2`.
  - A new `scope` step runs `node tooling/ci-scope.mjs` on `pull_request` only and writes `$GITHUB_OUTPUT` plus a `$GITHUB_STEP_SUMMARY` line.
  - The pnpm, install, build, browser-install and test steps get `if: steps.scope.outputs.run != 'false'`, so an empty output also runs the full job.
  - Update the comments. `tooling/check-workflows.mjs` must still pass.
- `apps/site/app/favicon.ico` (new) -- Next's top-level `app/` metadata file; the two root layouts live under route groups. Option B CSP has `img-src 'self'`; `e2e/support/static-host.mjs:40` maps `.ico`.
- UI cleanups:
  - `packages/public-ui/src/styles/_type.scss`: `role($role, $size)` and `reading-body` mixins for the about 13 role blocks in the `ProjectPage`, `NotFoundPage`, `HomePage`, `TitleBand`, `LanguageAvailabilityIndicator`, `SiteHeader` and `SkipLink` `.module.scss` files.
  - A `page-main` mixin for the 3 `<main>` flex and padding copies (contract with `base.css:16-20`).
  - `apps/site/scripts/finalize-export.mjs:19`: `LOCALES` from `@portfolio/contracts`.
  - `SkipLink.tsx:10,17`: drop `targetId`.
  - `TitleBand.tsx:7-10`: drop `"h2"` and fix the comment.
  - `_geometry.scss:33-72`: drop the unused `band` branch.
  - `public-ui/src/index.ts:3`: drop the root `tokens` re-export.
  - `HomePage.tsx:47` and `NotFoundPage.tsx:22-23`: fix the stale comments.
  - `LevelNav.module.scss:105`: drop the duplicate `min-width`.
- Docs:
  - `definition-of-done.md` item 2;
  - `README.md:255-288` (the browser matrix, how to add a page, the docs-only skip);
  - `CLAUDE.md` "CI runs every job" line (docs-only exception, `main` always full);
  - an appended `deferred-work.md` `## Story 6.9` section;
  - `docs/contribution-log.md`.
- Do not touch:
  - the literals in `locale-head-script.ts` and `locale-choice.tsx` (CSP hashes);
  - the e2e `UI` dictionary copy;
  - the `SiteFooter` tick row and the `SiteHeader` desktop overrides;
  - the public-ui primitive exports;
  - the historical story and plan files.

## Tasks & Acceptance

**Execution:**
- [ ] Working tree -- verify the closure diff SHA, then commit the 6 Spike 6.8 files alone (`docs(bmad): close spike 6.8 as done and record ad-17 sp-f2 results`).
- [ ] Baseline -- on the unchanged tree, record `playwright test --list` counts per project, the local `pnpm test:e2e` wall time, and the compiled CSS file hashes.
- [ ] `e2e/**`, `playwright.config.ts` -- apply D1 and D2 via tags and representative lists. Use `tag` plus project `grep`, not `test.skip`, so listed counts are real executions. Write the removed / consolidated / retained summary into Implementation Notes.
- [ ] `tooling/ci-scope.mjs`, `tooling/ci-scope.test.mjs`, `ci.yml` -- D3. Tests cover: docs-only; a mixed diff; a non-`.md` file in `_bmad-output` and in `docs`; an `.md` under `apps/`; a delete; a rename from or to a non-`.md`; empty input; an unknown status; a git failure.
- [ ] `apps/site/app/favicon.ico` -- a 16/32/48 px PNG-in-ICO signal plate: amber `signal` fill, `signal-ink` "MC", `chamfer.sm`, Fira Sans Extra Condensed 800. Render it once in Playwright Chromium from the self-hosted WOFF2 and pack it in a scratch script, with no committed generator. Add a `@cross-engine` e2e test: `/favicon.ico` returns 200 `image/x-icon`, and the icon `<link>` is in the head.
- [ ] UI cleanups (D4) -- after each SCSS step, rebuild and compare the CSS hashes with the baseline; they must be identical.
- [ ] Docs per the Code Map. `deferred-work.md` gets F1–F16 with their dispositions (Design Notes); add the contribution log and the Owner Learning Summary.

**Acceptance Criteria:**
- Given D1, when `pnpm exec playwright test --list` runs, then the counts per project are recorded next to the 764 baseline. Every group removed or narrowed on Firefox or WebKit is in the summary with where it still runs, and SP-7 lists all of its browser rows on each engine.
- Given the classifier tests, when `pnpm test` runs, then every I/O matrix row of the docs-only, mixed and detection-failure kinds yields the documented result.
- Given the 6.9 PR (a code change), when CI runs, then all 7 jobs pass, the browser job runs the full suite on 2 workers, and its job and test-step times are recorded against the baseline runs 46191275942 (6m53s) and 46192042859 (9m41s), separate from the local times.
- Given the built site, when `/favicon.ico` is requested on the three engines, then it returns 200 with no console error or CSP violation. The Owner approves it at 16 and 32 px (documented manual check).
- Given the D4 cleanup, when the CSS is compared, then it is byte-identical. The offline gzip-6 initial external JS of `/` stays ≤ 160,835 B (135,668 B before; SP-F2 method), and `pnpm check:bundle` passes.
- Given the Epic 6 deferred findings, when the sweep closes, then F1 is fixed, F2 is a recorded new-story candidate, and F3–F16 are recorded with their reason and owner.

## Design Notes

**Baseline:** CI log, main run 46192042859.
- About 100 s of fixed setup (install 8 s, build 32 s, browser install 47 s), then tests at 477 s: Chromium 74 s, Firefox 198 s, WebKit 176 s.
- There is no `workers` setting, so the 2-vCPU private runner runs 1 worker.
- Growth: 41 (Nov 10) → 173 (6.5) → 605 (6.6) → 764 (6.7).

**Expected after (estimates):** about 270 executions (Chromium about 137, Firefox and WebKit about 67 each, plus axe-gate 2). That is about 2.3–3.2 min of serial test time, and a 3–3.5 min job with 2 workers. The roughly 1.7 min of setup with no cache sets the floor.

**Dispositions:**
- **pages:** healthy and CSP checks merged into one load; axe on all pages on Chromium and on representative pages elsewhere.
- **header:** link crawl and blocked enhancements on Chromium only; Tab walk on the representative pages plus 1 not-found body; reflow and text spacing in one test.
- **language-switch:** the Tab test is deleted (the header walk covers it); attributes on all cases on Chromium; placement at 1280 and 320.
- **not-found:** axe on the 3 distinct bodies on every engine; export checks on Chromium only.
- **project-page:** the keyboard and reflow-320 tests are deleted (header covers them); the network check is folded into fonts; structure, `lang` and notice checks are Chromium-only (unit tests prove the logic); hostile text stays on all engines.
- **fonts:** preload as a single Chromium test.
- **motion:** 1 Homepage and 1 Project page.

**Deferred findings:**
- F1 favicon: fixed.
- F2 Work index: new-story candidate. F3 Work cell, F4 order and F5 header row 2 go into that story.
- F6 zero-Projects export: epic 9.
- F7 and F8: resolved.
- F9 link-scheme recheck: the future link-node story.
- F10 canonical link and F11 404 status and `noindex`: epic 18 and the real-host checks (4.4, 9.17, 9.13).
- F12 CLS, F13 VoiceOver language and F14 Firefox no-JS: accepted.
- F15 rejected low findings: kept with their original reasons.
- F16 theme script and no-flash check: epic 17.

**Done closure:** the epic Notes Decision names the superseded three-engine wording (epic R10, the Done-when axe line, and the 1.8, 6.4, 6.5 and 6.7 criteria) and points to 6.9.

## Verification

**Commands:**
- `git diff | shasum -a 256` before the first commit -- expected: `4fce965ea849ece1e7cf044568efa0eca047849009de583191d680aea918adb7`
- `pnpm exec playwright test --list` before and after -- expected: the per-project counts are recorded
- The full CI-order gate from CLAUDE.md, once on the final tree -- expected: all steps pass, with local `test:e2e` wall time recorded before and after
- `shasum` of the compiled site CSS before and after -- expected: identical
- The offline gzip-6 sum of `/`'s initial external scripts -- expected: ≤ 160,835 B

**Manual checks:**
- The Owner views the favicon at 16 and 32 px.
- PR CI job and step times are recorded.
- The live skip path is deferred evidence (D8): the first naturally occurring docs-only PR after merge records its run ID in `deferred-work.md`. It does not block Done.

## Implementation Notes

**Status: implemented; committed in the agreed split after the final Owner approval (2026-11-29).** Until that approval, nothing was staged or committed (Owner instruction), so the Spike 6.8 closure commit waited for it too. The closure diff SHA-256 was verified (`4fce965e…adb7`) before any change and saved as a patch outside the repository. `docs/contribution-log.md` gets the 6.9 entry appended after the closure lines, so `git apply --cached` of that patch still stages the closure alone, unchanged (checked: the patch applies cleanly to the index, and the other five files' diffs equal the patch byte for byte). The Owner approved the favicon on 2026-11-29; the PR CI timings are recorded at PR and post-merge verification.

**What changed**
- `playwright.config.ts`: `site-firefox` and `site-webkit` `grep: /@cross-engine/`; `cms-firefox` and `cms-webkit` removed; `workers: CI ? 2 : undefined`; `retries: 0` kept; header comment states the matrix.
- `e2e/site/pages.ts`: `CROSS_ENGINE` (`{ tag: "@cross-engine" }`), `onEngines(crossEngine)`, `isRepresentative(path, list)`, `REPRESENTATIVE_PAGES` (`/`, `/uk/`, `/uk/work/fixture-complete-project/`, `/uk/work/fixture-bilingual-project/`) and `REPRESENTATIVE_NOT_FOUND` (`/x`, `/en/work/not-in-fixture/`, `/uk/work/not-in-fixture/`); the "add each new page here" comment names the representative rule. No new `e2e/support` helper; the `page-health.ts` D2 rule is unchanged.
- Specs: tags and representative lists per the Dispositions (summary below). The favicon test is in `pages.spec.ts`.
- `tooling/ci-scope.mjs` (new): `isAllowlisted`, `classify`, `parseNameStatus` and `scopeOfHead(git)` (injectable git runner), plus the CLI. `tooling/ci-scope.test.mjs` (new): 16 cases (14 for the classifier, plus 2 added at review that read `ci.yml`: the scope step runs on `pull_request` only, and every later step is gated on `run != 'false'`).
- `.github/workflows/ci.yml` browser job: `fetch-depth: 2`; `Classify the change` (`id: scope`, `pull_request` only) after Node setup writes `run=true|false` and one summary line (plus the file list when skipped); the pnpm, install, build, browser and test steps carry `if: steps.scope.outputs.run != 'false'`. `pnpm check:workflows` passes. The step script was exercised locally with stubbed `node` outputs (docs-only, full, crash → `run=true`).
- `apps/site/app/favicon.ico` (new, 2,499 B): 16, 32 and 48 px PNG-in-ICO, amber `signal` (#ffc21a) plate with the `chamfer.sm` cut scaled from the 32px monogram (3/6/9 px), "MC" in `signal-ink` (#120d02), Fira Sans Extra Condensed 800 from the self-hosted WOFF2, rendered once in Playwright Chromium by a scratch script (not committed). Next emits `<link rel="icon" href="/favicon.ico?…" sizes="48x48" type="image/x-icon">` on every page, including the 404 bodies.
- public-ui: `_type.scss` `role($role, $size)` and `reading-body`; `label-mono` now uses `role`; `_layout.scss` `page-main`. `role` replaced 11 role blocks (ProjectPage heading, HomePage name and lede, TitleBand statement and title, LanguageAvailabilityIndicator, SiteHeader name and cell, SkipLink, plus the two `reading-body` users: ProjectPage paragraph and NotFoundPage line). The SiteHeader monogram, action and Language Switch blocks and the `data-link` mixin override a token (line height, size with tracking, weight), so they stay written out rather than adding parameters. `chamfer-frame` loses the unused `$corners: band` branch; `LevelNav` loses the duplicate desktop `min-width: 0`. `SkipLink` drops `targetId` (always `MAIN_CONTENT_ID`); `TitleBand` drops `"h2"`; the root `tokens` re-export is gone (no consumer; `@portfolio/public-ui/tokens` stays); the HomePage, NotFoundPage and TitleBand comments now say the app renders the header before and the footer after (each page renders `SitePageHeader` since 6.7). No component export was removed (AD-13).
- `apps/site/scripts/finalize-export.mjs`: `LOCALES` from `@portfolio/contracts`.
- Docs: DoD item 2, README (CI job line, coverage matrix, adding a page, docs-only PRs), the CLAUDE.md CI line, `deferred-work.md` `## Story 6.9` (F1–F16, the D8 evidence slot), `docs/contribution-log.md`.

**Coverage summary (removed / consolidated / retained).** Executions per spec from `playwright test --list`, Chromium / Firefox / WebKit:

| Spec | Before | After | Plan target |
|---|---|---|---|
| `pages.spec.ts` | 27 / 27 / 27 | 19 / 9 / 9 | 18 / 8 (+ the favicon test) |
| `header.spec.ts` | 54 / 54 / 54 | 28 / 15 / 15 | 27 / 14 |
| `language-switch.spec.ts` | 35 / 35 / 35 | 17 / 5 / 5 | 17 / 5 |
| `locale-routing.spec.ts` (SP-7) | 21 / 21 / 21 | 21 / 19 / 19 | 21 / 19 |
| `not-found.spec.ts` | 13 / 13 / 13 | 11 / 6 / 6 | 11 / 6 |
| `project-page.spec.ts` | 70 / 70 / 70 | 28 / 5 / 5 | 30 / 6 |
| `fonts.spec.ts` | 23 / 23 / 23 | 9 / 7 / 7 | 9 / 7 |
| `motion.spec.ts` | 9 / 9 / 9 | 2 / 2 / 2 | 2 / 2 |
| site total | 252 / 252 / 252 | 135 / 68 / 68 | ≈137 / ≈67 |
| `cms-*` | 2 / 2 / 2 | 2 / – / – | 2 |
| `axe-gate` | 2 | 2 | 2 |
| **all projects** | **764** | **275** | ≈270 |

- **Removed** (where the property is still checked):
  - Language Switch "reached by Tab after Contact" (14 cases) → the header Tab walk on the representative pages and `/x`, every engine; since review, the walk asserts every focused control fully in the viewport (WCAG 2.4.11), which the removed tests checked for the switch and the Home link.
  - Project page keyboard Home-link test (6) and 320px reflow (6) → the header Tab walk and the 320px reflow with text spacing on the representative Project pages, every engine.
  - Placement at 360 and 390px → 320 and 1280px stay, every engine.
  - `cms-firefox`, `cms-webkit` → `cms-chromium` (DoD: one engine plus axe).
  - Hero fit on `/en/` → `/` renders the same English hero; the `/en/` first-viewport check stays on Chromium.
  - Motion on 7 pages → `pnpm lint:motion` covers every style file; `/` and `/uk/work/fixture-complete-project/` on every engine.
- **Consolidated** (every assertion kept, one page load; the header 320px default-spacing check now runs in the text-spacing test, under `bypassCSP`, see Review Triage Log row 10): smoke + CSP/console (`pages`); blocked enhancements + link crawl, reflow + text spacing (`header`); the four no-JS structure tests, and the notice + no-empty checks (`project-page`); the Project page network check folded into the fonts own-origin test (now also no fetch or XHR); preload as one Chromium test over every page.
- **Chromium only, every page** (the per-page product checks): smoke + CSP, axe on every distinct public page (9 pages, 3 not-found bodies), blocked enhancements + link crawl, preload, Project structure, content `lang`, notice, 640px reflow, the switch attributes on every page and not-found body, not-found health on all 5 URLs, the export checks, the SP-7 browser-free rows (crawler request, built files), the fallback-stack check, the built-HTML hostile-text check and the slug check.
- **Narrowed on Chromium too** (to meet the plan's counts): the header 320px reflow + text spacing (9 → the 4 representative pages plus, after Owner review, `/en/work/fixture-complete-project/` on Chromium), the header Tab walk (9 → 4 + `/x`), the font own-origin check (9 → 4), the switch attributes and not-found axe on one URL per not-found body (5 → 3).
- **Retained on all three engines** (`@cross-engine`): all 19 SP-7 browser rows, the hostile-text DOM check, the favicon, and on the representative pages: smoke + CSP/console and axe, not-found health and axe on the 3 bodies, the Tab walk (+ `/x`), the 320px reflow with text spacing, the Homepage first viewport, no-JS and skip link on `/` and `/uk/`, font requests, the Ukrainian specimen, hero fit on `/` and `/uk/`, the switch on each Project and its placement, the no-JS composition and 640px reflow on the two representative Project pages, and motion on two pages.

**Deviations and decisions inside the plan's latitude**
- Counts differ slightly from the plan's goals (D7: goals, not thresholds): header 15 per non-Chromium engine (the Homepage block keeps its three checks on both representative Homepages), project-page 28 / 5. Total 274.
- The favicon status and type are read with `page.request` (each engine project's request context), and the browser decodes the icon through an `Image` under the emulated CSP. Reading the browser's own favicon request would depend on whether each engine fetches it automatically and on its cache.
- **CSS:** byte-identical to the baseline after the `role`/`reading-body` step, the `page-main` step and the `band`-branch removal (hashes below). Dropping the duplicate `LevelNav` `min-width` necessarily changes the CSS by exactly that declaration: `;min-width:0` (12 bytes) leaves `.current` inside `@media (min-width:720px)`, which renames the chunk. It is behaviour-neutral: the base `.current{min-width:0}` already follows `.cell`'s desktop `min-width:20%` in the same file (checked in the compiled CSS), so the element computes `min-width: 0` either way.
- The classifier allowlist is extension-based (`.md`, case-sensitive) outside `apps/`, `packages/`, `e2e/`, `tooling/` and `.github/`; only `A`, `M` and `D` statuses count, so a type change, copy or unmerged entry runs the full job.
- **Bundle check (not in the Code Map; needed by F1):** the first full gate failed at `pnpm check:bundle` with "no browser output for route /favicon.ico". Next turns `app/favicon.ico` into a static app route that ships no browser JavaScript, and the gate failed closed on any route without browser output. `tooling/check-public-bundle.mjs` now exports `FILE_ROUTES = ["/favicon.ico"]`: a listed route without browser output passes, every other one still fails closed, and a listed route that does have browser output is checked like any other. One test added in `check-public-bundle.test.mjs`; README "Public bundle" sentence updated. The allowlist and deny list are unchanged.

## Verification Record

Local macOS (14 cores), 2026-11-29. LOCAL times only; GitHub Actions times are recorded separately at PR and post-merge verification.

**Baseline (unchanged tree at `85844ac` plus the uncommitted Spike 6.8 closure, before any change):**
- Closure diff: `git diff | shasum -a 256` = `4fce965ea849ece1e7cf044568efa0eca047849009de583191d680aea918adb7`, as expected.
- `pnpm exec playwright test --list`: 764 (site-chromium, site-firefox and site-webkit 252 each; cms-chromium, cms-firefox and cms-webkit 2 each; axe-gate 2). Per browser: Chromium 256 (with axe-gate), Firefox 254, WebKit 254.
- `pnpm test:e2e`: 764 passed, 37 s wall (Playwright reported 37.4 s), local default workers.
- Compiled site CSS (`shasum -a 256`): `1d65a667…f45bc6` (`312y3nm89g2q0.css`) and `1235fe49…e902e01` (`39ft7z3-cbffj.css`).
- Offline gzip-6 of `/`'s initial external scripts (SP-F2 method: every `<script src>` in `out/index.html`, `noModule` excluded): 6 scripts, 458,396 B raw, 135,668 B gzip-6, matching SP-F2.

**Final tree (after the review patches; rerun by the orchestrator):**
- `pnpm exec playwright test --list`: 274 at the gate run (site-chromium 134, site-firefox 68, site-webkit 68, cms-chromium 2, axe-gate 2). After the Owner-review change: **275** (site-chromium 135; Firefox and WebKit unchanged). Per browser: Chromium 139 (with axe-gate), Firefox 68, WebKit 68. SP-7 lists all 19 browser rows on each engine, plus its 2 browser-free rows on Chromium.
- Full CI-order gate, run once as one chain (`build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test`, `test:integration`, `test:build`, `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`, `test:e2e`), then `test:integration` again on PostgreSQL 17. All passed:
  - `test`: 1,196 tests (including 16 `ci-scope` cases and the new bundle-check case);
  - `test:integration`: 342 on PostgreSQL 18 and 342 on PostgreSQL 17 (digest-pinned loopback containers from README);
  - `test:build`: 7;
  - `audit:deps`: no blocking advisory, 1 existing review finding (dev-only `minimatch`);
  - `check:bundle`: 7 routes, the same allowlisted origins;
  - `test:e2e`: 274 passed, 17 s wall (Playwright reported 16.8 s), local default workers.
- Two-worker stability (`playwright test --workers=2`, the CI setting, `retries: 0`): 3 consecutive runs, 274 passed each, no failure or flake, 34.4 / 34.6 / 34.9 s.
- Local like-for-like timing (same machine; the baseline measured in a temporary worktree at `85844ac`, removed afterwards):

  | Workers | Before (764) | After (274) | Change |
  |---|---|---|---|
  | 1 (CI before 6.9) | 162 s | 63 s | −61% |
  | 2 (CI after 6.9) | 88 s | 35 s | −60% |
  | default (local) | 37 s | 17 s | −54% |

  Local 1 → 2 workers with the new matrix: 162 s → 35 s (−78%). These are LOCAL times; GitHub Actions times come from the PR run.
- Compiled site CSS: identical to the baseline after each SCSS refactor step (`role`/`reading-body`, `page-main`, the `band` branch). After the `LevelNav` step, `39ft7z3-cbffj.css` is still `1235fe49…e902e01`, and the other file is `4320ff60…64de8a` (`23b1ynwmwb8ju.css`). It differs from `312y3nm89g2q0.css` only by the removed `;min-width:0` (28,712 → 28,700 B); see Deviations.
- Offline gzip-6 of `/`'s initial external JS: 135,668 B (6 scripts, 458,396 B raw), unchanged, ≤ 160,835 B.
- Favicon: `out/favicon.ico` (2,499 B) is served 200 `image/x-icon`, linked in every page's head and decoded with no CSP violation or console error on all three engines (the `@cross-engine` test).

**Manual checks and deferred evidence:**
- Favicon at 16 and 32 px: **approved by the Owner on 2026-11-29**, on light and dark tab backgrounds. The renders are local files, not committed.
- PR CI job and step times on 2 workers, against runs 46191275942 (6m53s) and 46192042859 (9m41s): pending (no PR yet).
- The live docs-only skip: deferred (D8), with its slot in `deferred-work.md`.

## Owner Review (2026-11-29)

The Owner accepted the 764 → 274 reduction and the measured local timings, and decided:
- **CSS exception:** the 12-byte `LevelNav` difference (`;min-width:0`, a redundant declaration) is accepted as an explicit exception to byte-identical CSS. The acceptance criterion stays as written; this record is the exception.
- **Accepted:**
  - the font own-origin and privacy check on the representative pages;
  - the remaining coverage reductions;
  - the `FILE_ROUTES` exception for `/favicon.ico` (every other route without browser output stays fail-closed).
- **Restored:** the 320px reflow check (with text spacing) for one English Project page, `/en/work/fixture-complete-project/`, on Chromium only. English and Ukrainian text can wrap and overflow differently. The full page matrix is not restored.
- **Left as is:** the unused `#tokens` alias stays unchanged for now (deferred entry kept).
- **Scope:** no further broad refactoring or test-suite expansion.

Targeted verification of that change, per the Owner's instruction (the full gate is not repeated; PR CI verifies the committed tree):
- `--list`: 275 (site-chromium 135, site-firefox 68, site-webkit 68, cms-chromium 2, axe-gate 2);
- `header.spec.ts` on `site-chromium`: 28 passed, including the restored `/en/work/fixture-complete-project/` reflow;
- prettier, eslint and `tsc -p e2e` clean on the edited spec;
- the timings above were measured at 274; the extra test is one Chromium execution of about 0.1 s.

**Final Owner approval (2026-11-29):**
- The favicon is approved at 16 and 32 px, including on light and dark browser tab backgrounds. No further visual changes.
- The F4 and F5 wording in `deferred-work.md` is approved.
- The final suite of 275 E2E executions and all earlier coverage decisions are accepted.
- The implementation and review are approved for the agreed commit split and PR. Merge waits for a separate Owner approval. The story stays `built`, and Epic 6 stays open.

## Review Triage Log

Review 1 (2026-11-29), lens `quick`. Matrix audit before review: the "push to `main`" row had no automated test, so two `ci.yml` wiring tests were added to `tooling/ci-scope.test.mjs`.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | CSS acceptance criterion "byte-identical" not met: `LevelNav` duplicate `min-width` removal changes the CSS | low | rejected, surfaced to the Owner | Verified: the only difference is `;min-width:0` (12 B) in `.current` at bp-medium, and the base `.current{min-width:0}` applies unconditionally, so computed style is unchanged. D4 requires byte identity for the SCSS refactors, which hold; the criterion and a listed Code Map item cannot both hold, and the fix is a plan or Owner decision, not code. |
| 2 | Criteria 3 and 4 (PR CI timings, favicon approval) open | false | rejected | Not a defect in the diff: both are recorded as pending manual and PR evidence; the story stays *implemented, not verified* until they exist. |
| 3 | DoD item 2 tells authors to tag critical CMS flows, but no Firefox or WebKit CMS project exists, so the tag would silently run on Chromium only | medium | patch (fixed) | Verified in `playwright.config.ts`. DoD item 2 now says the story that adds the first critical CMS flow adds those projects with the same `grep`. |
| 4 | `ci.yml` test-step comment says the not-found suite must not be narrowed | low | patch (fixed) | Verified; the comment now describes the not-found split and keeps "do not skip or narrow" for the SP-7 browser rows. |
| 5 | README motion paragraph says every page in all three engines | low | patch (fixed) | Verified at `README.md:114`. |
| 6 | README says `tokens` is exported from `@portfolio/public-ui` | low | patch (fixed) | Verified at `README.md:72`; now `@portfolio/public-ui/tokens`. |
| 7 | `#tokens` subpath import is now unused, and CLAUDE.md still lists it | low | defer | Verified: `git grep "#tokens"` finds only `packages/public-ui/package.json:15`, CLAUDE.md and history. The fix edits CLAUDE.md (agent context), so it is deferred to `deferred-work.md`. |
| 8 | `playwright.config.ts` opening comment still says every app runs on three engines | low | patch (fixed) | Verified at lines 1–5. |
| 9 | `e2e/cms/pages.spec.ts` comment stale against the new DoD | false | rejected | It says only public pages and critical CMS flows need all three engines and other CMS screens need one engine plus axe; the new DoD item 2 still runs those flows' tagged tests on three engines and other screens on one, so the comment stays accurate. |
| 10 | Header 320px default-spacing reflow now runs under `bypassCSP` | low | rejected | Real: the merged test inherits `bypassCSP: true`. Unlikely to hide anything: an inline style or script the CSP would block raises a violation in the smoke + CSP test (every page on Chromium, representative pages on every engine), and the export checks reject inline styles. Splitting it back adds 12 executions or a same-origin stylesheet route, which is more than a direct correction. |
| 11 | Focus-not-obscured (WCAG 2.4.11) lost for the Language Switch and breadcrumb Home link | medium | patch (fixed) | Verified: the Tab walk checked the viewport ratio only for the skip link. It now asserts every focused control fully in the viewport; `header.spec.ts` passes on all three engines (57). |
| 12 | `en/` and `uk/` not-found bodies get no Tab walk | false | rejected | It matches the approved Design Notes ("Tab walk on the representative pages plus 1 not-found body"), and the summary states `/x`. |
| 13 | `classify()` "full" reasons put raw paths into the job summary | low | patch (fixed) | Verified: line 2 reaches `$GITHUB_STEP_SUMMARY`. The path and status are now `JSON.stringify`-encoded. |
| 14 | `deferred-work.md` F14 has no reason or owner | low | patch (fixed) | Verified; it now gives the Playwright Firefox storage-seeding hang and the Owner's acceptance (2026-11-28, Story 6.6 review row 4). |
| 15 | README coverage-matrix bullet overstates which checks run on which pages | low | patch (fixed) | Verified against the specs; it is now split into accurate bullets. |

## Owner Learning Summary

*AI-generated learning material (DoD item 11). The Owner does not rewrite or approve it, and it never blocks `done`.*

**1. What was implemented.**
- **A Chromium-primary test matrix.** Chromium still runs every site test. Firefox and WebKit now run only tests tagged `@cross-engine`, which brings the listed executions from 764 to 275.
- **CI changes.** CI uses 2 Playwright workers. A docs-only pull request skips the browser job's setup and test steps.
- **The favicon.** A favicon now fixes the `/favicon.ico` 404 that SP-F2 found.
- **UI cleanups.** Small public-UI cleanups. The Sass refactors leave the compiled CSS byte-identical; only the dead duplicate `LevelNav` `min-width` declaration leaves it.
- **A record of the deferred findings.** `deferred-work.md` holds all 16 Epic 6 deferred findings.
- **The modules involved:**
  - `playwright.config.ts` decides which project runs what;
  - `e2e/site/pages.ts` holds the tag and the representative page lists;
  - `tooling/ci-scope.mjs` decides "docs-only or full";
  - `ci.yml` acts on that decision;
  - `apps/site/app/favicon.ico` is a Next metadata file;
  - `packages/public-ui/src/styles/*` holds the new Sass mixins.

**2. How it works.**
- **Tags and grep.** Playwright attaches a test's `tag` to its title (`… @cross-engine`). The Firefox and WebKit projects set `grep: /@cross-engine/`, so Playwright never schedules an untagged test on them. This differs from `test.skip`: a skipped test still counts in `--list` and still opens a worker slot. With `grep`, the listed count is the real number of executions.
  - `onEngines(isRepresentative(path))` returns the tag for the four representative pages and `{}` (Chromium only) for every other page.
- **The docs-only classifier.** On a `pull_request` event, `actions/checkout` checks out GitHub's temporary merge commit. Its first parent is the base branch and its second is the PR head. `fetch-depth: 2` fetches the merge commit and both parents.
  - The script runs `git diff --name-status --no-renames -z HEAD^1 HEAD`, which lists every path the PR would change on the base.
    - `-z` separates entries with NUL bytes, so a path with spaces or newlines cannot be misread.
    - `--no-renames` turns a rename into a `D` of the old path plus an `A` of the new one, so both names are checked.
  - The step writes `run=false` to `$GITHUB_OUTPUT` only on `docs-only`. The later steps run when `steps.scope.outputs.run != 'false'`, so a missing or empty output (a push to `main`, a crash) still runs them.
- **The favicon.** A file named `app/favicon.ico` at the top of the App Router is a *metadata file*. Next copies it into the export and adds `<link rel="icon">` to every page, even with two root layouts under route groups.
  - The ICO format can hold PNG images (Windows Vista and later). The file is a 6-byte header, one 16-byte directory entry per size, then the three PNGs.
- **The Sass mixins.** `role($role, $size)` writes the five declarations of a typography role in the same order the components used, which is why the minified CSS did not change by a single byte.

**3. Why this approach.**
- **The test matrix.** Most of the Firefox and WebKit time re-ran Chromium's page × locale × viewport product. Those checks test what the server sends (DOM structure, attributes, files), and that is the same in every engine.
  - The checks that differ between engines stay on all three, on pages chosen to cover the content variety: layout and reflow, keyboard focus, fonts, no-JS behaviour, storage, CSP and axe.
  - The long fallback title, hostile text and Cyrillic are each on at least one representative page.
- **The classifier.** Its allowlist is by extension and outside named trees, never by directory. A `.mjs` harness or a PNG inside `_bmad-output/` is code or evidence that a test might read, so it must run the full job.
- **Failing closed.** The classifier falls back to `full` on any doubt. A wrongly skipped job is a silent hole, while a wrongly run one only costs minutes.
- **The ICO.** Owner Decision D5 chose `favicon.ico` only: it is the path browsers request on their own when no icon is linked (the SP-F2 404), and every engine reads it.

**4. Important details.**
- **Adding a page.** A new page goes in `PAGES`, which covers it on Chromium. Add it to `REPRESENTATIVE_PAGES` only if it brings an engine-sensitive shape the current ones lack. Tag a new test `CROSS_ENGINE` when it is engine-sensitive, a security check or an SP-7 row. An untagged test silently runs on Chromium only.
- **Two workers.** Tests run in parallel on a 2-vCPU runner. Any test that shares state across tests (a file, a port, a stored preference outside its own browser context) could now flake. D2 says to investigate such a failure as isolation, never to retry it.
- **The docs-only path is untested in CI.** It is unit-tested only, and its first live run is deferred evidence (D8). A push to `main` always runs everything, so a mistaken skip on a PR is still caught after merge.
- **The bundle gate.** It failed closed on the favicon route, which has no browser output. A one-entry `FILE_ROUTES` list fixes it without weakening the rule for every other route.
- **One unavoidable CSS change.** Removing the duplicate `LevelNav` `min-width` changes the CSS by that one declaration. The cascade already made it dead.
- **No real-host claim.** Everything stays LOCAL emulation. Real-host favicon delivery, headers and 404 behaviour are still 4.4, 9.17 and 9.13.

**5. Verification.** The final tree ran the full CI-order gate; the results, the CSS hashes and the gzip-6 JS figure are in the Verification Record. Still unverified:
- PR CI on 2 workers and its timings;
- the first live docs-only skip (D8).
