---
title: 'Story 14.3: Owner-selected featured Projects on the Homepage'
type: 'feature'
ticket: '3'
created: '2026-12-22'
status: 'done'
baseline_revision: '2e035395387a2d00b974402fdf3a228065a37480'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Homepage shows who the Owner is but none of their work; a visitor has to open the Work index to see a Project. The Owner cannot choose which Projects to put forward (FR-24).

**Approach:** Add an ordered list of references to Projects to the Profile. The Owner edits it in the Profile editor, and it follows the Profile's Save, Preview, Publish and Discard. The export resolves the references, and the Homepage shows each Project on the V2 featured platform.

## Boundaries & Constraints

**Owner decisions (2026-12-22):**
- **D1** Zero to three featured Projects, in the Owner's order.
- **D2** Equal V2 platforms, one under another, after the introduction and Contact. Only the first platform's CTA is a signal plate; the others are secondary buttons. "View work" follows the platforms as a secondary action, and stays the primary one when nothing is featured.
- **D3** A Project qualifies when it is published in the CMS (it has a live revision). Content validation never reads deployment status.
- **D4** A platform shows the full Project summary and ports for the first three ADRs by number; the meta line gives the total ("Case study · 5 ADRs").
- **D5** A "Featured projects" section in the Profile editor, after Contact, with accessible selection, removal and reordering.
- One story and one PR.

**Always:**
- **References by id (AD-7).** The Profile body stores Project item ids in the Owner's order (`featuredProjects`, optional, unique, body `schema_version` stays 1). It stores no title, slug or copy of a Project, so the Homepage always shows each Project's current published version. "None" is an absent key; an empty list is refused.
- **`content_reference` matches the body (RI-1)**, as in "Reference lifecycle" below.
- **Validation tiers.** Save refuses (422) a malformed, duplicate, excess or non-Project id. Publish also refuses (422, on that entry) a Project that is not live, checked under a `FOR SHARE` lock on the Project rows.
- **Export fails closed.** Ids resolve against the live set of the same snapshot. A dangling reference fails the whole export, and the old site keeps serving.
- **Published content only.** Preview and the export read a featured Project through its live pointer and never select its Working Copy columns. A Project with Pending Changes shows its published revision.
- **One composition.** The site and Profile Preview build the platforms with the same function from the same Project render models.
- **Preview shows what Publish would produce.** If any saved reference is not published, the whole Profile Preview is unavailable, with its own reason. It never leaves that Project out silently.
- **Empty and partial states (LR-3).** With no selection the Homepage is exactly today's, "View work" as its primary action. With one or two, only those show. No heading without content and no placeholder.
- **Localization (AD-6).** Each platform follows its own Project's Locale: an English-only Project on `/uk/` has `lang="en"` and the "англійською" tag. The selection never changes the Profile's available Locales.
- **NDA-safe.** Only fields of the public Project render model are shown. The Publish block and the export check for sensitive content do not change. Ids never reach a render model, the export or the built site.
- **CTA:** "Read case study" only when the Project has a case study, otherwise "View project". Signal plates on the Homepage stay at three: the monogram, the bay tab and one primary action.

**Reference lifecycle.** An item has two independent slots. `working` holds what the draft refers to; `live` holds what the published revision refers to. Example: the Profile is published with Projects A and B, and the draft changes the selection to B and C.

| Operation (one transaction) | Body | `working` rows | `live` rows |
|---|---|---|---|
| Save | Working Copy replaced | Deleted and rebuilt from the saved body: B, C | Not touched: A, B |
| Discard | Working Copy cleared | Deleted | Not touched: A, B |
| Publish | New revision copied from the Working Copy, which is cleared | Deleted | Deleted and rebuilt from that revision: B, C |
| Any refusal, error or lock timeout | Rolled back | Rolled back | Rolled back |

So removing A from a draft keeps A's published dependency until the Profile is published without it. The same operations keep both slots empty for a Profile that never featured anything.

