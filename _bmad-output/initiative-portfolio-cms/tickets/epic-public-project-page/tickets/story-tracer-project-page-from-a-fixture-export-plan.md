---
title: 'Tracer: Project page from a fixture export'
type: 'feature'
ticket: '1'
created: '2026-11-13'
status: 'done'
baseline_revision: '3da4bd40b11c79ba34a436ad156848c024e61d63'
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

**Problem:** `apps/site` has never built a page from the public export, so the delivery model is still unproven: a static export from a versioned, Zod-validated export, with no data read at view time (AD-12, AD-24). Epics 6, 8 and 9 build on it.

**Approach:** Use the shortest working path. The site build reads one committed fixture export, validates all of it with `exportSchema` before any page is generated, and statically generates `/en/work/<slug>/` through a minimal `public-ui` `ProjectPage`. An invalid export fails the build and leaves no publishable output. The browser tests read the same fixture file.

## Owner Decisions (2026-11-13, planning)

1. **Fields: option A.** The page displays the four MVP Project page fields from EXPERIENCE.md: `title`, `summary`, `role`, `keyOutcomes`. The whole fixture export, including fields this story does not render (`evidenceLabel`, `technologies`, `period`), is still validated against `exportSchema`. Ticket criterion 4 was updated to match, with a dated Decision note, instead of being silently reinterpreted. Evidence Label, technologies and period presentation, and full composition, stay with 6.5 and the Launch stories.
2. **Plan length: keep the full plan**, including the Story 1.6 closure.
3. **Invalid builds:** the invariant is that an invalid export or incompatible version fails the build and leaves no successfully publishable artifact. `out/` need not stay byte-for-byte unchanged. Next.js behaviour is verified, not assumed (Design Notes). Real-build regression coverage stays, outside the regular unit-test suite, in the existing CI structure.
4. **Plan approval (Approve and stop).** The fixture-oriented `pnpm build` is acceptable for this story but is never a production-safe publication entry point. The future publication pipeline must use `build:export` with its intended `SITE_EXPORT_FILE`, never the committed fixture; that is Epic 9's responsibility. `build:export` and its tests stay focused on the approved failure conditions, with no deployment infrastructure or extra safeguards outside this story.

## Boundaries & Constraints

**Always:**
- The export path comes only from `SITE_EXPORT_FILE`. The loader and `build:export` have no default; a missing variable fails the build and names it. Only the fixture scripts (`build`, `dev`) set it to the committed fixture.
- `build:export` deletes `out/` before `next build`, so a failed build leaves no `out/` at all.
- One cached loader, called by the route's `generateStaticParams` and by the page, with `dynamicParams = false`. Its error names the file, then each issue as `path: message`.
- `trailingSlash: true` (AD-8 canonical form).
- `packages/public-ui` takes render-model values and labels as props and fetches nothing (AD-2). Labels live in `apps/site/app/site-identity.ts`. Rich text renders only as React text nodes.
- The fixture content is clearly synthetic: no client names, no employer data.
- The Story 1.6 closure is its own `docs(bmad)` commit in this PR. It records only facts confirmed by `git` and `gh`.

