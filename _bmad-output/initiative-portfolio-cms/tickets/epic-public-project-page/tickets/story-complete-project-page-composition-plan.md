---
title: 'Complete Project page composition'
type: 'feature'
ticket: '5'
created: '2026-11-27'
status: 'done'
baseline_revision: 'f9adece847f70f82aff277980afb44aaadf49726'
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
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The tracer Project page (6.1) already shows the four MVP fields, but only as a bare H1 and plain sections. It has no level nav, so a deep link has no route to related content (FR-4, R2). It has no slim title band and none of the V2 section treatment, no addressing context for `RouteRef`s (AD-24), and no proof that hostile rich-text values stay inert (R12, AD-18).

**Approach:** Deliver the complete Engineered Megastructure V2 Project page composition in `packages/public-ui`: header › level nav › slim title band with H1 › summary › role › key outcomes as V2 sections › footer. Links resolve only through an app-supplied addressing function. Order, safety, canonical links and accessibility are proved on a second fixture Project that fills every field and carries hostile text.

## Owner Decisions (2026-11-27)

1. **Route to related content (1A).** The level nav is "L0 Home › L2 ‹title›" now; the deferred Work index story adds the Work cell. Home resolves through the site's addressing function to `/` (today's Homepage) until 6.6 serves `/en/`. This is the one recorded interim exception, which 6.6 removes. Criterion 3 is proved for the `project` kind and every other kind that resolves to `routePath`.
2. **Field set (2A).** Criterion 1's "every field" is the EXPERIENCE.md MVP field set: title, summary, role, key outcomes. Evidence Label, technologies and period stay Launch (FR-8, FR-9).
3. **Links in rich text (3A).** The MVP schema has no link nodes (AD-18 R5), so criterion 2 means link-like text never becomes a link. The render-time scheme recheck lands with the story that adds link nodes, recorded in `deferred-work.md`. No helper is added now.
4. **Plan kept whole** above the 1600-token guideline: the level nav, title band, V2 sections, addressing and safety proof make one shippable page.
5. **Complete V2 composition, not a repeat of the tracer.** 6.5 delivers the V2 page language (level nav, slim band, V2 section headers and reading measure), focused, with no unnecessary abstractions or tooling.

## Boundaries & Constraints

**Always:**
- `packages/public-ui` renders props only, fetches nothing, and stays Server Components (AD-2). Every label comes from `apps/site`.
- Rich text renders as React text nodes only, never `dangerouslySetInnerHTML`. One `react/no-danger` rule in the existing ESLint config guards `PUBLIC_UNITS`.
- Internal hrefs come only from the addressing function applied to `RouteRef`s (AD-24); `routePath` stays the only path builder.
- Existing tokens, `TitleBand`, `TickScale` and `styles/` mixins are reused, with no new tokens, `tokens.json` changes or dependencies. Static export, `dynamicParams = false` and one H1 per page are kept. M0: no motion.
- Level nav follows EXPERIENCE Component Patterns: `nav` "Breadcrumb" › `ol`, ancestors are links, current item has `aria-current="page"`, L-codes, "‹", `§` keys and scales are `aria-hidden`, and no label is truncated. Below `bp-medium` it uses the compact "‹ parent | current" form.
- Owner visual approval of the shipped build's screenshots comes before any Git stage.

**Never:**
- Work index, locale routing or `/uk/` (6.6), Language Switch or Fallback notice (6.7), Evidence Label chip, Related records, media, case-study rail or SEO (Launch, epic 18), CMS or Preview code, hosting work.
- A URL sanitizer, a link renderer, a shared section abstraction beyond this page, or new test tooling.
- Changes to Homepage, header or footer behaviour, or to the render-model or export schema.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Hostile text | Text nodes such as `<script>alert(1)</script>`, `<img src=x onerror=alert(1)>`, `javascript:alert(1)`, `" onmouseover="x` | Shown literally as text. Escaped in the built HTML. No added element, `on*` attribute, anchor or dialog | Never repaired or stripped |
| Empty paragraph | `{ "type": "paragraph" }` | Renders nothing | — |
| Long title | Title at `titleMaxLength` with a long word | Wraps in the band and the level nav. No truncation and no horizontal scroll at 320 px or at 200% zoom | — |
| JS disabled | Either fixture Project | Content, level nav, header and footer are present and usable | — |

