# C × D Convergence: renderer brief

Working name: **"Engineered Megastructure"**. One prototype that unifies Direction C (Instrument) and Direction D (Megastructure Signage) with **equal creative influence**. This is a convergence experiment, not final approval.

Read in full before designing:
- `directions-brief.md`: the shared content, hard constraints and quality bar. All of it still applies unless overridden below.
- `direction-c-instrument.html` and `direction-d-megastructure.html`: study both closely, including tokens, type, geometry and the risks each one states.
- `.memlog.md`: in particular the last 7 entries, which hold the user's convergence decisions.

## The user's verdict (binding)

- C and D are **equal** preferences. Do NOT build "C with D accents" or "D with C components". Each influence must be structural.
- The target feel is **"a carefully engineered digital megastructure"**: ambitious, distinctive, sophisticated, technically precise.
- **Keep from C:** functional HUD readouts carrying *meaningful* professional info; disciplined hierarchy; visible connections from decision to ADR to evidence; precise linework and detailing; structured information modules; the sense of an engineered system.
- **Keep from D:** bold, confident display typography; strong editorial composition and unconventional spatial hierarchy; industrial-futuristic architectural geometry; signage-inspired elements; a memorable first impression.
- **Intensity:** Homepage hero about **4/5**. Case Study and long-form about **3/5**: same identity, with readability, hierarchy and evidence first.
- **Avoid:**
  - a dashboard layout, or HUD panels everywhere
  - dominant yellow blocks, especially an oversized Contact CTA
  - heavy all-caps in long-form text
  - invented labels or metrics implying false facts
  - excessive glow, blur or haze
  - B-style creative-agency styling
  - decoration without purpose
  - any type that hurts readability or Ukrainian letterforms

## Proposed design grammar (from the facilitator)

You have creative freedom to improve on this grammar. It describes how the two influences can reinforce each other rather than sit side by side. If you deviate, say why.

1. **The shared motif is the measurement scale.** C's tick rulers and D's level/zone strip are the same idea. Make the tick scale the connective tissue between header, section boundaries, the case-study rail and the readout.
2. **The level strip is real wayfinding, not decoration.** Under the header, a thin strip shows the page's true depth in the IA: Home = L0, Work = L1, Project = L2, Case Study = L3, Public ADR = L4. Combined with the breadcrumb, it is functional (it tells you where you are), true, and pure D signage rendered with C precision. Do NOT invent other zone names such as "CONCOURSE". Every label must be true.
3. **One geometry vocabulary.** C's 45° chamfer becomes the universal corner for plates, signs, readouts and buttons. D's monumental horizontal bands and offset slabs provide the architecture. Corner brackets are used only on instruments, never on prose.
4. **Typography: D's scale with C's discipline.**
   - Monumental extra-condensed display, used for the name and short titles only.
   - A highly readable text face for long-form body. It may be non-condensed: readability wins at 3/5.
   - One mono for readouts, codes and labels.
   - Use at most 3 families, and keep weights lean because of the performance budget.
   - Consider a superfamily for coherence (for example Fira Sans Extra Condensed 800–900 for display plus Fira Sans for text). Alternatively, Alumni Sans for display if it is clearly more monumental, paired with a text face such as Onest or Fira Sans. For mono, Martian Mono (C) or JetBrains Mono (D): pick one.
   - Verify standard Ukrainian letterforms visually: д, т, в, ж, к, Д, Л. Sofia Sans is banned because it draws Bulgarian forms.
   - All-caps only for the display name, short titles and small mono labels. Long-form text is sentence case.
5. **Colour: one signal, one data channel.**
   - **Signal:** an amber-to-yellow between C's amber and D's signal yellow. Use it as framed plates and fills with dark ink, at most 1–2 plates per view, and moderately sized. It must never dominate.
   - **Data:** C's ice-cyan in Dark and a deep teal in Light. Use it for links, readout values and connectors.
   - A tiny red only for the level marker, or drop it.
6. **Readouts (C) mounted as signage (D).**
   - The hero has ONE readout instrument: role, vector (Frontend → full-stack), languages, and an experience timeline marked sample. It is styled like an illuminated sign plate mounted on the structure, not a dashboard card.
   - No other readout panels on the homepage hero.
7. **Decisions as platforms with ports.**
   - In the Case Study, key decisions are D's numbered "platform" rows with large numerals, combined with C's ADR port-and-wire connectors. Show the no-ADR state honestly.
8. **Evidence as a departure board.**
   - Evidence is a board-like list with honest columns: Type (Repository / CI / Accessibility / Performance / Process), Evidence (link text), Destination (domain, marked external).
   - No fake statuses, numbers or timestamps.
   - It fuses signage (D) with readout (C), and it is the "receipts" layer.
