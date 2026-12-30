---
title: 'Downloadable CV and pre-Launch refinements'
type: 'feature'
ticket: '3'
created: '2026-12-29'
status: 'done'
baseline_revision: '08743fd12e49d583757115802301afa575a51c17'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: ['{project-root}/docs/operations.md', '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A visitor cannot take the Owner's CV away. Four smaller things are to be put right before Launch too: text links that answer in empty space, project rows that open only from their title, unused images that cannot be removed, and header panels that look like separate surfaces.

**Approach:** One delivery (Owner, 2026-12-29): an optional PDF in the Profile, published with it and offered in both languages, and the four refinements, built from the components, tokens and lifecycle that exist.

## Boundaries & Constraints

**Approved by the Owner, 2026-12-29**, at its full length, with these decisions:
1. The CV is stored in PostgreSQL. This replaces the ticket's "storage beside the media masters".
2. The download is on the Homepage and the Profile page. "View work" stays the Homepage's primary call to action; the CV is always a secondary button after it.
3. The CV is in English. The Ukrainian site shows the existing language tag at it.
4. Drafts, live versions and the last public version of an unpublished Project protect their images, and so does any reference that rebuild, removal or a supported recovery needs.
5. A replaced `/cv.pdf` is not promised to be new everywhere at once: caches are named as a limitation.
6. A CV that is not published cannot be reached publicly through the application. The PDF's own response carries `noindex`.
7. Implementation and verification use a harmless test PDF. The real CV is uploaded during content preparation (20.1).
8. Accepted: the row interaction, and deletion while another tab holds the image unsaved. That tab keeps its content and says clearly why its Save was refused.

Merge, production release and the production checks keep their own approvals.

**Always:**
- One CV for both languages, stored byte for byte. It becomes public only with a Publish of the Profile.
- An image is deleted only by the Owner, one at a time, after a confirmation. The server decides whether it is unused; the page also protects its own unsaved text.
- Publication, removal checks, backups and restores keep every guarantee they have.
- Links stay native links with one tab stop each and targets of at least 44px. No interactive element inside another. Preview shows what the site shows.

**Never:**
- No generated CV, second CV or CV history. No PDF parser, except in the CMS, in the Owner's browser, to draw the first page (*amended by the Owner, 2026-12-30*).
- No media page, scheduled clean-up, background job or bulk deletion.
- No new CI job, no unrelated refactoring, no change to the Homepage's featured platforms.
- Search indexing stays off. The 19.3 follow-up and the checks left for 20.2 stay open.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| CV upload | A PDF of up to 5 MB | Name and size shown in the Profile editor; an unsaved change until Save | – |
| Not a PDF, or cut off | Renamed image; no `%PDF-` start or `%%EOF` end | Nothing stored | 415 or 422, reason beside the field |
| Too large | Over 5 MB | Refused before sending, and by the API | 413 with the limit |
| No CV | None published | No page, header or file mentions one | – |
| CV replaced | Published again | The new release serves the new bytes at the same address; the old file leaves the database | Caches may show the old copy for a while; the CMS says so |
| CV not published | Uploaded or saved only; its address or hash guessed | 401 without the Owner's session; the build's route gives only the live CV; no file in the release | – |
| CV removed | Published without it | Control and file gone from the release | The CMS says old copies can last about two weeks |
| CV changed during a build | Hash differs from the export's | That build stops; the next Publish's build delivers | Site keeps serving |
| Unused image | Referenced nowhere | Confirm, then row and objects are gone | – |
| Image in use | In any draft, live version, or an unpublished Project's last public version, either language | No [Delete], "In use" instead | 409 `media_in_use` |
| In unsaved text here | Placed in this editor, not saved | "In use" | – |
| In unsaved text in another tab | The server cannot know | Deleted; that tab's Save is refused, everything in it kept | 422: the field says the image is no longer available and to remove or replace it; the image itself is marked in the text |
| Save races Delete | Same image | Exactly one wins | 422 or 409, never a 500 |
| Storage fails while deleting | Row already withdrawn | Image gone for the Owner; the next upload's existing clean-up removes the objects | Logged |

</frozen-after-approval>

## Code Map

**CV**
- `packages/contracts/src/profile.ts`, `profile-render-model.ts` -- body `cv: { sha256 }`; model `cv: { sha256, bytes }`, optional as `media` is. Not localized, public.
- `apps/api/src/application/content-lifecycle.ts` -- `ContentTypeSpec` with Save, Discard and Publish; add the CV reference beside `insertAssets`. `profile.ts` holds the spec and reads.
- `apps/api/src/adapters/http/media.ts` -- reuse `createUploadSlot`, `readBody`, `fileNameOf`; `export.ts` -- the `export` policy.
- `apps/cms/lib/media.ts` `uploadMedia` -- reuse for progress and cancel. `ProfileEditor.tsx`, `PublishReview.tsx`.
- `packages/public-ui/src/site/compose.ts` -- `profilePageProps` and the Homepage's props, shared by site and Preview; `action-link`.
- `tooling/site-release/{fetch-media,release,verify}.mjs`, `apps/site/scripts/finalize-export.mjs` -- `SITE_MEDIA_DIR` already travels through `deploy-site.yml`, so the workflow does not change. `seo.mjs` `checkSeo` accepts `noindex` on an exact list of routes: it must learn `/cv.pdf`.

**Images**
- `apps/api/src/application/media.ts` -- `removeAbandonedUpload` and `claimUpload` already finish a withdrawn row safely and give a repeated upload new keys.
- `apps/api/migrations/0013_media_asset.sql` -- the foreign key covers `(id, state)`, so the database itself refuses to withdraw a referenced image. The grants suffice.
- `apps/api/src/application/media-references.ts` -- `unknownAssetIssues` relies on "an asset never leaves `ready`", which stops being true.
- `apps/api/src/application/removal-check.ts` -- reads `media_asset` for a withdrawn version's image addresses. Deleting such a row would make the check skip them and still report "removed"; hence decision 4.
- `tooling/backup/backup.sh` -- relies on "an image is never deleted". A deletion between dump and copy fails that attempt; the job's one retry starts from a new dump. The backup bucket keeps every image, so older backups still restore; the media bucket keeps a deleted object for 7 days, longer than Neon's 6 hours of history.
- `apps/cms/components/image-dialog/ImageDialog.tsx`; its `Library` tile is one button.

**Links, rows, header**
- Measured in the built site at 360, 820 and 1440px: empty clickable width is up to 819px in `related-records`, 128px in `section-rail`, 66px in `adr-sibling-nav` (more with short titles).
- Intentional, unchanged: header cells, level-nav cells, ADR ports, action links, CMS navigation. CMS text links looked right in the code; measured in the browser during the work.
- `work-index/WorkIndex.tsx`: its summary can hold links. Only the site uses it; the CMS has no Work Preview.
- `project-list/ProjectList.tsx`: a table, stacked when narrow. A link stretched over a `position: relative` row works in Chromium, Firefox and WebKit (tried 2026-12-29).
- `contact-disclosure`, `site-header` (Menu sheet): both `surface-raised`; the header is `surface-chrome`. `styles/_effects.scss` `panel-slab` serves only these two.

## Tasks & Acceptance

**Execution:**

**A. CV: data and API**
- [x] `apps/api/migrations/0017_profile_cv.sql` -- `cv_document` (SHA-256 key, bytes, file name, upload time; checks for hash, `%PDF-` and 5 MB) and `cv_reference` (item, slot); least grants; expand-only.
- [x] `packages/contracts/src/` -- limits, messages, body and model keys, `/cv.pdf` as a fixed path, 409 `media_in_use`; unit tests.
- [x] `apps/api/src/application/` -- references follow Save, Discard and Publish. Each of these also deletes CVs that nothing references and that are a day old, so a replaced CV does not linger.
- [x] `apps/api/src/adapters/http/` -- Owner upload and download; the build's download of the live CV only, under the same NDA rule as images. All `no-store`, `nosniff`, as an attachment. Tests: a draft CV answers 401 to anyone but the Owner and 404 on the build's route, also by its hash.

**B. CV: CMS**
- [x] Profile editor, after Contact -- upload with progress, name and size, [Download], [Replace], [Remove]; follows Save, Discard, conflicts and leave protection.
- [x] Beside the field, and in Publish Review when the version has a CV -- anyone can download and copy it; check for a phone number, home address, client names and the file's own properties; after a replacement or removal, old copies can stay in caches for a while.

**C. CV: public site and release**
- [x] `packages/public-ui` -- "Download CV" / "Завантажити CV" with "PDF, 240 KB" / "PDF, 240 КБ", a down arrow and `download`; always secondary, on the Homepage after "View work", whose own rule (primary, or secondary under a featured platform) does not change. The language tag on Ukrainian pages. In Preview it opens the Owner-only file.
- [x] Release -- fetch, copy and check that `/cv.pdf` exists exactly when the export lists it, with its hash. `_headers`: attachment, a file name from the Owner's name, revalidation on every request, and its own `X-Robots-Tag: noindex` that stays when the site becomes indexable. The fixed address keeps shared links working. On Pages an address that still exists shows its new content after a deployment (seen in 19.3 for pages, not yet for a PDF); browsers and other caches may keep the old one.
- [x] Verify's text scan cannot read a PDF: its output, the CMS text and `docs/privacy.md` say so.

**D. Images**
- [x] `media.ts` -- `deleteAsset`: in one transaction withdraw the row (the foreign key refuses if referenced), then refuse if a withdrawn Project's last public version places it; after the commit delete the objects and the row. `GET /media` adds `inUse`; `DELETE /media/:id`, Owner only.
- [x] `media-references.ts` -- lock the rows it checks, so a concurrent deletion gives the field error.
- [x] `apps/cms/lib/media.ts` and both editors -- after a Save refused for a missing image, read the library again, so the image in the text shows "This image is not available." beside the field's message; nothing entered changes.
- [x] `ImageDialog.tsx` -- [Delete] as its own button beside an unused image's tile, "In use" on the others. The confirmation is a step in the same dialog, with the picture and name, focus on [Cancel]. Both editors pass the images in their current text, both languages.

**E. Links and rows**
- [x] `related-records`, `adr-sibling-nav`, `section-rail` -- links as wide as their content, still 44px high; the same for any CMS link the measurement finds.
- [x] `work-index`, `project-list` -- the title link covers its row; links in a summary stay above it. Hover: quiet fill and a stronger lower line; press: stronger fill; keyboard focus: ring around the row. States come from `states.scss`. Known cost: text under the link cannot be selected with the mouse.

**F. Header panels**
- [x] Contact panel and Menu sheet on `surface-chrome`; layout, type, spacing, dividers and borders unchanged.
- [x] `_effects.scss` -- their slab slightly deeper, with a drawn hairline edge: hard, no blur, gone under forced colours and `prefers-contrast: more`.

**G. Documents**
- [x] PRD: new FR-44 (Downloadable CV), FR-33 (deletion); generation stays out of scope. AD-8, AD-12, AD-16, AD-21; DESIGN.md, EXPERIENCE.md.
- [x] `docs/operations.md`: rolling back a CV; after a database-only restore, images deleted since must be recovered too (undelete within 7 days, or from a backup). "Withdrawn content" gets the CV: replaced, removed, and what caches can keep. `docs/privacy.md`; new rows in `docs/staging-checklist.md`; ticket and this plan.

**Acceptance Criteria:**
- Given a published CV, when a visitor opens a page that offers it, in either language and theme, then one control downloads exactly the uploaded bytes under a readable name.
- Given a saved CV that is not published, when the site is built, then nothing public changes, and no public or anonymous request returns it.
- Given a published CV, when `/cv.pdf` is requested, then the response is an attachment with `noindex`, on an indexable build too.
- Given another tab with a deleted image in unsaved text, when it saves, then its content is intact and it names the field and what to do; after the image is removed or replaced, Save succeeds.
- Given a backup of a database with a CV, when it is restored, then the file has the same SHA-256.
- Given a project row at 360, 820 or 1440px, when any part of it outside another link is pressed, then the Project opens; it has one tab stop.
- Given the space beside a Related record, a neighbouring ADR or a section link, when it is pressed, then nothing happens.
- Given an image deleted in the dialog, when the same picture is uploaded again, then it works as a new image.
- Given either theme, when Contact or the Menu is open, then its background equals the header's.

## Implementation Notes

Implemented 2026-12-29 on `story/20-3-downloadable-cv`, uncommitted. Choices made on the way:

- **Export version 7.** The Profile's model gains `cv`; the site build of an older commit refuses it, as with every earlier version.
- **Routes:** `POST /api/profile/cv`, `GET /api/profile/cv/:sha256` (name, size, time), `GET …/file`, and for the build `GET /api/export/cv/:sha256`. The upload slot, body reading and file name moved from `media.ts` to `adapters/http/uploads.ts`, used by both uploads, each with its own slot.
- **Publish checks too.** It locks the images and the CV of the version before it replaces their references, so it cannot deadlock with a deletion.
- **Deletion** dates the withdrawn row as an abandoned upload, so `removeAbandonedUpload` takes it at once and the same picture gets a new id and new keys.
- **`X-Robots-Tag` twice.** `/cv.pdf` has its own rule in both states, as the plan asks. Where `/*` or `pages.dev` says it too, Pages joins the two equal values. This is the one exception to the rule in `release.mjs` against repeated headers.
- **Linked rows** draw their fill and their cover on the link's own `::before` and `::after`. A pseudo-element of a table row becomes a cell, also when it is positioned (seen in Chromium). The CMS table has separate borders now, so its line shows over the fill.
- **Related records below 720px** put the id above the title: only so is the link as wide as its content. CMS text links needed no change (measured at 360, 820 and 1440px).
- **Header panels:** the slab is `slab-lg` (12px Dark, 10px Light; was 8 and 6) with a `line` hairline.
- **A wrapped title** leaves up to about 80px of clickable space at the end of its shorter lines.
- **The fixture** has a 604-byte synthetic PDF, so the sample site offers a CV.
- **`backup.sh`:** only a comment changed. `test-local.sh` gained a 5 MB CV and an image deleted during a backup; its `flip_last_byte` changed nothing when the byte was already a 1, which failed one run in about 256.

**Verification on the final tree, after the review's patches, 2026-12-29:**

- The full gate passes: 3700 unit, 817 integration and 16 build tests; 666 browser tests on Chromium. `pnpm audit:deps` has no blocking advisory.
- `pnpm test:e2e:cross-engine`: 134 on Firefox, 134 on WebKit.
- `tooling/backup/test-local.sh`: all checks passed (run before the patches, which touch only the CMS and its browser tests).
- Not verified: everything the plan leaves to production (`docs/staging-checklist.md`, two open rows), above all the real response headers and what Pages serves after a replacement.

**Owner decisions at the hand-over, 2026-12-30:**

- The clickable end of a wrapped title's shorter lines (up to about 80px) is accepted. No markup or script is added for it.
- The line about deleting unused images in the initiative's R34 stays.
- FR-44 is a Must. The real CV is part of content preparation (20.1).
- The rollback had to be explained for a CMS or API that is unavailable. A rollback does not wait for the CV: the static site stays up, and the older API can remove the CV with a script (`docs/operations.md`, "Rolling back the CV"). Tried locally with the code of `08743fd` on a database that the new code had written: the older export refused the Profile before, and passed after. No product code changed.
- The new CMS copy waits for the Owner's review.

**Owner's second review, 2026-12-30** (requested after the first local review; it changes no approved decision but the look of "View work", 14.3 D2):

- **Rows:** fill and focus end with the text and the separators; focus is two rails on those separators; Light's fill is much quieter; no title underline. Test changes follow from that.
- **"View work"** is always the signal plate. The CV and the platforms' buttons are unchanged.
- **Contact and Menu** slide out from under the header (300ms, away 200ms; instant under reduced motion). `clip-path` opens as fast as the panel moves, so no wrapper and no script. Contact now starts under the header's line instead of over it.
- **Image cards:** trash button or lock in the corner, with tooltips, plus one line of new copy that explains the lock for touch.
- **CV panel:** one size in every state, with the first page drawn by the browser's own viewer. No dependency and no outside service. It needed one more Owner-only route, `…/preview`, whose PDF this origin may frame (AD-13's headers stay on every other answer). `lib/removal-flow.ts` keeps its own "about two weeks" texts: they are about withdrawn Projects.
- **Progress:** one component for both uploads. While the server works the bar is full and still, and no number is shown.
- **Found on the way:** a read of the image library that began before a deletion could answer after it and bring the deleted image's card back until the next opening. Fixed in `lib/media.ts`, with a test.
- **Also found:** Tab pressed while a header panel is still sliding could leave the focused control off-screen at 200% text. `useHeaderDisclosure` now brings it into view when the slide ends; tested on the three engines.

