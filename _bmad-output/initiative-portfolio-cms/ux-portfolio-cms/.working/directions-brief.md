# Visual Directions: shared renderer brief

All four direction renderers read this file. Every direction uses the **same content and the same frames**, so the user compares personalities rather than content. Directions must differ in **composition, typography, geometry, atmosphere, hierarchy and cyberpunk intensity**, not just palette.

## Product and audience (binding)

- Bilingual (EN / Ukrainian) portfolio of a Senior Frontend Engineer who is actively expanding into full-stack, plus a single-user CMS. These mocks cover the **public site only**.
- Target first impression for a conservative Engineering Manager: **precision, depth, confidence, originality, premium craftsmanship**; an experienced engineer making deliberate technical and design decisions.
- They must NEVER think: "a flashy cyberpunk landing page compensating for a lack of serious engineering experience". Do not dilute into conservative minimalism either. Credibility comes from **typography, composition, geometry, depth, detail and disciplined hierarchy**, not decorative effects.
- Not a generic dev portfolio and not a SaaS dashboard. Use strong **editorial composition**, spatial rhythm and varied content presentation. HUD/technical elements are welcome but restrained. HUD aesthetics are "a metaphor for revealing internals, not hacker clichés".
- Light and Dark are **two lighting conditions of one design world** and equally ambitious. Dark: atmospheric depth + controlled neon accents. Light: bright surfaces + graphite/metallic detail + precise linework, "the same world in daylight". Light is NEVER an inverted Dark, and never neon text on a light background.
- Shared across themes: typography, geometry, HUD frames, layered compositions, components, navigation, hierarchy, depth. Varies per theme: surfaces/lighting, palette/accents, shadows/borders/glow, how depth is shown.
- **The identity must be complete with motion off.** Mocks are static. Glow, blur and gradients are optional enhancements; name which ones you used and what they cost.
- Avoid: glitch, terminal green on black, hacker clichés, gamer UI, particle fields, video backgrounds, excessive glow or blur, poor readability.
- Sacrifice first: particles, heavy video, WebGL without value, excessive blur/glow/animation layers. Prefer static compositions, optimized SVG and CSS effects.

## Hard constraints

- **WCAG 2.2 AA in both themes.** Body text ≥ 4.5:1; large text and UI component boundaries ≥ 3:1. Compute contrast for every text/background pair you use (write a tiny script in the scratchpad dir given in your prompt) and list the ratios in an on-page "Tokens & contrast" panel. Neon accents in Dark may be used as text only if they pass. In Light, accent hues used as text must be darkened to pass. Use bright accents as fills/lines only.
- Visible focus indicator shown on at least one link per theme (WCAG 2.4.7 / 2.4.11-style, ≥ 3:1 against adjacent colors).
- Evidence Labels are visible **text** (not color or icon alone).
- **Typefaces must support Cyrillic well.** Use Google Fonts via `<link>` with `display=swap`. Verify each family has a `/* cyrillic */` block by fetching `https://fonts.googleapis.com/css2?family=<Family>:wght@<w>&display=swap` with a desktop Chrome User-Agent via curl. Do not use families without Cyrillic. Do not use any family with "Russo" in its name. Also set system fallbacks.
- No JS. Inline CSS only (aside from the Google Fonts link). No images from the network; draw any graphics as inline SVG or CSS.
- Document every color hex value as tokens in a `<style>` comment block per theme, using semantic names: surface, surface-raised, ink, ink-muted, accent, accent-ink, line, focus, label-personal, label-commercial.

## Content (use verbatim; it's marked sample where it isn't real)

- Name: **Maksym Chernenko** / **Максим Черненко**
- Title: **Senior Frontend Engineer, actively expanding into full-stack** / UK: **Senior Frontend Engineer, розвиваюся у full-stack**
- Hero intro (sample copy, UX draft): "I build interfaces that hold up under real constraints, and I show the decisions behind them." / UK: "Створюю інтерфейси, які витримують реальні обмеження, і показую рішення, що стоять за ними."
- Primary expertise line (SAMPLE, pending Profile content; add a tiny "sample" tag): "TypeScript · React · Design systems · Accessibility · Performance"
- Header: name (links Home), Work, Profile, Contact, language switch showing the TARGET language ("УКР" on EN pages, "EN" on UK pages), theme toggle (icon button, 44×44). In Ukrainian: Роботи, Профіль, Контакти.
- Experience summary (sample, anonymized): "Senior Frontend Engineer · Product company, fintech · 2021–present"; "Frontend Engineer · Digital agency · 2018–2021". Add a link "Full profile →" / "Повний профіль →".
- Featured project: **Portfolio CMS**, label **Personal**, "A bilingual portfolio on a custom single-user CMS, built and operated end to end." Meta: "Case study · 3 ADRs".
- Footer line (if shown): "How this site is built →"

