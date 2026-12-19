---
title: 'Story 8.5: Conflict handling, Pending Changes and Discard in the editor'
type: 'feature'
ticket: '5'
created: '2026-12-17'
status: 'done'
baseline_revision: '208e944c2ad9bd12a714ab31304e47337d38990f'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A 412 in the editor shows only a minimal alert (8.3), so the Owner cannot copy, keep or reload anything, and Pending Changes cannot be discarded. The API already has everything needed: a 412 with `reason`, `savedAt` and the current `ETag`, and `POST /api/projects/:id/discard` with If-Match (story 5.7). The work is therefore all in the CMS.

**Approach:** Replace the 412 alert with the UX-H9 conflict banner: the reason and time, [Copy my changes], and confirmed [Keep my version] / [Load the saved version]. Add [Discard changes] to the state block with a confirmation. All of it is CMS-only and reuses `apiRequest`, the save flow, the native `<dialog>` and the existing e2e editor server. Absorbs 8.6.

## Owner Decisions (2026-12-17, plan approval)

- **Approved as one plan** and one PR. The plan size is accepted. The four proposed decisions in Design Notes are accepted: the Discard-while-dirty sentence, `restored` tested at unit level, the joint 8.3 + 8.5 staging session, and Discard plus the `published` reason checked at the 9.12 staging run.
- **D1 Keep my version:** its confirmation says plainly that it may overwrite changes saved elsewhere. It uses only the ETag of the conflict being confirmed. A later 412 always needs a new decision and is never overwritten automatically.
- **D2 Load and Discard:** local edits are never cleared before the operation is confirmed successful.
- **D3 Uncertain Discard:** local edits stay until reconciliation establishes the result. The mutation is never repeated blindly; only the Owner's explicit [Try again] sends it again, after reconciliation shows it did not happen.
- **D4 Quiet reload:** it never overwrites edits made while it is in flight.
- **D5 Copy my changes:** it is non-destructive. A clipboard failure leaves the editor and the conflict state unchanged.
- **D6 Reuse:** the 8.3 and maintenance-pass components and conventions (delayed loading, responsive layout, touch, focus, confirmation dialogs). No new dependencies, infrastructure, speculative refactoring or unrelated visual changes. Stop before any commit, push or PR. The Owner approves interactively on the local review environment.

## Boundaries & Constraints

**Always:**
- D11 and AD-5 hold. Local edits are never cleared, replaced or reloaded unless the Owner confirms it. Nothing retries on its own. The If-Match changes only on a confirmed 200/201, on the 8.3 exact-match reconciliation, or on the Owner's confirmed [Keep my version]. Keep uses the ETag of the 412 that the banner describes, so a version the Owner was never told about is never overwritten.
- Every refusal or failure of Keep, Load or Discard (401, 404, 409, 412, 428, 503, network) keeps every input and the dirty state.
- Use EXPERIENCE.md strings verbatim. New copy is Draft copy. Follow the CLAUDE.md interaction conventions (dialogs, `focusFor`, `cms.hover`, `button-unavailable`) and keep strict CSP. Use synthetic test data only.

**Never:**
- Preview (8.8), Publish UI, visibility statuses or Rebuild (9.12), Unpublish or Delete (12.1).
- A diff or merge view, field-level merging, automatic retry, browser storage or an in-place re-authentication dialog.
- API, contract or schema changes, new dependencies, or a state library.

## I/O & Edge-Case Matrix

