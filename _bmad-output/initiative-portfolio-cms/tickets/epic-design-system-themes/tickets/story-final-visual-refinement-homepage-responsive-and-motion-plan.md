---
title: 'Story 17.2: Final visual refinement'
type: 'feature'
ticket: '2'
created: '2026-12-24'
status: 'done'
baseline_revision: '81ff0748b947cbcca5ba9450d2ff625122109ef5'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The public site has V2's composition, but not its Launch effects or its compact header. Several measured layout and text-size defects also remain, and hover and press feedback is missing on the main controls of both apps. Epic 17 cannot close, nor 19.x verify the final design, until they are done.

**Approach:** Add the effects and the compact header that DESIGN.md already specifies, fix the defects confirmed below, give every interactive element a consistent set of states in the public site and the CMS, then check every page type against V2 with screenshots. The composition stays as it is.

## Owner decisions (2026-12-24)

- **Approved:** this plan, with the refinements below. Build runs in a fresh session.
- **D1** One story and one PR, with logical commits.
- **D2** No Homepage opening animation (M2). Every other V2 effect stays in scope, and the composition is not redesigned.
- **D3** Realistic synthetic content and images are fine for visual checks.
- **D4** Scope extended: a systematic interactive-state pass over the public site and the CMS (hover, pressed, focus-visible, disabled, selected or current, and transitions), by each component's meaning and rank, not one style for all.
- **D5** Particular care: sticky header interactions, keyboard focus order, anchor navigation, the section rail, CMS Preview, responsive type, and layout and function at 200% text.

## Boundaries & Constraints

**Always:**
- **Design:** Engineered Megastructure V2 through DESIGN.md. Existing roles, chamfers, ticks and type stay. Every effect can be removed without moving layout.
- **Effects:** Dark gets slabs, the Homepage lit edge with its glow, the glow on the current rail station, and the wash. Light gets slabs, engraved lines and the sheen. At most one glow per viewport, never on text or controls. All are dropped under forced colours and `prefers-contrast: more`.
- **Compact header:** one `banner`, and one set of Work, Profile, language and theme controls. It appears once the full header has scrolled away, and nothing in the page moves. Mobile: surname, Contact, Menu (52px). One-row layout: surname and direct nav (56px). It is not sticky where it would take more than 25% of the viewport height.
- **Narrow header (Owner, 2026-12-22):** Work and Profile share the free width equally, with centred labels and whole-cell targets. The switches stay compact at the right. The current bar, separators, hover and focus are kept.
- **Keyboard order** follows the visual order in both header layouts, in every supported engine.
- **Text size:** every type token follows the reader's font size (rem). Nothing changes at the default size.
- **Motion** (renegotiated by the Owner, 2026-12-24): what opens and closes in both apps moves a little, 120–200ms, opacity and transform only: dialogs and their backdrops, menus, listboxes, popovers, tooltips, the Contact panel, the Menu, disclosures and the header swap; in and away where a browser can. It never delays an action, focus or the page behind, and never moves the layout. Hover colours ease over 120ms. Press, focus, disabled and selected change at once. All of it is instant under reduced motion. No opening animation, scroll reveals, page transitions, parallax or continuous motion.
- **Interactive states** follow the state table below. Hover only for hovering pointers, press for touch too. Persistent states never depend on either. Focus is always the existing ring. A state never moves layout, and never relies on colour alone where it carries meaning.
- **Without JavaScript** the full header stays at the top and everything on it works.
- Both themes, both locales, WCAG 2.2 AA, CMS Preview parity, and the Launch JS budget (160,835 B; 139,275 B today).

