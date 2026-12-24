---
title: 'Story 18.2: Translation status and Tier-1 warning'
type: 'feature'
ticket: '2'
created: '2026-12-24'
status: 'done'
baseline_revision: '3c628af851e2a0909ffe2937c3a1a0fa9c44accf'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** One missing Ukrainian Tier-1 field turns an item's whole Ukrainian page into English and leaves it out of the sitemap and `hreflang`. The CMS does not say so: the Projects list shows nothing, the editor marks single fields only, and Publish gives no warning (FR-17, FR-18).

**Approach:** Let the rule that already decides the English Fallback also name the missing fields. Show that answer in the Projects list, in both editors and in Publish Review. The public Tier-2 indicators (FR-14) shipped with 13.2, 14.2 and 14.3, so here they are verified and one missing link tag is added.

## Boundaries & Constraints

**Always:**
- **One rule.** An item is available in Ukrainian exactly when its list of missing fields is empty. The site's fallback and 18.1's canonical, alternates and sitemap follow that same rule.
- **Availability rules stay exactly as they are,** optional fields and the case-study and ADR policies included. Fallback, export and every availability result are unchanged for any content.
- **Every status names the version it describes.** Completeness of Pending Changes or unsaved edits is never shown as the published version's language availability.
- Only Tier-1 fields count. Tier-2 content (case-study detail, evidence, ADRs) never does.
- Missing Ukrainian never blocks Save or Publish. Missing English still blocks Publish, before the review opens.
- Publish Review and its NDA safeguards keep their order, checks and wording; the warning is only added. Cancelling sends nothing and changes nothing.
- An Anonymized employer's name never appears in a field's name.

**Never:** a migration, body or export version change, new endpoint, dependency, CI job or stored translation status; a server-side refusal; automatic translation; a change to fallback, metadata, sitemap or `hreflang` behaviour; Tier-2 completeness reporting; per-section counts; an Overview page.

**Owner decisions, 2026-12-24** (one story, one PR, at its full plan length):
- **D1. Confirmation.** The button reads "Publish with English fallback". No extra checkbox.
- **D2. CMS only.** The API does not demand the confirmation.
- **D3. Ukrainian only.** English gaps are already named by Publish's error summary.
- **D4. Projects list.** A "Ukrainian" column: "Complete", or "N missing" and the names; on a row with Pending Changes it starts with "Pending Changes:". The title stays the one link to the editor.
- **D5. Field marker.** "Ukrainian missing" stays on the fields and follows the same rule, so it no longer shows on an optional field empty in both languages.
- **D6. ADR page.** On a Ukrainian ADR page, "back to the Project" gets the "англійською" tag when that Project is in English. The level nav stays as it is.
- **D7. Warning copy** (draft; the Owner sees it before the commit). Project: "This version has no Ukrainian in N fields. This Project's Ukrainian address will show the English content with a notice. It will not be listed as a separate Ukrainian page: the sitemap and the language links (hreflang) leave it out, and it names the English page as its canonical address." Profile: the same for "the Ukrainian Homepage and Profile addresses".
- **D8. One summary per editor,** in the state block: "Ukrainian translation", the version, then "complete" or "N fields missing", which opens a list of links. A link opens the field's card, shows its Ukrainian input and focuses it. The version is "Published version", "Pending Changes", "Saved version" (Draft, Unpublished) or, while the form has unsaved edits, "Unsaved edits".
- **D9. No Overview page at Launch.** Checked: no PRD, initiative or architecture requirement names it, and FR-17, FR-24, FR-29 and FR-31 are met by the list and the editors. EXPERIENCE.md is updated.

## I/O & Edge-Case Matrix

