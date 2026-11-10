---
title: 'Self-hosted fonts per the font verdict'
type: 'feature'
ticket: '10'
created: '2026-11-10'
status: 'done'
baseline_revision: '0299e733acd4bc1099ad2a8bb72463ade7b15dc4'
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
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/font-verdict.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Public pages render in system fallback fonts, so the Homepage hero, header and labels miss the Engineered Megastructure V2 typography (the surname breaks mid-word at 320–640, the name stacks at 1280), and 6.4's typography-dependent refinements are deferred until the real fonts ship (R12, 6.10 criterion 4).

**Approach:** Ship the four accepted WOFF2 files with their OFL licences and provenance, load them through three `next/font/local` calls in `apps/site`, and feed their CSS variables into the generated `fontStacks` tokens so every public-ui component uses them unchanged. Then review the Homepage in the production fonts against V2 and make only small typography corrections.

## Owner Decisions (2026-11-10, plan approval)

1. **Plan approved as presented**, including the font integration, the `firstFamily` generator change, the FSEC-only preload, the responsive typography corrections and the verification approach. The full plan is kept: the Homepage typography refinement and visual review stay in this story despite the length guideline.
2. **Ukrainian glyph test uses an isolated fixture.** No test-only content is added to the production Homepage or any shipped file. The spec builds its Ukrainian specimen in an isolated Playwright DOM fixture at test time: it loads a built page to get the shipped `tokens.css` and next/font CSS, then replaces the page body with the specimen in the browser. It checks the real font rendering, and the shipped HTML stays unchanged.
3. **Hero size may shrink.** Reducing the display font size and adjusting the responsive hero typography tokens as needed to keep `CHERNENKO` intact is approved. Visual balance and readability take priority over the prototype's exact size (DESIGN.md's 99% fit is a starting point, not a constraint). Still never `nowrap`, transform-based scaling or fallback-metric hacks.
4. **Screenshots before Git.** The final browser screenshots are presented for Owner visual review before any Git stage. Implementation follows CLAUDE.md "Local verification".

## Boundaries & Constraints

**Always:**
- Exactly the verdict's faces, files and subset: FSEC 800, Fira Sans 400 and 600, Martian Mono wdth 87.5 / wght 500–600; Latin, Latin Ext-A, Cyrillic, ₴. Files regenerated once with the verdict's fontTools commands from source TTFs whose SHA-256 match the verdict; provenance (repo, full commit, path, version, source and output SHA-256, bytes) and each family's `OFL.txt` committed beside the files.
- Preload FSEC 800 only; Fira Sans and Martian Mono `preload: false`, `display: swap`, next/font's default `adjustFontFallback`. Preloading the Fira Sans call is the one approved fallback, only on recorded browser evidence of a disruptive above-the-fold swap.
- Token names (`--font-*`, `--type-*`) unchanged; `tokens.json` stays the source and generated outputs are regenerated with `pnpm tokens`, never hand-edited. A page without the next/font variables still resolves the existing fallback stack.
- Typography corrections are limited to hero/header/Contact-plate type size, line height, spacing and the hero/header switch point, made in DESIGN.md and `tokens.json` together where a token changes. Every correction is listed with its reason in Implementation Notes.
- Owner visual approval of the shipped production build, real fonts loaded, is recorded before the PR.

**Never:**
- New families, weights, styles or italics; Google Fonts or any third-party host; CSS `@import` or `<link>` to fonts outside next/font.
- Custom fallback metrics, `size-adjust` faces, fit factors or other temporary font hacks; a font-generation script or build step in the repo.
- Homepage functionality, content or components beyond the fit (no Work link, Language Switch, Launch visuals); Light theme; CSP/head scripts (SP-F3).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Font requests | built Homepage, network logged, 3 engines | every `font` request is same-origin under `/_next/static/media/`; no other host contacted | failure names the URL |
| Preload set | document head | exactly one `link[rel=preload][as=font]`; its bytes' SHA-256 equals the committed FSEC 800 file | failure lists the hrefs |
| Ukrainian glyphs | Ukrainian specimen (ҐґЄєІіЇї, ʼ, «», №, ₴) in each of the 5 face/weight roles, in an isolated test-time DOM fixture on the built CSS (Decision 2) | every glyph drawn by the self-hosted face, none by a fallback | failure names the role and the fallback font |
| Hero fit | 320, 360, 390, bp-medium−1 / bp-medium, 1024, 1280, 1440 | two whole-word lines below the switch point, one line from it; no word split at default text spacing | — |
| Variables absent | `tokens.css` used without the next/font classes | `--font-*` resolve to the existing fallback stacks | — |
| Enhancements blocked | fonts aborted (existing R1 test) | header still legible as text | — |

