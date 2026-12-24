---
title: 'Unpublish and Delete with verified removal'
type: 'feature'
ticket: '1'
created: '2026-12-24'
status: 'done'
baseline_revision: 'a174baef4f91eab4cbfaa50919456adc69557161'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A published Project can be neither withdrawn nor deleted, so mistakes and synthetic staging content stay public.

**Approach:** Two parts on one branch. **Part A** does not depend on the Cloudflare 500 investigation: the Unpublish transaction, reference protection, guarded Delete, the CMS and their tests. **Part B** does: the removal run and its check from outside. Part B is not designed in detail or built until the rebuild series has a result and the Owner approves its amendment here.

## Boundaries & Constraints

**Always:**
- Removal is verified only when every address answers 404 both plain and with a cache-busting query (D1). A 500, any other 5xx, a timeout or an Access refusal is inconclusive: never "removed". A 200 on either form is reachable.
- A verification belongs to one removal: the item, the `content_version` of its Unpublish and the current `db_epoch`. A result for anything else changes nothing.
- Images another live item uses are never part of a removal, and an Unpublish never touches another item's references.
- Until a check has passed, the CMS says the pages may still be public.
- Unpublish and Delete lock the Project only, and read `content_reference` without locking its sources (AD-5).
- Nothing cascades to other items. A rejected request changes nothing. Nothing is retried automatically.
- Slugs stay reserved forever. Media assets are never deleted. No path, slug or title in a workflow log: the repository is public.

**Never:** Unpublish or Delete for the Profile; the 19.3 drill; a change to Access or retention; a new CI job; a bulk action; the Overview page. Until the series ends and the Owner approves: any push, PR, merge, staging publish, rebuild or cloud change, and any edit to `deploy-site.yml`.

**Owner decisions, 2026-12-24:**
- **D1.** The plain and the cache-busted address must both return 404 before removal is verified.
- **D2.** A previously published Project cannot be deleted until its removal is verified. A never-published Draft can, under the reference guard.
- **D3.** Parts A and B ship in one PR. The full plan length is accepted.
- **D4.** The API checks from outside, after the deployment has succeeded and while the CMS is open. No background worker, no notification infrastructure, no automatic e-mail for a failed check.
- **D5.** The sequence, limits, retries and failure handling of Design Notes "Part B" are approved, with the 180 s wait. Clarified: only trusted server-side logic records a verified removal, never a client's result, address or status; only server-derived addresses on the configured public origin are asked, redirects are not followed; a check starts only after the deployment's deletion and purge succeeded; an inconclusive or prolonged state names its reason and what the Owner must do, and never implies that checks go on by themselves.

## I/O & Edge-Case Matrix

| Scenario | State | Expected |
|---|---|---|
| Unpublish | Published | 200, Unpublished; the live content becomes the Working Copy; live pointer and live media references cleared; `edit_version` and `content_version` +1; one dispatch after the commit |
| Unpublish | Pending Changes | As above, but the saved Working Copy and its `savedAt` are kept |
| Unpublish | Featured by the live Profile | 409 `item_referenced`, naming the Profile |
| Unpublish | Featured only in the Profile's draft | Allowed; Profile Publish then refuses that row, as today |
| Unpublish | Draft or Unpublished | 409 `conflict` |
| Delete | Draft | 204; item, revisions and references gone |
| Delete | Unpublished, removal verified | 204; the slug stays a tombstone |
| Delete | Unpublished, removal not verified or no record of it | 409 `removal_unverified` |
| Delete | Published, with or without Pending Changes | 409 `conflict` |
| Delete | Featured in the Profile's draft or live version | 409 `item_referenced` |
| Either | `If-Match` missing / stale; item gone | 428 / 412 with a reason; 404 |
| Save with an ETag from before an Unpublish | Unpublished | 412 `unpublished` with its time; edits kept |
| Profile Publish races Unpublish | Same Project | One wins, the other is refused; never a live Profile featuring a withdrawn Project |
| Dispatch refused by GitHub | Unpublish committed | 200; "Removal failed — act now" with [Rebuild site] |
| Dispatch outcome unknown | Unpublish committed | 200; "Removal requested" with [Rebuild site] |
| Publish again | Unpublished | Same slug and ADR numbers; the removal record goes; the NDA review applies as today |
| Late result | The Project was published again, or unpublished again, since that run was requested | Ignored: no status changes, a newer removal stays "requested" |
| Shared image | A live item also uses an image of the withdrawn Project | Not checked, still served; removal can be verified |
| Stale edge copy | The plain address still answers 200 | "Removal failed — act now"; a later [Rebuild site] checks again |

