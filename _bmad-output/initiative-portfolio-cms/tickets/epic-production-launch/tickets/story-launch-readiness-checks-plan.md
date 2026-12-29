---
title: 'Launch readiness checks'
type: 'chore'
ticket: '2'
created: '2026-12-28'
status: 'done'
baseline_revision: '4c52c5de6bd6648fd0e621514d94ea8bd8ba15b4'
route: 'full'
route_source: 'auto'
risk: 'high'
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context: ['{project-root}/docs/operations.md', '{project-root}/docs/staging-checklist.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The product is live but unproven for Launch: performance on the real host, accessibility with assistive technology, security against ASVS, accounts, privacy and a restore with images have no record. There is no accessibility statement.

**Approach:** One PR adds the missing code: a JavaScript budget, a link check, a performance script and the accessibility statement. Then each check runs once on production and gets a dated record. Findings are fixed or listed as known issues.

## Boundaries & Constraints

**Always:**
- Every check has a dated record with what was observed. A failed or skipped check is recorded as such.
- Invented content only; `noindex` stays; `SITE_INDEXABLE` stays unset.
- The restore never touches production's database or media bucket.
- Accounts are recorded as yes or no per provider: no account name, address, code or key. The repository is public.
- A weakness that can be exploited is fixed, or told to the Owner in private, before it is written down.
- A finding here that Launch needs fixed is fixed here; anything else goes to `deferred-work.md`.

**Never:** a browser, Lighthouse or axe in CI; a new CI job; a link check that lets another website stop a Publish; analytics; a new service; real content (20.1); indexing or the sign-off (20.2).

**Owner decisions, 2026-12-28:**
- **D1.** No browser in CI. CI checks the approved JavaScript budget inside the existing release check; Lighthouse runs locally, several times per page. Existing CI checks are reused where they already meet a requirement.
- **D2.** Keyboard and VoiceOver now. NVDA is an explicit, outstanding Launch criterion of 20.2.
- **D3.** One invented Project on production serves every check. Indexing stays off.
- **D4.** The real production backup, database and images, is restored on this computer, checked for integrity, and the site is built from it. No temporary cloud resources. The backup key and decrypted production data stay out of Git, transcripts and logs.
- **D5.** Existing evidence of production's availability is used if it is enough; otherwise the API is closed briefly and reversibly.

## I/O & Edge-Case Matrix

| Scenario | State | Expected |
|---|---|---|
| JavaScript over budget | A page's initial external JS exceeds 160,835 B (gzip level 6) | The release's Verify step fails and names page number and size |
| JavaScript within budget | As today, about 135,700 B | Passes, prints the largest value |
| External link dead | 404, 410 or no such host | Reported, exit code 1; run by hand only |
| External link unclear | 403, 429, 5xx, timeout | Reported as unclear, never as good |
| Statement, both languages | Any public page | Reached from the footer; dated; target, checks done and known issues |

</frozen-after-approval>

## Code Map

- `tooling/site-release/verify.mjs` -- gates of every release, run by CI's "Release dry run" and by `deploy-site`. The budget goes here. Internal links and images are already checked.
- `evidence/sp-f2-js-baseline.md`, `sp-f2-harness/` (epic-public-project-page) -- how the budget is measured, and the Lighthouse 13.6.0 mobile profile. Reuse both.
- `packages/public-ui/src/components/site-footer/`, `apps/site/app/[locale]/profile/page.tsx`, `page-metadata.ts`, `sitemap.ts`, `packages/contracts/src/routes.ts` -- pattern for a new page in both languages.
- `e2e/site/pages.ts` -- the page list of the browser tests.
- `apps/api/src/adapters/http/`, `production.ts`, `tooling/site-release/csp.mjs` -- main evidence for ASVS.
- `docs/operations.md` "Restoring a backup", "Rehearsal", "Secret inventory and rotation".
- Do not change: `deploy-site.yml`, `ci.yml`, migrations. Authentication only where ASVS Level 1 needs it (V7.2.4).

## Tasks & Acceptance

**Part A, code (one PR):**
- [x] First commit: the closure of 19.3.
- [x] `tooling/site-release/verify.mjs` + test -- the JavaScript budget.
- [x] `tooling/check-links.mjs` + test -- every page and external link of a running site, by hand; no gate.
- [x] `tooling/lighthouse.mjs` + test -- script and pinned version: five runs per page, both languages and themes, medians against LCP 2.5 s, CLS 0.1, TBT 200 ms.
- [x] Accessibility statement page and footer link, English and Ukrainian; the Owner approves the text.
- [x] `docs/security-asvs-l1.md` -- the 70 Level 1 requirements of ASVS 5.0: met, not applicable or open, each with its evidence.
- [x] `docs/privacy.md` -- what the site and the CMS store, send and log (NFR-PRIV-1 to 3).
- [x] FR-34 -- every state, action and warning of the CMS against the PRD's table; gaps in the texts fixed.
- [x] The Owner's findings and refinements of 2026-12-28 (Plan Change Log).

**Part B, on production, after the release:**
- [x] Agent: headers and 404s, requests, cookies and storage, links; the Git history with every branch, merge and pull request.
- [x] Agent: Lighthouse. Five of six kinds of page passed at once; the ADR page missed LCP, was fixed, and passes since.
- [x] Agent, locally: the browser suite on Chromium, Firefox and WebKit.
- [x] Owner: publish "Launch check"; keyboard and VoiceOver through UJ-1 to UJ-5; sign-in protection and recovery codes of every provider, and the registrar lock.
- [x] Owner: the text of the accessibility statement in both languages, and the changes of the Plan Change Log after a local review, approved 2026-12-28.
- [x] Owner: one new image in "Launch check" instead of the drill's; a new Healthchecks address for production (staging's goes with it in 19.4).
- [x] Together: the restore drill; the public site with the API closed for a few minutes (NFR-REL-1).

