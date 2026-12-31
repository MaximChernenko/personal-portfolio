---
title: "PRD: Portfolio CMS"
status: final
created: 2026-11-01
updated: 2026-11-07
initiative: portfolio-cms
inputs:
  - ../brief-portfolio-cms/brief-portfolio-cms.md
  - ../brief-portfolio-cms/addendum.md
  - ../brainstorm-portfolio-cms-product-concept/brainstorm-portfolio-cms-product-concept.md
  - ../brainstorm-portfolio-cms-product-concept/open-questions-handoff.md
  - ../brainstorm-portfolio-cms-product-concept/concept-one-pager.md
---

# PRD: Portfolio CMS

> **Final.** The Owner approved this PRD after an independent review on 2026-11-01. OQ-11 is resolved. The remaining open questions (§9) belong to Architecture, UX, Implementation Planning and content preparation.

## 0. Document Purpose

This PRD turns the final Product Brief (`../brief-portfolio-cms/`) into testable requirements for the UX, Architecture and Implementation Planning workflows. It builds on the Brief and the brainstorm artifacts (`../brainstorm-portfolio-cms-product-concept/`) and does not repeat them.

- **Locked decisions stay locked.** The Brief's principles, MoSCoW priorities, the Technical MVP / Professional Launch split, translation tiers and NDA rules are carried over unchanged.
- **Structure.** Vocabulary is anchored in the Glossary (§3). Features (§4) contain globally numbered FRs (FR-n), each tagged with its milestone and MoSCoW priority. Cross-cutting NFRs are in §5, scope and launch readiness in §6.
- **What stays open.** Inferred points are tagged `[ASSUMPTION]` and indexed in §10. Implementation-sensitive targets are tagged `[VALIDATE]`. Technology, rendering, storage and visual design remain open for Architecture and UX (§9).

### 0.1 Change log

- **2026-12-31 — Story 20.2, Owner decision.** The PRD stays final.
  - NFR-A11Y-3: the keyboard and VoiceOver passes of 2026-12-28, done on production with test content, are enough for Launch and are not repeated on the real content. The automated checks are.
  - NFR-A11Y-3: the NVDA pass on Windows follows after Launch and does not block it. This replaces "a Launch criterion" (2026-12-28). It stays untested, publicly too, until it is done.
- **2026-12-28 — Story 19.2, Owner-approved.** The PRD stays final.
  - NFR-CI-2: CI checks internal links and the JavaScript budget; external links and page speed are checked by hand before Launch and before a release that can change them, because CI runs no browser and another website must not stop a Publish.
  - NFR-A11Y-3: the NVDA pass is done at the Launch sign-off (20.2), a Launch criterion. OQ-3 is resolved: the budget and the lab profile are in AD-17.
- **2026-12-28 — Story 19.3, Owner-approved.** The PRD stays final.
  - FR-31: removal after an Unpublish is eventual. The host can keep old copies in its caches for up to about two weeks; the CMS reports what its check asked and does not claim removal everywhere. Content that must go at once is closed with the emergency takedown.
- **2026-12-24 — Story 12.1, Owner-approved.** The PRD stays final.
  - FR-31: removal is checked from outside only while the CMS is open; a check that did not pass is shown in the CMS, without an automatic e-mail or other alert. This replaces "a failed removal raises an alert" (2026-11-07).
  - FR-32: an Unpublished item can be deleted only once its removal is verified.

- **2026-12-09 — Simplification 2, Owner-approved** (decision record: `../simplification-proposal-2026-12-09.md`, including the Owner approval section). The PRD stays final; these changes are approved:
  - NFR-PUB-1: a non-gating expectation of about 5 minutes replaces the provisional 1-minute target (V2 measured p50 136 s). PRD-H6 closed.
  - FR-29: no automatic retry; the CMS distinguishes a deployment not started, in progress and failed, offers Rebuild site, and shows *Live* only against the deployed version.
  - FR-20..FR-23, FR-27: credential management is CLI-only; a backup code is an ordinary single-use second factor (the password plus one backup code grants an ordinary Owner session); sessions have a fixed 12-hour lifetime with no idle timeout; security events are log entries; after expiry the Owner signs in again and Saves, with the editor content kept.
  - Content model (FR-4, FR-5, FR-8, FR-9, FR-11, FR-24, FR-35, FR-37, Glossary): Launch has two Content Types, the Profile Singleton (including Homepage fields and Experience Entries) and Project (with optional Case Study sections and ADR sections). Each Public ADR keeps its own URL; ADR numbers are per Project (PRD-H4 superseded). Slugs stay frozen; the Slug change is deferred until after Launch.
  - FR-31, FR-32: Unpublish and Delete move from the MVP (cuttable) to Launch, before real production publication.
  - §6.1: the MVP lifecycle and never-cut list restated accordingly.
  - Not changed: FR-35's Personal wording (PRD-H7 is reconciled when the checklist is built, story 16.1); every Launch Must in §6.2, including both Themes, both Locales, the Work index, Experience and Skills, case studies with separate ADR URLs, media handling and the NDA checklist.

- **2026-11-07 — Owner-approved amendments** (decision record: `../architecture-portfolio-cms/.working/simplification-2026-11-07.md`, section H). The Owner approved each change below on 2026-11-07. The PRD stays final.
  - FR-29: Publish records a new immutable Published Revision and clears Pending Changes in one step; the Public Site updates afterwards; failure, retry and Live behaviour restated. Glossary *Publish*, *Published Revision* and *Content State* aligned, *Live* added, and the UJ-4 publish-failure edge case aligned.
  - FR-31: removal is requested first and verified afterwards; a failed removal raises an alert and points to the documented emergency takedown.
  - FR-37: a confirmation authorizes one exact Published Revision and checklist version; first public visibility is recorded separately. This supersedes the pending clarification PRD-H5.
  - Content State Transitions: the Publish and Unpublish rows match FR-29 and FR-31.
  - NFR-REL-3: note on how the backup targets are met; targets unchanged.
  - Pending handoffs incorporated: PRD-H1 optional Project period and Work index order (FR-24); PRD-H2 Project Evidence Label options and Commercial lock (FR-9, Glossary); PRD-H3 MVP Slug generation (FR-4, Glossary); PRD-H4 global Public ADR numbers (FR-11); PRD-H8 no-JavaScript locale limitation (FR-12); PRD-H9 authentication approach (§4.5, OQ-1, addendum A).
  - Not changed: NFR-PUB-1 and OQ-2 (PRD-H6 waits for the publication validation result) and FR-35 (PRD-H7 waits for approval of exact Launch wording).

## 1. Vision

Portfolio CMS is a bilingual (English and Ukrainian) professional portfolio for a Senior Frontend Engineer who is expanding into full-stack engineering. It runs on a custom, single-user CMS that the Owner builds end to end. It has two equally weighted jobs:
1. Make an experienced engineer's real level visible through evidence of judgement rather than a skills list.
2. Give the Owner the complete backend ownership that a frontend-focused role does not provide.

The product is its own proof. Recent commercial work is under NDA. The site therefore pairs outcome-first, NDA-safe Case Studies with one fully public, deep Case Study of this system, whose code, decisions, tests, CI, accessibility and performance can all be inspected. A distinctive cyberpunk-inspired design system, in equally polished Light and Dark Themes and built to WCAG 2.2 AA, makes the portfolio memorable without giving up discipline. The CMS is the source of truth for the structured content. Publishing needs no file edits, commits or deployment steps.

Over 2–3 years it grows into a living portfolio and an evolving engineering case study. New authentic Case Studies, personal projects, Public ADRs and updated experience are added. It never becomes a generic or multi-user CMS.

### 1.1 Guiding Principles (locked)
1. **AI-assisted implementation, human-owned engineering.** The Owner owns the scope, approves significant architecture, and can explain and defend every critical part. Significant or unfamiliar work includes a "can explain it" note in its Definition of Done.
2. **Ambitious visual experience with disciplined engineering.** The design is bold, but never at the cost of accessibility, performance or clarity. Decorative cost is cut before identity.
3. **Authentic professional positioning supported by credible evidence.** Nothing is claimed that cannot be shown. No results are invented. Content is NDA-safe by default.

The supporting rules: keep the stack small and well justified, challenge product complexity rather than technical depth, and make every public feature intentional and complete.

### 1.2 Tone and Feel
These qualities must survive into UX and content even though no FR can fully test them:
- **Evidence over claims, in layers.** Essentials come first (surface). The Case Study gives the narrative and decisions. The receipts are the ADRs, reports, CI and commits. The main experience never becomes an overwhelming technical report.
- **Honest positioning.** Frontend strength is stated plainly and backend is presented as growth. NDA limits are respected openly, without being defensive. AI-assisted development is presented confidently as an intentional modern workflow, and only where it is relevant.
- **The engineer who shows the system.** HUD and terminal-inspired aesthetics act as a metaphor for revealing internals, not as hacker clichés. The style is bold but never diluted into a generic minimalist portfolio. Visitors should remember the engineer, and the design reinforces that impression without competing with the content.
- **Professional, never gamer or junior.** The cyberpunk identity serves credibility.
- **Contact is easy to discover, not impossible to ignore.**
- **Calm, safe CMS.** The CMS is used in bursts, so it must explain itself and never surprise the Owner.

## 2. Target User

### 2.1 Jobs To Be Done
- **Recruiters and hiring managers (primary):** judge level, expertise, role fit and how to make contact within seconds, on any device (UJ-1).
- **Engineering leaders, Tech Leads and EMs (primary):** verify depth, decisions and problem-solving, and find real judgement rather than badges or unjustified complexity (UJ-2).
- **Potential clients (secondary):** see commercial experience, maintainable delivery and outcomes rather than technology lists.
- **Ukrainian-speaking Visitors (cross-cutting):** read Tier-1 Content in Ukrainian, with honest marking where deeper content is English-only (UJ-3).
- **Keyboard and assistive-technology users (cross-cutting):** a full WCAG 2.2 AA experience in both Themes. No reduced fallback design.
- **The Owner (internal):** publish and maintain content safely and without friction after long gaps (UJ-4), publish commercial evidence without NDA exposure (UJ-5), and own a real backend end to end as growth evidence.

### 2.2 Non-Users (v1)
- Other editors, collaborators or clients who want to manage their own content.
- Visitors looking for freelance services, pricing or packaged offers.
- Automated consumers such as ATS integrations, LinkedIn sync, or per-employer resume generation.

### 2.3 Key User Journeys

Personas and their locations or industries are only examples. The product does not restrict audiences by geography or industry.