| Scenario | State | Behaviour |
|---|---|---|
| 412 with edits | Save refused, form dirty | The banner (alert, takes focus) shows the reason copy and the time. Fields unchanged. Buttons: [Copy my changes], [Keep my version], [Load the saved version]. |
| Copy my changes | banner shown | Plain text of every field that differs from the loaded version, labelled ("Title EN: …"), goes to the clipboard. The polite region says "Your changes are copied." If the clipboard fails, an inline message says so and the fields stay as they are. |
| Keep my version | confirmed | PUT of the current form with the 412's ETag. 200: the banner clears and the status reads "Saved HH:MM". Another 412: the banner updates to the newer reason. Unknown outcome: the 8.3 [Try again] reconciliation. If the 412 had no ETag, Keep is not offered. |
| Load the saved version | confirmed | GET. The form and the baseline become the current version, and the banner and errors clear. On a failure the edits stay. |
| Cancel either confirmation | — | Nothing changes. Focus returns to the trigger. |
| 412 without edits | e.g. a Discard while clean | Silent GET and reload. The banner reads "This item changed at ‹time› (‹reason›). The editor now shows the current version." with no choice. |
| Pending Changes | state `published_with_pending_changes` | The state block shows the explanation, [Discard changes] and its one-line consequence. In other states Discard is hidden. |
| Discard | confirmed | POST discard with the confirmed ETag. 200: the item returns to Published with the live revision loaded, the form clean and focus on the state block. If the form was dirty, the dialog also says the unsaved edits are lost. |
| Discard refused | 412 | Like a Save 412: with edits, the banner; clean, a silent reload. |
| Discard unknown | network or 5xx | Re-read. Same ETag: "Could not discard. Nothing changed." with [Try again], edits kept. Published with no Working Copy: treated as discarded. Anything else: the conflict banner with `saved_elsewhere`, using the read's ETag. |
| Expired during any action | 401 | The session banner. The conflict state and the 412 ETag are kept. |

</frozen-after-approval>

## Code Map

- `apps/cms/lib/api.ts` (`stale` kind, lines 50–60 and 167): add `etag: string | null` from the 412's `ETag` header.
- `apps/cms/lib/save-flow.ts`: `EditorApi` gains `discard(id, ifMatch)` (POST, no body). `SaveOutcome.stale` carries `etag`. Reuse `put()`, `confirmable`, `refused` and `confirmedFrom`, and don't change the 8.3 create or PUT reconciliation.
- `apps/cms/lib/project-form.ts`: `formsEqual` and the field keys. Add `changedFieldsText(form, base)` here.
- `apps/cms/components/project-editor/ProjectEditor.tsx`: the `Alert` union (`stale` at line 183), `staleMessage` (118, to be replaced), `apply()`, the `inFlight` guard (shared by every write) and the state block (504).
- `LeaveDialog.tsx` (rendered by `lib/unsaved-guard.tsx`): the dialog pattern to generalize.
- `lib/content-states.ts` already has the Pending Changes explanation.
- e2e: `e2e/support/cms.ts` (`seedProject`, `saveElsewhere`, `readProject` on `/__test/api/projects`, which also serves `…/publish` and `…/discard`). `e2e/cms/editor.spec.ts:402` and `editor-serial.spec.ts:160` assert the old 412 copy. The `cms-editor` server and projects stay as they are.
- API facts: the reachable reasons are `saved_elsewhere`, `published`, `discarded` and `restored`. `unpublished` is unreachable until 12.1. `savedFrom` is always `null`, so the "(‹where›)" part of the copy is omitted. Publish has no deploy side effect.

## Tasks & Acceptance

