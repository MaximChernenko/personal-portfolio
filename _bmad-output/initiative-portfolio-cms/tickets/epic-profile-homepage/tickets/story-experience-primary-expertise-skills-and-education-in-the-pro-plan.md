---
title: 'Story 13.3: Experience, primary expertise, Skills and Education in the Profile'
type: 'feature'
ticket: '3'
created: '2026-12-20'
status: 'done'
baseline_revision: '695a2541a14159606336e157508e19d837e7462c'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-profile-homepage/tickets/story-profile-singleton-on-the-content-lifecycle-plan.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Profile from 13.1 holds only identity and contacts. The Owner cannot record Experience (with Employer Disclosure and NDA flags), primary expertise, Skills or Education, which FR-5–FR-7 require before 13.2 can render them.

**Approach:** Extend the Profile body and governance contracts additively, using the same tiers, Tier-1 availability, lifecycle core, NDA gate and export fold as 13.1. Project the new fields into Profile render model v2 (export v3) through the public allowlist. Add the CMS editing sections. Public rendering stays with 13.2.

## Boundaries & Constraints

**Always:**
- **Owner decisions (2026-12-20)**
  - **D1, Experience summary.** The summary is localized AD-18 rich text. It reuses the existing rich-text contract (`richTextSchema`), the Tiptap editor and the `public-ui` renderer unchanged, with no new editor capabilities.
  - **D2, primary expertise.** A single localized line of at most 160 characters. It is optional at Publish and required for Launch readiness (R71), which belongs to the launch gate, not to this story.
  - **D3, Education.** An entry has a localized institution and a localized qualification, both required in English at Publish, plus an optional period.
  - **D4.** The full plan is kept and 13.3 is not split.
  - **Approved choices.**
    - The employer name is one string, not localized.
    - Experience is sorted reverse-chronologically: ongoing entries first, then by `end` and then by `start`, both descending; ties keep the authored order.
    - Skills, groups and Education keep the Owner's order.
    - Limits: 20 Experience entries, 12 groups, 30 skills per group, 10 Education entries.
  - **Skills (2026-12-19).** Skills are ordered, Owner-defined groups. Each group has a localized name and an ordered list of localized skill names. There are no nested categories, ratings or taxonomy.
- **Experience entry.** An entry has a stable `id` (a UUID created once in the CMS and kept through every edit and reorder), a role title (localized), a period (`{start, end?}`, the Project shape), the summary (D1), Employer Disclosure (`named` | `anonymized`), an employer name, and a neutral descriptor (localized, required when Anonymized). Its NDA flag is separate from Employer Disclosure.
- **Flag association.** Governance holds exactly one `{ ndaSensitive: boolean }` per entry, keyed by the entry's id.
  - The save tier refuses (422) duplicate ids, a flag without an entry, and an entry without a flag.
  - `effectiveSensitivity` treats any governance it cannot match to the entries as sensitive (fail closed).
  - Deleting an entry removes its flag. Reordering never moves a flag to another entry.
- **Owner-only values** never reach any render model (Preview included), the export or the build output: the employer name of an Anonymized entry, the disclosure setting, the NDA flags and the entry ids. The model carries one resolved `employer` text: the name when Named, the descriptor when Anonymized.
- **Private-value evidence.** Representative sentinel values, not just key markers, are asserted absent from:
  - the builder output;
  - the raw export JSON;
  - the Profile and Project Preview responses;
  - the built site.

  The build scan's markers and the denylist dry run back these checks up.
- **D5, Anonymized-name Publish check (Owner-approved 2026-12-20).** The server's Publish tier refuses (422) a Profile in which any public value, in either Locale, contains an Anonymized entry's employer name.
  - **Public values.** Every public text field and every link URL of the whole Profile. In rich text, the plain text of a block is joined across formatting marks and nodes before matching (`Ac**me**` is caught). Link `href` values are checked on their own.
  - **Matching is deterministic and conservative:** NFKC normalization, case-insensitive substring, whitespace runs collapsed. There is no fuzzy matching, no alias detection and no new dependency.
  - **Errors** name only the offending field's path (for example `body.experience.2.summary.uk`) and a fixed message, "Contains an Anonymized employer name". They never carry the name, in the response, an issue, a log line or the CMS error summary. The CMS shows the error on that field and on the CMS side may name the entry by its role title.
  - Nothing is redacted or rewritten. Save keeps the content as entered.
