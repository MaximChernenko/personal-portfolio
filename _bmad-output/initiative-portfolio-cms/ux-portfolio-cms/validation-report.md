# Validation Report — Portfolio CMS

- **DESIGN.md:** `/Users/maxim/Desktop/personal-portfolio/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md`
- **EXPERIENCE.md:** `/Users/maxim/Desktop/personal-portfolio/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md`
- **Run at:** 2026-11-04

## Overall verdict
The pair is close to contract-ready. All five journeys have complete Key Flows, every one of the 102 `{token}` references resolves, all 21 colour roles have Dark and Light hex values, and component names match across both spines. Two gaps would push downstream consumers into guessing, and one of those guesses breaks a requirement. The first is the Case Study page composition (section order, Tier-1/Tier-2 boundary, rail station set, Related records). It was decided in the memlog, but neither spine commits it, and the V2 prototype it would be copied from has the wrong order. The second is the Preview bar under a Light-theme Preview: its colours fail contrast. The remaining findings are machine-readability and consistency fixes.

The accessibility and PRD-consistency reviewers shift the picture. Accessibility finds no critical issues but five High rules to add before promotion: sticky chrome and open disclosures colliding with focus visibility and reflow, the approved Language-switch name failing Label in Name, dialog initial-focus placement, and sign-in/MFA having no accessibility contract. It independently confirms the rubric's Preview-bar contrast finding (as M6). PRD consistency finds no critical issues and two High findings: English Fallback scoped "post-Launch only" against FR-15's MVP scope, and operation statuses replacing the Content State in the state chip. Its medium findings are mostly PRD consequences with no UX pattern yet (FR-26 Save-time validation, FR-37 live-revision record, LR-4, FR-5 Employer Disclosure), and it recommends a decision on each of the five known items. None of the findings reverses an approved decision, but together they mean the spines are not yet ready for promotion as-is.

## Category verdicts
- Flow coverage — adequate
- Token completeness — adequate
- Component coverage — adequate
- State coverage — adequate
- Visual reference coverage — adequate
- Bloat & overspecification — adequate
- Inheritance discipline — adequate
- Shape fit — strong

## Findings by severity

### Critical (0)

### High (9)

**[Token completeness]** — Preview bar has no theme rule when Launch Preview shows the Light theme (DESIGN L625–630, L700, L838; EXPERIENCE L196)
`preview-bar` uses unprefixed `{colors.band}` / `{colors.band-ink}` and a `button-secondary`, which takes `{colors.ink}` text and a `{colors.line-strong}` edge. If those resolve to the active previewed theme (Light), the results are: `ink` on `band` 1.09:1, `line-strong` on `band` 2.85:1, and `focus` on `band` 2.23:1. All fail, and the contrast table shows Light focus-on-band as "—". The CMS is Dark-only (C1), but the bar sits on a public page rendered in Light, and the mock renders only the Dark case.
Fix: State that the Preview bar and its controls always use the CMS (Dark) values, whatever theme is previewed, with explicit `dark-*` references. Add band-ink, line-strong and focus on Dark `band` to the contrast table (computed 13.64 / 3.30 / 10.38).

**[Component coverage]** — Case Study page composition is not committed in either spine (EXPERIENCE L39, L163–164, L211; DESIGN L801–802)
The memlog decision (L75) fixes the order as: level nav › Evidence Label + meta › title › summary › Role/Problem readout pairs › Key outcomes › Tier-1/Tier-2 boundary › Context › Key decisions › Evidence board › Related records. In the spines, the rail and TOC are "01–05" without naming the five stations. "Role/Problem readout pairs" and "Related records" (parent Project + ADR list, FR-8/FR-11) have no component rows. Where the Tier-2 boundary falls, which decides the rail's "EN" markers, is never stated. A consumer would copy V2, which orders the rail "01 Summary, 02 Context, 03 Key outcomes…", putting Context before outcomes and contradicting FR-8 outcome-first. The Project page has the same gap: where its Case Study links and ADR list sit is unspecified.
Fix: Add page-composition rows for Case Study, Project, Public ADR and Home under IA or Component Patterns, with section order, the Tier boundary position and the station list. Add DESIGN and EXPERIENCE rows for Related records and the Role/Problem pairs. Say that V2's section order is superseded.

**[Accessibility]** — H1. Sticky chrome has no height budget, breaking reflow and Focus Not Obscured at zoom and with the on-screen keyboard (EXPERIENCE §Component Patterns → CMS → Action bar, Preview bar; §Accessibility Floor → Reflow and zoom; DESIGN `action-bar`, `preview-bar`, `header` (compact). Mocks: `key-cms-editor.html` (the 320 action bar wraps to about 150px; `.form` has 150px bottom padding), `key-cms-preview.html` (the bar has two rows at 360).)
SC: 1.4.10 Reflow, 2.4.11 Focus Not Obscured (Minimum). Scenario: at 400% zoom on a 1280×1024 window the viewport is about 320×256 CSS px. In the CMS, the mobile top bar (57px, if sticky) plus the wrapped bottom action bar (about 150px) take about 80% of the height. Roughly 50px of the form is left visible, and scroll-padding cannot keep a focused field and its label in view. On Android the bottom bar rides above the on-screen keyboard and covers the textarea being typed in. In Preview, a fixed two-row Preview bar (about 110px) stacks with the public compact sticky header (52px) and covers more than 60% of a 256px viewport. Scroll-padding fixed to token heights also under-reserves whenever the bar wraps (text spacing, Ukrainian strings, zoom).
Fix: Spine rule (Interaction Primitives → Focus): (1) Sticky budget: all sticky or fixed chrome together never covers more than 25% of the viewport height. (2) Below a height threshold, for example `(max-height: 500px)`, the action bar, Preview bar and compact header stop sticking; the action bar is then placed in normal flow above and below the form. (3) At 320 the action bar keeps its buttons on one row, at most 64px (`{spacing.16}`); a button label may wrap inside its own button, but the bar may not wrap into a second row; the Save status may sit on a single line above the buttons only while the total stays within the budget. (4) Scroll-padding is set from the bar's rendered height, not from the token. (5) On touch devices, the bottom action bar is not sticky while a text field has focus. (6) The Preview bar is in flow, pushing the page down, not `fixed`; it may stick only when the sticky budget allows it, and the document title keeps the "Preview –" prefix as the persistent marker.

