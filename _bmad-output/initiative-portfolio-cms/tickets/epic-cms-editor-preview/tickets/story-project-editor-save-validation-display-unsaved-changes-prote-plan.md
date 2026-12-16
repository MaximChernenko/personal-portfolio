---
title: 'Story 8.3: Project editor: Save, validation display, unsaved-changes protection and session expiry'
type: 'feature'
ticket: '3'
created: '2026-12-15'
status: 'done'
baseline_revision: '00293f8972045eba44014a50a904cb2f10d28035'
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

**Problem:** The Owner can sign in and see Projects, but cannot create or edit one. The API already has create, read with an ETag, and Save with If-Match (428/412/422/503), so all the missing work is in the CMS. Four small 8.1 leftovers ride along: the CMS title changes during load, there is no favicon, two integration tests are flaky, and the `justSignedIn` focus flag is never cleared.

**Approach:** A client-only editor page at `/projects/edit/` (`?id=‹id›` to edit, no id to create; 8.1 D1). It keeps a local form model, does an explicit Save with the item's last ETag, and handles each failure without losing content. Validation runs in the browser with the same contracts save schema, and the server's 422 is the fallback. On a 401, the editor shows a banner and keeps its content until the Owner signs in again in a new tab and Saves. The browser tests run against the real API on a dedicated test server.

## Owner Decisions

- **Carried from 8.1:** D1 routing by query string; D3 the Chromium-only real-API suite; D5 CSP never weakened; D7 the Owner's visual and interactive approval before any commit.
- **Pre-stated (2026-12-15):**
  - one branch and one PR, with the four follow-ups and no separate plans for them;
  - the uncommitted 8.1 closure and `deferred-work.md` changes go in first, as their own commit;
  - synthetic content only;
  - decorative motion is deferred to the project-wide visual polish.
- **Plan decisions (Owner, 2026-12-15):**
  - **D8 Title:** "Portfolio CMS" in the exported HTML and through loading, hydration, authentication and navigation. It reads "• Portfolio CMS" only while the editor has unsaved changes, and the marker clears when the editor is clean again.
  - **D9 Favicon:** the site's MC signal plate is reused byte-identical. No branding redesign.
  - **D10 Back/Forward:** guarded by the leave dialog while unsaved, within a 2 h timebox. If the timebox runs out, Build stops and reports the limitation and the alternatives for an explicit Owner decision. The unguarded fallback is never accepted automatically.
  - **D11 Data safety:** content survives every failure (validation, network, expiry, conflict). Dirty state clears only after a confirmed successful Save. The original If-Match is kept through re-authentication and failed Saves. No automatic retry, autosave, browser-storage persistence or state framework.
  - **D12 Create:**
    - A Project is created on its first explicit Save.
    - Duplicate submissions are prevented.
    - A create whose outcome is unknown is never blindly repeated (see the matrix).
  - **Build-start clarifications (Owner, 2026-12-15):**
    - **Unknown Create outcome:** an existing Project is adopted only when reconciliation identifies it unambiguously. An empty list diff does not prove the original request cannot still complete, so it never triggers another Create by itself. Entered content is kept, and an unresolved outcome gets a clear recovery path. Failures known to have written nothing are retried normally. The editor does not claim exactly-once creation, which the API cannot provide, and no backend idempotency mechanism is added.
    - **Unknown Save outcome:** content reconciliation after a stale response is approved, provided it never silently overwrites remote changes, discards newer local edits or bypasses normal conflict handling.
    - **Lossless round-trip:** untouched fields keep their original stored values, proven by the round-trip unit tests and a database-level regression test.
  - **D13 Rich text:** the paragraph-based approach is approved, on condition that round-trip tests prove supported existing content is kept without loss.
  - **D14 Expiry:** the persistent banner, sign-in in a new tab, and an explicit Save afterwards. No in-place dialog and no automatic retry.
  - **D15 Tests:** technology names are unique by construction. The TOTP timing failure is reproduced before the fixture fix. The replay guard, rate limiter and assertions stay, and no test retries are added.
  - **D16 Scope:** one story, one plan and one PR; the plan size is accepted. The remaining proposed architecture and UX decisions are approved (Design Notes).

## Boundaries & Constraints

**Always:**
- Use the 8.1 client rules: `apiRequest` with same-origin `no-store`, the imported `CSRF_HEADER`, and contracts validation. The session lives only in the cookie and React memory; nothing goes to Web Storage.
- Save is a PUT of the whole `{body, governance}` with `If-Match` set to the ETag from the last successful load or Save. Nothing else changes that ETag, a 401 included. There is no autosave and no automatic retry.
- A failed Save of any kind (422, 412, 401, 428, 503, network) leaves every field exactly as entered and the status at "Unsaved changes".
- Use the EXPERIENCE.md strings verbatim. Missing copy is Draft copy for the D7 review. Follow the DESIGN.md CMS register and existing tokens and components, with M0 motion. Toasts and native `required` are not allowed.
- Every field has a visible label, its requirement and tier text, and `aria-describedby` linking the hint and error. `aria-required` goes only on publish-required fields.
- Test data is synthetic. Never weaken an assertion, add a retry or disable a security mechanism, and never change production behaviour to suit a test.