**Never:**
- No ISR, Proxy, Server Actions, Cache Components, runtime fetch, client component or `dangerouslySetInnerHTML`.
- No rendering of `evidenceLabel`, `technologies` or `period`.
- No `[locale]` segment, `/uk/` page, redirect, Language Switch, per-section `lang` or localized not-found page (6.6, 6.7).
- No slim title band, related-content route or final design order (6.5).
- No Work index.
- No API, CMS, database, `site-sync`, host configuration or `version.json`.
- No change to `packages/contracts` shapes.
- No test-only switch in `next.config.ts`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Valid fixture | one Project, `exportSchemaVersion: 1` | `out/en/work/<slug>/index.html` shows title, summary, role and key outcomes; `/` unchanged | none |
| Wrong version | `exportSchemaVersion: 2` | `build:export` exits non-zero; `out/` absent | message names `exportSchemaVersion` |
| Schema violation | e.g. smuggled `ndaSensitive`, blank title, bad slug, unordered `period` | exits non-zero; `out/` absent | message names the issue path |
| Unreadable input | variable unset, file missing, malformed JSON | exits non-zero | message names the variable or the file |
| Unknown slug | `/en/work/not-in-fixture/` | no file in `out`; HTTP 404 | none |
| Empty rich-text paragraph | `{"type":"paragraph"}` | not rendered | none |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/project-render-model.ts` -- `exportSchema`, `ProjectRenderLocale`, `Export`. Reuse as is.
- `packages/contracts/src/routes.ts` -- `routePath(ref)` gives `/en/work/<slug>/`. Use it to check each page's `route`.
- `packages/contracts/src/rich-text.ts` -- `RichText`: paragraphs, each with at most one text node.
- `apps/site/next.config.ts` -- `output: "export"`. Add `trailingSlash: true`; it keeps `out/404.html`, verified.
- `apps/site/app/layout.tsx` -- the shell (skip link, header, footer, `lang="en"`). Do not change.
- `apps/site/app/site-identity.ts` -- `labels`, `identity.name`. Add the section labels.
- `packages/public-ui/src/components/home-page/` -- the pattern to copy: `<main id={MAIN_CONTENT_ID} tabIndex={-1}>`, the `content-column` mixin, `@use` of `breakpoints`, `type`, `geometry`.
- `packages/public-ui/src/index.ts` -- the named re-exports. Leave `TitleBand` alone (its slim variant is 6.5's).
- `e2e/site/pages.ts` -- `PAGES` feeds the health, `lang`, axe, header, fonts and motion specs on all three engines.
- `e2e/site/header.spec.ts` (around line 264) and `fonts.spec.ts` (line 10) -- precedents for `javaScriptEnabled: false` and for e2e reading `apps/site` files with `fs`.
- `playwright.config.ts` -- serves `apps/site/out` statically: `/x/` resolves to `x/index.html`, a missing file returns 404.
- `vitest.config.mts` -- includes `apps/*/app/**/*.test.ts`. `apps/site/build-tests/` is outside every pattern.
- `.github/workflows/ci.yml` -- in the Checks job, Test is followed by Build. `tooling/check-workflows.mjs` enforces pinned actions and telemetry.
- Story 1.6 closure: the 1.6 plan (`status: 'built'`) and `docs/contribution-log.md`, section "Story 1.6". The 6.10 plan's PR and merge lines show the evidence format.

## Tasks & Acceptance

**Execution:**
- [x] Branch `story/6-1-tracer-project-page-from-fixture-export` from `main`, and set `baseline_revision` to the full `main` SHA.
- [x] **Commit 1 (`docs(bmad)`), the Story 1.6 closure.** Confirm first with `git rev-parse 3da4bd4`, `gh pr view 18` and `gh run view 43318100727`. Then set the 1.6 plan to `status: 'done'` with its PR, merge and `main` CI evidence lines, and add a "Completion" entry to the contribution log. Afterwards, delete the `story-1-6-closure-pending` memory.
- [x] `apps/site/fixtures/site-export.json` -- export v1 with one synthetic Project:
  - `availableLocales: ["en"]` and a `uk` English Fallback page;
  - two paragraphs and one empty paragraph in its rich text;
  - non-empty `technologies` and an ongoing `period`, both validated but not rendered.
- [x] `apps/site/app/site-export.ts` -- `readSiteExport(file)` reads the file, parses the JSON and calls `exportSchema.safeParse`, throwing one `Error` that names the file and every issue. `siteExport()` reads `SITE_EXPORT_FILE` relative to the app directory and caches the result.
- [x] `apps/site/app/site-export.test.ts` -- unit tests for every I/O matrix row except Unknown slug, plus the happy path.
- [x] `apps/site/package.json` scripts:
  - `build:export`: delete `out/` with a Node `rmSync`, then `next build`.
  - `build`: `SITE_EXPORT_FILE=fixtures/site-export.json pnpm run build:export`.
  - `dev`: the same variable, then `next dev`.
- [x] `apps/site/build-tests/invalid-export.test.ts` -- seed `out/index.html` as a stand-in for an earlier build. Then run `pnpm run build:export` once with a temporary fixture copy that has a wrong version and once with one that has a schema violation. Each run must exit non-zero with the issue in its output and leave no `out/`.
- [x] `vitest.build.config.mts` -- includes only `apps/*/build-tests/**/*.test.ts`, with a long `testTimeout`.
- [x] Root `package.json` -- `test:build` (`vitest run --config vitest.build.config.mts`) and `@portfolio/contracts` (`workspace:*`) as a devDependency for e2e; then `pnpm install`.
- [x] `.github/workflows/ci.yml` -- a "Build regression" step running `pnpm test:build` between Test and Build in the Checks job.
- [x] `CLAUDE.md` -- insert `pnpm test:build` before `pnpm build` in the full-gate command.
- [x] `apps/site/next.config.ts` -- `trailingSlash: true`.
- [x] `apps/site/app/en/work/[slug]/page.tsx`:
  - `dynamicParams = false`; `generateStaticParams` returns the export's slugs;
  - `generateMetadata` sets the title to `<Project title> — <Owner name>`;
  - renders `ProjectPage` from `locales.en`, and throws if `routePath(route)` is not `/en/work/<slug>/`.
- [x] `packages/public-ui/src/components/project-page/` (`ProjectPage.tsx`, `ProjectPage.module.scss`, `index.ts`) and `src/index.ts` -- an H1 title, then one `h2` section each for summary, role and key outcomes, using only existing tokens and mixins.
- [x] `apps/site/app/site-identity.ts` -- the labels "Summary", "Role" and "Key outcomes".
- [x] `e2e/site/pages.ts` -- reads the fixture with `fs`, parses it with `exportSchema`, exports the Project and adds its path to `PAGES`.
- [x] `e2e/site/project-page.spec.ts`:
  - with JavaScript disabled, the four fields are visible, and `technologies` and `period` values are absent;
  - with JavaScript on, loading makes no fetch, no XHR and no cross-origin request;
  - the unknown slug returns 404, and `out/en/work/` lists exactly the fixture slugs.
- [x] This plan and the contribution log -- add the 6.1 Owner Learning Summary (static export from a validated, versioned export), and the plan and implementation entries, including Owner Decisions 1–3.

**Acceptance Criteria:**
- Given the committed fixture, when `pnpm build` runs, then `/en/work/<slug>/` is static HTML showing title, summary, role and key outcomes, and loading it fetches nothing at runtime.
- Given a fixture with another export schema version or a schema violation, when `pnpm test:build` runs the real build, then the build fails, names the problem and leaves no `out/`.
- Given the built output, when a slug outside the fixture is requested, then no page exists for it.
- Given JavaScript is disabled on Chromium, Firefox and WebKit, when the page opens, then the four MVP fields are visible. The existing health, axe, header, fonts and motion specs also pass on it.

## Implementation Notes

- Branch created and Story 1.6 closure committed by the orchestrator before implementation: `3922523` (`docs(bmad): close story 1.6 as done with merge and ci evidence`), evidence confirmed with `git rev-parse 3da4bd4`, `gh pr view 18`, `gh run view 43318100727` and PR run `43317013980`; the `story-1-6-closure-pending` memory is deleted. Do not redo or amend it. The Story 6.1 work stays uncommitted and unstaged until the Owner authorizes the Git phase.

Status: built and reviewed (Quick lens; see the Review Triage Log); the full gate passes locally. Under DoD 8 it is not yet *implemented* (CI has not run on this branch) and not *verified*; it is not *done* (nothing committed, Owner authorization pending under DoD 9). The story names no external gate.

- **Loader.** `apps/site/app/site-export.ts` exports `readSiteExport(file)` (read, `JSON.parse`, `exportSchema.safeParse`; one `Error` naming the file, then one `  <path>: <message>` line per issue, `(root)` for an empty path), `siteExportFile(env, appDir)` (resolves `SITE_EXPORT_FILE` against `process.cwd()`, the app directory under `next build`/`next dev`; unset or empty throws naming the variable) and `siteExport()`, memoized per build process. Next's build workers each validate once; nothing is read at view time.
- **Route.** `apps/site/app/en/work/[slug]/page.tsx`: `dynamicParams = false`, `generateStaticParams` from the export's slugs, `generateMetadata` titled `<Project title> — <Owner name>`, the page renders `ProjectPage` from `locales.en` and throws when `routePath(route)` is not `/en/work/<slug>/`. A slug missing from the export calls `notFound()`; with `dynamicParams = false` it is never reached in the static export. `trailingSlash: true` exports `out/en/work/<slug>/index.html` and keeps `out/404.html`.
- **Component.** `packages/public-ui/src/components/project-page/` renders an H1 (`display-title`, uppercase) and three `section`s labelled by their `h2` (`heading-section`, uppercase), with `body-long` paragraphs at the 68ch measure. Rich text becomes React text nodes, one `<p>` per paragraph with content; an empty paragraph renders nothing. Labels are props (`labels.project` in `site-identity.ts`).
- **Deviation (small refactor).** The `content-column` mixin was local to `HomePage.module.scss`; it moved unchanged to `packages/public-ui/src/styles/_layout.scss` so `ProjectPage` reuses it instead of duplicating it. The Homepage's compiled CSS is equivalent; its header, fonts, motion and reflow specs still pass.
- **Scripts and CI.** `build:export` removes `out/` with `rmSync` and runs `next build`; `build` and `dev` set `SITE_EXPORT_FILE=fixtures/site-export.json`. `apps/site/build-tests/invalid-export.test.ts` seeds `out/index.html`, runs `pnpm run build:export` on a wrong-version and a smuggled-`ndaSensitive` copy, and asserts exit ≠ 0, the file and issue in the output, and no `out/`. `vitest.build.config.mts` (timeout 300 s), root `test:build`, the CI "Build regression" step between Test and Build, and the CLAUDE.md full gate were added. A missing `SITE_EXPORT_FILE` was also checked by hand: `build:export` exits 1 with "SITE_EXPORT_FILE is not set" and leaves no `out/`.
- **Fixture.** `apps/site/fixtures/site-export.json`: one synthetic Project (`fixture-tracer-project`), `availableLocales: ["en"]` with the `uk` English Fallback page, a summary with two text paragraphs around an empty one, two synthetic technologies and an ongoing period (no `end`). Placeholder `commit` `000…001`.
- **E2E.** `e2e/site/pages.ts` parses the fixture with `exportSchema` (root devDependency `@portfolio/contracts`) and adds the Project path to `PAGES`, so the health, `lang`, axe, header, fonts and motion specs run on it on all three engines. `project-page.spec.ts` covers the four fields with JavaScript disabled (one `<p>` per text paragraph), the absence of the technologies, the period's year and the Evidence Label, no fetch, XHR or cross-origin request with JavaScript on, a 404 for `/en/work/not-in-fixture/`, and `out/en/work/` listing exactly the fixture's slugs.

**Owner build-review decisions (2026-11-13):** approved for the Git phase (commit, push, PR, CI); merge and `done` need separate Owner approval after post-merge CI.
- (1) Zero-Project exports: deferred to Epic 9 (story 9.15, site-sync build job; 9.17's empty-live-set preflight depends on it), not 6.6. The fail-safe build failure is an accepted 6.1 limitation; no routing change, dummy Projects or special-case build infrastructure.
- (2) Ticket criterion 1 now names the four MVP fields, with a dated Decision note consistent with criterion 4.

**Verification on the final tree (2026-11-13, after the review patches):**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm test:e2e`: all passed (Vitest 15 files, 695 tests, 12 new in `site-export.test.ts`; `test:build` 2 tests; Playwright 98 passed on Chromium, Firefox and WebKit). Run by the orchestrator on the patched tree.
- Manual check (Claude, 2026-11-13): Chromium screenshots of `/en/work/fixture-tracer-project/` at 360 px and 1440 px in one launch. The page sits inside the shell (header, footer, dark tokens, brand fonts), with no horizontal overflow (`scrollWidth − clientWidth = 0` at both widths). The review patches (README and the build test only) cannot change what it observed. Owner review of the screenshots is not recorded.