**Verification of the second review, 2026-12-30**, on its final tree:

- Format, lint, motion lint, types, tokens, workflows, `audit:deps`, builds and bundle check pass; 3703 unit, 817 integration and 16 build tests.
- Browser tests with axe: 669 on Chromium, then one test added and its spec rerun (52); 136 on Firefox, 136 on WebKit.
- By hand in Chrome: the first page of a sample PDF at 1440 and 390px, and real progress of both uploads on a slowed connection.
- Not verified: the PDF's first page in Safari and in Firefox. The test engines have no PDF viewer; a frame that draws nothing leaves the document icon in view.
- Not run again: `tooling/backup/test-local.sh`, because nothing in the database, its migrations or the backup changed.

**Owner's third review, 2026-12-30** (four refinements; nothing in the API changed):

- **Header panels:** the panel alone moves, inside a window that stands still under the header's edge and clips. Before, a clip moved with the panel, and the two had to keep step in every browser. No shadow in either theme. In the compact bar they start below its scale too.
- **Rows:** 16px inside at both ends, in every state; the CMS headings with them. The Work row's arrow stands at the outer end and the title has all of its column again.
- **CV:** a portrait card of at most 20rem. Actions are icon buttons over the page's corner (`components/icon-action`, shared with the image cards); progress and failure stand over its foot, so no state can change the size.
- **Image upload area:** 7.5rem instead of 10rem, in every state.
- **Security, confirmed** by the integration tests and by requests to the running server: `/api/profile/cv/:sha256/preview` answers 401 to anyone but the Owner and is `private, no-store`; its PDF may be framed by the CMS's origin only; every other answer keeps `frame-ancestors 'none'` and `X-Frame-Options: DENY`.

