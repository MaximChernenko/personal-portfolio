---
title: "PRD Addendum: Portfolio CMS"
status: final
created: 2026-11-01
updated: 2026-11-07
---

# PRD Addendum: Portfolio CMS

These notes came up during PRD discovery and are meant for downstream workflows. They are guidance for Architecture and UX, not requirements, and they make no decision those workflows own. The requirements themselves are in `prd-portfolio-cms.md`.

## A. Guidance for Architecture

- **MFA (FR-20, OQ-1).** The Owner wants MFA from the Technical MVP onward, provided it can be done safely without unnecessary custom authentication complexity. Assess methods and scope; using a provider rather than building custom auth is the implied preference. If MFA threatens the MVP target, raise the scheduling trade-off. Do not weaken security.
  - *Architecture outcome (PRD-H9, recorded 2026-11-07, Owner-approved):* authentication uses Better Auth running inside the product's own API, not a hosted identity provider. This departs from the implied provider preference above. Reasons recorded in Architecture for not using a hosted identity provider: its email-based recovery conflicts with FR-23, the API stays the sole owner of the Owner's data, and the backend learning goal. The choice is conditional on Architecture's AU-1 validation gate; if an essential requirement cannot be met, AU-1 is reopened, with no automatic fallback to a custom authentication system.
- **Unpublish and Delete extensibility (FR-31, FR-32).** These are MVP-cuttable. The content-state design should let them be added later without unnecessary rework.
- **Publish visibility (NFR-PUB-1).** The ≤ 1 minute target is provisional. The rendering and publishing strategy must report back how achievable it is and what it costs. FR-29 needs a way to tell *Publish requested* from *Live*, and to surface asynchronous failures on the item.
- **Reliability (NFR-REL-1).** Published pages must survive CMS, API or database downtime. No rendering or caching strategy is assumed.
- **Backups (NFR-REL-3).** Prefer managed infrastructure capabilities over custom backup systems.
- **Performance measurement (NFR-PERF-1, NFR-CI-2).** Define a repeatable mobile lab profile and a multi-run method. Avoid gates based on single runs. The JavaScript budget (NFR-PERF-4) is set once the rendering strategy is known.
- **Security scanning (NFR-SEC-4).** Critical, applicable findings block deployment. Low-confidence or non-exploitable findings go to review instead of blocking automatically.
- **Locale and preference handling (FR-12, FR-13, FR-38).** The behavior is fixed in the PRD: explicit locale URL first, then the stored manual choice, then the default (English for Locale, the system preference for Theme). Routing, persistence and the mechanism that prevents a wrong-Theme flash are open.
- **Security logging (FR-21).** Logs from the provider or infrastructure are acceptable. No custom log viewer is needed.
- **Save conflict detection (FR-25).** Saving stale content from another tab or device must be detected. Silent last-write-wins is not acceptable. The detection mechanism is open.
- **Slug redirects (FR-4).** Old published URLs, in every Locale, redirect permanently to the current canonical URL. Redirects are scoped to each item. No general-purpose redirect manager.
- **Singletons (FR-24).** The Homepage and Profile have no Unpublish or Delete. Experience Entries have their own Content State.
- **Brainstorm preliminary assumptions (to validate, not adopt):** a static-first public site, a protected admin area in the same frontend backed by a custom API, and Next.js. Rejected admin options and their reasons are in the brainstorm memlog.
- **ADR to write:** "Why a custom CMS". The Brief commits to it.

## B. Guidance for UX

- Wording and placement of the Language Availability Indicator (FR-14, FR-15) and of the Commercial Case Study evidence-nature statement (FR-9). The tone must be clear and neither defensive nor apologetic.
- CMS UX for burst use: plain-language explanations of Content States, distinct confirmations (FR-34), a clear distinction between saved and unsaved (FR-25), and a clear distinction between *Publish requested* and *Live* (FR-29).
- NDA-safe Publishing Checklist presentation (FR-36). It must be quick, but it must not be possible to click through it as a single control.
- The Homepage singleton fields (FR-24): hero, introduction and featured content. Hero copy belongs to UX.
- **Binding design rules (brainstorm §7):**
  - Light and Dark are "two lighting conditions of one design world".
  - What stays shared across Themes, and what changes per Theme.
  - The character of each Theme. Dark: deep atmospheric surfaces with controlled neon accents. Light: bright surfaces with graphite and metallic detail and precise linework, the "same world in daylight".
  - The "fight to preserve" and "sacrifice first" lists.
  - Prefer cheaper ways to achieve the same effect: static compositions, optimized SVG, CSS effects.
- **Open UX items** are listed in the open-questions handoff (Sally section) and in PRD OQ-9. They include visual concepts for both Themes, identity carriers without motion, a Light Theme contrast concept that is not an inverted Dark, the deep-link navigation pattern and the motion budget.

## C. Guidance for Implementation Planning

- Carry over the development-process practices from brainstorm §10:
  - learning walkthroughs for auth, DB transactions, API design, caching, publishing and deployment
  - independent AI code review
  - teach-back notes and a "can explain it" entry in the Definition of Done for significant work (SM-6)
