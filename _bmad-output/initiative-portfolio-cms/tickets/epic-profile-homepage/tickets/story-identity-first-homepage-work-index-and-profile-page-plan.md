---
title: 'Story 13.2: Identity-first Homepage, Work index and Profile page'
type: 'feature'
ticket: '2'
created: '2026-12-20'
status: 'done'
baseline_revision: '1f5048800b7ddc70be1ddc54543a4991600120e2'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-profile-homepage/tickets/story-experience-primary-expertise-skills-and-education-in-the-pro-plan.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The export v3 Profile carries primary expertise, Experience, Skills and Education, but no public page renders them. The header still has no Work or Profile cell, and Contact only jumps to the footer. There is no Work index, so R1, R2, R6–R8 and the 6.x findings F2–F5 stay open.

**Approach:** Add three public compositions in `packages/public-ui`, each built through `site/compose` so the site and CMS Preview share one copy: the Launch Homepage (hero, title band, readout bay), the Work index at `/<locale>/work/` and the Profile page at `/<locale>/profile/`. Add the header's Work and Profile cells, with mobile row 2 fixed, the Contact disclosure, the Work level in the level nav, and a Work link on the not-found pages. The one backend change is the order of Projects in the export, which becomes the Work order. The data model, export v3, the tokens and the dark-only M0 register stay as they are.

## Boundaries & Constraints

**Always:**
- **Owner decisions (2026-12-20)**
  - **D1, featured content (Q1 B).** Not in 13.2. It is deferred to story 14.3, "Owner-selected featured Projects on the Homepage", after 14.2. Featured Projects are chosen by the Owner in the CMS, independently of the Work order. In 13.2, "View work" is the Homepage's single primary action.
  - **D2, compact sticky header and mobile Header menu (Q2 A).** Deferred to 17.2, with the final responsive and visual refinement. 13.2 keeps the full desktop header with the Work and Profile cells and the mobile row 2 fix.
  - **D3, readout (Q3 A).** The title band carries the professional title. The readout bay has no Role cell and starts with Primary expertise.
  - **D4.** 13.2 stays one story. The API-side Work order and the verification approach (the empty state is proved in the build test, cross-engine is requested on the PR) are approved. All other proposed scope, the compositions in Design Notes and the architecture are approved.
  - **D5, Profile page visual language.** Follow Engineered Megastructure V2. Use the existing tokens, the §NN section headings, the typography, the chamfered geometry and the shared `public-ui` components. No generic portfolio cards and no decorative clutter.
  - **D6, Contact disclosure.**
    - Full keyboard operation; Escape closes it.
    - Focus is predictable: opening keeps focus on the trigger, Close and Escape from inside the panel return it to the trigger, and focus is never obscured.
    - The panel fits at 320 px without horizontal scroll and grows with zoom and text spacing.
    - The no-JavaScript `#contact` link is kept.
- **Composition.** Follow the V2 frames *02 hero dark 1280*, *05a 360 EN dark home* and *06a full header dark*, and DESIGN.md: Header, Title band (hero and slim), Readout bay, Work index row, Level nav, Contact disclosure and Signal plate (the Homepage exception allows 3 plates: the monogram, the bay tab and the single primary CTA). Use only existing tokens. Show only sections that have data: no empty heading and no placeholder (LR-3).
- **R1.** At 360 px the name and the professional title are text in the initial viewport, in both Locales. Nothing depends on effects or JavaScript.
- **Work order** (5.4 Owner Decision 3, PRD FR-24):
  - Projects with a period come before Projects without one.
  - Ongoing Projects come first, then the latest end month, then the latest start month.
  - Projects without a period are ordered by first-publish date, newest first. That date is never rendered or exported.
  - Ties are broken by slug.
  - The order comes from published data only. The API applies it, and the site keeps the array order.
- **Empty Work index.** "No projects are published yet." / "Ще немає опублікованих проєктів." as one plain line, with no list.
- **Header.** Cells: Work, then Profile. `aria-current="page"` on the exact page and `"true"` on a Project for Work. On mobile, row 2 holds the cells, then the Language Switch, and nothing overlaps at 320 px in Ukrainian. Contact is a disclosure (`aria-expanded`, panel after its trigger, non-modal):
  - it closes on Escape, when focus leaves it, or on an outside click;
  - focus returns to the trigger only when focus was inside the panel;
  - without JavaScript it stays the `#contact` link.