**Verification of the third review, 2026-12-30**, on its final tree: format, lint, motion lint, types, tokens, builds and bundle check pass; 3703 unit and 817 integration tests; browser tests with axe, 675 on Chromium, 141 on Firefox and 141 on WebKit. Live frames of both panels in Chrome, opening and closing, in both themes: nothing drawn over the header. Still not verified: the PDF's first page in Safari and Firefox. Accepted as before: Firefox closes a header panel at once.

**Owner's last three points, 2026-12-30:**

- The line above the first Work row is the hairline between rows, and stays as it is on hover.
- **No screen between two CVs.** Chrome's viewer is dark until it has drawn, and again when its frame is removed. So a new page is drawn behind the old one (or behind the empty area), then takes its place, and the old frame goes 300 ms later. No event says that a page is drawn: it is taken as drawn 400 ms after the frame's `load` (measured: 100 to 150 ms, 300 ms on a processor four times slower). Checked in live Chrome frames: 16 uploads, two themes, small and large files, full and slowed processor, no dark or empty screen.
- A file under 1 MB shows no progress. If its upload takes more than two seconds, the progress and [Cancel upload] do appear, so a slow connection is not silent.
- **Verification on the final tree:** static checks pass; 3703 unit tests; browser tests with axe, 676 on Chromium, 141 on Firefox and 141 on WebKit. The API did not change after its 817 integration tests.