</frozen-after-approval>

## Code Map

- `packages/public-ui/src/components/project-page/ProjectPage.tsx`, `.module.scss` -- the 6.1 page and `RichTextBody` (already text-only). This becomes the full composition.
- `packages/public-ui/src/components/title-band/TitleBand.tsx`, `.module.scss` -- already takes `as="h1"`, reserved for 6.5. Add the slim variant (H1 in `display-title`, same band, chamfer and ticks, no lit edge).
- `packages/public-ui/src/components/tick-scale/`, `src/styles/_geometry.scss`, `_layout.scss`, `_type.scss` -- reuse for the level-nav strip and the section-header scale.
- `packages/public-ui/src/index.ts` -- named re-exports.
- `packages/public-ui/tokens/tokens.css` -- `--color-level-marker`, `--space-level-strip`, `--type-label-mono-*`, `--type-display-title-*`, `--type-heading-section-*`, `--space-measure` and `--color-line-strong` exist. Read-only.
- `packages/contracts/src/routes.ts` -- `RouteRef`, `routePath`. Read-only.
- `apps/site/app/en/work/[slug]/page.tsx` -- passes the page, labels and addressing function. Its route check stays.
- `apps/site/app/site-identity.ts` -- `labels`, `HOME_HREF`. Add the level-nav labels.
- `apps/site/fixtures/site-export.json` -- CI-only build input, never deployed.
- `eslint.config.mjs` -- `PUBLIC_UNITS`; the react plugin already comes from `eslint-config-next`.
- `e2e/site/pages.ts` (`PAGES`, `PROJECT`), `project-page.spec.ts`, `pages.spec.ts` (health and axe over `PAGES`); `fonts.spec.ts` and `motion.spec.ts` also iterate over `PAGES`.
- V2 `ux-portfolio-cms/mockups/engineered-megastructure-v2.html`:
  - level nav: `.lvl` desktop CSS at lines 184–195 with markup at line 734 (frame 04a); compact `.lvl.m` CSS at lines 316–324 (frames 05b, 05e);
  - section header: `.sec-h` and `.body` at lines 397–403.
  - Also EXPERIENCE.md line 75 (composition) and line 258 (level nav), and DESIGN.md Level nav and Title band (slim).

## Tasks & Acceptance

**Execution:**
- [x] `packages/public-ui/src/components/level-nav/{LevelNav.tsx,LevelNav.module.scss,index.ts}` -- the breadcrumb:
  - Props: `ancestors: {ref, label, level}[]`, `current: {label, level}`, `label`, `levelKey` and `routeHref`. Exports the `RouteHref = (ref: RouteRef) => string` type.
  - Desktop: "Level" key, cells separated by `line-strong`, a 3px `level-marker` bar on the current cell, an 8px tick row.
  - Compact form below `bp-medium`, with the decorative 5-cell scale.
- [x] `packages/public-ui/src/components/title-band/*` -- slim variant -- the Project H1 band.
- [x] `packages/public-ui/src/components/project-page/*`, `src/index.ts` -- level nav, then `main` with the slim band H1, then three sections with V2 headers (`§01`–`§03` key in `label-mono`, H2 in `heading-section`, `TickScale` filling the row), body at the measure, V2 spacing from tokens. Update the doc comment -- the complete V2 composition.
- [x] `apps/site/app/site-addressing.ts` + `site-addressing.test.ts` -- `siteRouteHref` returns `routePath` for every kind except the Decision 1 `home` interim; the test covers each kind -- criterion 3.
- [x] `apps/site/app/site-identity.ts`, `app/en/work/[slug]/page.tsx` -- labels "Breadcrumb", "Level", "Home"; build the ancestors; pass `siteRouteHref`.
- [x] `apps/site/fixtures/site-export.json` -- add `fixture-complete-project` with every field filled, an end-dated period, a title at the length limit, several paragraphs and an empty one, and the matrix's hostile strings -- criteria 1 and 2.
- [x] `eslint.config.mjs` -- `react/no-danger: error` for `PUBLIC_UNITS`; confirm it fires on a temporary probe, then revert the probe.
- [x] `e2e/site/pages.ts`, `project-page.spec.ts` -- add both Projects to `PAGES`. Specs cover criteria 1–4:
  - DOM order;
  - breadcrumb semantics;
  - hrefs equal `siteRouteHref`;
  - hostile text shown literally and escaped in `out/…/index.html`, with no `script`, `img`, extra `a`, `on*` attribute or dialog;
  - the keyboard reaches the Home link with a visible focus ring;
  - no overflow at 320 and 640 px;
  - content present with JavaScript disabled.