**Acceptance Criteria:**
- Given production, when the performance script has run, then the medians of every page type meet the targets in both languages and themes, or the miss is recorded and decided by the Owner.
- Given a production backup with the published image, when it is restored, then the rebuilt site equals the live one but for the build's own identifiers, within 24 h.
- Given the finished checks, then `docs/staging-checklist.md` has a dated row for each, and no serious finding is open without the Owner's decision.

## Implementation Notes

**2026-12-28, Part A.** Implemented directly, without a subagent.

- **JavaScript budget:** a gate of the release's Verify step, so no new CI step. The fixture site needs 141,460 B at most, of 160,835 B.
- **ASVS:** 70 requirements, 56 met, 13 not applicable, 1 met in another way. Three gaps closed here: new passwords are compared with 3,309 common ones; a sign-in ends the browser's earlier session, and removes expired ones with the address they hold; vulnerable packages have written time limits. Two vulnerable development packages (`vite`, `cross-spawn`) were updated; no production package changed.
- **FR-34, reviewed against the PRD's table:** every Content State, publication status and removal status is explained in "What the states mean" and beside the item. Publish, Unpublish, Delete and Discard each have a dialog of their own with a labelled button. Conflicts and unavailable actions name their reason. No gap found.
- **Git history:** gitleaks over every commit, merges included, and every pull request branch on GitHub (411 commits): nothing found.
- **An unstable browser test, older than this story:** "by keyboard alone" (images in the editor) failed in 2 of 5 repeated rounds. Tiptap returns the focus to the text one animation frame after some edits, and the test sent its next key before that. A person cannot. The test now lets that frame run first: 12 of 12 rounds pass.
- **Accessibility statement:** `/en/accessibility/` and `/uk/accessibility/`, linked from every footer, Preview included. It names only checks that were done, so its VoiceOver and keyboard line waits for the Owner's pass.

## Plan Change Log