| Scenario | State | Expected |
|---|---|---|
| Complete | All Tier-1 in Ukrainian | List "Complete"; no warning; today's confirm button |
| Project gaps | Summary and Role lack Ukrainian | "2 missing" with both names; the warning names both |
| Case study | Problem in English only | Problem counts; without a case study it does not |
| Tier-2 gap | ADR or constraints in English only | Still "Complete", no warning |
| Optional text empty in both languages | Primary expertise | Not counted |
| Whitespace or an empty document in Ukrainian | — | Missing |
| Pending Changes complete, published version not | — | "Pending Changes: Complete"; nothing says the public page is Ukrainian |
| Pending Changes with gaps, published version complete | — | "Pending Changes: N missing"; the warning judges the Pending Changes, which is what Publish sends |
| Unsaved edits | Gap filled, not saved | Summary and marker follow at once under "Unsaved edits"; the list changes after Save |
| NDA review also needed | Gap and checklist | Warning, then checklist; the button waits for all eight |
| NDA status unverifiable | Gap | Only the NDA reason, as today |
| Refusal, 412 or lost response | Warning shown | Handled as today |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/project.ts` -- `projectAvailableLocales`, `REQUIRED_TIER1_FIELDS`, `projectHasCaseStudy`, `completeIn`.
- `packages/contracts/src/profile.ts` -- `profileAvailableLocales`, `tier1Values` (values with paths), `fieldHasText`.
- `packages/contracts/src/content-item.ts` -- `projectListItemSchema` (strict).
- `apps/api/src/application/projects.ts` -- `listProjects` selects only `title` from the current body.
- `apps/api/src/domain/{project,profile}-render-model.ts` -- compare stored `available_locales` with the computed ones. Do not change.
- `apps/cms/lib/{project,profile}-form.ts` -- reuse path to field (`fieldOfPath`, `resolveField` and the Profile's), names (`fieldName`, `profileFieldName`) and order.
- `apps/cms/components/project-editor/` -- `PublishReview` (serves both editors), `ConfirmDialog` (`body`, `children`), `LocalizedField` (`expectsUkrainian`), `CaseStudyFields`; each editor's `reveal` opens the card, the language and the focus.
- `apps/cms/components/profile-editor/SkillsFields.tsx` -- its own marker.
- `apps/cms/components/state-explainer/` -- the disclosure pattern. `project-list/` -- the table, stacked below 900px.
- `packages/public-ui/src/site/compose.ts` -- `adrPageProps`, `englishTag`; `AdrSiblingNav` already draws a tag.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/{project,profile}.ts` (+ tests) -- one function per type returning the missing Tier-1 paths for a Locale; availability becomes "none missing". Test the matrix. The existing availability tests pass unedited, and a test compares the new result with the old rule for every combination of present and missing texts.
- [x] `packages/contracts/src/content-item.ts` (+ test), `apps/api/src/application/projects.ts` (+ list integration test) -- each row carries its missing Ukrainian field names, computed in the API from the current body in the same statement. The body still never leaves the API.
- [x] `apps/cms/lib/` (+ tests) -- missing fields of a form as field ids, for both forms; the version's name from the Content State and unsaved edits; copy.
- [x] `apps/cms/components/project-list/` -- D4, in the table and as a labelled pair in stacked rows.
- [x] `apps/cms/components/translation-status/` (new), both editors -- D8, a button with `aria-expanded` and links as in `ErrorSummary`, through each editor's `reveal`; not a live region.
- [x] `LocalizedField`, `CaseStudyFields`, `SkillsFields` -- D5; the shared rule replaces `expectsUkrainian` and the Skills row's own check.
- [x] `PublishReview`, both editors -- D1, D7, from the saved version; the text is part of the dialog's description.
- [x] `packages/public-ui/src/site/compose.ts` (+ test) -- D6.
- [x] `e2e/cms/{projects,publish,profile,editor}.spec.ts` and helpers -- the criteria below; existing Publish tests with English-only content expect the new button.
- [x] EXPERIENCE.md -- D9 and the indicator's places (2026-12-24, with this plan).
- [x] EXPERIENCE.md (state block, Publish Review, copy), DESIGN.md (`field-pair`, list, summary), AD-6, `docs/staging-checklist.md` -- the rest and the staging row.