</frozen-after-approval>

## Code Map

- `apps/api/src/application/content-lifecycle.ts` -- `lockForWrite`, `latestChange`, `publishItem`, `clearReferences`, `clearAssets`: reuse. `StaleReason` lacks `unpublished`; the contracts and the CMS conflict copy already have it.
- `apps/api/src/application/site-dispatch.ts`, `adapters/http/site.ts`, `domain/visibility.ts` -- one attempt record per site, `dispatchAfterPublish`, a status for live items only. A later dispatch overwrites the attempt, so a removal needs its own row.
- `apps/api/migrations/` -- next is `0016`. `portfolio_api` cannot delete a `content_item`. 0005's CHECK needs `discarded_at` NULL when a Working Copy returns. 0004's foreign key already refuses deleting a referenced item.
- `packages/contracts/src/removal.ts` -- the statuses and labels exist, unused. `site-publication.ts` is strict and lists live items only.
- `apps/cms/components/project-editor/ProjectEditor.tsx`, `ConfirmDialog.tsx`, `lib/publish-flow.ts`, `lib/use-publication.ts` -- the Discard and Publish flows are the pattern for confirmation, lost answers, polling and announcements.
- `profile-featured.integration.test.ts` (`unpublishing()`) and `lifecycle-seed.ts` imitate Unpublish. `lifecycle-schema.integration.test.ts` pins that the migrator can delete a live item.
- Do not change: Publish's order of steps, the export, `nda.ts`, `deploy-site.yml` (Part A).

## Tasks & Acceptance

**Part A — independent of the investigation:**
- [x] `apps/api/migrations/0016_unpublish_delete.sql` -- `content_item.unpublished_at` (the 412 marker, cleared by Save and Publish); table `item_removal`, one row per withdrawn item (withdrawn revision, `content_version`, `requested_at` and the last check); the `db_epoch` of the last dispatch attempt on `site_state`; DELETE on `content_item` for `portfolio_api`, with a trigger that refuses a live item or the Profile for every role -- a grant cannot restrict rows
- [x] `packages/contracts/src/{problem,removal,site-publication}.ts` -- codes `item_referenced` (naming each item) and `removal_unverified`; a `removals` list beside `items`
- [x] `apps/api/src/application/content-lifecycle.ts`, `projects.ts` -- `unpublishItem`, `deleteItem`; the `unpublished` reason; Publish drops the removal row
- [x] `apps/api/src/adapters/http/projects.ts`, `site.ts`, `domain/visibility.ts` -- `POST /projects/:id/unpublish`, `DELETE /projects/:id` (both `owner`); the removal status: `verified` only from a recorded check of the current epoch, which nothing in Part A writes
- [x] `apps/cms` -- "Item actions" at the end of the editor, both confirmations, the blocked dialog with [Open], the removal status in the state block, list and explainer. Unpublish keeps unsaved edits in the form; Delete's confirmation says they are lost and ends on the Projects list
- [x] Tests -- integration: each database row of the matrix, the race both ways, grants and trigger, and an image shared with a live item; unit: status mapping and CMS flows; `e2e/cms/unpublish-delete.spec.ts`: confirmations, blocked dialog, requested and failed statuses, keyboard, axe once per new state
- [x] AD-4, AD-5, AD-7, AD-11, EXPERIENCE.md, `docs/operations.md` -- state what was built; one label ("Removal requested"), no "30 minutes"; a short "Emergency takedown" section as the link target, which 19.3 completes; the limits of verification and the retry (Design Notes)