- [x] `_bmad-output/initiative-portfolio-cms/deferred-work.md` -- new entries: the Work index story adds the level-nav Work cell; 6.6 removes the `home` interim; the link-scheme recheck lands with link nodes.

**Acceptance Criteria:**
- Given either fixture Project built, when its page loads, then the order is header, level nav, the H1 in the slim band, §01 Summary, §02 Role, §03 Key outcomes, footer, and no Evidence Label, technology or period text appears.
- Given the level nav, when inspected, then every href equals `siteRouteHref(ref)`, and that equals `routePath(ref)` for every non-interim kind.
- Given `pnpm lint` with a temporary `dangerouslySetInnerHTML` in `packages/public-ui`, when it runs, then it fails.
- Given Chromium, Firefox and WebKit, when the site specs run, then axe reports no serious or critical violation on both Project pages and all criteria pass.
- Given screenshots of the shipped build next to the V2 frames, when the Owner reviews them, then visual approval is recorded before any Git stage.

## Design Notes

- **V2-derived elements.** The `§NN` section header has no DESIGN.md row. It is composed from V2 `.sec-h` with existing tokens and is flagged for the Owner's visual review.
- **Level codes.** L-codes show the IA level (Project = L2) even while L1 is absent. The compact form's parent is Home.
- **Addressing.** `RouteHref` is a plain function prop, because Server Components cannot read React context and Preview later passes its own (AD-13).

```tsx
<ProjectPage route={page.route} title={page.title} … routeHref={siteRouteHref}
  levelNav={{ label: "Breadcrumb", levelKey: "Level",
    ancestors: [{ ref: { kind: "home", locale: "en" }, label: "Home", level: 0 }] }} />
```

## Verification

**Commands:**
- Full gate in CI order from CLAUDE.md "Local verification", once on the stable tree (`test:integration` against PostgreSQL 18 and 17 per README) -- expected: all pass.
- `pnpm tokens:drift` -- expected: no drift.

**Manual checks:**
- From `pnpm build` output, in one Chromium and one WebKit launch: the clean fixture at 1440, 1280, 1024, 768, 390, 360, 320 and 1280 at 200% zoom; the complete fixture at 1280 and 320. Compare with V2 04a, 05b and 05e and with the Homepage band; check for no horizontal overflow. Present the shots to the Owner before any Git stage.
- Git: before Build, create `story/6-5-complete-project-page-composition` from `main`, carrying the uncommitted Story 2.1 closure. That closure is the PR's first, separate `docs(bmad)` commit and never mixes with 6.5 files.

## Implementation Notes

Status: *built*. Criteria 1–4 pass locally on the final tree. Criterion 5 was met on 2026-11-27, when the Owner gave visual approval of the shipped-build screenshots, before any Git stage. The bmad-build review ran (see Review Triage Log). CI has not run on this branch, and the story is not `done`.

**What changed:**

