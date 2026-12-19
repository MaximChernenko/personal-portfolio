---
title: 'Story 9.12: Publish from the CMS with honest deployment status and Rebuild site'
type: 'feature'
ticket: '12'
created: '2026-12-19'
status: 'done'
baseline_revision: '508bc45661d45a39f51c778dfdf70308dcad9f9b'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The API can publish (9.5) and `deploy-site` can deploy (9.15), but nothing connects them. The CMS has no Publish, nothing dispatches a deployment after a Publish, and the Owner cannot see whether published content is actually public.

**Approach:** The CMS gets Publish (gate order, Publish Review, refusals) and, per AD-11, a derived visibility status with [Rebuild site]. After the Publish transaction commits, still inside the request, the API dispatches `deploy-site` once and records the attempt. A site-level status endpoint derives each live item's status from the served `version.json` (authoritative), the dispatched run and that record. Absorbs 9.9 and a reduced 9.18: no catch-up, retries or scheduled runs.

## Owner Decisions (2026-12-19)

- **D1:** a separate Cloudflare Access service token for the API, admitted only by the `portfolio-site-staging-version` application (`/version.json`). The deploy job's token stays in GitHub, unchanged.
- **D2:** a 90-day fine-grained GitHub PAT with repository access to `personal-portfolio` only and the minimum permission the endpoints document: Actions repository permission (write) for the dispatch (it includes the run read), and Metadata read, which GitHub adds to every fine-grained token. The README documents rotation.
- **D3:** the full plan is kept: the API and CMS halves belong in one story.
- **D4:** a successful run that contradicts the version the site serves shows **Status unavailable**.
- **D6 (2026-12-19, final corrections):** the pinned API version's documented contract is used as written. In `2026-03-10` the dispatch has no `return_run_details` parameter and always answers 200 with the run details. An unknown run id is never recovered by guessing: a lost or unreadable dispatch response is an honest unknown outcome, recovered by an explicit [Rebuild site].
- **D5:** bounded timeouts; an ambiguous dispatch is never retried blindly; an older response never overwrites a newer attempt; the served version wins even when GitHub cannot be read; dispatch and tracking run outside the Publish transaction; the REST API version is pinned with its documented dispatch response; credentials are provisioned, stored and redacted safely and never reach clients, repository files or command output. No queues, background workers, extra infrastructure or unnecessary abstractions: the existing `deploy-site` concurrency group, FIFO queue and version and ancestry refusal are the ordering safeguards.

## Boundaries & Constraints

**Always:**
- The Publish transaction (9.5) is unchanged. The dispatch starts only after the commit, never inside the transaction, and its failure or ambiguity never fails the Publish (200 with the item).
- **Live** when the observed `contentVersion` ≥ the item's `live_content_version`, whatever GitHub says or fails to say. A run conclusion is never proof of visibility.
- Every external call carries a 5 s timeout and runs inside the request (Cloud Run `--cpu-throttling`). The API makes exactly one dispatch request per Publish or Rebuild and never retries it.
- GitHub requests send `X-GitHub-Api-Version: 2026-03-10` and `Accept: application/vnd.github+json`, and the dispatch body is `{ref: "main"}` only (that version removed `return_run_details`). Its documented response is 200 with `{workflow_run_id, run_url, html_url}`, Zod-validated. Any other answer is handled defensively and never retried: an unexpected 204, or a 200 that fails validation, counts as `unknown` (GitHub may have started a run); a 4xx counts as `failed`.
- A run is linked to an attempt only through the `workflow_run_id` in that attempt's own dispatch response. It is never matched by workflow name, actor, branch or time.
- The run link shown to the CMS is built by the API from the configured repository and a numeric run id, never copied from a response. No token, header, response body or content is logged or returned.
- Owner policy, CSRF and the MFA stamp on every new route. The e2e and integration servers use stub adapters, so CI makes no real GitHub or Cloudflare call.
- EXPERIENCE.md copy, focus and announcement rules: focus moves to the state text after Publish and Rebuild; status changes are announced (polite, assertive for a failure) without moving focus.

