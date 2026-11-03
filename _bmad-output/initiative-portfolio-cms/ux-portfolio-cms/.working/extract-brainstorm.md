# Brainstorm Extract for UX Discovery (portfolio-cms)

Source dir: `_bmad-output/initiative-portfolio-cms/brainstorm-portfolio-cms-product-concept/`
Citations: **[B]** = brainstorm-portfolio-cms-product-concept.md (line), **[1P]** = concept-one-pager.md, **[OQ]** = open-questions-handoff.md, **[M]** = .memlog.md (line; later entries override earlier).
Note: the Brief and PRD supersede the brainstorm on product scope. This file only captures the design and experience thinking. No design opinions have been added. Quotes are verbatim.

---

## 1. Visual identity principles (verbatim)

**Overall direction**
- [B 19] Through-line: "an authentic, technically mature, visually distinctive product that shows existing strengths while building new ones."
- [B 26] Principle 2: "**Ambitious visual experience with disciplined engineering**"
- [M 157] "Guiding phrase: ambitious visual experience with disciplined engineering, not maximum effects at any cost"
- [B 43] "**Creative [BOTH]:** build a distinctive cyberpunk-inspired design system as an explicit personal goal."
- [M 94] "(decision by user) [BOTH] Creating a distinctive cyberpunk-inspired design system is an explicit personal goal (futuristic interface language, atmosphere, typography, visual depth, technical detail, unconventional UI patterns)"
- [M 93] "(insight by user) Commercial work uses conventional minimalist corporate design systems; portfolio is deliberately the place for expressive, distinctive, ambitious design"
- [M 98] "(insight by coach) For a frontend-strong engineer the design system is first-class evidence; backend is honest growth evidence - two showcase pillars"
- [B 93] "**One intentional, futuristic, cyberpunk-inspired design system** [BOTH]. No stripped-down accessible fallback version."
- [M 49] "(decision by user) [PRODUCT] One intentional futuristic design system; no stripped-down accessible fallback version"
- [B 94] "Avoid excessive glitch, distracting motion, poor readability and hacker-terminal clichés, but never dilute it into a generic minimalist portfolio. Professionalism, a11y and performance are achieved *within* the bold system."
- [M 95] "No excessive glitch, distracting motion, poor readability, or hacker-terminal cliches - but do not dilute into a generic minimalist portfolio"
- [M 96] "Achieve professionalism, a11y, readability, performance WITHIN a bold cyberpunk design system, not by abandoning it; UX phase decides execution"
- [M 22] "(direction by user) Futuristic/distinctive visuals never at the expense of usability, accessibility, or performance"
- [M 15] "(direction by user) Quality bar: genuinely useful, visually distinctive, accessible, performant, production-ready"

**Identity metaphor and credibility vs gaming feel**
- [M 90] "(idea by coach) Identity = 'the engineer who shows the system'; HUD/terminal aesthetics as a metaphor for revealing internals, linking visuals to layered evidence"
- [M 89] "(question by coach) Positioning risk: heavy cyberpunk can read as gamer/junior to conservative hiring managers (fintech, healthcare, enterprise)"
- [B 222] Key risk: "**Positioning:** heavy cyberpunk styling can read as gamer or junior to conservative hiring managers (fintech, healthcare, enterprise)."
- [B 66] "Visitors should remember the engineer. Design and implementation reinforce that impression without competing with the content."
- [M 171] "(insight by user) What visitors remember should be the engineer, with design and implementation reinforcing that impression; effects/complexity never the site's primary purpose"
- [M 170] Exceptional = "... design memorable without competing with content"
- [B 52] Tech Lead red flags: "badges, claims or polish with no evidence of judgement; unjustified complexity; decisions the owner can't explain"
- [M 23] "(insight by user) Tech Lead red flags: tech badges + architectural claims + polished visuals without evidence of judgement; unjustified complexity; decisions the dev cannot explain"