- `packages/public-ui/src/components/level-nav/` (new): `LevelNav` and the `RouteHref` type. It is a `nav` with an `ol`. Ancestors are links whose hrefs come only from `routeHref(ref)`. The current item is a `span` with `aria-current="page"`. The L-codes, the "Level" key, the compact "‹" and the five-cell scale are `aria-hidden`. Mobile first, the compact form shows "‹ parent | current" plus the scale. From `bp-medium` the desktop form shows the key, `line-strong` separators, the 3px `level-marker` bar and the 8px tick row. Only the current label wraps (`overflow-wrap: anywhere`), and none is truncated. The strip has `z-index: 1`, as V2 `.lvl` does, so the band never paints over a focus ring.
- `title-band`: a `variant` prop (`statement` default, `slim`). Slim keeps the same band, chamfer and ticks, adds more block padding, and sets the H1 in `display-title`. The Homepage band is unchanged: its class was only renamed from `.text` to `.statement`.
- `project-page`: the order is level nav, then `main`, then the slim band H1, then §01–§03 sections. Each section header has the `§NN` key (`label-mono`, `aria-hidden`), the H2 in `heading-section`, and an inline `TickScale` filling the row. Paragraphs use `body-long` at the `68ch` measure. New props are `levelNav` (`label`, `levelKey`, `ancestors`) and `routeHref`. The page sets the current level to L2 itself. `src/index.ts` re-exports `LevelNav`, its types, `RouteHref` and `ProjectPageLevelNav`.
- `apps/site/app/site-addressing.ts` (+ test): `siteRouteHref` validates every ref through `routePath`. It returns `/` for `home` (the Decision 1 interim) and `routePath(ref)` for everything else. The test covers every `ROUTE_KINDS` entry in both locales, plus invalid refs.
- `site-identity.ts`: adds `labels.levelNav` ("Breadcrumb", "Level", "Home"). The Project route passes `ancestors: [Home L0]` and `siteRouteHref`. Its route check stays.
- `fixtures/site-export.json`: adds `fixture-complete-project`. It is Commercial, has three technologies and an end-dated period (2024-03 to 2025-11), and its title is exactly 200 code points with an 80-character unbroken word. Its rich text has several paragraphs, two empty paragraphs, the four matrix strings and a plain `https://` URL. The tracer Project is byte-identical.
- `eslint.config.mjs`: adds `react/no-danger` as an error for `PUBLIC_UNITS`, with `customComponentNames: ["*"]`.
- e2e: `pages.ts` now exports `PROJECT`, `COMPLETE_PROJECT`, `PROJECTS` and `FOCUS_COLOR`, and `PAGES` holds both Projects, so the header, pages/axe, fonts and motion specs also run on the new page. `project-page.spec.ts` was rewritten to cover criteria 1–4 on both Projects.
- `deferred-work.md`: three Story 6.5 entries (the Work cell, removing the `home` interim, and the link-scheme recheck).

**Deviations from the plan:**

- `react/no-danger` with the default options did **not** fire on `<Text dangerouslySetInnerHTML>` in `TitleBand`. The rule checks DOM elements only, and the polymorphic `Text` looks like a component to it. `customComponentNames: ["*"]` extends the same single rule to components. The probe confirmed that `pnpm lint` exits 1 on both a DOM `<p>` and the `<Text>` case in public-ui (two `react/no-danger` errors). The probe was then reverted, and no `dangerouslySetInnerHTML` remains in `packages/public-ui` or `apps/site`.
- Files changed outside the Code Map:
  - `apps/site/app/site-export.test.ts`: its 6.1 assertion pinned the fixture to one slug. It now checks both slugs, the end-dated period and the 200-code-point title.
  - `e2e/site/header.spec.ts`: `reflowProblems` moved to `e2e/support/reflow.ts` and `tabKey` to `e2e/support/keyboard.ts`, so the Project spec reuses them. Playwright does not let one spec import another. The behaviour is unchanged, and no new tooling was added.
- The breadcrumb test's expected hrefs are written as literals (`Home` → `/`) and do not import `siteRouteHref`. e2e may not import `apps/site` files by path (CLAUDE.md "Imports"). The unit test proves that `siteRouteHref` equals `routePath` for every non-interim kind and returns `/` for `home`. The e2e proves that the rendered href is that value.
- `ProjectPage` takes no `route` prop, unlike the Design Notes sketch. In the MVP the current item is not a link, so the prop would go unused.
- Level-nav ancestor links stretch to the strip's height (about 33px) instead of V2's 26px, which makes the target larger. A desktop ancestor cell is at least one fifth of the strip (one L0–L4 slot). The current cell takes the rest and wraps. The compact scale cells use inset shadows instead of borders, so a scale squeezed to zero width by a long title paints nothing. An early build left a stray marker at 320 px.

