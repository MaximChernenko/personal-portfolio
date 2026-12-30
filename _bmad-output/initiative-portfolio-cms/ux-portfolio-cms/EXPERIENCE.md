---
name: Portfolio CMS
status: final
created: 2026-11-03
updated: 2026-12-09
initiative: portfolio-cms
sources:
  - ../simplification-proposal-2026-12-09.md
  - ../architecture-portfolio-cms/.working/simplification-2026-11-07.md
  - ../architecture-portfolio-cms/implementation-readiness.md
  - ../prd-portfolio-cms/prd-portfolio-cms.md
  - ../prd-portfolio-cms/addendum.md
  - ../brief-portfolio-cms/brief-portfolio-cms.md
  - ../brief-portfolio-cms/addendum.md
  - ../brainstorm-portfolio-cms-product-concept/brainstorm-portfolio-cms-product-concept.md
  - ../brainstorm-portfolio-cms-product-concept/concept-one-pager.md
  - ../brainstorm-portfolio-cms-product-concept/open-questions-handoff.md
---

# Portfolio CMS: Experience

How the public portfolio and its single-user CMS behave. Visual specs live in [DESIGN.md](DESIGN.md); tokens are referenced by path (for example `{colors.data}`, `{typography.body}`, `{spacing.target}`) and resolve to DESIGN.md frontmatter (unprefixed colour roles resolve to the active theme). Requirement IDs (FR-, NFR-, LR-, OQ-) refer to the PRD; this spine cites them instead of restating them. Decision history lives in [`.memlog.md`](.memlog.md).