**Completion (2026-11-14):**
- **PR #19** (`story/6-1-tracer-project-page-from-fixture-export`, commits `3922523` (Story 1.6 closure), `903fb4a`, `8cbd896`, `8b7d09f`): PR run `43490089927` on head `8b7d09fed3067f619a2cefc6a9f518ea3d69e683`, with Checks, Tokens, Secret scan and Browser and accessibility all successful. Merged with the Owner's approval on 2026-11-13 (19:16 UTC) as merge commit `4a84421af38958feebeb104a775dbeef12755ec1` (`feat(site): merge project page from a validated fixture export (#19)`).
- **`main`:** the `push` run on `4a84421`, `43490660534`, succeeded in all four jobs: Checks, Secret scan, Browser and accessibility, Tokens.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub.
- **Owner:** authorized marking Story 6.1 `done` on this evidence, with the closure recorded in the next story PR (Story 1.7) under the CLAUDE.md Branches rule.
- **Open limitation (accepted):** a schema-valid export with zero Projects fails `build:export` (fails closed); deferred to Epic 9, story 9.15.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

## Review Triage Log

Quick lens, 2026-11-13, loop 0.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | README not updated: no `pnpm test:build` row, CI Checks step list misses "Build regression", no `ProjectPage` component row, `apps/site` row silent on `SITE_EXPORT_FILE` and the fixture-only `pnpm build` | low | README.md Checks table, line 112 and the components and Workspace tables predate the change; 6.4 and 6.10 kept them current; direct doc correction | patch |
| 2 | Plan says "Status: *implemented*, verified locally" although CI has not run (DoD 8) | low | DoD 8: *implemented* needs CI checks passing, and local tests never count as verified; the only fix edits this plan | rejected (status wording corrected when the build is presented) |
| 3 | Ticket criterion 1 still says "with the Project's fields" while Owner Decision 1 renders four fields | low | Only criterion 4 got a dated Decision note; the code follows Owner Decision 1, which is unambiguous; the wording predates this diff and the ticket is Owner-owned (the build never writes ticket files) | defer; resolved: Owner corrected criterion 1 on 2026-11-13 |
| 4 | `spawnSync` in `invalid-export.test.ts` has no `timeout`, so the 300 s `testTimeout` cannot stop a hung build | low | `spawnSync` blocks the worker's event loop, so Vitest's timer cannot fire until the child exits; a hang would end only at the 20-minute CI job limit | patch |
| 5 | Regression builds inherit Vitest's `NODE_ENV=test` | low | Vitest sets `NODE_ENV=test`; the spawn spreads `process.env`, and `next build` keeps a standard `NODE_ENV` it is given, so the tested build is not configured like `build:export` | patch |
| 6 | A valid export with zero Projects fails the build | medium | Verified: `build:export` on the fixture with `projects: []` exits 1 with `Page "/en/work/[slug]" returned an empty array from "generateStaticParams()". With "output: export", at least one route must be generated.` It fails closed (no `out/`), but would block publishing the whole site when no Project is live. Not in the matrix; Owner Decision 4 keeps `build:export` to the approved failure conditions and leaves the publication pipeline to Epic 9 | defer; Owner: Epic 9 (9.15), accepted 6.1 limitation |
| 7 | No unit test proves an empty paragraph is not rendered | false | The matrix row is covered by `project-page.spec.ts`, which asserts each section's `<p>` list equals exactly the non-empty paragraphs (an extra empty `<p>` would fail it), and it ran on all three engines in the gate; the loader unit test proves the paragraph survives validation | rejected |

