# Key validation (public): real-font measurements

> Validation harness. The values are samples, not content. Every name, role, organization and date comes from the V2 placeholder samples. Rows marked *stress* use V2 wording that was extended to load the layout ("stress test, not content").

- **Harness:** `.working/key-validation-public.html`
- **Run:** headless Chrome 156 (`--headless=new`) driven over CDP. The script waits for `document.fonts.ready`, then for explicit `document.fonts.load()` calls on Cyrillic probe text, before it measures anything.
- **CSS:** lifted rule-for-rule from V2 (`direction-cxd-engineered-megastructure.html`). The only changes are the approved token deltas:
  - T4: label-mono 11px / label-mono-sm 10px
  - chamfers 6 / 10 / 16
  - Dark frame set to line-strong
  - hero letter-spacing −0.01em
  - P1 readout fields
- **Breakpoints:** each frame is an inline-size container, so P2 and the 320 fit rules run as `@container` rules at the frame width.

## Fonts confirmed loaded

12 FontFace entries had status `loaded`:

- Fira Sans 400 and 600
- Fira Sans Extra Condensed 800
- Martian Mono variable (wght 400–600, wdth 75–112.5%)

Each family loaded its latin, cyrillic (U+400–45F) and cyrillic-ext subsets. `document.fonts.check()` returned true with Cyrillic text (`МАКСИМ ЧЕРНЕНКО ґєї`) for all five probes: FSEC 800, FS 400, FS 600, MM 500 and MM 600.

Status key: **PASS**; **TIGHT** = passes with less than 8px margin; **FAIL**.

## Case 1: 320 / 360 Ukrainian full header, level nav, readout labels at 11px

| Item | 320 UK | 360 UK | Status |
|---|---|---|---|
| Row 1 (identity + Контакти): slack | 15.0px (273 / 288) | 15.9px | PASS |
| Row 2 (Роботи, Профіль, EN, theme): slack | 36.0px (280 / 316) | 64.0px | PASS |
| Level nav `‹ L2 Portfolio CMS \| L3 Кейс` (V2) at 11px / .12em: list width, slack | 243 / 288 → **41px** | 81px | PASS |
| Level nav `‹ L0 Головна \| L1 Роботи` (V2) | 209 → 75px | 115px | PASS |
| Level nav *stress*: `‹ L1 Роботи \| L2 Fintech frontend platform` (V2 sample project title) | 361.4 → **−77.4px** | −37.4px | **FAIL** |
| The same stress label with the fix candidate (current label may wrap) | 2 lines, nav 42.6px, fits | 2 lines, fits | PASS |
| Bay header: tab "Показники профілю" 11px/600 + "Profile" echo 10px | 249.3px; scale keeps 69.8px | scale keeps 109.8px | PASS |
| Readout keys at 11px: wrap / overflow | 0 / 0 | 0 / 0 | PASS |
| Frame horizontal overflow (stress nav excluded; reported above) | 0 | 0 | PASS |

The prior assumption ("about 79px slack") was measured at the old 9.5px / .10em. At the T4 size of 11px / .12em, the V2 labels keep 41px at 320. That still fits.

**Fix: level-nav label wrapping rule.**

- **Problem:** a longer project title overflows at 320 and at 360.
- **Rule:** in the compact level nav, the parent link stays on one line. The current-level label may wrap to a second line, and the strip grows from 34px to about 43px. The ruler texture shrinks to zero first.
- **Never:** no truncation and no ellipsis. The current level is the page's location, and it must stay readable.
- **Status:** validated in frames 1a and 1b, row 4.

## Case 2: Desktop hero name, fit-to-width on one line, cap 148px

The measure is 1184px: page-max 1280 including the 48px gutters, per tokens-draft §5.

