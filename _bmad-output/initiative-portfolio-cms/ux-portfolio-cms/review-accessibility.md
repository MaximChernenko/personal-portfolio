# Accessibility Review: Portfolio CMS UX spines

Lens: WCAG 2.2 AA plus practical keyboard and screen-reader behaviour. Targets reviewed: `EXPERIENCE.md` (primary), `DESIGN.md`, key-screen mocks `.working/key-cms-editor.html`, `key-cms-publish-review.html` and `key-cms-preview.html`. Decisions checked against `.memlog.md` and the PRD a11y requirements (NFR-A11Y-1..3, FR-13/14/15, FR-19..37). Reviewed 2026-11-04.

## Verdict

The spines are a strong base. Semantics, accessible names, colour-independent state, target sizes, reduced motion, the dialog focus lifecycle and the NDA fieldset are specified well. The mocks mostly implement them correctly: errors are associated, `aria-invalid` is set, the background is `inert`, and unavailable actions use `aria-disabled` with a stated reason. The real gaps are in four places: sticky chrome and open disclosures colliding with focus visibility and reflow, the approved Language-switch name, where dialogs place initial focus, and sign-in/MFA, which is not specified at all. There are no critical findings, but the five High rules below should be added before the spines are promoted.

Counts: **Critical 0 · High 5 · Medium 10 · Low 6.**

---

## High

### H1. The sticky chrome has no height budget, so it breaks reflow and Focus Not Obscured at zoom and with the on-screen keyboard
- **SC:** 1.4.10 Reflow, 2.4.11 Focus Not Obscured (Minimum)
- **Where:** EXPERIENCE §Component Patterns → CMS → Action bar, Preview bar; §Accessibility Floor → Reflow and zoom; DESIGN `action-bar`, `preview-bar`, `header` (compact). Mocks: `key-cms-editor.html` (the 320 action bar wraps to about 150px; `.form` has 150px bottom padding), `key-cms-preview.html` (the bar has two rows at 360).
- **Scenario:** at 400% zoom on a 1280×1024 window the viewport is about 320×256 CSS px. In the CMS, the mobile top bar (57px, if sticky) plus the wrapped bottom action bar (about 150px) take about 80% of the height. Roughly 50px of the form is left visible, and scroll-padding cannot keep a focused field and its label in view. On Android the bottom bar rides above the on-screen keyboard and covers the textarea being typed in. In Preview, a *fixed* two-row Preview bar (about 110px) stacks with the public compact sticky header (52px) and covers more than 60% of a 256px viewport. Scroll-padding fixed to token heights also under-reserves whenever the bar wraps (text spacing, Ukrainian strings, zoom).
- **Fix (spine rule, Interaction Primitives → Focus):**
  1. *Sticky budget:* all sticky or fixed chrome together never covers more than 25% of the viewport height.
  2. Below a height threshold, for example `(max-height: 500px)`, the action bar, Preview bar and compact header stop sticking. The action bar is then placed in normal flow above and below the form.
  3. At 320 the action bar keeps its buttons on one row, at most 64px (`{spacing.16}`). A button label may wrap inside its own button, but the bar may not wrap into a second row. The Save status may sit on a single line above the buttons only while the total stays within the budget.
  4. Scroll-padding is set from the bar's rendered height, not from the token.
  5. On touch devices, the bottom action bar is not sticky while a text field has focus.
  6. The Preview bar is in flow, pushing the page down, not `fixed`. It may stick only when the sticky budget allows it, and the document title keeps the "Preview –" prefix as the persistent marker.

### H2. Open Contact and Menu panels can hide the focused element, and Escape takes focus away
- **SC:** 2.4.11, 2.4.3 Focus Order
- **Where:** EXPERIENCE §Component Patterns → Contact disclosure ("may cover header row 2", H3), Header menu; §Interaction Primitives → Disclosures.
- **Scenario:** the Contact panel is open on mobile and covers header row 2 (Work, Profile, language, theme). The user tabs past Close. If the panel sits next to its trigger in the DOM, the next focus stop is Work, which the panel hides completely. The 2.4.11 exception for user-opened content only applies if the user can reveal the focused item *without moving focus*. The spine's Escape behaviour ("return focus to the trigger") moves focus, so the exception does not apply. The Menu sheet has the same problem when Tab leaves it into the page content it covers.
- **Fix (spine rule, Disclosures):**
  - A non-modal disclosure that overlays content (Contact, Menu, View options) closes when focus leaves it (on `focusout` to outside the panel and trigger).
  - Escape closes it from anywhere. Focus returns to the trigger only if focus was inside the panel; otherwise focus stays where it is.
  - In DOM order the panel follows its trigger directly.
  - Alternative for Contact on mobile: push header row 2 down instead of covering it.