**Part B — approved 2026-12-24 (D4, D5).** The sequence and its reasons are in Design Notes "Part B".
- [x] `apps/api/migrations/0016_unpublish_delete.sql` (not released, so edited in place) -- `item_removal` gains the last check: its time, its result (`reachable` or `inconclusive`) and the dispatch attempt it followed; `portfolio_api` may update the result, its cause and the attempt, nothing else; the trigger `item_removal_check_guard` sets time and epoch and refuses a result that does not belong to the removal
- [x] `packages/contracts` -- the page data file names of the build in one constant; the removal's `check_due` flag and the reason `check_inconclusive`
- [x] `apps/api/src/application/removal-check.ts`, `adapters/removal-probe.ts` -- the address list, the passes, the rule, and the guarded write: same item and `content_version`, current `db_epoch`, not live, not yet verified, and the attempt read before the check still the last one
- [x] `apps/api/src/adapters/http/site.ts` -- `POST /site/removals/:id/check` (`owner`, CSRF-guarded); one check at a time per item
- [x] `apps/cms` -- sends a due check once by itself, [Check again] after a check that did not pass, and the texts
- [x] Tests without a network -- the rule for each answer (404, 200, 3xx, 403, 500, timeout) in both forms; an image that came back into use; a late result after a republish, a second Unpublish, a newer deployment and a restore; the time limits on a fake clock; a build test that the constant names exactly the files a Project and an ADR page consist of; the CMS states in the browser
- [x] `docs/staging-checklist.md`, AD-11, EXPERIENCE.md, `docs/operations.md`; then, with separate approval, one removal on staging
- `deploy-site.yml` and its tests do not change.

**Acceptance Criteria:**
- Given a Published Project that nothing features, when the Owner confirms Unpublish, then the CMS shows Unpublished and "Removal requested — still publicly reachable", and the next export does not hold the Project.
- Given a Project the live Homepage features, when the Owner tries to unpublish it, then a dialog names the Profile with [Open] and says nothing was changed.
- Given a deleted Project that was once published, when a new one with the same title is published, then its address differs.
- Given any answer but 404 from either form of an address, when a removal is checked, then it is not shown as verified (Part B).
- Given a removal that failed on a cached copy, when that copy is gone and the Owner presses [Rebuild site], then it becomes verified without a new Unpublish (Part B).
- Given a removal whose check found a cached copy, when that copy is gone and the Owner presses [Check again], then it becomes verified without a deployment (Part B).
- Given a Project published again after its Unpublish, when the old run's result arrives, then its status does not change (Part B).
- Given one Unpublish on staging, when its check passes, then every address answers 404 from outside in both forms and `docs/staging-checklist.md` records it (Part B).

## Implementation Notes

**2026-12-24.** Implemented directly, without a subagent. Part A is the commit `3a6c14b`; Part B, the review's fixes and the Owner's refinements are the next one.

