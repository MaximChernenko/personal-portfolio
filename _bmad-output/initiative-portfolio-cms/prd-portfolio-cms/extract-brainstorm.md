# Extract: Brainstorm artifacts → PRD source material

Sources (read in full): `brainstorm-portfolio-cms-product-concept.md` (BR), `concept-one-pager.md` (OP), `open-questions-handoff.md` (OQ), `.memlog.md` (ML). Brief (BF) and its `addendum.md` (AD) skimmed only for comparison. Brief wins on conflicts. Note: AD §B keeps the Should/Could lists unchanged, and AD §C explicitly sends PRD/UX/Arch to the brainstorm for the detail below.

## 1. Features, pages, admin capabilities, content types, flows

**Public site: pages and sections**
- Homepage: "polished homepage (identity, experience, primary expertise)"; identity-first entry view (BR §5, §9).
- Experience, skills; "a few honest, NDA-safe projects"; projects with "screenshots and tech details" (BR §5).
- Project and case-study pages: each has its "own shareable, self-contained URL (summary, role, problem and key outcomes at the top)". Deep links must work from any entry point (BR §5, ML 110-112).
- ADR / technical-artifact pages: "show their parent project with an easy way back. Deep pages don't repeat personal info" (BR §5).
- Compact, consistent header on every page: name/brand, concise professional title, main nav. Profile and contact reachable from any page: "easy to discover, not impossible to ignore" (BR §5, ML 109, 113).
- Contact: email, GitHub, LinkedIn links only (BR §9).
- Accessibility statement page (Should): "conformance target, audit results and known issues" (ML 57; BR §9).
- Theme: "Detects system preference, offers a manual toggle and remembers the choice" (BR §7, ML 31). **Not stated in BF; PRD should keep it.**
- Language switch EN/UK. Coach proposal: "UK switcher hidden until Tier-1 UK content is complete (no half-translated site)" (ML 183). Superseded for launch (UK Tier-1 became a Must), but may still apply to the MVP, where BF allows "minimal translation".
- Per-page, per-language metadata and Open Graph previews: "the preview in LinkedIn/Slack/email is often the real first impression"; no custom illustration per page (ML 114, 192).
- Tailoring by selective linking only: link directly to the relevant evidence per application (ML 132).
- Layered evidence model: "surface (homepage, essentials) -> case study (narrative, decisions) -> receipts (ADRs, reports, CI, commits)" (ML 29).

**Content types/fields named for the CMS** (BR §5; ML 33, 119)
- Profile, experience, skills, **education**, projects (screenshots, tech details), case studies, EN/UK content. **BF never mentions education, so the PRD should confirm it.**
- Case study fields: summary, role, problem, key outcomes at the top. *Suggestion:* full flow context → problem → role → key decisions → measurable outcome → evidence links (BR §6, ML 62).
- Case-study class: commercial (NDA-safe narrative) or personal (deep public evidence) (BR §6).
- Label on every example: "commercial, personal or illustrative" (BR §6).
- ADRs: decision, alternatives, trade-offs, reasoning; link to parent project (BR §2, ML 24). Whether ADRs and evidence docs are authored in the CMS is not stated. CMS = "source of truth for all portfolio content" (ML 118), so this is implied but unconfirmed.
- Content must be structured enough for future reuse, e.g. a PDF CV (BR §5).
- *Suggestion:* each field marked translatable or single-language, so translation status counts only required fields (ML 48).
- Could: disclosure status per case study (draft / anonymized / approved-to-name / approved-metrics) as a publish gate (ML 71, 191).
- Could: featured-project / content-ordering; content-freshness flags ("items not updated in N months, useful for the pre-job-hunt refresh") (ML 40, 133).

**Owner (admin) flow**
- Occasional use: "update experience/skills/profile, add projects with screenshots + tech details, write case studies, manage EN/UK content, refresh before job hunts" (ML 33).
- Edit → Preview → Publish: structured editing; "drafts the owner can return to"; realistic preview through the real public components; "simple, reliable publish with clear success/failure feedback"; convenient localized content and images; "understandable after months away" (BR §5, ML 176).
- Removes "manual file editing, asset handling, commits and deployment thinking" (ML 175).
- Main admin pain is forgetting, so "drafts + preview-before-publish so returning after months is safe" (ML 38).
- Translation-status indicator: "lightweight, counting only required localized (Tier-1) content" (Must; ML 213). Original coach idea: "shows which items lack UK (or EN) version" (ML 39).
- Run the NDA-safe publishing checklist before publishing (Must; BR §9).

