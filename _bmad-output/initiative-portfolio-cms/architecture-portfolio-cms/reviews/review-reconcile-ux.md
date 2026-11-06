# Review: Architecture spine vs finalized UX spines

- **Reviewed:** `architecture-portfolio-cms/architecture-portfolio-cms.md` (draft, 2026-11-06)
- **Against (authoritative for experience and visuals):** `ux-portfolio-cms/EXPERIENCE.md`, `ux-portfolio-cms/DESIGN.md`, `ux-portfolio-cms/ux-portfolio-cms.md` (Handoff to Architecture), `ux-portfolio-cms/review-resolution.md`
- **Context:** `architecture-portfolio-cms/.memlog.md`; tracked handoffs UX-H1..UX-H5
- **Date:** 2026-11-06 · read-only review, no edits to any input

## Verdict

Nearly every UX-to-Architecture handoff is answered, deferred with a revisit condition, or gated by a named spike, and the core UX behaviour is kept: operation statuses vs Content States, the in-flight blocks, the Preview mechanism, the ≥ 2 min idle warning, FR-27, the authored-only Evidence board and the eight-item checklist. Three decisions still change approved UX without a UX-H handoff:

- the failed-after-exposure Publish case falsifies the approved "Publish failed" copy;
- restricted recovery replaces the UX recovery outcome;
- new Owner-facing auth surfaces (enrolment, backup codes, step-up) have no UX design at all.

Three OQ sub-items are unanswered: the Preview render-failure state, the media upload progress/failure states, and Save-time format-error persistence.

**Totals:** Critical 0 · High 3 · Medium 12 · Low 14.

---

## 1. Handoff coverage (EXPERIENCE → Open Questions & Handoffs; ux-portfolio-cms.md → Handoff to Architecture)

