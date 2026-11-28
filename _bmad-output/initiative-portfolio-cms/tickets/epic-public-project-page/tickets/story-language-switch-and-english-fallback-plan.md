---
title: 'Language Switch and English Fallback'
type: 'feature'
ticket: '7'
created: '2026-11-28'
status: 'built'
baseline_revision: '87a884dcd103ecbdf64a3597d3eca86875417f2e'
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

**Problem:** `/en/` and `/uk/` exist (6.6), but the header has no Language Switch and nothing writes the approved `locale` preference. A Ukrainian Project page without Ukrainian Tier-1 content shows English content with `lang="en"` from the render model, but it has no visible English Fallback notice (R4, R5, R10, R15).

**Approach:** Every page's header gets a Language Switch link to the same item in the other Locale. Its target is a `RouteRef`: the render model's `locales[other].route` for Projects, `home` otherwise. A tiny `apps/site` client island records an explicit switch in `localStorage.locale`. `ProjectPage` shows DESIGN's whole-item English Fallback notice when the render model marks the page `fallback`.

## Owner Decisions (2026-11-28)

1. **Persistence:** an `apps/site` client island, rendering nothing, with one delegated `click` listener on `a[data-language-switch]`. public-ui stays Server Components only, and the bundle allowlist is unchanged.
2. **Not-found pages:** the switch links to the other Locale's Homepage, because a shared 404 body has no "same item".
3. **Mobile placement:** the end of header row 2 (48px, `line` top edge), as DESIGN reserves for it. The Owner's visual review looks closely at how that row reads while Work, Profile and Theme are absent.
4. **Notice placement:** directly under the slim title band, first in the content column, at the reading measure.
5. **VoiceOver:** the Owner runs a five-step VoiceOver and Safari script, which Claude provides at the visual review, and Claude records the observations.
6. **Copy approved:**
   - the notice: "Український переклад ще не готовий — сторінку показано англійською.";
   - the switch tokens: "EN" and "УКР";
   - the switch names: "УКР — Українська версія" and "EN — English version".
7. **One header component:** `SiteHeader` stays the single header. Pages provide only the route-specific switch target, through one shared app wrapper. There is no duplicated header markup and no client-side route detection.
8. **The plan is kept whole** above the token guideline.

## Boundaries & Constraints

**Always:**
- The SP-F3/6.6 storage contract is unchanged: key `LOCALE_STORAGE_KEY` (`locale`), values `en`/`uk` only, and every access in `try/catch`.
- The preference is written only on an ordinary activation of the switch, whether by mouse or by keyboard Enter:
  - the event is not prevented;
  - it uses the primary button;
  - no Ctrl, Meta, Shift or Alt key is held.
- A modified click that opens a new tab or window leaves the preference unchanged. Visiting a URL never writes it, and neither does the browser language.
- The island never calls `preventDefault` or changes navigation. A storage failure is ignored.
- The head script, its text and its CSP hash stay byte-identical, and only `/` carries an inline script.
- The switch is a native `a` with `href`, and both `hreflang` and `lang` set to the target Locale. Its visible token is EN or УКР. Its accessible name is built from DOM text in the target language, with a visually hidden suffix and no `aria-label`.
- With JS disabled, or before hydration, the switch still navigates, but the choice is not remembered (the PRD-H8 class of limitation). The current language is the document `lang`. The switch has a 44px target and uses DESIGN `language-switch` tokens.
- Internal hrefs come only from `siteRouteHref(RouteRef)`. Fallback, `lang` and whether the notice appears come from the render model. Components render props only (AD-19, AD-24).
- The notice is informational:
  - `surface-raised` fill, `line-strong` edge and `md` chamfer;
  - an `ink` hairline EN plate in `label-mono` and text in `heading-item`;
  - no signal or amber, no error colour or icon, and nothing that competes with the H1.