**Never:**
- New content fields, contracts, API, migrations, dependencies, fonts or CI jobs.
- A new composition, scroll-triggered effects, parallax, or effects in the CMS. The CMS changes only through the rem tokens and the interactive states.
- Hover on things that are not controls, a new state framework or component, new colour tokens where a role or mix does the job, or a wholesale restyle of states already approved in 17.1.
- Reopening approved decisions: whole summaries on platforms and Work rows (14.3), the readout bay inset on mobile (13.2), the L1 breadcrumb rules.
- Real client data or invented Owner facts in the repository. SEO (18.1) and the Launch accessibility sign-off (19.x) are not here.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Behavior |
|---|---|---|
| Scroll past the header, then back | Any page, 360 and 1280 | Compact bar appears, then the full header returns; no layout shift |
| Short viewport | 320×180 (1280×720 at 400% zoom) | No sticky bar |
| Menu open | Escape / focus leaves / press outside | Closes; focus returns to Menu only if it was inside |
| Contact open while the header swaps | Scroll | The panel closes; focus is not lost |
| Anchor, Tab or Shift+Tab under the bar | Rail station, link | Target and focus ring fully visible below the bar |
| Hover, then tap on a touch screen | Any control | Press feedback only; no hover style stays behind |
| Disabled control | Hover, press, keyboard | Looks disabled, does not react; `aria-disabled` ones still take focus |
| Selected or current control | Hover, press, focus | Still reads as selected; the state is added to it, not swapped for it |
| Resize across the switch point | Menu open | Menu closes; no control is duplicated or unreachable |
| Long or single-word name | Surname wider than its space | Wraps; never clipped, no sideways scroll |

</frozen-after-approval>

## Reassessment of reported issues

Measured on 2026-12-24 on a fresh build of `c912124` (Chromium; 7 page types, 320 to 1600, both themes and locales) and on the staging site's real content.

| Reported or suspected | Today | Action |
|---|---|---|
| Work and Profile leave empty space (Owner, 12-22) | Confirmed: 91px empty at 360 EN, 450px at 719 | Fix |
| 200% text (14.3) | Confirmed: on the Ukrainian Homepage at 1280, 81 of 95 text elements do not grow | Fix with rem tokens |
| Tab order below 720 (13.2) | Confirmed: name, Work, Profile, then back up to Contact | Fix |
| Effects missing (17.1 D1) | Confirmed against V2 *02*, *03*, *05a*, *05c* | Add |
| DESIGN.md: the name fits one line at 320 and from 720 | **No longer true.** It wraps at 320–332 EN, 320–324 UK, 720–784 EN and 720–808 UK | Fix |
| List after a paragraph or subheading | **New.** Gap is 0px, 0.75em intended: `.list { margin: 0 }` overrides the flow. The fixture has no such case, so no test saw it | Fix, with a test |
| Work index list markers | **New.** Hollow circles; discs on the Homepage and Project page | Fix |
| Mobile section row with six stations | **New.** At 360 the current label drops to a second 44px row and leaves a gap | Tighten |
| "ДВОМОВНИЙ" broken mid-word at 320 (6.6) | Still there at 320, not at 360. Otherwise only stress words break | Fix if a smaller 320 title size allows, else list |
| Sideways scrolling | None on any page or width | Keep |
| Work row arrow missing from DESIGN.md (14.1) | Still missing | Document |
| V2's highlighted phrase in the title band | Not built; needs a content field | List as drift |

## Interactive states

Inventory of every stylesheet on 2026-12-24. Focus is covered everywhere by the global ring in `base.css`; the other states are uneven:

| Family | Today | Target |
|---|---|---|
| Primary button: public `ActionLink`, CMS `button-primary` | No hover or press | Fill shifts in tone; text stays at 4.5:1 or more |
| Secondary button: public `ActionLink`, Contact, CMS `button-secondary` | No hover or press | Quiet fill and a stronger edge |
| Destructive button (CMS) | Inherits the gap | As secondary, in `error`; never filled |
| Header cells, Menu rows, breadcrumb links | No hover or press | Quiet fill or stronger underline, as the CMS navigation; the current bar stays |
| Icon buttons: Language and Theme switch, Menu, Close | No hover or press | As secondary; an inverted (pressed) one keeps its own hover |
| `data` links: text, footer, contacts, records | No hover or press | Underline goes from half to full strength |
| Linked titles, ADR ports, rail stations | Hover, focus and press exist | Keep; check both themes |
| Plates holding links (featured platform, Work row) | Only their links react | Keep: the plate is not a control |
| CMS fields, checkbox, radio, select, date picker, switches | Mostly hover and focus; press uneven | Fill the gaps with the existing `$state-fill` and `$state-edge` |
| CMS toolbar, cards, drag handles, menus, dialogs, lists | Approved in 17.1; press missing on some | Fill the gaps only |