**Design flags for the Owner's visual review:**

- The `§NN` section header has no DESIGN.md row. It is composed from V2 `.sec-h` with existing tokens, as the plan's Design Notes say.
- The slim band's block padding (24/32 px mobile, 32/48 px from `bp-medium`) is a composition choice. DESIGN.md gives no number.
- At 320 px the clean fixture's current label ("L2 FIXTURE TRACER PROJECT") wraps to two lines and the compact scale disappears. DESIGN.md allows this ("the current label may wrap… ruler texture shrinks first"). V2 05e fits on one line only because it sets 9.5 px mono, below the 11 px floor.
- The 200-character title produces a very tall band (about 10 lines at 1280, 22 at 320) and a multi-line level strip. Both wrap with no truncation or overflow.

**Verification (final tree, macOS, 2026-11-27):**

- Full gate in CI order, one command, all pass: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1142 tests), `test:integration` on PostgreSQL 18.6 and on 17.12 (342 tests each, digest-pinned loopback containers per README), `test:build` (6), `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`, `test:e2e` (173 passed on Chromium, Firefox and WebKit, axe included).
- `pnpm tokens:drift`: no DESIGN.md drift.
- Lint probe: see Deviations above.
- Screenshots of the shipped build (`pnpm build` output) were **approved by the Owner on 2026-11-27**. The Owner reviewed the Chromium and WebKit shots against the V2 references, including the mobile, zoom and stress-test cases, and required no visual changes. One Chromium launch and one WebKit launch. Clean fixture at 1440, 1280, 1024, 768, 390, 360, 320 and 1280 at 200% zoom. Complete fixture at 1280 and 320. Homepage at 1280 and 320 for the band comparison. V2 frames 04a, 05b, 05e and 02 alongside. No horizontal overflow at any shot. The shots were reviewed from a local review sheet and a ZIP pack for external review; neither is committed.

- After the review patches, the gate was rerun in CI order on the patched tree and passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1142), `test:build` (6), `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`, `test:e2e` (173, three engines, axe included) and `tokens:drift`. `test:integration` was not rerun because nothing reaches `apps/api`; the result above is reused.

**Not done here:** CI on the PR, and the story's `done` closure. The Story 6.5 contribution-log section (DoD 7) follows the Story 2.1 closure in `docs/contribution-log.md`, and the two go in separate commits.

**Completion (2026-11-27):**
- **PR #34** (`story/6-5-complete-project-page-composition`; commits `7fd58d1` (Spike 2.1 closure), `b695d28`): PR run `46059365854` on head `b695d28c7629cf79c1426c2acce31a12e44fbe81` passed all seven jobs.
- **Review:** the bmad-build review (quick lens; 4 findings: 3 patched, 1 rejected; no loopback) is in the Review Triage Log. GitHub holds no review objects for PR #34, so this plan is the record.
- **Criterion 5:** the Owner gave visual approval on 2026-11-27, before any Git stage. The Owner reviewed the Chromium and WebKit shipped-build screenshots against V2 04a, 05b, 05e and 02, including the mobile, zoom and stress-test cases, and required no visual changes.
- **Merge:** the Owner approved it. Before merging, the head `b695d28`, the mergeability (`CLEAN`) and all seven PR checks were reconfirmed, and the merge was pinned to that head. It merged on 2026-11-27 at 19:58:46 UTC as merge commit `b596dc877095b83401cd4c4b08cdd667337cdb1a` (parents `f9adece847f70f82aff277980afb44aaadf49726`, `b695d28c7629cf79c1426c2acce31a12e44fbe81`; `feat: merge complete project page composition with level nav (#34)`). The merge tree equals the head tree (`670eeae`).
- **Branch protection:** `main` has no branch protection or rulesets. GitHub refuses them for this private repository on its current plan (HTTP 403, `protected: false`), so GitHub enforced no required checks or reviews, and nothing was bypassed. No branch-protection property is claimed as verified.
- **`main`:** the `push` run `46060421725` on `b596dc8` passed all seven jobs. Local `main` equals `origin/main`.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Re-checked 2026-11-27** with `gh pr view 34`, `gh run view 46059365854`, `gh run view 46060421725` and `git log -1 --format=%P b596dc8`.
- **Owner:** authorized marking Story 6.5 `done` on this evidence (2026-11-27). The closure is reserved for the first separate `docs(bmad)` commit of the next authorized story PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (definition-of-done.md). It is not Owner-authored and does not block `done`.*

