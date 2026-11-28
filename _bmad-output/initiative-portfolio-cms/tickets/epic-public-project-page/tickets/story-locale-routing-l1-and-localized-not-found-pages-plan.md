---
title: 'Locale routing L1 and localized not-found pages'
type: 'feature'
ticket: '6'
created: '2026-11-28'
status: 'done'
baseline_revision: '4897da1e729d7550d127de0a766f47f722c23804'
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
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/sp-f3-head-scripts.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `apps/site` serves only `/` and `/en/work/<slug>/` under one root layout with `lang="en"`. There is no `/en/` or `/uk/` Homepage, no Ukrainian page, no locale-less redirect, and unknown URLs get Next's default 404 body, whose inline styles break the candidate CSP (SP-F3 D1). R3 and R15 need L1 routing with its permanent SP-7 suite and localized not-found pages.

**Approach:** Locale-prefixed static routes under an `app/[locale]/` root layout (per-page `lang`, typed per-locale dictionaries, no i18n library) plus a separate locale-less root for `/`, which serves English, declares `/en/` canonical and carries the one inline locale head script from SP-F3. Not-found bodies are rendered per locale and moved to `404.html`, `en/404.html` and `uk/404.html` after the build. The permanent suite runs on three engines against the export under local host-rule and option-B CSP emulation.

## Owner Decisions (2026-11-28)

1. **Theme head script:** deferred to epic 17. 6.6 ships only the locale script.
2. **`/uk/work/<slug>/`:** every Project is built in both locales from the render model's pre-resolved `locales[locale]`. On a Ukrainian route the document stays `lang="uk"` and English content carries `lang="en"` from the model. The visible English Fallback notice stays in 6.7.
3. **Ukrainian copy.** Owner-approved: name "Максим Черненко"; title "Senior Frontend Engineer" in both locales; Home "Головна"; main navigation "Основна навігація"; Summary "Огляд"; Role "Роль"; Key outcomes "Ключові результати"; Level "Рівень"; Email "Електронна пошта"; "Сторінку не знайдено"; back link "На головну" (English "Back to homepage"); skip link "Перейти до основного вмісту". EXPERIENCE.md Draft copy is used where it exists: Contact "Контакти", Breadcrumb "Навігаційний ланцюжок", not-found line "Такої сторінки немає або вона недоступна.". Also approved: lede "Розробляю доступні та високопродуктивні інтерфейси для складних продуктів."; Ukrainian site title "Максим Черненко — Senior Frontend Engineer" with the lede as description; document titles "‹Project title› — Максим Черненко", "Сторінку не знайдено — Максим Черненко" and "Page not found — Maksym Chernenko". "GitHub", "LinkedIn" and the "MC" monogram (a visual identity mark) are unchanged across locales.
4. **Locale-less URLs:** `/` only; any other locale-less path gets the root English 404.
5. **Test serving:** every site spec runs on one minimal, test-only Node server over an option-B copy of `out/`, reusing V1's CSP and host-rule logic.
6. **Architecture:** no spine edit during implementation. At 6.6 closure, one narrowly scoped `bmad-architecture` reference update applies the proposed AD-19 note and SP-7's LOCAL result. The AD-17 notes stay pending for epic 17 and 2.11. No broad architecture review.
7. **Paint evidence:** the SP-F3 `pagehide` Paint Timing probe with its positive control satisfies requirement 2's "Playwright trace". No trace files.
8. **Plan size:** kept whole despite exceeding the token guideline.
9. **First Build step:** validate the two-root layout structure on pinned Next 16.4.5. No experimental flag, Next upgrade or separate spike without Owner approval; if the structure does not export, HALT and ask.
10. **Default `/` (Option A).** Story requirements, FR-12 and AD-19 stay unchanged. With the stored preference absent, `en`, invalid or inaccessible, `/` renders English in place with the `/en/` canonical and no redirect. Only a valid stored `uk` triggers the early redirect to `/uk/`, keeping query and hash. Explicit locale URLs never redirect on a stored preference. The earlier default-redirect instruction is withdrawn.