**Never:**
- Unpublish, Delete or their 409 for a featured Project (12.1 comes second and adds it, FR-31).
- Automatic, chronological or scheduled selection, per-Project teaser copy, images (15.1), or slab, glow and motion effects (17.2).
- A separate Homepage editor or content type, a new API route, a new dependency or token, or a change to the Work order.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Nothing selected | Key absent | Homepage unchanged | — |
| Last Project removed | One was stored | The key is left out of the Save, not sent as `[]` | 422 for `[]` |
| Reordered | Same ids, new order | Platforms in the new order after Publish | — |
| Project not published | The draft refers to a Draft or Unpublished Project (the CMS offers only published ones, so this needs a crafted Save or, later, 12.1) | Save succeeds. The row shows the Project's state and "Publish this project or remove it". Preview: "a featured project is not published" | 422 at Publish, on that row; nothing changes |
| Unknown, duplicate, fourth or Profile id | Crafted Save | Nothing written | 422 |
| Project has Pending Changes | Selected | Homepage and Preview show its live version | — |
| Project unpublished during Profile Publish | Concurrent transaction | Publish waits for it, then refuses | 422; 503 on lock timeout |
| Dangling live reference | Out-of-band data | No export | Export 500, logs ids only |
| Removed in a draft | A is live, the saved draft leaves it out | A stays on the Homepage and keeps its `live` row until Publish | — |
| Discard | Working selection differs from live | The live selection is back; no working rows remain | — |
| Profile in English only, Project bilingual | `/uk/` | Identity in English under its notice, platform in Ukrainian | — |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/profile.ts`: `PROFILE_LIMITS`, `profileBodySchema`, `PROFILE_OWNER_ONLY_KEYS` (add the key as a scan marker). Reuse `contentItemIdSchema` (`content-item.ts` imports `profile.ts`, so move it to its own module to avoid a cycle).
- `packages/contracts/src/project-render-model.ts`: `exportSchema` gains `featured`, the ordered slugs, each unique and in `projects`; `EXPORT_SCHEMA_VERSION` 4 → 5. The Profile render model does not change. `preview.ts`: Profile Preview's `ready` gains `featured`, an array of Project render models, and its reasons (only the Profile's) gain `featured_not_published`.
- `apps/api/migrations/0012_*.sql`: `portfolio_api` gets `INSERT` (three columns) and `DELETE` on `content_reference` (table from `0004`, `SELECT` only today). Tests that pin the grants: `content-schema`, `publish-schema` and `lifecycle-schema` integration tests.
- `apps/api/src/application/content-lifecycle.ts`: `ContentTypeSpec` gains `references` (Project: `null`). `refuseWorkingReferences` stays for a type without references. `SaveOutcome` gains `invalid`, which `adapters/http/profile.ts` answers with 422.
- `apps/api/src/application/export.ts`, `profile.ts`, `domain/project-export.ts`, `profile-render-model.ts` (`PATH_SEGMENTS`; return the ids beside the model), `profile-preview.ts`: share the live-Project select between the export and Preview, each in one snapshot.
- `packages/public-ui/src/`: new `components/featured-work/`; `home-page/`; `site/compose.ts` (`homePageProps`; reuse `adrLink`, `availability`, `englishTag`); `site/dictionaries.ts`. Reuse `EvidenceLabel`, `AdrPort`, `RichText`, `LanguageTag`, `ActionArrow` and `DecisionList`'s numeral. V2: `mockups/engineered-megastructure-v2.html` lines 270–290 and 639–652 (desktop only; the phone layout is new).
- `apps/site/app/[locale]/page.tsx`, `(locale-less)/page.tsx`, `fixtures/site-export.json`.
- `apps/cms/`: new `components/profile-editor/FeaturedFields.tsx` in an `EditorSection` (section navigation picks it up); `lib/profile-form.ts` (an id list under its own key, not a `Collection`; reuse `idsOf` and `moveEntry`; not `listValue`, which sends `[]` once a list was stored); `lib/projects.ts` (`fetchList`, `rowTitle`; no new route); `lib/profile.ts` (Preview reason); `ProfilePreview.tsx`. Row pattern: `SkillsFields.tsx`'s skill rows, with `ReorderList` and `EntryActions` as they are. `e2e/cms/section-nav.spec.ts` names the Profile's sections and gains this one.

## Tasks & Acceptance

**Execution:**
- [x] Contracts: field, limit, export v5, Preview shape; unit tests for each rule.
- [x] Migration `0012`, then the lifecycle hook for Save, Publish and Discard; integration tests for grants, both slots after each operation in "Reference lifecycle" (a refused Publish included), 422 on a non-live Project, and one lock race.
- [x] Export and Preview resolution; unit tests for order and the dangling reference, one integration test for each path. Both use marker text in a Draft and in a Working Copy with Pending Changes and assert that it is in neither response.
- [x] `featured-work`, `HomePage`, compose, dictionaries, both Homepage routes and the fixture (three featured Projects, one with a case study and ADRs and one English-only); unit tests for zero to three Projects and for six ADRs.
- [x] CMS section, form model, messages and Preview. Rows: drag handle, title, state, Reorder menu, Remove. [Add project] is a menu of published Projects not yet chosen; at three it is visibly unavailable, with the reason beside it; unit tests for the form (unchanged value sent as loaded, changed-fields text, error mapping).
- [x] Playwright: add, reorder by keyboard and by drag, remove, save, preview and publish; Preview refused for an unpublished Project; the section navigation with the new section; the Homepage (three Projects) in both Locales at 320 and 1280; Preview parity; axe once per new state.
- [x] Visual verification of every state, as in "Verification".
- [x] Documents: AD-5 (lock order), AD-7 (item references exist again), AD-24 (export v5), DESIGN.md and EXPERIENCE.md rows for the Homepage, Featured platform, Signal plate and Profile editor, README (with the recovery procedure), and the staging row.

**Acceptance Criteria:**
- Given a published selection, when either Homepage opens, then the platforms appear in the Owner's order and every link opens a page of the same deployment.
- Given a featured Project, when a new version of it is published, then the Homepage shows that version without a Profile Publish.
- Given a published Profile featuring A, when a draft without A is saved, then A keeps its `live` row; when that draft is discarded, A is still featured; when it is published, the row is gone.
- Given only a keyboard, when the Owner adds a Project, uses Move to start, earlier, later or to end, and removes one, then every step works. Focus stays on the moved row's Reorder button, whose name gives its position ("‹title›, 2 of 3. Reorder"), and goes to a neighbour, or to [Add project], after a removal.
- Given the Profile editor, when it opens at any width, then "Featured projects" is in the section navigation between Contact and Experience, and jumping to it moves focus there.
- Given the Project list fails to load, when the Owner edits other Profile fields, then Save still works and the stored selection is kept.
- Given 320 px or 200% text in either theme, when the Homepage opens, then nothing is clipped or scrolls sideways.

## Implementation Notes

- **CTA under the ports in Ukrainian.** From 1280px a platform is V2's one row. Where ports carry the "англійською" tag they are a third wider, which left the text about 300px, so there the CTA sits under the ports for every platform of the page.
- **The title and the CTA both lead to the Project** (V2; Owner refinement 2026-12-22). The CTA's accessible name adds the title ("Read case study — ‹title›"), so the two links tell themselves apart.
- **New `action-link` component**, shared by "View work" and the platforms' CTAs. `AdrPort` and `EvidenceLabel` take the tone of a raised host from a custom property.
- **"Publish this project or remove it."** is a warning (`signal-text`) until a Publish is refused, then the row's error: the CMS standard flags nothing as an error before an attempt.
- **The Project list** is read again, quietly, after a refused Publish and after another version is loaded, so the rows' states are current.
- **Grants.** `portfolio_api` can write either slot; that only Publish writes `live` is an application rule (deferred-work.md, Story 5.5).
- **Tests changed because the page changed:** the "short page" check uses the not-found page (the Homepage is no longer short), and the CMS nav column's position at the very end of the page allows a fraction of a pixel, as `section-nav.spec.ts` does.

## Plan Change Log

- **2026-12-22, Owner visual review.** The visual result and the wording are accepted, with two public-site refinements in this story:
  - *Breadcrumb (`level-nav`, every page that has one).* The current cell was always the one that gave way, so beside a long Project title an ADR id broke letter by letter (a 25px cell, a 146px bar at every width from 720px), and every other cell reserved a fifth of the strip. Now the kind of label decides: site labels and ADR ids keep their own width on one line, and a Project title takes the rest and wraps between words.
  - *Featured titles* are links again, as in V2, with the Work index title's cue. At rest the Homepage is unchanged: 18 screenshots are byte-identical to the reviewed ones.
  - The 200% text limitation, older than this story, is recorded in Story 17.2's ticket notes.

## Review Triage Log

Quick review, 2026-12-22, one reviewer. Five findings: four patched, one rejected as a plan edit.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | [Try again] in "Featured projects" loses keyboard focus (`FeaturedFields.tsx`, `ProfileEditor.tsx`) | medium | patch | `readProjects(false)` sets `loading`, which unmounts the focused button; only the expired-session branch requests focus, so it falls to `<body>` in a long form. |
| 2 | No axe check for the warning and error row or the failed list (`e2e/cms/profile.spec.ts`) | medium | patch | Of the three new tests only the first calls `expectNoBlockingViolations`; the plan asks for axe once per new state, and these states have their own markup and colours. |
| 3 | [Copy my changes] does not identify a featured Project whose title is not loaded (`ProfileEditor.tsx`) | medium | patch | `featuredName` falls back to the row's position, so the copied line reads "1. Featured project 1" and cannot restore the selection after a conflict. |
| 4 | The plan has no Owner Learning Summary | low | reject (plan edit) | True. It is written when the story is presented, not a change to the code. |
| 5 | The new staging row's result cell is blank (`docs/staging-checklist.md`) | low | patch | The other pending rows hold "—". |

## Design Notes

- **Lock order.** AD-5 asks for ascending item ids. Publish instead locks the Profile first, then its Projects in ascending order, then `site_state`. That is safe while no transaction locks a Project and then the Profile, so 12.1 must lock only the Project and read `content_reference` without locking its sources.
- **Publish, step by step.** After the Profile's lock, ETag, publish-tier and NDA checks: lock the referenced Projects and check they are live; replace the reference rows; insert the revision; raise `content_version`; update the item. Body and rows come from the same locked Working Copy.
- **What 12.1 gets.** Unpublish checks `live` rows that target the Project, Delete checks rows in either slot, and both can name the Profile. The foreign key already refuses a Delete. This story adds no enforcement.
- **Copy (draft, Owner approval at the visual review):** "Featured work" / "Обрані проєкти" (the Ukrainian heading is the Owner's choice, 2026-12-22); "Read case study" / "Читати кейс"; "View project" / "Переглянути проєкт".
- **Field classification.** `featuredProjects` ids are Owner-only; the choice and order they express are public.

**Risks:**
- *Shared write path (medium).* Project Save, Publish and Discard run through the code this story changes. Their existing integration tests must pass unchanged.
- *Release order (low).* As with v2 to v4, the API deploys before the site, and a version mismatch leaves the old site serving.
- *Rollback (low).* See "Rollback" below.
- *Title in the CMS (low).* The Project list returns the latest saved title, so a row can differ from the public title while that Project has Pending Changes.

## Rollback

**The limitation.** Older code refuses a Profile body with an unknown key: the export fails (the public site keeps serving, but nothing new deploys), and the older CMS cannot open the Profile editor, so the selection cannot be cleared there. It exists only while a selection is stored: an absent key is the old format.

**Kept simple.** Because "none" is an absent key, clearing the selection and publishing restores a body the older code accepts, and empties both slots. Not chosen, as disproportionate: a separate earlier release that only accepts the field; and storing the order in `content_reference` alone, which breaks AD-7 and leaves the selection out of the published revision.

**Procedure (README):**
1. Prefer a fix, or a revert of the Homepage or CMS part only. Contracts, API and migration are their own commit, so they can stay.
2. For a full revert: remove every featured Project, publish the Profile, wait for Live, then revert. Keep `0012`: the migrator refuses a database whose applied migration file is missing.
3. If the full revert is already out: redeploy the 14.3 API image (it serves the CMS too) by its digest, remove every featured Project and publish the Profile, then deploy the revert again. The site follows only after that, because the reverted site refuses export v5.

## Verification

**Commands:**
- The full gate in CLAUDE.md "Local verification", with `TEST_DATABASE_ADMIN_URL` set -- every step passes.
- The `cross-engine` PR label -- Firefox and WebKit pass (new layout).

**Manual checks:**
- **Homepage in a real browser**, from real site builds: one export per state, derived from the fixture with placeholder content, all screenshots in one Chromium launch.

  | Export | Locale | Themes | Widths |
  |---|---|---|---|
  | 0, 1, 2 and 3 Projects | EN | Dark, Light | 360, 1280 |
  | 3 Projects, one English-only | UK | Dark, Light | 360, 1280 |
  | 3 Projects | EN | Dark | 768 |
  | Long summary (paragraphs, list, subheading), long title, 6 ADRs | EN, UK | Dark, Light | 360, 1280 |
  | The same, 200% text | UK | Dark | 320 |

  Check in each:
  - *Rhythm:* equal gaps between platforms, and the page's section spacing before the heading and after "View work".
  - *CTA hierarchy:* exactly one signal-plate CTA, on the first platform; with zero Projects it is "View work", and the page matches the build of `2e03539`.
  - *Long summaries:* the CTA and ports stay aligned to the platform, with nothing cut or overlapping.
  - *Phone:* reading order meta, title, summary, ports, CTA; targets of at least 44 px; no sideways scroll.
- Afterwards delete `apps/site/.next` and rebuild the fixture site: a build from another export breaks `check:bundle`.
- **CMS section** in both themes at 360 and 1280: empty, one, three (full), an unpublished Project, a failed list.
- Owner visual review of these screenshots and the running build, including the phone layout, which V2 does not show.
- Staging: feature two Projects, publish, check both Homepages, then record the row.

**Results on the final tree (2026-12-22, after the Owner's refinements):**

| Check | Result |
|---|---|
| Full gate, every step | passed: 2951 unit, 661 integration (PostgreSQL 18), 11 build and 505 Chromium tests |
| `pnpm test:e2e:cross-engine`, local | passed: Firefox 112, WebKit 112. The CI run of the `cross-engine` label is no longer needed: browser tests left CI (Owner Decision 2026-12-22, AD-20) |
| Homepage and CMS screenshots | every state of the tables above; with nothing featured, identical to the build of `2e03539` |
| Breadcrumb: short and long titles on Project and ADR pages, 320 to 1440, both locales and themes | no split word or sideways scroll; one line 34px, a two-line title 46px (was 146px on ADR pages) |
| Owner review | final approval of the implementation, the wording and both refinements, 2026-12-22; the merge was approved separately |
| Staging | passed 2026-12-22, see "Closure" |

An earlier gate run stopped in `migrator.integration.test.ts`, in a file this story does not change: a 60 s test timed out after 284 s, while the machine's power log shows a wake from idle sleep at that moment. It has passed in every run since, with sleep prevented.

## Owner Learning Summary

(AI-generated.) A list of references is stored twice on purpose: the ids in the document keep the Owner's order and travel with each version, and the rows in `content_reference` let the database answer "who depends on this Project?". They stay true only because every operation writes both in one transaction. Draft and published dependencies need separate slots, or removing a Project from a draft would drop the protection the published page still needs.

## Closure (2026-12-22)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's merge approval and the Owner's staging approval (2026-12-22). Merged as **7dfd43b** (PR #67, merge commit pinned to head fbdb078; the branch also carried the closure of 14.2, the CMS section navigation and the CI simplification).

- **PR checks:** CI run 51140124149 passed on the final head, attempt 1. The two cross-engine runs before the CI simplification each failed on WebKit in a timing-sensitive test, fixed in 98af164 and afdf64a (tests only); the third was cancelled while the runner installed WebKit. Firefox and WebKit passed locally on afdf64a's code (112 each), and browser tests then left CI (AD-20, Decision 2026-12-22).
- **`main` run 51140962955:** every job passed on attempt 1: Staging migrate applied `0012_content_reference_writes.sql`, Staging deploy (API revision `portfolio-api-staging-00022-rft`), `deploy-site` (export schema version 5, content version 10 at 7dfd43b) and Staging smoke (7 of 7).
- **Existing content:** the 11 public staging pages answered 200 in Chromium with no page or CSP error, sideways scroll or item id.
- **Staging:** the Owner's manual check passed in every acceptance scenario. Recorded in `docs/staging-checklist.md`, row "Featured Projects on the Homepage". A Cloudflare Pages internal error appeared once during it and was gone after a refresh; it did not recur and blocks nothing.
- **Open for later stories:** 12.1 adds the refusal to Unpublish or Delete a featured Project and must never lock a Project and then the Profile (AD-5); the 200% text limitation is in Story 17.2's notes.