- **Localization (AD-6).** Each Profile surface follows the Profile's whole-item Fallback (`lang="en"` and the notice). A Work row for a fallback Project carries `lang="en"` and the "англійською" link tag. The Profile's fallback never changes a Project's Locale.
- **NDA-safe output.** Only fields of the render model are rendered. An Anonymized entry shows its descriptor in the readout, on the Profile page and in titles. The build scan and the `SITE_SCAN_DENYLIST` dry run must pass on the rendered fixture.
- **Preview parity (R29).** Profile Preview renders its Working Copy as the Homepage and as the Profile page through the same compose functions. Its header Profile cell and "Full profile →" stay inside Preview. Project Preview shows the Work level.
- Copy that the spines do not fix is marked as Draft copy, Owner approval before Launch.

**Never:**
- No featured platform or featured references (14.3, D1). No compact sticky header or Header menu (17.2, D2). No Role cell in the readout (D3).
- No Case Studies, Media, Light theme or Theme switch, SEO or JSON-LD, Launch effects (lit edge, glow, wash) or M1/M2 motion (14.x, 17.x, 18.x). No 11.7 work.
- No new Profile or Project field, no migration, no new dependency, no new route kind. The export schema stays v3.
- No sorting controls, ranking numbers or invented timeline data. No Vector or Languages readout cells.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Work order | Ongoing, completed and no-period Projects; two with equal periods | Ongoing › latest end › latest start › no-period by first publish desc; slug tie-break | — |
| Zero Projects | Valid export, `projects: []` | `/en/work/`, `/uk/work/` show the empty line; Homepage builds | — |
| Profile UK fallback | `availableLocales ["en"]` | `/uk/profile/` and the `/uk/` readout in English with `lang="en"` and the notice | — |
| Fallback Project row | A Project without UK | The `/uk/work/` row has English content, `lang="en"` and the link tag | — |
| Anonymized entry | Fixture's Anonymized entry | Descriptor in the readout and on the Profile; the denylist name is absent | Release dry run fails if present |
| Thin data | No primary expertise, no Experience, no Education | That readout cell or Profile section is omitted, with no heading | — |
| One Experience entry | A single entry | Readout shows a text list, no bar graphic | — |
| No JavaScript | Scripts blocked | Contact is a link to `#contact`; every page is complete | — |
| Disclosure | Open, then Escape / Tab out / outside click | Closes; focus returns to the trigger only from inside | — |
| Disclosure at 320 px | Ukrainian, panel open, 200% text zoom | Panel within the viewport, no horizontal scroll, every link a 44 px target | — |

</frozen-after-approval>

## Code Map

- `apps/api/src/domain/project-export.ts`: add `firstPublishedAt` to `LiveProjectRow`, add a pure `workOrder` comparator that replaces `bySlug`, and change `duplicate_slug` to a Set check. `application/export.ts`: select `content_item.first_published_at`. Nothing else in the API changes.
- `packages/public-ui/src/components/`
  - `home-page/HomePage.tsx`: the Launch composition (Design Notes).
  - new `readout-bay/`, `work-index/`, `profile-page/` and `contact-disclosure/`. The last one is the first `"use client"` leaf in `public-ui`; it takes strings and hrefs only and never imports contracts or zod (`check:bundle`).
  - `site-header/` (cells, row 2 grid, disclosure slot), `level-nav/` (unchanged API), `not-found-page/` (a Work link).
  - Reuse `TitleBand` (slim), `TickScale`, `RichText`, `EvidenceLabel`, `LanguageAvailabilityIndicator`, `ExternalLink`, the Project page section header, and the `TechnologyList` chip look for skills.
