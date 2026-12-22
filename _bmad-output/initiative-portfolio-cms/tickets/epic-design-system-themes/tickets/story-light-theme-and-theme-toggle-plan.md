---
title: 'Story 17.1: Light theme and theme toggle'
type: 'feature'
ticket: '1'
created: '2026-12-21'
status: 'done'
baseline_revision: '6ad77a08f214a606a9741167c62e6cb1685bdf46'
route: 'full'
route_source: 'pinned'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/sp-f3-head-scripts.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The public site and the CMS are Dark only. FR-38 requires two equal public themes at Launch: the system preference on a first visit, a remembered manual choice, and never the wrong theme first. The Owner wants the same choice in the CMS.

**Approach:** Generate the approved DESIGN.md Light values from `tokens.json` under the existing semantic roles, and add one small shared theme module that both apps use for initialization, storage and switching. Put a Theme switch in the public header and in the CMS navigation. CMS Preview chooses the public theme on its own.

## Boundaries & Constraints

**Owner decisions (2026-12-21):**
- **D1** Light shadows, engraved lines and sheen, and the matching Dark effects, move to 17.2.
- **D2** The CMS supports Dark and Light. This replaces the UX decision "CMS Dark only, at both milestones".
- **D3** One theming system for the platform. Existing roles first; a new token only where a role cannot do the job. No CMS redesign.
- **D4** The CMS switch must sit naturally at narrow widths, 320px included, and with the sidebar shown or hidden. Existing responsive behaviour, 44px hit areas, keyboard order, sticky navigation and scroll stability stay. No squeezed control, no awkward text wrapping, no navigation redesign to make it fit.
- **D5** The contrast fixes and clearer states are approved, subject to the Owner's final visual review in both themes.

**Always:**
- **Tokens:** Light uses DESIGN.md's values unchanged, including the 1.5px graphite frame. Dark values do not change. `tokens.css` stays generated.
- **One theme module** in `packages/public-ui`, used by both apps:
  - a constant head script that reads `localStorage.theme` (only `light` or `dark`), else the system preference, and sets `data-theme` on `<html>` before `<body>` is parsed, on every page of both apps, 404 and sign-in included;
  - one store: only the switch writes the key; without a stored choice an open page follows a system change;
  - other open tabs follow a new choice, and a page restored by Back or Forward re-reads it;
  - invalid or unavailable storage means the system theme and no error.
- **Two origins, two preferences.** The public site and the CMS are different origins, so each remembers its own choice. Nothing links them.
- **Theme switch:** one shared component with the fixed name "Dark theme" / "Темна тема", `aria-pressed`, a 44px target and keyboard operation.
  - Public header: after the Language Switch, in both header layouts.
  - CMS column (from 1280px): its own row above Sign out, with its name as text.
  - CMS column hidden: an icon button in the left gutter under [Show navigation], so it never covers content.
  - CMS top bar (below 1280px): an icon button before Sign out. At 320px the bar stays on one row with today's padding and labels; when text is enlarged, whole controls move to a second row instead of shrinking or breaking a label.
- **No side effects of switching:** no reload, remount, focus loss, scroll change or layout shift. Unsaved edits, open cards and the sidebar's hidden state stay as they are.
- **Preview:** Theme and Language groups in the bar with `aria-pressed` (under "View options" on mobile), for Project and Profile Preview.
  - The theme lives in the `theme` query parameter, survives in-Preview links and defaults to Dark, whatever the CMS theme is. The previewed header's own switch changes that parameter.
  - It never reads or writes the CMS preference. The bar keeps its Dark values in both CMS themes, as the approved design has it; loading and failure messages follow the CMS theme.
- **CSP:** the script has no interpolated value. The public release step and the API's CMS loader already hash inline scripts. No `unsafe-inline`, no cookie.
- **Accessibility:** each app meets WCAG 2.2 AA in each theme on its own.
- **No JavaScript (public):** CSS follows `prefers-color-scheme` and the switch is not shown.

