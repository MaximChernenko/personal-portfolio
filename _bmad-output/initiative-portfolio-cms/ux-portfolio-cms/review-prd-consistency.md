---
title: "Review: PRD and milestone consistency (DESIGN.md + EXPERIENCE.md)"
lens: PRD and milestone consistency
reviewed: 2026-11-04
authorities: ../prd-portfolio-cms/prd-portfolio-cms.md (final), ../prd-portfolio-cms/addendum.md, .memlog.md (approved UX decisions; later entries win)
under_review: DESIGN.md (draft), EXPERIENCE.md (draft)
---

# Review: PRD and milestone consistency

## Verdict

Both spines follow the PRD closely. The Content State names, Evidence Label values, Tier-1/Tier-2 rules, the verbatim NDA checklist, MoSCoW and the Won't items are all carried through, no framework, auth provider, editor or storage choice is built in, and nearly every pattern has a milestone. There are no critical findings. Two high findings must be fixed before promotion. EXPERIENCE.md scopes English Fallback to "post-Launch only", which contradicts FR-15's MVP scope, and the CMS state chip lets operation statuses replace the Content State, which C4 did not approve. The medium findings are mostly gaps where a PRD consequence has no UX pattern yet (FR-26 Save-time validation, FR-37 live-revision record, LR-4, FR-5 Employer Disclosure). None of them reverses an approved decision.

Counts (new findings): **critical 0 · high 2 · medium 10 · low 10**. The five known items are assessed separately below: medium 3, low 2.

---

## High

### H1. English Fallback is scoped "post-Launch only", but FR-15 puts it in the MVP
- **Where:** EXPERIENCE.md → State Patterns / Public site, row "Any item · Ukrainian requested, Tier-1 missing (post-Launch)" (l.217); Localization table, row "A whole item without Ukrainian Tier-1 (post-Launch only)…" (l.316). Milestone Scope, by contrast, puts the "Language Availability Indicator fallback notice *(derived)*" in the MVP (l.460).
- **PRD:** FR-15 is "*MVP: fallback behavior proven on staging* · Launch: applies to content updated after Launch". FR-13 (MVP) requires that switching locale shows "its English Fallback … never a not-found page". §6.1 Foundations says Ukrainian content may be incomplete on staging.
- **Problem:** LR-1 only bans fallback on *initial launch content in production*. If someone builds from the State Patterns and Localization tables, the MVP ships without the fallback state, which is the most common Ukrainian state on staging, and the spine contradicts itself.
- **Fix:** In both rows, replace "(post-Launch only)" with "MVP on staging (FR-15); in production only for content updated after Launch, never on initial launch content (LR-1)". Keep the MVP column entry and drop "*(derived)*", because FR-15 assigns it directly.

### H2. Operation statuses replace the Content State in the state chip
- **Where:** EXPERIENCE.md → Component Patterns / CMS, State chip: "Operation statuses (Publishing…, Publish failed) replace the chip text while they apply" (l.182). Publish failed also "persists on all three until resolved" (l.264).
- **PRD:** FR-24: "The CMS lists the items of each Content Type with their Content State visible." FR-29: on failure "the previously live version, or the absence of one, stays unchanged". That difference matters: a failed Draft has nothing live, while a failed Pending Changes publish still has the old version live. Memlog C4 says these are "operation statuses, not new Content States". It does not approve them *replacing* the state.
- **Problem:** A list row reading only "Publish failed" hides whether anything is live. Because the failure persists, the item can lose its Content State for a long time. In practice this works like an unapproved fifth state and weakens FR-34's "never surprise".
- **Fix:** Show the operation status *next to* the Content State chip, for example `Published · pending changes` + `Publish failed`. Never replace it. Add a rule: "The Content State is always visible; operation statuses are additive."

---

## Medium

### M1. Session-expiry wording leaves a loophole against FR-27
- **Where:** EXPERIENCE.md → State Patterns / CMS, Session · Expired: "No guarantee across reload, closed tab or crash" (l.252). Open Questions: "in-page vs redirect is Architecture's call" (l.471).
- **PRD:** FR-27 (MVP · Must): "After re-authentication, the content that was in the editor is still there and can be saved, where the browser context still exists." It excludes only "a browser crash, a closed tab or a device failure".
- **Problem:** "Reload" is not one of the PRD's exclusions. If Architecture chooses a redirect-based re-auth, which the spine allows, and that redirect reloads the editor, the content is lost. That breaks the UJ-4 edge case while the spine still technically holds.
- **Fix:** Add: "Whatever mechanism is chosen, the re-authentication flow itself must not lose editor content. A redirect is acceptable only if the content survives it. The 'no guarantee' applies only to reloads, closures or crashes the Owner causes."

