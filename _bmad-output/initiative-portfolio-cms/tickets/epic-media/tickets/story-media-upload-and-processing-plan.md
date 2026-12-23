---
title: 'Story 15.1: Media upload and processing'
type: 'feature'
ticket: '1'
created: '2026-12-22'
status: 'done'
baseline_revision: '5743f37062328c9ae73be7a461f669b9fff0b6fc'
route: 'full'
route_source: 'auto'
risk: 'high'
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

**Problem:** The Owner cannot put images into content. Uploads carry risks the CMS does not handle yet: hostile files, location metadata, and drafts becoming public.

**Approach:** The Owner uploads an image from the shared rich-text editor. The API validates it, strips metadata, re-encodes it to WebP variants, and stores them privately (AD-16). One image node, added to the shared schema, editor and renderer, serves every rich-text field (AD-18). Publishing images stays blocked until 15.2 delivers them to the site.

## Boundaries & Constraints

**Owner decisions (2026-12-22):**
- **D1** Google Cloud Storage in `europe-west3`, native API, no stored key.
- **D2** The master's longest side is at most 2560 px.
- **D3** CMS Preview shows images through the private, Owner-only route.
- **D4** "Choose an uploaded image" in the editor dialog; no Media page.
- **D5** The Work index and Homepage show the Overview's text only.
- **D6** The "Illustrative" label is included now.
- **D7** FR-8 is amended: an image placed inside a field appears where the Owner put it.
- **D8** One story, one PR.

**Input:**
- JPEG, PNG or WebP, at most 10 MiB and 40 megapixels, checked by file signature and decoder, never by name or declared type.
- Animated WebP and PNG files are refused. A phone JPEG that embeds extra pictures is accepted; only its main picture is used.
- Checks run in this order: CSRF, Owner session, free upload slot, declared size, body (counted while read), signature, header (pixels, frames), decode. A request refused by the first three never has its body read.

**Output:** auto-oriented, sRGB, no EXIF, GPS, XMP or ICC. One master, plus variants at 320, 640, 960, 1280 and 1920 px, never upscaled; an image narrower than 1920 px also gets one at its own width.

**Resource limit:**
- Each API instance has **one upload slot**. It covers reading the body and processing, so at most one raw file and one decoded image are in memory.
- A second upload is refused at once with 429 and a retry time. It never waits and never has its body read.
- The slot is released when processing has really ended, also after an error, a 30 s processing timeout or a lost connection.
- Every other request is unaffected: image work uses one library thread, off the event loop.

**Asset lifecycle.** PostgreSQL decides what exists; an object without a `ready` row means nothing.

| Step | PostgreSQL | Cloud Storage | If it stops here |
|---|---|---|---|
| 1. Process in memory, hash the master | — | — | Nothing to clean up |
| 2. Claim the hash in one statement (`content_hash` UNIQUE) | New row `processing`; or the existing `processing` row is taken over; or a `ready` one is returned and the upload ends | — | Row is invisible |
| 3. Write every object | — | Keys from asset id and hash, so a repeat overwrites the same keys | Row is invisible, objects private |
| 4. Finish | `processing` → `ready` | — | If only the answer was lost, a retry returns the asset |

- **Only `ready` assets** are listed, served or referable. The database enforces the last one: a reference's foreign key includes the state `ready`, so a referenced asset cannot go back.
- **Repeating an upload is the recovery.** It ends in one row and one set of objects.
- **Clean-up:** each upload first removes at most one `processing` asset untouched for 24 h: it locks the row, deletes its objects, deletes the row, commits. Taking over a row resets that clock and needs the same lock, so the two cannot collide. A failed clean-up is logged and never fails the upload.
- `ready` assets are never deleted in v1.