**Never:** an automatic retry, a lazy check, a scheduled run, a queue, a worker or a build-log table; Unpublish or removal statuses (12.1); the NDA checklist or FR-18 warning (Launch); the Overview page; a Publish of unsaved edits; a write path from `deploy-site` into the API; a change to `deploy-site.yml`, the Publish SQL or the export.

## I/O & Edge-Case Matrix

O = observed version (null: unreadable); L = the item's `live_content_version`; A = the last recorded attempt (desired version V, outcome, run id, time).

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Live | O ≥ L (GitHub readable or not) | Live · published ‹time› · View live page | — |
| Running | O < L, V ≥ L, outcome `dispatched`, the run not `completed`; or outcome `pending` for less than 30 s (the request is still running) | Deploying | — |
| Run failed | O < L, V ≥ L, run completed, conclusion not `success` | Deployment failed + run link + [Rebuild site] | — |
| Contradiction (D4) | O < L, V ≥ L, run `success` | Status unavailable | — |
| No attempt for L | O < L, no A, V < L, or outcome `failed` | Not yet deployed + [Rebuild site] | — |
| Ambiguous dispatch | O < L, V ≥ L, outcome `unknown` (timeout, network error, 5xx, an unexpected 204 or an invalid 200), or `pending` for 30 s or more (the process ended mid-request) | Status unavailable, with its reason ("The CMS could not confirm that a site deployment started.") and [Rebuild site]. It turns Live by itself if a run did deploy, since O is authoritative | No retry and no run guessing; Rebuild is the Owner's explicit choice, and a duplicate run is harmless (concurrency group, version refusal) |
| Overlapping requests | Publish and Rebuild (or two tabs) dispatch concurrently | Each attempt takes a new attempt number in one `UPDATE … RETURNING`; its outcome is written `WHERE attempt = mine`, so an older response never overwrites a newer attempt | — |
| Site unreadable | O null | Deploying or Deployment failed from the run; otherwise Status unavailable | Never failed, never Live |
| GitHub unreadable | run unknown, O < L | Not yet deployed if outcome `failed` or V < L; else Status unavailable | — |
| Publish refused | 412, 409 conflict, 422, 409 `nda_publish_blocked` | Stale-write banner (every reason, incl. `published`); message; error summary; refusal in Publish Review | Nothing changed, content kept; a 412's ETag is never used to retry |
| Publish response lost | network error after confirming | The item is re-read and its actual state shown | No guessed outcome |

</frozen-after-approval>

## Code Map