### M2. The FR-37 live-revision record disappears once Pending Changes exist
- **Where:** EXPERIENCE.md → Voice/CMS strings, "NDA confirmation record": "confirmed ‹date time› for the live version" / "Not confirmed yet for your pending changes" (l.133). UJ-5 step 9: "the header reads 'Not confirmed yet…'" (l.447).
- **PRD:** FR-37: "For any Published NDA-Sensitive item, the Owner can see in the CMS when the checklist was last confirmed for the current Published Revision." An item that is Published with Pending Changes is still Published.
- **Fix:** When Pending Changes exist, show both lines: the live-revision confirmation and "Not confirmed yet for your pending changes". Never let one replace the other.

### M3. No state for live NDA-Sensitive content that has never been confirmed (LR-4)
- **Where:** EXPERIENCE.md → Evidence & Disclosure (l.329); State block (l.184). Both cover only the "confirmed" and "pending changes" cases.
- **PRD:** LR-4: "Every piece of NDA-Sensitive Content has passed the NDA-safe Publishing Checklist." FR-35: Dependants inherit sensitivity. FR-37: "A confirmation is never carried over to a later Published Revision."
- **Problem:** Live content can become NDA-Sensitive without ever passing the checklist. This happens when an Experience Entry or Project is marked sensitive after it was published, when a parent is flagged after its Dependants went live, or when content was published on staging before the checklist existed. Nothing in the UX shows this, so LR-4 cannot be checked from the CMS. The spine also never says whether republishing an Unpublished item needs the checklist.
- **Fix:** Add a state-block line such as "Live version has not passed the NDA checklist. Publish again to confirm." and list these items in the Overview. State explicitly that every Publish of NDA-Sensitive Content, including a republish from Unpublished, starts a fresh checklist (FR-37).

### M4. No state × action matrix, so several transitions have no defined UI
- **Where:** EXPERIENCE.md → Content States (l.243) says "Transitions follow the PRD … table without change", but the actions are spread over the Action bar (l.185), State block (l.184) and Item actions (l.190).
- **PRD:** FR-34: "A review against the Content State Transitions table … confirms that each state and action has an explanation on screen." §4.6 table.
- **Gaps:**
  - On *Published* with no Pending Changes: is Publish shown, disabled or hidden? Preview would read "PREVIEW · Not live" (l.122), which is false for a live item.
  - During *Publishing…*: can the Owner Save or Publish again, and what is "the saved content" that goes live (FR-29 "acts only on successfully saved content", "never … partially published")?
  - What clears *Publish failed* (a successful retry? a new Save?).
  - Which actions Singletons and Unpublished items get.
- **Fix:** Add a compact matrix to State Patterns. Rows: Draft, Published, Published with Pending Changes, Unpublished, Publishing…, Publish failed, plus the Singleton variant. Columns: Save, Preview, Publish, Discard, Unpublish, Delete, each marked available, unavailable with a reason, or hidden. Leave the in-flight Save/Publish semantics to Architecture (OQ-2), but state the UX rule: "While Publishing…, Publish is unavailable and says why."

### M5. The MVP Project and Work pages cite Launch-only components
- **Where:** EXPERIENCE.md → IA, Project row (MVP): "Summary, role, outcomes, Evidence Label; links to its Case Studies and Public ADRs" (l.38). Work index row (an MVP component): "Year, Evidence Label, … Case Study / ADR availability" (l.166). Milestone Scope puts the Evidence Label chip, Key outcome row and ADR port at Launch, and lists no component for summary, role or outcomes in the MVP (l.460).
- **PRD:** FR-9 Evidence Label is *Launch*. FR-8 is *Launch*. Case Studies and Public ADRs are *Launch* (FR-24). FR-4 for Projects is MVP.
- **Problem:** Nobody can tell what the MVP Project page actually renders. Either Launch items are being pulled forward silently, or the MVP page is under-specified.
- **Fix:** Add an "MVP Project page" line: slim title band, level nav, summary, role and outcomes as plain sections. Tag the Evidence Label, Case Study/ADR links and availability "(Launch)" in the IA and the Work row. If the Owner wants Evidence Labels in the MVP, record that as a decision.

