---
title: 'Persistent header, navigation and static Homepage'
type: 'feature'
ticket: '4'
created: '2026-11-10'
status: 'done'
baseline_revision: 'aa992cf3513a512e0e057e50b76f8d583b24c5f9'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 1
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The public site is a "Hello world!" scaffold. No page carries the Owner's identity, navigation or contact links, so nothing yet meets FR-2's MVP basic and the Engineered Megastructure V2 direction exists only as a prototype (R1, R7, R9, R10, R11).

**Approach:** Dark-only, JS-free public-ui components in SCSS Modules on the generated tokens (Skip link, Site header, Tick scale, Title band, Site footer) plus a `HomePage` composition. apps/site renders them from one static, typed identity module through its root layout, so every later public page inherits the header and footer. A small style lint and a Playwright computed-style check enforce "no decorative motion".

## Owner Decisions (2026-11-10)

1. **Work navigation (Q1, option A).** Only links with real, working destinations are rendered. No `/work/` stub; the Homepage is not blocked. The Contact link is the header's initial navigation action. The missing Work index is a real product gap, recorded as a small follow-up story intended after 6.1 (`deferred-work.md`; the PO adds it to the tree) and not implemented here. R1's navigation half is met by the identity link and Contact only: the Work link is **not implemented** in 6.4 and must not be reported as implemented.
2. **Header Contact (Q2, option A).** A semantic anchor to the real contact section (`#contact` in the footer), working without JavaScript. The Contact pop-out panel (disclosure) is later work.
3. **Hero band (Q3, option A).** The slim V2 title band sits under the monumental name heading and carries the professional title. It keeps the architectural geometry, bottom-right chamfer, band ticks and strong hierarchy, with no Launch-only effects or functionality.
4. **Content (Q4).** Real content, not placeholders: display name `Maksym Chernenko`; monogram `MC`; professional title `Senior Frontend Engineer`; email `chernenko.maxim.14@gmail.com`; GitHub `https://github.com/MaximChernenko`; LinkedIn `https://www.linkedin.com/in/maksym-chernenko/`; lede `I engineer accessible, high-performance interfaces for complex products.` No other achievements, employment details, metrics or claims. The content lives in one data module and is updated without touching components.
5. **Plan length (Q5).** Accepted. The story stays one implementation unit.
6. **Visual review.** The primary visual review evaluates the shipped implementation (shipped font stacks). Screenshots with the V2 reference fonts injected locally are supplementary references only, never proof that the production design is implemented. The first Homepage must already read as Engineered Megastructure V2, with the full Launch visuals out of scope.

## Boundaries & Constraints

**Always:**
- DESIGN.md is the visual contract; V2 is a reference, not code. Colours, type, spacing, chamfers and borders come only from `var(--*)` roles in `tokens.css`; component-intrinsic literals (identity 25/20/17.5px, monogram 32/28px, band 66px) stay local in the module, text sizes in rem.
- Every displayed fact is true and Owner-supplied: name, monogram, professional title, contact links. Anything not supplied is omitted, never filled with a placeholder. No metric, readout, timeline or sample label.
- Every link points to something that exists. The header's `nav` (Primary) renders only items with real destinations: in 6.4 that is Contact alone; the Work cell is added by the follow-up story. Navigation and contact work with JavaScript disabled; public-ui components are Server Components with no client JS.
- Chamfers via `clip-path` on pseudo-elements only (V2 `.cfb` technique), never on a focusable element, so the 2px `focus` ring at 3px offset is never clipped. No `border-radius`.
- Heights are minimums; no `overflow: hidden` on text containers; the hero name is never `nowrap`, wraps at word boundaries, with `overflow-wrap: anywhere` as the last-resort guard against horizontal scroll under fallback fonts.
- Labels are props, never hard-coded in public-ui (6.6 adds typed dictionaries); apps/site holds the English strings in one place.