Exact values are chosen in the build from existing roles and shown to the Owner. In Light, neighbouring surfaces are 1.04:1 apart, so a cue made of fill alone needs at least 1.15:1 against its surface, or an edge as well.

## Code Map

- `packages/public-ui/src/components/site-header/`: server component; the compact state is a small client leaf. Row 2 (nav and tools) becomes the Menu sheet, so links are not duplicated. Contact is the one exception: rendered in both DOM places, one always `display: none`, each with its own panel id. `site/compose.ts` `siteHeaderProps` and `site/dictionaries.ts` supply surname and Menu strings (EN, UK).
- `components/contact-disclosure/`: reuse its close rules for the Menu.
- The one-row header needs its own measured switch point (about 832px); the hero stays at `bp-medium`.
- `styles/base.css` `scroll-padding-block`, `section-rail` sticky offset, `apps/site/app/focus-in-view.tsx`: use the bar's rendered height, never a token. The CMS sets its own (`apps/cms/app/globals.css`).
- `packages/public-ui/tokens/tokens.json`, `tooling/tokens.mjs`: effect roles (today listed as divergences) and px to rem on output. DESIGN.md keeps px. The generator refuses a role with a value in one theme only, so the other theme gets `transparent`.
- `styles/_geometry.scss` `chamfer-frame` / `chamfer-band`: add the slab there. Users: readout bay, featured platform, title band. Avoid a filter on text. `styles/_ground.scss` is shared with the CMS: wash and sheen go in the public `page-main` only.
- `components/rich-text/`, `work-index/`, `section-rail/`: the spacing and marker fixes.
- `tooling/motion-lint.mjs` `ALLOWLIST` and `e2e/site/motion.spec.ts`: allow only the named M1 transitions and the hover easing.
- States: `apps/cms/styles/_cms.scss` (`button-base`, `button-primary`, `button-secondary`, `button-unavailable`, `hover`, `$state-fill`, `$state-edge`, `option-row`) covers most CMS controls. Public: `action-link`, `site-header`, `contact-disclosure`, `theme-switch`, `level-nav`, `site-footer`, and `data-link` and `title-underline` in `styles/_type.scss`. One small mixin per app for the hover easing, so the motion lint needs one entry each.
- Preview renders the same `SiteHeader`: `apps/cms/components/preview/`, `profile-preview/`, `e2e/cms/preview-parity.spec.ts`.

## Tasks & Acceptance

**Execution:**
- [x] Branch `story/17-2-visual-refinement` from `main` (c912124). First commit 81ff074: the four 12.1 closure documents.
- [x] Rem type tokens; recheck the public pages and CMS at 200% text.
- [x] Header: equal cells, name fit, switch point, keyboard order; then the compact bar and Menu; then M1.
- [x] Effects, one at a time in reverse cut order; extend `tooling/token-contrast.test.mjs` to the wash peak and sheen stops.
- [x] Interactive states: the shared mixins first, then each family in the table, public site and CMS. Check every control on every page against the table, not only the ones listed.
- [x] The content fixes in the table of reported issues. Add a paragraph followed by a list to the fixture export.
- [x] Page-by-page review against V2 (method below). Fix only what breaks a DESIGN.md rule or harms reading; list the rest for the Owner.
- [x] DESIGN.md and EXPERIENCE.md: one interactive-state table, the 120ms hover easing in the motion tiers, M2 recorded as left out (D2), all other drift resolved or listed. Ticket description: the D4 scope.

