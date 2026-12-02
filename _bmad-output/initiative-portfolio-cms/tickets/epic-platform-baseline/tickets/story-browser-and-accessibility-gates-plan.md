---
title: 'Browser and accessibility gates'
type: 'chore'
ticket: '8'
created: '2026-11-09'
status: 'done'
baseline_revision: '0297bb7d79cbc469a1ee0772c0b919896cc6cf33'
route: 'full'
route_source: 'auto'
risk: 'low'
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

**Problem:** No browser target is committed and nothing runs the site or CMS in a real browser or checks accessibility, so engine-specific breakage and serious axe violations would reach `main` unnoticed, and story 6.4's acceptance checks have nothing to run on (R2, R3; AD-17 NFR-COMPAT-1, AD-20 PR gates).

**Approach:** One root `.browserslistrc` read by both Next apps; a root Playwright config that serves the built static site and the built CMS, runs a smoke test and an axe check per page on Chromium, Firefox and WebKit, and fails on serious or critical violations with the rule and element named; a new CI job runs it.

## Boundaries & Constraints

**Always:**
- Exact pins (AD-22) in the root `package.json`; frozen lockfile.
- The new CI job obeys the existing workflow rules: SHA-pinned actions only (`actions/checkout`, `actions/setup-node`), no cache, no `actions/upload-artifact`, `persist-credentials: false`; `pnpm check:workflows` stays green.
- Smoke and axe tests run on all three engines for both apps (ticket R2; the DoD one-engine rule applies to later non-critical CMS screens).
- axe runs the WCAG 2.0/2.1/2.2 A and AA tags plus `best-practice` (PRD target WCAG 2.2 AA); only `serious` and `critical` impacts fail. The failure message lists rule id, impact, help text, help URL and each element's CSS target.
- Failure reporting lives in the CI log and GitHub annotations only (Playwright `github` + `list` reporters); traces, screenshots and HTML reports are never uploaded.

**Decisions (Owner, 2026-11-09):**
- Scope limited to: shared browserslist, three-engine Playwright smoke tests, coverage of the existing site and CMS scaffold pages, axe checks failing on serious/critical, one dedicated CI job with actionable failure output. Standard Playwright features only.
- Merge blocking follows story 1.2: CI failures produce failing checks and the Owner never merges a red PR. The private GitHub Free repository does not enforce required checks; no new infrastructure or plan upgrade. "Blocks the PR" is therefore *implemented, not verified*, and the README says so.
- Plan approved with: Python's standard-library HTTP server for the static site, `next start` for the CMS, a dedicated CI job, no browser caching, no extra test infrastructure; plan length accepted.
  - *Superseded in part 2026-12-02 (CI performance initiative, Owner-approved; outside BMAD):* the one dedicated CI job is now three parallel jobs, one per engine (Chromium with the CMS and `axe-gate` projects, Firefox, WebKit), each installing only its own browser. No browser caching still holds, and the tests, coverage, workers and retries are unchanged. The decision above and this story's evidence are unchanged.
- (Approval clarification 1) **Declared support ≠ tested matrix.** `.browserslistrc` declares the supported browsers (compile targets). Playwright tests only the three engine binaries bundled with the pinned `@playwright/test` (Chromium, Firefox, WebKit) on desktop Linux in CI. No document, test name or summary may claim coverage of several release versions, branded Chrome/Edge/Safari, or real mobile browsers. Discovery of the root file by Next 16 (webpack and Turbopack) is proven through Next's own resolver; what Turbopack's compiler does with the query is not independently verified.
- (Approval clarification 2) **Maintainable smoke tests.** Shared infrastructure (config, server start-up, axe helper, generic page-health check) holds only page-agnostic checks; page-specific expectations live in per-app spec files and never assert scaffold text. Story 6.4 changes only spec files. Every run starts its own servers (`reuseExistingServer: false`); a busy port fails the run instead of testing an unrelated instance.
- (Approval clarification 3) README and the axe helper state that automated axe checks are not a complete WCAG 2.2 AA audit; manual checks (keyboard, screen reader, both themes) remain required by the PRD.

