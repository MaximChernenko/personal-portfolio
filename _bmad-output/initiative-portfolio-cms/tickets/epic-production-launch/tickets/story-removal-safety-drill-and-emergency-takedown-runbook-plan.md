---
title: 'Removal safety drill and emergency-takedown runbook'
type: 'chore'
ticket: '3'
created: '2026-12-28'
status: 'done'
baseline_revision: 'dcd825c65b39ea4cbc4290a874520868f250e6f2'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: ['{project-root}/docs/operations.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Nobody has shown that withdrawn content really leaves production. On staging, copies stayed public near Kyiv while the check in Frankfurt passed. The emergency procedure has never been rehearsed.

**Approach:** Rehearse a normal removal and an emergency takedown once on production, with invented content, measured from at least two Cloudflare locations. Then finish the runbook, the label and the record from what was observed, in one PR.

## Boundaries & Constraints

**Always:**
- Only a 404 counts as removed. Cloudflare Access's refusal counts as restricted, not removed. A 5xx, a timeout or any other answer is inconclusive: ask again, never count it.
- Every answer is recorded with time, status, `cf-cache-status` and location (the end of `cf-ray`). Results count per location: the Owner's network alone was answered by three (RIX, WAW, BUD).
- A location proves the purge only if it served the old copy after the new version was live and before the purge.
- Invented, non-sensitive content only. `noindex` stays; `SITE_INDEXABLE` stays unset.
- The Owner does every production change (CMS, Cloudflare dashboard). The agent only sends anonymous requests and reads logs.
- The V1 R3 failure and the V2 limits stay recorded.

**Never:** a shorter 180 s wait or a switch to skip it; new workflow, job, service, token or committed probe tool; a database or API change; real or NDA-sensitive content.

**Owner decisions, 2026-12-28:**
- **D1, replaced the same day by D6.** Both parts must pass. If only the purge fails, NDA-sensitive content stays unpublished and the gap is a Launch blocker.
- **D2.** "Removed — verified" becomes "Removal check passed ‹date›", whatever the drill shows. The stored status and the Delete rule do not change.
- **D3, completed by D7.** The emergency restriction covers the whole domain.
- **D4.** The second location is Google Cloud Shell in the Owner's account; if it lands in a location already used, a VPN or phone network.
- **D5.** The look on the next day is additional and holds nothing back, provided every mandatory criterion and safety gate passes today. A failed check is never recorded as passed.
- **D6, after the normal removal had failed.** What Cloudflare Pages keeps in its caches is an accepted, known limitation, not a Launch blocker, provided the drill shows that the emergency takedown works. Eventual removal after an Unpublish is enough. The takedown must keep anonymous visitors from the content, old copies included, while the caches expire. Pages stays; no other host, no new infrastructure. The failed result stays recorded as failed. The NDA safeguards do not change.
- **D7.** The site opens again with restrictions on the withdrawn addresses only, in an Access application of their own; the whole domain is the fallback. They stay at least eight days, and then until a final purge and a controlled check show that the content is gone. Lifting them is follow-up work and does not hold the story.

## I/O & Edge-Case Matrix

| Scenario | State | Expected | If not |
|---|---|---|---|
| Normal removal | A withdrawn, run succeeded | 404 at every address, plain and with a query, in every location, still so 1 h later | Recorded as failed. Accepted limitation (D6) |
| During the 180 s | New version live, no purge yet | Old copies may answer 200: recorded, not judged | No old copy seen: purge unproven there, warm up and repeat once |
| Access on old copies | B public and cached, domain restricted | Login at every address in every location, old copies included | Takedown failed: Launch blocker |
| Deployment while restricted | Domain behind Access | Run succeeds with the notice "Restricted" | Fix the runbook's order; record |
| CMS check while restricted | As above | "No clear answer", never passed | Defect: stop |
| Old deployment address, `pages.dev`, `main.` alias | Before and after deletion | Login for a visitor; signed in, the deleted one no longer shows the content | Launch blocker |
| Targeted restriction | Whole-domain entry removed, A and B withdrawn | Login at all 58 addresses from both locations, also for variants of an address; shared pages do not name A or B; other pages public | Close the whole domain again |

</frozen-after-approval>

## Code Map

- `docs/operations.md` "Restricting the public site", "Withdrawn content", "Emergency takedown", "NDA-sensitive content" -- first versions; the CMS links to `#emergency-takedown`, so that heading stays.
- `.github/workflows/deploy-site.yml` -- deploy, check, wait 180 s, delete, purge. If the deletion fails, the purge does not run and the CMS says "Removal failed". Accepts a restricted domain. Do not change.
- `packages/contracts/src/removal.ts` `REMOVAL_PRESENTATION` -- the label. The status `verified` stays.
- `apps/cms/lib/removal-flow.ts` (`DELETE_COPY.unverified`, `REMOVAL_EXPLANATION`), `lib/content-states.ts` -- texts that say "verified".
- Tests naming the label: `removal.test.ts`, `removal-flow.test.ts`, `e2e/cms/{projects,unpublish-delete}.spec.ts`.
- `apps/api/src/domain/removal-check.ts`, `application/removal-check.ts` -- the rule and address list; the drill uses the same list. Do not change.

## Tasks & Acceptance

**Execution:**
- [x] Branch `story/19-3-removal-drill` from `main` -- the Story 19.1 closure (five files, uncommitted on `main`) as its first commit, unchanged.
- [x] `docs/operations.md` -- the takedown procedure of Design Notes, written before the drill so that the drill follows it.
- [x] Drill on production, steps in Design Notes -- times, requests and answers kept outside the repository.
- [x] `docs/operations.md` -- correct what the drill showed: measured times, what the purge reaches, the rule for NDA-sensitive content.
- [x] `removal.ts`, `removal-flow.ts`, `content-states.ts` and their tests; EXPERIENCE.md, DESIGN.md if it names the label -- D2.
- [x] `docs/staging-checklist.md` "Removal drill", AD-11, the epic's notes -- evidence, limits and the Owner's dated verdict; the failed part as failed, with D6.

**Acceptance Criteria:**
- Given the finished drill, then the checklist holds date, configuration, locations, number of addresses, answers and the Owner's verdict.
- Given an emergency, when the Owner follows the runbook, then public access ends with its first step, before any deployment and without the 180 s wait.
- Given a passed check in the CMS, then no text claims more than the asked addresses, place and time.
- Given the end of the drill, then the domain is public with `noindex`, one deployment is left, both Projects are withdrawn, and their addresses ask for the login (D7). They are deleted when the restriction ends.

## Implementation Notes

**2026-12-28.** Implemented directly, without a subagent. The drill ran on production as released, before any code of this story. The full record is `docs/staging-checklist.md`, "Removal drill".

- **Matrix:** normal removal failed (accepted, D6); every other row as expected, but for one part: the address of a deleted deployment was not opened behind the login, because it had not been noted.
- **Two layers of cache.** The purge clears our zone. Pages' own copies are outside it, and the zone takes an image from there again. So an image can in theory last two weeks, a page one; the texts say "up to about two weeks".
- **Deleting and purging by hand** left the runbook: neither reaches old copies.
- **CMS:** label and texts only. The stored status, the check and the Delete rule are unchanged.
- **The probe** was a script outside the repository, run from two places.
- **State left behind:** Projects A and B unpublished; `portfolio-withdrawn-content` closes their addresses until the follow-up row of the checklist is done.
- **Also here, on the Owner's instruction:** CLAUDE.md forbids any access to their clipboard. The AI had used and overwritten it during the drill.

**Verified locally, 2026-12-28** (Node 26.13.0, PostgreSQL 18.6): every step of the gate passes. Unit 3,623, integration 793, build tests 15, browser 623 on Chromium with axe. The cross-engine run was not needed: only texts changed. After the review's patches the code checks and the browser suite ran again; the later edits are documents only.

### Owner Learning Summary (AI-generated)

- **"Purge everything" means everything in your zone.** The host can keep copies of its own that your zone's purge never touches.
- **A check that passes says where it looked.** Frankfurt found nothing because nobody had opened the pages there. Vienna and Amsterdam had them.
- **Block in front of the cache instead of chasing copies.** Access answers before any cache does, so it does not matter how many copies there are.
- **Fix the rule on evidence, and keep the evidence.** The requirement changed after the failure; the failure is still written down as one.

## Plan Change Log

**2026-12-28, Owner decisions D6 and D7, after the normal removal had failed.** The frozen block, the matrix, the acceptance criteria and the Design Notes follow them. The evidence of the failure is unchanged.

## Review Triage Log

**Pass 1, 2026-12-28, quick lens, before the emergency part had run:** 11 findings, all true; medium 6, low 5. All patched.

| # | Finding | Verdict | Route | Action |
|---|---|---|---|---|
| 1 | The runbook's NDA rule still waits for a drill that failed in part | medium | patch | Names the takedown, and what publishing then accepts |
| 2 | The takedown needs image addresses that nobody can see any more once the page is gone | medium | patch | Note them behind the login, before withdrawing |
| 3 | An ADR removed from a Project that stays is not covered | medium | patch | Entries for its two addresses |
| 4 | Shared pages are not checked after opening | medium | patch | Homepage, Projects page and Profile, both languages |
| 5 | Staging's application and address are no longer named | low | patch | Named, until 19.4 |
| 6 | The epic states the takedown's result before the drill | medium | patch | Conditional, with the consequence |
| 7 | Old procedure left in the epic's note, the ticket and the plan | low | patch | Updated |
| 8 | "Verified" left in the PRD and the initiative | low | patch | Updated |
| 9 | The checklist row and its known limits name the old criterion | medium | patch | Restated with the evidence |
| 10 | The Unpublish dialog names a procedure without saying where it is | low | patch | Names the file; a link would need a contract change |
| 11 | "Removal requested" implies that a passed check means gone | low | patch | Says only that nothing has confirmed it yet |

## Design Notes

**What is uncertain.** On the domain, Cloudflare's zone cache holds images and scripts; HTML answers `DYNAMIC` (measured 2026-12-28). An old page would come from Pages' own cache, kept up to a week per location. Cloudflare says that a purge clears the zone; it does not say that it clears this cache. Titles of community threads report old copies surviving it; the threads could not be read.

**Drill, about two hours, plus a look after 1 h and one the next day.** Projects A and B, each with one ADR and an image of its own.
1. Publish both. Open every address from each location, several times.
2. *Normal:* unpublish A with the CMS open. Ask every address from before the switch until after the purge, then 1 h later. Compare with the API's own check from Frankfurt.
3. *Emergency:* open B's addresses again, then follow the runbook. Time from Save to the login in each location.
4. Open the site with targeted restrictions (D7) and ask again. The Projects are deleted when the restrictions end.

What stays: two reserved addresses, and two images in the private bucket. The uptime alert will send an e-mail during step 3.

**Takedown procedure.** `docs/operations.md`, "Emergency takedown", as corrected by the drill. The first draft deleted deployments and purged by hand, and opened the site once the addresses answered 404. The normal removal showed that neither step reaches old copies, so the draft was replaced by targeted restrictions (D7).

**Why the wait stays.** It protects visitors from errors 500 in a normal removal. In an emergency the site is already closed, so the wait keeps nothing public.

## Verification

**Commands:**
- The full gate of CLAUDE.md "Local verification", once on the stable tree, browser tests included, because CMS texts change -- expected: all pass

**Manual checks:**
- The drill, judged by the matrix; the Owner's verdict

## Closure (2026-12-28)

`done` under definition-of-done item 8: criteria met under D6 and D7, review findings resolved, CI green, and the Owner's approval of the merge and of the production release. Merged as `f8ba8ac` (PR #90, pinned to `7dbfba0`). `main` run 52366048783 passed every job on attempt 1: no migration, API revision `portfolio-api-production-00006-mdz`, both sites deployed, both smoke checks. Afterwards the drill's addresses still asked for the login, and the other pages were public with `noindex`.

**Open as follow-up, holding nothing back:** the end of the drill's restrictions, not before 2027-01-05 (`docs/staging-checklist.md`).