**Never:**
- the 412 resolution UI (Copy my changes, a choice between versions) or Discard (8.5); Preview (8.8); Publish, the publish-time summary or a "View public site" link (9.12); Delete (12.1); media;
- an in-place re-authentication dialog; Ctrl/Cmd+S or other features the spec leaves undefined;
- new dependencies, a rich-text editor library, a state or form library, `unsafe-inline`, or wildcard routes;
- real portfolio content, or any use of the staging Owner account during Build.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected behaviour |
|---|---|---|
| Open | `?id=` valid | Form filled from the Working Copy. State chip and explanation shown. Status empty. |
| Not found | missing item or bad id → 404 | "Project not found." with a link back to Projects. |
| Create | no `id`; first Save → POST 201 | URL becomes `?id=‹new›` by replace, no focus jump. "Saved HH:MM". |
| Edit | any change | "Unsaved changes" beside Save (text, not colour). Announced once per change cycle. |
| Save ok | PUT 200 | New ETag kept. "Saved HH:MM" announced in the polite region. Focus stays where it was. Edits made while the Save was in flight stay dirty. |
| Double submit | Save while a Save is in flight | Ignored. Save is `aria-disabled` with "Saving…". |
| Unknown outcome | POST or PUT: rejected fetch, unknown 5xx or invalid body | "Could not save. Your changes are still here." with [Try again]. The retry reconciles first (Design Notes). After a create, [Try again] never sends a POST; an unresolved create needs the Owner's explicit [Create as a new project]. |
| Unresolved create | reconciliation finds no unambiguous match | Content kept. An alert says the outcome is unknown, links Projects in a new tab, and offers [Check again] and [Create as a new project] (Draft copy). |
| Invalid | client or server 422 | Nothing saved. One error: shown on its field. Two or more: the summary "Not saved. Fix N fields. Your content is kept." takes focus; each link focuses its input. |
| Failure | network, 5xx, 503, 428, bad body | "Could not save. Your changes are still here." with [Try again], as an alert. |
| Expired | 401 on Save | Banner (alert, takes focus) with a new-tab sign-in link. Content and ETag kept. The next successful Save clears it. |
| Stale | 412 | Content kept. A minimal alert that names the reason ("Not saved: this project changed since you opened it." and similar). No retry, no resolution UI (8.5). |
| Leave in app | Projects link, Sign out, list link while unsaved | Modal [Stay on page] / [Leave and lose changes]. Focus starts on Stay. Esc stays. |
| Leave the page | reload, close, typed URL while unsaved | Native `beforeunload` warning. |
| Back/Forward | history traversal while unsaved | The same leave dialog; Stay keeps the editor and its content (D10). |

</frozen-after-approval>

## Code Map

- `apps/cms/lib/api.ts`: add `PUT`, request headers (`If-Match`), and a result that exposes the response `etag` plus `invalid{errors}` (422), `stale{reason}` (412) and `not_found`. Keep `unauthenticated` and `unavailable` as they are.
- `packages/contracts`: `projectSaveSchema`, `projectItemSchema`, `staleWriteProblemSchema` (reasons `saved_elsewhere|published|discarded|unpublished|restored`), `fieldErrorSchema` (`path[]`, Zod `message`, no codes), `PROJECT_FIELDS` (kind, localization, publish), `PROJECT_LIMITS`, `richTextSchema` (R1–R6). No contract changes.
- The API's `adapters/http/projects.ts` (POST 201 with Location, ETag and item; GET `:id` with ETag; PUT): **no endpoint is missing.** `savedFrom` is always `null`, and the API never sends `session_expired`.
- `apps/cms/lib/session.tsx` (`justSignedIn`), `components/cms-shell/CmsShell.tsx` (`PageHeading`, nav and Sign out), `components/auth-gate/AuthGate.tsx` (the `document.title` effect is removed), `app/layout.tsx` and the pages' `metadata` (titles), `lib/copy.ts`, `lib/content-states.ts` (`CONTENT_STATE_TEXT`), `components/state-chip`, `project-list` (titles become links; [New project]), `styles/_cms.scss`.
- `apps/api/src/adapters/http/cms-static.ts` already serves `.ico` and `.svg`. `apps/site/app/favicon.ico` is the "MC signal plate" mark (16/32/48), and `e2e/site/pages.spec.ts:46` is its test pattern.
- `apps/api/src/testing/test-app.ts:213` has CSRF-free `/__test/api/projects` routes (create, PUT) for seeding and for a concurrent "saved elsewhere" Save. `e2e-server.ts` handles `--seed` and the code probes. The expiry test signs out its own session through `POST /api/auth/sign-out` (no cookie cache, so the next call gets a 401).
- `e2e/cms/projects.spec.ts:48,57` asserts exact row and `<time>` counts on the seeded server, so the editor suite must not share that server.
- Flaky tests (cause established from the code):
  - `adapters/http/project-pending-changes.integration.test.ts:539`: `randomUUID().split("-")` can repeat a 4-hex segment (about 1 run in 1,600), which the case-insensitive uniqueness rule refuses with a 422.
  - `cli/owner-admin.integration.test.ts:374`: `create()` enrols with the code for offset +1 (`owner-fixture.ts:70`). The claim lasts 150 s (`totp-claim.ts:20`). When a step boundary passes during the test, the offset-0 sign-in sends the claimed code and gets a 401. Precedent: lines 447 and 474, and the used-code set in `e2e-server.ts`.

## Tasks & Acceptance

**Execution:**
- [ ] Commit 1, docs only: the existing 8.1 closure and the `deferred-work.md` diff. **Deferred:** do not commit during Build; leave both files exactly as they are (the Owner commits after the D7 review).
- [x] `apps/cms/lib/api.ts` (+ tests): add the PUT, If-Match and ETag handling, and the new result kinds.
- [x] `apps/cms/lib/project-form.ts` (+ tests): convert between the item and the form model.
  - Rich text: one line per paragraph, and an empty line becomes an empty paragraph. A field the Owner has not changed is sent exactly as loaded (D13). An edited blank field omits its locale key.
  - Technologies: one per line, trimmed, blank lines dropped; this applies to edited values only.
  - Round-trip unit tests: empty paragraphs (leading, trailing, consecutive), a doc that is one empty paragraph, non-BMP and RTL text, `uk` without `en`, and the paragraph and character limits. Each loads, saves unchanged and compares deep-equal. Also: the period with an Ongoing option, the evidence label, NDA sensitivity, client validation through `projectSaveSchema`, mapping of issues and server paths to field ids with CMS messages by issue kind (Draft copy), and the dirty comparison.
- [x] `apps/cms/app/projects/edit/page.tsx` and `components/project-editor/` (`ProjectEditor`, `EditorField`, `LocalePair`, `ErrorSummary`, `EditorActions`, `SessionBanner`, `LeaveDialog`):
  - fields in public-page order (title, summary, role, key outcomes, technologies, period, evidence label, NDA), with EN/УКР pairs side by side from 1100 px;
  - the action bar: top on desktop, bottom below 720 px, holding only Save and the status;
  - one polite status region present from page load;
  - `useSearchParams` inside Suspense.
- [x] `apps/cms/lib/save-flow.ts` (+ tests): the Save state machine.
  - an in-flight guard;
  - the ETag changes only on a confirmed 200/201;
  - dirty is computed against the last confirmed snapshot;
  - reconciliation after an unknown outcome (Design Notes), as pure functions over injected fetch results.