**Complete without animation**
- [B 95] "The identity must be complete without motion. Motion, glitch, glow and transitions only enhance and never carry essential information. Respect `prefers-reduced-motion`; no flashing."
- [M 50] "(direction by user) Visual identity must not depend on animation: complete and distinctive with all non-essential motion off"
- [M 51] "(direction by user) Motion/glitch/glow/transitions enhance only, never carry essential information; respect prefers-reduced-motion; no flashing or distracting effects"
- [M 56] "(idea by coach) Static identity carriers: typography, HUD-style grid/frames, colour tokens, iconography, monospace accents; motion is a progressive-enhancement layer on top"
- [B 139] Must: "Identity works with motion off; progressive enhancement; measurable performance targets (set in planning)"
- [B 104] "**Progressive enhancement:** essential content and core identity load immediately; optional effects are layered on top."

**Fight to preserve / sacrifice first**
- [B 96] "**Fight to preserve:** futuristic typography and hierarchy; layered compositions, geometric UI and HUD elements; depth, lighting and atmosphere; quality micro-interactions; a cohesive identity in both themes."
- [M 152] "(decision by user) Fight to preserve: futuristic typography + hierarchy; layered compositions, geometric UI, HUD elements; depth, lighting, atmosphere; quality microinteractions + transitions; cohesive expressive identity in both themes"
- [B 97] "**Sacrifice first:** decorative particles, heavy video backgrounds, WebGL without meaningful value, excessive blur/glow/animation layers, and anything that significantly harms load, responsiveness or a11y. Look for cheaper ways to get the same effect (static compositions, optimized SVG, CSS effects, selective animation). 3D, WebGL and shaders are not ruled out up front."
- [M 154] "Performance must not reduce design to minimalism: seek cheaper implementations of the same effect (static compositions, optimized SVG, CSS effects, selective animation)"
- [B 105] "**Performance:** measurable targets are set in planning, and the real design is validated against them. Performance must not reduce the design to minimalism."

**Dark vs Light as lighting conditions**
- [B 98] "**Light and Dark are two lighting conditions of one design world.** Both are equally distinctive and polished; light is never a simplified alternative."
- [M 144] "TRIZ #6 resolved: Light and Dark = two lighting conditions of one futuristic design world; both equally distinctive and polished, light never a simplified alternative"
- [B 99] "**Shared across themes:** interface language and identity, typography, geometry, unconventional patterns, HUD frames, layered compositions, component system, navigation, hierarchy, sense of depth."
- [M 145] "Invariant across themes: interface language + identity; typography, geometric shapes, unconventional UI patterns; HUD frames, technical details, layered compositions; component system, navigation, hierarchy; sense of depth + sophistication"
- [B 100] "**Varies per theme:** surfaces and lighting, palette and accent treatment, shadows/highlights/borders/glow, how depth is shown."
- [M 146] "Varies per theme: backgrounds/surfaces/lighting; palettes + accent treatment; shadows/highlights/borders/glow; how depth is communicated"
- [B 101] "**Dark:** deep atmospheric surfaces, controlled neon accents, subtle illumination. **Light:** bright surfaces, graphite/metallic details, precise linework, high-contrast accents ("same world in daylight")."
- [M 147] "(idea by user) Dark: atmospheric deep surfaces, controlled neon accents, subtle illumination. Light: bright surfaces, graphite/metallic details, precise linework, high-contrast accents - same world in daylight"
- [M 32] / [B 221] "Cyberpunk light theme: neon on light backgrounds usually fails contrast. The light theme needs its own concept, not an inverted dark theme."
- [B 102] "Detects system preference, offers a manual toggle and remembers the choice."
- [M 31] "light/dark theme on public site - system preference detection, manual toggle, persisted choice, consistent design + readability + a11y in both"
- [M 148] "Both themes meet a11y + perf requirements; UX phase explores several visual concepts before committing"
- [M 149] "(idea by coach) [BOTH] Theme-as-lighting maps to layered design tokens (shared semantic tokens, per-theme primitives) - strong frontend evidence for the case study; for UX/architecture to evaluate"
- [M 184] (coach proposal) "theme-ready token architecture = Must; ship second theme only when equally polished" (superseded by [M 188]: both Light AND Dark complete at launch = MUST)

**Accessibility within the identity**
- [B 103] "**Accessibility:** WCAG 2.2 AA, built in from the start. Contrast, readability and visible focus in both themes; full keyboard and screen-reader support through semantic HTML. Essential content is never gated behind animation."
- [M 53] "Essential content available immediately, never gated behind animations"
- [M 55] "(idea by user) Case-study theme: a visually ambitious portfolio that stays accessible and performant"

