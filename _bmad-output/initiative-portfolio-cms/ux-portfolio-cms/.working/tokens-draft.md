# Design tokens: working draft (Engineered Megastructure V2)

> **APPROVED 2026-11-03** with decisions T1–T6 (see `../.memlog.md`). T4 applied: label-mono 11px, label-mono-sm 10px (decorative/redundant only). MVP ships the semantic roles with Dark values; no effects, no theme toggle (T6). These tokens are distilled into `../DESIGN.md` at Finalize. Remaining checks at Finalize: 320 UK fit with 11px labels, Ukrainian desktop hero, desktop compact sticky.

Status: draft for the facilitator. Source: `.working/direction-cxd-engineered-megastructure.html` (V2, locked in the memlog on 2026-11-03), with every `<style>` rule and inline style read. Prototype-only CSS is excluded: the presentation canvas (`.canvas`, `.cap`, `.note`, `.dh`, `.meter`, `.inf`, `.vt`, `.val`, `.vp`, `.ct`, `.gz`, `.ann`) and the contrast-chip hexes in the validation panel. Counts come from a scratch script. "Refs" means `var()` references or literal occurrences in product rules.

---

## 1. Inventory

### 1.1 Colour

The prototype declares 25 colour custom properties per theme. It also hard-codes 4 literal overrides (`.th-dark .band`, `.th-dark .board-h`, the band tick rgba values and the `.idx` border).

**Distinct values in product CSS:** Dark has 19 hex + 6 rgba = 25. Light has 20 hex + 6 rgba = 26. The band/index rgba values are shared literals used by both themes.

| Prototype name | Dark | Light | Refs | Finding / action |
|---|---|---|---|---|
| surface | `#0b0d10` | `#e4e6e5` | 6 | keep. Light is the mid stop of a sheen gradient; the worst-case stop is `#d9dcdc` |
| surface-raised | `#15191e` | `#f7f7f5` | 10 | keep |
| deep (board face) | `#07090b` | `#f2f3f1` | 2 | keep as **surface-sunken**. In Light it is *lighter* than the ground (an inset face), so the name describes the role, not the luminance |
| hdr-bg | `#0f1215` | `#f3f4f2` | 7 | keep as **surface-chrome**. Light `#f3f4f2` vs sunken `#f2f3f1` is ΔE00 0.21, so **collapse to `#f2f3f1`** |
| plane | `#11151a` | `#eceeed` | **0** | **dead**: the property is never referenced. Dark `#11151a` only appears as the literal `.th-dark .board-h` background |
| band | `#171c22` → actually `#1c2128` | `#1a1d21` | 2 + 2 literals | Dark `--band:#171c22` is **dead**: both uses are overridden (`.band` → `#1c2128`, `.board-h` → `#11151a`). The token comment and validation panel disagree. Normalize Dark band = `#1c2128` |
| band-ink | `#ebece8` (= ink) | `#f3f3f0` | 3 | keep the role. Light `#f3f3f0` vs `#f2f3f1` is ΔE00 0.62, so **collapse to `#f2f3f1`** |
| band-signal | `#ffc94a` | `#f7b81b` (= signal) | 3 | **drop the role**: after collapsing it equals `signal` in both themes. Rule: signal may be used as *text* only on `band` |
| graphite | `#ebece8` (unused in Dark) | `#1a1d21` | 12 (all `.th-light`) | Light graphite = band = frame (one hex, three names). It splits into **frame** and **signal-edge** roles |
| frame | `#3a444e` | `#1a1d21` | 5 | Dark is used only by the readout-bay outline, at **1.84:1** vs ground. Every other Dark plate edge uses line-strong. **Normalize Dark frame = `#67727d`** (3.71:1) |
| ink | `#ebece8` | `#121417` | 25 | keep |
| ink-muted | `#9da5ad` | `#454b52` | 21 | keep. `.k .alt{opacity:.9}` is an ad hoc tint (5.96 / 5.06:1 still pass). Drop the opacity |
| signal (accent) | `#ffc21a` | `#f7b81b` | 12 | keep per theme (ΔE00 2.66 between themes; see decision 3) |
| on-signal | `#120d02` | `#141005` | 4 | rename **signal-ink**. ΔE00 0.75 between themes, so **share `#120d02`** (Light 10.91:1) |
| signal-text | `#ffc94a` | `#7a4a00` | 1 | Dark `#ffc94a` vs signal `#ffc21a` is ΔE00 3.25 and both pass (10.91:1 on raised), so **collapse Dark to `#ffc21a`** |
| data | `#86dcec` | `#0b5d66` | 14 | keep |
| data-u (underline) | `rgba(134,220,236,.5)` | `rgba(11,93,102,.5)` | 2 | derived: `data` at 50%. Not a separate role |
| line | `#252b32` | `#a8adb1` | 36 | keep (decorative hairlines and minor ticks; no contrast requirement) |
| line-hi | `transparent` | `#ffffff` | 1 | merges with `--engrave` into the Light **engrave** effect colour |
| line-strong | `#67727d` | `#5c656e` | 50 | keep (most-used role) |
| focus | `#86dcec` (= data) | `#0b5d66` (= data) | 1 + outline rule | keep as a role (aliases data in both themes) |
| marker | `#ff5545` | `#c0281f` | 2 | rename **level-marker** |
| label-personal | `#86dcec` (= data) | `#0b5d66` (= data) | 1 | keep as a role (aliases data) |
| label-commercial | `#ffc94a` | `#7a4a00` (= signal-text) | 1 | keep. Dark becomes `#ffc21a` via the signal-text collapse |
| grid | `#12161b` | `#d8dbdb` | 4 | effect. Dark `#12161b` vs slab `#13171c` vs `#11151a` are ΔE00 0.29–0.59, so **collapse to `#13171c`**. Light grid vs sheen-bottom `#d9dcdc` is 1.01:1 (ΔE00 0.23), so the grid vanishes at the bottom of the page. That is acceptable because it is decoration and cut last |
| mount slab | `#13171c` | `rgba(18,20,23,.2/.18/.14)` | 3 | effect. Light uses three alphas for one job, so **collapse to ink @ 18%** |
| bg wash / sheen | `rgba(134,220,236,.045)` radial | `#eff1f0 → #e4e6e5 → #d9dcdc` + streak `rgba(255,255,255,.34)` | 1 | effect |
| lit edge + glow | `#ffc21a` + `rgba(255,194,26,.42)` | none (`display:none`) | 2 | effect, Dark only |
| band ticks / index border | `rgba(235,236,232,.42 / .2)`, `rgba(255,255,255,.35)` | same literals | 2 | derived: band-ink @ 40% (major, index border) / 20% (minor). Collapse .42/.35 → .40 |
| name engraving | none | `rgba(255,255,255,.7)` text-shadow | 2 | **ad hoc**: fold into the Light engrave effect |