## Closure

**Closed 2026-12-30**, `done` under definition-of-done item 8, with the Owner's approval of the merge and the release:

- **PR #95**, merged as `676fa3d` (pinned to `c994ca3`), `main` run 52648957338: every job passed. Backup `2026-12-30T00-48-34Z` came before the approval, because of migration `0017`. API revision `portfolio-api-production-00011-d9v`.
- **On production**, with invented PDFs: saved, published, replaced and removed, and one unused image deleted. The evidence is in `docs/staging-checklist.md`, both rows.
- **Restore rehearsal** by the Owner with their keys, backup `2026-12-30T01-16-20Z`: the CV came back byte for byte.
- **Known and accepted:** after the removal Cloudflare still served its own last copy at `/cv.pdf`, on both networks. A look after it has expired, not before 2027-01-13, is left; it blocks nothing.
- `noindex` stays on. The real CV belongs to 20.1.

### After the release: the CV's preview

Seen by the Owner on production, 2026-12-30: browser zoom and fast scrolling brought black areas, flicker and scrollbars into the CV card.

- **Cause:** the live viewer in the frame. Chrome's viewer fits the page only when it loads, so after a zoom to 50% it left 78% of the frame dark, and zoomed in it cut the page and scrolled. It also runs in a process of its own whose picture Chrome drops off screen, so it came back dark. No CSS on the frame changed either.
- **Fix, approved by the Owner with the dependency:** `pdfjs-dist` 6.5.438 (Apache-2.0, no dependency of its own; its native canvas for Node.js is left out) draws the first page once into a canvas of at most 740 × 1047 pixels (`apps/cms/lib/cv-page.ts`). It loads with the first CV that has to be shown, about 425 KB compressed; the public site is denied it (`check:bundle`). The compatibility build, because the other one needs newer browsers than we support.
- **Security:** the `…/preview` route and its framing exception are gone, and the security headers are what they were before the story. The CSP did not change: no WebAssembly, so an image in JPEG 2000 or JBIG2 may be missing from the picture. The PDF's scripts, forms and annotations are off. `.mjs` joined the file types that the API serves for the CMS, for the worker.
- **Fallback:** a file that cannot be drawn within 15 s keeps the document icon, its name and its actions.
- **Verified:** real browser zoom from 50 to 200% and fast scrolling in Chromium, with no dark area and no scrollbar (before: up to 78%, and 6 of 155 frames). A CV with embedded fonts, Cyrillic, a gradient and a photo looks the same in Chromium, Firefox and WebKit, at one and three pixels per point. WebKit is Safari's engine; Safari itself is the Owner's to look at.
- **Gate on the final tree:** static checks and `audit:deps`, builds and `check:bundle` pass; 3711 unit, 817 integration and 16 build tests; browser tests with axe, 677 on Chromium, then one test added and the Profile's spec rerun (40). The public site did not change, so Firefox and WebKit were not run again for it.

