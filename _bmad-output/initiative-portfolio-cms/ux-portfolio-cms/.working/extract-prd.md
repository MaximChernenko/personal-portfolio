# PRD extract for UX discovery: Portfolio CMS

Sources: `prd-portfolio-cms.md` (status: final, 2026-11-01), `addendum.md` (final), `.memlog.md` (later entries override earlier). Citations: § = PRD section; A/B/C = addendum section; ML-n = memlog line n.

---

## 1. Product summary and audiences

**Summary (§1):**
- "a bilingual (English and Ukrainian) professional portfolio for a Senior Frontend Engineer who is expanding into full-stack engineering. It runs on a custom, single-user CMS that the Owner builds end to end."
- Two equally weighted jobs: (1) "Make an experienced engineer's real level visible through evidence of judgement rather than a skills list." (2) "Give the Owner the complete backend ownership that a frontend-focused role does not provide."
- "The product is its own proof." Recent commercial work is under NDA, so the site pairs "outcome-first, NDA-safe Case Studies with one fully public, deep Case Study of this system".
- "The CMS is the source of truth for the structured content. Publishing needs no file edits, commits or deployment steps."
- 2–3 year horizon: "living portfolio and an evolving engineering case study"; "never becomes a generic or multi-user CMS."

**Guiding Principles (locked, §1.1):** 1) AI-assisted implementation, human-owned engineering; 2) "Ambitious visual experience with disciplined engineering. The design is bold, but never at the cost of accessibility, performance or clarity. Decorative cost is cut before identity."; 3) "Authentic professional positioning supported by credible evidence. Nothing is claimed that cannot be shown. No results are invented. Content is NDA-safe by default." Supporting: "make every public feature intentional and complete."

**Audiences / JTBD (§2.1):**
- Recruiters and hiring managers (primary): judge level, expertise, role fit and contact "within seconds, on any device" (UJ-1).
- Engineering leaders, Tech Leads and EMs (primary): verify depth, decisions, problem-solving; "real judgement rather than badges or unjustified complexity" (UJ-2).
- Potential clients (secondary): commercial experience, maintainable delivery and outcomes "rather than technology lists".
- Ukrainian-speaking Visitors (cross-cutting): Tier-1 in Ukrainian, "honest marking where deeper content is English-only" (UJ-3).
- Keyboard and assistive-technology users (cross-cutting): "a full WCAG 2.2 AA experience in both Themes. No reduced fallback design."
- The Owner (internal): publish/maintain "safely and without friction after long gaps" (UJ-4); publish commercial evidence without NDA exposure (UJ-5); own a real backend.

**Non-users v1 (§2.2):** other editors/collaborators/clients managing own content; visitors seeking freelance services, pricing or packaged offers; automated consumers (ATS, LinkedIn sync, per-employer resume generation).

**Personas (§2.3) — names verbatim:** Lena (in-house tech recruiter, mobile), Tomas (Engineering Manager, laptop), Oleh (CTO of a Ukrainian product company, potential client), the Owner. "Personas and their locations or industries are only examples. The product does not restrict audiences by geography or industry." (also ML-14: Nordic fintech/Stockholm illustrative only).

**Key roles (Glossary §3):** Owner = "The single person who owns, authors and administers the product. The only authenticated user." Visitor = "Anyone viewing the Public Site without authentication."

---

## 2. Milestones

**Technical MVP (§6.1):**
- Purpose: "prove the complete Edit → Preview → Publish lifecycle on real infrastructure, not isolated CRUD." Target ~2 months after implementation starts (provisional; clock starts after Brief, PRD, UX, Architecture, Implementation Planning are done). Runs on "access-restricted, non-indexed staging (FR-42)". Primary domain reserved for Launch (ML-11).
- Never cut: secure single-user admin auth FR-19–FR-23 (MFA subject to OQ-1); real backend API + DB; create/edit/persist Project (FR-24, FR-25, FR-26); Draft and Publish with feedback (FR-29), ≤1 min target provisional [VALIDATE]; published content on deployed Public Site (FR-4 for Projects); minimal draft Preview with real public components, Projects only (FR-28); real deployment + CI/CD (NFR-CI-1).
- Foundations only: EN/UK-ready content model and locale routing, minimal translation; Language Switch on staging even when Ukrainian incomplete (FR-12, FR-13, FR-15). "Theme-ready design tokens and a basic working interface. There are no final Themes and no Theme toggle."
- Accessible from day one: NFR-A11Y-1 baseline + NFR-A11Y-2.
- Essential MVP lifecycle: Draft, Save (FR-25), Preview (FR-28), Publish (FR-29); Pending Changes for Published Projects (FR-30).
- MVP baseline (depth simplifiable, never correctness/security/a11y): FR-27 session expiry; "Basic persistent identity and navigation (FR-2). Language Switch on staging (FR-13)."; NFR-REL-1, NFR-REL-3; perf measured not gating (NFR-PERF-1), no admin code on public pages (NFR-PERF-3); NFR-SEC-1..4; NFR-COMPAT-1.
- MVP, cuttable: Unpublish and Delete for Projects (FR-31, FR-32) — may move to Launch.
- NOT in MVP: "Homepage CMS management. The MVP may use a simple static Homepage while it demonstrates the editable Projects vertical slice."
- Deferred to Launch: media upload/management; full design system and polished dual Themes; complete Tier-1 localization; remaining Content Types and richer CMS features; full content, Case Studies, NDA checklist, full a11y verification, SEO.
- MVP has no decorative motion (FR-39).
- Capacity rule: simplify depth/drop optional first; never compromise security, a11y, correctness or the essential end-to-end workflow; raise trade-off; "Validate Preview feasibility early."

