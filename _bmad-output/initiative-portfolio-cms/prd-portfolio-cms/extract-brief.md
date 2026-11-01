# Extract: Product Brief (Portfolio CMS) for PRD

Sources: `brief-portfolio-cms.md` (B, status: final, 2026-11-01), `addendum.md` (A), `.memlog.md` (M, line numbers). Read-only extract; quotes or close paraphrase only.

## 1. One-liner, vision, two jobs
- **One-liner (B Exec Summary):** "a bilingual (English and Ukrainian) professional portfolio for a Senior Frontend Engineer who is expanding into full-stack engineering. It runs on a custom single-user CMS that the owner builds end to end."
- **Two equally weighted jobs (B Exec Summary; M36):** (1) "make an experienced engineer's real level visible through evidence of judgement rather than a skills list"; (2) "give the owner the complete backend ownership their frontend-focused role does not." Goals "stay equally weighted" (M36); "both purposes equal" (M13).
- "The product is its own proof." NDA-safe outcome-first case studies + "one fully public, deep case study of this system" (B Exec Summary).
- **Problem (B):** CV/LinkedIn not meaningfully updated ~4 years, no portfolio; best work is under NDA; "Claims alone don't persuade"; growth gap (backend owned by dedicated BE engineers). No missed opportunity claimed; cost is forward-looking (avoid rushed result during urgent job search).
- **Solution (B):** one product, two web surfaces: public EN/UK portfolio + single-user CMS as source of truth. "There are no file edits, commits or deployment steps."
- **Vision (B Vision; M38):** 2–3 years, "living portfolio and an evolving engineering case study"; grows via authentic commercial case studies, personal projects, ADRs, (achievements — M38 only), updated experience; optional features only when they bring real value; CMS "never a generic or multi-user product"; no new major product direction (M38). Title changes to Full-Stack only with credible evidence of independent competence; no numeric threshold (B Vision; M37).

## 2. Users / audiences (B "Who This Serves")
| Audience | Priority | Needs |
|---|---|---|
| Recruiters, hiring managers | Primary | Level, expertise, role fit "within seconds, on any device"; contact easy to find |
| Engineering leaders (Tech Leads, EMs) | Primary | Depth, decisions, problem-solving. Red flags: "badges without judgement, unjustified complexity, decisions the owner can't explain" |
| Potential clients | Secondary | Commercial experience, maintainable delivery, outcomes over technology lists |
| Ukrainian-speaking visitors | Cross-cutting | Core (Tier-1) content in Ukrainian |
| Keyboard and AT users | Cross-cutting | Full WCAG 2.2 AA experience in both themes |
| Owner as CMS admin | Internal | "Occasional use that stays safe and understandable"; CMS "used in bursts, so it must stay understandable after long gaps" (B Solution) |
- Visitor journey (B Solution): "From any entry page, a visitor can see who the owner is, their level and how to make contact." Homepage leads with identity; project/case-study pages lead with outcomes, each with its own shareable URL.
- **Positioning (B; M34):** Senior Frontend Engineer, actively expanding into full-stack; "never claims senior full-stack or backend expertise"; no industry restriction; financial-product experience relevant. Hero copy left to UX.

## 3. LOCKED decisions
- Carried forward as settled, "do not reopen without cause": three guiding principles, locked MoSCoW, Technical MVP vs Professional Launch split, translation tiers, NDA rules (M8).
- Guiding principles (B Guiding Principles): (1) "AI-assisted implementation, human-owned engineering" — owner owns scope, approves significant architecture, must explain/defend every critical part; significant/unfamiliar work includes a "can explain it" note in its DoD. (2) "Ambitious visual experience with disciplined engineering" — "Decorative cost is cut before identity." (3) "Authentic professional positioning supported by credible evidence" — nothing claimed that can't be shown, no invented results, NDA-safe by default. Supporting rules: small well-justified stack; "challenge product complexity, not technical depth"; "every public feature is intentional and complete."
- Custom CMS is a deliberate choice (Markdown+Git could cover most needs); an honest ADR records it (B Solution; M44).
- CMS is source of truth for structured portfolio content; does NOT imply auto CV generation, LinkedIn integration/sync (M19; B Out of Scope).
- CV/LinkedIn refresh sequenced AFTER Professional Launch; not a blocker for MVP or Launch (M15; B Out of Scope "Downstream").
- MVP never-cut list (B Scope → Technical MVP; M27) — see §5.
- MVP visibility: separate access-restricted staging, not indexed/promoted; primary domain reserved for launch (B; M30).
- Site shared/listed on CV only when every Must is done; "The MVP allocation downgrades none of them" (B Professional Launch; M29).
- WCAG 2.2 AA from the start incl. MVP (M33).
- Success judged by asset and capability, not hiring outcomes (B Success Criteria; M36).
- Reliability: previously published pages stay accessible during CMS/API downtime — architectural requirement, no rendering/caching strategy assumed (B Success Criteria; M41).
- Title stays Senior Frontend Engineer (M37).
- Brief approved by owner, status final (M46).