**Execution:**
- [x] `apps/cms/lib/api.ts` (+ test): add `etag` on `stale`.
- [x] `apps/cms/lib/conflict-flow.ts` (+ test): `runKeep`, `runLoad` and `runDiscard` (including the unknown-outcome re-read), and `conflictMessage(reason, savedAt, hasEdits)` for all five reasons (the `restored` and `unpublished` copy are Draft). These are pure functions over `EditorApi`, like `runSave`.
- [x] `apps/cms/lib/save-flow.ts` (+ test): add `discard` to `EditorApi` and pass `etag` through on `stale`.
- [x] `apps/cms/lib/project-form.ts` (+ test): `changedFieldsText`. Rich text becomes plain text (blocks on separate lines, "- " and "1. " for list items, code as is). Technologies are joined with commas, the period is shown in words, the label by its name and NDA as Yes/No.
- [x] `components/project-editor/ConfirmDialog.tsx`: generalize `LeaveDialog` (title, body, cancel and confirm labels, initial focus on Cancel, Escape cancels). `LeaveDialog` becomes a usage of it, with its copy and tests unchanged.
- [x] `components/project-editor/ConflictBanner.tsx` and `ProjectEditor.tsx`: the banner, the three actions and their two confirmations. Then [Discard changes] in the state block (the state text gets `tabIndex={-1}` for focus) with its dialog, the "Discarding…" busy state and the matrix wiring. Remove `staleMessage`.
- [x] `e2e/support/cms.ts`: add `publishElsewhere` and `discardElsewhere` through the test routes. `playwright.config.ts`: add `editor-conflict.spec.ts` to the `cms-editor` project's `testMatch` (line 117). `cms-chromium` already ignores the editor files.
- [x] `e2e/cms/editor-conflict.spec.ts` (Chromium, `cms-editor`, parallel, each test seeds its own Project): two pages in one signed-in context for `saved_elsewhere` (Copy with clipboard permission granted, then Keep), `discarded` (Discard in tab B, Save in tab A, then Keep), and `published` (`publishElsewhere`, then Load). Also: Cancel on each confirmation, the clean-412 reload, Discard while dirty and while clean, and axe on the banner and each dialog. Reflow at 320 px and zero CSP violations. Update the two old 412 assertions.
- [x] `docs/staging-checklist.md`: add a pending M3 row, "Editor conflict on the real origin" (8.5), to run in the same Owner session as the pending 8.3 row (Design Notes).

**Acceptance Criteria:**
- Given each reachable 412 reason in the browser and every 412 path in unit tests, when the conflict appears, then every input is byte-identical to what was entered and no request is sent until the Owner acts.
- Given [Keep my version] confirmed, when the PUT succeeds, then the stored content deep-equals the form (read through the test route). Given another change landed after the 412, then a new 412 shows and nothing is overwritten.
- Given a Pending Changes item, when Discard is confirmed, then the item reads Published, its body and governance deep-equal the live revision as published (seed versus read), the title has no "•" and focus is on the state text.
- Given the banner, each confirmation and the Discard dialog, then axe finds no serious or critical violation, nothing scrolls sideways at 320 px and no CSP violation is recorded. Every action works by keyboard and by touch-sized targets.

## Design Notes

- **Keep my version means the whole editor version.** It is sent through the existing `toPayload`, so untouched units carry the loaded values. That is an explicit, confirmed replacement, not a merge. The confirmation names the consequence for each reason (Draft):
  - `saved_elsewhere` / `restored`: "Your version replaces the version saved at ‹time›."
  - `published`: "Your version is saved as Pending Changes. The published version stays live."
  - `discarded`: "Your version is saved as new Pending Changes. The published version is unchanged."