**SEO/sharing visuals**
- [B 107] "Per-page, per-language metadata and Open Graph previews. No custom illustration per page."
- [M 114] "(idea by coach) [PRODUCT] Per-page, per-language link-preview cards (Open Graph) - the preview in LinkedIn/Slack/email is often the real first impression"

---

## 2. Motion and interaction ideas (with status)

| Idea | Status | Source |
|---|---|---|
| Motion, glitch, glow, transitions as enhancement only, never carrying essential info; respect `prefers-reduced-motion`; no flashing | Decided (direction) | [B 95], [M 51] |
| Quality micro-interactions + transitions | "Fight to preserve" (decided) | [B 96], [M 152] |
| 3D, WebGL, advanced animation, shaders | Not ruled out; "No heavy-effect list yet; keep creative freedom in UX phase" | [M 151], [B 97] |
| Heavier effects (3D/WebGL) that pass the perf budget | Could | [B 159], [M 210] |
| Decorative particles | Sacrifice first / Won't | [B 97], [B 165], [M 211] |
| Video backgrounds / heavy video | Sacrifice first / Won't | [B 97], [B 165], [M 211] |
| WebGL without meaningful value; excessive blur/glow/animation layers | Sacrifice first | [B 97], [M 153] |
| Excessive glitch, distracting motion | Avoid | [B 94] |
| "System view" interaction | Parked: "kept as a UX concept to explore later, not committed"; Could | [M 97], [B 158], [M 210] |
| Cheaper equivalents (static compositions, optimized SVG, CSS effects, selective animation) | Preferred approach | [B 97], [M 154] |
| "Extra visual effects and optional interactions" | May be unfinished at launch | [B 124], [M 126] |
| Theme toggle: system preference detection, manual toggle, persisted choice | Decided | [B 102], [M 31] |

---

## 3. IA, navigation and page ideas

**Entry and essentials-first**
- [M 17] "(idea by coach) Recruiter persona: phone, <30s, needs level / stack / contact before any visual effects"
- [M 18] "(idea by user) No separate '30-second mode' - fast access to essentials is a core principle of the whole homepage"
- [B 34] "**Essentials first, site-wide:** any page can be the entry point. No separate "30-second mode"."
- [M 108] "(decision by user) Any public page can be an entry point; essentials-first becomes a site-wide principle without repeating the homepage intro"
- [B 51] Recruiters: "Grasp level, expertise and role fit within seconds, on any device; contact easy to find"
- [M 170] "Exceptional = recruiter grasps level/expertise/role relevance in seconds; Tech Lead explores evidence of judgement and real problem-solving; responsibilities + outcomes over badges; credible, honest, NDA-safe, easy to navigate; great on all devices, accessible, performant; design memorable without competing with content"
- [M 172] "(insight by coach) The core capability is a purpose, not a feature; the load-bearing features are the identity-first entry view and the outcome-first project/case-study page"
- [B 61] "Identity-first entry view and outcome-first project/case-study pages carry the load. Show responsibilities and outcomes, not badges."

**Homepage**
- [B 130] Must: "Polished homepage (identity, experience, primary expertise); essentials-first on every page"
- [B 17] Identity statement (verbatim): "An experienced, product-minded software engineer who builds reliable, maintainable systems, understands the bigger picture, and makes thoughtful technical decisions."

**Header / profile / contact**
- [M 109] "(idea by user) Compact consistent header: name/brand, concise professional title, main navigation; profile + contact reachable from any page"
- [B 62] "A compact, consistent header (name/brand, concise title, main nav). Profile and contact are reachable from any page: "easy to discover, not impossible to ignore"."
- [M 113] "(direction by user) Identity + contact: 'easy to discover, not impossible to ignore'; cyberpunk language carried through navigation without hurting clarity; patterns decided in UX phase"
- [B 138] Must: "identity-first header on every page"
- [B 132] Must: "Contact via email, GitHub and LinkedIn"