- [x] `apps/cms/lib/unsaved-guard.tsx`: a context that the shell's links, the list links and Sign out consult. It installs `beforeunload` while the form is dirty and renders `LeaveDialog` (native `<dialog>`, which makes the background inert).
  - Back/Forward (D10): while dirty, a history sentinel entry, with `popstate` opening the dialog. Timeboxed to 2 h. If it is not reliable alongside the Next router, set `status: blocked` and report the alternatives; no unguarded fallback.
- [x] `project-list`: rows link to `/projects/edit/?id=`. Add [New project] and "No projects yet." with [New project].
- [x] Focus: `session.tsx` gains `consumeSignInFocus()`, so `PageHeading` takes the post-sign-in focus once. A pathname change after the first render (a client navigation, not a query-only replace) focuses the new H1. Banner and summary focus follow the matrix.
- [x] Title (D8): the layout sets `title: "Portfolio CMS"` with no template; the per-page `metadata` titles and AuthGate's `document.title` effect are removed. The editor sets "• Portfolio CMS" only while dirty and restores the title when it is clean or unmounts. No timers.
- [x] Favicon: copy the site's MC signal plate (16/32/48, byte-identical) to `apps/cms/app/favicon.ico`. No new artwork and no generator.
- [x] Flaky tests:
  - pending-changes: technology names unique by construction (`${n}-${segment}`);
  - owner-admin: first reproduce the failure locally, by waiting for a TOTP step boundary before line 374, and record the result. If it does not reproduce, report it and do not apply the fix as a confirmed one (D15). Then record the enrolment and TOTP codes the fixture has used, and sign in with the first free offset of [0, 1, −1] (a fixture helper). No retry; the guard is kept.
- [x] `playwright.config.ts`, `e2e/support/cms.ts`: a third server `cms-editor` (`--seed empty`, its own database and backup codes) with its own setup state. `e2e/cms/editor*.spec.ts` seeds each Project through `/__test/api/projects`. Expiry tests run serially and use their own sessions; budget at most 7 of the 10 backup codes, recorded in the notes.
- [x] `docs/staging-checklist.md`: a pending M3 row, "Editor Save, validation, leave warning and expiry on the real origin" (Owner).

**Acceptance Criteria:**
- Given a new Project, when the Owner fills the title and Saves, then the list shows it, and a reload of `?id=` shows the saved values in both locales.
- Given each matrix row, then the behaviour shown happens on the production export, and the entered content stays byte-identical after every failure.
- Given an expired session and unsaved edits, when the Owner signs in in a new tab and returns to Save, then the PUT carries the original If-Match and succeeds. If another client saved in between, the 412 alert shows instead and the content is kept.
- Given sign-in on the list, then the H1 takes focus once. A later navigation to the editor and back focuses each new H1, never because of the sign-in.
- Given a create whose response is lost (Playwright `route.fetch()` reaches the real API, then `route.abort()`), when the Owner chooses [Try again], then exactly one Project exists, the editor holds its id and ETag, and the status reads "Saved HH:MM". Given the same for a PUT, then no false conflict appears.
- Given a create aborted before it reaches the API, when the Owner chooses [Try again], then no POST is sent, the unresolved-create alert shows and the content is kept; only [Create as a new project] sends a new POST. Guarantee: no Create is ever repeated automatically or by reconciliation, so each POST follows an explicit Owner action; exactly-once creation is not claimed.
- Given a seeded Project with multi-paragraph and empty-paragraph content in both locales, when the Owner changes only the title and Saves, then every other stored field is deep-equal to the seed (read through `/__test/api/projects`).
- Given unsaved edits, when the Owner presses browser Back and chooses Stay, then the URL, the content and the dirty state are unchanged. Leave goes back without a second prompt.
- Given direct entry, reload, sign-in, sign-out and `/` → `/projects/`, then the exported and live title is "Portfolio CMS" with no change in between (a MutationObserver on `<title>`). The only exception is "• Portfolio CMS" while the editor is dirty, cleared on a confirmed Save. `/favicon.ico` is served, linked and decoded with no CSP violation.
- Given the editor's states (filled, one error, summary, failure, banner, 412 alert, dialog), then axe finds no serious or critical violation, nothing scrolls sideways at 320 px, and no CSP violation is recorded.
- Given `pnpm check:bundle`, then no CMS code appears in `apps/site`. Both integration tests pass with their assertions unchanged.

## Design Notes

- **Create on first Save, not on click.** Creating on click would leave empty Drafts behind, and only 12.1 can delete them.
- **Spec conflicts resolved:**
  - Expiry is a banner (S:111, E:428), not a dialog (stale E:308).
  - The Owner clicks Save after signing in again (FR-27, A:297). The automatic retry in E:418 is stale.
  - The banner uses DESIGN.md's warning edge.
  - Banner copy is E:230: "Your session has expired. Your edits on this page are kept. Sign in again in a new tab, then Save.", with a link "Sign in (opens in a new tab)" to `/`.
- **The 412 in 8.3** is only what the ticket's verify line needs ("shows the conflict"). 8.5 replaces it.
- **Reconciliation after an unknown outcome (D12).** The API has no idempotency key, so the editor checks before it repeats anything.
  - **Create:** before a POST it reads the list's ids, as a snapshot; if that read fails, nothing is sent. On [Try again] after an unknown outcome it reads the list again and never sends a POST.
    - Exactly one new id whose GET body and governance deep-equal the payload that was sent: adopt that id and ETag ("Saved HH:MM"). The form keeps any edits made since; they stay dirty.
    - Anything else (no new id, several, or a mismatch), or a failed read: no POST. The unresolved-create alert (matrix) keeps the content; [Check again] repeats the reconciliation, and [Create as a new project] takes a fresh snapshot and POSTs (Owner clarification: absence is not proof).
  - **PUT:** the retry reuses the same If-Match and sends the current form. A 412 `saved_elsewhere` then triggers a GET. If its content deep-equals the payload of the unknown-outcome PUT, adopt its ETag and make it the confirmed snapshot; the form keeps newer local edits, which stay dirty. Any other 412 reason or content shows the 412 alert. The If-Match is never replaced except by a confirmed response or this exact match, so a remote change is never overwritten.
  - **Known outcomes are never reconciled:** 401, 403, 422, 428 and 503 `lock_timeout` write nothing.