**Acceptance Criteria:**
- Given any public page at 320, 360, 768, 1280 and 1600 in either theme and locale, then nothing scrolls sideways, and the header name is on one line for the Owner's name.
- Given 360×640, then the name and professional title are in the first viewport.
- Given a 200% root font size, then every text element grows at least 1.9 times unless its fluid size is capped by the viewport, with no loss at 320 or 1280, CMS included.
- Given keyboard use at 360 and 1280, then focus follows the visual order and is never hidden by the bar.
- Given an anchor, a rail station or a page opened at `#section`, then its heading lands fully below the compact bar, the rail marks that section, and the same holds in Preview.
- Given any enabled control in either app and theme, when hovered with a mouse or pressed by mouse, touch or keyboard, then its state is visibly different from rest, and nothing moves.
- Given a disabled control, then it shows no hover or press; given a selected or current one, then it still reads as selected in every state.
- Given two controls of the same family, then their states match in timing and treatment across both apps.
- Given a touch device, then no hover style stays after a tap.
- Given the header swap, then layout shift is 0 and the bar is at most 25% of the viewport height, or not sticky.
- Given anything that opens (a dialog, menu, listbox, popover, tooltip, disclosure, the Contact panel, the Menu), then it fades in over 160ms with at most 8px or 2% of movement; given it closes, then it fades over 120ms where the browser can keep it drawn, and otherwise goes at once.
- Given a closing layer that still shows, then focus is already back, the page behind already scrolls and takes presses, and neither Tab nor a press reaches the layer.
- Given a dialog whose words change as it closes, then it keeps the ones it closed with.
- Given a panel in the page's flow that collapses, then what is below it moves up at once.
- Given the compact header coming or going, then the page's own content does not move by a pixel.
- Given reduced motion, then no transition or animation runs in either app; given forced colours, no effect is drawn.
- Given either theme, then axe finds no serious or critical violation and the contrast pairs pass on the darkest and lightest effect ground.
- Given the same content, then Preview and the public page match.
- Given the final build, then the Owner's dated visual approval is recorded here.

## Visual review method

1. **Baseline:** the same shots from `c912124`, so every change is shown before and after, beside its V2 frame.
2. **Content:** a local-only export with the staging Profile and Nexus Project, a full case study with ADRs, long Ukrainian titles, and realistic images (wide screenshot, portrait phone, diagram on a white ground). Marked synthetic, never committed. The fixture's stress cases are checked too.
3. **While building:** one engine, only the affected page and one or two widths.
4. **Final set, from the shipped build:** Homepage, Work, Profile, Project, Case Study, ADR and Not-found, at 320, 360, 768, 1280 and 1600, in both themes, with locales alternated and both shown for the Homepage and header. Plus states: compact bar, Menu, Contact, focus, 200% text, 400% zoom.
5. **Each page is judged on** hierarchy, spacing rhythm, line length, alignment to the grid, image fit, theme parity and Ukrainian fit. A finding needs a screenshot or a measurement.
6. **Interactive states:** per app and theme, one sheet of every control family (rows) by rest, hover, pressed, focus-visible, disabled and selected (columns), before and after. Real pages and real input (mouse, keyboard, touch emulation), at 360 and 1280. CMS screens: sign-in, Projects list, both editors, a dialog, the image dialog and Preview.
7. **Owner review:** contact sheets, then a local build to click through.

## Implementation Notes

Built 2026-12-24 from 81ff074, in the commit-group order below. Committed after the Owner's visual approval.

- **Owner, 2026-12-24:** the 120ms hover colour transition is approved; pressed, focus, disabled and selected change at once; reduced motion makes hover instant. EXPERIENCE.md "Motion" and DESIGN.md "Interactive states" say so.
- **Type tokens.** The generator writes type sizes in rem; tokens.json and DESIGN.md keep px. Where text needs room (header, decisions, evidence board, featured platforms, section row), the layout switches on a container width in rem, so text at 200% takes the narrower layout. In the CMS at 320 with 200% text, the longest state chip, the action bar's buttons, menus and hints now wrap; at normal size only "Published with Pending Changes" in the state block at 320 breaks onto two lines, where it used to push the block to the screen's edge.
- **Header.** One bar, taken out of the flow while `<header>` keeps its height. Both layouts are measured in the page, never read from tokens, and published as `--sticky-header` for scroll padding and the rail. One-row from a header 52rem (832px) wide.
- **One rule beyond the plan's matrix:** the swap waits until an open Contact panel has scrolled away too. Otherwise Tab through a tall panel (200% text on a phone) scrolled the header out and closed the panel under the reader.
- **Menu:** focus moves into it on open (EXPERIENCE.md); V2's note keeps it on the button. The button's name stays "Menu". The two setting rows say what their control does now ("Switch to Ukrainian", "Switch to light theme"; UK "Перейти на англійську", "Перейти на світлу тему"), with no key above them (Owner, 2026-12-24); in the Menu the control's name ends with the same words, after its fixed name.
- **Effects.** The slab is one shape with its plate's edge, no filter. Every effect colour is a role at alpha 0 in the other theme.
- **Hover ease.** One registered number (`--hover`) is what eases; colours are mixed by it. No colour has a transition, which is why everything else, a theme switch included, is immediate.
- **Page title at 320:** a `17.5vw` limit takes it to its own 56px floor, so ДВОМОВНИЙ is whole. Words over about 5.1em (ДОСТУПНІСТЬ) can still break at 320.
- **Correction to "Reassessment":** the fixture did hold a paragraph followed by a list; no test measured the gap. It now also has a subheading followed by a list, and a test for both.