- `packages/public-ui/src/site/compose.ts`, `identity.ts`, `dictionaries.ts`:
  - `siteHeaderProps` gains the page's section, which drives `aria-current`.
  - `contactContent` yields the cells and the disclosure content.
  - New: `workIndexProps`, `profilePageProps`, `readoutProps`. `homePageProps` is extended.
  - `projectPageProps` ancestors become Home › Work (deferred entry 6.5).
  - `periodProps` is reused, in years-only form for the readout.
  - Dictionary keys: nav labels, the Work H1, the empty line, readout keys, "Full profile →", the Profile section headings, "View work", Close, the link tag.
- `apps/site/app/[locale]/work/page.tsx`, `[locale]/profile/page.tsx` (new, with `generateMetadata` like the existing pages), `[locale]/page.tsx`, `site-header.tsx`, the 404 pages. `site-addressing.ts` already resolves `work_index` and `profile`.
- `apps/cms/components/profile-preview/ProfilePreview.tsx`, `lib/profile.ts` (`profilePreviewRouteHref`): a `view=home|profile` param and in-Preview hrefs for the `profile` kind.
- Tests: `e2e/site/{pages.ts,header.spec.ts,pages.spec.ts}`, new `e2e/site/work-index.spec.ts` and `profile-page.spec.ts`, `e2e/cms/preview-parity.spec.ts` and `profile.spec.ts`, `apps/site/build-tests/invalid-export.test.ts` (the 13.3 "renders none" case is inverted), `apps/site/fixtures/site-export.json` (Ukrainian on the Projects as needed for a fallback row; periods for the order).

## Tasks & Acceptance

**Execution:**
- [x] Create branch `story/13-2-homepage-work-profile` from `main` (nothing pending to close).
- [x] `apps/api/src/domain/project-export.ts`, `application/export.ts` (+ unit tests on every order rule, one integration test for the first-publish fallback) -- Work order in the export.
- [x] `packages/public-ui/src/site/*` (+ `compose.test.ts`, `dictionaries.test.ts`) -- props for every surface, with `aria-current`, fallback and empty states.
- [x] `packages/public-ui/src/components/{readout-bay,work-index,profile-page,contact-disclosure,home-page,site-header,not-found-page}` + `src/index.ts` -- components and styles.
- [x] `apps/site/app/*` -- the new routes, header and not-found links.
- [x] `apps/cms/components/profile-preview/*`, `lib/profile.ts` (+ unit test) -- Profile page Preview.
- [x] Fixture and build test: the rendered sections are present, and the denylist name and Owner-only markers are absent. The empty export builds both Work pages with the empty line and no list.
- [x] Playwright, Chromium:
  - The Homepage, Work index (order) and Profile page in both Locales.
  - The header cells, `aria-current`, and the row 2 boxes at 320 px Ukrainian.
  - The disclosure (`@cross-engine`): keyboard open and close, Escape, Tab out, an outside click, focus return (D6), the 320 px fit with 200% text, and the no-JavaScript `#contact` fallback.
  - R1 at 360 px in both Locales.
  - One axe pass per new template and fallback state.
  - Preview parity for the Profile page.
  - Add the Work index and the Profile page to `PAGES`. No `REPRESENTATIVE_PAGES` change unless a page adds engine-sensitive layout.
- [x] Docs:
  - EXPERIENCE.md Page compositions: the Profile row moves from [ASSUMPTION] to the approved composition. The Homepage (Launch) row notes that the featured platform arrives with 14.3.
  - Edit the readout keys in place, without Role (D3), in EXPERIENCE.md Readout bay and in DESIGN.md Readout bay.
  - EXPERIENCE.md Draft copy: the new strings.
  - The deferred F2–F5 lines are resolved by reference.
  - `docs/staging-checklist.md` gets the row "Homepage, Work and Profile on the real origin".

**Acceptance Criteria:**
- Given the built site, when a visitor opens `/en/`, `/uk/`, `/en/work/`, `/uk/work/`, `/en/profile/` and `/uk/profile/`, then every populated Profile and Project field in the fixture is rendered where Design Notes place it, and axe reports no violations.
- Given any public page at 320–1280 px, when the header renders, then Work and Profile are reachable in one activation and Contact opens the name, title and links in one activation (FR-2, FR-3).
- Given the main pipeline after merge, when `deploy-site` runs, then it is green and the staging pages match the fixture-backed behaviour on the live Profile.

## Design Notes