Near-duplicate clusters (CIEDE2000):

- Dark lows: `#11151a`, `#11161a` (computed wash peak), `#12161b`, `#13171c` all sit within ΔE00 1.1 of each other.
- Light highs: `#f2f3f1`, `#f3f4f2`, `#f3f3f0` sit within ΔE00 0.65.
- `#d8dbdb` / `#d9dcdc`: ΔE00 0.23.

### 1.2 Typography

- **Families (3):** Fira Sans Extra Condensed 800 (static; the condensation is the family itself, with no width axis). Fira Sans 400/600. Martian Mono, a variable font with a `wdth` 75–112.5 axis used at **87.5%** (`font-stretch:87.5%`, 25 product rules) and `wght` 400–600, of which only **500/600 are used**.
- **Weights used: 4** (400 ×13, 500 ×12, 600 ×28, 800 ×14).
- **Font sizes: 34 distinct in the stylesheet + 2 inline-only (56, 76).** 170 px is dead: the base `.name` is overridden everywhere. By use:
  - mono labels: 9 · 9.5 · 10 · 10.5 · 11 · 11.5 · 12 · 12.5 · 13 (9 sizes for one job)
  - text: 13 · 14 · 14.5 · 15 · 15.5 · 16 · 16.5 · 17 · 18 · 19 · 19.5 · 20 · 23
  - display: 12.5 · 13.5 · 14 · 15 · 16 · 17 · 17.5 · 18 · 19 · 20 · 25 · 28 · 34 · 38 · 48 · 56 · 62 · 72 · 76 · 92 · 120 · 148
- **Family/weight/size combinations: 42** (most used: mono 500 10.5 ×4, mono 600 10.5 ×4, text 600 17 ×3).
- **Half-pixel sizes: 10.** These are ad hoc: 9.5, 10.5, 11.5, 12.5, 13.5, 14.5, 15.5, 16.5, 17.5, 19.5. 9.5 and 10.5 are systematic; the rest are nudges.
- **Line-heights: 23 distinct** (.78 · .8 · .82 · .84 · .9 · .92 · .95 · 1 · 1.05 · 1.08 · 1.2 · 1.22 · 1.25 · 1.3 · 1.35 · 1.42 · 1.45 · 1.5 · 1.55 · 1.65 · 1.68 · 1.7 · 1.75).
- **Letter-spacing: 17 distinct** (−.012 · −.01 · −.008 · −.006 · .01 · .02 · .022 · .025 · .03 · .04 · .05 · .06 · .07 · .08 · .1 · .12 · .14 em). Near-duplicates: −.012/−.01/−.008/−.006, .02/.022/.025, .05/.06/.07, .1/.12/.14.

### 1.3 Spacing, sizes, geometry

- **Padding/margin/gap values: 26 distinct, 250 uses**: 16 ×36, 12 ×23, 14 ×23, 10 ×22, 8 ×17, 6 ×13, 22 ×12, 18 ×12, 9 ×12, 20 ×11, 48 ×11, 24 ×10, 4 ×10, 5 ×7, 2 ×6, 3 ×6, 30 ×3, 7 ×3, 28 ×2, 26 ×2, 34 ×2, 56 ×2, 64 ×2, 15 ×1, 1 ×1, 60 ×1. The off-grid values (3, 5, 7, 9, 15, 18, 22, 26, 30, 34, 60) are mostly optical nudges on mono chips and plate insets.
- **Key dimensions:**
  - header: desktop 72; mobile row 1 56 + row 2 48; compact sticky (mobile) 52
  - level strip 34 (both); header tick rule 9
  - footer 58
  - control height 44 (×6). Exception: the mobile `.mh .lang` is **40**, below the project's 44 convention (still passes 2.5.8 AA at 24)
  - prose `max-width` 680; wide modules 900; outcome list 760; standfirst 720; intro 600
  - case-study rail 212 + gap 56
  - gutters 48 desktop / 16 mobile
- **Tick scale:**
  - intervals: minor 8 px (×10), major 80 px (×4), structural grid 80 px
  - tick heights are inconsistent: scale 10/5, hrule 9/5, bay 9/4, level strip 6, footer 6, compact edge 6, band 6/3, timeline 4