**Commit groups** (each builds on the one before): type tokens; header; effects; interactive states; content fixes; review fixes; the Owner's visual review; motion; documents.

**Left for the Owner** (not fixed, in scope of no decision yet):

- The highlighted phrase in the title band needs a content field (DESIGN.md "Known drift from V2").

**Adjusted at the Owner's request after the first review (2026-12-24):** the Menu labels above; CLAUDE.md's hover rule, now the shared state families; and the CMS image's resize handle, which named a token that does not exist (`--space-10`): its bar is 40px again, from `--space-8` + `--space-2`.

**Second round from the Owner's visual review (2026-12-24):**

1. Links in Light: hovered, the text darkens and the line is 2px; pressed, 3px. Dark is unchanged.
2. Drawn arrows go ahead with their link and leave two scale ticks (Work titles, action links). The one hover movement; the hover ease was colour only until then.
3. "What the states mean": the words are underlined, not the plus.
4. Every scrollbar is styled, by CSS alone. With a mouse or trackpad on macOS the page's bar now always shows and takes 12px, where the system's overlay bar took none.
5. Primary buttons: a deeper tone and an `ink` edge, 2px hovered, 3px pressed.
6. The Light focus ring is 3px and `#006d9c` (was 2px, `#0b5d66`): `light-focus` has its own value, `borderWidth.focus` one for each theme.

**Motion pass (Owner, 2026-12-24).** Audit of every overlay and disclosure in both apps:

| Component | Motion | Why |
|---|---|---|
| Confirm, Leave, Sign out, Blocked, Image dialogs; Publish Review sheet | in and away | They cover the page |
| Reorder, chip and [Add project] menus; Select; date pickers; Jump to section; link popover | in and away | They come out of their trigger |
| Toolbar tooltips | fade | — |
| Contact panel, header Menu | in and away | As above |
| Entry cards, "What the states mean", View options | in | Collapsing stays immediate: the page below must not wait |
| Compact header | in; the full row fades back | One bar, so there is nothing to animate away |
| CMS nav column, loading indicator | unchanged | Approved earlier |
| EN / УКР panes, error summary, banners, alerts, drop line, dragged item, checkboxes | none | Immediate feedback, or text being compared |

- CSS only (`@starting-style`, discrete `display` and `overlay`), no library. Ariakit already waits for a popup's own transition before it unmounts it, and makes it `inert` from the moment it closes.
- `Held` keeps a closing dialog's words; `usePopupSide` says which side of its trigger a popup opened on; `ActionMenu` replaces three identical menus.
- Browsers differ only on the way out: dialogs fade away in Chromium alone, the Contact panel and the Menu in Chromium and Safari; the rest go at once.

### Verification (2026-12-24, final tree, Node 26.13.0)

| Check | Result |
|---|---|
| `format:check`, `lint`, `lint:motion`, `typecheck`, `tokens:check`, `check:workflows` | pass |
| `tokens:drift` | clean |
| `pnpm test` | 3365 passed |
| `pnpm test:build` | 13 passed |
| `pnpm test:integration` (PostgreSQL 18.6) | 790 passed; `apps/api` is unchanged |
| `pnpm build`, `pnpm check:bundle` | pass |
| `pnpm audit:deps` | pass, 6 review findings in development dependencies |
| `pnpm test:e2e` (Chromium, axe included) | 609 passed |
| `pnpm test:e2e:cross-engine` | Firefox 124 passed, WebKit 124 passed |
| Initial external JS, gzip-6 | 140,856 B on every page type (budget 160,835 B; 139,275 B before) |

Cross-engine, build, bundle and integration ran before the last change (three CMS layout switches from px to rem), which none of the public pages use; the fast gate, the build and the whole Chromium suite ran after it.