**Homepage.** Header › tick rule › H1 hero name › title band (professional title) › docked readout bay › Fallback notice › introduction beside the Contact plate (kept from 8.8) › "View work" primary button › footer.

**Readout bay.**
- Keys: Primary expertise, then Experience; no Role cell (D3). Each is present only with data. With neither, the bay is omitted.
- Experience lists the newest four entries, as "role · employer · years".
- At 720 px and wider, with two or more entries, a decorative `aria-hidden` bar runs scaled from the earliest start to now.
- Below 720 px it is a `dl` with each key above its value. Values wrap and are never truncated.
- "Full profile →" links to the Profile.

**Work index.** Header (Work current) › level nav Home › Work › slim band H1 "Work" / "Роботи" › one list. Each row has:
- the Evidence Label chip;
- the period, only when supplied (`code-mono`);
- the title link (`display-plate`);
- the Owner's summary as authored, rendered with `RichText`.

Rows are divided by `line`.

**Profile page** (approved, D4 and D5. Plain sections divided by `frame` rules and `line` hairlines, as on the Project page; no cards).
- Header (Profile current) › level nav Home › Profile › slim band with H1 = the name › Fallback notice.
- A lead `dl` of professional title and primary expertise.
- §01 Experience: an `ol`, reverse-chronological. Each entry shows the role (h3), the employer, the period and the summary in rich text.
- §02 Skills: one h3 per group, with chips in the Owner's order.
- §03 Education: only when entries exist.
- Contact plate, then the footer.
- The introduction is not repeated (FR-2).

**Contact disclosure.** The server renders the `#contact` link. After mount, the client island swaps in the button and the panel, so hydration markup matches and scripts stay optional. The panel follows DESIGN.md Contact disclosure: the name and title row, three 56 px rows and a Close control (V2 frame *06d*). It may cover row 2 on mobile, because it closes as soon as focus leaves it (EXPERIENCE.md).

**Why the order lives in the API.** The first-publish date must never reach public output. Sorting in the export fold keeps it out of the export, with no schema change. A site build against an older API only orders by slug, which is safe and temporary.

## Field Classification (CLAUDE.md "Content completeness")

All 13.3 public-facing fields are now rendered, with Preview parity and the fallback and empty states: primary expertise, Experience (role title, resolved employer, period, summary), Skills, Education. The Owner-only fields stay absent (build scan, denylist). The R71 readiness rule for primary expertise stays with the launch gate.

## Verification

**Commands:**
- The full CI-order gate from CLAUDE.md, with `TEST_DATABASE_ADMIN_URL` on the PostgreSQL 18 container. Expected: every step passes.
- The CI release dry run on the fixture with `SITE_SCAN_DENYLIST="Quillfeather Analytics"`. Expected: it passes.
- `pnpm test:e2e:cross-engine`, requested on the PR (layout and focus changes).

**Manual checks:**
- Screenshots of the shipped build for the Owner: the Homepage, the Work index and the Profile at 320, 360, 720 and 1280 px, in EN and UK; the header with the disclosure open at 360 and 1280 px.

## Implementation Notes

Branch `story/13-2-homepage-work-profile` from `main` 1f50488; nothing committed. Routine choices (no Owner decision needed):