- **Chamfer (`--c`): 8 sizes.**
  - 6 (tag, type chip)
  - 7 (mobile mark, rail square)
  - 8 (desktop mark, contact close)
  - 9 (header button, language, theme, **ADR port**)
  - 10 (default, **ADR socket**, language-only notice)
  - 12 (CTA, outcome row)
  - 16 (board, commercial card, band, bay)
  - 18 (featured platform)
  - Literal 11/15/15.6 are inner offsets (chamfer − border), derived, not tokens.
- **Border widths:** 1 px ×43, 1.5 px ×6 (all Light frames), 2 px ×3 (heavy rules: pairs top, first decision, UK body rule). 1.2 px ×1 is an **ad hoc** timeline outline. 3 px is used for the indicator, marker and mobile marker. The 7/12 px values are CSS triangles, not borders.
- **Shadows/glows:**
  - Dark offset slabs: 12 / 8 / 10 px (featured, beam, sheet)
  - Light offset slabs: 10 / 6 / 8 px at α .2 / .18 / .14
  - glows: 2 (beam lit edge `0 0 12px` α .42; rail station `drop-shadow 0 0 9px` α .42). Two blur radii for one job
  - engraves: `0 1px 0 #fff` ×7, Light name text-shadow ×2
  - inset indicators: nav current 3 px, ADR row 3 px, board header 1 px, Light mark/bay-tab 1.5 px
- **Dead CSS:** `.brk` corner brackets (0 uses), `.m-feat` (0 uses), `--plane` (0 refs), Dark `--band` and `--graphite`, base `.name` 170 px.

---

## 2. Proposed frontmatter

Two deliberate spec extensions are marked inline.

1. **Theme-agnostic references.** Colour keys carry symmetric `dark-` / `light-` prefixes. Component tokens reference the **unprefixed role**, e.g. `{colors.signal}`, and the resolver maps it to the active theme. This keeps components single-sourced and lets MVP ship one theme without renames.
2. **Extension keys.** `chamfer`, `borderWidth` and `effects` are extensions alongside the spec's keys.