**Never:**
- A theme setting in the API or database, a theme synchronized between the CMS and the site, or a third "System" option.
- Layout changes to the public or CMS pages; the compact sticky header, the mobile Header menu or motion (17.2).
- Contracts, API, migrations, the site export fixture, the Project, Work, case-study and ADR components, or `ProjectEditor.tsx`, `ProjectEditor.module.scss` and `project-form.ts` (14.2).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| First visit, either app | Nothing stored; system light, then dark | Light; Dark | — |
| Stored choice wins | `light` stored, system dark; load and hard reload | Only Light is ever painted | — |
| Invalid value | `theme=blue` | System theme | Ignored |
| Storage throws | `SecurityError` | System theme; the switch still works for the page | No uncaught error |
| System changes while open | Nothing stored / stored | Follows it / keeps the choice | — |
| Back after switching | Page A Dark, switch on page B, Back | A shows the new theme | — |
| `/` with stored `uk` and `light` | Redirect to `/uk/` | Redirects once, then Light | — |
| No JavaScript, public | System light | Light page, no switch | — |
| CMS switch with unsaved edits | Dirty editor, open card, focus on the switch | Theme changes; edits, card, scroll and focus kept | — |
| CMS column hidden, then shown | Theme switched while hidden | Both controls show the same state | — |
| CMS signed out | Stored choice / none | Sign-in in that theme / the system theme; no switch there | — |
| Preview, `theme=light`, CMS Dark (and the reverse) | Language Switch used | Ukrainian Preview, theme kept; CMS theme unchanged | Unknown value: Dark |

</frozen-after-approval>

## CMS scope assessment

The CMS is close to Light-ready. Its 19 stylesheets take every colour from the shared roles, with no literal colours; the only `dark-` references are the Preview bar's, on purpose. Computed from the token values, every CMS text and control-edge role passes AA in Light on all four surfaces. The weakest pairs are `error` on the page ground at 4.70:1 and `signal-text` there at 5.97:1. No new colour is needed for contrast.

What needs work:

| Item | Finding | Work |
|---|---|---|
| Inline code in the rich-text editor | `ink` text on `band`: 1.09:1 in Light, unreadable | Use `band-ink`; identical in Dark |
| States shown by fill only (toolbar hover and press, nav press, picker hover) | Raised, sunken and chrome differ by about 1.04:1 in Light (1.06–1.13 in Dark) | Add a cue from an existing role where the fill is the only one |
| Theme switch in three places | The "collapsed" column is fully hidden, with only [Show navigation] left | Column row, gutter button, top-bar button |
| 320px top bar | Measured in a mock-up with the CMS font: Profile, Projects, a 44px button and Sign out take 306.6px of 320px | Fits on one row without changing padding or labels |
| Automated contrast | axe cannot judge text over the chamfered pseudo-element fills | The token pair test carries the proof; axe adds to it |

**Verdict: include it in 17.1.** Overlap with 14.2 barely grows. The added files are the CMS layout, the shell, `_cms.scss` and a few control styles, none of which 14.2 edits. The one likely collision, `ProjectEditor.module.scss`, stays with 14.2.

## Code Map

