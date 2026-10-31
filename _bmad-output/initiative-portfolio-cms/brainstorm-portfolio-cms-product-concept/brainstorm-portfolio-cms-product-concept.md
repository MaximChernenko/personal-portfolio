---
type: brainstorm-intent
initiative: portfolio-cms
source: .memlog.md
date: 2026-10-31
status: ready-for-product-brief
---

# Portfolio CMS: Brainstorm Intent

Tags: [PRODUCT] = product need, [LEARNING] = learning goal, [BOTH] = both. Coach-only items that the owner did not adopt are marked *(suggestion)*. All technology and architecture mentions are preliminary.

## 1. Concept

A personal software-engineer portfolio (public site, EN/UK) backed by a custom single-user CMS that is the source of truth for all portfolio content. The portfolio is a canonical professional profile, not a career-management platform. The product is itself the main engineering case study: its design, architecture, quality and documentation are the evidence, not a skills list.

**Identity statement (verbatim):** "An experienced, product-minded software engineer who builds reliable, maintainable systems, understands the bigger picture, and makes thoughtful technical decisions."

**Through-line:** an authentic, technically mature, visually distinctive product that shows existing strengths while building new ones.

## 2. Principles

**Foundation (owner-prioritised):**
1. **AI-assisted implementation, human-owned engineering**
2. **Ambitious visual experience with disciplined engineering**
3. **Authentic professional positioning supported by credible evidence**

Shared rule: nothing is claimed that cannot be shown (explainable decisions, measured a11y/perf, verifiable outcomes).

**Supporting:**
- **Small, well-justified stack:** more technologies or patterns do not make a stronger showcase. Excellent quality and clear trade-offs show better judgement.
- **Evidence over claims:** back claims with perf measurements, a11y audits, automated tests, CI/CD, architecture docs, real ADRs (decision, alternatives, trade-offs, reasoning) and meaningful code. Mention AI involvement only where relevant, and present it confidently, never defensively.
- **Not an overwhelming technical report:** deep evidence lives in case studies; the main experience stays clean and accessible.
- **Essentials first, site-wide:** any page can be the entry point. No separate "30-second mode".
- **No invented or exaggerated results:** case studies describe only implemented and verified features and results. Reconstructed details of older projects are never presented as verified facts.
- **Challenge product complexity, not technical depth:** do not cut technical complexity only because a simpler option exists. Do cut unnecessary product complexity and overengineering.
- **Every public feature feels intentional and complete:** documenting the build in public ≠ exposing unfinished functionality.

## 3. Goals (equally weighted)

- **Career [PRODUCT]:** position the owner as an experienced software engineer. Target full-time employment and long-term contracts, not freelance or one-off work.
- **Learning [LEARNING]:** hands-on full-stack growth: backend Node/TS (API, data model, DB, auth, validation, media, content states, publishing), multilingual app and localized SEO, BMAD + Claude Code workflow.
- **Creative [BOTH]:** build a distinctive cyberpunk-inspired design system as an explicit personal goal.
- **Honest positioning:** frontend is the strongest expertise, and the owner is actively growing into full-stack. Never present the owner as an established backend expert.
- **Custom CMS rationale:** the owner accepts that Markdown + Git could cover most content needs, so the custom CMS is a deliberate learning goal. *Coach insight:* commercial work is NDA-locked, which makes this project the only fully open proof, so the CMS also has product value [BOTH].

## 4. Audiences

| Audience | Priority | Needs |
|---|---|---|
| Recruiters, hiring managers | Primary | Grasp level, expertise and role fit within seconds, on any device; contact easy to find |
| Engineering leaders (Tech Leads, EMs) | Primary | Engineering depth, decision-making, problem-solving, modern practices. Trust comes from understanding the system, explaining decisions and critically evaluating AI output. Red flags: badges, claims or polish with no evidence of judgement; unjustified complexity; decisions the owner can't explain |
| Potential clients | Secondary | Commercial experience, complex problem-solving, maintainable delivery, judgement, reliability, ownership, business understanding, concrete outcomes over tech lists. No services, pricing or freelance pages |
| UA visitors (recruiters, hiring managers, local tech leads, possibly clients) | Cross-cutting | Ukrainian-language comfort (most also read English) |
| Assistive-tech / keyboard users | Cross-cutting | Full WCAG 2.2 AA experience in both themes |
| Owner as CMS admin | Internal | Occasional use (e.g. a refresh before a job hunt). Workflow must stay understandable after months away |