## Verification

**Commands:**
- While iterating: `pnpm --filter @portfolio/cms build && pnpm exec playwright test --project=cms-chromium` (PostgreSQL 18 and `TEST_DATABASE_ADMIN_URL`; `build:e2e` after API test changes). Expect it to pass.
- Once stable: the full CLAUDE.md gate in CI order, with `test:integration` on PostgreSQL 18 and on 17. Expect every step to pass, then run the two fixed files 20 times each. Expect no failure.

**Manual checks:**
- One Chromium launch at 1280×800 and 360×740, plus a 320 px reflow shot of each editor state in the matrix.
- The Admin link: build the site with `SITE_CMS_URL` set to the local CMS, open the link in a new tab, and check the title and favicon.
- Then the Owner's interactive local review (D7) before any commit.

## Implementation Notes

Build, 2026-12-15 (uncommitted on `story/8-3-project-editor-save`; the 8.1 closure and `deferred-work.md` diffs are untouched for the Owner's first commit).

**Routine decisions (no Owner decision needed; Draft copy for the D7 review where marked):**
- `lib/api.ts`: besides `invalid`, `stale` and `not_found`, a `rejected{status}` kind for every other valid problem document (403, 409, 428, 429 handled as before, the 503 `lock_timeout`): the API refused and wrote nothing. A 500 `internal_error`, a 502, any non-problem error body, a failed fetch and an invalid 2xx body stay `unavailable`, which for a write means "outcome unknown". `ok` carries the response `ETag`. Existing callers treat every non-`ok` kind as before.
- Form model (`lib/project-form.ts`): the units sent "as loaded" when unchanged are each locale of a localized field, the technologies, the period (all five inputs), the Evidence Label and the NDA flag. An edited field whose text is only whitespace is blank and omits its locale key (a stored locale map stays a map, possibly `{}`). Rich-text conversion is lossless for every R1–R6 doc, so even an edited field shows exactly what will be stored.
- Period: start month (select) and year, an "Ongoing" checkbox (hides the end), end month and year. One CMS-only rule beyond the save schema: a period with a start, not Ongoing and no end is refused with "Enter the end month and year, or choose Ongoing." (Draft copy), so the stored meaning (no end = ongoing) is never chosen by accident. Evidence Label: a select ("Not chosen yet" / Commercial / Personal). NDA: a checkbox; while Commercial, the EXPERIENCE.md lock text instead, and Commercial always sends `ndaSensitive: true`.
- Save of a clean form sends nothing (an identical PUT would turn a Published item into Published with Pending Changes); a new, empty form is not created.
- After a confirmed Save an input still holding what was sent shows the stored value, and an input changed meanwhile keeps the newer edit and stays dirty (`mergeAfterSave`).
- The PUT reconciliation keeps every payload sent with the same If-Match whose outcome is unknown and adopts the stored content only on an exact match with one of them; the create reconciliation keeps the payload and the pre-POST id snapshot. Save, [Try again] and [Check again] after an unknown create all reconcile; only [Create as a new project] POSTs (after a fresh snapshot).
- Action bar in normal flow (not sticky), placed by `matchMedia` at the top from 720 px and at the bottom below, so DOM order follows the visual order; the status `<p role="status">` in it is the editor's one polite region. Save alerts sit next to the bar; the session banner, the 412 alert and the error summary at the top.
- The nav's Projects item is `aria-current="true"` on the editor (its section), `"page"` on the list.
- Draft copy: H1 "New project" / "Edit project" (while loading) / the stored English title or "Untitled project"; "Loading project…", "Could not load this project.", "Project not found." + "Back to projects"; the 412 alert "Not saved: this project changed since you opened it. It was ‹saved elsewhere / published / …› at HH:MM. Your edits are still here."; the gone alert; the unresolved-create alert "Could not confirm whether this project was created. Your changes are still here. Check the Projects list before you create it again." with "Projects (opens in a new tab)", [Check again], [Create as a new project]; the leave dialog title "Leave without saving?" and body "Your unsaved changes on this page will be lost."; hints and validation messages in `project-form.ts`.
- The staging-checklist row is named "Editor Save on the real origin" (the table's check column fits it without re-padding every row); its pass condition covers Save, validation, the leave warning and expiry.
- `PageHeading` focus: a module-level "last heading path" decides a client navigation (pathname changed since the last heading), so a query-only replace and the first page of a load never move focus; `consumeSignInFocus()` replaces the `justSignedIn` state flag.

**Back/Forward (D10):** implemented within the timebox (about 1 h), no fallback needed. While unsaved, a sentinel history entry (the editor's own URL and Next.js's own history state, so the router ignores it) sits on the editor's entry; a capture-phase `popstate` listener stops the router, restores the editor's URL with a new sentinel and opens the leave dialog. Stay keeps URL, content and dirty state; Leave goes on with `history.go(-2)` (or `-1` when the browser skipped the editor's entry) without a second prompt. When clean, a Back from a leftover sentinel passes through the editor's entry, and in-app links replace it. Verified by the Chromium e2e specs, and once by hand (scratch script, not a suite) in Firefox and WebKit: Back opens the dialog, Stay keeps the edit, Leave reaches the list.

**Browser tests:** a third server `cms-editor` (`localhost:3103`, `--seed empty`); projects `cms-editor-setup` → `cms-editor` (`editor.spec.ts`, parallel, each test seeds its own Project) → `cms-editor-serial` (`editor-serial.spec.ts`: expiry with own sessions, the create reconciliation, which needs no concurrent create, focus and the title over a session). `cms-chromium` ignores the editor files. Backup codes on the editor server: 1 (setup) + 5 (serial) of 10. The 8.1 title assertions now expect "Portfolio CMS" (D8).

**Flaky tests (D15):** `project-pending-changes`: technology names `${n}-${segment}`. `owner-admin`: reproduced first by waiting for the next TOTP step boundary before the offset-0 sign-in (`sign-in failed: 401`, 2026-12-15); then the fixture's `unusedCode(uri, used)` (first free offset of [0, 1, −1]) with the enrolment's and each sign-in's codes recorded; the same forced boundary then passes. Replay guard, rate limiter and assertions unchanged; no retries.

**Review patches (Quick lens, iteration 0):** Back → Leave with no earlier history entry now falls back to the Projects list (a one-shot `popstate`/`pagehide`/`beforeunload` check, 500 ms), so the guard is never left released on a mounted editor; a [Create as a new project] that ends before its POST, or whose POST is refused, keeps the unresolved create; the Ongoing checkbox gained `aria-describedby`; a comment, a README sentence and a Draft-copy label were corrected. New tests: one Chromium e2e (the editor as the tab's first entry) and one `save-flow` unit case.

**Verification (final tree, after the review patches, 2026-12-15):** the full CLAUDE.md gate in CI order passed in one run: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,032), `test:integration` on PostgreSQL 18 and 17 (591 each), `test:build` (9), `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory; the 5 existing dev-only review findings), `check:bundle` (no CMS code in `apps/site`), `test:e2e` on PostgreSQL 18 (328 passed). The two fixed integration files, 20 runs on PostgreSQL 18: 20/20 passed.

**Known limitation for the D7 review:** after a create, Back (after an in-app leave) or Forward can reach the editor's original `/projects/edit/` entry, a blank New-project form; nothing is lost (review finding 3).

## Owner Checkpoint (2026-12-15)

- **Accepted as the stable functional baseline** after the Owner's interactive local review: create, edit and Save; client validation (including the CMS-only period rule: a start with no end and not Ongoing is refused); the alert copy (412 by reason, Save failure, unresolved create, leave dialog, all still Draft copy for Launch); session-expiry recovery; the leave protections; the title, favicon and focus follow-ups; the two integration-test fixes; and the verification recorded under Implementation Notes.
- **Accepted limitation:** after a create, browser Back (after an in-app leave) or Forward can reach the editor's original `/projects/edit/` entry, a blank New-project form; nothing is lost.
- **Committed on `story/8-3-project-editor-save`** (pushed, no PR): d66e426 (8.1 closure), 52921ae (integration-test fixes), bc196c9 (the editor), then this plan. The full gate recorded under Implementation Notes ran on exactly that code; only this plan changed afterwards.
- **Pending:** the Editor UX Upgrade below and the Owner's final visual and UX approval. The story stays `built`, not `done`; no PR until both are complete.

## Final Owner Approval (2026-12-15)

- **Approved:** the complete Editor UX Upgrade and the three final targeted changes (inline-code styling, toolbar tooltips, request-size validation), after the Owner's local interactive review. Two later fixes, approved during that review, are included: the language switch's diagonal edges and the load-time layout shift. Further visual refinement is deferred to the project-wide polish.
- **The Owner authorized the remaining flow** without intermediate checkpoints: commit, push, PR, monitor CI, a merge-commit merge pinned to the verified head, the post-merge `main` pipeline and deployment, focused staging checks, branch clean-up and closure, each subject to every required check passing.
- **Evidence kinds, kept apart:**
  - *Owner local interactive verification:* the review server on real PostgreSQL 18 with synthetic data.
  - *Automated tests:* the local gates recorded under the UX implementation notes, then PR and `main` CI.
  - *Staging:* observed after deployment, recorded at closure.
  - The light-theme images applied DESIGN.md's light values to the dark-only build. They are an emulation, not evidence of an implemented light theme (a Professional Launch item).
- **Fixes after the last full gate:** the language switch's edges (CSS only) and the editors created in their first render (no layout shift on load). For these, `format:check`, `lint`, `typecheck`, `test` (2,165) and the CMS editor Playwright projects (39, including a new load-shift test) passed. The full gate runs again in PR and `main` CI.

## Closure (2026-12-15)

`done` under the Owner's approval of the full remaining flow, with every required check passed.
- **Commits** on `story/8-3-project-editor-save`:
  - d66e426, 52921ae, bc196c9, b636b82: the baseline;
  - 0b2825e: the UX upgrade;
  - 3a4867e: the decisions and the approval;
  - e39021b: the test fix.
- **PR #54**, merged as **6f45a5b**, pinned to the verified head e39021b.
  - PR run 49634314263 passed all 10 required checks.
  - The first PR run (49632856066, head 3a4867e) failed one Chromium test: the axe scan in the oversized-payload test timed out on the CI runner. With Owner approval the scan was removed from that test only; the same alert banner stays axe-covered by the failure and conflict tests. No re-run, no timeout change, no production change.
- **`main` run 49637000040** passed all 16 jobs:
  - the full suite;
  - staging image, migrate, deploy and smoke;
  - the site's build-and-verify and deploy.

  It deployed **`portfolio-api-staging-00009-rqr`**, serving 100% of traffic. The site serves content version 0 at 6f45a5b.
- **Observed directly on staging** (credential-free, after the deploy):
  - `/api/health` returns ok;
  - `/`, `/projects/` and `/projects/edit/` return 200 with the full CSP: 6 `sha256-` script hashes, `style-src 'self'`, no `unsafe-*`;
  - their HTML holds no CMS nav and no editor (client-only);
  - signed out, `get-session` returns `null`;
  - `/favicon.ico` returns 200 as `image/x-icon`, byte-identical to the site's MC plate;
  - all 12 assets the editor page references return 200 with `immutable` caching;
  - the deployed JS holds the new editor (Clear formatting, the size message, the chip menu, the month picker, Back to projects), and the CSS holds the ProseMirror rules;
  - the staging site answers unauthenticated requests with Cloudflare Access's login redirect (302).
- **Not observed on staging:**
  - the signed-in editor, and the staging row "Editor Save on the real origin" (M3, the Owner's own account), which stays pending in `docs/staging-checklist.md`;
  - the public rich-text rendering, because staging publishes no Project (content version 0);
  - the rendered Admin link, because the site is behind Access.

  These are covered by the Owner's local interactive review and by the local and CI browser tests (the editor flows, zero CSP violations, the rich-text page specs, the Admin link).
- **Evidence kinds:** staging observations (above); the Owner's local interactive verification (review server, synthetic data); automated tests (local gates and PR and `main` CI). The light-theme images were an emulation with DESIGN.md's light values, not an implemented light theme.
- **Clean-up:**
  - the review server is stopped and its database dropped;
  - the PostgreSQL containers and the scratch credential helpers are removed;
  - the review-screenshot folder had already been removed outside the session;
  - local `main` is synced to 6f45a5b, and the merged branch is deleted locally and on the remote.

## Continuation: Editor UX Upgrade (Owner-approved 2026-12-15, same plan and branch)

Owner-requested for the next session. These supersede the "no new dependencies / no rich-text library" boundary for exactly these items (Owner, 2026-12-15); each dependency stays CMS-only (`pnpm check:bundle`) and must work under the unchanged CSP (no `unsafe-inline`; check each library's injected styles).

1. **RichTextEditor (Tiptap)** for Summary, Role and Key outcomes. First review the rich-text contracts (`richTextSchema`, R1–R6, `RICH_TEXT_LIMITS`), the server validation and the public renderer, then limit the formatting to what all three support. Untouched fields must still be sent exactly as loaded (D13), with the round-trip and database-level tests kept.
2. **Technologies chips input:** add, remove, duplicate prevention (case-insensitive, as the API rule), accessible drag-and-drop reordering with a keyboard alternative (prefer dnd kit), and the order persisted.
3. **Custom accessible Select** (prefer Radix UI Select) for the month and Evidence Label selects.
4. **MonthYearPicker:** one combined control each for start and end, with Ongoing; the existing period validation and messages stay.
5. **Checkbox** styled per DESIGN.md `checkbox` (22 px box, 2 px `line-strong` edge, full-row 44 px target).
6. **Localized fields full width** with an independent EN / УКР switch per field. Both languages' content, validation errors and dirty state survive switching; an error in the hidden language stays discoverable (summary links switch to it); `lang="uk"` on the Ukrainian input only; "Ukrainian missing" stays visible.
7. **Compact sticky mobile Save bar** (< 720 px) within the sticky-chrome budget, never obscuring the focused control or its error, not sticky on touch while a text field has focus, with accessible error feedback (see item 9).
8. **Editor Back button** (Owner, 2026-12-15): an explicit Back near the top of the editor, above or beside the H1, going to `/projects/`; it goes through the same unsaved-changes protection as every other way out (the leave dialog while unsaved); a real link, keyboard accessible, a 44 px target, clear on desktop and mobile.
9. **Save action redesign** (Owner, 2026-12-15): replace the oversized framed Save block with a compact action area. Desktop: a top action row integrated with the H1 and the state, holding Save (the signal primary while unsaved) and a compact save status, dirty state and validation feedback. Mobile: the sticky bar of item 7. Lighter and more polished, still one primary action, with the polite status region and the alert semantics unchanged.

**UX-upgrade Owner decisions (2026-12-15, after the compatibility assessment):**
- **D17 Rich-text scope: the full AD-18 set.** Paragraphs, subheadings (H2/H3 in the editor, rendered `<h3>`/`<h4>` under the field's `<h2>`), bold, italic, inline code, bulleted and numbered lists (at most 2 levels), links (`https:` and `mailto:` only, with the render-time scheme recheck from `deferred-work.md`), code blocks (LF allowed only inside a code block, the one R6 exception), clear formatting, undo/redo. Not included: underline, strikethrough, blockquote (outside AD-18's node list). Contracts, API validation (through the contracts) and the public renderer change; no data migration (every stored doc stays valid).
- **D18 Select library: Ariakit** (`@ariakit/react`, MIT) for the Select, the MonthYearPicker popover and the toolbar's roving focus. Radix Select is rejected because it injects `<style>` elements (`react-remove-scroll`, the Viewport's inline style) that `style-src 'self'` blocks, and Base UI Select does the same; a CSP hash would loosen D5 and cannot cover the dynamic style.
- **D19 AD-18 editor direction:** Tiptap, behind a validating identity converter to the editor-independent stored schema, is the CMS rich-text editor for every rich-text field; story 14.1 reuses it instead of the Markdown subset.

**Must not regress:** D11 data safety (content kept on every failure, dirty clears only on a confirmed Save), If-Match semantics, create and PUT reconciliation (Build-start clarifications), session-expiry recovery, the leave dialog, `beforeunload` and Back/Forward guard, the D8 title, focus rules, axe/reflow/CSP checks and every existing test. Verification: the full gate, new unit and Chromium tests for each control, screenshots at 1280×800, 360×740 and 320, then the Owner's final review (D7).

## UX Upgrade Implementation Notes

Build, 2026-12-15 (uncommitted on `story/8-3-project-editor-save`, on top of b636b82).

**Contract (D17):** `packages/contracts/src/rich-text.ts` adds `heading` (2|3), `bulletList`/`orderedList`/`listItem` (two levels, written out without recursion), `codeBlock`, and the marks `link`/`bold`/`italic`/`code`, with rules R1–R9 (AD-18 records them). `RICH_TEXT_LIMITS.maxParagraphs` becomes `maxBlocks` (still 200 text blocks, now counted inside lists and code blocks too). `isAllowedLinkHref` is environment-free (no `URL`; an explicit authority check) and shared by Save validation and the public renderer. `safeTextSchema` gains `allowLineFeed` (code blocks only). The doc-level checks traverse defensively, because they also see input that already failed its shape. No data migration: every R1–R6 doc stays valid.

**Editor ↔ contract identity:** Tiptap 3.35.2 with only the extensions used, attribute overrides (`codeBlock` and `orderedList` none, `link` only `href`), `ListItem` content `paragraph (paragraph | bulletList | orderedList)*`, a `filterTransaction` refusing a third list level, no Tab bindings (Mod-]/Mod-[ and the toolbar nest), Shift+Enter = Enter (no hard break). `rich-text-extensions.test.ts` proves in Node that every canonical doc round-trips exactly through the editor schema, that the mark order is the contract's (link, bold, italic, code), and that the editor accepts exactly the mark sets the contract accepts. The form holds the doc itself (no conversion); D13's "untouched is sent as loaded" stays.

**Routine decisions (Draft copy for the Owner's review where marked):**
- Ariakit components render in place (`portal={false}`). Their portal's focus-trap sentinels are focusable `aria-hidden` spans (axe `aria-hidden-focus`). In place, a popover follows its trigger in the tab order; a frame that holds one rises (`z-index`) while it is open.
- Pasted HTML is stripped of scripts, styles, media and handlers before ProseMirror parses it (`sanitizePastedHtml`). ProseMirror parses in a detached document that inherits the CSP. The CSP already blocked the pasted `onerror` and inline style, but each Word or web paste would raise violation reports. Pasted and dropped text also loses the characters the contract forbids. Typed text is never rewritten.
- Each locale's control is named "‹Field› EN" / "‹Field› УКР" by its own visually hidden label. Both locales' editors stay mounted (the hidden one `hidden`), so value, caret and undo history survive switching. The per-field locale state is not part of the form, so it never touches dirty state or requests.
- An error in the hidden locale shows under the field ("Ukrainian: …" with [Show Ukrainian]) and on its switch button ("УКР, has an error"). Summary links and the single-error focus switch the locale first.
- Rich-text toolbar (Draft names): H2 heading, H3 heading, Bold, Italic, Inline code, Link, Bulleted list, Numbered list, Indent/Outdent list item, Code block, Clear formatting, Undo, Redo. One tab stop with roving arrows, `aria-pressed` on toggles, unavailable tools `aria-disabled`, wraps onto rows at 320. The link popover (Mod+K) refuses an address outside R9 with "Links must start with https:// or mailto: and contain no spaces." (Draft).
- Technologies: chips with stable ids (`technology-N`, never sent). Dragging uses dnd kit (mouse, or touch after a 200 ms press), with no transition (M0). The chip's name opens a menu (Move to start / earlier / later / to end): the keyboard, screen-reader and single-pointer path (WCAG 2.5.7). Focus stays on the moved chip, and after a remove goes to the next chip. Duplicates (ignoring case), over-length and a full list are refused at Add with Draft copy.
- Period: two MonthYearPickers (month grid with wrapping arrows, a 12-year grid for jumps, Clear) and the Checkbox "Ongoing". While Ongoing is on, the end shows as status text ("Ongoing: no end date.", plus "‹Month Year› is kept here but not saved while Ongoing is on." when one was entered), never as a disabled control (DESIGN.md). The approved period message is unchanged; a start is required when an end or Ongoing is set ("Choose the start month and year.", Draft).
- Action bar: desktop is a slim strip under the header, sticky at the top. Below 720 px it is a compact bar sticky at the bottom with the safe-area inset. It is sticky only while its measured height fits 25% of the viewport, and not on touch while a text field has focus (`:has()`). Its measured height becomes `scroll-padding`, so keyboard focus is never under it. [Show message] (Draft) appears while a Save message is showing and focuses it; the status region and the alert semantics are unchanged.
- Back to projects: a `data` link with a left arrow above the H1 in every state, through the same leave guard; the not-found body link is dropped (the header link replaces it).
- After review, the toolbar also shows before the editor's first transaction (`useEditorState` has no snapshot until then).
- The public renderer (D17) renders stored levels 2/3 as `<h3>`/`<h4>` under the field's `<h2>` (`headingLevel`). Code blocks wrap rather than scroll: the shared reflow check counts text scrolled inside a `pre` as leaving the viewport.

**Owner review round (2026-12-15): interactive review passed, three targeted changes:**
- **Inline code in the editor:** code-mono at 0.9em on `band` with a `line-strong` hairline and a 5px cut on the top-left and bottom-right corners, padded 0.1em × 0.4em. The edge and the cuts are background layers per line fragment: a first `clip-path` version cut away the second line of a wrapped code span, caught on the screenshot and replaced. The edge is 4.06:1 against the editor surface and the text 13.6:1 on the fill. Code blocks are unchanged.
- **Toolbar tooltips:** Ariakit Tooltip, already a dependency, on every action, on hover and on keyboard focus, closed with Escape, rendered in place. Each shows the name, the shortcut where one exists, and an explanation for Clear formatting, Indent and Code block (Draft copy). Assistive tech gets the same through `aria-describedby` on a hidden copy, because Ariakit's anchor only labels. The native `title`s are removed.
- **Request size:**
  - `REQUEST_BODY_LIMIT_BYTES` (1 MiB, Fastify's default) lives in the contracts and is set explicitly as the API's `bodyLimit`; nothing is raised.
  - Save measures the exact UTF-8 JSON body (`jsonBodyBytes`) after validation and sends nothing over the limit. A 413 from the API (`payload_too_large`) or from anything in front of it is a new `too_large` result.
  - Both show "Not saved: this project is too large to save at once (N KB; the limit is 1,024 KB). Shorten the longest texts or remove some links or formatting, then Save again. Your changes are still here." (Draft copy). The alert takes focus, and Show message reaches it.
  - It is a known no-write outcome: content, dirty state, the If-Match and an unresolved create stay as they were. No node-count limit is added.
- **Light theme:** not implemented before Launch. The public renderer uses role tokens only. With DESIGN.md's light values applied to the real page: ink 14.7:1, ink-muted 7.0:1, links 6.0:1 (5.5:1 on the sheen stop), code 16.6:1 (`16-public-rich-text-light-emulated-*.png`).

**Verification, Owner review round (final tree):**
- The full CI-order gate passed after the size and tooltip changes: 2,165 unit tests, 591 integration tests on each of PostgreSQL 18 and 17, 9 build tests, build, tokens, workflows, the audit and the bundle check; `test:e2e` passed 346 after the tooltip spec targeted the open tooltip (it had matched a closing one under load; 8 parallel repeats passed).
- After the last change (inline-code CSS only), these passed: `format:check`, `lint`, `typecheck`, `test` (2,165), `check:bundle`, and the CMS Playwright projects (65).

**Verification (earlier UX build, 2026-12-15):**
- The full CLAUDE.md gate in CI order passed in one run after the review patches: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,153), `test:integration` on PostgreSQL 18 and 17 (591 each), `test:build` (9), `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory; the 5 existing review findings), `check:bundle` (no CMS module in `apps/site`), `test:e2e` (344).
- The one later change (the initial toolbar state, plus one spec's viewport) is CMS-only. After it, these passed: `format:check`, `lint`, `typecheck`, `test` (2,153), `build`, `check:bundle`, and the CMS Playwright projects (63, including 12 new control specs).
- Screenshots: `~/Desktop/story-8-3-ux-review/` from the shipped build. No CSP violation, no page error, 0 px horizontal overflow at 320.

## Plan Change Log

- 2026-12-15, Build start (Owner renegotiation): recorded the Build-start clarifications. D12's matrix rows, the unknown-create AC and the reconciliation note now say that an empty list diff never triggers a Create, that a new POST after an unresolved create needs the Owner's explicit [Create as a new project], and that exactly-once creation is not claimed. The PUT reconciliation compares against the unknown-outcome payload and keeps newer local edits dirty. Commit 1 stays uncommitted: the Owner asked to stop before any commit.
- 2026-12-15, checkpoint: the Owner accepted the functional baseline (Owner Checkpoint) and added the Editor UX Upgrade (items 1–9, including the Back button and the Save action redesign) as this plan's continuation; status stays `built` pending that work and the final visual and UX approval.
- 2026-12-15, UX upgrade checkpoint: the compatibility assessment found that none of the requested formatting fitted R1–R6. The Owner chose the full AD-18 set (D17), Ariakit over Radix Select because of the CSP (D18), and Tiptap as the CMS editor for all rich text (D19). AD-18, the Stack table, SP-F4's gate row, EXPERIENCE.md and the deferred link-recheck item were amended accordingly. Implemented under "UX Upgrade Implementation Notes"; status stays `built` until the Owner's final visual and interactive approval.

## Review Triage Log

Quick lens, iteration 0 (2026-12-15).

| # | Location | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | `apps/cms/lib/unsaved-guard.tsx` leave / popstate | Back → Leave when the editor's entry has no earlier entry (new tab, or the editor at index 0) does nothing, and `released` stays set: the guard is off for the rest of the editor's life | high | History `[E, S2]` after `pushSentinel`; `go(-2)` is out of range, the action returns `undefined`, only unmount resets `released`, so `isDirty()`, `beforeunload` and the link/Sign-out prompts all stop | patch |
| 2 | `apps/cms/lib/save-flow.ts` `runSave` create-new; `ProjectEditor.tsx` `apply` invalid | A [Create as a new project] that ends before its POST (client invalid, failed snapshot, 401 on the snapshot) returns `unknown: null`, so the unresolved create is forgotten and the next Save POSTs | medium | `pending` is `null` in create-new mode; `create()` returns `unknown: null` on snapshot failure; `apply` stores it and the invalid branch clears the unresolved alert; breaks the Build-start clarification | patch |
| 3 | `ProjectEditor.tsx` create `router.replace`; `unsaved-guard.tsx` `onLinkClick` | After a create, a nav-link leave replaces the post-create entry, so browser Back shows the blank `/projects/edit/` entry | low | Real (`[L, E, ?id=N]` → `[L, E, L2]`); no data at risk, the Project is in the list; the fix needs history-state coordination with Next.js's own replace, more than a direct correction, and the path (create, in-app leave, then browser Back) is rare for a single Owner | reject (reported to the Owner with the implementer's Forward edge case) |
| 4 | `ProjectEditor.tsx` Period "Ongoing" checkbox | No `aria-describedby` to the period's requirement/tier and hint | low | The other period inputs pass `describedBy={group}`; the checkbox has none; Boundaries require it | patch |
| 5 | `ProjectEditor.tsx` `staleMessage` | 412 copy is not EXPERIENCE.md's per-reason conflict text | false | The frozen matrix sets the 8.3 alert ("Not saved: this project changed since you opened it." and similar); EXPERIENCE's strings are the 8.5 banner with a "‹where›" 8.3 cannot fill; the code marks it Draft copy for D7 | reject |
| 6 | `e2e/cms/editor*.spec.ts` | Server 422 and the 5xx/503/428/invalid-body variants are not exercised in the browser | false | Every matrix row has a browser scenario on the export (client 422, aborted request, real 412, …); variants reduce to the same outcome and are unit-tested in `api.test.ts` and `save-flow.test.ts`, per CLAUDE.md "a higher layer tests only what the lower one cannot" | reject |
| 7 | `e2e/cms/editor.setup.ts:2-3` | Comment names `editor-session.spec.ts`; the file is `editor-serial.spec.ts` | low | Direct correction | patch |
| 8 | `README.md` Coverage matrix | Still says the only interception is aborted requests | low | The editor specs also hold requests and use `route.fetch()` then abort | patch |
| 9 | `apps/cms/components/project-list/ProjectList.tsx` `LIST_COPY` | "New project" sits under an "Owner-approved copy" label but is Draft copy | low | EXPERIENCE.md Draft copy table, "Empty CMS list" | patch |

Quick lens, UX upgrade (2026-12-15, an independent reviewer on the uncommitted tree).

| # | Location | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| U1 | `rich-text-extensions.ts` paste clean-up; `RichTextEditor.tsx` Clear formatting | LF reaches paragraph text (clear formatting or a list fallback on a multi-line code block, a paste or drop of code text into a paragraph), so Save refuses it with "Remove the character U+000A" | medium | `setNodeMarkup` and slice replace keep LF (reproduced in Node); content was kept, the error confusing | patch: an `appendTransaction` turns CR/LF outside code blocks into one space (`strayLineBreaks`); unit and Chromium tests |
| U2 | `rich-text.ts` limits; API body limit 1 MiB | A valid doc with thousands of marked text nodes and long hrefs can exceed the request body limit; the 413 shows as "Could not save" | low | Not reachable with paragraph-only text; content is kept | reported to the Owner: a size or node-count limit is an Owner limit decision |
| U3 | `RichTextEditor.tsx` load | A stored doc the editor schema cannot hold would load empty and could be saved over | low | Today's schemas match (round-trip tests); a guard for future drift | patch: `enableContentCheck` + `onContentError` make the field read-only with an alert; untouched, it is sent as stored |
| U4 | `project-form.ts` `mergeAfterSave` | The end kept under Ongoing vanished after Save, contradicting its hint | low | Per-key merge replaced it with the stored null | patch: kept while both forms are Ongoing, and not compared for dirty state then; unit test |
| U5 | `MonthYearPicker.tsx` year pages | After paging, the roving store pointed to a missing year: twelve tab stops | low | Ariakit falls back to all items tabbable | patch: each page has its own store (`key`) |
| U6 | `TechnologiesInput.tsx` | dnd kit announced the chip id | low | Default announcements | patch: announcements with chip names |
| U7 | `RichTextEditor.tsx` Indent | Enabled for a first-level item holding a nested list; the depth filter then refuses | low | `can()` ignores the filter | patch: `canIndent` |
| U8 | `isAllowedLinkHref` | Ports above 65535 accepted; comment overstated the excluded characters | low | No security impact | patch: port ≤ 65535, comment corrected; tests |