- `packages/public-ui/tokens/tokens.json`, `tooling/tokens.mjs` (`THEME`, `UNSUPPORTED_THEMES`, `buildModel`, `generate`; `designDrift` skips `light-*` today): emit `[data-theme="light"]` and, for a document without `data-theme`, a `prefers-color-scheme: light` rule. Record the Light effect colours as divergences, like the Dark ones.
- New `packages/public-ui/src/theme/` with a `./theme` export: the head script, key and store. New `components/theme-switch/`: a small client leaf that uses the store, or the theme supplied by one optional React context that Preview provides. That avoids threading props through `ProjectView`. No contracts or zod (`check:bundle`).
- `apps/site/app/site-document.tsx`: always render `<head>` with the script; `suppressHydrationWarning` on `<html>`; the locale script stays first on `/`. Test pattern: `locale-head-script.test.ts` (`node:vm`).
- `packages/public-ui/src/components/site-header/`, `site/compose.ts` (`siteHeaderProps` only), `site/dictionaries.ts` (one key): every page using the shared header gets the switch.
- `apps/cms/app/layout.tsx`: the same script. `adapters/http/cms-static.ts` hashes each file's inline scripts at load; no API change.
- `apps/cms/components/cms-shell/`: `CmsShell.tsx` (`navHidden`, `inert`, `.reopen`, `setNavHidden` focus rules stay) and its styles. `components/icons/Icons.tsx`.
- `apps/cms/components/rich-text-editor/RichTextEditor.module.scss` (`code`, `.tool`), `month-year-picker`, `styles/_cms.scss` (`option-row`, `control-trigger`, `button-unavailable`): the state cues.
- `apps/cms/components/preview/`: `.view` is `display: contents` and `body` paints the ground, so a nested `data-theme` must paint its own ground and text colour. Also `profile-preview/ProfilePreview.tsx`, `lib/preview.ts`, `lib/profile.ts`.
- `playwright.config.ts`: Playwright defaults to a light system, so every existing spec would switch to Light. Set `colorScheme: "dark"` in the shared `use`; Light tests opt in.
- `e2e/support/axe.ts`: `expectNoBlockingViolations` is called in every checked state of both apps. After the normal pass it repeats only the colour-contrast rules in the other theme, then restores the first. That covers dialogs, menus, validation errors, notices and status chips where tests already open them, and every state 14.2 adds.
- `tooling/site-release/verify.mjs` `checkPages`: opens each page in the default light scheme only; check both themes.

## Tasks & Acceptance

**Execution:**
- [x] Work in the 17.1 worktree on `story/17-1-light-theme`, created from `main` by the 14.2 session's one-time setup. This plan file moves there; no closure file does.
- [x] Tokens and generator, with a unit test that computes, per theme, every pair in DESIGN.md "Contrast targets" and every CMS pair (text roles, control edges and focus on the four surfaces, inline code, primary button, pressed and checked fills).
- [x] Theme module and `ThemeSwitch`, with unit tests for the storage, system-change and restore rows.
- [x] Public site: document, header, no-JavaScript rule.
- [x] CMS: layout, the three switch placements, the inline-code fix and the state cues.
- [x] Preview: `theme` parameter, bar groups, nested theme.
- [x] `playwright.config.ts` and the two-theme axe helper; measure what it adds to the Chromium step and record it.
- [x] Playwright, public: no wrong first paint, switching, Back, and the header at 320 (`@cross-engine`); one Light parity case.
- [x] Playwright, CMS: a `theme.spec.ts` on the seeded server for the three placements, persistence, first paint, sidebar and scroll stability, and sign-in; on the editor server, a dirty editor kept through a switch, keyboard focus and hover in Light, and Preview independent both ways.
- [x] Visual pass in Light: every public component against V2 frames *03*, *05c*, *06d* and *07d*; every CMS control family the Owner listed.
- [x] Docs: EXPERIENCE.md and DESIGN.md (CMS themes, nav, Preview bar), AD-17, the 17.1 ticket description, `verify.mjs`, README tokens section, `deferred-work.md` F16, the staging row.

**Acceptance Criteria:**
- Given a stored or system theme, when any public page (Chromium, Firefox, WebKit) or CMS page (Chromium) loads or hard-reloads, then every sampled frame from the first one shows that theme's ground.
- Given either app, when the switch is used by mouse, touch or keyboard, then the theme changes in place, focus stays on the control, `aria-pressed` is correct and the choice survives navigation, reload and a public Locale change.
- Given the CMS at 1280px, when the column is shown, hidden and shown again, then a Theme switch is reachable each time, only one is exposed to assistive technology, and the content does not move.
- Given either theme, when the checked states of both apps run through axe and the pair test, then there is no serious or critical violation and no pair below its threshold.
- Given form fields, errors, warnings, notices, status chips, the rich-text editor, entity cards, drag handles, dialogs, menus and popovers in Light, when they are hovered, pressed, focused, selected or disabled, then each state is visibly distinct.
- Given the existing specs, when they run after the config change, then they pass with their Dark assertions unchanged.

## Design Notes