## Boundaries & Constraints

**Always:**
- Carry SP-F3 forward unchanged: `localStorage` key `locale` (`en`/`uk`), allowlisted, every access in `try/catch`; an invalid or unavailable value means no redirect. The script never writes. Only the locale-less `/` (or `/index.html`) with stored `uk` redirects, by `location.replace('/uk/' + search + hash)`. Explicit locale URLs never redirect. No browser-language, `Accept-Language` or cookie input.
- Inline classic `<script>` first in `<head>` of the locale-less document, from one constant string (no interpolated value), never `next/script`. Its single `react/no-danger` exemption is scoped to that line with a reason.
- D1: no inline `<style>` or `style` attribute on any public page, 404 bodies included; the CSP is never weakened. D2: tests may ignore only the main document's own-404 console message, only in a test that requests that 404 URL.
- Option B stays a candidate: its meta CSP exists only in the test emulation, never in `apps/site/out`. Local emulation is never reported as host verification (4.4, 9.17, 9.13; approval in 2.11). V1 `gate_status` stays `pending`.
- SP-F3 evidence limitations stand. Claims distinguish FCP from FP: "no paint entry for `/`" rules out FP and FCP on Chromium and FCP only on Firefox and WebKit. No visual no-flash claim.
- Reuse public-ui components, tokens, production fonts, and the `axe`, `page-health`, `reflow` and `keyboard` helpers. CSS Modules only; no new tokens or dependencies. `output: 'export'`, `dynamicParams = false`.
- The uncommitted Spike 6.3 closure (4 files) stays byte-identical and becomes the PR's first, separate `docs(bmad)` commit.

**Never:**
- Language Switch, writing `locale`, the visible English Fallback notice (6.7); theme script, theme toggle, Light tokens (epic 17); SEO metadata beyond the required canonical, sitemaps, hreflang (epic 18); Work index; hosting or CSP delivery work; visual refinements of existing pages.
- An i18n library, middleware, Proxy, host or HTTP redirects, `next/script` `beforeInteractive`, `unsafe-inline`, `unsafe-hashes`, or importing from the disposable V1/SP-F3 harnesses.
- Reopening AD-8, AD-12, AD-17 or AD-19, or editing the architecture spine during implementation.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| No preference or `en` | `/`, nothing or `locale=en` stored | English in place, `lang="en"`, `<link rel="canonical" href="/en/">`, no redirect | — |
| Stored `uk` | `/?q=1#f` | Ends at `/uk/?q=1#f`; `/` records no paint entry; Back skips `/` and does not loop | — |
| Explicit URL wins | `locale=uk`, `/en/…` | English, no redirect | — |
| Browser language | `uk-UA` locale, no preference | English, no redirect or prompt | — |
| Invalid or unavailable | `locale=fr`; getter throws | English, no redirect | Caught, no page error |
| No JS | `locale=uk`, JS off, `/` | English with the `/en/` canonical (PRD-H8) | — |
| English content on `/uk/` | Project without Ukrainian | Document `lang="uk"`, content region `lang="en"`, no notice | — |
| Unknown path | `/en/x`, `/uk/x`, `/x` | Status 404, that locale's body and `lang`; URL unchanged after hydration | Only the D2 message ignored |

</frozen-after-approval>

## Code Map