### H3. The approved Language-switch name fails Label in Name and lacks language marking
- **SC:** 2.5.3 Label in Name (A), 3.1.2 Language of Parts, 4.1.2
- **Where:** EXPERIENCE §Voice and Tone → Public approved strings ("Language switch (H1)"), §Component Patterns → Language switch, UJ-3 step 2.
- **Scenario:** the visible label is "УКР" but the accessible name is "Switch to Ukrainian". A speech-input user who says "click УКР" gets no match. The mirror case fails the same way: visible "EN" in the Ukrainian UI with a Ukrainian action name. "УКР" on an English page is Ukrainian text with no `lang`, so screen readers mispronounce it. The spine also calls it a "control". It navigates to another URL, so it should be a link, not a button.
- **Fix:** the Language switch is a link (`<a href hreflang>`). Its accessible name *starts with* the visible text, and the explanation follows as visually hidden text, e.g. "УКР – Українська версія" / "EN – English version". The visible token carries `lang` for the target language. This is a pattern rule independent of the Ukrainian wording, which is still a known pending item. Replace the approved string "Switch to Ukrainian" with the label-first form.

### H4. Dialogs don't specify where initial focus goes for content-first dialogs, or where it goes after a confirmed action
- **SC:** 2.4.3, 1.3.2 Meaningful Sequence, 3.3.4 Error Prevention (spirit of FR-18/FR-36)
- **Where:** EXPERIENCE §Component Patterns → CMS → Dialog, Publish Review; §Interaction Primitives → Dialogs. Mock `key-cms-publish-review.html`: Publish is first in the footer, Cancel second, there is no close control, and `.dlg-body` has a fixed `max-height: 704px`.
- **Scenario:** the spine only fixes initial focus for destructive dialogs (on Cancel). A typical focus-trap implementation sends focus to the first focusable element, which in Publish Review is NDA checkbox 1. A screen-reader user then skips "What will happen" and the Ukrainian-incomplete warning, the content FR-18 exists to make them read. On the 360 sheet, the page also scrolls past both sections. After a confirmed Publish the trigger survives but changes meaning, and focus placement is undefined. A fixed 704px dialog height overflows a 150%-zoomed 1280×800 window (about 533px of CSS height), so the footer buttons can end up off-screen. On touch devices there is no Escape key, and Cancel is reachable only after the whole checklist (this adds to the known "dialog close affordance" item).
- **Fix (spine rules, Dialog):**
  - A dialog whose content comes before its controls (Publish Review, blocked-operation dialog, idle warning) puts initial focus on its title, with `tabindex="-1"`.
  - Short confirmation dialogs reference their consequence text with `aria-describedby`.
  - After a confirmed action whose trigger survives, focus moves to the state block, so "Publishing…" is read.
  - Dialog height is capped to the viewport and the body scrolls inside it.
  - The mobile sheet shows Cancel at the top as well as in the footer.

### H5. Sign-in and MFA have no accessibility contract (Accessible Authentication, Redundant Entry)
- **SC:** 3.3.8 Accessible Authentication (Minimum), 3.3.7 Redundant Entry, 3.3.1
- **Where:** EXPERIENCE §State Patterns → CMS → Sign-in; §Information Architecture → CMS (Sign-in → MFA). MVP scope; the mechanism is deferred to Architecture (OQ-1).
- **Scenario:** the auth mechanism is Architecture's choice. A hosted provider with a CAPTCHA, an OTP split into 6 boxes that blocks paste, password fields with paste disabled, or missing `autocomplete` tokens would each fail 3.3.8 without breaking any spine rule. After a failed MFA step or a session expiry, the owner might have to retype their username.
- **Fix (spine rule, CMS State Patterns → Sign-in, also handed to Architecture as a constraint):**
  - Password managers and paste work on every field (`autocomplete="username"`, `current-password`, `one-time-code`).
  - The OTP is a single input that accepts pasting.
  - No CAPTCHA, puzzle or transcription test.
  - The username is kept across the MFA step, MFA failure and re-authentication after expiry.
  - Code entry has no time limit beyond the code's own validity, and an expired code says so in text.
  - Throttling messages say when the owner can try again, without revealing which factor was wrong (FR-20/21).