- **No-flash proof.** SP-F3 proved script order, not colour, because Light did not exist. A script added before navigation samples the computed ground on every animation frame. It cannot see a paint before the first frame callback, so the result is recorded with that limit.
- **`aria-pressed` before hydration.** Static HTML cannot know the theme. The icon follows `data-theme` through CSS at once; the component corrects `aria-pressed` when it starts. The CMS shell renders only on the client, so it is right from the start there.
- **State cues and Dark.** If a cue that Light needs would visibly change an approved Dark state, show both to the Owner in the visual review instead of deciding alone.

**Risks:**
- The CMS adds breadth: many controls and states, though each is simple. Risk stays medium: no API, data or security change.
- A state that is hard to see in Light can pass every automated check, so the visual pass is part of the work, not a formality.
- The CMS top bar has about 13px spare at 320px (measured) and the Ukrainian public header 36px (design check). A later nav item will not fit without a Menu.

**Parallel work with 14.2.** This branch owns tokens and `tooling/tokens.mjs`, the theme module, `site-document.tsx`, `site-header/`, `theme-switch/`, the CMS layout, `cms-shell/`, `_cms.scss`, existing CMS control styles except `ProjectEditor.module.scss`, `Preview.module.scss`, `playwright.config.ts`, `axe.ts`, `verify.mjs` and `public-ui/package.json`. Shared files, small additions only: `dictionaries.ts`, `compose.ts` (`siteHeaderProps` only), `public-ui/src/index.ts`, `PreviewPage.tsx`, `apps/cms/lib/preview.ts` (`previewPath` takes one options object), `e2e/site/pages.ts`, README.

**If this branch merges second:** merge `main` in and resolve shared files keeping both sides. Then:
- keep the `theme` and `adr` Preview parameters across every in-Preview link;
- run the full gate, whose axe helper then checks 14.2's pages and editor sections in both themes;
- add one Light parity case for the case-study page and one for an ADR page;
- have the Owner review the case-study page, an ADR page and the new CMS sections in both themes, at 360 and 1280.

## Verification