- **Keep's confirmation always carries the overwrite warning (D1).** It begins with "This may overwrite changes saved elsewhere." (Draft), followed by the per-reason line above.
- **Edits made during an in-flight request (D2, D4).** Snapshot the form when a quiet reload, Load or Discard starts (for Load and Discard, at the confirmation). If the form still equals the snapshot when the response arrives, apply the result. If it differs, adopt the new version as the baseline (the If-Match and the state) but keep the form as it is, and show the with-edits conflict banner, so the Owner decides again. Never replace a form the Owner changed after the request began.
- **Copy (D5).** Use `navigator.clipboard.writeText` only. Its failure shows a status message ("Could not copy. Your edits are still in their fields.", Draft) and changes nothing else. No hidden textarea or `execCommand` fallback.
- **Load the saved version.** Body (Draft): "Your edits on this page will be lost. Copy them first if you need them."
- **Discard dialog.** The title is "Discard Pending Changes: ‹stored EN title or Untitled project›" (EXPERIENCE). The body (Draft) is "Your saved edits are removed and the project returns to its published version. The live version does not change.", plus "Your unsaved edits on this page are lost too." when the form is dirty. The buttons are [Cancel] and [Discard changes]. I chose the extra sentence over blocking Discard while dirty (routine decision; you can override it).
- **The `restored` reason** is tested at unit level. A db_epoch change would need a new test-only probe that invalidates every ETag on the shared e2e server. The API's integration tests already cover the 412 `restored`, and the CMS handling does not depend on the reason except for its copy. The same applies to `unpublished`.
- **Staging (the 8.3 carry-over): yes, both can run together.** After the 8.5 deploy, the Owner runs in one session, on one throwaway Draft, both the pending 8.3 row (Save, validation, leave, expiry, title and favicon, CSP) and the new row: a two-tab `saved_elsewhere` conflict with Copy, Keep and Load, and zero CSP violations. **Discard and the `published` reason are not checked on staging.** They need a Published item, staging has no Publish UI (9.12), and nothing can unpublish or delete it before 12.1. Both rows are recorded for the 9.12 staging run. Browser tests on the real API cover them until then.

## Verification

**Commands:**
- While iterating: `pnpm --filter @portfolio/cms build && pnpm exec playwright test --project=cms-editor --project=cms-editor-serial` (PostgreSQL 18, `TEST_DATABASE_ADMIN_URL`). Expected: pass.
- Once stable: the full CLAUDE.md gate in CI order. Expected: every step passes. No `test:integration` rerun is needed beyond the gate, because the API is unchanged.

**Manual checks:**
- One Chromium launch at 1280×800 and 360×740, with 320 px shots of the banner, each confirmation and the Discard dialog.
- Then the Owner's local interactive review before any commit.
- Cross-engine run: the new dialogs, the focus moves and the touch targets are focus and touch behaviour (CLAUDE.md "CI scalability"). Tag the conflict-banner and Discard-dialog keyboard and focus test `@cross-engine`, then run `pnpm test:e2e:cross-engine` locally once the code is stable. Record the result for the PR, which requests the `cross-engine` label.
- Do not commit, push or open a PR (D6).

## Implementation Notes