**Projects, case studies, deep links**
- [M 110] "(idea by user) Self-contained case studies: summary, role, problem, key outcomes at the top"
- [B 63] "Every project and case study has its own shareable, self-contained URL (summary, role, problem and key outcomes at the top). Deep links work from any entry point."
- [M 112] "All deep links (projects, case studies, technical resources) work independently of entry point"
- [M 132] "(idea by user) Lightweight tailoring via selective linking: every project/case study has its own shareable URL; link directly to relevant evidence per application; self-contained project pages"
- [B 65] "Tailoring by selective linking only: one portfolio, no per-employer versions or personalized landing pages."
- [M 62] / [B 89] *(coach suggestion)* "Outcome-first case-study structure: context -> problem -> my role -> key decisions -> measurable outcome -> evidence links"
- [B 86-88] Two case-study classes: "Commercial: an NDA-safe narrative." / "Personal (this portfolio/CMS): deep public evidence (code, ADRs, tests, CI, perf)."
- [B 113-120] Launch case study of this project covers: "problem, goals and constraints; role and decisions; an understandable architecture overview; 2–3 meaningful ADRs; real evidence (tests, a11y checks, perf, CI/CD); public GitHub links; an honest account of what BMAD and Claude Code contributed"
- [B 82] "Use only simplified, original architecture diagrams." / [B 83] "Label every example clearly as commercial, personal or illustrative."
- [M 133] Featured-project / content-ordering management: "possible, not essential for MVP" (Could [B 154])

**Evidence / "proof" mechanics**
- [M 29] "(idea by coach) Layered evidence: surface (homepage, essentials) -> case study (narrative, decisions) -> receipts (ADRs, reports, CI, commits)"
- [B 33] / [M 26] "**Not an overwhelming technical report:** deep evidence lives in case studies; the main experience stays clean and accessible."
- [B 28] "Shared rule: nothing is claimed that cannot be shown (explainable decisions, measured a11y/perf, verifiable outcomes)."
- [M 25] "Claims backed by evidence: performance measurements, a11y audits, automated tests, CI/CD, architecture docs, meaningful code examples"
- [M 24] "(idea by user) Real ADRs (decision, alternatives, trade-offs, reasoning) instead of an 'AI overruled' log; AI involvement noted only when relevant"
- [M 28] "Present AI-assisted dev confidently as an intentional modern workflow, never defensively"
- [M 57] "(idea by coach) Public accessibility statement page with conformance target, audit results and known issues (layer-3 evidence)" (Should [B 149])
- [M 105] "Public site keeps working if the backend is down - the architecture itself demonstrates the 'reliable systems' identity claim"

**ADRs / deep pages**
- [M 111] "(idea by user) ADRs/technical artifacts show parent project/case study with easy way back; deep pages prioritize own content, no repeated personal info"
- [B 64] "ADRs and technical artifacts show their parent project with an easy way back. Deep pages don't repeat personal info."

**Language / i18n IA**
- [B 79] Translation tiers: "Tier 1 is always bilingual EN/UK (navigation, main public pages, home, experience, project descriptions/summaries). Tier 2 is English-only by design (ADRs, deep technical docs and case-study evidence)."
- [M 47] "(idea by coach) Visible language fallback: UK visitor entering English-only content sees an explicit 'available in English' label, never a silent switch"
- [M 183] (coach proposal, superseded by [M 187] UK Tier-1 complete at launch = MUST) "UK switcher hidden until Tier-1 UK content is complete (no half-translated site)"

---

## 4. CMS / owner UX ideas

