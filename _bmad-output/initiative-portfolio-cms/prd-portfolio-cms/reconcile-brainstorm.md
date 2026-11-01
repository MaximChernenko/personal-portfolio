---
title: "Input Reconciliation: Brainstorm → PRD (Portfolio CMS)"
created: 2026-11-01
step: PRD Finalize — input reconciliation (read-only)
sources:
  - ../brainstorm-portfolio-cms-product-concept/brainstorm-portfolio-cms-product-concept.md
  - ../brainstorm-portfolio-cms-product-concept/concept-one-pager.md
  - ../brainstorm-portfolio-cms-product-concept/open-questions-handoff.md
targets:
  - prd-portfolio-cms.md
  - addendum.md
precedence: The final Product Brief (../brief-portfolio-cms/) supersedes the brainstorm on conflict.
---

# Input Reconciliation: Brainstorm → PRD

Scope: still-valid brainstorm content only. Items the Brief superseded (MVP on production → access-restricted staging; positioning → "Senior Frontend Engineer, actively expanding into full-stack"), items parked/rejected, and *(suggestion)* items the owner did not adopt are not reported as gaps.

Verdict: the PRD carries the brainstorm well. The core product rules (layered evidence, ADR parent linking, field-level Tier marking, translation tiers, NDA rules, deep-link essentials, theme selection, motion safety, MoSCoW) are all present and mostly made testable. The remaining gaps sit in the design-rule layer (handed to UX only by a loose pointer), two Architecture open questions that are not carried anywhere, and a few small consequence-level omissions.

## 1. Still-valid ideas: coverage