## Design Notes

- **Verified Next.js behaviour** (16.4.5, Turbopack, in a throwaway app during planning):
  - When `generateStaticParams` throws, the build compiles, fails in "Collecting page data" with exit code 1 and prints the message. It generates no page.
  - It does not touch `out/`, so the previous successful export stays in place, stale but looking publishable. Hence `build:export` deletes `out/` first.
  - A `distDir` override would isolate a test build, but it would add a test-only config switch, so it is not used.
- **Why a separate suite.** The real builds take seconds, against 1–2 s for the unit suite. `pnpm test:build` runs only in the CI Checks job and the full gate, before `pnpm build` re-creates `out/`. It never runs while Playwright serves `out/`.
- **One seam, no silent default.** Epic 9's `site-sync` will call `build:export` with its own `SITE_EXPORT_FILE`. Only the fixture scripts name the fixture.
- **Literal `en/` folder.** It is the narrowest route that serves `/en/work/<slug>/`. 6.6 replaces it with its locale routing.
- **Tracer look.** It sits inside the existing shell and uses existing type and spacing tokens, so it stays dark and in the V2 direction without composing the design.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm test:e2e` -- expected: all pass on the final tree.

**Manual checks:**
- Screenshot `/en/work/<slug>/` on Chromium at 360 px and at desktop width, in one browser launch. Check it renders inside the shell with tokens applied and no overflow.

## Owner Learning Summary

*AI-generated learning material (Claude). It is not Owner-written or Owner-approved, and it does not block `done`.*

**1. What was implemented.** The first public page built from data: `/en/work/<slug>/`, generated at build time from one versioned export file.
- `apps/site/app/site-export.ts`: the only way the site reads content. It loads the file named by `SITE_EXPORT_FILE`, validates all of it with `exportSchema` from `packages/contracts`, and caches the result for the build.
- `apps/site/app/en/work/[slug]/page.tsx`: the route. It asks the loader which slugs exist and renders each one.
- `packages/public-ui` `ProjectPage`: a presentational Server Component that receives values and labels as props and fetches nothing.
- `build:export`, the fixture scripts, and a real-build regression suite (`pnpm test:build`) wired into CI.

**2. How it works.**

```
SITE_EXPORT_FILE ─▶ readFileSync ─▶ JSON.parse ─▶ exportSchema.safeParse
                                                    │ fail: throw (file + "path: message" lines)
                                                    ▼ ok
                         generateStaticParams ─▶ [{ slug }] ─▶ page render ─▶ out/en/work/<slug>/index.html