```yaml
---
name: Engineered Megastructure
description: Portfolio of a senior frontend engineer drawn as one engineered structure (monumental signage type, chamfered industrial plates, measurement scales and readouts) in two equal lighting conditions, Dark (night) and Light (daylight).
colors:
  # 20 semantic roles per theme. Components reference the unprefixed role
  # ({colors.surface}); the active theme supplies dark-* or light-*.
  # Dark: night megastructure
  dark-surface: '#0b0d10'            # page ground
  dark-surface-raised: '#15191e'     # plates, readout bay, platforms, menu/contact sheets
  dark-surface-sunken: '#07090b'     # evidence board face
  dark-surface-chrome: '#0f1215'     # header, compact sticky, footer
  dark-band: '#1c2128'               # title band / beam, board header
  dark-band-ink: '#ebece8'           # text on band
  dark-ink: '#ebece8'
  dark-ink-muted: '#9da5ad'
  dark-line: '#252b32'               # decorative hairlines, minor ticks (no contrast duty)
  dark-line-strong: '#67727d'        # UI boundaries, major ticks, link underline on chrome
  dark-frame: '#67727d'              # plate / bay / board frames, rail spine, heavy rules (= line-strong in Dark)
  dark-signal: '#ffc21a'             # amber fill: plates only, max 2 per view; text only on band
  dark-signal-ink: '#120d02'         # text on signal
  dark-signal-edge: '#ffc21a'        # edge of signal plates, nav-current bar, current-station tick
  dark-signal-text: '#ffc21a'        # signal as text off-band (outcome badge)
  dark-data: '#86dcec'               # links, readout values, ADR ids, connectors
  dark-focus: '#86dcec'
  dark-level-marker: '#ff5545'       # current-level marker only
  dark-label-personal: '#86dcec'
  dark-label-commercial: '#ffc21a'
  # Light: daylight megastructure
  light-surface: '#e4e6e5'           # concrete; worst-case sheen stop #d9dcdc used for contrast
  light-surface-raised: '#f7f7f5'
  light-surface-sunken: '#f2f3f1'
  light-surface-chrome: '#f2f3f1'
  light-band: '#1a1d21'              # graphite
  light-band-ink: '#f2f3f1'
  light-ink: '#121417'
  light-ink-muted: '#454b52'         # never on band (1.92:1); use band-ink there
  light-line: '#a8adb1'
  light-line-strong: '#5c656e'
  light-frame: '#1a1d21'             # graphite frames, 1.5px
  light-signal: '#f7b81b'            # fills only, always framed by signal-edge (1.29:1 vs ground)
  light-signal-ink: '#120d02'
  light-signal-edge: '#1a1d21'       # graphite frame around every signal fill; nav-current bar
  light-signal-text: '#7a4a00'
  light-data: '#0b5d66'
  light-focus: '#0b5d66'
  light-level-marker: '#c0281f'
  light-label-personal: '#0b5d66'
  light-label-commercial: '#7a4a00'
  # Effect colours: asymmetric by design, all cuttable (see effects).
  # 8-digit hex = alpha.
  dark-lit-edge: '#ffc21a'
  dark-lit-glow: '#ffc21a6b'         # 42%
  dark-grid: '#13171c'
  dark-slab: '#13171c'
  dark-wash: '#86dcec0b'             # 4.5% radial wash
  light-engrave: '#ffffff'           # 1px highlight under hairlines and monumental type
  light-grid: '#d8dbdb'
  light-slab: '#1214172e'            # ink @ 18%
  light-sheen-top: '#eff1f0'
  light-sheen-bottom: '#d9dcdc'
  # Derived (not tokens): link underline = data @ 50%; band ticks = band-ink @ 40% / 20%.
typography:
  # Families: display = 'Fira Sans Extra Condensed' 800 (static, no wdth axis);
  # text = 'Fira Sans' 400/600; mono = 'Martian Mono' variable, wdth axis at 87.5
  # (font-stretch: 87.5%), weights 500/600.
  # fontSize: min/max; the clamp() is in `note`, fitted 360 → 1280.
  display-hero:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 62px, max: 148px }
    lineHeight: '0.82'
    letterSpacing: -0.01em
    note: 'Fit-to-width, uppercase. Stacked two lines on narrow screens (≈ 21.8vw − 7px; EN 62@320, 72@360). One line once it fits (≈ 12.5vw − 12px; 148@1280). Cap 148. Coefficients are per name string; measure per locale. UK desktop width is still unverified.'
  display-title:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 56px, max: 120px }
    lineHeight: '0.82'
    letterSpacing: -0.01em
    note: 'clamp(56px, 39.3px + 6.3vw, 120px); uppercase; case-study / page H1'
  display-plate:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 32px, max: 48px }
    lineHeight: '0.92'
    letterSpacing: 0.01em
    note: 'clamp(32px, 25.7px + 1.74vw, 48px); featured-project and card titles; 32 min not rendered in the prototype'
  display-numeral:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 48px, max: 72px }
    lineHeight: '0.8'
    letterSpacing: 0em
    note: 'clamp(48px, 38.6px + 2.61vw, 72px); decision numbers; featured index overrides to 92px outline'
  heading-section:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 28px, max: 34px }
    lineHeight: '0.9'
    letterSpacing: 0.02em
    note: 'clamp(28px, 25.7px + 0.65vw, 34px); uppercase; § headings, mobile menu items'
  heading-band:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 19px, max: 28px }
    lineHeight: '1.05'
    letterSpacing: 0.02em
    note: 'clamp(19px, 16.9px + 0.87vw, 28px); uppercase; title-band statement'
  heading-item:
    fontFamily: Fira Sans
    fontWeight: '600'
    fontSize: { min: 17px, max: 18px }
    lineHeight: '1.3'
    letterSpacing: 0em
    note: 'step at the desktop breakpoint; decision titles, outcomes, evidence items, notices'
  body-lede:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: { min: 17px, max: 22px }
    lineHeight: '1.45'
    letterSpacing: 0em
    note: 'clamp(17px, 15px + 0.54vw, 22px); hero intro, case-study standfirst'
  body-long:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: { min: 17px, max: 18px }
    lineHeight: '1.65'
    letterSpacing: 0em
    note: 'reading text; measure 68ch (≈ 680px at 18px)'
  body:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: 16px
    lineHeight: '1.5'
    letterSpacing: 0em
    note: 'secondary prose, rationale, menus; weight 600 for inline links and control text'
  body-sm:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: 14px
    lineHeight: '1.3'
    letterSpacing: 0em
    note: 'timeline segments, footer links, route caption; 600 for emphasis'
  readout-value:
    fontFamily: Fira Sans
    fontWeight: '600'
    fontSize: { min: 15px, max: 18px }
    lineHeight: '1.25'
    letterSpacing: 0em
    note: 'clamp(15px, 13.8px + 0.33vw, 18px); always {colors.data}'
  nav:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: { min: 15px, max: 17px }
    lineHeight: '1'
    letterSpacing: 0.06em
    note: 'uppercase; steps at the header breakpoint (not fluid); nav links, header buttons, CTA, board title. 320px fit exception: Contact 14px / 0.03em'
  label-mono:
    fontFamily: Martian Mono
    fontWeight: '500'
    fontSize: 11px
    lineHeight: '1.3'
    letterSpacing: 0.12em
    note: 'wdth 87.5; uppercase; T4 floor: every meaning-bearing label (Evidence Labels, ADR ids, readout keys, level-nav codes incl. mobile, language availability info, Sample/Budget tags); 600 for tags, tabs, chips; may grow for Ukrainian/zoom'
  label-mono-sm:
    fontFamily: Martian Mono
    fontWeight: '500'
    fontSize: 10px
    lineHeight: '1'
    letterSpacing: 0.1em
    note: 'wdth 87.5; uppercase; T4: ONLY redundant/decorative micro-labels whose meaning exists elsewhere (decorative dual-script echoes, tick/timeline scale numerals, RECORD key above an ADR id). Never for Evidence Labels, ADR ids, level codes, Sample/Budget tags'
  code-mono:
    fontFamily: Martian Mono
    fontWeight: '500'
    fontSize: 12px
    lineHeight: '1.5'
    letterSpacing: 0.03em
    note: 'wdth 87.5; sentence case; ADR ids (600, data), language switch (600, 0.08em), evidence destinations, expertise line (lh 1.7 when multi-line)'
rounded:
  DEFAULT: 0px   # no radii anywhere; corners are chamfered (see chamfer)
chamfer:
  # EXTENSION: 45° corner cut (top-left + bottom-right) via clip-path. Inner fill
  # offset = chamfer − border width (derived). Bands and bays cut only bottom-right.
  sm: 6px    # tags, type chips, rail squares, monogram
  md: 10px   # controls, ADR ports, buttons incl. CTA, outcome rows, notices
  lg: 16px   # plates: featured platform, readout bay, title band, evidence board, cards
borderWidth:
  # EXTENSION
  hairline: 1px
  dark-frame: 1px
  light-frame: 1.5px     # Light frames every plate and signal fill in graphite at 1.5
  rule: 2px              # heavy section rules, rail spine
  indicator: 3px         # nav current bar, level marker, ADR row inset
  focus: 2px
  focus-offset: 3px      # 1px inside the compact header
spacing:
  # 4px base with 2px half-steps below 16
  '0.5': 2px
  '1': 4px
  '1.5': 6px
  '2': 8px
  '2.5': 10px
  '3': 12px
  '3.5': 14px
  '4': 16px
  '5': 20px
  '6': 24px
  '8': 32px
  '12': 48px
  '14': 56px
  '16': 64px
  gutter-mobile: 16px
  gutter-desktop: 48px
  page-max: 1280px          # content cap; bands, beam and rules run full-bleed (decision 5)
  measure: 68ch             # ≈ 680px for body-long at 18px
  module-max: 900px         # decisions, evidence board
  rail: 212px               # case-study station rail; column gap {spacing.14}
  header-desktop: 72px
  header-mobile: 104px      # row 1 56 + row 2 48 (+1px border)
  header-compact-mobile: 52px
  header-compact-desktop: 56px   # assumption: not rendered in the prototype
  level-strip: 34px
  footer: 56px              # prototype 58
  target: 44px              # interactive controls (mobile language switch 40 → 44)
  tick-minor: 8px           # interval
  tick-major: 80px          # interval (= structural grid)
  tick-h-major: 9px
  tick-h-minor: 5px
  tick-h-compact: 6px       # band joint (major 6 / minor 3), edge rules
components:
  # Colour, borderWidth.frame and effects references are unprefixed and
  # resolved per theme (extension 1).
  header:
    backgroundColor: '{colors.surface-chrome}'
    textColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'          # bottom edge + Light engrave
    dividerColor: '{colors.line}'                # between nav cells
    typography: '{typography.nav}'
    height: '{spacing.header-desktop}'
    heightMobile: '{spacing.header-mobile}'
    heightCompact: '{spacing.header-compact-desktop}'
    heightCompactMobile: '{spacing.header-compact-mobile}'
    paddingInline: '{spacing.gutter-desktop}'
    currentIndicator: '{colors.signal-edge}'     # 3px inset bottom
    identitySize: '25px desktop · 20px mobile/compact · 17.5px at 320 (fit)'
    monogram: '{components.signal-plate}, 32px desktop / 28px mobile, chamfer sm'
  level-nav:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.ink-muted}'
    linkColor: '{colors.ink}'
    linkUnderline: '{colors.line-strong}'
    separatorColor: '{colors.line-strong}'
    markerColor: '{colors.level-marker}'
    markerWidth: '{borderWidth.indicator}'
    tickColor: '{colors.line}'
    typography: '{typography.label-mono}'
    typographyMobile: '{typography.label-mono}'   # T4: level codes carry meaning
    height: '{spacing.level-strip}'
  title-band:
    backgroundColor: '{colors.band}'
    textColor: '{colors.band-ink}'
    highlight: '{colors.signal}'                 # Dark: 3px underline bar · Light: text colour
    typography: '{typography.heading-band}'
    minHeight: 66px
    chamfer: '{chamfer.lg}'
    litEdge: '{colors.lit-edge} 2px + glow (Dark only, the one glow per view)'
  readout-bay:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.lg}'
    headerHeight: 34px
    tab: '{components.signal-plate}'
    labelTypography: '{typography.label-mono}'
    valueTypography: '{typography.readout-value}'
    valueColor: '{colors.data}'
    dividerColor: '{colors.line}'
  signal-plate:
    backgroundColor: '{colors.signal}'
    textColor: '{colors.signal-ink}'
    borderColor: '{colors.signal-edge}'
    borderWidth: '{borderWidth.frame}'
    rule: 'max 2 per view; used by monogram, bay tab, button-primary, current rail station'
  button-primary:
    backgroundColor: '{colors.signal}'
    textColor: '{colors.signal-ink}'
    borderColor: '{colors.signal-edge}'
    borderWidth: '{borderWidth.frame}'
    typography: '{typography.nav}'
    chamfer: '{chamfer.md}'
    height: '{spacing.14}'                       # prototype 54
    paddingInline: '{spacing.5}'
  button-secondary:
    backgroundColor: '{colors.surface-chrome}'   # = the surface it sits on
    textColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'
    borderWidth: '{borderWidth.hairline}'
    typography: '{typography.nav}'
    chamfer: '{chamfer.md}'
    height: '{spacing.target}'
    expandedBackground: '{colors.ink}'
    expandedText: '{colors.surface}'
  evidence-label:
    backgroundColor: '{colors.surface-raised}'
    personalColor: '{colors.label-personal}'     # text + 1px outline + 6px square
    commercialColor: '{colors.label-commercial}'
    typography: '{typography.label-mono}'        # weight 600
    chamfer: '{chamfer.sm}'
    height: 24px
  decision-platform:
    numeral: '{typography.display-numeral}'
    numeralColor: '{colors.ink}'
    titleTypography: '{typography.heading-item}'
    rationaleTypography: '{typography.body}'
    rationaleColor: '{colors.ink-muted}'
    ruleFirst: '{borderWidth.rule} {colors.frame}'
    rule: '{borderWidth.hairline} {colors.line}'
    wireColor: '{colors.line-strong}'
    nodeColor: '{colors.data}'                   # 8px diamond; bus + ADR stubs in data
  adr-port:
    backgroundColor: 'one step off its container: {colors.surface} on raised, {colors.surface-raised} on ground'
    borderColor: '{colors.line-strong}'
    keyTypography: '{typography.label-mono-sm}'
    idTypography: '{typography.code-mono}'       # weight 600
    idColor: '{colors.data}'
    chamfer: '{chamfer.md}'
    height: '{spacing.14}'                       # unifies port 50 + socket 60
    emptyState: 'dashed {colors.line-strong}, no chamfer, text {colors.ink-muted}'
  evidence-board:
    backgroundColor: '{colors.surface-sunken}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.lg}'
    headerBackground: '{colors.band}'            # Dark prototype #11151a; normalized
    headerText: '{colors.band-ink}'
    headerTypography: '{typography.nav}'
    rowMinHeight: '{spacing.14}'
    rowDivider: '{colors.line}'
    itemTypography: '{typography.heading-item}'
    destinationTypography: '{typography.code-mono}'
    destinationColor: '{colors.ink-muted}'
    typeChip: 'chamfer sm, {colors.line-strong} edge, label-mono 600'
    adrRow: '{borderWidth.indicator} inset {colors.data} + connector'
  rail-station:
    size: 30px                                   # 26px in the mobile route
    backgroundColor: '{colors.surface}'
    borderColor: '{colors.line-strong}'
    textColor: '{colors.ink}'
    typography: '{typography.label-mono}'        # weight 600
    chamfer: '{chamfer.sm}'
    current: '{components.signal-plate} + Dark glow (counts as the view''s one glow)'
    spine: '{borderWidth.rule} {colors.frame} + {colors.line} minor ticks'
    titleColor: '{colors.ink-muted}'             # current → {colors.ink} 600
  contact-panel:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.line-strong}'
    rowDivider: '{colors.line}'
    rowMinHeight: '{spacing.14}'
    linkTypography: '{typography.body}'          # weight 600, data, underline data @ 50%
    linkColor: '{colors.data}'
    keyTypography: '{typography.label-mono}'
    shadow: '{effects.slab-sm}'
  language-indicator:
    backgroundColor: '{colors.surface-chrome}'
    textColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'
    typography: '{typography.code-mono}'         # weight 600, letterSpacing 0.08em
    chamfer: '{chamfer.md}'
    height: '{spacing.target}'
    minWidth: '56px desktop / 48px mobile'
  tick-scale:
    minorColor: '{colors.line}'
    majorColor: '{colors.line-strong}'
    minorInterval: '{spacing.tick-minor}'
    majorInterval: '{spacing.tick-major}'
    majorHeight: '{spacing.tick-h-major}'
    minorHeight: '{spacing.tick-h-minor}'
effects:
  # EXTENSION. Per-theme depth; see §4.
  dark-slab-lg: '12px 12px 0 {colors.dark-slab}'
  dark-slab-sm: '8px 8px 0 {colors.dark-slab}'
  dark-glow: '0 0 12px {colors.dark-lit-glow}'
  light-slab-lg: '10px 10px 0 {colors.light-slab}'
  light-slab-sm: '6px 6px 0 {colors.light-slab}'
  light-engrave: '0 1px 0 {colors.light-engrave}'
---
```

