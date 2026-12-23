---
title: 'Story 15.2: Media in builds, Preview and backups'
type: 'feature'
ticket: '2'
created: '2026-12-23'
status: 'done'
baseline_revision: '2eea865850faafdfe2adcc400f52c9bf427bcb35'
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

**Problem:** The Owner can place images in every rich-text field and see them in Preview, but cannot publish them: Publish and the export both refuse any image, because the public site has no copy of the files.

**Approach:** Publish records which images a live item uses. The export (v6) lists the images its pages show. The site build downloads exactly those WebP variants through the API, ships them as static files on Cloudflare Pages, and only then is the 15.1 publication block gone.

## Boundaries & Constraints

**Owner decisions (2026-12-23):**
- **D1** The build gets the files from a new API route, `GET /api/export/media/:assetId/:width`, with the existing export credential. GitHub Actions gets no access to the bucket.
- **D2** The image dialog's privacy line: "Location and camera metadata are removed. The image becomes publicly accessible when you publish content that displays it. Removing published content does not guarantee immediate removal of publicly distributed copies."
- **D3** Story 11.7's restore rehearsal (all 12 image files decrypted, each master matched its hash) is this story's restore evidence. It is not repeated; the full drill is 19.2's.
- **D4** One story, one PR; the plan's length is accepted.
- **D5** The race between Publish and a running build is an accepted limitation: withdrawn content may stay public until the next successful deployment, also when a later deployment fails. The runbook says so. The existing deployment order and concurrency safeguards stay; no new synchronization.

**Always:**
- The bucket stays private. Visitors get images only from Pages, so the deployed site needs neither the API nor Cloud Storage.
- A release holds exactly the variants its pages reference: nothing missing, nothing extra, never a master, file name or metadata.
- Every failure is closed: a missing, damaged or refused image stops the build before upload, and the old site keeps serving.
- Eligibility comes from published content only: the API hands an image to the build while the current live revision of a non-sensitive item places it. That a media record exists, or that a draft places it, never counts. The NDA blocks on Publish and export stay as they are.
- The build asks only for what its export lists, and the API decides again at each download. If they disagree, the build fails: it never skips the image, retries the refusal or falls back to other data.
- One capability for every rich-text field, through the shared renderer; Preview and the public page draw it the same. The Homepage and Work index stay text-only (15.1 D5).
- Public logs show counts and sizes only, never an asset id, hash, path or slug.
- Media keeps AD-12's cache rule for content: revalidated on every request, never `immutable`, because it can be withdrawn.
- Staging holds only synthetic or disposable images until the default compute account's Editor role is narrowed (`deferred-work.md`).

**Never:**
- Unpublish, Delete or removal verification (12.1, 19.3); NDA flags or checklist for media (16.1); media deletion.
- A public or signed bucket URL, a CDN, a new service, a new secret, a Google credential in GitHub, a new CI job or browser tests in CI.
- Snapshot storage, publication locks or migrations to keep export and downloads in step; a cache of images between builds or incremental downloads.
- New cache purging or deployment deletion. `deploy-site`'s existing steps and the Access protection of per-deployment addresses stay unchanged.
- Captions, cropping, AVIF, Open Graph images (18.1); changes to upload, processing or the backup job.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Publish with images | Valid Draft | Live; the pages show the images | Missing alt text: 422, as today |
| Image only in a Draft or Pending Changes | Live version without it | Absent from the export and release; the route answers 404 | — |
| Image only in Ukrainian text that is not shown publicly | English Fallback page | Absent from the export and release | — |
| Same image in several places or languages | — | One set of files, each placement its own settings | — |
| Image withdrawn before its download | A newer Publish commits; no other live item places it | 404, and the build fails at once, without a retry | Old site keeps serving; the newer Publish's own run deploys |
| Content changes during a build, its images still live | A newer Publish commits | This build finishes with its own export's list | The newer run replaces it, as for text today |
| Leftovers of an earlier build | Old files in `out/`, or extra files in the download folder | Never in the release | The release step refuses any difference from the export's list |
| Object missing from the bucket | `ready` row, no file | Build fails; the API's private log names the asset | "Deployment failed"; recover the image, Rebuild site |
| Cut-off or non-WebP answer | — | Retried up to 3 times, then the build fails | Nothing uploaded |
| Wrong credential, or an Owner session | — | 401, no bytes | — |
| Release over a Pages limit | > 20,000 files or a file > 25 MiB | The gate names the limit | Nothing uploaded |