**Acceptance Criteria:**
- Given Projects with and without gaps, when the list opens at 1280, 900, 360 or 320 px, then each row says "Complete" or how many fields are missing and which, nothing overflows, and the table semantics hold.
- Given a gap in a collapsed Profile card, when its link is used by keyboard or touch, at 1280 or 360 px, then the card opens and the Ukrainian input has focus, clear of the action bar.
- Given a published item, when Pending Changes or unsaved edits differ from it in completeness, then list, summary and warning each name the version they describe.
- Given a gap, when its Ukrainian text is typed, then marker and link go and the count follows at once; after Save the list agrees.
- Given a saved item with gaps, when Publish is pressed, then the review names each gap and its button reads "Publish with English fallback".
- Given that review, when it is cancelled, then no request was sent and the Content State is unchanged; when it is confirmed, then the item is published and still listed as incomplete.
- Given a gap in NDA-sensitive content, when the review opens, then the checklist behaves as today and Publish waits for all eight items.
- Given any body, when the missing Ukrainian list is empty, then `available_locales` holds `uk`, and otherwise it does not.
- Given Ukrainian pages with English-only parts, when they open, then boundary, ADR notice, rail markers and link tags show as text with `lang="en"` on the English content (existing tests), and D6's tag too.
- Given the list, an editor with its gaps open and the review with the warning, when axe runs, then there is no serious or critical violation.

## Implementation Notes

- **The rule.** `projectMissingTier1` and `profileMissingTier1` (contracts) name the missing fields; `projectAvailableLocales` and `profileAvailableLocales` are now "none missing". Two tests hold a copy of the old rule: every combination for the Project (32,768 bodies), and for the Profile every combination of its eight optional texts, Named and Anonymized, plus every combination of the three required ones.
- **The CMS judges what a Save would store:** both editors run that rule on their Save payload, so summary, marker and list cannot disagree with the API.
- **The list** reads each current body in the same statement; only the title and the field names leave the API.
- **A Project never saved** has no saved version, so its summary says "Unsaved draft" until the first Save, edited or not (Owner, 2026-12-24).
- **Added copy, Owner-approved 2026-12-24 with D7 and D8:** the warning's title "Ukrainian translation incomplete", its line "Missing in Ukrainian:", and a "·" between "Ukrainian translation" and the version.
- **List width.** The stacking width stays 900px of list: at that width the title still has about 170px and nothing overflows.
- **The Profile's names** leave out the Locale, and an entry whose title holds an Anonymized employer's name is named by its position alone.

### Owner Learning Summary (AI-generated)

A rule that answers only yes or no makes every screen that must explain the answer guess it again. Here the rule itself returns the reasons (the missing fields), and yes or no is "no reasons". The public site, the list, the editor and the warning then cannot disagree. Changing such a rule is risky because stored results were computed with the old one, so a test compares old and new over every combination instead of a few examples.

## Plan Change Log

- 2026-12-25, Owner, on staging: every staging step passed. One finding, from story 12.1: while an Unpublish runs its confirm button does not look unavailable. The destructive button had no unavailable style, so Delete had the same fault. Fixed with the shared style; `unpublish-delete.spec.ts` compares both with the unavailable Cancel. The Owner checks it on staging before the story is `done`.
- 2026-12-24, Owner, at the visual review: a CMS dialog moved a little to the left as it closed. Fixed here: it no longer scales away, and it is centred on the whole window, so the scrollbar that comes back does not re-centre it. `editor-modal.spec.ts` measures every frame of a closing dialog and sheet.
- 2026-12-24, **Owner approval:** the manual visual and functional review of the story is complete, everything works as expected, and the implementation is approved. The merge needs its own approval.

- 2026-12-24, Owner, at the review: D8 gains a version name. A new Project without a saved version is "Unsaved draft"; "Unsaved edits" is only for changes to an existing saved version. The warning and translation-status copy is approved.

## Review Triage Log

Quick lens, 2026-12-24, on the diff against 3c628af. No finding in the rule, the list, the mapping of gaps to inputs, Publish Review's logic or D6.