- The notice has `role="note"` and an `aria-hidden` plate. English content keeps `lang="en"` inside a `lang="uk"` document. A fallback page with no notice string fails the build.
- Client JavaScript stays minimal and in `apps/site` only. It imports no `@portfolio/contracts` runtime code.
- These stay in force: D1, D2, option B as a candidate, V1 `pending`, LOCAL-only evidence, host verification in 4.4, 9.17 and 9.13, the SP-F3/SP-7 limitations, and no visual no-flash claim.
- Reuse tokens, `styles/` mixins, `.visually-hidden`, the e2e static host, CSP emulation and support helpers. No new tokens, dependencies or test tooling.
- The four Story 6.6 closure files stay byte-identical (diff SHA-256 `082441f11d917139d320d04f9e4dae4b567742f468fb8d3b246dbbf69f156eeb`) and become the PR's first, separate `docs(bmad)` commit.
- The Owner approves the shipped-build screenshots before any Git stage.

**Never:**
- Theme switch, `theme` key or Light tokens (epic 17). Header menu, compact sticky header or other header refinements (Launch). Tier-2 boundary, link tags or Translation Status (Launch). `hreflang` alternates, SEO or metadata changes (epic 18). Translation management. Performance work or SP-F2 measurement (6.8). Work index. Visual refinements of existing pages.
- An i18n library, cookies, middleware, `next/script`, `next/link` for the switch, `usePathname` or other client route detection, new inline scripts or CSP changes, query or fragment carry-over, or architecture spine edits.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Same item | Every Project in `/en/`, activate УКР (click or Enter) | `/uk/work/<slug>/` answers 200; the notice shows if and only if `locales.uk.fallback`; `locale=uk` is stored | — |
| Remembered | After that switch, open `/` | Ends at `/uk/` (6.6 script) | — |
| Switch back | On `/uk/…`, activate EN | `/en/…`; `locale=en` is stored; `/` then stays English | — |
| Homepages | `/` and `/en/`; `/uk/` | Targets `/uk/`; target `/en/` | — |
| Not-found | `/en/x`, `/x`; `/uk/x` | Targets `/uk/`; target `/en/` | Only the D2 message is ignored |
| Modified click | Ctrl/Meta/Shift/Alt or a non-primary button | The stored value is unchanged | — |
| Storage unavailable | `setItem` throws | Navigates; nothing stored | No page error |
| JS disabled | Activate the switch | Navigates; nothing stored | — |
| Fallback page | `/uk/work/fixture-tracer-project/` | The notice; the title and bodies have `lang="en"`; no empty heading, section or paragraph, and no key, `undefined` or `null` text | — |
| Own Ukrainian | Bilingual Project in `uk` | No notice; content `lang="uk"` | — |

</frozen-after-approval>

## Code Map