### M6. Save-time validation feedback is missing (FR-26)
- **Where:** EXPERIENCE.md → Field: "only a missing Case Study Class blocks Save" (l.186). Error summary appears only "after a failed Publish validation" (l.191, l.261).
- **PRD:** FR-26 (MVP): "The CMS validates required fields and formats *on Save and Publish*, and shows errors that the Owner can find and fix."
- **Fix:** Specify how format errors (URL, Slug and similar) show on Save: field errors, plus the summary when there is more than one. Also say whether they block Save, or let Save keep the content while the errors stay visible. Blocking for content that cannot be persisted is an Architecture input. Keep the C5 rule that an incomplete Draft can be saved.

### M7. On deep pages the professional title depends on "name links to Home"
- **Where:** EXPERIENCE.md → Header (full): "[ASSUMPTION] on deep pages this is how the professional title stays one interaction away (FR-2)" (l.147).
- **PRD:** FR-2 (Launch · Must): "the Owner's name, professional title and contact links are visible or reachable *through the persistent header* in no more than one interaction."
- **Problem:** Leaving the page to reach Home is a weak reading of "through the persistent header", and it is the exact case UJ-1 and UJ-2 test (a recruiter landing on a Case Study).
- **Fix:** Put the professional title in the Contact disclosure panel, which is one interaction and already non-modal, or in the desktop full header. Or get the PO to confirm the assumption explicitly.

### M8. FR-5 Employer Disclosure has no CMS control, and the readout has no anonymization rule
- **Where:** EXPERIENCE.md → CMS components (l.176–196): no Employer Disclosure control. Readout bay (l.156) says the timeline reflects published entries with "no invented … employers", but says nothing about Anonymized entries. It appears only in the Profile row (l.219) and as a passing mention (l.476).
- **PRD:** FR-5 (Launch · Must): an Experience Entry has "an Employer Disclosure setting". When it is *Anonymized*, "the Public Site shows the neutral descriptor and never the employer's name … page content, metadata and Open Graph previews". Glossary: *Named* / *Anonymized*.
- **Fix:** Add an Experience Entry field pattern: Named/Anonymized as a radio choice, a neutral descriptor field required when Anonymized, and a one-line consequence. Keep it separate from the NDA-sensitive checkbox. Extend the readout bay and timeline rule: "Anonymized entries show the neutral descriptor (FR-5)."

### M9. The Work row "year" and newest-first order imply a Project date field the PRD lacks
- **Where:** EXPERIENCE.md → Work index row (l.166); DESIGN.md → `work-row.yearTypography` and Work index row (l.804). Memlog D2 and P6 approve "year" and "newest-first".
- **PRD:** FR-24/FR-8 list no date or period field for a Project. Principle 3 / LR-3 require every displayed fact to be true.
- **Problem:** If the year is filled from created or published timestamps, the public site shows a date that is not when the work happened, which is an untrue fact. The content-model addition is also not handed to Architecture.
- **Fix:** Make it an explicit Owner-entered Project period, required to publish or else not shown, and hand it to Architecture/PO as a content-model addition. State: "never derived from system timestamps".

### M10. "Budget" targets listed under Key outcomes
- **Where:** EXPERIENCE.md → Key outcome row: "A target or performance budget carries the 'Budget' badge" (l.160); UJ-2 step 3 (l.387); DESIGN.md → Key outcome row (l.798). The V2 sample lists "Mobile performance budget: LCP ≤ 2.5 s … Budget" as an outcome.
- **PRD:** Principle 3: "Nothing is claimed that cannot be shown. No results are invented." FR-8 asks for *outcomes*. LR-5 requires NFR-PERF-1 to be met at Launch, so on the Deep Case Study the budget should be a measured result by then.
- **Problem:** The badge helps, but a target is still not an outcome. A "Budget" item under Key outcomes at Launch also suggests the target was not met.
- **Fix:** Key outcomes list achieved results only. Put targets in Context or constraints. Where a budget is met, show the measured result and link it to the Performance evidence row. Keep the badge only for targets that appear outside Key outcomes.

---

## Low