| Finding | Verdict | Route | Evidence |
|---|---|---|---|
| `e2e/cms/profile.spec.ts`: the image and the NDA-entry tests click "Publish changes" on an English-only entry | medium | patch | Both timed out in the browser run; the button now reads "Publish with English fallback" there. Both use the new name. |
| `ProjectEditor.tsx`: a new, untouched Project reads "Unsaved edits" | low | patch | True. No D8 name fits a Project without a saved version. Put to the Owner, who chose "Unsaved draft" (Plan Change Log). |
| DESIGN.md and EXPERIENCE.md breakpoint rows: the CMS list stacks below 720px | low | patch | Out of date since the 900px container query; the three mentions now agree with the List table rows. |
| EXPERIENCE.md Localization: "counts required Tier-1 fields only" | low | patch | Optional fields with English text count too (`projectMissingTier1`, `profileMissingTier1`); the sentence now says so. |
| `TranslationStatus.module.scss` cites a DESIGN.md heading that does not exist | low | patch | The rule is in the State block row; the comment names it. |

## Design Notes

**Risks:**
- *Availability drift (the serious one).* The export compares each stored `available_locales` with a fresh computation and stops when they differ. A changed result would block every deployment, so the refactor must be exact; the comparison test guards it.
- *Long lists.* A Profile without Ukrainian can miss dozens of fields. All are named and the dialog scrolls; checked with a full Profile at 360 px.
- *List width.* A fourth column narrows the title; the width at which rows stack may have to rise.
- *An open CMS tab* from before the deployment cannot read the new list until it is reloaded.

## Verification

**Commands:**
- The full gate of CLAUDE.md "Local verification", once, on the final tree -- every step passes.
- `pnpm test:e2e:cross-engine` -- only if a layout change reaches the public site; D6 alone does not need it.

**Results on the final tree, 2026-12-24 (Node 26.13.0, PostgreSQL 18), "Unsaved draft" and the dialog fix included:** every step of the full gate passed: unit 3,509, integration 791, build 15, and `pnpm test:e2e` (Chromium, with axe) 622. Only two comments were rewrapped afterwards. `pnpm test:e2e:cross-engine` was not run: the only public change is D6's tag.

**Manual, before review:** the list, both editors and the review in both themes at 1280 and 360, shown to the Owner with the draft copy (D7, D8).

**Staging, after the merge:** the list and the Profile editor name the real gaps; a synthetic Project without Ukrainian is published through the warning; its Ukrainian page shows the notice, names the English page as canonical and has no alternates; after its translation is published, the page is Ukrainian with reciprocal alternates. This also closes 18.1's "not seen" if the Profile is translated.

## Closure (2026-12-25)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, and the Owner's approvals of the copy, the visual review, both merges and staging. Times are UTC.

- **Merged** as **5a713fa** (PR #80, merge commit pinned to head 3da28e8; five commits, 63266a2 to 3da28e8, after the 18.1 closure 3c628af) and **ea6beb1** (PR #81, pinned to c2ff77f): the unavailable look of a running Unpublish or Delete, found on staging.
- **PR checks:** CI runs 51669832636 (attempt 2) and 51678264650 passed. CI runs no browser or accessibility tests; locally they passed on each final tree, 622 and then 623.
- **`main` run 51672123189** (attempt 2, finished 21:55): API revision `portfolio-api-staging-00036-6db`, the site at content version 25. **`main` run 51678715418** (22:30 to 22:41, first attempt): revision `portfolio-api-staging-00037-4mr`, content version 28. Staging smoke passed in both. No migration to apply.
- **Both first attempts** failed on one Owner sign-in test, not on this story: a 30 s authenticator step that passed inside the test. The cause is confirmed; the fix is due before the production launch (19.2, `deferred-work.md`).
- **Staging, the Owner:** all six steps passed, then the running button. Details in `docs/staging-checklist.md`, row "Translation status and fallback warning".

**Not seen on the real host:** `hreflang` on the Homepages and the Profile page, still because the staging Profile has no Ukrainian version. The synthetic Project showed both states; the production row of the checklist checks the rest on real content.