**Never:**
- Visual regression, screenshot baselines, a broad E2E suite, a JavaScript budget (SP-F2, Launch), story 1.9 work (dependency audit, bundle composition).
- Homepage style lint or computed-animation checks (story 6.4 R4).
- New GitHub actions, Playwright Docker images, caching of browsers, artifact upload, test retries that hide failures.
- Changes to product pages beyond what an axe failure on the current tree strictly requires (none expected); edits to ticket files, `_bmad/**`, `CLAUDE.md`; commits.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Clean tree | built site and CMS | 12 page tests (2 apps × 3 engines × smoke + axe) pass | No error expected |
| Serious/critical violation | page with `<img>` without `alt`, `<button>` with no name | test fails; message names `image-alt`, `button-name`, impact and the `img` / `button` targets | fix the markup |
| Moderate/minor only | page without `<h1>` | not reported, test passes | none |
| One engine fails | assertion fails only in WebKit | `playwright test` exits 1; annotation names the `site-webkit` project and test | fix for that engine |
| Not built | `apps/site/out` or `apps/cms/.next` missing | web server or page load fails with a clear error | run `pnpm build` first |
| Port busy | anything already listening on 3100 or 3101 | Playwright refuses to start and names the port; no test runs against it | stop the other process |
| Invalid browserslist query | typo in `.browserslistrc` | browserslist test fails (Next would silently fall back to its default targets) | fix the query |
| Uncaught page error | script throws on load | smoke test fails, naming the error | fix the page |

</frozen-after-approval>

## Code Map

- `.browserslistrc` (new, root) -- query: `last 2 Chrome major versions`, `last 2 Edge major versions`, `last 2 Firefox major versions`, `last 2 Safari major versions`, `last 2 iOS major versions`, `last 2 ChromeAndroid major versions`.
- Next 16.4.5 discovery (read in `node_modules`, 2026-11-09): `next/dist/build/get-supported-browsers.js` `getSupportedBrowsers(dir, dev)` calls Next's bundled `next/dist/compiled/browserslist` `loadConfig({ path: dir })`, which walks up from the app dir to the root file. Both `webpack-config.js` and `turbopack-build/impl.js` (plus `server/dev/hot-reloader-turbopack.js`) call it; Turbopack receives it as `browserslistQuery`. Any error is swallowed and Next falls back to `MODERN_BROWSERSLIST_TARGET` (`chrome 111, edge 111, firefox 111, safari 16.4`). With Next's bundled caniuse data the query resolves to chrome 156–157, edge 155–156, firefox 158–159, safari 26.0–27.2, ios_saf 26.0–27.0, and_chr 157 (caniuse lists only the current Android Chrome). Targets move only when Next (and its bundled caniuse data) is upgraded.
- `package.json` (root) -- devDeps live here. Add `@playwright/test` 1.65.0, `@axe-core/playwright` 4.14.0 (verified on npm 2026-11-09). No standalone `browserslist`: the test uses Next's resolver. Scripts: `test:e2e` = `playwright test`; `typecheck` gains `&& tsc -p e2e`.
- `apps/site` -- `output: "export"`, built page at `apps/site/out/index.html`; layout sets `lang="en"`, title "Portfolio"; `page.module.scss` uses Dark tokens (`:root` maps `--color-surface`/`--color-ink`). No `start` script (static export).
- `apps/cms` -- `next build` + `next start`; placeholder "Hello world!" page, `lang="en"`, title "Portfolio CMS".
- `.github/workflows/ci.yml` -- jobs `checks`, `tokens`, `secret-scan`; reuse their checkout / setup-node / pnpm / install steps verbatim for the new job.
- `tooling/check-workflows.mjs` -- existing hardening rules; no change.
- `vitest.config.mts` -- includes `tooling/**/*.test.mjs` and `{apps,packages}/*/src/**`; `e2e/**` is not matched, keep it that way.
- `eslint.config.mjs`, `.prettierignore`, `.gitignore` -- add `test-results/` and `playwright-report/` to ignores.
- `README.md` "Continuous integration" -- add the new job and local commands; advisory-CI paragraph already exists.
- `docs/contribution-log.md` -- LR-2 entry format: date/story, AI proposed, Owner, Notes.
- Do not change: `_bmad/**`, `.claude/**`, ticket files, `CLAUDE.md`.