**Professional Launch (§6.2):**
- Definition: "every Must is done, and no public experience is unfinished or misleading." Date set once MVP works (OQ-8). "The site is shared or listed on a CV only after Professional Launch."
- Must — Content: polished Homepage, Experience, Skills, "a few honest, NDA-safe Projects"; contact by email, GitHub, LinkedIn; "No broken links or placeholders." Separate deep Commercial Case Study is *not* a Launch Must (OQ-7).
- Must — Experience: "a cohesive cyberpunk design system, with Light and Dark complete"; "responsive on desktop and mobile"; WCAG 2.2 AA verified automated+manual; performance targets and SEO met; "identity that works with motion off, and progressive enhancement"; "self-contained, shareable Case Study pages"; "an identity-first header on every page".
- Must — Language: all Tier-1 complete EN+UK; localized OG previews.
- Must — CMS: single-user auth, structured reusable content model, Drafts, real-component Preview, Publish feedback, media handling, localized content, lightweight Translation Status Indicator.
- Must — Evidence: one Deep Case Study with 2–3 Public ADRs (LR-2); NDA-safe Publishing Checklist; reliable CI/CD.
- Should: accessibility statement (FR-43); additional Public ADRs beyond 2–3.
- Could: automated disclosure-status gate; featured-project and content-ordering management; content-freshness flags in CMS; PDF CV; more NDA-safe Commercial Case Studies; a "system view" interaction; heavier effects (3D/WebGL) within perf budget; contact form as a learning feature; basic privacy-friendly analytics (NFR-PRIV-4).
- May be unfinished at Launch: advanced CMS features, extensive Case Studies and ADRs, extra effects, PDF CV, advanced analytics.

**Launch Readiness (§6.3):**
- LR-1: all initial launch content has complete Tier-1 EN+UK; no English Fallback on it; FR-18 publish-with-warning only for post-Launch updates.
- LR-2: Deep Case Study published, covering: problem and constraints; Owner's role and decisions; architecture; 2–3 Public ADRs; test, a11y, performance and CI evidence; public GitHub links; "an honest account of how BMAD and Claude Code contributed".
- LR-3: Homepage and Profile Singletons and launch Experience Entries published; link validation passes; "no public page contains a placeholder, an empty section or unfinished functionality."
- LR-4: all NDA-Sensitive Content passed checklist; disclosure limits confirmed with PM/employer.
- LR-5: NFR-A11Y-3 manual verification; NFR-SEC-5; NFR-REL-4; NFR-OPS-1; NFR-PERF-1 met "on the final design in both Themes and both Locales".

---

## 3. User journeys (§2.3)

**UJ-1. "Lena screens the candidate between two calls, on her phone."** — Launch. Realized by FR-1–FR-8, FR-39, NFR-PE-1.
- Context: in-house tech recruiter triaging ~20 profiles before lunch on a mobile phone; goal "a quick, confident read on level and fit."
- Entry: Unauthenticated; arrives from a shared link "landing either on the Homepage or directly on a Case Study."
- Path: 1) identity-first header shows name and professional title; 2) Homepage shows primary expertise and an Experience summary; 3) contact links (email, GitHub, LinkedIn) reachable from any page.
- Climax: "Within about 30 seconds, and before any visual effect matters, Lena can state the Owner's level, primary stack, role fit and how to make contact. The 30 seconds is a UX objective, not a technical performance requirement."
- Resolution: saves the LinkedIn link to her notes.
- Edge: "On a slow connection with reduced motion enabled, the essential content renders complete and readable. Effects only enhance it."

**UJ-2. "Tomas checks whether the judgement is real before the interview panel."** — Launch ("The Technical MVP covers Projects only"). Realized by FR-4, FR-8, FR-9, FR-10, FR-11.
- Context: Engineering Manager, 15 minutes on a laptop; recruiter forwarded link. Red flags: "badges without judgement and decisions the candidate cannot explain."
- Entry: Unauthenticated, deep link to the Case Study of the Portfolio CMS itself.
- Path: 1) Case Study opens with summary, role, problem, key outcomes; 2) reads key decisions, opens a Public ADR — "The ADR shows its parent and a route back."; 3) follows Evidence Links: public repo, CI results, a11y and performance results, "an honest account of how BMAD and Claude Code contributed."
- Climax: writes three interview questions based on real decisions rather than claims.
- Resolution: forwards the Case Study URL to the panel.
- Edge: opens a Commercial Case Study — "clearly marked as an NDA-safe narrative, with no confidential code, screenshots or unapproved metrics. It explains the nature of the evidence plainly, without defensive or apologetic tone."

**UJ-3. "Oleh reads the portfolio in Ukrainian and hits an English-only deep page."** — Launch (MVP: locale routing, Language Switch, fallback on staging; Ukrainian may be incomplete). Realized by FR-12–FR-16.
- Context: CTO of a Ukrainian product company, potential client; prefers Ukrainian.
- Entry: Unauthenticated, shared Homepage link with no locale → opens in English (default).
- Path: 1) switches to Ukrainian via Language Switch; "stays on the same page and his choice is remembered"; 2) reads Profile and Project summaries in Ukrainian; 3) opens a Case Study: intro block Ukrainian, detailed body Tier-2 English only.
- Climax: "The Ukrainian interface stays in place. The English body carries a clear "Available in English" Language Availability Indicator, and the page never silently switches to English."
- Resolution: shares the Ukrainian Homepage URL; link preview appears in Ukrainian.
- Edges: (a) colleague with stored English preference opens explicit Ukrainian URL → gets Ukrainian ("explicit locale URLs take precedence over stored preferences"); (b) post-Launch Project published before Ukrainian Tier-1 ready → "English Fallback with a visible note that the Ukrainian translation is not yet available. He never sees empty fields or a broken page."