**Several API instances (Owner, 2026-12-22).** The lifecycle stays correct when instances overlap, for example during a deployment. PostgreSQL row locks, the unique hash and the database clock decide everything; no instance relies on its own memory or clock for it.
- *Same file on two instances:* both end up on one row and write the same keys. The first to finish sets `ready` and the variant widths. The other then finds no `processing` row, reads the asset again and returns it if it is `ready`; otherwise the upload fails and can be repeated.
- *Takeover* rewrites every object and never assumes that an earlier attempt left any.
- *Clean-up* skips rows another instance has locked and checks the 24 h again under the lock. A takeover that waited for a clean-up finds the row gone and starts a new one, whose new id gives new keys, so the clean-up cannot delete its objects.
- *Late writer:* an upload stops writing five minutes after its claim, far below 24 h, so a stalled instance cannot write into an asset that was cleaned up.
- The upload slot is per instance on purpose: it protects that instance's memory, not the data.

**Privacy:**
- The bucket enforces public access prevention and uniform access. The API's service account gets a role with only `storage.objects.create`, `get` and `delete`, on this bucket only.
- Media responses, errors included, are `private, no-store` and need the Owner session. No signed or public URL is ever made.
- The raw file is never written to disk, the database or the bucket.
- The original file name is Owner-only: never in a key, log, render model or public output.

**Content semantics:**
- The image node is a top-level block that names an asset, never a URL.
- Each placement has its own alt text, meaningful or decorative choice, and Illustrative label. EN and УКР use the same asset, uploaded once, with independent settings.
- A meaningful image without alt text can be saved but not published. A decorative one has empty alt text and cannot be Illustrative, because a decorative image carries no information to label.
- The Anonymized-employer check (AD-9) covers alt text.

**Publication gate until 15.2:** Publish refuses an item containing an image (409, own code, plain message in the CMS). Independently, the export refuses any image node or media data, so the old site keeps serving. Published items, their export and the public site do not change.

**CI and staging:** no new job, workflow, service container or gate. Staging holds only synthetic or disposable images until media backup and restore works (11.7, 15.2). Infrastructure changes need the Owner's approval at the time.