**2026-12-28, the Owner's manual pass.** The Owner put these into this story's branch; a downloadable CV became a ticket of its own (epic-launch-content, entry 3).

| # | Finding or request | Cause | Change |
|---|---|---|---|
| 1 | Date picker: ring cut; steps and title not reachable | A day's neighbours are painted over its ring. The header stands before the grid, where focus opens, and a forward Tab left the popover and closed it | The ring is closer and on top. Tab goes round inside; the popover is modal for assistive technology. The same for the month pickers |
| 2 | Image in Key outcomes not shown | The image is the drill's: all five sizes answer 302 to the Access login. An unknown image answers 404, and the page's markup is right | No code. The restriction stays; a new image proves the pipeline |
| 3 | Ring cut in the header's page links and the breadcrumb | Both fill their bar, so a ring outside them has no room | Drawn inside, as in the compact header already; a breadcrumb link now fills its cell |
| 4 | "Skip to content" opened "Leave without saving?" | The browser followed `#main`, which fires `popstate`, the guard's sign of Back | The CMS moves the focus itself, with no history entry, as its other in-page links do |
| 5 | Theme switch icon | — | A faceted sun and moon, one component for the site, Preview and the CMS |
| 6 | "УКР" alone did not say which language is on | — | EN / УКР in one plate, the page's language filled; the one-row header starts at 54rem instead of 52 |
| 7 | Primary button too dark when hovered or pressed | 22% and 34% of near-black | Lighter when hovered, 9% darker when pressed; the edge as before |

Found on the way: the CMS replaced the page's scroll padding without its 8px for the ring, so controls stopped flush with the bottom action bar on a phone. Fixed.

How it was checked: a script pressed Tab through every control of seven public pages, the Projects list, both editors and sign-in, in both themes at two widths, and compared the ring's pixels on all four sides, before and after.

**2026-12-28 and 29, found by Part B.** Evidence: `docs/staging-checklist.md`.

- **Cloudflare's Web Analytics** had been adding its script to every page a browser asked for. The CSP blocked it. The Owner turned it off, and the pages then asked no other host for anything.
- **The ADR page missed LCP by about 60 ms.** An image stood in its first screen, and every image was `loading="lazy"`, so it came after fonts and scripts. Now the first image of a page's first text (a Project's Summary, an ADR's Context) loads at once and at high priority. Measured on a local copy with production's delays, before and after: 2.3 s and 1.5 s with real throttling, 1.7 s and 1.2 to 1.4 s in the simulated profile. A first theory, priority alone, was refuted by the first measurement, because a local host without delays hides the effect.
- **The Preview pixel test** then failed every time: a full-page screenshot resizes the window, Chromium chooses image sizes again and takes a larger one from its cache. The test now holds the chosen sizes and compares them too. Visitors see no difference.

## Review Triage Log

**Pass 1, 2026-12-28, quick lens, Part A:** 13 findings, all true; medium 7, low 6. All patched.

| # | Finding | Verdict | Action |
|---|---|---|---|
| 1 | Expired sessions keep an address for good; the privacy inventory says otherwise | medium | Every sign-in removes them; tested |
| 2 | V7.2.4 "met", but a new sign-in left the earlier session valid | medium | The browser's earlier session ends; tested. Sessions elsewhere stay |
| 3 | V7.4.1 and V3.5.3: evidence inaccurate | low | Reworded |
| 4 | The CMS's request limit stores the address of whoever opens it | low | Said so |
| 5 | Lighthouse can miss the Case Study | medium | A kind of its own |
| 6 | Lighthouse passes when a kind of page is missing | medium | Incomplete is a failure |
| 7 | Lighthouse never confirms the theme | medium | Checked in the same browser first |
| 8 | The script budget passes when it measures nothing | medium | Fails |
| 9 | AD-17 still says "No CI gate yet" | low | Updated |
| 10 | Footer descriptions out of date | low | Updated |
| 11 | README does not list the new documents | low | Listed |
| 12 | Unused style import | low | Removed |
| 13 | The build checks' page lists lack the new page (found by the gate) | medium | Updated |