**UJ-4. "The Owner returns after three months and publishes a new Project safely."** — MVP for Project (MFA sign-in, Draft, Save, minimal real-component Preview, Publish with feedback); Launch adds media, remaining Content Types, full Preview, dependency management across types. Realized by FR-19–FR-34.
- Context: uses CMS in bursts; "After a long gap they need the CMS to be safe and self-explanatory without consulting technical documentation."
- Entry: Unauthenticated; opens CMS sign-in.
- Path: 1) signs in with MFA; 2) opens Projects, sees each item's Content State; creates new Project → Draft; 3) fills required English fields and some Ukrainian, Saves; leaves and returns to saved Draft; 4) Previews through real public components (at Launch also both Themes and both Locales); 5) Publishes.
- Climax: "A clear success confirmation with a link to the live page. The new Project is publicly visible."
- Resolution: later edits published Project; "The live version stays unchanged until they publish the Pending Changes."
- Edges: Publishing fails → "clear error, the live site is unchanged and the Draft is kept"; Session expires mid-edit → re-authenticates and saves editor content "which was not silently discarded"; Unpublishing a Project with published dependants → CMS blocks and names affected Case Studies and Public ADRs.

**UJ-5. "The Owner publishes an NDA-safe Commercial Case Study."** — Launch only. Realized by FR-35, FR-36, FR-37.
- Context: show judgement from confidential fintech work; disclosure limits already confirmed with PM/employer outside the product.
- Entry: signed in, Draft Commercial Case Study open.
- Path: 1) anonymizes client, describes outcomes without internal metrics; 2) attaches "a simplified original diagram instead of screenshots and confirm[s] the Evidence Labels"; 3) chooses Publish → CMS shows NDA-safe Publishing Checklist.
- Climax: confirms every item, Publish completes; confirmation time recorded against the Published Revision.
- Resolution: months later edits; publishing Pending Changes requires checklist again.
- Edge: notices an attached image shows an internal dashboard → cancels; nothing published; replaces image before retrying.

Optional SM-8: ~3–5 people attempt UJ-1 and UJ-2 unaided pre-launch; qualitative only, never a launch blocker.

---

## 4. Public surfaces and content types

**Content Types (FR-24):** MVP: Project. Launch: Profile (incl. Experience Entries, Skills, optional Education), Homepage, Project, Case Study, Public ADR. Each field defined required/optional and Tier-1 / Tier-2 / not localized. Content is structured, layout-independent (reusable e.g. PDF CV later — Could).

**Homepage (Singleton; Glossary, FR-1, FR-6, FR-24):**
- "landing page's editorial composition: hero content, introduction and featured content. It is not a page builder. It is separate from the Profile, which it draws on."
- Fields: hero content, introduction, "a simple set of references to featured content". No arbitrary layout, no drag-and-drop. Launch; MVP may be a simple static Homepage.
- Must show: Owner's name and primary professional role without scrolling at 360 CSS px (FR-1); primary expertise; Skills reachable in ≤1 interaction (FR-6); Experience summary (UJ-1 step 2).
- Hosts (or profile context hosts) Person structured data (FR-41).
- Hero copy belongs to UX (FR-1 out of scope; OQ-9; addendum B).

**Profile (Singleton; Glossary, FR-5–FR-7):**
- "identity, professional title, primary expertise, contact links, Skills and optional Education entries." Experience Entries belong to the Profile model but are edited/published independently.
- Experience Entry: role title, period, summary, Employer Disclosure (*Named* / *Anonymized* → neutral descriptor). Shown reverse-chronological. Anonymized: never the employer name "in page content, metadata and Open Graph previews" (FR-5).
- Skills and primary expertise: structured fields, Tier-1 (FR-6).
- Education: shown only if ≥1 entry; otherwise "no Education section and no empty placeholder"; no dedicated Education page (FR-7).
- Note: PRD does not mandate a dedicated Profile/About page; Experience/Skills location is unspecified beyond FR-6 and UJ-1 (see §10).

**Project page (FR-4, FR-8, FR-9):**
- Leads with summary, Owner's role and key outcomes, "before technologies and images" / "before technology details and Media Assets".
- Visible Evidence Label near the title (text; not color/icon alone; AT-readable). Cannot publish without Evidence Label.
- Owner can mark as NDA-Sensitive (FR-35). Lists dependants? — Parent "lists its published Public ADRs" (FR-11); Case Study links to its parent Project (FR-8).

**Case Study page (FR-8, FR-9, FR-11, FR-14):**
- Order: summary, Owner's role, problem, key outcomes → key decisions → Evidence Links. Links to parent Project; lists its Public ADRs.
- Exactly one Case Study Class (*Commercial* / *Personal*); Evidence Label matches class.
- Commercial: "shows a short statement about the nature of its evidence. The Owner edits this statement and it uses a neutral tone; the wording belongs to UX and content." (FR-9)
- Tier split: introductory block (summary, role, problem, outcomes) = Tier-1; detailed body = Tier-2 (may be English-only).
- Deep pages "do not repeat the Homepage introduction" (FR-2).
- Can't be published unless parent Project is live (FR-11).
- Deep Case Study (LR-2) contents listed in §2 above.

**Public ADR page (FR-11):**
- Fields: title, date, context, decision, alternatives considered, consequences.
- Shows its parent and a link back; parent lists its published Public ADRs. Exactly one parent (Project or Case Study). Tier-2. Distinct from internal repo ADRs.
- Launch Must: capability + the 2–3 ADRs for the Deep Case Study; more = Should.

**Evidence (Glossary, FR-9, FR-10):**
- Evidence Label values: *Commercial*, *Personal*, *Illustrative*. "*Illustrative* marks a diagram, code snippet or scenario inside content that is a simplified or reconstructed example rather than a real artefact." Illustrative examples inside content are labelled Illustrative (FR-9).
- Evidence Link: may point only to the Portfolio CMS project or explicitly public personal projects; must resolve unauthenticated (FR-10).