Build, 2026-12-17 (uncommitted on `story/8-5-conflicts-pending-changes-discard`, together with the Owner's earlier staging-checklist update).

**Routine decisions (Draft copy where new):**
- Conflict state is separate from the 8.3 alerts. The banner has three modes: `choice` (unsaved edits: Copy, Keep when the 412 carried an ETag, Load), `reloaded` (no edits, quiet reload done: text only) and `unloaded` (no edits, but the quiet reload failed or hit a 401: "This item changed at ‹time› (‹reason›). Could not load the current version." with [Load the saved version] only, never Keep). A new conflict clears any earlier write alert.
- D4 (`arrival()` in `conflict-flow.ts`): when the form changed while a quiet reload, Load or Discard was in flight, the new version becomes the baseline (content and state) but `confirmed` keeps the previous If-Match, so a plain Save stays stale (8.3 convention: "the next Save is stale too"); only a confirmed Keep writes, with the new version's ETag. [Copy my changes] then compares against the baseline the edits started from. Accepted side effects: the state block may still offer Discard (it gets a 412), and edits that happen to equal the new version look clean while the banner stays.
- Keep: a known refusal (428, 503 `lock_timeout` and other known refusals) keeps the banner with the notice "Could not save. Your changes are still here."; an unknown outcome replaces the banner with the 8.3 failure alert, whose [Try again] reconciles with Keep's ETag. Save shows "Saving…" during Keep.
- Discard: the dialog closes on confirm and the state-block button reads "Discarding…" (aria-disabled) until the answer. Known refusals (409, 428, 503) and an unknown outcome whose re-read shows the same ETag both show "Could not discard. Nothing changed." with [Try again] (sends once more, same If-Match). A failed re-read shows "Could not confirm whether the Pending Changes were discarded. Your edits are still here." with [Check again] (reads only). A successful Discard records the conflict time as now when edits were typed in flight.
- Load: focus moves to the state text after a successful Load (the banner is gone); "Could not load the saved version. Your edits are still here." on failure. Status is empty after Load and Discard.
- Copy: links keep their address in brackets after the text; nested list items are indented; entries are separated by a blank line; the Ukrainian locale is labelled "УКР" as in the inputs. The status reads "Your changes are copied." until the form changes. A copy failure focuses the notice.
- Dialog titles and buttons: "Keep your version?" [Cancel] / [Keep my version]; "Load the saved version?" [Cancel] / [Load the saved version]; Discard per Design Notes. State-block consequence: "Returns the project to its published version. The live version does not change."
- `checkDiscard` treats Published with no Working Copy as discarded, as the matrix says; a concurrent Publish of the same Pending Changes in another tab would read the same (single Owner, accepted).

**Cross-engine:** not applicable. `playwright.config.ts` has no Firefox or WebKit CMS projects (8.1 Owner Decision D3), so a `@cross-engine` tag on a CMS test would run nowhere and `pnpm test:e2e:cross-engine` exercises only the unchanged site. No tag was added. WebKit and touch behaviour rest on the Owner's local review and the staging rows. Adding CMS cross-engine projects would be an Owner decision.

**8.3 carry-over:** yes. The new staging row runs in the same Owner session as "Editor Save on the real origin"; Discard and the `published` reason have their own row for the 9.12 staging run.

**Verification (final tree, 2026-12-17):** the full CLAUDE.md gate in CI order passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,205), `test:integration` on PostgreSQL 18 (591), `test:build` (9), `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory; 6 existing dev-only review findings), `check:bundle`, `test:e2e` (237 passed, 9 of them in `editor-conflict.spec.ts`). `check:bundle` first failed with a Turbopack internal error ("AnalyzedRoute::file_content was canceled") from a stale `apps/site/.next/cache`. `apps/site` is unchanged; after moving that cache aside it passed. Screenshots: one Chromium launch at 1280×800, 360×740 and 320×640 of the banner, both confirmations and the Discard dialog, all as specified.

**Verification (final tree, after the matrix-audit tests and the workflow-review patches R1–R3 and R6, 2026-12-17):** the full CLAUDE.md gate in CI order passed in one run with `TEST_DATABASE_ADMIN_URL` on the PostgreSQL 18 container: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,207), `test:integration` (591), `test:build` (9), `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory; 6 review findings), `check:bundle`, `test:e2e` (238). This supersedes the earlier verification lines above. Cross-engine: not applicable under the current CI policy, because the CMS projects are Chromium-only (8.1 D3) and `test:e2e:cross-engine` runs only the site; none was run. Not committed (D6). The local review server is running for the Owner's interactive approval.

**Owner follow-ups after the interactive review (2026-12-17, same PR, targeted verification only):**
- **Editor metadata in two columns:** Technologies and Period on the left, Evidence label and NDA on the right, top-aligned, once the metadata block is 880px wide (container query `editor-metadata`, so the nav column and its hidden state count). Narrower, the stack is unchanged. DOM order is unchanged.
- **Sign out confirmation:** "Sign out?" with "You will need to sign in again using your password and two-factor authentication.", [Cancel] / [Sign out], through the shared `ConfirmDialog` (`cms-shell/SignOutDialog.tsx`, opened by `lib/unsaved-guard.tsx`).
  - While unsaved, the same dialog adds the leave dialog's data-loss line: one dialog, never two.
  - Cancel keeps the session, the route and the editor state, and returns focus to Sign out.
  - The dialog is mounted on the first Sign out only, so the exported signed-out HTML never carries it (`exported-html.spec.ts`).