- [M 33] Admin persona: "CMS used occasionally (not daily) - update experience/skills/profile, add projects with screenshots + tech details, write case studies, manage EN/UK content, refresh before job hunts"
- [B 56] "Occasional use (e.g. a refresh before a job hunt). Workflow must stay understandable after months away"
- [M 38] "(idea by coach) Admin pain for low-frequency use is forgetting: drafts + preview-before-publish so returning after months is safe"
- [M 174] "CMS core capability: seamless Edit -> Preview -> Publish of structured portfolio content through a convenient visual workflow"
- [M 175] "Advantage over Markdown+Git: no manual file editing, asset handling, commits or deployment thinking"
- [M 176] "(idea by user) Exceptional = intuitive structured editing; drafts to return to; realistic public-site preview; simple reliable publish with clear success/failure feedback; convenient localized content + images; understandable after months away"
- [B 69] "Single user (owner only). Convenient, polished, maintainable, no enterprise complexity."
- [B 71] "Drafts the owner can return to. Realistic preview through the real public presentation components."
- [M 86] "(idea by user) Borrow from C: realistic draft preview rendered with the actual public components and design system" -> became MUST [M 190]
- [M 83] Option C (inline) benefit noted: "immediate in-context visual feedback (real page, language, theme)" (C itself rejected; see section 5)
- [M 39] "(idea by coach) Translation completeness indicator in admin: shows which items lack UK (or EN) version" -> MUST, "lightweight, focused on required localized (Tier-1) content" [M 213]
- [M 48] "(idea by coach) CMS content model marks each field translatable vs single-language, so translation status only counts what must be translated"
- [M 40] "(idea by coach) Content freshness signal: admin flags items not updated in N months, useful for the pre-job-hunt refresh" -> Could [B 155]
- [M 71] Disclosure status per case study "(draft / anonymized / approved-to-name / approved-metrics) acting as a publish gate" -> removed from Should; "simple NDA-safe publishing checklist initially; automated enforcement later (COULD)" [M 191]
- [B 143] Must: "Simple NDA-safe publishing checklist"
- [B 75] / [M 120] PDF CV generated from CMS data: future, Could
- Admin placement: [M 85] "Current preference: option B - protected /admin section in the same frontend, backed by custom API (preliminary, for architecture review)"

---

## 5. Rejected or deferred UX/visual ideas (do not reopen without reason)

- **Separate "30-second mode"**: rejected; essentials-first is site-wide instead [M 18], [B 171].
- **Stripped-down accessible fallback design**: rejected; one design system [M 49], [B 171].
- **Generic minimalist portfolio**: rejected; "never dilute it into a generic minimalist portfolio" [B 94].
- **Inverted dark theme as light theme**: rejected; light needs its own concept [M 32].
- **Light theme as a simplified alternative**: rejected [B 98].
- **Inline/edit-in-place editing (option C)**: rejected/Won't. Reasons [M 84]: "awkward for structured content/SEO/media/translations/drafts; public UX cluttered by edit controls; needs strict public vs authenticated separation with server-side authz; admin deps must not bloat public bundle; predictable publish workflow matters more". [B 186]: "because of bundle size, security surface, cluttered public UX and awkwardness for structured content, media and translations."
- **Separate admin app (option A)**: Won't, preliminary [M 211], [B 186].
- **Decorative particles, video backgrounds**: Won't [B 165].
- **Per-employer versions, personalized landing pages, custom content configs**: Won't; tailoring via selective linking only [M 131], [B 170].
- **Services page, pricing, freelance features**: Won't; "experience + case studies carry client signals; revisit only on genuine need" [M 61].
- **Contact form at launch**: Won't. Reason [M 106]: "possible product-complexity trap (spam protection, delivery, GDPR storage) vs email/LinkedIn links"; [M 189] "email, GitHub, LinkedIn sufficient". Could later as [LEARNING].
- **Real-time collaboration, complex version history, multi-user, approval workflows**: Won't [B 166-167].
- **Custom illustration per page (OG)**: not required [M 192].
- **"AI overruled" log**: replaced by real ADRs [M 24].
- **Automated disclosure-status publish gate**: deferred to Could; checklist first [M 191].
- **"System view"**: parked (explore, keep or drop) [M 97], Could.
- **Content-freshness flags, featured-project ordering**: Could [B 154-155].
- **Advanced analytics**: may be unfinished at launch; basic privacy-friendly analytics is Could [B 124], [B 161].

---

## 6. Open questions handed to UX (verbatim)