**Contact (FR-3):** email, GitHub, LinkedIn; from any page visible or revealed by ≤1 click/tap/keyboard activation. No contact form (Won't at launch).

**Not-found page (FR-4, FR-31):** URL for not-live/non-existent content returns not-found response and page, never draft content; Unpublished item URLs return not-found in every Locale.

**Accessibility statement (FR-43, Should):** both Locales; conformance target, verification performed, known issues; reachable from every public page, "for example from the footer"; dated.

**URLs (FR-4):** stable unique public URL per Locale where available; editable Slug (Launch) with permanent per-item redirects from old Slugs in every Locale; no general redirect manager.

**Disclosure / NDA / anonymization display rules:**
- NDA-Sensitive Content covers: every Commercial Case Study; any Project the Owner marks as commercial; any Experience Entry marked disclosure-sensitive; any Dependant of NDA-Sensitive Content; any Media Asset attached to it. "Sensitivity depends on disclosure risk, not on whether an employer name is visible." (Glossary)
- Commercial Case Study: "no confidential code, screenshots or unapproved metrics" (UJ-2 edge); simplified original diagrams instead of screenshots (UJ-5).
- Anonymized Employer Disclosure: neutral descriptor everywhere incl. metadata/OG (FR-5) and structured data (FR-41).
- Employer names may be public when disclosure permitted (ML-16).
- Public code/CI evidence only Portfolio CMS + explicitly public personal projects (ML-20).

---

## 5. UX-relevant FRs and NFRs

Format: ID — MoSCoW · milestone — requirement.

**Identity, navigation, contact**
- FR-1 — Must · Launch — Name and primary professional role on Homepage without scrolling; at 360 CSS px visible in initial viewport in both Themes and both Locales; rendered as text, not dependent on animation, client-side effects or images. Out of scope: exact layout, hero copy, responsive behavior (UX).
- FR-2 — Must · Launch (MVP basic version) — consistent header on every public page with Owner's name or brand and main navigation; from any entry page name, professional title and contact links "visible or reachable through the persistent header in no more than one interaction", as text; available before non-essential assets/effects load (NFR-PE-1); deep pages (Case Study, Public ADR) do not repeat the Homepage introduction.
- FR-3 — Must · Launch — email, GitHub, LinkedIn visible or revealed by ≤1 click/tap/keyboard activation from any page; links resolve (NFR-CI-2).
- FR-4 — Must · MVP (Projects) / Launch (others) — self-contained deep links; direct open renders complete content, persistent header and "a route to related content"; not-live/non-existent → not-found page; Slug change + permanent redirects.

**Profile**
- FR-5 — Must · Launch — Experience reverse-chronological; Employer Disclosure Named/Anonymized.
- FR-6 — Must · Launch — Skills and primary expertise structured, Tier-1; primary expertise on Homepage; Skills ≤1 interaction from Homepage.
- FR-7 — part of Must Profile model (not a new Must) · Launch, not MVP — Education only when entries exist; no empty placeholder; no dedicated page.

**Case Studies and evidence**
- FR-8 — Must · Launch — outcome-first Case Study and Project ordering (see §4).
- FR-9 — Must · Launch — Case Study Class + Evidence Label; label visible text near title, not color/icon alone, AT-readable; CMS can't save Case Study without Class, can't publish Project without label; Commercial evidence-nature statement (wording = UX + content).
- FR-10 — Must · Launch — Evidence Links public-only.
- FR-11 — Must (capability + 2–3 ADRs) / Should (more) · Launch — Public ADR fields, parent link back, parent lists ADRs; publish blocked unless parent live.

**Localization**
- FR-12 — Must · MVP foundation / Launch complete — explicit locale URL per page; no-locale URL → remembered manual choice else English; explicit URL beats stored preference; "never redirects or prompts based on browser language" (Accept-Language: uk → English, no prompt).
- FR-13 — Must · MVP (on staging even with incomplete UK) — Language Switch on every public page; switching opens same item in target Locale; missing → English Fallback or Tier-2 English with Language Availability Indicator, "never a not-found page"; choice remembered; keyboard-operable; accessible name and current state announced in both Locales.
- FR-14 — Must · Launch — Tier-2 English inside Ukrainian interface: UI text, navigation and Tier-1 intro stay Ukrainian, only Tier-2 section English; indicator is text (not color/icon alone), exposed to AT; English parts declare language (WCAG 3.1.2).
- FR-15 — Must · MVP (proven on staging) / Launch (post-Launch updates) — English Fallback with indicator; "No public page renders an empty field, an empty section or a placeholder key in place of a missing translation"; fallback declares English; no fallback on initial launch content (LR-1).
- FR-16 — Must · Launch — metadata and OG preview in the language actually shown; UK URL of Tier-1-complete page → Ukrainian title/description/OG; English-fallback page not presented as Ukrainian; alternate-language refs only for translated Locales. Out of scope: custom OG illustration per page.
- FR-17 — Must (lightweight) · Launch — Translation Status Indicator (CMS): counts only required Tier-1 fields; per incomplete item shows Locale and missing fields; reach item for editing in one interaction.
- FR-18 — Must · Launch — warning before publishing missing UK Tier-1, names missing fields, explicit confirmation; cancel leaves state/live unchanged; missing English required fields always block (FR-26).
- Glossary definitions: Language Availability Indicator examples "Available in English" (Tier-2) and "Ukrainian translation not yet available" (English Fallback). Default Locale `en`; `uk`.
- Alt text follows language/Tier of content (FR-33).

**CMS access**
- FR-19 — Must · MVP — Owner-only; server-side authorization; "Hiding interface elements is not an access control"; unauthenticated requests for drafts/previews reveal nothing.
- FR-20 — Must · MVP (subject to OQ-1) — MFA; "Failed sign-in messages do not reveal which factor or credential was wrong."
- FR-21 — Must · MVP — throttling/blocking after repeated failures; security log via provider/infra; no custom log viewer in MVP.
- FR-22 — Must · MVP — idle + absolute session expiry; explicit sign-out.
- FR-23 — Must · MVP — safe recovery via pre-registered factor/secret; documented and tested.

**Authoring and lifecycle** (see also §6)
- FR-24 — Must · MVP Project / Launch all — structured Content Types; CMS lists items per type "with their Content State visible"; Singletons; Experience Entries own Content State.
- FR-25 — Must · MVP — explicit Save; persists across sessions/devices; unsaved indicator "not conveyed by color alone"; navigate-away/close warning with cancel; Save failure keeps content, explains, allows retry; stale-save conflict detected, entered content kept, explicit resolution required, no silent last-write-wins; no autosave required in MVP; Save never publishes.
- FR-26 — Must · MVP — validation on Save and Publish; each error identifies field in text, programmatically associated, announced to AT (WCAG 3.3.1, 3.3.3); never discards content; Save accepts incomplete Draft; Publish blocked while any required English field empty; missing UK Tier-1 doesn't block (FR-18 warning at Launch).
- FR-27 — Must · MVP — session expiry mid-edit: clear re-auth message, not silent; content still there after re-auth "where the browser context still exists". Out of scope: browser crash/closed tab/device failure recovery.
- FR-28 — Must · MVP minimal (Project only) / Launch all types, both Themes, both Locales — Preview through same components; matches published structure/rendering; "visibly marked as a Preview"; Owner-only; excluded from indexing and shared caches; never changes Public Site.
- FR-29 — Must · MVP — distinguish *Publish requested* vs *Live*; Live shown only when actually live, with link to live page; sync/async failure shown on the item with what the Owner can do; live version and Draft/Pending Changes unchanged on failure; no partial publish visible; Publish blocked while unsaved changes; no email/push for failures.
- FR-30 — Must · MVP — Pending Changes; Preview/Publish/Discard (Discard requires confirmation → *Published*). Out of scope: version history beyond live + one set of Pending Changes.
- FR-31 — Must · MVP for Projects (cuttable) / dependency protection Launch — Unpublish; URLs → not-found in every Locale; blocked with Published Dependants, "names each affected item and offers a link to each one"; blocked while live content references it (e.g. Homepage featured reference), names referencing items; never auto-cascades; not for Singletons.
- FR-32 — Must · MVP for Projects (cuttable) / Launch all — Delete only Draft/Unpublished; confirmation "that names the item"; blocked when other content links to it, names linking items; not for Singletons.
- FR-33 — Must · Launch (deferred from MVP) — Media Assets: upload, attach, alt text; meaningful image can't publish without alt; decorative explicitly marked decorative; unsupported type/oversize rejected with clear message (limits OQ-5); images optimized for viewport within perf budget; referenced asset can't be deleted.
- FR-34 — Must (Success Criterion) · Launch — "Every Content State, destructive action and warning is explained in plain language in the CMS itself"; Publish, Unpublish, Delete, Discard Pending Changes "each require a distinct, labelled confirmation"; self-assessed (SM-5).

**NDA**
- FR-35 — Must · Launch — mark Projects and Experience Entries NDA-Sensitive; Commercial Case Studies always (not independently changeable); Dependants inherit; media covered; NDA-Sensitive Experience Entry triggers checklist, Profile Singleton/other entries don't; personal content never triggers.
- FR-36 — Must · Launch — mandatory checklist, 8 items (see §6); partial confirmation doesn't enable Publish; cancel leaves state unchanged; appears on every Publish of new/updated NDA-Sensitive content incl. Pending Changes, never on Save; states it does not replace external authorization/legal obligations.
- FR-37 — Must · Launch — confirmation timestamp linked to Published Revision; Owner can see when last confirmed for current revision; never carried over; recorded only when Publish reaches Live.

**Theme and motion**
- FR-38 — Must · Launch (MVP tokens only, no toggle) — first visit matches system Light/Dark; manual choice remembered and overrides system; "Initial rendering never shows the wrong Theme first, including on a hard reload"; toggle keyboard-operable with accessible name + state in both Locales; both Themes meet all §5 a11y independently, "Neither Theme is a reduced variant of the other."
- FR-39 — Must · Launch (MVP no decorative motion) — reduced motion removes/reduces non-essential animation to non-moving alternatives, no loss; no content flashes >3 times per second (WCAG 2.3.1); auto-starting motion >5 s can be paused/stopped/hidden (WCAG 2.2.2); essential info never only via animation or after animation completes. Out of scope: on-site motion toggle.

**SEO / sharing / staging**
- FR-40 — Must · Launch — indexable, canonical URLs, sitemap per available Locale; drafts/preview/CMS never indexable.
- FR-41 — Must · Launch — minimal accurate Person structured data in Homepage/profile context; only info visible on site; never Anonymized employer names; no CMS management for it.
- FR-42 — Must · MVP — staging access-restricted and non-indexable; primary domain not used for staging.
- FR-43 — Should · Launch — accessibility statement (see §4).

**NFRs**
- NFR-PERF-1 [VALIDATE] — Must · Launch (MVP measured, non-blocking) — Homepage, Project, Case Study, Public ADR: **LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms** under defined repeatable mobile lab profile, both Themes and both Locales; multi-run.
- NFR-PERF-2 — conditional, not a gate — **INP ≤ 200 ms (p75)** field target only if reliable RUM exists; no data source planned.
- NFR-PERF-3 — Must · MVP — no CMS/editor/admin-only code on public pages.
- NFR-PERF-4 [VALIDATE] — JS budget (compressed, initial) set in Architecture; visual effects incl. 3D/WebGL (Could) only within budget and NFR-PERF-1.
- NFR-PE-1 — Must · Launch (MVP follows principle) — essential content, navigation and contact usable before and without non-essential enhancements/effects; testable with enhancements blocked.
- NFR-PE-2 — Must · Launch — fully usable mobile and desktop; key journeys pass at **320 and 360 CSS px** and a representative desktop width defined by the test plan.
- NFR-PUB-1 [VALIDATE] — Must · MVP — change live within **1 minute** after successful Publish (provisional).
- NFR-REL-1 — Must · MVP — published pages available with CMS/API/DB down.
- NFR-COMPAT-1 — Must · MVP — current + previous major Chrome, Edge, Firefox, Safari incl. iOS Safari, Android Chrome.
- NFR-COMPAT-2 — reflow without loss at **320 CSS px** (WCAG 1.4.10 incl. exceptions); 360 px Homepage identity criterion in addition.
- NFR-A11Y-1 — Must · MVP baseline (semantic HTML, keyboard, visible focus, accessible forms, error feedback) / Full Launch — Public Site WCAG 2.2 AA in both Themes and both Locales; CMS WCAG 2.2 AA "in whatever Themes and interface languages it offers. Those are a UX decision (OQ-9)"; includes keyboard operation, "visible focus that is not obscured", focus management, accessible forms, error identification/feedback, target sizes, correct screen-reader semantics.
- NFR-A11Y-2 — every CI build runs automated a11y checks from MVP; serious/critical block deployment.
- NFR-A11Y-3 — before Launch, UJ-1–UJ-5 verified manually keyboard-only, VoiceOver, NVDA across relevant Themes/Locales; findings resolved or recorded as known issues (published in FR-43 statement when it exists).
- NFR-SEC-2 — Must · MVP — XSS protection on every input/rendering path incl. rich text, metadata, structured data, Media Asset attributes (implies rich text exists in CMS).
- NFR-CI-2 — Launch — link validation (internal, contact, Evidence Links) + controlled perf-regression checks.
- NFR-PRIV-1 — Launch — no third-party behavioral trackers or unnecessary analytics.
- NFR-PRIV-2 — client storage limited to Locale and Theme preferences + Owner auth.
- NFR-PRIV-3 — no consent banner unless technologies or law require it.
- NFR-PRIV-4 — analytics (Could) only after evaluation; none assumed consent-exempt.
- NFR-OPS-1 — Must · Launch — external uptime check with email alert (not a CMS UX surface).

---

## 6. CMS / admin experience

**Authoring model (§4.6, Glossary):**
- Single user (Owner); no roles, invitations, multi-user, approval workflow, inline editing, real-time collaboration, complex version history (FR-23 out of scope; §7).
- Structured Content Types with required/optional fields and Tier classification (FR-24). Not a page builder; no drag-and-drop (FR-24).
- Content States: *Draft* (never published), *Published* (no Pending Changes), *Published with Pending Changes*, *Unpublished* (kept in CMS). Item lists show Content State (FR-24).
- Singletons: Homepage, Profile — no Unpublish/Delete; edits stay unpublished until explicit Publish. Experience Entries have own Content State, can be Unpublished/Deleted.
- Explicit Save (no autosave required in MVP); Save never publishes.
- "Calm, safe CMS. The CMS is used in bursts, so it must explain itself and never surprise the Owner." (§1.2)

**Edit → Save → Preview → Publish flow:**
- Create + Save → Draft. Save may accept incomplete Draft (FR-26). Publish requires required English fields (FR-26); missing UK Tier-1 → warning + confirm at Launch (FR-18); NDA-Sensitive → checklist (FR-36).
- Publish only on saved content; unsaved changes block Publish until Save or cancel (FR-29).
- Preview: Owner-only, real public components, visibly marked; MVP Project only; Launch all types × both Themes × both Locales (FR-28).
- Publish feedback: *Publish requested* vs *Live*; Live shows link to live page; failures (sync/async) surfaced on the item with next steps (FR-29). Live within ≤1 min (NFR-PUB-1, provisional).
- Editing Published → Pending Changes; can Preview, Publish or Discard (confirmed) (FR-30).
- Full Content State Transitions table (§4.6), verbatim results:
  - — / Create + Save → *Draft*
  - *Draft* / Save → *Draft* (updated)
  - *Draft* / Publish (required English fields complete) → *Published*
  - *Draft* / Delete (confirmed, no inbound links) → removed
  - *Published* / Save edits → *Published with Pending Changes*; live version unchanged
  - *Published* / Unpublish (no Published Dependants) → *Unpublished*
  - *Published* / *Published with Pending Changes* / Delete → blocked
  - *Published with Pending Changes* / Publish → *Published* (Pending Changes become live)
  - *Published with Pending Changes* / Discard Pending Changes (confirmed) → *Published*
  - *Published with Pending Changes* / Unpublish → *Unpublished*, no longer live; "The latest saved Pending Changes become the item's current content."
  - *Unpublished* / Save edits → *Unpublished* (updated directly); no Pending Changes
  - *Unpublished* / Publish → *Published*; reuses established URLs unless Slug changed
  - *Unpublished* / Delete (confirmed, no inbound links) → removed
  - any / Publish with unsaved editor changes → blocked until Save or cancel
  - any / Save of stale content → conflict; entered content kept; explicit resolution required
  - Singleton / Unpublish / Delete → unavailable
- Confirmations: distinct, labelled confirmation for Publish, Unpublish, Delete, Discard Pending Changes (FR-34). Delete confirmation names the item (FR-32).
- Dependency rules: Case Study requires live parent Project; Public ADR requires live parent (FR-11); Unpublish blocked with Published Dependants or live references, CMS names items + links (FR-31); Delete blocked if linked (FR-32); referenced Media Asset can't be deleted (FR-33).
- Translation Status Indicator (FR-17) and incomplete-Tier-1 warning (FR-18).
- Media (Launch): upload, attach, alt text required for meaningful images, decorative flag, type/size rejection with clear message (FR-33).
- Slug editing (Launch; MVP optional) with automatic per-item redirects (FR-4).

**NDA-safe Publishing Checklist (FR-36) — 8 items verbatim:**
1. No proprietary code, private repository links, internal documents, credentials or confidential business information.
2. Client and employer names appear only where disclosure is permitted. Otherwise they are anonymized.
3. Images and diagrams disclose no restricted screenshots or internal architecture artefacts.
4. Precise metrics appear only when they are public or explicitly approved.
5. Every example is classified with the correct Evidence Label: Commercial, Personal or Illustrative.
6. No fabricated outcomes, and no reconstructed details presented as verified.
7. Evidence Links point only to permitted public resources.
8. External disclosure approval from the PM or employer has been obtained where applicable.
- Addendum B: "It must be quick, but it must not be possible to click through it as a single control."
- FR-37: show when checklist last confirmed for current Published Revision.

**Auth (FR-19–FR-23):** MFA sign-in (MVP, subject to OQ-1); generic failed-sign-in messages (no which-factor disclosure); throttling; idle + absolute expiry; explicit sign-out; safe recovery via pre-registered factor. Provider/factor/session/recovery = Architecture. Addendum A: provider preferred over custom auth.

**Failure scenarios (UX-visible):**
- Publish fails (sync or async): clear error on item, what to do, live unchanged, Draft/Pending kept (FR-29, UJ-4); next attempt requires checklist again for NDA content (FR-37).
- Save fails: content kept, error explaining, retry (FR-25).
- Stale save conflict: detected, content kept, explicit resolution (FR-25).
- Session expiry mid-edit: clear re-auth message, content preserved where browser context exists (FR-27).
- Navigate away / close with unsaved changes: warning with cancel (FR-25).
- Validation errors: field-identified, associated, announced, content never discarded (FR-26).
- Unpublish/Delete blocked by dependants/references: names items + links (FR-31, FR-32).
- Media rejection: clear message (FR-33).
- Checklist cancel: nothing published (FR-36, UJ-5).
- Incomplete UK warning cancel: nothing changes (FR-18).

**CMS UX guidance (addendum B):** "plain-language explanations of Content States, distinct confirmations (FR-34), a clear distinction between saved and unsaved (FR-25), and a clear distinction between *Publish requested* and *Live* (FR-29)."

**CMS Themes/languages:** UX decision (NFR-A11Y-1, OQ-9). "this PRD does not require the CMS to offer two Themes or two Locales."

---

## 7. Visual / brand direction (verbatim)

- §1: "A distinctive cyberpunk-inspired design system, in equally polished Light and Dark Themes and built to WCAG 2.2 AA, makes the portfolio memorable without giving up discipline."
- §1.1 P2: "Ambitious visual experience with disciplined engineering. The design is bold, but never at the cost of accessibility, performance or clarity. Decorative cost is cut before identity."
- §1.2 Tone and Feel:
  - "Evidence over claims, in layers. Essentials come first (surface). The Case Study gives the narrative and decisions. The receipts are the ADRs, reports, CI and commits. The main experience never becomes an overwhelming technical report."
  - "Honest positioning. Frontend strength is stated plainly and backend is presented as growth. NDA limits are respected openly, without being defensive. AI-assisted development is presented confidently as an intentional modern workflow, and only where it is relevant."
  - "The engineer who shows the system. HUD and terminal-inspired aesthetics act as a metaphor for revealing internals, not as hacker clichés. The style is bold but never diluted into a generic minimalist portfolio. Visitors should remember the engineer, and the design reinforces that impression without competing with the content."
  - "Professional, never gamer or junior. The cyberpunk identity serves credibility."
  - "Contact is easy to discover, not impossible to ignore."
  - "Calm, safe CMS. The CMS is used in bursts, so it must explain itself and never surprise the Owner."
- §4.8: "There is one cyberpunk-inspired design system with two equally polished Themes: Light and Dark. Its identity is complete with motion off, and effects only enhance it."
- §6.4 risk: "Cyberpunk Light Theme fails contrast ("neon on light")" → "Light needs its own contrast concept, not an inverted Dark (UX, OQ-9). Each Theme is verified independently." Also: "Conservative employers may react badly to the bold style — Accepted... Essentials-first content and accessibility keep the substance readable regardless of style."
- §7 Won't: "a stripped-down accessible fallback design"; "decorative particles and video backgrounds"; "a separate "30-second mode"".
- §7 positioning: "Senior Frontend Engineer, actively expanding into full-stack" — "No claim of senior full-stack or backend expertise."
- Addendum B binding design rules (brainstorm §7):
  - Light and Dark are "two lighting conditions of one design world".
  - What stays shared across Themes, and what changes per Theme.
  - "Dark: deep atmospheric surfaces with controlled neon accents. Light: bright surfaces with graphite and metallic detail and precise linework, the "same world in daylight"."
  - The "fight to preserve" and "sacrifice first" lists (content in brainstorm §7, not in PRD).
  - "Prefer cheaper ways to achieve the same effect: static compositions, optimized SVG, CSS effects."
- SM-C1: "Visual effect richness is not a measure of design quality. Decorative cost is cut before identity."
- Tone for NDA/evidence wording: "clear and neither defensive nor apologetic" (addendum B; FR-9 "neutral tone").

---

## 8. Open questions assigned to / deferred to UX

**OQ-9 — UX decisions (§9), Owner: UX; brainstorm §7 rules binding:**
- visual concepts for both Themes
- identity carriers without motion
- hero copy
- Case Study and Public ADR layouts
- wording of the Language Availability Indicator and the evidence-nature statement
- CMS UX for infrequent use, including which interface languages and Themes the CMS offers
- the deep-link navigation, header and contact pattern
- the motion budget
- the "system view"

**Other items explicitly deferred to UX:**
- FR-1 out of scope: exact layout, hero copy and responsive behavior.
- FR-9: Commercial evidence-nature statement wording (UX + content).
- §4.8: "Visual concepts, the motion budget and the identity carriers belong to UX."
- NFR-A11Y-1: CMS Themes and interface languages.
- §6.4: Light Theme contrast concept, not an inverted Dark.
- Addendum B: Language Availability Indicator wording and placement (FR-14, FR-15); CMS burst-use UX; NDA checklist presentation; Homepage singleton fields (hero, introduction, featured content), "Hero copy belongs to UX"; open UX items also in brainstorm open-questions handoff (Sally section).
- ML-18: identity/contact layout is UX's call.

**Related Architecture OQs that constrain UX:** OQ-1 MFA (sign-in flow); OQ-2 publish ≤1 min; OQ-3 JS budget + mobile lab profile (effects budget); OQ-4 session limits (expiry UX); OQ-5 media types/size limits; OQ-6 Preview feasibility; OQ-7 which commercial projects appear at Launch (Owner); OQ-10 design-token architecture for two Themes.

---

## 9. Out of scope / Won't (UX-relevant)

- §7 Won't: contact form at launch; services, pricing or freelance pages; multi-user editing, roles, approval workflows, inline editing, real-time collaboration, complex version history; LinkedIn sync, ATS integrations, multiple resume versions, per-employer versions, personalized landing pages; a separate "30-second mode"; a stripped-down accessible fallback design; decorative particles and video backgrounds.
- No browser-language redirects or language prompts (§7, FR-12).
- No automated NDA verification, no external approval inside the product (§7, §4.7).
- No CV/LinkedIn generation (§7).
- No on-site motion toggle (FR-39).
- No custom OG illustration per page (FR-16).
- No dedicated Education page or standalone CMS module (FR-7).
- No page builder, arbitrary layout composition or drag-and-drop for Homepage (FR-24).
- No general-purpose redirect management (FR-4).
- No version history beyond live + one set of Pending Changes (FR-30).
- No recovery after browser crash/closed tab/device failure (FR-27); no autosave required in MVP (FR-25).
- No custom CMS log viewer in MVP (FR-21).
- No CMS structured-data management (FR-41).
- No email/push notifications for publish failures (FR-29).
- No consent banner unless required (NFR-PRIV-3); no third-party trackers (NFR-PRIV-1).
- Not required: CMS in two Themes or two Locales (NFR-A11Y-1).
- Could only (not to be designed as Must): "system view" interaction, 3D/WebGL, contact form as learning feature, featured-project/ordering management, content-freshness flags, PDF CV, analytics, automated disclosure gate.

---

## 10. Contradictions and ambiguities (flagged, not resolved)

1. **Contact form: Won't vs Could.** §7 lists "a contact form at launch" as Won't; §6.2 Could lists "a contact form as a learning feature". Likely means post-launch Could, but scope boundary is not explicit.
2. **"System view": Could vs UX OQ.** §6.2 lists it as Could; OQ-9 asks UX to decide "the "system view"". Unclear whether UX should design it for Launch.
3. **Locale URL reach.** Glossary: "An item can be reached under every Locale URL (FR-13)"; FR-13 says missing target Locale → fallback "never a not-found page". FR-4 says stable URL "in each Locale where it is available". Tension on whether non-available Locale URLs are canonical/stable pages or fallback-only.
4. **Project Evidence Label values.** Glossary: "Every Project and Case Study carries one" of Commercial/Personal/Illustrative, and Illustrative is defined for examples *inside* content. Unclear whether a whole Project may be labelled Illustrative or only Commercial/Personal.
5. **Commercial Project vs NDA-Sensitive marking.** Glossary NDA-Sensitive includes "any Project the Owner marks as commercial"; FR-35 says Owner marks Projects "as NDA-Sensitive Content". Unclear whether a Project's *Commercial* Evidence Label automatically makes it NDA-Sensitive or is a separate flag.
6. **Experience Entry sensitivity terminology.** Glossary: "Experience Entry the Owner marks as disclosure-sensitive"; FR-35: "mark ... as NDA-Sensitive". Also separate from Employer Disclosure (Named/Anonymized). Two related but distinct settings per entry; relationship not specified.
7. **Singleton unpublish wording.** ML-71: "no Delete, no ordinary Unpublish" (implies some non-ordinary unpublish?); PRD Glossary/FR-24/FR-31: "can be neither Deleted nor Unpublished". PRD is final; flag only.
8. **Delete scope in memlog.** ML-30: Delete for "unpublished items only"; FR-32 and transitions table: Draft *or* Unpublished. Later PRD text broader.
9. **Public page inventory not enumerated.** PRD does not define a Projects index/listing page, a Case Studies index, or a dedicated Profile/About/Experience page. FR-6 (Skills ≤1 interaction from Homepage), FR-5 (Experience visible), FR-41 ("Homepage, or profile context") and UJ-3 ("reads the Profile and Project summaries") imply such surfaces without specifying them.
10. **Commercial Case Study existence at Launch.** UJ-2 edge case and UJ-5 assume a Commercial Case Study, but §6.2/OQ-7/ML-74 say no separate deep Commercial Case Study is a Launch Must and commercial content depends on clearance. Launch may ship with zero Commercial Case Studies; FR-9 statement and FR-36 checklist still Must.
11. **Homepage featured references in MVP.** FR-31 cites "a Homepage featured reference" as an Unpublish blocker, but Homepage CMS management is not in MVP (static Homepage) while FR-31 Unpublish is MVP for Projects. Implies the rule only bites at Launch; not stated.
12. **Desktop breakpoint undefined.** NFR-PE-2 references "a representative desktop width that the test plan defines" — no number in PRD.
13. **UJ-4 "Realized by FR-19 to FR-34"** spans MVP and Launch FRs (FR-33, FR-34 are Launch); milestone line clarifies, but FR range is broader than MVP scope.
14. **Brainstorm §7 binding rules not contained.** Addendum B makes the "fight to preserve" / "sacrifice first" lists and shared-vs-per-Theme rules binding, but their content lives in brainstorm §7 / open-questions handoff (Sally section), not in PRD or addendum. UX must read those sources.
15. **Status history.** ML-62/69 set "ready-for-review"; ML-77 and PRD frontmatter say final. Later entry wins; no conflict in effect.