| Locale | Width at 100px | Fit at 1184 | Applied | Rendered width / slack | Reaches cap? | One-line fit coefficient | Status |
|---|---|---|---|---|---|---|---|
| UK "МАКСИМ ЧЕРНЕНКО", 1280 | 753.1px | 157.2px | 148px | 1114.6px / **69.4px** | yes, from viewport ≈1211 | 0.1328·(vw−96) = 13.28vw − 12.7px | PASS |
| UK, 1440 | same | same | 148px | 1114.6px / 69.4px | yes | n/a | PASS |
| EN "MAKSYM CHERNENKO", 1280 | 799.4px | 148.1px | 148px | 1183.1px / **0.9px** | yes, from viewport ≈1279 | 0.1251·(vw−96) = 12.51vw − 12.0px | TIGHT |
| EN, 1440 | same | same | 148px | 1183.1px / 0.9px | yes | n/a | TIGHT |

- **If page-max meant a 1280px content width:** at 1440 the measure would be 1280. Both locales would still be capped at 148: UK slack 165px, EN slack 96px.
- **Full desktop header, incidental check:** 1280 UK keeps 430px free. Nothing is clipped.

### Stacked two-line form

The widest line sets the size: ЧЕРНЕНКО in Ukrainian, CHERNENKO in English. The token formula is 21.8vw − 7px.

| Width | Measure | UK fit | UK at token size (slack) | EN fit | EN at token size (slack) |
|---|---|---|---|---|---|
| 360 | 328px | 81.7px | 71.5px → 287.2px (**40.8px**) PASS | 72.3px | 71.5px → 324.5px (**3.5px**) TIGHT |
| 320 | 288px | 71.7px | 62.8px → 252.3px (35.7px) PASS | 63.5px | 62.8px → 285.0px (**3.0px**) TIGHT |

Per-locale stacked coefficients:

- EN: 0.2204·(vw−32) = 22.04vw − 7.1px
- UK: 0.2489·(vw−32) = 24.89vw − 8.0px

**Spec adjustments for case 2:**

1. **Ukrainian reaches the cap.** At 148px it needs no smaller size and leaves 69px spare. A shared coefficient taken from the EN string is safe for UK, because UK is about 6% narrower. If fit is per locale (the token note already says "coefficients are per name string"), use:
   - one line: EN 12.51vw − 12.0px, UK 13.28vw − 12.7px, both `min(…, 148px)`
   - stacked: EN 22.04vw − 7.1px, UK 24.89vw − 8.0px, floor 62px
2. **Per-locale stacked fit makes the UK mobile name larger:** 81.7px at 360 and 71.7px at 320, against 71.5 and 62.8 for EN. If a visually equal name size across locales matters more than filling the width, keep the EN-derived formula for both locales. UK then under-fills by about 12% and stays safe.
3. **EN one-line fit is tight by design:** 0.9px at 1280.
   - **Fix:** fit to 99% of the measure. One line becomes EN 12.38vw − 11.9px (146.6px at 1280, cap reached at about 1291) and UK 13.15vw − 12.6px.
   - **Why:** a guess, not measured. Text may render slightly wider on other rendering engines or platforms. The stacked token (21.8vw − 7) already carries this 1% margin (EN slack 3px).

## Case 3: Desktop compact sticky header (56px) at 1280

The identity is surname only, as in V2. The bar height is 56px including a 1px border.

| Variant | Locale | Height | Controls (Contact / language / theme / Menu) | Nav targets | Free width | Fits down to viewport | Clipped / overflow | Status |
|---|---|---|---|---|---|---|---|---|
| A: direct (ЧЕРНЕНКО, Роботи, Профіль, Контакти, EN, theme) | EN | 56px | 44 / 44 / 44px | 55 / 55px | 595.1px | ≈685px | none / 0 | PASS |
| A | UK | 56px | 44 / 44 / 44px | 55 / 55px | 570.1px | ≈710px | none / 0 | PASS |
| B: H2 pattern (surname, Contact, Menu) | EN | 56px | 44 / 44px | n/a | 870.1px | ≈410px | none / 0 | PASS |
| B | UK | 56px | 44 / 44px | n/a | 869.2px | ≈411px | none / 0 | PASS |

**Spec adjustment:** V2 never defined the desktop compact contents. Variant A has room at every desktop width of 720px or more in both locales. That matches D4 (primary nav reachable directly) and IA wireframe frame 2.

- Use variant A on desktop.
- Keep the H2 Menu pattern for the mobile compact bar only.