## 4. MoSCoW
- UNCLEAR: brief says Must and Won't are "summarised" in its Scope section; full wording is in brainstorm doc §9 (A §B). Below is as given in these files.
- **Must** (= Professional Launch, B Scope):
  - Content: polished homepage, experience, skills, a few honest NDA-safe projects; contact by email, GitHub, LinkedIn; no broken links or placeholders.
  - Experience: cohesive cyberpunk design system with Light and Dark complete; responsive desktop + mobile; WCAG 2.2 AA verified with automated + manual tests across both themes and key user journeys; performance targets (set in planning) and SEO; identity that works with motion off, progressive enhancement; self-contained shareable case-study pages; identity-first header on every page.
  - Language: all Tier-1 content complete in EN and UK (Tier-2 may stay English-only); localised Open Graph previews.
  - CMS: single-user auth, structured reusable content model, drafts, real-component preview, publish feedback, media handling, localised content, lightweight Tier-1 translation-status indicator.
  - Evidence: one deep case study of this project (problem and constraints, role and decisions, architecture, 2–3 ADRs, test/a11y/performance/CI evidence, public GitHub links, honest account of BMAD and Claude Code contribution); NDA-safe publishing checklist; reliable CI/CD with basic automated checks.
- **Should** (A §B): accessibility statement page (compliance itself stays Must); more ADRs, published progressively.
- **Could** (A §B): automated disclosure-status publishing gate (simple checklist first); featured-project and content-ordering management; content-freshness flags in admin; PDF CV generated from CMS data; more NDA-safe commercial case studies; a "system view" interaction; heavier effects (3D, WebGL) that pass the performance budget; contact form as a learning feature; basic privacy-friendly analytics.
- **Won't** (B Out of Scope): contact form at launch; services, pricing or freelance pages; multi-user editing, approval workflows, inline editing, real-time collaboration, complex version history, generic CMS platform; LinkedIn sync, ATS integrations, multi-version resumes, per-employer versions, personalised landing pages; "30-second mode"; stripped-down accessible fallback design; decorative particles and video backgrounds.
- "May be unfinished at launch" (B): advanced CMS features, extensive case studies and ADRs, extra effects, PDF CV, advanced analytics.

## 5. Technical MVP vs Professional Launch
- **Technical MVP purpose (B):** "validate the complete Edit → Preview → Publish lifecycle on real infrastructure, not isolated CRUD." Target ~2 months after implementation starts (provisional; clock starts after Brief, PRD, UX, Architecture, Implementation Planning — M25). Functional deployed end-to-end product without full visual polish, content depth or launch feature set (M22).
  - Never cut: secure single-user admin authentication; real backend API and database; create/edit/persist ≥1 structured content type (preferably Projects); Draft and Publish with feedback; published content on deployed public frontend; minimal draft preview using real public components, for that content type only; real deployment and CI/CD with basic automated checks.
  - Foundations only: EN/UK-ready content model and routing, minimal translation; theme-ready design tokens and basic working UI ("no final themes", M28).
  - Accessible from day one: semantic HTML, accessible forms, keyboard operation, visible focus, error feedback.
  - Visibility: separate staging (real infra, HTTPS, DB, CI/CD), restricted access, not indexed/promoted.
  - Deferred to Launch (M29): media upload/management; full cyberpunk design + polished dual themes; complete Tier-1 localisation; more content types + richer CMS; full content, case studies, a11y, SEO.
  - Capacity rule (B; M43): simplify implementation depth and drop optional capabilities first; never compromise security, accessibility, correctness, essential end-to-end workflow; if still unrealistic, raise the scheduling trade-off explicitly; validate preview feasibility early. UNCLEAR: M23 says "reduce MVP scope rather than postpone first release", while final B/M43 say surface the scheduling trade-off if still unrealistic — B/M43 is the later wording.