- **Work order (API).** `workOrder` in `domain/project-export.ts` (exported, unit-tested per rule); `firstPublishedAt` is read into `LiveProjectRow` only (`LiveProfileRow` omits it) and never reaches a model. An unknown date sorts last. `duplicate_slug` is a Set check in row order (still names the later row). The fixture's Projects are reordered to the Work order (tracer, bilingual, complete); the integration helper `liveRevisions` orders by first publish for the undated Projects its callers seed.
- **Header.** `SiteHeaderProps.items` (with `kind`) became `cells` (Work, Profile) plus `contact` (the disclosure). Contact moved out of the Primary nav: it is an action, not navigation (EXPERIENCE.md lists "Nav: Work, Profile" and the Contact disclosure apart). The current cell is derived from the Language Switch target (`currentSection`: Work index `page`, Project/Case Study/ADR `true`, Profile `page`). Grid areas `identity contact / cells tools` below bp-medium (no subgrid overlap), one row from it; cell padding 16px at 720–1100, 24px from bp-wide. A cell that leaves CMS Preview opens in a new tab with the hidden note.
- **Contact disclosure.** First `"use client"` leaf of `public-ui`: `useSyncExternalStore` keeps the server and hydration render the `#contact` link; after hydration a button with `aria-expanded`/`aria-controls` and a `hidden` panel (fixed id `contact-panel`). Closes on Escape (focus back only from inside), focus leaving to another element, `pointerdown` outside; Close returns focus. The panel is absolute under the whole header (never over a header control), full width below bp-medium, 26rem at the header's end from it; keys above values unless the panel is 30rem wide. Review fix: focus on the link before hydration moves to the button that replaces it.
- **Readout bay.** `section` labelled by its signal-plate tab ("Profile readout", V2 wording); cells Primary expertise and Experience (newest four, "role · employer · years"); "Full profile →" closes the bay (its arrow `aria-hidden`). The bar is an SVG per entry (presentation attributes, so the CSP needs no inline style) on one scale from the earliest start to the end of the current UTC month; the site passes the build's month, Preview the browser's (`currentMonth`). Scale ends in label-mono-sm (decorative).
- **Profile page.** Lead pairs in the Role/Problem readout-pair style; Experience, Skills and Education as ruled ledger rows (frame rule, line hairlines) with the period or group name in a key column from bp-medium; skills reuse `TechnologyList`; Contact plate (extracted from the Homepage as `ContactPlate`) at 36rem. New small shared components: `Period` (from the Project page), `SectionHead` (the §NN header), `ContactPlate`.
- **Work index.** `ul` of rows under a frame rule; from bp-wide lead (chip, period in code-mono, display-plate title) beside the summary (RichText, ink-muted); the "англійською" tag inside the title link; empty: one `p`.
- **Not-found.** `NotFoundPage` takes `links` (Home, then Work: "Work"/"Роботи").
- **Profile Preview.** `?view=profile` renders the Profile page; `profilePreviewRouteHref` keeps `home` and `profile` refs in Preview (the Homepage view keeps its 13.1 address). `compositionTree` now also compares the level nav (`NAV`), and the Profile parity tests save a Working Copy equal to the fixture's whole Profile (its Anonymized entry named "Quillfeather Analytics", descriptor as in the fixture).
- **Homepage lede** gets `overflow-wrap: anywhere` (a long Ukrainian word overflowed 320px at 200% text; found by the D6 fit test).
- **Copy** not fixed by the spines is in EXPERIENCE.md Draft copy: "View work"/"Переглянути роботи", "Profile readout"/"Показники профілю", the readout and Profile keys ("Professional title"/"Професійна роль"), section headings, the not-found Work link, the years format.
- **Dependency conflict.** No `package.json` or lockfile change; `pnpm audit:deps` passes with the 6 pre-existing dev-only review findings (cross-spawn, minimatch, vite via dev tooling, docs/dependency-review.md), none on a 13.2 path.

## Review Triage Log

Review `quick`, iteration 0, independent reviewer on the diff since the baseline. No high or medium finding.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | On a Ukrainian English Fallback the readout's `lang="en"` on the whole `dd` marked the years' "дотепер" English | low | patch | `lang` moved to the role and employer spans; build test asserts "2024 – дотепер" outside `lang="en"` |
| 2 | "Full profile →" announced its arrow, unlike "View work" | low | patch | Dictionary holds "Full profile"/"Повний профіль"; the bay renders `→` `aria-hidden`; visible text unchanged |
| 3 | Focus on the `#contact` link before hydration was lost when the button replaced it | low | patch | Ref cleanup records the link's focus, a layout effect moves it to the button; e2e "focus on the no-JavaScript link before hydration…" |
| 4 | The site's readout "now" is the build month | low | reject | As designed (Design Notes, Preview parity within a month); the bar is decorative and the text never depends on it |