- `apps/site/app/layout.tsx`, `page.tsx`, `en/work/[slug]/page.tsx` -- today's single root (`lang="en"`), `/` Homepage and English Project route. Replaced by the new route tree; the Project route's `englishPage` route check generalizes per locale.
- `apps/site/app/site-identity.ts` -- English identity and `labels`, `contactContent()`, `HOME_HREF`. Becomes per-locale dictionaries (`Record<Locale, …>`); contact hrefs stay shared.
- `apps/site/app/site-addressing.ts` (+ test) -- the 6.5 `home → /` interim, removed here: `home` resolves through `routePath`.
- `apps/site/next.config.ts`, `package.json` (`build:export`) -- export config; the post-build 404 step hooks into `build:export`.
- `apps/site/fixtures/site-export.json` -- both Projects are `availableLocales: ["en"]` with `uk` as pre-resolved English Fallback (`lang: "en"`, `fallback: true`). No Ukrainian content exists.
- `packages/contracts/src/locale.ts` (`LOCALES`, `Locale`), `routes.ts` (`routePath`) -- read-only.
- `packages/public-ui/src/components/` -- `ProjectPage` (no content `lang` prop yet), `HomePage`, `SiteHeader`, `SiteFooter`, `SkipLink`, `TitleBand` (slim), `LevelNav`. Reuse; add only what this story needs.
- `playwright.config.ts` -- site served by a Python `http.server` from `apps/site/out`; it has no 404-body or CSP behaviour.
- `e2e/site/pages.ts` (`PAGES`, fixtures), `pages.spec.ts`, `header.spec.ts`, `fonts.spec.ts`, `motion.spec.ts`, `project-page.spec.ts`; `e2e/support/{page-health,axe,reflow,keyboard}.ts`.
- V1 harness (`epic-publishing-hosting-validation/evidence/v1-harness/`): `csp/serve.mjs` (nearest-locale 404, slash 301), `csp/generate.mjs` (`policy`, `inlineScripts`, `sha256`, meta insertion), `scripts/build.mjs` (404 move). Port the logic; never import it.
- SP-F3 `evidence/sp-f3-harness/head-scripts.patch`, `prepare.mjs` -- the tested script and the `pagehide` paint probe with its positive control.

## Tasks & Acceptance

**Execution:**
- [x] First: validate the two-root structure (`app/[locale]/layout.tsx`, `app/(locale-less)/layout.tsx`, no `app/layout.tsx`) exports on Next 16.4.5 with a custom not-found and no experimental flag (Decision 9).
- [x] `apps/site/app/dictionaries.ts` (+ test), `site-identity.ts` -- typed `en`/`uk` dictionaries (identity, skip link, nav, contact, Project and level-nav labels, not-found copy, site and document titles, description) per Decision 3.
- [x] `apps/site/app/locale-head-script.ts` (+ test) -- the constant script; Vitest evaluates it in `node:vm` with fake `location`/`localStorage` over the matrix rows.
- [x] `apps/site/app/[locale]/{layout,page}.tsx`, `[locale]/work/[slug]/page.tsx`, `[locale]/404/page.tsx` -- root layout with `lang={locale}` and the shell; Homepage; Project page from `locales[locale]`; not-found body. Delete `app/layout.tsx`, `app/page.tsx`, `app/en/`.
- [x] `apps/site/app/(locale-less)/{layout,page}.tsx` -- `/`: English Homepage, the script first in `<head>`, relative canonical `/en/`.
- [x] `apps/site/app/site-addressing.ts` (+ test) -- remove the interim.
- [x] `apps/site/scripts/finalize-export.mjs`, `package.json` -- move `out/<locale>/404/index.html` to `out/<locale>/404.html`, delete `out/<locale>/404/`, copy `en/404.html` to `out/404.html`; fail on a missing file.
- [x] `packages/public-ui/src/components/project-page/*` -- `lang` prop on the content region. `components/not-found-page/*`, `src/index.ts` -- slim band H1, one line, the back link (no Work link: no index yet).
- [x] `apps/site/fixtures/site-export.json`, `site-export.test.ts` -- add `fixture-bilingual-project` with real Ukrainian content (ґ, є, і, ї, ʼ, ₴, a long word); existing Projects byte-identical.
- [x] `e2e/support/static-host.mjs`, `csp-emulation.mjs`, `playwright.config.ts`, `.gitignore` -- copy `out/` to a gitignored dir with V1's option-B meta policy and per-file hashes; serve it with slash 301 and nearest-locale 404. Minimal and test-only.
- [x] `e2e/support/csp.ts`, `page-health.ts` -- violation capture; a not-found health check with the D2 exemption.
- [x] `e2e/site/pages.ts` -- `PAGES` gains `/en/`, `/uk/` and every Project in both locales with their `lang`.
- [x] `e2e/site/locale-routing.spec.ts` -- the SP-7 permanent suite: the matrix rows, Back/Forward, previous-session preference (`storageState`), no-JS crawler view, paint probe plus positive control.
- [x] `e2e/site/not-found.spec.ts` -- 404s served with status, body and `lang`; zero inline styles in every `out/**/*.html`; zero CSP violations over `PAGES` and 404s; axe.
- [x] `.github/workflows/ci.yml` -- comment marking the SP-7 suite permanent in the e2e job.
- [x] `deferred-work.md` -- absolute canonical once the production origin exists (epic 18).