## Case 4: Readout bay with long Ukrainian values (stress test, not content)

**Fields (P1):** Role, Primary expertise, Experience. V2's Vector and Languages cells were superseded by P1, so they are not used.

**Stress values:** extended from V2 wording, for example "Senior Frontend Engineer, розвиваюся у full-stack; однокористувацька CMS від початку до кінця".

**Layout rules used:**

- **≥1100:** `fit-content(300px) fit-content(300px) minmax(0,1fr)`
- **720–1099:** 2 equal cells, then the timeline at full width
- **<720:** stacked dl

**Gutter assumption:** 48px at 720 and wider, 16px below.

| Width | Layout (rows) | Cell widths | Value lines (role / expertise / experience) | Narrowest value column | Keys wrapped / overflowing | Values overflowing / ellipsis | Bay / frame overflow | Status |
|---|---|---|---|---|---|---|---|---|
| 1280 | one row (1) | 300 / 300 / 584px | 4 / 4 / 4 | 259px | 0 / 0 | 0 / 0 | 0 / 0 | PASS |
| 1100 | one row (1) | 300 / 300 / 404px | 4 / 4 / 5 | 259px | 0 / 0 | 0 / 0 | 0 / 0 | PASS |
| 1099 | two rows (2) | 501.5 / 501.5, then 1003px | 2 / 2 / 4 | 460.5px | 0 / 0 | 0 / 0 | 0 / 0 | PASS |
| 900 | two rows (2) | 402 / 402, then 804px | 3 / 3 / 4 | 361px | 0 / 0 | 0 / 0 | 0 / 0 | PASS |
| 720 | two rows (2) | 312 / 312, then 624px | 4 / 3 / 5 | 271px | 0 / 0 | 0 / 0 | 0 / 0 | PASS |
| 360 | stacked, key \| value | key column 152.5px | 6 / 6 / 9 | 163.5px | 0 / 0 | 0 / 0 | 0 / 0 | PASS (poor measure) |
| 320 | stacked, key \| value | key column 152.5px | 7 / 6 / **11** | **123.5px** | 0 / 0 | 0 / 0 | 0 / 0 | PASS on the rules, fails readability |
| 320 | stacked, key above value (fix candidate) | 288px | 3 / 3 / 5 | 288px | 0 / 0 | 0 / 0 | 0 / 0 | PASS |

The readout value size follows the token clamp: 18px at 1280, 17.43 at 1100, 16.77 at 900, 16.18 at 720, 15.5 at 360 and 15 at 320. Hyphenated compounds such as "дизайн-системи" break at the hyphen. Nothing is clipped.

Key text widths at label-mono 11px / .12em, measured:

| Key | Width | Key | Width |
|---|---|---|---|
| EN "Primary expertise" | 144.0px | UK "Основна експертиза" | 152.5px |
| EN "Experience · 2018 → present" | 228.2px | UK "Досвід · 2018 → дотепер" | 194.3px |
| EN "Profile readout" (bay tab) | 127.1px | UK "Показники профілю" (bay tab) | 144.0px |

**Spec adjustments for case 4:**

1. **Below 720, put each key above its value, in both locales.**
   - **Problem:** with the P1 field set, the longest key is about 144–153px. V2's fixed key column (84px, or 72px at 320) cannot hold it without wrapping. A content-sized key column leaves only 124px for values at 320, so the experience list runs to 11 lines.
   - **Rule:** each dt goes on its own line (label-mono 11px), and the dd spans the full row. This keeps "keys never wrap" with no per-locale exception. At 320 the value lines drop to 3 / 3 / 5.
2. **In the stacked form, the experience key is just "Досвід" / "Experience".** The date range moves into the textual list items. The ranged key ("Досвід · 2018 → дотепер", 194px) appears only at 720 and wider, above the timeline.
3. **Write the ≥1100 "content-based widths" rule down as:** key cells `fit-content(300px)` and timeline `minmax(0,1fr)`. At 1100 that leaves the timeline 404px; at 1280, 584px. Values wrap inside the 300px cap. The 720 and 1100 thresholds need no change.
