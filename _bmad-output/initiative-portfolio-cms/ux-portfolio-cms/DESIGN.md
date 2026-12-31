---
name: Portfolio CMS
status: final
created: 2026-11-03
updated: 2026-11-10
initiative: portfolio-cms
description: 'Engineered Megastructure: the portfolio of a senior frontend engineer drawn as one engineered structure (monumental signage type, chamfered industrial plates, measurement scales and readouts) in two equal lighting conditions, Dark (night) and Light (daylight); the single-user CMS shares the foundations in a calm, function-first register.'
colors:
  # Spec extension (theme-agnostic references): every role exists twice, with
  # symmetric dark-/light- prefixes. Components and EXPERIENCE.md reference the
  # UNPREFIXED role ({colors.surface}); the active theme supplies dark-* or light-*.
  # An explicitly prefixed reference ({colors.dark-band}) never follows the theme.
  # Both themes ship since story 17.1, on the public site and in the CMS.
  # --- Dark: night megastructure ---
  dark-surface: '#0b0d10'            # page ground
  dark-surface-raised: '#15191e'     # plates, readout bay, platforms, dialogs
  dark-surface-sunken: '#07090b'     # evidence board face, CMS inputs
  dark-surface-chrome: '#0f1215'     # header with its Menu and Contact sheets, compact sticky, footer, CMS nav, action bar
  dark-band: '#1c2128'               # title band, board header, Preview bar
  dark-band-ink: '#ebece8'           # text on band
  dark-ink: '#ebece8'
  dark-ink-muted: '#9da5ad'
  dark-line: '#252b32'               # decorative hairlines, minor ticks (no contrast duty)
  dark-line-strong: '#67727d'        # UI boundaries, major ticks, link underline on chrome
  dark-frame: '#67727d'              # plate / bay / board frames, rail spine, heavy rules
  dark-signal: '#ffc21a'             # amber fill: signal plates only; as text only on band
  dark-signal-ink: '#120d02'         # text on signal
  dark-signal-edge: '#ffc21a'        # edge of signal plates, nav-current bar, current-station tick
  dark-signal-text: '#ffc21a'        # signal as text off-band (Commercial, CMS warnings)
  dark-data: '#86dcec'               # links, readout values, ADR ids, connectors
  dark-focus: '#86dcec'
  dark-level-marker: '#ff5545'       # current-level marker only
  dark-label-personal: '#86dcec'
  dark-label-commercial: '#ffc21a'
  dark-error: '#ff5545'              # validation and failure text/outlines; always with words
  dark-grid-line: '#252b32'          # the structural grid only, mixed at 35% (CMS working screens 20%); decorative
  # --- Light: daylight megastructure ---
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
  light-focus: '#006d9c'             # bluer than `data`: the ring is never read as a frame (Owner, 2026-12-24)
  light-level-marker: '#c0281f'
  light-label-personal: '#0b5d66'
  light-label-commercial: '#7a4a00'
  light-error: '#c0281f'             # never on the sheen stop (4.27:1)
  light-grid-line: '#c2c7c8'         # the structural grid only: at 35% it paints light-grid; never a border or separator
  # --- Effect colours: Professional Launch only, cuttable, asymmetric by design ---
  # 8-digit hex = alpha. A role exists in both themes (story 17.2); the theme that
  # does not use an effect has it at alpha 0. `grid` is the painted grid, not a token.
  dark-lit-edge: '#ffc21a'
  dark-lit-glow: '#ffc21a6b'         # 42%
  dark-grid: '#13171c'
  dark-slab: '#13171c'
  dark-wash: '#86dcec0b'             # 4.5% radial wash
  dark-engrave: '#ffffff00'          # none
  dark-sheen-top: '#0b0d1000'        # none
  dark-sheen-bottom: '#0b0d1000'     # none
  light-lit-edge: '#1a1d2100'        # none
  light-lit-glow: '#1a1d2100'        # none
  light-wash: '#e4e6e500'            # none
  light-engrave: '#ffffff'           # 1px highlight under hairlines and monumental type
  light-grid: '#d8dbdb'
  light-slab: '#1214172e'            # ink @ 18%
  light-sheen-top: '#eff1f0'
  light-sheen-bottom: '#d9dcdc'
  # Derived, not tokens: link underline = data @ 50%; band ticks = band-ink @ 40% (major) / 20% (minor).
typography:
  # Families: display = 'Fira Sans Extra Condensed' 800 (static); text = 'Fira Sans'
  # 400/600; mono = 'Martian Mono' variable, wdth 87.5 (font-stretch: 87.5%), weights 500/600.
  # Spec extensions: `fluid` holds the clamp() for fluid roles (rem-based so text follows
  # the user's font size; px equivalents at a 16px root are the `fontSize` floor and the
  # clamp cap). `fontSizeDesktop` is a stepped size at the desktop/header breakpoint.
  # Font delivery (self-hosted or otherwise) is Architecture, under NFR-PRIV-1.
  display-hero:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 62px
    lineHeight: '0.82'
    letterSpacing: -0.01em
    fluid:
      oneLine: 'min(12vw - 0.72rem, 8.875rem)'
      stacked: 'max(3.875rem, 21.15vw - 0.423rem)'
    note: 'Homepage name only; uppercase. One size in every locale (2026-12-19), fitted to the English name, the widest at 1em, at 96% of the measure, floor 62px; the one-line size is capped at 142px, the stacked size is uncapped (EN 145px at 719). Two stacked lines below bp-medium, one line from it. Never nowrap: under zoom or text spacing it may break onto more lines instead of overflowing.'
  display-title:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 44px
    fluid: 'clamp(2.75rem, 1.556rem + 6.18vw, 6.5rem)'
    lineHeight: '1'
    letterSpacing: 0.01em
    note: 'uppercase; Case Study / page H1; 44–104px, 49px at 390 (Owner, 2026-12-30: smaller, looser and more open than the 56–120px at 0.82 before, for long Project and ADR titles). The line height keeps the marks of Й and Ї clear of the line above; lines are balanced. A nine-letter Ukrainian word (ДВОМОВНИЙ, about 5em) stays whole at 320'
  display-plate:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 32px
    fluid: 'clamp(2rem, 1.606rem + 1.74vw, 3rem)'
    lineHeight: '0.92'
    letterSpacing: 0.01em
    note: 'featured-project and Work row titles; 32–48px'
  display-numeral:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 48px
    fluid: 'clamp(3rem, 2.413rem + 2.61vw, 4.5rem)'
    lineHeight: '0.8'
    letterSpacing: 0em
    note: 'decision numbers (decorative order); 48–72px'
  heading-section:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 28px
    fluid: 'clamp(1.75rem, 1.606rem + 0.65vw, 2.125rem)'
    lineHeight: '0.9'
    letterSpacing: 0.02em
    note: 'uppercase; section headings, mobile menu items, CMS page H1; 28–34px'
  heading-band:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 19px
    fluid: 'clamp(1.1875rem, 1.056rem + 0.87vw, 1.75rem)'
    lineHeight: '1.05'
    letterSpacing: 0.02em
    note: 'uppercase; title-band statement; 19–28px'
  heading-item:
    fontFamily: Fira Sans
    fontWeight: '600'
    fontSize: 17px
    fontSizeDesktop: 18px
    lineHeight: '1.3'
    letterSpacing: 0em
    note: 'decision titles, outcomes, evidence items, notices, dialog titles'
  body-lede:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: 17px
    fluid: 'clamp(1.0625rem, 0.9375rem + 0.54vw, 1.375rem)'
    lineHeight: '1.45'
    letterSpacing: 0em
    note: 'hero intro, Case Study standfirst; 17–22px'
  body-long:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: 17px
    fluid: 'clamp(1.0625rem, 1.038rem + 0.109vw, 1.125rem)'
    lineHeight: '1.55'
    letterSpacing: 0em
    note: 'long-form reading text; Project rich text at reading-max (1040px, 2026-12-19), other long-form text at the 68ch measure; 17–18px fitted 360 → 1280; 1.55 for content-heavy Projects, Case Studies and ADRs (story 8.8); rich text spaces paragraphs 0.75em and list items 0.35em'
  body:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: 16px
    lineHeight: '1.5'
    letterSpacing: 0em
    note: 'UI body, secondary prose, rationale, menus, all CMS reading/editing text; 600 for control text and inline links (which are also underlined)'
  body-sm:
    fontFamily: Fira Sans
    fontWeight: '400'
    fontSize: 14px
    lineHeight: '1.3'
    letterSpacing: 0em
    note: 'timeline segments, footer links, captions, hints; 600 for emphasis'
  readout-value:
    fontFamily: Fira Sans
    fontWeight: '600'
    fontSize: 15px
    fluid: 'clamp(0.9375rem, 0.8625rem + 0.33vw, 1.125rem)'
    lineHeight: '1.25'
    letterSpacing: 0em
    note: 'always {colors.data}; 15–18px'
  nav:
    fontFamily: Fira Sans Extra Condensed
    fontWeight: '800'
    fontSize: 15px
    fontSizeDesktop: 17px
    lineHeight: '1'
    letterSpacing: 0.06em
    note: 'uppercase; nav links, header buttons, CTA, board title. 320px fit exception: Contact 14px / 0.03em'
  label-mono:
    fontFamily: Martian Mono
    fontWeight: '500'
    fontSize: 11px
    lineHeight: '1.3'
    letterSpacing: 0.12em
    note: 'wdth 87.5; uppercase; the floor for every meaning-bearing label (Evidence Labels, ADR ids, readout keys, level-nav codes incl. mobile, language availability markers, external marker, CMS state chips, tier tags, timestamps); 600 for tags, chips; may grow for Ukrainian, zoom or layout needs'
  label-mono-sm:
    fontFamily: Martian Mono
    fontWeight: '500'
    fontSize: 10px
    lineHeight: '1'
    letterSpacing: 0.1em
    note: 'wdth 87.5; uppercase; ONLY redundant/decorative micro-labels whose meaning exists elsewhere (dual-script echoes, tick/timeline scale numerals, RECORD key above an ADR id). Never for anything that carries meaning'
  code-mono:
    fontFamily: Martian Mono
    fontWeight: '500'
    fontSize: 12px
    lineHeight: '1.5'
    letterSpacing: 0.03em
    note: 'wdth 87.5; sentence case; ADR ids (600, data), Language Switch (600, 0.08em), evidence destinations, slugs and URLs in the CMS'
rounded:
  # border-radius is 0 everywhere. Corner geometry is the `chamfer` extension below.
  none: 0px
chamfer:
  # Spec extension. 45° corner cuts, NOT radii: plates cut top-left and bottom-right;
  # bands and bays cut bottom-right only. Inner fill offset = chamfer − border width (derived).
  sm: 6px    # tags, chips, rail squares, monogram, state chips
  md: 10px   # controls, buttons incl. CTA, ADR ports, outcome rows, notices, CMS fields and dialogs
  lg: 16px   # plates: featured platform, readout bay, title band, evidence board, commercial card
borderWidth:
  # Spec extension. `frame` resolves per theme like colours: {borderWidth.frame}.
  hairline: 1px
  dark-frame: 1px
  light-frame: 1.5px     # Light frames every plate and signal fill in graphite at 1.5
  rule: 2px              # heavy section rules, rail spine, Tier-2 body rule, checkbox edge
  indicator: 3px         # nav current bar, level marker, CMS banner edge
  dark-focus: 2px
  light-focus: 3px       # (Owner, 2026-12-24)
  focus-offset: 3px
  focus-offset-compact: 1px   # inside the compact header
spacing:
  # 4px base with 2px half-steps below 16. Every component height is a MINIMUM height.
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
  page-max: 1440px          # the one content-container cap: public site, Preview and CMS (story 8.8); bands and rules run full-bleed
  measure: 68ch             # body-long reading measure (≈ 680px at 18px)
  reading-max: 1040px       # Project rich-text blocks, code blocks included (2026-12-19); Technologies use the whole column
  module-max: 900px         # decisions, evidence board
  rail: 212px               # Case Study station rail; column gap {spacing.14}
  header-desktop: 72px
  header-mobile: 112px      # row 1 56 + row 2 56 (+1px border); row 2 was 48 until 2026-12-16
  header-compact-mobile: 52px
  header-compact-desktop: 56px   # validated in real fonts, EN and UK (see mockups/key-validation-public.md, case 3)
  level-strip: 34px         # grows (≈ 43px) when the current label wraps
  footer: 56px
  target: 44px              # every interactive control but the footer's links (32px)
  dark-slab-lg: 12px        # the slab's offset, right and down (effects.*-slab-*)
  dark-slab-sm: 8px
  light-slab-lg: 10px
  light-slab-sm: 6px
  tick-minor: 8px           # interval
  tick-major: 80px          # interval (= structural grid)
  tick-h-major: 9px
  tick-h-minor: 5px
  tick-h-compact: 6px       # band joint (major 6 / minor 3), edge rules
  bp-narrow: 320px          # breakpoints: test floor (reflow, UK header)
  bp-small: 360px           # FR-1 identity criterion
  bp-medium: 720px          # evidence board stacks, wires removed, readout key above value
  bp-wide: 1100px           # readout bay one row, EN/УКР pairs side by side
  bp-max: 1280px            # content cap