### Normalization deltas (visual changes vs the prototype)

- **Chamfers:**
  - 7/8 → 6: mark, rail square
  - 8/9/12 → 10: header controls, contact close, ADR port, CTA, outcome rows
  - 18 → 16: featured platform
- **Type:**
  - dec title 19.5 → 18
  - feat/dec/com rationale 16.5 → 16
  - pairs 17 → 16 (decision 2)
  - intro 20 → 22, standfirst 23 → 22
  - mono 9/10/11/11.5/12.5/13 → 9.5/10.5/12
  - board title 18 → 17
  - CTA 18 → 17
  - display letter-spacing collapses to −.01em
- **Spacing:**
  - off-grid values snap to the nearest step (3→4, 5→4/6, 7→6/8, 9→8/10, 15→16, 18→16/20, 22→20/24, 26→24, 28→24/32, 30/34→32, 60→64)
  - chip optical 1 px baseline nudges allowed inside components only
  - CTA 54 → 56; footer 58 → 56
  - ADR port 50 / socket 60 → 56
  - mobile language switch 40 → 44
- **Ticks:** heights 10/9/6/5/4 → 9 / 5 (+6/3 compact).
- **Colour:**
  - Dark bay frame `#3a444e` → line-strong
  - Dark board header `#11151a` → band
  - Dark ambers `#ffc94a` → `#ffc21a`
  - Light chrome/band-ink → `#f2f3f1`
  - shared signal-ink `#120d02`
  - Light slab alphas → 18%