- **Projects list header:** [New project] shares the H1's row from bp-medium, right-aligned and vertically centred, and stacks left-aligned below (`cms.list-header` mixin). It is recorded as the default for CMS list pages in DESIGN.md "Interaction and layout conventions" and in CLAUDE.md.
- **Verification on the final tree:** `format:check`, `lint`, `typecheck`, `tokens:check`, CMS unit tests (152), the CMS build, and every CMS Playwright project (`cms-*`: 92 passed, including new layout tests for the metadata columns and the list header and the updated sign-out tests). The full gate was not rerun (Owner instruction); its last full pass is recorded above.

**Owner follow-ups, round 2 (2026-12-17, same PR, targeted verification only):**
- **Page-level load failures centred:** a shared `PageLoadError` (beside `PageLoading`, reusing its centred, flex-filled area, never a viewport height) puts the alert above [Try again], both centred, for the editor ("Could not load this project.", below the kept header) and the Projects list. The auth gate's unreachable state, the whole CMS's load failure, is centred the same way. Validation, Save, conflict and session-expiry messages are unchanged.
- **Section-aware navigation:** `navCurrent` (`lib/nav.ts`, unit-tested) derives the Projects item's `aria-current` from the pathname: `"page"` on the list, `"true"` on every nested route (a new project, the editor, any query). Both are drawn as current in the column and the top bar. `CmsShell` lost its `current`/`exact` props.
- Both conventions are recorded in DESIGN.md "Interaction and layout conventions" and in CLAUDE.md.
- **Test fix:** the metadata layout test raced the nav's 180ms slide. It now waits for running animations and skips the reflow check only while the nav is hidden, which is off-screen and invisible by design, as in `shell.spec.ts`; 6 repeats passed.
- **Verification on the final tree:** `format:check`, `lint`, `typecheck`, `tokens:check`, `lint:motion`, CMS unit tests (156), the CMS build, and every CMS Playwright project (`cms-*`: 94 passed, including new tests for the editor load failure, the centred list and unreachable states, and the nav section). The full gate was not rerun (Owner instruction).

## Owner Approval (2026-12-17)

- **Final visual and interactive approval** of Story 8.5 and every refinement above, given on the local review server (PostgreSQL 18, synthetic data). The implementation scope is closed, and the metadata layout stays as built.
- **Accepted:** the two low review findings R4 and R5 (Review Triage Log).
- **Authorized flow:** separate commits for the maintenance staging-checklist update and for this story, push, PR, the 7 regular CI checks on the final head, then a merge pinned to that head, the post-merge `main` run with staging deploy and smoke, and branch clean-up. No check is bypassed or rerun automatically.
- **Staging:** the combined 8.3 + 8.5 Owner session stays pending until the Owner confirms it. Discard and the `published` conflict reason stay with the 9.12 staging run.
- **Follow-up before 8.8:** the CMS background refinement, recorded in `deferred-work.md`, not implemented here.

## Closure (2026-12-17)

`done` under definition-of-done item 8: criteria met, review findings resolved (R4 and R5 accepted), CI green and the Owner's merge approval. Merged as **05cc73f** (PR #56, pinned to head 3040685). The PR checks passed; Integration was skipped by path scoping. The `main` run 50090881568 passed all 13 jobs and deployed `portfolio-api-staging-00011-2m2`. The combined 8.3 + 8.5 staging session passed (Owner-reported, 2026-12-17; `docs/staging-checklist.md`). Discard and the `published` reason stay with the 9.12 staging run.

## Plan Change Log

- 2026-12-17 (review): added the `unloaded` banner mode (no Keep when the Owner has no edits and the quiet reload failed) and the pure `arrival()` decision with unit tests. Added two e2e tests: edits typed during an in-flight Load stay and Save stays stale; an aborted Discard is checked, not repeated, then [Try again]. The cross-engine step is recorded as not applicable (above).