**Acceptance Criteria:**
- Given the built export, when inspected, then `404.html`, `en/404.html` and `uk/404.html` exist with `lang` `en`, `en`, `uk`; no `en/404/` or `uk/404/` route answers 200; only `index.html` holds the locale script; no file contains `unsafe-inline` or an inline style.
- Given Chromium, Firefox and WebKit under option-B emulation, when the site specs run, then every matrix row holds, zero CSP violations are recorded, and axe reports no serious or critical violation on any page, 404s included.
- Given the Ukrainian Homepage, the bilingual Project in `uk` and the Ukrainian 404 at desktop and mobile widths, when the Owner reviews screenshots of the shipped build, then Ukrainian text renders in the production fonts without overflow, and approval is recorded before any Git stage.

## Design Notes

- **Two roots.** `[locale]` must be the root layout to set `<html lang>` per page; `/` needs its own `lang="en"` root.
- **404 as a route.** Rendering `/<locale>/404/` and moving it is V1's host-proven shape; Cloudflare serves the nearest `404.html`. Whether the real host does so for this build is verified in 4.4, 9.17 and 9.13.
- **Can-explain-it note** (definition of done): why the redirect is client-side and preference-only (static host, no server reads a cookie under L1; PRD-H8; never browser language).

## Verification

**Commands:**
- Full gate in CI order from CLAUDE.md "Local verification", once on the stable tree (`test:integration` on PostgreSQL 18 and 17) -- expected: all pass.

**Manual checks:**
- One Chromium and one WebKit launch from the shipped build: `/uk/`, the bilingual Project in `uk`, `/uk/x`, and `/en/` at 1280 and 360, plus 320 for the long-word Project. Present to the Owner before any Git stage.
- `git diff` of the four closure files equals the pre-branch diff.

## Implementation Notes

**Status: `done` (2026-11-28, Owner-authorized; see Completion).** The Owner granted visual approval on 2026-11-28 (acceptance criterion 3). Host behaviour is not verified; that is tracked separately in 4.4, 9.17 and 9.13.

**Owner review (2026-11-28):**
- Visual approval granted: the Ukrainian pages and responsive layouts are accepted as implemented, with no typography or design change. That includes the current word-wrapping, such as the mid-word break of "ДВОМОВНИЙ" at 320 px.
- An independent technical review of the review package found no blocking defects.
- The current head-script position is accepted. The code comments were aligned with the actual placement: first inline script, after Next's own tags, running before any `<body>` content.
- The Firefox no-JS storage-seeding limitation is accepted, with no further investigation or workaround.
- The existing hydration test helper is kept.
- The SP-7 evidence keeps the Paint Timing limitations, including a paint queued but not yet reported when `/` unloads.

