# Extract: Product Brief (UX-relevant)

Sources (read in full): `brief-portfolio-cms/brief-portfolio-cms.md` (status: final, 2026-11-01), `brief-portfolio-cms/addendum.md`, `brief-portfolio-cms/.memlog.md`.
Citations: **B** = brief section, **A** = addendum section, **M** = memlog entry. Quotes are verbatim. `[PRD?]` = likely refined downstream; the PRD supersedes the Brief where they differ.

## 1. Vision, positioning, differentiation

- Product: "a bilingual (English and Ukrainian) professional portfolio for a Senior Frontend Engineer who is expanding into full-stack engineering. It runs on a custom single-user CMS that the owner builds end to end." (B Executive Summary)
- Two "equally weighted jobs": "make an experienced engineer's real level visible through evidence of judgement rather than a skills list, and give the owner the complete backend ownership their frontend-focused role does not." (B Executive Summary)
- "The product is its own proof." NDA work shown as "outcome-first, NDA-safe case studies with one fully public, deep case study of this system." (B Executive Summary)
- "A distinctive cyberpunk-inspired design system, in equally polished Light and Dark themes and built to WCAG 2.2 AA, makes it memorable without giving up discipline." (B Executive Summary)
- Differentiation (B What Makes This Different): "Most developer portfolios are a skills list plus project cards. The edge here is execution and evidence, not technology:"
  - "**The product is the proof.** Visitors can inspect the system behind the page: code, decisions, tests, CI, and measured accessibility and performance."
  - "**Judgement is visible.** ADRs and teach-back notes show human ownership of AI-assisted work, the signal hiring managers now look for"
  - "**Honesty is part of the design.** Frontend strength is stated plainly, backend is presented as growth, and NDA limits are respected openly."
  - "**Memorable but disciplined.** Distinctive design that stays accessible and fast."
- Positioning: "Senior Frontend Engineer, actively expanding into full-stack. The site shows established frontend experience alongside the ability to build complete applications, and never claims senior full-stack or backend expertise. There is no industry restriction; experience with complex commercial products, including financial ones, is relevant. Hero copy is left to UX." (B Who This Serves; M: "hero copy/visuals decided in UX")
- Guiding principle 2: "**Ambitious visual experience with disciplined engineering.** Bold, but never at the cost of accessibility, performance or clarity. Decorative cost is cut before identity." (B Guiding Principles)
- Guiding principle 3: "Nothing is claimed that can't be shown, no results are invented, and content is NDA-safe by default." (B Guiding Principles)
- Supporting rule: "every public feature is intentional and complete." (B Guiding Principles)
- Long-term vision: "a living portfolio and an evolving engineering case study" growing via "authentic commercial case studies, personal projects, ADRs and updated experience" over 2-3 years; title changes only with evidence. (B Vision) Implication for UX: content model/layout must accommodate growth and a future title change. (inference, not stated)

## 2. Audiences and needs (B Who This Serves)

| Audience | Priority | Need (verbatim) |
|---|---|---|
| Recruiters, hiring managers | Primary | "Level, expertise and role fit within seconds, on any device. Contact is easy to find." |
| Engineering leaders (Tech Leads, EMs) | Primary | "Depth, decisions and problem-solving. Red flags: badges without judgement, unjustified complexity, decisions the owner can't explain." |
| Potential clients | Secondary | "Commercial experience, maintainable delivery, outcomes over technology lists." |
| Ukrainian-speaking visitors | Cross-cutting | "Core (Tier-1) content in Ukrainian." |
| Keyboard and AT users | Cross-cutting | "A full WCAG 2.2 AA experience in both themes." |
| Owner as CMS admin | Internal | "Occasional use that stays safe and understandable." |

- Time-to-assessment: only "within seconds" (recruiters). No quantified dwell target. Research: "No data on portfolio dwell time. The only figure is for CVs: 7.4s first scan (TheLadders, 2018)." (A §A)
- Entry-point rule: "From any entry page, a visitor can see who the owner is, their level and how to make contact." Project/case-study pages "each has its own shareable URL." (B The Solution)
- Expert opinion (A §A, dev.ua): for experienced candidates "what matters is explaining role, decisions and results, plus production context."
- AI-assisted work signals (A §A, Hire With Near): positive = reviews/tests AI output, can "explain every line they ship", names what they rejected; red flags = "the AI handled that part", vagueness. Inference: "AI involvement reads positively when human judgement is visible (decisions, rejected suggestions, tests)."
- "A bad design can make you look incompetent." (A §A, Profy.dev 2021, dated)