- **UJ-1. Lena screens the candidate between two calls, on her phone.**
  - **Persona + context:** Lena is an in-house tech recruiter triaging about twenty profiles before lunch on a mobile phone. Her goal is a quick, confident read on level and fit.
  - **Entry state:** Unauthenticated Visitor. Lena arrives from a shared link, landing either on the Homepage or directly on a Case Study.
  - **Path:**
    1. The identity-first header shows the Owner's name and professional title.
    2. The Homepage shows primary expertise and an Experience summary.
    3. Contact links (email, GitHub, LinkedIn) are reachable from any page.
  - **Climax:** Within about 30 seconds, and before any visual effect matters, Lena can state the Owner's level, primary stack, role fit and how to make contact. The 30 seconds is a UX objective, not a technical performance requirement.
  - **Resolution:** Lena saves the LinkedIn link to her notes.
  - **Edge case:** On a slow connection with reduced motion enabled, the essential content renders complete and readable. Effects only enhance it.
  - **Milestone:** Professional Launch.
  - **Realized by:** FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-39 and NFR-PE-1.

- **UJ-2. Tomas checks whether the judgement is real before the interview panel.**
  - **Persona + context:** Tomas is an Engineering Manager with 15 minutes on a laptop before an interview panel. The recruiter forwarded the link. His red flags are badges without judgement and decisions the candidate cannot explain.
  - **Entry state:** Unauthenticated Visitor arriving on a deep link to the Case Study of the Portfolio CMS itself.
  - **Path:**
    1. The Case Study opens with its summary, role, problem and key outcomes.
    2. Tomas reads the key decisions and opens a Public ADR. The ADR shows its parent and a route back.
    3. He follows the Evidence Links: the public repository, CI results, accessibility and performance results, and an honest account of how BMAD and Claude Code contributed.
  - **Climax:** Tomas writes three interview questions based on real decisions rather than claims.
  - **Resolution:** He forwards the Case Study URL to the panel.
  - **Edge case:** Tomas opens a Commercial Case Study. It is clearly marked as an NDA-safe narrative, with no confidential code, screenshots or unapproved metrics. It explains the nature of the evidence plainly, without defensive or apologetic tone.
  - **Milestone:** Professional Launch. The Technical MVP covers Projects only.
  - **Realized by:** FR-4, FR-8, FR-9, FR-10, FR-11.

- **UJ-3. Oleh reads the portfolio in Ukrainian and hits an English-only deep page.**
  - **Persona + context:** Oleh is the CTO of a Ukrainian product company and a potential client. He prefers to read in Ukrainian.
  - **Entry state:** Unauthenticated Visitor opening a shared Homepage link. The link has no locale, so the page opens in English, the default Locale.
  - **Path:**
    1. He switches to Ukrainian using the Language Switch. He stays on the same page and his choice is remembered.
    2. He reads the Profile and Project summaries in Ukrainian.
    3. He opens a Case Study. Its introductory block is in Ukrainian. Its detailed body is Tier-2 and exists only in English.
  - **Climax:** The Ukrainian interface stays in place. The English body carries a clear "Available in English" Language Availability Indicator, and the page never silently switches to English.
  - **Resolution:** He shares the Ukrainian Homepage URL with a colleague. The link preview appears in Ukrainian, because that page's content is in Ukrainian.
  - **Edge cases:**
    - The colleague's stored preference is English, but they open an explicit Ukrainian URL. They get Ukrainian, because explicit locale URLs take precedence over stored preferences.
    - After Launch, a new Project is published before its Ukrainian Tier-1 translation is ready. Oleh sees the English Fallback with a visible note that the Ukrainian translation is not yet available. He never sees empty fields or a broken page.
  - **Milestone:** Professional Launch. The Technical MVP provides locale routing, the Language Switch and fallback behavior on staging, with Ukrainian content allowed to be incomplete.
  - **Realized by:** FR-12, FR-13, FR-14, FR-15, FR-16.

- **UJ-4. The Owner returns after three months and publishes a new Project safely.**
  - **Persona + context:** The Owner uses the CMS in bursts, for example before a job-search push. After a long gap they need the CMS to be safe and self-explanatory without consulting technical documentation.
  - **Entry state:** Unauthenticated. The Owner opens the CMS sign-in.
  - **Path:**
    1. The Owner signs in with MFA.
    2. They open Projects and see each item's Content State. They create a new Project, which starts as a Draft.
    3. They fill in the required English fields and some Ukrainian ones, then Save. They leave and later return to the saved Draft.
    4. They Preview the Draft through the real public components. At Launch, Preview is also available in both Themes and both Locales.
    5. They Publish.
  - **Climax:** A clear success confirmation with a link to the live page. The new Project is publicly visible.
  - **Resolution:** Later the Owner edits the published Project. The live version stays unchanged until they publish the Pending Changes.
  - **Edge cases:**
    - **Publishing fails:** the Owner sees a clear error, the live site is unchanged and nothing the Owner entered is lost. If the Publish was recorded but the public site update failed or never started, the CMS says which and offers Rebuild site without re-entering content (FR-29).
    - **Session expires mid-edit:** the Owner re-authenticates and then saves the editor content, which was not silently discarded.
    - **Unpublishing a Project with published dependants:** the CMS blocks it and names the affected Case Studies and Public ADRs.
  - **Milestone:** Technical MVP for one Content Type (Project), covering MFA sign-in, Draft, Save, minimal real-component Preview and Publish with feedback. Professional Launch adds media, the remaining Content Types, full Preview and dependency management across types.
  - **Realized by:** FR-19 to FR-34.

- **UJ-5. The Owner publishes an NDA-safe Commercial Case Study.**
  - **Persona + context:** The Owner wants to show judgement from confidential fintech work. They have already confirmed the disclosure limits with their PM or employer, outside the product.
  - **Entry state:** Signed in to the CMS, with a Draft Commercial Case Study open.
  - **Path:**
    1. The Owner anonymizes the client and describes outcomes without internal metrics.
    2. They attach a simplified original diagram instead of screenshots and confirm the Evidence Labels.
    3. They choose Publish. Because the item is NDA-Sensitive Content, the CMS shows the NDA-safe Publishing Checklist.
  - **Climax:** The Owner confirms every checklist item and Publish completes. The confirmation time is recorded against the published revision.
  - **Resolution:** Months later the Owner edits the Case Study. Publishing the Pending Changes requires the checklist again.
  - **Edge case:** While working through the checklist, the Owner notices that an attached image shows an internal dashboard. They cancel. Nothing is published, and they replace the image before trying again.
  - **Milestone:** Professional Launch. Not part of the Technical MVP.
  - **Realized by:** FR-35, FR-36, FR-37.

## 3. Glossary