9. **The Case Study rail is both index and route.** C's § index rail and D's station rail merge into one rail of section stations. Show the current station.
10. **Dual-script micro-labels (D's signature), sparingly.**
    - At most one per major section: e.g. "Work / Роботи" in small mono.
    - The secondary-language part gets `lang` and `aria-hidden="true"`.
    - In Ukrainian UI the order flips.
11. **Depth per theme.**
    - **Dark, night megastructure:** layered planes and offset slabs, thin lit edges in signal or data colour, at most ONE soft glow per view, a faint structural grid. No blur or backdrop-filter.
    - **Light, daylight megastructure:** pale concrete and anodized-aluminium surfaces with a subtle sheen, hard offset shadows (from D), engraved hairlines (from C), black monumental type, and signal plates framed in graphite.
    - Light must look as engineered and as bold as Dark.
12. **Contact.**
    - A normal header control: a chamfered button with a visible label, plus the footer.
    - On the homepage it can be a modest, well-placed signal plate. Never a giant block.

## Frames (one self-contained HTML file)

Output: `/Users/maxim/Desktop/personal-portfolio/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/.working/direction-cxd-engineered-megastructure.html`

1. **Direction header.** Name; intensity (hero 4/5, long-form 3/5); a rationale that explains **how C and D each shaped the grammar**, as a short table of element, C influence, D influence; typefaces with Cyrillic and letterform verification; static identity carriers; effects used and what to cut first; honest remaining weaknesses and tensions.
2. **Homepage hero, desktop 1280, DARK.** Full header plus level strip, then a monumental name, positioning, the readout instrument, a featured work preview (Portfolio CMS as a platform row with ADR ports), and "How this site is built →". Show focus on one element.
3. **Homepage hero, desktop 1280, LIGHT.** The same.
4. **Case Study, desktop.** DARK and LIGHT, side by side at about 640 each, or stacked at 1280 if the rail needs width. Include:
   - breadcrumb and level strip (L3), label "Personal", title, standfirst/summary
   - role and problem as readout pairs
   - outcomes (budgets labelled as budgets)
   - all 4 key decisions as platforms with ADR ports, including the no-ADR state
   - the evidence board
   - the rail with the current station
   - at least one paragraph of real long-form body text at reading size, to prove readability at 3/5
5. **Mobile, 360 wide:**
   - EN Dark Home (FR-1: name and title visible in the first viewport)
   - EN Light Case Study top
   - UK Light Home
6. **320 UK Dark stress case:** header and hero top, with overflow visible.
7. **Header and navigation states at 360 (both themes across the set):**
   - **(a)** The full two-row header.
   - **(b)** The compact sticky header per decision H2: compact identity linking Home, Contact, and a Menu button.
   - **(c)** The Menu open, exposing Work, Profile, the language switch (visible "EN"/"УКР", described action "Switch to Ukrainian") and the theme toggle.
   - **(d)** The Contact panel open: Email, GitHub, LinkedIn rows of at least 44px, and a close control.
   - Annotate behaviour briefly: `aria-expanded`, Escape, focus return, no hover, and focus never obscured by the sticky header.
8. **State variants:** the Ukrainian Case Study fragment with the Language Availability Indicator and the English body in `lang="en"`; a Ukrainian Work link with the "англійською" tag; the Commercial label with the neutral evidence statement; focus states.
9. **Validation panel:**
   - Contrast table for every text and UI pair in both themes (computed).
   - Font files used (family, weights, roughly how many files).
   - Effects and their cost.
   - Reduced-motion note: the mock is static; describe intended motion such as the sticky header swap and the menu open, plus the reduced-motion alternative, which is an instant swap.
   - No-horizontal-overflow result per frame.
   - A zoomed Ukrainian glyph sample.

## Validation method (required)

- Use real Google Fonts with Cyrillic verified through the css2 API. Zoom visually into the Ukrainian glyphs.
- Measure for overflow: make a scratch copy of the HTML (in your scratch dir) with an injected script that measures each frame's `scrollWidth` against `clientWidth` and every header row's content width. Run headless Chrome with `--dump-dom` (plus `--virtual-time-budget` so fonts load) and read the results. Report them in the validation panel. The deliverable file itself stays JS-free.
- Screenshot with headless Chrome and self-review every frame. Fix issues before returning, iterating until it holds up.
- Quality bar: this is the identity of the user's portfolio, and they rated C and D both 4.5/5. The hybrid must be at least as strong as either, in both themes. It should be mature, intentional and memorable, not a collage.

## Return to the parent (compact, at most 20 lines)

- File path.
- The C/D influence split in 4–6 lines (element → which influence).
- Typefaces with the Cyrillic and letterform result.
- How Light achieves equal ambition, in one or two lines.
- Weakest contrast pair per theme.
- 320 UK fit: slack per header row.
- The 2–3 strongest elements.
- The 2–3 remaining weaknesses or tensions, each with a proposed resolution.
- What the screenshot review fixed.