- 2026-12-17 (matrix test audit): added browser tests for an expiry during Keep (folded into the serial expiry-conflict test, so it costs one more backup code: 6 of 10 there plus 1 in setup), a 412 without an ETag (no Keep offered) and a failed Load (edits and banner stay). The expiry test exposed a real defect: the notices share one sibling list, and the session-banner, alert and conflict keys were bare counters, so a repeated key duplicated the session banner in the DOM. The keys are now prefixed (`session-`, `alert-`, `conflict-`, `errors-`). The 8.3 alert and expiry counters could already collide in principle.

## Review Triage Log

Quick lens, iteration 0 (2026-12-17, independent inspection-only reviewer).

| # | Location | Finding | Verdict | Route |
|---|---|---|---|---|
| 1 | `ProjectEditor.tsx` `conflicted()` | A clean-form 412 whose quiet reload failed showed the with-edits banner and offered Keep over a newer version | medium | patch (`unloaded` mode) |
| 2 | `ProjectEditor.tsx` `showChoice` | A 412 after a failure alert left the alert and its Try again beside the banner; [Show message] focused the old alert | low–medium | patch (a conflict clears the alert) |
| 3 | `adopt()` D4 branch | Copy diffed against the new baseline; Discard still offered; edits equal to the new version look clean | low | patch (a) Copy base; accept (b), (c) |
| 4 | tests | No test of the D4 in-flight branch or the unknown-Discard wiring | medium | patch (`arrival` unit tests, two e2e tests) |
| 5 | plan | `@cross-engine` tag and run not applicable to Chromium-only CMS projects | low | recorded |
| 6 | `apply("invalid")` | A validation failure removed the `discard_unknown` alert ([Check again]) | low | patch (kept like `unresolved`) |
| 7 | `checkDiscard` | A concurrent Publish of the same Pending Changes reads as discarded | low | reject (matrix-sanctioned, recorded) |

Quick lens, workflow review (2026-12-17, context-free reviewer launched by the orchestrator on the full diff after the matrix audit). The rows above were the implementer's own pre-review. Verdicts: 2 medium, 2 low patched; 2 low rejected; 0 false.

| # | Location | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| R1 | `ProjectEditor.tsx` `conflicted()` quiet reload | Edits typed during the reload GET, plus a newer version landing: the banner described the 412's version, but Keep would send the GET's newer ETag | medium | `adopt(…, "reload", stale)` → `showConflict({ ...stale, etag: result.etag })`; `loadSaved()` had the ETag comparison, the reload path did not; breaks D1 | patch: shared `describeRead()` (same ETag keeps the 412's reason, else `saved_elsewhere` with the read's `savedAt`), unit-tested |
| R2 | `ProjectEditor.tsx` state block | [Discard changes] stayed available while the outcome was unknown (`discard_unknown`), so a second Discard could go out unreconciled | medium | `pending` is unchanged until a check; the button was gated only on `busy`; D3 | patch: unavailable while `discard_unknown` |
| R3 | `ProjectEditor.tsx` `adopt()` | After a 401 and then a successful Load, Discard or check, the session banner stayed and [Show message] pointed at it | low | `setExpired(0)` was only in `apply("saved")` | patch: `setExpired(0)` in `adopt` (direct correction) |
| R4 | `ConflictBanner` `unloaded` mode; the Load dialog | The Load dialog says "Copy them first" with no edits and no Copy button; typing after an `unloaded` banner offers no Copy | low | Real, but only after a failed quiet reload (network or 401). The fix adds mode and copy branches | reject (rare, not a direct correction; nothing is lost: Load stays confirmed) |
| R5 | `ProjectEditor.tsx` status | After a Copy, the next keystroke announces "Unsaved changes" again in the same dirty cycle | low | Status text switches copied → unsaved | reject (cosmetic duplicate announcement, only after a Copy during a conflict; the fix needs a second announcement mechanism) |
| R6 | `ProjectEditor.tsx` `adopt()` | The `keep_edits` branch cleared field errors while keeping the invalid inputs | low | `setErrors(null)` ran before the branch | patch: moved into the replace branch (direct correction) |
