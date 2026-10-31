# Open Questions Handoff — portfolio-cms

- **Initiative:** portfolio-cms
- **Source:** `brainstorm-portfolio-cms-product-concept/.memlog.md` (BMAD brainstorming session, status: complete)
- **Date:** 2026-10-31
- **Scope:** Unresolved questions and deferred decisions only. Anything the owner already decided, including the locked MoSCoW, is listed as a constraint, not as an open item.

**Rules for every resolver:**
- **Milestones:** Technical MVP (early deployment) comes before the professional launch (all MUST items).
- **Principles:** "AI-assisted implementation, human-owned engineering". "Ambitious visual experience with disciplined engineering". "Authentic professional positioning supported by credible evidence".
- **Stack:** small, well-justified stack over more technologies.
- **Learning goals:** don't cut technical complexity just because a simpler option exists, but do challenge unnecessary product complexity.
- **Definition of Done (teach-back):** architecturally significant stories and unfamiliar concepts need a short "can explain it" note. This applies especially to backend work, auth, data modeling, rendering, caching and deployment. The note covers how it works, why it was chosen, and its important failure scenarios. It is proportional, so trivial tasks don't need one.

---

## Winston (Architect)

- [ ] **Rendering strategy for the public site: SSG, incremental regeneration or hybrid?**
  - *Context:* The owner wants the public site mostly statically generated, with no live-backend dependency for page views. The owner deliberately left rendering and deployment uncommitted.
  - *Constraint:* Public-site priorities, in order: (1) fast load and navigation, (2) SEO and accessibility, (3) reliable publishing, (4) reasonable hosting and ops cost, (5) no unnecessary live-backend dependency. Possible request-time exceptions: analytics (depends on the solution), admin-only draft previews and future request-specific features.

- [ ] **Publishing pipeline and failure handling: how does Publish reach the public site, and how does the owner see success or failure?**
  - *Context:* "Simple reliable publish with clear success/failure feedback" is part of the CMS core capability (Edit → Preview → Publish).
  - *Constraint:* The owner should not have to think about commits or deployment. No complex approval workflows and no complex version history.

- [ ] **Draft preview with the real public components while the public site is largely static: what strategy, and is it feasible?**
  - *Context:* This is a launch MUST and probably the hardest technical item. Option B makes it cheaper because admin and public share one frontend codebase.
  - *Constraint:* Use the real public presentation components and design system. No inline editing and no real-time collaboration.

- [ ] **Admin placement: confirm or reject option B (a protected `/admin` section in the same frontend, backed by a custom API).**
  - *Context:* B is the owner's preliminary preference. A (a separate admin app) and C (inline edit-in-place) were considered. C was rejected for clutter, a larger security surface on the public site and poor fit for structured content.
  - *Constraint:* Strict separation between public and authenticated areas, with server-side authorization. Admin dependencies must not bloat the public bundle.

- [ ] **Authentication approach for the CMS.**
  - *Context:* Auth is one of the backend learning goals, and the owner wants a deep walkthrough of it during implementation.
  - *Constraint:* Single user (the owner only). No multi-user support and no enterprise-level complexity.

- [ ] **Media handling and storage (project screenshots, images, localized assets).**
  - *Context:* Convenient image handling is part of the "exceptional" CMS bar, and media is listed as backend learning.
  - *Constraint:* Must work with the publishing and preview strategy, and must not create a live-backend dependency for public views.

- [ ] **i18n routing and content model: how are fields marked translatable or single-language?**
  - *Context:* Ukrainian Tier-1 content is a launch MUST. The translation-status indicator should count only fields that must be translated.
  - *Constraint:*
    - Tier 1 is always bilingual: navigation, home, experience, project summaries.
    - Tier 2 is English-only by design: ADRs and deep technical receipts.
    - Localized SEO and localized Open Graph metadata are MUST.
    - Content must be structured enough for future reuse, such as a PDF CV later.

- [ ] **Design-token architecture for two themes.**
  - *Context:* Light and Dark are both launch MUSTs. The coach suggested layered tokens (shared semantic tokens plus per-theme primitives) for evaluation.
  - *Constraint:* Identity, typography, components and hierarchy stay the same across themes. Surfaces, palettes, glow, shadows and the way depth is shown change per theme.

- [ ] **Hosting and ops cost.**
  - *Context:* Ranked 4th among public-site priorities. A real production environment is needed early for the Technical MVP.
  - *Constraint:* Reasonable cost, CI/CD and basic automated quality checks before the professional launch.

- [ ] **Public site independence from backend uptime: confirm the site stays up when the backend is down.**
  - *Context:* This directly demonstrates the owner's "reliable systems" identity claim.
  - *Constraint:* Page views must not depend on the live backend.

- [ ] **Evaluate the preliminary Next.js assumption.**
  - *Context:* The owner mentioned it. It is logged as an assumption, not a decision.
  - *Constraint:* Prefer a small, well-justified stack, and avoid unnecessary frontend and deployment complexity.

- [ ] **Write an honest ADR: "Why a custom CMS for a single-author portfolio?"**
  - *Context:* This is the Tech Lead test. The owner acknowledged that Markdown + Git could cover most content needs.
  - *Constraint:* The ADR must be honest. The rationale from the session has two parts. First, the custom CMS is a deliberate backend learning goal. Second, commercial work is under NDA, so this project is the only place where full public evidence can exist.

---

## Sally (UX Designer)

- [ ] **Explore several visual concepts for Dark and Light as two lighting conditions of one futuristic world, before committing to one.**
  - *Context:* Both themes are launch MUSTs, and the light theme must never be a simplified alternative.
  - *Constraint:*
    - Dark: deep atmospheric surfaces, controlled neon accents, subtle illumination.
    - Light: bright surfaces, graphite and metallic details, precise linework, high-contrast accents.
    - Both themes must meet WCAG 2.2 AA and the performance targets.