</frozen-after-approval>

## Code Map

- `apps/site/app/layout.tsx` -- add the three variable classes on `<html>` with `clsx` (tokens are declared on `:root`, so the variables must live on `html`, not `body`).
- `apps/site/package.json` -- add `clsx` 2.1.1 (already in the lockfile via public-ui).
- `packages/public-ui/tokens/tokens.json` `fontStacks` (l.36–40) -- prefix each stack as `var(--font-face-<role>, '<Family>'), <today's fallbacks>`; `tokens.css`/`tokens.ts` regenerated. Hero fluid tokens `display-hero.fluid.{oneLineEn,stackedEn,…}` (l.72–75) are the knobs if the fit needs a correction.
- `tooling/tokens.mjs` `firstFamily()` (l.124) -- maps typography `fontFamily` to a stack by its first family; must read the family inside a leading `var(--x, '<Family>')`, else generation fails with "no fontStacks entry starts with …". `tooling/tokens.test.mjs` -- add a case.
- `packages/public-ui/src/styles/_type.scss:10` -- already sets `font-stretch: 87.5%` for mono; the Martian Mono face must declare `font-stretch: 87.5%` to keep matching. No component changes expected.
- `packages/public-ui/src/components/{home-page,site-header,site-footer}/*.module.scss` -- the only places a fit correction may land (hero `.name`, identity, Contact plate).
- `_bmad-output/.../ux-portfolio-cms/DESIGN.md` l.891 ("Three families, eight files") and l.942 ([ASSUMPTION] switch points; confirm or correct the hero and header switch, rail TOC stays an assumption). Prose only, so the `reconciledWith` frontmatter hashes do not change unless a frontmatter token changes (then `pnpm tokens:reconcile`).
- `e2e/site/header.spec.ts` -- R1 font-abort test stays; `e2e/site/pages.ts` holds `PAGES`. New spec beside them.
- `playwright.config.ts` -- Python server already maps `.woff2` to `font/woff2`; no change.
- Reusable: 6.4 screenshot scripts `shipped-shots.mjs`, `ref-frames.mjs` in `/private/tmp/claude-501/-Users-maxim-Desktop-personal-portfolio/42db66c7-48bd-47d6-8d1e-24fdab5dc3d1/scratchpad/` (copy into this session's scratchpad; never committed).

## Tasks & Acceptance

**Execution:**
- [x] `apps/site/app/fonts/` -- download the four source TTFs at the verdict commits (resolve full SHAs), check SHA-256, run the verdict's instancer and `pyftsubset` commands once via `uvx --from 'fonttools[woff]==4.60.1'` in the scratchpad; commit the four WOFF2 files, `OFL-fira.txt`, `OFL-martian-mono.txt` and `README.md` (provenance table, commands, output hashes) -- licence and provenance obligation
- [x] `apps/site/app/brand-fonts.ts` -- three `localFont` calls: FSEC (`weight: "800"`, `preload: true`, `variable: "--font-face-display"`), Fira Sans (400 and 600 files, `preload: false`, `--font-face-text`), Martian Mono (`weight: "500 600"`, `declarations: [{ prop: "font-stretch", value: "87.5%" }]`, `preload: false`, `--font-face-mono`) -- verdict delivery shape
- [x] `apps/site/app/layout.tsx`, `apps/site/package.json` -- variable classes on `<html>`
- [x] `tooling/tokens.mjs`, `tooling/tokens.test.mjs` -- `firstFamily` reads a leading `var()` fallback
- [x] `packages/public-ui/tokens/tokens.json` + `pnpm tokens` -- prefixed stacks; regenerated `tokens.css`, `tokens.ts`
- [x] `e2e/site/fonts.spec.ts` -- matrix rows 1–4 (Ukrainian row in the isolated fixture of Decision 2, via Chromium CDP `CSS.getPlatformFontsForNode`, `isCustomFont` and family name per role; Firefox/WebKit assert the five faces are `loaded` in `document.fonts` after rendering the specimen)
- [x] Visual iteration -- Chromium at 320/360/390 (+1280 when desktop changes), one browser launch per round; small corrections in the Code Map's styles/tokens only
- [x] `DESIGN.md` -- "four files"; switch-point line updated with the measured result; any token correction mirrored in its frontmatter
- [x] `README.md`, `docs/contribution-log.md` -- fonts location and licences; LR-2 entry for this story's decisions

**Acceptance Criteria:**
- Given the built public pages, when Chromium, Firefox and WebKit load them with network logging, then only self-hosted font files are fetched and no third-party font host is contacted (R12, NFR-PRIV-1).
- Given Ukrainian text in each brand face and weight, when it renders, then its Cyrillic glyphs come from the self-hosted faces with no fallback substitution (R12).
- Given the document head, when it is inspected, then only FSEC 800 is preloaded (R12).
- Given the Homepage built with the self-hosted fonts, when screenshots at 1440, 1280, 1024, 768, 390, 360, 320 and 1280 at 200% zoom are compared with V2 frames 02, 05a, 05d and 06a, then the hero name, header identity and title band follow DESIGN.md's fit, `CHERNENKO` is never split at 320/360/390, the `bp-medium` switch point is confirmed or corrected, and the Owner records visual approval (documented manual check; gates the PR).
- Given the repository, when the font folder is inspected, then each file's licence and provenance sit beside it (story DoD).

## Implementation Notes

Status: *done* (DoD item 9). The acceptance criteria are verified locally and in CI on the PRs and on `main`, the `bmad-build` review is complete with its patches applied, the Owner's visual approval is recorded, no material blocker remains, and the Owner authorized completion on 2026-11-10. Branch protection and deployment safety are not verified (no evidence collected; merge blocking stays advisory). See Completion below.

**Fonts (`apps/site/app/fonts/`).** Source TTFs downloaded from `raw.githubusercontent.com/google/fonts/<full commit>/…` at the verdict commits (resolved: `a8eaa3ebfc21d9c4b7d830a84ce7ba2f16eec1e1`, `ed7143b8f0c9587f9dcfbcdf5b34ec1a7bc07fca`, `1386d6284a09c9c25d8c1db08717d6e42a44867d`); all four SHA-256 match the verdict. Generated once with the verdict's instancer and `pyftsubset` commands (`uvx --from 'fonttools[woff]==4.60.1'`, brotli 1.2.1). Every file covers the verdict's Ukrainian, punctuation, Latin Ext-A and ₴ set (checked on the cmap) and has `fsType` 0. Total 173,048 B, 224 B less than the verdict's run with the same commands; the cause was not established (the verdict did not record its brotli version). `README.md` holds provenance, output hashes and commands; `OFL-fira.txt` (Fira Sans and Fira Sans Extra Condensed ship byte-identical `OFL.txt`) and `OFL-martian-mono.txt` are the upstream licence files at the source commits. Cosmetic: the Martian Mono instance's internal name-table family reads "Martian Mono SemiExpanded", because the verdict's instancer command does not update the name table; next/font assigns its own family name, so nothing reads it.

**Delivery.** `apps/site/app/brand-fonts.ts` has the three `localFont` calls of the verdict; the build emits exactly the four committed files (byte-identical) under `/_next/static/media/` and one font preload (FSEC 800). Turbopack names the families after the variables (`displayFont`, `textFont`, `monoFont`) with next/font's default metric-adjusted `… Fallback` faces (`local(Arial)` + `size-adjust`). `layout.tsx` puts the three variable classes on `<html>` with `clsx` (new `apps/site` dependency `clsx` 2.1.1, already in the lockfile). The Fira Sans preload fallback was not needed: no disruptive above-the-fold swap was observed (not measured; SP-F2 measures loading cost).

**Tokens.** `fontStacks` now start with `var(--font-face-<role>, '<Family>')`; `firstFamily()` in `tooling/tokens.mjs` reads the family from that fallback (2 new unit tests: the mapping, and refusal of a `var()` without the family fallback). Token names are unchanged; `tokens.css`/`tokens.ts` regenerated.

**Typography corrections (Decision 3), with reasons.** Measured in the shipped build with the real fonts loaded, Chromium, Firefox and WebKit agree within 0.1px. Before the correction (99% fit): English hero slack 3.2px at 320, 3.6px at 360, 6.6px at 720, and only 0.9px at ≥1292px, where the 148px cap reaches 99.9% of the 1184px measure. A classic 15–17px desktop scrollbar is not subtracted from `vw`: simulating it (17px body margin, Chromium) wrapped the one-line name to two lines at 720, 800, 1024 and 1280; by calculation it would also split the stacked surname mid-word in desktop windows below 720.
- `display-hero.fluid` refitted to **96% of the measure, one-line cap 142px (8.875rem)**, floor 62px unchanged, stacked size uncapped (EN 145.3px at 719, UK ≈164px by calculation), from the measured widths at 1em (EN line 7.994, "CHERNENKO" 4.538; UK line 7.531, "ЧЕРНЕНКО" 4.017): `oneLineEn` `min(12vw - 0.72rem, 8.875rem)`, `oneLineUk` `min(12.75vw - 0.765rem, 8.875rem)`, `stackedEn` `max(3.875rem, 21.15vw - 0.423rem)`, `stackedUk` `max(3.875rem, 23.9vw - 0.478rem)`. Changed in `tokens.json` and DESIGN.md frontmatter together, `pnpm tokens:reconcile` run; `tokens:drift` reports no drift. The UK tokens follow the same rule by calculation; no Ukrainian hero is rendered before 6.6.
- Result (EN, all three engines): 320 → 62px, 6.6px slack; 360 → 69.4px, 13.2px; 390 → 75.7px, 14.4px; 719 → 145.3px, 27.6px (two lines); 720 → 74.9px, 25.5px (one line); 1024 → 111.4px; 1280 and 1440 → 142px, 48.8px. With the simulated 17px scrollbar the one-line name stays on one line at 720–1280.
- Switch points: hero and header both confirmed at `bp-medium` (720) for English; the header identity is one line at every measured width (17.5px at 320, 20px to 719, 25px from 720). The hero changes scale sharply at the switch (145px stacked at 719 → 75px one line at 720); each side fits, and it is flagged for the Owner's visual judgement (719/720 shots). The Ukrainian header switch is left to 6.6; the rail switch stays an assumption.
- Header identity and Contact plate: no correction needed. At 320 the LinkedIn address wraps at its hyphen ("maksym-" / "chernenko"), a natural break.
- DESIGN.md: "four self-hosted files", the `display-hero` note, the size table (62px floor, one line capped at 142px, stacked uncapped), the Hero fit rule with the measured numbers, the `bp-max` row, the switch-point line, `updated` and a 2026-11-10 change note.

**Tests (`e2e/site/fonts.spec.ts`, three engines).** Matrix rows 1–4: only same-origin `/_next/static/media/` font requests and no other host; exactly one font preload whose bytes' SHA-256 equal the committed FSEC 800 file; the Ukrainian specimen (Ґґ Єє Іі Її, д т в ж к Д Л, ʼ, «», №, ₴) in five roles in a test-time DOM fixture on the built page (Decision 2), Chromium via CDP `CSS.getPlatformFontsForNode` (every run `isCustomFont` with the expected PostScript name), Firefox and WebKit via the brand faces' `loaded` status; the hero at 320, 360, 390, 719, 720, 1024, 1280, 1440 has no split word and two lines below `bp-medium`, one from it. Negative check: adding "Ω" (outside the subset) to the specimen failed the Chromium test naming each role and "Arial (ArialMT)", and a wrong line expectation failed naming 719px; reverted. Row 5 (variables absent): `font tokens fall back to the family stacks without the next/font variables` removes the classes from `<html>` on the built page and checks the computed `--font-display/text/mono` stacks equal the pre-6.10 fallback stacks (added in step 3's matrix audit); row 6 is the existing R1 font-abort test, which passes.

**Verification (final tree, macOS, 2026-11-10):** `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm test:e2e`: all pass (130 unit tests, 56 Playwright tests; rerun after the review patches). `pnpm tokens:drift`: no drift. Manual: `apps/site/out/_next/static/media/` holds exactly four `.woff2` files with the README's hashes; the built `index.html` has one font preload.

**Screenshots for the Owner's visual review (scratchpad, not committed), from the `pnpm build` output with the fonts loaded:**
- Side-by-side sheet with V2 frames 02, 05a, 05d, 06a: `/private/tmp/claude-501/-Users-maxim-Desktop-personal-portfolio/c65b68db-8f40-4e49-9631-4ff85ed1b43f/scratchpad/shots/review-sheet.html`.
- Chromium and WebKit at 1440, 1280, 1024, 768, 720, 719, 390, 360, 320, 1280 at 200% zoom, the 360 first viewport and 1280 with reduced motion: `/private/tmp/claude-501/-Users-maxim-Desktop-personal-portfolio/c65b68db-8f40-4e49-9631-4ff85ed1b43f/scratchpad/shots/final/`. No horizontal overflow at any size.

**Owner visual approval (2026-11-10, final):** approved. Recorded from the Owner's decision on the final screenshot set above:
- The current Homepage typography and visual implementation are approved: the production fonts, the responsive hero typography, the header, the Contact panel and the desktop layout.
- The 720px (`bp-medium`) switch point stays. It is an established layout boundary, and the change from the two-line to the one-line hero composition (145px at 719 → 75px at 720) is intentional and acceptable.
- The Story 6.4 typography refinements deferred to this story are accepted as complete within 6.10.
- No further visual adjustments are needed.

Acceptance criterion 4 is met.

**Completion (2026-11-10):**
- **PR #11** (`story/6-10-self-hosted-fonts`, commits `62cbeae`, `c23470c`): PR run `42894610765` on head `c23470c4a1a1288d11efd9aacd833e8da1cff3da`, with Checks, Tokens, Secret scan and Browser and accessibility all successful. Merged with the Owner's approval as merge commit `333b419f3136a63e7a4e4e6b6e2990004324a963` (`feat: merge self-hosted brand fonts per the font verdict (#11)`), pinned to that head. No checks were bypassed.
- **Post-merge failure:** the `push` run on `main`, `42895426373`, failed in Browser and accessibility on one test of 56. In `site-chromium`, `Ukrainian text renders in the self-hosted faces (R12)` failed with `CSS.getPlatformFontsForNode: Could not find node with given id`. It is timing-dependent: the specimen node vanished between the CDP query and the font read, most likely because React hydrated after the test replaced the body. It did not reproduce in 40 local repeats.
- **Fix, PR #12** (`fix/6-10-ukrainian-font-test-race`, commit `681155a`, `fonts.spec.ts` only):
  - The Ukrainian test runs with JavaScript disabled. Decision 2 holds, because the specimen still sits on the built page's shipped CSS.
  - `brandFontsLoaded` polls `document.fonts` from the test, because Firefox runs no in-page polling without scripts.
  - Local evidence: 45 of 45 repeats passed on three engines, an out-of-subset glyph still fails the check, and the full gate passed.
  - PR run `42896690207` on head `681155a467fadb04837b433a55dca248bf407324`: all four jobs successful. Merged with the Owner's approval as merge commit `c646690c90187f0423a94692f20f19d760b84b76`.
- **`main`:** the `push` run on `c646690`, `42897324029`, succeeded in all four jobs: Secret scan 7 s, Tokens 24 s, Checks 65 s, Browser and accessibility 150 s.
- **Branches:** every commit of both branches is in `main`. Both branches were deleted locally and on GitHub.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (Definition of Done, Owner decision 2026-11-09). Not reviewed or approved by the Owner, and never a blocker for `done`.*

**What was implemented.** The public site now ships its brand fonts: four subset WOFF2 files with their licences and provenance in `apps/site/app/fonts/`, loaded by three `next/font/local` calls in `apps/site/app/brand-fonts.ts`. The design tokens consume them without any component change, and the Homepage hero was refitted to the real fonts. A new Playwright spec proves the privacy, preload, Ukrainian-glyph and hero-fit properties in three engines.

**How it works.** At build time next/font copies each file to `/_next/static/media/`, writes `@font-face` rules under a generated family name, and adds a `<link rel="preload">` only for the call with `preload: true`. Because the family name is generated, components cannot name it; instead each call exposes a CSS variable (`--font-face-display` …) on a class, and the layout puts the classes on `<html>`. `tokens.css` declares `--font-display: var(--font-face-display, 'Fira Sans Extra Condensed'), 'Avenir Next Condensed', …` on `:root`, which is the same element, so the variable resolves there and every `--type-*-font-family` token inherits the brand face. Without the classes the `var()` falls back to the old literal stack. The token generator maps a typography `fontFamily` to its stack by the stack's first family, so it now reads that family out of the `var()` fallback.

**Why this approach.** Self-hosting keeps visitors' requests off third-party hosts (NFR-PRIV-1). One file per face is the verdict's trade-off between bytes and simplicity. Feeding the variables into the tokens rather than into components keeps `public-ui` unaware of next/font, so the CMS or tests can use the same tokens. For the hero, 96% instead of 99% buys room for desktop scrollbars, which `vw` units ignore; container query units would be exact but were a larger change than this story's "small corrections".

**Important details.** The fonts are a one-off output, not a build step; regenerate them only with the README's commands. `display: swap` plus next/font's metric-adjusted Arial fallback limits layout shift while Fira Sans and Martian Mono load; only FSEC is preloaded, and that may change only on browser evidence. Characters outside the subset (Greek, Vietnamese, Serbian Cyrillic letters in Martian Mono) render per glyph in a fallback font. The hero still breaks a word under a larger user font size or text spacing (accepted by DESIGN.md: never `nowrap`, never overflow). The Ukrainian hero tokens are refitted by calculation and get their real test with 6.6.

**Verification.** All local gates and 56 Playwright tests pass on three engines; the new spec was shown to fail on a fallback glyph and on a wrong line count. The Quick review ran; two low findings were patched (see Review Triage Log). The Owner approved the visual result on 2026-11-10, keeping the 720px switch point. CI passed on the PRs and on `main`, after a test-only fix for a timing-dependent failure of the Chromium Ukrainian check (Completion, above). Real-device and Windows scrollbar behaviour are reasoned and simulated, not tested on those platforms.

## Plan Change Log

## Review Triage Log

Quick lens, 2026-11-10, loop 0.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | AC 4: Owner visual approval not recorded | false | Pending by design under Decision 4 (screenshots go to the Owner before any Git stage); the only fix is editing this plan | rejected |
| 2 | DESIGN.md `display-hero` note, size table and Hero fit rule say "cap 142px" / "62–142px", but `stackedEn` (`max(3.875rem, 21.15vw - 0.423rem)`) has no upper bound and gives 145.3px at 719 (`stackedUk` ≈164px) | low | Only the one-line tokens use `min(…, 8.875rem)`; the changed DESIGN.md lines state a range the tokens do not produce | patch |
| 3 | Firefox/WebKit branch of the Ukrainian test does not depend on the specimen | low | `/` already loads all four faces before `replaceChildren`, so `loaded` status proves no Cyrillic coverage; glyph coverage is a property of the shared files and is proven per glyph in Chromium (AC 2 met), and a cross-engine glyph check needs new measurement code | rejected (noted for the Owner) |
| 4 | `brandFontsLoaded` waits for every brand face, so it times out on a page that does not use all four | low | Unused `FontFace` objects stay `unloaded`; the R12 request test runs for every `PAGES` entry, so the next page added there would hit it; one-predicate fix | patch |
| 5 | next/font's `… Fallback` face (`local(Arial)` + `size-adjust`) makes the system fallbacks unreachable on the site; mono shows Arial while Martian Mono swaps in or is blocked | low | Real, but the frozen intent requires next/font's default `adjustFontFallback`, so changing it is excluded by the intent | rejected (noted for the Owner) |

## Design Notes

**Why `var(--font-face-display, 'Fira Sans Extra Condensed'), 'Avenir Next Condensed', …`.** next/font hashes the family name, so the literal names in `tokens.css` would never match. The variable carries next/font's `'__hashed', '__hashed Fallback'` pair; the `var()` fallback keeps any consumer without the classes (CMS, tests) on today's stack instead of an invalid `font-family`.

**Ukrainian check without Ukrainian pages.** `/uk/` arrives with 6.6. Per Decision 2, the spec opens a built page, then at test time replaces `document.body` with one specimen element per role (`display` 800, `text` 400/600, `mono` 500/600). Each element is styled only through `var(--type-…)` tokens and waits for `document.fonts.ready`. Nothing is added to source or `out/`. 6.6 can point the same assertion at real `/uk/` pages.

**Fit.** DESIGN.md fits `stackedEn` to FSEC with ≈3px slack at 320/360, and one line at 720 is similarly tight. Per Decision 3, prefer a smaller stacked or one-line hero size, or a moved switch point, so the surname has comfortable slack in every engine. Change `display-hero.fluid` in `tokens.json` and DESIGN.md frontmatter together, then `pnpm tokens:reconcile`. Update DESIGN.md's hero-fit prose to the new numbers.

**Visual review.** Iteration: one engine, the affected viewports, one launch. Final, once: the full set above on Chromium and WebKit from `pnpm build` output with fonts loaded (`document.fonts.ready`), a side-by-side sheet with V2 frames, plus 200% zoom and reduced motion spot-check, listed in Implementation Notes for the Owner.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm test:e2e` -- expected: all pass, once on the stable tree

**Manual checks:**
- `apps/site/out/_next/static/media/` holds exactly four `.woff2` files with the README's hashes; the built `index.html` has one font preload.
- Owner visual review of the final screenshot set, recorded with date and observations.
