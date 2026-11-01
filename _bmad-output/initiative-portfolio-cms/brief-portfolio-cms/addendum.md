---
title: "Addendum: Portfolio CMS Product Brief"
created: 2026-11-01
updated: 2026-11-01
---

# Addendum: Portfolio CMS Product Brief

Detail that informs the brief or downstream documents (PRD, UX, Architecture) but does not belong in the brief itself.

## A. Research digest: portfolio hiring signals (searched 2026-11-01)

The evidence is thin. Most "portfolio statistics" come from vendor or blog sources. Each point below is labelled by how much weight it can carry.

### What influences evaluators
- **[Survey]** CodePath, 200+ US engineering leaders, reported by Fortune on 2025-12-18. Signals that matter outside interviews: side projects/portfolio 38%, public code (GitHub) 34%, degree 23%. https://fortune.com/2025/12/18/tech-hiring-slow-but-not-fully-stalled-exclusive-codepath-data-new-secret-to-land-tech-role/
- **[Informal survey, 2021, dated]** Profy.dev, 60+ hiring managers. Most would look at a portfolio, but most said not having one doesn't hurt. "A bad design can make you look incompetent." https://dev.to/profydev/this-survey-among-60-hiring-managers-reveals-don-t-waste-your-time-on-a-react-portfolio-website-17ge
- **[Expert opinion, Ukraine]** dev.ua with EPAM, SoftServe, Ciklum, Railsware and others, 2026-03-05. For experienced candidates, what matters is explaining role, decisions and results, plus production context. Pet projects matter most for juniors and are never the sole basis for an offer. https://dev.ua/en/news/pet-1772692635
- No data on portfolio dwell time. The only figure is for CVs: 7.4s first scan (TheLadders, 2018). No evidence found on whether ADRs matter.

### AI-assisted work
- **[Survey, small]** Hire With Near, 41 US hiring managers, 2026-10-16. 76% expect AI tool use. Positive signals: reviews and tests AI output, can "explain every line they ship", names what they rejected. Red flags: "the AI handled that part", vague about own changes. https://www.hirewithnear.com/insights/how-to-interview-developers-for-ai-skills
- **[Survey, vendor]** Karat, 400 engineering leaders, 2026-01-07. 71% say AI makes skills harder to assess. https://karat.com/engineering-interview-trends-2026
- **[Survey, large]** Stack Overflow 2025 (developers). 46% distrust AI output accuracy. https://survey.stackoverflow.co/2025/ai
- Inference, not measured: AI involvement reads positively when human judgement is visible (decisions, rejected suggestions, tests). This supports Principle 1 and the teach-back note.

### Bold visual style
- No evidence found for conservative sectors (fintech, healthcare, enterprise). The general advice is opinion: lead with the business problem, and execution quality matters more under a bold style.

### Measuring portfolio success
- No benchmarks found. Blog practice: UTM-tagged links per channel (CV, LinkedIn, outreach) and logging whether interviewers mention the site. https://slategit.com/blog/utm-links-portfolio-which-channel-gets-you-interviews

### Gaps
No Nordic or EU data, no senior-level portfolio data, nothing on how a cyberpunk aesthetic is received.

## B. Locked MoSCoW: Should and Could (from the brainstorm, unchanged)

The Must and Won't items are summarised in the brief's Scope section. The full wording is in `../brainstorm-portfolio-cms-product-concept/brainstorm-portfolio-cms-product-concept.md` §9.

**Should**
- An accessibility statement page (accessibility compliance itself stays a Must)
- More ADRs, published progressively

**Could**
- An automated disclosure-status publishing gate (the simple checklist comes first)
- Featured-project and content-ordering management
- Content-freshness flags in the admin
- A PDF CV generated from CMS data
- More NDA-safe commercial case studies
- A "system view" interaction
- Heavier effects (3D, WebGL) that pass the performance budget
- A contact form, as a learning feature
- Basic privacy-friendly analytics

## C. Detail held for downstream stages

These are not repeated in the brief. Downstream workflows should read them from the brainstorm folder:
- **Architecture open questions** (rendering, publish pipeline, preview strategy, admin placement, auth, media, i18n model, token architecture, hosting cost, Next.js validation, the "why a custom CMS" ADR): `open-questions-handoff.md`, Winston section.
- **UX open questions** (visual concepts for both themes, identity carriers without motion, deep-link navigation, case-study and ADR layouts, the "available in English" label, the system view, motion budget, admin UX for infrequent use): `open-questions-handoff.md`, Sally section.
- **Design and quality detail** (what to fight to preserve and what to sacrifice first, theme rules, public-site priority order): brainstorm doc §7.
- **Content and NDA rules** (translation tiers, the two case-study classes, items for the NDA checklist): brainstorm doc §6 and the handoff's Planning section.
- **Development principles** (what AI may do and what the owner owns, learning walkthroughs, teach-back): brainstorm doc §10.
