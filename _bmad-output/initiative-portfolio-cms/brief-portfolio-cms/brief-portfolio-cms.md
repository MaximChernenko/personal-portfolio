---
title: "Product Brief: Portfolio CMS"
status: final
created: 2026-11-01
updated: 2026-11-01
initiative: portfolio-cms
inputs:
  - ../brainstorm-portfolio-cms-product-concept/brainstorm-portfolio-cms-product-concept.md
  - ../brainstorm-portfolio-cms-product-concept/open-questions-handoff.md
  - ../brainstorm-portfolio-cms-product-concept/concept-one-pager.md
  - ../brainstorm-portfolio-cms-product-concept/.memlog.md
---

# Product Brief: Portfolio CMS

## Executive Summary

Portfolio CMS is a bilingual (English and Ukrainian) professional portfolio for a Senior Frontend Engineer who is expanding into full-stack engineering. It runs on a custom single-user CMS that the owner builds end to end. It has two equally weighted jobs: make an experienced engineer's real level visible through evidence of judgement rather than a skills list, and give the owner the complete backend ownership their frontend-focused role does not.

The product is its own proof. Recent commercial work is under NDA, so the site pairs outcome-first, NDA-safe case studies with one fully public, deep case study of this system. A distinctive cyberpunk-inspired design system, in equally polished Light and Dark themes and built to WCAG 2.2 AA, makes it memorable without giving up discipline.

There are two milestones. The **Technical MVP** is an access-restricted staging deployment that proves the full Edit → Preview → Publish lifecycle, targeted at about two months after implementation starts. **Professional Launch** requires every Must item. Success is measured by the asset and capability created, not by hiring outcomes.

## The Problem

The owner is an experienced frontend engineer whose current level can't be seen from outside. Their CV and LinkedIn haven't been meaningfully updated in about four years, and there is no portfolio. In that time they have worked on commercial applications involving complex business logic, integrations, accessibility, security, performance optimisation and architectural improvements. None of it appears anywhere in a structured, credible form.

A CV refresh alone would not fix this:

- **The best work is confidential.** Most of it is under NDA, so it can't be shown as code, metrics or screenshots. A CV can list it but can't back it up.
- **Claims alone don't persuade.** Engineering leaders trust evidence of judgement (decisions, trade-offs, the ability to explain them) more than skill lists. They are wary of polished work its author can't explain.

There is also a growth gap. On the owner's commercial projects, dedicated backend engineers handle the backend, so the owner rarely gets to own a complete system: API design, data modelling, authentication and authorisation, security, integration, deployment and maintenance. The aim is real understanding, not a longer skills list.

No missed opportunity can be traced to this, and the brief claims none. The cost is forward-looking. When the next opportunity comes, there is nothing accurate to point to, and building it during an urgent job search would risk a rushed, superficial result.

## The Solution

One product with two web surfaces:

- **A public portfolio in English and Ukrainian.** The homepage leads with identity. Project and case-study pages lead with outcomes, and each has its own shareable URL. From any entry page, a visitor can see who the owner is, their level and how to make contact. Commercial work appears as NDA-safe narratives. This project is the deep public case study.
- **A single-user CMS** that is the source of truth for all portfolio content. The owner edits structured content in both languages, previews drafts through the real public components, and publishes with clear success or failure feedback. There are no file edits, commits or deployment steps. The CMS is used in bursts, so it must stay understandable after long gaps.

A single cyberpunk-inspired design system, with two equally polished lighting conditions, carries the experience. Its identity is complete with motion off, and effects only enhance it.

**Why a custom CMS:** Markdown and Git could cover most content needs. Building a custom CMS is a deliberate choice to develop and demonstrate independent, end-to-end engineering ownership. With commercial work under NDA, a system the owner fully controls can be shown openly. An honest ADR will record this.

## Guiding Principles

1. **AI-assisted implementation, human-owned engineering.** AI may generate code and propose architecture. The owner owns scope, approves significant architecture, judges trade-offs, security and quality, and must be able to explain and defend every critical part. Significant or unfamiliar work includes a "can explain it" note in its Definition of Done.
2. **Ambitious visual experience with disciplined engineering.** Bold, but never at the cost of accessibility, performance or clarity. Decorative cost is cut before identity.
3. **Authentic professional positioning supported by credible evidence.** Nothing is claimed that can't be shown, no results are invented, and content is NDA-safe by default.