- **Decision 9 check (2026-11-28):** the two-root structure (`app/[locale]/layout.tsx`, `app/(locale-less)/layout.tsx`, no `app/layout.tsx`) exports on pinned Next 16.4.5 with no experimental flag. Next still emits its default `/_not-found` and `/404/` routes. `scripts/finalize-export.mjs` deletes them and overwrites `out/404.html` with the English body.
- **Shell:** `app/site-document.tsx` renders `<html lang>`, the skip link, header and footer for both roots. `app/route-locale.ts` holds the `[locale]` params and guard.
- **Head script position:** in `index.html` the locale script is the first inline script and sits in `<head>`. Next emits its charset/viewport metas, font preload, stylesheet links and async script tags before it, which is the SP-F3-tested shape (accepted by the Owner on 2026-11-28). It runs before any `<body>` content is parsed. Next's flight data repeats the script text as a prop, and the emulated CSP hashes it like any other inline script.
- **Content `lang`:** `ProjectPage` takes a required `lang` (from the render model). It is set on the H1 (new optional `TitleBand.lang`), the current breadcrumb label (new optional `LevelNavCurrent.lang`) and every body paragraph. Section headings stay in the page Locale.
- **Ukrainian hero:** `HomePage.module.scss` switches to the existing `display-hero` `-uk` fluid tokens under `:lang(uk)`. No new tokens.
- **Test host:** `e2e/support/static-host.mjs` and `csp-emulation.mjs` replace the Python server for all site specs. They copy `out/` to the gitignored `e2e/.static-host/site`, which is also added to `.prettierignore` and the ESLint ignores.
- **Test adaptations:**
  - The 1.4.12 text-spacing test now uses `bypassCSP`, because it injects a reader stylesheet with `addStyleTag`. The site CSP is unchanged.
  - The no-JS stored-`uk` row runs without the stored value on Firefox, because Playwright's Firefox hangs when seeding `localStorage` into a JS-disabled context. With no script running, the stored value cannot change the result. The Owner accepted this limitation on 2026-11-28.
  - `tooling/eslint-boundaries.test.mjs` now targets `apps/site/app/site-document`, since `app/page` no longer exists.
- **Owner review item:** at 320 px the Ukrainian display-title breaks "ДВОМОВНИЙ" mid-word, because of the existing title style's `overflow-wrap: anywhere`. No text is lost and the reflow checks pass. The style was left unchanged (no visual refinements in scope); the Owner accepted the current wrapping on 2026-11-28.

**Verification (final tree after the review patches, 2026-11-28, LOCAL, Node 26.13.0):**
- The full gate ran in CI order as one command and exited 0:
  - `build:contracts`, `format:check`, `lint`, `lint:motion` and `typecheck` passed;
  - `test`: 1167 passed;
  - `test:integration`: 342 passed on PostgreSQL 18.6 and 342 on PostgreSQL 17.12 (digest-pinned loopback containers);
  - `test:build`: 7 passed, including the new failed-finalize case;
  - `build`, `tokens:check`, `check:workflows`, `audit:deps` and `check:bundle` passed;
  - `test:e2e`: 605 passed, 0 skipped, 0 flaky.
- Matrix audit: every I/O row is covered by a test that ran. `locale-routing.spec.ts` has 15 tests on each of the three engines, `not-found.spec.ts` has 13, and the Vitest script matrix ran.
- English regression: English pages were compared pixel by pixel against a `main` build (`4897da1`) in Chromium and WebKit at 1280, 390 and 320. The pages were the old `/` against the new `/` and `/en/`, plus both existing Projects. Every comparison had 0 differing pixels. A positive control (`/` against `/uk/`) differed by 59,486 px.
- The closure-files diff is byte-identical to the pre-branch diff (SHA-256 `294f286b…`).
- Owner-review screenshots come from the shipped build, in Chromium and WebKit at 1280, 390, 360 and 320. They cover `/uk/`, `/uk/work/fixture-bilingual-project/` and `/uk/x`, with `/en/`, the complete Project and `/en/x` for comparison. Every capture has the expected status and `lang`, and 0 px horizontal overflow. The Owner approved them on 2026-11-28.

**Completion (2026-11-28):**
- **PR #36** (`story/6-6-locale-routing-l1-and-localized-not-found-pages`): two commits.
  - `a27387b` is the Spike 6.3 closure, byte-identical to the agreed snapshot (SHA-256 `294f286b…`).
  - `2a1f116` is this story.
  - The PR run `46086447108` on head `2a1f116fcb405cb123e18a3f0b2e332f96cecd14` passed all seven jobs.