**[Accessibility]** — H2. Open Contact and Menu panels can hide the focused element, and Escape takes focus away (EXPERIENCE §Component Patterns → Contact disclosure ("may cover header row 2", H3), Header menu; §Interaction Primitives → Disclosures.)
SC: 2.4.11, 2.4.3 Focus Order. Scenario: the Contact panel is open on mobile and covers header row 2 (Work, Profile, language, theme). The user tabs past Close. If the panel sits next to its trigger in the DOM, the next focus stop is Work, which the panel hides completely. The 2.4.11 exception for user-opened content only applies if the user can reveal the focused item without moving focus. The spine's Escape behaviour ("return focus to the trigger") moves focus, so the exception does not apply. The Menu sheet has the same problem when Tab leaves it into the page content it covers.
Fix: Spine rule (Disclosures): a non-modal disclosure that overlays content (Contact, Menu, View options) closes when focus leaves it (on `focusout` to outside the panel and trigger). Escape closes it from anywhere; focus returns to the trigger only if focus was inside the panel, otherwise focus stays where it is. In DOM order the panel follows its trigger directly. Alternative for Contact on mobile: push header row 2 down instead of covering it.

**[Accessibility]** — H3. The approved Language-switch name fails Label in Name and lacks language marking (EXPERIENCE §Voice and Tone → Public approved strings ("Language switch (H1)"), §Component Patterns → Language switch, UJ-3 step 2.)
SC: 2.5.3 Label in Name (A), 3.1.2 Language of Parts, 4.1.2. Scenario: the visible label is "УКР" but the accessible name is "Switch to Ukrainian". A speech-input user who says "click УКР" gets no match. The mirror case fails the same way: visible "EN" in the Ukrainian UI with a Ukrainian action name. "УКР" on an English page is Ukrainian text with no `lang`, so screen readers mispronounce it. The spine also calls it a "control". It navigates to another URL, so it should be a link, not a button.
Fix: The Language switch is a link (`<a href hreflang>`). Its accessible name starts with the visible text, and the explanation follows as visually hidden text, e.g. "УКР – Українська версія" / "EN – English version". The visible token carries `lang` for the target language. This is a pattern rule independent of the Ukrainian wording, which is still a known pending item. Replace the approved string "Switch to Ukrainian" with the label-first form.

**[Accessibility]** — H4. Dialogs don't specify initial focus for content-first dialogs, or focus after a confirmed action (EXPERIENCE §Component Patterns → CMS → Dialog, Publish Review; §Interaction Primitives → Dialogs. Mock `key-cms-publish-review.html`: Publish is first in the footer, Cancel second, there is no close control, and `.dlg-body` has a fixed `max-height: 704px`.)
SC: 2.4.3, 1.3.2 Meaningful Sequence, 3.3.4 Error Prevention (spirit of FR-18/FR-36). Scenario: the spine only fixes initial focus for destructive dialogs (on Cancel). A typical focus-trap implementation sends focus to the first focusable element, which in Publish Review is NDA checkbox 1. A screen-reader user then skips "What will happen" and the Ukrainian-incomplete warning, the content FR-18 exists to make them read. On the 360 sheet, the page also scrolls past both sections. After a confirmed Publish the trigger survives but changes meaning, and focus placement is undefined. A fixed 704px dialog height overflows a 150%-zoomed 1280×800 window (about 533px of CSS height), so the footer buttons can end up off-screen. On touch devices there is no Escape key, and Cancel is reachable only after the whole checklist (this adds to the known "dialog close affordance" item).
Fix: Spine rules (Dialog): a dialog whose content comes before its controls (Publish Review, blocked-operation dialog, idle warning) puts initial focus on its title, with `tabindex="-1"`. Short confirmation dialogs reference their consequence text with `aria-describedby`. After a confirmed action whose trigger survives, focus moves to the state block, so "Publishing…" is read. Dialog height is capped to the viewport and the body scrolls inside it. The mobile sheet shows Cancel at the top as well as in the footer.

**[Accessibility]** — H5. Sign-in and MFA have no accessibility contract (Accessible Authentication, Redundant Entry) (EXPERIENCE §State Patterns → CMS → Sign-in; §Information Architecture → CMS (Sign-in → MFA). MVP scope; the mechanism is deferred to Architecture (OQ-1).)
SC: 3.3.8 Accessible Authentication (Minimum), 3.3.7 Redundant Entry, 3.3.1. Scenario: the auth mechanism is Architecture's choice. A hosted provider with a CAPTCHA, an OTP split into 6 boxes that blocks paste, password fields with paste disabled, or missing `autocomplete` tokens would each fail 3.3.8 without breaking any spine rule. After a failed MFA step or a session expiry, the owner might have to retype their username.
Fix: Spine rule (CMS State Patterns → Sign-in, also handed to Architecture as a constraint): password managers and paste work on every field (`autocomplete="username"`, `current-password`, `one-time-code`). The OTP is a single input that accepts pasting. No CAPTCHA, puzzle or transcription test. The username is kept across the MFA step, MFA failure and re-authentication after expiry. Code entry has no time limit beyond the code's own validity, and an expired code says so in text. Throttling messages say when the owner can try again, without revealing which factor was wrong (FR-20/21).

**[PRD consistency]** — H1. English Fallback is scoped "post-Launch only", but FR-15 puts it in the MVP (EXPERIENCE State Patterns / Public site, row "Any item · Ukrainian requested, Tier-1 missing (post-Launch)" (l.217); Localization table, row "A whole item without Ukrainian Tier-1 (post-Launch only)…" (l.316). Milestone Scope, by contrast, puts the "Language Availability Indicator fallback notice (derived)" in the MVP (l.460).)
PRD: FR-15 is "MVP: fallback behavior proven on staging · Launch: applies to content updated after Launch". FR-13 (MVP) requires that switching locale shows "its English Fallback … never a not-found page". §6.1 Foundations says Ukrainian content may be incomplete on staging. Problem: LR-1 only bans fallback on initial launch content in production. If someone builds from the State Patterns and Localization tables, the MVP ships without the fallback state, which is the most common Ukrainian state on staging, and the spine contradicts itself.
Fix: In both rows, replace "(post-Launch only)" with "MVP on staging (FR-15); in production only for content updated after Launch, never on initial launch content (LR-1)". Keep the MVP column entry and drop "(derived)", because FR-15 assigns it directly.

**[PRD consistency]** — H2. Operation statuses replace the Content State in the state chip (EXPERIENCE Component Patterns / CMS, State chip: "Operation statuses (Publishing…, Publish failed) replace the chip text while they apply" (l.182). Publish failed also "persists on all three until resolved" (l.264).)
PRD: FR-24: "The CMS lists the items of each Content Type with their Content State visible." FR-29: on failure "the previously live version, or the absence of one, stays unchanged". That difference matters: a failed Draft has nothing live, while a failed Pending Changes publish still has the old version live. Memlog C4 says these are "operation statuses, not new Content States". It does not approve them replacing the state. Problem: A list row reading only "Publish failed" hides whether anything is live. Because the failure persists, the item can lose its Content State for a long time. In practice this works like an unapproved fifth state and weakens FR-34's "never surprise".
Fix: Show the operation status next to the Content State chip, for example `Published · pending changes` + `Publish failed`. Never replace it. Add a rule: "The Content State is always visible; operation statuses are additive."