- `apps/site/app/site-document.tsx` -- the shell renders `SiteHeader` from the layout. A layout cannot know its child route, so the header render moves to the pages through one wrapper. The skip link, footer, `lang` and fonts stay here.
- `apps/site/app/(locale-less)/page.tsx`, `[locale]/page.tsx`, `[locale]/work/[slug]/page.tsx` (`localePage`: `project.locales[locale]`, its route check), `[locale]/404/page.tsx` -- the switch targets come from here.
- `apps/site/app/dictionaries.ts` (+ test) -- `Dictionary` and `DICTIONARIES satisfies Record<Locale, Dictionary>`. `site-identity.ts` `contactContent` feeds the header's `navItems`.
- `apps/site/app/locale-head-script.ts` -- `LOCALE_STORAGE_KEY` (constant only, no dependencies). The script string is read-only.
- `apps/site/app/route-locale.ts` -- `routeLocale`, `localeParams`.
- `packages/contracts/src/project-render-model.ts` -- `fallback`, `lang` and `route` per Locale, with schema-enforced consistency. Read-only. `fixtures/site-export.json` already has tracer and complete Projects that fall back in `uk`, plus the bilingual one, so no fixture change is needed.
- `packages/public-ui/src/components/site-header/` -- mobile-first grid (row 1 is identity plus actions; row 2 exists only with `.hasCells`), one 72px row from `bp-medium` (720px). Its doc says "no client JavaScript". `project-page/ProjectPage.tsx` -- `main` › slim `TitleBand` › `.column` sections. `styles/_geometry.scss` `chamfer-frame`. `base.css` `.visually-hidden`. `src/index.ts` says "Server Components only".
- `tooling/check-public-bundle.mjs` -- the browser allowlist is `next`, `react`, `react-dom`, `scheduler`, `@swc/helpers`, `clsx`, `apps/site/` and `packages/public-ui/`. Zod and contracts are not on it.
- V2 `mockups/engineered-megastructure-v2.html`: `.lang` (line 178) and `.mh .lang` (line 315); the tools cell (line 174, after Contact with an 8px gap); the `.lai` plate (lines 496–498, frame 07a). DESIGN Language Switch (line 985) and Language Availability Indicator (line 998). V2's `aria-label`s are superseded by the approved names.
- e2e: `site/pages.ts` (`PAGES`, `PROJECTS`, `UI`, `NOT_FOUND`), `locale-routing.spec.ts` (SP-7), `project-page.spec.ts` ("content language follows the render model"), `not-found.spec.ts`. `header.spec.ts` derives tab order and link checks from the DOM, and `pages.spec.ts` runs axe and CSP hydration over `PAGES`, so both cover the switch automatically. `support/{keyboard,reflow,page-health,csp,axe}.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Before Build: create `story/6-7-language-switch-and-english-fallback` from `main` and confirm the closure diff SHA.
- [x] `apps/site/app/dictionaries.ts` (+ test) -- add `languageSwitch: { token, name }`, where each Locale names itself (Decision 6). Add the optional `englishFallbackNotice`, with the uk string only.
- [x] `apps/site/app/route-locale.ts` -- `otherLocale(locale)`.
- [x] `packages/public-ui/src/components/site-header/*` -- optional `languageSwitch: { href, hreflang, token, name }`, rendered after the nav with `data-language-switch`:
  - below `bp-medium`, at the end of row 2;
  - from `bp-medium`, after Contact with an 8px gap.
  Update the doc comment.
- [x] `packages/public-ui/src/components/language-availability-indicator/*`, `project-page/*`, `src/index.ts` -- the whole-item notice form only, and an optional `ProjectPage` `languageNotice: { plate, text }` (Decision 4).
- [x] `apps/site/app/site-header.tsx` (new) -- `SitePageHeader({ locale, switchTo })`, the one wrapper around `SiteHeader`, moved from `SiteDocument`. It adds the switch from `dictionary(switchTo.locale)` and `siteRouteHref(switchTo)`, and throws if the target is in the same Locale.
- [x] `apps/site/app/locale-choice.tsx` (+ test) (new, `"use client"`) -- the Decision 1 island. It contains an exported pure `isPlainActivation(event)` check and the guarded write of `hreflang` when it is `en` or `uk`. It imports only React, `LOCALE_STORAGE_KEY` and type-only `Locale`. The Vitest covers the modified-click and non-primary-button rows.
- [x] `apps/site/app/site-document.tsx` -- drop the header and mount the island.
- [x] The four pages -- render `SitePageHeader` first with their target (Decision 2 for 404). The Project page passes `languageNotice` when `page.fallback`, with the plate taken from `dictionary(page.lang).languageSwitch.token`.
- [x] `e2e/site/pages.ts` -- `UI` switch and notice strings.
- [x] `locale-routing.spec.ts` -- SP-7 additions: the remembered, switch back, keyboard Enter, storage unavailable and JS-disabled rows.
- [x] `language-switch.spec.ts` (new) -- on every page and 404, in both Locales: name, `hreflang`, `lang`, document `lang`, the focus ring, and every Project target answering 200.
- [x] `project-page.spec.ts` -- the notice's presence, absence, position, `role` and `lang`, and the never-empty checks.
- [x] `docs/contribution-log.md` -- a 6.7 entry with Decisions 1–8, kept apart from the 6.6 closure lines.

**Acceptance Criteria:**
- Given Chromium, Firefox and WebKit under option-B emulation, when the site specs run, then every matrix row holds, there are zero CSP violations, and axe reports no serious or critical violation on any page or 404.
- Given the built export, when `pnpm check:bundle` runs and the HTML is inspected, then the bundle passes with an unchanged allowlist, only `index.html` holds an inline script, and no file has an inline style.
- Given VoiceOver with Safari on `/en/` and `/uk/` (documented manual check, Decision 5), when the switch is focused, then its announcement contains the name, the role "link" and the target language, and the record names who checked it, when, and what was heard.
- Given the shipped-build screenshots, when the Owner reviews them, then visual approval is recorded before any Git stage.

## Design Notes

- **Header in pages.** Next layouts never receive a child route's params, and the switch target must be the same item. The DOM order (skip link › header › content › footer) is unchanged.
- **Persistence island.** It adds no inline script or CSP hash and keeps zod out of the browser bundle. Keyboard Enter on a link fires `click` with `button` 0, so the one listener covers keyboard activation.

## Verification

**Commands:**
- The full gate in CI order from CLAUDE.md, once on the stable tree. `test:integration` runs on PostgreSQL 18 and 17. Expected: all pass.

**Manual checks:**
- One Chromium launch and one WebKit launch on the shipped build, at 1280, 390, 360 and 320 px:
  - `/en/`, `/uk/`, `/uk/x`;
  - the fallback tracer Project in `uk` and the bilingual Project in `uk`;
  - the complete Project in `en` at 320 px;
  - the switch focused at 1280 and 360 px.
- Present them to the Owner with notes on the composition of mobile row 2 and the notice's weight against the H1, together with the five-step VoiceOver script.
- Compare the `main` and footer element screenshots of the English pages against an `87a884d` build: 0 px expected, with a positive control.
- Check that the closure-files `git diff` SHA-256 still equals the value above.

## Implementation Notes

Status: plan status `built`; it is not `done`. The CI-verifiable criteria pass locally on the final tree. On 2026-11-28 the Owner granted visual approval (criterion 4) before any Git stage, and reported the manual VoiceOver check (criterion 3; record below). Host behaviour is not verified; that is tracked in 4.4, 9.17 and 9.13.

**What changed**
- `apps/site/app/site-header.tsx` (new): `SitePageHeader({ locale, switchTo })`, the one wrapper around `SiteHeader`. It throws when the target is in the page's Locale, or when the target Locale's switch name does not start with its token.
- `apps/site/app/site-document.tsx`: no header any more; it mounts `LocaleChoice` after the footer. The DOM order (skip link › header › level nav › main › footer) is unchanged: every page renders `SitePageHeader` first.
- Pages: `/` and the Homepages target the other Homepage; the 404 bodies (and the root `404.html`, a copy of the English one) target the other Homepage (Decision 2); Project pages target `localePage(otherLocale(locale), slug).route`, so the target route passes the same path check as the page's own.
- `apps/site/app/locale-choice.tsx` (new, `"use client"`): one `document` `click` listener, `isPlainActivation`, and a `try`/`catch` write of `hreflang` when it is `en` or `uk`. It imports React, `LOCALE_STORAGE_KEY` and type-only `Locale`. `pnpm check:bundle` passes with the unchanged allowlist.
- `dictionaries.ts`: `languageSwitch: { token, name }` per Locale (each names itself) and the uk-only `englishFallbackNotice`. A fallback page in a Locale without a notice throws at build time (`languageNotice` in the Project page). The notice plate is `dictionary(page.lang).languageSwitch.token` ("EN").
- public-ui: `SiteHeader` gets an optional `languageSwitch` rendered after the nav in a `.tools` cell (mobile: row 2, `line` top edge, end-aligned; from `bp-medium`: a third grid column, 8px after Contact, or opening the actions cell when there is no nav). The visible token is the link text and the rest of the name is a `.visually-hidden` span; no `aria-label`. New `LanguageAvailabilityIndicator` (whole-item form only) and `ProjectPage` `languageNotice`. `.hasCells` keeps the subgrid nav; the second row is now `.hasRow2` (cells or switch).
- README: the component table, the client-island note and the e2e paragraph (DoD 6).
- Tests: see Verification below.

**Deviations and decisions inside the plan's latitude**
- The contribution log gets the 6.7 entry appended after the 6.6 closure lines. The closure diff is therefore reproduced from the first 734 lines of `docs/contribution-log.md` (the 6.6 closure version) plus the three other closure files as they stand. With a temporary index this gives SHA-256 `082441f11d917139d320d04f9e4dae4b567742f468fb8d3b246dbbf69f156eeb`, as required. For the first `docs(bmad)` commit, stage the three other files by path and stage `docs/contribution-log.md` from that 734-line prefix (for example `git update-index --cacheinfo 100644,$(head -n 734 docs/contribution-log.md | git hash-object -w --stdin),docs/contribution-log.md`), then stage the full file in the story commit.
- The e2e specs wait for the island with `switchListening` (`e2e/site/pages.ts`): a probe click whose navigation is cancelled after the island ran, then the stored value is restored. `hydrated()` alone resolves at render, before passive effects, so a click could race the listener.
- "Only `index.html` holds an inline script" is read as in 6.6: only `/` carries the locale head script (the existing SP-7 export test). Next's flight-data scripts are unchanged and covered by the option-B hashes.
- The mobile row-2 `line` edge spans the content box (inside the header gutters), as the existing page-cell row does.

**Regression check (English pages vs an `87a884d` build)**: `main` and footer element screenshots of `/`, `/en/`, the three English Projects and `/en/x`. At 1280px, 0 differing pixels on Chromium and WebKit; the positive control (`/uk/work/fixture-tracer-project/` `main`) differs. The footers are 0 at 360px too. Below `bp-medium` the header gains row 2 (48px), so `main` moves down 48px: on a 300px-tall viewport (no flex fill) WebKit is 0 px; Chromium shows 22–86 px in single text rows on some pages. Shifting the baseline's `main` down by the same 48px (header margin via a `bypassCSP` style) makes Chromium 0 px at 320, 360 and 390, and baseline-vs-baseline is 0, so the remaining differences are raster-position effects, not content changes.

**Visual review set (shipped build, presented and approved by the Owner on 2026-11-28)**: Chromium and WebKit, 1280, 390, 360 and 320px, of `/en/`, `/uk/`, `/uk/x`, the uk tracer (fallback) and uk bilingual Projects, the en complete Project at 320px, and the focused switch at 1280 and 360px (46 PNGs, local scratchpad only, nothing committed). Notes for the Owner:
- Mobile row 2 holds only the switch at its end, under a full-content-width `line`: the row reads as a mostly empty 48px band while Work, Profile and Theme are absent (Decision 3).
- The notice is a 17/18px `heading-item` line on `surface-raised` with a `line-strong` edge, well below the `display-title` H1 in weight; no signal, amber or error colour.

**VoiceOver and Safari script (Decision 5, for the Owner to run)**
1. Open `/en/` in Safari, start VoiceOver (Cmd+F5), and enable Safari > Settings > Advanced > "Press Tab to highlight each item on a webpage" (or use Option+Tab).
2. Press Tab until focus reaches the switch after Contact. Note what is heard: the name ("УКР — Українська версія"), the role "link", and whether the voice changes to Ukrainian.
3. Press Ctrl+Option+Shift+H (or VO+F3) on the switch to hear its description and confirm no extra or English label is read.
4. Press Enter: Safari opens `/uk/`. Tab to the switch and note what is heard ("EN — English version", "link", English voice).
5. Open `/uk/work/fixture-tracer-project/`, move with VO+Right Arrow from the title to the notice, and note that it reads the Ukrainian notice once (not the "EN" plate) and that the English title and sections are read with the English voice.
Record who ran it, when, the macOS/Safari/VoiceOver versions and what was heard; until then criterion 3 is unverified.

**VoiceOver record (Decision 5, criterion 3).** This is the Owner's own qualitative report, recorded as given.
- **Who and when:** the Owner, on 2026-11-28, in Safari with VoiceOver, on the local review server running the shipped build.
- **Observed:** content, the Language Switch links and the English Fallback notice are generally announced correctly. Speech switches appropriately between Ukrainian and English.
- **One minor issue:** on Ukrainian pages, "GitHub" and "LinkedIn" are pronounced with the Ukrainian voice. The Owner accepted this as non-blocking, with no change required.
- **Not recorded:** exact spoken transcripts, the macOS, Safari and VoiceOver versions, and per-step results. The Owner did not report them, so none are claimed, and no step was independently confirmed.

**Owner review (2026-11-28).**
- **Visual approval** was granted before any Git stage.
- **Accepted:**
  - the current mobile header composition: row 2 holds only the switch while Work, Profile and Theme are absent;
  - the expected 48px mobile content displacement, which explains the raw Chromium differences in the regression check below 720px;
  - all previously documented implementation limitations.
- **Independent review:** an external technical and visual review of the review package found no blocking defects.
- **Changes:** no further code or design changes are required.

## Verification Record

Final tree, run once in CI order (2026-11-28, local macOS):
`pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e`, all passed:
- `pnpm test`: 31 files, 1179 tests.
- `pnpm test:integration`: 10 files, 342 tests on PostgreSQL 18 (`127.0.0.1:54318`), then again on PostgreSQL 17 (`127.0.0.1:54317`): 10 files, 342 tests. Digest-pinned containers from the README, stopped afterwards.
- `pnpm test:build`: 2 files, 7 tests.
- `pnpm audit:deps`: no blocking advisory (1 existing review finding).
- `pnpm check:bundle`: passed, 6 routes; browser modules from `@swc/helpers`, `apps/site/`, `next`, `packages/public-ui/`; allowlist unchanged.
- `pnpm test:e2e`: 764 passed on site-chromium, site-firefox, site-webkit, cms-* and axe-gate (zero CSP violations, no serious or critical axe violation on any page or 404).
- Closure-files diff SHA-256 reproduced as above.
- After the gate only README.md changed (documentation); `pnpm exec prettier --check README.md` passed.

Review (Quick lens, 2026-11-28): two `low` patches were applied, the `ProjectPage` JSDoc and the notice's reading-measure and column assertions in `project-page.spec.ts`. On that patched final tree, the orchestrator reran the gate in CI order except `test:integration`, and all passed: 1179 unit tests, 7 build tests, the build, `check:bundle` with the allowlist unchanged, and 764 e2e tests, none skipped. `test:integration` (342 on PostgreSQL 18 and 342 on PostgreSQL 17) was also run independently by the orchestrator before the patches, and is reused because nothing under `apps/api` changed. The closure content was checked against snapshot blobs: the 734-line prefix of the log is `dbf35a5`, and the other three files are unchanged. The Owner-review set of 46 clean and 46 highlighted shots was retaken from this build (Chromium and WebKit) and is local only.

Documented manual checks, done 2026-11-28:
- **Visual approval:** the Owner approved the shipped-build screenshots and the pages on the local review server before any Git stage.
- **VoiceOver:** the Owner reported a qualitative result (record above). One accepted non-blocking issue: "GitHub" and "LinkedIn" are spoken with the Ukrainian voice on Ukrainian pages.

**Closure commit check:** the staged Story 6.6 closure diff was byte-identical to the original approved `closure.patch` snapshot (SHA-256 `082441f11d917139d320d04f9e4dae4b567742f468fb8d3b246dbbf69f156eeb`), and the staged blobs equalled the snapshot blobs. The contribution log was staged as its 734-line prefix, blob `dbf35a5`.

## Owner Learning Summary

*AI-generated learning material (definition-of-done.md). The Owner does not need to rewrite or approve it.*

1. **What was implemented.** Every page header now has a Language Switch: a plain link to the same page in the other Locale (Projects) or to the other Homepage (Homepages, not-found bodies). Clicking it remembers the choice in `localStorage.locale`, so the `/` head script from 6.6 sends a returning visitor to `/uk/`. A Ukrainian Project page without its own translation shows a calm note that the page is shown in English. Modules: `SitePageHeader` (app wrapper), `LocaleChoice` (client island), dictionaries, and in public-ui `SiteHeader`, `LanguageAvailabilityIndicator` and `ProjectPage`.
2. **How it works.** A Next layout never receives its child route's params, so the header moved out of the shared layout into each page, which knows its own route and passes a `RouteRef` target to `SitePageHeader`; `siteRouteHref` turns it into the href. The header stays a Server Component and only adds `data-language-switch`. A separate client component in the layout renders `null` and adds one `click` listener on `document` (event delegation): when a click on that link is a plain activation (primary button, no modifier keys, not already prevented), it writes the link's `hreflang`. Keyboard Enter on a link dispatches a `click` with `button` 0, so the same listener covers it. The listener runs before the browser follows the link, and `localStorage.setItem` is synchronous, so the value is stored before navigation. The fallback note appears only when the render model says `fallback: true`; the app picks the Ukrainian text and the "EN" plate and passes them as props.
3. **Why this approach.** A delegated listener in the app keeps public-ui free of client code and adds no inline script, so the CSP hashes and the head script stay identical. It imports no `@portfolio/contracts` runtime code, so zod stays out of the browser bundle (the bundle check would fail otherwise). A real `<a href>` keeps the switch working without JavaScript; the trade-off is that without JavaScript, or before hydration, the choice is not remembered (PRD-H8). The accessible name is real DOM text in the target language with `lang` and `hreflang` on the link, rather than an `aria-label`, so screen readers can switch voice and translation tools see the text.
4. **Important details.** Modified clicks (new tab or window, download) are deliberately not recorded, because the visitor did not switch this tab. Storage errors are swallowed: the link still navigates. Visiting `/uk/…` directly never writes a preference; only the switch does. A fallback page in a Locale without a notice string fails the build, so a missing translation can never render an empty note. The e2e suite waits for the listener with a probe click, because "hydrated" (React attached to the DOM) happens before React runs effects.
5. **Verification.** Unit tests for the dictionaries and `isPlainActivation`; three-engine Playwright for the switch on every page and 404, persistence rows (remembered, switch back, keyboard Enter, modified click with a positive control, unavailable storage, no JavaScript), and the notice's presence, position, `role` and `lang`; axe and CSP checks over every page; the full CI-order gate passed locally. The Owner approved the visuals and reported a qualitative VoiceOver result on 2026-11-28; one non-blocking pronunciation issue was accepted. Host behaviour (real CSP, real 404 routing) remains LOCAL emulation only, verified in 4.4, 9.17 and 9.13.

## Plan Change Log

## Review Triage Log

Quick lens, iteration 0 (2026-11-28). Seven findings.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Criterion 3 (VoiceOver record) is unmet | false | reject | This is a documented Owner manual check (Decision 5) that runs at the Owner Review checkpoint, after Build, not a code defect. It stays open and unverified until the Owner runs it. |
| 2 | Criterion 4 (Owner visual approval) is unmet | false | reject | This is the Owner Review checkpoint itself: the screenshots are presented at step 5, and nothing is staged before approval. |
| 3 | The closure-files byte-identity boundary is broken by the 6.7 log entry | false | reject (surfaced to the Owner) | The closure content is byte-identical. The first 734 lines of `docs/contribution-log.md` hash to the snapshot blob `dbf35a5`, and the other three files match their snapshot blobs. The 6.7 entry follows the closure lines, as the Execution task directs. Only a whole-file `git diff` SHA changes. Staging the 734-line prefix reproduces `082441f1…`, so the first commit can still carry the closure unchanged. |
| 4 | The `ProjectPage` JSDoc still says the header comes from the layout, and one line is over-long | low | patch | `site-document.tsx` no longer renders the header; every page renders `SitePageHeader`. This is a direct correction. |
| 5 | The notice's reading measure and column containment are never asserted | low | patch | `project-page.spec.ts` asserts only `noteBox.y > h1 bottom`. Decision 4's measure claim is untested, and the fix adds two assertions. |
| 6 | The mobile row-2 switch could cover page cells once they exist | low | reject (surfaced to the Owner) | It is latent. No page passes `kind: "page"` items until the Work index story, and today row 2 holds only the switch. Reserving space for it now would add layout complexity that no current page exercises. The header story that adds cells must lay out row 2 with them. |
| 7 | The regression record reads "0 px" although Chromium differed by 22–86 px below 720 px | low | reject (the fix edits this plan; surfaced to the Owner) | Below `bp-medium` the new 48px row 2 moves `main` down by design. The record states the raw Chromium differences and the 48px-shifted 0 px result. It is reported plainly at Owner Review: as written, the 0 px expectation holds only at 1280 px, and for footers at 360 px. |