**Visitor flows (personas from ML 73):** recruiter on a phone in under 30s, needing "level / stack / contact before any visual effects" (ML 17); tech lead going surface → case study → receipts; UA visitor; a11y/keyboard user; potential client; NDA reader; hidden persona: "the interviewer who asks about the portfolio" (ML 159).

## 2. Memlog decisions vs Brief

| Brainstorm decision | Brief status |
|---|---|
| Two equally weighted goals: career + full-stack learning (ML 12) | Kept (BF Exec Summary) |
| Identity statement verbatim: "An experienced, product-minded software engineer who builds reliable, maintainable systems, understands the bigger picture, and makes thoughtful technical decisions." (ML 91) | **CHANGE:** BF positions the owner as "Senior Frontend Engineer, actively expanding into full-stack"; hero copy left to UX; the statement is not quoted |
| Positioning "experienced software engineer"; target full-time and long-term contracts, not freelance (ML 58) | Kept; BF adds "no industry restriction" and financial-product relevance (new in BF) |
| Primary = recruiters, HMs, eng leaders; secondary = clients (ML 59) | Kept |
| CMS single-user, no enterprise complexity (ML 35) | Kept |
| CMS = primary source of truth (ML 118) | Kept |
| Multilingual EN/UK [BOTH]; Tier 1/Tier 2 (ML 42, 46) | Kept; BF does not list Tier-1 contents (nav, main public pages, home, experience, project descriptions/summaries) |
| One design system, no stripped-down fallback (ML 49) | Kept |
| WCAG 2.2 AA from the start (ML 54) | Kept; BF adds "verified with automated and manual tests across both themes and key journeys" |
| NDA first-class; two case-study classes (ML 64, 69) | Kept |
| Admin option B preferred (ML 85) | Kept as preliminary assumption |
| No services/pricing/freelance (ML 61); no LinkedIn/ATS sync (ML 122); no per-employer versions (ML 131) | Kept |
| Two milestones; Technical MVP = "real production environment" (ML 124) | **CONFLICT:** BF makes the MVP an "access-restricted staging deployment", not indexed, with the primary domain reserved for launch. BF wins |
| MVP slice open; coach suggested a backend-weighted Edit→Preview→Publish slice (ML 206) | **Resolved by BF:** never-cut list, one content type ("preferably Projects"), minimal preview for that type only, ~2 months |
| Launch needs one deep case study of this project (ML 138-139) | Kept |
| Light and Dark as two lighting conditions; invariant vs varying elements (ML 144-147) | Kept in summary; detail only in BR §7 |
| Fight-to-preserve / sacrifice-first lists (ML 152-153) | Summarised in BF ("decorative cost is cut before identity"); detail in BR §7 |
| Progressive enhancement; perf targets set in planning (ML 155-156) | Kept |
| AI may / owner owns; walkthroughs; AI reviews + tests (ML 160-165) | Kept in summary (Principle 1) |
| Contact form Won't at launch (ML 189) | Kept |
| Disclosure gate moved from Should to Could; simple checklist first (ML 191) | Kept (AD §B) |
| Localized OG Must (ML 192); a11y statement Should (ML 193) | Kept |
| Translation-status indicator Must (ML 197, 213) | Kept |
| Teach-back in DoD (ML 214) | Kept |
| Public-site priority order 1-5 (ML 104) | Not in BF body; AD §C points to BR §7 |
| "Site stays up when backend down" (ML 105) | Refined in BF: "Previously published public pages stay accessible while the CMS or API is down… no rendering or caching strategy assumed" |
| Locked Won't includes "separate admin app (preliminary)" (ML 211) | BF lists only the preliminary assumption, not as a Won't |

## 3. Open questions (OQ) → status after the Brief