</frozen-after-approval>

## Code Map

**What exists and is reused**
- `packages/contracts/src/routes.ts`: `MediaRef`, `mediaPath` → `/media/<sha256>/<width>.webp`. `render-media.ts` `checkRenderMedia` already requires `media` to equal the images the pages place.
- `apps/api/src/domain/render-media.ts` `pageMedia`: keeps only assets on real pages, so hidden Ukrainian images drop out. Both `build*RenderModelFromRevision` already accept `media`.
- `packages/public-ui/.../rich-text/RichText.tsx`: `srcset`, `sizes`, alt, decorative, Illustrative, width and alignment. No change expected.
- `apps/site/app/site-addressing.ts` `siteMediaHref`: already gives the public path (stale comment).
- `apps/api/src/application/media.ts` `variantKey`, `WORKING_MEDIA`; `adapters/media-storage.ts` `get`; `adapters/http/media.ts` streams a variant.
- `0013_media_asset.sql`: the `live` slot, its foreign key to `ready` assets and the grants exist. **No migration.** Do not edit the applied file's comment. No live revision holds an image, so no backfill.
- `tooling/site-release/release.mjs`: its cache comment already covers media; `/*` headers apply. No new rule.

**What blocks today**
- `apps/api/src/application/content-lifecycle.ts:869`: `media_blocked`, mapped in `http/projects.ts:281` and `http/profile.ts:147`; code in `contracts/src/problem.ts:27,128`; copy in `apps/cms/lib/publish-flow.ts:96,407`; also used by `e2e/cms/editor-modal.spec.ts:270`.
- `packages/contracts/src/project-render-model.ts:368-416`: v5 and `refuseMedia`.
- `apps/api/src/application/live-projects.ts`, `profile.ts` `readLiveProfile`: read no media. `readLiveProjects` also feeds Profile Preview's featured Projects, which would fail for a live Project with an image.
- `tooling/site-release/verify.mjs:63` `ATTR`: checks `href` and `src`, never `srcset`.
- `apps/api/src/testing/lifecycle-seed.ts`: writes no media references. `e2e/support/preview.ts` `compositionTree`: maps `href` only. `static-host.mjs`: no `.webp` type.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/project-render-model.ts`, `render-media.ts`, `index.ts` -- export v6 without the refusal; `exportMediaFiles(export)`: each variant once, with asset id, width and public path; unit tests -- one list for download, copy and check.
- [x] `apps/api/src/application/media-references.ts`, `content-lifecycle.ts` -- Publish empties both slots and writes `live` from the body it publishes; remove `media_blocked` -- the lock order and every other rejection stay.
- [x] `apps/api/src/application/media.ts`, `live-projects.ts`, `profile.ts`, `domain/project-export.ts` -- read `live` media in the export's snapshot and pass it to the builders.
- [x] `apps/api/src/adapters/http/export.ts`, `production.ts`, `testing/test-app.ts`, `route-policies.test.ts` -- the media route (D1): `ready` asset, listed width, and a `live` reference from an item whose current live revision has `nda_effective_sensitive = false`; otherwise 404. Integration tests, each a 404: no reference, draft only, unpublished item with a leftover `live` row, sensitive live revision. `no-store`; share the streaming code with `media.ts`; log the asset id when the object is missing.
- [x] `tooling/site-release/fetch-media.mjs` (new) -- download the list into an empty folder, four at a time: no redirects, a timeout, at most 25 MiB, three tries for network errors, 5xx and damaged bodies only, while 401 and 404 end the build at once; check type and that the RIFF size equals the length. Credential from the environment. Unit tests against a local server.
- [x] `.github/workflows/deploy-site.yml`, `tooling/deploy-site-wiring.test.mjs` -- step "Fetch the images" after the schema check, `SITE_MEDIA_DIR` for the build -- same job, same secret.
- [x] `apps/site/scripts/finalize-export.mjs`, `package.json` -- copy exactly the listed files from `SITE_MEDIA_DIR` to `out/media/`; a missing one deletes `out/` and fails. Build test: an old file in `out/media/` and an extra one in `SITE_MEDIA_DIR` do not reach the result -- `build:export` already empties `out/` first. Never use `public/`: it would ship fixture images.
- [x] `tooling/site-release/release.mjs` -- refuse the release unless its `media/` files equal the export's list, both ways -- the only gate that still has the export.
- [x] `tooling/site-release/verify.mjs`, `static-host.mjs` -- both directions: every `/media/` address in `src` or `srcset` has its file, and every file under the release's top-level `media/` has the form `<sha256>/<width>.webp` and is referenced by a page. Only that folder is checked for orphans: fonts and icons live in `_next/static/media/`. Also the Pages limits; `fileName` and `uploadedAt` as Owner-only markers; unit tests per failure.
- [x] `apps/site/fixtures/` -- v6, small synthetic WebP files, and an image in each kind of field, meaningful, decorative and Illustrative, with width and alignment -- CI's "Release dry run" then covers images.
- [x] `apps/api/src/testing/`, `e2e/support/preview.ts`, `e2e/cms/preview-parity.spec.ts`, `e2e/site/` -- seed the fixture's assets; compare `src` and `srcset` through the address map; image specs, one tagged `@cross-engine`.
- [x] `apps/cms/lib/publish-flow.ts`, `components/image-dialog/ImageDialog.tsx`, `contracts/src/problem.ts` and their tests -- remove the refusal; new privacy line (D2).
- [x] Documents: AD-7, AD-16, AD-18, AD-20, AD-24, EXPERIENCE.md, DESIGN.md, README, `docs/operations.md` (rollback, withdrawn content as in D5, a missing image, cost), a "Published images" row in `docs/staging-checklist.md`.

**Acceptance Criteria:**
- Given an image in each kind of rich-text field (Overview, Role, Key Outcomes, Experience, Case Study, ADR), when the item is published and built, then both languages' pages load it from `/media/` with its alt text or empty alt, label, width and alignment.
- Given a published item, when its draft gains, loses or swaps an image, then the export is byte-identical until Publish.
- Given an asset used only by a draft, an unpublished item or a sensitive live revision, when the build credential requests it, then the answer is 404 without bytes.
- Given a failed Publish, then the live references, the live revision and both versions are unchanged.
- Given any built release, then its media files, the export's list and the addresses its pages reference are the same set, other static assets are not touched by that check, and the Homepage and Work index hold no image.
- Given an image withdrawn between export and download, when the build asks for it, then the build fails, nothing is uploaded and the served version does not change.
- Given the fixture pages, when Preview and the static page are compared, then their DOM matches after address mapping, and the pixels match on one page with images.
- Given the API and the bucket are unreachable, when a deployed page loads, then its images still load.
- Given a live Project with an image that the Profile features, when Profile Preview opens, then it renders.
- Given 320 px or 200% text in either theme, then no public image causes sideways scrolling, and axe reports nothing serious.

## Implementation Notes

Implemented 2026-12-23 on Node 26.13.0.

- **Shared streaming:** `apps/api/src/adapters/http/media-variant.ts` reads the address and streams the object for both media routes; each route decides on its own who may have the variant.
- **Media in the snapshot:** `mediaOf(slot)` replaces `WORKING_MEDIA` and reads the working or the live references in the item's own statement.
- **Release checks:** an `href` to an image does not count as a page showing it; only `src` and `srcset` do.
- **Fixture:** three synthetic pictures (a diagram, a photo, a card), nine WebP files, 41 kB, made by the API's own processing. They are placed in the case study, ADRs 1 and 2 and one Experience entry.
- **Browser tests:** the editor's test server takes the fixture's assets through a new test-only probe, `POST /__test/e2e/seed-media`.
- **`next dev`** does not show images, because only the finished build has the files and `public/` is ruled out. The README says so.
- **Not verified locally:** the real bucket, the real `deploy-site` run and Cloudflare Pages; verified on staging after the merge (see "Closure").

## Plan Change Log

## Review Triage Log

One quick review, 2026-12-23. No defect found in Publish, export, download, copy or release.

| Finding | Verdict | Evidence and result |
|---|---|---|
| No test checks the Profile's image at 320 px or with 200% text | medium | True: no spec ran the reflow check on a Profile page. Patched in `e2e/site/images.spec.ts`, both themes; it passes, so there was no layout fault |
| `next dev` shows broken images | low | True: only `finalize-export.mjs` places the files. README note |
| `profile.spec.ts` relies on another spec having seeded the image | medium | True: three tests save the fixture's Experience before any seeding of their own. Patched with a `beforeAll` |
| AD-12, AD-20 and the `ci.yml` comment do not name the new release checks | low | True. Patched |
| The plan holds no results, notes or learning summary | low | It was pending until after the review. Filled in |

Added by the implementer after the same check: a test that an image stays downloadable while another live item, or a newer Publish, still places it.

## Owner Learning Summary

*AI-generated.*

- **Two decisions, two moments.** The export says which images the pages need; the API checks again when each one is downloaded. If the answers differ, the build stops. Skipping the image would publish a broken page, and serving it anyway would publish something withdrawn.
- **A gate needs both directions.** "Every image on a page has its file" finds broken pages. "Every file is on some page" finds leaks. Only the two together say that the sets are equal.
- **Private storage, public copies.** Visitors never touch the bucket, so its settings cannot leak a draft and the site works while the API is down. The price: a withdrawn image is gone only after the next successful deployment and after the edge caches expire.

## Design Notes

**The path of an image.** Publish writes the `live` reference in its transaction → the export lists `media` in one database snapshot → `deploy-site` downloads those variants → the site build copies them → the gates compare files with pages → encrypted artifact → Pages. Publish, Rebuild site and the CMS statuses do not change: an image failure is an ordinary failed run.

**Three separate barriers against a leak.** The export lists only images on public pages; the route checks live and non-sensitive again; the release gates refuse any file that the export does not list or no page references. One known difference: the route would also serve an image from published but hidden Ukrainian text. Only the build credential can ask, the build never does, and an exact match would mean rebuilding the export for every image.

**Consistency.** The files are named by the master's hash and never change once `ready`, so the only divergence is a withdrawal. Before the download, the build fails (matrix). After it, the build may still deploy the image it was allowed to fetch, until the newer Publish's queued run replaces it: the same window as for text, accepted (D5). It ends only with a successful deployment: if that run fails, the image stays public until one succeeds. If that Publish's dispatch failed, the CMS shows "Not yet deployed" with Rebuild site.

**Withdrawn images: three different things**

| | What stays | Who can reach it | Today's handling, unchanged |
|---|---|---|---|
| Edge cache | Copies of removed files, up to about seven days (V1, R3) | Anyone with the address | None on `pages.dev`: a new deployment does not clear it, and it has no purge |
| Earlier deployments | Whole old releases at their own addresses | Nobody without Access | `deploy-site` deletes them after each successful deployment (story 9.15); if that step fails, they wait behind Access for the next run |
| Rollback | — | — | A revert rebuilds from the current export, so it brings nothing back. Re-running an old deploy job is refused by the version check |

Two manual actions could bring a withdrawn image back: promoting an old deployment in Cloudflare's dashboard, which AD-24 forbids after a removal, and restoring an older database, after which nothing rebuilds before the Owner's review (AD-21). The runbook will name both, and will say that withdrawn content stays public until the next successful deployment, a failed one in between included, and in edge caches for up to about seven days after it (D5).

**Order of deployment.** The API and site deploy from one commit. In between, a v5/v6 mismatch stops the build and the old site keeps serving, as for v4 to v5.

**Rolling back the code.** Code older than 15.2 refuses an export with images: remove them from live items, publish and wait for Live before reverting. The same procedure as featured Projects.

**Host limits** (Cloudflare's documentation, read 2026-12-23): 20,000 files per site and 25 MiB per file on the Free plan. The fixture export is 127 files and 3.1 MB. At five files per image at most (the master never ships), about 3,900 images fit.

**Actual risks**
1. *Withdrawn images stay reachable* in edge caches (table above). Accepted already; it now covers images. Hence synthetic images only on staging, and 19.3 before NDA content.
2. *What a picture shows.* No check can read a client's logo or a confidential screenshot. The Owner's look at Preview is the only control until 16.1's checklist.
3. *One lost file blocks every deployment*, not only its page. Deliberate; mitigated by the retries, the private log line and the recovery steps in the runbook.
4. *Traffic cost.* Every build downloads every live image. Google's list price from Frankfurt is $0.12 per GiB, with no free first GiB (read 2026-12-23); bucket to Cloud Run in one region is free. Assuming 50 images of about 1 MB in all variants and 100 builds a month, that is about 5 GB, or $0.60. Staging records the real size. Look again above 20 GB ($2.40) a month.

**Hypothetical, not built for:** the 20,000-file limit; hash collisions; resumable downloads; two API instances (staging runs one).

**For 12.1:** Unpublish must empty the `live` slot, and "media only it used" can be read from it.

**For the PR description:** name both preparatory commits: `37d8a6e` (closure of Story 11.7) and `2eea865` (CMS build ids the API accepts).

## Verification

**Results (2026-12-23, final tree, Node 26.13.0, PostgreSQL 18.6):**
- Format, lint, motion lint, typecheck, tokens, workflows, dependency audit, build, public bundle: pass.
- Unit 3159, build regression 12, integration 721 (in three shards, each on its own PostgreSQL container): all pass.
- `pnpm test:e2e` (Chromium): 545 passed. Cross-engine: Firefox 114 passed, WebKit 114 passed.
- Release dry run on the fixture, with the local browser gate: 24 pages, 9 images, axe in both themes, no finding.
- Manual: a photo and a diagram on the built case study at 320 and 1280 px, in both themes: inside the column, sharp, no sideways scrolling. The Owner's visual review passed.

**Commands:**
- While iterating: the unit, integration and Playwright files a change touches.
- On the stable tree, once: the full gate from CLAUDE.md "Local verification", on Node 26.13.0 -- expected: all pass.
- `pnpm test:e2e:cross-engine` -- expected: pass; image layout depends on the engine.

**Levels:** unit for the schema, file list, download, copy and gates; PostgreSQL for the live references, the snapshot and the route's authorization, one test per refusal; a real build for a missing image; the browser for rendering, parity and axe, locally only.

**Manual checks:**
- One photo and one diagram on the built site at 320 and 1280 px, both themes, for the Owner's review.

**Staging, after merge, synthetic images only:**
- Publish a Project and the Profile with images: status reaches Live; pages match Preview; responses are `image/webp`, revalidated and `noindex`; the bucket and `/api/media/…` still refuse anonymous reads.
- An image added only to a draft is absent from the site; its public address answers 404.
- Replace a published image: the new one shows, and the time the old address keeps answering is recorded, not judged.
- Record the build's image step time, file count and size.

## Closure (2026-12-23)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's visual review and merge approval, and the Owner's final staging approval (2026-12-23). Merged as **ce64e59** (PR #73, merge commit pinned to head 6fa6ff1; the branch also carried the closure of 11.7, `37d8a6e`, and the CMS build id fix, `2eea865`).

- **PR checks:** CI run 51421899655 passed on the final head. CI runs no browser or accessibility tests; the local results are under "Verification".
- **`main` run 51422851907:** every job passed on the first attempt: API revision `portfolio-api-staging-00029-x92`, export v6, site deployed at content version 12, Staging smoke 7 of 7. The 11 public pages kept their text.
- **Published images,** synthetic only, published by the Owner from the CMS (details in `docs/staging-checklist.md`):
  - *Deployments:* the Project (run 51425646073), the Profile (51426089219) and a replaced image (51428580565) all reached Live. The image step took 1 s for 21 files, 0.11 to 0.14 MiB.
  - *Files:* identical to the bucket's, without metadata, revalidated and `noindex`. Each screen size loaded a fitting width, from the site's own host only.
  - *Preview:* the Owner found the pages equal to their Previews.
  - *Access:* the export, both media routes and the bucket refuse anonymous requests. An image that only a draft places is in no public file, and its public address answers 404.
- **Accepted limitations:**
  - Withdrawn content stays public until the next successful deployment (D5). After it, edge copies can last about seven days: the replaced image's old address answered 404 past the cache, but was still served from the edge six minutes later. 19.3 owns removal safety.
  - One lost image file blocks every deployment until it is recovered.
  - The build's route would also give an image from published Ukrainian text that is not shown yet, to the build credential only.
  - `next dev` shows no images. Code older than this story refuses an export with images.
  - Staging holds synthetic or disposable images only, until the default compute account's Editor role is narrowed.
- **Library clean-up:** at the Owner's request, four unused earlier uploads were removed from staging by hand (rows first, then their 12 objects). The CMS has no media deletion (AD-16).
- **Deferred** (`deferred-work.md`): some requests answered Cloudflare's 500 for about 70 s after one of the three publishes. A pre-launch reliability investigation; the link to the deletion of superseded deployments is an unconfirmed hypothesis.
- **Next:** 16.1, the NDA checklist at Publish, which waited for this story.