- **Professional Launch:** = all Must items (§4). Date set once MVP works (B Guardrails; M24). Launch success: "Every Must item is done. No public experience is unfinished or misleading."

## 6. Content model & types
- Content mentioned: homepage, experience, skills, projects (preferred first MVP type), case studies (NDA-safe commercial + one deep public case study of this system), ADRs, contact (email/GitHub/LinkedIn), teach-back notes (UNCLEAR whether published content or internal dev artifact), accessibility statement (Should).
- Two case-study classes and translation tiers are defined in brainstorm §6 (A §C) — not detailed here. UNCLEAR: which content is Tier-1 vs Tier-2.
- Fields: not specified. "Structured, reusable content model" (B; M16 — reusable because portfolio becomes source for CV/LinkedIn).
- Lifecycle: Edit → (Draft) Preview → Publish with "clear success or failure feedback" (B Solution). Preview via real public components (MVP: initial type only; Launch: real-component preview generally).
- Versioning: "complex version history" is Won't. UNCLEAR: whether any simple history/unpublish/revert is expected.
- Media handling: Must at Launch, deferred from MVP.
- Ordering/featured and freshness flags: Could.

## 7. Admin / auth / permissions
- Single user (owner) only; "secure single-user admin authentication" (B). No roles; multi-user, approval workflows Won't.
- Auth method: not stated (deferred to Architecture, A §C).
- Admin placement: preliminary assumption "a protected admin area in the same frontend, backed by a custom API" ("admin option B", M9).
- Admin UX for infrequent use = UX open question (A §C). Must be usable "without repeatedly consulting technical documentation" (B; 4-week-absence test dropped, M35).

## 8. Localization (EN/UK)
- Launch: all Tier-1 content complete in EN and UK; Tier-2 may stay English-only; localised OG previews; lightweight Tier-1 translation-status indicator in CMS (B).
- MVP: EN/UK-ready content model and routing, minimal translation.
- "available in English" label = UX open question (A §C) — implies a marker for untranslated Tier-2 content.
- i18n model = Architecture open question (A §C).
- UNCLEAR / not stated: fallback rules, URL scheme, default language, language-switching behaviour, hreflang.

## 9. NDA-safe publishing
- "NDA-safe by default" (Principle 3). Must: NDA-safe publishing checklist. Could: automated disclosure-status publishing gate ("the simple checklist comes first").
- Mitigation: checklist + "checking with the PM or employer before publishing any commercial case study" (B Key Risks).
- Commercial work can't be shown as code, metrics or screenshots (B Problem); appears as NDA-safe narratives, outcome-first.
- Checklist items: in brainstorm §6 and handoff Planning section (A §C) — not detailed here. UNCLEAR whether the checklist is in-CMS or a process document.

## 10. Design, a11y, performance, SEO, security, privacy, ops
- **Design:** single cyberpunk-inspired design system, two "equally polished lighting conditions" (Light, Dark). "Its identity is complete with motion off, and effects only enhance it." Light theme "needs its own contrast concept, not an inverted dark theme" (B Risks). No stripped-down accessible fallback design; no decorative particles/video backgrounds; 3D/WebGL only Could and must pass perf budget. Theme rules and preserve/sacrifice priorities: brainstorm §7.
- **Accessibility:** WCAG 2.2 AA in both themes; MVP baseline: semantic HTML, accessible forms, keyboard, visible focus, error feedback; Launch: automated + manual verification across both themes and key journeys; validated "on the actual final design".
- **Performance:** "performance targets (set in planning)" — NO numbers stated. "Performance budget" referenced (Could item). Motion budget = UX open question.
- **SEO:** Must at Launch; localised OG previews; staging not indexed.
- **Security:** secure single-user admin auth; owner judges security (Principle 1); never compromised under capacity pressure. No specifics.
- **Privacy/analytics:** basic privacy-friendly analytics = Could; advanced analytics may be unfinished at launch. UTM-tagged links per channel mentioned as blog practice (A §A).
- **Reliability:** published pages stay accessible during CMS/API downtime; no promise across unrelated infra failures.
- **Hosting/ops:** staging with HTTPS, DB, CI/CD, restricted access; primary domain reserved for launch; CI/CD with basic automated checks; hosting cost = Architecture open question. Deployable increments.