Visual references: [`mockups/engineered-megastructure-v2.html`](mockups/engineered-megastructure-v2.html) (approved V2 public direction; its Case Study section order is superseded by [Page compositions](#page-compositions)); [`mockups/key-cms-editor.html`](mockups/key-cms-editor.html) (editor, desktop and 360/320); [`mockups/key-cms-publish-review.html`](mockups/key-cms-publish-review.html) (Publish Review dialog and sheet); [`mockups/key-cms-preview.html`](mockups/key-cms-preview.html) (Preview bar, Launch and MVP); [`mockups/key-validation-public.html`](mockups/key-validation-public.html) with measured results in [`mockups/key-validation-public.md`](mockups/key-validation-public.md); [`wireframes/ia-2026-11-03.excalidraw`](wireframes/ia-2026-11-03.excalidraw) (authoritative for the site map only; its header frames are superseded). Known mock deviations are listed in DESIGN → Components. They are references, not production code, and **this spine wins on any conflict with a mock or wireframe.**

### Change note: 2026-12-09, approved by the Owner (Simplification 2)

This note applies the Owner-approved Simplification 2 ([decision record](../simplification-proposal-2026-12-09.md), Owner approval section; architecture AD-4, AD-8, AD-11, AD-13, AD-14). It wins over any older text below; the sections it changes are rewritten or carry a pointer here. The public experience is unchanged: Work index, Project pages, substantial Case Studies, separate Public ADR pages, Profile with Experience and Skills, both Locales, both Themes at Launch, and the approved V2 visual identity.

- **Publication statuses (replaces UX-H5):** Live · Not yet deployed · Deploying · Deployment failed · Status unavailable, with **[Rebuild site]**; no automatic retries, no "Not confirmed" wording, no "Retry now". See [Publication visibility and removal statuses](#publication-visibility-and-removal-statuses).
- **Removal (replaces UX-H7, Launch):** Removal check passed ‹date› or Removal failed — act now, from a check from outside after the deployment, sent while the CMS is open (story 12.1, 2026-12-24); no 30-minute timer.
- **Authentication (replaces UX-H6):** the CMS has sign-in (password, then an authenticator code or a backup code) and Sign out only. Enrolment, restricted recovery, Account security, session list, step-up, the idle warning and the re-authentication dialog are not built; credentials are managed with the admin command-line tool. Sessions last a fixed 12 hours. When a session expires, the editor keeps the unsaved content and says to sign in again in a new tab, then Save.
- **Content model (Launch):** the Profile Singleton holds the Homepage fields and Experience entries; Case Studies are sections of their Project shown on the Project page; Public ADRs are sections of their Project with their own pages, numbered per Project. No parent selector, no "parent not live" state, no Case Studies or Public ADRs lists. Rich text is edited in a WYSIWYG editor (Tiptap) limited to the AD-18 schema (story 8.3, Owner decision D19, 2026-12-15).
- **Removed:** the Preview "CMS code differs" notice (D5); media Delete in v1 (back since story 20.3, 2026-12-29, for unused images only).

### Change note: 2026-11-07, approved by the Owner

This Update applies the Owner-approved simplification of 2026-11-07 (section I of [`simplification-2026-11-07.md`](../architecture-portfolio-cms/.working/simplification-2026-11-07.md)) and lands the Architecture handoffs that are still compatible with it. The original rationale stays in [`.memlog.md`](.memlog.md); superseded mechanisms are removed from the active rules below.

- **Publication (replaces UX-H5 and UX-H7):** Publish is one synchronous step. The operation statuses "Publishing…" and "Publish failed" are replaced by [publication visibility statuses](#publication-visibility-and-removal-statuses): Live, Published, updating public site, Not confirmed, and Public site update failed with Retry now. No success is shown before Live. There are no queue, repair or code-rollback screens.
- **Removal (UX-H4, reduced):** Unpublish shows removal statuses (requested, verified, failed with emergency takedown guidance). The "blocked while Publishing…" matrix row is gone; Save, Preview, Publish and Discard stay available.
- **Conflicts (UX-H9):** a single stale-write conflict with a reason replaces the earlier stale-save banner and the `working_copy_replaced` design.
- **NDA (Launch):** the checklist confirmation is an authorization recorded at Publish for the exact revision; public visibility is shown separately. This supersedes "recorded only when the page goes Live".
- **Also landed:** UX-H6 auth surfaces, D5 Preview code-version notice, UX-H8 Preview failure, Save-time validation and Launch upload states, UX-H2 parent selector, UX-H3 authored-only evidence rows (DESIGN.md reconciled), UX-H1 newly sensitive live items in Publish Review.

## Foundation

- **Public site:** responsive web from 320px up, equally complete on mobile and desktop (NFR-PE-2). Two equal themes, Dark and Light (Launch), two locales, English (default) and Ukrainian.
- **CMS:** fully responsive web, desktop-first. Substantial authoring happens on a laptop; every essential workflow also works on a phone from 320px. No separate mobile app. English interface; Dark and Light themes (story 17.1, Owner decision D2, 2026-12-21; it was "Dark theme only, at both milestones"), with a preference of its own, never linked to the public site's.
- **Stakes:** public and career-critical, not regulated. Rigorous accessibility, performance and responsiveness; no enterprise process overhead.
- **UI system:** none chosen. No framework, library, editor or auth provider is implied by this spine; those are Architecture decisions. `DESIGN.md` is the visual identity reference.
- **Content is not UX:** hero copy, Profile data and the real primary-expertise wording are content. Every sample value in the V2 prototype and the key screens is a placeholder. Every displayed fact on the public site must be true.
- **Draft copy:** strings marked `Draft copy — Owner approval required before Launch` are proposals, not verified security or legal statements ([Draft copy](#draft-copy)).
- **Milestones:** each pattern is assigned to the Technical MVP or Professional Launch in [Milestone Scope](#milestone-scope). The MVP runs on access-restricted staging (FR-42).

## Information Architecture

### Public site

| Surface | Level | Reached from | Purpose | Milestone |
|---|---|---|---|---|
| Homepage | L0 | Entry, header name | Name, professional title, primary expertise, Experience summary (readout bay), featured content | MVP: simple static Homepage. Launch: full Homepage (FR-1, FR-6) |
| Work | L1 | Header nav | Single index of Projects, newest first | MVP |
| Project | L2 | Work row, Homepage featured platform (Launch) | Summary, role, outcomes (MVP); Evidence Label, Case Study and Public ADR links, availability (Launch) | MVP (FR-4 for Projects); Launch additions as tagged |
| Case Study | L2 (sections of the Project page) | Its Project | Outcome-first narrative (FR-8), key decisions, evidence; authored as optional sections of the Project (2026-12-09) | Launch |
| Public ADR | L3 under its Project | Decision item ADR port, the Project's Related records, sibling nav | Context, Decision, Alternatives considered, Consequences (FR-11); own page, numbered within its Project | Launch |
| Profile | L1 | Header nav, readout bay "Full profile →" | Complete professional record: all Experience Entries, Skills, Education, contact | Launch |
| Accessibility statement | `/en/accessibility/`, `/uk/accessibility/` | Footer | FR-43 | Built in story 19.2; its text is `public-ui`'s `site/accessibility-statement.ts` |
| "How this site is built" | — | Footer link | Goes to the Portfolio CMS Case Study | Launch |
| Not-found | — | Any non-existent or not-live URL, every locale | FR-4, FR-31 | MVP |

- The Homepage summary is derived from the same Profile data; nothing is authored twice.
- Case Studies appear inside their parent Project. There is no Case Studies index and no global ADR index; reconsider an ADR index only if volume justifies it.
- Work order: newest first by the Owner-authored Project period; where none is supplied, the first-publish date is an internal sorting fallback and is never displayed (Project period handoff in [Open Questions](#open-questions--handoffs)).
- Not designed: system view (post-Launch Could), contact form (Won't at Launch).
- The URL scheme belongs to Architecture, within FR-4.

#### Page compositions

Order is top to bottom. Sections that have no content are omitted with no empty heading (LR-3).

| Page | Composition | Milestone |
|---|---|---|
| Homepage (Launch) | Header › unlabelled tick rule (no level nav) › hero name (H1) › title band with the professional title › readout bay (Primary expertise, Experience, "Full profile →"; no Role cell, story 13.2 D3) › whole-item English Fallback notice › introduction beside the Contact plate › the featured platforms, one to three Owner-selected Projects under "Featured work" (story 14.3; the section is absent when nothing is featured) › "View work", always a primary action (Owner, 2026-12-30), and beside it the CV download, always secondary, when one is published (story 20.3) › footer (story 13.2). V2 frames *02/03 hero 1280*, *05a 360 EN dark home*, *05c 360 UK light home* | Launch |
| Homepage (MVP) | [ASSUMPTION] Static: name, professional title and a link to Work; no readout bay or featured platform. The introduction is two Owner-approved paragraphs beside the Contact plate, at the reading measure (story 8.8) | MVP |
| Project (MVP) | Header › level nav › Evidence Label chip + Project period (when supplied) › slim title band with H1 › summary › role › outcomes › technologies (when any, as chips in the Owner's order), as plain sections › footer (story 8.8, brought forward from Launch). No Case Study or ADR links, availability, Media or Commercial statement note (that note is a Commercial Case Study's, Launch) | MVP |
| Project (Launch) | Without a case study: the MVP composition with the section navigation (rail and TOC) under the same rule as a case study: only with at least three numbered sections, one station per rendered section; then, only when it has Public ADRs, Related records: one row per ADR (id and title in one link) by number (story 14.2). Images inside its rich text appear where the Owner put them (stories 15.1 and 15.2) | Launch |
| Case Study (a Project page with case-study content; story 14.2) | Header › level nav › Evidence Label chip + period › title (H1) › Commercial statement note (Commercial only) › §01 Summary with the Role/Problem readout pairs › Key outcomes › Tier-1/Tier-2 boundary › Context (Constraints, Architecture) › Key decisions › Evidence board › Technologies, the last numbered section (Owner D2) › Related records (the Public ADRs by number). Everything above the boundary is Tier-1; Context, Key decisions and Evidence are one Tier-2 group (Owner D3): on a Ukrainian page it is Ukrainian when every part that exists in English exists in Ukrainian, otherwise all of it is English behind one boundary notice; under a whole-item fallback notice it adds none. Rail and TOC stations are the numbered sections that exist; the English ones carry EN. Related records have no station. V2 frames *04a/04b case study 1280* (V2 order superseded) | Launch |
| Public ADR | Header › level nav (Home › Work › Project › ADR id) › Tier-2 indicator at the top of content ("Далі текст англійською", when the record is in English on a Ukrainian page; each ADR falls back on its own) › record header (ADR id, date, title) › Context › Decision (ADR decision plate) › Alternatives considered › Consequences › ADR sibling nav | Launch |
| Profile | Header (Profile current) › level nav (Home › Profile) › slim title band with the name as H1 › whole-item English Fallback notice › lead pairs (professional title, primary expertise) under a frame rule › the CV download, when one is published (story 20.3) › §NN Experience (reverse-chronological, FR-5: role as h3, employer or neutral descriptor, period, rich-text summary) › §NN Skills (one h3 per group, chips in the Owner's order) › §NN Education (only when entries exist, FR-7) › Contact plate › footer. Sections without entries are omitted with their heading; plain ruled ledger rows with the period in a key column from bp-medium, no cards; the introduction is not repeated (FR-2). Approved composition (story 13.2, D4 and D5) | Launch |
| Not-found | Header › heading and one line › [ASSUMPTION] links to the Homepage and Work in the current locale › footer. Copy in [Draft copy](#draft-copy) | MVP |

**Header (every page):** the name links to the Homepage. Nav: Work, Profile (Launch). Contact disclosure (name, professional title, contact links), Language Switch, Theme switch (Launch). Technical MVP: a basic static header with identity, nav, Contact disclosure and Language Switch. Launch: full header at the top of the page, compact sticky header on scroll. The level nav under the header is the breadcrumb on every page except the Homepage; Home is its first ancestor.

[ASSUMPTION] At the Technical MVP the nav lists only pages that exist (Work); the Profile link arrives with the Profile page at Launch.

### CMS

| Surface | Reached from | Purpose | Milestone |
|---|---|---|---|
| Sign-in: password, then the authenticator code (TOTP) or a backup code | CMS URL, any CMS URL when signed out | Authenticate in two steps; return to the requested page afterwards. Credentials are managed with the admin command-line tool, not in the CMS (2026-12-09) | MVP |
| Profile | Nav | Singleton: opens straight into the editor. Homepage fields, Experience entries, Skills and Education are edited inside it (FR-5, FR-7) | Launch |
| Projects | Nav; landing page | List with Content State; each row opens its editor, which includes the optional Case Study and Public ADR sections | MVP (sections at Launch) |
| Editor (per item) | List row, Linked content | Item header + state block, action bar, form sections in public page order, Item actions | MVP for Projects |
| Preview | Action bar | The last saved version rendered through public components, same tab. Targets: the item's own page; Experience Entries and Profile → Profile page (and the Homepage readout); Homepage → Homepage | MVP Projects; Launch all types |
| Publish Review | Publish in the action bar | Contextual confirmation dialog | MVP confirmation; Launch adds FR-18 warning and the NDA-safe Publishing Checklist |
| Images (story 15.1, Owner D4: no Media page) | The Image button of every rich-text editor | Upload a file or choose an uploaded one, then this placement's own settings | Launch |
| View public site, Sign out | Nav (Sign out always present) | — | MVP |

Nav order (desktop left column; mobile top bar + Menu): Profile; Projects; View public site; Sign out (2026-12-09; Media left it on 2026-12-22, story 15.1 D4). There is no Overview page ("What needs you"): the Owner removed it from Launch on 2026-12-24 (story 18.2). The Projects list and the editors show what it would have listed: Content States, deployments not started or failed with [Rebuild site], failed removals, and missing translations.

## Voice and Tone

Microcopy only; brand voice lives in `DESIGN.md → Brand & Style`.

### Public site

| Do | Don't |
|---|---|
| State facts plainly; frontend strength stated, backend presented as growth | Claims that cannot be shown, invented outcomes or metrics |
| Describe NDA limits in a neutral, factual tone | Apologetic or defensive wording; redaction drama |
| Show achieved results as outcomes; put targets in Context | Present a budget or target as an achieved result |
| Text labels for every state and availability notice | Colour-only or icon-only signals |
| Keep the Ukrainian interface Ukrainian; mark English content | Silently switching the interface to English |

Approved strings:

| Context | String |
|---|---|
| Tier-2 boundary, UK UI | **EN** plate + "Далі текст англійською" |
| Whole-item English Fallback, UK UI | "Український переклад ще не готовий — сторінку показано англійською." |
| Link to English-only content, UK UI | tag "англійською" |
| Compact marker on Tier-2 rail/TOC stations | "EN" |
| Commercial statement default, EN | "This case study presents an anonymized account of commercial engineering work. Only information cleared for public disclosure is included." |
| Commercial statement default, UK | "Цей кейс описує комерційну інженерну роботу в анонімізованому вигляді. Опубліковано лише інформацію, дозволену до публічного розкриття." |
| Language Switch | Both tokens, "EN" and "УКР", in a group named "Language" / "Мова"; the link's accessible names "УКР — Українська версія" (on English pages) and "EN — English version" (on Ukrainian pages) |
| ADR port | Visible "ADR-001 →"; accessible name "ADR-001: ‹ADR title›"; no ADR: "No ADR" |
| ADR sibling nav | "n of m" |
| External evidence link | Visible "External" marker; accessible "(external site)" |
| Evidence Label chip | Visually hidden prefix "Evidence label:" before Commercial / Personal / Illustrative |
| Featured platform CTA | "Read case study" when a Case Study exists, else "View project" |

The Commercial statement is editable per Case Study; any specific reference it makes (diagrams, metrics, approvals) must match the published material, and it never replaces the NDA-safe Publishing Checklist. Ukrainian variants of the accessible strings are in [Draft copy](#draft-copy).

### CMS

Rules (FR-34): every Content State, destructive action and warning is explained in the interface itself, in persistent visible text (never tooltip-only). Every action carries a one-line consequence. Every blocked action says what to do next. Errors are plain language; a mono code may follow. Buttons are verb + object. PRD glossary terms are used consistently: short button verbs are fine, but state blocks, the state explainer, dialog titles and dialog bodies use the glossary noun (Discard Pending Changes, English Fallback, NDA-Sensitive Content, NDA-safe Publishing Checklist, Published Revision, Published Dependants, Translation Status Indicator, Tier-1/Tier-2). No onboarding tours, no toasts.

| Context | String |
|---|---|
| Field requirement | "Required" / "Optional" |
| Field tier tag | "Translate (Tier-1)" / "English is enough (Tier-2)" / "Not translated" |
| Tier-1 field that keeps the item out of Ukrainian | "Ukrainian missing". The rule is the one behind the English Fallback (story 18.2), so an optional field empty in both languages, or the problem without a case study, has no marker |
| List Ukrainian column (Launch) | "Complete" / "N missing" |
| Save status | "Unsaved changes" (plus a bullet in the document title) / "Saved HH:MM" |
| Leave with unsaved changes | Dialog: [Stay on page] / [Leave and lose changes] |
| Save failure | "Could not save. Your changes are still here." + [Try again] |
| Publish validation | "Fix N fields before publishing" |
| Stale-write conflict | Banner naming the reason (saved elsewhere / published / discarded / unpublished / restored from a backup) and when; [Copy my changes] / [Keep my version] / [Load the saved version] (wording per reason in Draft copy) |
| Parent not live | "Parent ‹type› is ‹state›. Publish it first." (e.g. "Parent project is a Draft. Publish it first.") |
| New child | "New case study for this project" |
| Preview bar | "PREVIEW · Not live · Saved HH:MM" + [Back to editor]; document title "Portfolio CMS" (story 8.8 D3, keeping story 8.3 D8; the bar is the marker) |
| Preview with unsaved edits | [Save and preview] / [Cancel] |
| Publish with unsaved edits | [Save and review publish] / [Cancel] |
| Preview options, mobile | "View options" |
| Visibility status labels | "Live" · "Deploying" · "Not yet deployed" · "Deployment failed" · "Status unavailable" |
| Live | "Live · published ‹date time› · View live page" |
| Deployment not started or failed action | [Rebuild site] |
| Removal status labels | "Removal requested — still publicly reachable" · "Removal check passed ‹date›" · "Removal failed — act now" |
| Publish refused | "Not published. Nothing changed and your content is kept." + reason (explanations in Draft copy) |
| Action bar | Save · Preview · Publish / Publish changes |
| Unavailable action | e.g. "To delete, unpublish first." |
| Confirmation buttons | Publish project · Publish changes · Publish with English fallback · Unpublish project · Delete project · Discard changes (dialog title "Discard Pending Changes: ‹title›") |
| Blocked operation | Dialog naming each Published Dependant or referencing item (type, title, state, [Open]) + "Nothing was changed" + [Close] |
| Ukrainian incomplete (Launch) | Publish Review confirm button reads "Publish with English fallback" |
| Ukrainian translation, editors (story 18.2, Owner-approved 2026-12-24) | "Ukrainian translation · ‹version›: complete" or "…: N fields missing". The version: "Published version" · "Pending Changes" · "Saved version" (Draft, Unpublished) · "Unsaved edits" (of an existing saved version) · "Unsaved draft" (a new Project until its first Save) |
| Publish Review's Ukrainian warning (story 18.2, Owner-approved 2026-12-24) | Title "Ukrainian translation incomplete"; the text of the plan's D7; "Missing in Ukrainian:" and the fields' names |
| Ukrainian column, Projects list (story 18.2, Owner-approved 2026-12-24) | "Complete" or "N missing" and the fields' names; "Pending Changes:" before it on such a row |
| NDA-safe Publishing Checklist progress | "N of 8 confirmed"; incomplete attempt: "Confirm all 8 items – N left" |
| NDA confirmation record (story 16.1) | One line: "NDA-safe Publishing Checklist confirmed ‹date time› for the published version."; with Pending Changes, also "Not confirmed yet for your pending changes." Whether that version is public is the visibility status beside it |
| NDA checklist, why it is shown (story 16.1) | "This version is NDA-sensitive." or "The last published version was NDA-sensitive, so this change is reviewed too." |
| Parent fixed after first publication (Launch) | "Parent: ‹title› — fixed after first publication" |
| NDA-Sensitive Content flag | Project: "Always NDA-sensitive — set by the Commercial Evidence Label"; one mark for the whole Project, none on its sections or images (story 16.1, D2) |
| Commercial statement field hint | "Edit if the client is named or the statement does not match what is shown" |
| State explanations | See [State Patterns → Content States](#content-states) |

### Draft copy

Each string is marked `Draft copy — Owner approval required before Launch` until the Owner approves it; approved rows say so with the date. Plain and neutral; none is a security or legal claim. CMS strings are English only (the CMS UI is English).

| Context | EN | UK | Status |
|---|---|---|---|
| Sign-in failure (any credential or factor) | "Sign-in failed. Check your details and try again." | — | Draft copy — Owner approval required before Launch |
| Expired second-factor code | "This code has expired. Get a new code and try again." | — | Draft copy — Owner approval required before Launch |
| Throttled sign-in or recovery | "Too many attempts. You can try again after ‹HH:MM›." | — | Draft copy — Owner approval required before Launch |
| Recovery failure | "Recovery could not be completed. Check your details and try again." | — | Draft copy — Owner approval required before Launch |
| Saving busy state | "Saving…" | — | Draft copy — Owner approval required before Launch |
| Save validation summary (nothing saved) | "Not saved. Fix N fields. Your content is kept." | — | Draft copy — Owner approval required before Launch |
| Empty CMS list | "No ‹type, plural› yet." + [New ‹type›] | — | Draft copy — Owner approval required before Launch |
| Publish unavailable, already published | "Nothing to publish: the published version matches your saved version." | — | Draft copy — Owner approval required before Launch |
| Preview unavailable, already published | "Nothing to preview: the published version matches your saved version." + View live page (once Live) | — | Draft copy — Owner approval required before Launch |
| NDA status that cannot be verified (Publish Review, story 16.1) | "Not published. The CMS cannot verify the NDA status of this item or its last published version. The checklist cannot resolve this; see the operations runbook." | — | Owner-approved 2026-12-23 |
| What the checklist is not (Publish Review, story 16.1) | "This records your own review. It does not replace any required approval from your employer or client, or compliance with your confidentiality obligations." | — | Owner-approved 2026-12-23 |
| Publish request busy (confirm button) | "Publishing…" (only while the request runs; never a status after it) | — | Draft copy — Owner approval required before Launch |
| Published, updating public site | "Your published revision is saved. The public site still shows the previous version until it updates." | — | Draft copy — Owner approval required before Launch |
| Status being read | "Checking the public site for the published version…" | — | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Status unavailable | "The CMS cannot check the public site right now." | — | Draft copy — Owner approval required before Launch |
| Not yet deployed | "Your published revision is saved, but no site deployment has started. The public site still shows the previous version." + [Rebuild site] | — | Draft copy — Owner approval required before Launch |
| Deployment failed | "The site deployment failed. The public site still shows the previous version and your published revision is kept." + [Rebuild site] | — | Draft copy — Owner approval required before Launch |
| Rebuild site consequence | "Deploys the public site from what is already published. No content is changed or needed." | — | Draft copy — Owner approval required before Launch |
| Publish refused: checklist not accepted (409, story 16.1) | "Not published. The NDA-safe Publishing Checklist was not accepted and your confirmations were cleared. Reload the page, then review again." | — | Owner-approved 2026-12-23 |
| Publish result unknown (connection lost) | "Could not confirm whether Publish went through. Checking the item's current state…" then the actual state | — | Draft copy — Owner approval required before Launch |
| Unpublish confirmation consequence | "Its pages are removed from the public site at the next update and checked from outside. Until then they are still publicly reachable." "The update takes about four minutes. Keep the editor or the Projects list open in the foreground: the check runs only while it is." "Cached copies can stay public for up to about two weeks, even after the site deployment has succeeded. For content that must go at once, start with the emergency takedown procedure in docs/operations.md." | — | Draft copy — Owner approval required before Launch |
| Removal requested | See [Removal](#publication-visibility-and-removal-statuses) | — | Draft copy — Owner approval required before Launch |
| Removal check passed | "Every checked address returned not-found on ‹date time›, asked from one place. Elsewhere, cached copies can stay public for up to about two weeks." | — | Draft copy — Owner approval required before Launch |
| Removal failed — act now | By reason, see [Removal](#publication-visibility-and-removal-statuses) + link "Emergency takedown procedure" | — | Draft copy — Owner approval required before Launch |
| Conflict: saved elsewhere | "This item was saved elsewhere at ‹time› (‹where›). Your edits are still here and were not saved." | — | Draft copy — Owner approval required before Launch |
| Conflict: published | "This item was published at ‹time›, after you started editing. Your edits are still here and were not saved." | — | Draft copy — Owner approval required before Launch |
| Conflict: discarded | "The Pending Changes you were editing were discarded at ‹time›. Your edits are still here and were not saved." | — | Draft copy — Owner approval required before Launch |
| Conflict: unpublished | "This item was unpublished at ‹time›. Your edits are still here and were not saved." | — | Draft copy — Owner approval required before Launch |
| Conflict: no unsaved edits | "This item changed at ‹time› (‹reason›). The editor now shows the current version." | — | Draft copy — Owner approval required before Launch |
| Copy my changes result | "Your changes are copied." | — | Draft copy — Owner approval required before Launch |
| Preview failed | "Preview could not be shown: ‹reason›. Your saved content is unchanged." + [Try again] / [Back to editor] | — | Draft copy — Owner approval required before Launch |
| Preview code differs | "Preview uses newer or different site code than the public site. Layout or behaviour may differ from the published page." | — | Draft copy — Owner approval required before Launch |
| Upload progress (Launch) | "Uploading ‹file name› – N%" | — | Draft copy — Owner approval required before Launch |
| Upload failed (Launch) | "Upload failed: ‹reason›. The file was not added." + [Try again] / [Choose another file] | — | Draft copy — Owner approval required before Launch |
| Image dialog (story 15.1) | "Add an image" / "Edit image"; "Upload a file", "JPEG, PNG or WebP, up to 10 MB and 40 megapixels. Location and camera metadata are removed. The image becomes publicly accessible when you publish content that displays it. Removing published content does not guarantee immediate removal of publicly distributed copies." (Owner decision 2026-12-23, story 15.2 D2); "Choose an uploaded image"; "What is this image for?" with "Meaningful: it shows something the text does not say" / "Decorative: screen readers skip it"; "Alt text EN" / "Alt text УКР"; "Illustrative"; "Width", "Its share of the text column. An image is never drawn larger than its own size."; "Alignment" with [Left] / [Center] / [Right]; [Add image] / [Save image] / [Remove image] | — | Draft copy — Owner approval required before Launch |
| Upload states (story 15.1) | "Processing ‹file name›…"; "‹file name› is uploaded."; "Upload cancelled."; reasons: "it is larger than 10 MB or 40 megapixels", "it is not a still JPEG, PNG or WebP image", "the image is damaged or takes too long to read", "another upload is still running; try again in N seconds", "the server could not be reached or could not store it" | — | Draft copy — Owner approval required before Launch |
| Publish validation: images (story 15.1) | "Add alt text to every image, or mark it as decorative."; "Add text to this field: it holds only an image." | — | Draft copy — Owner approval required before Launch |
| Add authenticator | "Scan the QR code, or enter this setup key in your authenticator app:" + key + [Copy setup key]; then "Enter the 6-digit code from the app" | — | Draft copy — Owner approval required before Launch |
| Backup codes, shown once | "Store these backup codes somewhere separate from your password manager and phone. Each works once. They will not be shown again." + [Copy codes] / [Download codes] + checkbox "I have stored these codes" + [Continue] | — | Draft copy — Owner approval required before Launch |
| Setup or recovery complete | "Done. Sign in again with your password and the new authenticator code." | — | Draft copy — Owner approval required before Launch |
| Recovery entry | "Use a backup code" ; "Recovery replaces your authenticator, issues new backup codes and signs out every session. It does not sign you in." | — | Draft copy — Owner approval required before Launch |
| Recovery progress | "Step N of 3: ‹Add the new authenticator / Store new backup codes / Sign out every session›" | — | Draft copy — Owner approval required before Launch |
| Lost password or both factors | "Lost your password or every factor? Use the documented break-glass procedure." | — | Draft copy — Owner approval required before Launch |
| Session expired banner | "Your session has expired. Your edits on this page are kept. Sign in again in a new tab, then Save." | — | Draft copy — Owner approval required before Launch |
| Session list | "This session" marker; columns Device and browser, Signed in, Last active | — | Draft copy — Owner approval required before Launch |
| Sign out everywhere | Button "Sign out everywhere"; consequence "Ends every session, including this one." | — | Draft copy — Owner approval required before Launch |
| Regenerate backup codes | Button "Regenerate backup codes"; consequence "Your current backup codes stop working." | — | Draft copy — Owner approval required before Launch |
| Employer Disclosure consequence | "Anonymized: the public site shows the neutral descriptor instead of the employer's name, including page metadata and link previews." | — | Draft copy — Owner approval required before Launch |
| Slug redirect note | "After you publish, the old URL redirects to the new one." | — | Draft copy — Owner approval required before Launch |
| Not-found page | "Page not found" / "This page does not exist or is not available." / links "Home", "Work" | "Сторінку не знайдено" / "Такої сторінки немає або вона недоступна." / links "Головна", "Роботи" | Draft copy — Owner approval required before Launch |
| Work, no published Projects (staging) | "No projects are published yet." | "Ще немає опублікованих проєктів." | Draft copy — Owner approval required before Launch |
| Skip link | "Skip to content" | "Перейти до вмісту" | Draft copy — Owner approval required before Launch |
| Level nav landmark label | "Breadcrumb" | "Навігаційний ланцюжок" | Draft copy — Owner approval required before Launch |
| Rail / TOC label | "On this page" | "На цій сторінці" | Draft copy — Owner approval required before Launch |
| Header controls | "Contact" / "Menu" / "Close" | "Контакти" / "Меню" / "Закрити" | Draft copy — Owner approval required before Launch |
| Header menu setting rows (story 17.2): the action, by the current state | "Switch to Ukrainian"; "Switch to light theme" / "Switch to dark theme" | "Перейти на англійську"; "Перейти на світлу тему" / "Перейти на темну тему" | Draft copy — Owner approval required before Launch |
| Language Switch, name of the group | "Language" | "Мова" | Draft copy — Owner approval required before Launch |
| Theme switch (fixed name + `aria-pressed`) | "Dark theme" | "Темна тема" | Draft copy — Owner approval required before Launch |
| Evidence Label prefix and values | "Evidence label:" Commercial / Personal / Illustrative | "Тип доказу:" Комерційний / Особистий / Ілюстративний | Draft copy — Owner approval required before Launch |
| External marker / accessible suffix | "External" / "(external site)" | "Зовнішній" / "(зовнішній сайт)" | Draft copy — Owner approval required before Launch |
| Featured Projects on the Homepage (story 14.3) | "Featured work"; "Read case study" / "View project" | "Обрані проєкти" (the Owner's choice, 2026-12-22); "Читати кейс" / "Переглянути проєкт" | Draft copy — Owner approval at the story 14.3 visual review |
| Featured Projects in the Profile editor (story 14.3) | "Featured projects"; "No featured projects. The Homepage shows only “View work”."; "N of 3 chosen."; "The Homepage features at most 3 projects. Remove one to add another."; "Publish this project or remove it."; "Could not load projects. Your selection is kept."; Preview: "a featured project is not published" | — | Draft copy — Owner approval required before Launch |
| ADR port without ADR | "No ADR" | "Без ADR" | Draft copy — Owner approval required before Launch |
| ADR sibling position | "n of m" | "n з m" | Draft copy — Owner approval required before Launch |
| Readout link | "Full profile →" | "Повний профіль →" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Header page cells and level-nav labels (story 13.2) | "Work" / "Profile" | "Роботи" / "Профіль" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Work index H1 (story 13.2) | "Work" | "Роботи" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Homepage primary action (story 13.2) | "View work" | "Переглянути роботи" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Readout bay tab and keys (story 13.2) | "Profile readout" / "Primary expertise" / "Experience" | "Показники профілю" / "Основна експертиза" / "Досвід" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Readout experience years (story 13.2) | "2019 – 2024", "2024 – present" | "2019 – 2024", "2024 – дотепер" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Profile page lead keys (story 13.2) | "Professional title" / "Primary expertise" | "Професійна роль" / "Основна експертиза" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Profile page section headings (story 13.2) | "Experience" / "Skills" / "Education" | "Досвід" / "Навички" / "Освіта" | Approved by the Owner, 2026-12-21 (story 13.2 review) |
| Case-study labels (story 14.2) | "Problem" / "Context" / "Constraints" / "Architecture" / "Key decisions" / "Evidence" / "Related records" | "Проблема" / "Контекст" / "Обмеження" / "Архітектура" / "Ключові рішення" / "Докази" / "Пов’язані записи" | Draft copy — Owner approval required before Launch |
| Evidence board (story 14.2) | Columns "Type" / "Evidence" / "Destination"; types "Repository" / "CI" / "Accessibility" / "Performance" / "Process" | "Тип" / "Докази" / "Адреса"; "Репозиторій" / "CI" / "Доступність" / "Продуктивність" / "Процес" | Draft copy — Owner approval required before Launch |
| ADR page (story 14.2) | "Context" / "Decision" / "Alternatives considered" / "Consequences"; "Decision records" (landmark); "Back to project" / "Previous record" / "Next record"; ADR port key "Record" | "Контекст" / "Рішення" / "Розглянуті альтернативи" / "Наслідки"; "Записи про рішення"; "До проєкту" / "Попередній запис" / "Наступний запис"; "Запис" | Draft copy — Owner approval required before Launch |
| Work row availability (story 14.2) | "Case study · 3 ADRs" ("1 ADR") | "Кейс · 3 ADR" | Draft copy — Owner approval required before Launch |
| Work and Profile in search results and link previews (story 18.1), after "‹name›, ‹professional title›: " | Work: "projects and case studies, with the role, technologies and key outcomes of each." Profile: "primary expertise, work experience, skills and education." | Work: "проєкти та кейси з описом ролі, технологій і ключових результатів." Profile: "основна експертиза, досвід роботи, навички та освіта." | Owner-approved 2026-12-24 |
| Link preview card without content: a title its font cannot draw (story 18.1) | "Portfolio" | "Портфоліо" | Owner-approved 2026-12-24 |
| CV download (story 20.3) | "Download CV", "PDF, 240 KB" | "Завантажити CV", "PDF, 240 КБ" | Approved by the Owner, 2026-12-29 (story 20.3 plan) |
| CV field, its warnings and the image deletion step (story 20.3) | As in `lib/cv.ts` and `ImageDialog.tsx` | — | Draft copy — Owner approval required before Launch |
| Not-found second link (story 13.2) | "Work" (after "Back to homepage") | "Роботи" (after "На головну") | Approved by the Owner, 2026-12-21 (story 13.2 review) |

## Component Patterns

Behavioural rules. Visual specs are in `DESIGN.md → Components` under the same names; the key screens linked at the top show the CMS rows rendered.

### Public site

| Component | Where | Behavioral rules |
|---|---|---|
| Skip link | First element of every public and CMS page | Moves focus to `main`. In the CMS it does so without a history entry, so it is never taken for leaving an editor with unsaved changes (story 19.2). Visible on focus. Localized (see Draft copy). |
| Header (full) | Every page | Name, professional title (Homepage) and contact are text, available before effects load (FR-2, NFR-PE-1). Name links to the Homepage; on deep pages the professional title is one interaction away in the Contact disclosure (FR-2). Header nav uses `aria-current="page"` on the exact page (Work index, Profile) and `aria-current="true"` on a section ancestor (Work while on a Project). On the Homepage the H1 is the hero name; the header name link is not a heading. One `banner` landmark per page. At 320 the two-row mobile header holds identity + Contact, then Work, Profile, language and theme. |
| Header (compact sticky) | Every page after scrolling (Launch) | One header element changes presentation (story 17.2): the compact bar appears once the full header has scrolled away and gives way when the header is back in its place; the page keeps the header's height, so nothing moves. The identity link keeps the whole name as its accessible name. An open Contact panel or Menu closes with the swap, and with a change between the two layouts; focus inside it goes to its trigger. The swap waits for an open panel of the full header to scroll away too, so Tab through a tall one never closes it. One row: surname, Work, Profile, Contact, language, theme (direct primary nav). Narrow: surname, Contact, Menu. Tab follows the order shown in both layouts. It does not stick where it would take more than 25% of the viewport's height; its rendered height is the page's scroll padding and the section rail's offset, so an anchor, a page opened at one and a focused control all land clear of it, in Preview too. Swap is M1, instant under reduced motion. Without JavaScript the full header stays at the page's top. |
| Header menu | Narrow compact bar only (Launch) | Menu button with `aria-expanded` exposes Work, Profile, Language Switch, Theme switch. Opens on click/tap/Enter/Space; focus moves into the menu on open; each setting row says what its control does now, and the control's name ends with the same words there (2.5.3), after its fixed name; closes per [Disclosures](#interaction-primitives); touch-operable. |
| Level nav | Every page except the Homepage | A `nav` labelled "Breadcrumb" containing an `ol`, starting at Home. Ancestor levels are real links with meaningful labels; the current level has `aria-current="page"`; deeper levels are non-interactive and hidden from assistive tech. L-codes and the mobile "‹" are `aria-hidden`. Mobile shows "‹ parent \| current". The site's own labels and ADR ids stay on one line at every width; only a Project title wraps, between words, in the space they leave, and no breadcrumb label is ever truncated. Clear navigation wins over the L0–L4 metaphor on any page where they conflict. |
| Contact disclosure | Header, compact sticky | Button with `aria-expanded` reveals the name and professional title as text, then email, GitHub, LinkedIn: one interaction from any page (FR-2, FR-3). Non-modal: background stays interactive, not inert. In DOM order the panel follows its trigger. Closes per [Disclosures](#interaction-primitives); the Close control returns focus to the trigger. No hover reliance. On mobile it may cover header row 2 because it closes as soon as focus leaves it. Footer exposes the same links directly. |
| Language Switch | Header, Menu | A group named "Language" that shows both languages, EN then УКР, at every width (Owner, story 19.2). The page's own is filled, plain text with `aria-current="true"`; the other is the one link (`a href` with `hreflang`) with `lang` for the target language. Its accessible name begins with the visible token: "УКР — Українська версія" / "EN — English version" (2.5.3). It opens the same item in the target locale and remembers the choice (FR-13). The current language is programmatically determinable from the page `lang`. A missing translation never yields not-found: English Fallback or Tier-2 English with the indicator instead. |
| Theme switch | Header, Menu (Launch); CMS nav; CMS sign-in | Toggles Dark/Light with a fixed name ("Dark theme") and `aria-pressed`; the name never changes with the state. First visit follows the system setting; a manual choice is remembered and overrides it; the wrong theme never renders first, even on hard reload (FR-38). Keyboard-operable, both locales. Switching changes the page in place: no reload, focus, scroll or layout change. An open page follows a system change while nothing is stored, a choice made in another tab, and the current choice when Back or Forward restores it. Without storage the choice lasts for the page; without JavaScript the page follows the system and the switch is not shown. The CMS remembers its own choice, on its own origin (story 17.1). |
| Signal plate | Monogram, bay tab, primary button, current station | Never a control by itself; it marks the one or two most important things in a viewport (Homepage exception in DESIGN). |
| Title band | Homepage hero (Launch); slim variant on Project | Hero: name, role and band statement are visible immediately; nothing in it moves (M2 is left out, Owner decision D2, 2026-12-24). Slim variant: no motion. The band statement is hero copy (content). |
| Readout bay | Homepage (Launch) | Shows only existing Profile data: Primary expertise and Experience derived from published Experience Entries (the newest four, "role · employer · years"); there is no Role cell, the title band carries the professional title (story 13.2 D3). No Vector or Languages fields. With neither fact the bay is omitted; with one Experience entry the experience is a text list and no bar. The timeline reflects actual published entries, with no invented continuity, dates or employers; Anonymized entries show the neutral descriptor (FR-5). If the data cannot support a meaningful timeline, use a simpler truthful list. Below 720 it is a `dl`, each key above its value, with a text experience list; the bar graphic is decorative (`aria-hidden`). Long Ukrainian values wrap, never truncate. "Full profile →" links to Profile, putting Skills one interaction away (FR-6). |
| Evidence Label chip | Above title on Project and Case Study; top of Work rows; figcaption of illustrative diagrams/snippets (Launch) | Plain text, read with the hidden prefix "Evidence label:". Never colour-only (FR-9). Project options: Commercial or Personal; Illustrative only for in-content diagrams, snippets and scenarios; a Case Study's label is derived from its Case Study Class, not a separate field. (Confirmed by PRD FR-9 and PRD-H2, 2026-11-07: Commercial ⇒ NDA-sensitive and locked.) |
| Role/Problem readout pairs | Case Study intro, after the summary (Launch) | A `dl` with two pairs, Role and Problem; Tier-1. Order follows FR-8. |
| Decision item | Case Study Key decisions | Ordered list; each item = `h3` title, rationale, ADR port. Wires and nodes are decorative CSS, `aria-hidden`, and carry no meaning that the text lacks. Hover, focus or press on the ADR link, and only on it, highlights wire and port (colour, no travelling pulse). The connection is understandable without hover, animation or JS. A Project without a Case Study has no decision items; its ADRs are in Related records. |
| ADR port | Decision items, featured platform, Related records | With an ADR: a link whose accessible name "ADR-001: ‹title›" is built from DOM text (with `lang` spans where the title's language differs), never from `aria-label`. Without: "No ADR" as muted plain text, not a link, no hover or button shape. |
| Key outcome row | Case Study, Project (Launch) | Lists achieved results only, before technologies and images (FR-8). Targets and budgets belong in Context/constraints; a met target appears as the measured result, supported by real evidence (e.g. the Performance evidence row). An unverified target is never shown as an outcome. |
| Evidence board | Case Study (Launch) | A real table with `th scope` on desktop; below 720 stacked rows that keep their semantics (list markup, or table roles re-asserted if CSS changes `display`). Fixed type vocabulary: Repository, CI, Accessibility, Performance, Process. Rows are authored by the Owner only; there are no automatic ADR rows (Public ADRs are reached through Decision item ports, Related records and Featured platform ports). Only real, validated, public links (FR-10, NFR-CI-2). Missing evidence = no row; no evidence at all = no board and no rail station. Accessibility evidence links to the published accessibility statement, else to actual test results, never to an empty or placeholder link. |
| Related records | End of every Project page that has Public ADRs, with or without a Case Study (Launch) | The Project's Public ADRs by number, one row each with the id and title in one link (FR-8, FR-11). Only live items; absent when there is nothing to list. Links to English-only items carry the "англійською" tag in the UK UI. The space beside a link is no link (story 20.3; the ADR sibling nav and the section rail too). |
| Language Availability Indicator | UK UI: Tier-2 boundary, top of a fallback page, links, stations | Text, exposed to assistive tech (FR-14). Interface language stays Ukrainian; English content carries `lang="en"`. See [Localization](#localization--language-availability). |
| Case Study rail | Every Project page with at least three numbered sections (Launch) | Stations, in page order, only for sections that exist: Summary, Key outcomes, Context, Key decisions, Evidence, Technologies (never empty). Without JS it is a plain table of contents. Current-station highlight is progressive enhancement: the last section whose top passed the reading line; an anchor's own section until the reader scrolls; the last station at the end of a page that scrolls. Anchor jumps are instant under reduced motion; no smooth-scroll then. Tier-2 stations (Context, Key decisions, Evidence) carry the EN marker in the UK UI; their names are built from DOM text with `lang` spans. |
| Mobile Case Study TOC | Case Study, mobile (Launch) | Non-sticky list near the start with the same station set, entries only for existing sections, works without JS, no extra persistent nav competing with the compact header. |
| Commercial statement note | Commercial Case Study, directly under the title beside the Evidence Label chip (Commercial), before the summary (Launch) | Default wording (Voice and Tone), editable per Case Study. Required by FR-9; never replaces the NDA-safe Publishing Checklist. |
| Work index row | Work | Project period (only when the Owner supplied it; never from system timestamps), Evidence Label (Launch), title (link to Project), concise summary, Case Study / ADR availability (Launch). Newest first; no ranking numbers, no sorting controls. The title's link covers its row (story 20.3): a press anywhere but on another link opens the Project, and the row is one tab stop. |
| CV download (story 20.3) | Homepage, Profile page (Launch) | One link per page to `/cv.pdf`, with the file's type and size in its name, and the "англійською" tag on Ukrainian pages. It downloads the file under the Owner's name and never replaces the page. Absent, with no trace, without a published CV. In Preview it downloads the Owner-only file of the saved version. |
| Featured platform | Homepage (Launch) | One to three Projects the Owner selects and orders in the Profile editor (story 14.3), independent of chronology; no separate featured-project management. An ordered list under an `h2`; each platform's title is an `h3`. Each shows its Project's current published version in the Project's own Locale: an English-only one on a Ukrainian page has `lang="en"` and the "англійською" tag, whatever the Profile's Locales. The index numeral and the wire are decorative. Ports: the first three ADRs by number; the meta line gives the total. CTA: "Read case study" only when the featured Project has a Case Study, otherwise "View project"; its accessible name adds the title ("Read case study — ‹title›"). The title links to the same Project page. With nothing featured there is no heading and no placeholder. |
| ADR decision plate | Public ADR (Launch) | Decision is the one framed section; Context, Alternatives considered, Consequences follow the fixed order. No status field. |
| ADR sibling nav | End of every Public ADR (Launch) | Back to the parent by title; previous/next sibling ADRs by title, ordered by id, with the place in the list, "n of m". The three slots are always there, in that order; without a sibling in a direction, its slot keeps its label with a muted "—", as plain text (Owner, 2026-12-22). |
| External marker | Evidence links to other sites (Launch) | External links open in a new tab (2026-12-16). Marker visible; "(external site)" and "(opens in a new tab)" in the accessible name. Evidence on the public site's own origin is an internal link: the same tab (a new one from Preview), no marker (2026-12-31). |
| Footer | Every page | Contact links directly; then, muted, the accessibility statement (story 19.2) and Admin; "How this site is built" (Launch). Every link a 32px target (Owner, 2026-12-31). |
| Focus ring | Everything interactive | Always visible on keyboard focus, never obscured by sticky bars (2.4.11). |
| Tick scale | Edges, bands, bay | Decorative, `aria-hidden`, never carries information. |
| Button | Public CTA; CMS | Real buttons for actions, links for navigation. One primary per view. Destructive style appears only on CMS dialog confirm buttons. |

### CMS

| Component | Where | Behavioral rules |
|---|---|---|
| Date pickers | ADR date, Project and experience periods | A button that names the field and the chosen date opens a modal popover, focus on the chosen day or month (today without one). Tab goes round inside it: the step back, the title (which opens the months, then the years), the step on, the grid as one stop, [Clear date]. In the grid the arrows move by one and by a row; among days, Home and End go to the week's ends and Page Up and Page Down to the next month. Enter or Space chooses and closes; Escape or a press outside closes without a change; focus returns to the button (story 19.2). |
| CMS nav | Every CMS page | `nav` labelled "CMS"; current item `aria-current="page"`. Desktop left column; mobile top bar + Menu (keyboard, disclosure rules). Sign out always present. The Theme switch ("Dark theme") comes before Sign out: a row in the column, an icon button in the top bar and, while the column is hidden, under [Show navigation] in the left gutter; one is exposed at a time. Sign-in shows the CMS theme and has the same switch at the top right of its plate, at both steps (Owner, 2026-12-22, replacing "no switch" of story 17.1); it keeps what is typed. |
| List table | Per-type lists | Columns: Title (link to editor), State, Ukrainian (Launch), Last saved. Sorted by last saved first. No filters. In a list narrower than 900px rows stack as labelled pairs instead of scrolling horizontally. Ukrainian (story 18.2, D4) describes the content the row shows: with Pending Changes it says so, never the published page; the title stays the one link to the editor, and it covers its row (story 20.3): a press anywhere in the row opens the editor, with one tab stop. |
| State chip | Lists, Linked content | Shows the Content State in words, never colour-only, using the exact PRD name; the chip may wrap. A visibility or removal status appears as a second chip next to the Content State, never in its place. Lists show the second chip for every status except Live, which appears in the state block only; every Unpublished item shows its removal status, Removal check passed included (Owner, 2026-12-24). |
| State explainer | Above every list | "What the states mean" disclosure listing each Content State, visibility status and removal status with its one-line explanation. |
| State block | Item header | The single status source for the item: Content State + explanation; the visibility status (Published items) or removal status (Unpublished items) beside it with its explanation; on Live, the live link; on Not yet deployed or Deployment failed, the explanation and [Rebuild site]; on Removal failed, the link to the emergency takedown procedure; [Discard changes] when Pending Changes exist; while the visibility status is read (on arrival, and after Publish until the read answers), a placeholder chip as wide as "Live" (an ellipsis, hidden from assistive tech) and the line "Checking the public site for the published version…" hold its places, so Live arrives without moving anything and the other statuses only add their extra lines and [Rebuild site] below; the editor stays usable meanwhile, and neither the placeholder nor the first answer is announced (refinement 2026-12-21); the Ukrainian translation line (story 18.2, D8), which names the version it describes, follows unsaved edits at once and, with gaps, is a disclosure (`aria-expanded`) of links: each opens the field's card, shows its Ukrainian input and focuses it; and the NDA line (story 16.1): when the checklist was confirmed for the published version and, with Pending Changes, "Not confirmed yet for your pending changes". Updated in place, but not itself a live region (see live-region policy). No toasts anywhere. |
| Section navigation | Project and Profile editors | Lists the sections the form has now, in page order ("Overview", "Case study", "Key decisions", "Evidence", "Public ADRs", "Details"; "Overview", "Contact", "Featured projects", "Experience", "Skills", "Education"); absent on other pages. A `nav` "On this page" in the nav column; with the column hidden or below 1280px a "Jump to section" button opens the same list (focus starts on the current section; Escape closes and returns focus to the button). The section being read is `aria-current="location"`: the last one past a line at 30% of the viewport, which moves to the bottom over the last half viewport, so the short closing sections each get their turn; after a jump, the target until the next scroll. A jump is instant, clears the sticky bar and moves focus to the section, so Tab goes on inside it. It never changes the URL, the history, the form or which cards are open. On touch the action bar, and the button with it, is out of the way while a text field has focus. |
| Action bar | Editor | Region "Editor actions". Save, Preview, Publish / Publish changes. Desktop: top under the header; mobile: bottom. Signal on the current primary only: Save while there are unsaved changes, Publish once saved. With unsaved changes, Publish offers [Save and review publish] / [Cancel] and never publishes unsaved local edits (FR-29). Buttons keep their height, padding and one-line labels at every width (refinement 2026-12-21): when the status and the buttons do not fit on one row, the status takes a row above them (below 640px the bar has two rows in every state instead: the section button, the status or the reason, and Save, then Preview and Publish; refinement 2026-12-22); when the buttons alone do not fit, whole buttons wrap, in order and right-aligned; nothing overflows. Tab follows the order the bar shows at that width. Sticky only within the sticky-chrome budget; not sticky on touch devices while a text field has focus. Save never publishes. |
| Field | Editor | Label, "Required"/"Optional", tier tag, hint, input, error, in that order. The input's `aria-describedby` includes requirement and tier ("Required to publish · Translate (Tier-1)") and the error. Native `required` is never used (Save accepts incomplete Drafts); `aria-required="true"` only on publish-required fields. Errors are text, associated and announced (FR-26). Save-time validation has two tiers: a format, size, unsafe-value or disallowed rich-text error, or a missing Case Study Class (FR-9), blocks the Save, so nothing is saved and every local edit stays; a missing required field never blocks Save and is checked at Publish. Rich-text fields: Tab and Shift+Tab always leave the field (from a selected image, Tab stops at its alignment buttons first; Media field); the toolbar is a labelled toolbar of named buttons with `aria-pressed`; the editable area carries the same label, description and `lang` as a plain field; authored subheadings map to the level directly below the section heading they render under. |
| EN/УКР field pair | Localized fields | Side by side from `{spacing.bp-wide}`, stacked below; chosen over tabs so missing translations stay visible. `lang="uk"` goes on the Ukrainian input and the "УКР" token only, never on a wrapper that also holds English UI text. |
| Checkbox | NDA-Sensitive Content flag, NDA checklist (Launch) | Native checkbox semantics, full-row target. A locked value ("Always NDA-sensitive — set by the Commercial Evidence Label") is shown as status text, not as a disabled control. On a Project changed from Commercial to Personal, the flag becomes editable but stays checked until the Owner changes it. |
| Slug field | Editors of items with public URLs (Launch) | Shows the full public URL. On published items, notes that the old URL will redirect after Publish (FR-4). Format errors follow the Save validation rules. |
| Employer Disclosure field | Experience Entry editor (Launch) | Radio group Named / Anonymized (FR-5). When Anonymized, a neutral descriptor is required, with a one-line consequence. Separate from the NDA-Sensitive Content checkbox. |
| Media field | Every rich-text editor (story 15.1) | One image capability for every rich-text field, no Media page (Owner D4). The toolbar's Image button opens a modal dialog (full-screen sheet below 720px; focus starts on its title). **Pick:** upload a file, or choose an uploaded image (newest first, with file name and size). **Settings of this placement:** an explicit choice, meaningful (alt text in the field's language, required to publish, not to save) or decorative (no alt text, FR-33); the Illustrative label, not offered for a decorative image, which carries no information to label; its width, 10 to 100% of the content column in steps of 5 (100%, the default, is the image's own size up to the column; never larger than it is); its alignment, Left (default), Center or Right, as a block of its own: text never flows around it (Owner refinement 2026-12-23). EN and УКР use one asset, uploaded once, each placement with its own settings. [Add image] puts it below the current block (in place of an empty paragraph), never inside a list; the caret goes to the text after it. **In the text** (Owner refinement 2026-12-23) an image looks as it will on the page: its width, side and Illustrative label, and nothing about the file. The one thing added is "Alt text missing", because it blocks Publish; the rest is in the dialog, and a screen reader hears the alt text as the image's name. A single click or tap on the image selects it and opens its settings with [Save image] and [Remove image]; by keyboard the arrow keys select it, then Enter or the Image button opens them (Shift+Enter starts a paragraph beside it). The empty space beside a narrow image, a drag and a press with a modifier key only select. **By touch** (Owner refinement 2026-12-23, after the staging pass) an image is only an image: no selection frame, handles or buttons. A tap on it opens the dialog, which has every setting, width and alignment included; a scroll or a long press that starts on it opens and selects nothing, a tap beside it does nothing, and closing the dialog leaves the text unfocused, so no on-screen keyboard appears. This follows the last input, not the device or its width: a mouse, a pen or a key brings the rest back at once. **Resizing** (mouse and pen): hovered or selected, the image shows a handle on each side it can grow to: the right one when it stands on the left, the left one on the right, both when centred. Dragging one keeps the proportions, moves in the same 5% steps, never opens the dialog and is one undo step. The dialog's Width slider does the same, by keyboard and touch too, so dragging is never the only way. **Aligning:** with the handles, three buttons (Align left, Center, Align right) show in the image's top right corner; one press aligns it at once, as one undo step, without the dialog. An image narrower than 176px has no room for them; the dialog's Alignment is always there. By keyboard, Tab goes from the selected image to these buttons, the arrow keys move between them, Enter or Space presses one, Escape goes back to the text and another Tab leaves the field; anywhere else in the text Tab leaves the field at once. Undo, cut and paste work on it; pasted or dropped pictures and files are ignored. However the dialog closes, focus returns to the text. **Upload:** rejected files name the allowed types and limits (JPEG, PNG or WebP, up to 10 MB and 40 megapixels). A native progress bar labelled with the file name plus the percentage as text, then "Processing" while the server works, with [Cancel upload]; start, completion and cancel are announced in the dialog's polite status region, never every step. A failure says why, states the file was not added and offers [Try again] / [Choose another file]; focus moves to it, which announces it. One upload runs at a time; a second is refused with a retry time. A session that expired closes the dialog and shows the session banner; the text is kept. A field that holds only an image is kept by Save; Publish asks for text. **Deleting** (story 20.3; Owner, 2026-12-30): in the corner of each uploaded image's card, a trash button when nothing uses it, otherwise a lock that is no control and is read as "In use": a saved draft, a published version, the last public version of an unpublished Project, or this editor's text as it is now, saved or not, in either language. |
| CV field (story 20.3) | Profile editor, after Contact | One optional PDF for both languages, up to 5 MB: [Choose a PDF], then its name and size with [Download], [Replace] and [Remove]. A chosen or removed file is an unsaved change like any other: it follows Save, Discard, conflicts and the leave protection. Always beside it, before anything is chosen: anyone can download and copy it once published; what to check (phone number, home address, client names, the file's own properties), because the CMS does not check the PDF for personal or confidential information; and that old copies may remain in caches. The field is one portrait card, as large as the page it shows, that keeps its size (Owner, 2026-12-30): empty, all of it is the button that asks for a file; then the file's first page, its actions as icon buttons over the corner ("Download CV", "Replace CV", "Remove CV", with tooltips), its name and size below. The page is a still picture, drawn once in the CMS, so zooming and scrolling never change it; it is hidden from assistive tech and no stop of the Tab key, and a file that cannot be drawn shows a document icon and a line of text instead. A file stays in view until its replacement is stored and its page is drawn, and the empty area until a first file's is, so no empty or dark viewer shows between them; a cancelled or failed upload changes nothing. A file under 1 MB shows no progress, unless its upload takes longer than two seconds (Owner, 2026-12-30). Upload progress, cancel and failure are the Media field's. |
| Linked content | Parent editors (Launch) | Children with state and link; "New case study for this project". |
| Item actions | End of editor | Unpublish and Delete as neutral buttons, each with a one-line consequence, separate from authoring actions; error style only on the dialog's confirm button. Unavailable actions use `aria-disabled="true"`, stay focusable and are linked to their reason with `aria-describedby`. Not shown for Singletons. |
| Error summary | Top of editor after a failed Save or Publish validation | "Fix N fields before publishing" (Publish) or the Save summary (Draft copy) when more than one field fails; a single Save error shows on its field only. Focus moves to the summary. Each link moves focus into its input (not only the scroll position) and scrolls so label and error clear the sticky bars; a field in a collapsed card or a hidden Locale is revealed first (its card opens, closing the section's open card; its Locale is shown). Re-rendered on each attempt; between attempts it follows the edits (see [Validation](#validation-cms-standard)): each fixed field leaves it and the count updates at once; removed once nothing is left to fix. The missing-Case-Study-Class Save block uses the same pattern. |
| Repeatable entries | Every repeatable entity of an editor (Profile Experience, Skills groups, Education; later Case Study sections, ADRs and the like) | Each entry is a collapsible card (`EntityCard`): header always shown with the six-dot drag handle, a heading holding the disclosure button (`aria-expanded`, chevron, the entry's title or "Untitled ‹thing›"), a one-line summary of what the entry stands for (Experience: employer as the public site names it · period; Skills group: number of skills; Education: qualification · period; missing parts named), the error count and the entry's actions (Reorder menu, [Remove]). Cards load collapsed; each section has at most one open card, independently of other sections; the open card's toggle closes it; [Add] opens the new card (closing the open one) and focuses its first field. Collapsing keeps every value, rich-text history and Locale choice (the body stays mounted, `hidden`). Expansion, errors and every association are keyed by the entry's stable id, never its position. |
| Featured projects | Profile editor, after Contact (story 14.3) | The one to three published Projects the Homepage shows, in its order. A row is a reference, not an entry card: handle, the Project's latest saved title, its Content State, the Reorder menu and [Remove]. [Add project] is a menu of the published Projects (Pending Changes or not) not chosen yet; focus returns to it after a choice. At three, or with nothing to offer, it is visibly unavailable with the reason beside it. After a move, focus stays on the row's Reorder button, whose name gives the new place; after a removal it goes to a neighbouring row, else to [Add project]. The selection follows the Profile's Save, Preview, Publish and Discard. A Project that is not published shows its state and "Publish this project or remove it." as a warning; Save accepts it, Preview is unavailable as a whole with that reason, and Publish refuses it on its row. When the Project list cannot be read, an alert with [Try again] says so, the rows keep their places, and everything else, Save included, still works. |
| Reorder by dragging | Every reorderable list (cards; nested items such as a group's skills) | Drag starts only from the six-dot handle, with mouse, pen or touch; the handle alone takes touch moves (`touch-action: none`), so typing, selecting and scrolling elsewhere are untouched. While dragging: a compact preview (grip and name) follows the pointer, the item stays in place dimmed, a line marks where it lands; Escape or a cancelled pointer drops it back; nothing animates. A nested list drags within its own parent only and never starts the parent's drag. The drop is the same edit as the Reorder menu, which stays the keyboard, screen-reader and single-pointer path (WCAG 2.5.7); the handle is pointer-only and hidden from assistive tech. The Owner's order is the editing order only: public sort rules (Experience newest first) are unchanged. |
| Banner | Editor | In-page, persistent until resolved: stale-write conflict (see [Stale-write conflict](#stale-write-conflict)), parent not live ("Parent ‹type› is ‹state›. Publish it first."). Never auto-dismisses. Banners that appear without user action are announced; banners present at page load are not. Session expiry is a dialog, not a banner. |
| Dialog | Confirmations, leave warning, blocked operations | See [Dialogs](#interaction-primitives). Title names action + item; plain consequence text referenced by `aria-describedby`. |
| Publish Review | Publish | One contextual dialog (full-screen sheet on mobile; scrollable) showing only applicable sections, in order: what will happen (for a Commercial Case Study, including the Commercial statement as it will appear); Ukrainian incomplete warning (FR-18, story 18.2): what the public site will do, as part of the dialog's description, and the name of every missing field of the saved version; NDA-safe Publishing Checklist (FR-36). The warning asks for no extra confirmation and never blocks (D1); the API does not require it (D2). An item whose NDA status cannot be verified shows only that reason, and its confirm button is `aria-disabled` (story 16.1). Confirm button: "Publish project" / "Publish changes", or "Publish with English fallback" when FR-18 applies. While the synchronous request runs, the confirm button reads "Publishing…" and is `aria-disabled`; the dialog then closes on success, or stays open with the refusal reason on a refusal. Cancel changes nothing. Built as one shell from the MVP so Launch adds sections without rework. |
| NDA checklist | Publish Review when the API says the saved version needs it (story 16.1) | Fieldset with the 8 FR-36 items verbatim as 8 separate checkboxes, unchecked at the start of every review, no "Check all", bound to the exact Published Revision and checklist version it authorizes. Full-row targets ≥ `{spacing.target}`. The confirm button is `aria-disabled` in the disabled style until all 8 are confirmed, and "N of 8 confirmed" describes it (Owner, 2026-12-23). "N of 8 confirmed" is the fieldset's only live text (polite, one short phrase per toggle). On an incomplete attempt every unconfirmed box gets `aria-invalid="true"` and `aria-describedby` pointing at the "Confirm all 8 items – N left" message, which exists in the DOM before it is filled. Confirmations survive an incomplete attempt and a temporary Publish failure while the same review stays open for the same saved version (D4, 2026-12-23); closing the dialog, another saved version, a 409 `nda_publish_blocked` or a Publish clears them. Never forced into a non-scrolling dialog. States that it does not replace PM/employer approval or legal obligations. |
| Preview bar | Top of Preview | In normal page flow above the public header, pushing the page down, never overlaying it; at 360 a status line, then a control row. Always CMS Dark tokens, whatever theme is previewed. [Back to editor]. Theme and Language toggle groups with `aria-pressed` (mobile: under "View options"; story 17.1), shown while a page is loading or shown. Every Preview opened from an editor starts in the CMS's current theme (Owner, 2026-12-22, story 14.2). From there the theme is the `theme` query parameter alone (none means Dark); it survives in-Preview links, ADR pages included, the previewed header's own Theme switch changes it, and it never reads or writes the CMS preference. Loading and failure messages follow the CMS theme. The document title stays "Portfolio CMS", as on every CMS page (story 8.8 D3, keeping story 8.3 D8); the bar is the persistent marker. Links leaving the item go to live public pages, without the bar. (The D5 code-version notice is removed, Simplification 2 and AD-13: no cross-commit parity claim and no notice.) **Failure (UX-H8):** if the page cannot be rendered, the bar stays, its status reads "PREVIEW · Not live · Could not render", and the page area shows only the failure message with its reason, [Try again] and [Back to editor]; never a partial or broken render. Focus moves to the failure message heading. |
| Session list | Account security (MVP) | Table of active sessions: device and browser, signed in, last active, "This session" marker in text. [Sign out everywhere] ends every session, including this one, after a labelled confirmation, and lands on sign-in. |

## State Patterns

### Public site

| Surface | State | Treatment |
|---|---|---|
| Any page | Cold load, slow network, enhancements blocked | Name, title, nav, contact and content render as text; effects only enhance (NFR-PE-1). Nothing waits for animation. |
| Any page | Reduced motion | M1 and the hover ease instant, anchor jumps instant; identity complete. |
| Any page | Direct deep link | Complete content, persistent header and a route to related content via the level nav and Related records (FR-4). Deep pages do not repeat the Homepage introduction (FR-2). |
| Header | Contact open / Menu open / compact sticky | See Component Patterns. Expanded state exposed via `aria-expanded`. |
| Homepage | Readout data thin | Simpler truthful presentation instead of a timeline. |
| Homepage | Technical MVP | See Page compositions (static Homepage). |
| Work | No published Projects | [ASSUMPTION] Staging-only state; a one-line plain notice (Draft copy), never placeholder rows. |
| Project | No Case Study / no ADRs | Related records list the ADRs when there are any; without ADRs they are absent. |
| Case Study | Sections missing | No rail or TOC station, no empty heading (LR-3, FR-15). |
| Case Study | No evidence rows | No evidence board. |
| Case Study | Decision without ADR | "No ADR" plain text. |
| Case Study | Commercial | Evidence Label chip (Commercial) + statement note under the title. |
| Case Study, ADR | Ukrainian UI | Tier-1 intro in Ukrainian; Tier-2 boundary; ADR is entirely Tier-2 with the indicator at the top of content. |
| Any item | Ukrainian requested, Tier-1 missing | English Fallback with the whole-item notice; never empty fields (FR-15). MVP on staging (FR-15); in production only for content updated after Launch, never on initial launch content (LR-1). |
| Profile | No Education entries | No Education section, no placeholder (FR-7). |
| Profile, readout, metadata | Anonymized employer | Neutral descriptor everywhere, including the readout timeline, metadata and previews (FR-5). |
| Not-found | Non-existent, Draft, Unpublished, any locale | Not-found response and page, never draft content (FR-4, FR-31). Composition in Page compositions; copy in Draft copy. |
| Theme | First visit / remembered / hard reload | System setting first; remembered choice wins; never the wrong theme first (FR-38). |
| Locale | No-locale URL / explicit URL / browser language | Remembered choice, else English; explicit URL beats stored preference; never redirect or prompt on browser language (FR-12). |

### Content States

Content States keep the PRD names (glossary). The CMS shows the label and the explanation in the editor and in the list's state explainer. **The Content State is always visible; visibility and removal statuses are additive.**

| PRD Content State | Displayed label | Explanation |
|---|---|---|
| Draft | Draft | "Never published. Only you can see it." |
| Published | Published | "Your saved version is the published version. The status beside it says whether the public site shows it yet." |
| Published with Pending Changes | Published with Pending Changes | "Published, but your saved edits are not published yet." |
| Unpublished | Unpublished | "Withdrawn in the CMS. Cached copies can stay public for up to about two weeks. Kept so you can publish again." |

Unpublished exists only where Unpublish ships (MVP-cuttable; Launch Must). Transitions follow the PRD Content State Transitions table as amended on 2026-11-07 (Publish and Unpublish are each one step; the public site follows afterwards). Delete is available for Draft and Unpublished items only; Singletons have no Unpublish or Delete; a stale write is a conflict, never last-write-wins.

### Publication visibility and removal statuses

Statuses, **not** Content States, derived from the version the public site actually serves plus the deployment's progress (architecture AD-11, rewritten 2026-12-09); nothing here is a queue or an operation to manage. Each is shown next to the Content State, never instead of it, always as words (never colour alone).

**Publication visibility** (Published and Published with Pending Changes items; it describes the published revision, never the Pending Changes):

| Status | Shown when | Explanation (Draft copy) | Actions | Announced |
|---|---|---|---|---|
| Deploying | A site deployment started after this Publish is queued or running | "Your published revision is saved. The public site still shows the previous version until the deployment finishes." | none needed | Polite, when it appears after an action |
| Live | The public site serves this version or a later one | "Live · published ‹date time› · View live page" | View live page | Polite ("Live"), when it changes while the item is open |
| Not yet deployed | The public site serves an older version and no deployment started after this Publish (the request to start one failed or was never made) | "Your published revision is saved, but no site deployment has started. The public site still shows the previous version." | [Rebuild site] | Polite |
| Deployment failed | The deployment started after this Publish failed | "The site deployment failed. The public site still shows the previous version and your published revision is kept." + link to the failed run | [Rebuild site] | Assertive |
| Status unavailable | Neither the public site's version nor the deployment status can be read | "The CMS cannot check the public site right now." Never shown as failed, never as Live | none | Polite |

[Rebuild site] deploys the current published content of the whole site and changes no content; it never needs content to be re-entered.

**Removal** (Unpublished items, Launch):

| Status | Shown when | Explanation (Draft copy) | Actions | Announced |
|---|---|---|---|---|
| Removal requested — still publicly reachable | From the Unpublish until a check from outside finds every address gone | By reason, below | By reason, below | Polite |
| Removal check passed ‹date› | The API asked every public address (both locales, ADR pages, their data files, images no live item uses), plain and past the cache, and got not-found twice in a row | "Every checked address returned not-found on ‹date time›, asked from one place. Elsewhere, cached copies can stay public for up to about two weeks." | none | Polite |
| Removal failed — act now | The deployment failed or could not be started, or the check found an address that still answers | By reason, below | Link to the emergency takedown procedure; [Rebuild site]; [Check again] after a check | Assertive |

The reason says what happened and what the Owner has to do (Draft copy, `lib/removal-flow.ts`; story 12.1):

| Status | Reason | Says | Action |
|---|---|---|---|
| Requested | Deployment queued or running | Still reachable; keep this page open in the foreground, the check runs only while it is | none needed |
| Requested | Deployment not started, or its start is unknown | Nothing has confirmed that the pages are gone (also after a database restore), or they may still be reachable; press Rebuild site, the check follows it | [Rebuild site] |
| Requested | Deployment's state cannot be read | May still be reachable; look at GitHub if it stays | none |
| Requested | Deployment finished, check due | Nothing has confirmed yet that the pages are gone. The page sends the check once by itself; if it does not start, press Check again | [Check again] |
| Requested | Check without a clear answer | When, and why (server error, no answer, refused by Cloudflare, unknown answer, version not confirmed, out of time); nothing is checked again on its own | [Check again] |
| Failed | The last deployment failed or was refused | Nothing has confirmed that the pages are gone; takedown procedure now, or Rebuild site, the check follows it | [Rebuild site], the failed run |
| Failed | Old copies in Cloudflare's cache | When; takedown if urgent; otherwise up to about two weeks, which Rebuild site does not shorten; nothing is checked again on its own | [Check again], [Rebuild site] |
| Failed | Pages still public | When; takedown procedure now, or Rebuild site | [Check again], [Rebuild site] |

While a check runs, the button reads "Checking…" and the line beside it says that it takes up to about a minute. A check that could not run, or whose answer was lost, says so. A page follows a removal for 15 minutes from its opening or the Owner's last action, and again when the Owner comes back to it; after that the editor and the Projects list say that they have stopped and ask for a reload. Statuses are read, and a due check is sent, by the Projects list, the Project editor and the Profile editor, while they are in the foreground. Otherwise nothing is checked, and no e-mail is sent.

Rules:
- **No success before Live.** A successful Publish never shows "Live" or a success message until the public site serves the version (FR-29).
- **Honest uncertainty.** "Status unavailable" is never "failed" and never "Live". "Removal requested" never claims the pages are gone.
- **Status changes are announced, never move focus.** A status that changes without user action is announced through the editor's status region (assertive only for failures) and updates the state block in place.
- **After an Owner action, focus moves to the state block:** after Publish, Unpublish or Rebuild site, focus moves to the state block's status text (`tabindex="-1"`).
- **Where shown:** state block (full text and actions), lists (second chip).

Transitions: Publish and Unpublish are synchronous (one request, one result). Rebuild site acts on the whole public site and changes no content.

#### State × action matrix

`✓` available · `✗ reason` unavailable, focusable, with its visible reason · `—` hidden. Reason wording is in Voice and Tone and Draft copy.

| State | Save | Preview | Publish | Discard | Unpublish | Delete |
|---|---|---|---|---|---|---|
| Draft | ✓ | ✓ | ✓ "Publish" | — | — | ✓ (confirmed; blocked while linked, Launch) |
| Published | ✓ (creates Pending Changes) | ✗ already published; View live page (once Live) | ✗ nothing to publish | — | ✓ (confirmed; blocked by references, Launch) | ✗ "To delete, unpublish first." |
| Published with Pending Changes | ✓ | ✓ | ✓ "Publish changes" | ✓ in the state block (confirmed) | ✓ (Pending Changes become the current content) | ✗ "To delete, unpublish first." |
| Unpublished | ✓ (updates directly) | ✓ | ✓ (reuses its URLs, FR-4) | — | — | ✓ once its removal check has passed (confirmed; blocked while linked); until then ✗ "To delete, its removal check must have passed first." (Owner, 2026-12-24) |
| Any visibility or removal status | as its Content State | as its Content State | as its Content State (Publish is synchronous; nothing is in flight) | as its Content State | as its Content State | as its Content State |
| Singleton (any state) | as its Content State | as its Content State | as its Content State | as its Content State | — | — |

Only Delete waits for a status, the passed removal check: Save, Preview, Publish and Discard stay available while the public site updates or a removal is pending. Unpublish keeps unsaved edits on the page; Delete says that they are lost, then opens the Projects list. [Rebuild site] lives in the state block, not the action bar.

Any state with unsaved editor changes: Preview offers [Save and preview] / [Cancel]; Publish offers [Save and review publish] / [Cancel].

**Publish gate order:** (1) unsaved changes → the Save offer above; (2) validation: required English fields and formats (FR-26) → error summary, nothing opens; (3) Publish Review with only its applicable sections; (4) one synchronous Publish request. Its result is one of: **published** (Content State updates, the publication status shows, focus to the state block); **refused** with nothing changed and content kept: readiness errors → error summary, a checklist that was not accepted → refusal message in the Publish Review, a stale write → [stale-write conflict](#stale-write-conflict); or **unknown** after a lost connection: the editor re-reads the item (there are no unsaved edits at this point) and shows its actual state, never a guessed success or failure ([ASSUMPTION] re-read behaviour). Every Publish of NDA-Sensitive Content, including a republish from Unpublished, starts a fresh, unchecked checklist (FR-37); Rebuild site never asks for it again for the same revision.

### Stale-write conflict

One conflict pattern for every rejected write (Save, Publish, Discard, Unpublish) whose item changed since the editor loaded it. The server gives one of five reasons: **saved elsewhere**, **published**, **discarded**, **unpublished**, **restored from a backup** (AD-5 `restored`).

- **Keep local edits:** nothing typed is cleared, replaced or reloaded while the editor has unsaved edits.
- **Never auto-retry:** the editor never resends with the new version on its own.
- **Banner:** persistent `error` banner, announced when it appears, stating the reason and when, in plain words (Draft copy per reason); focus moves to the banner heading.
- **Inspect and copy:** the local edits stay visible in their fields; [Copy my changes] copies every changed field as plain text labelled by field name, and announces "Your changes are copied." No diff or merge view.
- **Explicit choice:** [Keep my version] writes the local edits over the current version after a confirmation naming the consequence (for discarded or unpublished, it creates new Pending Changes or updates the Unpublished item; a discarded draft is never brought back silently); [Load the saved version] replaces the local edits with the current version after a confirmation that the local edits will be lost. Cancel on either confirmation leaves everything as it was.
- **No unsaved edits:** the editor reloads the item silently and the banner says what changed ("Conflict: no unsaved edits", Draft copy); no choice is needed.
- **After re-authentication:** the interrupted Save is retried once with the version it started from; if that version is stale, this conflict appears.

### Authentication surfaces

MVP (FR-20 to FR-23, FR-27), rewritten 2026-12-09 (architecture AD-14). Method: password, then a 6-digit authenticator code (TOTP) or a single-use backup code. Setting up the authenticator, rotating backup codes, resetting the password and signing out every session are done with the admin command-line tool, outside the CMS.

| Flow | Steps | Ends in |
|---|---|---|
| Sign-in | Username and password → authenticator code, or "Use a backup code" → backup code | The requested page; a backup code gives an ordinary session |
| Sign out | Nav "Sign out" | Sign-in |
| Session expired | Any request after the fixed 12-hour lifetime → a persistent banner "Your session has expired. Sign in again in a new tab, then Save." The page and its unsaved edits stay | After signing in, [Save] sends the interrupted Save with its original version |

### CMS

| Surface | State | Treatment |
|---|---|---|
| Sign-in | Failure (any credential or factor) | One generic message that never reveals which factor or credential was wrong (FR-20). The username is kept. |
| Sign-in | Second factor: code expired | Says so in text (Draft copy); no time limit beyond the code's own validity. |
| Sign-in | Throttled or temporarily blocked (FR-21) | Says when the Owner can try again, without revealing which factor was wrong. Thresholds: OQ-4. |
| Sign-in | Backup code (FR-23) | "Use a backup code" at the second step: one input for the code; a used or wrong code gets the generic failure message. A backup code gives an ordinary session. |
| Sign-in | Signed-out request to a CMS page | After sign-in, return to the requested page. |
| Session | Expired | Persistent `error` banner, announced: "Your session has expired. Sign in again in a new tab, then Save." The page and its unsaved edits stay while the browser context exists; no redirect. After sign-in, Save sends the interrupted Save with its original version; a stale version shows the conflict banner (FR-27). |
| List | Empty | [ASSUMPTION] One line naming the type and a "New ‹type›" action (Draft copy). |
| Editor | New / Draft | State block: Draft + explanation. |
| Editor | Unsaved | "Unsaved changes" beside Save + bullet in the document title; Publish offers [Save and review publish]. Leaving → dialog; closing the browser → native warning (FR-25). |
| Editor | Saving | [ASSUMPTION] Save shows a text busy state until the result is known ("Saving…", Draft copy). |
| Editor | Saved | "Saved HH:MM", announced politely. |
| Editor | Save failed | "Could not save. Your changes are still here." + [Try again]; announced as an alert. |
| Editor | Save validation failed (FR-26) | The Save is refused and nothing is saved; content is always kept. Format, size, unsafe-value and disallowed rich-text errors (URL, Slug and similar) show on their fields; with more than one, the error summary "Not saved. Fix N fields. Your content is kept." takes focus. The Save status keeps "Unsaved changes". A missing Case Study Class blocks Save with the same pattern. Missing required fields never block Save; incomplete Drafts still save. |
| Editor | Stale-write conflict (412) | See [Stale-write conflict](#stale-write-conflict): reason, local edits kept, no automatic retry, Copy my changes, explicit choice; silent reload only without unsaved edits. |
| Editor | Publish validation failed | Error summary, focus moves to it, errors associated with fields. Missing required English fields always block (FR-26). |
| Editor | Deploying → Live | After a successful Publish the state block shows the new Content State and the publication status; it moves to Live only when the public site serves the version, with a link to the live page (FR-29). |
| Editor | Not yet deployed / Status unavailable | Per [Publication visibility and removal statuses](#publication-visibility-and-removal-statuses); Not yet deployed offers [Rebuild site]. |
| Editor, list | Deployment failed | Shown next to the Content State on both until the public site serves the version: the failed run, the previous version still served, the published revision kept, [Rebuild site]. |
| Editor | Publish refused | Nothing changed, content kept. Readiness errors → error summary; a checklist that was not accepted → refusal message in the Publish Review; stale write → conflict banner; lost connection → the item is re-read and its actual state shown. |
| Editor | Pending Changes | Explanation + [Discard changes] in the state block; Publish changes in the action bar. |
| Editor | Unpublish/Delete blocked (Launch) | Info dialog naming each referencing item with [Open]; "Nothing was changed"; never cascades (FR-31, FR-32). |
| Editor | Unpublished: removal statuses | Removal requested → Removal check passed ‹date›, or Removal failed — act now with the emergency takedown link; [Check again] after a check that did not pass; announced per the status rules; Save, Preview and Publish stay available. |
| Preview | Unsaved edits | [Save and preview] / [Cancel]; Preview never shows unsaved local edits. |
| Preview | Fails to render (UX-H8) | Preview bar stays with "PREVIEW · Not live · Could not render"; the page area shows only the failure message with its reason, [Try again] and [Back to editor]; focus moves to the message heading. Saved content is unchanged; nothing partial is shown. |
| Publish Review | Incomplete checklist | The confirm button is disabled (`aria-disabled`, so it keeps focus). Activating it is a validation attempt, not a request: nothing is sent and no status changes; "Confirm all 8 items – N left"; focus moves to the first unconfirmed item. |
| Publish Review | Cancel | Nothing changes, nothing is recorded (FR-18, FR-36). |
| Publish Review | Publish refused after confirmation | Nothing is recorded. A temporary failure keeps the ticks while the review stays open; a 409 `nda_publish_blocked` clears them (D4). Nothing is sent again by itself. |
| Publish Review | Deployment fails after a successful Publish (Launch NDA) | The authorization stays bound to that revision and checklist version; [Rebuild site] needs no new confirmation (FR-37). |
| Image dialog | Rejected upload | Message naming allowed types and size. |
| Image dialog | Deleting an unused image (story 20.3) | A step of the same dialog with the picture, its name and what follows; focus on [Cancel], which goes back to the images with the focus on that [Delete]; Escape closes the whole dialog and deletes nothing. Done: "‹name› is deleted." in the status region, focus on the dialog's title. Refused because something uses the image now, or failed: the reason in the step, with focus. |
| Editor | Save or Publish refused for an image that was deleted elsewhere (story 20.3) | The field's error: "An image here is no longer available. Remove it, or choose another."; the image itself reads "This image is not available." in the text. Everything entered stays; after it is removed or replaced, Save works. |
| Profile editor | CV upload failed (story 20.3) | "Upload failed: ‹reason›. The CV did not change." with focus, [Try again] / [Choose another file]; the file chosen before stays. |
| Publish Review | The version has a CV (story 20.3) | A section after the Ukrainian warning: the file's name and size, what to check in it, and what caches can keep. It blocks nothing. |
| Image dialog | Uploading / upload failed (UX-H8) | Progress bar with file name and, while the file is sent, the real percentage as text; then "Processing ‹name›…" and "Uploaded" beside a full, still bar, because how far the server is nobody knows (Owner, 2026-12-30). The images below keep their place; start, completion and failure announced politely. Failure: reason, "The file was not added.", [Try again] / [Choose another file]; focus to the failure message. |

### Validation (CMS standard)

Owner-approved refinement, 2026-12-20. The default for every CMS form, current and future (Projects, Profile, sign-in; Case Studies, ADRs, Media and any later form or field, nested and repeatable ones included), without separate instructions. Shared code: `apps/cms/lib/live-errors.ts`.

- **No early errors.** Nothing is flagged while the Owner first fills a form. Errors appear only after the form's validation trigger: Save (the Save tier), Publish (the publish tier, which includes the Save tier), Sign in or Verify code. The tiers stay distinct; a missing required field never blocks Save.
- **After a failed attempt, the flagged fields are checked again on every change**, in the browser, with the same rules the attempt used, on the payload the next attempt would send (dependent rules included: a period's end is re-checked when its start changes). No request is sent while typing.
- **A field that becomes valid** loses its error at once: its message, its error edge, `aria-invalid`, its line in the error summary, its Locale switch marker and its card's count; every count updates. **A field still invalid** shows its current error, which may be another rule's. When nothing is left, the error summary disappears.
- **Edited fields and their dependent rules too** (refinement 2026-12-21): a field edited since the attempt, and each field whose rules depend on it, shows its current error at once, including a new one (choosing Named makes Employer name required; Anonymized, the neutral descriptor; a period's dates are re-checked together; a Project's Evidence label re-checks its NDA flag). A field neither flagged nor edited, such as an untouched newly added entry, shows nothing until the next attempt; a new entry's field counts as edited once it holds a value. The error summary appears whenever more than one problem stands, and disappears when none is left.
- **Server-only errors are never cleared by typing**: a 422 the browser cannot reproduce, a security refusal or a publication safety refusal (NDA, Anonymized names at the server) stays until the next attempt, whose answer replaces everything. The server's validation stays authoritative and mandatory.
- **Repeatable entries:** every card holding an error shows an `error` edge and "N fields to fix" in words, expanded or collapsed, several cards at once; the count is part of the toggle's description and is not a live region, so fixing fields does not announce each change. Errors stay on their entry through a reorder and leave with a removed entry. The one-open-card rule holds when several cards have errors.
- **Announcements:** the summary is announced by taking focus after an attempt, as before; dynamic updates are silent (no live regions on counts or field errors).

## Interaction Primitives

- **Keyboard first-class:** every control is reachable and operable by keyboard in reading order. Nothing depends on hover; touch and keyboard get the same functions.
- **Focus and sticky chrome:** focus is always visible (`{colors.focus}` ring) and never obscured (2.4.11). All sticky or fixed chrome together (header, compact header, action bar, Preview bar) never prevents reading or interacting with content at 320px, at 400% zoom or with the on-screen keyboard; 25% of the viewport height is the practical budget. When the height is insufficient, sticky is disabled and the controls sit in normal document flow (the action bar above and below the form). The action bar keeps its two rows at 320 and is not sticky on touch devices while a text field has focus. The Preview bar is in normal flow. Focus and scroll offsets come from the rendered dimensions, never from token heights; no brittle fixed-height assumptions under zoom or text spacing.
- **Disclosures** (Contact, Menu, State explainer, View options): a button with `aria-expanded`. View options opens in the flow of the Preview bar and covers nothing, so only its button and Escape close it (story 17.1). Non-modal overlay disclosures (Contact, Menu) close when focus moves outside the trigger/panel group or on an outside click; Escape closes them from anywhere; focus returns to the trigger only when focus was inside the disclosure. In DOM order the panel follows its trigger. Focused controls are never obscured by an open panel.
- **Dialogs** (CMS only): modal, focus trapped, background `inert`, Escape cancels, and so does a press outside the dialog (Owner refinement 2026-12-23): both do exactly what [Cancel] does, so neither closes a dialog while its request runs. The press must start and end outside, and one within half a second of the opening is ignored, as the second of a double click. Menus, pickers and popovers close on a press outside too. The page behind does not scroll, by wheel, key or finger, while the dialog scrolls inside; it keeps its place and its layout (a scrollbar's width stays reserved) and scrolls again when the last dialog is gone, however it closed (Owner refinement 2026-12-23; one shared hook, `lib/modal-dialog.ts`). Menus, tooltips and popovers never lock the page. Content-first dialogs (Publish Review, blocked-operation) put initial focus on the dialog title (`tabindex="-1"`); short destructive confirmations put it on Cancel. Height is capped to the available viewport with a scrolling content area. Mobile sheets offer an accessible Cancel near the top and at the bottom; there is no close icon. On cancel, focus returns to the trigger. After a successful action, focus moves to the resulting state block or another logical surviving element (list heading after Delete, state block after Discard or Publish), never to a removed element. One dialog at a time. [ASSUMPTION] No dialog opens on top of another; a confirmation inside Publish Review is its final button, not a second dialog.
- **Live regions:** each editor has one polite status region, present at page load, announcing short deltas only ("Saved 14:32", "Deploying", "Live", "Not yet deployed", "Deployment failed", "Removal requested", "Removal check passed", "Your changes are copied", upload start, completion and failure). The state block is updated but is not a live region. "Unsaved changes" is announced at most once per dirty cycle. Save failure, "Deployment failed" and "Removal failed — act now" use `role="alert"`; session expiry and the stale-write conflict use a banner that takes focus. Status changes that arrive without user action never move focus.
- **Unavailable controls:** `aria-disabled="true"`, still focusable, with the reason linked by `aria-describedby` and visible; a control with nothing to do (Save with no unsaved changes, [Add] with an empty input) is shown disabled (DESIGN.md "Interaction and layout conventions"). Locked values are status text, not disabled inputs.
- **Links:** links to other websites open in a new tab (`rel="noopener noreferrer"`, "(opens in a new tab)" in the accessible name, Owner Decision 2026-12-16, replacing "same tab everywhere"); internal links, in-page anchors, the Language Switch and `mailto:` keep the same tab. Real links for navigation, buttons for actions. Links in text are underlined.
- **Loading (CMS):** no indicator for a fast response; a delayed (200ms), centred, announced indicator for a slow one; no placeholder headings; the resolved page appears whole (DESIGN.md conventions).
- **Hover and touch:** hover-only styling only for hovering pointers; touch gets transient pressed feedback; persistent states never depend on either. Every enabled control answers hover and press, the same way for the same kind of control in both apps (DESIGN.md "Interactive states", story 17.2); a disabled one answers neither. Hover eases over 120ms (Motion); press, focus, disabled and selected change at once.
- **Programmatic focus:** focus moves for assistive tech after navigation, on opening a dialog and after Save on every input; the keyboard ring shows for keyboard use only.
- **CMS feedback:** persistent and in place (state block, banners, field errors). No toasts, no email or push notifications (FR-29).

### Motion (Professional Launch; the Technical MVP is M0 only)

| Tier | Duration | Used for | Reduced motion |
|---|---|---|---|
| M0 state | Immediate | Focus, pressed, disabled, selected, current station, a theme switch; the EN / УКР panes, validation, alerts, banners and drag and drop: feedback the Owner is waiting for, or content being compared | Unchanged |
| Hover ease | 120ms, on colour and on a drawn arrow's third of an em ahead (Owner, 2026-12-24) | Hover, in and out, on every control of both apps, the ADR connector's highlight included (Owner, 2026-12-24, story 17.2; hover was M0 until then). A pointer that hovers only | Instant |
| M1 micro | 160ms in, 120ms away; opacity, and a transform of a few pixels or 2%. The two header panels slide by their own height, 300ms in and 200ms away (Owner, 2026-12-30) | What opens and closes, in both apps (Owner, 2026-12-24): the table below. Also the CMS's two older functional transitions: the delayed loading fade (160ms) and hiding or showing the desktop nav (180ms slide) | Instant |
| M2 signature | — | Left out (Owner decision D2, 2026-12-24): the Homepage opens in its final state | — |

| What opens and closes (M1) | In | Away |
|---|---|---|
| Dialogs (CMS) | Fade, 0.98 → 1; the full-screen sheet fades and rises 8px instead. The backdrop fades | A fade only, in its place: nothing scales or moves, also when the page's scrollbar comes back (Owner, 2026-12-24), in Chromium. Safari and Firefox take a closed dialog off the top layer at once, so there it goes at once |
| Menus, listboxes, popovers (CMS) | Fade, 4px out of the trigger, from whichever side they open on | The same back |
| Tooltips (CMS) | Fade | Fade |
| Contact panel, header Menu (public) | Slides down from behind the header's lower edge, solid. It moves inside a window that stands still under that edge and clips, so no part of it is ever over the header, its line or its scale, and the page does not move (Owner, 2026-12-30) | The same back; at once in Firefox, and when the header changes its layout |
| Panels in the page's flow (CMS: entry cards, "What the states mean", View options) | Fade; the short ones also 4px down | At once: what is below moves up with the press, not after it |
| Compact header (public) | Slides in from above | The full header's row fades in, in the bar's place; the page never moves |

In: decelerating, `cubic-bezier(0.2, 0, 0, 1)`. Away: accelerating, `cubic-bezier(0.4, 0, 1, 1)`. One partial holds them (`@portfolio/public-ui/motion.scss`), in CSS alone.

**Only the paint lags.** What is closed is closed at once: its state, the focus it gives back, the page's scrolling; its last frames are `inert`, so a key or a press meanwhile goes to the page. It keeps the words it closed with. Reopened midway, it turns round where it is.

Hard rules: text and meaningful content never wait for animation; nothing animates when a page opens. **Banned:** scroll-triggered reveals, page transitions, continuous animation, animated backgrounds, parallax, scroll-jacking, glitch, layout-shifting animation, flashes (FR-39). No on-site motion toggle; no script-driven animation needed.

## Accessibility Floor

Behavioural. Visual contrast lives in `DESIGN.md → Colors`.

- **Target:** WCAG 2.2 AA on the public site in both themes and both locales, neither theme a reduced variant (FR-38, NFR-A11Y-1). The CMS meets 2.2 AA in its language (English) and in each of its two themes on its own. The MVP meets the NFR-A11Y-1 baseline; automated checks run in every CI build (NFR-A11Y-2).
- **Semantics and landmarks:** one `banner`, `main` and footer per page; CMS `nav` "CMS", `main`, region "Editor actions"; one H1 per page (the hero name on the Homepage); level nav as a breadcrumb `nav` + `ol` with `aria-current`; L-codes, wires, nodes, tick scales and the timeline bar are `aria-hidden`; evidence board is a real table; decisions are an ordered list. Every public page has a unique title in its locale; on client-side route changes focus moves to the new H1 and the title updates.
- **Names:** ADR ports include the ADR title; Evidence Label chips carry the hidden prefix; external links add "(external site)"; Language Switch names begin with the visible token; Theme switch uses a fixed name with `aria-pressed`. Every visually hidden or accessible-name string has a Ukrainian variant (Draft copy).
- **Language:** every page declares its locale; English parts inside a Ukrainian page declare `lang="en"` (3.1.2); the "УКР" token and Ukrainian CMS inputs carry `lang="uk"`, never their wrappers. Mixed-language accessible names are built from DOM text with `lang` spans, never from `aria-label`.
- **Forms:** visible labels, requirement and tier in words and in `aria-describedby`, errors identified in text, associated and announced (3.3.1, 3.3.3); the error summary takes focus; status messages per the live-region policy.
- **Authentication (3.3.8, 3.3.7; also the Architecture auth accessibility floor):** password managers and paste work on every field (`autocomplete="username"`, `current-password`, `one-time-code`); the one-time code is a single input that accepts paste; no CAPTCHA, puzzle or transcription test; the username is kept across the second factor, failures and re-authentication; an expired code says so; throttling says when to retry without revealing which factor. Authenticator setup never relies on the QR code alone: the setup key is copyable text. Backup codes are selectable text with copy and download, never an image. Recovery steps are announced ("Step N of 3") with focus on each step heading. The re-authentication and step-up dialogs follow the same rules and keep the page behind them intact.
- **Statuses (every new state):** visibility, removal, conflict, Preview failure and upload states are text in the state block, banner or message, never colour or icon alone; each change is announced per the live-region policy; after an Owner action focus moves to the resulting status text, after an automatic change focus stays put.
- **Redundant entry exception:** the NDA-safe Publishing Checklist resets on every review and for every saved version. This is a deliberate, security-essential exception under 3.3.7, to be noted in the accessibility statement.
- **Targets:** every control at least `{spacing.target}` (44px), including the mobile Language Switch and checklist rows; the public footer's links are 32px, above the 24px of WCAG 2.5.8.
- **Reflow, zoom and text spacing:** no loss at 320 CSS px (1.4.10), under browser zoom and with 1.4.12 spacing; every component height is a minimum, text containers never use `overflow: hidden`, the hero may break onto more lines, fluid sizes are rem-based; long Ukrainian values wrap, keys never wrap, nothing truncates; narrow tables stack with preserved semantics.
- **Motion:** per the motion table; no content flashes more than 3 times per second.
- **Timing:** sessions have a fixed 12-hour lifetime with no idle timeout (2026-12-09); on expiry the editor keeps unsaved content (FR-27). The fixed limit is evaluated against 2.2.1 Timing Adjustable in the Launch accessibility pass.
- **Bypass:** a skip link precedes the public header and the CMS nav (2.4.1).
- **Verification:** UJ-1 to UJ-5 per NFR-A11Y-3 before Launch. Token contrast is not proof of conformance.

## Localization & Language Availability

| Rule | Source |
|---|---|
| Tier-1 content (UI, navigation, Homepage, Profile, Project and Case Study intros) is complete in both locales at Launch; no English Fallback on launch content | FR-14, LR-1 |
| Tier-2 content (Case Study detailed body, Public ADRs) may be English-only; on a Case Study the boundary sits after Key outcomes | FR-14 |
| In the Ukrainian UI, interface and Tier-1 stay Ukrainian; only the Tier-2 part is English, behind the boundary indicator | FR-14 |
| Links from Ukrainian pages to English-only content carry the "англійською" tag at the originating link; Tier-2 rail/TOC stations carry "EN" | FR-14 |
| A whole item without Ukrainian Tier-1 renders as English Fallback with the notice; never empty fields, sections or keys. MVP on staging; in production only for content updated after Launch, never on initial launch content | FR-15, LR-1 |
| Metadata and link previews in the language actually shown | FR-16 |
| No browser-language redirect or prompt; English is the default | FR-12 |
| The CMS UI is English; content authoring is bilingual through EN/УКР pairs. The Translation Status Indicator (Launch; story 18.2, Owner 2026-12-24) appears in the Projects list's Ukrainian column and as one summary at the top of each editor, which opens a list of links to the missing fields; there are no per-section counts. It counts only the Tier-1 fields that keep the item out of Ukrainian (the rule behind the English Fallback: the required ones, and optional ones that have English text) and always names the version it describes: the completeness of Pending Changes or unsaved edits is never shown as the language availability of the published version | FR-17 |
| Publishing with missing Ukrainian Tier-1 (Launch, post-Launch updates) needs the warning and "Publish with English fallback"; missing English required fields always block | FR-18, FR-26 |

## Evidence & Disclosure

- **The chain:** Claim → Decision → ADR → Evidence is the structural spine of a Case Study. Decisions are structured (title, concise rationale, optional ADR link); the storage and authoring model is Architecture's.
- **Evidence Labels:** Commercial, Personal, Illustrative, always as text (FR-9). Project-level labels are Commercial or Personal; Illustrative marks diagrams, snippets and scenarios inside content; a Case Study's label is derived from its Case Study Class. (Confirmed by PRD FR-9 and PRD-H2, 2026-11-07: Commercial ⇒ NDA-sensitive and locked.)
- **Truthfulness:** readouts, timelines, outcomes, Project periods and evidence rows show only published, true data. No placeholders, invented labels, decorative metrics or empty links on any public page (LR-3).
- **Evidence Links:** public resources only (FR-10); validated (NFR-CI-2); a new tab with the External marker, except a page of this site.
- **Commercial work:** marked plainly with the Evidence Label chip (Commercial) and the statement note; no confidential code, screenshots or unapproved metrics; simplified original diagrams labelled Illustrative.
- **NDA-Sensitive Content (Launch):** a checkbox on Projects and Experience Entries, covering the whole item; one marked entry makes the whole Profile NDA-sensitive (FR-35). A Project with the Commercial Evidence Label is NDA-sensitive by default, with the flag locked while Commercial applies ("Always NDA-sensitive — set by the Commercial Evidence Label"); on a change to Personal the flag becomes editable but stays checked until the Owner changes it. (Confirmed by PRD FR-9 and PRD-H2, 2026-11-07: Commercial ⇒ NDA-sensitive and locked.) Commercial classification is not the same as confidentiality: the checklist validates the actual content.
- **Safeguard:** changing the Evidence Label never removes NDA safeguards, bypasses a required checklist or alters the published version. All changes follow the Save/Publish lifecycle, and safeguards still apply to affected published content and Published Dependants.
- **Checklist runs:** the NDA-safe Publishing Checklist appears on every Publish of new or updated NDA-Sensitive Content, including a republish from Unpublished, and once more when the last published version was NDA-sensitive and the new one is not; never on Save (FR-35, FR-36).
- **Authorized vs publicly visible (FR-37 as amended 2026-11-07):** the confirmation is recorded at Publish as an authorization bound to the exact Published Revision and checklist version; whether that revision is public is the visibility status beside it, derived and never stored. A rebuild retry of the same revision needs no new confirmation; any new revision needs one. A revision that never became visible is never reported as published evidence. The export refuses NDA-Sensitive Content without an approval, so none can be visible unconfirmed (story 16.1).

The 8 checklist items (copy from FR-36; the PRD wins on any difference):

1. No proprietary code, private repository links, internal documents, credentials or confidential business information.
2. Client and employer names appear only where disclosure is permitted. Otherwise they are anonymized.
3. Images and diagrams disclose no restricted screenshots or internal architecture artefacts.
4. Precise metrics appear only when they are public or explicitly approved.
5. Every example is classified with the correct Evidence Label: Commercial, Personal or Illustrative.
6. No fabricated outcomes, and no reconstructed details presented as verified.
7. Evidence Links point only to permitted public resources.
8. All required approvals for public disclosure have been obtained from the authorized parties.

## Responsive & Platform

| Width | Public site | CMS |
|---|---|---|
| 320 | Test floor. Two-row header with the name on one line; compact sticky with surname, Contact, Menu (Launch); readout stacked, key above value | Every essential workflow works; action bar in its two rows |
| 360 | Name and professional title visible in the first viewport in both themes and locales (FR-1) | — |
| < 720 | Evidence board stacked; decision wires removed, port under the rationale; mobile Case Study TOC | Publish Review as a full-screen sheet; nav as top bar + Menu; action bar at the bottom; Preview bar status line + control row with "View options" |
| 720–1100 | Readout bay in two rows (cells, then full-width timeline) | EN/УКР pairs stacked |
| ≥ 864 (a header 54rem wide) | One-row header; compact sticky with direct nav (Launch, story 17.2) | — |
| ≥ 1100 | Readout bay in one row; Case Study rail | EN/УКР pairs side by side; action bar at the top |
| ≥ 1280 | Content capped at `{spacing.page-max}`; bands, rules and grid full-bleed; hero name ≤ 142px | Nav as a left column that can be hidden (below 1280: top bar, full-width content); content centred at 1440px on every page |

- The header, hero and rail switch points are set by real-font fit in EN and UK; DESIGN.md Layout & Spacing has them.
- **CMS mobile scope:** from 320px: sign-in including the second factor or a backup code, lists and states including visibility and removal statuses and Rebuild site, editing text and saving, conflict and session-expiry recovery, Preview including its failure state, every confirmation including the Ukrainian warning and the NDA-safe Publishing Checklist, translation status. Long-form rich-text authoring and complex media work may be less optimised but must stay usable. Rich text is the AD-18 set: paragraphs, subheadings, lists, links, emphasis, inline code and code blocks, edited with a toolbar and keyboard shortcuts (story 8.3), and images (story 15.1).
- **Browsers and performance:** NFR-COMPAT-1; NFR-PERF-1 on the four public page types in both themes and locales; no CMS code on public pages (NFR-PERF-3).

## Inspiration & Anti-patterns

- **Lifted from direction C (Instrument):** functional readouts with real professional information, disciplined hierarchy, precise linework, visible decision–ADR–evidence connections, structured information modules.
- **Lifted from direction D (Megastructure):** bold display type, strong editorial composition, architectural geometry, signage, a memorable first impression.
- **Rejected — A (Schematic):** professional but too restrained.
- **Rejected — B (Neon Noir):** too close to creative-agency aesthetics.
- **Avoid:** generic minimalist dev portfolios; SaaS dashboard layouts (in the CMS too); overuse of HUD panels or readouts; dominant yellow blocks, especially D's oversized Contact CTA; heavy all-caps in long-form; invented technical labels or decorative metrics implying false facts; excessive glow, blur, haze or expensive effects; decorative cyberpunk elements without purpose; typography that harms readability or Ukrainian letterforms; redaction clichés; fake telemetry; onboarding tours and toasts in the CMS.

## Key Flows

### UJ-1. "Lena screens the candidate between two calls, on her phone." (Launch)

Lena, an in-house tech recruiter, is triaging about twenty profiles before lunch, on her phone.

1. Lena opens a shared link and lands on the Homepage (or directly on a Case Study).
2. The header shows the name and, on the Homepage, the professional title as text, inside the first viewport at 360px, before any effect loads.
3. Above it the title band states the professional title; below, the readout bay (stacked on mobile, each key above its value) lists Primary expertise and Experience from published Profile data.
4. She taps Contact; the disclosure shows the name and professional title, then email, GitHub and LinkedIn, in one interaction. After scrolling, Contact is in the compact sticky header.
5. **Climax:** within about 30 seconds, and before any visual effect matters, Lena can state the Owner's level, primary stack, role fit and how to make contact.
6. She copies the LinkedIn link into her notes.

Edge: on a slow connection with reduced motion, the content renders complete and readable; nothing moves and nothing waits. Landing on a Case Study: the header still gives identity, and the Contact disclosure gives the professional title and contact links; the level nav gives a route to the Project, Work and Home, and the Homepage introduction is not repeated.

### UJ-2. "Tomas checks whether the judgement is real before the interview panel." (Launch; MVP covers Projects only)

Tomas, an Engineering Manager, has 15 minutes on his laptop before an interview panel.

1. Tomas opens the forwarded deep link to the Portfolio CMS Case Study (also reachable from the footer's "How this site is built").
2. The level nav shows Home › Work › Project (the case study is the Project's page); the Personal Evidence Label sits above the title.
3. He reads the summary, Role and Problem, and Key outcomes: achieved results only, with performance targets in Context.
4. The rail lists only sections that exist (Summary, Key outcomes, Context, Key decisions, Evidence, Technologies); he jumps to Key decisions.
5. Each decision shows a title, a rationale and an ADR port; he opens "ADR-001 →".
6. The ADR shows Context, the Decision plate, Alternatives considered and Consequences, then a link back to its parent and the next sibling ("1 of m").
7. Back on the Case Study, the evidence board lists Repository, CI, Accessibility (statement or real test results), Performance and Process (the honest account of how BMAD and Claude Code contributed), each opening in the same tab with the External marker. Related records list the Public ADRs.
8. **Climax:** Tomas writes three interview questions based on real decisions rather than claims.
9. He forwards the Case Study URL to the panel.

Edge: he opens a Commercial Case Study; the Evidence Label chip (Commercial) and the statement note sit under the title, plainly, with no redaction clichés. A decision without an ADR shows "No ADR" as plain text. Evidence that does not exist has no row.

### UJ-3. "Oleh reads the portfolio in Ukrainian and hits an English-only deep page." (Launch; MVP proves routing, switch and fallback on staging)

Oleh, CTO of a Ukrainian product company and a potential client, prefers Ukrainian.

1. Oleh opens a shared Homepage link with no locale; it opens in English, with no redirect or prompt from browser language.
2. He activates the Language Switch "УКР" (accessible name "УКР — Українська версія"); he stays on the same page and the choice is remembered.
3. He reads Profile and Project summaries in Ukrainian; links to English-only ADRs carry the "англійською" tag.
4. He opens a Case Study: summary, role, problem and outcomes are in Ukrainian.
5. At the Tier-2 boundary, the EN plate and "Далі текст англійською" introduce the English body (`lang="en"`); Tier-2 rail stations carry "EN".
6. **Climax:** the Ukrainian interface stays in place, the English body is clearly marked, and the page never silently switches to English.
7. He shares the Ukrainian Homepage URL; the preview appears in Ukrainian.

Edges: a colleague with a stored English preference opens an explicit Ukrainian URL and gets Ukrainian. On staging (MVP), and after Launch for updated content, a Project published before its Ukrainian Tier-1 is ready shows English Fallback with "Український переклад ще не готовий — сторінку показано англійською."; he never sees empty fields or a broken page. A Public ADR in the Ukrainian UI is wholly Tier-2, with the indicator at the top of the content.

### UJ-4. "The Owner returns after three months and publishes a new Project safely." (MVP for Projects; Launch adds the rest)

The Owner uses the CMS in bursts and has not opened it for three months.

1. The Owner opens the CMS sign-in and signs in with password, then the authenticator code; the password manager fills the fields. Failure messages are generic.
2. The CMS lands on Projects.
3. The Projects list shows each item's state, public site status and missing translations in words; "What the states mean" explains them.
4. They create a new Project; the state block reads Draft, "Never published. Only you can see it."
5. They fill the required English fields; each field says Required or Optional and its tier; some Ukrainian fields show "Ukrainian missing". Save is the signal action while changes are unsaved.
6. They Save: "Saved HH:MM" is announced. They leave and come back later to the saved Draft.
7. They Preview: same tab, "PREVIEW · Not live · Saved HH:MM", [Back to editor]. At Launch they also check both themes and both languages.
8. They choose Publish in the action bar. At Launch, the Publish Review opens with focus on its title and shows what will happen and the Ukrainian warning; because FR-18 applies, its confirm button reads "Publish with English fallback" (otherwise "Publish project"). They confirm.
9. Focus moves to the state block, which now reads Published with "Published, updating public site" beside it: "Your published revision is saved. The public site still shows the previous version until it updates." No success message appears.
10. **Climax:** only when the public site actually serves the page does the state block change to "Live · published ‹date time› · View live page", announced as "Live"; the link opens the public Project.
11. Later they edit it: "Published with Pending Changes", "Live, but your saved edits are not public yet." The live version stays unchanged until they choose Publish changes or Discard changes.

Failure paths:
- Publish with unsaved edits: [Save and review publish] / [Cancel]; nothing unsaved is published.
- Save validation fails on a format: nothing is saved; the field shows its error (and the summary when there is more than one); the content is kept.
- Publish validation fails: the error summary "Fix N fields before publishing" takes focus and links to each field.
- Save fails: "Could not save. Your changes are still here." + [Try again].
- Stale-write conflict: the banner gives the reason (for example "This item was published at 14:10, after you started editing"); their edits stay; they copy them with [Copy my changes], then choose [Keep my version] or [Load the saved version], each confirmed. Nothing retries on its own.
- The site deployment fails or never starts: the state block shows "Deployment failed" or "Not yet deployed", that the public site still shows the previous version and the published revision is kept; [Rebuild site] deploys without asking for any content. It also shows on the list.
- The CMS cannot read the public site or the deployment: "Status unavailable", never "failed" or "Live".
- Session expires mid-edit (fixed 12 hours): a banner says so; their unsaved content stays in the open editor; they sign in again in a new tab, return and Save.
- Unpublishing a Project (when Unpublish ships): the confirmation says its pages stay publicly reachable until the site is updated, and that cached copies can stay longer; the state block shows "Removal requested — still publicly reachable", then "Removal check passed ‹date›". If its deployment fails or its check finds a page: "Removal failed — act now" with the reason, the link to the emergency takedown procedure and what can be tried again.
- Unpublishing a Project with Published Dependants (Launch): the dialog names each affected Case Study and Public ADR with [Open]; "Nothing was changed".

### UJ-5. "The Owner publishes an NDA-safe Commercial Case Study." (Launch only)

The Owner has already confirmed disclosure limits with the PM outside the product and wants to show judgement from confidential fintech work.

1. Signed in, the Owner opens the Draft Commercial Project with its case-study sections. Its NDA-Sensitive Content flag shows "Always NDA-sensitive — set by the Commercial Evidence Label" as status text.
2. They anonymize the client and describe outcomes without internal metrics; the Commercial statement field is prefilled with the default wording and the hint "Edit if the client is named or the statement does not match what is shown"; they keep or edit it.
3. They add a simplified original diagram with the editor's Image button in the English text and choose it again in the Ukrainian one: meaningful, alt text in each language, Illustrative label. They confirm the Evidence Labels.
4. They Save and Preview in both themes and languages.
5. They choose Publish. The Publish Review shows what will happen, including the Commercial statement as it will appear, and the NDA-safe Publishing Checklist: 8 unchecked items, "0 of 8 confirmed".
6. With six items confirmed Publish is still disabled; pressing it anyway, nothing is sent, "Confirm all 8 items – 2 left" appears, the two unconfirmed items are marked invalid and focus moves to the first of them.
7. They confirm the remaining items one by one and publish; the state block shows "Deploying", with "NDA-safe Publishing Checklist confirmed ‹date time› for the published version."
8. **Climax:** when the public site serves the page, the status becomes Live beside the unchanged confirmation line: what they confirmed and whether it is public are shown separately and truthfully.
9. Months later they edit the Case Study; the header keeps that line for the published version and adds "Not confirmed yet for your pending changes"; publishing the Pending Changes starts a fresh, unchecked checklist.

Edges: reviewing item 3, they notice the image shows an internal dashboard and cancel; nothing is published or recorded, they replace the image and retry with a fresh checklist. If the Publish fails temporarily, nothing is recorded and the ticks stay while the review is open. If the public site update fails after a successful Publish, the approval stays and Rebuild site needs no new checklist. Republishing it after an Unpublish runs the checklist again.

## Milestone Scope

| Area | Technical MVP (staging) | Professional Launch | Could (not designed) | Won't |
|---|---|---|---|---|
| Pages | Static Homepage, Work, Project (MVP composition), Not-found | Full Homepage, Profile, Case Study, Public ADR, Accessibility statement (Should) | System view (post-Launch); global ADR index only if volume justifies it (UX deferral) | Contact form (at Launch) |
| Header | Basic static header: identity, nav, Contact disclosure, Language Switch; Skip link | Compact sticky header (desktop and mobile), Header menu (mobile), Theme switch, polished two-theme header | — | — |
| Tokens and themes | Semantic roles with Dark values, typography, spacing, chamfers, borders; no effects, no toggle | Light under the same roles, effects in reverse cut order, Theme switch | — | — |
| Public components | Level nav, Work index row (without Evidence Label and availability), slim Title band, Signal plate, Footer (contact), Focus ring, Buttons, Language Availability Indicator whole-item English Fallback notice (FR-15) | Hero Title band, Readout bay, Featured platform, Evidence Label chip, Role/Problem readout pairs, Decision item, ADR port, Key outcome row, Evidence board, Related records, Case Study rail, Mobile TOC, Commercial statement note, ADR decision plate, ADR sibling nav, External marker, Tier-2 boundary and link tags (FR-14) | — | — |
| Motion | M0 only | M1 and the hover ease; M2 left out (Owner decision D2, 2026-12-24) | — | — |
| CMS access | Sign-in (password + authenticator code or backup code), throttled state, session-expired banner, Sign out; credentials managed with the admin command-line tool (2026-12-09) | — | — | — |
| CMS components | CMS nav, List table, State chip, State explainer, State block, Action bar, Field, EN/УКР field pair, Error summary, Banner, Dialog, Publish Review shell, Item actions (when Unpublish/Delete ship), Preview bar | Checkbox, NDA checklist, Slug field, Employer Disclosure field, Media field, Linked content | — | — |
| CMS content | Projects list + editor, EN/УКР pairs, state labels (full explanations optional, but the visibility statuses, including no success before Live and Rebuild site, are required in MVP, FR-29) | All types, Singletons, Media, Slug field, Linked content, full FR-34 explanations | — (the Light CMS theme moved to Launch, story 17.1) | — |
| CMS lifecycle | Draft, Save, unsaved/leave/failure, stale-write conflict, Save and Publish validation, Pending Changes, visibility statuses with Rebuild site, Publish refusal, Publish confirmation (early adoption of FR-34; cuttable under the capacity rule; built on the Publish Review shell), Discard confirmation; Unpublish/Delete moved to Launch (2026-12-09) | Dependency and reference blocking, Preview Theme × Language, Translation Status Indicator, FR-18 warning, NDA flag, checklist and its state-block line, Commercial statement field, Unpublish/Delete with removal statuses, media upload progress and failure | — | Complex version history, diff/merge (PRD §7); queue, repair or code-rollback screens |
| Preview | Projects, no switches; failure state; code-version notice | All types (Singleton and Experience Entry targets per IA), Theme × Language | — | — |
| CMS register | Dark, English UI, M0, `{colors.error}` role | Dark and Light (story 17.1) | — | — |

## Open Questions & Handoffs

- **Landed in the 2026-11-07 Update (Owner-approved):** UX-H1, UX-H2, UX-H3, UX-H4 (reduced to removal statuses), UX-H5 and UX-H7 (replaced by visibility and removal statuses), UX-H6, UX-H8, UX-H9 and the D5 notice. This answers OQ-1 (password + TOTP, backup codes, restricted recovery), the UX side of OQ-2 (Publish is synchronous; nothing is blocked while the public site updates), the OQ-4 re-authentication mechanism (in-place dialog), the OQ-5 upload states, the OQ-6 Preview failure state, FR-25 conflict presentation and Save-time format errors (they block the Save). Queue, repair and code-rollback screens are not designed and not needed.
- **Open after the 2026-11-07 Update (none blocks MVP stories that do not touch them):**
  - Settled 2026-12-28 (story 19.3): the emergency takedown procedure is `docs/operations.md`, "Emergency takedown".
  - Settled 2026-12-24 (story 12.1): "Removal failed" offers Rebuild site, and an Unpublished item cannot be deleted before its removal check has passed.
  - How the CMS refreshes a status while an item stays open (re-derived at load; in-place refresh interval is Architecture's).
  - *(Closed 2026-12-09: no step-up and no session management in the CMS.)*
  - What happens to an open Publish Review when the session expires. *(Restricted recovery and the re-authentication dialog were removed 2026-12-09.)*
  - Post-restore review while automatic rebuilds are off: no Owner-facing CMS surface is designed; Architecture to confirm it is an operations task.
  - The Preview notice when the public site's commit cannot be read ([ASSUMPTION]: no notice).
- **Architecture handoffs (earlier, still open):**
  - OQ-2 timing: NFR-PUB-1 (~1 min) stays provisional until the publish-to-visible measurement (V2 gate).
  - OQ-3 public JS budget.
  - OQ-4: sessions are a fixed 12 hours with no idle timeout (2026-12-09); throttling thresholds start at the framework defaults; the absolute, non-extendable limit must be evaluated against 2.2.1 Timing Adjustable (UX makes no conformance claim; security review included).
  - OQ-10 token architecture for two themes, rendering strategy, media storage.
  - FR-38 no-wrong-theme-first mechanism; NFR-PRIV-2 storage of locale and theme preferences; font delivery under NFR-PRIV-1.
  - URL scheme within FR-4 and locale URL reach (PRD ambiguity #3); storage and authoring model for structured key decisions; rich-text editor technology within the Field constraints.
  - Project period: an optional, Owner-authored content-model addition not in FR-24; needs Architecture and PO/PM reconciliation.
  - Evidence Label and NDA rules: Project label options Commercial/Personal, Commercial ⇒ NDA-sensitive lock and the label-change rule need Architecture and PO confirmation (PRD ambiguities #4 and #5). PRD semantics are not silently changed.
- **Other PRD ambiguities:** #6 (Experience Entry "disclosure-sensitive" vs NDA-Sensitive) is handled by the single NDA-Sensitive Content checkbox, separate from Employer Disclosure; #10 (Launch may ship with no Commercial Case Study, while FR-9 and FR-36 stay Must); #11 (Homepage featured-reference blocking applies from Launch).
- **Content, not UX:** hero copy and band statement, Profile data, primary-expertise wording, Commercial statement per Case Study; every [Draft copy](#draft-copy) string needs Owner approval before Launch.
- **Real-font validation (done, [`mockups/key-validation-public.md`](mockups/key-validation-public.md)):** 320/360 UK header pass (row 1 slack 15px, row 2 36px at 320); 11px level nav pass (41px slack at 320), long titles handled by the wrap rule (stress label −77px → two lines, fits); UK desktop hero caps at 148px with 69px spare, EN fitted at 99%; 56px desktop compact sticky with direct nav passes in both locales; readout bay passes at all widths with key above value below 720. The header, hero and rail switch points are in DESIGN.md Layout & Spacing (6.10, 14.2, 17.2).
- **Token contrast is not WCAG conformance:** components, states, keyboard use, zoom and responsive behaviour still need testing (NFR-A11Y-3).