- **NDA (AD-9).** Any flagged entry makes the Profile sensitive. Until 16.1, Profile Publish answers 409 `nda_publish_blocked` and changes nothing. The export fails closed on a sensitive or unreadable live Profile.
- **Tier-1 (AD-6).** Ukrainian is available only when every Tier-1 value that is present in English also has Ukrainian text. Otherwise the whole Profile is an English Fallback. That fallback never changes a Project's own Locale: a Project page in Ukrainian keeps its Ukrainian content, and only the Profile identity in the header and footer is in English (`lang="en"`). Zero entries, groups or Education entries are valid.
- **Unchanged behaviour.**
  - The seeded Profile stays valid and renders identically.
  - The public pages' markup is unchanged.
  - Project behaviour and every existing test are preserved.

**Never:**
- No public rendering of the new sections, no Profile page, readout, nav cells or Homepage change (13.2). No Unpublish, per-entry lifecycle or checklist (16.1). No DB migration. No 11.7 work.
- No new rich-text nodes, marks or editor features.
- No real Experience content: only synthetic values. On staging, synthetic entries are Saved and Discarded, never Published.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Anonymized Publish | `anonymized`, a descriptor, a sentinel employer name | Export and Preview show the descriptor; the sentinel name, disclosure, flags and ids are absent | — |
| Name in public text | Anonymized sentinel name inside a summary (also split across marks), a link URL or another entry's role title | — | Publish 422 naming only the field path; the name never appears in the response or logs; Save allowed |
| NDA flag | Any entry flagged | — | Publish 409 `nda_publish_blocked`; Working Copy kept |
| Flag mismatch | A flag without an entry, an entry without a flag, or duplicate ids | — | Save 422 |
| Delete and reorder | Remove entry 2, move entry 3 first | Each remaining flag stays with its id; the removed flag is gone | — |
| Corrupt live governance | Live governance flagged or unmatched (set by SQL) | — | Export fails closed; deploy-site fails before upload |
| Anonymized without descriptor | Saved Working Copy | — | Publish 422 on the descriptor (EN) |
| UK partial | One skill without Ukrainian text | `availableLocales ["en"]`; the Ukrainian Profile is an English Fallback; Ukrainian Project content unchanged | — |
| Old body | The seeded body (no new keys) | Valid; model with empty lists | — |
| Period | `end` before `start` | — | 422 on the period |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/profile.ts`
  - Add `primaryExpertise`, `experience[]`, `skills[]` and `education[]` to `profileBodySchema`.
  - Reuse `localized`, `trimmedText`, `richTextSchema`, and `projectPeriodSchema` with `projectPeriodIsOrdered`.
  - Governance becomes `{ experience?: Record<uuid, {ndaSensitive: boolean}> }` (strict). The save tier checks the id-to-flag bijection, the publish tier checks the leak and the Tier-1 rules, and `profileAvailableLocales` is extended (rich-text visibility through `richTextHasText`).
  - Export `PROFILE_OWNER_ONLY_KEYS`. `PROFILE_BODY_SCHEMA_VERSION` stays 1.
- `packages/contracts/src/profile-render-model.ts` -- per-Locale `primaryExpertise?`, `experience[{roleTitle, employer, period, summary: publishedRichText}]`, `skills[{name, skills[]}]`, `education[{institution, qualification, period?}]`, all strict. The fallback-equality check is extended. `project-render-model.ts`: `EXPORT_SCHEMA_VERSION = 3`.
- `apps/api/src/domain/nda.ts` -- the `"profile"` overload: `{}` with no entries, or exactly one `{ndaSensitive:false}` per entry, is not sensitive; anything else is sensitive. It now takes the body's entry ids. Its call sites: the `profile.ts` spec `sensitive` and the export fold `project-export.ts` (`liveProfile`).
- `apps/api/src/domain/profile-render-model.ts` -- build the new fields, apply the sort, resolve `employer`, widen `PATH_SEGMENTS` (no content values).
- `tooling/site-release/verify.mjs` `ownerOnlyMarkers()` -- add `PROFILE_OWNER_ONLY_KEYS` (`employerName`, `employerDisclosure`, `employerDescriptor`, `ndaSensitive`). The CI dry run sets `SITE_SCAN_DENYLIST` to the fixture's synthetic Anonymized source name.
- `packages/public-ui/src/site/compose.ts`, `apps/site/app/*` -- types only. Pages pass only the identity fields they render. `apps/site/fixtures/site-export.json` moves to v3 with synthetic Named and Anonymized entries, groups and Education.
- `apps/cms/lib/profile-form.ts` -- flat keys per entry id (`experience.<id>.roleTitle-en`) and an ordered id list per collection. The lossless payload rebuilds governance from the entries, so a deleted entry's flag goes with it. Issue paths map to entry fields.
- `apps/cms/components/profile-editor/` -- new `ExperienceFields.tsx`, `SkillsFields.tsx` and `EducationFields.tsx`, composed by `ProfileEditor.tsx`.
  - They reuse `LocalizedField` (widened with an explicit `rich` prop in place of `isRichTextField`, Project behaviour unchanged), `RichTextEditor`, `EditorField`, `MonthYearPicker`, `Checkbox`, the reorder menu pattern of `TechnologiesInput`, and `ErrorSummary`.
  - The Employer Disclosure radio group carries the UX draft consequence line. The 409 response uses the existing `nda_publish_blocked` message with the Profile noun.

## Tasks & Acceptance

**Execution:**
- [x] Create branch `story/13-3-profile-experience-skills`. Its first commit is the pending 13.1 closure (its plan and `docs/staging-checklist.md`) on its own -- closure convention
- [x] `packages/contracts/src/{profile,profile-render-model,project-render-model,index}.ts` (+ tests) -- tiers, bijection, period order, availability, export v3; D5 leak check: name split across marks and nodes, in a link `href`, in another entry and in UK; each issue carries only the path and the fixed message (asserted not to contain the name)
- [x] `apps/api/src/domain/{nda,profile-render-model,project-export}.ts`, `application/profile.ts` (+ unit tests) -- sensitivity, projection, sort; sentinel values absent from every model and issue
- [x] `tooling/site-release/verify.mjs` (+ test), the CI dry-run denylist -- a planted `"employerName":` or a sentinel name fails the scan
- [x] `packages/public-ui/src/site/compose.ts` (+ test), `apps/site` -- v3 fixture. The build test asserts that the fixture's new-section strings are absent from the output. A compose test covers a Profile fallback with a Ukrainian Project.
- [x] `apps/cms/lib/profile-form.ts`, `components/profile-editor/*`, `LocalizedField.tsx` (+ unit tests) -- the sections; ids and flags survive edit, reorder and delete
- [x] Integration tests (`profile.integration.test.ts`, `export.integration.test.ts`):
  - Anonymized Publish, after which the sentinel name and the entry ids are absent from the raw export, Profile Preview and Project Preview JSON;
  - the leak check answers 422 naming the field, and neither the problem body nor the captured API log contains the sentinel name;
  - NDA Publish answers 409 with nothing changed;
  - the export fails closed on flagged or unmatched live governance (injected by SQL);
  - the bijection answers 422;
  - the seed still exports.
- [x] `e2e/cms/profile.spec.ts`:
  - add, edit, reorder and remove entries, groups, skills and Education;
  - toggling disclosure makes the descriptor required;
  - a rich-text summary with a list and a link;
  - Save and reload round trip with flags on the right entries;
  - NDA Publish refusal and Discard;
  - a published UK-fallback Profile leaves a Ukrainian Project Preview in Ukrainian;
  - axe on the expanded editor.
- [x] Docs: `README.md` (export v3); AD-4 seed note and AD-9 (Profile flags) edited in place; a staging-checklist row "Profile Experience editing" (Save, Discard, 409; no Publish)

**Acceptance Criteria:**
- Given the deployed 13.3, when a visitor opens any public page, then the markup equals `main`'s, apart from scripts and hashed asset names.
- Given Experience, Skills and Education saved and then reordered, with an entry deleted, when the Owner reloads, then every value, its order and each flag are on the same entry as before.
- Given the main pipeline after merge, when the migrate, API deploy and `deploy-site` jobs run, then the run is green and the site serves export v3.

## Design Notes

- **Why governance carries the flags.** `ContentTypeSpec.sensitive` reads governance, and the builder never does. That keeps the flags out of every model, and the lifecycle core needs no change. The `sensitive(governance)` signature becomes `sensitive(governance, body)` for the Profile spec only.
- **Why the leak check is needed.** The scan can only find names it is told about, and an Anonymized name typed into free text (a summary, a link) would otherwise pass every schema. Refusing it at Publish stops it at the source, while the denylist scan stays as a backstop.
- **Rollout and version.** As in 13.1: the export moves from v2 to v3, and a Rebuild in the window before the API deploy fails safely at the schema check. The body change is additive, so v1 bodies stay valid. Availability is persisted per revision, and a revert fails closed (the strict old schema) while the served site is kept.

## Verification

**Commands:**
- The full CI-order gate from CLAUDE.md, with `TEST_DATABASE_ADMIN_URL` on the PostgreSQL 18 container -- expected: every step passes.

**Manual checks:**
- The built public pages are identical to `main`'s. Screenshots of the CMS Profile editor at 360 and 1280 px, with entries expanded.

## Implementation Notes

- The branch exists and its first commit is the 13.1 closure, c7f4d407e1077e9fae8b30e6f508a98300be06ad (`docs(bmad): close story 13.1`). Leave it alone; do not commit anything else.

Routine choices made during the build (no Owner decision needed):

- **Tiers.** The save tier makes every new field optional except an Experience entry's `id` (a lowercase UUID) and a group's `skills` list; it adds the id-to-flag bijection (`profileSaveSchema.superRefine`; flag issues are reported at `governance.experience.<id>`, duplicate ids at `body.experience.<n>.id`). The publish tier requires, per Experience entry, the English role title and summary, a period (ordered), an Employer Disclosure and the public employer (the name when Named, the English descriptor when Anonymized); per Skills group the English name and at least one skill, each with English text (an empty group would render a heading with nothing under it); per Education entry the English institution and qualification and, when given, an ordered period (D3). Period order is a publish-tier rule, as for Projects. Primary expertise stays optional (D2).
- **Tier-1 availability.** Tier-1 values: primary expertise, role title, summary, the descriptor of an Anonymized entry (a Named entry's descriptor is not public), group and skill names, institution, qualification. Ukrainian is available when the 13.1 identity is and every one of these that has English text has Ukrainian text.
- **D5.** Applied at the publish tier, so the render-model builder also refuses a live revision that would leak (export fail-closed). Matched: the name, title, primary expertise, introduction paragraphs, contacts, every Tier-1 value above, and a Named entry's employer name, in both Locales. Rich text is matched per text block (marks and nodes joined); link hrefs and the GitHub and LinkedIn URLs are matched as written and percent-decoded (`%20` reads as the space it encodes; one deterministic, conservative addition), the e-mail address as written. The CMS error summary names an entry by position alone when its title holds an Anonymized employer name. Issues carry the field path at field-and-Locale level and the fixed message only.
- **NDA.** `effectiveSensitivity(governance, "profile", body)`; the lifecycle spec's `sensitive(governance, body)` now receives the body (the Publish statement also reads the live revision's body); the Project spec ignores it. `{}` and `{ experience: {} }` without entries are both not sensitive.
- **Render model v2.** Per Locale: `primaryExpertise?`, `experience[{roleTitle, employer, period, summary}]`, `skills[{name, skills[]}]`, `education[{institution, qualification, period?}]`, all strict; the lists are always present (empty for the seeded body). The fallback-equality check covers the new keys. The builder sorts Experience (stable sort; ties keep the authored order).
- **Export v3 fixture.** `apps/site/fixtures/site-export.json` carries a synthetic Named and Anonymized entry, a group and an Education entry. The CI release dry runs (`ci.yml`, `browsers.yml`) set `SITE_SCAN_DENYLIST` to the synthetic Anonymized source name `Quillfeather Analytics`, which appears nowhere in the export. Integration tests compare the seed with the fixture's identity only (its sections emptied).
- **CMS form.** One flat record: identity keys as in 13.1 plus `primaryExpertise-en/uk`; `experience`, `skills`, `education` and `skills.<g>.skills` are ordered id lists; entry inputs are `experience.<uuid>.<unit>`, `skills.<g>.name-en`, `skills.<g>.skill.<s>-en`, `education.<e>.<unit>`. Skills groups, skills and Education entries get positional ids on load (`g0`, `s0`, `e0`) and `n<k>` when added; they are never sent, and forms compare those collections by content in order, so a saved reorder reloads as equal. Lossless: an Experience entry's unchanged units are sent as stored (matched by id); an unchanged Skills or Education list is sent as stored. Governance is rebuilt from the entries (`{}` without entries). Validation paths name entries by position (`experience.2.summary-uk`); grouping resolves them against the current form, and a position the form no longer has becomes a form-level message. After a Save a collection is taken whole: the stored one when it did not change in flight, else the current one.
- **CMS UI.** `ExperienceFields`, `SkillsFields`, `EducationFields`, plus two small helpers: `EntryActions` (the Technologies chips' Move to start / earlier / later / to end menu and [Remove]; focus stays on the moved entry, goes to the next entry or [Add] after a remove, and to the new entry's first input after an add) and `PeriodInputs` (the Project period's inputs under an entry prefix). `LocalizedField` takes `rich` explicitly; `ProjectEditor` passes `isRichTextField(field)`. A skill is one row (English and Ukrainian inputs, then its actions; side by side once the list is 560 px wide, a container query). The descriptor is shown only while Anonymized (its value is kept in the form). The Employer Disclosure radios are drawn with the Checkbox tokens (square, nothing round). The 409 reads "Not published. A profile with NDA-sensitive Experience cannot be published in this version of the CMS." (`FormKind.ndaBlockedMessage`, Project wording unchanged). Error summary names are computed per entry ("Experience 2 (Lead Engineer): Summary, Ukrainian").
- **e2e helper.** `chooseMonth` and `datePicker` take an optional scope (one entry), default unchanged.

- **Named entry's descriptor (Owner, 2026-12-20).** The Owner approved the four implementer choices (percent-decoded URL matching in D5, a Skills group needs one skill to publish, the descriptor shown only while Anonymized, plain substring matching) and corrected review finding 3: the inactive descriptor of a Named entry is kept in the form for the session but omitted from the Save payload (`profile-form.ts`, `experienceEntryOf`, `collectionContent`, `mergeProfileAfterSave`). A stored Named entry's descriptor is dropped on its next Save. Schema, D5 check, availability and the builder are unchanged: they already ignore a Named entry's descriptor.

## Field Classification (CLAUDE.md "Content completeness")

- **Public-facing (rendering belongs to 13.2):** primary expertise, Experience role title, period, summary and the resolved employer (Named: the employer name; Anonymized: the neutral descriptor), Skills group and skill names, Education institution, qualification and period. This story covers CMS editing and validation, contracts and persistence, export and render-model mapping (Preview builds the same model), and localization with its empty state (English Fallback, empty lists). Public rendering, Preview parity of the rendered sections and the Launch readiness rule for primary expertise (R71) are 13.2 and the launch gate; the export already carries the fields.
- **Owner-only:** an Experience entry's id, its Employer Disclosure, an Anonymized entry's employer name, a Named entry's descriptor and the NDA flags (governance). None reaches a render model, Preview, the export or the build output (tested with sentinels and the build scan's markers).

## Plan Change Log

## Review Triage Log

Review `quick`, iteration 0, on the diff since the baseline.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | `profileFieldOrder` lists an Experience or Education entry's keys in the form object's insertion order, not the editor's | low | patch | `entryKeys` filters `Object.keys(form)`, which follows `experienceValues`/`educationValues` (disclosure, name, NDA and period before the role title). `groupIssuesIn` uses that order, so the summary lists one entry's issues out of visual order whenever an entry has several. |
| 2 | The error summary names an entry by its English title, so a D5 refusal on a title holding an Anonymized name shows that name in the CMS error summary | medium | patch | `profileFieldName` → `profileEntryName` appends the `roleTitle-en`/`name-en`/`institution-en` value. The frozen intent forbids the name in the CMS error summary and allows the title otherwise; the only reading that satisfies both is to drop a title that contains the name. |
| 3 | A descriptor hidden after switching to Named can block Save on an input that is not rendered | low | reject | Real only for an invalid descriptor (over 160 characters or unsafe text) typed while Anonymized and then switched to Named before Save; while Anonymized the same Save error shows on the visible field. Unlikely in use, and the fix adds rendering or payload branches. **Owner override (2026-12-20): fixed.** A Named entry's payload omits `employerDescriptor`, so the inactive descriptor never blocks Save; the form keeps the typed value for the session (also through a Save), so switching back to Anonymized restores it; form comparison ignores it while Named. Regression: unit test "never sends or validates a Named entry's inactive descriptor, and keeps it for the session" and the extended e2e test "Employer Disclosure: … never sends the hidden descriptor". |
| 4 | Contact URLs are not percent-decoded in the D5 check, unlike rich-text link hrefs | low | patch | `anonymizedNameIssues` runs `leaks([value])` on `githubUrl`/`linkedinUrl` but `hrefForms` on rich-text hrefs, so the same encoded name is refused in a summary link and accepted in a contact URL. The fix is one call. |
| 5 | "Ukrainian missing" shows on empty optional fields in `LocalizedField` but only when English is present in `SkillsFields` | low | patch | The claim against `LocalizedField` is false: DESIGN.md `field-pair` says "an empty Tier-1 Ukrainian field shows 'Ukrainian missing'", which `LocalizedField` does. The divergence is real in `SkillsFields` (`missing` requires English text), so the Skills rows are aligned to DESIGN.md. |
| 6 | The limit note of a full [Add Education entry], [Add Skills group] or [Add skill] is not announced | low | patch | Those buttons get `aria-disabled` with no `aria-describedby`, and the limit `<p>` has no id; `ExperienceFields` wires both. The fix is a direct correction. |
| 7 | The e2e round trip does not prove that ids survive a reorder and remove, nor that a removed flagged entry's flag is gone | low | patch | `e2e/cms/profile.spec.ts` reads the ids only after the second Save and compares the reload with that snapshot; the removed entry (One) is never flagged. A rekeyed flag would pass. The unit test covers the logic; the browser proof of the acceptance criterion needs the first-Save ids. |

## Verification Results

Final tree, after the review patches, `TEST_DATABASE_ADMIN_URL` on the PostgreSQL 18 container (`portfolio-pg18`): the full CI-order gate passed in one run: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,668), `test:integration` (640), `test:build` (10), `build`, `tokens:check`, `check:workflows`, `audit:deps` (dev-only advisories reported as warnings, as before), `check:bundle`, `test:e2e` (293, Chromium). The CI release dry run on the v3 fixture with `SITE_SCAN_DENYLIST="Quillfeather Analytics"` passed (links, scan with 20 markers and the denylist entry, axe, status and CSP on 12 pages). Manual: every built public page (12 HTML files) equals `main`'s (c7f4d40) apart from scripts and hashed asset names; CMS Profile editor screenshots at 360 and 1280 px with entries expanded checked (the skill rows were stacked below 560 px after the first look). Not run: the Firefox/WebKit `@cross-engine` run (no engine-sensitive public change); staging (checklist row "Profile Experience editing").

## Owner Learning Summary

- Keeping the NDA flags in governance, keyed by an id the entry carries, means the builder that makes public output never sees them; the price is a rule the database cannot express (one flag per entry), so the save tier and the NDA function both check it, and the NDA function fails closed when it does not hold.
- An allowlist keeps an Anonymized name out of keys, but not out of free text the Owner types. The Publish check (D5) catches it at the source, and the build scan stays as a second net that only knows the names it is given.
- Ids that exist only in the form (Skills, Education) must never decide whether two forms are equal, or a reload after a reorder would look like unsaved work; comparing those lists by content in order avoids it.

## Closure (2026-12-20)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green and the Owner's merge approval. Merged as **bb2bd21** (PR #61, pinned to head fe1f2f4). The PR checks passed (run 50569029329). The `main` run 50569587398 failed on attempt 1 at Deploy site / Deploy, step "Read the new deployment": right after a successful upload, the Pages project's canonical deployment did not yet carry the release commit (a single read, no retry). With the Owner's approval only the failed jobs were re-run, without rebuilding the artifact or changing the workflow. Attempt 2 passed every job: `deploy-site` deployed content version 8 at bb2bd21 over the same version and commit (attempt 1's upload had gone live), served it on the first poll, with the site root public and noindex, deleted 2 superseded deployments, and smoke passed. Anonymous checks found the public pages unchanged, with no Owner-only or new-section key. The Owner's staging pass on the real origin with synthetic entries (Save, reload, reorder and remove, Preview, the NDA 409, Discard; nothing Published) passed. Recorded in `docs/staging-checklist.md`, row "Profile Experience editing". If the deployment-discovery race recurs, a bounded retry for that read is a separate infrastructure refinement. The UI improvements the Owner noted during the pass are a separate CMS UX refinement, not part of this story. Cross-engine was not requested (no engine-sensitive change).