## 11. Success metrics / counter-metrics (B Success Criteria)
- Delivery: MVP live on staging ~2 months after implementation starts (provisional), Edit → Preview → Publish working.
- Launch: every Must done; no unfinished or misleading public experience.
- Quality: WCAG 2.2 AA + performance targets met on final design, both themes.
- Reliability: published pages accessible during CMS/API downtime.
- CMS usability: owner edits/previews/publishes confidently without repeatedly consulting technical docs.
- Learning: teach-back notes for significant work; owner explains major subsystems, decisions, failure scenarios "from understanding, not memorisation."
- Career readiness: portfolio is central reference for refreshed CV/LinkedIn; "Visits and interview feedback are signals, not thresholds."
- Counter-metrics: UNCLEAR — none explicitly named. Closest: hiring outcomes are explicitly NOT thresholds; no quantitative targets set.

## 12. Non-goals
- All Won't items (§4); downstream CV/LinkedIn refresh (no auto CV generation, no LinkedIn integration); claiming senior full-stack/backend expertise; generic or multi-user CMS ever (Vision); claiming any lost opportunity (M12).

## 13. Risks, open questions, assumptions
- **Risks (B):** scope vs capacity (buffer only from implementation depth); draft preview with real components — likely hardest, esp. if public site largely static, validate early; frontend gravity (MVP deliberately backend-weighted, M32); cyberpunk light theme; conservative employers (no evidence either way); NDA exposure; interview liability if owner can't explain AI-built parts; stale presence until launch (accepted).
- **Deferred to Architecture (A §C):** rendering, publish pipeline, preview strategy, admin placement, auth, media, i18n model, token architecture, hosting cost, Next.js validation, the "why a custom CMS" ADR.
- **Deferred to UX (A §C):** visual concepts for both themes, identity carriers without motion, deep-link navigation, case-study and ADR layouts, "available in English" label, system view, motion budget, admin UX for infrequent use, hero copy.
- **Open planning items:** performance targets (set in planning); Professional Launch date (after MVP works); MVP ~2-month target to validate against estimates.
- **Research gaps (A §A):** no Nordic/EU data, no senior-level portfolio data, nothing on cyberpunk reception, no dwell-time data, no evidence ADRs matter, no success benchmarks.

## 14. Technology / implementation mentions (keep OUT of PRD body)
- Next.js; protected admin in same frontend backed by custom API; static-first public site (B "Preliminary Assumptions (validated in Architecture)"; M9).
- Custom backend API + database (product-level requirement in MVP never-cut, but technology unspecified).
- CI/CD, HTTPS, staging env; GitHub (public links); BMAD and Claude Code (process/tools, also case-study content); Markdown + Git (rejected alternative); 3D/WebGL; design tokens; UTM links; rendering/caching strategy explicitly not assumed.

## 15. Tone / qualitative ideas an FR list could drop
- "The product is the proof": visitors can inspect code, decisions, tests, CI, measured a11y and performance.
- Honesty as design: frontend strength stated plainly, backend presented as growth, NDA limits respected openly; no invented results.
- Evidence of judgement > skills list; outcome-first pages; identity-first homepage and header.
- "Memorable but disciplined"; bold but never at the cost of a11y, performance, clarity.
- "Every public feature is intentional and complete"; "challenge product complexity, not technical depth"; "A focused, excellent product beats an expanding one."
- Honest account of AI contribution; "can explain it" DoD note; teach-back notes; name rejected AI suggestions (A §A inference).
- CMS must feel safe and understandable after long gaps (burst usage).
- Case-study pages self-contained and shareable (deep-link entry from CV/LinkedIn).
- Rhythm: deployable increments over piles of documents; regular scope reviews; capacity ~10–15 h/week (baseline, not cap); BMAD prep ~2–4 weeks soft upper target, sooner preferred.
- Research cue (A §A): "A bad design can make you look incompetent" — execution quality matters more under a bold style.