1. **What was implemented.** The Project page now has the full V2 MVP composition: a breadcrumb level nav, a slim title band carrying the H1, and three numbered sections. `LevelNav` is a new public-ui component. `TitleBand` gained a `slim` variant. The site gained one addressing function, `siteRouteHref`. A second fixture Project exercises every edge: maximum-length title, empty paragraphs and hostile strings.
2. **How it works.** public-ui never builds a URL itself. `ProjectPage` receives `routeHref: (ref: RouteRef) => string` and hands it to `LevelNav`, which calls it for each ancestor's typed `RouteRef`. The site passes `siteRouteHref`, which validates the ref with `routePath` and returns the canonical path (`/` for Home until 6.6). Preview will pass its own function later. Rich text stays a `doc` of paragraphs of text nodes, and each paragraph becomes a `<p>` whose child is a plain string. React escapes `<`, `>`, `&`, `"` and `'` in text, so `<script>…` reaches the HTML as `&lt;script&gt;…`. Next.js also escapes `<` in the inline RSC payload, which is why the raw string appears nowhere in `out/…/index.html`.
3. **Why this approach.** It is a function prop and not React context, because Server Components cannot read context, and Preview needs to swap the function (AD-13, AD-24). There is no URL sanitizer, because the MVP schema has no link nodes. The safe design is that text can never become markup or a link. The ESLint `react/no-danger` rule keeps it that way: any `dangerouslySetInnerHTML` on the public surface fails the build. The breadcrumb follows the WAI-ARIA breadcrumb pattern (`nav` › `ol`, `aria-current="page"`), and the decorative parts are `aria-hidden` so screen readers hear "Home, ‹title›" only.
4. **Important details.**
   - `react/no-danger` checks only DOM-looking JSX by default. A polymorphic `<Text>` slipped past it until `customComponentNames: ["*"]` was set. This is a general pitfall with lint rules keyed on element names.
   - Flex containers drop whitespace between their items. That is why the link text is wrapped in one `span`: "L0 Home" had rendered as "L0HOME".
   - The `home` → `/` mapping is a deliberate, recorded exception. If 6.6 forgets to remove it, Home keeps pointing at `/`.
   - Hostile *link* schemes will need a real allowlist check when link nodes arrive (recorded in `deferred-work.md`).
5. **Verification.** The full CI-order gate passes locally, three-engine Playwright and axe included. The escaping is proved twice: in the DOM (no script, img or anchor in `main`, no `on*` attributes, no dialog) and in the built HTML file. The Owner approved the visuals on 2026-11-27. Still unverified: CI on the PR.

## Plan Change Log

## Review Triage Log

Review 2026-11-27, lens `quick`, iteration 0. Four findings, no loopback.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | Criterion 5 (Owner visual approval) not met | false | rejected | Not a defect: the plan orders the approval after Build and before any Git stage. bmad-build step 5 presents the shipped-build screenshots for it, and nothing is staged. |
| 2 | No Story 6.5 contribution-log entry (DoD item 7) | medium | patch | `docs/contribution-log.md` holds only the uncommitted Spike 2.1 closure. The five Owner Decisions of 2026-11-27 are significant decisions that DoD 7 requires recorded. Fix: append a 6.5 section after the 2.1 entries and leave those byte-identical. |
| 3 | `TitleBand.tsx:33` uses a ternary `className` without `clsx` | low | patch | CLAUDE.md "Class names" requires `clsx` for conditional classes. This is the only ternary `className` in the public units. Direct correction. |
| 4 | Footer usability with JS disabled not asserted on the Project pages | low | patch | Matrix row "JS disabled" names the footer. `project-page.spec.ts` checks only that `body > footer` exists. The footer-link assertions under JS-disabled run on the Homepage only (`header.spec.ts` "Homepage" describe). Fix: one added assertion. |