**Architect (Winston)**: all still open and deferred to Architecture (AD §C) unless noted.
1. Rendering (SSG/ISR/hybrid): open. BF: static-first preliminary; "no rendering or caching strategy is assumed".
2. Publish pipeline and failure handling: open. BF requires feedback.
3. Real-component draft preview with a static site: open. BF: "validate it early"; MVP needs a minimal preview for one type.
4. Admin placement B: open (preliminary assumption).
5. Auth approach: open. BF MVP: "secure single-user admin authentication".
6. Media storage: open.
7. i18n routing/content model, translatable-field marking: open. BF MVP: "EN/UK-ready content model and routing, with minimal translation".
8. Design-token architecture: open. BF MVP: "theme-ready design tokens".
9. Hosting/ops cost: partly addressed. BF adds a separate staging env (HTTPS, DB, CI/CD, restricted access); cost still open.
10. Public site independent of backend uptime: **resolved as a requirement** (BF Reliability criterion); mechanism open.
11. Next.js validation: open (preliminary).
12. "Why a custom CMS" ADR: committed in BF ("An honest ADR will record this"). **Rationale reworded:** BF says "develop and demonstrate independent, end-to-end engineering ownership" + NDA, where BR had "deliberate backend learning goal" + NDA. Writing still pending.

**UX (Sally)**: all deferred to UX (AD §C). BF resolves none.
- Visual concepts for both themes; identity carriers without motion; light-theme contrast (a BF Key Risk); deep-link navigation pattern; case-study/ADR layouts; "available in English" label (**absent from BF body**, only in AD §C); "system view" (Could); motion budget; admin UX for infrequent use (BF success criterion: "without repeatedly consulting technical documentation"). Hero copy is also left to UX (BF).

**Planning/Product**
- Measurable performance targets: **still open, for the PRD/planning**.
- Technical MVP slice: **resolved by BF** (see §2).
- Effort range: partly. BF: 10–15 h/week; 2–4 weeks of planning; MVP ~2 months (provisional); launch date set after the MVP works. No full-launch range yet.
- NDA checklist contents: **open for the PRD**. Candidate items are in OQ (no proprietary code, private repo links, internal docs, credentials or sensitive business info; anonymize client names; simplified original diagrams; precise metrics only when public/approved; label commercial/personal/illustrative; no invented results; reconstructed details never presented as verified).
- Which commercial projects to show at launch: **open**, not addressed in BF.
- Teach-back in DoD: resolved (accepted).

**Owner actions**
- Check disclosure rules with the PM/employer before any current-employer case study: was a coach suggestion; **BF adopts it** as the NDA mitigation. Still an owner action.
- Translation-status indicator Must: resolved, confirmed.

## 4. Errors, edge cases, permissions, l10n, NDA, a11y, perf, security

- Publish failure must be visible: "clear success/failure feedback" (BR §5).
- Returning after months: drafts persist, and preview before publish prevents unsafe publishes (ML 38).
- Backend down → public pages still served (ML 105; BF).
- Deep-link entry to any page: essentials-first site-wide, without repeating the homepage intro (ML 108).
- UK visitor on Tier-2 content: explicit "available in English" label, "never a silent switch" (ML 47).
- Half-translated site must be avoided (ML 183). Translation status counts only required fields (ML 48).
- Security/permissions: "strict public vs authenticated separation with server-side authz; admin deps must not bloat public bundle" (ML 84). Inline editing rejected partly for "larger security surface on the public site" (ML 82).
- Contact form risks if built later: "spam protection, delivery, GDPR storage" (ML 106).
- NDA: no assumed permission to publish proprietary code, architecture, metrics, screenshots or implementation details (ML 64). Screenshots are an NDA risk for commercial projects.
- A11y: contrast, readability and visible focus in both themes; full keyboard and screen-reader support via semantic HTML; "essential content is never gated behind animation"; `prefers-reduced-motion`; "no flashing" (BR §7). Light theme: "neon on light backgrounds usually fails contrast" (BR §13).
- Perf: measurable targets set in planning; validate the real design against them; "Performance must not reduce the design to minimalism"; prefer "static compositions, optimized SVG, CSS effects, selective animation" (BR §7).
- Every public feature complete: "No broken links, placeholders or unfinished sections" (BR §9). "documenting the build in public ≠ exposing unfinished functionality" (BR §2).
- Analytics only as a possible request-time exception; Could = "basic privacy-friendly analytics" (BR §9, §11).

## 5. Qualitative ideas FR lists could drop