## Plan Change Log

- 2026-12-30, the Owner approved `pdfjs-dist` for the CMS and amended "No PDF parser" (Boundaries, Never; "After the release" in Closure).
- 2026-12-30, the Owner's last three points: the first row's line, no progress for a small CV, no screen between two CVs (Implementation Notes).
- 2026-12-30, the Owner's third review: four refinements (Implementation Notes).

- 2026-12-30, the Owner's second review: seven refinements (Implementation Notes). The matrix row "CV removed" keeps its meaning; the CMS says it without the duration, in the Owner's words.

## Review Triage Log

Quick review, 2026-12-29. Five findings: four patched, one rejected.

| Location | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| `ImageDialog.tsx`, deletion step | [Cancel], Escape and a press outside work while the deletion runs, and the image is deleted anyway | medium | patch | Only [Delete image] looked at `busy`; the dialog's `onCancel` never did. EXPERIENCE.md "Dialogs" forbids it, and `ConfirmDialog.tsx` holds both back |
| `ImageDialog.tsx`, [Cancel] after "in use" | Keyboard focus is lost | medium | patch | `deleteMedia` reads the library again before it answers, so the tile has no [Delete] any more and `deleteRef` is empty; the focus effect then does nothing |
| `CvField.tsx`, `lib/cv.ts` | After a failed read of the file's name, [Download] is missing until the page is opened again | low | patch | `useCv` reads once per hash, and [Download] needed `ready`, although the hash alone gives the address. The name itself still needs a new visit |
| `related-records`, `adr-sibling-nav`, `section-rail` | The end of a wrapped title's shorter lines is still a link | low | reject | True, up to about 80px. A wrapped box takes the full width in CSS, a press there opens the link beside it, and a fix needs new markup or script. Told to the Owner at hand-over |
| `editor-images.spec.ts`, deletion by keyboard | A comment claims an Escape that the test never presses | low | patch | The test presses Enter on [Cancel] only |