Supporting rules: a small, well-justified stack; challenge product complexity, not technical depth; every public feature is intentional and complete.

## What Makes This Different

Most developer portfolios are a skills list plus project cards. The edge here is execution and evidence, not technology:

- **The product is the proof.** Visitors can inspect the system behind the page: code, decisions, tests, CI, and measured accessibility and performance.
- **Judgement is visible.** ADRs and teach-back notes show human ownership of AI-assisted work, the signal hiring managers now look for (addendum §A).
- **Honesty is part of the design.** Frontend strength is stated plainly, backend is presented as growth, and NDA limits are respected openly.
- **Memorable but disciplined.** Distinctive design that stays accessible and fast.

## Who This Serves

| Audience | Priority | What they need |
|---|---|---|
| Recruiters, hiring managers | Primary | Level, expertise and role fit within seconds, on any device. Contact is easy to find. |
| Engineering leaders (Tech Leads, EMs) | Primary | Depth, decisions and problem-solving. Red flags: badges without judgement, unjustified complexity, decisions the owner can't explain. |
| Potential clients | Secondary | Commercial experience, maintainable delivery, outcomes over technology lists. |
| Ukrainian-speaking visitors | Cross-cutting | Core (Tier-1) content in Ukrainian. |
| Keyboard and assistive-technology users | Cross-cutting | A full WCAG 2.2 AA experience in both themes. |
| Owner as CMS admin | Internal | Occasional use that stays safe and understandable. |

**Positioning:** Senior Frontend Engineer, actively expanding into full-stack. The site shows established frontend experience alongside the ability to build complete applications, and never claims senior full-stack or backend expertise. There is no industry restriction; experience with complex commercial products, including financial ones, is relevant. Hero copy is left to UX.

## Success Criteria

The project succeeds when it produces a professional asset and real capability. Hiring outcomes are outside the owner's control and are not thresholds.

| Area | Criterion |
|---|---|
| Delivery | The Technical MVP is live on staging about two months after implementation starts (provisional), with Edit → Preview → Publish working. |
| Launch | Every Must item is done. No public experience is unfinished or misleading. |
| Quality | WCAG 2.2 AA and the performance targets are met on the actual final design, in both themes. |
| Reliability | Previously published public pages stay accessible while the CMS or API is down. This is an architectural requirement. It does not promise availability through unrelated infrastructure failures, and no rendering or caching strategy is assumed. |
| CMS usability | The owner edits, previews and publishes confidently without repeatedly consulting technical documentation. |
| Learning | Significant work has teach-back notes. The owner can explain the major subsystems, their decisions and their failure scenarios from understanding, not memorisation. |
| Career readiness | After launch, the portfolio is the central reference for the refreshed CV and LinkedIn. Visits and interview feedback are signals, not thresholds. |

## Scope

### Technical MVP

**Purpose:** validate the complete Edit → Preview → Publish lifecycle on real infrastructure, not isolated CRUD.

**Never cut:**
- secure single-user admin authentication
- a real backend API and database
- create, edit and persist at least one structured content type (preferably Projects)
- Draft and Publish with feedback
- published content on the deployed public frontend
- a minimal draft preview using the real public components, for that content type only
- real deployment and CI/CD with basic automated checks

**Foundations only:**
- an EN/UK-ready content model and routing, with minimal translation
- theme-ready design tokens and a basic working UI

**Accessible from day one:** semantic HTML, accessible forms, keyboard operation, visible focus and error feedback.

**Visibility:** a separate staging environment (real infrastructure, HTTPS, database, CI/CD) with restricted access, not indexed or promoted. The primary domain is reserved for launch.

**When capacity is tight:** simplify implementation depth and drop optional capabilities first. Security, accessibility, correctness and the essential end-to-end workflow are never compromised. If the target still isn't realistic, raise the scheduling trade-off explicitly. Validate preview feasibility early.

### Professional Launch (all Must items)