**Build environment (Owner's handoff, 2026-12-22):**
- Work only in the worktree `~/Desktop/personal-portfolio-17-1`. The 14.2 session works in `~/Desktop/personal-portfolio`: never touch that checkout, its processes or its container `portfolio-pg18` (port 54318).
- Node 26.13.0: prefix commands with `PATH="$HOME/.nvm/versions/node/v26.13.0/bin:$PATH"`. `pnpm install` and `pnpm build:contracts` are done.
- PostgreSQL for this story is running as `portfolio-pg18-17-1`: `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54319/postgres`. Leave it running.
- Playwright uses ports 3100-3103, shared with the 14.2 session. Just run it. If it reports a port in use, wait in the background until `lsof -nP -iTCP:3100-3103 -sTCP:LISTEN` finds nothing, then run it again. Never kill a process this work did not start and never change ports. Everything else may run at any time.
- No commit, stash, push or PR. Leave the changes uncommitted.
- If a file outside "Parallel work with 14.2" ownership is needed, stop and report why. A Light fix needed in `ProjectEditor.module.scss` is recorded under Implementation Notes for integration, not made.
- Set `colorScheme: "dark"` in the shared Playwright config before running any existing spec.
- axe cannot judge text over the chamfered fills: the pair test and the visual pass, in both themes, carry that proof. If a clearer Light state would visibly change an approved Dark state, record both variants (with screenshots) for the Owner.

**Commands:**
- The full gate in CLAUDE.md "Local verification", with `TEST_DATABASE_ADMIN_URL` on port 54319 (this session's own container) -- all pass. Run `pnpm test:e2e` only while the 14.2 session is not using ports 3100–3103.
- `pnpm tokens:drift` -- no warning about a Light value.
- The `cross-engine` PR label -- Firefox and WebKit pass.

**Manual checks:**
- Owner visual review in Light, from the shipped build at 360 and 1280: Homepage, Work, Project, Profile and 404; CMS sign-in, list, Project and Profile editors, a dialog, and Preview.
- Staging: first visit, switch and hard reload of both apps on a real phone in both system themes; no CSP violation on either real host.

## Implementation Notes

**Choices made while building (2026-12-22):**
- **Switch look.** Its colours use CSS `light-dark()`, which reads the `color-scheme` set with each theme's roles. So it is right before hydration and inside a previewed page. The glyph is V2's half-filled ring. In the CMS it is a 28px plate inside a 44px target, the same in all three places.
- **No JavaScript.** Only the head script sets `data-theme`; without it the switch is not displayed. If the head script runs but the app's scripts never load, the switch shows and does nothing.
- **Tokens.** The generator refuses a role that has a value in one theme only.
- **Preview.** Theme and Language change the address with `history.replaceState`: no new request, no history entry, focus kept. A Locale change therefore no longer reloads the model (Preview was keyed by Locale before). `theme=dark` is left out of the address. `previewPath(id, { locale, theme })` keeps the id as the first argument, so `ProjectEditor.tsx` needs no change.
- **View options** opens in the flow and covers nothing, so only its button and Escape close it; closing on an outside press would move the page under the pointer. EXPERIENCE.md says so now.

**State cues.** Three kinds of cue, all mixed from existing roles. Dark moves by at most 5 of 255 per channel, which is not visible, except in one place, the EN / УКР hover inside a card (last row): it had no fill in either theme and now has a faint one in Dark too (shown to the Owner before and after, approved):

| State | Dark before → after | Light before → after |
|---|---|---|
| Toolbar tool, hover and press (fill) | `#15191e` → `#13171b` | 1.04:1 → 1.30:1 against its surface |
| Navigation toggle, hover and press (fill) | `#15191e` → `#181c21` | 1.04:1 → 1.30:1 |
| Select, date trigger, checkbox, radio, hover (edge) | `#9da5ad` → `#9ca3a8` | `#454b52` → `#17191d` (1.49:1 → 2.97:1 against the edge at rest) |
| Month picker and menu rows, hover and active (fill) | `#07090b` → `#0b0d10` | 1.04:1 → 1.17:1 |
| EN / УКР segment on the page, hover (fill) | `#15191e`, unchanged | 1.17:1 → 1.25:1 |
| EN / УКР segment inside a card, hover (fill) | none → `#1b2026` (1.08:1) | none → 1.32:1 |

**Shown to the Owner and approved:**
- The pressed public switch in Dark is a light plate, as DESIGN.md specifies (pressed = `ink` fill). V2 drew it unfilled. It is the brightest control in the Dark header.
- The structural grid in Light: see the refinements below.

**Owner visual review (2026-12-22): approved**, in both apps and both themes, with two refinements that the Owner then reviewed and approved too:
- **Current item in the CMS navigation:** its fill is `line` at 60% over the column instead of `surface-raised`, in the column and the top bar; the `ink` bar, geometry and type are unchanged. A hovered or pressed row (the Theme switch and Sign out included) now has a fill, `line` at 25%, and no bar; rows had no hover before. Focus keeps the ring.
- **Light grid:** a decorative role of its own, `grid-line`, used only by `_ground.scss`. Dark's value is `line`'s, so the Dark grid is unchanged; Light's paints V2's approved `light-grid` (`#d8dbdb`) at the structural weight, about 43% less contrast with the ground than before. `line` itself, and every border and separator, is unchanged. `_ground.scss` is in neither ownership list; the Owner's request needs it.

**For integration, in `ProjectEditor.module.scss` (not changed here):** `.secondary` paints the page ground, also inside the state block, the conflict and session banners and dialogs, which are `surface-raised`. In Dark this hardly shows; in Light [Discard changes], the conflict banner's three buttons and a dialog's [Cancel] read as grey-filled. DESIGN.md says a secondary button shows the surface it sits on: `.stateBlock .secondary, .banner .secondary, .dialog .secondary { @include cms.button-secondary(var(--color-surface-raised)); }`. It is cosmetic (contrast passes) and changes the Dark fill from `#0b0d10` to `#15191e`, so show the Owner both.

**Specs changed for the new control:** the Language Switch no longer ends header row 2, and Profile Preview's header has two buttons. No Dark colour assertion changed.

**Cost of the two-theme axe pass:** about 0.6 s on the site project locally (11.3 s → 11.9 s, 228 tests), and 1.6 → 1.7 min for the whole Chromium step with CI's 2 workers (409 tests; one local run each). The story's own 57 new tests are in both numbers.

**Verification (final tree, after the Owner refinements, Node 26.13.0, 2026-12-22):** the full gate passed in one run (unit 2752, integration 641, build tests 10, Playwright Chromium 412), then `pnpm tokens:drift` (no drift). Firefox and WebKit passed (97 each) before the refinements, which change colours only; the `cross-engine` PR label runs them again. The release dry run (`release.mjs`, `verify.mjs`) passed in both themes on Chromium before the review fixes. Not run: staging and real devices.

### Owner Learning Summary (AI-generated)

- A theme is one attribute: components name roles (`surface`, `ink`), and `data-theme` decides which values the roles get. Nothing re-renders except the switch.
- The first paint is right because a small script in `<head>` runs before the body exists. React would come too late.
- Contrast ratios prove that text can be read, not that a hover can be seen: two Light surfaces 1.04:1 apart pass every tool and look the same.

## Closure (2026-12-22)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's merge approval and the Owner's staging approval (2026-12-22). Merged as **2b23756** (PR #65, pinned to head f305bd6; commits f579b5a implementation, f305bd6 story record).

- **PR checks:** CI run 50925186560 and the requested cross-engine run 50925188251 (Firefox and WebKit) passed.
- **`main` run 50927860138:** every job passed on attempt 1: Staging migrate and deploy (API revision `portfolio-api-staging-00020-99z`), `deploy-site` (content version 10 at 2b23756) and Staging smoke.
- **Staging:** the automated theme checks on both real hosts and the Owner's manual check passed. Recorded in `docs/staging-checklist.md`, row "Themes on both real origins".
- **Confirmed by the Owner:** the public site and the CMS keep independent theme preferences.

**Moved to the Story 14.2 integration (Owner, 2026-12-22), not part of 17.1:**
- **Preview starts in the CMS's theme.** A Project or Profile Preview opened from an editor starts in the CMS's current theme; this replaces "defaults to Dark, whatever the CMS theme is" in the Intent for that case. Inside Preview the theme still switches on its own, never changes the CMS or public preference, and survives a language change and Project and ADR navigation. Every fresh Preview from an editor takes the CMS's current theme again.
- **Grey-filled secondary buttons in Light:** the `ProjectEditor.module.scss` fix under "Implementation Notes".

## Plan Change Log

## Review Triage Log

Quick review, 2026-12-22 (iteration 0):

| Location | Claim | Verdict | Route | Evidence |
|---|---|---|---|---|
| `packages/public-ui/src/theme/store.ts` `subscribeTheme` | The system-change listener is never removed | low | patch | `matchMedia()` returns a new object per call, so the cleanup removes from another one. Rarely met (`ThemeSync` stays mounted), but the fix is a direct correction. The fake in `store.test.ts` shares one listener map and hides it |
| `packages/public-ui/src/components/readout-bay/ReadoutBay.module.scss` `.head`, `.cells`, `.foot` | A switch moves the Homepage bay's content by 0.5px per side | medium | patch, approved by the Owner on 2026-12-22 (the file is in neither ownership list) | `margin-inline: var(--border-width-frame)` is 1px in Dark and 1.5px in Light; the frozen intent says no layout shift |
| `apps/cms/components/locale-switch/LocaleSwitch.module.scss` `.option:hover` | The hover fill equals the card it sits on | medium | patch | `surface-raised` on an `EntityCard` filled with `surface-raised`; only the text colour changes |
| `DESIGN.md` "CMS visual register" | "minimum text contrast 6.15:1" is not true in Light | low | patch | Light `error` on the page ground is 4.70:1 in the same document's table |
| `epic-cms-editor-preview.md` line 34 | Still says the CMS is Dark-only | low | patch, approved by the Owner on 2026-12-22 (the file is in neither ownership list) | D2 replaced that constraint; a later CMS story would read it |
| `e2e/cms/theme.spec.ts` first-paint loop | No Preview route is sampled | low | patch | The criterion says every CMS page. Preview shares the root layout, so no defect, but it is the only page with a second theme over the ground |