## Design Notes

**Deleting an image** reuses the upload protocol backwards. Withdrawing the row is the one decisive step, and the database refuses it while anything references the image. If the process stops afterwards, what remains is an abandoned upload, which the next upload already cleans up. No migration, no new mechanism.

**Delivery:** one branch, one pull request, atomic commits per part; the 19.4 closure is the first (`08743fd`).

**Risk: medium**, as the ticket says. Personal data becomes public and objects are deleted for good, but the migration only adds and the backup code does not change. One quick review.

## Owner Learning Summary

AI-generated.

- **Let the database hold the rule.** The foreign key already refused to let a referenced image go. So deleting one is a single update that PostgreSQL may refuse, and the code around it only explains the refusal. The one case no reference covers, a withdrawn Project's last version, needed its own check, after the update and in a fresh snapshot.
- **Locks decide races, in one order.** Save and Publish lock what they place before they touch their references; a deletion locks the same row. Whoever comes second waits and then sees the result, so there is one winner and no deadlock.
- **A file named by its hash checks itself.** The same SHA-256 is compared by the database, the download, the build and the release, so a wrong, old or damaged CV stops the build instead of being published.
- **A link can cover a row without nesting.** A stretched layer keeps one native link, one tab stop and "open in new tab"; the price is that the row's text cannot be selected.