## 5. Core Capabilities

**Public portfolio: show professional value clearly and convincingly** [PRODUCT]
- Identity-first entry view and outcome-first project/case-study pages carry the load. Show responsibilities and outcomes, not badges.
- A compact, consistent header (name/brand, concise title, main nav). Profile and contact are reachable from any page: "easy to discover, not impossible to ignore".
- Every project and case study has its own shareable, self-contained URL (summary, role, problem and key outcomes at the top). Deep links work from any entry point.
- ADRs and technical artifacts show their parent project with an easy way back. Deep pages don't repeat personal info.
- Tailoring by selective linking only: one portfolio, no per-employer versions or personalized landing pages.
- Visitors should remember the engineer. Design and implementation reinforce that impression without competing with the content.

**CMS: seamless Edit → Preview → Publish of structured content** [BOTH]
- Single user (owner only). Convenient, polished, maintainable, no enterprise complexity.
- Structured, intuitive editing of profile, experience, skills, education and projects (with screenshots and tech details), plus case studies and EN/UK content.
- Drafts the owner can return to. Realistic preview through the real public presentation components.
- Simple, reliable publish with clear success/failure feedback.
- Convenient handling of localized content and images.
- Removes manual file editing, asset handling, commits and deployment thinking.
- Content is structured enough for future reuse (e.g. a PDF CV) [BOTH].

## 6. Content & Publishing Rules

- **Translation tiers:** Tier 1 is always bilingual EN/UK (navigation, main public pages, home, experience, project descriptions/summaries). Tier 2 is English-only by design (ADRs, deep technical docs and case-study evidence). Keep the strategy pragmatic: low maintenance, consistent visitor experience.
- **NDA/confidentiality is a first-class requirement:** no assumed permission to publish proprietary code, architecture, metrics, screenshots or implementation details.
  - Abstract to industry or product category where permitted, and anonymize names that can't be disclosed. Focus on challenges, responsibilities, decisions and general outcomes.
  - Use only simplified, original architecture diagrams. Never publish proprietary code, private repo links, internal docs, credentials or sensitive business info.
  - Publish precise metrics only when they are public or explicitly approved. Label every example clearly as commercial, personal or illustrative.
  - Enforced initially by a simple NDA-safe publishing checklist. Automated enforcement comes later (Could).
  - *(suggestion)* Check employer/client disclosure rules with the PM before publishing any case study about current-employer client work.
- **Two case-study classes:**
  - Commercial: an NDA-safe narrative.
  - Personal (this portfolio/CMS): deep public evidence (code, ADRs, tests, CI, perf).
- **Case-study structure:** self-contained, with summary, role, problem and key outcomes at the top. *(suggestion)* Full flow: context → problem → role → key decisions → measurable outcome → evidence links.

## 7. Design & Quality Requirements

- **One intentional, futuristic, cyberpunk-inspired design system** [BOTH]. No stripped-down accessible fallback version.
  - Avoid excessive glitch, distracting motion, poor readability and hacker-terminal clichés, but never dilute it into a generic minimalist portfolio. Professionalism, a11y and performance are achieved *within* the bold system.
  - The identity must be complete without motion. Motion, glitch, glow and transitions only enhance and never carry essential information. Respect `prefers-reduced-motion`; no flashing.
  - **Fight to preserve:** futuristic typography and hierarchy; layered compositions, geometric UI and HUD elements; depth, lighting and atmosphere; quality micro-interactions; a cohesive identity in both themes.
  - **Sacrifice first:** decorative particles, heavy video backgrounds, WebGL without meaningful value, excessive blur/glow/animation layers, and anything that significantly harms load, responsiveness or a11y. Look for cheaper ways to get the same effect (static compositions, optimized SVG, CSS effects, selective animation). 3D, WebGL and shaders are not ruled out up front.