**Never:**
- Site build copies, export v6, lifting the gate, or media in backups (15.2, 11.7).
- Cropping, captions, galleries, pasted or dropped files, AVIF, a CDN or a public bucket.
- NDA flags on media (16.1), queues, workers, cron jobs, coordination between instances, a storage SDK or service account keys.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Valid upload | 9 MB photo, rotated, with GPS | Asset `ready`, upright, no metadata | — |
| Same file again | Asset `ready` | The existing asset, no new objects | — |
| Too large | Over 10 MiB or 40 MP | Nothing stored | 413 naming both limits |
| Wrong type | SVG, GIF, HEIC, renamed file, animated file | Nothing stored | 415 naming the formats |
| Damaged or too slow to decode | Truncated JPEG | Nothing stored, slot free again | 422 |
| Second upload while one runs | Another tab | First continues | 429 with retry time |
| Storage fails midway | Row is `processing` | Not selectable; retry finishes it | 502, "The file was not added" |
| Session expires during upload | — | Editor content kept | 401, existing session banner |
| Unknown or unfinished asset | Crafted Save | Nothing written | 422 on the field |
| One image in EN and УКР | Different alt text and labels | Each kept separately, one asset | — |
| Field holds only an image | Draft | Kept on Save, never treated as empty | 422 at Publish: add text |
| Item with an image | Publish | Nothing changes | 422 for missing alt text first, then 409 |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/rich-text.ts`: add the node `{type: "image", attrs: {assetId, alt, decorative, illustrative}}` to `blockSchema` as rule R10; body `schema_version` stays 1. `richTextBlockTexts` feeds the employer check in `profile.ts` and must yield alt text. `richTextHasText` keeps ignoring images.
- `packages/contracts/src/routes.ts`: `MediaRef` and `mediaPath` exist; reuse. `problem.ts`: 413, 415, 422, 429 and 502 exist; add `media_publish_blocked` (409).
- `packages/contracts/src/project-render-model.ts`, `profile-render-model.ts`: optional `media: MediaRef[]`; docs stay unchanged and the renderer looks assets up by id. `exportSchema` (v5) refuses both.
- `apps/api/migrations/0013_media_asset.sql` (new): `media_asset` and `media_reference (source_item_id, slot, asset_id)` with a constant `ready` state column in its foreign key, as `slug_registry` does with `type`. A separate table, because `content_reference` targets only items.
- `apps/api/src/application/content-lifecycle.ts`: `saveItem`, `discardItem` and `publishItem` maintain the `working` slot and hold the gate, for both types. 15.2 writes `live`.
- `apps/api/src/adapters/`: new `media-storage.ts` (put, get, delete; `fetch` with bounded timeouts, as in `github.ts`; token from the metadata server), `image-processing.ts` (sharp), `http/media.ts` (routes and the slot). `production.ts` requires `MEDIA_BUCKET`. The in-memory store lives in `src/testing/`.
- `policies.ts`: the Owner check already runs in `onRequest`, before the body is read. Take the slot after it, in `preParsing`. `route-policies.test.ts`: route inventory.
- `Dockerfile`: three allocator settings (Design Notes).
- `apps/cms/lib/project-form.ts`: `richTextIsBlank` reads text only, so an image-only field would be dropped on Save. Fix it. `docTexts` and `richTextPlain` need review.
- `apps/cms/lib/rich-text-extensions.ts`: image node; `sanitizePastedHtml` keeps dropping pasted `<img>`.
- `apps/cms/components/rich-text-editor/RichTextEditor.tsx`: toolbar button and dialog. Upload uses `XMLHttpRequest`, because `fetch` has no upload progress.
- `packages/public-ui/src/components/rich-text/RichText.tsx`: `<img>` with `srcset`, `sizes`, `width` and `height`, addressed through an app-supplied function beside `RouteHref`. `WorkIndex` and `FeaturedWork` leave images out (D5).
- `.github/workflows/ci.yml` (existing deploy step): `MEDIA_BUCKET`, 1 GiB, 120 s. `tooling/ci-workflow-wiring.test.mjs` pins the old values. `tooling/staging/provision.sh`: `media`.

## Tasks & Acceptance

**Execution:**
- [x] Contracts: node, limits, publish rules, media shapes, export refusal; unit tests for each rule.
- [x] `0013` and the reference lifecycle; integration tests for grants, Save, Discard, a refused reference to a `processing` asset, and the gate.
- [x] Processing: sharp 0.35.5 (already in the lockfile through Next.js), one thread, no cache, only the JPEG, PNG and WebP loaders. An animated PNG needs its own header check (`acTL`): sharp reports it as a still image. Tests generate small files; none is committed.
- [x] Storage and lifecycle: unit tests stop after each step of the lifecycle table and repeat the upload; integration tests on two database connections, one per race: the same file claimed twice, both finishing, two clean-ups at once, and a takeover during a clean-up.
- [x] Routes: `POST /api/media` (raw image body), `GET /api/media` (newest first), `GET /api/media/:id/:width` (streamed); all `owner`. Tests: a refused request's body is never read; the slot frees after success, error, timeout and disconnect.
- [x] Render models, renderer, Preview addressing.
- [x] Editor: insert, edit and remove; upload or choose; progress and failure as in EXPERIENCE.md "Media field".
- [x] `provision.sh media`, idempotent like its other steps: storage API, bucket (region, uniform access, public access prevention, 7-day soft delete), custom role, binding, `MEDIA_BUCKET` variable. The Owner approves the run; it must come before the merge.
- [x] Documents: AD-7, AD-16 (native API instead of S3, master cap), AD-18, AD-20, AD-22, EXPERIENCE.md, DESIGN.md, PRD FR-8, README (configuration, cost, rollback, local use), a staging row.

**Acceptance Criteria:**
- Given a phone photo with GPS data, when it is uploaded, then the store holds exactly the master and its variants, none contains metadata or equals the raw file, and the image is upright.
- Given an upload stopped at any lifecycle step, when the same file is uploaded again, then one `ready` asset with one set of objects exists.
- Given two API instances, when both receive the same file at once, or one takes over an asset while the other cleans up, then one `ready` asset remains with all its objects.
- Given one upload running, when a second starts on the same instance, then it gets 429 and other API requests still answer normally.
- Given a signed-out visitor, when they request any media address, then they get 401 and no bytes.
- Given a draft with an image, when the export runs, then it is identical to the one before the image was added.
- Given each kind of rich-text field, when the Owner inserts, saves and reloads, then the image and its settings are unchanged.
- Given an image used in EN, when the Owner chooses it in УКР, then no second upload happens and each placement keeps its own settings.
- Given a published item, when an image is added to its draft, then Publish is refused, the live version is unchanged, and removing the image makes Publish work again.
- Given only a keyboard or a screen reader, when the Owner inserts, edits and removes an image, then every step works, start, completion and failure are announced, and focus returns to the editor.
- Given 320 px or 200% text in either theme, when the dialog or an image is shown, then nothing is clipped or scrolls sideways.

## Implementation Notes

**Owner's limits for the build session (2026-12-22):** no commit, push, PR, stash, reset or clean; no `gcloud`, `provision.sh` or `gh` command that changes real resources (write the command, never run it). A stalled or expired upload must be proven unable to touch a replacement asset or its objects. Browser tests stay local; no new CI job or gate.

**Implementation choices (2026-12-22):**
- *A stalled clean-up.* The plan covered a clean-up that commits. One that stalls and loses its row lock could still delete by the old keys after a takeover of the same row. So a row whose claim is 24 h old gets a new id when it is claimed again: new keys, which no clean-up knows.
- *A stalled upload* asks PostgreSQL before every write, and in the finishing statement, whether its own claim is younger than 5 minutes. A write already under way when it stalled can at most leave a private object under a dead id.
- *Database connections.* A connection lost while a transaction is idle crashed the API process (an unhandled `pg` error, found by the race test). The clean-up is the first transaction to wait on the network, so `adapters/db/client.ts` now handles it for every pooled client.
- *Creating a Project* can carry images too, so create checks and writes references like Save.
- *Publish* refuses a value that holds an image and no text, in optional fields and in Ukrainian as well: such a value counts as absent, and its image would silently disappear.
- *Slot:* held until the objects are stored, not only processed, so output buffers stay bounded too. After a cancelled upload the next one may get 429 until the running step ends (about a second here).
- *File name:* sent in a header, because the host logs URLs.
- *Object keys* are AD-16's. The claim avoids `OLD` in `RETURNING` (AD-3).
- Alt text is at most 500 characters. WebP quality is 90 for the master and 80 for variants.

**Owner refinements (2026-12-23), after the manual review.** Six, all within this story; processing, storage, privacy and the publication gate are unchanged.
- *Width and alignment* are optional attrs of the image node, so they belong to the placement: `width` 10 to 95 (percent of the content column, steps of 5) and `align` `center` or `right`. The defaults, the whole column and left, are never stored: one stored form for each look, and no change for an image without them. Steps, because the public pages' CSP allows no inline style, so each width is a rule; one mixin (`public-ui/src/styles/_image-placement.scss`) draws them on the page, in Preview and in the editor.
- *Resizing:* handles on the free edges of the image's own box; a drag is one undo step. The dialog has the same width as a slider, and the alignment as three buttons.
- *In the text* only the image, its Illustrative label and "Alt text missing" are shown. The half-screen height limit in the editor is gone, because it broke the stored width.
- *One click or tap* on the image opens the dialog; Enter does by keyboard, and Shift+Enter starts a paragraph beside the image, as Enter did.
- *Scroll lock:* `apps/cms/lib/modal-dialog.ts` opens both dialog components, so every CMS modal has it.
- *Second round (2026-12-23):* a press outside a modal dialog cancels it as Escape does (the pop-ups already closed that way; Preview's View options keeps story 17.1's rule); three alignment buttons in the image's top right corner, by keyboard reached with Tab from the selected image (the one exception to "Tab leaves the field"); no ring around a dialog whose text was clicked. Escape is handled by the shared dialog hook itself, because the browser's own handling does nothing when anything else has claimed the key (the Owner reported a dialog that stayed open; not reproduced otherwise, and confirmed fixed by the Owner).
- *Owner approval, 2026-12-23:* the implementation and every refinement reviewed by hand and accepted.
- *Provisioned, 2026-12-23, with the Owner's approval:* `provision.sh media` on staging. Verified: the bucket in `europe-west3`, public access prevention and uniform access on, 7-day soft delete; `api-staging` with create, get and delete on this bucket only and no project role; no public binding, no service account key; `MEDIA_BUCKET` set; nothing else in the project changed. The first run stopped at the role binding, because the new role had not propagated; the same command, run again, finished. Deferred: the default compute service account's Editor role (`deferred-work.md`).
- *Merged, 2026-12-23:* PR #68, merge commit 4f68e6a; `main` run 51198488441 green, staging included. The automated staging checks passed on the real bucket, the 404 for a missing object among them (`docs/staging-checklist.md`, "Media upload"). The Owner approved staging the same day: see "Closure".

**Results on the final tree, after the Owner refinements (2026-12-23):**
- *Gate:* every command passed: 3,091 unit, 697 integration and 11 build-regression tests, and 530 Chromium browser tests with axe in both themes.
- *Cross-engine:* 112 passed on Firefox and 112 on WebKit; these cover the public site only.
- *Image and modal specs on the other engines* (Chromium-only in the suite; run by hand from temporary copies): WebKit 22 of 22, a tap included, with Option+Tab, Safari's key for buttons; Firefox 20 of 21, with forbidden characters that Playwright's `fill` keeps there. The one failure ends in a scripted paste event, whose clipboard Firefox leaves empty; a real paste of outside HTML in Firefox passed on 2026-12-22. Left out: the forced scrollbar and dragging by finger (Chromium-only tools), touch in Firefox, and axe in Firefox, whose page it crashes.
- *Memory over HTTP* (2026-12-22; the refinements touch no API code but the names of two render-model fields), built image, 1 CPU, 1 GiB, arm64 Mac, stand-ins for Google's two services: a 40 MP 16-bit interlaced PNG (5.3 MiB) 20 times in a row: peak 496 MB, 94 to 109 MB after an upload, 1.6 to 1.7 s each; two at once: one 200, one 429; a disconnect during processing: 429 until it ended, then free after about 0.7 s; 12 uploads cancelled within 30 ms: the next one succeeded; no kill; 767 health checks, none failed, slowest 85 ms.
- *Races:* three guards were removed one at a time (new id, claim lifetime at the finish, check before each write), and each removal failed a test.
- *Quality:* 13 px text in a 1,400 px diagram is as legible in its own-width variant as in the source.
- *Setup command:* run only against stubbed `gcloud` and `gh`; flags checked against the installed CLI's help. Run for real on 2026-12-23 (above).
- *Not run before the merge:* the staging checks (see "Closure"), a screen-reader pass, and touch scrolling behind a dialog on a real phone.

## Plan Change Log

## Review Triage Log

| # | Source | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | quick | The upload slot leaks for good when the client disconnects during the Owner session check | high | patch | Reproduced over HTTP on the built routes with a 300 ms check: headers only, partial body and whole body each left every later upload at 429. `close` had fired before `preParsing` listened, and `readBody` never settles on a destroyed stream. |
| 2 | quick, build session | An upload without a body and without `Content-Type` answers 500 | low | patch | Reproduced: Fastify skips the parser, so `request.body` is `undefined`. The slot is released; the CMS always sends a type. |
| 3 | quick | Keyboard focus is lost when an upload starts | medium | patch | `send()` unmounts the focused button and sets `nextFocus` only for the outcomes, so nothing in the dialog has focus while a file uploads. |
| 4 | build session | The alt text error is cleared on a change, not checked again | low | patch | `ImageDialog.tsx` calls `setError(null)` in `onChange`; EXPERIENCE.md "Validation (CMS standard)" asks for a re-check on every change after a failed attempt. |
| 5 | build session | Three edited comments are no longer wrapped | low | patch | `content-lifecycle.ts` header, `profile.ts` publish tier, `rich-text.ts` `textBlocks`. |
| 7 | refinements | Escape pressed repeatedly while Publish runs closes the dialog natively; the page stays locked and the refusal is invisible | medium | patch | Reproduced in Chromium: the third Escape closed it, `overflow: hidden` stayed after the 409. The invisible dialog predates this story; the stuck lock was new. Fixed for both: a dialog that is still wanted comes back. |
| 8 | refinements | A field that starts with an image shows it selected, with handles, before anybody touches it | low | patch | Reproduced on load: solid outline, handle visible. |
| 9 | refinements | The end of a drag stored the last drawn width, not the release's; a drag back to the start stored a change nobody sees | low | patch | `end` read the state of the last render, and zero movement returned early. |
| 10 | refinements | On the smallest images the handles covered most of the image, so a press missed it | low | patch | 12px of each 24px handle lay on an image about 26px wide at 320px; now 4px do. |
| 6 | implementer | README "Check it locally" `docker run` recipe lacks required variables | low | defer | Broken since story 7.1; this story adds one more missing variable, `MEDIA_BUCKET`. |

Rows 1 to 5 and 7 to 10 are fixed, each with a test but the comments (5). Row 1's reproduction and its regression test (headers only, partial body, whole body) both show the slot free again.

## Owner Learning Summary

*AI-generated.*

- **The database decides, the bucket only stores.** Two systems cannot commit together, so one has to be the truth. An object without a `ready` row means nothing, which turns every half-finished upload into harmless rubbish, and "upload it again" into the whole recovery procedure.
- **New names beat locks for stalled work.** A lock protects only while its connection lives. A clean-up that lost its lock could still delete files, so an old upload gets a new id, and with it new file names, before anyone reuses it. Old work then has nothing in common with the replacement.
- **Memory is a limit to design for.** A 5 MB file can become hundreds of MB of pixels. One upload at a time, a pixel limit checked before decoding, and an allocator that gives memory back keep the worst file under half of the container.
- **"Released at the end" needs an end.** The review found that a client leaving during the session check never triggered the release, and every later upload was refused. The test had only covered leaving later. Each point where a request can stop needs its own case.

## Design Notes

**Memory, measured 2026-12-22** in the real API image with the server running: 1 CPU, 1 GiB unless noted, synthetic 40 MP files, processing inside the API process, health check polled throughout. An arm64 Mac, so Cloud Run will be slower.

| Case | Peak memory | Result |
|---|---|---|
| API idle | 70 MB | — |
| JPEG photo, 8.9 MB | 271 MB | 2.7 s |
| Worst file: 16-bit interlaced PNG | 555 MB | 1.7 s |
| Worst file at 512 MiB | over the limit | Killed |
| Two worst files at once | over the limit | Killed |
| 22 uploads in a row, default allocator | 984 MB | Memory never came back |
| 22 uploads in a row, with the settings below | 548 MB | Back to 76–99 MB after each |

So all three are needed: 1 GiB, one slot, and in the `Dockerfile` `MALLOC_ARENA_MAX=2`, `MALLOC_MMAP_THRESHOLD_=131072` and `MALLOC_TRIM_THRESHOLD_=131072`, which make the C allocator return freed memory. Health checks answered within 43 ms in every run that completed. The bodies were read from disk, not uploaded; the final check repeats this over HTTP.

**Timeout.** 30 → 120 s, because a 10 MiB upload at 3 Mbit/s takes about 28 s before processing starts.

**Cost** (list prices read 2026-12-22):
- *Cloud Storage:* no free tier in Frankfurt. Google's sources gave $0.020 and $0.023 per GB-month; at the higher one, 200 images of 6 MB (the measured size of the noisy test photo) cost about $0.03 a month. An upload is six writes at $0.005 per 1,000. Reads from Cloud Run in the same region have no transfer charge.
- *Cloud Run:* expected still $0. Doubling memory halves the free memory time to about 71 hours of active requests a month, but the free CPU time (about 36 hours) runs out first, as today. The uncapped worst case in README rises by about $4; the $5 spend cap stays.

**Rollback.** An API image older than 15.1 cannot open a Draft that contains an image. Remove the images first, or roll forward.

## Verification

**Commands:**
- The full gate from CLAUDE.md "Local verification", once on the stable tree -- expected: all pass.
- `pnpm test:e2e:cross-engine` -- expected: pass; upload, focus and image layout depend on the engine.

**Local browser tests:** progress, failure and retry; one image in each kind of field; one asset in both languages; Preview; the refused Publish; axe once per new state.

**Manual checks:**
- The built API image at 1 CPU and 1 GiB, over HTTP: the worst file 20 times in a row, two at once, and a disconnect during processing -- expected: no kill, peak under 700 MB, one 429. Results recorded here.
- Editor, dialog and Preview at 320 and 1280 px, both themes; variant quality on one photo and one diagram with small text.
- Staging, after merge: an upload at the limit; Cloud Run's memory graph; the bucket's object list holds only expected keys; an anonymous read is refused; deleting a missing object answers 404 with the three-permission role.

## Closure (2026-12-23)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's merge approval and the Owner's staging approval (2026-12-23). Merged as **4f68e6a** (PR #68, merge commit pinned to head 5610c46; the branch also carried the closure of 14.3 and the phone action bar).

- **PR checks:** CI run 51197482578 passed on the final head. CI runs no browser or accessibility tests; the local results are above.
- **`main` run 51198488441:** every job passed: Staging migrate applied `0013_media_asset.sql`, Staging deploy (API revision `portfolio-api-staging-00023-27f`, 1 GiB, 120 s, `MEDIA_BUCKET` set), Deploy site and Staging smoke (7 of 7).
- **Existing content:** the 11 public staging pages kept their text and links, and hold no image.
- **Real Cloud Storage,** with the deployed image run as `api-staging` in a one-off job, synthetic images only:
  - *Upload:* a 40 MP photo (5.9 MiB) with GPS data was processed in 5.2 s and stored as six objects, which read back unchanged.
  - *Metadata:* none in any of the six.
  - *Deduplication:* the same file again returned the same asset.
  - *Memory:* the job, which also made the photo, peaked at 449 MB of 1 GiB.
  - *Access:* anonymous reads refused; the account holds create, get and delete on this bucket and nothing else.
  - *Missing objects:* deleting or reading one answers 404, and the clean-up removed a half-written upload.
- **Owner's manual pass:** the upload and processing work on staging. One finding, about touch: a tap on an image could start the system's own text or image selection, and the alignment buttons on the image are hard to use with a finger. Fixed after the story as a small refinement: by touch an image shows no frame, handles or buttons, and a tap opens the dialog, which has every setting.
- **Found while verifying that refinement:** a dialog opened again within milliseconds of closing could have its focus moved back to its first control by the browser's late `close` event (3 of 90 tries). Fixed with the refinement (0 of 240), with a test.
- **Local Node version:** the local results above were measured on Node 24.12.0, the shell's default, not on the pinned 26.13.0. CI, the image and staging ran 26.13.0; the refinement was verified locally on it too.
- **Open before Launch:** a screen-reader pass, and the image dialog and its scroll lock on a real iPhone and Android phone.
- **Deferred** (`deferred-work.md`): the default compute service account's Editor role, before any real media; the six development-only audit findings, in a separate pre-launch review; the README's container recipe, corrected in the README simplification that follows this closure.
- **Next:** 15.2 delivers images to the public site and lifts the publication gate. Until media backup and restore works (11.7, 15.2), staging holds only synthetic or disposable images.