### Case Study fragment: "Portfolio CMS"
- Evidence label: **Personal**
- Summary: "A bilingual portfolio and the single-user CMS behind it, designed, built and operated end to end."
- Role: "Sole engineer: product, UX, frontend, backend API, database, CI/CD."
- Problem: "Recent commercial work is under NDA. The site must show real engineering judgement without exposing it, and give its author a real backend to own."
- Key outcomes (no invented numbers; budgets are labelled as budgets):
  - "Edit → Preview → Publish on real infrastructure"
  - "WCAG 2.2 AA in both themes and both languages"
  - "Mobile performance budget: LCP ≤ 2.5 s, CLS ≤ 0.1"
- Key decisions (the structured pattern: title, one-line rationale, optional ADR link):
  1. "Custom single-user CMS instead of a headless SaaS": "Owning the backend is half the point." → "ADR-001"
  2. "Managed auth provider instead of custom authentication": "MFA and recovery are too security-critical to reinvent." → "ADR-002"
  3. "Light and Dark as two lighting conditions of one system": "Neither theme is a reduced variant of the other." → "ADR-003"
  4. "Explicit Save; no autosave in the first release": "Predictable state beats convenience for a burst-use CMS." (NO ADR link: show the no-link state)
- Breadcrumb: Work › Portfolio CMS › Case study

### State variants (show each at least once across the file)
1. **Ukrainian fragment**: Case Study intro in Ukrainian (summary/role/problem translated naturally), then a Language Availability Indicator before the English-only body: "Далі текст англійською" or "Доступно англійською" (pick one, show it as clear text, not color-only), and the English body paragraph marked `lang="en"`. Also a Ukrainian Work-list link to an ADR with a text tag "англійською".
2. **Commercial label**: a small card or title block showing label **Commercial** plus the evidence-nature statement (neutral, not defensive): "Commercial work under NDA. Client details are anonymized, diagrams are simplified originals, and metrics appear only where approved."
3. **Focus state** visible on one link per theme.

## Frames (all in ONE self-contained HTML file per direction)

Page layout, top to bottom:
1. **Direction header**: name, cyberpunk intensity (n/5) with one line on what that means, a 3-sentence rationale, typefaces (+ "Cyrillic ✓ verified"), static identity carriers (what makes it recognizable with motion off), expensive effects used (and what to cut first), risks (honest: where this direction could tip into gamer/junior or into bland).
2. **Homepage hero, desktop, DARK**: frame 1280 × ~760, including the full header.
3. **Homepage hero, desktop, LIGHT**: same frame.
4. **Mobile row**: three 360-wide frames (~740 tall) side by side, plus one 320-wide frame:
   - 360 EN Dark Home (name + title must be visible in the first viewport: FR-1)
   - 360 EN Light Home
   - 360 UK Light Home
   - 320 UK Dark: header + hero top (the stress case). Use `overflow: visible` so any overflow is visible, not hidden.
5. **Case Study fragment, desktop**: Dark and Light side by side, each ~640 wide (or stacked at 1280 if your composition needs width). Include breadcrumb, label, title, summary/role/problem/outcomes, the key decisions pattern, and one evidence link.
6. **State variants strip**: Ukrainian fragment (one theme), Commercial label card (the other theme), focus states.
7. **Tokens & contrast panel**: both themes' token swatches with hex and computed contrast ratios for each text pair.

Frames should use a neutral presentation canvas (mid-grey #2a2a2a or similar) with a small caption above each, so both themes are judged fairly. Each frame is a real-looking page slice, near 1:1, not a thumbnail.

## Quality bar

These are the user's first look at the visual identity of their own portfolio, and the primary product goal is distinctiveness with credibility. Polish matters: considered type scale and leading, optical alignment, intentional whitespace, consistent geometry vocabulary, careful detail (hairlines, ticks, labels, corner treatments), and no lorem. Make it something a design lead would respect.

If Google Chrome is available at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`, render a headless screenshot of your file (`--headless=new --screenshot=<scratch path>.png --window-size=1440,6000 file://...`) and look at it (Read the PNG) to self-review and fix problems before returning: broken layout, overflow, unreadable contrast, a missing Cyrillic glyph fallback. If screenshotting fails, say so.