**Never:**
- Light theme or toggle, effects (lit edge, glow, slabs, grid, wash, engrave), sticky or compact header, Header menu, readout bay, featured platform, Evidence Label, External marker, M1/M2 motion (epic 17, epic 13, Launch).
- Language Switch (6.7, once 6.6's `/uk/` routes exist), self-hosted fonts (6.10), CMS-managed Profile data (epic 13), SEO/Open Graph (epic 18).
- No animation library, no Stylelint, no new design-system or icon dependency, no screenshot-baseline infrastructure.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Enhancements blocked | fonts, images and `_next/static` JS aborted | header name link and the Contact nav link render as text; header precedes every image/media element in body; every external script is `async`/`defer` | — |
| Link integrity | every `a[href]` on a public page | internal paths answer 200, fragments resolve to an existing `id`, the rest are `mailto:` or `https:`; no link to `/work/` or any page not built | failure names the link |
| No JavaScript | `javaScriptEnabled: false` | identity, nav and contact links present with correct `href`s; Contact jumps to `#contact`; skip link moves to `main` | — |
| Keyboard | Tab from page top, 3 engines | skip link first and visible; every control reachable in reading order with a computed 2px solid `focus` outline | — |
| 320 px / 400 % zoom / text spacing | 320 CSS px viewport, 1.4.12 overrides | no horizontal scroll, nothing clipped, name may stack/wrap | — |
| 360 px | first viewport | H1 name and professional title fully visible (FR-1) | — |
| Motion declared | `transition`, `animation*`, `@keyframes`, `scroll-behavior: smooth` in hand-written public `.scss`/`.css` | `pnpm lint:motion` exits 1 with `file:line` and property | allowlisted entry (with reason) passes; allowlist empty at MVP |
| Motion computed | any element or `::before`/`::after` on a public page | `animation-name: none`, every `transition-duration` 0s | failure lists the offending selectors |
| Missing contact value | Owner omits one link | that row/link is not rendered anywhere | — |

</frozen-after-approval>

## Code Map

- `apps/site/app/layout.tsx` -- imports `tokens.css` once; becomes the persistent shell: `SkipLink`, `SiteHeader`, `{children}`, `SiteFooter`. Keep `lang="en"` (6.6 moves it per locale).
- `apps/site/app/page.tsx`, `page.module.scss` -- scaffold to replace with `<HomePage …/>`. Keep `page.tsx` (path used by `tooling/eslint-boundaries.test.mjs:63`). Deleting `page.module.scss` is safe: `tooling/tokens.test.mjs:290-317` writes that path into a temporary repo, not the real file (checked).
- `apps/site/next.config.ts` -- `output: "export"`, `transpilePackages`. No change: only `/` exists (1.8 pitfall: non-root pages need `trailingSlash`).
- `packages/public-ui/package.json` -- add `react` peer and `@types/react` 19.3.0 + `react` 19.3.1 dev (typecheck has no React types today); exports stay package-name only.
- `packages/public-ui/tsconfig.json` -- `include: ["src", "tokens"]`, `jsx: react-jsx`; add an `*.module.scss` declaration in `src`.
- `packages/public-ui/tokens/tokens.css` -- roles to consume (`--color-surface-chrome`, `--color-band`, `--type-display-hero-fluid-*-en`, `--chamfer-*`, `--space-*`); `_breakpoints.scss` for `bp-narrow/small/medium/wide/max`. Never edit generated files.
- `tooling/tokens.mjs` (`SCAN_ROOTS`, `scssFiles`) -- pattern for the motion lint (pure functions + thin CLI + temp-dir Vitest); its SCSS duplicate scan will cover the new modules automatically.
- `e2e/site/pages.spec.ts` -- `PAGES` list already runs smoke + axe on `site-{chromium,firefox,webkit}`; page-specific specs go in new files beside it, never in `e2e/support/`.
- `.github/workflows/ci.yml` -- `checks` job: add one `pnpm lint:motion` step after Lint. `browser-a11y` job already runs all new e2e specs.
- `README.md`, `docs/contribution-log.md` -- command table and LR-2 entries.

## Tasks & Acceptance

**Execution:**
- [x] `packages/public-ui/src/styles/_geometry.scss` -- Sass mixins only: `chamfer-plate($size)` (TL+BR), `chamfer-band($size)` (BR), `chamfer-frame($size, $edge, $fill)` (pseudo-element edge + fill), `tick-scale($minor, $major)` backgrounds -- one geometry vocabulary, values from CSS vars
- [x] `packages/public-ui/src/styles/base.css` + export `./base.css` -- minimal reset, `body` on `surface`/`ink`/`body` type, global `:focus-visible` ring, `.visually-hidden` -- shared floor for site (and later CMS)
- [x] `packages/public-ui/src/skip-link/*` -- first focusable, hidden until focus, secondary-button look on `surface-raised`
- [x] `packages/public-ui/src/site-header/*` -- `banner` with identity link (signal-plate monogram `aria-hidden` + name, not a heading) and a `nav` (Primary) from an items prop: page cells (`nav` type, `line` dividers, `aria-current` with the 3px `signal-edge` bar) and the Contact anchor (secondary-button look, `md` chamfer, 44px); one 72px row ≥ `bp-medium`; below it row 1 = identity + Contact, row 2 only when page cells or tools exist (none in 6.4); room reserved for the future Language Switch cell
- [x] `packages/public-ui/src/tick-scale/*` -- decorative `aria-hidden` rule: 8px minor `line`, 80px major `line-strong`, gutter-inset majors
- [x] `packages/public-ui/src/title-band/*` -- full-bleed `band`/`band-ink`, `heading-band` uppercase, BR `lg` chamfer, band ticks at `band-ink` 40%/20%; polymorphic text element (`p` here, `h1` for 6.5's slim variant); no lit edge
- [x] `packages/public-ui/src/site-footer/*` -- `contentinfo`, `surface-chrome`, `line-strong` top edge + minor-tick row, `id="contact"` group: `label-mono` key + `body-sm` 600 `data` underlined links, 44px targets
- [x] `packages/public-ui/src/home-page/*` -- composition: H1 name (`display-hero`, stacked < `bp-medium`, one line ≥), Title band with professional title, optional lede, Contact plate (`surface-raised`, `frame`, `lg` TL+BR, 56px rows, `label-mono` keys, `data` links) under an `h2` mono label + tick scale
- [x] `packages/public-ui/src/index.ts` -- export the components and their prop types
- [x] `apps/site/app/site-identity.ts` -- the one typed static module holding Decision 4's content verbatim (name, monogram, title, lede, email as `mailto:`, GitHub, LinkedIn with display text `github.com/MaximChernenko` and `linkedin.com/in/maksym-chernenko`), nav items (Contact only), English labels ("Skip to content", "Contact", "Primary"), page title `Maksym Chernenko — Senior Frontend Engineer` and a description from the lede
- [x] `apps/site/app/layout.tsx`, `page.tsx` -- shell and Homepage wiring; import `@portfolio/public-ui/base.css` after `tokens.css`; delete `page.module.scss`
- [x] `tooling/motion-lint.mjs` + `motion-lint.test.mjs` -- scan hand-written `.scss`/`.css` under `apps/` and `packages/` (skip generated, `node_modules`, `.next`, `out`) for motion properties; `ALLOWLIST` constant (`file`, `property`, `reason`), empty -- R4 style lint; one test per matrix row
- [x] `package.json`, `.github/workflows/ci.yml` -- `lint:motion` script and `checks` step
- [x] `e2e/site/header.spec.ts` -- enhancements-blocked, no-JS, keyboard/focus, link-integrity, 320/zoom/text-spacing reflow, 360 first-viewport rows
- [x] `e2e/site/motion.spec.ts` -- computed `animation-name`/`transition-duration` over all elements and pseudo-elements for every `PAGES` entry
- [x] `README.md`, `docs/contribution-log.md` -- `lint:motion`, the component list, the Owner decisions of this story

**Acceptance Criteria:**
- Given any public page with fonts, images and non-essential scripts blocked, when it loads in Playwright, then the header shows the Owner's name and its navigation (in 6.4: the Contact link only) as text and the header precedes non-essential assets in source order (R1, reconciled by Decision 1). The Work link is not implemented; R1's Work navigation is recorded as open until the follow-up Work index story.
- Given any public page, when every link on it is checked, then none points to a page that is not built (Decision 1).
- Given the Homepage with JavaScript disabled, when it opens, then identity, navigation and contact links are present and usable (R9).
- Given the header and Homepage, when used by keyboard on Chromium, Firefox and WebKit, then every control is reachable with a visible focus ring and axe reports no serious or critical violation (R11, R10).
- Given the public styles, when CI runs `lint:motion` and `motion.spec.ts`, then nothing outside the allowlist declares motion and computed animation is none (R7).
- Given real-browser screenshots at 1440, 1280, 1024, 768, 390, 360 and 320 (plus 200% zoom), when the Owner compares them with V2 frames 02, 05a, 05d and 06a, then the Owner records visual approval of the shipped implementation in Implementation Notes (documented manual check; gates the PR). Reference-font screenshots are supplementary and never count as this approval (Decision 6).

## Design Notes

**Composition (desktop ≥ 720 / mobile < 720).** Header › tick rule › H1 name › full-bleed title band (professional title) › lede (if supplied) and Contact plate on V2's `.sub` grid (`minmax(0,1fr) 392px`, stacked < `bp-wide`) › footer. Content capped at `page-max`; band, rules and footer run full-bleed. Signal plates: the monogram only in 6.4 (budget 2; the follow-up Work story may add a "View work" primary button).

**Header switch point.** `bp-medium` (720) for header rows and hero stacked ↔ one-line, an assumption until 6.10's real-font fit (DESIGN.md Layout [ASSUMPTION]). Hero sizes use the `-en` fluid tokens.

**Fonts until 6.10.** The `fontStacks` fall back to Avenir Next Condensed (macOS/iOS), Arial Narrow (Windows) or a non-condensed sans (Linux, Android). CI therefore tests the worst case for reflow. The primary review set is the shipped build as it renders (Decision 6). A supplementary set injects Fira Sans / Extra Condensed / Martian Mono from the scratchpad screenshot script only (never committed) and is labelled as such.

**R1 "precedes non-essential assets".** Read as: in `<body>` the `banner` comes before any `img`/`picture`/`video`/`iframe`, identity uses no image or font to be legible, and no external script is render-blocking.

**Chamfered frame (pattern).**
```scss
.plate { position: relative; isolation: isolate; }
.plate::before { content: ""; position: absolute; inset: 0; z-index: -1;
  background: var(--color-frame); clip-path: polygon(/* TL+BR cut by --chamfer-lg */); }
.plate::after { /* same, inset: var(--border-width-frame), background: var(--color-surface-raised) */ }
```

## Verification

**Commands:**
- `pnpm tokens:check && pnpm lint:motion` -- expected: pass (new modules reuse no token name, declare no motion)
- `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build` -- expected: all pass
- `pnpm test:e2e` -- expected: all `site-*`, `cms-*` and `axe-gate` projects pass

**Manual checks:**
- Temporarily add `transition: color 1s` to a module → `lint:motion` and `motion.spec.ts` fail naming it; revert.
- Shipped-build screenshot set (primary) and the labelled reference-font set (supplementary), both from a scratchpad script, beside V2 frames; Owner visual review of the shipped set recorded with date and observations before the PR is opened.

## Implementation Notes

Status: *done* (DoD item 9). The CI-verifiable criteria passed locally, in CI on the PR and on `main`; the bmad-build review is complete (Review Triage Log); the Owner's visual approval, the documented manual check, is recorded (below); the deferred typography refinements were completed and accepted in Story 6.10 (already `done`); the Owner authorized completion on 2026-11-11. Branch protection and deployment safety are not verified (no evidence collected; merge blocking stays advisory). See Completion below. R1's Work navigation is **not implemented** (Decision 1): the header renders Contact only, and the Work cell arrives with the follow-up Work index story.

**Deviations and additions to the plan (2026-11-10):**

- `clsx` 2.1.1 added to public-ui as a runtime dependency for class-name joining. Source: the Owner's reason when rejecting a permission prompt during implementation, phrased as a suggestion ("maybe, we should use cn package or similar for classNames creation ?"). Not a design-system or icon dependency. Confirmed by the Owner on 2026-11-10 as the class-composition convention (below).
- Frontend conventions (Owner request, 2026-11-10, after review 1), recorded in `CLAUDE.md` "Frontend conventions": components moved to `packages/public-ui/src/components/<folder>/`, each with a named-export `index.ts` (the task list above keeps the approved pre-move paths). Cross-directory imports in public-ui use package.json subpath imports `#components/*` and `#tokens` instead of tsconfig `paths`, which would not resolve when the apps compile public-ui's source. The e2e specs use a new tsconfig alias `@e2e/*` (on 2026-11-10 the Owner also had the two pre-existing `../support` imports in `e2e/cms/pages.spec.ts` moved to it), and the public export `@portfolio/public-ui/tokens` (new root `workspace:*` devDependency) replaces a relative path into the package. `eslint.config.mjs` resolves `e2e/tsconfig.json`. Sass `@use` stays relative: Turbopack's Sass resolver does not read package.json subpath imports (verified by a failed build). Verified: all gates pass, ESLint detects injected cycles through `#components/*` and `@e2e/*`, and all 18 shipped screenshots are byte-identical before and after.
- Matrix row "Missing contact value" had no covering test after implementation: `site-identity.ts` now derives the Contact plate rows, footer links and header nav from a pure `contactContent(contact)`, covered by `apps/site/app/site-identity.test.ts` (3 tests); `vitest.config.mts` includes `apps/*/app/**/*.test.{ts,tsx}`.
- Hero fit under the shipped fallback fonts (Owner decisions 2026-11-10): the `-en` hero tokens are fitted to Fira Sans Extra Condensed with 3px slack at 360, and every shipped fallback is wider (measured "CHERNENKO" at weight 800: Fira 4.538em, Avenir Next Condensed 5.082, Arial Narrow 5.193, Roboto 5.76, Liberation Sans 6.355, DejaVu Sans 6.871). Two corrections were tried and rejected by the Owner: B, a flat `$fallback-fit: 0.86` on the hero tokens, and C, a width-matched fallback family of six `local()` `@font-face` stand-ins with per-font `size-adjust` (verified on macOS and real Linux, but disproportionate for fonts that 6.10 replaces). Both are reverted; the tree ships the plan as approved: the pure DESIGN.md tokens with `overflow-wrap: anywhere` as the guard, so text wraps accessibly with no clipping or horizontal scroll. Final typography-dependent visual decisions wait for 6.10 (Owner decision).
- Visual correction: at 320 the email address broke mid-domain ("…@gmail.co / m"); the Contact plate link text now carries a `<wbr>` before "@", so it wraps as "chernenko.maxim.14 / @gmail.com".
- `playwright.config.ts` (not in the Code Map): the site server is Python's `ThreadingHTTPServer` with a listen backlog of 128. `python3 -m http.server` listens with a backlog of 5; under parallel workers macOS reset the overflow and a page could load without its stylesheet, failing the focus-ring check about 1 run in 3 on Chromium. Reproduced with 10 parallel navigations; after the fix, 4 repeats of the site suite (132 runs) passed.
- `e2e/site/pages.ts` (new): the shared `PAGES` list and the Owner's expected content. Playwright does not let one spec file import another, so `PAGES` moved out of `pages.spec.ts`.
- Keyboard tests press `Alt+Tab` in WebKit on macOS, which follows Safari's default of skipping links on Tab; CI on Linux presses Tab.
- `tooling/tokens.mjs` now exports `SCAN_ROOTS`, `stripComments` and `styleFiles` (the former `scssFiles`, with a file-name pattern), reused by the motion lint. Behaviour unchanged; its tests pass.
- Helpers beyond `_geometry.scss`: `_layout.scss` (content-column inset for full-bleed parts) and `_type.scss` (`label-mono`, `data-link`).
- Contact plate rows: key above value, beside it only when the plate is at least 30rem wide (container query). Side by side, the 392px column broke the email address mid-word.
- Footer links show the short service names (Email, GitHub, LinkedIn, as in V2); the Contact plate shows the addresses.

**Verification run (local, macOS, 2026-11-10; re-run after the Option C revert):**

- After the Option C revert: `tokens:check`, `tokens:drift` (no drift), `lint:motion`, `format:check`, `lint`, `typecheck`, `test` (128), `build`, `check:workflows` pass; `test:e2e` 41 pass. Tokens are identical to `main`, and all 18 shipped screenshots are byte-identical to the pre-Option-C (pure token) set.

- `pnpm tokens:check`, `pnpm lint:motion`, `pnpm tokens:drift` (no drift), `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test` (125 tests), `pnpm build`, `pnpm check:workflows`: all pass.
- `pnpm test:e2e`: 41 tests pass (site-chromium/firefox/webkit, cms-*, axe-gate); the site suite also passed 4 repeats.
- Manual check: adding `transition: color 1s` to `SiteFooter.module.scss` made `pnpm lint:motion` exit 1 naming `SiteFooter.module.scss:69: transition`, and `motion.spec.ts` fail listing `a.…_link: transition-duration 1s` in all three engines; reverted, both pass.
- Header page-cell layout (unused in 6.4) checked once by screenshot with a temporary Work/Profile cell at 360 and 1280, then reverted.

**Screenshots for the Owner's visual review (scratchpad, not committed):**

- Side-by-side sheet (shipped vs V2 frames 02, 05a, 05d, 06a): `/private/tmp/claude-501/-Users-maxim-Desktop-personal-portfolio/42db66c7-48bd-47d6-8d1e-24fdab5dc3d1/scratchpad/shots/review-sheet.html`.
- Primary (the current tree's shipped build, shipped font stacks, Chromium and WebKit on macOS): `/private/tmp/claude-501/-Users-maxim-Desktop-personal-portfolio/42db66c7-48bd-47d6-8d1e-24fdab5dc3d1/scratchpad/shots/shipped/` at 1440, 1280, 1024, 768, 390, 360, 320, 1280 at 200% zoom and the 360 first viewport.
- Supplementary, **reference fonts injected, never proof of the production design** (Decision 6): `/private/tmp/claude-501/-Users-maxim-Desktop-personal-portfolio/42db66c7-48bd-47d6-8d1e-24fdab5dc3d1/scratchpad/shots/reference-fonts/`.

**Known visual limitation until 6.10 (missing production fonts):** the display sizes in DESIGN.md are fitted to Fira Sans Extra Condensed, which is not shipped yet. With every shipped fallback (Avenir Next Condensed on macOS/iOS, Arial Narrow or Arial on Windows, Roboto on Android, Liberation/DejaVu on Linux and CI) the hero name stacks at 1280 instead of one line, and at 320–640 the surname breaks mid-word ("CHERNENK / O") through the `overflow-wrap: anywhere` last resort; the header identity wraps to two lines at 320–360. Nothing scrolls horizontally or is clipped at any tested width. The Owner defers final typography-dependent visual decisions for the Homepage to after 6.10.

**Owner decision (2026-11-10), Decision 1 — complete 6.4 without waiting for 6.10:** the missing production fonts are an accepted temporary limitation and do not block other Homepage work. Typography differences caused specifically by the missing fonts may be accepted temporarily; unrelated visual defects are not approved by this decision. No further fallback-font workarounds. Planned order: finish 6.4, the font verdict spike (6.11), then 6.10, which also reviews the Homepage typography and responsive composition against V2 in the actual production fonts and makes small typography corrections (6.10 criterion 4, Owner decision 2026-11-10).

**Owner visual approval:** approved on 2026-11-10 by the Owner, after reviewing the shipped Homepage screenshots (desktop and mobile; `shots/shipped/`). Approved: the overall Engineered Megastructure V2 Technical MVP composition and visual direction. Accepted limitations for 6.4, **not permanent design decisions**:
- The hero typography does not match the intended design, because the production fonts are not installed.
- With fallback fonts, the surname may split mid-word on narrow screens.
- The mobile header and Contact plate may need typography and spacing refinements once the real fonts are available.
- The desktop Homepage has substantial empty space, because the Launch-only sections are outside 6.4.

No temporary font scaling, custom fallback metrics or other typography workarounds. The typography-dependent refinement belongs to 6.10 (criterion 4), after the font verdict (6.11).

**Completion (2026-11-11):**
- **PR #8** (`story/6-4-persistent-header-navigation-and-static-homepage`, commits `068625e`, `078f618`, `681e73f`, `b0ae81e`, `a1840bb`): PR run `42876422136` on head `a1840bb698c4c8e61087b3ed093a82c5f1d1384f`, with Checks, Tokens, Secret scan and Browser and accessibility all successful. Merged on 2026-11-10 as merge commit `0ce5991db94b50f3b69a5206194d857c93867195` (`feat(public-ui): merge persistent header, navigation and static homepage (#8)`).
- **`main`:** the `push` run on `0ce5991`, `42877092060`, succeeded in all four jobs: Secret scan 6 s, Tokens 24 s, Checks 63 s, Browser and accessibility 121 s.
- **Deferred typography:** the accepted 6.4 limitations above were resolved in Story 6.10, whose Owner final visual approval (2026-11-10) accepts the deferred 6.4 typography refinements as complete within 6.10.
- **Still open, by Owner decision:** R1's Work navigation is not implemented (Decision 1); it stays open until the Work index follow-up story (`deferred-work.md`).
- **Branch:** every commit of the story branch is in `main`; the branch no longer exists locally or on GitHub.
- **Owner authorization:** the Owner authorized marking Story 6.4 `done` on 2026-11-11.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner decision 2026-11-09). Not reviewed or approved by the Owner, and never a blocker for `done`.*

**What was implemented.** The public site now has a persistent shell and a real Homepage. `packages/public-ui` gained six React Server Components: `SkipLink`, `SiteHeader`, `TickScale`, `TitleBand`, `SiteFooter` and the `HomePage` composition, plus a shared `base.css`. `apps/site/app/layout.tsx` renders skip link › header › page › footer, so every future page inherits them. `apps/site/app/site-identity.ts` is the only place the Owner's facts and English strings live. `tooling/motion-lint.mjs` and `e2e/site/motion.spec.ts` enforce "no decorative motion", and `e2e/site/header.spec.ts` covers R1, R9, R10/R11 and FR-1.

**How it works.** The components are plain functions with no `"use client"`, so Next renders them to static HTML at build time (`output: "export"`); links and the Contact jump are ordinary anchors that work with JavaScript off. Styling comes only from the generated custom properties in `tokens.css`; breakpoints come from `_breakpoints.scss`, because media queries cannot read custom properties. Chamfers are `clip-path` polygons on `::before` (edge colour) and `::after` (fill, inset by the border width) behind the content (`isolation: isolate` + `z-index: -1`). The focusable element itself is never clipped, so its outline (2px at 3px offset) always shows. Full-bleed parts keep their content in the 1280px column with `padding-inline: max(gutter, (100% − page-max) / 2 + gutter)`. The motion lint is a line-based regex scan after comments are blanked out (line numbers survive). The motion spec reads `getComputedStyle(el, "::before" | "::after" | null)` for every element, which also catches motion that a lint cannot see, such as styles injected by a library.

**Why this approach.** Labels as props and content in one module keep public-ui reusable for 6.6's locales and epic 13's CMS data without editing components. Pseudo-element chamfers trade a few more CSS rules for focus rings that are never clipped, an accessibility property that is easy to break silently. A regex lint instead of Stylelint follows the plan (no new tooling dependency); a computed-style browser check backs it up. The header's subgrid trick for future page cells keeps one `nav` landmark while letting Contact sit in row 1 and the cells in row 2.

**Important details.** The hero sizes assume Fira Sans Extra Condensed's widths, so until 6.10 ships the font, fallback fonts stack the name and can break the surname mid-word at narrow widths; `overflow-wrap: anywhere` keeps that from becoming horizontal scroll. Width-matched fallback faces (`@font-face` + `size-adjust`) were prototyped and verified, then rejected by the Owner as disproportionate for temporary fonts. `-en` fluid tokens are hard-wired; 6.6 must switch to the `-uk` ones per locale. The header page-cell path has no automated test until a cell exists, and on narrow screens its focus order (cells, then Contact) differs from the visual order (Contact in row 1); revisit in the Work story. The motion lint flags `transition: none` too, by design. `contactContent(contact)` in `site-identity.ts` is the single derivation of the Contact plate, footer links and header Contact link, so omitting a channel removes it everywhere (unit-tested). The plate's email carries a `<wbr>` before "@" so narrow screens wrap it at a natural point instead of mid-domain. Two test-infrastructure pitfalls surfaced: Python's default backlog of 5 dropped requests under parallel workers, and WebKit on macOS skips links on Tab.

**Verification.** All local gates and the full Playwright suite pass on three engines; the manual motion check failed and recovered as expected. The bmad-build review ran once: its one intent gap (hero fit under fallback fonts) was closed by the Owner: keep the planned tokens and record the limitation until 6.10; everything else was rejected with evidence (Review Triage Log). The Owner approved the visual result on 2026-11-10 with the font-related limitations recorded in Implementation Notes. CI passed on PR #8 and on `main` after the merge (Completion, above); the typography limitations were resolved in 6.10. Branch protection does not exist (advisory CI), so "blocks the PR" stays implemented, not verified.

## Review Triage Log

Review 1 (2026-11-10), lens `quick`. Routing: one **intent_gap** (rows 3 and 7, one root cause), everything else rejected. Intent gap closed 2026-11-10 by the Owner: options B (flat scale) and C (width-matched fallback faces) rejected and reverted; the planned tokens stay, the limitation is recorded, and typography-dependent visual decisions wait for 6.10. Row 7's word-boundary test is therefore not added.

| # | Finding | Verdict | Evidence | Route |
|---|---------|---------|----------|-------|
| 1 | AC 6: Owner visual approval not recorded | false | Not a defect of the change: the approval is the Owner's step after this review, and the plan already marks it pending and gating the PR. | rejected |
| 2 | ACs 1–5 not yet run in CI | false | By design: CI runs on the PR, which comes after Owner approval; Implementation Notes already say "implemented, not verified". | rejected |
| 3 | `HomePage.module.scss`: `$fallback-fit: 0.86` scales the hero tokens, contradicting "type only from `var(--*)` roles" | medium | Real: the H1 was 14% below the DESIGN.md size. Without it, every shipped fallback breaks the name mid-word at 320–640 (measured), contradicting the frozen word-boundary rule and Decision 6 ("must already read as V2"). The intent does not settle which frozen rule yields under fallback fonts. | intent_gap: factor reverted, Owner decides |
| 4 | `SiteHeader.module.scss`: monogram text 13.5/15px and `line-height: 1` not in the allowed literal list | false | The values are V2's `.mark` (`font-size:13.5px`, mockup line 307), kept local and in rem as the rule requires; DESIGN.md gives the box size only. No harm named. | rejected |
| 5 | `SiteHeader`: with page cells below `bp-medium`, focus order (cells → Contact) differs from visual order | low | Real but unreachable in 6.4 (no page cell is rendered); fixing it needs a layout change, not a direct correction. Already named in the Owner Learning Summary for the Work story. | rejected |
| 6 | `motion-lint.mjs`: in Sass, `url(//…)` hides a later declaration on the same line | low | Real (`stripComments` treats `//` as a line comment), but a one-line `url(//…)` plus motion is unlikely, `motion.spec.ts` still catches the result, and the fix needs a string-aware stripper. The contribution log scopes the `url(//host)` claim to plain CSS. | rejected |
| 7 | No test enforces the hero's word-boundary wrapping | medium | Same root cause as row 3: CI's non-condensed fallback breaks mid-word, so such a test cannot pass until the fallback-font question is decided or 6.10 ships Fira. | intent_gap (with row 3) |
| 8 | Owner Learning Summary contradicted the Implementation Notes on mid-word breaks | false | After the row 3 revert, the summary ("with fallback fonts … breaks mid-word (fixed by 6.10)") matches the tree again; the fix would be a plan edit in any case. | rejected |