---

## Medium

### M1. A failed checklist attempt is announced only through the fieldset description
- **SC:** 3.3.1 Error Identification, 4.1.3 Status Messages
- **Where:** EXPERIENCE §State Patterns → Publish Review → Incomplete checklist; mock state 03 (the message is only in the fieldset's `aria-describedby`; "N of 8 confirmed" is a `role="status"`).
- **Scenario:** focus moves to the first unconfirmed checkbox. VoiceOver often skips fieldset descriptions, so the user hears only the item text and "unchecked", with no "3 left". Nothing marks the other unconfirmed items as needing action.
- **Fix:** on an incomplete attempt, every unconfirmed checkbox gets `aria-invalid="true"` and `aria-describedby` pointing at the "Confirm all 8 items – N left" message. That message is in the DOM before it is filled. "N of 8 confirmed" is a polite status (one short phrase per toggle) and the only live text in the fieldset.

### M2. The spine has no live-region policy: duplicate, chatty or missed announcements
- **SC:** 4.1.3
- **Where:** EXPERIENCE §Component Patterns → State block ("announced politely"), Action bar, Banner; §Accessibility Floor → Forms. Mock: both the action bar status and the state block may announce.
- **Scenario:** "Publishing…" → "Live" can arrive about a minute after Publish, and could be announced from both the state block and the action bar. "Unsaved changes" fires on the first keystroke, which is fine once but noisy if it flickers after each Save. A session-expiry banner inserted without a live region or a focus move is silent, against FR-27's "never silent".
- **Fix (rule):**
  - Each editor has one polite status region, present when the page loads. It announces only short deltas: "Saved 14:32", "Publishing…", "Live", "Publish failed: ‹reason›".
  - The state block is updated but is not itself a live region.
  - "Unsaved changes" is announced at most once per dirty cycle.
  - Save failure and session expiry use `role="alert"`, or a dialog that takes focus.
  - Banners that appear without user action are announced; banners present when the page loads are not.

### M3. "Required" and the tier tag are visible but not exposed programmatically
- **SC:** 1.3.1 Info and Relationships, 3.3.2 Labels or Instructions
- **Where:** EXPERIENCE §Component Patterns → Field; mock `key-cms-editor.html` (the group is labelled by "Title" only; "Required" and "Translate (Tier 1)" are free-floating spans).
- **Scenario:** a screen-reader user tabbing into "Summary, English" doesn't hear that it is required for publishing or that it is Tier 1. Native `required` is not an option, because it would block Save, which must accept incomplete Drafts (FR-26).
- **Fix:** each input's description (`aria-describedby`) includes the requirement and the tier, e.g. "Required to publish · Translate (Tier 1)". Native `required` is never used. `aria-required="true"` is allowed only on publish-required fields.

### M4. Language of parts in the CMS field pairs, mixed-language accessible names, and Ukrainian hidden strings
- **SC:** 3.1.2
- **Where:**
  - Mock `key-cms-editor.html`: `lang="uk"` is on the `.loc` wrapper, so the English "Ukrainian missing" (and any future error text) inherits Ukrainian.
  - EXPERIENCE §Voice and Tone: hidden strings ("Evidence label:", "(external site)", "No ADR", "ADR n of m", "Budget") are given in English only.
  - ADR port name "ADR-001: ‹ADR title›".
- **Scenario:**
  - English UI text is spoken with a Ukrainian voice.
  - In the Ukrainian UI, an ADR port name built with `aria-label` embeds an English (Tier-2) title that cannot carry `lang`, so it is mispronounced.
  - The same applies to Tier-2 section titles in rail and TOC entries.
  - Hidden prefixes stay English inside Ukrainian pages.
- **Fix (rules):**
  - `lang="uk"` goes on the Ukrainian input and the "УКР" token only, never on a wrapper that also holds English UI text.
  - An accessible name that mixes languages is built from DOM text with `lang` spans (visible or visually hidden), never from `aria-label`.
  - Every visually hidden or accessible-name string has a Ukrainian variant, listed with the other content-to-approve strings.

### M5. Inline links differ from body text by colour alone
- **SC:** 1.4.1 Use of Color (A)
- **Where:** DESIGN §Colors (`data` = links; "link underline = data @ 50%" is a derived note, not a rule); `typography.body` note "600 for inline links".
- **Scenario:** `data` against `ink` is 1.31:1 in Dark and 2.44:1 in Light, both below the 3:1 that colour-only link identification needs. A link in long-form or rationale text styled by colour and weight alone fails. Readout values also use `data` without being links, which adds to the confusion.
- **Fix:** links inside text are always underlined (the 50% underline, never hover-only). Only standalone navigation (nav cells, buttons, ADR ports, table title cells) may drop the underline.

### M6. Controls on `band` fail in Light; the Preview bar spec puts controls there
- **SC:** 1.4.3, 1.4.11, 2.4.7
- **Where:** DESIGN `preview-bar` (on `band`, button = `button-secondary` with `ink` text); §Contrast targets (focus on band in Light = "—").
- **Scenario:** if the Preview bar follows the previewed Light theme:
  - `ink` on Light `band` is 1.09:1;
  - the focus ring on `band` is 2.23:1;
  - `line-strong` on `band` is 2.85:1.

  The Preview mock avoids this by using `surface-chrome` in Dark, which contradicts DESIGN.
- **Fix:** the Preview bar always renders with the CMS Dark tokens, whatever theme is being previewed (align DESIGN with the mock). General rule: nothing focusable sits on `band` unless it uses `band-ink` for text and focus (15.19:1).

### M7. Fixed heights and the fit-to-width hero break under text spacing and zoom
- **SC:** 1.4.12 Text Spacing, 1.4.10, 1.4.4 Resize Text
- **Where:** DESIGN tokens `header` (72/104/52/56px), `level-strip` 34px, chips 24px, `preview-bar` 48px; `display-hero` ("one line once it fits", vw-based coefficients).
- **Scenario:**
  - With 1.4.12 spacing overrides (letter 0.12em, line 1.5), fixed-height bars clip their text.
  - The one-line hero name overflows horizontally at 320.
  - The hero size is mostly `vw`, so at 200% page zoom on a desktop it gets *smaller* in CSS px and barely grows on screen.
- **Fix:**
  - Every component height in DESIGN is a minimum height. Containers that hold text never use `overflow: hidden`.
  - The hero name may break onto more lines instead of overflowing, and `nowrap` is never set on it.
  - Fluid type clamps include a `rem` component, so text grows with zoom and with the user's font-size setting.

### M8. Idle warning and expiry need concrete timing and focus rules
This finding is in addition to the known absolute-expiry item.
- **SC:** 2.2.1 Timing Adjustable, 2.4.3, 4.1.3
- **Where:** EXPERIENCE §State Patterns → Session (Idle warning, Expired); §Accessibility Floor → Timing.
- **Scenario:** the warning dialog appears without warning while the owner is typing, takes focus, and afterwards leaves them at the page top, losing their place. A seconds countdown inside a live region would announce every second. Under 2.2.1 the warning must give at least 20 seconds to respond.
- **Fix:**
  - The idle warning is an `alertdialog` opened at least 2 minutes before expiry (20 seconds is the hard floor).
  - The remaining time is shown as text that is not live (or updates at most every minute).
  - [Stay signed in] returns focus, and the caret position where practical, to the element that was focused before.
  - On expiry, the re-authentication message takes focus or is announced as an alert.

### M9. Rich-text fields carry keyboard-trap and semantics risk; constrain the Architecture choice
- **SC:** 2.1.1, 2.1.2 No Keyboard Trap (A), 4.1.2, 1.3.1
- **Where:** EXPERIENCE §Responsive & Platform (rich text limited, technology deferred to Architecture); §Component Patterns → Field.
- **Scenario:**
  - Many editors capture Tab to insert indentation, which traps keyboard users.
  - Toolbar icon buttons often lack names and pressed state.
  - Subheadings authored inside a field can produce skipped heading levels on the public page.
  - `contenteditable` fields often miss `lang="uk"` and the field's label and description.
- **Fix (constraint for Architecture):**
  - Tab and Shift+Tab always leave a rich-text field.
  - The toolbar is a labelled toolbar of named buttons with `aria-pressed`.
  - The editable area carries the same label, description and `lang` as a plain field.
  - Authored subheadings map to the level directly below the section heading they render under.

### M10. If the full and compact headers are two DOM copies, the hidden copy stays focusable
- **SC:** 2.4.3, 2.4.7, 1.3.1
- **Where:** EXPERIENCE §Component Patterns → Header (full), Header (compact sticky) ("Replaces the full header on scroll").
- **Scenario:** a duplicated compact header that is only visually hidden (moved off-screen or set to opacity 0) leaves a second Contact trigger, nav and identity link in the tab order and the accessibility tree. Focus disappears, and there are two banner landmarks. Contact opened in one copy and then scrolled out of view leaves its expanded state on a hidden trigger.
- **Fix:** a single header element changes presentation. If a copy is unavoidable, the inactive copy is `inert` and `hidden` from assistive tech. There is one `banner` landmark per page, and open-panel state carries over to the visible header (or the panel closes on the swap).

---

## Low

### L1. Error-summary link behaviour and Save-blocking errors
- **SC:** 2.4.3, 3.3.1
- **Where:** EXPERIENCE Error summary; mock state 03.
- **Fix:**
  - A summary link moves focus into its input, not only the scroll position, and scrolls so the label and error clear the sticky bar.
  - The missing-Case-Study-Class Save block uses the same summary pattern.
  - The summary is re-rendered on each validation attempt and removed once nothing is left to fix.

### L2. Unavailable and locked controls need one pattern
- **SC:** 4.1.2, 3.3.2
- **Where:** EXPERIENCE Action bar ("Publish is unavailable… says so"), Item actions, NDA-sensitive flag; mock (`aria-disabled` on Delete is good; the locked NDA checkbox is a native `disabled` input that is not focusable).
- **Fix:**
  - An unavailable action uses `aria-disabled="true"`, stays focusable, and is linked to its reason with `aria-describedby`.
  - A locked value such as "Always NDA-sensitive" is shown as status text, not as a disabled control.

### L3. Heading, landmark, title and current-page details
- **SC:** 1.3.1, 2.4.2, 2.4.8 (advisory), 4.1.2
- **Fix:**
  - On Home the H1 is the hero name, and the header name link is not a heading.
  - CMS landmarks: `nav` "CMS", `main`, and the action bar as region "Editor actions" (as in the mock).
  - Every public page has a unique title in its locale.
  - On client-side route changes, focus moves to the new H1 and the title updates.
  - Header nav uses `aria-current="page"` only on the exact page (Work index, Profile) and `aria-current="true"` on a section ancestor (Work while on a Project).
  - The CMS nav uses `aria-current="page"` (the mock has `"true"`).
  - The "‹" in the mobile breadcrumb is `aria-hidden`.
  - Promote the skip link from [ASSUMPTION] to a rule; it is cheap.

### L4. Tables at narrow widths
- **SC:** 1.3.1, 1.4.10
- **Where:** DESIGN Evidence board (stacked rows below 720px); CMS list table (behaviour at 320 not specified).
- **Fix:**
  - Stacked evidence rows keep their semantics: either render list markup, or re-assert table roles if CSS changes `display`.
  - Below 720px the CMS list table becomes stacked rows (Title link first, then State, Parent, Ukrainian, Last saved as labelled pairs), instead of scrolling a 5-column table horizontally.

### L5. Theme switch state pattern
- **SC:** 4.1.2
- **Where:** EXPERIENCE Theme switch ("accessible name and state").
- **Fix:** use either a fixed name (e.g. "Dark theme") with `aria-pressed`, or an action name with no pressed state. Never use a name that changes together with `aria-pressed`, which reads as a double negative.

### L6. Record the checklist reset as a deliberate Redundant Entry exception
- **SC:** 3.3.7
- **Where:** EXPERIENCE NDA checklist, UJ-5 edges.
- **Note:** an unchecked checklist on every review, and after a failed publish, is a security-essential exception under 3.3.7. Keep it, and record the rationale in the accessibility statement's notes. Keep confirmations made during the same open review after an incomplete attempt (the spine already implies this).

---

## Already covered well (no action)

- Breadcrumb semantics: `nav` + `ol`, `aria-current`, and L-codes `aria-hidden`.
- ADR port name follows Label in Name.
- Evidence Label hidden prefix; Evidence Labels, state chips and errors are never colour-only.
- 44px targets everywhere, well above 2.5.8's 24px.
- Reduced motion: tiers, instant anchors, no flashes, M2 ≤ 600ms.
- Dialog trap, Escape, focus return, and the removed-trigger destination.
- NDA checklist as a fieldset of 8 separate checkboxes with full-row targets and no "Check all".
- Error association in the mock (`aria-invalid`, `aria-describedby`, "Error:" prefix).
- Background `inert` behind modals.
- Consistent Help (3.2.6): Contact sits in the same place in the header on every page and repeats in the footer.
- Token contrast: all text, UI and focus pairs pass, except the `band` and Light cases noted in M6.