Workflow review `quick` (context-free lens on the full diff since the baseline), iteration 0. No high finding; patches applied by the orchestrator after the implementer stopped on a usage limit.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 5 | Below bp-medium the header's Tab order (identity, Work, Profile, Contact, switch) zig-zags between rows 1 and 2 | low | reject | Real, but inherent in one DOM for two layouts: DESIGN.md puts Contact in mobile row 1 and after the cells on desktop (V2 *06a*); markup follows the desktop row, the primary keyboard context. Every item is a self-contained control with visible focus, so meaning and operation hold (2.4.3, 1.3.2). Any fix is a header design trade-off, not a direct correction; noted for the Owner and 17.2 |
| 6 | No axe pass on the Homepage readout's English Fallback state | medium | patch | `e2e/cms/profile.spec.ts` fallback test now also opens the Homepage view with the same Working Copy, checks the readout role's `lang="en"` and runs axe |
| 7 | Desktop `.tools { grid-column: auto }` auto-places the switch, before Contact when cells are absent | low | patch | Desktop rule now `grid-area: tools` (named area; still undoes the mobile full-width span) |
| 8 | Education rows carry an empty third grid track and its 8px gap from bp-medium | low | patch | Education entries get `noBody`: two areas, rows `auto 1fr` |
| 9 | DESIGN.md Signal plate row still names the featured-platform CTA as the Homepage's single primary action | low | patch | Row edited in place: "View work" since 13.2, the featured-platform CTA from 14.3 |
| 10 | `epic-profile-homepage` `tickets.toml`: `next_id = 5` skips 4; the 13.2 entry still promises "featured content" | low | defer / reject | `next_id` reject: ids stay unique, no tool or reader is harmed. The description is the pre-D1 ticket text from the approved planning edits; bmad-build never writes ticket files, so it is deferred to the Owner (`deferred-work.md`) |
| 11 | Orchestrator's visual check: "Full profile→" drew no space before its arrow (the `data-link` mixin's `inline-flex` drops the span's leading space), in both Locales | low | patch | `.more` gets `gap: var(--space-1)`; the accessible text stays "Full profile →" in the e2e assertion |

## Verification Results

Final tree after the review patches (rows 6–9; row 11 followed by `format:check`, `lint`, `lint:motion`, `tokens:check`, the site and CMS builds and a second `test:e2e`, 342 passed), on 2026-12-21, `TEST_DATABASE_ADMIN_URL` on the PostgreSQL 18 container (`portfolio-pg18`). The full CI-order gate passed in one run: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,716), `test:integration` (641), `test:build` (10), `build`, `tokens:check`, `check:workflows`, `audit:deps` (the 6 existing dev-only review findings), `check:bundle`, `test:e2e` (342, Chromium). The CI release dry run on the fixture passed with `SITE_SCAN_DENYLIST="Quillfeather Analytics"` set for `verify.mjs` (16 HTML files, 307 internal references, 82 text files scanned with 20 Owner-only markers and 1 denylist entry, axe, status and CSP on 16 pages). Manual: 28 screenshots of the shipped build before the review patches (Homepage, Work index, Profile at 320, 360, 720 and 1280 in EN and UK; the disclosure open at 360 and 1280 in both), with no horizontal scroll and no console error. Not run: `pnpm test:e2e:cross-engine` (request it on the PR: layout and focus changes); staging (row "Homepage, Work and Profile on the real origin").

## Owner review refinement (2026-12-21): load stability

The Owner approved the visuals and reported a breadcrumb shift on navigation, a shift on every reload (not on the language switch) and a CMS shift on reload. Measured with a per-frame probe (element boxes, font loads, hydration, running animations; Chromium layout-shift entries) in Chromium, Firefox and WebKit at 1280 and 360 px, over cold loads, navigation, reloads and the language switch, against the local host (`no-store`) and a production-like host (`/_next/static/` immutable).