- **Effects:** glow radius 9 → 12 on the rail station.

---

## 3. Contrast (normalized values, WCAG 2.x relative luminance, scripted)

Ground for text uses the worst case:

- **Dark:** the radial-wash peak (`#11161a`).
- **Light:** the sheen-bottom stop (`#d9dcdc`).

The solid level strip sits on `surface`. "need" is 4.5 for text, 3.0 for UI boundaries, graphics and focus.

**Dark**

| fg | bg | use | ratio | need | |
|---|---|---|---|---|---|
| ink `#ebece8` | ground `#11161a` | body, name, titles | 15.34 | 4.5 | pass |
| ink | raised `#15191e` | plates, readout, menu | 14.87 | 4.5 | pass |
| ink | sunken `#07090b` | board rows | 16.81 | 4.5 | pass |
| ink | chrome `#0f1215` | header nav, buttons | 15.83 | 4.5 | pass |
| ink | surface `#0b0d10` | breadcrumb links | 16.40 | 4.5 | pass |
| ink-muted `#9da5ad` | ground | labels | 7.30 | 4.5 | pass |
| ink-muted | raised | rationale, dt | 7.08 | 4.5 | pass |
| ink-muted | sunken | destinations | 8.00 | 4.5 | pass |
| ink-muted | chrome | footer labels | 7.53 | 4.5 | pass |
| band-ink `#ebece8` | band `#1c2128` | band statement, board header | 13.64 | 4.5 | pass |
| band-ink @ 80% | band | board header key | 9.15 | 4.5 | pass |
| signal `#ffc21a` (as text) | band | highlight word | 10.01 | 4.5 | pass |
| data `#86dcec` | ground / raised / sunken / chrome | links, values, ids | 11.67 / 11.32 / 12.79 / 12.04 | 4.5 | pass |
| signal-text `#ffc21a` | raised / ground | outcome badge, labels | 10.91 / 11.26 | 4.5 | pass (was `#ffc94a`, 11.52) |
| label-personal `#86dcec` | raised | tag text + outline | 11.32 | 4.5 | pass |
| label-commercial `#ffc21a` | raised | tag text + outline | 10.91 | 4.5 | pass |
| signal-ink `#120d02` | signal | CTA, tab, mark, station | 11.98 | 4.5 | pass |
| surface `#0b0d10` | ink | expanded header button | 16.40 | 4.5 | pass |
| line-strong `#67727d` | ground / raised / sunken / chrome | control & plate boundaries | 3.71 / 3.60 / 4.06 / 3.83 | 3.0 | pass |
| frame `#67727d` | ground | bay / plate frames | 3.71 | 3.0 | pass (was `#3a444e`, **1.84**) |
| focus `#86dcec` | ground / raised / sunken / chrome / band | 2 px ring | 11.67 / 11.32 / 12.79 / 12.04 / 10.38 | 3.0 | pass |
| level-marker `#ff5545` | surface | current level | 6.15 | 3.0 | pass |
| data | ground | wires, nodes, bus | 11.67 | 3.0 | pass |
| signal-edge `#ffc21a` | surface / chrome | plate edge, nav-current bar | 12.03 / 11.62 | 3.0 | pass |
| lit-edge `#ffc21a` | band | beam edge | 10.01 | 3.0 | pass |
| line `#252b32` | surface | hairlines, minor ticks | 1.36 | decorative | n/a |