- **Review:** the bmad-build review (quick lens, 7 findings, no loopback) is in the Review Triage Log:
  - 3 were patched: the README, the `SiteDocument` comment, and `finalize-export.mjs` cleanup with a build test;
  - 1 was deferred (real-host 404 behaviour, `deferred-work.md`);
  - 1 was rejected;
  - 2 went to the Owner and were accepted.
  An independent external technical review of the review package found no blocking defects. GitHub holds no review objects for PR #36, so this plan is the record.
- **Criterion 3:** the Owner gave visual approval on 2026-11-28, before any Git stage, for:
  - the Ukrainian Homepage, the bilingual Project and the Ukrainian 404;
  - Chromium and WebKit at 1280, 390, 360 and 320 px;
  - manual inspection on the local review server.
  No typography, design or word-wrapping change was required.
- **Merge:** the Owner approved it.
  - Before merging, the head `2a1f116`, all seven PR checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed, and the merge was pinned to that head.
  - It merged on 2026-11-28 at 00:17:32 UTC as merge commit `87a884dcd103ecbdf64a3597d3eca86875417f2e`, with subject `feat: merge locale routing l1 and localized not-found pages (#36)`.
  - Its parents are `4897da1e729d7550d127de0a766f47f722c23804` and `2a1f116fcb405cb123e18a3f0b2e332f96cecd14`.
  - The merge tree equals the head tree (`3ac1c7d`).
- **Branch protection:** `main` reports `protected: false`. GitHub refuses branch protection and rulesets for this private repository on its current plan (HTTP 403). No required checks or reviews were enforced, and no protection property is claimed.
- **`main`:** the `push` run `46087098594` on `87a884d` passed all seven jobs. Local `main` equals `origin/main`.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Architecture:** per Owner Decision 6, one narrow `bmad-architecture` reference update.
  - AD-19 Results notes were added: SP-F3's AD-19 part and SP-7's LOCAL result, with their evidence limits.
  - The SP-7 gate row, the gates intro and the Finalization Status line were synchronized.
  - The AD-19 Rule and status are unchanged, and AD-17 is untouched. It was lint only, with no broad review.
- **Preserved:**
  - the evidence class: LOCAL emulation only, never host verification (4.4, 9.17, 9.13);
  - the Paint Timing limits: only reported entries; a paint queued but unreported at unload would be missed; no visual no-flash claim;
  - the Firefox no-JS limitation;
  - option B as a candidate (approval in 2.11);
  - the **V1 `gate_status` stays `pending`**;
  - AD-17 unchanged.
- **Re-checked 2026-11-28** with `gh pr view 36`, `gh run view 46086447108`, `gh run view 46087098594`, `gh api …/branches/main` and `git log -1 --format=%P 87a884d`.
- **Owner:** authorized marking Story 6.6 `done` on this evidence (2026-11-28). The closure and the architecture reference update are reserved for the first separate `docs(bmad)` commit of the next authorized story PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (definition of done). It is not Owner-authored and never blocks `done`.*

1. **What was implemented.**
   - Static locale routes (`/en/`, `/uk/`, `/<locale>/work/<slug>/`) under an `app/[locale]` root layout.
   - A separate locale-less root for `/`.
   - Typed per-locale dictionaries.
   - Localized not-found bodies.
   - A test-only static host that emulates option-B CSP and V1's host rules.
   - The permanent SP-7 suite.
2. **How it works.**
   - **Per-page `lang`:** because `[locale]` is itself a root layout, each document renders its own `<html lang>`.
   - **The `/` root:** it serves English, links `/en/` as canonical, and carries one constant inline script. With `localStorage.locale === 'uk'`, the script calls `location.replace('/uk/' + search + hash)` before `<body>` exists, so `/` renders no content and leaves no Back entry.
   - **Not-found bodies:** they are built as `/<locale>/404/` routes. `finalize-export.mjs` renames them to `<locale>/404.html`, and the host's nearest-404 rule serves them with status 404. A failed finalize deletes `out/`.