- **Root cause 1, every surface: the font swap.** The brand faces use `font-display: swap`. On a cold cache the first frame used next/font's generated fallbacks, all built on Arial: mono at `size-adjust` 142% (a proportional face for a monospace one) and one regular-weight text face that the browser synthesized for 600. The swap 12–60 ms later moved the level nav 13 px left (its mono "Level" key narrowed), the §NN headings 5 px, mono labels up to 41 px in width, the 360 px Language Switch 7 px and footer 44 px, and in the CMS wrapped a semibold line. The local review host serves everything `no-store`, so every navigation and reload was cold there. With production caching, warm navigations and reloads showed no movement; first visits and hard reloads did. The language switch had the same swap, masked by the change of text.
- **Fix 1 (shared).** `public-ui` base.css defines metric-matched local fallbacks, and both apps name them in next/font (`adjustFontFallback: false`, `fallback`). Mono: Courier New / Liberation Mono scaled to Martian Mono's 0.65em advance, so every mono run matches exactly on every platform. Text 400 / 600 and display 800: Arial / Arial Bold (Liberation Sans on Linux) with `size-adjust` from widths measured on English and Ukrainian text, ascent and descent overrides from the brand faces, and a separate 600 face. After: no element moved on any probed load in Chromium and WebKit, and in Firefox after its first cold load. **Residuals:** Firefox activates `local()` faces asynchronously, so its first cold load in a fresh cache lays out one frame in the system font (header up to 26 px), as it did with next/font's fallbacks. Proportional fallbacks cannot match glyph for glyph: with fonts blocked, the desktop header cells sit up to 7.5 px apart on macOS and 16 px on Linux Chromium (whole-pixel advances), where a long H1 or paragraph can also wrap differently. The swap still changes glyph shapes for those first frames; only `font-display: optional` or `block` would avoid that, at the cost of hidden text or the fallback for the whole page view.
- **Root cause 2, CMS editors: the publication status arrives after the editor.** On the Profile and Project editors of a published item, the state block first rendered without the publication status (a separate request: the API reads the public site and GitHub, 5 s timeout); its chip and status row then pushed the form down 32 px. **Fix 2 (Owner decision 2026-12-21: reserve the status's place):** while the status is read (on arrival, and after Publish until the refresh answers), a placeholder chip (dashed, `ink-muted`, an ellipsis hidden from assistive tech, `min-inline-size` exactly the "Live" chip's width: mono `ch` plus the label letter spacing) and the line "Checking the public site for the published version…" (Draft copy, as long as Live's dated line so it wraps alike) hold the chip's and the line's places. Shared `VisibilityChip` (`status="checking"`) and `CHECKING_COPY` (publish-flow.ts) in both editors; polling never shows it (it keeps the last answer); focus after Publish and Rebuild still moves to the resolved status line; the placeholder and the first answer are not announced (later changes still are). Measured, form movement on arrival, 320–1440 px, both editors: Live 0 everywhere (Profile was −32 at 390 px before the chip was sized to Live); Deploying +24 to +48 below 1024 px (its explanation is longer), 0 from 1024; Not yet deployed, Deployment failed and an unconfirmed dispatch add their explanation lines and [Rebuild site] below (+52 to +251); Status unavailable 0 to +32. In those states the explanation re-wraps one line (32 px) at some widths (Project 320, Profile 390 and 768) because their chips are wider than Live's; keeping it from moving would need the explanation always on its own row under the chips. **Owner decision 2026-12-21:** keep the approved layout; the zero-shift transition to Live is the requirement, and the natural growth of exceptional statuses (longer explanations, [Rebuild site]) is accepted; no further layout optimization. The matched fallback fonts and their documented cold-load residuals are approved for both apps (the 2026-11-10 Option C rejection concerned temporary fonts).
- **Checked, not a cause:** the CMS sidebar state (read at the shell's first client render; no transition ran and nothing moved with the nav hidden), the Contact disclosure's hydration swap (no box moved), CSS transitions on load (none ran on the site), the sign-in page (one step from "Loading…" to the form).
- **Found by the three-engine run, fixed:** in Firefox the footer links stayed 2.8 px below the viewport after Tab on the longer 13.2 Homepage (Firefox centres an off-screen control, then does not scroll for a partly visible one; the R11 cross-engine test failed, independent of the fonts). `apps/site/app/focus-in-view.tsx` scrolls a keyboard-focused control that is not wholly in view by the least distance (a no-op in Chromium and WebKit), with a unit test.
- **Regression coverage:** `e2e/site/font-fallback.spec.ts` (`@cross-engine`): with every `.woff2` aborted vs loaded, each mono run keeps its width and the level nav its geometry (±1 px), at 1280 and 360 px on three pages. It fails on the previous fonts and passes in Chromium, Firefox and WebKit on macOS and in Playwright's Ubuntu image (where WebKit matches `local()` by family name only, hence the `Liberation Sans` family entries).
- **Regression coverage, status read:** `e2e/cms/publish.spec.ts`: a held `GET /api/site/publication` at 1280 and 360 px (Checking… shown, the editor editable, Live in place, nothing announced) and at 360 px after Publish (Not yet deployed adds [Rebuild site] below; the chip, explanation and status line stay; focus on the status); `e2e/cms/profile.spec.ts`: Pending Changes at 390 px, Live in place.
- **Verification (final tree):** the full CI-order gate passed (`test` 2,718, `test:integration` 641, `test:build` 10, `test:e2e` 352 in Chromium, with the status-read tests), and `pnpm test:e2e:cross-engine` passed (78 Firefox, 78 WebKit). The font spec and `header.spec.ts` also passed in Playwright's Ubuntu image in all three engines.
- **History:** on 2026-11-10 the Owner rejected a width-matched fallback family for the hero (Option C) as disproportionate for the then-temporary fonts. This fix differs (self-hosted brand faces since 6.11; it replaces next/font's own generated fallbacks to stop the swap shift), but it is the same mechanism, so it is listed for the Owner's approval.

## Owner approval (2026-12-21)

The Owner completed the final visual and functional review of the public site and the CMS and approved the implementation and every follow-up fix (breadcrumb and reload stability, the font fallbacks with their accepted cold-load residuals, the publication status read in its approved layout). The reviewed copy is approved in EXPERIENCE.md Draft copy (the nine 13.2 strings, "Full profile →" and the status-read line). The 13.2 ticket now states the approved scope: featured content is 14.3; the compact sticky header, the mobile Header menu and the mobile header keyboard order are 17.2. The story stays open until the merge, the post-merge staging check (`docs/staging-checklist.md`, "Homepage, Work and Profile on the real origin") and the closure.

## Closure (2026-12-21)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's merge approval and the Owner's staging approval. Merged as **9e35c48** (PR #63, pinned to head 9c5995a; commits 2a075a3 plan and backlog, 9c5995a implementation). PR checks (run 50888748778) passed on attempt 2, including the requested cross-engine run (50888748887: Firefox and WebKit passed); attempt 1 failed only the 13.3-era CMS test "a skill row keeps its labels, inputs and actions aligned…" at its 390 px step. The `main` run 50890999208 failed the same test on attempt 1 with identical numbers (a reflow between two `boundingBox()` reads after a resize); re-running only the failed job passed every job: Staging image, migrate and deploy (API revision `portfolio-api-staging-00018-w8j`), `deploy-site` build and deploy (content version 10) and Staging smoke. Anonymous staging checks passed (the six pages 200 with `X-Robots-Tag: noindex, nofollow`, an unknown path 404 with noindex, `/version.json` and the per-deployment URL behind Access, the owner API 401, the header cells and `aria-current`, the Contact disclosure, the readout bay, the Work order and the "англійською" row, the Ukrainian English Fallback Profile page, no Owner-only key), and the Owner's manual staging pass (Profile Preview's Profile page view against the live page, the Homepage on a device, the status read in both editors) passed and was approved. The Owner confirmed "Nexus — Developer Analytics Platform" on public staging is synthetic. Recorded in `docs/staging-checklist.md`, row "Homepage, Work and Profile on the real origin". Known limitations (Owner-accepted): the residual cold-load font differences and the growth of exceptional publication statuses. The flaky skill-row test is a `deferred-work.md` follow-up, to be fixed as a separate focused commit in the next PR (Owner, 2026-12-21).

## Owner Learning Summary

- Sorting in the API's export fold lets the Work order use a date the public output must never carry; the site only keeps the array order, so an older API simply falls back to slug order.
- A progressively enhanced control has two lives: the server's link and the hydrated button. Hydration-safe swapping (`useSyncExternalStore`) keeps the markup identical, but the swap itself must carry focus across.
- Preview parity tests are only as strong as the content they compare: once the Homepage rendered Experience, the parity Working Copy had to hold the fixture's whole Profile, not just its identity.