- [ ] **Identity carriers that still work with all non-essential motion off.**
  - *Context:* The visual identity must not depend on animation.
  - *Constraint:* Candidate carriers: typography, HUD-style grid and frames, colour tokens, iconography, monospace accents. Respect `prefers-reduced-motion`. No flashing. Essential content must never wait behind animation.

- [ ] **Cyberpunk light-theme contrast risk.**
  - *Context:* Neon on a light background usually fails contrast. The light theme needs its own visual concept, not an inverted dark theme.
  - *Constraint:* Contrast, readability and visible focus indicators are required in both themes.

- [ ] **Navigation pattern for visitors who arrive through a deep link: identity and contact should be "easy to discover, not impossible to ignore".**
  - *Context:* Any page can be the entry point, so essentials-first applies across the whole site.
  - *Constraint:*
    - A compact, consistent header with name or brand, a short professional title and the main navigation.
    - Profile and contact are reachable from any page.
    - Don't repeat the homepage intro on deep pages.
    - Cyberpunk styling must not reduce clarity.

- [ ] **Page layouts for case studies and ADRs.**
  - *Context:* Each page must stand on its own as a shareable URL.
  - *Constraint:*
    - Case studies are outcome-first: summary, role, problem and key outcomes at the top.
    - ADRs show their parent project or case study, with an easy way back.
    - Deep evidence stays in case studies. The main experience stays clean.

- [ ] **Visible language fallback for English-only content.**
  - *Context:* A Ukrainian visitor who opens Tier-2 content should see an explicit "available in English" label, never a silent language switch.
  - *Constraint:* Follow the translation tiers. ADRs and deep technical docs may stay English-only.

- [ ] **"System view" concept: explore it, then keep or drop it.**
  - *Context:* The owner kept it as an uncommitted idea. It fits the "engineer who shows the system" metaphor.
  - *Constraint:* It must not become the site's main purpose. Visitors should remember the engineer, not the effects.

- [ ] **Motion and effects within the performance budget.**
  - *Context:* The owner has not made a list of heavy effects. 3D, WebGL, advanced animation and shaders are not ruled out.
  - *Constraint:*
    - Preserve: futuristic typography and hierarchy, layered or geometric HUD compositions, depth and atmosphere, quality microinteractions.
    - Cut first: decorative particles, heavy video, WebGL without real value, excessive blur, glow or animation layers.
    - Prefer cheaper ways to get the same effect.

- [ ] **CMS admin UX for infrequent use.**
  - *Context:* The owner uses the CMS occasionally, for example before job hunts. The main pain point is forgetting how it works between visits.
  - *Constraint:*
    - Intuitive structured editing.
    - Drafts the owner can come back to.
    - Realistic preview.
    - Clear publish feedback.
    - Convenient handling of localized content and images.
    - A translation-completeness indicator.
    - Understandable after months away.

---

## Planning / Product (PM, Product Brief, PRD)

- [ ] **Measurable performance targets.**
  - *Context:* The owner decided that targets are set in planning and that the actual design is validated against them, not against assumptions.
  - *Constraint:* Targets must allow an ambitious design without forcing it into minimalism.

- [ ] **Technical MVP slice definition.**
  - *Context:* This is an early real deployment to validate the architecture, infrastructure, CI/CD, hosting and publishing.
  - *Constraint:* Development and deployment are incremental, not one big release. The coach suggested weighting this slice toward an end-to-end backend Edit → Preview → Publish flow. The reason: the added launch MUSTs are mostly frontend and design work, which can crowd out the backend growth goal.

- [ ] **Realistic effort range for the professional-launch scope.**
  - *Context:* The MUST list is substantial for a solo, learning-paced project. It covers the design system with two themes, auth, structured CMS, drafts, real-component preview, publishing, media, i18n with Ukrainian Tier-1 content, CI/CD, accessibility, performance and SEO, and one deep case study.
  - *Constraint:* The owner accepted this ambitious scope deliberately. The estimate needs a range, stated assumptions and risks.

- [ ] **Contents of the NDA-safe publishing checklist.**
  - *Context:* The disclosure-status publish gate was removed from SHOULD. A simple checklist comes first, and automated enforcement is a later COULD.
  - *Constraint:*
    - No proprietary code, private repository links, internal docs, credentials or sensitive business information.
    - Anonymize client names when they can't be disclosed.
    - Architecture diagrams must be simplified originals.
    - Precise metrics only when public or explicitly approved.
    - Label each example as commercial, personal or illustrative.
    - No invented or exaggerated results, and reconstructed details are never presented as verified facts.

- [ ] **Which commercial projects can be shown at the professional launch?**
  - *Context:* The launch bar includes "a few honest NDA-safe projects".
  - *Constraint:* Commercial projects get NDA-safe narratives only. Deep public evidence comes only from the portfolio/CMS case study.

- [x] ~~Adopt or drop the "can explain it" teach-back note in the definition of done.~~ **Resolved:** the owner accepted it as a development process requirement (see the rules at the top).

---

## Owner actions

- [ ] **Check disclosure rules with the PM or employer before publishing any case study about current-employer client work.**
  - *Context:* The owner has no assumed permission to publish proprietary code, architecture, metrics, screenshots or implementation details.
  - *Constraint:* Do this before any commercial case study is published.

- [x] ~~Confirm or override the translation-status indicator as a MUST.~~ **Resolved:** confirmed as a MUST. Keep it lightweight and focused on required localized (Tier-1) content.
  - *Constraint:* Ukrainian Tier-1 content complete at launch stays a MUST either way.