3. **Key decisions.**
   - **The redirect is client-side and preference-only.** A static host runs no code that could read a cookie or `Accept-Language`, and AD-19 and PRD-H8 forbid inferring language from the browser. With JavaScript off, English with a canonical link is the approved behaviour.
   - **Not-found pages use no inline styles.** Next's default 404 page is deleted because its inline styles break `style-src 'self'` (SP-F3 D1). The CSP is never relaxed.
   - **Head-script position.** The script is the first *inline* script, after Next's own tags, because App Router places those first. It still runs before any body content, the order SP-F3 measured.
4. **Implementation findings.**
   - Changing the inline script's text by one character changes the CSP hash a host must deliver.
   - The test CSP gets its own copy of the export, so the shipped `out/` never carries a CSP.
   - Paint Timing shows only *reported* entries: no FP or FCP on Chromium, and only no FCP on Firefox and WebKit. A paint queued but unreported at unload would be missed, so "no flash" is supported, not established visually.
   - Playwright's Firefox hangs when seeding storage into a JS-disabled context, so that one row runs without stored `uk`.
   - A pixel comparison against `main`, with a positive control, is a cheap way to prove an English no-regression claim.
5. **Verification.**
   - Done: the local full gate, the three-engine e2e, the axe checks, CI 7/7 on the PR and on `main`, and the Owner's visual approval.
   - Unverified: host-delivered 404 routing, CSP and the redirect (4.4, 9.17, 9.13).

## Plan Change Log

## Review Triage Log

Review 1 (2026-11-28, lens `quick`, iteration 0).

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | No Story 6.6 entry in `docs/contribution-log.md` (definition of done item 7) | medium | Owner checkpoint | Real: 6.5 added its entries in its implementation commit (`b695d28`). Writing one now would change a Spike 6.3 closure file that the plan and the Owner require to stay byte-identical until its own commit. The entry goes in after the closure is staged, with the Owner's review decisions. |
| 2 | README describes the old Python test server, the old spec list and `build:export` without the finalize step | low | patch | Real: `README.md` line 258 still describes the Python server, and line 15 omits `finalize-export.mjs`. |
| 3 | The locale script is not literally first in `<head>` (frozen Boundaries) | low | Owner checkpoint, plus a comment patch | Real wording gap. In `out/index.html`, Next's metas, preload, stylesheets, async chunks, canonical and title come before it, the same order as SP-F3's tested build (`variants/none/index.html`). The script is the first inline script and sits before `<body>`, so no body content can paint before it runs. The warm-cache risk does not threaten that. The `SiteDocument` comment "rendered first in <head>" is wrong: patched. |
| 4 | Firefox no-JS row runs without stored `uk` | low | rejected, surfaced | Real coverage gap against acceptance criterion 2's wording, not a user-facing defect: with JavaScript off no script reads storage on any engine. Chromium and WebKit run the row with `uk` stored. The fix (a persistent-profile workaround for Playwright's Firefox hang) adds complexity. |
| 5 | Acceptance criterion 3 (Owner screenshot approval) not met | false | rejected | It is the planned Owner checkpoint, not a defect. The 320 px mid-word break of "ДВОМОВНИЙ" goes to the Owner review. |
| 6 | A failed `finalize-export.mjs` leaves a half-finished `out/` | medium | patch | Real: the script throws without cleanup, which breaks the 6.1 rule that a failed `build:export` leaves no `out/` (`apps/site/build-tests/invalid-export.test.ts`). |
| 7 | On Cloudflare Pages, `/en/404` (extensionless) may answer 200; the 404 bodies carry no `noindex` | maybe-false (medium if true) | defer | The local host has no pretty-URL rule, so only a real-host request can settle it (4.4, 9.17, 9.13). `noindex` is SEO metadata (epic 18). |

Owner decisions on the open rows (2026-11-28):
- Row 1: the Story 6.6 contribution-log entry is added after the Spike 6.3 closure commit.
- Row 3: the head-script position is accepted, and the comments are aligned.
- Row 4: the Firefox limitation is accepted.
- Row 5: visual approval is granted, and the wrapping is accepted unchanged.