- **Light and Dark are two lighting conditions of one design world.** Both are equally distinctive and polished; light is never a simplified alternative.
  - **Shared across themes:** interface language and identity, typography, geometry, unconventional patterns, HUD frames, layered compositions, component system, navigation, hierarchy, sense of depth.
  - **Varies per theme:** surfaces and lighting, palette and accent treatment, shadows/highlights/borders/glow, how depth is shown.
  - **Dark:** deep atmospheric surfaces, controlled neon accents, subtle illumination. **Light:** bright surfaces, graphite/metallic details, precise linework, high-contrast accents ("same world in daylight").
  - Detects system preference, offers a manual toggle and remembers the choice.
- **Accessibility:** WCAG 2.2 AA, built in from the start. Contrast, readability and visible focus in both themes; full keyboard and screen-reader support through semantic HTML. Essential content is never gated behind animation.
- **Progressive enhancement:** essential content and core identity load immediately; optional effects are layered on top.
- **Performance:** measurable targets are set in planning, and the real design is validated against them. Performance must not reduce the design to minimalism.
- **Public-site priorities (ordered):** 1 fast load and navigation; 2 SEO and a11y; 3 reliable publishing; 4 reasonable hosting/ops cost; 5 no unnecessary live-backend dependency for page views.
- **SEO/sharing:** per-page, per-language metadata and Open Graph previews. No custom illustration per page.

## 8. Milestones

**Technical MVP / early deployment:** a smaller working version in a real production environment. It validates architecture, infrastructure (CI/CD, hosting) and the publishing flow.

**Professional launch** (shared with recruiters, added to the CV) = all MUST items, including **one complete, evidence-backed engineering case study of this portfolio/CMS**. That case study covers:
- problem, goals and constraints
- role and decisions
- an understandable architecture overview
- 2–3 meaningful ADRs
- real evidence (tests, a11y checks, perf, CI/CD)
- public GitHub links
- an honest account of what BMAD and Claude Code contributed

More case studies and ADRs are added progressively after launch.

**May be unfinished at launch:** advanced CMS features, extensive case studies and detailed ADRs, extra visual effects and optional interactions, the PDF CV, advanced analytics.

Development and deployment are incremental, not one big release. The owner deliberately accepted the launch scope as ambitious for a solo learning project.

## 9. Locked MoSCoW (Must = required for professional launch)

**Must**
- Polished homepage (identity, experience, primary expertise); essentials-first on every page
- Meaningful experience and skills; a few honest, NDA-safe projects
- Contact via email, GitHub and LinkedIn
- Cohesive cyberpunk design system with **both Light and Dark themes** complete, accessible and consistent
- Quality responsive desktop and mobile; WCAG 2.2 AA; good performance and SEO
- **Ukrainian Tier-1 content complete** (English-only Tier-2 evidence is acceptable)
- **Localized Open Graph metadata and previews** (no per-page custom illustration)
- Self-contained case-study pages with shareable URLs; identity-first header on every page
- Identity works with motion off; progressive enhancement; measurable performance targets (set in planning)
- CMS: single-user auth, structured reusable content model, drafts, **draft preview using the real public components**, publish with clear success/failure feedback, image/media handling, localized content
- i18n-ready content model and routing; theme-ready design tokens
- **Translation-status indicator** in the CMS: lightweight, counting only required localized (Tier-1) content (confirmed by the owner)
- Simple NDA-safe publishing checklist
- One deep case study of this project (see §8)
- Reliable deployment with CI/CD and basic automated quality checks
- No broken links, placeholders or unfinished sections

**Should**
- Accessibility statement page (accessibility compliance itself stays Must)
- More ADRs, published progressively

**Could**
- Automated disclosure-status publishing gate (replaces the dropped Should item; the simple checklist comes first)
- Featured-project / content-ordering management
- Content-freshness flags in the admin
- PDF CV generated from CMS data [BOTH]
- More NDA-safe commercial case studies
- "System view" interaction
- Heavier effects (3D/WebGL) that pass the performance budget
- Contact form, as a [LEARNING] feature
- Basic privacy-friendly analytics

**Won't**
- Contact form at launch
- Decorative particles, video backgrounds
- Inline/edit-in-place editing, real-time collaboration, complex version history
- Generic CMS platform, multi-user collaboration, complex approval workflows, enterprise content management
- Services page, pricing, freelance features
- LinkedIn sync, ATS integrations, complex multi-version resume management
- Per-employer versions, personalized landing pages, custom content configs
- A separate "30-second mode"; a stripped-down accessible fallback design