### Medium (32)

**[Flow coverage]** — UJ-4 step 8 contradicts itself and the Voice table (EXPERIENCE L422, L131)
It says the button reads "Publish with English fallback" and then "They confirm with 'Publish project'". The Voice table (L131) and `key-cms-publish-review.html` put "Publish with English fallback" on the dialog's confirm button, and the spine never says whether the action-bar label also changes.
Fix: Say which control carries which label: action bar "Publish", and the Publish Review confirm "Publish project", or "Publish with English fallback" when FR-18 applies. Fix UJ-4 to match.

**[Token completeness]** — Fluid type is not machine-readable (DESIGN L72–164)
`fontSize: { min, max }` is not a spec dimension and is not declared as a spec extension, unlike `borderWidth` and `effects`. The working `clamp()` exists only inside free-text `note` strings, and `display-hero` has two approximate formulas ("≈ 21.8vw − 7px", "≈ 12.5vw − 12px").
Fix: Declare the extension. Put the clamp in a structured field (for example `fluid: 'clamp(56px, 39.3px + 6.3vw, 120px)'`), and give `display-hero` its exact per-locale rule or mark it as computed at runtime.

**[Token completeness]** — `rounded` key is repurposed as 45° chamfer sizes (DESIGN L186–192)
The spec defines `rounded` as border radii, so spec-conformant token tooling (Tailwind or CSS variable generators) will emit `border-radius: 6/10/16px`, the opposite of "border-radius is 0 everywhere".
Fix: Move the values to a declared `chamfer` extension key, set `rounded` to 0 or omit it, and update the `{rounded.*}` references.

**[Component coverage]** — No checkbox component, and no interaction-state visuals (DESIGN L812, L828, L837; EXPERIENCE L185, L329)
The NDA checklist rows and the NDA-sensitive flag (including its locked "Always NDA-sensitive" and "Inherited from ‹parent›" forms) are checkboxes with no visual spec for box, checked, locked or inherited states. Button, Field and link have no hover, pressed, disabled/unavailable or selected (`aria-pressed`) appearance, only the focus ring and the decision-wire highlight. How Publish behaves with unsaved changes is already queued; this finding is the missing visual layer behind it.
Fix: Add a Checkbox row in both spines, and a state line (hover / pressed / unavailable / selected) for each control in the Button and Field rows.

**[Component coverage]** — Slug field decision was dropped (EXPERIENCE L463; memlog C5 (L102))
Memlog C5 says the Slug field shows the full public URL and notes that the old URL will redirect on published items (FR-4). The spines mention "Slug field" only in Milestone Scope.
Fix: Add a Slug field row to EXPERIENCE CMS Component Patterns, and to DESIGN if it differs from Field plus `code-mono`.