effects:
  # Spec extension. PROFESSIONAL LAUNCH ONLY, every entry cuttable without harming
  # layout or hierarchy. Not in the Technical MVP. Not used in the CMS.
  # Cut-first order: dark-glow → light-sheen → drop-shadow filters → structural grid.
  dark-slab-lg: '12px 12px 0 {colors.dark-slab}'
  dark-slab-sm: '8px 8px 0 {colors.dark-slab}'
  dark-glow: '0 0 12px {colors.dark-lit-glow}'
  light-slab-lg: '10px 10px 0 {colors.light-slab}'
  light-slab-sm: '6px 6px 0 {colors.light-slab}'
  light-engrave: '0 1px 0 {colors.light-engrave}'
  dark-lit-edge:
    border: '2px solid {colors.dark-lit-edge}'
    shadow: '{effects.dark-glow}'
  dark-wash:
    type: radial
    color: '{colors.dark-wash}'
    size: 900px 560px
    position: 84% 88px    # V2's 10% of its 880px frame; a page's own 10% would drift down with its length
  dark-grid:
    interval: '{spacing.tick-major}'
    color: '{colors.dark-grid}'
  light-grid:
    interval: '{spacing.tick-major}'
    color: '{colors.light-grid}'
  light-sheen:
    angle: 178deg
    stops: '{colors.light-sheen-top}, {colors.light-surface}, {colors.light-sheen-bottom}'
    note: 'plus one 104° white streak at 34%'
components:
  # Colour, borderWidth.frame and slab references are unprefixed and resolve per theme,
  # except where a component names dark-* explicitly (Preview bar).
  # `milestone: launch` marks a component or field that is Professional Launch only.
  # ---------- Public site ----------
  skip-link:
    button: '{components.button-secondary}'
    backgroundColor: '{colors.surface-raised}'
    focus: '{components.focus-ring}'
  header:
    backgroundColor: '{colors.surface-chrome}'
    textColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'
    dividerColor: '{colors.line}'
    typography: '{typography.nav}'
    minHeight: '{spacing.header-desktop}'
    minHeightMobile: '{spacing.header-mobile}'
    minHeightCompact: '{spacing.header-compact-desktop}'
    minHeightCompactMobile: '{spacing.header-compact-mobile}'
    compactMilestone: launch
    paddingInline: '{spacing.gutter-desktop}'
    currentIndicatorWidth: '{borderWidth.indicator}'
    currentIndicatorColor: '{colors.signal-edge}'
    identitySize: 25px
    identitySizeMobile: 20px
    identitySizeNarrow: 17.5px
    monogram: '{components.signal-plate}'
    monogramSize: '{spacing.8}'
    monogramSizeMobile: 28px
    monogramChamfer: '{chamfer.sm}'
  header-menu:
    backgroundColor: '{colors.surface-chrome}'
    borderColor: '{colors.line-strong}'
    rowDivider: '{colors.line}'
    itemTypography: '{typography.heading-section}'
    itemMinHeight: 60px
    settingRowMinHeight: '{spacing.16}'
    shadowMilestone: launch
  level-nav:
    backgroundColor: '{colors.surface}'
    textColor: '{colors.ink-muted}'
    linkColor: '{colors.ink}'
    linkUnderline: '{colors.line-strong}'
    separatorColor: '{colors.line-strong}'
    deeperSeparatorStyle: dashed
    deeperSeparatorColor: '{colors.line-strong}'
    deeperTextColor: '{colors.ink-muted}'
    markerColor: '{colors.level-marker}'
    markerWidth: '{borderWidth.indicator}'
    tickColor: '{colors.line}'
    typography: '{typography.label-mono}'
    minHeight: '{spacing.level-strip}'
  contact-disclosure:
    backgroundColor: '{colors.surface-chrome}'
    borderColor: '{colors.line-strong}'
    rowDivider: '{colors.line}'
    rowMinHeight: '{spacing.14}'
    identityTypography: '{typography.heading-item}'
    titleTypography: '{typography.body}'
    titleColor: '{colors.ink-muted}'
    keyTypography: '{typography.label-mono}'
    linkTypography: '{typography.body}'
    linkColor: '{colors.data}'
    closeTypography: '{typography.label-mono}'
    triggerExpanded: '{components.button-secondary.expandedBackground}'
    shadowMilestone: launch
  language-switch:
    backgroundColor: '{colors.surface-chrome}'
    textColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'
    typography: '{typography.code-mono}'
    chamfer: '{chamfer.md}'
    minHeight: '{spacing.target}'
    segmentMinWidth: '{spacing.target}'
    currentBackground: '{colors.ink}'
    currentTextColor: '{colors.surface}'
    otherTextColor: '{colors.ink-muted}'
  theme-switch:
    backgroundColor: '{colors.surface-chrome}'
    iconColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'
    pressedBackground: '{components.button-secondary.pressedBackground}'
    chamfer: '{chamfer.md}'
    size: '{spacing.target}'
    iconSize: 22px
    iconSizeTile: 18px
    milestone: launch
  signal-plate:
    backgroundColor: '{colors.signal}'
    textColor: '{colors.signal-ink}'
    borderColor: '{colors.signal-edge}'
    borderWidth: '{borderWidth.frame}'
    note: 'max 2 per viewport; the one exception is the Homepage featured CTA (see Components → Signal plate)'
  title-band:
    backgroundColor: '{colors.band}'
    textColor: '{colors.band-ink}'
    highlight: '{colors.signal}'
    typography: '{typography.heading-band}'
    minHeight: 66px
    chamfer: '{chamfer.lg}'
    tickHeight: '{spacing.tick-h-compact}'
    litEdge: '{effects.dark-lit-edge}'
    litEdgeMilestone: launch
    note: 'ticks in band-ink @ 40% / 20% (derived). Slim variant (Project pages): same band without readout bay, lit edge or hero name; page H1 in {typography.display-title}'
  readout-bay:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.lg}'
    headerMinHeight: '{spacing.level-strip}'
    tab: '{components.signal-plate}'
    labelTypography: '{typography.label-mono}'
    valueTypography: '{typography.readout-value}'
    valueColor: '{colors.data}'
    dividerColor: '{colors.line}'
    timelineSegment: '{typography.body-sm}'
    milestone: launch
    note: '≥ 1100: key cells fit-content(300px), timeline minmax(0,1fr). < 720: key above value'
  evidence-label:
    backgroundColor: '{colors.surface-raised}'
    personalColor: '{colors.label-personal}'
    commercialColor: '{colors.label-commercial}'
    illustrativeColor: '{colors.ink-muted}'
    illustrativeBorderStyle: dashed
    illustrativeBorderColor: '{colors.ink-muted}'
    typography: '{typography.label-mono}'
    fontWeight: '600'
    chamfer: '{chamfer.sm}'
    minHeight: '{spacing.6}'
    milestone: launch
  role-problem-pairs:
    ruleWidth: '{borderWidth.rule}'
    ruleColor: '{colors.frame}'
    dividerColor: '{colors.line}'
    keyTypography: '{typography.label-mono}'
    keyColor: '{colors.ink-muted}'
    valueTypography: '{typography.body-long}'
    valueColor: '{colors.ink}'
    milestone: launch
  decision-item:
    numeral: '{typography.display-numeral}'
    numeralColor: '{colors.ink}'
    titleTypography: '{typography.heading-item}'
    rationaleTypography: '{typography.body}'
    rationaleColor: '{colors.ink-muted}'
    ruleFirstWidth: '{borderWidth.rule}'
    ruleFirstColor: '{colors.frame}'
    ruleWidth: '{borderWidth.hairline}'
    ruleColor: '{colors.line}'
    wireColor: '{colors.line-strong}'
    nodeColor: '{colors.data}'
    highlightColor: '{colors.data}'
    milestone: launch
  adr-port:
    backgroundOnRaised: '{colors.surface}'
    backgroundOnGround: '{colors.surface-raised}'
    borderColor: '{colors.line-strong}'
    keyTypography: '{typography.label-mono-sm}'
    idTypography: '{typography.code-mono}'
    idColor: '{colors.data}'
    chamfer: '{chamfer.md}'
    minHeight: '{spacing.14}'
    emptyBorderStyle: dashed
    emptyBorderColor: '{colors.line-strong}'
    emptyTextColor: '{colors.ink-muted}'
    emptyChamfer: '{rounded.none}'
    milestone: launch
  outcome-row:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    chamfer: '{chamfer.md}'
    minHeight: '{spacing.14}'
    indexTypography: '{typography.code-mono}'
    textTypography: '{typography.heading-item}'
    milestone: launch
  evidence-board:
    backgroundColor: '{colors.surface-sunken}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.lg}'
    headerBackground: '{colors.band}'
    headerText: '{colors.band-ink}'
    headerTypography: '{typography.nav}'
    rowMinHeight: '{spacing.14}'
    rowDivider: '{colors.line}'
    itemTypography: '{typography.heading-item}'
    destinationTypography: '{typography.code-mono}'
    destinationColor: '{colors.ink-muted}'
    typeChipChamfer: '{chamfer.sm}'
    typeChipBorder: '{colors.line-strong}'
    typeChipTypography: '{typography.label-mono}'
    milestone: launch
  related-records:
    ruleWidth: '{borderWidth.rule}'
    ruleColor: '{colors.frame}'
    headingTypography: '{typography.heading-section}'
    rowDivider: '{colors.line}'
    rowMinHeight: '{spacing.target}'
    idTypography: '{typography.code-mono}'
    titleTypography: '{typography.heading-item}'
    linkColor: '{colors.data}'
  language-availability-indicator:
    boundaryBackground: '{colors.surface-raised}'
    boundaryBorder: '{colors.line-strong}'
    boundaryChamfer: '{chamfer.md}'
    plateBorderWidth: '{borderWidth.hairline}'
    plateBorderColor: '{colors.ink}'
    plateTypography: '{typography.label-mono}'
    textTypography: '{typography.heading-item}'
    englishBodyRuleWidth: '{borderWidth.rule}'
    englishBodyRuleColor: '{colors.line-strong}'
    linkTagBorderColor: '{colors.line-strong}'
    linkTagTypography: '{typography.label-mono}'
    linkTagColor: '{colors.ink-muted}'
  case-study-rail:
    stationSize: 30px
    stationBackground: '{colors.surface}'
    stationBorder: '{colors.line-strong}'
    stationText: '{colors.ink}'
    stationTypography: '{typography.label-mono}'
    stationChamfer: '{chamfer.sm}'
    current: '{components.signal-plate}'
    currentGlow: '{effects.dark-glow}'
    currentGlowMilestone: launch
    spineWidth: '{borderWidth.rule}'
    spineColor: '{colors.frame}'
    tickColor: '{colors.line}'
    titleColor: '{colors.ink-muted}'
    titleTypography: '{typography.body}'
    width: '{spacing.rail}'
    milestone: launch
  mobile-toc:
    stationSize: 26px
    stationTypography: '{typography.label-mono}'
    ruleWidth: '{borderWidth.hairline}'
    ruleColor: '{colors.line}'
    entryMinHeight: '{spacing.target}'
    currentLabelTypography: '{typography.body-sm}'
    milestone: launch
  commercial-statement:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.md}'
    typography: '{typography.body}'
    textColor: '{colors.ink}'
    milestone: launch
  work-row:
    ruleWidth: '{borderWidth.hairline}'
    ruleColor: '{colors.line}'
    periodTypography: '{typography.code-mono}'
    periodColor: '{colors.ink-muted}'
    titleTypography: '{typography.display-plate}'
    summaryTypography: '{typography.body}'
    summaryColor: '{colors.ink-muted}'
    availabilityTypography: '{typography.label-mono}'
  featured-platform:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.lg}'
    indexTypography: '{typography.display-numeral}'
    indexSize: 92px
    indexStrokeWidth: 1.5px
    indexStrokeColor: '{colors.line-strong}'
    titleTypography: '{typography.display-plate}'
    summaryTypography: '{typography.body}'
    summaryColor: '{colors.ink-muted}'
    cta: '{components.button-primary}'
    shadow: '{effects.slab-lg}'
    shadowMilestone: launch
    milestone: launch
  adr-decision-plate:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.lg}'
    typography: '{typography.body-long}'
    milestone: launch
  adr-sibling-nav:
    ruleWidth: '{borderWidth.rule}'
    ruleColor: '{colors.frame}'
    positionTypography: '{typography.label-mono}'
    linkTypography: '{typography.heading-item}'
    linkColor: '{colors.data}'
    milestone: launch
  external-marker:
    textColor: '{colors.ink-muted}'
    borderColor: '{colors.line-strong}'
    typography: '{typography.label-mono}'
    milestone: launch
  footer:
    backgroundColor: '{colors.surface-chrome}'
    borderColor: '{colors.line-strong}'
    tickHeight: '{spacing.tick-h-compact}'
    tickColor: '{colors.line}'
    linkTypography: '{typography.body-sm}'
    linkColor: '{colors.data}'
    minHeight: '{spacing.footer}'
    targetHeight: '{spacing.8}'
  focus-ring:
    color: '{colors.focus}'
    width: '{borderWidth.focus}'
    offset: '{borderWidth.focus-offset}'
    offsetCompact: '{borderWidth.focus-offset-compact}'
  tick-scale:
    minorColor: '{colors.line}'
    majorColor: '{colors.line-strong}'
    minorInterval: '{spacing.tick-minor}'
    majorInterval: '{spacing.tick-major}'
    majorHeight: '{spacing.tick-h-major}'
    minorHeight: '{spacing.tick-h-minor}'
  button-primary:
    backgroundColor: '{colors.signal}'
    textColor: '{colors.signal-ink}'
    borderColor: '{colors.signal-edge}'
    borderWidth: '{borderWidth.frame}'
    typography: '{typography.nav}'
    chamfer: '{chamfer.md}'
    minHeight: '{spacing.14}'
    minHeightCms: '{spacing.target}'
    paddingInline: '{spacing.5}'
    unavailableText: '{colors.ink-muted}'
    unavailableBorder: '{colors.line}'
  button-secondary:
    backgroundColor: transparent
    textColor: '{colors.ink}'
    borderColor: '{colors.line-strong}'
    borderWidth: '{borderWidth.hairline}'
    typography: '{typography.nav}'
    typographyCms: '{typography.body}'
    chamfer: '{chamfer.md}'
    minHeight: '{spacing.target}'
    expandedBackground: '{colors.ink}'
    expandedText: '{colors.surface}'
    pressedBackground: '{colors.ink}'
    pressedText: '{colors.surface}'
    unavailableText: '{colors.ink-muted}'
    unavailableBorder: '{colors.line}'
    note: 'transparent = shows the surface it sits on; CMS text weight 600'
  button-destructive:
    backgroundColor: transparent
    textColor: '{colors.error}'
    borderColor: '{colors.error}'
    borderWidth: '{borderWidth.hairline}'
    typography: '{typography.body}'
    chamfer: '{chamfer.md}'
    minHeight: '{spacing.target}'
    note: 'CMS dialog confirm buttons only; text weight 600'
  # ---------- CMS (calm register: no bands, ticks, wires, numerals, effects) ----------
  cms-nav:
    backgroundColor: '{colors.surface-chrome}'
    borderColor: '{colors.line-strong}'
    linkTypography: '{typography.body}'
    linkColor: '{colors.ink}'
    currentIndicatorWidth: '{borderWidth.indicator}'
    currentIndicatorColor: '{colors.ink}'
    currentBackground: '{colors.line}'   # at 60% over surface-chrome; hover at 25%
    itemMinHeight: '{spacing.target}'
  cms-list-table:
    headerTypography: '{typography.label-mono}'
    headerColor: '{colors.ink-muted}'
    rowDivider: '{colors.line}'
    rowMinHeight: '{spacing.14}'
    titleTypography: '{typography.body}'
    titleColor: '{colors.data}'
    metaTypography: '{typography.code-mono}'
  state-chip:
    typography: '{typography.label-mono}'
    fontWeight: '600'
    chamfer: '{chamfer.sm}'
    minHeight: '{spacing.6}'
    borderWidth: '{borderWidth.hairline}'
    borderColor: currentColor
    draft: '{colors.ink-muted}'
    published: '{colors.data}'
    pending: '{colors.signal-text}'
    unpublished: '{colors.ink-muted}'
    unpublishedBorderStyle: dashed
    updating: '{colors.ink}'          # Published, updating public site; Removal requested
    failed: '{colors.error}'          # Public site update failed; Removal failed
  state-explainer:
    summaryTypography: '{typography.body}'
    textTypography: '{typography.body}'
    borderWidth: '{borderWidth.hairline}'
    borderColor: '{colors.line}'
  state-block:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    chamfer: '{chamfer.md}'
    stateTypography: '{typography.heading-item}'
    explanationTypography: '{typography.body}'
    metaTypography: '{typography.code-mono}'
  action-bar:
    backgroundColor: '{colors.surface-chrome}'
    borderColor: '{colors.line-strong}'
    minHeight: '{spacing.16}'
    primary: '{components.button-primary}'
    secondary: '{components.button-secondary}'
    statusTypography: '{typography.body}'
  cms-field:
    labelTypography: '{typography.body}'
    requirementTypography: '{typography.body-sm}'
    tierTagTypography: '{typography.label-mono}'
    tierTagColor: '{colors.ink-muted}'
    tierTagBorder: '{colors.line-strong}'
    tierTagChamfer: '{chamfer.sm}'
    hintTypography: '{typography.body-sm}'
    hintColor: '{colors.ink-muted}'
    inputBackground: '{colors.surface-sunken}'
    inputBorder: '{colors.line-strong}'
    inputText: '{typography.body}'
    inputChamfer: '{chamfer.md}'
    inputMinHeight: '{spacing.target}'
    errorColor: '{colors.error}'
    errorBorderWidth: '{borderWidth.hairline}'
    errorBorderColor: '{colors.error}'
    errorTypography: '{typography.body}'
  field-pair:
    gap: '{spacing.6}'
    localeTypography: '{typography.label-mono}'
    missingNoteTypography: '{typography.body-sm}'
    missingNoteColor: '{colors.signal-text}'
  checkbox:
    boxSize: 22px
    boxBorderWidth: '{borderWidth.rule}'
    boxBorderColor: '{colors.line-strong}'
    boxBackground: '{colors.surface-sunken}'
    checkedBackground: '{colors.ink}'
    checkedMark: '{colors.surface}'
    rowMinHeight: '{spacing.target}'
    labelTypography: '{typography.body}'
    statusTypography: '{typography.body-sm}'
    statusColor: '{colors.ink-muted}'
  slug-field:
    field: '{components.cms-field}'
    urlTypography: '{typography.code-mono}'
    urlColor: '{colors.ink-muted}'
    milestone: launch
  employer-disclosure-field:
    field: '{components.cms-field}'
    choice: '{components.checkbox}'
    consequenceTypography: '{typography.body-sm}'
    consequenceColor: '{colors.ink-muted}'
    milestone: launch
  media-field:
    previewBorder: '{colors.line-strong}'
    choiceTypography: '{typography.body}'
    usageTypography: '{typography.body-sm}'
    milestone: launch
  linked-content:
    ruleWidth: '{borderWidth.hairline}'
    ruleColor: '{colors.line}'
    titleTypography: '{typography.heading-item}'
    stateChip: '{components.state-chip}'
    milestone: launch
  item-actions:
    ruleWidth: '{borderWidth.rule}'
    ruleColor: '{colors.frame}'
    consequenceTypography: '{typography.body}'
    consequenceColor: '{colors.ink-muted}'
    button: '{components.button-secondary}'
  error-summary:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.error}'
    edgeWidth: '{borderWidth.indicator}'
    edgeColor: '{colors.error}'
    chamfer: '{chamfer.md}'
    titleTypography: '{typography.heading-item}'
    linkColor: '{colors.data}'
  cms-banner:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.line-strong}'
    edgeWidth: '{borderWidth.indicator}'
    edgeError: '{colors.error}'
    edgeWarning: '{colors.signal-text}'
    edgeInfo: '{colors.data}'
    chamfer: '{chamfer.md}'
    textTypography: '{typography.body}'
  dialog:
    backgroundColor: '{colors.surface-raised}'
    borderColor: '{colors.frame}'
    borderWidth: '{borderWidth.frame}'
    chamfer: '{chamfer.md}'
    titleTypography: '{typography.heading-item}'
    bodyTypography: '{typography.body}'
    backdropColor: '{colors.surface}'
    backdropOpacity: 0.8
    confirmDestructive: '{components.button-destructive}'
    confirmPublish: '{components.button-primary}'
  publish-review:
    container: '{components.dialog}'
    sheetBelow: '{spacing.bp-medium}'
    sectionRuleWidth: '{borderWidth.hairline}'
    sectionRuleColor: '{colors.line}'
    warningText: '{colors.signal-text}'
  nda-checklist:
    item: '{components.checkbox}'
    rowMinHeight: '{spacing.target}'
    rowDivider: '{colors.line}'
    itemTypography: '{typography.body}'
    progressTypography: '{typography.label-mono}'
    remainingColor: '{colors.signal-text}'
    milestone: launch
  preview-bar:
    # Always CMS Dark values, whatever theme is previewed.
    backgroundColor: '{colors.dark-band}'
    textColor: '{colors.dark-band-ink}'
    borderColor: '{colors.dark-line-strong}'
    focusColor: '{colors.dark-focus}'
    labelTypography: '{typography.label-mono}'
    minHeight: '{spacing.12}'
    button: '{components.button-secondary}'
    buttonText: '{colors.dark-ink}'
    buttonBorder: '{colors.dark-line-strong}'
    pressedBackground: '{colors.dark-ink}'
    pressedText: '{colors.dark-surface}'