## 10. Development Principles

- **AI may:** generate app code, components, API endpoints, DB models, tests and configs; propose architecture and alternatives; research, debug, refactor and review; automate repetitive tasks; implement complex features via BMAD.
- **Owner owns:** product priorities and scope; understanding and approval of significant architecture decisions; trade-off, security and maintainability evaluation; acceptance of implementations and quality; critical flows and failure scenarios; the ability to explain and defend everything in an interview.
- The boundary is implementation assistance vs engineering ownership, not simple vs complex code. If a critical part can't be explained and defended, its learning objective is not complete, even when the code works.
- **Learning walkthroughs [LEARNING]:** for unfamiliar or significant concepts, Claude explains its reasoning, the alternatives and the key details. Deep walkthroughs cover auth, DB transactions, API design, caching, the publishing workflow and deployment. Trivial code gets no lengthy explanation.
- Independent AI code reviews plus automated testing; the owner keeps final responsibility for evaluating findings.
- **Teach-back in the Definition of Done [LEARNING]** (owner-accepted process requirement): architecturally significant stories and unfamiliar concepts need a short "can explain it" note. This applies especially to backend work, auth, data modeling, rendering, caching and deployment. The note covers how the solution works, why it was chosen, and its important failure scenarios. Keep it proportional; trivial tasks don't need one. The notes can later seed ADRs and the case study.
- *(suggestion)* Treat BMAD artifacts (brief, PRD, architecture decisions, stories) as raw material for the case study and ADRs, rather than writing evidence after the fact.

## 11. Preliminary Assumptions (not decisions)

- **Next.js** as the frontend framework (to be validated in architecture).
- **Admin option B:** a protected `/admin` section in the same frontend, backed by a custom API. Rejected for now: (A) a separate admin app, and (C) inline editing, because of bundle size, security surface, cluttered public UX and awkwardness for structured content, media and translations.
- **Static-first public site:** pages generated in advance. The custom backend handles content management, auth, DB, media and publishing, and page views don't depend on a live backend. Possible request-time exceptions: draft preview (admin only), analytics (depends on the solution), future request-specific features.

## 12. Open Questions

**Architect**
- Rendering strategy (SSG / incremental regeneration / hybrid)
- Publish pipeline and failure handling
- Real-component draft preview alongside a static public site
- Admin placement (B preferred)
- Media storage; auth approach
- i18n routing and content model, e.g. marking fields as translatable or single-language so translation status counts only what must be translated *(suggestion)*
- Theme token architecture, e.g. shared semantic tokens with per-theme primitives *(suggestion)*
- Hosting/ops cost
- Validating the Next.js assumption
- An honest ADR on "why a custom CMS for a single-author portfolio?"

**UX**
- Several visual concepts for both lighting conditions; identity carriers that work without motion
- Navigation pattern for deep-link entry; header, identity and contact patterns
- Case-study and ADR layouts
- The "system view" concept (to explore, not committed)
- Motion and effects within the performance budget
- *(suggestion)* An explicit "available in English" label when a UK visitor reaches Tier-2 content, instead of a silent switch

**Planning**
- Measurable performance targets
- Definition of the Technical MVP slice
- A realistic effort range for professional launch

## 13. Key Risks

- **Ambitious solo scope:** the Must list is substantial for a learning-paced solo project, so the effort needs a realistic estimate.
- **Preview complexity:** a real-component draft preview with a static public site is likely the hardest technical item.
- **Frontend gravity:** the launch Musts (UK content, two themes, preview) are mostly frontend/design work, which is the owner's existing strength. This can crowd out the backend growth goal. *(suggestion)* Weight the Technical MVP toward an end-to-end backend Edit → Preview → Publish slice.
- **Cyberpunk light theme:** neon on light backgrounds usually fails contrast. The light theme needs its own concept, not an inverted dark theme.
- **Positioning:** heavy cyberpunk styling can read as gamer or junior to conservative hiring managers (fintech, healthcare, enterprise).
- **NDA exposure:** risk of publishing proprietary or unapproved details. Mitigated by the NDA-safe rules and checklist; automation is only a Could.
- **Interview liability:** AI-generated work that the owner can't explain undermines the core identity claim.