## Tasks & Acceptance

**Execution:**
- [x] `.browserslistrc`, `package.json`, `pnpm-lock.yaml` -- browserslist, devDeps, scripts -- R2 "defined once".
- [x] `tooling/browserslist.test.mjs` -- Vitest: for `apps/site` and `apps/cms`, call Next's own `getSupportedBrowsers(appDir, false)` (resolved from that app with `createRequire`) and assert the result is not `MODERN_BROWSERSLIST_TARGET` and contains `chrome`, `edge`, `firefox`, `safari`, `ios_saf` (two majors each) and `and_chr` -- R2 AC1, proves discovery by the tooling that compiles.
- [x] `playwright.config.ts` -- `testDir: "e2e"`; projects `site-{chromium,firefox,webkit}` and `cms-{chromium,firefox,webkit}` (Playwright's Desktop Chrome/Firefox/Safari device presets, which run the bundled engines; per-app `testDir` and `baseURL`), plus `axe-gate` (Chromium, `e2e/support/axe.spec.ts`); two `webServer` entries on 127.0.0.1:3100 (site) and :3101 (CMS), `reuseExistingServer: false`; `forbidOnly` in CI, `retries: 0`, trace/screenshot off; reporters `github` + `list` in CI.
- [x] `e2e/support/axe.ts` -- `blockingViolations(page)` runs AxeBuilder with the Always tags, keeps serious/critical, returns one formatted line per violation; `expectNoBlockingViolations(page)` asserts the list is empty with the lines as message. Header comment: automated subset, not a WCAG 2.2 AA audit.
- [x] `e2e/support/page-health.ts` -- `expectHealthyPage(page, path)`: response 200, `html[lang]` set, non-empty `<title>`, exactly one `main` landmark, no `pageerror`. Page-agnostic only.
- [x] `e2e/site/pages.spec.ts`, `e2e/cms/pages.spec.ts` -- a per-app list of pages (today `/` only), each getting `expectHealthyPage` then `expectNoBlockingViolations`; page-specific expectations (e.g. `lang="en"`) go here, never scaffold text such as "Hello world!".
- [x] `e2e/support/axe.spec.ts` -- `page.setContent` fixture covering the matrix's violation and moderate-only rows; asserts rule ids and targets are named and moderate findings are not.
- [x] `e2e/tsconfig.json` -- strict, includes `e2e/**` and `../playwright.config.ts`.
- [x] `.github/workflows/ci.yml` -- job `browser-a11y` ("Browser and accessibility", `ubuntu-24.04`, `timeout-minutes: 15`): checkout, setup-node, pnpm, frozen install, `pnpm build`, `pnpm exec playwright install --with-deps chromium firefox webkit`, `pnpm test:e2e`.
- [x] `.gitignore`, `.prettierignore`, `eslint.config.mjs` -- ignore Playwright output.
- [x] `README.md`, `docs/contribution-log.md` -- job, local run (`pnpm exec playwright install`, `pnpm build`, `pnpm test:e2e`), advisory merge blocking; two short statements: "declared support (browserslist) vs tested engines (bundled Chromium, Firefox, WebKit on desktop)" and "axe is an automated subset, not a WCAG 2.2 AA audit"; where 6.4-style page tests go. LR-2 entry (static server, axe tags, no artifacts, Next-resolver browserslist test).

**Acceptance Criteria:**
- Given the current tree, when `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:workflows && pnpm test:e2e` runs locally, then all exit 0 and Playwright reports 12 page tests plus the axe-gate tests passed.
- Given a temporary engine-specific failing assertion (WebKit only), when `pnpm test:e2e` runs, then it exits 1 and names the WebKit project (documented manual check, reverted).
- Given a temporary `<img>` without `alt` on the site page, when `pnpm build && pnpm test:e2e` runs, then the site axe tests fail on all three engines naming `image-alt` and its element (documented manual check, reverted).
- Given the story PR, when GitHub runs `ci.yml`, then the `Browser and accessibility` job passes alongside the existing jobs, and its runtime is recorded (external check; *not yet run* until it happens).

## Implementation Notes

Status: *done* (DoD item 9). The acceptance criteria are verified locally and in CI on the PR and on `main`, the `bmad-build` review is complete, the story has no manual or external gates beyond the recorded local checks, no material blocker remains, and the Owner authorized completion on 2026-11-09. Merge blocking stays advisory (README), so "blocks the PR" remains *implemented, not verified*. See Completion below.

- **Deviation: `@types/node` 26.6.6** added to the root devDependencies (the apps' pin). Playwright's own declarations import `child_process`, `stream` and `fs`, and `playwright.config.ts` uses `node:fs`/`process.env`, so `tsc -p e2e` needs Node types. Also noted in the contribution log.
- **Lockfile side effect:** adding `@playwright/test` (an optional peer of `next`) collapsed the two `next@16.4.5` peer variants into one; `apps/cms` now resolves the same `next` snapshot as `apps/site` (with the `sass` and `@playwright/test` optional peers). No version changed.
- **axe tags:** `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa`, `best-practice`. axe-core 4.14 has no `wcag22a` tag; its WCAG 2.2 rules are tagged `wcag22aa`.
- **`webServer` uses `port`, not `url`.** With `url`, Playwright's pre-start check only rejects a listener that answers with an accepted status; a server answering 404 slipped past it (Next then failed with EADDRINUSE, which still failed the run), and a raw TCP listener that never answered stalled the check for as long as it stayed open. With `port`, any listener on 3100 or 3101 stops the run at once with `http://localhost:<port> is already used`.
- **Static server stderr ignored.** Python logs every request to stderr (about 140 lines per run); it is ignored so the CI log stays readable. A busy port is caught by Playwright's check before start-up, so no diagnostic is lost there.
- **Missing site build:** `playwright.config.ts` throws ``apps/site/out/index.html not found: run `pnpm build` first.`` at load, because the static server would otherwise answer 404 until the 60 s start-up timeout. The CMS needs no check: `next start` prints Next's own "Could not find a production build" error and the run fails.
- **Smoke vs axe tests:** the 12 page tests are one smoke test (`expectHealthyPage` plus the page's own `lang` expectation) and one axe test per page, app and engine, so a smoke failure and an axe failure are reported separately.
- **Pitfall for story 6.4:** Next's static export writes `/about` as `about.html` (no `trailingSlash`), and Python's server does not map `/about` to `about.html`. Pages other than `/` need either `trailingSlash: true` in `apps/site/next.config.ts` or spec paths with `.html`. Not changed here (out of scope).
- `pnpm test:e2e -- <file>` passes the `--` through to Playwright, so the filter is ignored; use `pnpm exec playwright test <file>` to run one file.

**Verification run (2026-11-09, local macOS, Node 26.13.0, Playwright 1.65.0 bundled Chromium, Firefox, WebKit 27.2):**

- `pnpm install --frozen-lockfile`: lockfile up to date. `pnpm format:check`, `pnpm lint`, `pnpm typecheck` (now including `tsc -p e2e`), `pnpm test` (113 tests in 4 files; 4 in `tooling/browserslist.test.mjs`), `pnpm build`, `pnpm check:workflows`: all exit 0.
- `pnpm test:e2e`: 14 passed (12 page tests across `site-*`/`cms-*` on three engines, plus 2 `axe-gate` tests), about 3.5 s after the browsers were installed.
- Browserslist resolved by Next's `getSupportedBrowsers` for both apps: chrome 156–157, edge 155–156, firefox 158–159, safari 26.0–27.2, ios_saf 26.0–27.0, and_chr 157. Typo `Firfox` in `.browserslistrc`: all 4 browserslist tests failed; reverted, 4 passed.
- Manual check, WebKit-only failure (AC2): a temporary `expect(browserName).not.toBe("webkit")` test in `e2e/site/pages.spec.ts`, run with `CI=1`: exit 1, `1 failed, 16 passed`, and a `::error` annotation titled `[site-webkit] › e2e/site/pages.spec.ts:23:1 › TEMP webkit-only probe`. Reverted (file restored from backup).
- Manual check, missing `alt` (AC3): a temporary `<img src="/missing.png" />` in `apps/site/app/page.tsx`, rebuilt, run with `CI=1`: exit 1, the three `site-*` axe tests failed with `[critical] image-alt: Images must have alternative text (https://dequeuniversity.com/rules/axe/4.14/image-alt?application=playwright) targets: img`; the CMS and smoke tests passed. Reverted and rebuilt; `git diff apps/` is empty.
- Manual check, uncaught page error: a temporary spec serving `<script>throw new Error("boom on load")</script>` through `page.route` and calling `expectHealthyPage`: failed on all three engines listing `boom on load`. Temporary spec deleted.
- Port busy: a raw TCP listener on 3100 → `Error: http://localhost:3100 is already used …`, no test ran; an HTTP server answering 404 on 3101 → `http://localhost:3101 is already used …`.
- Not built: `apps/site/out` moved away → the config error above; `apps/cms/.next` moved away → Next's "Could not find a production build" and `Process from config.webServer was not able to start`. Both restored.
- Not run: the `Browser and accessibility` job on GitHub (AC4) and its runtime; it runs when the story PR is opened. Discovery by Turbopack is proven through Next's resolver only; what Turbopack's compiler does with the query is not independently verified (Approval clarification 1).

**Review fixes (2026-11-09, pass 1):**
- `tooling/browserslist.test.mjs`: new test "uses the root config, not an app-level one" compares each app's `getSupportedBrowsers` result with the root's. Checked by the implementer with a temporary `apps/site/.browserslistrc` adding one query: only that test failed for `apps/site`; file removed.
- `README.md`: every Playwright command, including `--project=axe-gate`, `--project=cms-*` and `--list`, needs `pnpm build` first.
- `docs/contribution-log.md`: plan-decision outcome changed to `changed` with the three clarifications.

**Post-review verification (orchestrator, 2026-11-09, Node 26.13.0):** frozen install OK; `format:check`, `lint`, `typecheck`, `test` (115 tests: the browserslist file now has 6), `build`, `check:workflows` all exit 0; `CI=1 pnpm test:e2e` 14 passed. Independent re-run of the WebKit-only probe (temporary `e2e/site/zz-temp-probe.spec.ts`, then deleted): exit 1, `1 failed, 16 passed`, `::error` annotation titled `[site-webkit] › … › TEMP webkit-only probe`. `git diff -- apps/` empty.

**Remote CI (2026-11-09, Owner-authorized Git stage):** commits `c699844` (`ci: add playwright browser and accessibility gates`) and `72ef8c0` (plan) on `story/1-8-browser-and-accessibility-gates`; Lefthook gitleaks found no leaks on either. PR https://github.com/MaximChernenko/personal-portfolio/pull/6, run `42692939759` (`pull_request`, head `72ef8c02b1256fe91b3070f1be2858a995b6590f`): all four jobs success.

| Job | Result | Duration |
|---|---|---|
| Checks | success | 65 s |
| Tokens | success | 23 s |
| Secret scan | success | 8 s |
| Browser and accessibility | success | 101 s (steps 97 s) |

Browser job steps: set up Node 8 s, install pnpm 3 s, frozen install 6 s, `pnpm build` 15 s, **Playwright browser install with system deps 41 s**, `pnpm test:e2e` 21 s (Playwright: 14 passed in 20.4 s, 1 worker). Downloaded builds: Chrome for Testing 158.0.8127.18 (plus headless shell), Firefox 159.0, WebKit 27.2. The log shows all 14 tests: `site-` and `cms-` × chromium, firefox, webkit (smoke + axe each), plus the 2 `axe-gate` tests.

Local vs GitHub differences: the browser download took 41 s, well under the 2–3 min estimate in Design Notes; Playwright ran 1 worker on the runner (7 locally), so tests took 20 s instead of ~3.5 s, and the first WebKit test took 5.4 s (cold start). Failure reporting (non-zero exit, `[site-webkit]` annotation, axe rule and element) was verified locally with `CI=1`, the same reporters CI uses; no deliberately failing commit was pushed to GitHub (story 1.2 precedent: no test PRs).

Second PR run `42693374104` (`pull_request`, head `36abc5afaac8d848d229c276fa57c89f2741abfa`, after the CI-record commit): all four jobs success. Checks 68 s, Tokens 23 s, Secret scan 7 s, Browser and accessibility 192 s, of which the Playwright browser install took 117 s and `pnpm test:e2e` 28 s (14 passed in 27.6 s, 1 worker). The browser download varies between runs (41 s and 117 s), so the job takes about 1.5–3 min.

- Owner approval (2026-11-09): the implementation, review findings, local verification, PR CI results and documented limitations were accepted, no further code changes were required, and PR #6 was approved for merge.

**Completion (2026-11-09):** PR #6 was merged into `main` as merge commit `6e65289baa5a85425067572a6219ff87277eef90` (`ci: merge playwright browser and accessibility gates (#6)`), pinned to the verified head `159acdb91d71955d6c6652b6e0f10fb41b7f9fe2`, with no checks bypassed. The final PR run `42696208220` on that head: Checks, Tokens, Secret scan and Browser and accessibility all success (browser job 117 s). The post-merge `push` run on `main`, `42696586988`: all four jobs success; Browser and accessibility 125 s, of which the browser install took 54 s and `pnpm test:e2e` 27 s (14 passed in 26.5 s). All four branch commits (`c699844`, `72ef8c0`, `36abc5a`, `159acdb`) are in `main`; the branch was deleted locally and on GitHub. Effort: not reported; the `effort-log.md` row stays empty and does not block `done`.

## Plan Change Log

## Review Triage Log

Pass 1 (2026-11-09, lens `quick`): high 0, medium 0, low 6, false 1, maybe-false 0. No intent_gap or bad_plan; 3 patches sent to the implementer; 0 deferred.

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | Browserslist test does not prove the root file is the one used; an app-level config would pass | low | patch | Next's `loadConfig({ path })` stops at the first config walking up, and the test only rejects the fallback. Direct correction: assert each app's result equals `getSupportedBrowsers(ROOT, false)`. |
| 2 | Lockfile: `apps/cms`'s `next` now resolves with the `sass` peer, so an undeclared `.scss` import in the CMS would build | low | rejected | Confirmed (`apps/cms/node_modules/next` → snapshot with `sass@1.106.1`, previously without). Harm is limited to not catching a missing `sass` declaration; AD-17 already requires `.module.scss` in the CMS, so the dependency will be declared anyway. Fix needs pnpm peer-resolution settings, beyond a direct correction. Surfaced to the Owner. |
| 3 | `stderr: "ignore"` on the static server hides Python start-up errors (missing `python3`, bind failure) | low | rejected | Real but unlikely: `python3` ships with the runner and macOS, a busy port is pre-checked by Playwright, and the exit code (e.g. 127) is still reported. Removing the ignore adds ~140 request lines per run to the CI log. The notes' "no diagnostic is lost" is scoped to the busy-port case and is accurate. |
| 4 | `expectHealthyPage` checks `pageerror` right after `load`; errors thrown later (effects after hydration) can be missed | low | rejected | Real in principle; the current pages run no post-load client code, so nothing is missed today. The fix (an extra wait) guards a state not demonstrated. Surfaced to the Owner as a note for the first story with client islands. |
| 5 | Missing-build check and both `webServer`s apply to every invocation, so `--project=axe-gate`, `--project=cms-*` and `--list` need `pnpm build` too; README silent | low | patch | Confirmed in `playwright.config.ts` (top-level `existsSync` throw; unconditional `webServer` array). Direct correction: one README sentence. |
| 6 | No way to run a CMS page on one engine as the DoD allows for non-critical screens | false | rejected | A later spec file can restrict engines itself (`test.skip(({ browserName }) => browserName !== "chromium")`) without touching shared config, so no shared structure must change. |
| 7 | Contribution-log outcome "accepted … with three clarifications" is outside the log's allowed values | low | patch | Format section allows `accepted`, `changed`, `rejected`, `pending review`; the clarifications changed the proposal. Direct correction: `changed` plus the clarifications. |

## Design Notes

**Serving the static site.** `next start` cannot serve `output: "export"`. The plan uses Python's standard library server, `python3 -m http.server 3100 --bind 127.0.0.1 --directory apps/site/out`: no new dependency or supply-chain surface, preinstalled on `ubuntu-24.04` runners and macOS. Alternative if the Owner wants Node-only tooling: pinned `serve` 14.2.7 (adds about ten transitive packages and an update check that must be disabled). The CMS uses its real production server: `pnpm --dir apps/cms exec next start -p 3101 -H 127.0.0.1`.

**CI cost.** No browser cache (story 1.2 rule), so every run downloads three browsers plus system libraries, an estimated 2–3 minutes; build about 1 minute; tests well under a minute. The job runs in parallel with `Checks`, so PR wall-clock grows from about 1 to about 5 minutes. Measured on the first PR run.

**Declared vs tested.** Browserslist decides what Next compiles for; Playwright proves the pages work in one build of each engine family. Neither proves behaviour on older releases or real phones; that stays a Launch-time manual concern, not this story.

**Why `retries: 0`.** Static placeholder pages are deterministic; a retry would turn a real engine flake into a silent pass.

## Verification

**Commands:**
- `pnpm install --frozen-lockfile` -- expected: success, lockfile unchanged
- `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build && pnpm check:workflows` -- expected: exit 0
- `pnpm test:e2e` -- expected: all projects pass on Chromium, Firefox, WebKit

**Manual checks (if no CLI):**
- The two injected-failure checks above, recorded in Implementation Notes with the observed output.
- First GitHub run of the new job on the story PR: status and duration recorded.

## Owner Learning Summary

*AI-generated learning material (Owner Learning Summary, `definition-of-done.md`). Not reviewed or approved by the Owner.*

**What was implemented.** A root `.browserslistrc` declares the supported browsers for both Next apps. A root Playwright setup (`playwright.config.ts`, `e2e/`) starts the built site and the built CMS, then runs a smoke test and an axe test per page on the Chromium, Firefox and WebKit builds bundled with `@playwright/test`. A new CI job, `Browser and accessibility`, builds, downloads the browsers and runs the tests.

**How it works.**

- *Browserslist:* Next calls its bundled browserslist with the app directory; browserslist walks up the folders until it finds a config, so one root file serves both apps. Next swallows any error and silently uses its default targets, which is why `tooling/browserslist.test.mjs` calls Next's own function and fails if the result equals that default.
- *Servers:* Playwright's `webServer` entries start Python's `http.server` on the static export (`apps/site/out`) and `next start` for the CMS, wait for their ports, run the tests, then stop both. `reuseExistingServer: false` plus `port` means any process already on 3100/3101 stops the run, so the tests can never hit a stale dev server.
- *Projects:* six projects (`site-*`, `cms-*` per engine) point at per-app spec folders with their own `baseURL`. The seventh, `axe-gate`, tests the axe helper on fixed HTML injected with `page.setContent`, so the gate itself is proven to catch `image-alt`/`button-name` and to ignore a moderate finding.
- *axe:* `@axe-core/playwright` injects axe-core into the page and returns violations with an `impact`. The helper keeps `serious` and `critical`, formats one line per rule with its elements' CSS selectors, and passes that text as the assertion message, which the `github` reporter turns into a PR annotation.

**Why this approach.** Python's server adds no npm dependency and is preinstalled on runners and macOS. Testing the built output, not `next dev`, checks what will actually ship. Splitting shared helpers (page-agnostic) from per-app spec files lets story 6.4 add pages by editing only the specs. No retries, traces or uploads: failures must be visible in the log, and nothing from a run is stored outside it.

**Important details and pitfalls.**

- Declared support is not the tested matrix: browserslist decides compile targets, Playwright tests one build of each engine on desktop. Neither proves older releases, branded browsers or real phones.
- axe catches only part of WCAG 2.2 AA; keyboard, screen-reader and theme checks stay manual.
- Run `pnpm build` before `pnpm test:e2e`; the tests use the built output, so a stale build tests old code.
- Python's server does not map `/about` to `about.html`; see Implementation Notes before adding site pages.
- `pnpm exec playwright install` must be re-run after a Playwright upgrade, because each version expects its own browser builds.
- CI downloads all three browsers and their system libraries on every run (no cache, by rule); that download is expected to be the main cost of the job.

- `expectHealthyPage` reads uncaught errors right after `load`. Errors thrown later (for example in effects after hydration) can slip through; the first story with client islands should decide whether to wait longer (review finding 4).
- Adding Playwright merged the lockfile's two `next` variants, so the CMS's `next` can now see `sass` even though `apps/cms` does not declare it (review finding 2). Declare `sass` in `apps/cms` when the CMS gets its first `.module.scss`.

**How to write and run browser and accessibility tests in later stories.**

- A new public page: add `{ path, lang }` to `PAGES` in `e2e/site/pages.spec.ts`. It then gets the shared smoke check and the axe check on all three engines. Page-specific assertions (headings, links, keyboard focus) go in the same file or a new `e2e/site/<page>.spec.ts`, never in `e2e/support/`.
- A new CMS screen: same pattern in `e2e/cms/`. For a non-critical screen the DoD allows one engine plus axe: `test.skip(({ browserName }) => browserName !== "chromium", "DoD: one engine")` in that spec.
- An accessibility check for a state reached by interaction (a dialog, an error message): drive the page there, then call `await expectNoBlockingViolations(page)`.
- Run everything: `pnpm build && pnpm test:e2e`. One file: `pnpm exec playwright test e2e/site/pages.spec.ts`. One engine: `pnpm exec playwright test --project=site-webkit`. Watch it: add `--headed` or `--ui`. Every command needs a fresh `pnpm build`, because the tests run against built output.
- Reading a CI failure: the job log and the PR annotation give the project (engine), the test and, for axe, one line per rule with its help link and the CSS selector of each element.

**Verification.** All local gates and `pnpm test:e2e` (14 tests) pass. The WebKit-only failure, the missing `alt`, an uncaught page error, a busy port, a missing build and a browserslist typo were each reproduced by hand and failed as specified, then reverted. On GitHub, PR #6 ran all 14 tests on the three engines in a 101 s job (41 s of it the browser download); "blocks the PR" stays implemented, not verified, because CI is advisory on this repository plan.