- Through-line: "an authentic, technically mature, visually distinctive product that shows existing strengths while building new ones" (BR §1).
- "Visitors should remember the engineer. Design and implementation reinforce that impression without competing with the content" (BR §5, ML 171).
- Tech-lead trust: "understands the system, explains decisions, critically evaluates AI output". Red flags: "badges, claims or polish with no evidence of judgement" (ML 23, 27).
- Present AI-assisted dev "confidently as an intentional modern workflow, never defensively"; mention AI "only where relevant" (ML 24, 28).
- "Not an overwhelming technical report": deep evidence lives in case studies, and the main experience stays clean (ML 26).
- Identity metaphor: "the engineer who shows the system"; HUD/terminal aesthetics as "a metaphor for revealing internals", linked to layered evidence (ML 90).
- Design system as "first-class evidence"; backend as "honest growth evidence", giving "two showcase pillars" (ML 98).
- Cyberpunk: "futuristic interface language, atmosphere, typography, visual depth, technical detail, unconventional UI patterns"; avoid "excessive glitch… hacker-terminal clichés", but "never dilute it into a generic minimalist portfolio" (BR §7, ML 94-95).
- Dark: "deep atmospheric surfaces, controlled neon accents, subtle illumination". Light: "bright surfaces, graphite/metallic details, precise linework, high-contrast accents ('same world in daylight')" (BR §7).
- Shared across themes vs varying per theme: see BR §7. Light is "never a simplified alternative".
- Static identity carriers: "typography, HUD-style grid/frames, colour tokens, iconography, monospace accents" (ML 56).
- "Ambitious visual experience with disciplined engineering, not maximum effects at any cost" (ML 157).
- "Nothing is claimed that cannot be shown" (BR §2). Shared rule across the three principles (ML 204).
- Evidence as by-product: BMAD artifacts and teach-back notes seed ADRs and the case study (ML 142, 207).
- Commercial work uses "conventional minimalist corporate design systems", so the portfolio is "deliberately the place for expressive… design" (ML 93).

## 6. Rejected / parked (with reason)

- Separate "30-second mode": essentials-first is a whole-site principle instead (ML 18).
- Stripped-down accessible fallback design: one system achieves a11y within the bold design (ML 49).
- Admin option A (separate admin app): adds frontend/deploy complexity without adding backend learning (ML 80).
- Option C (inline edit-in-place): "awkward for structured content/SEO/media/translations/drafts; public UX cluttered…; security surface; bundle bloat" (ML 84). Only its real-component preview idea was borrowed (ML 86).
- "AI overruled" log: replaced by real ADRs (ML 24).
- More-tech-is-better (assumption #8): reversed to a small, well-justified stack (ML 76).
- Services/pricing/freelance pages: experience and case studies carry client signals; "revisit only on genuine need" (ML 61).
- LinkedIn sync, ATS, multi-version resumes; per-employer versions and personalized landing pages (ML 122, 131).
- Contact form at launch: email/GitHub/LinkedIn suffice; complexity trap; Could later as a learning feature (ML 106, 189).
- Disclosure-status gate: demoted from Should to Could; checklist first (ML 191).
- PDF CV: future feature, "out of initial MVP unless a compelling reason appears" (ML 120).
- Featured ordering, freshness flags, system view, 3D/WebGL, analytics: Could (BR §9).
- Decorative particles, video backgrounds: Won't (ML 153).
- Multi-user, approval workflows, real-time collaboration, complex version history, generic/enterprise CMS: Won't (ML 177).
- Per-page custom OG illustration: not required (ML 192).

## 7. Technology / implementation mentions (keep out of PRD)

- Next.js (preliminary, to be validated) (ML 45).
- Protected `/admin` route in the same frontend + custom API (option B) (ML 85).
- Static-first / SSG / ISR / hybrid rendering; request-time exceptions: draft preview, analytics, contact form API (ML 101-103).
- Backend Node/TS: API, data model, DB, auth, validation, media, content states, publishing, DB transactions, caching (BR §3, §10).
- Layered design tokens: shared semantic tokens + per-theme primitives (ML 149).
- CSS effects, optimized SVG, WebGL, shaders, 3D (BR §7).
- CI/CD, hosting, staging env with HTTPS (BF). BMAD + Claude Code workflow; AI code reviews.