| Brainstorm item (location) | PRD status | Where |
|---|---|---|
| Layered evidence model: surface → case study → receipts; not an overwhelming report (§2) | Covered | §1.2 "Evidence over claims, in layers" |
| ADRs show parent with a way back (§5) | Covered, testable | FR-11, FR-8 |
| Deep pages don't repeat personal info (§5) | Covered | FR-2 |
| Every project/case study has a shareable, self-contained URL (§5) | Covered | FR-4 |
| Field-level translatable / single-language marking (§12 suggestion, handoff Winston) | Resolved | FR-24 (required/optional + Tier-1/Tier-2/not localized), FR-17 |
| Translation tiers (§6) | Covered, refined | Glossary Tier-1/Tier-2, FR-14, FR-15 |
| "Available in English" label instead of silent switch (§12, handoff Sally) | Resolved | FR-14, Language Availability Indicator |
| Content structured for reuse (PDF CV) (§5) | Covered | FR-24 |
| Tailoring by selective linking only, no per-employer versions (§5, §9 Won't) | Covered | §7 Non-Goals |
| Two case-study classes (§6) | Covered | Glossary, FR-9, FR-35 |
| NDA rules + checklist items (§6, handoff Planning) | Resolved | FR-36 items 1–8 |
| Label every example Commercial/Personal/Illustrative (§6) | **Partial** — see Gap 4 | Glossary, FR-9 statement, FR-36 item 5 |
| Compact header: name/brand, **concise title**, main nav (§5, handoff Sally) | **Partial** — see Gap 3 | FR-2 tests name/brand + nav only; UJ-1 step 1 says name + title |
| Outcome-first **project** pages; projects "with screenshots and tech details"; "responsibilities and outcomes, not badges" (§5) | **Missing** — see Gap 4 | FR-8 covers Case Studies only; no Project field set or page order |
| Profile and contact "easy to discover, not impossible to ignore" (§5) | Partial | FR-3 sets the reach bar; the "not intrusive" half is not handed to UX |
| Light/Dark as two lighting conditions of one design world; shared vs per-theme rules; Dark/Light character (§7) | **Missing from PRD** — see Gap 1 | FR-38 only says "neither is a reduced variant" |
| Fight-to-preserve / sacrifice-first lists; "look for cheaper ways to get the same effect"; 3D/WebGL not ruled out (§7) | **Missing from PRD** — see Gap 1 | Only SM-C1 "decorative cost is cut before identity", NFR-PERF-4 (3D/WebGL within budget), §7 Won't (particles/video) |
| Public-site priority order 1–5 (§7) | **Missing** — see Gap 2 | Only #5 is realized (NFR-REL-1); #4 (hosting/ops cost) appears nowhere |
| Progressive enhancement: essential content + identity load first, effects layered (§7) | Covered (light) | FR-1 (text, no effects), FR-39, UJ-1 edge case, §6.2 |
| Motion: identity complete without motion, reduced motion, no flashing (§7) | Covered, testable | FR-39 |
| Theme: detect system pref, toggle, remember (§7) | Covered, testable | FR-38 |
| SEO/OG per page, per language; **no custom illustration per page** (§7, §9 Must) | Partial — see Gap 5 | FR-16, FR-40; the "no per-page illustration" bound is missing |
| Learning walkthroughs for auth, DB transactions, API design, caching, publishing, deployment (§10) | Missing — see Gap 6 | Only teach-back (principle 1, SM-6) is carried |
| Independent AI code review + automated testing; owner evaluates findings (§10) | Partial | NFR-CI-1 covers automated tests only |
| Teach-back DoD (§10) | Covered | §1.1 principle 1, SM-6 |
| Frontend-gravity risk → MVP weighted to backend slice (§13) | Resolved | §6.1 MVP purpose and never-cut list |
| Public site independent of backend uptime (handoff Winston) | Resolved, testable | NFR-REL-1, SM-4 |
| Admin bundle must not bloat public bundle (handoff Winston) | Resolved | NFR-PERF-3 |
| Strict public/admin separation, server-side authorization (handoff Winston) | Resolved | FR-19 |
| Localized media assets (handoff Winston: "localized assets") | Partial | FR-33 localizes alt text only; per-Locale image variants not addressed (route to Architecture/UX) |

### Incidental defects found while reconciling
- **FR-10** references "§4.x NDA-safe publishing". It should be **§4.7**.
- **Addendum B, last bullet** says "The open items in brainstorm §7". Brainstorm §7 holds design *rules*, not open items; the open UX items are in brainstorm §12 and the handoff's Sally section. The pointer is misleading (see Gap 1).
- **§0** says rendering, storage and technology "remain open for Architecture and UX (§9)", but §9 has no rendering or storage item (see Gap 2).

## 2. Open questions (open-questions-handoff.md)

Legend: **Resolved** = decided in PRD FRs/NFRs. **Carried** = in PRD §9 or addendum with an owner. **Implicit** = only covered by a blanket statement or as a dependency of another OQ. **Dropped** = not resolved and not carried.

### Winston (Architect)
| # | Question | Status | Where |
|---|---|---|---|
| W1 | Rendering strategy (SSG / ISR / hybrid) | **Implicit** | §0 blanket; named only as a dependency in OQ-2, OQ-6; static-first in addendum A as an assumption. No standalone OQ |
| W2 | Publish pipeline and failure handling | Resolved (behavior) + Carried (mechanism) | FR-29, NFR-PUB-1, OQ-2, addendum A |
| W3 | Real-component draft preview feasibility | Carried | OQ-6, FR-28 |
| W4 | Admin placement (option B) | Carried | Addendum A "preliminary assumptions" |
| W5 | Auth approach | Carried | §4.5 description, OQ-1, OQ-4, addendum A |
| W6 | Media handling and storage | **Implicit** | OQ-5 covers limits only; storage only via §0 blanket |
| W7 | i18n routing and content model | Resolved (model) + Carried (routing) | FR-12, FR-24, addendum A locale bullet |
| W8 | Design-token architecture for two themes | **Dropped** | Only "theme-ready design tokens" (§6.1). Not in §9 or addendum A |
| W9 | Hosting and ops cost | **Dropped** | Not mentioned; NFR-REL-2 covers SLA only |
| W10 | Public site independent of backend uptime | Resolved | NFR-REL-1 |
| W11 | Validate Next.js | Carried | Addendum A |
| W12 | ADR "Why a custom CMS" | Carried | Addendum A ("the Brief commits to it") |

### Sally (UX)
| # | Question | Status | Where |
|---|---|---|---|
| S1 | Visual concepts for both themes | Carried | OQ-9, addendum B |
| S2 | Identity carriers with motion off | Carried | OQ-9, addendum B |
| S3 | Light-theme contrast risk | Carried | Addendum B (no OQ entry) |
| S4 | Navigation pattern for deep-link entry; header, identity, contact patterns | **Implicit** | Requirement bar set by FR-2/3/4, but the pattern itself is not listed in OQ-9 or addendum B |
| S5 | Case Study and ADR layouts | Carried | OQ-9 |
| S6 | "Available in English" label | Resolved + Carried (wording) | FR-14, OQ-9, addendum B |
| S7 | "System view" | Carried | OQ-9, §6.2 Could |
| S8 | Motion and effects within budget | Carried | OQ-9 (motion budget), NFR-PERF-4 |
| S9 | CMS admin UX for infrequent use | Resolved + Carried | FR-34, FR-25, OQ-9, addendum B |

### Planning / Product
| # | Question | Status | Where |
|---|---|---|---|
| P1 | Measurable performance targets | Resolved + Carried (lab profile) | NFR-PERF-1, OQ-3 |
| P2 | Technical MVP slice | Resolved | §6.1 |
| P3 | Realistic effort range for Launch | Carried | OQ-8 |
| P4 | NDA checklist contents | Resolved | FR-36 |
| P5 | Which commercial projects at Launch | Carried | OQ-7 |
| P6 | Teach-back note | Resolved (already in handoff) | §1.1, SM-6 |

### Owner actions
| # | Question | Status | Where |
|---|---|---|---|
| O1 | Check disclosure rules with PM/employer | Resolved | FR-36 item 8, LR-4, UJ-5 |
| O2 | Translation-status indicator as Must | Resolved | FR-17 |

**Silently dropped:** W8 (design-token architecture), W9 (hosting/ops cost).
**Only implicit (weakly carried):** W1 (rendering strategy), W6 (media storage), S4 (deep-link navigation / header / contact pattern).

## 3. Dropped qualitative ideas (tone, feel, design personality)

PRD §1.2 captures: layered evidence, honest positioning, confident AI framing, "the engineer who shows the system", HUD as metaphor not cliché, bold but not generic-minimalist, remember the engineer, calm CMS. Not captured anywhere in PRD §1.2 or the addendum:

1. **"Two lighting conditions of one design world" / "the same world in daylight."** The central theme metaphor. Brief Solution keeps it; the PRD dropped it. Also the Dark (deep atmospheric surfaces, controlled neon, subtle illumination) and Light (bright surfaces, graphite/metallic details, precise linework, high-contrast accents) characters.
2. **Professional, not gamer or junior.** Brainstorm risk §13 and Brief risk "conservative employers": the style must not read as gamer or junior. §1.2 says "not hacker clichés" but omits professionalism as an explicit quality, and omits "avoid excessive glitch, distracting motion, poor readability".
3. **Preserve list as personality:** futuristic typography and hierarchy, layered/geometric HUD compositions, depth/lighting/atmosphere, **quality micro-interactions**, cohesive identity in both themes.
4. **"Look for cheaper ways to get the same effect"** (static compositions, optimized SVG, CSS effects, selective animation). SM-C1 keeps only the "cut decorative cost first" half.
5. **Contact "easy to discover, not impossible to ignore"** — the non-intrusive half of the contact principle.
6. **"Responsibilities and outcomes, not badges"** — applies to Skills and Projects, not only Case Studies.

Items 1–4 belong in UX guidance, not FRs.

## 4. Gaps and minimal fixes

| # | Gap | Location | Minimal fix |
|---|---|---|---|
| 1 | Theme rules, preserve/sacrifice lists, "cheaper ways" and the "lighting conditions" metaphor are not carried; the addendum B pointer to "open items in brainstorm §7" is wrong | Addendum B last bullet; §1.2 | **Route to UX addendum:** replace the addendum B bullet with "Binding design inputs: brainstorm §7 (shared vs per-theme rules, Dark/Light character, preserve/sacrifice lists, cheaper-equivalent rule); open UX items: handoff Sally section." Optionally add "two lighting conditions of one design world" to §1.2 |
| 2 | Public-site priority order missing; hosting/ops cost and design-token architecture silently dropped; rendering strategy and media storage only implicit, although §0 points to §9 | §9; addendum A | **Route to Architecture addendum** + add one line to §9: "OQ-10 — Architecture decisions from handoff (Winston): rendering strategy, media storage, design-token architecture, hosting/ops cost, decided in the public-site priority order (1 fast load/nav, 2 SEO/a11y, 3 reliable publishing, 4 reasonable hosting/ops cost, 5 no unnecessary live-backend dependency). *Owner: Architecture.*" |
| 3 | FR-2 header test omits the professional title, which UJ-1 step 1 and the brainstorm require | FR-2 consequences | Change to "…the Owner's name or brand, professional title and the main navigation." Add the deep-link header/contact pattern (S4) to OQ-9 |
| 4 | Project pages have no outcome-first order or field set; the Evidence Label is tested only for Case Study Class, not for Projects or illustrative examples | FR-4 / §4.3; FR-9 | Add to FR-9: "Every published Project and Case Study shows its Evidence Label; an illustrative example inside a page can be marked Illustrative." Add a Project consequence (FR-4 or new FR in §4.3): "A Project page leads with summary, the Owner's role/responsibilities and key outcomes; technologies and screenshots follow." Field list → Architecture/UX |
| 5 | Localized OG previews lack the "no custom illustration per page" bound (locked brainstorm Must wording) | FR-16 | Add Out of Scope: "custom per-page OG illustration" |
| 6 | Development-process items (learning walkthroughs for auth, DB transactions, API design, caching, publishing, deployment; independent AI code review) not carried | Addendum (new §C) | **Route to Implementation Planning** via one addendum bullet pointing to brainstorm §10 |

Minor, no action needed unless convenient: fix the FR-10 "§4.x" → "§4.7" reference; add "professional, never gamer or junior" and "not impossible to ignore" to §1.2 or addendum B; note per-Locale image variants as an Architecture/UX question under OQ-5.