Visual set from the final code: the seven page types at 320, 360, 768, 1280 and 1600 in both themes, before and after, with synthetic content; the header's states, Menu, Contact, focus, 200% text and 400% zoom; one sheet of control states per app and theme. No page scrolls sideways. The staging content the method names was not used: its address is not recorded in the repository, so invented text of the same shape stood in.

After the adjustments of 2026-12-24 only what they reach ran again: the fast gate (3365 unit tests), both builds, the header, Menu, theme, states, motion, text-size and language specs on Chromium (167), Firefox (63) and WebKit (63), and the CMS image, Preview, parity, theme and states specs. Initial JS is 140,893 B.

After the second round, on the final tree: the fast gate (3365 unit tests), both builds, `pnpm test:e2e` (611 passed), Firefox and WebKit (126 passed each), and no sideways scroll on 18 pages at seven widths with visible scrollbars.

After the motion pass, on the final tree: the fast gate (3365 unit tests), `test:build` (13), both builds, `check:bundle`, `pnpm test:e2e` (617 passed), Firefox and WebKit (127 passed each). Initial JS is 141,011 B. `apps/api` is unchanged, so integration did not run again. Each overlay was also sampled frame by frame in the three engines with normal and reduced motion (reduced: no in-between frame), and looked at mid-transition in Chromium: dialogs in both themes; the sheet, Select and Menu in Light; the Reorder menu and Contact in Dark.

A real iPhone was checked after the merge (see "Closure").

### Owner Learning Summary (AI-generated)

- **A sticky header is mostly bookkeeping.** The bar is easy; the work is in what it covers. Anchors, focus, the section rail and Preview all need its real height, before the reader scrolls. It is measured in the page, because text size, zoom and a long name all change it.
- **`rem` text needs `rem` layout switches.** A switch in px ignores the reader's text size. A container query in rem asks how much text fits, not how wide the screen is, so text at 200% takes the narrower layout instead of being squeezed.
- **Animate a number, not the colour.** With one registered property (`--hover`) easing and every colour mixed by it, hover eases while press, focus and a theme switch stay immediate. A `transition` on the colour would slow all of them down.
- **Closing has two halves.** The state ends at once (focus back, page scrolling, layer `inert`); only the paint lags. Most motion bugs come from mixing them up: a key that reaches a closing dialog, or a dialog whose words change while it fades.
- **Browsers differ in what they keep drawn.** A closed `<dialog>` can fade away only where the browser supports `overlay`. Where it does not, closing at once is the right fallback, not a script.
- **Measured beats remembered.** Several "known" facts were wrong by the time of this story: the name no longer fitted one line at 720, and lists had lost their spacing without any test noticing. Measuring every page first set the real scope.

**Owner's visual approval:** given 2026-12-24, after a manual review of the final result: the visual refinements, the interactive states, the motion and the native scrollbar styling.

## Plan Change Log

## Review Triage Log

Quick review, 2026-12-24 (iteration 0), one reviewer, inspection only:

| Location | Claim | Verdict | Route | Evidence |
|---|---|---|---|---|
| `_states.scss` `secondary-part`, `SectionRail` | The section row's stations show no press | medium | patch | Real: the built selector needed a link inside a link. Rewritten from the control's own rule; browser test on a phone added. |
| `SectionRail` current station in the row | It answers neither hover nor press | medium | patch | Real: excluded from the square's states while its title is hidden. It now shifts as a signal plate; same test. |
| CMS summary, session and "unresolved" links | No hover or press state | medium | patch | Real: three links had no family. `.summaryList a` and `.banner a` take `data-line`. |
| `_cms.scss` `radio-rows` | A chosen radio shows no hover | low | patch | Real: the checked edge overrode the eased one. Edge and square now ease as an inverted fill. |
| `_cms.scss` `$nav-current-hover-fill` | In Light a press on the current item is lighter than its hover | medium | patch | Real: 75% after 85%. The current item has its own press fill; a unit test orders the three. |
| `_cms.scss` `control-trigger` | The hover ease animates the edge's width | medium | patch | Real, and outside the approval (colour only). The width now changes at once. |
| `TickScale` in the readout bay | The engraved line paints over the divider in Light | low | patch | Real: the shadow falls on the border. No engraving on the bay's raised plate. |
| Homepage `TickScale` | Its engraved line never shows | low | patch | Real: `main` paints over it. The scale is positioned. |
| CLAUDE.md hover rule | It names `cms.hover`, which the families replaced | medium | patch, at the Owner's request (2026-12-24) | Real. The fix edits an agent-context file, so it waited for the Owner. `cms.hover` stays, for a hover that is not a colour (the select's edge width uses it). |
| EXPERIENCE.md, under the responsive table | Still says the switch points are not fixed | low | patch | Real: contradicts the row added above it. Corrected. |
| `e2e/site/states.spec.ts` | The name claims hover-out and a theme switch | low | patch | Real: neither was checked. Both are now. |
| This plan | Tasks unchecked, no notes or results | low | reject | True when read; the fix is this plan, which the build fills in at its end. |