- **Who may record a verification.** The API role can write a check's result, cause and attempt. The database sets the time and the epoch and refuses a result for a live item, another attempt than the last one, an earlier removal or epoch, and after a verification. The route reads nothing from the request but the item's id.
- **What makes a check start.** The attempt's run ended in success, which `deploy-site` reaches only after its deletion and purge steps. `deploy-site.yml` is unchanged.
- **An address that answers** ends the check at once. Its second form is still asked: only a 404 past the cache makes it "an old copy".
- **[Check again] when no check can run** answers 409, and the CMS says so.
- **Page data files.** Their names are Next.js's; a build test compares them with a real build.
- **Seeds.** `lifecycle-seed.ts` records the removal of an Unpublished seed, which raises `content_version` once more. Tests that deleted a live item as a shortcut withdraw it first.
- New Playwright project `cms-withdraw`, last on the editor server.
- **Verified locally on the final tree, 2026-12-24** (Node 26.13.0, PostgreSQL 18.6): every step of the gate passes. Unit 3,337, integration 790 (in three shards, each on its own server), build tests 13; browser: Chromium 565 with axe, Firefox and WebKit 114 each (the site's `@cross-engine` tests). The CMS suite runs on Chromium only, so Unpublish, a failed check, [Check again], verified and Delete were also run once by hand-written script on Firefox and WebKit, without a page error.
- **Owner's visual review, passed 2026-12-24,** with three refinements: the Unpublished explanation, a line on cached copies in the Unpublish confirmation, and the removal status of every Unpublished Project in the list. The last was a real gap: the list left out Removed — verified, by an assumption in EXPERIENCE.md, and a status that could not be read.
  Afterwards, targeted: types, lint, format, CMS unit tests (346), the Chromium specs of the list, the shell and Unpublish/Delete (69). The backup and restore rehearsal, due after a new migration, passes (91 checks); its expected last migration is now `0016`.
- **Staging, after the merge:** passed, with the accepted limit on cached copies (see "Closure").

**Owner Learning Summary (AI-generated).**

- **A deployment proves what was uploaded, not what visitors get.** A cache between them can keep serving a removed page. So "removed" needs evidence of its own, gathered from outside, in the plain form a visitor uses.
- **Where you ask from is part of the answer.** On staging the check in Frankfurt found every address gone while Kyiv still served every one of them, because each Cloudflare location keeps its own copies. Both answers were right. A check supports a claim about its place and time, and the wording should not promise more.
- **A cache-busted request answers another question:** whether the site still has the page, not whether a visitor can still get it. Only both forms together tell an old copy from a page that was never removed.
- **Clearing beats checking.** No number of checks removes a copy; a purge does, and only production's own domain has one. That is why 19.3 has to prove the purge.
- **Tie evidence to one event.** Numbers that only rise, one per Unpublish and one per deployment, keep a late answer from being credited to a newer state.
- **Guard the word that unlocks something permanent.** "Verified" allows a Delete that cannot be undone, so both the code and the database decide who may write it.

## Plan Change Log

## Review Triage Log

**Pass 1, 2026-12-24, quick lens, Parts A and B together:** 13 findings; medium 7, low 5, false 1.

| # | Finding | Verdict | Route | Evidence and action |
|---|---|---|---|---|
| 1 | `cached_copy` reported when the cache-busted answer was doubtful or missing | medium | patch | True: every reachable result without a cache-busted 200 became `cached_copy`. Now only a 404 past the cache makes it one; tests added |
| 2 | A 200 does not end the check at once | low | patch | True: the whole pass was asked first. No address is started any more once one answered |
| 3 | Unpublished in another tab: false "Status unavailable", no check sent | medium | patch | True for every reload, Load and Keep over a changed item. The editor reads the statuses once when they do not know its state; browser test added |
| 4 | `stoppedFollowing` shown for a removal that is not concerned | low | patch | True. Decided per removal now |
| 5 | The list, or a page whose last read failed, stops following silently | medium | patch | True. Both say so, and coming back to the page reads again |
| 6 | "Keep the CMS open" is not enough: only three pages, in the foreground | medium | patch | True: polling and checks need a visible page. Texts, runbook, AD-11 and EXPERIENCE.md say foreground and which pages |
| 7 | [Check again] can do nothing without saying so | medium | patch | True when GitHub cannot be read. 409, and the page says that there was no result |
| 8 | Reasons that are not known: a later refused deployment, a restore | medium | patch | True. The texts name the last deployment and the restore, and claim only that nothing has confirmed the removal |
| 9 | [Open] breaks modified clicks | low | patch | True. Only a plain press leaves; browser test added |
| 10 | Removal chip against DESIGN.md | low | patch | True. Colours as designed, one line; DESIGN.md records the one label on two lines |
| 11 | Requirement documents describe the replaced design | medium | patch | True. Both `tickets.toml`, the epic, EXPERIENCE.md and the PRD change log updated |
| 12 | The plan does not match the tree | low | patch | True; recorded here |
| 13 | Staging criterion not met | false | reject | Open by the Owner's order, not a defect |

Mine, found on the screenshots: the squeezed removal chip in the list, and "wait until" for Delete, which implied that something goes on by itself. Both patched.

## Design Notes

- **Sequence.** The epic says 12.1 waits for the 500s. On 2026-12-24 the Owner allowed local planning and independent work before that; Part B still waits.
- **What "verified" means.** The listed addresses answered 404, in both forms, at that time, from the place or places the check ran. It is evidence, not proof that every copy is gone: Cloudflare caches per data centre, so another location can still hold one for up to about 7 days, and browsers, search engines and archives are out of reach. Per-deployment addresses are covered by deletion and Access, not by this check. The CMS text, AD-11 and the runbook say so. Proposed text, for the Owner's approval in review: "Every checked address returned not-found on ‹date time›. Copies cached elsewhere can last up to about 7 days."
- **Evidence for D1, and interim samples.** The stale copy is not only V1's: Story 15.2 (2026-12-23, `docs/staging-checklist.md`) saw it on today's staging, where the plain address of an image no longer published still answered 200 from the cache and the same address with a query answered 404. Interim, from the 500s session on 2026-12-24 (series at 1 of 6): in two of three runs without the wait, old pages were still served 9 to 13 s after the deletion; seen from one network, so not an upper bound. Finished since: see "Investigation closure".
- **When a cached copy fails the check.** The CMS adds, also for approval: "If this is urgent, follow the emergency takedown procedure. Otherwise a cached copy can last up to about 7 days: use Rebuild site to check again." Nothing checks again on its own, so the status stays failed until the Owner does. [Rebuild site] does not clear the cache on `pages.dev`.
- **Why a late result is harmless.** `content_version` only rises, so a second Unpublish always has a higher one than any run requested before it. Publish deletes the row, so a republished Project has nothing to update. A restore changes `db_epoch`: an older verification then counts as "requested", and a run requested before the restore can verify nothing, since the site may have changed after the backup. [Rebuild site] checks again.
- **Part B: the sequence.**
  1. Unpublish commits, then one deployment is requested (Part A).
  2. The run, unchanged: build without the Project, deploy, verify the served version, wait 180 s, delete superseded deployments, purge the zone (production; `pages.dev` has none).
  3. The run succeeds. The API then reports the check as due, and the open CMS requests it once.
  4. The API reads the served version, which must have reached the removal's `content_version`, and checks every address in both forms.
  5. The result is written for exactly this removal.
- **Why the wait stays for a removal.** Skipping it would not remove anything sooner: the site has already switched, deletion does not clear edge copies, and the old deployment is behind Access meanwhile. It would bring the 500s back into the check, and purge while old pages can still be served (up to 43.3 s after the upload in seven sampled deployments), so an old page could be cached again after the purge. In an emergency the takedown procedure starts with Access and does not wait. In production, copies on the custom domain live about three minutes longer.
- **Why this order.** Deletion before purge: nothing can refill the cache from the old deployment. Purge before check: the check sees the final state. Check last, at least 180 s after the switch was seen: it cannot itself put an old page into the cache.
- **The addresses.** For both locales, the Project page and the page of every registered ADR number, each with its four data files, and every width of the withdrawn version's images that no live item uses when the check starts.
- **The rule and the limits.** One request takes at most 5 s, 10 run at once, redirects are not followed, nothing is sent but an anonymous GET. A pass asks every address in both forms. Verified: two passes in a row, 10 s apart, with 404 everywhere. A 200 or a redirect ends the check at once as reachable. Anything else makes the pass inconclusive; at most four passes, 60 s in all (Cloud Run allows 120 s).
- **What each ending means.**

  | Ending | Status | Offered |
  | --- | --- | --- |
  | Two clean passes | Removed — verified ‹date› | Delete |
  | An address answered 200 or redirected | Removal failed — act now, with the note on cached copies | Takedown procedure, [Check again], [Rebuild site] |
  | Inconclusive after 60 s: 500, timeout, Access | Removal requested: "The last check got no clear answer from every address." | [Check again] |
  | The deployment failed or was refused | Removal failed — act now (Part A) | Takedown procedure, [Rebuild site] |
  | The deployment was not started, or its start is unknown | Removal requested (Part A) | [Rebuild site] |
  | The answer to the CMS was lost | The status is read again; nothing is sent twice | as read |

- **Retry.** [Check again] repeats only the check, for a cached copy that may be gone. [Rebuild site] stays for a deployment that failed; when its run succeeds, a check is due again. Nothing repeats by itself after a check that did not pass, and nothing runs in the background. A verified removal is not checked again.
- **Timing.** About five minutes from Unpublish to verified when nothing is queued: a run took 4 min 6 s to 4 min 23 s with the wait, the CMS asks every 15 s, and a check takes 10 s or more.
- **What it still cannot see.** The check asks one Cloudflare location. A visitor near another one can be served a cached copy for up to about 7 days after "verified", and the Owner can too, having just viewed the page. The status text says so.
- **Which references block.** Unpublish: live ones (FR-31). Delete: live and draft ones (AD-4). Settled in story 14.3's plan, so not asked again.
- **The removal row stores a revision, not addresses.** An image can come back into use through another Project; computing the list at check time avoids a check that can never pass.
- **Investigation closure.** Finished 2026-12-24: seven sampled deployments with the wait, 38,216 requests, no error; the Owner keeps the wait for good. It is on `main` since PR #76 (merge `549e646`): AD-12, `deferred-work.md`, both epics, the comments in `deploy-site.yml`. This branch takes in `main` after its first commit and before its own PR. Both change the architecture file, in different places: the closure AD-12, this story AD-4, AD-7 and AD-11.

## Verification

- While building: the affected gate or spec. On the stable tree: the full gate of CLAUDE.md "Local verification", with PostgreSQL 18, once -- expected: all steps pass
- `pnpm test:e2e:cross-engine` -- only if the new dialogs or layout prove engine-sensitive
- Part B, after separate Owner approval -- one Unpublish on staging, recorded in `docs/staging-checklist.md`

## Closure (2026-12-24)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's visual review and merge approval, and the Owner's final staging approval, all on 2026-12-24. Merged as **c912124** (PR #77, merge commit pinned to head e90d72d; commits 3a6c14b for Part A and e90d72d for Part B and the review). Times are UTC.

- **PR checks:** CI run 51479341550 passed on the final head. CI runs no browser or accessibility tests; the local results are under "Implementation Notes".
- **`main` run 51480199971:** every job passed on the first attempt. Migration `0016_unpublish_delete.sql` was applied, the only one. API revision `portfolio-api-staging-00033-47x`; the site was deployed at content version 21, and the superseded deployment deleted 181 s after the last served check. No cloud configuration changed.
- **Verified removal,** with an invented Project, by the Owner from the CMS (details in `docs/staging-checklist.md`):
  - *Removal:* Unpublish, site run 51483851076 with the 180 s wait, then the check, sent by the open CMS. Recorded 4 min 39 s after the Unpublish: 24 addresses, each 404 plain and with a query, twice in a row, asked from Frankfurt.
  - *Kyiv, at the same time:* the same 24 addresses answered 404 with a query and 200 from Cloudflare's cache at the plain address. Not counted as removed.
  - *Shared image:* used by the live Profile too; not asked, and served throughout.
  - *Delete:* unavailable before the Unpublish and until the verification; then 204, without a deployment or a check. Everything else on the site was unchanged.
  - *Logs:* the item, the result and the number of addresses; no address and no slug.
- **Proven by tests, not on staging:** a check that finds a cached copy or gets no clear answer, [Check again], the refusal for a featured Project, late results after a republish, a second Unpublish, a newer deployment and a restore.

**Known limitations, accepted by the Owner:**
- **Cached copies.** "Removed — verified" covers the asked addresses from one place. Cloudflare caches per location and `pages.dev` has no purge, so copies can stay public elsewhere for up to about 7 days. Accepted on 2026-12-24 as the documented limit of staging, after the Kyiv result.
- The check runs only while the Projects list or an editor is open in the foreground. A check that did not pass sends no e-mail.
- Real Commercial content waits for 19.3's removal drill. No code enforces it.

**For 19.3** (recorded in the production-launch epic): verify the production cache purge explicitly, from at least two locations, and consider renaming "Removed — verified" to "Removal check passed". The "Emergency takedown" section of the runbook is a first version that 19.3 completes and rehearses.