| UX handoff | Spine answer | Status | Notes |
|---|---|---|---|
| OQ-1 sign-in, second factor, recovery, within the auth accessibility floor | AD-14 password + TOTP, backup codes, restricted recovery, break-glass CLI | **Decided**. Accessibility floor not carried over (M1). Recovery outcome changed (H2). New surfaces unrouted (H3) | — |
| OQ-2 in-flight semantics (Save / Discard / Unpublish / Delete while Publishing…) | AD-5 "Save and Preview allowed; Publish, Discard, Unpublish and Delete of that item blocked (409)" | **Decided** | Matches the UX Publish ✗ cell. UX copy for the new ✗ cells sits in UX-H4 with the wrong timing (M3) |
| OQ-2 Publishing… past the NFR-PUB-1 target | AD-11 lazy deadlines → `needs_attention`; UX-H5 | **Decided + routed (UX-H5)** | Site-wide lane effects not routed (M4) |
| OQ-2 whether the state block updates in place or on reload | Implied only by AD-11 "CMS polling" as an observation trigger | **Implicit** (M3) | — |
| OQ-3 public JS budget | AD-17 measurement-first, SP-F2 | **Gated / deferred with revisit** | — |
| OQ-4 idle/absolute limits, idle-warning timing, throttling, 2.2.1, re-auth mechanism within FR-27 | AD-14: 30 min idle, 24 h absolute, warning ≥ 2 min, throttling provisional, "in-place re-authentication dialog" | **Decided (provisional)** | 2.2.1 treated: "the 20-hour WCAG exception is never used to justify the 30-min idle limit". Change from banner to dialog not routed (M2) |
| OQ-5 media types and limits | AD-16 JPEG/PNG/WebP, 10 MB, 40 MP, problem docs name formats/limits | **Decided (provisional, SP-M1/M2)** | — |
| OQ-5 upload progress and failure states | — | **Unanswered** (M6) | — |
| OQ-6 how real-component Preview is achieved | AD-13 + AD-24 shared render-model builder, SP-6 parity suite | **Decided + gated** | — |
| OQ-6 Preview render failure | — | **Unanswered** (M5) | — |
| OQ-10 token architecture, rendering strategy, media storage | AD-17 tokens pipeline; AD-12 static export; AD-16 private object storage | **Decided** | The divergence mechanism can bypass UX (M11) |
| FR-38 no wrong theme first | AD-17 pre-paint script, SP-F3 | **Decided + gated** | No-JS edge undocumented (L2) |
| FR-25 conflict detection | AD-5 `edit_version`/ETag, 412 with saved-at / saved-from | **Decided** | Matches the stale-save banner ("when and where") |
| NFR-PRIV-2 locale/theme preference storage | Deferred: "Locale/theme preference storage (cookie vs localStorage)" | **Deferred with revisit** | — |
| Font delivery (NFR-PRIV-1) | AD-17 `next/font/local`, families/weights/subsets match DESIGN | **Decided** | Licence and Ukrainian glyph checks required |
| URL scheme (FR-4), locale URL reach (ambiguity #3) | AD-8, AD-19 | **Decided** | Internal inconsistency on locale-less URLs (M9) |
| Structured key-decision storage | AD-4 "embedded in the Case Study body with stable IDs and indexed ADR links" | **Decided** | — |
| Rich-text editor within the Field constraints | AD-18 schema; Tiptap candidate; SP-F4a / SP-F4 | **Gated** | SP-F4 does not cite the UX Field constraints or mobile use (L6) |
| Save-time format error blocks persistence? (FR-26) | — | **Unanswered** (M7) | — |
| Project period (Architecture + PO) | AD-4 + PRD-H1 | **Decided, routed to PRD** | UX "[Pending …]" markers not routed for removal (L8) |
| Evidence Label options, Commercial ⇒ NDA lock, label-change rule (Architecture + PO) | AD-4, AD-9 + PRD-H2 | **Decided, routed to PRD** | Same as above (L8) |

### UX-H1..UX-H5 check

| Handoff | Consistent with spine? | Timing OK? | Note |
|---|---|---|---|
| UX-H1 NDA "These live items become NDA-sensitive" block, checklist unchanged | Yes (AD-9 parent review covers newly sensitive live descendants) | Launch, OK | Descendant-side display of inherited confirmations not covered (L9) |
| UX-H2 Parent editable only before first publication | Yes (AD-4 trigger rule) | Launch, before dependent stories, OK | — |
| UX-H3 DESIGN ADR-row / evidence-bus vs authored-only rows | Yes (AD-4 "never auto-generated ADR rows") | Launch, OK | Must also cover DESIGN frontmatter tokens (L13) |
| UX-H4 "Unpublishing…" + in-flight matrix cells | Yes (AD-10 `unpublish` is a lane operation) | **Partly wrong**: the Discard-while-Publishing cell is MVP (M3) | — |
| UX-H5 Publishing… copy + `needs_attention` presentation | Yes | MVP, OK | Scope too narrow: Publish failed copy (H1) and site-wide lane (M4) |

---

## 2. Findings

### High

**H1. "Publish failed" copy is falsified by the spine's failed-after-exposure case, and no handoff covers it.**
- Spine, AD-9: "Failure after exposure keeps them as an "exposed, not Live" audit record with exposure timestamps on the publication row". The same model appears in AD-11 A6 (repair = rebuild the DB live set) and in the memlog scenario "production switched, final business preconditions unsatisfiable".
- UX (approved, MVP): Voice "Publish failed. The live site is unchanged and your changes are kept."; Content States "Publish failed — 'Nothing public changed. Your content is kept.'"; CMS states "describes the live site accurately".
- UX-H5 corrected the same over-promise for Publishing… only ("instead of promising the public site is unchanged", memlog #96). For a failed publish after exposure, the Owner is told nothing public changed when a candidate, possibly NDA-sensitive, was served. FR-29 requires an accurate statement.
- **Fix:** extend UX-H5, or add UX-H6 (MVP): define a Publish failed variant for the exposed case, e.g. "was briefly visible, then restored", with the exposure window from the publication row. Have the API expose an `exposed` flag on the failed operation so the CMS can pick the copy.

**H2. Restricted recovery replaces the approved UX recovery outcome without a handoff.**
- Spine, AD-14: "Restricted recovery: backup-code sign-in yields `recovery` only → re-enrol TOTP, verify it, rotate codes, revoke all sessions → fresh TOTP sign-in for `owner`."
- UX, CMS State Patterns: "Sign-in | Recovery (FR-23) | Generic messages; on success, return to the requested page." UJ-4 and the Milestone Scope list only a "recovery entry".
- The Owner-approved security design (memlog #118) is sound. The UX outcome is no longer true, though: there is no return to the requested page, and there are mandatory re-enrolment, code-rotation and second-sign-in steps. FR-23 recovery must be documented and tested before the MVP is complete.
- **Fix:** route a UX handoff (MVP) for the recovery flow screens and copy, and for the post-recovery "fresh sign-in" step. The return-to-page behaviour applies only after the final `owner` sign-in.

**H3. New Owner-facing auth surfaces have no UX design and no UX-H handoff.**
- Spine, AD-14:
  - "the bootstrap session is `enrolment` only" (the first TOTP enrolment surface);
  - backup codes: "generation, viewing, consumption and regeneration restricted to the right contexts";
  - "Step-up re-authentication for sensitive operations (10 min, provisional)";
  - gate coverage of "factor enrolment and removal, password change, … session management".
- UX: the CMS IA has only "Sign-in including the second factor (+ recovery entry)" and Sign out. There is no enrolment, backup-code display, step-up prompt or account-security page. Dialog rules allow "One dialog at a time", and a step-up prompt during Publish Review or the re-auth dialog would collide with that.
- Enrolment is on the MVP critical path: the Owner cannot reach the `owner` context without it. These surfaces must also meet the Accessibility Floor (3.3.8).
- [Guess] The 3.3.8 implications most likely to bite are a manual-entry secret as an alternative to the QR code, and a copy/download option for backup codes.
- **Fix:** route a UX handoff (MVP) listing every auth surface the gate enumerates. State which operations are "sensitive" for step-up, and say explicitly that Save and Publish are not, or design the interruption.

### Medium

**M1. The auth accessibility floor is not recorded as a constraint in AD-14 or SP-A3.**
- UX, Accessibility Floor → Authentication: "password managers and paste work on every field (`autocomplete="username"`, `current-password`, `one-time-code`); the one-time code is a single input that accepts paste; no CAPTCHA…; the username is kept…; an expired code says so; throttling says when to retry". The UX calls these "also Architecture constraints under OQ-1".
- Spine: "generic failure responses" and "account delays after 5 failures". No retry time is exposed, so "Too many attempts. You can try again after ‹HH:MM›" cannot be rendered. No CAPTCHA is only implicit ("only email/password and two-factor plugins").
- [Guess] With TOTP, "expired code" cannot be told apart from "wrong code". The UX expired-code state most plausibly maps to expiry of the pending second-factor challenge, and that pending window is itself a time limit the UX says should not exist ("no time limit beyond the code's own validity").
- **Fix:** add the floor as AD-14 rules and SP-A3 checks:
  - a `Retry-After` / retry-at field in the throttling problem document;
  - the length of the pending 2FA window and the copy shown when it lapses;
  - an explicit "no CAPTCHA / challenge plugin".

  Route the expired-code reinterpretation as a UX handoff.

**M2. Session-expiry presentation changed from banner to dialog without a handoff, and the re-auth path has gaps.**
- Spine: AD-14 "FR-27: in-place re-authentication dialog"; AD-5 "After in-place re-authentication the pending Save is retried with its original `If-Match`".
- UX: Banner "session expiry (`role="alert"`)"; Draft copy "Your session has ended. Sign in again to continue." + [Sign in again]; "The username is kept for re-authentication".
- The UX explicitly allows Architecture to choose the mechanism, so this is not a contradiction. Three things are unaddressed:
  - the dialog content (password + TOTP in one modal; username kept);
  - the automatic Save retry, a behaviour the UX does not describe;
  - re-authenticating with a backup code yields `recovery` (AD-14), which cannot Save, so FR-27 content preservation fails on that path.
- **Fix:** route a UX handoff for the re-auth dialog. Restrict re-auth to TOTP, or state what happens with a backup code.

**M3. In-flight matrix cells: the copy is handed off with the wrong timing, and in-place update is only implied.**
- Spine, AD-5: "Publish, Discard, Unpublish and Delete of that item blocked (409)". Open Handoffs: UX-H4 "…in-flight matrix cells | MVP only if Unpublish ships in MVP; otherwise Launch".
- UX: Discard (with confirmation) is MVP (Milestone Scope → CMS lifecycle). The matrix cell "Publishing… | Discard: Architecture (OQ-2)" therefore needs a visible reason in MVP ("Every blocked action says what to do next").
- The spine never states that the state block updates in place without reload. That is only implied by "CMS polling" in AD-11.
- **Fix:** split the in-flight matrix cells out of UX-H4, or fold them into UX-H5 as MVP. State the polling and in-place update decision explicitly, and note that polling never extends idle (already in AD-14).

**M4. Site-wide lane states have no UX surface; UX-H5 is item-scoped.**
- Spine: AD-10 "The lane stays closed while any operation is `needs_attention`; only `repair` may run". Operation kinds include `code_release` and `repair`. AD-11 "repair is Owner-initiated from `needs_attention`".
- UX: Publishing… and Publish failed are per item. "Other items may queue" has no presentation.
- A code_release, which belongs to no item, can close the lane and leave every Publish showing Publishing… indefinitely. Nothing tells the Owner why or where to repair.
- **Fix:** widen UX-H5 to a site-level publishing status (Overview at Launch; a Projects list banner at MVP). Cover "queued behind another operation", "publishing paused: needs attention" and the location of the repair action.

**M5. The Preview render-failure state (the OQ-6 failure half) is unanswered.**
- UX: "Preview | Fails to render | Deferred to Architecture with OQ-6."
- Spine: AD-13 and AD-24 define the mechanism and the parity suite, but never what the Owner sees when rendering fails. Possible causes include an upgrade function or contract version that cannot be materialized ("fails before build with an explicit reason" is stated only for publication), a missing draft media variant, or the API being down.
- **Fix:** decide the failure response (problem document → CMS error page in the Preview shell with [Back to editor]) and route the copy as a UX handoff.

**M6. Media upload progress and failure states (the OQ-5 second half) are unanswered, and the spine adds an asset state without routing it.**
- UX: "Upload progress and network failure: Architecture (OQ-5, OQ-10 media storage)".
- Spine, AD-16 adds "row `processing` → objects written → `ready`", content-hash dedup ("returns the existing asset row") and a proxy hard size limit. There is no progress mechanism (a streamed proxy upload versus the presigned fallback changes what progress can be shown) and no Media field state for `processing` or a deduplicated asset.
- **Fix:** decide the progress/failure semantics and route a Launch UX handoff for the Media field states.

**M7. Save-time format-error persistence (FR-26) is unanswered, and the spine's validation may block more than UX allows.**
- UX, Field: "Only a missing Case Study Class blocks Save (FR-9); whether a given format error blocks persistence is an Architecture input."
- Spine: AD-4 "editorial content … validated by Zod at the API write boundary"; AD-18 "URL validation and reference validation, enforced server-side"; AD-5 "validation → 422".
- Read literally, any invalid URL or slug format rejects the whole Save with a 422. That may be acceptable, since the UX keeps content client-side, but it is not stated, and the "Incomplete Drafts still save" boundary (required vs format) must be explicit in the Zod Save schema versus the Publish schema.
- **Fix:** add a rule naming which validations are Save-blocking (422) and which are Publish-only.

**M8. The theme milestone sentence is ambiguous for the CMS.**
- Spine, AD-17: "MVP public site and CMS are Dark-only; Light + switch at Launch."
- UX: "CMS … Dark theme only, at both milestones"; Milestone Scope "Light CMS theme (UX decision; post-Launch)" under Could; DESIGN "Dark only, at both milestones".
- **Fix:** reword to "Public site: Dark-only at MVP, Light + switch at Launch. CMS: Dark-only at both milestones."

**M9. AD-8 and AD-19 disagree on locale-less URLs, risking the remembered-locale behaviour.**
- Spine: AD-8 "locale-less paths canonicalize to `/en/`" vs AD-19 "Locale-less URLs serve static English pages with a minimal early client-side redirect only when a Ukrainian preference was explicitly stored".
- UX, Public State Patterns → Locale: "Remembered choice, else English; explicit URL beats stored preference".
- If "canonicalize" is built as a host redirect to `/en/`, that explicit URL always wins and a stored Ukrainian preference never applies.
- **Fix:** state in AD-8 that canonicalization is `rel=canonical` / alternate metadata only, with no HTTP redirect for locale-less paths. SP-7 already tests "preference from a previous session".

**M10. A localized not-found page is not guaranteed by the delivery rules.**
- Spine: AD-12 "custom 404" (singular); AD-8 "return 404 (no 410)".
- UX: Not-found "Non-existent, Draft, Unpublished, any locale", with Ukrainian copy "Сторінку не знайдено" and links to Home/Work "in the current locale" (MVP).
- [Guess] Many static hosts serve one 404 document. Per-locale 404s need host routing rules.
- **Fix:** add a per-locale 404 (`/uk/*` → Ukrainian not-found) to the host requirements in SP-H1 / AD-12.

**M11. The token divergence mechanism can change DESIGN.md visuals without a UX handoff.**
- Spine: AD-17 "`divergences` list with reasons … DESIGN.md drift is a non-blocking PR warning and blocks only at the pre-Launch gate unless listed as a reviewed divergence." Open Handoffs: "Finalized PRD and UX documents are never silently rewritten; each handoff lands through a `bmad-prd` or `bmad-ux` Update".
- A reviewed divergence in `tokens.json` can override an approved DESIGN token with no UX record. This is exactly the silent change the Open Handoffs rule prohibits.
- **Fix:** require each `divergences` entry to cite a UX-H id, or a DESIGN.md update, before the pre-Launch gate.

**M12. MVP NDA/Commercial rejection (409) has no MVP UX and no stated MVP data default.**
- Spine: AD-9 "MVP (no NDA review gate): the backend rejects Publish of effectively NDA-sensitive or Commercial content (409)"; AD-4 "Project Evidence Label is Commercial or Personal".
- UX MVP: no Evidence Label field or chip, no NDA flag (Milestone Scope: Checkbox and NDA are Launch), and "Every blocked action says what to do next".
- Either MVP Projects have no label or flag in W, which makes the 409 unreachable (then say so), or the MVP editor needs a field the UX MVP does not include plus blocked-reason copy.
- **Fix:** state the MVP default (e.g. label absent → treated as Personal/non-sensitive and not editable) or route a UX handoff.

### Low

- **L1. Client-side route-change focus.** UX Accessibility Floor: "on client-side route changes focus moves to the new H1 and the title updates". AD-12 static export keeps Next.js client navigation (SP-4 "Client navigation across a release switch"), but AD-17 and AD-19 list no such test. Add it to the Playwright or accessibility suite.
- **L2. Theme no-JS edge undocumented.** AD-19 documents the locale limitation ("with JS disabled after a stored preference, locale-less URLs show English"). The analogous theme case (stored Light preference, JS disabled → system theme) is not documented against "never the wrong theme first".
- **L3. Ops email alerts vs the UX "no email".** AD-22: "publishing failures/unresolved operations. External monitor with email alerts". UX Interaction Primitives: "No toasts, no email or push notifications (FR-29)". The PRD only says such notification is "not required". State that ops alerting is outside CMS feedback.
- **L4. Cross-item Preview targets.** UX: Experience Entries/Profile → Profile page "and the Homepage readout"; Homepage → Homepage. AD-13 "Preview renders the last saved W" does not say a target page composes one item's W with the live set of the others. AD-24 related-item data covers it implicitly.
- **L5. [Try again] and stale review.** AD-10 "Try again creates a new operation". Confirm that [Try again] goes through Publish Review with a fresh checklist (UX FR-37 row). A 412 at Publish Review confirm (W changed since review, AD-5) has no UX state.
- **L6. Mobile CMS scope.** UX: "every essential workflow also works on a phone from 320px"; rich text "may be less optimised but must stay usable". SP-F4 criteria list "keyboard accessibility" but not touch or 320px use or the Field rich-text constraints (Tab leaves the field, named toolbar with `aria-pressed`). AD-20 Playwright smoke does not name 320.
- **L7. Motion.** The capability map binds FR-39 to AD-17, but AD-17 has no motion rule. Not a contradiction, since UX owns motion. Cite the EXPERIENCE motion table (MVP M0 only, CMS M0 always, reduced-motion behaviour, no script-driven animation) and add reduced-motion to SP-F3 (memlog FE-3 already says "verify … reduced motion").
- **L8. Stale UX pending markers.** "[Pending Architecture/PO confirmation, see Open Questions.]" (Evidence Label chip, Evidence & Disclosure) and the Project period handoff are resolved via PRD-H1/H2. No UX handoff exists to clear them from EXPERIENCE.md.
- **L9. Inherited NDA confirmations.** AD-9 records `inherited` confirmations on descendant revisions. The descendant's state-block NDA line and LR-4 line for inherited coverage are outside the UX-H1 scope.
- **L10. "Live" observation scope.** AD-11: "'Live' means the production hostname serves the marker …, not every CDN edge". The UX "View live page" link may briefly show a stale edge. Mention this in UX-H5.
- **L11. SVG input banned.** AD-16 bans SVG input ("no SVG, GIF, HEIC or AVIF input"), while UJ-5 attaches "a simplified original diagram". The Owner must rasterize. Make sure the rejection copy names this.
- **L12. Idle activity definition.** AD-14: "Passive reads, polling and Server Component requests never extend"; heartbeat is "input-triggered". Long Preview or Publish Review reading with scroll only may expire unless scrolling counts as input. Define it so the ≥ 2 min warning stays meaningful.
- **L13. UX-H3 must cover tokens too.** DESIGN frontmatter `evidence-board.adrRowIndicator` / `adrRowColor` feed `tokens.json` via `reconciledWith`. UX-H3 should cover the frontmatter as well as the prose.
- **L14. MVP identity data source.** AD-4 "MVP implements the Project spine only", but the MVP static Homepage and header need name, professional title and contact links (UX IA; FR-2/FR-3). AD-6 "Public interface strings live in repository-managed locale files" excludes content. State where MVP identity data lives.

---

## 3. Checked and consistent (no finding)

- **Publishing… / Publish failed** as operation statuses, never Content States: AD-4 "distinct from publication operation status".
- **Publish failed** persists and W is kept: AD-4 "a failed publish keeps W"; AD-10 [Try again] as a new operation.
- **Publish never uses unsaved content:** AD-5 "builds the candidate from the persisted W at that version" matches [Save and review publish].
- **Preview:** AD-13 matches the UX in full:
  - same components and last saved W;
  - links leaving the item go to live pages;
  - Owner-only, no-store and noindex;
  - Launch theme and locale toggles;
  - Preview bar excluded from DOM parity, in line with the always-Dark CMS bar.
- **Session timing:** idle warning ≥ 2 min and 2.2.1 handling (AD-14); FR-27 content preserved while the browser context exists (AD-14, AD-5 normal conflict handling after re-auth).
- **Evidence board:** fixed vocabulary and authored-only rows (AD-4); Public ADRs reached via ports and Related records (memlog DM-21).
- **NDA checklist:** eight items unchanged, fresh on every review, recorded only at Live (AD-9 PENDING → effective in the Live transaction). The internal "exposed, not Live" audit record is not shown as a confirmation.
- **Locale behaviour:** no browser-language inference, explicit URL wins, English default, `lang` per page and per fallback section, CMS English-only (AD-19).
- **Never wrong theme first:** pre-paint script, system default, stored preference wins (AD-17, SP-F3).
- **Fonts:** families, weights and subsets match DESIGN Typography; self-hosted under NFR-PRIV-1.
- **Rich-text node set** matches the UX list (AD-18).
- **Not-found semantics** (404 for non-existent, Draft, Unpublished, deleted) match FR-4 / FR-31 (localization gap noted in M10).
- **MVP vs Launch split:**
  - Project spine only (AD-4);
  - media at Launch (AD-16);
  - Preview toggles at Launch (AD-13);
  - public Light at Launch (AD-17);
  - MVP slug generated with the Slug field at Launch (AD-8, PRD-H3);
  - Unpublish/Delete cuttable, backend rejects unshipped transitions "with no misleading UI" (AD-4).

## 4. Recommended handoff updates (summary)

| Action | Milestone |
|---|---|
| Extend UX-H5: Publish failed copy for the exposed case (H1); site-level lane status, queued, paused and repair (M4); Live = hostname note (L10) | MVP |
| New UX-H: auth surfaces — recovery flow outcome (H2), enrolment, backup codes, step-up, account security (H3), re-auth dialog content and the backup-code edge (M2), expired-code and throttling copy mapping (M1) | MVP |
| Split UX-H4: move the Publishing… matrix cells (Discard/Unpublish/Delete reasons) to MVP (M3) | MVP |
| New UX-H: Preview render-failure state (M5) | MVP |
| New UX-H: Media upload progress, `processing` and failure states (M6) | Launch |
| UX-H3: include the DESIGN frontmatter ADR-row tokens (L13) | Launch |
| UX-H (or a note to the UX Update): clear the "[Pending Architecture/PO confirmation]" markers after PRD-H1/H2 (L8) | Launch |
| Spine-only clarifications, no UX change: M7, M8, M9, M10, M11, M12, L1–L7, L9, L11, L12, L14 | — |