1. **Terminology drift in CMS strings** (C11 "PRD glossary terms used consistently"; FR-34). EXPERIENCE.md l.129 "Discard changes" → glossary *Discard Pending Changes*. l.111 "Tier 1" / "Tier 2" → *Tier-1* / *Tier-2*. l.131 "Publish with English fallback" → *English Fallback*. l.134 and l.329 "NDA-sensitive" → *NDA-Sensitive Content*. l.133 "live version" → *Published Revision* (FR-37). l.433 and l.266 "published dependants" → *Published Dependants* (FR-31). l.152–153 "Language switch" / "Theme switch" → *Language Switch* / Theme toggle (FR-38). **Fix:** Keep the glossary noun in the state block, the explainer and dialog titles. Short button verbs are fine as long as the dialog body uses the full term.
2. **The parent-not-live banner hardcodes "project" and "Draft"** (EXPERIENCE.md l.120, l.262, l.449). A parent can be *Unpublished*, and a Public ADR's parent can be a Case Study (FR-11). **Fix:** Use "Parent ‹type› is ‹state›. Publish it first."
3. **The sign-in pattern presumes a separate MFA step, and FR-21/FR-23 states are thin** (EXPERIENCE.md l.60, l.249). "Sign-in → MFA step" assumes a two-step method, although the second-factor method is Architecture's (§4.5, OQ-1); a passkey may be a single step. There is no throttled or locked state (FR-21, MVP) and no recovery-flow state beyond "recovery entry" (FR-23, MVP). **Fix:** Describe it as "sign-in including the second factor; presentation follows the OQ-1 method". Add a throttled state (generic, says when to retry, reveals no factor) and recovery-state rules (generic messages, return to the requested page).
4. **The Architecture handoff list is incomplete, and the OQ-6 wording reads as optional** (EXPERIENCE.md l.474). Missing: OQ-10 rendering strategy, media storage and hosting; OQ-4 thresholds and limits; the FR-38 no-wrong-Theme mechanism; FR-25 conflict detection; locale/theme persistence (NFR-PRIV-2). "Preview feasibility and use of real public components (OQ-6)" suggests real components are open, but FR-28 makes them a Must. Memlog C6's "wherever possible" points the same way. **Fix:** Add the missing items and rephrase as "how real-component Preview is achieved (OQ-6); FR-28 fixes the requirement".
5. **Implementation hints in DESIGN.md** (l.188 "drawn with clip-path", l.768 "pseudo-element slabs"). The prototypes load Google Fonts, which is a third-party request under NFR-PRIV-1/2. **Fix:** Mark these as non-binding illustrations. Add "font delivery is Architecture (NFR-PRIV-1)".
6. **V2 sample decisions pre-empt Architecture.** DESIGN.md l.635 lists V2 placeholders (hero copy, Profile data, timeline, outcomes, destinations) but not the sample decision and ADR titles. One of them is "Managed auth provider instead of custom authentication" (OQ-1). EXPERIENCE.md l.27 does cover "every sample value". **Fix:** Add "decision titles, ADR ids and titles, evidence rows" to DESIGN's list.
7. **Defaults that may assert untrue facts.** The Commercial statement default (EXPERIENCE.md l.94–95) asserts "anonymized" and "cleared for public disclosure", but checklist item 2 allows names where disclosure is permitted, and the field is prefilled. The Featured platform CTA "Read case study" (DESIGN.md l.805) is wrong for a featured Project that has no Case Study. **Fix:** Add a hint "Edit if the client is named or …" and show the statement in the Publish Review's "what will happen" section. Make the CTA follow what exists, for example "View project".
8. **The "Later / not designed" column mixes Could and Won't** (EXPERIENCE.md l.457, l.463–464). "Version history, diff/merge" is a PRD **Won't** (§7, "complex version history"). "Light CMS theme (Could)" is a UX-introduced Could. That is legitimate under OQ-9, but it is not in PRD §6.2. **Fix:** Split the column into "Could (not designed)" and "Won't", and tag the Light CMS theme "UX decision C1".
9. **No Preview target for Singletons and Experience Entries** (EXPERIENCE.md l.65, l.196). FR-28 at Launch covers "all public Content Types", but an Experience Entry has no page of its own. **Fix:** State which public page each one previews in: Profile (and Home readout) for entries and Profile, Home for the Homepage.
10. **The MVP carve-outs need to be explicit** (EXPERIENCE.md l.463–464). "State labels (full explanations optional)" must not cover the *Publish requested* / *Live* distinction, which FR-29 makes MVP. The Delete confirmation that names the item (FR-32) and an Unpublish confirmation are not listed under the MVP when those cuttable actions ship. **Fix:** Add "Publishing… and Live wording required (FR-29)" and "Unpublish and Delete ship with their confirmations".

---

## Known items (triage recommendations)