- **Owner** — The single person who owns, authors and administers the product. The only authenticated user.
- **Visitor** — Anyone viewing the Public Site without authentication.
- **Public Site** — The publicly accessible portfolio experience.
- **CMS** — The authenticated content-management area used only by the Owner. It is the source of truth for structured portfolio content.
- **Singleton** — A Content Type with exactly one item, which can be neither Deleted nor Unpublished. Its edits still stay unpublished until an explicit Publish. The Profile is the Singleton; it also holds the Homepage fields. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Profile** — The Singleton holding reusable, structured professional information about the Owner: identity, professional title, primary expertise, contact links, the Homepage fields, Experience Entries, Skills and optional Education entries. It is edited and published as one item. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Homepage** — The landing page. Its editorial fields (hero content, introduction and featured content) live in the Profile Singleton. It is not a page builder. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Experience Entry** — One role held by the Owner, with an Employer Disclosure setting. Part of the Profile, published with it. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Employer Disclosure** — Per Experience Entry, either *Named* (the employer's name is shown) or *Anonymized* (a neutral descriptor is shown instead).
- **Project** — A body of work presented on the Public Site. It is the first Content Type in the Technical MVP.
- **Case Study** — A narrative about a Project's problem, role, decisions, outcomes and evidence, authored as optional sections of that Project and shown on its page. It has exactly one Case Study Class. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Case Study Class** — *Commercial* (an NDA-safe narrative about confidential work) or *Personal* (fully public work with public evidence).
- **Evidence Label** — A visible text marker showing the nature of the evidence: *Commercial*, *Personal* or *Illustrative*. Every Project and Case Study carries one. A Project's label is *Commercial* or *Personal* (FR-9). A Case Study's label matches its Case Study Class. *Illustrative* marks a diagram, code snippet or scenario inside content that is a simplified or reconstructed example rather than a real artefact.
- **Evidence Link** — A link from public content to supporting public material, such as a repository, CI results or reports. It may point only to the Portfolio CMS project or to explicitly public personal projects.
- **Theme** — One of the two complete presentations of the single design system: *Light* or *Dark*.
- **Published Revision** — The immutable content of an item recorded by one specific Publish (FR-29). It becomes Live once the Public Site serves it. FR-37 binds NDA checklist confirmations to it. This is not a version history (§7).
- **Live** — A Published Revision is Live once the Public Site actually serves it. Between Publish and that moment, the CMS shows the public site update as pending (FR-29).
- **Public ADR** — A curated, publicly presented Architecture Decision Record, authored as a section of exactly one Project and published with it, with its own public URL. It is distinct from internal engineering ADRs kept in the repository. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Content Type** — A kind of structured content the CMS manages: Project and the Profile Singleton.
- **Locale** — A supported content language: English (`en`, the default) or Ukrainian (`uk`).
- **Tier-1 Content** — Content that must be complete in both Locales at Professional Launch:
  - navigation and common interface text
  - Homepage and professional identity
  - Experience, Skills and Education (where present)
  - Project descriptions and summaries
  - the introductory block of each Case Study (summary, role, problem, outcomes)
- **Tier-2 Content** — Content that may stay English-only: the detailed Case Study body, Public ADRs and deeper engineering evidence.
- **Available in a Locale** — An item is available in a Locale when all its required Tier-1 fields exist in that Locale. An item can be reached under every Locale URL (FR-13). Only the Locales in which it is available appear in sitemaps and alternate-language references (FR-16, FR-40).
- **Language Switch** — A public-interface control for changing Locale.
- **Language Availability Indicator** — A visible, accessible marker that content is shown in another Locale. Examples: "Available in English" for Tier-2 Content, or "Ukrainian translation not yet available" for an English Fallback.
- **English Fallback** — Showing English content, marked with a Language Availability Indicator, in place of a missing Ukrainian translation.
- **Translation Status Indicator** — A CMS view of missing Tier-1 translations, by content item and Locale.
- **Content State** — The lifecycle state of a content item:
  - *Draft*: never published.
  - *Published*: live, with no Pending Changes.
  - *Published with Pending Changes*: live, with saved but unpublished edits.
  - *Unpublished*: previously published, now not publicly available, and kept in the CMS.

  Publish and Unpublish change the Content State at once. The Public Site follows afterwards, so a Published Revision becomes Live, or an Unpublished item's removal check passes, only after the Public Site has updated (FR-29, FR-31).
- **Pending Changes** — Saved edits to a Published item that are not yet live. *Discard Pending Changes* deletes them and keeps the live version.
- **Deep Case Study** — The fully public, Personal Case Study of this system (LR-2).
- **Save** — Persists the editor's content as a Draft, as Pending Changes, or as the content of an Unpublished item. It never changes the Public Site and never publishes automatically.
- **Preview** — An Owner-only rendering of content that is not live, shown through the real public components.
- **Publish** — Records saved content as a new Published Revision, which the Public Site then serves (FR-29): a Draft, Pending Changes, or the content of an Unpublished item. It acts only on saved content.
- **Unpublish** — Removes a Published item from the Public Site while keeping it in the CMS. Not available for Singletons.
- **Delete** — Permanently removes a Draft or Unpublished item. Not available for Singletons.
- **Slug** — The human-readable part of an item's public URL. It is generated from the English title at first Publish and then stays unchanged (FR-4); a Slug change is deferred until after Launch.
- **Dependant** — Content that refers to another item, for example a featured reference from the Profile's Homepage fields to a Project. Case Studies and Public ADRs are parts of their Project, not separate Dependants. *[Simplification 2, Owner-approved 2026-12-09.]*
- **Media Asset** — An image the Owner uploads for use in content.
- **Confidential source material** — What an NDA or employer rules protect: code, internal documents, restricted screenshots, and names or metrics without permission. It is never published, and no mark or checklist makes it publishable. *[Added, Owner-approved 2026-12-23, PRD-H7.]*
- **NDA-Sensitive Content** — Content about work that an NDA or employer rules cover: a Project whose Evidence Label is *Commercial* (FR-9), any other Project the Owner marks, and the Profile while one of its Experience Entries is marked. The mark covers the whole item, its images included (FR-35). It is a classification that says a review is needed before each Publish, not that the content is secret and not that it may be published. *[Shortened, Owner-approved 2026-12-23, PRD-H7.]*
- **NDA-safe Publishing Checklist** — A fixed set of acknowledgements the Owner confirms manually before each Publish of NDA-Sensitive Content (FR-36). It records the Owner's own check. It is not an automated verification and does not replace any external authorization or legal obligation.
- **Technical MVP** / **Professional Launch** — The two delivery milestones defined in §6.

## 4. Features

Each FR shows its **milestone** (MVP = Technical MVP, Launch = Professional Launch) and its **MoSCoW** priority, both taken from the Product Brief.

### 4.1 Public Identity, Navigation and Contact

**Description:** Every public page leads with who the Owner is. Visitors can enter on any page and still recognize the Owner, navigate, and reach a contact link. Realizes UJ-1 and UJ-2.

#### FR-1: Identity-first Homepage
A Visitor can see the Owner's name and primary professional role on the Homepage without scrolling. *Launch · Must.* Realizes UJ-1.

**Consequences (testable):**
- At a 360 CSS px viewport width, the Owner's name and primary professional role are visible in the initial viewport without scrolling, in both Themes and both Locales.
- The name and role render as text content. They do not depend on animation, client-side effects or images.

**Out of Scope:** exact layout, hero copy and responsive behavior (UX).

#### FR-2: Persistent identity and navigation
On every public page, a Visitor can recognize the Owner's identity or reach it through persistent navigation. *Launch · Must. The MVP has a basic version.* Realizes UJ-1 and UJ-2.

**Consequences (testable):**
- Every public page includes a consistent header with the Owner's name or brand and the main navigation.
- From any entry page, the Owner's name, professional title and contact links are visible or reachable through the persistent header in no more than one interaction. They are rendered as text.
- Identity, navigation and contact links are available before non-essential assets and effects load (NFR-PE-1).
- Deep pages (Case Study, Public ADR) do not repeat the Homepage introduction.

#### FR-3: Contact reachable in one interaction
From any public page, a Visitor can reach the email, GitHub and LinkedIn contact links. *Launch · Must.* Realizes UJ-1.

**Consequences (testable):**
- From any public page, each contact link is either visible or revealed by no more than one click, tap or keyboard activation.
- All contact links resolve, which the link validation in NFR-CI-2 verifies.

**Out of Scope:** a contact form (Won't at launch).

#### FR-4: Shareable, self-contained deep links
A Visitor can open any Project, Case Study or Public ADR directly from a shared URL and get a complete, self-contained page. *MVP for Projects, Launch for the other types · Must.* Realizes UJ-1 and UJ-2.

**Consequences (testable):**
- Each published content item has a stable, unique public URL in each Locale where it is available.
- A page opened directly, with no prior navigation, renders complete content, the persistent header (FR-2) and a route to related content.
- A URL for content that is not live, or does not exist, returns a not-found response and page, never draft content.
- Slug changes with per-item redirects are deferred until after Launch; until then a Slug never changes. *[Simplification 2, Owner-approved 2026-12-09.]*
- A Project's Slug is generated from its English title at its first Publish and then stays unchanged; later title edits do not change it. *[Clarification, Owner-approved 2026-11-07, PRD-H3; frozen by Simplification 2.]*
- There is no general-purpose redirect-management feature.

### 4.2 Professional Profile

**Description:** The Profile is the structured, reusable record of the Owner's professional history. It is credible without requiring confidential identities. Realizes UJ-1.

#### FR-5: Experience with Employer Disclosure
The Owner can maintain Experience Entries, and a Visitor sees them in reverse-chronological order. *Launch · Must.* Realizes UJ-1.

**Consequences (testable):**
- An Experience Entry has a role title, period, summary and an Employer Disclosure setting. Experience Entries are part of the Profile Singleton and are published with it. *[Simplification 2, Owner-approved 2026-12-09.]*
- When Employer Disclosure is *Anonymized*, the Public Site shows the neutral descriptor and never the employer's name. This applies to page content, metadata and Open Graph previews.

#### FR-6: Skills and primary expertise
The Owner can maintain Skills and primary expertise, and a Visitor sees them on the Public Site. *Launch · Must.* Realizes UJ-1.

**Consequences (testable):**
- Skills and primary expertise are structured Profile fields, not free text embedded in a page. They are Tier-1 Content.
- Primary expertise appears on the Homepage. Skills are reachable from the Homepage in no more than one interaction.

#### FR-7: Optional Education
The Owner can add Education entries as part of the Profile. A Visitor sees them only when at least one entry exists. *Launch · part of the Must-level Profile content model. This is a clarification, not a new Must: launch is not blocked when there are no Education entries. Not part of the MVP.* Realizes UJ-1.

**Consequences (testable):**
- When there are no Education entries, the Public Site shows no Education section and no empty placeholder.

**Out of Scope:** a dedicated Education page or a standalone CMS module.

### 4.3 Case Studies and Evidence

**Description:** Case Studies show judgement through outcomes, decisions and evidence. Commercial Case Studies are NDA-safe narratives. Personal Case Studies, including the deep Case Study of this system, link to public evidence. Realizes UJ-2.

#### FR-8: Outcome-first Project and Case Study pages
A Visitor sees each Case Study lead with its summary, the Owner's role, the problem and key outcomes, followed by key decisions and Evidence Links. Each Project page likewise leads with its summary, the Owner's role and key outcomes, before technologies. *Launch · Must.* Realizes UJ-1 and UJ-2.

**Consequences (testable):**
- Summary, role, problem and key outcomes appear before the rest of the Case Study.
- On a Project page, summary, role and key outcomes appear before technology details. An image the Owner places inside one of these fields appears where the Owner put it. *[Amended, Owner-approved 2026-12-22, story 15.1 D7; it replaces "and Media Assets".]*
- A Case Study is shown with its Project and lists the Project's Public ADRs, if it has any. *[Simplification 2, Owner-approved 2026-12-09.]*

#### FR-9: Case Study Class and Evidence Label
Every Project and Case Study shows a visible Evidence Label. Illustrative examples inside content are labelled *Illustrative*. *Launch · Must.* Realizes UJ-2.

**Consequences (testable):**
- A Project with Case Study sections has exactly one Case Study Class, which matches its Evidence Label. *[Simplification 2, Owner-approved 2026-12-09.]*
- The CMS cannot publish a Project without an Evidence Label.
- A Project's Evidence Label is either *Commercial* or *Personal*. A Commercial Project is NDA-Sensitive Content (FR-35), and its NDA-Sensitive marking cannot be removed while its label is Commercial. *[Clarification, Owner-approved 2026-11-07, PRD-H2.]*
- The Evidence Label renders as visible text near the title. It is not conveyed by color or icon alone, and assistive technology can read it.
- A Commercial Case Study shows a short statement about the nature of its evidence. The Owner edits this statement and it uses a neutral tone; the wording belongs to UX and content.

#### FR-10: Public Evidence Links only
A Visitor can follow Evidence Links to public material only, whatever the content's Case Study Class. *Launch · Must.* Realizes UJ-2.

**Consequences (testable):**
- Every Evidence Link on published content resolves for an unauthenticated request, which the link validation in NFR-CI-2 verifies. A link to a private repository or internal resource therefore fails the check.
- For NDA-Sensitive Content, the Owner also confirms item 7 of the NDA-safe Publishing Checklist (FR-36).

#### FR-11: Public ADRs
The Owner can author Public ADRs in the CMS as sections of exactly one Project. A Visitor can open each one at its own URL. *Launch · Must: the Public ADR capability, and the 2–3 Public ADRs that are evidence for the Deep Case Study (LR-2). Should: additional Public ADRs beyond those, published progressively (§6.2).* Realizes UJ-2. *[Simplification 2, Owner-approved 2026-12-09.]*

**Consequences (testable):**
- A Public ADR has a title, date, context, decision, alternatives considered and consequences.
- Each Public ADR receives a number within its Project at the Publish that first publishes it. Numbers never change and are never reused within that Project; gaps are allowed. *(Supersedes the global numbering of PRD-H4.)*
- A Public ADR page shows its Project and a link back to it. The Project page lists its published Public ADRs.
- A Public ADR is published and unpublished with its Project, so it is never live without it.

**Out of Scope:** syncing or importing internal repository ADRs.

### 4.4 Localization (EN/UK)

**Description:** English is the default Locale and Ukrainian is fully supported. Tier-1 Content is complete in both Locales at Launch. Tier-2 Content may stay English-only, and is labelled as such inside the Ukrainian interface rather than replacing it. The Technical MVP proves locale routing, the Language Switch and fallback behavior on staging. Routing, persistence and rendering mechanisms are Architecture decisions. Realizes UJ-3.

#### FR-12: Locale-addressable pages with English default
A Visitor can reach every public page in each Locale through an explicit locale URL. *Foundation in MVP; complete at Launch · Must.* Realizes UJ-3.

**Consequences (testable):**
- A URL without an explicit Locale serves the Visitor's remembered manual choice (FR-13) if there is one, and English otherwise, subject to the limitation below.
- An explicit locale URL serves that Locale, even when the Visitor has a different stored preference.
- The product never redirects or prompts based on browser language. A request with `Accept-Language: uk` and no explicit Locale or stored preference gets English with no prompt.
- Documented limitation: with JavaScript disabled in the browser, a URL without an explicit Locale opens in English even when the stored manual choice is Ukrainian. Explicit locale URLs are unaffected. *[Clarification, Owner-approved 2026-11-07, PRD-H8.]*

#### FR-13: Language Switch with remembered choice
A Visitor can switch Locale from any public page. The choice is remembered for future visits. *MVP (available on staging even when Ukrainian content is incomplete) · Must.* Realizes UJ-3.

**Consequences (testable):**
- Switching Locale on a content page opens the same content item in the target Locale. If that item does not exist in the target Locale, the Visitor is shown its English Fallback or Tier-2 English content with a Language Availability Indicator, never a not-found page.
- After a manual switch, a later visit to a URL without a Locale opens in the chosen Locale.
- The Language Switch can be operated by keyboard, and its accessible name and current state are announced in both Locales.

#### FR-14: Tier-2 English-only content inside the Ukrainian interface
A Visitor viewing the Ukrainian Locale sees English-only Tier-2 Content inside the Ukrainian interface, marked with a Language Availability Indicator. *Launch · Must.* Realizes UJ-3.

**Consequences (testable):**
- Interface text, navigation and the Tier-1 introductory block stay in Ukrainian. Only the Tier-2 section appears in English.
- The Language Availability Indicator is text, not color or icon alone, and it is exposed to assistive technology.
- English content within a Ukrainian page declares its language programmatically (WCAG 3.1.2 Language of Parts).

#### FR-15: Predictable English Fallback for missing Tier-1 translations
When a published item lacks a Ukrainian Tier-1 translation, a Visitor in the Ukrainian Locale sees the English Fallback with a Language Availability Indicator. *MVP: fallback behavior proven on staging · Launch: applies to content updated after Launch · Must.* Realizes UJ-3.

**Consequences (testable):**
- No public page renders an empty field, an empty section or a placeholder key in place of a missing translation.
- Fallback content declares English as its language programmatically.
- At Professional Launch, no English Fallback appears for initial launch content (LR-1).

#### FR-16: Localized metadata and Open Graph previews
Each public page provides page metadata and an Open Graph preview in the language of the content it actually shows. *Launch · Must.* Realizes UJ-3.

**Consequences (testable):**
- The Ukrainian URL of a Tier-1-complete page produces a Ukrainian title, description and Open Graph preview.
- A page whose primary content is an English Fallback declares English for that content and does not present it as Ukrainian in metadata.
- Alternate-language references list only Locales in which the page actually has translated content.

**Out of Scope:** a custom illustration for each page's Open Graph preview.

#### FR-17: Translation Status Indicator
The Owner can see which content items lack required Tier-1 translations, per Locale. *Launch · Must (lightweight).*

**Consequences (testable):**
- The indicator counts only required Tier-1 fields. Missing Tier-2 Content never counts as incomplete.
- For each incomplete item, the Owner can see the Locale and the missing fields, and reach the item for editing in one interaction.

#### FR-18: Warning before publishing incomplete Tier-1 content
When the Owner publishes an item with missing Tier-1 translations, the CMS shows a warning naming the missing fields and requires explicit confirmation. *Launch · Must.*

**Consequences (testable):**
- Publishing an item with missing Ukrainian Tier-1 fields shows the warning. Cancelling leaves the item's Content State and live version unchanged.
- After confirmation, the item publishes, the Public Site applies FR-15, and the item appears in the Translation Status Indicator.
- Missing *English* required fields always block Publish (FR-26). Only missing *Ukrainian* Tier-1 fields can be published past this warning.

### 4.5 CMS Access and Security

**Description:** Only the Owner can reach the CMS or perform protected operations. This holds from the Technical MVP onward. Sign-in is protected by MFA. The authentication provider, second-factor method, session mechanism and recovery implementation are Architecture decisions. Architecture also assesses whether MFA is feasible within the MVP. Architecture has chosen to run authentication inside the product's own API rather than through a hosted identity provider. That choice is conditional on Architecture's authentication validation gate (AU-1); the details and reasons are in addendum A. *[Informational, Owner-approved 2026-11-07, PRD-H9.]* Security is never weakened to meet the provisional MVP target. If a conflict arises, it is raised as a scheduling trade-off under the capacity rule (§6). Realizes UJ-4.

#### FR-19: Owner-only access to the CMS and protected operations
Only the authenticated Owner can access the CMS or create, edit, Save, Preview, Publish, Unpublish or Delete content, or upload Media Assets. *MVP · Must.* Realizes UJ-4.

**Consequences (testable):**
- Every protected operation is authorized on the server. Direct requests without a valid Owner session are rejected. Hiding interface elements is not an access control.
- Unauthenticated requests for Drafts, Pending Changes, Previews or other CMS data return no content and do not reveal whether the item exists.
- No public page, public asset or public response includes content that is not live, or Owner-only data.

#### FR-20: MFA-protected sign-in
The Owner signs in with a second factor in addition to the primary credential. *MVP · Must, subject to the feasibility assessment in Architecture (§9).* Realizes UJ-4.

**Consequences (testable):**
- Sign-in is impossible with the primary credential alone.
- Failed sign-in messages do not reveal which factor or credential was wrong.

#### FR-21: Brute-force and credential-abuse protection
The system limits repeated failed sign-in and recovery attempts. *MVP · Must.*

**Consequences (testable):**
- After a defined number of consecutive failed attempts within a defined window, further attempts are throttled or temporarily blocked. Architecture sets the thresholds, and tests verify them.
- Successful and failed sign-in events, backup-code use and credential changes are recorded with a timestamp as structured log events. *[Simplification 2, Owner-approved 2026-12-09.]*
- The log never contains credentials, session tokens, recovery secrets or other sensitive authentication data.
- The Owner can access the log through the chosen authentication provider or infrastructure. A custom CMS log viewer is not required for the Technical MVP. Architecture decides the logging and retention mechanisms.

#### FR-22: Session expiry and explicit sign-out
Owner sessions expire after a fixed 12-hour lifetime, with no idle timeout, and the Owner can sign out explicitly. *MVP · Must.* *[Simplification 2, Owner-approved 2026-12-09.]*

**Consequences (testable):**
- After expiry or sign-out, every protected operation is rejected until the Owner re-authenticates.
- Sign-out invalidates the session on the server. Replaying a session token after sign-out fails.

#### FR-23: Safe account recovery
The Owner can regain access through a defined recovery path that does not weaken MFA. *MVP · Must.*

**Consequences (testable):**
- Recovery requires a factor or secret registered in advance. It cannot be completed with information that is publicly known or held by the email provider alone. [ASSUMPTION: the exact recovery factor is an Architecture decision. This consequence sets only the bar.]
- The Owner recovers with a single-use backup code registered in advance, used as an ordinary second factor at sign-in: the password plus one backup code grants an ordinary Owner session (an accepted change, 2026-12-09). Replacing a lost factor, rotating backup codes or resetting the password is done with an admin command-line tool in a trusted environment; there is no web credential management. *[Simplification 2, Owner-approved 2026-12-09.]*
- The recovery path is documented and tested before the Technical MVP is considered complete.

**Out of Scope (4.5):** multi-user accounts, roles, invitations, advanced account-management interfaces.

### 4.6 Content Authoring and Lifecycle

**Description:** The Owner manages structured, reusable content through Draft, Save, Preview and Publish, with Unpublish and Delete. The live site changes only through an explicit Publish. The CMS must stay understandable after long gaps. The Technical MVP proves the full Edit → Preview → Publish lifecycle for Projects on real infrastructure. Professional Launch extends it to every Content Type. Realizes UJ-4.

#### FR-24: Structured Content Types
The Owner manages content as structured Content Types with defined fields, required fields and Tier classification. *MVP: Project · Launch: the Profile Singleton (identity, Homepage fields, Experience Entries, Skills, optional Education, contacts) and Project (with optional Case Study and Public ADR sections) · Must.* *[Simplification 2, Owner-approved 2026-12-09.]* Realizes UJ-4.

**Consequences (testable):**
- Each field of each Content Type is defined as required or optional, and as Tier-1, Tier-2 or not localized.
- The CMS lists the items of each Content Type with their Content State visible.
- Content is stored as structured data, independent of page layout, so it can be reused later, for example for a PDF CV. Generating a PDF CV is not in scope (Could).
- The Homepage is driven by structured fields in the Profile Singleton: hero content, introduction and a simple set of references to featured content. It offers no arbitrary layout composition and no drag-and-drop editing. *Launch.* The MVP may use a simple static Homepage.
- Dedicated featured-project and content-ordering management, beyond the Homepage fields, stays Could (§6.2).
- The Profile is a Singleton. It can be neither Deleted nor Unpublished. Edits to it stay Draft or Pending Changes until an explicit Publish.
- Experience Entries are part of the Profile and are published with it; they have no Content State of their own. *[Simplification 2, Owner-approved 2026-12-09.]*
- A Project has an optional, Owner-authored period (a month and year range). It is shown publicly only when the Owner supplies it, never derived from system dates. The public list of Projects (the Work index) is ordered newest first by this period; Projects without a period are ordered by their first-publish date, which is not shown. *[Addition, Owner-approved 2026-11-07, PRD-H1.]*

#### FR-25: Create, edit and Save with unsaved-changes protection
The Owner can create items and edit Drafts, Pending Changes or Unpublished items, saving them explicitly. *MVP · Must.* Realizes UJ-4.

**Consequences (testable):**
- After a successful Save, the content persists across sign-out, new sessions and other devices.
- The editor clearly shows whether there are unsaved changes, and the indicator is not conveyed by color alone.
- Navigating away from or closing the editor with unsaved changes shows a warning that allows cancelling.
- If a Save fails, the editor keeps the content, shows an error explaining what failed, and allows retrying.
- If the item was saved elsewhere after the editor loaded it, for example from another tab or device, Save detects the conflict. The CMS does not overwrite the newer version silently. It keeps the content the Owner has entered and requires an explicit resolution. Silent last-write-wins is not acceptable. Architecture decides the mechanism.
- Autosave is not required for the Technical MVP. Saving never publishes automatically.

#### FR-26: Validation with accessible error feedback
The CMS validates required fields and formats on Save and Publish, and shows errors that the Owner can find and fix. *MVP · Must.*

**Consequences (testable):**
- Each error identifies its field in text, is programmatically associated with that field, and is announced to assistive technology (WCAG 3.3.1 and 3.3.3).
- Validation failures never discard entered content.
- Save may accept an incomplete Draft.
- Publish is blocked while any required English field for the item's Content Type is empty, because English is the fallback Locale. Optional English fields may stay empty. This applies from the MVP onward.
- Missing Ukrainian Tier-1 fields do not block Publish. At Launch they trigger the warning in FR-18.

#### FR-27: Session expiry during editing
When the session expires during editing, the Owner can re-authenticate and then save the editor content. *MVP · Must.* Realizes UJ-4.

**Consequences (testable):**
- An operation attempted after expiry fails with a clear message to re-authenticate. It does not fail silently.
- After re-authentication, the content that was in the editor is still there and can be saved, where the browser context still exists. The Owner signs in again (for example in a new tab) and then Saves from the open editor. *[Simplification 2, Owner-approved 2026-12-09.]*

**Out of Scope:** recovery after a browser crash, a closed tab or a device failure.

#### FR-28: Real-component Preview
The Owner can Preview saved content that is not live (a Draft, Pending Changes, or an Unpublished item) rendered through the same components the Public Site uses. *MVP: minimal, Project only · Launch: all public Content Types, both Themes and both Locales · Must.* Realizes UJ-4.

**Consequences (testable):**
- For the same content, Preview matches the published page's structure and rendering.
- Preview is visibly marked as a Preview, is available only to the authenticated Owner (FR-19), and is excluded from search indexing and shared caches.
- Previewing never changes the Public Site.

#### FR-29: Publish with clear feedback
The Owner can Publish saved content (a Draft, Pending Changes, or an Unpublished item) and receives an unambiguous success or failure result. *MVP · Must.* Realizes UJ-4.

**Consequences (testable):** *[Amended, Owner-approved 2026-11-07.]*
- Publish records the saved content as a new immutable Published Revision and clears the Pending Changes in one step: either both happen or neither does.
- The Public Site updates afterwards. Until it serves the new Published Revision, the CMS shows the public site update as pending. The CMS shows *Live* only once the Public Site serves that revision, and then links to the live page.
- The Public Site normally shows the new version within the expectation of NFR-PUB-1.
- If the Publish itself is rejected, nothing is recorded: the previously live version, or the absence of one, and the Draft or Pending Changes stay unchanged, and the CMS states why.
- If the public site update fails or is delayed, the Public Site keeps serving the previous version (or nothing, for a first Publish) and the Published Revision is kept. The CMS tells apart an update that never started (for example, the request to start it failed), one in progress and one that failed, and offers *Rebuild site*; there is no automatic retry. Rebuild never requires re-entering content. *Live* is confirmed against the version the Public Site actually serves, never from a successful build alone. *[Simplification 2, Owner-approved 2026-12-09.]*
- Visitors never see a partially published item.
- Publish acts only on successfully saved content. While the editor has unsaved changes, Publish is blocked until the Owner Saves or cancels.
- No separate email or push notification for Publish failures is required beyond the CI provider's own failure notification.

#### FR-30: Edit Published content through Pending Changes
Editing a Published item creates Pending Changes without changing the live version. *MVP · Must.* Realizes UJ-4.

**Consequences (testable):**
- After Saving edits to a Published item, the Public Site still shows the previous live version, and the item's Content State is *Published with Pending Changes*.
- The Owner can Preview the Pending Changes, Publish them, or discard them. Discarding requires confirmation and returns the item to *Published*.

**Out of Scope:** version history beyond the current live version and one set of Pending Changes (complex version history is Won't).

#### FR-31: Unpublish with dependency protection
The Owner can Unpublish a Published item. The CMS blocks Unpublishing a parent that has Published Dependants. *Launch · Must (moved from the MVP, before real production publication).* Realizes UJ-4. *[Simplification 2, Owner-approved 2026-12-09.]*

**Consequences (testable):**
- After Unpublish, the item is kept in the CMS as *Unpublished*. Its removal from the Public Site takes effect after the public site update is deployed; cached copies can outlast it. *[Amended, Owner-approved 2026-11-07.]*
- The CMS separates *removal requested*, while the item may still be publicly reachable, from *removal check passed*: every public URL of the item, in every Locale and including earlier Slugs, returned a not-found response to the CMS's check, asked from one place at that time. Copies in the host's caches can stay public elsewhere for up to about two weeks; the CMS says so and never claims removal everywhere. *[Amended, Owner-approved 2026-12-28, story 19.3.]*
- Content that must stop being public at once is closed with the documented emergency takedown, which also keeps anonymous visitors from cached copies while they expire. *[Added, Owner-approved 2026-12-28, story 19.3.]*
- A failed removal is shown in the CMS as needing action now, with its reason, and points the Owner to the documented emergency takedown procedure. Removal is checked only while the CMS is open: there is no automatic e-mail or other alert for a check that did not pass, and nothing is checked while the CMS is closed. A failed deployment still sends GitHub's notification. *[Amended, Owner-approved 2026-12-24, story 12.1.]*
- A Project's Case Study and Public ADR sections are removed with it; their public URLs are part of its removal. *[Simplification 2, Owner-approved 2026-12-09.]*
- Unpublish is also blocked while other live content references the item, for example a Homepage featured reference. The CMS names each referencing item. This prevents dangling references (LR-3).
- The CMS never Unpublishes or Deletes Dependants automatically.
- Unpublish is not available for the Profile Singleton.

#### FR-32: Permanent Delete with safeguards
The Owner can permanently Delete Draft or Unpublished items after explicit confirmation. *Launch · Must.* *[Simplification 2, Owner-approved 2026-12-09.]*

**Consequences (testable):**
- Delete is unavailable for Published items, including Published with Pending Changes, and for the Profile Singleton. An Unpublished item can be deleted only once its removal check has passed (FR-31). *[Amended, Owner-approved 2026-12-24, story 12.1.]*
- Delete requires an explicit confirmation step that names the item.
- Delete is blocked when other content still links to the item. The CMS names the linking items.

#### FR-33: Media Assets
The Owner can upload Media Assets, attach them to content and provide alternative text. *Launch · Must (deferred from the MVP).*

**Consequences (testable):**
- Content containing a meaningful image cannot be published without alternative text for that image. A purely decorative image must be explicitly marked decorative, and it is then exposed to assistive technology as decorative.
- Alternative text follows the language and Tier of the content it supports. In Tier-1 Content it is Tier-1, so it is required in both Locales at Launch and FR-15 and FR-18 apply. In Tier-2 Content it is Tier-2. Images marked decorative need no translation.
- The CMS rejects unsupported file types and files above a defined size limit, with a clear message. Architecture sets the limits.
- Delivered images are optimized for the viewer's viewport, within the performance budget (§5).
- A Media Asset still referenced by content cannot be deleted. Drafts, live versions and the last public version of an unpublished Project count, in either language. *[Clarified, Owner-approved 2026-12-29, story 20.3.]*
- The Owner can delete an unused Media Asset, one at a time, after a confirmation. There is no bulk or scheduled deletion. *[Addition, Owner-approved 2026-12-29, story 20.3.]*

#### FR-34: Understandable after long gaps
The CMS is usable after long gaps without consulting technical documentation. *Launch · Must (Success Criterion).*

**Consequences (testable):**
- Every Content State, destructive action and warning is explained in plain language in the CMS itself. A review against the Content State Transitions table below confirms that each state and action has an explanation on screen.
- Destructive or public-facing actions (Publish, Unpublish, Delete, Discard Pending Changes) each require a distinct, labelled confirmation.
- The Owner self-assesses this FR after real use (SM-5).

#### Content State Transitions

This table consolidates FR-24, FR-25 and FR-29 to FR-32. A Publish of NDA-Sensitive Content also requires FR-36. Publish and Unpublish change the Content State at once; the Public Site follows afterwards (FR-29, FR-31). The Publish and Unpublish rows were amended on 2026-11-07 (Owner-approved). Singletons (Homepage, Profile) follow the same rows, except that Unpublish and Delete are unavailable for them.

| From state | Action | Result |
|---|---|---|
| — | Create + Save | *Draft* |
| *Draft* | Save | *Draft* (updated) |
| *Draft* | Publish (required English fields complete, FR-26) | *Published*. A new Published Revision is recorded; it becomes Live once the Public Site serves it (FR-29). |
| *Draft* | Delete (confirmed, no inbound links) | removed |
| *Published* | Save edits | *Published with Pending Changes*; live version unchanged |
| *Published* | Unpublish (no Published Dependants) | *Unpublished*. Removal from the Public Site is requested, then checked (FR-31). |
| *Published* / *Published with Pending Changes* | Delete | blocked |
| *Published with Pending Changes* | Publish | *Published*. The Pending Changes become a new Published Revision and are cleared in the same step; it becomes Live once the Public Site serves it (FR-29). |
| *Published with Pending Changes* | Discard Pending Changes (confirmed) | *Published* |
| *Published with Pending Changes* | Unpublish (no Published Dependants) | *Unpublished*. The latest saved Pending Changes become the item's current content. Removal from the Public Site is requested, then checked (FR-31). |
| *Unpublished* | Save edits | *Unpublished* (updated directly). Nothing is live, so there are no Pending Changes. |
| *Unpublished* | Publish | *Published*. A new Published Revision is recorded; it becomes Live once the Public Site serves it (FR-29). The item reuses its established public URLs, unless its Slug was explicitly changed (FR-4). |
| *Unpublished* | Delete (confirmed, no inbound links) | removed |
| any | Publish with unsaved editor changes | blocked until Save or cancel (FR-29) |
| any | Save of stale content (newer version saved elsewhere) | conflict. The entered content is kept and an explicit resolution is required (FR-25). |
| Singleton | Unpublish / Delete | unavailable |

### 4.7 NDA-safe Publishing

**Description:** Commercial work is shown as outcome-first, NDA-safe narratives. Before each Publish of NDA-Sensitive Content, the Owner confirms a simple, mandatory, manual checklist in the CMS. The product does not analyse content automatically and has no approval workflow. The automated disclosure-status gate is Could (§6). Realizes UJ-5.

#### FR-35: Mark NDA-Sensitive Content
The Owner can mark Projects and Experience Entries as NDA-Sensitive Content. A Commercial Project is always NDA-Sensitive. The mark means that the content needs a review before each Publish. It is not a permission to publish. *Launch · Must.* Realizes UJ-5. *[Amended, Owner-approved 2026-12-23, PRD-H7.]*

**Consequences (testable):**
- A Project whose Evidence Label is *Commercial* is NDA-Sensitive, and the Owner cannot change that independently.
- The mark covers the whole item. For a Project this includes its Case Study, its Public ADRs and its images. One marked Experience Entry makes the whole Profile NDA-Sensitive.
- A Publish requires the checklist (FR-36) if the version being published is NDA-Sensitive, or if the item's last published version was. Changing the label to *Personal* or clearing the mark therefore does not skip the review: the Publish that makes this change still requires it. Later Publishes do not.
- Content requires no NDA checklist only when neither the revision being published nor its last published revision is NDA-Sensitive. Ordinary validation (FR-26, FR-18, FR-33) still applies.
- Anything that cannot be evaluated is treated as NDA-Sensitive, and completing the checklist does not make it publishable.
- Confidential source material is never published, whether or not the content is marked. If the Owner finds some during the review, they cancel and remove it.

#### FR-36: Mandatory NDA-safe Publishing Checklist
Before each Publish of new or updated NDA-Sensitive Content, the Owner must confirm every item of the NDA-safe Publishing Checklist. *Launch · Must.* Realizes UJ-5.

**Checklist items** (the Owner confirms each one):
1. No proprietary code, private repository links, internal documents, credentials or confidential business information.
2. Client and employer names appear only where disclosure is permitted. Otherwise they are anonymized.
3. Images and diagrams disclose no restricted screenshots or internal architecture artefacts.
4. Precise metrics appear only when they are public or explicitly approved.
5. Every example is classified with the correct Evidence Label: Commercial, Personal or Illustrative.
6. No fabricated outcomes, and no reconstructed details presented as verified.
7. Evidence Links point only to permitted public resources.
8. All required approvals for public disclosure have been obtained from the authorized parties. *[Reworded, Owner-approved 2026-12-23.]*

**Consequences (testable):**
- Publishing NDA-Sensitive Content is blocked until every item is confirmed. Confirming only some items does not enable Publish.
- Cancelling the checklist leaves the item's Content State and live version unchanged.
- The checklist appears on every Publish of new or updated NDA-Sensitive Content, including Pending Changes, and on a Publish whose item's last published version was NDA-Sensitive (FR-35). It never appears on Save.
- The checklist states in plain language that it does not replace external authorization or legal disclosure obligations.

#### FR-37: Checklist confirmation record
Each confirmation of the NDA-safe Publishing Checklist is recorded with a timestamp as the authorization of the exact Published Revision it was given for. *Launch · Must.* Realizes UJ-5.

**Consequences (testable):** *[Amended, Owner-approved 2026-11-07.]* This supersedes the earlier pending clarification PRD-H5.
- A confirmation is bound to the exact immutable Published Revision and to the checklist version the Owner confirmed. It is recorded at Publish.
- Whether that revision is publicly visible is derived from the version the Public Site serves, kept separate from the confirmation. *[Simplification 2, Owner-approved 2026-12-09.]*
- For any Published NDA-Sensitive item, the Owner can see in the CMS when the checklist was confirmed for the current Published Revision, and whether that revision is publicly visible.
- Retrying the public site update for the same revision (FR-29) needs no new confirmation. Any new Published Revision needs a new one; a confirmation is never carried over to a later Published Revision.
- A revision that never became publicly visible is never reported as published evidence.

**Out of Scope (4.7):** automated disclosure-status gate and automated content analysis (Could), approval workflows, multi-user review. The checklist does not ship in the Technical MVP.

### 4.8 Themes and Motion

**Description:** There is one cyberpunk-inspired design system with two equally polished Themes: Light and Dark. Its identity is complete with motion off, and effects only enhance it. The Technical MVP needs only theme-ready design tokens. Visual concepts, the motion budget and the identity carriers belong to UX.

#### FR-38: Theme selection
A Visitor gets the Theme that matches their system preference on the first visit, and can switch it manually. The manual choice is remembered. *Launch · Must. The MVP has theme-ready tokens only and no toggle.*

**Consequences (testable):**
- On a first visit with no stored choice, the Theme matches the system Light/Dark preference.
- A manual choice takes precedence over the system preference on later visits.
- Initial rendering never shows the wrong Theme first, including on a hard reload.
- The Theme toggle can be operated by keyboard and exposes its accessible name and current state in both Locales.
- Both Themes meet every accessibility requirement in §5 independently. Neither Theme is a reduced variant of the other.

#### FR-39: Motion safety and reduced motion
A Visitor can understand and use all content with motion disabled. Motion respects the operating system's reduced-motion preference. *Launch · Must. The MVP has no decorative motion.*

**Consequences (testable):**
- With reduced motion enabled, non-essential animation and transitions are removed or reduced to non-moving alternatives, and no content or function is lost.
- No content flashes more than three times in any one-second period (WCAG 2.3.1).
- Moving content that starts automatically and lasts more than five seconds can be paused, stopped or hidden (WCAG 2.2.2).
- Essential information is never available only through animation, or only after an animation completes.

**Out of Scope:** an on-site motion toggle.

### 4.9 Search, Sharing and Environment Visibility

#### FR-40: Search-engine discoverability
At Launch, the Public Site on the primary domain is indexable and discoverable. *Launch · Must.*

**Consequences (testable):**
- Every published public page is indexable and has a canonical URL.
- A sitemap lists every published public page in every Locale in which it is available.
- Unpublished, Draft, Preview and CMS URLs are never in the sitemap and are never indexable.
- Localized metadata and alternate-language references follow FR-16.

#### FR-41: Person structured data
The Homepage, or profile context, provides minimal, accurate machine-readable structured data about the Owner. *Launch · Must (part of SEO).*

**Consequences (testable):**
- The structured data validates without errors in a standard structured-data validator.
- It contains only information that is also visible on the Public Site, and never contains Anonymized employer names.

**Out of Scope:** a CMS feature for managing structured data. The schema implementation is technical.

#### FR-42: Non-indexable staging with restricted data and deployments
The Technical MVP staging environment and any later non-production environment cannot be indexed, and their content data, CMS and per-deployment hostnames are restricted to authorized access. The stable staging site's pages and assets may be public, so the Owner can open them on any device, share links and test link previews; they then hold only synthetic content and content the Owner approved as public, never confidential source material or real NDA-Sensitive Content; invented Commercial examples are allowed. *MVP · Must. Revised by the Owner on 2026-12-19: the stable staging site was previously restricted too. Staging was removed on 2026-12-29 (Story 19.4); the requirement stands for any later non-production environment.*

**Consequences (testable):**
- An unauthenticated request to a staging per-deployment, preview or alias URL, to the deployed `version.json`, or for content data or the CMS is denied.
- Staging responses instruct search engines not to index, and staging URLs are never in a public sitemap.
- The primary domain is not used for staging.

### 4.10 Accessibility Statement

#### FR-43: Public accessibility statement
A Visitor can read an accessibility statement in both Locales. It gives the conformance target (WCAG 2.2 AA), the verification performed and any known issues. *Launch · Should. This does not reduce the WCAG 2.2 AA Must in §5.*

**Consequences (testable):**
- The statement is reachable from every public page, for example from the footer.
- It is dated, and it is updated when known issues change.

### 4.11 Downloadable CV

#### FR-44: Downloadable CV
A Visitor can download the Owner's CV as a PDF that the Owner uploaded. *Launch · Must (Owner, 2026-12-30): the capability. The real CV is uploaded during content preparation; the product itself works without one.* *[Addition, Owner-approved 2026-12-29, story 20.3.]*

**Consequences (testable):**
- The Profile holds at most one PDF, up to 5 MB, for both Locales. It is published with the Profile and becomes public only by a Publish.
- The Homepage and the Profile page offer it, in both Locales, with its type and size; other Locales say that it is in English. Without a published CV nothing public mentions one.
- The Visitor receives exactly the uploaded bytes. The file never enters search results.
- The CMS states, beside the field and at Publish, that anyone can download and copy the file and what to check in it, and that old copies can stay in caches after a replacement or removal.
- A CV that is not published cannot be reached by anyone but the Owner.

**Out of Scope (4.11):** generating a CV from CMS data, several CVs, CV versions, reading the PDF's content.

## 5. Cross-Cutting NFRs

These NFRs apply system-wide. A target marked **[VALIDATE]** depends on implementation. It is a requirement to be confirmed in Architecture and Implementation Planning, and it is not assumed to be achievable. If it proves disproportionately costly, the trade-off is raised explicitly and never silently weakened. Mechanisms are Architecture decisions.

### 5.1 Performance
- **NFR-PERF-1 [VALIDATE]:** Representative public pages (at least the Homepage, a Project, a Case Study and a Public ADR) meet LCP ≤ 2.5 s, CLS ≤ 0.1 and TBT ≤ 200 ms under a defined, repeatable mobile lab profile, in both Themes and both Locales.
  - Results are taken from multiple runs in a consistent environment. A single noisy run is not treated as a regression.
  - Applies from *Launch · Must*. In the Technical MVP, measurements are collected and reported but do not block deployment.
- **NFR-PERF-2:** If enough reliable real-user data becomes available, INP ≤ 200 ms (75th percentile) is the field responsiveness target. TBT is a lab indicator and does not substitute for INP. No data source is planned: NFR-PRIV-1 rules out unnecessary analytics, and a public field dataset may never cover a low-traffic site. This target is conditional and is not a launch gate.
- **NFR-PERF-3:** Public pages never load code used only by the CMS, the editor or admin. *Testable:* analysis of public-page bundles shows no CMS-only modules. *MVP · Must.*
- **NFR-PERF-4 [VALIDATE]:** A JavaScript budget (compressed, initial load) for public pages is set in Architecture once the rendering strategy is known. Visual effects, including 3D or WebGL (Could), ship only within that budget and NFR-PERF-1.
- **NFR-PE-1 (progressive enhancement):** Essential content, navigation and contact links on public pages are usable before, and without, non-essential client-side enhancements and effects. Enhancements layer on top and never gate essential content. *Testable:* with enhancements and effects blocked, key pages still present their essential content, navigation and contact links. *Launch · Must. The MVP follows the principle.*
- **NFR-PE-2 (responsive):** Public pages are fully usable at mobile and desktop widths. *Testable:* key journeys pass at 320 and 360 CSS px, and at a representative desktop width that the test plan defines. *Launch · Must.*

### 5.2 Publishing
- **NFR-PUB-1:** After a successful Publish, the change normally appears on the Public Site within about **5 minutes**, and the CMS shows the update status (FR-29). This is an expectation, not a gate; it replaced the provisional 1-minute target after V2 measured a median of 136 s (PRD-H6). *MVP · Should.* *[Simplification 2, Owner-approved 2026-12-09.]*

### 5.3 Reliability, Backup and Monitoring
- **NFR-REL-1:** Previously published public pages stay available while the CMS, API or database is unavailable, provided the public hosting infrastructure is working. *Testable:* with the CMS, API and database stopped on staging, the published pages still load completely. *MVP · Must.*
- **NFR-REL-2:** There is no uptime SLA beyond what the hosting provider offers.
- **NFR-REL-3 [VALIDATE]:** Content is backed up at least daily, so no more than 24 hours of data is lost. A recoverable failure is restored within 24 hours. Media Assets are included once media management exists (Launch). Managed infrastructure capabilities are preferred over custom backup systems. *MVP · Must.*
  - *Note (Owner-approved 2026-11-07):* the targets are met by the hosting provider's managed database backups plus an independent, scheduled, encrypted backup copy kept in separate storage with its own alerting. The targets are unchanged.
- **NFR-REL-4:** At least one restore test is performed and documented before Professional Launch.
- **NFR-OPS-1:** By Launch, an external availability check of the Public Site sends an email alert when the site fails. No observability platform or dashboard is required. *Launch · Must.*

### 5.4 Compatibility
- **NFR-COMPAT-1:** The current and previous major versions of Chrome, Edge, Firefox and Safari are supported, including their relevant mobile browsers (iOS Safari, Android Chrome). *MVP · Must.*
- **NFR-COMPAT-2:** Content reflows without loss of information or function at 320 CSS px (WCAG 1.4.10, including its exceptions). The 360 CSS px Homepage identity criterion (FR-1) applies in addition.

### 5.5 Accessibility
- **NFR-A11Y-1:** The Public Site conforms to WCAG 2.2 AA in both Themes and both Locales. The CMS conforms to WCAG 2.2 AA in whatever Themes and interface languages it offers. Those are a UX decision (OQ-9); this PRD does not require the CMS to offer two Themes or two Locales. This includes keyboard operation, visible focus that is not obscured, focus management, accessible forms, error identification and feedback, target sizes, and correct screen-reader semantics. *Baseline in MVP (semantic HTML, keyboard operation, visible focus, accessible forms, error feedback) · Full at Launch · Must.*
- **NFR-A11Y-2:** Automated accessibility checks run locally for every change that can affect a served page, during Build and Review, and on the whole product before Launch (Owner Decision 2026-12-22; until then every CI build ran them). Serious and critical violations block the merge and Launch. Automated checks do not by themselves establish WCAG conformance.
- **NFR-A11Y-3:** Before Professional Launch, UJ-1 to UJ-5 are verified manually using only the keyboard and using VoiceOver, across the relevant Themes and Locales. The same check with NVDA on Windows follows after Launch and does not block it (Owner, 2026-12-31); until it is done, the accessibility statement says that NVDA is untested. Findings are resolved or recorded as known issues. Known issues are published in the accessibility statement (FR-43) when it exists, and otherwise kept in the project record.

### 5.6 Security
- **NFR-SEC-1:** All environments are served over HTTPS only, with HSTS and appropriate security headers. *MVP · Must.*
- **NFR-SEC-2:** Every input and rendering path is protected against cross-site scripting, including rich text, metadata, structured data and Media Asset attributes. Sanitization is one of these protections, not the only one. *MVP · Must.*
- **NFR-SEC-3:** Secrets are never stored in the repository or delivered to the client. *MVP · Must.*
- **NFR-SEC-4:** Dependency and security scanning runs in CI. Critical, applicable issues block deployment. Low-confidence or non-exploitable findings are reviewed rather than blocking automatically. *MVP · Must.*
- **NFR-SEC-5:** Before Professional Launch, the system is verified against **OWASP ASVS 5.0 Level 1** and the result is documented. *Launch · Must.*
- Authentication, authorization, session and logging requirements are in FR-19 to FR-23.

### 5.7 CI/CD Quality Gates
- **NFR-CI-1:** From the Technical MVP onward, every deployment passes build and type checks, linting, automated tests of critical functionality and applicable critical security checks (NFR-SEC-4). A failed gate blocks deployment. Accessibility checks are not a deployment gate (NFR-A11Y-2, Owner Decision 2026-12-22).
- **NFR-CI-2:** By Professional Launch, the gates also include validation of internal links and the JavaScript budget (NFR-PERF-4). Contact and Evidence Links, and NFR-PERF-1 as medians of several runs, are checked locally before Launch and before a release that can change them (Owner, 2026-12-28). Gates are not based on isolated single-run performance measurements.

### 5.8 Privacy
- **NFR-PRIV-1:** At Launch, the Public Site loads no third-party behavioral trackers and no unnecessary analytics. Basic privacy-friendly analytics (Could) may be added only after it passes NFR-PRIV-4. *Testable:* inspection of network traffic on key pages shows no requests to tracking domains or to undocumented analytics endpoints.
- **NFR-PRIV-2:** Client-side storage is limited to what functionality needs: the Locale and Theme preferences and secure authentication for the Owner. *Testable:* an inventory of cookies and storage on public pages contains only documented, functional entries.
- **NFR-PRIV-3:** No consent banner is introduced unless the technologies actually used, or applicable law, require one.
- **NFR-PRIV-4:** Before any analytics is introduced (Could), its data collection, retention, provider behavior and consent requirements are evaluated and documented. No analytics tool is assumed to be exempt from consent.

## 6. Milestones and Scope

The MoSCoW priorities and the split between Technical MVP and Professional Launch are locked in the Product Brief. This section restates them and maps them to FRs and NFRs. It does not change them.

### 6.1 Technical MVP

**Purpose:** prove the complete Edit → Preview → Publish lifecycle on real infrastructure, not isolated CRUD. The target is about 2 months after implementation starts. This target is provisional, and the clock starts after the Brief, PRD, UX, Architecture and Implementation Planning are done. The MVP runs on non-indexed staging with restricted data and deployments (FR-42).

**Never cut** (Brief):
- Secure single-user admin authentication: FR-19 to FR-23, with MFA subject to OQ-1.
- A real backend API and database.
- Create, edit and persist at least one structured Content Type, Project (FR-24, FR-25, FR-26).
- Draft and Publish with feedback (FR-29), with the publish-visibility expectation of NFR-PUB-1.
- Published content shown on the deployed Public Site (FR-4 for Projects).
- A minimal draft Preview using real public components, for Projects only (FR-28).
- Real deployment and CI/CD with basic automated checks (NFR-CI-1).

**Foundations only:**
- An EN/UK-ready content model and locale routing, with minimal translation. The Language Switch is available on staging even when Ukrainian content is incomplete (FR-12, FR-13, FR-15).
- Theme-ready design tokens and a basic working interface. There are no final Themes and no Theme toggle.

**Accessible from day one:** the NFR-A11Y-1 baseline and NFR-A11Y-2.

**Essential MVP lifecycle** (the Owner's PRD decision, which refines the Brief's "Draft and Publish"):
- Draft, Save (FR-25), Preview (FR-28) and Publish (FR-29).
- Pending Changes for Published Projects (FR-30). Editing a Published item never changes the live version until it is explicitly published.

**MVP baseline** (PRD additions). Under capacity rule step 1, their implementation depth may be simplified, but never their correctness, security or accessibility:
- Session-expiry handling (FR-27).
- Basic persistent identity and navigation (FR-2). Language Switch on staging (FR-13).
- Reliability of published pages (NFR-REL-1) and daily backups (NFR-REL-3).
- Performance measured but not gating (NFR-PERF-1), and no admin code on public pages (NFR-PERF-3).
- The security baseline (NFR-SEC-1 to NFR-SEC-4) and browser support (NFR-COMPAT-1).

**Moved to Launch (2026-12-09):**
- Unpublish and Delete (FR-31, FR-32), delivered before real production publication. *[Simplification 2, Owner-approved 2026-12-09.]*

**Not in the MVP:**
- Homepage CMS management. The MVP may use a simple static Homepage while it demonstrates the editable Projects vertical slice.

**Deferred to Launch:**
- media upload and management
- the full design system and polished dual Themes
- complete Tier-1 localization
- the remaining Content Types and richer CMS features
- full content, Case Studies, the NDA-safe Publishing Checklist, full accessibility verification, and SEO

**Capacity rule** (Brief):
1. Simplify implementation depth and drop optional capabilities first.
2. Never compromise security, accessibility, correctness or the essential end-to-end workflow.
3. If the scope is still unrealistic, raise the scheduling trade-off explicitly.
4. Validate Preview feasibility early.

**Delivery guardrails** (Brief):
- About 10–15 hours a week of capacity. This is a baseline, not a cap.
- Estimates include learning and testing time.
- Work ships in deployable increments, with regular scope reviews.

### 6.2 Professional Launch

**Definition:** every Must is done, and no public experience is unfinished or misleading. The Launch date is set once the Technical MVP works. The site is shared or listed on a CV only after Professional Launch.

**Must:**
- **Content:** polished Homepage, Experience, Skills, and a few honest, NDA-safe Projects. Contact by email, GitHub and LinkedIn. No broken links or placeholders. A separate deep Commercial Case Study is *not* a Launch Must. Which commercial Projects and narratives can be published depends on disclosure clearance (OQ-7).
- **Experience:**
  - a cohesive cyberpunk design system, with Light and Dark complete
  - responsive on desktop and mobile
  - WCAG 2.2 AA verified by automated and manual testing
  - performance targets and SEO met
  - identity that works with motion off, and progressive enhancement
  - self-contained, shareable Case Study pages
  - an identity-first header on every page
- **Language:** all Tier-1 Content complete in English and Ukrainian, and localized Open Graph previews.
- **CMS:** single-user authentication, a structured and reusable content model, Drafts, real-component Preview, Publish feedback, media handling, localized content, and the lightweight Translation Status Indicator.
- **Evidence:**
  - one Deep Case Study of this system, with its 2–3 Public ADRs (LR-2)
  - the NDA-safe Publishing Checklist
  - reliable CI/CD with automated checks

**Should:**
- the accessibility statement (FR-43)
- additional Public ADRs beyond the 2–3 required by LR-2, published progressively (FR-11)

**Could:**
- an automated disclosure-status publishing gate
- featured-project and content-ordering management
- content-freshness flags in the CMS
- a PDF CV generated from CMS data (an uploaded one is FR-44)
- more NDA-safe Commercial Case Studies
- a "system view" interaction
- heavier effects (3D or WebGL) within the performance budget
- a contact form as a learning feature
- basic privacy-friendly analytics (subject to NFR-PRIV-4)

**May be unfinished at Launch** (Brief): advanced CMS features, extensive Case Studies and ADRs, extra effects, the PDF CV, advanced analytics.

### 6.3 Launch Readiness Criteria
- **LR-1:** All initial launch content has complete Tier-1 Content in English and Ukrainian, and no English Fallback appears on it. The publish-with-warning flexibility (FR-18) applies only to content updates after Launch.
- **LR-2:** The deep Case Study of this system is published. It covers:
  - the problem and constraints
  - the Owner's role and decisions
  - the architecture
  - 2–3 Public ADRs
  - test, accessibility, performance and CI evidence
  - public GitHub links
  - an honest account of how BMAD and Claude Code contributed
- **LR-3:** The Homepage and Profile Singletons and the launch Experience Entries are published. The automated link validation passes, and no public page contains a placeholder, an empty section or unfinished functionality.
- **LR-4:** Every piece of NDA-Sensitive Content has passed the NDA-safe Publishing Checklist. The Owner has confirmed disclosure limits with the PM or employer where required.
- **LR-5:**
  - NFR-A11Y-3 manual verification is complete.
  - NFR-SEC-5 (ASVS 5.0 Level 1) is documented.
  - NFR-REL-4 restore test is documented.
  - NFR-OPS-1 monitoring is active.
  - NFR-PERF-1 targets are met on the final design in both Themes and both Locales.

### 6.4 Key Risks (from the Brief)

| Risk | Mitigation in this PRD |
|---|---|
| Scope versus capacity | Capacity rule and delivery guardrails (§6.1). Unpublish and Delete are cuttable. Anti-Metric SM-C3. |
| Real-component draft Preview may be hard, especially if the public site is largely static | Minimal Preview for Projects only in the MVP (FR-28). Validated early (OQ-6). |
| Frontend gravity, meaning effort drifts back to the comfortable frontend | The MVP is deliberately weighted toward the backend: auth, API, database, lifecycle and publishing (§6.1). |
| Cyberpunk Light Theme fails contrast ("neon on light") | Light needs its own contrast concept, not an inverted Dark (UX, OQ-9). Each Theme is verified independently (FR-38, NFR-A11Y-1). |
| NDA exposure | NDA-Sensitive Content and the mandatory checklist (§4.7). External confirmation with the PM or employer (LR-4). |
| Conservative employers may react badly to the bold style | Accepted. There is no evidence either way. Essentials-first content and accessibility keep the substance readable regardless of style. |
| Interview liability: the Owner can't explain AI-built parts | Guiding Principle 1, the "can explain it" Definition of Done and teach-back notes (SM-6). |
| Stale public presence until Launch | Accepted. Nothing is shared publicly before Professional Launch. |

## 7. Non-Goals

- **Won't:**
  - a contact form at launch
  - services, pricing or freelance pages
  - multi-user editing, roles, approval workflows, inline editing, real-time collaboration, complex version history
  - LinkedIn sync, ATS integrations, multiple resume versions, per-employer versions, personalized landing pages
  - a separate "30-second mode"
  - a stripped-down accessible fallback design
  - decorative particles and video backgrounds
- **Never a generic or multi-user CMS platform.** The CMS serves one Owner and this portfolio only.
- **No claim of senior full-stack or backend expertise.** Positioning stays "Senior Frontend Engineer, actively expanding into full-stack" until there is credible evidence otherwise.
- **No CV or LinkedIn generation or integration.** An uploaded PDF is offered as it is (FR-44). The CV and LinkedIn refresh happens downstream, after Professional Launch. Being the source of truth does not imply automatic CV generation.
- **No browser-language redirects or language prompts** (FR-12).
- **No automated NDA verification, and no external approval inside the product** (§4.7).
- **No custom observability platform, enterprise SLA or custom backup system** (§5.3).

## 8. Success Metrics

Success is judged by the quality of the asset and the capability it shows, not by hiring outcomes.

**Primary**
- **SM-1 — Technical MVP proven:** the Edit → Preview → Publish lifecycle works for Projects on staging, about 2 months after implementation starts (provisional). Validates the §6.1 never-cut items and essential lifecycle: FR-4 (Projects), FR-19 to FR-30 and FR-42. FR-31 and FR-32 count only if they are not cut.
- **SM-2 — Professional Launch complete:** every Must is done, LR-1 to LR-5 pass, and no public experience is unfinished or misleading. Validates §6.2.
- **SM-3 — Quality on the final design:** WCAG 2.2 AA and NFR-PERF-1 are met in both Themes and both Locales. Validates §5.1 and §5.5.

**Secondary**
- **SM-4 — Resilience:** published pages stay available with the CMS, API and database down. Validates NFR-REL-1.
- **SM-5 — CMS confidence:** the Owner edits, previews and publishes confidently without repeatedly consulting technical documentation. Self-assessed after real use. Validates FR-34.
- **SM-6 — Learning:** every significant piece of work has a teach-back note and a "can explain it" Definition of Done entry. The Owner can explain the major subsystems, decisions and failure scenarios from understanding rather than memorisation.
- **SM-7 — Career readiness:** after Launch, the portfolio is the central reference for the refreshed CV and LinkedIn profile. Visits and interview feedback are signals, not thresholds.
- **SM-8 — Optional pre-launch usability review (recommended):** about 3–5 people attempt UJ-1 (recruiter) and UJ-2 (engineering leader) unaided. Observations are recorded as qualitative feedback. The number of participants, their subjective reactions and any hiring outcomes are never launch blockers, and SM-8 is not part of LR-1 to LR-5.

**Anti-Metrics (explicitly not optimized as standalone success criteria)**

These measures are deliberately not optimized for. They never weaken the performance budgets, accessibility requirements, delivery guardrails or any other measurable criterion in this PRD.
- **SM-C1 — Visual effect richness** is not a measure of design quality. Decorative cost is cut before identity. Counterbalances SM-3.
- **SM-C2 — Feature and Content Type count** is not a measure of completeness or usefulness. Every public feature must be intentional and complete. Counterbalances SM-2.
- **SM-C3 — Delivery speed alone** is not success. Quality, understanding and the working product matter. The ~2-month target is never met by cutting never-cut items, security or accessibility. Counterbalances SM-1.
- **SM-C4 — Quantity of commercial evidence** matters less than credibility and depth. Counterbalances SM-2.
- **SM-C5 — Traffic volume and isolated lab scores** are not standalone measures of career or engineering success. Counterbalances SM-3 and SM-7.

## 9. Open Questions

Each item has an owner and a revisit condition.

1. **OQ-1 — MFA feasibility in the MVP** (FR-20). *Owner: Architecture.* Assess a safe method that avoids unnecessary custom authentication. If it threatens the MVP target, raise the trade-off. Security is not weakened. *Status (2026-11-07): Architecture chose authentication inside the product's own API, conditional on its AU-1 validation gate (§4.5, addendum A). AU-1 confirmed 2026-12-07; simplified 2026-12-09 (FR-20..FR-23).*
2. **OQ-2 — Publish visibility ≤ 1 min** (NFR-PUB-1). *Owner: Architecture.* Validate against the publishing and rendering strategy before the Architecture document is finalized. *Status (2026-12-09): closed. V2 measured a median of 136 s; NFR-PUB-1 is now a non-gating ~5-minute expectation (Simplification 2).*
3. **OQ-3 — Public JavaScript budget** (NFR-PERF-4) and the **mobile lab profile** (NFR-PERF-1). *Owner: Architecture / Implementation Planning.* Resolved 2026-12-28 (story 19.2): 160,835 B and the Lighthouse mobile profile in AD-17.
4. **OQ-4 — Security parameters:** brute-force thresholds, session idle and absolute limits, recovery factor, log retention (FR-21 to FR-23). *Owner: Architecture.*
5. **OQ-5 — Media limits:** accepted file types and size limits (FR-33). *Owner: Architecture.* Resolve before the FR-33 stories are written.
6. **OQ-6 — Preview feasibility with the chosen rendering strategy** (FR-28). This is the Brief's top technical risk. *Owner: Architecture.* Validate early.
7. **OQ-7 — Which commercial projects appear at Launch**, and their disclosure clearance. *Owner: the Owner, during content preparation.* No separate deep Commercial Case Study is required at Launch (§6.2).
8. **OQ-8 — Professional Launch date and full-Launch effort range.** *Owner: the Owner and Implementation Planning.* Set once the Technical MVP works.
9. **OQ-9 — UX decisions:**
   - visual concepts for both Themes
   - identity carriers without motion
   - hero copy
   - Case Study and Public ADR layouts
   - wording of the Language Availability Indicator and the evidence-nature statement
   - CMS UX for infrequent use, including which interface languages and Themes the CMS offers
   - the deep-link navigation, header and contact pattern
   - the motion budget
   - the "system view"

   *Owner: UX.* The design rules in brainstorm §7 are binding inputs (see addendum B).
10. **OQ-10 — Platform choices not yet assigned:**
    - rendering strategy
    - media storage
    - design-token architecture for the two Themes
    - hosting and operations cost

    *Owner: Architecture.* Decide them using the brainstorm's public-site priority order: (1) fast load and navigation, (2) SEO and accessibility, (3) reliable publishing, (4) reasonable hosting cost, (5) no unnecessary live-backend dependency.
*OQ-11 (product details for the Owner's final review) was resolved on 2026-11-01. Its decisions are in the Glossary (Singleton, Slug), FR-4, FR-11, FR-24, FR-25, FR-29, FR-31, FR-32, FR-35, the Content State Transitions table (§4.6), §6.2, LR-3 and SM-8.*

## 10. Assumptions Index

- §4.5 FR-23 — The exact recovery factor is an Architecture decision. The PRD sets only the security bar.