## Design Notes

- **Why Contact is rendered twice.** On a phone it sits before Work; on a desktop, after Profile. Reordering with CSS leaves the keyboard order wrong. Hiding one copy with `display: none` is right in every engine and needs no script.
- **Hover easing** changes a written rule: EXPERIENCE.md has hover as immediate (M0). 120ms on colour only is short enough to feel direct and softens the change between tones. If it feels slow or smears on chamfered edges, go back to immediate.
- **Commits, in order:** closure (done); type tokens; header; effects; interactive states, public then CMS; content fixes; docs.
- **Risks:** the sticky bar touches focus, anchors, the rail and Preview, so it carries most of the test work. Slabs and sheen can cost paint time or soften text in Safari; if so, cut in DESIGN.md's order. Rem tokens reach the CMS, whose 320px bars have little room at 200%. The state pass touches shared CMS mixins, so every CMS screen is in the visual check.

## Verification

**Commands:**
- The full gate in CLAUDE.md "Local verification" -- all pass; `pnpm tokens:drift` -- clean.
- `pnpm test:e2e:cross-engine` -- Firefox and WebKit pass (layout, focus and sticky behaviour change).
- Initial JS measured as in AD-17 -- at most 160,835 B.

New browser tests only for the compact bar, Menu, focus under the bar, anchors and the rail under the bar, header fit, 200% text, motion, and states: one representative control per family in both themes, not every control. New fill and text pairs go in the contrast pair test. Token output and surname logic get unit tests.

**Manual checks:**
- The final screenshot set; the Owner's visual approval; after merge, a real iPhone on staging (sticky bar, Menu, press feedback, Safari rendering).

**Rebuilding the planning evidence:** build `apps/site` on Node 26.13.0, serve it with `e2e/support/static-host.mjs`, and shoot it with Playwright. Real content: the staging Homepage and `/en/work/nexus-developer-analytics-platform/`. After a build from an export outside the repository, delete `apps/site/.next` before the gate.

## Closure (2026-12-24)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, and the Owner's visual, merge and staging approvals, all on 2026-12-24. Merged as **4be2c37** (PR #78, merge commit pinned to head 16f8735; nine commits, 76d9318 to 16f8735, after the 12.1 closure 81ff074). Times are UTC.

- **PR checks:** CI run 51637085626 passed on the final head, integration tests on PostgreSQL 18 included. CI runs no browser or accessibility tests; the local results are under "Verification".
- **`main` run 51638433461** (17:53 to 18:03): every job passed on the first attempt. No migration to apply; API revision `portfolio-api-staging-00034-k4d`; the site deployed at content version 23, and the superseded deployment deleted after the 180 s wait; Staging smoke passed. No cloud configuration changed.
- **Staging, automated:** both Homepages, Profile, a case study and the CMS sign-in in Chromium: 200, no page or console error, the compact bar at the top once scrolled (53px narrow, 57px in one row, edge included), no sideways scroll.
- **Staging, the Owner:** the manual verification passed, a real iPhone included. Recorded in `docs/staging-checklist.md`, row "Compact header and states on a phone".

**Known limitations, accepted by the Owner:**
- Closing differs by browser: dialogs fade away in Chromium only, the Contact panel and the Menu in Chromium and Safari; elsewhere they close at once.
- With a mouse or trackpad on macOS the page's scrollbar always shows and takes 12px.

**Left open, in no story:** V2's highlighted phrase in the title band needs a content field (DESIGN.md "Known drift from V2"). The Menu's setting texts are draft copy until the Owner's Launch approval (EXPERIENCE.md).