## 3. Success criteria relevant to UX (B Success Criteria)

- Launch: "Every Must item is done. No public experience is unfinished or misleading."
- Quality: "WCAG 2.2 AA and the performance targets are met on the actual final design, in both themes." Performance targets "set in planning" `[PRD?]`.
- Reliability: "Previously published public pages stay accessible while the CMS or API is down." No rendering/caching strategy assumed.
- CMS usability: "The owner edits, previews and publishes confidently without repeatedly consulting technical documentation." (M: the "4-week-absence test" was dropped.)
- Career readiness: portfolio becomes "the central reference for the refreshed CV and LinkedIn. Visits and interview feedback are signals, not thresholds."
- Hiring outcomes explicitly not success thresholds.
- Measuring (A §A): no benchmarks; blog practice = UTM links per channel, logging interviewer mentions. Analytics is a Could.

## 4. Content to showcase and NDA constraints

- Homepage "leads with identity." Project and case-study pages "lead with outcomes." (B The Solution)
- Launch content: "a polished homepage, experience, skills and a few honest NDA-safe projects; contact by email, GitHub and LinkedIn; no broken links or placeholders." (B Scope, Launch)
- "an identity-first header on every page"; "self-contained, shareable case-study pages" (B Scope, Launch)
- Deep case study of this project covers: "the problem and constraints, role and decisions, the architecture, 2–3 ADRs, test, accessibility, performance and CI evidence, public GitHub links, and an honest account of the BMAD and Claude Code contribution." (B Scope, Evidence)
- Teach-back notes are part of visible judgement (B What Makes This Different).
- NDA: commercial work "can't be shown as code, metrics or screenshots" (B The Problem); "Commercial work appears as NDA-safe narratives" (B The Solution); "NDA limits are respected openly" (B Differentiation). NDA-safe publishing checklist is a Launch Must; PM/employer check before publishing any commercial case study (B Key Risks). Automated disclosure-status gate = Could (A §B).
- Translation tiers: "all Tier-1 content complete in both English and Ukrainian (Tier-2 may stay English-only)" (B Scope, Language). Tier definitions and "two case-study classes" live in brainstorm doc §6 (A §C) `[PRD?]`.
- Commercial experience areas to surface: "complex business logic, integrations, accessibility, security, performance optimisation and architectural improvements" (B The Problem).
- Accessibility statement page = Should (A §B).

## 5. Visual / brand / tone direction (verbatim)

- "A distinctive cyberpunk-inspired design system, in equally polished Light and Dark themes and built to WCAG 2.2 AA, makes it memorable without giving up discipline." (B Executive Summary)
- "A single cyberpunk-inspired design system, with two equally polished lighting conditions, carries the experience. Its identity is complete with motion off, and effects only enhance it." (B The Solution)
- "Bold, but never at the cost of accessibility, performance or clarity. Decorative cost is cut before identity." (B Principle 2)
- "a cohesive cyberpunk design system with Light and Dark complete" (B Scope, Launch)
- "identity that works with motion off, and progressive enhancement" (B Scope, Launch)
- "**Cyberpunk light theme.** It needs its own contrast concept, not an inverted dark theme." (B Key Risks)
- "**Conservative employers.** There is no evidence either way on how this styling lands with them." (B Key Risks)
- "**Memorable but disciplined.** Distinctive design that stays accessible and fast." (B Differentiation)
- Bold style research: "No evidence found for conservative sectors (fintech, healthcare, enterprise). The general advice is opinion: lead with the business problem, and execution quality matters more under a bold style." Gaps: "nothing on how a cyberpunk aesthetic is received." (A §A)
- Tone: honesty; "Frontend strength is stated plainly, backend is presented as growth" (B Differentiation).
- Not found in Brief: the words "futuristic" or "HUD". No palette, typography or motion specifics.

## 6. Accessibility, i18n, performance, responsive