**Light**

| fg | bg | use | ratio | need | |
|---|---|---|---|---|---|
| ink `#121417` | ground `#d9dcdc` | body, name, titles | 13.37 | 4.5 | pass |
| ink | raised `#f7f7f5` | plates, readout | 17.20 | 4.5 | pass |
| ink | sunken = chrome `#f2f3f1` | board rows, header | 16.58 | 4.5 | pass |
| ink | surface `#e4e6e5` | breadcrumb links | 14.72 | 4.5 | pass |
| ink-muted `#454b52` | ground / raised / sunken+chrome | labels, rationale | 6.39 / 8.22 / 7.92 | 4.5 | pass |
| ink-muted @ 90% (`.k .alt`) | ground | dual-script label | 5.06 | 4.5 | pass (drop the opacity anyway) |
| band-ink `#f2f3f1` | band `#1a1d21` | band, board header | 15.19 | 4.5 | pass |
| signal `#f7b81b` (as text) | band | highlight, index cells | 9.53 | 4.5 | pass |
| data `#0b5d66` | ground / raised / sunken+chrome | links, values | 5.49 / 7.06 / 6.81 | 4.5 | pass |
| signal-text `#7a4a00` | raised / ground | badge, Commercial | 6.97 / 5.42 | 4.5 | pass (weakest text pair) |
| label-personal `#0b5d66` | raised | tag | 7.06 | 4.5 | pass |
| signal-ink `#120d02` | signal `#f7b81b` | CTA, tab, mark, station | 10.91 | 4.5 | pass |
| chrome `#f2f3f1` | ink | expanded header button | 16.58 | 4.5 | pass |
| line-strong `#5c656e` | ground / raised / sunken+chrome | boundaries | 4.30 / 5.53 / 5.33 | 3.0 | pass |
| frame / signal-edge `#1a1d21` | ground / chrome / signal | graphite frames, nav bar, signal frame | 12.26 / 15.19 / 9.53 | 3.0 | pass |
| focus `#0b5d66` | ground / raised / sunken+chrome | 2 px ring | 5.49 / 7.06 / 6.81 | 3.0 | pass |
| level-marker `#c0281f` | surface (strip) / ground worst | current level | 4.70 / 4.27 | 3.0 | pass |
| data | ground | wires, nodes | 5.49 | 3.0 | pass |
| signal `#f7b81b` | ground | signal fill | 1.29 | fill only | n/a: must always carry signal-edge |
| line `#a8adb1` | surface | engraved hairline | 1.81 | decorative | n/a |

**Results**

- **AA failures: none** on any text, UI or focus pair after normalization.
- **One prototype pair fell below 3:1:** the Dark readout-bay frame `#3a444e` at 1.84:1. It is a container edge, not a control, so it is arguably exempt from 1.4.11. It is still inconsistent with every other Dark plate, and the normalization (frame = line-strong) fixes it.
- **Guard rule:** Light `ink-muted` on `band` is 1.92:1, so it must never be used there (use band-ink, at most 80%). Unused in the prototype.