- `apps/api/migrations/0009_site_dispatch.sql` (new) -- `site_state`: `dispatch_attempt bigint NOT NULL DEFAULT 0` and `last_dispatch_at`, `last_dispatch_content_version`, `last_dispatch_outcome` (`pending`/`dispatched`/`unknown`/`failed`), `last_dispatch_run_id`; `UPDATE` grants on these to `portfolio_api` only. Expand-only; follows 0006's header and grant style.
- `apps/api/src/application/site-dispatch.ts` (new) -- `dispatchSite(db, github)`: one statement starts the attempt (`attempt + 1`, `content_version` as V, `pending`, `RETURNING attempt`); the dispatch; one guarded statement writes the outcome. Used by Publish and Rebuild.
- `apps/api/src/adapters/github.ts` (new) -- `dispatch()` and `readRun(id)` only. `fetch` with `AbortSignal.timeout(5000)`, pinned headers, Zod response schemas (`status`/`conclusion` nullable); errors carry a status class only.
- `apps/api/src/adapters/site-version.ts` (new) -- GET `${PUBLIC_SITE_ORIGIN}/version.json` with `cache: "no-store"` and the `CF-Access-Client-Id`/`-Secret` headers; Zod `{contentVersion, commit}`.
- `apps/api/src/domain/visibility.ts` (new) -- the pure mapping in the matrix.
- `apps/api/src/adapters/http/projects.ts` L217 -- after `published`, `dispatchSite`; the response is unchanged.
- `apps/api/src/adapters/http/site.ts` (new) -- `GET /api/site/publication` (`publicOrigin` and, per live item, `{id, status, publishedAt, slug, runUrl?}`) and `POST /api/site/rebuild`. The external reads are cached for 10 s per process. The endpoint only reads: it never writes the attempt record.
- `apps/api/src/production.ts` -- required `GITHUB_REPOSITORY` and `GITHUB_DISPATCH_TOKEN`; `SITE_ACCESS_CLIENT_ID`/`_SECRET` required as a pair; validated like `exportCredentialDigest`. `server.ts` wires the adapters.
- `apps/api/src/adapters/http/logging.ts` -- add `authorization`, `cf-access-client-secret`, `cf-access-client-id` and the token config names to the redaction set, with a test.
- `apps/api/src/testing/e2e-server.ts`, `test-app.ts` -- stub adapters plus `__test/e2e/` controls for the run state, the observed version, and the dispatch's failure, timeout, unexpected-204 and invalid-body modes.
- `packages/contracts/src/site-publication.ts` (new) -- the status values and the response schema.
- `.github/workflows/ci.yml` L625-643 -- `GITHUB_REPOSITORY` in `--set-env-vars`; `GITHUB_DISPATCH_TOKEN=staging-github-dispatch-token:latest` and the Access pair in `--set-secrets`. `tooling/ci-workflow-wiring.test.mjs` pins them.
- `tooling/site-release/provision.sh` (cloudflare) -- the service token `api-staging-version-reader`, added only to the version application's policy; values piped straight into `gcloud secrets versions add --data-file=-`, never echoed. `tooling/staging/provision.sh` -- the three secrets and the `api-staging` accessor binding; the PAT is entered at a hidden prompt.
- `apps/cms/lib/publish-flow.ts` (new) + test -- the gate order, outcome mapping, status copy and the polling rule.
- `apps/cms/components/project-editor/PublishReview.tsx` (new, on `ConfirmDialog.tsx`), `EditorActions.tsx` (Publish, signal once saved; [Save and review publish]), `ProjectEditor.tsx` L918 (the visibility line, [Rebuild site], run link, View live page), `apps/cms/components/project-list/ProjectList.tsx` (second chip), `apps/cms/lib/api.ts` (the two calls). The `published` 412 reason already exists in `lib/conflict-flow.ts`.

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/migrations/0009_site_dispatch.sql` -- the attempt record and grants -- AD-10 state.
- [x] `apps/api/src/domain/visibility.ts` + unit test -- every matrix row, including the failed and ambiguous dispatch -- ticket verify.
- [x] `apps/api/src/adapters/github.ts`, `site-version.ts` + unit tests -- the documented 200, and the unexpected 204, timeout, 5xx, 4xx and malformed body; the pinned headers and a body of `{ref}` only; nothing secret in errors.
- [x] `apps/api/src/application/site-dispatch.ts`, `adapters/http/projects.ts`, `site.ts`, `logging.ts`, `production.ts`, `server.ts` -- dispatch after commit, the two routes, config, redaction.
- [x] `apps/api/src/**/site-dispatch.integration.test.ts` -- a failed and an ambiguous dispatch leave the Publish committed and record the outcome; two overlapping attempts keep the newer outcome; the grants refuse other `site_state` writes.
- [x] `packages/contracts/src/site-publication.ts` -- the schema.
- [x] `apps/cms/lib/publish-flow.ts` + test, `PublishReview.tsx`, `EditorActions.tsx`, `ProjectEditor.tsx`, `ProjectList.tsx`, `lib/api.ts` -- the UI.
- [x] `apps/api/src/testing/*` -- stubs and controls.
- [x] `e2e/cms/publish.spec.ts` (new, `cms-editor` project) -- Publish and each status, Rebuild, refusals, the lost response, focus and announcements, axe once per state.
- [x] `.github/workflows/ci.yml`, `tooling/ci-workflow-wiring.test.mjs`, both provisioning scripts, README "Staging" (secrets, the PAT and service-token rotation runbooks) and "Publish", `docs/staging-checklist.md` rows.

**Acceptance Criteria:**
- Given a publish-ready Draft, when the Owner publishes through Publish Review, then it is Published, the state text has focus, and the status reads Deploying, never Live, until the stubbed site serves L.
- Given a dispatch refused with a 4xx, when the Owner publishes, then the Publish is committed and the CMS shows Not yet deployed with [Rebuild site]; given a dispatch that times out, it shows Status unavailable with its reason and [Rebuild site]; in both, Rebuild with a working stub shows Deploying, and the API sent exactly one dispatch per action.
- Given the stubbed run or site version changes, when the editor or list is open, then the status updates and is announced without moving focus.
- Given any API response or log line, when it is inspected in the tests, then it contains no token, Access secret or upstream response body.
- Given staging, when the Owner publishes synthetic content, then it reaches Live with the run duration recorded, and NFR-REL-1 passes with the API stopped, both in `docs/staging-checklist.md`.

## Design Notes

- **One site-level read.** The endpoint reads O and the attempt's run once and derives every live item from its L, so Item Read and List stay DB-only. Only the last attempt is kept: a later run for V ≥ L covers older items too. Main-pipeline deploys are called workflows that are not listed as `deploy-site` runs; they still show through O.
- **Dispatch contract (D6).** `2026-03-10`, per the REST breaking-changes page and the endpoint reference: the parameter is removed and the answer is always 200 with `workflow_run_id`, `run_url` and `html_url`. The fine-grained permission is Actions repository permission (write). The run id in that response is the only correlation; without it the attempt stays `unknown` (D6), and no run lookup exists.
- **Status unavailable with [Rebuild site].** EXPERIENCE.md gives Status unavailable no action. The ambiguous-dispatch case adds [Rebuild site] and its own reason (D6), as Draft copy; the other Status unavailable cases keep no action.
- **Polling.** Every 15 s while any shown status is Deploying or Status unavailable (or the status read itself failed), only while the page is visible, stopping after 15 minutes (a manual refresh then), so an unavailable reading turns Live by itself once the site serves L (review patch, 2026-12-19). This bounds Cloud Run wake-ups and GitHub calls (5,000/h on a PAT).
- **Staging (Owner, after merge, synthetic content only), closing these `docs/staging-checklist.md` rows:**
  - Publish reaches Live and NFR-REL-1 (9.12).
  - Editor Discard (8.5): Discard returns the item to Published, with focus on the state text; a Publish in another tab shows the `published` banner on the next Save.
  - Preview parity (8.8): Preview a Draft, publish it, and compare the live page with that Preview.
  - The first dispatch succeeds with the 90-day token's Actions (write) permission, confirming D2 on the real repository.

## Verification

**Commands:**
- The CLAUDE.md full gate, once on the stable tree, with `TEST_DATABASE_ADMIN_URL` set -- expected: all green.
- `pnpm test:e2e:cross-engine` -- expected: green; the PR gets the `cross-engine` label.

**Manual checks:**
- A local review against the stubs: every status, Rebuild, refusals, at 360 and 1440.
- Staging: the rows in Design Notes.

## Implementation Notes (2026-12-19)

Implemented on the 9.12 branch, uncommitted. Routine choices, for review:

- **Contracts:** `site-publication.ts` holds the AD-11 statuses, labels, Rebuild and announcement rule (`offersRebuild`) and the response schema; the superseded 2026-11-07 visibility values (`updating`, `not_confirmed`, `update_failed`, `retry_now`) were removed and `visibility.ts` renamed `removal.ts` (removal statuses only), since nothing consumed them and two status sets would contradict AD-11.
- **API:** `zod` 4.6.7 (the contracts' version) is now a direct `apps/api` dependency for the GitHub and `version.json` schemas. The stub (`testing/site-stub.ts`) is a `fetch` behind the real adapters, so the test roots exercise the pinned headers and the defensive parsing. The status read re-reads a cached site version when a successful run would otherwise report the D4 contradiction from a stale value, so the served version stays authoritative on every refresh; nothing is remembered between reads, in the API or the CMS.
- **CMS:** the Preview and Publish reasons share one line beside the action bar, merged where they say the same ("Nothing to preview or publish: …", "Save the project to preview or publish it."). Publish-tier errors always show the "Fix N fields before publishing" summary. Announcements use `aria-live` polite and assertive regions present from load (no second `role="alert"` beside the page's messages). Published's explanation now carries its status sentence (EXPERIENCE.md). The state explainer lists the five statuses ("Live": Draft copy "The public site shows the published version."). The action bar wraps below 720px: status above, the three buttons sharing one row.
- **e2e:** `publish.spec.ts` runs in its own Playwright project `cms-publish` (after `cms-editor-serial`, same editor server) instead of `cms-editor`: the stub is one per server and these tests set its modes, so nothing else may run meanwhile. Polling is driven by `page.clock`.
- **Provisioning:** `tooling/staging/provision.sh publish` (new step) creates the three secrets and reads the PAT at a hidden prompt; `tooling/site-release/provision.sh cloudflare` now needs `GCP_PROJECT_ID` and adds `api-staging-version-reader` to the version application only.

## Review Triage Log

Quick lens, 2026-12-19, on the diff since `508bc45661d45a39f51c778dfdf70308dcad9f9b`.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | Polling stops when no status is Deploying, so Status unavailable (a fresh but stale D4 read, a failed read, `dispatch_unconfirmed`) never turns Live in an open page | medium | patch | `shouldPoll` needs a `deploying` item and `use-publication.ts` returns on `items === null`; `site.test.ts` "forces a fresh site read" shows the first read can be `status_unavailable` and only a second is `live`. The matrix says the ambiguous row turns Live by itself. Fix: poll on Status unavailable and a failed read too, same 15 s / 15 min / visible bounds |
| 2 | After a Publish the previous status (Live of the old revision) shows until the refresh answers | medium | patch | `published()` sets `confirmed` then awaits `publication.refresh()`; during the await `visibility` comes from the old `ready` state, so Publish changes on a Live item reads Live (EXPERIENCE.md "No success before Live"). Fix: `refresh()` drops to `loading` before reading |
| 3 | A Rebuild request that did not answer says "Could not start a site deployment", a guessed outcome; "below" is wrong; the message outlives later changes | low | patch | `rebuild()` returns false for a lost response or a 500 after `dispatchSite` called GitHub; the message renders after the status. Fix: honest copy, no position word, cleared when a later read changes the status |
| 4 | "View live page" and "View the failed run" hand-roll new-tab links instead of `ExternalLink` (CLAUDE.md) | low | patch | `apps/cms` depends on `@portfolio/public-ui`; `ExternalLink` exists but is not exported from its index. Fix: export it by name and use it |
| 5 | Two polite live regions plus `aria-live="assertive"` instead of EXPERIENCE.md's one polite status region and `role="alert"` for Deployment failed | low | reject | Announcements are made and correctly prioritised (`role="alert"` is `aria-live="assertive"` + atomic); merging into `EditorActions`' status region is extra plumbing for no user-visible difference. Recorded as a deviation for the Owner |
| 6 | `import styles` after `export const LIVE_EXPLANATION` in `StateExplainer.tsx`; a non-component export in a client component | low | patch | Confirmed at lines 15–16. Fix: move the constant to `lib/publish-flow.ts` beside `VISIBILITY_EXPLANATION` |
| 7 | `provision.sh cloudflare` creates the Access token before storing its pair; if `gcloud secrets versions add` fails the secret is lost and a re-run stores nothing | medium | patch | `set -e` exits after creation; on re-run the token is found and `credentials` stays empty; only `ROTATE_API_SERVICE_TOKEN=1` recovers, undocumented. Fix: check both secrets exist before creating the token |
| 8 | In a persistent D4 contradiction every request forces a site read, defeating the 10 s cache | low | patch | A forced read refreshes `site.at`, so the next request finds `cached: true` and forces again. Fix: force only when the cached site read predates the run read, so at most once per run read |
| 9 | `PUBLISH_COPY.unknown` is dead; after a lost answer whose re-read item is not Published, focus targets the unrendered status text | low | patch | `published()` always calls `focusNext(statusTextRef)`; the status paragraph renders only with `hasVisibility`. Fix: focus the state text when there is no status; delete the dead copy |

Patches applied in a resumed session (2026-12-19; the first session stopped before applying any): #1 `shouldPoll` also polls on Status unavailable and a failed read; #2 `refresh()` shows nothing until the API answers; #3 the Rebuild message says the outcome is unconfirmed, has no position word and clears when a poll changes the status; #4 `ExternalLink` is exported from `@portfolio/public-ui` and used for both links (it opens a new tab for `https:` only, so the e2e new-tab check moved to the run link; the test site origin is `http:`); #6 `LIVE_EXPLANATION` moved to `lib/publish-flow.ts`; #7 `provision.sh cloudflare` refuses before creating or rotating the token unless both Secret Manager secrets exist, and `ROTATE_API_SERVICE_TOKEN=1` is documented as the recovery; #8 a forced site read happens only when the cached site read predates the run read (a read counter orders them), with a regression test; #9 the dead copy is gone and focus falls back to the state text when the re-read item has no status.

Owner accessibility check (2026-12-19, WCAG 2.2 SC 4.1.3): #5's rejection stands (the two `aria-live` regions announce every status change). One gap was found and fixed: the message after a Rebuild request that did not answer was shown but never announced, since focus goes to the status text beside it. It is now also announced through the polite region. `publish.spec.ts` covers it: a new test checks the message, the announcement, the focus and that a later status change clears it.

Owner review (2026-12-19): the local visual review against the stubs passed and the implementation is approved; the #5 deviation and the accessibility correction are approved. Staging verification follows the merge.

## Closure (2026-12-19)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green and the Owner's merge approval. Merged as **a099c16** (PR #58, pinned to head 8382aa9) after the Owner provisioned the staging secrets and a read-only check confirmed them. The PR checks passed (run 50518535550), and so did the `cross-engine` run on Firefox and WebKit (50518537125). The `main` run 50523071019 passed all its jobs, including migrate (`0009`), the API deploy (`portfolio-api-staging-00013-2zh`, 100 %), both deploy-site jobs and staging smoke. The Owner's staging pass, with synthetic content only, is recorded in `docs/staging-checklist.md` (Owner-reported, Owner-approved): Publish reached Deploying, then Live (run 50525263324, 1 min 31 s); Preview parity; Discard; the published stale-write banner across two tabs; and a cancelled run (50526190333) shown as Deployment failed, then Rebuild to Live (50526338164). NFR-REL-1 passed as a public API unavailability test: ingress was `internal` from 18:56:57 to 19:01:17 UTC, then restored to `all`, with health 200 again. The service was not shut down. The CSP console result on staging was not reported separately.

## Owner Learning Summary

Publish now ends in one honest status: the CMS never says Live until the public site's own `version.json` says so. The API records only the last dispatch attempt, linked to its run by the run id GitHub returned, and treats every answer it cannot trust as "unknown" rather than retrying or guessing; [Rebuild site] is the Owner's explicit recovery.
