---
spike: 6.11
title: "Font verdict: which font files are self-hosted, and how are they delivered?"
status: accepted
accepted: 2026-11-10
run: 2026-11-10
---

# Font verdict (6.11)

**Status: accepted by the Owner on 2026-11-10** (see [Owner verdict](#owner-verdict)). The font verdict gate has passed; the fonts land in 6.10, and until then pages keep the system font stack.

## Proposed verdict

Keep the AD-17 families unchanged. Self-host **four WOFF2 files, one per face**, each covering Latin, Latin Extended-A, Cyrillic and ₴. Deliver them through **one `next/font/local` call per family**. **Preload only Fira Sans Extra Condensed 800.**

| Face | Role (DESIGN.md) | File | Bytes |
|---|---|---|---|
| Fira Sans Extra Condensed 800 | display, headings, nav, buttons | `fira-sans-extra-condensed-800.woff2` | 51,600 |
| Fira Sans 400 | reading, UI, CMS | `fira-sans-400.woff2` | 47,848 |
| Fira Sans 600 | `heading-item`, data links, emphasis | `fira-sans-600.woff2` | 50,744 |
| Martian Mono, wdth 87.5, wght 500–600 (variable) | labels, ids, Language Switch | `martian-mono-500-600.woff2` | 23,080 |
| **Total** | | | **173,272** |

No new family, weight or style is added. Italics are not needed because no token or V2 frame uses them.

## Sources and licences

The source files are the Google Fonts repository builds, the same family source the approved V2 and key-validation prototypes loaded. Byte-identity with what the Google Fonts API served to the prototypes was not checked.

| Face | Source (`google/fonts`, last commit touching the file) | Version | SHA-256 of source TTF |
|---|---|---|---|
| FSEC 800 | `ofl/firasansextracondensed/FiraSansExtraCondensed-ExtraBold.ttf` @ `a8eaa3ebfc21` | 4.203 | `056cad28b3697bf0a093eb49e55d02e873b1de1eb4ed64467c8c80b10c6750e9` |
| FS 400 | `ofl/firasans/FiraSans-Regular.ttf` @ `ed7143b8f0c9` | 4.203 | `c29556a2719bf613ef3d5e070e40d903a8965d9c081beca1375dc1e6e0f93c23` |
| FS 600 | `ofl/firasans/FiraSans-SemiBold.ttf` @ `ed7143b8f0c9` | 4.203 | `db0321f83eb3e9f527b8af384a1b3fefdc1039cf2b06fd39b3f61492bda9561c` |
| Martian Mono | `ofl/martianmono/MartianMono[wdth,wght].ttf` @ `1386d6284a09` (axes wght 100–800, wdth 75–112.5) | 1.000 | `c3467843ec1c2574b05fbcfd7147c7bfbcf63ddca8fc2bcb9d117f1bfb1b22e7` |

- **Licence:** all three families use the SIL Open Font License 1.1, per each folder's `OFL.txt` and the fonts' name table IDs 13 and 14. The copyright holders are the Mozilla Foundation and Telefonica S.A. (Fira) and the Martian Mono Project Authors.
- **No Reserved Font Name** is declared in any `OFL.txt` header. Subsetting and instancing are permitted modifications under OFL 1.1, and the modified files may keep their names.
- **Embedding:** `OS/2.fsType` is 0 (installable) in every file, so web self-hosting is unrestricted.
- **Obligation:** ship each family's `OFL.txt` (copyright line plus licence) beside the files. Fonts may not be sold on their own, which does not apply here.

## Unicode coverage (verified on the source files and the produced WOFF2)

Every face covers:

- the full Ukrainian alphabet in both cases (66 letters, including Ґґ Єє Іі Її)
- ʼ (U+02BC), ’, « », №, ₴ (U+20B4), the combining stress accent (U+0301), em and en dashes, the ellipsis and NBSP
- printable ASCII plus the curly quotes, € and ©

| Face | Google `latin` | `latin-ext` | `cyrillic` | `cyrillic-ext` |
|---|---|---|---|---|
| Fira Sans / Extra Condensed | 61.5 % | 50.9 % | 100 % | 55.1 % |
| Martian Mono | 57.9 % | 13.9 % | 76.5 % | 3.1 % |

The Latin percentages are below 100 % because Google's ranges include unassigned code points and rare symbols. Every character the content needs is present. Martian Mono lacks only Serbian and Macedonian letters (Ђ Ѓ Ѕ Ј Љ Њ Ћ Ќ Џ, the Ѐ/Ѝ variants and their lowercase), plus 18 of the 128 Latin Extended-A code points. Ukrainian does not use those Cyrillic letters, and mono text is ids and labels.

**Letterforms:** the fonts' GSUB has no Cyrillic `locl` language systems, so the default glyphs are the standard Russian and Ukrainian forms, with no Bulgarian variants. The rendered specimen, [`font-verdict-specimen.png`](font-verdict-specimen.png) (Chromium via Playwright 1.65, files loaded from local `@font-face`), shows standard д т в ж к Д Л in all four faces. It also shows ґ є і ї, ʼ, «», № and ₴ drawn by the brand faces, and Martian Mono 500/600 at 87.5 % width. `document.fonts.check()` returned true for all five face and weight probes.

## Delivery shape and byte cost

`next/font/local` (Next.js 16.4.5, `@next/font/dist/local/loader.js`) has no `subsets` or per-file `unicode-range`. It applies `preload` to every file in a call and hashes the `font-family` name.

| Option | Calls | Files | All four faces |
|---|---|---|---|
| Unsubsetted WOFF2 (all glyphs, Martian Mono with all axes) | 3 | 4 | 498,020 B |
| Latin only (Google `latin`, the floor) | 3 | 4 | 118,836 B |
| **Chosen: one file per face, Latin + Latin Ext-A + Cyrillic + ₴** | **3** | **4** | **173,272 B** |
| Per-range multi-call (separate Latin and Cyrillic families, `unicode-range` via `declarations`) | 6 | 8 | ≈119 KB on EN pages without Cyrillic; ≈168 KB in 8 requests on UK pages (Latin + Cyrillic range files) |

**Why one file per face:**

- English pages need Cyrillic anyway: the Language Switch shows **УКР** in Martian Mono 600 (DESIGN.md Components), and the decorative micro-labels use dual-script echoes. The per-range split would therefore save only part of ≈49 KB on English pages.
- The split would double the calls, add `unicode-range` declarations and give each family two hashed names.
- Cyrillic adds 10–11 KB per Fira face. Latin Extended-A, for Polish and Czech names in client or office content, adds about 5 KB per Fira face.

**Martian Mono:** instance it to wdth 87.5 and keep weight as a 500–600 variable axis. That gives 23 KB against 59 KB with all axes and the same coverage. It also removes a trap: a full-axes file would need `font-stretch: 75% 112.5%` in its `@font-face`. Without that descriptor, CSS `font-stretch: 87.5%` is matched against the default `normal`, per CSS Fonts 4 (not browser-tested here, because the instance avoids the issue). Declare the instanced face with `weight: "500 600"` and `font-stretch: 87.5%`, so `_type.scss`'s `font-stretch: 87.5%` keeps matching.

**Preload set: Fira Sans Extra Condensed 800 only (≈52 KB).** It draws the header identity, nav and the hero name, the likely LCP element. Fira Sans cannot preload 400 without 600: a separate call is a separate family, and 600 text would then be synthesised from 400. Preloading the whole family would add ≈99 KB to every first view. Fira Sans and Martian Mono use `preload: false` and `display: swap`, with next/font's default metric-adjusted fallback (`adjustFontFallback`), which limits layout shift. SP-F2 measures the real cost. If 6.10's visual check shows a disruptive swap in above-the-fold body text, preloading the Fira Sans call is the one approved fallback.

## Compatibility with tokens

- The weights match every typography token: display 800; text 400 and 600; mono 500 and 600.
- **Required change in 6.10:** next/font replaces the family name with a hashed one, so `tokens.css`'s literal `'Fira Sans Extra Condensed'`, `'Fira Sans'` and `'Martian Mono'` would never match and pages would silently stay on fallbacks. Each call sets a `variable`, applied on `<html>` in `apps/site/app/layout.tsx`. The three `tokens.json` `fontStacks` entries begin with that variable, followed by today's fallbacks, and are then regenerated. The `--font-*` and `--type-*` names stay unchanged, so no component changes.
- DESIGN.md's Typography line "Three families, eight files" no longer matches the four files. This is non-blocking wording drift to correct when 6.10 lands.

## How the files were produced (reproducible; 6.10 regenerates and commits them)

fontTools 4.60.1 with brotli, run from the source TTFs above:

1. **Martian Mono:** `fontTools.varLib.instancer` with `wdth=87.5`, `wght=500:600`.
2. **Every face:** `pyftsubset` with
   - `--unicodes="U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD,U+0100-017F,U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116,U+20B4"`
   - `--layout-features='*' --name-IDs='*' --name-languages='*' --notdef-outline --flavor=woff2`

The byte counts above come from this run. 6.10 records the hashes of the files it commits.

## Blockers and risks

- **No blockers.** Every approved face is OFL 1.1 with no Reserved Font Name, embeddable, available as WOFF2 after conversion, and complete for Ukrainian.
- The source versions date from 2016 (Fira 4.203) and 2023 (Martian Mono 1.000). Newer upstream releases were not evaluated, because the approved design was validated against these builds.
- Characters outside the subset, such as Vietnamese or Greek, render per glyph in the fallback font. That is acceptable for EN and UK content.

## Proposed approach for 6.10

1. Generate the four files with the commands above, then commit them with each family's `OFL.txt` and a short README listing the source, commit, version and hashes. This is a one-off step, not a build pipeline.
2. Add three `next/font/local` calls in `apps/site`, each with a `variable`:
   - Fira Sans Extra Condensed: 800, `preload: true`
   - Fira Sans: 400 and 600, `preload: false`
   - Martian Mono: weight `"500 600"`, `font-stretch: 87.5%`, `preload: false`
3. Prefix the `tokens.json` `fontStacks` with those variables and regenerate the tokens.
4. Verify against 6.10's criteria:
   - only same-origin font requests
   - Ukrainian text drawn by the brand faces
   - only FSEC 800 preloaded
   - the Homepage V2 typography review (frames 02, 05a, 05d, 06a), including the `bp-medium` hero switch point carried from 6.4

## Owner verdict

**2026-11-10, Owner: accepted as proposed.**

- The four WOFF2 files, their roles, weights and styles stand; the AD-17 and DESIGN.md typography identity is unchanged.
- Latin Extended-A coverage is kept.
- Martian Mono stays instanced at wdth 87.5 with weight 500–600.
- Only Fira Sans Extra Condensed 800 is preloaded. This is the starting point, not a fixed rule: reconsider it only if real browser evidence shows a noticeable font-loading problem.
- For 6.10: the `next/font/local` CSS variables must be scoped so that the generated design tokens consume them, including in `packages/public-ui` components; 6.10 also corrects DESIGN.md's outdated font-file count.
- The existing 6.11 entry in `tickets.toml` is the tracking record; no separate ticket file is created.
