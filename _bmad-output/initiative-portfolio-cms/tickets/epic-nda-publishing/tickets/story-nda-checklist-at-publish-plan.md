---
title: 'Story 16.1: NDA checklist at Publish'
type: 'feature'
ticket: '1'
created: '2026-12-23'
status: 'done'
baseline_revision: '9cdf67e090ef8b1114838a46cb657e97b1aa525b'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Publish, the export and the build's image route refuse all Commercial and NDA-sensitive content, so the Owner cannot publish even a carefully anonymized Commercial Project.

**Approach:** Publish Review shows the eight FR-36 items when they are needed. The confirmation travels inside the one Publish request and is stored, in the same transaction, as the approval of the revision it creates. The three refusals stay in place and gain one exception each: a valid approval of exactly that revision.

## Boundaries & Constraints

**Owner decisions (2026-12-23):**
- **D1** FR-35 as in "Approved PRD wording" below; it closes PRD-H7.
- **D2** One NDA mark per Project. No marks on Case Study or ADR sections.
- **D3** Real Commercial content must not be published before 19.3's removal drill passes, and Commercial content on staging is invented only. This is an Owner operational rule, not an enforced technical restriction: no code checks it and there is no environment switch. AD-11 and `docs/operations.md` say so in these words.
- **D4** Ticks survive a temporary Publish failure while the same review stays open for the exact same saved revision. They reset when the revision changes, the dialog closes or Publish succeeds. The handling of an unknown outcome stays as it is. No automatic Publish retry.
- **D5** One story, one PR; the plan's length is accepted.

**Three things that must not be confused:**

| Term | What it is | May it become public? |
|---|---|---|
| Confidential source material | What the NDA protects: code, internal documents, restricted screenshots, names or metrics without permission | Never. No mark or checklist makes it publishable |
| NDA-Sensitive Content | A classification: content about such work. It says "review needed", not "secret" | Not by itself |
| Approved revision | One immutable Published Revision with all eight items confirmed for it | Yes, that revision only |

**Two lifecycles, kept apart:**

| | Pending review confirmation | Persisted approval |
|---|---|---|
| Where | Ticks in the open dialog, then the body of one Publish request | One row in `nda_confirmation`, written with its revision |
| Bound to | The saved version in `If-Match` and the current checklist version | The revision's id, and the checklist version it confirmed |
| Ends when | A Save, Discard or Publish of this item, a database restore (each a new ETag, 412), a new checklist version (409), the dialog closing, or Publish succeeding | Never, while the revision exists. A newer revision needs its own |
| Not affected by | A temporary failure (D4) | A Save or Discard of a draft, a Publish of another item, Rebuild site, a failed deployment, a new checklist version, a restore that contains both |

The approval of an unchanged live revision therefore keeps it eligible for the export, the image download and every rebuild. It is never tied to `edit_version`, `db_epoch` or `content_version`.

**Always:**
- **When a review is needed:** the version being published is sensitive, or the item's last published revision was, live or not. The API decides; the CMS shows its answer and never computes it.
- **Sensitive is not the same as unverifiable.** *Unverifiable* means: stored governance that does not have the exact expected shape (for a Project also a missing or unknown label, or Commercial without the mark); an unknown schema version; a stored sensitivity snapshot that disagrees with the governance; or a sensitive published revision whose approval is missing or names an unknown checklist version. A review cannot settle any of these.
- **No bypass:** if the version being published, the last published revision or the live revision is unverifiable, Publish answers 409 `nda_publish_blocked` with or without the eight items. The export fails and the image route answers 404, also when an approval row exists. The way out is a repair or a restore, never the checklist.
- **Otherwise fail closed:** a needed review without all eight items of the current checklist version answers the same 409 and changes nothing.
- The export and the image route check the approval themselves, so a fault in Publish alone cannot make content public.
- **Images** belong to the item's review (item 3). An image has no mark of its own; the same image in another item is judged by that item.
- The mark, the approval and its time stay Owner-only: never in a render model, the export, public files or logs.
- The checklist states that it does not replace the PM's or employer's approval or any legal obligation.