**[Component coverage]** — "Signal plate: max 2 per view" cannot be verified, and Home already lists three users (DESIGN L324, L791, L805)
"View" is undefined (viewport or page), while the glow rule says "viewport". Home has the monogram, the readout bay tab and the featured-platform CTA (`button-primary`), all signal plates.
Fix: Define "view" as viewport and give each page its plate budget (for example, Home's CTA counts only when the bay tab is off-screen), or state that the CTA is exempt.

**[State coverage]** — Save-time validation has no treatment, and Publish gate order is not committed (EXPERIENCE L186, L191, L261–262, L428)
Save can be blocked by a missing Case Study Class (FR-9), and FR-26 validates on Save too, but the Error summary is defined only "after a failed Publish validation", with Publish-specific wording ("Fix N fields before publishing"). It is also not stated whether the Publish checks for required English fields and for a parent that is not live run before the Publish Review opens, or inside it.
Fix: Add an "Editor | Save validation failed" state with its summary wording, and one line giving the gate order: validation → parent live → Publish Review sections.

**[Visual reference coverage]** — References are not inline or specific, and the wireframe's superseded content is not named (DESIGN L635, L778; EXPERIENCE L19)
V2 (19 frames) and the wireframe are linked only in the spines' intros and in the DESIGN Components lead-in, never at Colors/contrast, header, Case Study or 320 UK sections, and no frame is named. The wireframe's header frames predate H1–H3 and the surname-only decision: they show a visible "EN | UK" pair, full name and title in the desktop sticky header, a ~96px desktop header, a 24px target note, and Contact "Escape + outside click close". "Spine wins" covers these conflicts, but a consumer can't tell which wireframe frames still apply. Outside-click dismissal for Contact is the only place the wireframe adds behaviour the spine doesn't address.
Fix: When promoting, link frames inline (for example "V2 frame: Case Study fragment, Dark"). State that the wireframe is authoritative for the site map only and its header frames are superseded. Decide whether outside click closes Contact.

**[Inheritance discipline]** — Memlog decision codes are cited but never defined, and collide with spine vocabulary (EXPERIENCE L48, L96, L158, L286–288)
D1–D7, H1–H3, J1–J4, P1–P7, C1–C13, M1–M5 and T1–T6 appear throughout, but neither spine says they point to `.memlog.md`. Motion tiers are named "M0/M1/M2" while "M3"/"M4" are memlog decisions. "Language switch (H1)" reads as a heading level.
Fix: Add a one-line legend linking the memlog and rename the motion tiers (for example "Motion 0/1/2"), or drop the decision codes from consumer-facing text.

**[Accessibility]** — M1. A failed checklist attempt is announced only through the fieldset description (EXPERIENCE §State Patterns → Publish Review → Incomplete checklist; mock state 03 (the message is only in the fieldset's `aria-describedby`; "N of 8 confirmed" is a `role="status"`).)
SC: 3.3.1 Error Identification, 4.1.3 Status Messages. Scenario: focus moves to the first unconfirmed checkbox. VoiceOver often skips fieldset descriptions, so the user hears only the item text and "unchecked", with no "3 left". Nothing marks the other unconfirmed items as needing action.
Fix: On an incomplete attempt, every unconfirmed checkbox gets `aria-invalid="true"` and `aria-describedby` pointing at the "Confirm all 8 items – N left" message. That message is in the DOM before it is filled. "N of 8 confirmed" is a polite status (one short phrase per toggle) and the only live text in the fieldset.

**[Accessibility]** — M2. No live-region policy: duplicate, chatty or missed announcements (EXPERIENCE §Component Patterns → State block ("announced politely"), Action bar, Banner; §Accessibility Floor → Forms. Mock: both the action bar status and the state block may announce.)
SC: 4.1.3. Scenario: "Publishing…" → "Live" can arrive about a minute after Publish, and could be announced from both the state block and the action bar. "Unsaved changes" fires on the first keystroke, which is fine once but noisy if it flickers after each Save. A session-expiry banner inserted without a live region or a focus move is silent, against FR-27's "never silent".
Fix: Rule: each editor has one polite status region, present when the page loads. It announces only short deltas: "Saved 14:32", "Publishing…", "Live", "Publish failed: ‹reason›". The state block is updated but is not itself a live region. "Unsaved changes" is announced at most once per dirty cycle. Save failure and session expiry use `role="alert"`, or a dialog that takes focus. Banners that appear without user action are announced; banners present when the page loads are not.

**[Accessibility]** — M3. "Required" and the tier tag are visible but not exposed programmatically (EXPERIENCE §Component Patterns → Field; mock `key-cms-editor.html` (the group is labelled by "Title" only; "Required" and "Translate (Tier 1)" are free-floating spans).)
SC: 1.3.1 Info and Relationships, 3.3.2 Labels or Instructions. Scenario: a screen-reader user tabbing into "Summary, English" doesn't hear that it is required for publishing or that it is Tier 1. Native `required` is not an option, because it would block Save, which must accept incomplete Drafts (FR-26).
Fix: Each input's description (`aria-describedby`) includes the requirement and the tier, e.g. "Required to publish · Translate (Tier 1)". Native `required` is never used. `aria-required="true"` is allowed only on publish-required fields.

**[Accessibility]** — M4. Language of parts in CMS field pairs, mixed-language accessible names, and Ukrainian hidden strings (Mock `key-cms-editor.html`: `lang="uk"` is on the `.loc` wrapper, so the English "Ukrainian missing" (and any future error text) inherits Ukrainian. EXPERIENCE §Voice and Tone: hidden strings ("Evidence label:", "(external site)", "No ADR", "ADR n of m", "Budget") are given in English only. ADR port name "ADR-001: ‹ADR title›".)
SC: 3.1.2. Scenario: English UI text is spoken with a Ukrainian voice. In the Ukrainian UI, an ADR port name built with `aria-label` embeds an English (Tier-2) title that cannot carry `lang`, so it is mispronounced. The same applies to Tier-2 section titles in rail and TOC entries. Hidden prefixes stay English inside Ukrainian pages.
Fix: Rules: `lang="uk"` goes on the Ukrainian input and the "УКР" token only, never on a wrapper that also holds English UI text. An accessible name that mixes languages is built from DOM text with `lang` spans (visible or visually hidden), never from `aria-label`. Every visually hidden or accessible-name string has a Ukrainian variant, listed with the other content-to-approve strings.

**[Accessibility]** — M5. Inline links differ from body text by colour alone (DESIGN §Colors (`data` = links; "link underline = data @ 50%" is a derived note, not a rule); `typography.body` note "600 for inline links".)
SC: 1.4.1 Use of Color (A). Scenario: `data` against `ink` is 1.31:1 in Dark and 2.44:1 in Light, both below the 3:1 that colour-only link identification needs. A link in long-form or rationale text styled by colour and weight alone fails. Readout values also use `data` without being links, which adds to the confusion.
Fix: Links inside text are always underlined (the 50% underline, never hover-only). Only standalone navigation (nav cells, buttons, ADR ports, table title cells) may drop the underline.

**[Accessibility]** — M6. Controls on `band` fail in Light; the Preview bar spec puts controls there (DESIGN `preview-bar` (on `band`, button = `button-secondary` with `ink` text); §Contrast targets (focus on band in Light = "—").)
SC: 1.4.3, 1.4.11, 2.4.7. Scenario: if the Preview bar follows the previewed Light theme: `ink` on Light `band` is 1.09:1; the focus ring on `band` is 2.23:1; `line-strong` on `band` is 2.85:1. The Preview mock avoids this by using `surface-chrome` in Dark, which contradicts DESIGN.
Fix: The Preview bar always renders with the CMS Dark tokens, whatever theme is being previewed (align DESIGN with the mock). General rule: nothing focusable sits on `band` unless it uses `band-ink` for text and focus (15.19:1).

**[Accessibility]** — M7. Fixed heights and the fit-to-width hero break under text spacing and zoom (DESIGN tokens `header` (72/104/52/56px), `level-strip` 34px, chips 24px, `preview-bar` 48px; `display-hero` ("one line once it fits", vw-based coefficients).)
SC: 1.4.12 Text Spacing, 1.4.10, 1.4.4 Resize Text. Scenario: with 1.4.12 spacing overrides (letter 0.12em, line 1.5), fixed-height bars clip their text. The one-line hero name overflows horizontally at 320. The hero size is mostly `vw`, so at 200% page zoom on a desktop it gets smaller in CSS px and barely grows on screen.
Fix: Every component height in DESIGN is a minimum height. Containers that hold text never use `overflow: hidden`. The hero name may break onto more lines instead of overflowing, and `nowrap` is never set on it. Fluid type clamps include a `rem` component, so text grows with zoom and with the user's font-size setting.

**[Accessibility]** — M8. Idle warning and expiry need concrete timing and focus rules (in addition to the known absolute-expiry item) (EXPERIENCE §State Patterns → Session (Idle warning, Expired); §Accessibility Floor → Timing.)
SC: 2.2.1 Timing Adjustable, 2.4.3, 4.1.3. Scenario: the warning dialog appears without warning while the owner is typing, takes focus, and afterwards leaves them at the page top, losing their place. A seconds countdown inside a live region would announce every second. Under 2.2.1 the warning must give at least 20 seconds to respond.
Fix: The idle warning is an `alertdialog` opened at least 2 minutes before expiry (20 seconds is the hard floor). The remaining time is shown as text that is not live (or updates at most every minute). [Stay signed in] returns focus, and the caret position where practical, to the element that was focused before. On expiry, the re-authentication message takes focus or is announced as an alert.

**[Accessibility]** — M9. Rich-text fields carry keyboard-trap and semantics risk; constrain the Architecture choice (EXPERIENCE §Responsive & Platform (rich text limited, technology deferred to Architecture); §Component Patterns → Field.)
SC: 2.1.1, 2.1.2 No Keyboard Trap (A), 4.1.2, 1.3.1. Scenario: many editors capture Tab to insert indentation, which traps keyboard users. Toolbar icon buttons often lack names and pressed state. Subheadings authored inside a field can produce skipped heading levels on the public page. `contenteditable` fields often miss `lang="uk"` and the field's label and description.
Fix: Constraint for Architecture: Tab and Shift+Tab always leave a rich-text field. The toolbar is a labelled toolbar of named buttons with `aria-pressed`. The editable area carries the same label, description and `lang` as a plain field. Authored subheadings map to the level directly below the section heading they render under.

**[Accessibility]** — M10. If the full and compact headers are two DOM copies, the hidden copy stays focusable (EXPERIENCE §Component Patterns → Header (full), Header (compact sticky) ("Replaces the full header on scroll").)
SC: 2.4.3, 2.4.7, 1.3.1. Scenario: a duplicated compact header that is only visually hidden (moved off-screen or set to opacity 0) leaves a second Contact trigger, nav and identity link in the tab order and the accessibility tree. Focus disappears, and there are two banner landmarks. Contact opened in one copy and then scrolled out of view leaves its expanded state on a hidden trigger.
Fix: A single header element changes presentation. If a copy is unavoidable, the inactive copy is `inert` and `hidden` from assistive tech. There is one `banner` landmark per page, and open-panel state carries over to the visible header (or the panel closes on the swap).

**[PRD consistency]** — M1. Session-expiry wording leaves a loophole against FR-27 (EXPERIENCE State Patterns / CMS, Session · Expired: "No guarantee across reload, closed tab or crash" (l.252). Open Questions: "in-page vs redirect is Architecture's call" (l.471).)
PRD: FR-27 (MVP · Must): "After re-authentication, the content that was in the editor is still there and can be saved, where the browser context still exists." It excludes only "a browser crash, a closed tab or a device failure". Problem: "Reload" is not one of the PRD's exclusions. If Architecture chooses a redirect-based re-auth, which the spine allows, and that redirect reloads the editor, the content is lost. That breaks the UJ-4 edge case while the spine still technically holds.
Fix: Add: "Whatever mechanism is chosen, the re-authentication flow itself must not lose editor content. A redirect is acceptable only if the content survives it. The 'no guarantee' applies only to reloads, closures or crashes the Owner causes."

**[PRD consistency]** — M2. The FR-37 live-revision record disappears once Pending Changes exist (EXPERIENCE Voice/CMS strings, "NDA confirmation record": "confirmed ‹date time› for the live version" / "Not confirmed yet for your pending changes" (l.133). UJ-5 step 9: "the header reads 'Not confirmed yet…'" (l.447).)
PRD: FR-37: "For any Published NDA-Sensitive item, the Owner can see in the CMS when the checklist was last confirmed for the current Published Revision." An item that is Published with Pending Changes is still Published.
Fix: When Pending Changes exist, show both lines: the live-revision confirmation and "Not confirmed yet for your pending changes". Never let one replace the other.

**[PRD consistency]** — M3. No state for live NDA-Sensitive content that has never been confirmed (LR-4) (EXPERIENCE Evidence & Disclosure (l.329); State block (l.184). Both cover only the "confirmed" and "pending changes" cases.)
PRD: LR-4: "Every piece of NDA-Sensitive Content has passed the NDA-safe Publishing Checklist." FR-35: Dependants inherit sensitivity. FR-37: "A confirmation is never carried over to a later Published Revision." Problem: Live content can become NDA-Sensitive without ever passing the checklist. This happens when an Experience Entry or Project is marked sensitive after it was published, when a parent is flagged after its Dependants went live, or when content was published on staging before the checklist existed. Nothing in the UX shows this, so LR-4 cannot be checked from the CMS. The spine also never says whether republishing an Unpublished item needs the checklist.
Fix: Add a state-block line such as "Live version has not passed the NDA checklist. Publish again to confirm." and list these items in the Overview. State explicitly that every Publish of NDA-Sensitive Content, including a republish from Unpublished, starts a fresh checklist (FR-37).

**[PRD consistency]** — M4. No state × action matrix, so several transitions have no defined UI (EXPERIENCE Content States (l.243) says "Transitions follow the PRD … table without change", but the actions are spread over the Action bar (l.185), State block (l.184) and Item actions (l.190).)
PRD: FR-34: "A review against the Content State Transitions table … confirms that each state and action has an explanation on screen." §4.6 table. Problem: Gaps: on Published with no Pending Changes, is Publish shown, disabled or hidden? Preview would read "PREVIEW · Not live" (l.122), which is false for a live item. During Publishing…, can the Owner Save or Publish again, and what is "the saved content" that goes live (FR-29 "acts only on successfully saved content", "never … partially published")? What clears Publish failed (a successful retry? a new Save?). Which actions Singletons and Unpublished items get.
Fix: Add a compact matrix to State Patterns. Rows: Draft, Published, Published with Pending Changes, Unpublished, Publishing…, Publish failed, plus the Singleton variant. Columns: Save, Preview, Publish, Discard, Unpublish, Delete, each marked available, unavailable with a reason, or hidden. Leave the in-flight Save/Publish semantics to Architecture (OQ-2), but state the UX rule: "While Publishing…, Publish is unavailable and says why."

**[PRD consistency]** — M5. The MVP Project and Work pages cite Launch-only components (EXPERIENCE IA, Project row (MVP): "Summary, role, outcomes, Evidence Label; links to its Case Studies and Public ADRs" (l.38). Work index row (an MVP component): "Year, Evidence Label, … Case Study / ADR availability" (l.166). Milestone Scope puts the Evidence Label chip, Key outcome row and ADR port at Launch, and lists no component for summary, role or outcomes in the MVP (l.460).)
PRD: FR-9 Evidence Label is Launch. FR-8 is Launch. Case Studies and Public ADRs are Launch (FR-24). FR-4 for Projects is MVP. Problem: Nobody can tell what the MVP Project page actually renders. Either Launch items are being pulled forward silently, or the MVP page is under-specified.
Fix: Add an "MVP Project page" line: slim title band, level nav, summary, role and outcomes as plain sections. Tag the Evidence Label, Case Study/ADR links and availability "(Launch)" in the IA and the Work row. If the Owner wants Evidence Labels in the MVP, record that as a decision.

**[PRD consistency]** — M6. Save-time validation feedback is missing (FR-26) (EXPERIENCE Field: "only a missing Case Study Class blocks Save" (l.186). Error summary appears only "after a failed Publish validation" (l.191, l.261).)
PRD: FR-26 (MVP): "The CMS validates required fields and formats on Save and Publish, and shows errors that the Owner can find and fix."
Fix: Specify how format errors (URL, Slug and similar) show on Save: field errors, plus the summary when there is more than one. Also say whether they block Save, or let Save keep the content while the errors stay visible. Blocking for content that cannot be persisted is an Architecture input. Keep the C5 rule that an incomplete Draft can be saved.

**[PRD consistency]** — M7. On deep pages the professional title depends on "name links to Home" (EXPERIENCE Header (full): "[ASSUMPTION] on deep pages this is how the professional title stays one interaction away (FR-2)" (l.147).)
PRD: FR-2 (Launch · Must): "the Owner's name, professional title and contact links are visible or reachable through the persistent header in no more than one interaction." Problem: Leaving the page to reach Home is a weak reading of "through the persistent header", and it is the exact case UJ-1 and UJ-2 test (a recruiter landing on a Case Study).
Fix: Put the professional title in the Contact disclosure panel, which is one interaction and already non-modal, or in the desktop full header. Or get the PO to confirm the assumption explicitly.

**[PRD consistency]** — M8. FR-5 Employer Disclosure has no CMS control, and the readout has no anonymization rule (EXPERIENCE CMS components (l.176–196): no Employer Disclosure control. Readout bay (l.156) says the timeline reflects published entries with "no invented … employers", but says nothing about Anonymized entries. It appears only in the Profile row (l.219) and as a passing mention (l.476).)
PRD: FR-5 (Launch · Must): an Experience Entry has "an Employer Disclosure setting". When it is Anonymized, "the Public Site shows the neutral descriptor and never the employer's name … page content, metadata and Open Graph previews". Glossary: Named / Anonymized.
Fix: Add an Experience Entry field pattern: Named/Anonymized as a radio choice, a neutral descriptor field required when Anonymized, and a one-line consequence. Keep it separate from the NDA-sensitive checkbox. Extend the readout bay and timeline rule: "Anonymized entries show the neutral descriptor (FR-5)."

**[PRD consistency]** — M9. The Work row "year" and newest-first order imply a Project date field the PRD lacks (EXPERIENCE Work index row (l.166); DESIGN `work-row.yearTypography` and Work index row (l.804). Memlog D2 and P6 approve "year" and "newest-first".)
PRD: FR-24/FR-8 list no date or period field for a Project. Principle 3 / LR-3 require every displayed fact to be true. Problem: If the year is filled from created or published timestamps, the public site shows a date that is not when the work happened, which is an untrue fact. The content-model addition is also not handed to Architecture.
Fix: Make it an explicit Owner-entered Project period, required to publish or else not shown, and hand it to Architecture/PO as a content-model addition. State: "never derived from system timestamps".

**[PRD consistency]** — M10. "Budget" targets listed under Key outcomes (EXPERIENCE Key outcome row: "A target or performance budget carries the 'Budget' badge" (l.160); UJ-2 step 3 (l.387); DESIGN Key outcome row (l.798). The V2 sample lists "Mobile performance budget: LCP ≤ 2.5 s … Budget" as an outcome.)
PRD: Principle 3: "Nothing is claimed that cannot be shown. No results are invented." FR-8 asks for outcomes. LR-5 requires NFR-PERF-1 to be met at Launch, so on the Deep Case Study the budget should be a measured result by then. Problem: The badge helps, but a target is still not an outcome. A "Budget" item under Key outcomes at Launch also suggests the target was not met.
Fix: Key outcomes list achieved results only. Put targets in Context or constraints. Where a budget is met, show the measured result and link it to the Performance evidence row. Keep the badge only for targets that appear outside Key outcomes.

**[PRD consistency]** — K2. Known item: label "Published · pending changes" vs the PRD state "Published with Pending Changes" (EXPERIENCE l.233; DESIGN l.824 already uses the PRD name)
PRD: C4 says "States keep PRD names" and C11 requires glossary consistency, so the label contradicts the decision that introduced it.
Fix: Use the exact PRD name in the state block, the state explainer and the list chip, and let the chip wrap rather than abbreviate. If a short form is truly needed in narrow list cells, use "Published · Pending Changes" (glossary capitalisation) and ask the user to approve it explicitly.

**[PRD consistency]** — K3. Known item: "Commercial Project ⇒ NDA-sensitive, locked on" (EXPERIENCE l.329, l.470; memlog C5)
PRD: It is a defensible reading of the Glossary ("any Project the Owner marks as commercial") and it fails safe, because it only adds checklists.
Fix: Keep it as the conservative default pending Architecture/PO. In Evidence & Disclosure (l.329) the rule is stated as settled, so add an inline "[pending Architecture/PO confirmation, see Open Questions]". Specify the locked-flag wording on Projects, which is still an open item (memlog l.125). Define what happens when the label changes from Commercial to Personal: the flag unlocks but stays checked until the Owner unchecks it.

**[PRD consistency]** — K5. Known item: whether a whole Project can carry Illustrative (EXPERIENCE l.476)
PRD: The Glossary defines Illustrative for content inside an item, and principle 3 makes an "illustrative Project" a misleading claim about real work.
Fix: Recommend that Project Evidence Label options are Commercial and Personal only. Illustrative would apply only to in-content figures, snippets and scenarios: the Media field and figcaption chip. Also state that a Case Study's label comes from its Class and is not a separate field (FR-9). Hand to the PO for confirmation, because it fixes the field options for FR-9 (Launch · Must).

### Low (29)

**[Flow coverage]** — UJ-2 step 2 breadcrumb omits Home (EXPERIENCE L386, L36)
UJ-2 step 2 gives the breadcrumb as "Work › Project › Case Study", leaving out Home. The IA defines Home as L0, and the V2 breadcrumb starts at "L0 Home".
Fix: Commit whether Home is a breadcrumb ancestor, and align UJ-2 and the Level nav row.

**[Token completeness]** — Component token values are prose or composite strings no resolver can flatten (DESIGN L271, L280, L369, L376, L498)
Examples: `'the surface it sits on'`, `'one step off its container: …'`, `'{effects.slab-sm} (Launch)'`, `'dashed {colors.line-strong}, no chamfer, text {colors.ink-muted}'` and `identitySize: '25px desktop · 20px mobile/compact · 17.5px at 320 (fit)'`.
Fix: Split them into separate fields (`background`, `borderStyle`, `milestone: launch`), or label them `note`.

**[Token completeness]** — Contrast table omits load-bearing pairs that components use (DESIGN L689–702)
`data`/`focus` on `surface-chrome` (footer and header links) and on `surface-sunken` (evidence board links), and `line-strong` on chrome and sunken (language switch, CMS inputs), are missing. All pass: Dark data on chrome 12.04, Light 6.81; Light line-strong on chrome 5.33; Dark line-strong on sunken 4.06.
Fix: Add the rows so they are covered by the regression check.

**[Component coverage]** — Skip link, sign-in form and Overview lists have no component or composition rows (EXPERIENCE L305)
The skip-to-content link ([ASSUMPTION]) has no DESIGN row or Component Patterns row. The sign-in/MFA form and the Overview lists have no named composition.
Fix: Add a Skip link row, and state that sign-in uses Field and Button and the Overview uses linked lists (not List table).

**[State coverage]** — Sign-in throttled, lockout, MFA failure and recovery states are missing (EXPERIENCE L249)
Sign-in throttled or locked out (FR-21), MFA-step failure and the recovery-entry path have no state treatment beyond "Throttling per FR-21".
Fix: Add the states. Even if the copy stays unapproved, say whether the lockout message tells the Owner to wait.

**[State coverage]** — "Parent not live" banner only covers a Project parent in Draft (EXPERIENCE L120, L262)
There is nothing for an Unpublished parent, or for a Public ADR whose parent is a Case Study.
Fix: Parameterise it ("Parent ‹type› is ‹state›. Publish it first.").

**[State coverage]** — Several edge states are missing (EXPERIENCE L263, L271)
A "Publishing…" that runs past the NFR-PUB-1 target, and whether the state block updates in place or only on reload; Media upload in progress or failed on the network; Preview failing to render (OQ-6).
Fix: Add one row each, or defer them explicitly to Architecture.

**[Visual reference coverage]** — "tokens draft §3" citation points at an unlinked working file (DESIGN L687)
DESIGN cites "tokens draft §3" for the contrast method. `.working/tokens-draft.md` is not linked and not slated for promotion, and the real-font results file `key-validation-public.md` isn't referenced.
Fix: Drop the citation or promote the file, and link the validation results from Open Questions.

**[Bloat & overspecification]** — Content restates PRD sources (EXPERIENCE L331–340)
The 8 NDA checklist items verbatim (duplicates FR-36 and risks drift), most of the Localization table (FR-12/14/15/16), and the Responsive bullets for Browsers and Performance (NFR-COMPAT-1, NFR-PERF-1/3) plus the Accessibility "Verification" line (NFR-A11Y-3).
Fix: Keep the items only if they are marked "copy from FR-36; PRD wins". Otherwise cite the FR and keep only the UX consequence.

**[Bloat & overspecification]** — Pixel literals appear where tokens exist, plus off-scale literals with no token (DESIGN L271–356, L410, L422)
24px chip heights (`spacing.6`), language-switch 56/48px (`spacing.14` / `spacing.12`), a 32px monogram (`spacing.8`). Off-scale literals with no token: 60px menu rows, 66px band, 30/26px stations, 18px tick and icon, 92px numeral.
Fix: Reference the scale, or mark these as component-intrinsic.

**[Inheritance discipline]** — Several terms drift from PRD §3 (DESIGN L18, L220, L753, L764)
"Home" for the Homepage surface (UJ-1 PRD uses Homepage), "NDA checklist" vs "NDA-safe Publishing Checklist", "Translation Status" vs "Translation Status Indicator", "Language switch" vs "Language Switch", "beam" as an undefined synonym for title band, and "Commercial chip" for the Evidence Label chip (Commercial).
Fix: Align them, or add a short glossary note mapping the component names to the PRD terms.

**[Accessibility]** — L1. Error-summary link behaviour and Save-blocking errors (EXPERIENCE Error summary; mock state 03.)
SC: 2.4.3, 3.3.1.
Fix: A summary link moves focus into its input, not only the scroll position, and scrolls so the label and error clear the sticky bar. The missing-Case-Study-Class Save block uses the same summary pattern. The summary is re-rendered on each validation attempt and removed once nothing is left to fix.

**[Accessibility]** — L2. Unavailable and locked controls need one pattern (EXPERIENCE Action bar ("Publish is unavailable… says so"), Item actions, NDA-sensitive flag; mock (`aria-disabled` on Delete is good; the locked NDA checkbox is a native `disabled` input that is not focusable).)
SC: 4.1.2, 3.3.2.
Fix: An unavailable action uses `aria-disabled="true"`, stays focusable, and is linked to its reason with `aria-describedby`. A locked value such as "Always NDA-sensitive" is shown as status text, not as a disabled control.

**[Accessibility]** — L3. Heading, landmark, title and current-page details (Public and CMS pages generally; mock editor nav.)
SC: 1.3.1, 2.4.2, 2.4.8 (advisory), 4.1.2.
Fix: On Home the H1 is the hero name, and the header name link is not a heading. CMS landmarks: `nav` "CMS", `main`, and the action bar as region "Editor actions" (as in the mock). Every public page has a unique title in its locale. On client-side route changes, focus moves to the new H1 and the title updates. Header nav uses `aria-current="page"` only on the exact page (Work index, Profile) and `aria-current="true"` on a section ancestor (Work while on a Project). The CMS nav uses `aria-current="page"` (the mock has `"true"`). The "‹" in the mobile breadcrumb is `aria-hidden`. Promote the skip link from [ASSUMPTION] to a rule; it is cheap.

**[Accessibility]** — L4. Tables at narrow widths (DESIGN Evidence board (stacked rows below 720px); CMS list table (behaviour at 320 not specified).)
SC: 1.3.1, 1.4.10.
Fix: Stacked evidence rows keep their semantics: either render list markup, or re-assert table roles if CSS changes `display`. Below 720px the CMS list table becomes stacked rows (Title link first, then State, Parent, Ukrainian, Last saved as labelled pairs), instead of scrolling a 5-column table horizontally.

**[Accessibility]** — L5. Theme switch state pattern (EXPERIENCE Theme switch ("accessible name and state").)
SC: 4.1.2.
Fix: Use either a fixed name (e.g. "Dark theme") with `aria-pressed`, or an action name with no pressed state. Never use a name that changes together with `aria-pressed`, which reads as a double negative.

**[Accessibility]** — L6. Record the checklist reset as a deliberate Redundant Entry exception (EXPERIENCE NDA checklist, UJ-5 edges.)
SC: 3.3.7. An unchecked checklist on every review, and after a failed publish, is a security-essential exception under 3.3.7.
Fix: Keep it, and record the rationale in the accessibility statement's notes. Keep confirmations made during the same open review after an incomplete attempt (the spine already implies this).

**[PRD consistency]** — L1. Terminology drift in CMS strings (EXPERIENCE l.129, l.111, l.131, l.134, l.329, l.133, l.433, l.266, l.152–153)
PRD: C11 "PRD glossary terms used consistently"; FR-34. "Discard changes" → glossary Discard Pending Changes. "Tier 1" / "Tier 2" → Tier-1 / Tier-2. "Publish with English fallback" → English Fallback. "NDA-sensitive" → NDA-Sensitive Content. "live version" → Published Revision (FR-37). "published dependants" → Published Dependants (FR-31). "Language switch" / "Theme switch" → Language Switch / Theme toggle (FR-38).
Fix: Keep the glossary noun in the state block, the explainer and dialog titles. Short button verbs are fine as long as the dialog body uses the full term.

**[PRD consistency]** — L2. The parent-not-live banner hardcodes "project" and "Draft" (EXPERIENCE l.120, l.262, l.449)
PRD: A parent can be Unpublished, and a Public ADR's parent can be a Case Study (FR-11).
Fix: Use "Parent ‹type› is ‹state›. Publish it first."

**[PRD consistency]** — L3. Sign-in presumes a separate MFA step, and FR-21/FR-23 states are thin (EXPERIENCE l.60, l.249)
PRD: "Sign-in → MFA step" assumes a two-step method, although the second-factor method is Architecture's (§4.5, OQ-1); a passkey may be a single step. There is no throttled or locked state (FR-21, MVP) and no recovery-flow state beyond "recovery entry" (FR-23, MVP).
Fix: Describe it as "sign-in including the second factor; presentation follows the OQ-1 method". Add a throttled state (generic, says when to retry, reveals no factor) and recovery-state rules (generic messages, return to the requested page).

**[PRD consistency]** — L4. The Architecture handoff list is incomplete, and the OQ-6 wording reads as optional (EXPERIENCE l.474)
PRD: Missing: OQ-10 rendering strategy, media storage and hosting; OQ-4 thresholds and limits; the FR-38 no-wrong-Theme mechanism; FR-25 conflict detection; locale/theme persistence (NFR-PRIV-2). "Preview feasibility and use of real public components (OQ-6)" suggests real components are open, but FR-28 makes them a Must. Memlog C6's "wherever possible" points the same way.
Fix: Add the missing items and rephrase as "how real-component Preview is achieved (OQ-6); FR-28 fixes the requirement".

**[PRD consistency]** — L5. Implementation hints in DESIGN.md (DESIGN l.188 ("drawn with clip-path"), l.768 ("pseudo-element slabs"))
PRD: The prototypes load Google Fonts, which is a third-party request under NFR-PRIV-1/2.
Fix: Mark these as non-binding illustrations. Add "font delivery is Architecture (NFR-PRIV-1)".

**[PRD consistency]** — L6. V2 sample decisions pre-empt Architecture (DESIGN l.635; EXPERIENCE l.27)
PRD: DESIGN lists V2 placeholders (hero copy, Profile data, timeline, outcomes, destinations) but not the sample decision and ADR titles. One of them is "Managed auth provider instead of custom authentication" (OQ-1). EXPERIENCE l.27 does cover "every sample value".
Fix: Add "decision titles, ADR ids and titles, evidence rows" to DESIGN's list.

**[PRD consistency]** — L7. Defaults that may assert untrue facts (EXPERIENCE l.94–95; DESIGN l.805)
PRD: The Commercial statement default asserts "anonymized" and "cleared for public disclosure", but checklist item 2 allows names where disclosure is permitted, and the field is prefilled. The Featured platform CTA "Read case study" is wrong for a featured Project that has no Case Study.
Fix: Add a hint "Edit if the client is named or …" and show the statement in the Publish Review's "what will happen" section. Make the CTA follow what exists, for example "View project".

**[PRD consistency]** — L8. The "Later / not designed" column mixes Could and Won't (EXPERIENCE l.457, l.463–464)
PRD: "Version history, diff/merge" is a PRD Won't (§7, "complex version history"). "Light CMS theme (Could)" is a UX-introduced Could. That is legitimate under OQ-9, but it is not in PRD §6.2.
Fix: Split the column into "Could (not designed)" and "Won't", and tag the Light CMS theme "UX decision C1".

**[PRD consistency]** — L9. No Preview target for Singletons and Experience Entries (EXPERIENCE l.65, l.196)
PRD: FR-28 at Launch covers "all public Content Types", but an Experience Entry has no page of its own.
Fix: State which public page each one previews in: Profile (and Home readout) for entries and Profile, Home for the Homepage.

**[PRD consistency]** — L10. The MVP carve-outs need to be explicit (EXPERIENCE l.463–464)
PRD: "State labels (full explanations optional)" must not cover the Publish requested / Live distinction, which FR-29 makes MVP. The Delete confirmation that names the item (FR-32) and an Unpublish confirmation are not listed under the MVP when those cuttable actions ship.
Fix: Add "Publishing… and Live wording required (FR-29)" and "Unpublish and Delete ship with their confirmations".

**[PRD consistency]** — K1. Known item: Publish confirmation in the MVP while FR-34 is Launch (EXPERIENCE l.66, l.464)
PRD: Triage recommendation: no PRD conflict. FR-34 sets a Launch floor and doesn't forbid earlier adoption. The user approved it in C13, and it reuses the Dialog that FR-30 Discard and FR-32 Delete already need in the MVP.
Fix: Keep it. Annotate it as "early adoption of FR-34 (C13); cuttable under capacity rule step 1", and require it to use the Publish Review shell so Launch adds FR-18/FR-36 sections without rework.

**[PRD consistency]** — K4. Known item: compact sticky header placed at Launch by the distiller (EXPERIENCE l.458, l.477; DESIGN l.785)
PRD: Triage recommendation: accept Launch. FR-2's MVP "basic version" is met by a static full header on every page plus contact links in the footer. FR-3's one-interaction contact rule is Launch.
Fix: Record it in the memlog as a user decision, not a derivation. Update DESIGN.md l.785 and `spacing.header-compact-desktop`, which still say "not yet rendered": memlog l.124 records a 56px PASS in both locales.

## Reviewer files
- `review-rubric.md`
- `review-accessibility.md`
- `review-prd-consistency.md`

## Mechanical notes
- **Token resolution:** DESIGN 95/95 and EXPERIENCE 7/7 resolve. Defined but never referenced by `{}`: `spacing.2/3/4/8`, `bp-narrow/small/max`, `typography.body-lede`, `display-hero` (named in prose only), `effects.dark-grid/dark-wash/light-grid/light-sheen`. This is informational, not an error.
- **Frontmatter:** EXPERIENCE has name, status, created/updated and sources. DESIGN has no `sources`, which is acceptable per the examples. `effects` and `borderWidth` are declared extensions; the `fontSize` object and the `rounded`-as-chamfer use are not (see Token completeness).
- **Stale after the Finalize real-font validation (memlog L124), pending the queued triage:** DESIGN L785 ("Not rendered yet") and L739 (UK hero "still to be validated"); EXPERIENCE L472–473 (Open Questions still list the checks as pending).
- **Milestone Scope** (EXPERIENCE L456–466) does not assign Tick scale, Signal plate or the skip link, or the individual CMS components (State explainer, State block, Banner, Error summary, Dialog), though their lifecycle rows imply MVP.
- **Name consistency:** the renames language-indicator → Language switch and decision-platform → Decision item are applied consistently across both spines.
- **Mermaid:** none present.