---

# Portfolio CMS: Design

The visual contract for the public portfolio and its single-user CMS. Behaviour, states, flows and copy live in [EXPERIENCE.md](EXPERIENCE.md). The approved visual reference is the Engineered Megastructure V2 prototype, [`mockups/engineered-megastructure-v2.html`](mockups/engineered-megastructure-v2.html) (V2 frames are cited by name below). The CMS key screens and the real-font validation are listed under [Components](#components). These are visual references, not production code, and **this spine wins on any conflict with a mock or wireframe.** Their sample values (hero copy, Profile data, primary-expertise wording, timeline, outcomes, decision titles, ADR ids and titles, evidence rows and destinations) are placeholders: they are content, not UX, and must be replaced by true published data. Decision history lives in [`.memlog.md`](.memlog.md).

**Change note (2026-11-07, approved by the Owner):** UX-H3 only. The evidence board has Owner-authored rows only: the ADR evidence row treatment (`evidence-board.adrRowIndicator`, `adrRowColor`, the 3px `data` inset and connector stub) and the decision-to-evidence `data` bus are removed. A later consistency fix the same day aligned the State chip with the visibility and removal statuses that replace Publishing… and Publish failed (token `state-chip.updating` replaces `publishing`). Nothing else in the visual contract changed; behaviour changes of the same Update are in EXPERIENCE.md.

**Change note (2026-11-10, story 6.10, Owner Decision 3):** with the self-hosted fonts shipped, the hero is fitted to 96% of the measure with a 142px one-line cap (was 99% and 148px), the `display-hero.fluid` tokens follow, the font-file count is four, and the header and hero switch points are confirmed at `bp-medium` for English (Typography, Layout & Spacing).

**Change note (2026-12-24, story 17.2):** the Launch effects, the compact header and its Menu, one table of interactive states for both apps, and type sizes that follow the reader's font size. The Homepage's opening animation (M2) is left out by Owner decision D2. What V2 has and the site does not is listed under [Known drift from V2](#known-drift-from-v2).

## Brand & Style

An experienced engineer making deliberate technical and design decisions, shown as one engineered digital megastructure. The site should feel like a structure you can read rather than a landing page you scroll past: monumental signage type set into industrial plates, measurement scales running along every edge, readouts that report real professional facts, and a visible chain from claim to decision to ADR to evidence.

The direction is a deliberate C × D hybrid with equal weight. From *Instrument* it takes functional HUD readouts with meaningful information, disciplined hierarchy and precise linework. From *Megastructure* it takes bold display type, unconventional editorial composition, architectural geometry and signage. The cyberpunk lineage stays clearly recognisable, and it is carried by composition, typography, geometry, hierarchy and precision rather than by glow, haze or noise. Professional, never gamer or junior: an Engineering Manager should read *precision, depth, confidence, originality, premium craftsmanship*, and never *a flashy cyberpunk landing page compensating for a lack of serious engineering experience*.

Intensity is tiered:

| Surface | Intensity | Register |
|---|---|---|
| Homepage hero | about 4/5 | Monumental name, full-bleed title band, readout docked in a bay, one lit edge (Dark) |
| Project, Case Study, Public ADR, Profile | about 3/5 | Same identity; reading, hierarchy and evidence come first |
| CMS | calm | Function-first, far less expressive (see *CMS visual register*) |

Dark and Light are two equally developed lighting conditions of one design world, never an inverted pair. **Dark** is night: layered tonal planes, controlled amber and cyan, one lit edge. **Light** is daylight: concrete and anodised-aluminium surfaces, graphite type and framing, hard offset shadows, engraved hairlines, controlled amber. The identity is complete with every animation and every effect off.

## Colors

Twenty semantic roles per theme plus `error`. Components name roles, never hex values, so the Technical MVP can ship one theme (Dark) and Launch can add Light without renaming anything. V2 frames: *02 hero dark 1280*, *03 hero light 1280*, *07c focus dark*, *07d focus light*.

| Role | Dark | Light | Job | Not for |
|---|---|---|---|---|
| `surface` | `#0b0d10` | `#e4e6e5` | Page ground | — |
| `surface-raised` | `#15191e` | `#f7f7f5` | Plates, readout bay, dialogs | — |
| `surface-sunken` | `#07090b` | `#f2f3f1` | Evidence board face, CMS inputs, checkbox box | In Light it is lighter than the ground (an inset face) |
| `surface-chrome` | `#0f1215` | `#f2f3f1` | Header with its Menu and Contact sheets, compact sticky, footer, CMS nav, action bar | — |
| `band` / `band-ink` | `#1c2128` / `#ebece8` | `#1a1d21` / `#f2f3f1` | Title band, board header; Preview bar (Dark values only) | Light `ink-muted` on band (1.92:1) |
| `ink` / `ink-muted` | `#ebece8` / `#9da5ad` | `#121417` / `#454b52` | Text; muted for labels, rationale, destinations | — |
| `line` | `#252b32` | `#a8adb1` | Decorative hairlines, minor ticks, unavailable-control edge | Anything that must be seen (no contrast duty) |
| `line-strong` | `#67727d` | `#5c656e` | UI boundaries, major ticks, control edges | Edges of signal plates (use `signal-edge`) |
| `frame` | `#67727d` | `#1a1d21` | Plate, bay and board frames, rail spine, heavy rules | — |
| `signal` | `#ffc21a` | `#f7b81b` | Amber fill on signal plates; as text only on `band` | Text off-band, decoration, state badges |
| `signal-ink` | `#120d02` | `#120d02` | Text on signal | — |
| `signal-edge` | `#ffc21a` | `#1a1d21` | Edge of every signal fill, public nav-current bar, current-station tick | — |
| `signal-text` | `#ffc21a` | `#7a4a00` | Signal as text off-band: Commercial, CMS warnings | Fills |
| `data` | `#86dcec` | `#0b5d66` | Links, readout values, ADR ids, connectors | Body text |
| `focus` | `#86dcec` | `#006d9c` | Focus ring | — |
| `level-marker` | `#ff5545` | `#c0281f` | Current-level marker in the level nav only | Errors (use `error`) |
| `label-personal` / `label-commercial` | `#86dcec` / `#ffc21a` | `#0b5d66` / `#7a4a00` | Evidence Label chip text and outline | — |
| `error` | `#ff5545` | `#c0281f` | Validation and failure text, error outlines, destructive dialog buttons | Decoration; never colour-only |

Rules:

- **Signal** is the one chromatic accent. In Light, every signal fill is framed by graphite `signal-edge` (the fill is 1.29:1 against the ground). The nav-current bar and current-station tick are graphite in Light.
- **Edges** always use `signal-edge` and `frame`, never `signal` or `line-strong`, so Light's graphite framing needs no component edits at Launch.
- **Error** shares hex values with `level-marker` but is a distinct role. It always travels with descriptive text. There is no success or warning role: *Live* uses text and `data`; warnings use `signal-text`.
- **Links in text** are always underlined (`data` at 50%), never hover-only: `data` against `ink` is 1.31:1 (Dark) and 2.44:1 (Light), so colour alone cannot identify a link. Only standalone navigation (nav cells, buttons, ADR ports, table title cells, footer links) may drop the underline.
- **Nothing focusable on `band`** unless its text and focus ring use `band-ink`-level contrast. In practice the only focusable content on a band is the Preview bar, which always uses the Dark values (`dark-band`, `dark-band-ink`, `dark-line-strong`, `dark-focus`) whatever theme is previewed. Light `ink` on Light `band` is 1.09:1, `line-strong` 2.85:1, `focus` 2.23:1: all fail.
- **Effect colours** (`lit-edge`, `lit-glow`, `slab`, `wash`, `engrave`, `sheen-*`; `grid` is the painted grid, not a role) are Launch-only and cuttable. Each is a role in both themes, at alpha 0 in the theme that does not use it, so a component names it without knowing the theme (story 17.2).

### Contrast targets (load-bearing pairs)

Scripted WCAG 2.x ratios from the hex values above. Text needs 4.5:1; UI boundaries, graphics and focus need 3:1. Text grounds use the worst case: Dark radial-wash peak `#11161a`, Light sheen-bottom `#d9dcdc`.

| Pair | Dark | Light |
|---|---|---|
| `ink` on ground / raised / sunken / chrome | 15.34 / 14.87 / 16.81 / 15.83 | 13.37 / 17.20 / 16.58 / 16.58 |
| `ink-muted` on ground / raised | 7.30 / 7.08 | 6.39 / 8.22 |
| `band-ink` on `band` | 13.64 | 15.19 |
| `line-strong` / `focus` on `band` (Preview bar) | 3.30 / 10.38 | 2.85 / 2.23, **fail**: nothing focusable on Light band |
| `signal` as text on `band` | 10.01 | 9.53 |
| `data` on ground / raised | 11.67 / 11.32 | 5.49 / 7.06 |
| `data` on chrome / sunken | 12.04 / 12.79 | 6.81 / 6.81 |
| `focus` on chrome / sunken | 12.04 / 12.79 | 5.14 / 5.14 |
| `signal-text` on raised / ground | 10.91 / 11.26 | 6.97 / 5.42 (weakest text pair) |
| `signal-ink` on `signal` | 11.98 | 10.91 |
| `line-strong` on ground / raised | 3.71 / 3.60 | 4.30 / 5.53 |
| `line-strong` on chrome / sunken | 3.83 / 4.06 | 5.33 / 5.33 |
| `frame` on ground | 3.71 | 12.26 |
| `focus` on ground / raised | 11.67 / 11.32 | 4.15 / 5.34 |
| `level-marker` on `surface` | 6.15 | 4.70 (4.27 on the sheen stop; passes 3:1) |
| `error` on surfaces | 5.58–6.15 on every Dark surface | 4.70–5.49 on non-sheen surfaces; **fails at 4.27 on the sheen stop**, so never place error text on the Light sheen ground (the CMS never uses it) |

No AA failure remains on any text, UI or focus pair in use. **Token contrast is not WCAG conformance:** components, states, keyboard use, zoom and responsive behaviour still need testing (NFR-A11Y-3).

## Typography

Three families, four self-hosted files (one per face: Fira Sans Extra Condensed 800, Fira Sans 400 and 600, Martian Mono 500–600 at width 87.5), all with standard Ukrainian Cyrillic. Font delivery is an Architecture decision under NFR-PRIV-1, settled by the font verdict (6.11) and shipped in 6.10; the prototypes load Google Fonts only for review.

- **Fira Sans Extra Condensed 800** for display, headings, nav and buttons: the signage voice.
- **Fira Sans 400/600** for reading, UI and the whole CMS editing surface.
- **Martian Mono** (variable, width 87.5%, weights 500/600) for labels, ids, metadata and codes: the instrument voice.

| Role | Size | Use |
|---|---|---|
| `display-hero` | 62px floor; one line capped at 142px, stacked uncapped (EN 145px at 719); fit-to-width per locale | Homepage name only |
| `display-title` | 44–104px | Case Study and page H1 |
| `display-plate` | 32–48px | Featured-project and Work row titles |
| `display-numeral` | 48–72px | Decision numbers (decorative order) |
| `heading-section` | 28–34px | Section headings, mobile menu items, CMS page H1 |
| `heading-band` | 19–28px | Title-band statement |
| `heading-item` | 17 / 18px (stepped) | Decision titles, outcomes, evidence items, notices, dialog titles |
| `body-lede` | 17–22px | Hero intro, Case Study standfirst |
| `body-long` | 17–18px / 1.65 | Long-form reading: Project rich text at `reading-max` (1040px), otherwise measure 68ch |
| `body` | 16px / 1.5 | UI body, rationale, menus, all CMS text |
| `body-sm` | 14px | Timeline segments, footer links, captions, hints |
| `readout-value` | 15–18px | Readout values, always `data` |
| `nav` | 15 / 17px (stepped) | Nav links, header buttons, CTA, board title |
| `label-mono` | 11px | Every label that carries meaning |
| `label-mono-sm` | 10px | Decorative or redundant micro-labels only |
| `code-mono` | 12px | ADR ids, Language Switch, destinations, slugs |

Rules:

- **Hierarchy:** reading > supporting > metadata > display. Comfort beats density.
- **Uppercase** belongs to display, nav and mono labels. Long-form text is never set in all caps.
- **Mono floor:** anything meaningful in mono is at least 11px. Ten pixels only when the same meaning exists elsewhere. Sizes may grow, or layouts change, for Ukrainian, zoom or narrow widths; no new roles are added for that.
- **Cyrillic is not enough:** letterforms must be standard Ukrainian forms. Verify д, т, в, ж, к, Д, Л. Fonts that default to Bulgarian-style Cyrillic (Sofia Sans) are banned.
- **Every size follows the user's font-size setting** (story 17.2): the px sizes here are the design's, at a 16px root; the token generator writes them in rem, and `fluid` fields are rem-based; vw-only sizing is not allowed. Where a layout is chosen by the room its text needs (the header, the decisions, the evidence board, the featured platforms, the section row), the switch is a container width in rem, so text at 200% takes the narrower layout instead of being squeezed.
- **Hero fit:** one size in every locale (2026-12-19, Owner-requested): the English name, the widest at 1em on both lines, is fitted, and the Ukrainian name sets at the same size and line height, so switching locale keeps the hero's scale and block height (it had its own fit, about 13% larger on a phone, until then). Fitted to 96% of the measure (1184px at 1280), floor 62px; the one-line size is capped at 142px, the stacked size is uncapped (145px at 719). The fit was 99% with a 148px cap until 6.10; measured in the self-hosted fonts (Chromium, Firefox and WebKit agree within 0.1px), that left 0.9px spare for English at the cap and 3px at 320, and a classic 15–17px desktop scrollbar (which `vw` does not subtract) wrapped the one-line name at 720–1280 (simulated in Chromium) and, by calculation, would split the stacked surname in desktop windows below 720. Widths at 1em: "MAKSYM CHERNENKO" 7.994, "CHERNENKO" 4.538, "МАКСИМ ЧЕРНЕНКО" 7.531, "ЧЕРНЕНКО" 4.017. English now leaves 25px spare at 720, 49px at 1280 (142px), 6.6px at 320 (the 62px floor) and 13px at 360 (69.4px); the Ukrainian name, narrower, leaves more. The hero is never `nowrap`.
- **The CMS** uses `body` for everything, `heading-section` for the page H1 only, and mono at 11px or more for metadata only.

## Layout & Spacing

A 4px base scale from `{spacing.1}` (4px) to `{spacing.16}` (64px), with 2px half-steps below 16px. Optical one-pixel nudges are allowed inside components only. Every component height in this spine is a **minimum**: text containers never use `overflow: hidden` and grow under zoom and text spacing (1.4.12). Literal sizes with no scale step (60px menu rows, 66px band, 30/26px stations, 18px icon, 22px checkbox box, 92px numeral) are component-intrinsic.

| Breakpoint | Layout change |
|---|---|
| 320 (`bp-narrow`) | Test floor: reflow without loss, Ukrainian header fit, readout stacked |
| 360 (`bp-small`) | Name and role visible in the first viewport (FR-1) |
| < 720 (`bp-medium`) | Evidence board stacks into rows (the CMS list table does once the list itself is narrower than 900px); decision wires removed, ADR port sits under the rationale; readout key above value; Publish Review becomes a full-screen sheet |
| 720–1100 | Readout bay in two rows (cells, then a full-width timeline) |
| ≥ 1100 (`bp-wide`) | Readout bay in one row (key cells `fit-content(300px)`, timeline `minmax(0,1fr)`); EN/УКР field pairs side by side |
| 1280 (`bp-max`) | Content grows to `page-max` (1440px, reached at 1440; story 8.8); bands, rules and grid keep running full-bleed; hero name stops at 142px. CMS: the nav becomes a left column (below it, a top bar and full-width content) |

- **Gutters:** `{spacing.gutter-mobile}` and `{spacing.gutter-desktop}`.
- **Measures:** long-form `{spacing.measure}`, Project rich text `{spacing.reading-max}` (each text block capped, the flow not, so later diagrams and images can take the whole column); decision and evidence modules `{spacing.module-max}`; Case Study rail `{spacing.rail}` with a `{spacing.14}` column gap.
- **Structure:** the shared motif is a measurement scale with an 8px minor and 80px major interval, the same 80px as the structural grid. The hero composition is not a two-column layout: the name runs full width, and the readout is docked into the title band.
- **Switch points (measured in the self-hosted fonts, EN and UK, in three engines):** the hero (stacked ↔ one line) switches at `bp-medium` (720): one line at 74.9px from it, two whole-word lines below. The stacked size grows to 145px at 719, so the hero changes scale sharply at the switch; each side fits. The header (two rows ↔ one row) has its own, a header 54rem wide (864px; 52rem until the EN / УКР control of story 19.2): from 720 to there the one-row header had wrapped the Owner's name. The name keeps to one line at every width from 320. The section navigation is a rail from `bp-wide`, a row below it.

## Elevation & Depth

Depth comes from tone and geometry, never from blur.

- **Dark:** tonal steps `surface-sunken` < `surface` < `surface-chrome` < `surface-raised` < `band`. Plates sit on solid offset slabs (`{effects.dark-slab-lg}`, `{effects.dark-slab-sm}`). **One glow per viewport:** the 2px lit edge on the Homepage title band *or* the current rail station on a Case Study (the rail only, not the mobile row), never both in one viewport and never on text or controls.
- **Light:** hard offset slabs at ink 18% (`{effects.light-slab-lg}`, `{effects.light-slab-sm}`), engraved 1px highlights (`{effects.light-engrave}`) under the header, footer edge, level nav, 2px `frame` rules, tick scales and the hero name, 1.5px graphite frames on every plate. No lit edge: the graphite band and its slab carry the title band.
- **Atmosphere:** the 80px structural grid, static, on the page ground (`main`) of every public page and Preview since 2026-12-19 (Owner-requested; at V2's grid strength, `grid-line` at 35%, a decorative role of its own since story 17.1: equal to `line` in Dark, fainter in Light, where it paints `light-grid`; never a border or separator; dropped under forced colours and `prefers-contrast: more`; headers, level nav, footers, bands and plates keep solid fills; one shared implementation, `@portfolio/public-ui/ground.scss`, which the CMS ground uses too). Launch: the Dark radial wash, under the grid; the Light sheen under the grid and its one white streak over it, both as long as the page; the CMS sign-in glow is never on public pages.

**Slabs** (story 17.2) sit under the featured platforms (`lg`), and the title bands and the readout bay (`sm`). A slab is one shape with its plate's edge, painted on a pseudo-element: no filter, so nothing softens text or costs a layer. The Contact panel and the Menu sheet have none in either theme (Owner, 2026-12-30, story 20.3): their `line-strong` edge separates them. The full-bleed band's shows below it only.

**Milestones and cutting.** Every effect is Professional Launch only and independently removable without harming layout or hierarchy; all of them go under forced colours and `prefers-contrast: more` (`base.css`). The Technical MVP ships Dark values with no effects except the structural grid (2026-12-19). When a performance or complexity budget bites, cut in this order: (1) the Dark glow (the band keeps its unblurred 2px edge), (2) the Light sheen (flat `light-surface`; contrast improves), (3) drop-shadow filters (none are used: the slabs are solid shapes, story 17.2), (4) the structural grid. Chamfers, tick scales and slab geometry are identity and are never cut.

## Shapes

One 45° chamfer and nothing round: `{rounded.none}` (border-radius 0) everywhere. The `chamfer` tokens are corner-cut sizes: `{chamfer.sm}` 6px for tags and chips, `{chamfer.md}` 10px for controls, buttons, ports, notices and CMS fields, `{chamfer.lg}` 16px for plates. Plates cut the top-left and bottom-right corners. Bands and bays cut the bottom-right only, so they join the structure above them. How the cut is drawn (for example `clip-path`) is a non-binding implementation detail. The "No ADR" state is the one exception: a dashed rectangle with no chamfer, so it cannot read as a port. The CMS uses `sm` and `md` only.

## Components

Visual specs. Behaviour is in [EXPERIENCE.md → Component Patterns](EXPERIENCE.md#component-patterns) under the same names.

**Visual references:**

- [`mockups/engineered-megastructure-v2.html`](mockups/engineered-megastructure-v2.html): approved V2 public direction, 17 named frames. Its Case Study section order (Summary, Context, Key outcomes…) is **superseded** by the composition in EXPERIENCE → Page compositions.
- [`mockups/key-cms-editor.html`](mockups/key-cms-editor.html): CMS editor, desktop 1280 and phone 360/320, plus the failed-Publish-validation state.
- [`mockups/key-cms-publish-review.html`](mockups/key-cms-publish-review.html): Publish Review dialog (desktop) and full-screen sheet (360), incomplete-checklist state.
- [`mockups/key-cms-preview.html`](mockups/key-cms-preview.html): Preview bar at Launch (desktop, 360 with View options) and MVP.
- [`mockups/key-validation-public.html`](mockups/key-validation-public.html) with results in [`mockups/key-validation-public.md`](mockups/key-validation-public.md): real-font fit checks (320/360 UK header, level nav, hero, 56px compact sticky, readout bay).
- [`wireframes/ia-2026-11-03.excalidraw`](wireframes/ia-2026-11-03.excalidraw): authoritative for the **site map only**; its header frames are superseded by this spine.

**Known mock deviations that the spines override:** the 320 action bar in `key-cms-editor` wraps to about 150px (predates the sticky-chrome budget); the mobile Publish Review sheet lacks the top Cancel and the desktop dialog body has a fixed 704px max-height (predate the dialog rules); the Preview bar mock sits on `surface-chrome` at 64px rather than on `dark-band` (it is correctly in normal flow); the editor mock puts `lang="uk"` on the field-pair wrapper, uses a native `disabled` locked NDA checkbox, marks the CMS nav with `aria-current="true"`, shortens the state to "Published · pending changes" and shows only the pending-changes NDA line; V2's sample shows a "Budget" item under Key outcomes and the Vector/Languages readout cells, both superseded; V2's Case Study frames also show an ADR evidence row ("Architecture Decision Records 001–003" with a `data` inset, connector stub and the decision bus/trace), superseded on 2026-11-07 by authored-only evidence rows.

### Public site

| Component | Token | Visual spec |
|---|---|---|
| **Skip link** | `skip-link` | First focusable element; visually hidden until focused, then shown at the top of the page as a secondary button on `surface-raised` with the Focus ring. |
| **Header** (full) | `header` | `surface-chrome` bar, `line-strong` bottom edge. Identity = signal-plate monogram + full name in `nav` display weight (25px desktop, 20px mobile, 17.5px at 320). Nav cells separated by `line`; current page = 3px `signal-edge` bar on the header's bottom edge: across the cell in the one-row header, exactly under the label in row 2 (refinement 2026-12-22). Desktop: one 72px row, from a header 54rem wide (Layout & Spacing). Narrower: two rows, row 1 identity + Contact (56px), row 2 Work, Profile, language, theme (56px, so its 44px controls get row 1's 6px above and below; 48px until 2026-12-16). In row 2 Work and Profile share the free width equally, their labels centred, each cell a target as a whole, and the switches stay compact at its end (Owner, 2026-12-22). With text at 200% on a phone the identity takes row 1 alone. The Homepage has an unlabelled tick rule under the header instead of a level nav. V2 frames: *06a full header dark*, *05d 320 UK dark stress*. Below 360 the name is 17.5px at 0.045em, which keeps it on one line at 320 in both Locales. |
| **Header** (compact sticky) | `header` | Launch. The same bar, once the full header has scrolled away (story 17.2). Narrow 52px: surname-only identity (CHERNENKO), Contact, Menu, with a 6px minor-tick edge under it. One row 56px, from the full header's own switch point: surname, Work, Profile, Contact, language, theme. Heights are minimums and exclude the 1px edge. It slides in over 160ms, and on the way back the full header's row fades in where it was. V2 frame: *06b compact sticky light*. |
| **Header menu** (Launch) | `header-menu` | Narrow compact bar only. A 44px secondary icon button (three bars; a cross on the inverted plate while open) and a sheet under the bar on the bar's own `surface-chrome` (story 20.3), `line-strong` bottom edge, no shadow. It starts under the bar's line and scale, which stay whole; while it is open the scale stands on the bar's surface. Nav items in `heading-section` uppercase, 60px rows divided by `line`, the current page's 3px `signal-edge` bar at the row's start. Setting rows (language, theme) say what the control beside them does, in `body`, with no key above it (Owner, 2026-12-24). V2's "L1" codes are left out: they repeat what the level nav says. V2 frame: *06c menu open dark*. |
| **Level nav** | `level-nav` | The breadcrumb, drawn as a 34px (minimum) scale strip on `surface` with an 8px tick row; Home (L0) is the first ancestor. Cells separated by `line-strong`; ancestors are `ink` links with a `line-strong` underline; the current level is `ink` 600 with a 3px `level-marker` bar; deeper levels sit behind dashed separators in `ink-muted` and must not look clickable. L-codes in `label-mono` (11px, also on mobile). Every cell is as wide as its label and stays on one line (the "Level" key, the site's own labels, ADR ids; refinement 2026-12-22, replacing V2's equal slots), except a Project title, current on its own page or above its ADR: it takes the space the other cells leave and wraps between words, never truncated, at line height 1.5 with its underline `0.25em` off so each rule stays clear of the next line (one line 34px, two 46px). Cell padding `3_5` from bp-wide, `2_5` below. Mobile form: "‹ parent \| current", the same rule; the ruler texture shrinks first. V2 frame: *05e 320 UK level nav*. |
| **Contact disclosure** | `contact-disclosure` | Panel under the header on the header's own `surface-chrome` (story 20.3), `line-strong` edge. First row: name (`heading-item`) and professional title (`body` `ink-muted`) as text. Then three 56px rows (email, GitHub, LinkedIn): `label-mono` key, `data` link with 50% underline. Close control in `label-mono`. Expanded trigger inverts to `ink` fill with `surface` text. Under the narrow header it runs edge to edge, at the one-row header's end it is 26rem wide; it has no shadow, starts under the header's lower edge, which stays whole, and slides out from behind the header and back (EXPERIENCE.md Motion). V2 frame: *06d contact open light*. |
| **Language Switch** | `language-switch` | One 44px chamfered plate on `surface-chrome`, `line-strong` edge, with two `code-mono` 600 segments, always **EN** then **УКР** (never "UK"), so neither moves when the language changes (Owner, story 19.2). The page's language is the `ink` fill with `surface` text, as in the CMS's EN / УКР switch, and is no control; the other, in `ink-muted`, is the link, a 44px target with the quiet and press fills. The Focus ring goes around the whole plate. 88px wide; 80px in the narrow full header, where the filled segment is 36px so that Work and Profile keep equal cells at 320. |
| **Theme switch** (Launch) | `theme-switch` | 44px square chamfered icon control after the Language Switch, a 22px glyph drawn as the plates are, with straight edges and 45° cuts only: an octagonal sun with eight square rays in Light, a crescent cut from the same octagon with a square star in Dark (Owner, story 19.2; it replaces V2's half-filled ring); pressed (Dark shown) as `button-secondary` pressed. Not shown without JavaScript. In the CMS nav the same switch, its glyph at 18px, is a 28px `sm`-chamfered plate inside a plain 44px target: a row with its name in the column, an icon button in the top bar, in the left gutter (story 17.1) and at the top right of the sign-in plate. |
| **Signal plate** | `signal-plate` | Amber fill, `signal-ink` text, `signal-edge` frame. Used by the monogram, the readout bay tab, the primary button and the current rail station. **Budget: at most 2 per viewport.** One stated exception, as rendered in approved V2 (*02 hero dark 1280*, *03 hero light 1280*): on the Homepage the monogram, the bay tab and the single primary CTA may share a viewport. "View work" is always a primary CTA, in both themes (Owner, 2026-12-30, story 20.3, replacing 14.3's D2 for it), and so is the first featured platform's CTA; the other platforms' CTAs and the CV download are secondary buttons. Nothing else on the Homepage may use a signal plate. |
| **Title band** (hero) | `title-band` | Launch. Full-bleed `band` with `band-ink` statement in `heading-band` uppercase; one highlighted phrase (Dark: 3px signal underline bar; Light: signal text), not built: see Known drift. Band ticks along the bottom. The hero name sits above it full width in `display-hero`. Dark adds the 2px lit edge with glow (Launch, the viewport's one glow). The readout bay docks below and shares the band's edge, chamfer and tick joint. |
| **Title band** (slim, Project) | `title-band` | Same band language at lower intensity: no hero name, no readout bay, no lit edge; page H1 in `display-title`. Used by the MVP Project page too. |
| **Readout bay** (Launch) | `readout-bay` | `surface-raised` plate, `frame` outline, bottom-right `lg` chamfer, 34px bay header with a signal-plate tab and a tick scale. Cells: `label-mono` keys (Primary expertise, Experience; no Role cell, the title band carries the professional title, story 13.2 D3), `readout-value` values in `data`; "Full profile →" closes the bay as a `data` link. Experience is a truthful timeline of the newest four published Experience Entries ("role · employer · years", the role in `readout-value` `data`, the rest `body-sm`); from 720 with two or more entries each carries a decorative `aria-hidden` `data` bar on one scale from the earliest start to now (solid while ongoing, outlined once ended), drawn with SVG attributes so the CSP needs no inline style. ≥ 1100: one row, key cells `fit-content(300px)`, timeline `minmax(0,1fr)`. 720–1100: cells, then a full-width timeline. < 720: stacked definition list, each key on its own line above its value, with a text experience list. Long Ukrainian values wrap; keys never wrap; no truncation. Measured: 0 wraps/overflows 320–1280; key-above-value cuts the 320 experience list from 11 to 5 lines. |
| **Evidence Label chip** (MVP on the Project page since story 8.8; Launch elsewhere) | `evidence-label` | 24px (minimum) chip, `sm` chamfer, `label-mono` 600 uppercase, text + 1px outline + 6px square in the label colour. Personal = `label-personal`; Commercial = `label-commercial`; Illustrative = `ink-muted` with a dashed outline. Sits above the title on Project and Case Study, at the top of Work rows, inside the figcaption of an illustrative diagram or snippet (story 15.1; its dashes run at 45°, so they cross the straight edges and the cut corners alike). |
| **Role/Problem readout pairs** (Launch) | `role-problem-pairs` | Case Study intro: a `dl` of two pairs (Role, Problem) under a 2px `frame` rule; desktop two columns divided by a `line` hairline, mobile one column divided by `line`. Keys in `label-mono` `ink-muted`, values in `body-long` `ink`. V2 frame: *04a case study dark 1280*. |
| **Decision item** (Launch) | `decision-item` | Numbered `ol` row: `display-numeral`, `heading-item` title, `body` rationale in `ink-muted`, then a wire and ADR port. First row has a 2px `frame` rule, later rows a `line` hairline. Wire = `line-strong` with an 8px `data` diamond node, running from the decision to its own ADR port only (no bus to the evidence board). When the ADR link itself is hovered, focused or pressed, wire and port edge highlight in `data` (colour only), and in Light the port's face takes a 14% `data` tint, because its edge at rest is as dark as `data`; pressed, it does in both themes and the edge doubles; the decision's title and rationale are not interactive and light nothing. Below 720px wires are removed and the port sits under the rationale. |
| **ADR port** (Launch) | `adr-port` | One 56px component (`md` chamfer, `line-strong` edge, one tone off its container): decorative `label-mono-sm` "RECORD" key above the ADR id in `code-mono` 600 `data` with "→". Empty state: "No ADR" in `ink-muted` inside a dashed `line-strong` rectangle, no chamfer, no button shape, no hover. |
| **Key outcome row** (Launch) | `outcome-row` | `surface-raised` row, `frame` edge, `md` chamfer, 56px: index cell in `code-mono` (Light: graphite cell with signal text), achieved result in `heading-item`. No target or budget badges: targets belong in Context. |
| **Image in rich text** (stories 15.1 and 15.2) | — | Where the Owner put it, at its own size up to the whole content column (not the reading width), `height: auto`, the flow's block gap above it; no frame, crop or caption. A placement may take 10 to 95% of the column in steps of 5, and stand in its centre or on its right (left by default), always as a block with no text beside it; one shared rule (`_image-placement.scss`) draws it on the page, in Preview and in the CMS editor. An Illustrative one is a figure whose caption is the Evidence Label chip, `2` (8px) below, on the image's side. The Work index and the Homepage leave images out (Owner D5). |
| **Evidence board** (Launch) | `evidence-board` | `surface-sunken` plate, `frame` outline, `lg` chamfer; header strip on `band` with the board title in `nav`. Desktop: a real table (Type / Evidence / Destination), 56px rows divided by `line`: type chip (`sm` chamfer, `line-strong` edge, `label-mono` 600), evidence in `heading-item`, destination in `code-mono` `ink-muted` with the External marker. Every row has the same treatment: rows are Owner-authored only, there are no ADR rows, no `data` inset and no connector to the decision items (Public ADRs are reached through ADR ports and Related records). < 720: stacked rows (type chip, link, destination). Type vocabulary: Repository, CI, Accessibility, Performance, Process. |
| **Related records** | `related-records` | [ASSUMPTION] Not rendered in V2; composed from existing tokens. End-of-page block under a 2px `frame` rule with a `heading-section` heading, on every Project page that has Public ADRs: one row per ADR, its id and title in one link. Rows divided by `line`, 44px minimum; ADR id in `code-mono` 600 `data`, title in `heading-item`, links in `data`. Each link is as wide as its content (story 20.3): from bp-medium the id beside the title, below it the id above. |
| **Language Availability Indicator** | `language-availability-indicator` | Three forms, always text. *Tier-2 boundary* (Launch): `surface-raised` plate, `md` chamfer, a boxed **EN** plate in `label-mono` 600 and the notice in `heading-item`; the English body below carries a 2px `line-strong` left rule. *Whole-item English Fallback notice* (MVP): the same plate at the top of content, inside the page's content column at the reading measure, with its own padding (`3` / `4`) and boxed plate, identical on every page type and in Preview (the Project page is the reference, refinement 2026-12-20); a composition places it with margins only, never by giving it the column's width or gutters. *Link tag* (Launch): "англійською" in a `line-strong` box, `label-mono` 600 `ink-muted`; on rail and TOC stations a compact **EN** marker in the same style. In the rail, the ADR sibling nav, Related records and the Work index the tag continues the title's line after a word space widened by `1.5`, wraps with it whole and without an indent, and is not underlined. V2 frame: *07a UK fragment dark*. |
| **Case Study rail** (Launch) | `case-study-rail` | The section navigation of every Project page, case study or not, with at least three numbered sections (story 14.2); fewer have none. 212px sticky column: 30px stations (`sm` chamfer, `label-mono` 600 numbers) on a 2px `frame` spine with minor ticks; section titles in `body` `ink-muted`. Stations, in page order, are the numbered sections that exist: Summary, Key outcomes, Context, Key decisions, Evidence, Technologies (last, story 14.2 D2). It stands beside the article from `bp-wide` and sticks only in a viewport at least 30rem tall; below `bp-wide` it is the Mobile TOC. Current station = signal plate with an 18px signal (Light: graphite) tick and its title in `ink` at the weight of 600; the tick's place is kept at every station (`1.5` on each side) and the weight is an outline on the regular letters, so nothing moves or wraps when the current station changes (Owner, 2026-12-22); Dark adds the glow (Launch). V2 frames: *04a/04b case study 1280* (station order superseded). |
| **Mobile Case Study TOC** (Launch) | `mobile-toc` | Non-sticky row near the start, between `line` hairlines: 26px stations joined by short `line-strong` links, each a 44px target, with the current section label in `body-sm` 600 beside the squares, or, where they leave it no room (six stations on a phone), on one line close under them (story 17.2). Same station set as the rail. V2 frame: *05b 360 EN light case study*. |
| **Technology chip** (story 8.8) | `technology-chip` | [ASSUMPTION] Not rendered in V2; composed from existing tokens: the Project's technologies in the Owner's order, each name as authored (no case change) in `code-mono` `ink` inside a 1px `line-strong` `sm`-chamfered outline, 32px minimum, `space-2` apart, wrapping; under a §NN Technologies section header after Key outcomes; omitted when there are none. The Project period sits beside the Evidence Label chip in `label-mono` `ink-muted`, month names from the Locale's dictionary, an ongoing period ending in "present" / "дотепер". |
| **Commercial statement note** (Launch) | `commercial-statement` | Calm framed note directly under the title beside the Evidence Label chip (Commercial): `surface-raised`, `frame` edge, `md` chamfer, `body` text in `ink`. No redaction clichés: no black bars, "CLASSIFIED", locks or warning colours. V2 frame: *07b commercial light*. |
| **Work index row** | `work-row` | [ASSUMPTION] Not rendered in V2; composed from existing tokens: Project period (only when the Owner supplied one) in `code-mono` `ink-muted`, Evidence Label chip (Launch), title in `display-plate`, summary in `body` `ink-muted`, Case Study / ADR availability in `label-mono` (Launch), rows divided by `line`, with the same hairline above the first (Owner, 2026-12-30), which no row's state changes. The title is the link; a drawn arrow in `signal-text` (`ActionArrow`) at the row's outer right end marks it without hover, on touch too (refinement 2026-12-21; Owner, 2026-12-30): on the title's first line in the stacked row, halfway down the row from bp-wide, with room for its way ahead before the row's inset. The content keeps `4` (16px) from both ends of the row in every state. The link covers the row (story 20.3), its states ending with the text and the separators; links in a summary stay above it. No ranking numbers. |
| **CV download** (story 20.3) | `button-secondary` | The public secondary button (56px) with "Download CV" in `nav`, the file's type and size after it in `label-mono` `ink-muted` ("PDF, 240 KB"), on Ukrainian pages the link tag, and the drawn arrow turned down. Beside "View work" on the Homepage, `4` (16px) apart, wrapping under it; `4` under the lead pairs on the Profile page. Never a signal plate. |
| **Featured platform** (Launch) | `featured-platform` | Homepage plate on `surface-raised`, `frame` edge, `lg` chamfer, Launch slab. Columns: outline index numeral (92px, stroke only, decorative), Evidence Label + meta, title in `display-plate`, summary in `body` `ink-muted`, a row of ADR ports on a wire, and the CTA: "Read case study" only when a Case Study exists, otherwise "View project". Story 14.3: one to three equal platforms, `6` (24px) apart (`5` below bp-medium), under a `heading-section` heading "Featured work" with a tick scale, after the introduction and Contact plate; only the first CTA is a signal plate, the others are secondary buttons of the same 56px shape. The meta line gives what the Project holds ("Case study · 5 ADRs"); the summary is shown whole; the ports are the first three ADRs by number, one tone off the plate (`surface`), under the `label-mono` key "Decision records", the wire a `line-strong` hairline with a `data` diamond node and a drop to each port. The title links to the Project page, as in V2 (refinement 2026-12-22): `ink` with no underline at rest, underlined on hover, keyboard focus and press as the Work index title; an English-only Project in Ukrainian carries the link tag after it. From `bp-max` one row whose columns every platform shares: numeral (112px, divided by `line`), text, ports, CTA, the last two centred on the platform however long the summary is; where ports carry a language tag, which makes them a third wider, the CTA sits under them so the text keeps its width. From bp-medium the numeral keeps its column and the ports and CTA follow the text. Below it (not in V2) one column in reading order: the numeral (`display-numeral`, 48px) opens the meta row, then title, summary, ports without a wire, CTA. It sits on an `lg` slab (story 17.2). |
| **ADR decision plate** (Launch) | `adr-decision-plate` | On a Public ADR, the Decision section is the one framed plate: `surface-raised`, `frame`, `lg` chamfer, `body-long` text. Context, Alternatives considered and Consequences are plain long-form sections. The record header shows the ADR id in mono (11px or more), the title and the date; there is no status field. |
| **ADR sibling nav** (Launch) | `adr-sibling-nav` | End-of-record block under a 2px `frame` rule: back to the parent (title), then previous/next sibling ADRs by title in `data` (three fixed slots; a missing sibling is "—" in `ink-muted`, not a link), with the place in the list, "n of m", in `label-mono` (never "ADR n of m": the place is not the ADR's permanent number). |
| **External marker** (Launch) | `external-marker` | "External ↗" in `label-mono` (11px, raised from the prototype's 9.5px), `ink-muted`, `line-strong` box, beside the link. |
| **Footer** | `footer` | 56px (minimum) `surface-chrome` bar, `line-strong` top edge with a minor-tick row; contact links and footer links in `body-sm` 600 `data`, each a 32px target, the one exception to 44px (Owner, 2026-12-31; WCAG 2.5.8 asks for 24px); the muted Accessibility and Admin links follow the contact links at the same `{spacing.5}` gap. Wrapped rows stand 32px apart and no two targets overlap. |
| **Focus ring** | `focus-ring` | `focus` outline, 2px in Dark and 3px in Light, where it is bluer than `data` so that it never reads as one more frame (Owner, 2026-12-24), at 3px offset (1px inside the compact header; drawn inside a control that fills a bar, strip or sheet from edge to edge: header cells, breadcrumb links, Menu rows; 1px and above its neighbours in the date pickers' grids), on every interactive element in both themes and in the CMS. V2 frames: *07c focus dark*, *07d focus light*. |
| **Tick scale** | `tick-scale` | Decorative measurement scale: minor `line` ticks every 8px, major `line-strong` ticks every 80px. Identity, never cut, never information. |
| **Button** (primary / secondary / destructive) | `button-primary`, `button-secondary`, `button-destructive` | Primary: signal plate, `nav` uppercase, `md` chamfer, 56px public CTA / 44px in the CMS. The public CTA's arrow is drawn (`ActionArrow`, refinement 2026-12-22): square-cut, a stroke of 2/15em beside the 800 label, about 17% longer than the text face's "→" it replaced, centred on the capitals; Work index titles use the same arrow in `signal-text`. Secondary: transparent on the surface it sits on, `line-strong` hairline, `ink` text. Destructive: `error` outline and text, never filled, CMS dialog confirm buttons only. **States:** pressed/selected (`aria-pressed`) and expanded invert to `ink` fill with `surface` text; unavailable (`aria-disabled`, still focusable) uses `ink-muted` text and a `line` edge; focus = Focus ring; hover and press as in [Interactive states](#interactive-states-owner-approved-2026-12-24). |

### CMS visual register

The CMS is a reliable publishing tool, not a second showcase. It shares the semantic roles, Fira Sans for reading and editing (`body` 16/1.5), `heading-section` for the page H1 only, Martian Mono at 11px or more for metadata (state chips, timestamps, slugs, ADR ids, field tags), `sm`/`md` chamfers and the line/frame vocabulary. It drops `display-hero`, `display-title`, title bands, the lit edge, ticks, wires, slabs, numerals and every other effect. Its ground keeps one quiet, static trace of the structure (2026-12-17): the 80px structural grid, mixed from `grid-line` (sign-in at the public Dark grid's strength, working screens quieter), and behind the sign-in card only, one soft radial glow mixed from `data`. The nav, plates, inputs, editors, action bars and dialogs keep solid fills over it; it is dropped under forced colours and `prefers-contrast: more`. Dark and Light since story 17.1 (Owner decision D2, 2026-12-21, replacing "Dark only, at both milestones"), from the same roles as the public site. **Signal marks the current primary action only:** Save while there are unsaved changes, Publish once saved; never two competing primaries. In-page destructive actions are neutral secondary buttons; the `error` style appears only on the confirm button of their dialog. `data` marks links and focus. Colour and role assignments map each CMS component to the public role with the same job (chrome, raised plate, frame, sunken input), as rendered in the CMS key screens (minimum text contrast 6.15:1 in those Dark screens; in Light 4.70:1, `error` on the page ground).

| Component | Token | Visual spec |
|---|---|---|
| **CMS nav** | `cms-nav` | From `bp-max` (1280px) a left column, below it a top bar (+ Menu) over full-width content, on `surface-chrome`; `body` 600 links, 44px rows; current item marked by a 3px `ink` bar, a fill of `line` at 60% and text weight (signal stays reserved for the primary action); a hovered item has the weaker fill, `line` at 25%, and no bar, a pressed one the press fill (Interactive states); keyboard focus is the ring (Owner refinement 2026-12-22: `surface-raised` was 1.04:1 from the column in Light). The column is sticky (refinement 2026-12-21): one viewport tall, it keeps the product label, the hide toggle, the items, the Theme switch (a row above Sign out, story 17.1) and Sign out in view while the page scrolls, and scrolls on its own only if it outgrows the viewport; the mobile top bar scrolls with the page as before. Hiding or showing it never moves the content being read or edited: focus goes to the other toggle without scrolling (the opening column's toggle is still sliding in when it takes focus), and the browser's scroll anchoring keeps the content in place through the reflow. The column can be hidden completely ("Hide navigation" / "Show navigation" icon buttons; it slides out left in 180ms, instant under reduced motion), remembered across pages and reloads; the show button sits in the left gutter with a Theme switch under it. In the top bar the Theme switch is an icon button before Sign out, on one row from 320px; enlarged text moves whole controls to a second row. The page content of every CMS page is centred at `{spacing.page-max}` (1440px), the same container cap as the public site and Preview (story 8.8), the baseline for new pages. |
| **List table** | `cms-list-table` | Real table: `label-mono` headers in `ink-muted`; 56px rows divided by `line`; title as a `data` link that covers its row (story 20.3; [Interactive states](#interactive-states-owner-approved-2026-12-24)); Ukrainian ("Complete" in `ink`, "N missing" in `signal-text` with the names under it in `body-sm` `ink-muted`, wrapping) and Last saved in `body` / `code-mono`. In a list narrower than 900px each row stacks: title link first, then labelled State, Ukrainian, Last saved. |
| **State chip** | `state-chip` | 24px (minimum) `sm` chip, `label-mono` 600, 1px outline in the text colour; one line, never squeezed or abbreviated; its column sizes to it. Only where the page is narrower than the chip (enlarged text, and the longest state in the state block at 320) does it break, between words (story 17.2). One exception: "Removal requested — still publicly reachable", a sentence, takes two lines (story 12.1). Draft and Unpublished `ink-muted` (Unpublished dashed); Published `data`; Published with Pending Changes `signal-text`. A visibility or removal status chip sits next to the Content State chip, never in place of it: Live `data`; Published, updating public site and Removal requested `ink`; Not confirmed `ink-muted`; Public site update failed and Removal failed `error`; Removed `ink-muted`. (2026-11-07: replaces the Publishing… and Publish failed chips, per EXPERIENCE.md visibility statuses.) [ASSUMPTION] The per-state colours (the editor mock renders Published with Pending Changes in `ink`). The words always carry the state. While the visibility status is read, a placeholder visibility chip (dashed, `ink-muted`, an ellipsis) exactly as wide as "Live" holds its place (refinement 2026-12-21). |
| **State explainer** | `state-explainer` | "What the states mean" disclosure above lists: `body` 600 summary, `line` hairline, a definition list of states and one-line explanations. |
| **State block** | `state-block` | In the item header: `surface-raised`, `frame`, `md` chamfer; state in `heading-item`, explanation in `body`, timestamps and live link in `code-mono` / `data`; holds the Ukrainian translation line (story 18.2: `body`, its label 600; with gaps the State explainer's toggle with a plus or minus, then `data` links), Discard changes, the visibility or removal status with its failure reason and Retry now, and the NDA-safe Publishing Checklist lines. |
| **Section navigation** | `section-nav` | The Project and Profile editors' in-page navigation (refinement 2026-12-22): one list of the form's sections, in chrome that is already sticky, never a bar or column of its own. Reads as secondary to the CMS nav: `body-sm` `ink-muted` rows, 44px, on a 2px `line` rail; the current section's stretch of the rail in `ink` with its name in `ink` 600. From `bp-max` under the nav column's items, past a `line` hairline, headed "On this page" in `label-mono`, so those items never move; with the column hidden, an icon button in the left gutter under the Theme switch; below `bp-max`, a quiet unframed button at the start of the action bar (icon and "Jump to section" from `bp-medium`, the icon alone on phones). Both buttons open the list on a popover surface. The popover opens and closes as every popup does (EXPERIENCE.md Motion). |
| **Action bar** | `action-bar` | Bar on `surface-chrome` with a `line-strong` edge (top under the header on desktop, bottom on mobile): one primary button, secondary buttons, the "Unsaved changes" / "Saved HH:MM" status in `body`. Buttons keep their standard height, padding and one-line labels; narrow, the status moves to a row above them and whole buttons wrap, in order and right-aligned (refinement 2026-12-21); below 640px the bar is two rows in every state: the section button, the status or the reason, and Save at the right edge; then Preview and Publish across the whole width, in equal halves unless a label needs more, so it stays within the budget and no button moves between states (refinement 2026-12-22, second pass); [Show message] takes a row above; 64px minimum; sticky only within the sticky-chrome budget. |
| **Field** | `cms-field` | Label in `body` 600; "Required" / "Optional" in words (`body-sm`); tier tag in `label-mono` 600 `ink-muted` inside a `line-strong` `sm` box; hint in `body-sm` `ink-muted`; input on `surface-sunken`, `line-strong` edge, `md` chamfer, 44px minimum; error text in `error` `body` 600 under the input and an `error` edge. No asterisk-only markers. Unavailable inputs are not used; locked values render as status text. |
| **EN/УКР field pair** | `field-pair` | Two Fields with `label-mono` locale heads EN and УКР, side by side from 1100px, stacked below; a Tier-1 field that keeps the item out of Ukrainian shows "Ukrainian missing" in `signal-text`. |
| **Checkbox** | `checkbox` | 22px box with a 2px `line-strong` edge on `surface-sunken`; checked = `ink` fill with a `surface` check mark; target ≥ 44px tall covering the box and its `body` label, never stretched wider by its container; Focus ring on the box row. Locked and inherited values (NDA-Sensitive Content flag) are shown as `body-sm` `ink-muted` status text, not as a disabled box. As rendered in `key-cms-publish-review`. |
| **Slug field** (Launch) | `slug-field` | A Field whose input holds the Slug; below it the full public URL in `code-mono` `ink-muted` and, on published items, a one-line note that the old URL will redirect. |
| **Employer Disclosure field** (Launch) | `employer-disclosure-field` | Experience Entry Field with a two-option radio group (Named / Anonymized) drawn with the Checkbox tokens (box, edge, focus); when Anonymized, a required neutral-descriptor input; one-line consequence in `body-sm` `ink-muted`. Separate from the NDA-Sensitive Content checkbox. |
| **Media field** (story 15.1) | `media-field` | *In the text* (refinement 2026-12-23): the image as the page draws it, its Illustrative chip included, with no frame at rest and nothing else under it but "Alt text missing" in `signal-text` 600. Its own box, not the column, carries the states: hovered, a 2px outline in the hover edge; selected, a 2px outline in the editors' active edge. A resize handle is an `ink` bar with a `surface` hairline, 8 × 40px (or the image's height), centred on the edge the image can grow to, inside a 20px-wide target that covers only 4px of the image; it shows on hover, selection and while dragged. The alignment buttons stand `2` (8px) inside the top right corner: three joined icon buttons on `surface-raised` in a `line-strong` hairline, 32px square, the current side an `ink` fill; they hide while the image is resized and on one under 176px wide. By touch none of these states is drawn (`data-input` on `<html>`, `lib/focus.ts`). *The dialog:* a Dialog 44rem wide, a full-screen sheet below 720px with Cancel at the top too. Pick: a secondary [Choose a file] under its limits in the hint style, then, past a `line` hairline, the uploaded images as a grid of tiles at least 9rem wide (`line-strong` hairline; the whole image on `surface-sunken` at 4:3; file name in `body`, size in `body-sm`), each tile one button; in the card's top right corner, over the image, a 32px plate (story 20.3; Owner, 2026-12-30): a trash icon on `surface-raised` in a `line-strong` hairline, in a 44px button of its own with a tooltip, its icon and edge `error` when hovered or pressed; or, for an image in use, a lock on `ink`, no control but part of the tile, with a tooltip, and one line above the grid says what it means. Deleting is a step of the dialog: the image and its name, one paragraph, [Cancel] and a destructive [Delete image]. Settings: the image in a `line-strong` frame, radios and checkbox in the Checkbox tokens, alt text as a Field, the width as a native slider in `ink` with its value at the end of its label row, the alignment as three 44px buttons with an icon and a word, the chosen one an `ink` fill as a pressed tool; [Add image] / [Save image] primary, [Remove image] a neutral secondary button at the far end. The file is asked for by the Upload area below, and the area, the progress and a failure stand in one frame 7.5rem tall (Owner, 2026-12-30). No motion. |
| **Upload** (story 20.3; Owner, 2026-12-30) | `button-secondary` | The area: a secondary button as large as its frame, an upload icon over its label in `body` 600. The progress: the file's name on one line, shortened with an ellipsis, the percentage in `code-mono` at its end, and under them an 8px bar, `data` on `surface-sunken` in a `line-strong` hairline. Sent, the bar is full and still, "Uploaded" stands for the number and the line says "Processing". A failure: `body-sm` 600 with an `error` edge. |
| **CV field** (story 20.3; Owner, 2026-12-30) | `media-field` | A Field in a section of its own: the hint and two standing notes in `body-sm` `ink-muted`, then one portrait card, at most 20rem wide and as large in every state. Empty, it is the Upload area. With a file: `surface-raised` in a `line-strong` hairline, `md` chamfer, `3` (12px) around the first page on an A4 sheet; over the page's top right corner [Download], [Replace] and [Remove] as the image cards' icon buttons (44px targets, 32px plates, tooltips); below the page the name in `body-sm` 600 on two lines at most and the size in `code-mono`. Progress or a failure, with its buttons, stands on a solid plate over the page's foot. A file that cannot be drawn: a document icon and one line on the sheet. In Publish Review a banner with the `signal-text` edge, as the Ukrainian warning. |
| **Linked content** (Launch) | `linked-content` | Section in a parent editor: child rows with title, State chip and link, divided by `line`; "New case study for this project" as a secondary button. |
| **Item actions** | `item-actions` | Last section of the editor under a 2px `frame` rule; each action as a neutral secondary button with its one-line consequence in `ink-muted` beside it. |
| **Entity card** | `entity-card` | One entry of a repeatable section (refinement 2026-12-20): a `md`-chamfered plate on `surface-raised`, a step lighter than the page. Edge: `line-strong` hairline collapsed; `ink-muted` at the rule width (2px) expanded; `error` at the rule width while the entry has errors, expanded or not. Header: the six-dot handle, a chevron (right collapsed, down expanded) and the title in `heading-item`, the summary in `body-sm` `ink-muted` under it, "N fields to fix" as `body-sm` 600 `error` text in a `sm` `error` outline, and the actions as secondary buttons on `surface-raised`; one row from a 34rem header; narrower, the controls (error count, Reorder, Remove) take their own row under the summary, right-aligned, `2_5` (10px) below it (refinement 2026-12-21); every control keeps its 44px target. The body is divided from the header by a `line` hairline. Its fields fade in; collapsing is immediate, so the cards below move up with the press (EXPERIENCE.md Motion). |
| **Reorderable lists** | `reorder-list` | The six-dot handle in `ink-muted` (`ink` on hover and press, `line-strong` when there is nothing to reorder), 32×44px; the dragged item dimmed in place; the drop line 3px `data` between items; the drag preview a `sm` `surface-raised` plate with a 2px `data` edge holding the grip and the item's name in `body` 600, one line. No motion. Side-by-side rows with feedback under a field (a group's skills: EN, УКР, actions) share their label, input and feedback rows (subgrid), so feedback under one field never moves another and takes no space when absent. |
| **Featured project row** | `entity-card`, `reorder-list` | The Profile editor's featured Projects (story 14.3): a `md`-chamfered plate on `surface-raised` per Project, `line-strong` edge: the six-dot handle, the title in `body` 600 with its State chip, then Reorder and Remove. "Publish this project or remove it." is `signal-text` under a Project that is not published, and `error` with the 2px `error` edge after a refused attempt. One row from a 560px list; narrower the handle and actions sit under the text. [Add project] is a secondary button with a menu; beside it in `body-sm` `ink-muted`, how many are chosen or why it is unavailable. |
| **Error summary** | `error-summary` | `surface-raised` box with an `error` outline and 3px `error` edge, `md` chamfer; title in `heading-item`; links to fields in `data`. |
| **Banner** | `cms-banner` | In-page notice on `surface-raised`, `line-strong` edge, `md` chamfer and a 3px edge in the role colour: `error` (failures, conflict), `signal-text` (warnings, session expiry), `data` (information). Always text-first. |
| **Dialog** | `dialog` | Modal on `surface-raised`, `frame` edge, `md` chamfer, backdrop `surface` at 80%; title in `heading-item`, consequence in `body`; height capped to the viewport with a scrolling body. No close icon and no Focus ring around the dialog itself. Destructive confirms use `button-destructive`; Publish uses `button-primary`. |
| **Publish Review** | `publish-review` | A Dialog, scrollable; full-screen sheet below 720px with Cancel at the top and at the bottom. Sections separated by `line` hairlines in order: what will happen, Ukrainian warning (a banner with a `signal-text` edge: `heading-item` title, text, the missing fields as a list), NDA-safe Publishing Checklist. |
| **NDA checklist** (Launch) | `nda-checklist` | Fieldset under a `line` hairline, its legend in `heading-item`, of 8 Checkbox rows (44px minimum), `body` text at 400 starting beside the box, `line` dividers; below them "N of 8 confirmed" in `label-mono` 600 and the remaining-items message in `signal-text` 600; until all 8 are confirmed the confirm button is drawn unavailable; after an attempt before that, the open boxes take a `signal-text` edge; the disclaimer in `body-sm` `ink-muted` (story 16.1). |
| **Preview bar** | `preview-bar` | Full-width bar in normal page flow above the public header, always in CMS Dark values whatever theme is previewed: `dark-band` with `dark-band-ink`, `label-mono` 600 "PREVIEW · Not live · Saved HH:MM", secondary buttons with `dark-ink` text and `dark-line-strong` edges, `dark-focus` ring; pressed toggles invert to `dark-ink` fill. 48px minimum; from `bp-medium` the status, the Theme (Dark / Light) and Language (EN / УКР) groups, then [Back to editor], whole controls wrapping when they do not fit; below it a status line, then a control row with [View options], which shows the two groups under it, in the flow (story 17.1). [ASSUMPTION] The `dark-band` background (the mock uses `dark-surface-chrome`; both pass). |

### Interaction and layout conventions (Owner-approved, 2026-12-16)

These apply to every new and changed component in `apps/site`, `packages/public-ui` and `apps/cms` by default, and reviews check them.

- **Viewport height.** A page fills the *small* viewport: `min-height: 100vh; min-height: 100svh` on `body` (base.css), and pages fill it with flex (`flex: 1`), never with their own `vh`. `100vh` alone is the large viewport on mobile Safari and makes short pages scroll. Use `dvh` only for something that must track the visible viewport live (a dialog's `max-height`), `svh` where stable sizing is wanted; never hide real overflow with `overflow: hidden`. Long content scrolls the document; the public footer follows it.
- **Loading (CMS).** The request starts at once; a page whose content depends on it shows only the delayed indicator (`PageLoading`; the whole CMS: `SessionLoading`), centred in the area it will fill, revealed after 200ms with a short opacity fade (instant under reduced motion), never for fast responses, with no minimum display time and no placeholder heading. Its `role="status"` text is present from the start; a failure replaces it with the page heading, an alert and a way to retry.
- **Hover, press and touch.** `:hover` styles apply only under `@media (hover: hover) and (pointer: fine)`, because a touch screen keeps them after the finger lifts. Touch gets transient `:active` feedback. Persistent states (`aria-pressed`, checked, `aria-expanded`, selected, current) never depend on hover or press. No JavaScript device detection. The families, tones and timing are in [Interactive states](#interactive-states-owner-approved-2026-12-24).
- **Focus ring.** Keyboard use always shows the Focus ring. Programmatic focus (a heading after navigation, a dialog's safe action, a message after Save) stays for assistive tech, but after a pointer or touch press it shows no ring until a key is pressed (`focusFor`, `data-focus-quiet` in the CMS). Static headings stay out of the tab order (`tabindex="-1"`). Text fields (2026-12-19): every engine matches `:focus-visible` on a text input, textarea or editable area after a click or tap too, so a field focused by a pointer or touch press shows its chamfered edge in `ink` (as an open Select or date picker does) without the ring (`data-focus-pointer`, `lib/focus.ts`); typing keeps it; keyboard focus shows the ring and the `ink` edge. In Light, where `ink` on a hairline does not stand out from `line-strong`, that edge is 2px in `focus`, for an open Select, an open date picker and a dragged chip too; a hovered Select or date picker keeps its colour at 2px (`$active-edge`, `$active-width`; Owner, 2026-12-22). Dark keeps the hairline. An invalid field keeps its `error` edge and shows the ring on any focus.
- **Scrollbars (Owner, 2026-12-24).** Every scrollbar in both apps is ours, by CSS alone (`base.css`): square, 12px, a `line-strong` thumb on `surface-chrome`, `ink-muted` hovered and `ink` while dragged. Chromium and Safari with a mouse or trackpad draw it so; Firefox, touch screens and low windows (400% zoom) keep the system's shape in our colours; forced colours keep the system's own.
- **Chamfer continuity.** A chamfered outline stays continuous in every state (hover, active, focus, disabled, selected): draw the edge on pseudo-elements (`chamfer-frame`) or, for a real border with `clip-path`, draw the cut edges too (`chamfer-outline` / `chamfer-cut-lines`). A state fill inside a chamfered box follows the cut (clip the fill, not the box's focus ring).
- **Unavailable controls.** A control with nothing to do is disabled, in words and visibly (muted `line-strong` text, `line` edge, `not-allowed` cursor; `button-unavailable`, for primary, secondary and destructive buttons alike): `disabled`, or `aria-disabled` when it must keep focus (Save after a Save or while saving). Never a control that silently does nothing; never block a recovery action.
- **List page header (CMS, Owner-approved 2026-12-17).** A list page with a primary creation action ([New project]) puts the action in the H1's row, at the content's right edge, both vertically centred, from bp-medium (720px); narrower, they stack, left-aligned, with the page's gap. The button keeps its own style. The `cms.list-header` mixin is the default for every future CMS list page.
- **Page-level load failures (CMS, Owner-approved 2026-12-17).** When the data a page depends on cannot load, the failure takes the loading indicator's place: centred horizontally and vertically in the area the content would fill (`PageLoadError`, the area of `PageLoading`; the whole CMS: the auth gate's unreachable state, where `SessionLoading` was), the alert above [Try again], centred, with the design-system gap. The shell, the page heading and the nav stay. The area grows with flex and has a minimum, never a viewport height. Only for page-level loading failures: inline validation, Save failures, conflict banners and session expiry keep their places.
- **Current navigation section (CMS, Owner-approved 2026-12-17).** A nav item is current on its own page and on every route nested under it, whatever the query string (Projects: the list, a new project, the editor): `aria-current="page"` on its own page, `aria-current="true"` within its section, both drawn as current, in the desktop column and the top bar alike (`navCurrent`, `lib/nav.ts`). Future nested routes follow it without a change to the nav.
- **Repeatable entities and validation (CMS, Owner-approved 2026-12-20).** Repeatable entries are Entity cards in a Reorderable list, with the behaviour of EXPERIENCE.md "Repeatable entries" and "Reorder by dragging"; every form follows EXPERIENCE.md "Validation (CMS standard)". Both are the default for future CMS forms and entities.
- **Key–value rows (public, refinement 2026-12-20).** Rows of a key and a value (the Contact plate) share one key column sized to the longest key, up to a share of the panel's own width (a container query, never the viewport), so keys stay on one line while they fit and wrap only when the panel is too narrow; below the panel breakpoint each key sits above its value. No Locale-specific widths, forced `nowrap` or smaller type.
- **Ledger columns (public, Owner, 2026-12-31).** From `bp-medium` a ledger row (Profile: Experience, Skills, Education; every section of the accessibility statement) is a key column beside its content. Both the key and the gap are shares of the row, never fixed: key 22%, from 10rem to 15rem; gap 4.5%, from `6` (24px) to `12` (48px). Together they take about 26 to 30% of the row on a tablet and stop at the wide layout's 288px before `bp-max`. Long keys and dates wrap between words. The statement's Contact plate starts at the content column. One shared rule: `ledger-columns` in public-ui's `_layout.scss`.
- **Links to other websites** open in a new tab (`target="_blank"`, `rel="noopener noreferrer"`, a visually hidden "(opens in a new tab)" in the page's Locale; `ExternalLink`). Internal links, in-page anchors, the Language Switch and `mailto:` keep the normal behaviour.

### Interactive states (Owner-approved, 2026-12-24)

Story 17.2. One set of states for the public site, Preview and the CMS, by what a control means and how it ranks. One partial draws them (`@portfolio/public-ui/states.scss`); a new control takes a family from it, never tones of its own.

| Family | Rest | Hover | Pressed | Selected, open or current |
|---|---|---|---|---|
| **Primary** (signal plate) | `signal` | stays bright: 24% of the theme's light tone (`surface-raised` in Light, `ink` in Dark) mixed in, and a 2px `ink` edge | 9% `signal-ink`, and a 3px edge (Owner, story 19.2) | — |
| **Secondary** (buttons, Contact, Language and Theme switch, Menu, skip link, Preview bar) | the surface it sits on, `line-strong` edge | quiet fill, `ink`/`frame` edge | press fill, `ink` edge | `ink` plate with `surface` text; hovered 88% `ink`, pressed 78%: still inverted |
| **Destructive** (CMS dialogs) | `error` outline and text | 12% `error` tint, never filled | the tint and a 2px edge | — |
| **Navigation cells and rows** (header cells, Menu rows; CMS nav, sections, toggles, tools) | no fill | quiet fill (CMS nav 25% `line`, other CMS controls 40%) | press fill | the 3px bar, or the `ink` fill, stays; hover and press are added to it |
| **Text links** (`data` links; breadcrumb, Admin, Close in `ink`) | underline at half strength (`line-strong` in the `ink` ones) | full strength; in Light 2px too, and a `data` link's text darkens (60% `ink`) | one step wider: 2px, in Light 3px | — |
| **Linked titles** (identity, featured and rail titles; card and disclosure labels) | no underline | underlined | underlined in `ink` | — |
| **Linked rows** (Work rows, CMS list rows; story 20.3) | no fill, `line` under the row | quiet row fill, `ink`/`frame` line; the title is not underlined, a Work row's arrow goes ahead | row press fill | keyboard focus: the separators above and below as `focus` rails, over the row fill |
| **ADR ports** | `line-strong` edge, one tone off the surface | `data` edge with its wire; in Light a 14% `data` tint too | the tint in both themes, 2px edge | — |
| **Fields** (inputs, select, date picker, checkbox, radio) | `line-strong` edge | `ink`/`frame` edge (2px in Light on select and date) | `ink` edge | `$active-edge`; a checked box is `ink` |

- **Quiet fill:** `line` at 40% in Light, 80% in Dark, on the control's own surface. **Press fill:** `line` at 75% in Light, `line-strong` at 40% in Dark. On every surface each is at least 1.15:1 from the one before it, and its text stays above 4.5:1 (`tooling/token-contrast.test.mjs`). The CMS's plain controls and navigation keep the lighter Dark fills approved in 17.1; a current or open navigation control starts from its own stronger fill, so its hover and press are stronger too.
- **Drawn arrows** (Work titles, action links; Owner, 2026-12-24): with their link's hover, focus or press the arrow goes a third of an em ahead and two ticks of the measurement scale mark where it stood. It is drawn past its own box, so the layout does not move.
- **Timing:** hover eases over 120ms, in and out, on colour, and on a drawn arrow's short way ahead. Press, focus, disabled, selected and a theme switch change at once, also while hovered. Under reduced motion hover is instant too.
- **Nothing moves.** A state changes colours and line weights; a thicker edge grows inward.
- **Disabled** controls show neither hover nor press; an `aria-disabled` one still takes focus.
- **Focus** is always the Focus ring, on top of any state.
- **Linked rows** (story 20.3): a row with one destination is covered by its title's link, which stays one native link and one tab stop. Every state ends where the row's separators do (Owner, 2026-12-30): nothing stands out to the sides, and the content keeps `4` (16px) from both ends in every state, a CMS list's headings with it. Keyboard focus turns the two separators into `focus` rails of the Focus ring's width over the quiet fill, because a closed ring would stand out past the separators. In Light the row fill is `line` at 14% over the page's own ground, far quieter than a control's, and its press 40%; Dark keeps the control fills. No underline repeats the row's states. Another link in the row stands above the cover. Known cost: the row's text cannot be selected with the mouse.
- **Hit areas** (story 20.3): a text link is as wide as its content and at least 44px high (32px in the footer); the space beside it does nothing. Cells, buttons, ports and rows are targets as a whole.
- **Not controls:** plates that hold several links (featured platforms, entity cards) do not react; only their links do.

### Known drift from V2

| V2 | Here | Why |
|---|---|---|
| A highlighted phrase in the title band (*02*, *03*) | Not built | It needs a content field that marks the phrase; no story has it yet |
| The Homepage's brief activation on opening (M2) | Left out | Owner decision D2, 2026-12-24 |
| The header swap copies the bar | One bar, moved | One set of controls; only Contact is rendered in both of its places, one of them never drawn, so the keyboard follows what is seen |
| "L1" codes on Menu rows, "Close menu" as the open button's name | No codes; the name stays "Menu" with `aria-expanded` | The codes are the level nav's; a name that changes with the state says it twice |
| Slabs under the evidence board and the commercial note | None | This spine gives them no slab |

## Do's and Don'ts

| Do | Don't |
|---|---|
| Let composition, type, geometry and precision carry the cyberpunk identity | Excessive glow, blur, haze, glitch, particles, video backgrounds, decorative HUD panels |
| One glow per viewport (Dark lit edge *or* current station) | Two glows in one viewport, glow on text or controls |
| Readouts and labels that state true, published facts | Invented technical labels, decorative metrics, fake telemetry, false continuity |
| Signal on at most 2 plates per viewport (Homepage CTA the one exception); framed in graphite in Light | Dominant yellow blocks (D's oversized Contact CTA), signal as body text off-band |
| Chamfers from the three tokens; no radii | Ad hoc chamfer sizes, rounded corners, pills |
| Mono labels at 11px or more when they carry meaning | 9–10px labels for anything a reader needs |
| Standard Ukrainian letterforms, tested at 320px in real fonts | Fonts with Bulgarian-style Cyrillic defaults |
| Text for every state, label and warning; underlined links in text | Colour-only or icon-only state; colour-only links |
| Effects removable without touching layout; heights as minimums | Effects that hold up hierarchy or legibility; fixed heights that clip text |
| Light as ambitious as Dark, with its own contrast concept | Inverting Dark into Light, "neon on light" |
| CMS: calm, one current primary action, explicit words | CMS bands, ticks, wires, numerals, effects; redaction clichés anywhere |
| All-caps in display, nav and labels only | All-caps long-form; creative-agency styling (B) |