**After a database restore:**
- A dump is one consistent snapshot loaded in one transaction, so a revision and its approval return together or not at all. A valid approval stays valid, and Rebuild site works after the Owner's review: AD-21's procedure gets no extra step and no new review.
- The new `db_epoch` ends every pending confirmation (412 `restored`).
- A dump from before migration `0015` gets an empty table from the usual schema update. That is safe: the old block let no sensitive revision exist.
- If an approval is missing after all, the export refuses, nothing deploys and the old site keeps serving. Nothing creates or backfills an approval: not `post-restore`, not a migration.
- A restore can bring back an approved revision the Owner has since withdrawn. Its approval is formally valid, so the runbook tells the Owner to check NDA-sensitive items first, before Rebuild site.

**Never:** automatic content analysis, a stored draft of a confirmation, "check all", section or image marks, an approval workflow, automatic Publish retries, an environment switch, a new CI job, service or secret, Unpublish (12.1), the removal drill (19.3).

## I/O & Edge-Case Matrix

| # | Scenario | Input / State | Expected Output / Behavior |
|---|---|---|---|
| 1 | Personal, unmarked, never sensitive | No confirmation | Published as today; no checklist, no row |
| 2 | Commercial or marked item | All 8, current version | Published; revision and approval in one transaction |
| 3 | Same | None, 7 of 8, an unknown or repeated item, or an old version | 409; nothing changes |
| 4 | Malformed confirmation | Wrong shape | 422 before any connection |
| 5 | Item saved in another tab after the review opened | Old ETag, all 8 | 412, the usual conflict; the next review starts empty |
| 6 | Approved live version, draft now Personal and unmarked | — | Review needed once more; the Publish after it needs none |
| 7 | Same after an Unpublish | No live version | Review needed: the last published revision counts |
| 8 | Last published revision unverifiable | All 8 | 409; nothing changes |
| 9 | Live sensitive revision without an approval, or with an unknown checklist version | — | Export 500, image 404, Publish 409 even with all 8 |
| 10 | Snapshot and governance disagree, approval row present | — | Export 500, image 404 |
| 11 | Approved live revision; then a Save, a Discard, or a Publish of another item | — | Export contains it unchanged, its image downloads, Rebuild site works |
| 12 | Not ready and sensitive | Missing English field | 422 first; the review does not open |
| 13 | Temporary failure (503 lock timeout, 429) | Dialog open, same version | Refusal shown, ticks kept, nothing sent again by itself |
| 14 | Answer lost | Unknown outcome | The item is read again, as today; the dialog closes, ticks are gone |
| 15 | Restored database | Tab from before the restore | 412 `restored`; a restored approved revision exports without a new review |

## Approved PRD wording

> **FR-35: Mark NDA-Sensitive Content**
> The Owner can mark Projects and Experience Entries as NDA-Sensitive Content. A Commercial Project is always NDA-Sensitive. The mark means that the content needs a review before each Publish. It is not a permission to publish. *Launch · Must.* Realizes UJ-5. *[Amended, Owner-approved 2026-12-23, PRD-H7.]*
>
> **Consequences (testable):**
> - A Project whose Evidence Label is *Commercial* is NDA-Sensitive, and the Owner cannot change that independently.
> - The mark covers the whole item. For a Project this includes its Case Study, its Public ADRs and its images. One marked Experience Entry makes the whole Profile NDA-Sensitive.
> - A Publish requires the checklist (FR-36) if the version being published is NDA-Sensitive, or if the item's last published version was. Changing the label to *Personal* or clearing the mark therefore does not skip the review: the Publish that makes this change still requires it. Later Publishes do not.
> - Content requires no NDA checklist only when neither the revision being published nor its last published revision is NDA-Sensitive. Ordinary validation (FR-26, FR-18, FR-33) still applies.
> - Anything that cannot be evaluated is treated as NDA-Sensitive, and completing the checklist does not make it publishable.
> - Confidential source material is never published, whether or not the content is marked. If the Owner finds some during the review, they cancel and remove it.