The site is shared and listed on the CV only when every Must item is done. The MVP allocation downgrades none of them.

- **Content:** a polished homepage, experience, skills and a few honest NDA-safe projects; contact by email, GitHub and LinkedIn; no broken links or placeholders.
- **Experience:**
  - a cohesive cyberpunk design system with Light and Dark complete
  - responsive design for desktop and mobile
  - WCAG 2.2 AA, verified with automated and manual tests across both themes and the key user journeys
  - performance targets (set in planning) and SEO
  - identity that works with motion off, and progressive enhancement
  - self-contained, shareable case-study pages
  - an identity-first header on every page
- **Language:** all Tier-1 content complete in both English and Ukrainian (Tier-2 may stay English-only); localised Open Graph previews.
- **CMS:** single-user auth, a structured reusable content model, drafts, real-component preview, publish feedback, media handling, localised content, and a lightweight Tier-1 translation-status indicator.
- **Evidence:** one deep case study of this project. It covers the problem and constraints, role and decisions, the architecture, 2–3 ADRs, test, accessibility, performance and CI evidence, public GitHub links, and an honest account of the BMAD and Claude Code contribution. Also an NDA-safe publishing checklist, and reliable CI/CD with basic automated checks.

**May be unfinished at launch:** advanced CMS features, extensive case studies and ADRs, extra effects, the PDF CV and advanced analytics. The Should and Could items are in addendum §B.

### Out of Scope

- A contact form at launch; services, pricing or freelance pages
- Multi-user editing, approval workflows, inline editing, real-time collaboration, complex version history, a generic CMS platform
- LinkedIn sync, ATS integrations, multi-version resumes, per-employer versions or personalised landing pages
- A "30-second mode"; a stripped-down accessible fallback design; decorative particles and video backgrounds
- **Downstream:** refreshing the CV and LinkedIn after launch, from portfolio content. This involves no automatic CV generation and no LinkedIn integration.

### Preliminary Assumptions (validated in Architecture)

- Next.js
- a protected admin area in the same frontend, backed by a custom API
- a static-first public site

## Delivery Guardrails (provisional)

- **Capacity:** about 10–15 hours a week alongside a full-time job. This is a baseline, not a cap.
- **Preparation:** about 2–4 weeks for BMAD planning, as a soft upper target, not a deadline. Finishing sooner is preferred. It stays proportional and produces implementation-ready artifacts.
- **Technical MVP:** about two months from the start of implementation, validated against estimates. Estimates include learning, testing and review, not only code generation. Trade-offs follow the rule in Scope → Technical MVP.
- **Professional Launch:** the date is set once the MVP works.
- **Rhythm:** deployable increments over piles of documents or half-built features, and regular scope reviews. A focused, excellent product beats an expanding one.

## Key Risks

- **Scope vs capacity.** Almost all MVP capabilities are never-cut, so any buffer has to come from implementation depth.
- **Draft preview.** Using the real public components is likely the hardest item, especially if the public site ends up largely static. Validate it early.
- **Frontend gravity.** Launch Musts are mostly frontend work. The MVP is deliberately weighted toward the backend.
- **Cyberpunk light theme.** It needs its own contrast concept, not an inverted dark theme.
- **Conservative employers.** There is no evidence either way on how this styling lands with them.
- **NDA exposure.** Mitigated by the checklist and by checking with the PM or employer before publishing any commercial case study.
- **Interview liability.** If the owner can't explain AI-built parts, the core claim is undermined. Teach-back notes mitigate this.
- **Stale presence until launch.** Accepted.

## Vision

Over the next two to three years, this stays a living portfolio and an evolving engineering case study. It grows through authentic commercial case studies, personal projects, ADRs and updated experience. Optional features are added only when they bring real value. The CMS remains a tool for one person's portfolio, never a generic or multi-user product.

The positioning changes only as the evidence does. A Full-Stack Engineer title becomes appropriate once there is credible evidence of independent competence: designing, implementing, securing, testing, deploying and maintaining complete applications, including their backends. This project is a first piece of that evidence, not proof of senior backend expertise. Senior full-stack positioning would need broader, sustained responsibility. No set number of projects marks the threshold.