```

`next build` with `output: "export"` runs in phases. In "Collecting page data" it calls `generateStaticParams` for every dynamic route; that is the first time the loader runs, so an invalid export throws there, the build exits 1, and no page is generated. With `dynamicParams = false`, the slugs returned are the only pages that exist: there is no server to render an unknown slug later, so it is simply a missing file, which the static host answers with 404. The browser receives finished HTML; the Next.js runtime scripts still load, but nothing on the page fetches data (the e2e spec checks there is no fetch or XHR).

The loader is memoized in a module variable. `generateStaticParams`, `generateMetadata` and the page all call `siteExport()`, so within one build worker the file is read and validated once.

**3. Why this approach.**
- *Validate everything, render a little.* The page shows four fields, but the whole export is validated, including fields nobody renders yet. The export is the contract between the CMS side (Epic 8) and the site; a violation anywhere means the producer is broken, and the build should stop before it publishes anything built from a broken contract.
- *An explicit variable with no default.* If the loader fell back to the fixture, a misconfigured production build would quietly publish test content. Making `SITE_EXPORT_FILE` mandatory means a missing setting fails loudly; only the fixture scripts (`build`, `dev`) name the fixture.
- *Delete `out/` first.* Next.js does not touch `out/` when a build fails, so the previous export stays there looking publishable. Deleting it before building turns "the build failed" into "there is nothing to publish", which a deploy step cannot misread.
- *A separate build suite.* The negative cases need a real `next build` (seconds each) and they delete `out/`, so they run in their own Vitest config: in CI and in the full gate, before `pnpm build` recreates the export, never while Playwright serves it.

**4. Important details.**
- `pnpm build` is a fixture build, never a production publication path. Epic 9 must call `build:export` with its own `SITE_EXPORT_FILE`.
- Error messages list every Zod issue as `path: message`, for example `projects.0.period: The period must not end before it starts.` A smuggled key reports on the object that holds it (`projects.0: Unrecognized key: "ndaSensitive"`), because strict objects reject unknown keys at the parent.
- Rich text is rendered as text nodes only, never as HTML, so export content cannot inject markup. Empty paragraphs are skipped.
- The route checks that `routePath(locales.en.route)` matches the URL it is rendering. The schema already ties the route to the slug; the check catches a future routing change that drifts from `routePath`.
- The literal `en/` folder and the single English page are temporary: 6.6 brings locale routing, 6.5 the full composition (title band, Evidence Label, technologies, period).

**5. Verification.** The full local gate passed on the final tree, including 12 loader unit tests (every matrix row except Unknown slug), two real-build failure tests (wrong version, schema violation; each leaves no `out/`), and Playwright on Chromium, Firefox and WebKit (JavaScript disabled, no runtime fetch, unknown slug 404, plus the existing health, axe, header, fonts and motion specs on the new page). The `bmad-build` Quick review found seven items: three low ones were patched (README, a `spawnSync` timeout, `NODE_ENV=production` for the regression builds), two were deferred to the Owner (a zero-Project export fails the build; ticket criterion 1 wording), two were rejected. Not yet verified: CI on this branch and Owner review of the screenshots.