Matching edits, no more than needed to agree:
- **Glossary:** *Confidential source material* added; *NDA-Sensitive Content* shortened to these rules.
- **FR-36:** the checklist also appears in the case FR-35 adds.
- **FR-42 and AD-11:** "never NDA-sensitive content" on staging becomes "never confidential source material or real NDA-Sensitive Content; invented Commercial examples are allowed".

</frozen-after-approval>

## Code Map

**Refuses today; each gains the exception**
- `apps/api/src/application/content-lifecycle.ts` `publishItem`: sensitivity of the Working Copy and the live revision, then `nda_blocked`. Order to keep: 404, 412, 409 `conflict`, 422, NDA, references. It joins the live revision; the last published one is the item's highest `revision_no`, normally the same row.
- `apps/api/src/domain/project-export.ts` `liveProfile`, `buildLiveProject` (also Profile Preview's featured Projects): `nda_snapshot_sensitive`, `nda_effective_sensitive`.
- `apps/api/src/application/media.ts` `findLiveVariant`: looks only at the snapshot, `nda_effective_sensitive = false`.

**Reused**
- `apps/api/src/domain/nda.ts` `effectiveSensitivity`: its answers stay as they are. It returns `true` for both sensitive and unreadable values, which is the distinction to add.
- Reads to extend: `live-projects.ts`; `profile.ts` `readLiveProfile`, `readProfile`; `projects.ts` `findProject`, `createDraftProject`.
- `http/projects.ts`, `http/profile.ts`: Publish reads no body today. `sendItem` takes extra keys.
- `apps/cms`: `lib/publish-flow.ts` `runPublish` (503 and 429 are already "refused", with the dialog left open; a lost answer closes it); `PublishReview.tsx`, `ConfirmDialog.tsx` (both editors); `checkbox/Checkbox.tsx`; the state blocks of `ProjectEditor.tsx` and `ProfileEditor.tsx`.
- Migration `0014` gives the backup role every future table. `tooling/backup/lib.sh` loads a dump in one transaction.

**Do not change:** the save tier, `published_revision`, the render models and the export schema, `deploy-site.yml`, the upload path, `post-restore`.

## Tasks & Acceptance

**Execution** (Publish accepts a confirmation only after the two checks behind it exist):
- [x] `packages/contracts/src/nda-checklist.ts` (new) -- definitions by version, version 1 with the eight FR-36 texts and stable ids; the strict confirmation schema; a check for "all items of the current version, once each"; a test that pins version 1's text, so a rewording needs a new version. `problem.ts`: new description, same code. `content-item.ts`: on both items `nda: { review: "none" | "content" | "previous_version" | "unverifiable", confirmedAt }`, where `confirmedAt` is the live revision's approval or `null`.
- [x] `apps/api/migrations/0015_nda_confirmation.sql` (new) -- `revision_id` primary key to `published_revision` (cascade), `checklist_version`, `confirmed_at` from the database clock. `portfolio_api` gets SELECT, and INSERT of the first two columns; no UPDATE or DELETE. No backfill. Adjust the pinned `0014_` in `tooling/backup/test-local.sh` and add an approved revision to its data: the approval comes back with it.
- [x] `apps/api/src/domain/nda.ts` -- classify content as clear, sensitive or unverifiable; `effectiveSensitivity` becomes "not clear". One function for a stored revision with its approval: clear, approved or unverifiable. Publish, export, image route and item reads all use it; no second rule in SQL or in the CMS.
- [x] `project-export.ts`, `live-projects.ts`, `profile.ts`, `media.ts` -- let through clear and approved revisions only, reading the approval in the same snapshot or statement as the revision. The failure reasons keep their names.
- [x] `content-lifecycle.ts`, `projects.ts`, `profile.ts`, `http/projects.ts`, `http/profile.ts` -- optional confirmation in the Publish body; refuse unverifiable first, then judge the checklist; write the row right after the revision, only when a review was needed; reads return `nda`.
- [x] `apps/cms` -- `NdaChecklist.tsx` (new) in Publish Review; ticks held for one ETag (D4) as pure functions in `publish-flow.ts`; for `unverifiable`, the reason instead of the checklist and Publish unavailable; one line in each state block; the hint in `ExperienceFields.tsx`; the "cannot be published in this version" copy goes.
- [x] `tooling/site-release/verify.mjs` -- `checklistVersion` and `confirmedAt` as Owner-only markers.
- [x] Tests: every matrix row, and "Regression protection" below.
- [x] Documents: PRD, AD-9, AD-10, AD-11, AD-16, AD-21, EXPERIENCE.md, DESIGN.md, the epic, the ticket (no section marks), R37; `docs/operations.md`: the D3 rule, rollback, "After every restore" (NDA-sensitive items first), and what to do about an unverifiable revision; a row in `docs/staging-checklist.md`.

**Acceptance Criteria:**
- Given a Commercial Project with a Case Study, an ADR and an image, when it is published with all eight items, then the export contains it, the build route gives its image, and one approval names that revision, version 1 and the database's time.
- Given any refused Publish, then the item, its revisions, approvals, slug, references and both versions are unchanged and no deployment starts.
- Given an error after the approval is written, then neither the revision nor the approval exists.
- Given an approved live revision with a newer draft, then the state block shows the approval of the live version and that the changes are not confirmed.
- Given an incomplete checklist, when the Owner presses Publish, then nothing is sent, "Confirm all 8 items – N left" appears and focus moves to the first open item.
- Given 320 px or 200% text in either theme, then the review scrolls, every row is at least 44 px high, it works by keyboard, and axe reports nothing serious.
- Given the release of the fixture, then no public file holds the mark, the approval or its time.

## Design Notes

**Publish Review for the Owner.** One dialog, no extra step, nothing on Save or for ordinary Personal work:
1. what will happen, as today;
2. "NDA-safe Publishing Checklist", with one line saying why it is shown: "This version is NDA-sensitive." or "The last published version was NDA-sensitive, so this change is reviewed too.";
3. the eight items as separate rows, "N of 8 confirmed";
4. "This records your own review. It does not replace any required approval from your employer or client, or compliance with your confidentiality obligations."

For an unverifiable item: "Not published. The CMS cannot verify the NDA status of this item or its last published version. The checklist cannot resolve this; see the operations runbook."

State block, one line: "NDA-safe Publishing Checklist confirmed ‹date time› for the published version", and with Pending Changes "Not confirmed yet for your pending changes". The status beside it already says whether that version is public, so no "Publicly visible since" line and no stored date. All new texts are Draft copy for the Owner's visual review.

**A 409 `nda_publish_blocked` is not a temporary failure:** the checklist version is old or the item cannot be verified, so the ticks are cleared.

**Why the same error code.** The existing refusal tests stay valid, and an old open CMS tab still gets a refusal it understands.

**No separate LR-4 list.** AD-9 planned an Overview list of public content without a confirmation. The export now refuses such content, which is stronger, and the Overview does not exist.

**Regression protection.** The existing API tests of the block, in Publish, export and media, are the safety net: they send no confirmation, and their refusal checks must pass unedited. Two expected edits: "ignores a sensitive revision that is not the current live one" now expects a refusal (D1), and item responses gain `nda`. New tests:
- integration: the matrix; two Publishes at once; the API role cannot change or delete an approval;
- unit: the classification (every value that only looked "sensitive" before is now unverifiable), checklist completeness, the export's rule, the CMS ticks;
- browser: checklist, incomplete attempt, relabelling, Cancel, a temporary failure, conflict, the unverifiable state; axe.
- Before the review, each of the three checks and the unverifiable rule is removed once by hand, and a test must fail each time.

**Rollback.** Once a Commercial item is live, an API older than this story refuses the whole export, so no deployment succeeds and the old site keeps serving. Roll forward instead.

## Implementation Notes

- The rule is `classifyContent`, `judgeRevision` and `requiredReview` in `domain/nda.ts`; `application/nda-standing.ts` (new) reads the live and the last published revision with their approvals in the caller's statement.
- `effectiveSensitivity` answers `true` for two inputs it called clear before, by the "exact expected shape" rule: a Personal Project with an unknown governance key, and a Profile with `experience: null`. The export refused both already (`invalid_source`), and keeps that reason for the first.
- **Exception to "No bypass" (409), kept on purpose:** a Working Copy with an unknown schema version still answers 500, because the existing refusal test pins it and had to pass unedited. Nothing is published either way; AD-9 names the exception.
- A Draft without an Evidence Label reads as `unverifiable`. The Owner never sees that: the publish tier asks for the label first.
- Edits to existing tests: the two the plan names, and stand-ins for the new table in the 0006 lock test (`publish-schema.integration.test.ts`), which runs today's API on an old schema.
- The Owner approved the copy and the 500 above on 2026-12-23, with a new disclaimer wording.
- The CMS copy of the 409 changed with its meaning. The Profile's own wording is gone.

**Owner Learning Summary (AI-generated).** A security rule that several places must enforce belongs in one pure function, but each place should still call it itself. Publish, the export and the image route do, so one mistake does not open the site. The second lesson is that "sensitive" and "unreadable" look alike when both simply block; once a review can lift the block, they must be told apart, or a checkbox could approve data nobody can interpret.

## Plan Change Log

- 2026-12-23, Owner visual review: passed with two refinements. (1) The confirm button is disabled until all eight items are confirmed (`aria-disabled`, the existing disabled style, described by the counter). A press on it still sends nothing, says how many are left and moves focus, as the acceptance criterion asks. (2) Item 8 reads "All required approvals for public disclosure have been obtained from the authorized parties." It is still version 1: nothing was ever confirmed outside local tests. After the first real confirmation a rewording needs a new version.

## Review Triage Log

Quick review, 2026-12-23, one independent reviewer. No loopback; nothing deferred.

| Finding | Verdict | Evidence and result |
|---|---|---|
| A Working Copy of an unknown schema version answers 500, not 409 | low, patch | True, and pinned by an existing test that had to stay unedited. AD-9 now states the exception |
| The runbook's rollback told the Owner to relabel Commercial work as Personal | medium, patch | True: it would publish a false label. Replaced with "roll forward" and a warning |
| EXPERIENCE.md still promised "Publicly visible since" in the UJ-5 flow | low, patch | True. Reworded |
| The initiative file still called PRD-H7 pending, and R39 stored visibility | low, patch | True. Both lines updated |
| `effectiveSensitivity` changed two answers; a test comment said otherwise | low, patch | True, in the safe direction. Comment corrected, recorded above |
| No test of a lost answer, or of Rebuild site, with the checklist | medium, patch | True. One browser test added for both |
| The plan file was not filled in | false | Not a defect of the change: this step fills it in |

## Verification

**Commands:**
- While iterating: the unit, integration and Playwright files a change touches, on Node 26.
- Final tree, once: the full gate of CLAUDE.md "Local verification", with `TEST_DATABASE_ADMIN_URL` set -- expected: all pass. No cross-engine run: the public site's markup and styles do not change.
- `tooling/backup/test-local.sh` -- expected: passes with the new migration, and the restored approval is present.

**On staging, after the merge and with the Owner's approval, invented content only:**
- Publish a Commercial Project with an image through the checklist; it reaches Live in both languages, and the public files hold no Owner-only value.
- Save a draft of it, publish another item, press Rebuild site: the approved version stays Live without a new review.
- Publish the draft: a new, empty checklist. Relabel it as Personal: one more, then none.

**Results (2026-12-23, Node 26.13.0, PostgreSQL 18.6):**
- Contracts build, format, lint, motion lint, typecheck, unit (3254), integration (754), build tests, build, tokens, workflows, dependency audit and bundle check: pass. The integration suite ran in four shards, each on its own PostgreSQL container.
- `pnpm test:e2e` (Chromium, axe included): 553 passed. After the review one test was added and only specs, a comment and documents changed; the `cms-publish` project with what it depends on then passed again (158), as did format, lint, typecheck and unit.
- `tooling/backup/test-local.sh`: all checks passed; the approval came back with its revision.
- Release gates on the fixture's build (`verify.mjs --static`): pass with the new markers.
- By hand, before the review: ten safeguards removed one at a time (the three checks, the unverifiable rule, the approval's write and parts of the rule). At least one test failed each time.
- No cross-engine run: the public site did not change.
- After the Owner's approvals (new disclaimer, item 8, disabled button), targeted runs only, as the Owner asked: contracts and CMS unit tests (1482), the approval's integration tests (33), typecheck, lint, format, and the `cms-profile` project with everything it depends on, the publish tests included (188). All passed.
- Owner copy approval and visual review: passed, 2026-12-23.
- Staging, after the merge: every check above passed (see "Closure").

## Closure (2026-12-24)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's copy approval, visual review and merge approval (2026-12-23), and the Owner's final staging approval (2026-12-24). Merged as **f67511f** (PR #74, merge commit pinned to head 6fe9b6e; the branch also carried the closure of 15.2 and the Media epic, `9cdf67e`). Run times below are UTC, 2026-12-23.

- **PR checks:** CI run 51446133557 passed on the final head. CI runs no browser or accessibility tests; the local results are under "Verification".
- **`main` run 51447192647:** every job passed on the first attempt. Migration `0015_nda_confirmation.sql` was applied, the only one. API revision `portfolio-api-staging-00030-r7c` serves all traffic; the site was deployed at content version 15; Staging smoke 7 of 7. No cloud configuration changed.
- **NDA checklist at Publish,** invented content only, published by the Owner from the CMS (details in `docs/staging-checklist.md`):
  - *Gate:* Publish stayed disabled at 7 of 8 items. With all eight, the Commercial Project reached Live in both languages with its image (site run 51449798138).
  - *Approval kept:* beside a saved draft, a Personal Project was published without a checklist (51450204146) and the site was rebuilt by hand (51450571642). The approved pages did not change and the draft's text was not public.
  - *One version only:* the second version started at 0 of 8 (51452024726). Relabelled as Personal it needed one more checklist (51452392380); the next Publish had none (51453110512).
  - *Owner-only values:* no mark, approval or its time in any public page or in the builds' scans.
- **Proven by tests, not on staging:** the API's own refusal of an incomplete checklist and of unverifiable items, and an approval surviving a restore.

**Known limitations, accepted by the Owner:**
- Real Commercial content waits for 19.3's removal drill. This is an Owner operational rule that no code enforces.
- The checklist records the Owner's own review; nothing analyses content.
- After an NDA-sensitive item is live, an API older than this story refuses the whole export. Roll forward.
- A restore can bring back an approved version withdrawn since; the runbook has the Owner check NDA-sensitive items first.
- A draft of an unknown schema version answers 500, not 409.
- Checklist version 1 may no longer be reworded: it has been confirmed on staging. A new wording is version 2.
- The invented "Synthetic NDA Check" stays public on staging until Unpublish exists (12.1).

**Not this story's, but seen during its checks:** Cloudflare answered 500 for up to about a minute after three of six deployments. The cause is not established. By the Owner's decision (2026-12-24) this is resolved before 12.1 or any other roadmap story (`deferred-work.md`).