**Pass 2, 2026-12-28, the Owner's findings, read by the implementer:** 5 findings, all true; medium 3, low 2. All patched.

| # | Finding | Verdict | Action |
|---|---|---|---|
| 1 | At 320px in Ukrainian the wider EN / УКР made Work and Profile unequal, against the Owner's decision of 2026-12-22 | medium | The filled segment is narrower there; tested |
| 2 | With only `modal`, Tab in a picker went through the browser's own bar | medium | It goes round inside; tested |
| 3 | Forced colours removed the only visible mark of the current language | medium | System colours there; tested |
| 4 | The current page's bar covered the lower edge of the ring inside its cell | low | It is painted under the ring |
| 5 | The statement named Safari, which the Owner did not confirm | low | It says VoiceOver on macOS |

## Design Notes

- **Why the link check is no gate.** Another website's outage would stop a Publish. Internal links stay a gate, as today.
- **Real content comes later.** 20.2 repeats performance, links and the manual accessibility pass on it, so this story proves the product, not the texts.
- **Healthchecks addresses** are open from 19.1; new ones now mean that 19.4 tests the monitor with the final setup.

## Verification

**Commands:**
- The full gate of CLAUDE.md "Local verification", and `pnpm test:e2e:cross-engine` -- expected: all pass

**Results, 2026-12-28, on the tree handed over for review:** every step of the gate passes: 3,647 unit, 15 build and 796 integration tests, 642 browser tests on Chromium (axe included), 127 on Firefox and 127 on WebKit.

**Manual checks:**
- Part B, each with its record

## Closure (2026-12-29)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, and the Owner's approval of both merges and both production releases.

- **PR #91**, merged as `45b2740` (pinned to `6c91f2d`), `main` run 52382545110: every job passed, no migration, API revision `portfolio-api-production-00007-s4g`.
- **PR #92**, merged as `8b6c0b5` (pinned to `ed7538e`), `main` run 52397479357: every job passed, no migration.
- **Performance:** all six kinds of page are within the limits in both Locales and themes.
- **Restore:** the rebuilt site equals the live one but for the build's identifiers, about 12 minutes after the backup started.
- **Records:** a dated row for each check in `docs/staging-checklist.md`. No serious finding is open.

**Left for later, each with its place:** NVDA, and performance, links and the manual pass on the real content (20.2); staging's monitor check (19.4); the end of the drill's restrictions, not before 2027-01-05; the downloadable CV (20.3).

## Owner Learning Summary (AI-generated)

- **What was built.** A limit on JavaScript that every release must keep, scripts for page speed and links that are run by hand, the accessibility statement, and written self-assessments of security and privacy. Then each promise was tested on production once.
- **Lazy loading has a price.** `loading="lazy"` tells the browser to wait until it knows the layout. For an image in the first screen that means after CSS, and behind fonts and scripts. The rule of thumb: lazy for everything below the first screen, never for what may be the largest thing in it. React turns an eager image into a `preload` link in the page's head, so the browser finds it before it has read the styles.
- **Measure where the effect lives.** The first local test showed no gain, because a local server has no delay and every file arrives at once. With production's delays the gain was 0.8 s. A measurement that cannot show the effect says nothing about the fix.
- **A backup is proven by using it.** The drill did not stop at "the dump loads": it ran the real export on the restored data, built the site and compared it with the live one file by file.
- **Look at production as a visitor does.** Cloudflare changed the pages only for browsers, so the deployment's own comparison, which does not look like one, could not see it. The strict content policy had already made it harmless.
- **Focus and history.** An in-page link is a navigation: it fires `popstate`. A guard that treats every `popstate` as Back must not meet one, so the CMS moves the focus itself.
- **Still open:** NVDA on Windows, and everything that depends on the real content.