## Verification

**Commands:**
- The full gate of CLAUDE.md "Local verification", with PostgreSQL 18 -- expected: every step passes.
- `pnpm test:e2e:cross-engine` -- expected: passes on Firefox and WebKit (layout, focus and row links are engine-sensitive).
- `tooling/backup/test-local.sh` with a CV in the database -- expected: restored, same hash; an image deleted during a backup does not leave it incomplete after the retry.

**Tests:** unit for validation, mapping and headers; PostgreSQL for the constraints, the reference rules, Save against Delete in both orders, and the withdrawn-version rule; Chromium for the CV from upload to published page, Preview parity, deletion with keyboard and focus, link widths and row clicks; axe once per new state.

**Evidence for the Owner's review:** desktop (1440) and phone (390), Dark and Light: Contact, Menu, Work rows at rest, hovered and focused, the CMS list, the image dialog with its confirmation, and the CV control in both languages.

**On production, after the Owner approves merge and release:** a complete backup first, because of the migration. Then with the test PDF: upload, Preview, Publish, download in both languages, the response headers, replace, remove, and a refused file. After the replacement and the removal, record what `/cv.pdf` serves, by hash, from two networks. An old cached copy is recorded, not a failure, as long as the release itself is right. Then one unused image deleted; a restore rehearsal with the Owner's keys and a matching hash. The test PDF is removed at the end.