From [OQ 73-129], "Sally (UX Designer)" (no IDs in source; checkbox list):
1. "**Explore several visual concepts for Dark and Light as two lighting conditions of one futuristic world, before committing to one.**" Constraint: "Dark: deep atmospheric surfaces, controlled neon accents, subtle illumination." / "Light: bright surfaces, graphite and metallic details, precise linework, high-contrast accents." / "Both themes must meet WCAG 2.2 AA and the performance targets."
2. "**Identity carriers that still work with all non-essential motion off.**" Constraint: "Candidate carriers: typography, HUD-style grid and frames, colour tokens, iconography, monospace accents. Respect `prefers-reduced-motion`. No flashing. Essential content must never wait behind animation."
3. "**Cyberpunk light-theme contrast risk.**" Context: "Neon on a light background usually fails contrast. The light theme needs its own visual concept, not an inverted dark theme." Constraint: "Contrast, readability and visible focus indicators are required in both themes."
4. "**Navigation pattern for visitors who arrive through a deep link: identity and contact should be "easy to discover, not impossible to ignore".**" Constraints: "A compact, consistent header with name or brand, a short professional title and the main navigation." / "Profile and contact are reachable from any page." / "Don't repeat the homepage intro on deep pages." / "Cyberpunk styling must not reduce clarity."
5. "**Page layouts for case studies and ADRs.**" Constraints: "Case studies are outcome-first: summary, role, problem and key outcomes at the top." / "ADRs show their parent project or case study, with an easy way back." / "Deep evidence stays in case studies. The main experience stays clean."
6. "**Visible language fallback for English-only content.**" Context: "A Ukrainian visitor who opens Tier-2 content should see an explicit "available in English" label, never a silent language switch."
7. "**"System view" concept: explore it, then keep or drop it.**" Context: "It fits the "engineer who shows the system" metaphor." Constraint: "It must not become the site's main purpose. Visitors should remember the engineer, not the effects."
8. "**Motion and effects within the performance budget.**" Context: "The owner has not made a list of heavy effects. 3D, WebGL, advanced animation and shaders are not ruled out." Constraints: "Preserve: futuristic typography and hierarchy, layered or geometric HUD compositions, depth and atmosphere, quality microinteractions." / "Cut first: decorative particles, heavy video, WebGL without real value, excessive blur, glow or animation layers." / "Prefer cheaper ways to get the same effect."
9. "**CMS admin UX for infrequent use.**" Context: "The main pain point is forgetting how it works between visits." Constraints: "Intuitive structured editing." / "Drafts the owner can come back to." / "Realistic preview." / "Clear publish feedback." / "Convenient handling of localized content and images." / "A translation-completeness indicator." / "Understandable after months away."

Also from [B 203-209] UX list: "Several visual concepts for both lighting conditions; identity carriers that work without motion"; "Navigation pattern for deep-link entry; header, identity and contact patterns"; "Case-study and ADR layouts"; "The "system view" concept (to explore, not committed)"; "Motion and effects within the performance budget"; *(suggestion)* "An explicit "available in English" label when a UK visitor reaches Tier-2 content, instead of a silent switch".

Shared with Architect (UX-adjacent) [OQ 51-53]: "**Design-token architecture for two themes.**" Constraint: "Identity, typography, components and hierarchy stay the same across themes. Surfaces, palettes, glow, shadows and the way depth is shown change per theme."
Planning-owned but gating UX [OQ 135-137]: "**Measurable performance targets.**" Constraint: "Targets must allow an ambitious design without forcing it into minimalism."

---

## 7. Anti-patterns named in the brainstorm

- "excessive glitch, distracting motion, poor readability and hacker-terminal clichés" [B 94]
- "generic minimalist portfolio" [B 94]
- Flashing; essential info carried by motion; content gated behind animation [B 95], [B 103]
- "decorative particles, heavy video backgrounds, WebGL without meaningful value, excessive blur/glow/animation layers" [B 97]
- Neon on light backgrounds (contrast failure); light theme as an inverted dark theme [B 221]
- Heavy cyberpunk reading as "gamer or junior" [B 222]
- Tech badges / skills lists over evidence: "Show responsibilities and outcomes, not badges." [B 61]; "badges, claims or polish with no evidence of judgement; unjustified complexity" [B 52]
- "overwhelming technical report" on the main experience [B 33]
- Repeating the homepage intro / personal info on deep pages [M 108], [B 64]
- Silent language switch for English-only content [M 47]
- Presenting AI involvement defensively [M 28]
- Invented/exaggerated results; reconstructed details shown as verified [B 35]; planned capabilities presented as achievements [M 140]
- Exposing unfinished functionality: "documenting the build in public ≠ exposing unfinished functionality" [B 37]; "No broken links, placeholders or unfinished sections" [B 146]
- Effects as the site's main purpose: "effects/complexity never the site's primary purpose" [M 171]
- Public UX "cluttered by edit controls" (inline editing) [M 84]
- Half-translated site [M 183]
