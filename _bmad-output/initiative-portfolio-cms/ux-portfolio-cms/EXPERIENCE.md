---
name: Portfolio CMS
status: final
created: 2026-11-03
updated: 2026-11-07
initiative: portfolio-cms
sources:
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

### Change note: 2026-11-07, approved by the Owner

This Update applies the Owner-approved simplification of 2026-11-07 (section I of [`simplification-2026-11-07.md`](../architecture-portfolio-cms/.working/simplification-2026-11-07.md)) and lands the Architecture handoffs that are still compatible with it. The original rationale stays in [`.memlog.md`](.memlog.md); superseded mechanisms are removed from the active rules below.

- **Publication (replaces UX-H5 and UX-H7):** Publish is one synchronous step. The operation statuses "Publishing…" and "Publish failed" are replaced by [publication visibility statuses](#publication-visibility-and-removal-statuses): Live, Published, updating public site, Not confirmed, and Public site update failed with Retry now. No success is shown before Live. There are no queue, repair or code-rollback screens.
- **Removal (UX-H4, reduced):** Unpublish shows removal statuses (requested, verified, failed with emergency takedown guidance). The "blocked while Publishing…" matrix row is gone; Save, Preview, Publish and Discard stay available.
- **Conflicts (UX-H9):** a single stale-write conflict with a reason replaces the earlier stale-save banner and the `working_copy_replaced` design.
- **NDA (Launch):** the checklist confirmation is an authorization recorded at Publish for the exact revision; public visibility is shown separately. This supersedes "recorded only when the page goes Live".
- **Also landed:** UX-H6 auth surfaces, D5 Preview code-version notice, UX-H8 Preview failure, Save-time validation and Launch upload states, UX-H2 parent selector, UX-H3 authored-only evidence rows (DESIGN.md reconciled), UX-H1 newly sensitive live items in Publish Review.

## Foundation

- **Public site:** responsive web from 320px up, equally complete on mobile and desktop (NFR-PE-2). Two equal themes, Dark and Light (Launch), two locales, English (default) and Ukrainian.
- **CMS:** fully responsive web, desktop-first. Substantial authoring happens on a laptop; every essential workflow also works on a phone from 320px. No separate mobile app. English interface, Dark theme only, at both milestones.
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
| Case Study | L3 | Parent Project | Outcome-first narrative (FR-8), key decisions, evidence | Launch |
| Public ADR | L3 under a Project, L4 under a Case Study | Decision item ADR port, parent's Related records, sibling nav | Context, Decision, Alternatives considered, Consequences (FR-11) | Launch |
| Profile | L1 | Header nav, readout bay "Full profile →" | Complete professional record: all Experience Entries, Skills, Education, contact | Launch |
| Accessibility statement | — | Footer | FR-43 | Should, Launch |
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
| Homepage (Launch) | Header › unlabelled tick rule (no level nav) › hero name (H1) › title band statement › readout bay (Role, Primary expertise, Experience, "Full profile →") › featured platform › footer. V2 frames *02/03 hero 1280*, *05a 360 EN dark home*, *05c 360 UK light home* | Launch |
| Homepage (MVP) | [ASSUMPTION] Static: name, professional title and a link to Work; no readout bay or featured platform | MVP |
| Project (MVP) | Header › level nav › slim title band with H1 › summary › role › outcomes, as plain sections › footer. No Evidence Label chip, Case Study or ADR links, availability or Media | MVP |
| Project (Launch) | Header › level nav › Evidence Label chip + meta (Project period when supplied) › slim title band with H1 › summary › role › Key outcomes › technology details and Media Assets (FR-8) › Related records: Case Study links, then the Public ADR list as ADR ports. [ASSUMPTION] Related records sit at the end; the memlog does not place them | Launch |
| Case Study | Header › level nav › Evidence Label chip + meta › title (H1) › Commercial statement note (Commercial only) › summary › Role/Problem readout pairs › Key outcomes › Tier-1/Tier-2 boundary › Context › Key decisions › Evidence board › Related records (parent Project, Public ADR list). Everything above the boundary is Tier-1; Context, Key decisions and Evidence are Tier-2. Rail and TOC stations, generated only from existing sections: Summary, Key outcomes, Context, Key decisions, Evidence. Related records have no station. V2 frames *04a/04b case study 1280* (V2 order superseded) | Launch |
| Public ADR | Header › level nav (parent depth + 1) › whole-item Tier-2 indicator at the top of content (Ukrainian UI) › record header (ADR id, title, date) › Context › Decision (ADR decision plate) › Alternatives considered › Consequences › ADR sibling nav | Launch |
| Profile | [ASSUMPTION] Identity and professional title, primary expertise, Experience (reverse-chronological, FR-5), Skills, Education (only when entries exist, FR-7), contact. Layout not rendered | Launch |
| Not-found | Header › heading and one line › [ASSUMPTION] links to the Homepage and Work in the current locale › footer. Copy in [Draft copy](#draft-copy) | MVP |

**Header (every page):** the name links to the Homepage. Nav: Work, Profile (Launch). Contact disclosure (name, professional title, contact links), Language Switch, Theme switch (Launch). Technical MVP: a basic static header with identity, nav, Contact disclosure and Language Switch. Launch: full header at the top of the page, compact sticky header on scroll. The level nav under the header is the breadcrumb on every page except the Homepage; Home is its first ancestor.

[ASSUMPTION] At the Technical MVP the nav lists only pages that exist (Work); the Profile link arrives with the Profile page at Launch.

### CMS

| Surface | Reached from | Purpose | Milestone |
|---|---|---|---|
| Sign-in: password, then the authenticator code (TOTP) | CMS URL, any CMS URL when signed out | Authenticate in two steps; return to the requested page afterwards | MVP |
| Two-factor setup (enrolment) | Sign-in, "Set up with an enrolment token" | First setup at bootstrap, or replacement through the break-glass procedure: sign in with a CLI-issued enrolment token, add the authenticator, verify a code, store the backup codes, then sign in again ([Authentication surfaces](#authentication-surfaces)) | MVP |
| Account recovery (restricted) | Sign-in second step, "Use a backup code" | Re-add the authenticator, store new backup codes, sign out every session, then a fresh sign-in. Never opens the CMS | MVP |
| Account security | Nav | Session list, Sign out everywhere, Regenerate backup codes (step-up required) | MVP |
| Overview, "What needs you" | Nav; landing page at Launch | Plain linked lists, not the List table: Public site update failed (with Retry now), removals not yet verified or failed, Pending Changes, Drafts, Translations (missing Tier-1 fields), NDA-Sensitive Content whose visible revision has not passed the checklist (LR-4). No dashboards, charts, metrics or analytics | Launch (MVP lands on Projects) |
| Homepage, Profile | Nav | Singletons: open straight into the editor. Skills and Education are edited inside the Profile editor (FR-7) | Launch |
| Experience entries, Projects, Case studies, Public ADRs | Nav | Flat per-type lists with a Parent column; each row opens its editor | Projects MVP; others Launch |
| Editor (per item) | List row, Overview link, Linked content | Item header + state block, action bar, form sections in public page order, Item actions | MVP for Projects |
| Preview | Action bar | The last saved version rendered through public components, same tab. Targets: the item's own page; Experience Entries and Profile → Profile page (and the Homepage readout); Homepage → Homepage | MVP Projects; Launch all types |
| Publish Review | Publish in the action bar | Contextual confirmation dialog | MVP confirmation; Launch adds FR-18 warning, the newly sensitive live items block and NDA-safe Publishing Checklist |
| Media | Nav | Files, alt text, where each is used | Launch |
| View public site, Sign out | Nav (Sign out always present) | — | MVP |

Nav order (desktop left column; mobile top bar + Menu): Overview; Homepage, Profile; Experience entries, Projects, Case studies, Public ADRs; Media; View public site; Account security; Sign out. [ASSUMPTION] Account security sits directly before Sign out. Parents and children: a parent editor has a **Linked content** section; a child editor shows the parent's state (FR-11). The sign-in form is built from Field and Button.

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
| Language Switch | Visible target token "EN" / "УКР"; accessible names "УКР — Українська версія" (on English pages) and "EN — English version" (on Ukrainian pages) |
| ADR port | Visible "ADR-001 →"; accessible name "ADR-001: ‹ADR title›"; no ADR: "No ADR" |
| ADR sibling nav | "ADR n of m" |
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
| Empty Tier-1 Ukrainian field | "Ukrainian missing" |
| List Ukrainian column (Launch) | "Complete" / "N missing" |
| Save status | "Unsaved changes" (plus a bullet in the document title) / "Saved HH:MM" |
| Leave with unsaved changes | Dialog: [Stay on page] / [Leave and lose changes] |
| Save failure | "Could not save. Your changes are still here." + [Try again] |
| Publish validation | "Fix N fields before publishing" |
| Stale-write conflict | Banner naming the reason (saved elsewhere / published / discarded / unpublished / restored from a backup) and when; [Copy my changes] / [Keep my version] / [Load the saved version] (wording per reason in Draft copy) |
| Idle timeout | [Stay signed in] |
| Parent not live | "Parent ‹type› is ‹state›. Publish it first." (e.g. "Parent project is a Draft. Publish it first.") |
| New child | "New case study for this project" |
| Preview bar | "PREVIEW · Not live · Saved HH:MM" + [Back to editor]; document title "Preview – ‹title›" |
| Preview with unsaved edits | [Save and preview] / [Cancel] |
| Publish with unsaved edits | [Save and review publish] / [Cancel] |
| Preview options, mobile | "View options" |
| Visibility status labels | "Live" · "Published, updating public site" · "Not confirmed" · "Public site update failed" |
| Live | "Live · published ‹date time› · View live page" |
| Public site update failed action | [Retry now] |
| Removal status labels | "Removal requested — still publicly reachable" · "Removed — verified ‹date›" · "Removal failed — act now" |
| Publish refused | "Not published. Nothing changed and your content is kept." + reason (explanations in Draft copy) |
| Action bar | Save · Preview · Publish / Publish changes |
| Unavailable action | e.g. "To delete, unpublish first." |
| Confirmation buttons | Publish project · Publish changes · Publish with English fallback · Unpublish project · Delete project · Discard changes (dialog title "Discard Pending Changes: ‹title›") |
| Blocked operation | Dialog naming each Published Dependant or referencing item (type, title, state, [Open]) + "Nothing was changed" + [Close] |
| Ukrainian incomplete (Launch) | Publish Review confirm button reads "Publish with English fallback" |
| NDA-safe Publishing Checklist progress | "N of 8 confirmed"; incomplete attempt: "Confirm all 8 items – N left" |
| NDA confirmation record (authorized vs visible) | Authorization: "NDA-safe Publishing Checklist confirmed ‹date time› for the current Published Revision"; inherited: "… confirmed ‹date time› for the current Published Revision, through ‹parent title›". Visibility, always as a separate line: "Publicly visible since ‹date time›" or "Not publicly visible yet". With Pending Changes, also "Not confirmed yet for your pending changes" |
| Newly sensitive live items (Publish Review, Launch) | Heading "These live items become NDA-sensitive" |
| Parent fixed after first publication (Launch) | "Parent: ‹title› — fixed after first publication" |
| NDA-Sensitive Content flag | Project: "Always NDA-sensitive — set by the Commercial Evidence Label"; Commercial Case Study: "Always NDA-sensitive"; Dependant: "Inherited from ‹parent›" |
| Commercial statement field hint | "Edit if the client is named or the statement does not match what is shown" |
| State explanations | See [State Patterns → Content States](#content-states) |

### Draft copy

Each string is marked `Draft copy — Owner approval required before Launch`. Plain and neutral; none is a security or legal claim. CMS strings are English only (the CMS UI is English).

| Context | EN | UK | Status |
|---|---|---|---|
| Sign-in failure (any credential or factor) | "Sign-in failed. Check your details and try again." | — | Draft copy — Owner approval required before Launch |
| Expired second-factor code | "This code has expired. Get a new code and try again." | — | Draft copy — Owner approval required before Launch |
| Throttled sign-in or recovery | "Too many attempts. You can try again after ‹HH:MM›." | — | Draft copy — Owner approval required before Launch |
| Recovery failure | "Recovery could not be completed. Check your details and try again." | — | Draft copy — Owner approval required before Launch |
| Idle warning (alertdialog) | Title "You will be signed out soon"; body "You will be signed out at ‹HH:MM› because there has been no activity." + [Stay signed in] | — | Draft copy — Owner approval required before Launch |
| Saving busy state | "Saving…" | — | Draft copy — Owner approval required before Launch |
| Save validation summary (nothing saved) | "Not saved. Fix N fields. Your content is kept." | — | Draft copy — Owner approval required before Launch |
| Overview, nothing needs attention | "Nothing needs you right now." | — | Draft copy — Owner approval required before Launch |
| Empty CMS list | "No ‹type, plural› yet." + [New ‹type›] | — | Draft copy — Owner approval required before Launch |
| Publish unavailable, already published | "Nothing to publish: the published version matches your saved version." | — | Draft copy — Owner approval required before Launch |
| Preview unavailable, already published | "Nothing to preview: the published version matches your saved version." + View live page (once Live) | — | Draft copy — Owner approval required before Launch |
| Live NDA-Sensitive Content never confirmed (LR-4) | "The publicly visible version has not passed the NDA-safe Publishing Checklist. Publish again to confirm it." | — | Draft copy — Owner approval required before Launch |
| Publish request busy (confirm button) | "Publishing…" (only while the request runs; never a status after it) | — | Draft copy — Owner approval required before Launch |
| Published, updating public site | "Your published revision is saved. The public site still shows the previous version until it updates." | — | Draft copy — Owner approval required before Launch |
| Not confirmed | "Published. The CMS cannot read which version the public site serves right now, so it cannot confirm this is live yet." | — | Draft copy — Owner approval required before Launch |
| Public site update failed, retries left | "The public site update failed: ‹reason›. The public site still shows the previous version and your published revision is kept. It will retry automatically." + [Retry now] | — | Draft copy — Owner approval required before Launch |
| Public site update failed, automatic retries stopped | "The public site update failed: ‹reason›. Automatic retries have stopped. The public site still shows the previous version and your published revision is kept." + [Retry now] | — | Draft copy — Owner approval required before Launch |
| Retry now consequence | "Rebuilds the public site from what is already published. No content is changed or needed." | — | Draft copy — Owner approval required before Launch |
| Publish refused: MVP sensitive or Commercial block | "Not published. NDA-sensitive and Commercial content cannot be published in this version of the CMS." | — | Draft copy — Owner approval required before Launch |
| Publish result unknown (connection lost) | "Could not confirm whether Publish went through. Checking the item's current state…" then the actual state | — | Draft copy — Owner approval required before Launch |
| Unpublish confirmation consequence | "Its pages are removed from the public site at the next update and checked from outside. Until then they are still publicly reachable." | — | Draft copy — Owner approval required before Launch |
| Removal requested | "Unpublished in the CMS. Its pages are still publicly reachable until the public site update removes them and the removal is verified." | — | Draft copy — Owner approval required before Launch |
| Removed — verified | "Every public address of this item returns not-found, checked from outside on ‹date time›." | — | Draft copy — Owner approval required before Launch |
| Removal failed — act now | "Removal could not be verified within 30 minutes. Its pages may still be publicly reachable. Follow the emergency takedown procedure now." + link "Emergency takedown procedure" | — | Draft copy — Owner approval required before Launch |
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
| Enrolment token sign-in | Field "Enrolment token"; hint "Issued by the setup command. Valid for 15 minutes, once." | — | Draft copy — Owner approval required before Launch |
| Enrolment token expired or used | "This enrolment token is no longer valid. Issue a new one with the setup command." | — | Draft copy — Owner approval required before Launch |
| Add authenticator | "Scan the QR code, or enter this setup key in your authenticator app:" + key + [Copy setup key]; then "Enter the 6-digit code from the app" | — | Draft copy — Owner approval required before Launch |
| Backup codes, shown once | "Store these backup codes somewhere separate from your password manager and phone. Each works once. They will not be shown again." + [Copy codes] / [Download codes] + checkbox "I have stored these codes" + [Continue] | — | Draft copy — Owner approval required before Launch |
| Setup or recovery complete | "Done. Sign in again with your password and the new authenticator code." | — | Draft copy — Owner approval required before Launch |
| Recovery entry | "Use a backup code" ; "Recovery replaces your authenticator, issues new backup codes and signs out every session. It does not sign you in." | — | Draft copy — Owner approval required before Launch |
| Recovery progress | "Step N of 3: ‹Add the new authenticator / Store new backup codes / Sign out every session›" | — | Draft copy — Owner approval required before Launch |
| Lost password or both factors | "Lost your password or every factor? Use the documented break-glass procedure." | — | Draft copy — Owner approval required before Launch |
| Step-up dialog | Title "Confirm it's you"; body "‹Action› needs a recent sign-in check." + [Confirm] / [Cancel] | — | Draft copy — Owner approval required before Launch |
| Re-authentication dialog | Title "Sign in again to continue"; body "Your session ended. Your edits on this page are kept." + [Sign in] | — | Draft copy — Owner approval required before Launch |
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
| Theme switch (fixed name + `aria-pressed`) | "Dark theme" | "Темна тема" | Draft copy — Owner approval required before Launch |
| Evidence Label prefix and values | "Evidence label:" Commercial / Personal / Illustrative | "Тип доказу:" Комерційний / Особистий / Ілюстративний | Draft copy — Owner approval required before Launch |
| External marker / accessible suffix | "External" / "(external site)" | "Зовнішній" / "(зовнішній сайт)" | Draft copy — Owner approval required before Launch |
| ADR port without ADR | "No ADR" | "Без ADR" | Draft copy — Owner approval required before Launch |
| ADR sibling position | "ADR n of m" | "ADR n з m" | Draft copy — Owner approval required before Launch |
| Readout link | "Full profile →" | "Повний профіль →" | Draft copy — Owner approval required before Launch |

## Component Patterns

Behavioural rules. Visual specs are in `DESIGN.md → Components` under the same names; the key screens linked at the top show the CMS rows rendered.

### Public site

| Component | Where | Behavioral rules |
|---|---|---|
| Skip link | First element of every public and CMS page | Moves focus to `main`. Visible on focus. Localized (see Draft copy). |
| Header (full) | Every page | Name, professional title (Homepage) and contact are text, available before effects load (FR-2, NFR-PE-1). Name links to the Homepage; on deep pages the professional title is one interaction away in the Contact disclosure (FR-2). Header nav uses `aria-current="page"` on the exact page (Work index, Profile) and `aria-current="true"` on a section ancestor (Work while on a Project). On the Homepage the H1 is the hero name; the header name link is not a heading. One `banner` landmark per page. At 320 the two-row mobile header holds identity + Contact, then Work, Profile, language and theme. |
| Header (compact sticky) | Every page after scrolling (Launch) | A single header element changes presentation; if a copy is unavoidable, the inactive copy is `inert` and hidden from assistive tech. Open Contact state carries over to the visible header, or the panel closes on the swap. Desktop: surname, Work, Profile, Contact, language, theme (direct primary nav). Mobile: surname-only identity link, Contact, Menu. Counts toward the sticky-chrome budget; never obscures focus. Swap is M1 at Launch, instant under reduced motion. |
| Header menu | Mobile compact sticky only (Launch) | Menu button with `aria-expanded` exposes Work, Profile, Language Switch, Theme switch. Opens on click/tap/Enter/Space; focus moves into the menu on open; closes per [Disclosures](#interaction-primitives); touch-operable. |
| Level nav | Every page except the Homepage | A `nav` labelled "Breadcrumb" containing an `ol`, starting at Home. Ancestor levels are real links with meaningful labels; the current level has `aria-current="page"`; deeper levels are non-interactive and hidden from assistive tech. L-codes and the mobile "‹" are `aria-hidden`. Mobile shows "‹ parent \| current"; the parent stays on one line, the current label may wrap to two lines, and no breadcrumb label is ever truncated. Clear navigation wins over the L0–L4 metaphor on any page where they conflict. |
| Contact disclosure | Header, compact sticky | Button with `aria-expanded` reveals the name and professional title as text, then email, GitHub, LinkedIn: one interaction from any page (FR-2, FR-3). Non-modal: background stays interactive, not inert. In DOM order the panel follows its trigger. Closes per [Disclosures](#interaction-primitives); the Close control returns focus to the trigger. No hover reliance. On mobile it may cover header row 2 because it closes as soon as focus leaves it. Footer exposes the same links directly. |
| Language Switch | Header, Menu | A link (`a href` with `hreflang`) at every width showing the target token (EN / УКР) with `lang` for the target language. Its accessible name begins with the visible token: "УКР — Українська версія" / "EN — English version" (2.5.3). It opens the same item in the target locale and remembers the choice (FR-13). The current language is programmatically determinable from the page `lang`. A missing translation never yields not-found: English Fallback or Tier-2 English with the indicator instead. |
| Theme switch | Header, Menu (Launch) | Toggles Dark/Light with a fixed name ("Dark theme") and `aria-pressed`; the name never changes with the state. First visit follows the system setting; a manual choice is remembered and overrides it; the wrong theme never renders first, even on hard reload (FR-38). Keyboard-operable, both locales. |
| Signal plate | Monogram, bay tab, primary button, current station | Never a control by itself; it marks the one or two most important things in a viewport (Homepage exception in DESIGN). |
| Title band | Homepage hero (Launch); slim variant on Project | Hero: name, role and band statement are visible immediately; the M2 signature (Launch) only animates decorative layers. Slim variant: no motion. The band statement is hero copy (content). |
| Readout bay | Homepage (Launch) | Shows only existing Profile data: Role (Profile title), Primary expertise, Experience derived from published Experience Entries. No Vector or Languages fields. The timeline reflects actual published entries, with no invented continuity, dates or employers; Anonymized entries show the neutral descriptor (FR-5). If the data cannot support a meaningful timeline, use a simpler truthful list. Below 720 it is a `dl`, each key above its value, with a text experience list; the bar graphic is decorative (`aria-hidden`). Long Ukrainian values wrap, never truncate. "Full profile →" links to Profile, putting Skills one interaction away (FR-6). |
| Evidence Label chip | Above title on Project and Case Study; top of Work rows; figcaption of illustrative diagrams/snippets (Launch) | Plain text, read with the hidden prefix "Evidence label:". Never colour-only (FR-9). Project options: Commercial or Personal; Illustrative only for in-content diagrams, snippets and scenarios; a Case Study's label is derived from its Case Study Class, not a separate field. (Confirmed by PRD FR-9 and PRD-H2, 2026-11-07: Commercial ⇒ NDA-sensitive and locked.) |
| Role/Problem readout pairs | Case Study intro, after the summary (Launch) | A `dl` with two pairs, Role and Problem; Tier-1. Order follows FR-8. |
| Decision item | Case Study Key decisions; Project ADR list | Ordered list; each item = `h3` title, rationale, ADR port. Wires and nodes are decorative CSS, `aria-hidden`, and carry no meaning that the text lacks. Hover or keyboard focus on the decision or its port highlights wire and port (colour/opacity, no travelling pulse). The connection is understandable without hover, animation or JS. A Project without a Case Study lists its ADR ports. |
| ADR port | Decision items, featured platform, Related records | With an ADR: a link whose accessible name "ADR-001: ‹title›" is built from DOM text (with `lang` spans where the title's language differs), never from `aria-label`. Without: "No ADR" as muted plain text, not a link, no hover or button shape. |
| Key outcome row | Case Study, Project (Launch) | Lists achieved results only, before technologies and images (FR-8). Targets and budgets belong in Context/constraints; a met target appears as the measured result, supported by real evidence (e.g. the Performance evidence row). An unverified target is never shown as an outcome. |
| Evidence board | Case Study (Launch) | A real table with `th scope` on desktop; below 720 stacked rows that keep their semantics (list markup, or table roles re-asserted if CSS changes `display`). Fixed type vocabulary: Repository, CI, Accessibility, Performance, Process. Rows are authored by the Owner only; there are no automatic ADR rows (Public ADRs are reached through Decision item ports, Related records and Featured platform ports). Only real, validated, public links (FR-10, NFR-CI-2). Missing evidence = no row; no evidence at all = no board and no rail station. Accessibility evidence links to the published accessibility statement, else to actual test results, never to an empty or placeholder link. |
| Related records | End of Case Study; end of Project (Launch) | Case Study: link to the parent Project and the list of its published Public ADRs (FR-8, FR-11). Project: links to its Case Studies, then its Public ADRs. Only live items; absent when there is nothing to list. Links to English-only items carry the "англійською" tag in the UK UI. |
| Language Availability Indicator | UK UI: Tier-2 boundary, top of a fallback page, links, stations | Text, exposed to assistive tech (FR-14). Interface language stays Ukrainian; English content carries `lang="en"`. See [Localization](#localization--language-availability). |
| Case Study rail | Case Study, desktop (Launch) | Stations, in page order, only for sections that exist: Summary, Key outcomes, Context, Key decisions, Evidence (never empty). Without JS it is a plain table of contents. Current-station highlight is progressive enhancement. Anchor jumps are instant under reduced motion; no smooth-scroll then. Tier-2 stations (Context, Key decisions, Evidence) carry the EN marker in the UK UI; their names are built from DOM text with `lang` spans. |
| Mobile Case Study TOC | Case Study, mobile (Launch) | Non-sticky list near the start with the same station set, entries only for existing sections, works without JS, no extra persistent nav competing with the compact header. |
| Commercial statement note | Commercial Case Study, directly under the title beside the Evidence Label chip (Commercial), before the summary (Launch) | Default wording (Voice and Tone), editable per Case Study. Required by FR-9; never replaces the NDA-safe Publishing Checklist. |
| Work index row | Work | Project period (only when the Owner supplied it; never from system timestamps), Evidence Label (Launch), title (link to Project), concise summary, Case Study / ADR availability (Launch). Newest first; no ranking numbers, no sorting controls. |
| Featured platform | Homepage (Launch) | Driven by the Homepage's existing featured-content references, independent of chronology. No separate featured-project management. The index numeral is decorative. CTA: "Read case study" only when the featured Project has a Case Study, otherwise "View project". |
| ADR decision plate | Public ADR (Launch) | Decision is the one framed section; Context, Alternatives considered, Consequences follow the fixed order. No status field. |
| ADR sibling nav | End of every Public ADR (Launch) | Back to the parent by title; previous/next sibling ADRs by title, ordered by id, with "ADR n of m". [ASSUMPTION] Previous or next is omitted when no sibling exists in that direction. |
| External marker | Evidence links to other sites (Launch) | External links open in the same tab. Marker visible; "(external site)" in the accessible name. |
| Footer | Every page | Contact links directly; "How this site is built" (Launch); Accessibility statement (Should, Launch). Every link a `{spacing.target}` target. [ASSUMPTION] At the MVP the footer carries the contact links only. |
| Focus ring | Everything interactive | Always visible on keyboard focus, never obscured by sticky bars (2.4.11). |
| Tick scale | Edges, bands, bay | Decorative, `aria-hidden`, never carries information. |
| Button | Public CTA; CMS | Real buttons for actions, links for navigation. One primary per view. Destructive style appears only on CMS dialog confirm buttons. |

### CMS

| Component | Where | Behavioral rules |
|---|---|---|
| CMS nav | Every CMS page | `nav` labelled "CMS"; current item `aria-current="page"`. Desktop left column; mobile top bar + Menu (keyboard, disclosure rules). Sign out always present. |
| List table | Per-type lists | Columns: Title (link to editor), State, Parent, Ukrainian (Launch), Last saved. Sorted by last saved first. No filters. Below 720px rows stack as labelled pairs instead of scrolling horizontally. |
| State chip | Lists, Linked content | Shows the Content State in words, never colour-only, using the exact PRD name; the chip may wrap. A visibility or removal status appears as a second chip next to the Content State, never in its place. [ASSUMPTION] Lists show the second chip for every status except Live and Removed — verified, which appear in the state block only. |
| State explainer | Above every list | "What the states mean" disclosure listing each Content State, visibility status and removal status with its one-line explanation. |
| State block | Item header | The single status source for the item: Content State + explanation; the visibility status (Published items) or removal status (Unpublished items) beside it with its explanation; on Live, the live link; on Public site update failed, the reason, the automatic-retry line and [Retry now]; on Removal failed, the link to the emergency takedown procedure; [Discard changes] when Pending Changes exist; and (Launch) the NDA lines: the authorization for the current Published Revision (own or inherited), its public visibility as a separate line, and, with Pending Changes, "Not confirmed yet for your pending changes"; or the LR-4 line. Updated in place, but not itself a live region (see live-region policy). No toasts anywhere. |
| Action bar | Editor | Region "Editor actions". Save, Preview, Publish / Publish changes. Desktop: top under the header; mobile: bottom. Signal on the current primary only: Save while there are unsaved changes, Publish once saved. With unsaved changes, Publish offers [Save and review publish] / [Cancel] and never publishes unsaved local edits (FR-29). Buttons stay on one row at 320. Sticky only within the sticky-chrome budget; not sticky on touch devices while a text field has focus. Save never publishes. |
| Field | Editor | Label, "Required"/"Optional", tier tag, hint, input, error, in that order. The input's `aria-describedby` includes requirement and tier ("Required to publish · Translate (Tier-1)") and the error. Native `required` is never used (Save accepts incomplete Drafts); `aria-required="true"` only on publish-required fields. Errors are text, associated and announced (FR-26). Save-time validation has two tiers: a format, size, unsafe-value or disallowed rich-text error, or a missing Case Study Class (FR-9), blocks the Save, so nothing is saved and every local edit stays; a missing required field never blocks Save and is checked at Publish. Rich-text fields: Tab and Shift+Tab always leave the field; the toolbar is a labelled toolbar of named buttons with `aria-pressed`; the editable area carries the same label, description and `lang` as a plain field; authored subheadings map to the level directly below the section heading they render under. |
| EN/УКР field pair | Localized fields | Side by side from `{spacing.bp-wide}`, stacked below; chosen over tabs so missing translations stay visible. `lang="uk"` goes on the Ukrainian input and the "УКР" token only, never on a wrapper that also holds English UI text. |
| Checkbox | NDA-Sensitive Content flag, NDA checklist (Launch) | Native checkbox semantics, full-row target. Locked or inherited values ("Always NDA-sensitive — set by the Commercial Evidence Label", "Inherited from ‹parent›") are shown as status text, not as a disabled control. On a Project changed from Commercial to Personal, the flag becomes editable but stays checked until the Owner changes it. |
| Slug field | Editors of items with public URLs (Launch) | Shows the full public URL. On published items, notes that the old URL will redirect after Publish (FR-4). Format errors follow the Save validation rules. |
| Employer Disclosure field | Experience Entry editor (Launch) | Radio group Named / Anonymized (FR-5). When Anonymized, a neutral descriptor is required, with a one-line consequence. Separate from the NDA-Sensitive Content checkbox. |
| Media field | Editor (Launch) | Explicit choice: meaningful (alt text per locale, required to publish) or decorative (FR-33). Illustrative Evidence Label option for diagrams. Rejected uploads name allowed types and size (provisional limits from Architecture: JPEG, PNG or WebP, up to 10 MB and 40 megapixels). While uploading: a native progress bar labelled with the file name plus the percentage as text; the start, completion and failure are announced through the polite status region, never every percentage step. A failed upload says why, states the file was not added and offers [Try again] / [Choose another file]; focus moves to the failure message. The Media list shows where each file is used; Delete is blocked while referenced. |
| Linked content | Parent editors (Launch) | Children with state and link; "New case study for this project". |
| Parent selector | Case Study and Public ADR editors (Launch) | A labelled select of eligible parents (Projects for a Case Study; Projects and Case Studies for a Public ADR), editable only while the item has never been published; the change is saved with Save and follows the normal validation and conflict rules. Its hint states that the parent decides the item's address and NDA inheritance. After the first Publish it becomes status text with a link to the parent: "Parent: ‹title› — fixed after first publication", never a disabled control. |
| Item actions | End of editor | Unpublish and Delete as neutral buttons, each with a one-line consequence, separate from authoring actions; error style only on the dialog's confirm button. Unavailable actions use `aria-disabled="true"`, stay focusable and are linked to their reason with `aria-describedby`. Not shown for Singletons. |
| Error summary | Top of editor after a failed Save or Publish validation | "Fix N fields before publishing" (Publish) or the Save summary (Draft copy) when more than one field fails; a single Save error shows on its field only. Focus moves to the summary. Each link moves focus into its input (not only the scroll position) and scrolls so label and error clear the sticky bars. Re-rendered on each attempt; removed once nothing is left to fix. The missing-Case-Study-Class Save block uses the same pattern. |
| Banner | Editor | In-page, persistent until resolved: stale-write conflict (see [Stale-write conflict](#stale-write-conflict)), parent not live ("Parent ‹type› is ‹state›. Publish it first."). Never auto-dismisses. Banners that appear without user action are announced; banners present at page load are not. Session expiry is a dialog, not a banner. |
| Dialog | Confirmations, leave warning, blocked operations, idle warning, re-authentication, step-up | See [Dialogs](#interaction-primitives). Title names action + item; plain consequence text referenced by `aria-describedby`. |
| Publish Review | Publish | One contextual dialog (full-screen sheet on mobile; scrollable) showing only applicable sections, in order: what will happen (for a Commercial Case Study, including the Commercial statement as it will appear); Ukrainian incomplete warning naming missing fields (FR-18); "These live items become NDA-sensitive" (Launch, below); NDA-safe Publishing Checklist (FR-36). Confirm button: "Publish project" / "Publish changes", or "Publish with English fallback" when FR-18 applies. While the synchronous request runs, the confirm button reads "Publishing…" and is `aria-disabled`; the dialog then closes on success, or stays open with the refusal reason on a refusal. Cancel changes nothing. Built as one shell from the MVP so Launch adds sections without rework. |
| Newly sensitive live items | Publish Review of a parent whose Publish makes live descendants newly NDA-sensitive (Launch) | Section headed "These live items become NDA-sensitive", placed before the checklist: a list naming each affected live item (type, title, state) as a link to its editor. [ASSUMPTION] Following a link leaves the review, which cancels it; nothing is recorded. The eight-item checklist is unchanged; one explicit review covers the parent's revision and each listed live revision, and each gets its own authorization (own or inherited). No item is republished by this. |
| NDA checklist | Publish Review for NDA-Sensitive Content (Launch) | Fieldset with the 8 FR-36 items verbatim as 8 separate checkboxes, unchecked at the start of every review, no "Check all", bound to the exact Published Revision and checklist version it authorizes. Full-row targets ≥ `{spacing.target}`. "N of 8 confirmed" is the fieldset's only live text (polite, one short phrase per toggle). On an incomplete attempt every unconfirmed box gets `aria-invalid="true"` and `aria-describedby` pointing at the "Confirm all 8 items – N left" message, which exists in the DOM before it is filled. Confirmations made during the same open review survive an incomplete attempt. Never forced into a non-scrolling dialog. States that it does not replace PM/employer approval or legal obligations. |
| Preview bar | Top of Preview | In normal page flow above the public header, pushing the page down, never overlaying it; at 360 a status line, then a control row. Always CMS Dark tokens, whatever theme is previewed. [Back to editor]. Launch: Theme and Language toggle groups with `aria-pressed` (mobile: under "View options"). The document title keeps the "Preview –" prefix as the persistent marker. Links leaving the item go to live public pages, without the bar. **Code-version notice (D5):** when the CMS build commit differs from the public site's commit, the bar adds a text line "Preview uses newer or different site code than the public site…" (Draft copy), present at page load and not announced; no parity claim is made across versions. [ASSUMPTION] When the public site's commit cannot be read, the bar shows no notice and makes no parity claim. **Failure (UX-H8):** if the page cannot be rendered, the bar stays, its status reads "PREVIEW · Not live · Could not render", and the page area shows only the failure message with its reason, [Try again] and [Back to editor]; never a partial or broken render. Focus moves to the failure message heading. |
| Re-authentication dialog | Any CMS page when the session has expired (FR-27, D8) | In place over the current page: modal, username kept, password then authenticator code in the same dialog; initial focus on the dialog title. Editor content and unsaved edits stay in the page behind it. On success the dialog closes, focus (and where practical the caret) returns to where it was, and an interrupted Save is retried once only now that a full Owner session exists; it can still meet a [stale-write conflict](#stale-write-conflict). A backup code is not accepted here: "Use a backup code" explains that recovery does not restore this session and offers [Copy my changes] before leaving for recovery. |
| Step-up dialog | Before a sensitive operation, when the last sign-in check is older than the recent-authentication window (10 min, provisional) | Modal over the page, naming the operation it unlocks. Factors per the Architecture policy. On success it returns to the operation's own confirmation; nothing runs until the Owner confirms it. Cancel returns focus to the trigger and changes nothing. Which operations need step-up is Architecture's list; regenerating backup codes is one. |
| Session list | Account security (MVP) | Table of active sessions: device and browser, signed in, last active, "This session" marker in text. [Sign out everywhere] ends every session, including this one, after a labelled confirmation, and lands on sign-in. |
| Backup codes panel | Enrolment, recovery, Account security (MVP) | Codes are shown only at generation or regeneration, as selectable text in a list, with [Copy codes] and [Download codes]; there is no later view. Leaving requires the checkbox "I have stored these codes"; until it is checked, [Continue] is `aria-disabled` with the reason linked. Regenerating from Account security needs step-up and a confirmation stating that the current codes stop working. |
| Authenticator setup | Enrolment, recovery (MVP) | QR code always paired with the setup key as copyable text ([Copy setup key]); never QR-only. Then a single one-time-code input (`autocomplete="one-time-code"`, paste accepted) to verify. A wrong or expired code says so in text and keeps the setup key on screen. |

## State Patterns

### Public site

| Surface | State | Treatment |
|---|---|---|
| Any page | Cold load, slow network, enhancements blocked | Name, title, nav, contact and content render as text; effects only enhance (NFR-PE-1). Nothing waits for animation. |
| Any page | Reduced motion | M1 instant, M2 removed, anchor jumps instant; identity complete. |
| Any page | Direct deep link | Complete content, persistent header and a route to related content via the level nav and Related records (FR-4). Deep pages do not repeat the Homepage introduction (FR-2). |
| Header | Contact open / Menu open / compact sticky | See Component Patterns. Expanded state exposed via `aria-expanded`. |
| Homepage | Readout data thin | Simpler truthful presentation instead of a timeline. |
| Homepage | Technical MVP | See Page compositions (static Homepage). |
| Work | No published Projects | [ASSUMPTION] Staging-only state; a one-line plain notice (Draft copy), never placeholder rows. |
| Project | No Case Study / no ADRs | Lists ADR ports when ADRs exist; with neither, Related records are absent. |
| Case Study | Sections missing | No rail or TOC station, no empty heading (LR-3, FR-15). |
| Case Study | No evidence rows | No evidence board. |
| Case Study | Decision without ADR | "No ADR" plain text. |
| Case Study | Commercial | Evidence Label chip (Commercial) + statement note under the title. |
| Case Study, ADR | Ukrainian UI | Tier-1 intro in Ukrainian; Tier-2 boundary; ADR is entirely Tier-2 with the indicator at the top of content. |
| Any item | Ukrainian requested, Tier-1 missing | English Fallback with the whole-item notice; never empty fields (FR-15). MVP on staging (FR-15); in production only for content updated after Launch, never on initial launch content (LR-1). |
| Profile | No Education entries | No Education section, no placeholder (FR-7). |
| Profile, readout, metadata | Anonymized employer | Neutral descriptor everywhere, including the readout timeline, metadata and previews (FR-5). |
| Footer | Accessibility statement not published | No link to it; no placeholder (LR-3). Accessibility evidence then points to real test results. |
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
| Unpublished | Unpublished | "Withdrawn from the public site; once removal is verified its pages show not-found. Kept so you can publish again." |

Unpublished exists only where Unpublish ships (MVP-cuttable; Launch Must). Transitions follow the PRD Content State Transitions table as amended on 2026-11-07 (Publish and Unpublish are each one step; the public site follows afterwards). Delete is available for Draft and Unpublished items only; Singletons have no Unpublish or Delete; a stale write is a conflict, never last-write-wins.

### Publication visibility and removal statuses

Statuses, **not** Content States, derived from what the public site actually serves; nothing here is a queue or an operation to manage. Each is shown next to the Content State, never instead of it, always as words (never colour alone).

**Publication visibility** (Published and Published with Pending Changes items; it describes the published revision, never the Pending Changes):

| Status | Shown when | Explanation (Draft copy) | Actions | Announced |
|---|---|---|---|---|
| Published, updating public site | Right after a successful Publish, until the public site serves this version | "Your published revision is saved. The public site still shows the previous version until it updates." | none needed | Polite, when it appears after Publish |
| Live | The public site serves this version or a later one | "Live · published ‹date time› · View live page" (link to the live page) | View live page | Polite ("Live"), when it changes while the item is open |
| Not confirmed | The CMS cannot read which version the public site serves | "Published. The CMS cannot read which version the public site serves right now, so it cannot confirm this is live yet." Never shown as failed, never as Live | none | Polite |
| Public site update failed | The update for this version failed | Reason, "The public site still shows the previous version and your published revision is kept", plus whether automatic retries continue or have stopped | [Retry now]: rebuilds the public site from what is already published; needs no content and no new NDA confirmation; safe to press again | Polite, with the reason |

**Removal** (Unpublished items, when Unpublish ships):

| Status | Shown when | Explanation (Draft copy) | Actions | Announced |
|---|---|---|---|---|
| Removal requested — still publicly reachable | Right after Unpublish, until removal is verified from outside | "Its pages are still publicly reachable until the public site update removes them and the removal is verified." | none needed | Polite |
| Removed — verified ‹date› | Every public address (both locales, old slugs) returns not-found from outside and historical deployment URLs are protected | "Every public address of this item returns not-found, checked from outside on ‹date time›." | none | Polite |
| Removal failed — act now | Removal not verified within 30 minutes (an external alert is raised at the same time) | "Its pages may still be publicly reachable. Follow the emergency takedown procedure now." | Link to the documented emergency takedown procedure | Assertive (`role="alert"`) when it appears while the item is open; present at page load, it is not announced but sits first in the state block |

Rules:
- **No success before Live.** A successful Publish shows "Published, updating public site", never "Live" or a success message, until the public site serves the version (FR-29).
- **Honest uncertainty.** An unreadable public site gives "Not confirmed", never "failed" and never "Live". "Removal requested" never claims the pages are gone.
- **Status changes are announced, never move focus.** A status that changes without user action is announced through the editor's polite status region (assertive only for Removal failed) and updates the state block in place; focus stays where it is.
- **After an Owner action, focus moves to the state block:** after Publish, Unpublish or Retry now, focus moves to the state block's status text (`tabindex="-1"`), since the triggering control may disappear.
- **Where shown:** state block (full text and actions), lists (second chip), Overview (Launch: failed updates and removals not yet verified or failed, each linked, Retry now beside a failed update).

Transitions: Publish and Unpublish are synchronous (one request, one result). Retry now and automatic rebuilds act on the whole public site and change no content.

#### State × action matrix

`✓` available · `✗ reason` unavailable, focusable, with its visible reason · `—` hidden. Reason wording is in Voice and Tone and Draft copy.

| State | Save | Preview | Publish | Discard | Unpublish | Delete |
|---|---|---|---|---|---|---|
| Draft | ✓ | ✓ | ✓ "Publish" | — | — | ✓ (confirmed; blocked while linked, Launch) |
| Published | ✓ (creates Pending Changes) | ✗ already published; View live page (once Live) | ✗ nothing to publish | — | ✓ (confirmed; blocked by Published Dependants or references, Launch) | ✗ "To delete, unpublish first." |
| Published with Pending Changes | ✓ | ✓ | ✓ "Publish changes" | ✓ in the state block (confirmed) | ✓ (Pending Changes become the current content) | ✗ "To delete, unpublish first." |
| Unpublished | ✓ (updates directly) | ✓ | ✓ (reuses its URLs, FR-4) | — | — | ✓ (confirmed; blocked while linked, Launch) |
| Any visibility or removal status | as its Content State | as its Content State | as its Content State (Publish is synchronous; nothing is in flight) | as its Content State | as its Content State | as its Content State |
| Singleton (any state) | as its Content State | as its Content State | as its Content State | as its Content State | — | — |

No action is blocked by a visibility or removal status: Save, Preview, Publish and Discard stay available while the public site updates or a removal is pending. [Retry now] lives in the state block, not the action bar.

Any state with unsaved editor changes: Preview offers [Save and preview] / [Cancel]; Publish offers [Save and review publish] / [Cancel].

**Publish gate order:** (1) unsaved changes → the Save offer above; (2) validation: required English fields and formats (FR-26) → error summary, nothing opens; (3) parent live (FR-11) → banner, Publish unavailable; (4) Publish Review with only its applicable sections; (5) one synchronous Publish request. Its result is one of: **published** (Content State updates, "Published, updating public site", focus to the state block); **refused** with nothing changed and content kept: readiness errors → error summary, the MVP sensitive/Commercial block → refusal message in the Publish Review, a stale write → [stale-write conflict](#stale-write-conflict); or **unknown** after a lost connection: the editor re-reads the item (there are no unsaved edits at this point) and shows its actual state, never a guessed success or failure ([ASSUMPTION] re-read behaviour). Every Publish of NDA-Sensitive Content, including a republish from Unpublished, starts a fresh, unchecked checklist (FR-37); Retry now and automatic rebuilds of the same revision never ask for it again.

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

MVP (FR-20 to FR-23, FR-27). Method fixed by Architecture: password, then a 6-digit authenticator code (TOTP); backup codes for recovery. Components: Authenticator setup, Backup codes panel, Session list, Step-up dialog, Re-authentication dialog.

| Flow | Steps | Ends in |
|---|---|---|
| Two-factor setup (bootstrap or break-glass) | Sign in with username, password and the CLI-issued enrolment token → add the authenticator (QR + copyable setup key) → verify a code → backup codes shown once, "I have stored these codes" | A fresh sign-in with password + code. Setup never opens the CMS by itself |
| Restricted recovery | "Use a backup code" at the second step → Step 1 of 3 add the new authenticator → Step 2 store the new backup codes (old ones stop working) → Step 3 every session signed out | A fresh sign-in with password + the new code. Recovery never restores ordinary access or the previous page |
| Step-up | A sensitive operation older than the recent-authentication window opens the Step-up dialog | Back to that operation's confirmation; nothing runs until confirmed |
| Sessions | Account security lists sessions; Sign out everywhere (confirmed) | Sign-in |
| Re-authentication | Session expired on any page → dialog in place, page and edits kept | The same page, focus restored; an interrupted Save retried once |

Backup codes are never viewable after they are first shown. Lost password or every factor: the documented break-glass procedure, outside the CMS.

### CMS

| Surface | State | Treatment |
|---|---|---|
| Sign-in | Failure (any credential or factor) | One generic message that never reveals which factor or credential was wrong (FR-20). The username is kept. |
| Sign-in | Second factor: code expired | Says so in text (Draft copy); no time limit beyond the code's own validity. |
| Sign-in | Throttled or temporarily blocked (FR-21) | Says when the Owner can try again, without revealing which factor was wrong. Thresholds: OQ-4. |
| Sign-in | Recovery (FR-23) | Restricted: "Use a backup code" at the second step starts recovery, never ordinary access. Three steps, each announced as "Step N of 3" with focus on the step heading: add the new authenticator, store the new backup codes, sign out every session. It ends on "Done. Sign in again…" and a fresh sign-in with password and the new code; it never returns to the requested page directly. Failures stay generic. Lost password or every factor: the documented break-glass procedure (pointer text only). |
| Sign-in | Enrolment token (bootstrap or break-glass) | "Set up with an enrolment token": username, password and the single-use token (paste accepted). A password alone never opens setup. Then authenticator setup, backup codes shown once, and a fresh sign-in. An expired or used token says so (Draft copy) without revealing anything else. |
| Account security | Sessions, backup codes | Session list with "This session"; Sign out everywhere (confirmed, lands on sign-in); Regenerate backup codes (step-up, confirmation, codes shown once). |
| Any CMS page | Step-up needed | Step-up dialog naming the operation; on success back to that operation's confirmation; Cancel changes nothing and returns focus to the trigger. |
| Sign-in | Signed-out request to a CMS page | After sign-in, return to the requested page. |
| Session | Idle warning | `alertdialog` opened at least 2 minutes before idle expiry (20 seconds is the hard floor), with [Stay signed in]. The remaining time is plain text, not live (or updated at most once a minute). On [Stay signed in], focus and, where practical, the caret return to where they were. Timing: OQ-4. |
| Session | Expired | In-place re-authentication dialog (FR-27, D8) that takes focus; never silent. The page and its unsaved edits stay behind it while the browser context exists; no redirect. Username kept; password and authenticator code required. On success focus returns to where it was and an interrupted Save is retried once (it may meet a stale-write conflict). No guarantee only for an Owner-caused reload, a closed tab, a crash or a device failure. |
| Overview | Nothing needs attention | [ASSUMPTION] Each empty section is omitted and one line says nothing needs you (Draft copy). |
| List | Empty | [ASSUMPTION] One line naming the type and a "New ‹type›" action (Draft copy). |
| Editor | New / Draft | State block: Draft + explanation. |
| Editor | Unsaved | "Unsaved changes" beside Save + bullet in the document title; Publish offers [Save and review publish]. Leaving → dialog; closing the browser → native warning (FR-25). |
| Editor | Saving | [ASSUMPTION] Save shows a text busy state until the result is known ("Saving…", Draft copy). |
| Editor | Saved | "Saved HH:MM", announced politely. |
| Editor | Save failed | "Could not save. Your changes are still here." + [Try again]; announced as an alert. |
| Editor | Save validation failed (FR-26) | The Save is refused and nothing is saved; content is always kept. Format, size, unsafe-value and disallowed rich-text errors (URL, Slug and similar) show on their fields; with more than one, the error summary "Not saved. Fix N fields. Your content is kept." takes focus. The Save status keeps "Unsaved changes". A missing Case Study Class blocks Save with the same pattern. Missing required fields never block Save; incomplete Drafts still save. |
| Editor | Stale-write conflict (412) | See [Stale-write conflict](#stale-write-conflict): reason, local edits kept, no automatic retry, Copy my changes, explicit choice; silent reload only without unsaved edits. |
| Editor | Publish validation failed | Error summary, focus moves to it, errors associated with fields. Missing required English fields always block (FR-26). |
| Editor | Parent not live (child item) | Banner "Parent ‹type› is ‹state›. Publish it first."; Publish unavailable with that reason (FR-11). |
| Editor | Published, updating public site → Live | After a successful Publish the state block shows the new Content State and "Published, updating public site"; it moves to Live only when the public site serves the version, with a link to the live page (FR-29). Target ≤ 1 minute (NFR-PUB-1, provisional). Status changes are announced politely and never move focus. |
| Editor | Not confirmed | The public site's version cannot be read: "Not confirmed" with its explanation; never failed, never Live. |
| Editor, list, Overview | Public site update failed | Shown next to the Content State on all three (Overview at Launch) until the public site serves the version: reason, the public site keeps the previous version, the published revision is kept, whether automatic retries continue, and [Retry now]. Retry now needs no content input and no new NDA confirmation; afterwards the status returns to "Published, updating public site" and focus moves to the state block. |
| Editor | Publish refused | Nothing changed, content kept. Readiness errors → error summary; MVP sensitive/Commercial block → refusal message in the Publish Review; stale write → conflict banner; lost connection → the item is re-read and its actual state shown. |
| Editor | Pending Changes | Explanation + [Discard changes] in the state block; Publish changes in the action bar. |
| Editor | Live NDA-Sensitive Content never confirmed (LR-4, Launch) | State-block line (Draft copy) and an Overview listing; publishing again runs the checklist. |
| Editor | Unpublish/Delete blocked (Launch) | Info dialog naming each Published Dependant or referencing item with [Open]; "Nothing was changed"; never cascades (FR-31, FR-32). |
| Editor | Unpublished: removal statuses | Removal requested — still publicly reachable → Removed — verified ‹date›, or Removal failed — act now after 30 minutes with the emergency takedown link; announced per the status rules; Save, Preview and Publish stay available. |
| Editor | Parent selector (Case Study, Public ADR; Launch) | Editable only before the first Publish; afterwards status text "Parent: ‹title› — fixed after first publication" with a link. |
| Preview | Unsaved edits | [Save and preview] / [Cancel]; Preview never shows unsaved local edits. |
| Preview | Fails to render (UX-H8) | Preview bar stays with "PREVIEW · Not live · Could not render"; the page area shows only the failure message with its reason, [Try again] and [Back to editor]; focus moves to the message heading. Saved content is unchanged; nothing partial is shown. |
| Preview | CMS code differs from the public site's code (D5) | Notice line in the Preview bar (Draft copy), present at load, not announced; no cross-version parity claim. |
| Publish Review | Incomplete checklist | Activating Publish is a validation attempt, not a request: nothing is sent and no status changes; "Confirm all 8 items – N left"; focus moves to the first unconfirmed item. |
| Publish Review | Cancel | Nothing changes, nothing is recorded (FR-18, FR-36). |
| Publish Review | Publish refused after confirmation | Nothing is recorded; the next attempt starts with an unchecked checklist (FR-37). |
| Publish Review | Public site update fails after a successful Publish (Launch NDA) | The authorization stays bound to that revision and checklist version; "Not publicly visible yet" stays until the revision is visible; Retry now needs no new confirmation. A revision that never became visible is never reported as publicly visible or as published evidence. |
| Media | Rejected upload / Delete while referenced | Message naming allowed types and size; Delete blocked with the referencing items listed. |
| Media | Uploading / upload failed (Launch, UX-H8) | Progress bar with file name and percentage as text; start, completion and failure announced politely. Failure: reason, "The file was not added.", [Try again] / [Choose another file]; focus to the failure message. |

## Interaction Primitives

- **Keyboard first-class:** every control is reachable and operable by keyboard in reading order. Nothing depends on hover; touch and keyboard get the same functions.
- **Focus and sticky chrome:** focus is always visible (`{colors.focus}` ring) and never obscured (2.4.11). All sticky or fixed chrome together (header, compact header, action bar, Preview bar) never prevents reading or interacting with content at 320px, at 400% zoom or with the on-screen keyboard; 25% of the viewport height is the practical budget. When the height is insufficient, sticky is disabled and the controls sit in normal document flow (the action bar above and below the form). The action bar keeps one row of buttons at 320 (a label may wrap inside its button) and is not sticky on touch devices while a text field has focus. The Preview bar is in normal flow. Focus and scroll offsets come from the rendered dimensions, never from token heights; no brittle fixed-height assumptions under zoom or text spacing.
- **Disclosures** (Contact, Menu, State explainer, View options): a button with `aria-expanded`. Non-modal overlay disclosures (Contact, Menu, View options) close when focus moves outside the trigger/panel group or on an outside click; Escape closes them from anywhere; focus returns to the trigger only when focus was inside the disclosure. In DOM order the panel follows its trigger. Focused controls are never obscured by an open panel.
- **Dialogs** (CMS only): modal, focus trapped, background `inert`, Escape cancels. Content-first dialogs (Publish Review, blocked-operation, idle warning, re-authentication, step-up) put initial focus on the dialog title (`tabindex="-1"`); short destructive confirmations put it on Cancel. Height is capped to the available viewport with a scrolling content area. Mobile sheets offer an accessible Cancel near the top and at the bottom; there is no close icon. On cancel, focus returns to the trigger. After a successful action, focus moves to the resulting state block or another logical surviving element (list heading after Delete, state block after Discard or Publish), never to a removed element. One dialog at a time. [ASSUMPTION] No dialog opens on top of another; a confirmation inside Publish Review is its final button, not a second dialog.
- **Live regions:** each editor has one polite status region, present at page load, announcing short deltas only ("Saved 14:32", "Published, updating public site", "Live", "Not confirmed", "Public site update failed: ‹reason›", "Removal requested", "Removed — verified", "Your changes are copied", upload start, completion and failure). The state block is updated but is not a live region. "Unsaved changes" is announced at most once per dirty cycle. Save failure and "Removal failed — act now" use `role="alert"`; session expiry, step-up and the stale-write conflict use a dialog or banner that takes focus. Status changes that arrive without user action never move focus.
- **Unavailable controls:** `aria-disabled="true"`, still focusable, with the reason linked by `aria-describedby` and visible. Locked values are status text, not disabled inputs.
- **Links:** same tab everywhere, including external evidence links. Real links for navigation, buttons for actions. Links in text are underlined.
- **CMS feedback:** persistent and in place (state block, banners, field errors). No toasts, no email or push notifications (FR-29).

### Motion (Professional Launch; the Technical MVP is M0 only)

| Tier | Duration | Used for | Reduced motion |
|---|---|---|---|
| M0 state | Immediate | Focus, hover, pressed, current station, disclosure state; everything in the CMS at both milestones | Unchanged |
| M1 micro | 120–200ms, opacity/transform only, one mechanical ease-out | Sticky header swap, Menu and Contact open/close, decision/ADR connector highlight | Instant |
| M2 signature | ≤ 600ms total, decorative layers only | Homepage only: lit edge and tick scale brief mechanical activation on initial presentation (not on scroll-back) | Removed; final static state shown immediately |

Hard rules: text and meaningful content never wait for animation; M2 never blocks interaction or delays LCP and is the first thing cut if performance or complexity suffers. **Banned:** scroll-triggered reveals, continuous animation, parallax, scroll-jacking, glitch, layout-shifting animation, flashes (FR-39). No on-site motion toggle; no script-driven animation needed.

## Accessibility Floor

Behavioural. Visual contrast lives in `DESIGN.md → Colors`.

- **Target:** WCAG 2.2 AA on the public site in both themes and both locales, neither theme a reduced variant (FR-38, NFR-A11Y-1). The CMS meets 2.2 AA in the theme and language it offers (Dark, English). The MVP meets the NFR-A11Y-1 baseline; automated checks run in every CI build (NFR-A11Y-2).
- **Semantics and landmarks:** one `banner`, `main` and footer per page; CMS `nav` "CMS", `main`, region "Editor actions"; one H1 per page (the hero name on the Homepage); level nav as a breadcrumb `nav` + `ol` with `aria-current`; L-codes, wires, nodes, tick scales and the timeline bar are `aria-hidden`; evidence board is a real table; decisions are an ordered list. Every public page has a unique title in its locale; on client-side route changes focus moves to the new H1 and the title updates.
- **Names:** ADR ports include the ADR title; Evidence Label chips carry the hidden prefix; external links add "(external site)"; Language Switch names begin with the visible token; Theme switch uses a fixed name with `aria-pressed`. Every visually hidden or accessible-name string has a Ukrainian variant (Draft copy).
- **Language:** every page declares its locale; English parts inside a Ukrainian page declare `lang="en"` (3.1.2); the "УКР" token and Ukrainian CMS inputs carry `lang="uk"`, never their wrappers. Mixed-language accessible names are built from DOM text with `lang` spans, never from `aria-label`.
- **Forms:** visible labels, requirement and tier in words and in `aria-describedby`, errors identified in text, associated and announced (3.3.1, 3.3.3); the error summary takes focus; status messages per the live-region policy.
- **Authentication (3.3.8, 3.3.7; also the Architecture auth accessibility floor):** password managers and paste work on every field (`autocomplete="username"`, `current-password`, `one-time-code`); the one-time code is a single input that accepts paste; no CAPTCHA, puzzle or transcription test; the username is kept across the second factor, failures and re-authentication; an expired code says so; throttling says when to retry without revealing which factor. Authenticator setup never relies on the QR code alone: the setup key is copyable text. Backup codes are selectable text with copy and download, never an image. Recovery steps are announced ("Step N of 3") with focus on each step heading. The re-authentication and step-up dialogs follow the same rules and keep the page behind them intact.
- **Statuses (every new state):** visibility, removal, conflict, Preview failure and upload states are text in the state block, banner or message, never colour or icon alone; each change is announced per the live-region policy; after an Owner action focus moves to the resulting status text, after an automatic change focus stays put.
- **Redundant entry exception:** the NDA-safe Publishing Checklist resets on every review and after a failed publish. This is a deliberate, security-essential exception under 3.3.7, to be noted in the accessibility statement.
- **Targets:** every control at least `{spacing.target}` (44px), including the mobile Language Switch and checklist rows.
- **Reflow, zoom and text spacing:** no loss at 320 CSS px (1.4.10), under browser zoom and with 1.4.12 spacing; every component height is a minimum, text containers never use `overflow: hidden`, the hero may break onto more lines, fluid sizes are rem-based; long Ukrainian values wrap, keys never wrap, nothing truncates; narrow tables stack with preserved semantics.
- **Motion:** per the motion table; no content flashes more than 3 times per second.
- **Timing:** idle warning per CMS State Patterns; the absolute session limit must be evaluated against 2.2.1 Timing Adjustable (see Open Questions).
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
| The CMS UI is English; content authoring is bilingual through EN/УКР pairs. The Translation Status Indicator (Launch) appears in the Overview "Translations" section, the list's Ukrainian column and per-section missing counts in the editor, counting required Tier-1 fields only; its link opens the editor at the first missing field where practical | FR-17 |
| Publishing with missing Ukrainian Tier-1 (Launch, post-Launch updates) needs the warning and "Publish with English fallback"; missing English required fields always block | FR-18, FR-26 |

## Evidence & Disclosure

- **The chain:** Claim → Decision → ADR → Evidence is the structural spine of a Case Study. Decisions are structured (title, concise rationale, optional ADR link); the storage and authoring model is Architecture's.
- **Evidence Labels:** Commercial, Personal, Illustrative, always as text (FR-9). Project-level labels are Commercial or Personal; Illustrative marks diagrams, snippets and scenarios inside content; a Case Study's label is derived from its Case Study Class. (Confirmed by PRD FR-9 and PRD-H2, 2026-11-07: Commercial ⇒ NDA-sensitive and locked.)
- **Truthfulness:** readouts, timelines, outcomes, Project periods and evidence rows show only published, true data. No placeholders, invented labels, decorative metrics or empty links on any public page (LR-3).
- **Evidence Links:** public resources only (FR-10); validated (NFR-CI-2); same tab with the External marker.
- **Commercial work:** marked plainly with the Evidence Label chip (Commercial) and the statement note; no confidential code, screenshots or unapproved metrics; simplified original diagrams labelled Illustrative.
- **NDA-Sensitive Content (Launch):** a checkbox on Projects and Experience Entries; a Commercial Case Study is always NDA-sensitive (locked); Dependants show "Inherited from ‹parent›" (FR-35). A Project with the Commercial Evidence Label is NDA-sensitive by default, with the flag locked while Commercial applies ("Always NDA-sensitive — set by the Commercial Evidence Label"); on a change to Personal the flag becomes editable but stays checked until the Owner changes it. (Confirmed by PRD FR-9 and PRD-H2, 2026-11-07: Commercial ⇒ NDA-sensitive and locked.) Commercial classification is not the same as confidentiality: the checklist validates the actual content.
- **Safeguard:** changing the Evidence Label never removes NDA safeguards, bypasses a required checklist or alters the published version. All changes follow the Save/Publish lifecycle, and safeguards still apply to affected published content and Published Dependants.
- **Checklist runs:** the NDA-safe Publishing Checklist appears on every Publish of new or updated NDA-Sensitive Content, including a republish from Unpublished, never on Save (FR-36).
- **Authorized vs publicly visible (FR-37 as amended 2026-11-07):** the confirmation is recorded at Publish as an authorization bound to the exact Published Revision and checklist version; first public visibility is recorded and shown separately ("Publicly visible since ‹date time›" / "Not publicly visible yet"). A rebuild retry of the same revision needs no new confirmation; any new revision needs one. A revision that never became visible is never reported as published evidence. LR-4 counts only visible revisions: visible NDA-Sensitive Content that never passed the checklist (for example flagged after it went live) shows the LR-4 line and is listed in the Overview.
- **Newly sensitive live items (Launch):** when publishing a parent makes live descendants newly NDA-sensitive, the Publish Review lists them under "These live items become NDA-sensitive" before the unchanged checklist; one review authorizes the parent's revision and each listed live revision. Each descendant's state block then shows its inherited authorization ("…, through ‹parent title›"). Nothing is republished.

The 8 checklist items (copy from FR-36; the PRD wins on any difference):

1. No proprietary code, private repository links, internal documents, credentials or confidential business information.
2. Client and employer names appear only where disclosure is permitted. Otherwise they are anonymized.
3. Images and diagrams disclose no restricted screenshots or internal architecture artefacts.
4. Precise metrics appear only when they are public or explicitly approved.
5. Every example is classified with the correct Evidence Label: Commercial, Personal or Illustrative.
6. No fabricated outcomes, and no reconstructed details presented as verified.
7. Evidence Links point only to permitted public resources.
8. External disclosure approval from the PM or employer has been obtained where applicable.

## Responsive & Platform

| Width | Public site | CMS |
|---|---|---|
| 320 | Test floor. Two-row header; compact sticky with surname, Contact, Menu (Launch); readout stacked, key above value; Ukrainian header fits in real fonts (row 1 slack 15px, row 2 36px) | Every essential workflow works; action bar one row of buttons |
| 360 | Name and professional title visible in the first viewport in both themes and locales (FR-1) | — |
| < 720 | Evidence board stacked; decision wires removed, port under the rationale; mobile Case Study TOC | Publish Review as a full-screen sheet; nav as top bar + Menu; action bar at the bottom; list table stacked; Preview bar status line + control row with "View options" |
| 720–1100 | Readout bay in two rows (cells, then full-width timeline) | EN/УКР pairs stacked |
| ≥ 1100 | Readout bay in one row; Case Study rail; desktop compact sticky with direct nav (Launch) | EN/УКР pairs side by side; nav as left column; action bar at the top |
| ≥ 1280 | Content capped at `{spacing.page-max}`; bands, rules and grid full-bleed; hero name ≤ 148px | — |

- The header, hero and rail switch points are set by real-font fit in EN and UK, not fixed numbers (see Open Questions).
- **CMS mobile scope:** from 320px: sign-in including the second factor, two-factor setup, restricted recovery, Account security, step-up and re-authentication dialogs, Overview, lists and states including visibility and removal statuses and Retry now, editing text and saving, conflict and session-expiry recovery, Preview including its failure state, every confirmation including the Ukrainian warning and the NDA-safe Publishing Checklist, translation status. Long-form rich-text authoring and complex media work may be less optimised but must stay usable. Rich text is limited to paragraphs, subheadings, lists, links, emphasis and inline code.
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
3. Below, the readout bay (stacked on mobile, each key above its value) lists Role, Primary expertise and Experience from published Profile data.
4. She taps Contact; the disclosure shows the name and professional title, then email, GitHub and LinkedIn, in one interaction. After scrolling, Contact is in the compact sticky header.
5. **Climax:** within about 30 seconds, and before any visual effect matters, Lena can state the Owner's level, primary stack, role fit and how to make contact.
6. She copies the LinkedIn link into her notes.

Edge: on a slow connection with reduced motion, the content renders complete and readable; the M2 signature is absent and nothing waits. Landing on a Case Study: the header still gives identity, and the Contact disclosure gives the professional title and contact links; the level nav gives a route to the Project, Work and Home, and the Homepage introduction is not repeated.

### UJ-2. "Tomas checks whether the judgement is real before the interview panel." (Launch; MVP covers Projects only)

Tomas, an Engineering Manager, has 15 minutes on his laptop before an interview panel.

1. Tomas opens the forwarded deep link to the Portfolio CMS Case Study (also reachable from the footer's "How this site is built").
2. The level nav shows Home › Work › Project › Case Study; the Personal Evidence Label sits above the title.
3. He reads the summary, Role and Problem, and Key outcomes: achieved results only, with performance targets in Context.
4. The rail lists only sections that exist (Summary, Key outcomes, Context, Key decisions, Evidence); he jumps to Key decisions.
5. Each decision shows a title, a rationale and an ADR port; he opens "ADR-001 →".
6. The ADR shows Context, the Decision plate, Alternatives considered and Consequences, then a link back to its parent and the next sibling ("ADR 1 of m").
7. Back on the Case Study, the evidence board lists Repository, CI, Accessibility (statement or real test results), Performance and Process (the honest account of how BMAD and Claude Code contributed), each opening in the same tab with the External marker. Related records link to the parent Project and list the Public ADRs.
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
2. The MVP lands on Projects; at Launch the Overview ("What needs you") lists failed public site updates, unverified removals, Pending Changes, Drafts and translation gaps first.
3. The Projects list shows each item's state in words; "What the states mean" explains them.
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
- Public site update fails: the state block shows "Public site update failed", the reason, that the public site still shows the previous version and the published revision is kept, and whether it retries automatically; [Retry now] rebuilds without asking for any content. It also shows on the list and the Overview.
- The CMS cannot read the public site's version: "Not confirmed", never "failed" or "Live".
- Session expires mid-edit: idle warning first; after expiry, the re-authentication dialog opens over the editor; they enter password and code, the dialog closes and their unsaved content is still there.
- Unpublishing a Project (when Unpublish ships): the confirmation says its pages stay publicly reachable until removal is verified; the state block shows "Removal requested — still publicly reachable", then "Removed — verified ‹date›". If removal is not verified within 30 minutes: "Removal failed — act now" with the link to the emergency takedown procedure, and an external alert.
- Unpublishing a Project with Published Dependants (Launch): the dialog names each affected Case Study and Public ADR with [Open]; "Nothing was changed".

### UJ-5. "The Owner publishes an NDA-safe Commercial Case Study." (Launch only)

The Owner has already confirmed disclosure limits with the PM outside the product and wants to show judgement from confidential fintech work.

1. Signed in, the Owner opens the Draft Commercial Case Study from Case studies. Its NDA-Sensitive Content flag shows "Always NDA-sensitive" as status text; the parent Project's state is visible.
2. They anonymize the client and describe outcomes without internal metrics; the Commercial statement field is prefilled with the default wording and the hint "Edit if the client is named or the statement does not match what is shown"; they keep or edit it.
3. They attach a simplified original diagram in the Media field: meaningful, alt text in EN and УКР, Illustrative label. They confirm the Evidence Labels.
4. They Save and Preview in both themes and languages.
5. They choose Publish. The Publish Review shows what will happen, including the Commercial statement as it will appear, and the NDA-safe Publishing Checklist: 8 unchecked items, "0 of 8 confirmed".
6. With six items confirmed they press Publish: nothing is sent, "Confirm all 8 items – 2 left" appears, the two unconfirmed items are marked invalid and focus moves to the first of them.
7. They confirm the remaining items one by one and publish; the state block shows "Published, updating public site", with "NDA-safe Publishing Checklist confirmed ‹date time› for the current Published Revision" and, on its own line, "Not publicly visible yet".
8. **Climax:** when the public site serves the page, the status becomes Live and the visibility line changes to "Publicly visible since ‹date time›": what they authorized and when it became public are shown separately and truthfully.
9. Months later they edit the Case Study; the header keeps the authorization and visibility lines for the live revision and adds "Not confirmed yet for your pending changes"; publishing the Pending Changes starts a fresh, unchecked checklist.

Edges: reviewing item 3, they notice the image shows an internal dashboard and cancel; nothing is published or recorded, they replace the image and retry with a fresh checklist. If the Publish is refused after confirmation, nothing is recorded and the next attempt needs the checklist again. If the public site update fails after a successful Publish, the authorization stays, "Not publicly visible yet" stays, and Retry now needs no new checklist. Publishing the parent Project after flagging it NDA-sensitive lists the Project's live Case Study under "These live items become NDA-sensitive" in the same review. A Commercial Case Study whose parent is not live shows "Parent project is a Draft. Publish it first." and cannot be published. Republishing it after an Unpublish runs the checklist again.

## Milestone Scope

| Area | Technical MVP (staging) | Professional Launch | Could (not designed) | Won't |
|---|---|---|---|---|
| Pages | Static Homepage, Work, Project (MVP composition), Not-found | Full Homepage, Profile, Case Study, Public ADR, Accessibility statement (Should) | System view (post-Launch); global ADR index only if volume justifies it (UX deferral) | Contact form (at Launch) |
| Header | Basic static header: identity, nav, Contact disclosure, Language Switch; Skip link | Compact sticky header (desktop and mobile), Header menu (mobile), Theme switch, polished two-theme header | — | — |
| Tokens and themes | Semantic roles with Dark values, typography, spacing, chamfers, borders; no effects, no toggle | Light under the same roles, effects in reverse cut order, Theme switch | — | — |
| Public components | Level nav, Work index row (without Evidence Label and availability), slim Title band, Signal plate, Footer (contact), Focus ring, Buttons, Language Availability Indicator whole-item English Fallback notice (FR-15) | Hero Title band, Readout bay, Featured platform, Evidence Label chip, Role/Problem readout pairs, Decision item, ADR port, Key outcome row, Evidence board, Related records, Case Study rail, Mobile TOC, Commercial statement note, ADR decision plate, ADR sibling nav, External marker, Tier-2 boundary and link tags (FR-14) | — | — |
| Motion | M0 only | M1, M2 (Homepage) | — | — |
| CMS access | Sign-in (password + authenticator code), throttled state, two-factor setup with an enrolment token, backup codes shown once, restricted recovery ending in a fresh sign-in, Account security (session list, Sign out everywhere, Regenerate backup codes), step-up dialog, in-place re-authentication dialog, Sign out | — | — | — |
| CMS components | CMS nav, List table, State chip, State explainer, State block, Action bar, Field, EN/УКР field pair, Error summary, Banner, Dialog, Publish Review shell, Item actions (when Unpublish/Delete ship), Preview bar | Checkbox, NDA checklist, Slug field, Employer Disclosure field, Media field, Linked content | — | — |
| CMS content | Projects list + editor, EN/УКР pairs, state labels (full explanations optional, but the visibility statuses, including no success before Live and Retry now, are required in MVP, FR-29) | Overview, all types, Singletons, Media, Slug field, Linked content, full FR-34 explanations | Light CMS theme (UX decision; post-Launch) | — |
| CMS lifecycle | Draft, Save, unsaved/leave/failure, stale-write conflict, Save and Publish validation, Pending Changes, visibility statuses with Retry now, Publish refusal (incl. the MVP sensitive/Commercial block), Publish confirmation (early adoption of FR-34; cuttable under the capacity rule; built on the Publish Review shell), Discard confirmation; Unpublish/Delete for Projects with the removal statuses (cuttable; they ship with their confirmations) | Dependency and reference blocking, Preview Theme × Language, Translation Status Indicator, FR-18 warning, NDA flag, checklist, authorized vs publicly visible lines, newly sensitive live items block, LR-4 state, Commercial statement field, Parent selector, media upload progress and failure | — | Complex version history, diff/merge (PRD §7); queue, repair or code-rollback screens |
| Preview | Projects, no switches; failure state; code-version notice | All types (Singleton and Experience Entry targets per IA), Theme × Language | — | — |
| CMS register | Dark, English UI, M0, `{colors.error}` role | Same | — | — |

## Open Questions & Handoffs

- **Landed in the 2026-11-07 Update (Owner-approved):** UX-H1, UX-H2, UX-H3, UX-H4 (reduced to removal statuses), UX-H5 and UX-H7 (replaced by visibility and removal statuses), UX-H6, UX-H8, UX-H9 and the D5 notice. This answers OQ-1 (password + TOTP, backup codes, restricted recovery), the UX side of OQ-2 (Publish is synchronous; nothing is blocked while the public site updates), the OQ-4 re-authentication mechanism (in-place dialog), the OQ-5 upload states, the OQ-6 Preview failure state, FR-25 conflict presentation and Save-time format errors (they block the Save). Queue, repair and code-rollback screens are not designed and not needed.
- **Open after the 2026-11-07 Update (none blocks MVP stories that do not touch them):**
  - Where the emergency takedown procedure lives (link target from "Removal failed — act now").
  - Whether "Removal failed" also offers Retry now, and where removal status shows if the Owner deletes an Unpublished item before removal is verified.
  - How the CMS refreshes a status while an item stays open (re-derived at load; in-place refresh interval is Architecture's).
  - Which operations need step-up beyond regenerating backup codes, and whether per-session sign-out is offered besides Sign out everywhere.
  - Whether editor content survives restricted recovery started from the re-authentication dialog (the dialog offers Copy my changes first), and what happens to an open Publish Review when the session expires.
  - Post-restore review while automatic rebuilds are off: no Owner-facing CMS surface is designed; Architecture to confirm it is an operations task.
  - The Preview notice when the public site's commit cannot be read ([ASSUMPTION]: no notice).
- **Architecture handoffs (earlier, still open):**
  - OQ-2 timing: NFR-PUB-1 (~1 min) stays provisional until the publish-to-visible measurement (V2 gate).
  - OQ-3 public JS budget.
  - OQ-4 session idle and absolute limits, idle-warning timing, throttling thresholds; the absolute, non-extendable limit must be evaluated against 2.2.1 Timing Adjustable (UX makes no conformance claim; security review included).
  - OQ-10 token architecture for two themes, rendering strategy, media storage.
  - FR-38 no-wrong-theme-first mechanism; NFR-PRIV-2 storage of locale and theme preferences; font delivery under NFR-PRIV-1.
  - URL scheme within FR-4 and locale URL reach (PRD ambiguity #3); storage and authoring model for structured key decisions; rich-text editor technology within the Field constraints.
  - Project period: an optional, Owner-authored content-model addition not in FR-24; needs Architecture and PO/PM reconciliation.
  - Evidence Label and NDA rules: Project label options Commercial/Personal, Commercial ⇒ NDA-sensitive lock and the label-change rule need Architecture and PO confirmation (PRD ambiguities #4 and #5). PRD semantics are not silently changed.
- **Other PRD ambiguities:** #6 (Experience Entry "disclosure-sensitive" vs NDA-Sensitive) is handled by the single NDA-Sensitive Content checkbox, separate from Employer Disclosure; #10 (Launch may ship with no Commercial Case Study, while FR-9 and FR-36 stay Must); #11 (Homepage featured-reference blocking applies from Launch).
- **Content, not UX:** hero copy and band statement, Profile data, primary-expertise wording, Commercial statement per Case Study; every [Draft copy](#draft-copy) string needs Owner approval before Launch.
- **Real-font validation (done, [`mockups/key-validation-public.md`](mockups/key-validation-public.md)):** 320/360 UK header pass (row 1 slack 15px, row 2 36px at 320); 11px level nav pass (41px slack at 320), long titles handled by the wrap rule (stress label −77px → two lines, fits); UK desktop hero caps at 148px with 69px spare, EN fitted at 99%; 56px desktop compact sticky with direct nav passes in both locales; readout bay passes at all widths with key above value below 720. Still open: the header, hero and rail switch points as numbers.
- **Token contrast is not WCAG conformance:** components, states, keyboard use, zoom and responsive behaviour still need testing (NFR-A11Y-3).