| # | Item | Severity | Recommendation |
|---|---|---|---|
| K1 | Publish confirmation in the MVP while FR-34 is Launch (EXPERIENCE.md l.66, l.464) | **Low** | No PRD conflict: FR-34 sets a Launch floor and doesn't forbid earlier adoption. The user approved it in C13, and it reuses the Dialog that FR-30 Discard and FR-32 Delete already need in the MVP. **Keep it.** Annotate it as "early adoption of FR-34 (C13); cuttable under capacity rule step 1", and require it to use the Publish Review shell so Launch adds FR-18/FR-36 sections without rework. |
| K2 | The label "Published · pending changes" vs the PRD state "Published with Pending Changes" (EXPERIENCE.md l.233; DESIGN.md l.824 already uses the PRD name) | **Medium** | C4 says "States keep PRD names" and C11 requires glossary consistency, so the label contradicts the decision that introduced it. **Use the exact PRD name** in the state block, the state explainer and the list chip, and let the chip wrap rather than abbreviate. If a short form is truly needed in narrow list cells, use "Published · Pending Changes" (glossary capitalisation) and ask the user to approve it explicitly. |
| K3 | "Commercial Project ⇒ NDA-sensitive, locked on" (EXPERIENCE.md l.329, l.470; memlog C5) | **Medium** | It is a defensible reading of the Glossary ("any Project the Owner marks as commercial") and it fails safe, because it only adds checklists. **Keep it as the conservative default pending Architecture/PO.** In Evidence & Disclosure (l.329) the rule is stated as settled, so add an inline "[pending Architecture/PO confirmation, see Open Questions]". Specify the locked-flag wording on Projects, which is still an open item (memlog l.125). Define what happens when the label changes from Commercial to Personal: the flag unlocks but stays checked until the Owner unchecks it. |
| K4 | Desktop and mobile compact sticky header placed at Launch by the distiller (EXPERIENCE.md l.458, l.477; DESIGN.md l.785) | **Low** | **Accept Launch.** FR-2's MVP "basic version" is met by a static full header on every page plus contact links in the footer. FR-3's one-interaction contact rule is Launch. Record it in the memlog as a user decision, not a derivation. Update DESIGN.md l.785 and `spacing.header-compact-desktop`, which still say "not yet rendered": memlog l.124 records a 56px PASS in both locales. |
| K5 | Whether a whole Project can carry *Illustrative* (EXPERIENCE.md l.476) | **Medium** | Recommend that **Project Evidence Label options are Commercial and Personal only**. *Illustrative* would apply only to in-content figures, snippets and scenarios: the Media field and figcaption chip. The Glossary defines Illustrative for content *inside* an item, and principle 3 makes an "illustrative Project" a misleading claim about real work. Also state that a Case Study's label comes from its Class and is not a separate field (FR-9). Hand to the PO for confirmation, because it fixes the field options for FR-9 (Launch · Must). |

---

## Checked and consistent (no action)

- **Content States:** exactly four, PRD names, operation statuses kept separate apart from H2. The §4.6 transitions are restated correctly, including Unpublish with Pending Changes and Unpublished → Save directly.
- **Evidence Labels:** Commercial / Personal / Illustrative as text with a hidden prefix (FR-9). NDA checklist: 8 items verbatim, no "Check all", never on Save, recorded only on Live, fresh after a failure (FR-36/37).
- **MVP non-negotiables (§6.1):** present. These cover auth with MFA, Projects create/edit/Save, Draft → Publish with *Publish requested* vs *Live*, Pending Changes and Discard confirmation, minimal Preview with no switches, Not-found, staging, the Language Switch, theme-ready Dark tokens with no toggle, M0 only, and the NFR-A11Y-1 baseline. Unpublish and Delete stay cuttable.
- **Won't items honoured:** no contact form, no inline editing, no complex version history, no 30-second mode, no accessible fallback design, no particles or video, no browser-language redirect. System view deferred under OQ-9 delegation (M4). No featured-project management (Could).
- **Approved UX additions:** Overview "What needs you" (C3), State explainer (C4), idle warning (C5), Linked content (C3), Work and Profile pages (D1/D2), the level nav, rail and TOC (P-series), and the `error` role (C2). All of these trace to memlog decisions, and none adds a Content State.
- **Tech-neutral:** no framework, auth provider, editor, storage or rendering strategy is chosen. URL scheme, JS budget, Preview feasibility, structured-decision storage, OQ-1/2/3/5 are explicitly open (gaps in L4).