---

## 4. Depth and effects

**Shared, identity (never cut):**

- clip-path chamfers
- tick scales
- 80 px major / 8 px minor graduation
- offset-slab *geometry* (it can be drawn without filters)

**Dark: layered planes + one lit edge.**

- **Depth by tone steps:** sunken `#07090b` < surface `#0b0d10` < chrome `#0f1215` < raised `#15191e` < band `#1c2128`. Plates sit on a solid offset slab `#13171c`: 12 px (featured platform), 8 px (beam, cards, sheets). No blur.
- **One glow per view:** the 2 px `signal` lit edge on top of the title beam (Home) *or* the current rail station (Case study): `0 0 12px` signal @ 42%. Never both in one viewport. Never on text or controls.
- **Atmosphere:** an 80 px structural grid in `#13171c`, plus one radial wash (`data` @ 4.5%, 900×560 at 84%/10%).
- **Frames:** 1 px `line-strong`. Signal plates are edged in `signal`.

**Light: hard offset shadows + engraved hairlines + sheen.**

- **Ground:** a 178° sheen `#eff1f0 → #e4e6e5 → #d9dcdc`, plus one 104° white streak (34%) and the 80 px grid in `#d8dbdb`.
- **Slabs:** hard offsets, ink @ 18%: 10 px (featured) and 6 px (beam, cards, sheets). Zero blur.
- **Engrave:** `0 1px 0 #ffffff` under the header, footer, level strip, hairline rules, scales and monumental type.
- **Frames:** 1.5 px graphite on every plate, and graphite edges on every signal fill. Signal is never unframed and never text off-band. The nav-current bar and current-station tick are graphite, not signal.
- **No lit edge in Light:** graphite band + slab carry the beam.

**Cut-first order (performance or reduced-transparency budgets):**

1. the Dark glow (the beam keeps its 2 px signal edge, unblurred)
2. the Light sheen (flat `#e4e6e5`; contrast then improves)
3. `drop-shadow` filters (replace with a pseudo-element slab: same geometry, no compositing layer per plate)
4. the structural grid

Engraves and chamfers stay. Motion is outside the token scope; the identity is complete with all motion off.

---

## 5. Open decisions for the user (5)

1. **Chamfer scale and the ADR port/socket split.** The prototype uses 8 chamfer sizes, and two components do the same job differently: the ADR *port* (50 px tall, chamfer 9) on Home and the ADR *socket* (60 px, chamfer 10) in Case study. → *Recommend:* 3 chamfers (6 / 10 / 16) and one `adr-port` (56 px, chamfer 10). This means the CTA 12 → 10 and the featured platform 18 → 16.
2. **Body size: 16 vs 17 px.** Secondary text drifts across 16 / 16.5 / 17 (rationale, card text, pairs, notices). → *Recommend:* `body` 16 px / 1.5 and `body-long` 17 → 18 px / 1.65. Reading text stays clearly larger than supporting text. The case-study role/problem pairs drop from 17 to 16.
3. **Signal across themes.** Dark `#ffc21a` (+ a text tone `#ffc94a`) vs Light `#f7b81b` (ΔE00 2.7: visible only side by side). → *Recommend:*
   - keep per-theme fill values under one `signal` role (the lighting-condition shift)
   - collapse Dark's `#ffc94a` into `#ffc21a` (still ≥ 10:1)
   - share `signal-ink` `#120d02`
4. **Mono label floor.** Mono labels use 9, 9.5, 10, 10.5, 11 and 11.5 px with 5 letter-spacings. 9 px uppercase mono at 87.5% width is weak, especially in Ukrainian. → *Recommend:* two steps, 10.5 px (`label-mono`, .12em) and 9.5 px (`label-mono-sm`, .10em, dense contexts only). Retire 9 px.
5. **Wide viewports (> 1280).** The prototype only renders 1280 frames, so behaviour beyond that is undefined. → *Recommend:*
   - bands, beam, tick rules and grid run full-bleed
   - content caps at `page-max` 1280 (1184 + 2 × 48 gutters)
   - the hero name stops growing at 148 px

   The desktop compact sticky header (56 px) is also unrendered. Treat it as an assumption to validate in page patterns.

---

## 6. Milestone note

The Technical MVP needs theme-ready tokens and a basic working interface: no final themes, no toggle, no decorative motion.

**MVP set:**

- **CSS custom properties named by the unprefixed roles** (`--color-surface`, `--color-signal`, `--font-…`, `--space-…`, `--chamfer-…`). The prefix lives only in the token source and maps into a theme scope.
- **All 20 colour roles,** filled with **one theme's values** (recommend Dark, the night set: its frames are 1 px and it needs no extra width token). Plus:
  - every typography role
  - the spacing scale and layout dimensions
  - the 3 chamfers
  - `borderWidth` hairline / frame / indicator / focus
- **Left out:** all effect tokens (glow, wash, grid, sheen, engrave, slabs) and `prefers-color-scheme` / toggle wiring.

**Launch:**

- adds a second scope (`[data-theme="light"]`) that redefines the same 20 roles plus `--border-frame: 1.5px`
- adds the effects in reverse cut order (grid → slabs → sheen/engrave → glow)
- adds the toggle

No component references change, so nothing is renamed. One MVP guard: components must already use `signal-edge` and `frame`, never `signal` or `line-strong`, for edges. Otherwise Light's graphite framing would need component edits at Launch.