- WCAG 2.2 AA "verified with automated and manual tests across both themes and the key user journeys" (B Scope, Launch).
- From day one (MVP): "semantic HTML, accessible forms, keyboard operation, visible focus and error feedback." (B Scope, MVP)
- Out of scope: "a stripped-down accessible fallback design" (B Out of Scope), i.e. the main design itself must be accessible.
- i18n: EN and UK; MVP = "an EN/UK-ready content model and routing, with minimal translation"; Launch = Tier-1 complete in both, "localised Open Graph previews" (B Scope).
- Performance: "performance targets (set in planning) and SEO" `[PRD?]`; heavier effects (3D, WebGL) only if they "pass the performance budget" (A §B).
- Responsive: "responsive design for desktop and mobile"; recruiters assess "on any device" (B).
- Preliminary tech: Next.js, admin in same frontend, "a static-first public site" (B Preliminary Assumptions, to be validated in Architecture) `[PRD?/Arch]`.

## 7. CMS / owner experience

- "A single-user CMS that is the source of truth for all portfolio content. The owner edits structured content in both languages, previews drafts through the real public components, and publishes with clear success or failure feedback. There are no file edits, commits or deployment steps. The CMS is used in bursts, so it must stay understandable after long gaps." (B The Solution)
- Launch CMS: "single-user auth, a structured reusable content model, drafts, real-component preview, publish feedback, media handling, localised content, and a lightweight Tier-1 translation-status indicator." (B Scope, Launch)
- MVP: Edit → Preview → Publish for at least one content type ("preferably Projects"); "Draft and Publish with feedback"; "a minimal draft preview using the real public components, for that content type only"; "theme-ready design tokens and a basic working UI" (no final themes; M). Media upload deferred to Launch (M).
- Risk: "Draft preview. Using the real public components is likely the hardest item... Validate it early." (B Key Risks)
- Could: featured-project/content-ordering management; content-freshness flags in admin (A §B).

## 8. Scope

- **Technical MVP:** access-restricted staging, "not indexed or promoted"; ~2 months from implementation start (provisional). Never-cut list in B Scope. Full cyberpunk design and polished dual themes deferred to Launch (M).
- **Professional Launch:** all Musts (§4-7 above). "The site is shared and listed on the CV only when every Must item is done."
- **May be unfinished at launch:** "advanced CMS features, extensive case studies and ADRs, extra effects, the PDF CV and advanced analytics." (B)
- **Out of scope** (B Out of Scope):
  - "A contact form at launch; services, pricing or freelance pages"
  - "Multi-user editing, approval workflows, inline editing, real-time collaboration, complex version history, a generic CMS platform"
  - "LinkedIn sync, ATS integrations, multi-version resumes, per-employer versions or personalised landing pages"
  - "A \"30-second mode\"; a stripped-down accessible fallback design; decorative particles and video backgrounds"
  - CV/LinkedIn refresh is downstream, no auto CV generation.

## 9. Addendum: parked / deferred ideas relevant to UX

- **Should:** accessibility statement page; more ADRs published progressively (A §B).
- **Could:** "A \"system view\" interaction"; "Heavier effects (3D, WebGL) that pass the performance budget"; "A contact form, as a learning feature"; PDF CV from CMS data; featured-project/content-ordering management; content-freshness flags in admin; more NDA-safe commercial case studies; automated disclosure-status gate; "Basic privacy-friendly analytics" (A §B).
- **Won't (rejected):** "30-second mode", stripped-down accessible fallback design, decorative particles, video backgrounds (B Out of Scope).
- **UX open questions handed to UX** (A §C, detail lives in `../brainstorm-portfolio-cms-product-concept/open-questions-handoff.md`, Sally section): "visual concepts for both themes, identity carriers without motion, deep-link navigation, case-study and ADR layouts, the \"available in English\" label, the system view, motion budget, admin UX for infrequent use".
- **Design and quality detail** (A §C, in brainstorm doc §7): "what to fight to preserve and what to sacrifice first, theme rules, public-site priority order". Not reproduced in the Brief; worth reading for design discovery.

## Items likely refined downstream (PRD/Architecture)

- Performance targets and budget values ("set in planning").
- Translation tier membership; the two case-study classes; NDA checklist items.
- Rendering/preview strategy (static-first is an assumption only); affects preview UX and publish-feedback states.
- Exact content types beyond Projects; media handling details.
- Delivery dates (all provisional).
