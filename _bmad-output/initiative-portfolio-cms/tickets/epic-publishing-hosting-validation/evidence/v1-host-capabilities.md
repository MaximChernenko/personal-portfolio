---
spike: 2.1
title: "V1: which candidate host stack has every required host capability?"
status: accepted
accepted: 2026-11-26
run: 2026-11-24 (Phase 0, local); 2026-11-24 (Netlify, steps 1–7); 2026-11-25 (Cloudflare Pages, steps 1–2 plus partial 3–7; Access experiments A–D; cleanup 2026-11-25/26)
---

# V1 host capabilities (2.1)

**Status (2026-11-26): Owner verdict dated 2026-11-26. Cloudflare Pages with Cloudflare Zero Trust Free is the selected static host (Owner Decisions 8 and 9), with accepted deviations and required publishing safeguards. Cloudflare test resources fully cleaned up (Owner-confirmed). The complete hosting stack is not validated. Ticket `gate_status` unchanged (pending); the Owner or Sofia sets it. Story 2.1 not `done`.**

- **Netlify Free** (default `*.netlify.app` hostname): rejected (Owner Decision 4), because a host-injected `<head>` comment breaks hydration. Its N1–N10 capability results stay as observed.
- **Cloudflare Pages** (classic Pages, Direct Upload, default `pages.dev` hostname, Zero Trust Free):
  - **VERIFIED:**
    - historical-URL deletion (two networks);
    - Access protection of every per-deployment, preview and alias URL, including historical production;
    - whole-site and single-path Access restriction with Owner One-time PIN login;
    - byte-identical HTML with clean hydration;
    - atomic switch for paths present in both releases;
    - API deployment identity after promotion;
    - security headers;
    - per-locale 404;
    - option A CSP header delivery.
  - **Removal by deployment FAILED (VERIFIED):** removed files stay publicly served from edge caches for up to a week (Cloudflare "Asset retention"). The Owner accepted this as a deviation (Owner Decision 8); it is **not** a pass.
- **NOT RUN:**
  - Cloudflare rollback (C6), the CSP browser runs and options B and C on Cloudflare, step 9;
  - Neon step 8 (deferred by the Owner); the Render and Cloud Run DOC rows.
  - No API host is selected.
- No further provider experiments are authorized.

Plan: [`../tickets/spike-v1-which-candidate-host-stack-has-every-required-host-capab-plan.md`](../tickets/spike-v1-which-candidate-host-stack-has-every-required-host-capab-plan.md). Harness: [`v1-harness/`](v1-harness/README.md) (disposable).

## Evidence classes

| Class | Meaning | Can pass ACs 1–4 |
|---|---|---|
| **VERIFIED** | Request and response observed on the real provider, dated | Yes |
| **LOCAL** | Harness result on the Owner's machine | No |
| **DOC** | Provider documentation, with URL and read date | No |
| **NOT RUN** | Not attempted yet, or stopped (for example by a payment prompt, Q1) | No |

A locally passing CSP does not show that the CSP a host delivers works. The CSP table keeps the LOCAL and host-delivered columns apart.

## Phase status and effort against the cap

| Phase | Scope | Planned Owner effort | State |
|---|---|---|---|
| 0 | Harness and local CSP, no accounts | 2.0 h | Implemented and run locally on 2026-11-24 |
| 1 | Rejection steps 1–2: Netlify, then Cloudflare Pages (Workers fallback only per Q4) | 1.5 h + 1.5 h | Netlify run 2026-11-24 (passed). Cloudflare Pages run 2026-11-25: step 1 passed (deletion, Access); step 2 removal by deploy FAILED, takedown passed (Access C, D). Selected anyway by Owner Decision 8 |
| 2 | Steps 3–7 on survivors | 1.5 h per host | Netlify run 2026-11-24. Cloudflare partial (2026-11-25): C4, C5 (after promotion), C7, C8, C10 and C12 VERIFIED; C9 header-only; C6 NOT RUN (experiments stopped by Decision 8) |
| 3 | Neon step 8 | 1.0 h | NOT RUN; deferred by the Owner (Decision 8) |
| 4 | Step 9 per stack (Render and Cloud Run DOC only, Q2 and Q3) | 1.0 h | NOT RUN |
| 5 | Evidence and verdict review | 1.5 h | Done: Owner verdict dated 2026-11-26 (see "Owner verdict") |

Cap: 12 h of Owner effort, with a 0.5 h reserve. **Owner effort used so far: not reported.** Only hours the Owner reports are recorded here.

## Elimination (steps 1–2, AC 2)

Each static host runs step 1, then step 2, and stops if either fails. A rejected host gets no workaround.

| Candidate | Step 1: historical URL protected or removed | Step 2: removal and manual takedown | Outcome |
|---|---|---|---|
| Netlify (stack B, static) | **Pass, VERIFIED.** R1's per-deployment URL returned 401 (Netlify account sign-in) once "Previews only" was private, and 404 after the API delete. The same results came from a second network | **Pass on removal and whole-site takedown, VERIFIED.** Removed paths 404 at production. Historical URLs returned 401, then 404 after delete. Disable project returned 404 everywhere. **Open:** the single-path dashboard restriction was not available (N3) | **Rejected (Owner Decision 4, 2026-11-25)** in the tested default-hostname configuration: host-injected `<head>` comment breaks hydration (step 6). Steps 1–2 themselves passed; the single-path limitation was accepted (Decision 1) |
| Cloudflare Pages (stack A, static) | **Pass, VERIFIED on two networks:** removal by API deletion (Owner Decision 6) and protection of every per-deployment URL through Access (Experiments A and B) | **Removal by deploy: FAIL (VERIFIED).** The edge-cached removed page, RSC payload and media stay 200 on `<site>` for up to a week (DOC "Asset retention"), and `pages.dev` has no purge. Whole-site and path restriction through Access: VERIFIED (C, D); against the stale R3 assets: not verified | **Selected by Owner Decision 8 (2026-11-26)** despite the step 2 removal failure, which is recorded as an accepted deviation, not a pass |
| Cloudflare Workers Static Assets (conditional fallback, Q4) | Not triggered | Not triggered | Considered only if Pages fails step 1 or 2 and a documented Workers capability addresses that exact failure |

### Netlify rejection (Owner Decision 4, 2026-11-25)

- **Candidate and configuration:** Netlify Free, credit-based, provider default hostname `<site>` (`*.netlify.app`), prebuilt CLI deploys.
- **Failing requirement:** the head scripts must work with the real Next.js export (ticket step 6, AD-17). The host modifies the served HTML in a way that breaks it.
- **Observed request and response (VERIFIED, 2026-11-24):**
  - `GET <site>/en/` → 200. The body differs from the deployed file by an injected HTML comment after `<meta charSet>` ("This site is hosted on Netlify…").
  - Before the badge toggle, a script was also appended after `</html>`.
  - In Chromium, Firefox and WebKit: React error #418 (hydration mismatch), and `data-theme` is gone from `<html>` after hydration.
  - After the Owner turned off the "Powered by Netlify badge", the script was gone but the comment remained, and #418 persisted on all three engines.
- **Cause attribution (LOCAL, 3 engines):** injecting only the comment into the unmodified fixture reproduces #418 and the theme loss.
- **Not done, per the Owner:** no workaround. No product-side mitigation and no custom-domain test were attempted (AC 2, Rules).
- **Scope of the rejection:**
  - It applies to the tested configuration only.
  - It does not claim that every Netlify plan or a custom-domain setup injects the comment. Both are NOT RUN; a forum post suggests custom domains may differ (unverified).
  - The passing capability results N1–N10 stay recorded as observed.

## Candidate tables (AC 1)

Columns: requirement, check, class, result, observation (redacted). Hostnames and IDs are placeholders (`<site>`, `<deploy-R1>`).

### Netlify (stack B, static host)

| # | Requirement | Check | Class | Result | Observation |
|---|---|---|---|---|---|
| N1 | Historical and per-deployment URLs protected or removable (step 1) | R1 then R2 to production; unauthenticated GET on `<deploy-R1>` over the local network, then over a mobile hotspot | **VERIFIED** 2026-11-24 | **Pass** | See "Netlify Phase 1 observations" below: protection (401) and removal (404) both work. |
| N2 | Removed page and media return 404 at production and historical URLs (step 2) | R3 drops `/en/work/b/` and `/media/project-b-640.png` | **VERIFIED** 2026-11-24 | **Pass** | Production and `<deploy-R3>`: real 404 status with the localized 404 body (`en` for the page, root for the media). `<deploy-R2>`: 401, then 404 after delete. Visible on the first request, 1.6 s after the deploy finished. No purge step needed. |
| N3 | Practical manual takedown (step 2) | Owner restricts one path, then the whole site, in the dashboard; timed and observed from outside | **VERIFIED** 2026-11-24 (whole site); single path **not available** | **Whole site: pass. Single path: NOT VERIFIED, unsupported in the tested interface; accepted limitation (Owner Decision 1)** | Disable project: production and `<deploy-R3>` went from 200 to 404 (generic Netlify page, no fixture content). Firewall block-all could not be saved. No path-level dashboard restriction exists on Free (DOC). See below. |
| N4 | Atomic or non-partial production deploy (step 3) | Repeated GETs during the R2 → R3 promotion; `version.json` and the HTML build id must agree | **VERIFIED** 2026-11-24 | **Pass** | 45 rounds about 0.45 s apart, each fetching `version.json`, `/en/` and `/en/work/a/` plus each page's script chunk. Exactly one switch from R2 to R3 (23:00:48.8–49.25); no round mixed builds, no non-200, no flip back. Limitation: the fixture's JS chunks are probably identical across releases, so the chunk check does not tell builds apart. |
| N5 | Active deployment identity from the host API (step 4) | Deployment id and commit metadata after promotion and after rollback, without reading `version.json` | **VERIFIED** 2026-11-24 | **Pass, with a metadata note** | `GET /sites/{id}` → `published_deploy` named the serving deploy after the promotion, the rollback and the roll-forward, and `published_at` came 0.6 s after the call. The deploy `title` carries `content=R3/3 build=v1-R3 commit=<sha>` from the deploy message. `commit_ref` is `null` for CLI deploys: commit identity exists only because the pipeline writes it into the message. |
| N6 | Standard rollback (step 5) | Host rollback; record what changes | **VERIFIED** 2026-11-24 | **Pass, with a removal caveat** | `POST /sites/{id}/deploys/{id}/restore` (the API form of the dashboard's "Publish deploy") → HTTP 200. Production served R2 about 1.3 s later; roll-forward to R3 also took about 1.3 s. The unpublished deploy's URL went to 401. **Rolling back to R2 re-published the removed `/en/work/b/` and media (200).** Removal stays safe only if pre-removal deploys are deleted (N1). |
| N7 | Authenticated staging, including every per-deployment URL (step 6) | Unauthenticated GETs on production and per-deployment URLs | **VERIFIED** 2026-11-24 | **Pass (Owner-only access on Free)** | Visibility Private, "Production and previews": all 48 requests to production and 5 deploy URLs returned 401, Netlify's account sign-in page with no fixture content. DOC: on Free only the Team Owner can see a private project. Other reviewers would need a paid plan (not tested, Q1). |
| N8 | HSTS, security headers and `noindex` delivered (step 6) | Probe the headers from `hosts/_headers` | **VERIFIED** 2026-11-24 | **Pass, except HSTS value** | `X-Robots-Tag: noindex, nofollow`, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options` and `Permissions-Policy` were delivered exactly as configured. **HSTS: Netlify sent its own `max-age=31536000; includeSubDomains; preload` on `*.netlify.app` instead of the configured value.** Custom-domain HSTS is V2 / 9.17. The 401 gate page carries no `X-Robots-Tag`, but it serves no content. |
| N9 | CSP delivered byte-identical and within host limits (step 6) | Probe compares the delivered CSP with the generated `_headers` rule | **VERIFIED** 2026-11-24 | **Pass for pages; 404 gap under A and C** | A and C: each page got its exact-path rule **byte-identical, as one policy**. It was not comma-joined with the matching `/*` `frame-ancestors` rule as Cloudflare documents, so the probe's emulated expectation reads false. Whether "more specific wins" or "later wins" is not determined. A 13-rule `_headers` file of up to 705 chars per line was accepted. Unknown-path 404s got only `frame-ancestors`: rules for `/en/404.html` are **not** applied at the request path. B: header carries `frame-ancestors` only; policy in the HTML. See the CSP table. |
| N10 | Per-locale 404 (step 7) | `/en/x`, `/uk/x`, `/x`: matching localized body, status 404 | **VERIFIED** 2026-11-24 | **Pass** | `/en/x`, `/en/work/zz/`, removed `/en/work/b/` → 404 with the `en` body; `/uk/x` → 404 with the `uk` body; `/x` and the removed media → 404 with the root body. Real 404 statuses, through the `_redirects` rules (shadowing). |
| N11 | Inactivity, token expiry, runtime gates, terms, expected and worst-case cost (step 9) | Documentation and account settings | NOT RUN | — | — |

#### Netlify Phase 1 observations (VERIFIED unless marked)

**Environment:**
- Netlify Free (credit-based) team, created by the Owner on 2026-11-24 with a Gmail sign-in, no payment method and no Git connection.
- One disposable project on the provider default hostname (`<site>`), with a random name.
- Prebuilt deploys of `deploy/netlify-R{1,2,3}` (CSP option `none`, because CSP is not under test in steps 1–2), made with Netlify CLI 27.17.0 and `--no-build`.
- Auth: an Owner-created personal access token with 7-day expiry, read from the harness's `.env.local`. It was never in the CLI's global config.
- Requests: `hosts/probe.mjs` (unauthenticated, redirects not followed) and `hosts/watch.mjs` (1 s polling). Raw rows: `v1-harness/hosts/results/netlify-*.json`. Times are UTC.

**Step 1, historical URL:**

| When | Setting | `<site>` | `<deploy-R1>` | `<deploy-R2>` | Result file |
|---|---|---|---|---|---|
| 22:26:36, after R1 | Team default for new projects: **all private** | 401 | 401 | — | `netlify-g1-01-after-R1` |
| 22:27, after R2 | All private | 401 | 401 | 401 | `netlify-g1-02-after-R2-all-private` |
| 22:33:57 | Owner set "Customize this project's visibility", Visibility: Private, Applies to: **Previews only** (save time not stated) | **200 R2** | **401** on every path | 200 R2 (the published deploy) | `netlify-g1-03-previews-private` |
| 22:34:40, R1 deleted at 22:34:32 (`DELETE /api/v1/deploys/{id}` → 204; API GET → 404) | Previews only | — | **404** on every path | — | `netlify-g1-04-R1-deleted` |

- **The 401 is real authentication.** It is a 793-byte "Login Redirect" page that sends the visitor to Netlify's account sign-in (`app.netlify.com/edge-access`). It contains no fixture content or release marker, and no `Location` or `WWW-Authenticate` header was observed.
- **Old production deploys count as "previews".** The visibility setting covers them, which the documentation does not state. A deploy's URL turned from public to 401 as soon as a newer deploy was published (R2 at 22:35:08, about 1.6 s after R3 finished).
- **Deletion removes the URL.** The deleted URL returns Netlify's generic 206-byte "Not Found" page with status 404, even while previews are private. Deletion is not masked by the sign-in gate.
- **Separate network.** From 22:38:30, the requests were repeated over the Owner's mobile hotspot (default gateway 172.20.x.x). The results were identical: `<deploy-R1>` and `<deploy-R2>` 404, `<deploy-R3>` and `<site>` 200 R3 (`netlify-g1g2-03-hotspot`).
- **DOC (read 2026-11-25):**
  - Project visibility is on credit-based Free, Personal and Pro plans; on Free, private projects are visible only to the Team Owner.
  - Teams created on or after 2026-07-28 default to private.
  - Password protection and Basic-Auth `_headers` are not on Free.
  - The dashboard can delete deploys too; the published deploy can't be deleted.
  - Sources: docs.netlify.com/manage/security/secure-access-to-sites/project-visibility, …/password-protection, docs.netlify.com/deploy/manage-deploys/manage-deploys-overview.

**Step 2, removal and takedown:**

| When | Action | Observation | Result file |
|---|---|---|---|
| 22:35:07 | R3 to production (finished 22:35:06.985) | `<site>` and `<deploy-R3>`: `/en/work/b/` 404 (`en` 404 body), `/media/project-b-640.png` 404 (root 404 body). `<deploy-R2>`: 401 on every path. Identical in all 3 rounds, 5 s apart | `netlify-g2-01-after-R3` |
| 22:35:38 | `DELETE <deploy-R2>` → 204 | `<deploy-R2>` 404 on every path at 22:35:45 | `netlify-g2-02-R2-deleted` |
| 22:40:41 onward | **Firewall, block whole site:** the Owner chose Live app → "When no rule matches" → "Block the visitor", with no Allow rule | **Could not be saved.** The dashboard said "Add an Allow rule first, or nobody can open the app". `/en/` stayed 200 R3 throughout. The Owner made no other change | watch log (local only) |
| 22:46:33.663 | **Disable project** (Owner, dashboard) | `/en/` went from 200 R3 to **404**. The first 404 came at most about 65 s after the timer started, including the Owner's time in the dashboard; the Owner's click time was not recorded. Every path on `<site>` and on `<deploy-R3>`: 404, generic Netlify page. API: `disabled: true`, "Manually paused by user" | `netlify-g2-04-disabled` |
| by 22:48:02 | **Enable project** (Owner) | `<site>` and `<deploy-R3>` served R3 again, with removed paths still 404. Restore latency **not measured**: the timer was stopped about when the Owner confirmed, before it logged the change | `netlify-g2-05-reenabled` |

- **Single-path restriction: not available on Free.**
  - DOC: path rules (`_redirects`, `_headers`) need a new deploy, Basic-Auth `_headers` are Pro-only, and no dashboard per-path control is documented.
  - Not observed: whether Traffic Rules can match a path; the Owner did not report path options.
  - The normal way to remove one path is a new deploy without it. Here that took about 6.5 s from CLI start to live, with removal visible on the first request (N2). It is a CLI or API action, not a dashboard restriction.
  - **The Owner decides** whether this satisfies "restrict access to one path … through the host dashboard" (ticket step 2). The plan's matrix rejects only when takedown is "impractical".
- **Observed but not run as a step (not a pass for steps 6–7):**
  - On `<site>`, the fixture's `X-Robots-Tag: noindex, nofollow` was delivered.
  - Unknown `/en/x`, `/uk/x` and `/x` returned 404 with the `en`, `uk` and root bodies.
  - HTML carried `cache-control: public,max-age=0,must-revalidate`.
  - Netlify's own `strict-transport-security` header on the 401 and 404 pages has `includeSubDomains; preload`.
  - The site API reports `deploy_retention_in_days: 90`; the DOC page states 30 days for Free. This is a discrepancy for step 9.
- **Cost:** three production deploys, about 45 of the Free plan's 300 monthly credits (DOC rate: 15 per production deploy). DOC: "You'll never be charged for the Free plan".

#### Owner Decision 1 (2026-11-25): single-path takedown

**The original ticket step 2 and AC 2 are unchanged.**

| Capability | Status |
|---|---|
| Historical deployment protection and deletion | VERIFIED |
| Removal of a published page or media file through a new release | VERIFIED |
| Site-wide emergency takedown with Disable project | VERIFIED |
| Immediate path-specific restriction through a dashboard control | **NOT VERIFIED, unsupported by the tested interface** |

- A redeploy is not evidence of immediate path-level blocking.
- The Owner accepts the missing control as a documented limitation, not as an automatic reason to reject Netlify. Netlify continues as a candidate.
- Netlify documents manual dashboard deploys (drag-and-drop). They might give the Owner a recovery or takedown path that doesn't need the CLI. **NOT RUN** in this phase; to be assessed in the remaining evaluation without new infrastructure.
- **Known evidence limitation:** the restore latency after Enable project was not measured (Phase 1).

#### Netlify steps 3–7 observations (VERIFIED unless marked)

**Setup:** run 2026-11-24 22:55–23:10 UTC. Deploys with their metadata:
- `<deploy-R2-A>`, `<deploy-R2-B>`, `<deploy-R2-C>`: R2 with CSP options A, B and C, each to production in turn.
- `<deploy-R3-B>`: R3 with option B.
- `_headers` was generated with `--rules-404`, which adds rules at the 404 files' own paths.
- The probe used the same unauthenticated GETs. The browser check is the Phase 0 spec in host mode (`csp/playwright.host.config.ts`), with the hostname redacted from the rows.
- Raw rows: `hosts/results/netlify-s{3,5,6,7}-*.json`. Browser summary: `v1-harness/csp/results-netlify.json` (committed, content-free; per-engine rows stay local).
- Cost: four more production deploys (about 60 credits; about 105 of 300 so far). Rollbacks created no new deploys.

**Host HTML modification (not a listed V1 requirement; open Owner decision):**

Netlify changes production HTML on `*.netlify.app`. The `<head>` comment is the injection that breaks hydration, and on the tested setup it cannot be turned off.

| Injection | Where | Documented | Turned off by the badge toggle |
|---|---|---|---|
| HTML comment ("This site is hosted on Netlify…", with a tracking id) | Right after `<meta charSet>` | No | **No** |
| `<script async src="/.netlify/scripts/hud?variant=public" … data-account-tier="free">` ("Powered by Netlify badge") | Appended after `</html>` | Yes | Yes, on the next request |

- **The badge script.** DOC: "New projects created on or after August 19, 2026 on a Free plan … start with the badge on" (docs.netlify.com/manage/projects/powered-by-netlify-badge, read 2026-11-25). Its `about:srcdoc` iframe executes inline script and style, which a strict CSP blocks (2 console reports per covered page). The page's own scripts are unaffected. VERIFIED: the Owner turned it off under Project configuration → General → Powered by Netlify badge.
- **The comment.** DOC: not documented. Two forum questions asking how to disable it have no staff reply. VERIFIED: it remains on `/en/` and the 404 pages after the badge toggle.
- **Effect on all three engines (VERIFIED, before and after the badge toggle):**
  - React error **#418** (hydration mismatch).
  - The client re-render removes `data-theme` from `<html>` and the meta CSP element from `<head>`.
  - The theme head script did run before first paint on every page (`body` still null, run time before FCP). Its result is then discarded on hydration.
- **Attribution (LOCAL, 3 engines):** the same fixture served locally hydrates cleanly. Injecting only a `<head>` comment reproduces #418 and the theme loss. Appending only a script after `</html>` does not.
- **Untested:** whether a custom domain avoids the comment (forum hearsay only). Custom domains are outside V1's default-hostname rule (V2 / 9.17).
- **Out of scope here:** no application-side mitigation was attempted. That would be a product change and needs an Owner decision.

**Other observations:**
- `cache-status: "Netlify Edge"; fwd=stale; …` on HTML with `cache-control: public,max-age=0,must-revalidate`. HTML is revalidated at the edge, and every new production deploy was visible on the first request.
- The site API reports `deploy_retention_in_days: 90` (step 9 discrepancy, Phase 1).


### Cloudflare Pages (stack A, static host)

| # | Requirement | Check | Class | Result | Observation |
|---|---|---|---|---|---|
| C1 | Historical and per-deployment URLs protected or removable (step 1) | As N1; protection through Cloudflare Access (Zero Trust) or deletion of old deployments | **VERIFIED** 2026-11-25 (two networks) | **Pass** (removal, Owner Decision 6; protection, Experiments A and B) | Removal: after R2, `<deploy-R1>` was public (200 R1); after the API `DELETE` (HTTP 200, no `force`) it returned 404 "Deployment Not Found" on all 8 paths within 4.8 s, on both networks. Protection: with "Restrict previews" (Zero Trust Free, Owner Decision 7), every per-deployment URL, including the current and the **historical** production deployment, returns 302 to Access login on both networks, while `<site>` stays public. Limitations: see "R1 deletion" and Experiments A and B. |
| C2 | Removed page and media return 404 at production and historical URLs (step 2) | As N2 | **VERIFIED** 2026-11-25 | **Fail by removal** (accepted deviation, Owner Decisions 8 and 9) | After R3, production `<site>` still served the removed `/en/work/b/`, its RSC payload and the media with 200 from the edge cache (`HIT`, `s-maxage=604800`). Cache-busted URLs got the correct 404. DOC "Asset retention": up to one week per data center; no `pages.dev` purge documented. Historical URLs: 302 Access (protected, not removed). See "R3 removal". |
| C3 | Practical manual takedown (step 2) | As N3 | **VERIFIED** 2026-11-25 (Experiments C and D, primary network) | **Pass** (whole site and single path), with limitations | Whole site (C): adding `<project>.pages.dev` as a destination on the Pages-managed Access application turned every production path into 302 within the save minute; removing it restored 200. Single path (D): a destination with path `en/work/b` restricted the page, its sub-paths, RSC payloads and bypass variants, while unrelated paths stayed public; media needs its own path. Per-deployment URLs stayed protected throughout. Both are dashboard actions requiring Zero Trust (Owner Decision 7). Save-to-effect latencies are known only approximately (whole site ≤ about 21 s; restores not measurable). **Not verified:** that a path restriction blocks edge-cached stale assets after a removal (R3). |
| C12 | Host does not modify served HTML; hydration and theme survive (early check, Owner Decision 4 regression) | `hosts/html-integrity.mjs` byte comparison and the host-mode spec with option `none` on `<site>` | **VERIFIED** 2026-11-25 | **Pass** | 15/15 bodies byte-identical on all five URLs. 3 engines: 8/8 theme before paint and kept, 8/8 hydrated, 0 React errors. See "Priority 1 run". |
| C4 | Atomic or non-partial production deploy (step 3) | As N4: repeated GETs during the R2 → R3-A promotion | **VERIFIED** 2026-11-25 | **Pass for paths in both releases; mix observed on removed paths** (asset-retention root cause, accepted under Owner Decision 8) | 80 rounds of `<site>`: `version.json`, `/en/` and `/en/work/a/` switched once, R2 → R3, at 21:52:52.5–53.3, with no flip back (one round straddled the switch because a round's requests are sequential). The removed `/en/work/b/` kept serving the R2 page from the edge cache after the switch (62 rounds where its build id disagreed with `version.json`), the matrix's "mix seen" condition. |
| C5 | Active deployment identity from the host API (step 4) | As N5 | **VERIFIED** 2026-11-25 after promotions; after rollback NOT RUN | **Partial** | `GET …/pages/projects/{p}` `canonical_deployment` and the deployment list named the serving deployment after R2, R2-REDEPLOY and R3-A. `deployment_trigger.metadata` carries the explicit `commit_hash` and the content and build ids from `commit_message` (unlike Netlify's null `commit_ref`). Identity after a rollback: NOT RUN (C6). |
| C6 | Standard rollback (step 5) | As N6 | **NOT RUN** | — | Stopped under the elimination rules after R3 (Owner Decision 8 ended the experiments). DOC: rollback targets are retained production deployments, and a deleted deployment cannot be a target. The harness has a `rollback` command (documented `POST …/deployments/{id}/rollback`); it was never run. |
| C7 | Authenticated staging, including every per-deployment URL (step 6) | As N7, through Access | **VERIFIED** 2026-11-25 (Experiments A–C) | **Pass for the mechanisms tested**, with caveats | Zero Trust Free (Owner Decision 7). Every per-deployment, preview and alias URL is behind Access on both networks, and a whole hostname can be put behind Access (C). The Owner's One-time PIN login reached the fixture on a preview and on the restricted production hostname. Caveats: tested inside one project, not as a separate staging project; non-member rejection not tested; the protection depends on "Restrict previews" and the application staying configured. |
| C8 | HSTS, security headers and `noindex` delivered (step 6) | As N8, from the recorded probe rows | **VERIFIED** 2026-11-25 | **Pass, with a stale-cache exception** | On `<site>` (24 rows, `cloudflare-g1-02-after-R2`) and every per-deployment URL: `Strict-Transport-Security: max-age=31536000` (as configured, not replaced as on Netlify), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: DENY`, `Permissions-Policy` and `X-Robots-Tag: noindex, nofollow`, all exactly as in `hosts/_headers`. **Exception:** the edge-cached stale responses for removed paths after R3 carried none of them, only Pages' own `x-robots-tag: noindex`. |
| C9 | CSP delivered byte-identical and within host limits (step 6) | As N9 | **Partly VERIFIED** 2026-11-25 (option A header only) | **Partial** | R3-A: on `/en/` and `/en/work/a/` (125 rows after the switch) the delivered header was **byte-identical** to the documented Cloudflare merge of the generated `_headers` (page policy comma-joined with the `/*` `frame-ancestors` rule; length 704 and SHA-256 matched). The 12-rule `_headers` with lines up to 705 chars was accepted. **NOT RUN:** the 3-engine browser run under A, B and C; options B and C on the host; 404-body coverage. DOC: at most 100 rules and 2,000 chars per line. |
| C10 | Per-locale 404 (step 7) | As N10, from the recorded probe rows | **VERIFIED** 2026-11-25 | **Pass** | On `<site>` and every per-deployment URL: `/en/x` and `/en/work/zz/` → 404 with the `en` body, `/uk/x` → 404 with the `uk` body, `/x` → 404 with the root body (every probe round from 20:22 to 21:51 UTC, before Access gating). After R3, the removed page requested cache-busted → 404 with the `en` body; the media → 404 root body. Real 404 statuses with no redirect rules (nearest `404.html`). |
| C11 | Inactivity, token expiry, runtime gates, terms, expected and worst-case cost (step 9) | As N11 | **NOT RUN** (partial facts recorded) | — | Observed: the API token expires 2026-12-02 (VERIFIED via `check`). Zero Trust Free: $0/month, up to 50 users, "usage beyond included allowances may be billed monthly" (Owner observation); a payment method is on file (Owner Decision 7). Pages Free limits: DOC in "Cloudflare Pages preparation" (500 builds per month, 20,000 files, 25 MiB per file, 100 `_headers` rules). Inactivity policies, terms fit and worst-case cost: NOT RUN. |

#### Cloudflare Pages preparation (2026-11-25; DOC and LOCAL only, nothing on the provider)

**DOC findings for the Owner's Priority 1 and 2 questions** (read 2026-11-25; `developers.cloudflare.com` unless noted). None of these is VERIFIED.

| Question | DOC answer | Still to verify on the provider |
|---|---|---|
| Do older production deployment URLs stay public after newer releases? | Per-deployment URLs `<hash>.<project>.pages.dev` "keep pointing to the same deployment until it is deleted"; "By default, these deployment URLs are public" (`/pages/configuration/preview-deployments/`). Retention: 30 days, but the "100 most recent, plus your current production deployment" are always kept (`/pages/platform/limits/`). Whether a production deployment also gets a branch alias: **not stated** | Unauthenticated GET on `<deploy-R1>` after R2 is live (expected 200 R1) and the full URL list per deployment |
| Can Access protect all historical and preview URLs and leave production public? | The Pages "Enable access policy" setting "will only protect your preview deployments (for example, `373f31e2.user-example.pages.dev` and every other randomly generated preview link) and not your `*.pages.dev` domain or custom domain" (preview-deployments page). The known-issues page calls it the `*.<project>.pages.dev` policy. Whether it covers the hash URLs of **production** deployments: **not stated** | `<deploy-R1>`, `<deploy-R2>`, a preview hash URL and any alias, with `<site>` unchanged |
| Can historical deployments be deleted? | API `DELETE /accounts/{account_id}/pages/projects/{project_name}/deployments/{deployment_id}`; `force` "Allow[s] deletion when a non-production deployment has an active alias"; `wrangler pages deployment delete`. "The latest deployment for a branch cannot be deleted". Deleting the active production deployment: **not stated** | `DELETE <deploy-R1>` after R2 is live |
| Does deletion make the URL inaccessible? | "Its unique preview URL, such as `<hash>.<project>.pages.dev`, stops working", and the deleted deployment cannot be rolled back to (limits page). The response a deleted URL returns: **not stated** | GET on the deleted URL, from two networks |
| Free tier without extra infrastructure? | Pages Free: 500 builds per month, 20,000 files, 25 MiB per file, 100 `_headers` rules (limits page). Zero Trust onboarding: "Complete your onboarding by selecting a subscription plan and entering your payment details." "If you chose the Zero Trust Free plan, this step is still needed but you will not be charged." (`/cloudflare-one/setup/`). **Whether a card is mandatory on the $0 plan is not stated. This is the Q1 risk.** Free seat count: not stated on the pages read | Owner observes the onboarding screen; any payment-method field stops Access (Q1) |
| Emergency takedown, provider-native | No documented pause or disable for Pages serving (automatic-deployment controls only affect Git builds). The known-issues page documents putting Access on the production `*.pages.dev` hostname: edit the preview Access application, delete the `*` subdomain wildcard, save, then re-enable the preview policy. Access applications can be scoped to paths (`/cloudflare-one/access-controls/policies/app-paths/`) and are "deny by default" | Whole-site and single-path Access restriction on `<site>`, timed from outside (step 2) |
| Host HTML modification | `/pages/configuration/serving-pages/` documents added headers (`X-Content-Type-Options: nosniff`, `X-Robots-Tag: noindex` on preview URLs) and redirects `/x.html` → `/x` and `/x/index.html` → `/x/`. No HTML injection is documented. Web Analytics injection is off unless enabled: **not stated** on the pages read | Byte comparison and the 3-engine hydration check on `<site>` |

Other DOC notes: the Access login and block responses (status, redirect target) are not stated and will be recorded as observed. Direct Upload projects "cannot switch to Git integration later", which is irrelevant for a disposable project and keeps the private repository unconnected. Access application paths: `host/alpha/*` covers `host/alpha/one` but not `host/alpha`.

**Harness additions (LOCAL):**
- `hosts/cloudflare/run.mjs`: a driver mirroring the Netlify one.
  - Commands: `check`, `create-project` (Direct Upload, random name, production branch `main`), `deploy <key> [--prod]`, `deployments`, `project` and `delete-deployment <key> [--force]`.
  - It runs wrangler 4.160.1 (pinned devDependency, published 2026-11-11) for uploads, with metrics off and logs in the gitignored `hosts/.state/`.
  - Git metadata is passed explicitly (`--commit-hash` = plan baseline, `--commit-message` = content version and build id, `--commit-dirty=true`), so wrangler never reads this repository's branch or messages.
  - It reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env.local` and passes them to wrangler only through the environment. It writes real names to the gitignored `hosts/.state/cloudflare.json` and `hosts/probe-targets-cloudflare.json`, and prints placeholders only.
  - Not yet run against the provider.
- `hosts/html-integrity.mjs` compares each served body byte for byte with the deployed file (or the nearest locale `404.html`). It records the first differing offset and a sanitized excerpt of anything inserted, and refuses to write if an identifier survives.
- `csp/csp.spec.ts` now records React hydration errors (`reactErrors`: console errors and page errors matching React's error URL or "hydrat") and expects none on clean options.
- Deploy dirs `deploy/cloudflare-pages-R{1,2,3}` (option `none`, gitignored): 2 `_headers` rules, longest line 60 chars, within the DOC limits. R3 has no `/en/work/b/` and no `/media/project-b-640.png`.
- `pnpm install --ignore-workspace` reports ignored build scripts (esbuild, workerd, netlify-cli). They were deliberately not approved, because `pages deploy` of static files does not need them. `wrangler --version` reports 4.160.1.

**LOCAL self-test of the HTML-integrity regression check (2026-11-25, `csp/serve.mjs`):**

| Served copy of R1 (option `none`) | Byte comparison (15 bodies) | Host-mode spec, 8 pages × 3 engines |
|---|---|---|
| Unmodified | 15 identical (`hosts/results/local-integrity-selftest.json`) | 24/24 pass: theme before paint and kept 8/8, hydrated 8/8, 0 React errors per engine |
| `<!-- … -->` inserted right after `<meta charSet>`, no whitespace | 8 HTML bodies MODIFIED, +30 bytes at offset 61 (`local-integrity-negative.json`) | 24/24 pass: **no** #418 and the theme kept |
| Same comment wrapped in newlines (`\n<!--\n … \n-->\n`) | (not re-run, same detection) | **#418 on 8/8 pages on all 3 engines**, and the theme lost after hydration 8/8 |

- **Finding (LOCAL):** the byte comparison detects any modification. The browser check detects the Netlify failure mode.
- A bare comment alone does not break React 19 hydration. The whitespace text nodes the parser keeps in `<head>` around it do.
- This refines the Netlify cause attribution ("injecting only the comment") without changing Owner Decision 4: Netlify's served comment is the injection, and the observed #418 and theme loss stand as VERIFIED.

**Owner authorization required before any provider step (nothing created yet):**
1. **Cloudflare account (Owner, dashboard).** Free account with email sign-in and phishing-resistant MFA (ticket prerequisite). No domain or zone, no plan purchase, no payment method, no GitHub connection.
2. **API token (Owner).** A custom token with only *Account → Cloudflare Pages → Edit*, scoped to that one account. Set a 7-day expiry and optionally a client-IP filter. The Owner writes `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` into the harness's `.env.local`; the token is never pasted into the conversation. Access is configured in the dashboard, so the token needs no Access permission.
3. **Live resources the driver would create:** one disposable Pages project (Direct Upload, random `v1fx-…` name, production branch `main`), then R1 and R2 to production. One R2 preview deployment is optional, to observe a preview hash URL and its branch alias under the Access policy.
4. **Zero Trust onboarding and the Pages access policy (Owner, dashboard; Priority 1).** Team name, Free plan, then "Enable access policy" on the project. **If the payment step shows any card or billing field, the Owner stops.** Access is then NOT RUN (Q1) and a separate Owner Decision is needed. Step 1 can still be tested by deletion. Step 2 takedown (C3) would then have only project deletion left, per DOC.

#### Cloudflare Pages provider run, 2026-11-25 (Owner-approved: account, token, project, R1 and R2, public-access and HTML checks; no Zero Trust)

- **Owner setup:** free account and a custom token with Pages Write only, scoped to the Owner's account, expiring 2026-12-02. The Owner reports no payment details were requested. The harness `check` (VERIFIED, 20:12 UTC) returned: token active, `expires_on` 2026-12-02, 0 Pages projects.
- **Blocker: wrangler delegates Pages project creation to Workers (VERIFIED, 2026-11-25 20:12 UTC).**
  - `wrangler pages project create <name> --production-branch main` (wrangler 4.160.1) printed "Delegating to the latest version of Cloudflare Pages, now part of Cloudflare Workers". The delegated path then failed with "Could not detect a directory containing static files", and wrangler said nothing was deployed.
  - Afterwards the account still had 0 Pages projects (VERIFIED through `check`), and no state was saved.
  - Wrangler names a `--force` flag to reach "the previous version of Cloudflare Pages". `--help` does not list it. It was **not used**: the default product path now leads to Workers, which Q4 admits only as a conditional fallback, so the Owner decides.
  - Wrangler metrics stayed off ("Dispatching disabled", local log).
- **DOC context (read 2026-11-25):**
  - Cloudflare says Pages "will continue to be supported", but "all of our investment, optimizations, and feature work will be dedicated to improving Workers" (blog.cloudflare.com/full-stack-development-on-cloudflare-workers/).
  - The migration guide maps `wrangler pages deploy` to `wrangler deploy` (`/workers/static-assets/migration-guides/migrate-from-pages/`).
  - The Wrangler reference page still describes `pages project create` as creating a Pages project.
  - Third-party reports (GitHub issues, unverified) say the delegation is the default since about wrangler 4.151, and that `--force` creates a classic Pages project.
- **Harness guard (LOCAL):** `run.mjs` now aborts whenever wrangler output mentions the delegation, even on exit 0. A new `adopt-project` records exactly one Owner-created Direct Upload project with no Git source, without printing its name.
- **Owner Decision 5 (2026-11-25): dashboard-created classic Pages project.** The Owner created one classic Pages project in the dashboard (Create project, name only). No assets were uploaded on the following "Deploy site" screen, and `--force` was not used.
  - `adopt-project` (VERIFIED, 20:2x UTC): exactly 1 Pages project, `source` null (no Git), production branch `main`, no canonical or latest deployment, 0 deployments.
  - The project object carries `production_script_name` and `preview_script_name` as non-null strings (values not recorded): classic Pages appears to be backed by Workers scripts internally. Not interpreted further.

**Priority 1 run (VERIFIED, 2026-11-25 20:22–20:25 UTC, unauthenticated, redirects not followed):**

| Time | Action | Observation | Result file |
|---|---|---|---|
| 20:22:25 → 20:22:35 | `wrangler pages deploy` R1, branch `main` | No delegation (guard silent). Production deployment `<deploy-R1>`, **no alias** | — |
| 20:22:43 | Probe after R1 | `<site>` and `<deploy-R1>`: 200 R1; unknown paths 404 with the locale bodies | `cloudflare-g1-01-after-R1` |
| 20:22:47 → 20:22:55 | R2 to `main` | `<deploy-R2>`, production, canonical, no alias | — |
| 20:22:56 → 20:23:04 | R2 to branch `preview-r2` | `<deploy-R2-preview>`, preview, with one branch alias `<alias-preview-r2>` | — |
| 20:23:38 – 20:24:07 | 3 rounds 5 s apart, 8 paths on every URL (120 requests) | **Every URL public, identical across rounds:** `<site>` 200 R2; **`<deploy-R1>` 200 R1, including `/en/work/b/` and the media file**; `<deploy-R2>`, `<deploy-R2-preview>` and `<alias-preview-r2>` 200 R2. No `Location` or auth header anywhere. 0 mixed builds | `cloudflare-g1-02-after-R2` |

- **URLs per deployment (VERIFIED):**
  - Each deployment gets one per-deployment URL (`<hash>.<project>.pages.dev` form).
  - Production deployments get no alias. A preview gets a branch alias (`<branch>.<project>.pages.dev` form).
  - Production is `<site>`.
- **Old production deployment URL stays public (VERIFIED):** `<deploy-R1>` keeps serving R1, unauthenticated, after R2 became canonical. That includes content a later release would remove. **Step 1 is therefore open:** it passes only if Access protection or deletion of `<deploy-R1>` is observed. Neither has run (Zero Trust not authorized; deletion not in this approval).
- **Headers observed on all five URLs (VERIFIED; not a step 6 or 7 result):**
  - `X-Robots-Tag: noindex, nofollow`, `Strict-Transport-Security: max-age=31536000` and `X-Content-Type-Options: nosniff` are delivered as configured. Unlike Netlify, HSTS is not replaced.
  - HTML: `cache-control: public, max-age=0, must-revalidate`. The 404 responses: `no-store`. No `cf-cache-status`.
  - `/en/x`, `/en/work/zz/` → `en` 404 body; `/uk/x` → `uk`; `/x` → root. All real 404s, with no redirect rules (nearest `404.html`).
- **HTML integrity (C12, VERIFIED):**
  - `hosts/html-integrity.mjs` on `<site>`, `<deploy-R1>`, `<deploy-R2>`, `<deploy-R2-preview>` and `<alias-preview-r2>`: **15 of 15 bodies byte-identical** to the deployed files on each.
  - Compared bodies: 5 HTML pages, 3 locale 404 bodies, `version.json`, an RSC `.txt`, sitemap, robots, OG image, media file and one JS chunk.
  - Files: `hosts/results/cloudflare-integrity-*.json`.
- **Hydration and theme (C12, VERIFIED):** host-mode spec, option `none`, on `<site>` (R2). 30/30 passed. On each of Chromium, Firefox and WebKit:
  - 8/8 pages: theme set before first paint and kept after hydration.
  - 8/8 hydrated, **0 React errors**, 0 violations.
  - Client navigation and the stored-locale redirect worked.
  - Summary: `v1-harness/csp/results-cloudflare.json`.
- **Not run in this approval:** mobile-hotspot re-request (needs the Owner's hotspot), deletion of `<deploy-R1>`, Zero Trust or Access, R3, takedown, steps 3–7.

**R1 deletion (Owner-approved: delete `<deploy-R1>` only; VERIFIED 2026-11-25, primary network):**

| Time (UTC) | Action | Observation | Result file |
|---|---|---|---|
| 20:28:5x | State before deletion (API) | `<deploy-R1>` production, not canonical, no alias. `<deploy-R2>` production, canonical. `<deploy-R2-preview>` preview with `<alias-preview-r2>`. `latest_deployment` = the preview | — |
| 20:28:59 – 20:29:04 | Probe before deletion | `<deploy-R1>`: 200 R1 on `/version.json`, `/en/`, `/en/work/b/`, media; locale 404s with fixture bodies. Every other URL 200 R2 | `cloudflare-g1-03-before-R1-delete` |
| 20:29:12.396 | `DELETE /accounts/{a}/pages/projects/{p}/deployments/{<deploy-R1>}`, **without `force`** | **HTTP 200.** The API list then held only `<deploy-R2>` (canonical) and `<deploy-R2-preview>` | — |
| 20:29:13 – 20:30:46 | 7 rounds, 10 s apart, 8 paths on every URL (280 requests) | **`<deploy-R1>`: 404 on all 8 paths in all 7 rounds**, from its first request at 20:29:17.2 (≤ 4.8 s after the DELETE): `/en/`, `/en/work/b/`, `/media/project-b-640.png`, `/version.json` and the unknown paths. No `Location` header and no flip back. **`<site>`, `<deploy-R2>`, `<deploy-R2-preview>`, `<alias-preview-r2>`: unchanged**, 200 R2 on every content path in every round | `cloudflare-g1-04-R1-deleted` |
| 20:33:43 – 20:34:14 | **Separate network:** the Owner's mobile hotspot (default gateway 172.20.x.x, previously 192.168.x.x). 3 rounds, 5 s apart, 8 paths on every URL (120 requests) | **Identical to the primary network:** `<deploy-R1>` 404 on all 8 paths in every round. `<site>`, `<deploy-R2>`, `<deploy-R2-preview>`, `<alias-preview-r2>` 200 R2 on every content path, with locale 404s. 0 mixed builds | `cloudflare-g1-05-hotspot` |
| 20:3x | Body check on 2 deleted paths | 404, `server: cloudflare`, a 16,140-byte generic page titled "Deployment Not Found", no `cache-control`, **no fixture markers** | (not stored; content-free summary here) |

- **What this verifies:** deleting a non-canonical production deployment through the documented API removes its permanent URL within seconds on every path tested, including the page and media that R3 will remove. The current production deployment, the preview and its alias are untouched.
- **Owner Decision 6 (2026-11-25): Cloudflare step 1 accepted.**
  - Step 1 is accepted as VERIFIED and passed through historical deployment deletion, including the hotspot verification.
  - For this personal portfolio, provider-native deletion of obsolete deployments is an acceptable alternative to permanently protecting every historical URL, **provided deletion is a mandatory publishing-workflow operation** after each release.
  - **Recorded exposure window:** an obsolete deployment stays publicly reachable from the moment a newer release is published until its deletion completes. That was about 6.5 min in this run; the URL was 404 ≤ 4.8 s after the DELETE.
  - The original acceptance criteria are unchanged.
  - Next authorized: a Zero Trust Free onboarding attempt with the Owner, stopping before any Access application or policy.
- **Zero Trust Free onboarding attempt (2026-11-25; VERIFIED, Owner dashboard observation): stopped at a mandatory payment method.**
  - The checkout showed:
    - Zero Trust Free: $0/month, up to 50 users;
    - due today: $0;
    - payment options Apple Pay, Google Pay, PayPal or bank card;
    - additional usage beyond included allowances may be billed monthly.
  - No visible option activated the plan without a payment method.
  - The Owner entered no payment details and did not complete activation (Q1).
  - **Cloudflare Access: NOT RUN, because of the billing requirement.** Per the Owner, this does **not** reject Cloudflare Pages.
  - The capabilities that depend on Access stay unverified:
    - private staging (C7);
    - provider-native emergency restriction, whole-site or one path (C3);
    - protection of the current production deployment URL, previews and branch aliases.
  - No alternative authentication was configured, and no further resource was created. The Owner decides next.
- **Owner Decision 7 (2026-11-25): Zero Trust Free activation approved.**
  - The Owner approves adding a payment method and activating **Cloudflare Zero Trust Free ($0/month, up to 50 users)** on the existing disposable account.
  - This is a scoped exception to Q1, limited to activating the Free plan. **No** paid subscription, add-on, upgrade, trial or other billable service.
  - Before final confirmation the Owner checks four things: plan = Zero Trust Free, base price $0/month, $0 due today, nothing else selected. Any unexpected charge, paid feature or materially different terms → stop for another Owner decision.
  - The Owner enters payment information directly in the dashboard. It is never requested, read, captured or stored by the assistant or the harness.
  - After activation the scope is to verify the plan and Access capabilities, then propose (not apply) a minimal configuration for:
    - private Pages previews and their aliases;
    - historical production URL protection independent of `<site>`;
    - a whole-site and, if supported, one-path emergency restriction.
  - No Access policy is changed until the Owner approves the specific configuration. Existing disposable project and fixture only.
  - No custom authentication, Workers middleware, additional resources, deletions, R3, GitHub connection or product-code change.
  - **Activation (2026-11-25; Owner dashboard observation).**
    - Checkout before payment (step 1): Zero Trust Free, $0/month base, $0 due today, up to 50 users, no add-ons or trials. The only billing caveat: "usage beyond included allowances may be billed monthly".
    - The Owner entered the payment method directly in Cloudflare and completed the purchase. The post-payment re-check (step 2) was not relayed before confirmation. The final state reported after purchase: "Purchase complete; subscription active", plan Zero Trust Free, $0/month, up to 50 users, no additional paid services.
    - No payment information reached the assistant, the harness or any repository file.
    - **Remaining billing exposure:** usage beyond the Free allowances may be billed monthly. Allowances other than the 50 users were not shown.
    - No Access application or policy exists yet. None is created until the Owner approves its configuration.
- **Experiment A: preview protection (Owner-approved, A only; 2026-11-25, primary network 192.168.x.x).**
  - **Read-only check before the change (Owner dashboard observation):**
    - Zero Trust Free, $0/month, 0 of 50 seats used.
    - The only identity provider is "Cloudflare". Access Applications list empty.
    - Pages → Settings → General → Preview access: "Restrict previews" available, not enabled. The dashboard states that preview URLs are protected separately from production `pages.dev` and custom domains.
  - **Change (Owner, dashboard, about 21:08 UTC):** "Restrict previews" turned on; the button became "Manage". Cloudflare created one Access application:
    - destination: wildcard subdomain `*.<project>.pages.dev`; the production hostname is not included;
    - 1 policy, "Allow Members - Cloudflare Pages": action Allow, 1 rule;
    - login method One-time PIN; session duration 24 h.
    - No other change was made.

  | Time (UTC) | URL | Before → after (unauthenticated, `/en/`, 1 s watcher) | Result file |
  |---|---|---|---|
  | 21:06:22–21:06:47 | all | Baseline: `<site>`, `<deploy-R2>`, `<deploy-R2-preview>`, `<alias-preview-r2>` 200 R2 on content paths; `<deploy-R1>` 404 (deleted) | `cloudflare-a-01-baseline` |
  | 21:08:13.486 | `<alias-preview-r2>` | 200 R2 → **302** | watch log (local) |
  | 21:08:13.528 | `<deploy-R2-preview>` | 200 R2 → **302** | watch log (local) |
  | 21:08:14.040 | `<deploy-R2>` (**current production deployment URL**) | 200 R2 → **302** | watch log (local) |
  | — | `<site>` | 200 R2 throughout, no transition | watch log (local) |
  | 21:10:22–21:10:41 | all, 8 paths, 3 rounds (120 requests) | `<deploy-R2-preview>`, `<alias-preview-r2>`, `<deploy-R2>` **and the deleted `<deploy-R1>`**: 302 on all 8 paths in all rounds (page, media, `version.json`, unknown paths), `www-authenticate: Cloudflare-Access`. `<site>`: 200 R2 on content paths and locale 404s, unchanged | `cloudflare-a-02-restrict-previews` |

  - **The 302 response (VERIFIED, sanitized):**
    - `Location` goes to `<team>.cloudflareaccess.com/cdn-cgi/access/login/<requested host>` with query keys `kid`, `meta`, `redirect_url`.
    - The body is 143 bytes with no fixture content, and a cookie is set.
    - Genuine authentication (Cloudflare Access, One-time PIN), not an obscurity redirect. The team name and hostnames are not recorded.
  - **Findings (VERIFIED, one network):**
    1. Preview deployment URLs and their branch aliases are protected; unauthenticated requests get no content.
    2. **The current production deployment's own URL (`<deploy-R2>`) is protected too**, while the production hostname `<site>` stays public. The preview policy therefore covers per-deployment URLs of production deployments, which the DOC did not state.
    3. The deleted `<deploy-R1>` now answers 302 instead of 404. Access sits in front of the hostname, so an unauthenticated request can no longer tell a deleted deployment from a live one. Deletion must now be confirmed through the API (`run.mjs deployments`).
  - **Inference, not verified:** an older, non-canonical production deployment (the step 1 case) would be protected the same way, because its URL matches the same `*.<project>.pages.dev` wildcard. If so, Access would also close the public exposure window recorded in Owner Decision 6. Verifying it needs Experiment B (an extra production deployment), which is not authorized.
  - **Not run:**
    - authenticated access (OTP login) by the Owner, so the allow path and its scope are unobserved;
    - a separate-network re-request;
    - production-hostname restriction and path restriction (Experiments C and D);
    - an extra production deployment (Experiment B).
  - The watchers ran until about 21:27 UTC (local log only).
  - **Owner review (2026-11-25):** Experiment A accepted as VERIFIED for the tested configuration.
    - Historical production deployment protection is **not** claimed until Experiment B confirms it.
    - A deleted deployment answering with an Access redirect does not mean its content still exists. **API check (VERIFIED, 21:14:28 UTC):** the deployment list holds only `<deploy-R2>` (production, canonical) and `<deploy-R2-preview>`; `<deploy-R1>` is absent.
    - Authorized next, in order: Owner OTP login to a protected preview (no policy or login-method change), hotspot re-check, then Experiment B (one extra production deployment of the same R2 fixture).
  - **Authorized login (VERIFIED, Owner browser observation, 2026-11-25, private window):**
    - Opening the preview deployment URL led to the Access login page, which offered one option: email with One-time PIN.
    - The Owner entered the Cloudflare account's email. The PIN arrived by email and was accepted.
    - The fixture root page loaded: "V1 fixture (R2)" with the English and Ukrainian links.
    - Not tested: "Work b". Nothing unexpected; no policy or setting changed.
    - The existing "Allow Members - Cloudflare Pages" policy admits the intended account member. Whether it rejects non-members was not tested (outside scope; access not broadened).
  - **Independent network (VERIFIED, 2026-11-25 21:22:36–21:23:04 UTC, Owner hotspot, gateway 172.20.x.x):**
    - `<deploy-R2>`, `<deploy-R2-preview>`, `<alias-preview-r2>` and the deleted `<deploy-R1>` returned 302 to Access login with `www-authenticate: Cloudflare-Access` on all 8 paths in 3 rounds.
    - `<site>` returned 200 R2 with locale 404s.
    - Identical to the primary network (`cloudflare-a-03-hotspot`).
- **Experiment B: historical production deployment under the preview policy (Owner-approved; VERIFIED 2026-11-25, Owner hotspot).**
  - **Deploy:** one additional production deployment of the **same R2 fixture**, a byte-identical copy (`diff -r` clean) under key `R2-REDEPLOY` (commit message `… content=R2/2 build=v1-R2`). Branch `main`, 21:23:17 → 21:23:26 UTC. No new content.
  - **API after (VERIFIED):** `<deploy-R2-REDEPLOY>` production and canonical; **`<deploy-R2>` production, no longer canonical (historical)**; `<deploy-R2-preview>` preview. `<deploy-R1>` absent.
  - **Unauthenticated, 21:23:27–21:23:54 UTC, 3 rounds, 8 paths (144 requests; `cloudflare-b-01-after-redeploy-hotspot`):**
    - **historical `<deploy-R2>`: 302 Access on all 8 paths**, including the page `/en/work/b/` and the media file;
    - new canonical `<deploy-R2-REDEPLOY>`: 302 Access;
    - the preview, its alias and the deleted `<deploy-R1>`: 302 Access;
    - **`<site>`: 200 R2**, locale 404s. Same files, so `<site>` cannot show which deployment serves it; the API names `<deploy-R2-REDEPLOY>`.
  - **Finding:** with "Restrict previews" on, a production deployment's per-deployment URL stays behind Access after it becomes historical, independently of the public production hostname. The first request after the deploy finished was already 302, so no public window was observed for the newly historical URL. The 1 s watchers confirm it (local log): `<deploy-R2>/en/` stayed 302 continuously from 21:08:14 until the watch ended at 21:26:52, across the R2-REDEPLOY promotion at 21:23:17–26. `<site>/en/` stayed 200 R2 throughout. The only other entries were one or two local `EADDRNOTAVAIL` socket errors per watcher at about 21:22:49–21:23:27; they lasted about 1 s each, on the client side, not host responses. This narrows the exposure window recorded in Owner Decision 6 for per-deployment URLs.
  - **Limits:** observed on one network (hotspot) over about 30 s. Authenticated access to the historical URL was not tested. The protection depends on the Access application and its policy staying in place. Turning "Restrict previews" off, or editing the wildcard application, would re-expose every retained deployment at once (not tested).
  - **Implications for rollback and NDA-safe content removal (analysis, not tested):**
    - Access **restricts** old deployments; it does not **remove** them. Their content stays stored at the provider and readable by any allowed member until the deployment is deleted.
    - For content that must be gone (an NDA withdrawal or sensitive material), **deletion of every deployment containing it is still required** (Decision 6). Access only covers the interval until deletion.
    - Rollback targets are the retained production deployments (DOC). Rolling back re-publishes that deployment's content on `<site>`; Netlify showed this behaviour as VERIFIED (N6), and Cloudflare rollback is not yet tested. A deleted deployment cannot be a rollback target (DOC).
    - So keeping versions for rollback conflicts with removing content. The workflow needs a rule along the lines of: after a removal release, delete every earlier deployment that contains the removed content, accepting that rollback is then possible only to later deployments.
    - The canonical deployment cannot be deleted (DOC). Removed content therefore leaves production only through a new deployment, then the old one is deleted.
    - With Access in front, deletion is no longer observable unauthenticated (302 for deleted and live alike). Confirm deletion through the API (VERIFIED method, 21:14:28 UTC).
  - **Owner review (2026-11-25):** Experiments A and B accepted as VERIFIED for their tested configurations. The limitations above are kept: non-member access, deletion, rollback, and the dependency on keeping the preview restriction enabled.
- **Experiment C: whole-site emergency restriction through Access (Owner-authorized; preparation only so far).**
  - **Baseline (VERIFIED, 21:28:04–21:28:24 UTC, primary network, 144 requests; `cloudflare-c-01-baseline`):**
    - `<site>`: 200 R2 on content paths, with locale 404s.
    - `<deploy-R2-REDEPLOY>` (canonical), `<deploy-R2>` (historical), `<deploy-R2-preview>`, `<alias-preview-r2>` and the deleted `<deploy-R1>`: 302 to Access on all 8 paths.
    - API: three deployments.
  - **DOC procedure (`/pages/platform/known-issues/`, read 2026-11-25):** edit the Pages-created Access application, delete the `*` subdomain wildcard and save, then reselect "Enable access policy" so Pages recreates the preview application. The result is two applications.
    - Between those two steps, **previews and every per-deployment URL would be unprotected**. That conflicts with the Owner's instruction not to delete or weaken the preview policy, so the procedure is **not proposed as written**.
  - The proposed minimal change and its rollback await the Owner's read-only inspection of the existing application, then the Owner's confirmation. Nothing has been changed.
  - **Option C1, approved and applied (Owner, dashboard).**
    - The Owner added a second public-hostname destination to the **existing** Pages-managed self-hosted application: subdomain empty, domain `<project>.pages.dev`, path empty.
    - The wildcard destination `*.<project>.pages.dev`, the "Allow Members - Cloudflare Pages" policy and the login settings were unchanged. The form showed no validation error.
    - **Saved at about 21:34 UTC** (Owner, minute precision), with no warning or error. Afterwards the application list showed one self-hosted application with two destinations and the original policy.
  - **Restriction observed (VERIFIED, primary network):**

    | Time (UTC) | URL | Observation | Source |
    |---|---|---|---|
    | 21:33:24 | watchers started | `<site>/en/` 200 R2, `<site>/media/project-b-640.png` 200. `<deploy-R2-REDEPLOY>`, `<deploy-R2>`, `<alias-preview-r2>`: 302 | watch logs (local) |
    | **21:34:20.447** | `<site>/media/project-b-640.png` | 200 → **302** | watch log |
    | **21:34:21.141** | `<site>/en/` | 200 R2 → **302** | watch log |
    | 21:34:21 onward | `<deploy-R2-REDEPLOY>`, `<deploy-R2>`, `<alias-preview-r2>` | **302 throughout**, no transition, so the preview protection was never interrupted | watch logs |
    | 21:35:11–21:35:29 | all 6 URLs, 8 paths, 3 rounds (144 requests) | **`<site>`: 302 to Access login on all 8 paths**, including 404 paths. Every per-deployment and preview URL: 302. `www-authenticate: Cloudflare-Access` throughout | `cloudflare-c-02-restricted` |
    | 21:3x | `<site>` `/en/work/b/`, `/robots.txt`, `/sitemap.xml` | 302 to `<team>.cloudflareaccess.com/cdn-cgi/access/login/<production host>`, 143-byte body, no fixture content (robots and sitemap included) | sanitized check, not stored |

  - **Authorized production access (VERIFIED, Owner browser observation, new incognito window):**
    - Opening `<site>` showed the Access login. The Owner entered the Cloudflare account email; the One-time PIN arrived and was accepted.
    - The production site loaded with "V1 fixture (R2)". No errors; no Access setting changed.
  - **Time to effect:** the first 302 on `<site>` came at 21:34:20.4, within the minute the Owner saved. With the save time known only to the minute, the latency is **at most about 21 s, provided the save happened at or after 21:34:00**. It is not measured more precisely.
  - **Restore (Owner, dashboard).** The Owner removed only the bare `<project>.pages.dev` destination. The wildcard destination, the "Allow Members - Cloudflare Pages" policy and the One-time PIN configuration were reported unchanged.
    - The Owner's first report carried template placeholders. The follow-up gave the save time as **23:41 Kyiv (21:41 UTC, minute precision)** and warnings as **none**.
    - The watchers saw the restore at **21:40:49.5 UTC**, before 21:41:00, so the reported minute is later than the observed effect (most likely rounded). **The restore latency is not measurable** from these inputs. Observed fact: restored by 21:40:49.5 (media) and 21:40:50.2 (`/en/`).
  - **Restore observed (VERIFIED, primary network):**

    | Time (UTC) | URL | Observation | Source |
    |---|---|---|---|
    | **21:40:49.500** | `<site>/media/project-b-640.png` | 302 → **200** | watch log |
    | **21:40:50.176** | `<site>/en/` | 302 → **200 R2** | watch log |
    | 21:33:24 – 21:41 | `<deploy-R2-REDEPLOY>`, `<deploy-R2>`, `<alias-preview-r2>` | **302 throughout** the restriction and the restore, never public | watch logs |
    | 21:41:04–21:41:23 | all 6 URLs, 8 paths, 3 rounds (144 requests) | **`<site>`: 200 R2** on content paths and locale 404s (state identical to the baseline). `<deploy-R2-REDEPLOY>`, `<deploy-R2>`, `<deploy-R2-preview>`, `<alias-preview-r2>` and the deleted `<deploy-R1>`: **302 to Access on all 8 paths** | `cloudflare-c-03-restored` |

  - **Experiment C findings (VERIFIED, one network):**
    1. Adding the production hostname as a second destination on the existing Pages-managed application restricts the whole production site to Access login: every path, including media, robots, sitemap and 404s. Removing it restores public access.
    2. Neither change interrupted the protection of per-deployment and preview URLs, so the documented wildcard-stripping procedure and its gap were avoided.
    3. The authorized Owner can reach the restricted production site with One-time PIN.
    4. Production was restricted for about 6 min 29 s (first 302 at 21:34:20.4 → first 200 at 21:40:49.5). Apply latency ≤ about 21 s (minute-precision save). Restore latency not measurable: the reported save minute (21:41 UTC) is later than the observed restore (21:40:49.5).
  - **Not run or limits:**
    - a second network for C;
    - non-member rejection;
    - single-path restriction (Experiment D);
    - whether Pages later rewrites the Pages-managed application (for example on toggling "Restrict previews"), which would drop or keep the added destination.
    - This is a dashboard action needing a Zero Trust login. An API route would need an Access-scoped token, not created.
  - **Owner review (2026-11-25):** Experiment C accepted as VERIFIED. The imprecise restore latency is a recorded limitation, and the experiment is not repeated to improve the timing.
  - **Authorized next (Owner):** finish the Cloudflare checks in this order: D (single-path restriction, confirmation before any Access save, then restore), R3 removal (cleanup scope approved before any further deletion), then steps 3–7 reusing the harness, without repeating checks that are already conclusive.
- **Experiment D: single-path restriction (preparation).**
  - **Baseline (VERIFIED, 21:43 UTC, primary network; `cloudflare-d-01-baseline`), on `<site>`:**
    - 200: `/en/work/b/`, its RSC payloads `/en/work/b/index.txt` and `/en/work/b/__next._full.txt`, `/en/work/a/`, `/en/`, `/media/project-b-640.png` and `/version.json`.
    - `/en/work/b` (no slash): **308** to the slash form. `/en/work/bb/`: 404.
    - `<deploy-R2-REDEPLOY>/en/work/b/`: 302 (Access).
  - Watchers on `<site>/en/work/b/`, `<site>/en/work/a/` and `<deploy-R2-REDEPLOY>/en/` started at 21:44:03 UTC (1 s interval, 40 min; local logs).
  - **Configuration (Owner-confirmed, dashboard):** one added destination on the existing application: subdomain empty, domain `<project>.pages.dev`, path `en/work/b`. The wildcard destination, policy and login settings were unchanged.
    - Reported save time: "about 23:57 Kyiv (21:57 UTC)", seconds not recorded. **This cannot be right:** the restriction was observed at 21:47:10 UTC and the next probe ran at 21:47:50 UTC, so 21:57 was still in the future (probably 23:47 Kyiv). **Save-to-effect latency is not measurable.**
  - **Path restriction observed (VERIFIED, primary network, 2 rounds; `cloudflare-d-02-path-restricted`; watcher `<site>/en/work/b/` 200 R2 → 302 at 21:47:10.425 UTC):**

    | Path on `<site>` | Baseline | Restricted |
    |---|---|---|
    | `/en/work/b/` | 200 R2 | **302 Access** |
    | `/en/work/b` (no slash) | 308 | **302 Access** |
    | `/en/work/b/index.html`, `/en/work/b/index.txt`, `/en/work/b/__next._full.txt`, `/en/work/b/__next._tree.txt`, `/en/work/b/zz` | 200 (zz not probed) | **302 Access**: sub-paths and RSC payloads covered |
    | Variants `/EN/work/b/`, `/en//work/b/`, `/en/work/%62/`, `/en/work/b/?x=1` | not probed | **302 Access**: no bypass through case, double slash, percent-encoding or query |
    | `/en/work/bb/`, `/en/work/b.txt` | 404 | **404** (prefix boundary respected) |
    | `/en/work/a/`, `/en/`, `/version.json` | 200 R2 | **200 R2** (unchanged; watcher on `/en/work/a/` had no transition) |
    | `/media/project-b-640.png` | 200 | **200: not covered** (different path) |
    | `<deploy-R2-REDEPLOY>` `/en/`, `/en/work/b/` | 302 | 302 (unchanged) |

  - **Findings:**
    - A single path destination on the Pages-managed application restricts that page, all its sub-paths and its RSC payloads, while unrelated production paths stay public.
    - **A page's media lives under `/media/…` and needs its own path destination.** An emergency takedown of a page and its images is one destination per path prefix. That is dashboard-only, with no deploy.
  - **Rollback (Owner, dashboard).** The Owner removed only the path destination; the wildcard and the policy were preserved. The reported save time ("about 23:50 Kyiv", uncertain) is not used; the watcher logs are authoritative.
    - **Observed (VERIFIED):** `<site>/en/work/b/` 302 → **200 R2 at 21:50:01.922 UTC**, so restricted from 21:47:10.4 to 21:50:01.9 (about 2 min 51 s).
    - **21:51 probes (`cloudflare-d-03-restored`, `cloudflare-d-04-restored-all`):** `<site>` paths are back to baseline:
      - `/en/work/b/`, RSC payloads, `/en/work/a/`, `/en/`, media and `/version.json` 200;
      - `/en/work/b` 308; `/en/work/b/index.html` 308 (Pages extension redirect);
      - `/en/work/bb/`, `/en/work/b/zz`, `/en/work/b.txt` and `/EN/work/b/` 404.
      - All 5 per-deployment, preview and alias URLs: 302 Access.
  - **Owner-requested limitation:** save-to-effect latencies for C (restore) and D are not measurable from the Owner's timestamps. Only the observed transition times are recorded.
- **R3 removal (Owner-authorized; VERIFIED 2026-11-25, primary network): removed content still served from Cloudflare's edge cache.**
  - **Deploy:**
    - R3 with CSP option A (`--rules-404`): no `/en/work/b/`, no `/media/project-b-640.png`. `_headers` has 12 rules, longest line 705 chars, within the DOC limits.
    - Deployed to production 21:52:44.9 → 21:52:53.2 UTC as `<deploy-R3-A>`.
    - API: `<deploy-R3-A>` canonical; `<deploy-R2-REDEPLOY>` and `<deploy-R2>` historical production; `<deploy-R2-preview>` preview.
    - Build note: the `R3-external` build (option C, not deployed yet) ran on Node 24.12.0, not the pinned 26.13.0.
  - **Promotion poll (`cloudflare-s3-atomic-R2-to-R3A`):**
    - 80 rounds from 21:52:41.9 to 21:53:30.3 UTC (`/version.json`, `/en/`, `/en/work/a/`, `/en/work/b/` and the media file on `<site>`).
    - Existing paths switched once, R2 → R3, at 21:52:52.5–21:52:53.3, with no flip back. One round straddled the switch: `version.json` and `/en/` were R2 and `/en/work/a/` R3, because a round's requests are sequential.
    - **`/en/work/b/` kept serving R2 HTML with 200 in every round after the switch, and the media file kept 200.** The probe counted 62 rounds where `/en/work/b/` (R2 build id) disagreed with `version.json` (R3).
  - **Diagnostic (21:54:05 UTC):**

    | Path on `<site>` | Status | Body | Selected headers |
    |---|---|---|---|
    | `/en/work/b/` | **200** | R2 page | `cf-cache-status: HIT`, `cache-control: public, s-maxage=604800`, `age: 5420` (cached about 20:23:45 UTC by this spike's own R2 probes), `x-robots-tag: noindex`. The fixture's `_headers` set (`noindex, nofollow`, HSTS …) is absent |
    | `/en/work/b/index.txt` (RSC) | **200** | R2 payload | `HIT`, `s-maxage=604800`, `age: 612` (cached about 21:43:53 by the D baseline probe) |
    | `/media/project-b-640.png` | **200** | R2 image | `HIT`, `s-maxage=604800`, `age: 5420` |
    | `/en/work/b/?nocache=1` | **404** | R3 `en` 404 body | `cache-control: no-store` |
    | `/media/project-b-640.png?nocache=1` | **404** | R3 root 404 body | `no-store` |
    | `/en/work/a/` | 200 | R3 | `public, max-age=0, must-revalidate` |
    | `/en/work/zz/` | 404 | R3 `en` 404 body | `no-store` |

  - **Watcher confirmation (VERIFIED, 1 s interval, local logs from Experiment C, which ran until 22:03:25 UTC):**
    - `<site>/en/` switched to R3 at 21:52:53.366.
    - `<site>/media/project-b-640.png` (removed in R3) had **no transition**: it kept returning 200 from the edge cache for the rest of the window, about 10.5 min after the switch.
    - `<deploy-R2-REDEPLOY>`, `<deploy-R2>` and `<alias-preview-r2>` stayed 302.
  - **Interpretation:**
    - The R3 deployment itself no longer contains the page or media (a cache-busted URL gets the correct localized 404).
    - Production `<site>` still serves the removed page, its RSC payload and the media for **every exact URL already in that data center's edge cache**, with status 200, for up to a week.
    - The stale responses lack the configured security headers.
  - **DOC (read 2026-11-25), `/pages/configuration/serving-pages/`, "Asset retention":** "We will insert assets into the cache on a per-data center basis." "Assets have a time-to-live (TTL) of one week but can also disappear at any time." "If you do a new deploy, the assets could exist in that data center up to one week."
    - Purge: `/cache/how-to/purge-cache/` says nothing about Pages or `pages.dev`. Serving-pages mentions purging only "in your custom domain's zone" and warns "Purging alone does not prevent stale content after future deployments".
    - **No documented purge for a `*.pages.dev` hostname.**
  - **Community reports (unverified; search results read 2026-11-25):** stale 200s for removed Pages files lasting about a week, sometimes surviving purges on custom domains:
  - https://community.cloudflare.com/t/deleted-pages-files-keep-returning-200-for-a-week-expected-retention-or-is-purge/981171
  - https://community.cloudflare.com/t/pages-deleted-asset-still-serves-stale-200-after-url-and-full-zone-purge/965457
  - https://community.cloudflare.com/t/urgent-cloudflare-pages-serving-cached-sensitive-file-after-removal/967524
  - https://github.com/daniel-ospina/tortoise/issues/4050
  - https://github.com/russellgordon/plantoir/issues/763
  - **Against the V1 criteria:**
    - Ticket step 2: "Remove a page and a media file in R3, purge, and request the removed paths at the public hostname … If sensitive content cannot be removed or restricted in practice, reject the candidate."
    - Plan matrix: "removed paths 404 at production and on historical URLs after protection or removal | still served → **rejected**".
    - **Removal by deployment: FAIL (VERIFIED).** No provider-native purge is available on the tested default hostname.
    - **Restriction:** Experiment D VERIFIED that a dashboard path destination returns 302 for `/en/work/b/` and its RSC payloads while unrelated paths stay public. At that time `/en/work/b/` was already in the edge cache (since about 20:23), which suggests Access is evaluated before the cache, but that is an **inference**. Restricting the **stale R3 paths** was not tested. Media needs its own path destination (D).
    - **Whether Access path restriction counts as "restricted in practice" is the Owner's decision.** It would mean a mandatory dashboard step, kept for up to a week after every sensitive removal. Under the elimination rules the run stops here: steps 3–7 are not continued and no workaround is applied (no `no-store` `_headers`, placeholder files or custom domain).
  - **Not done:** separate-network check (other data centers may already return 404; per DOC the cache is per data center). Extended polling: avoided by the Owner's instruction.
  - **Obsolete deployments still containing the removed content** (all behind Access, 302): `<deploy-R2>` (historical production), `<deploy-R2-REDEPLOY>` (historical production) and `<deploy-R2-preview>` (preview with alias `<alias-preview-r2>`; DOC: deleting it needs `force`). `<deploy-R1>` is already deleted. **Proposed cleanup scope:** these three. Not deleted; awaiting Owner approval.
- *(The rest of this block was written on 2026-11-25 before Zero Trust was activated. It records the state at that point; Access protection was VERIFIED later in Experiments A and B, and the resources were deleted at cleanup.)*
- **Step 1: pass by removal (VERIFIED on two networks).** The ticket's step 1 criterion is "removable through normal host configuration (API, CLI or dashboard)", and the documented API removed it. Protection by authentication (Access) was NOT RUN at that point. The Owner direction allows a free provider-native deletion workflow "provided it reliably removes access to obsolete content". Whether the limitations below are acceptable is the Owner's call.
- **Limitations (not verified):**
  - Deletion is a per-deployment action after each release. Until it runs, the old URL is public: here `<deploy-R1>` stayed public for about 6.5 min after R2 became canonical. Retention keeps the 100 most recent deployments plus production, so nothing expires on its own in practice (DOC).
  - Only a non-canonical production deployment without an alias was deleted. **Not tested:**
    - deleting the canonical production deployment (DOC: "the latest deployment for a branch cannot be deleted");
    - deleting a preview with an active alias (DOC: needs `force`);
    - dashboard deletion (DOC: not stated);
    - rollback onto a deleted deployment (DOC: not possible).
  - The current production deployment's own URL `<deploy-R2>`, the preview and its alias stay public. Protecting them is staging authentication (step 6), which needs Access, and Access was not authorized at that point (later VERIFIED, Experiments A and B).
  - Two networks: about 5 min of observation in all (20:29–20:34). No edge-cache revival was seen; longer windows were not observed.
- **Harness fix during the run (LOCAL):** the first preview deploy reused the state key `R2` and overwrote the production R2 entry in the local state only. Previews are now keyed `<release>-preview`. A new `sync` command rebuilt the state from the API, so nothing on the provider was affected.
- **Live resources at that point (superseded by the cleanup; all free, disposable):** 1 Pages project with 3 deployments (R1 and R2 production, R2 preview). All are public on `pages.dev` with fixture content only and `noindex`. Token active until 2026-12-02.

#### Owner Decision 8 (2026-11-26): Cloudflare Pages selected; provider comparison stopped

- **Decision:** the Owner stops evaluating alternative static hosts and selects **Cloudflare Pages with Cloudflare Zero Trust Free** as the intended static hosting for the portfolio. This is an explicit, pragmatic decision based on the verification already performed.
- **Accepted compromises (recorded as deviations, not passes):**
  1. Pages asset retention may keep removed files publicly served from edge caches for up to about seven days.
  2. Immediate removal through a new deployment alone **FAILED** in R3. That result stays **VERIFIED** and is not relabelled as passed.
  3. Ordinary content removal may tolerate delayed cache expiry.
  4. NDA-sensitive or emergency removals need a reliable restriction mechanism. Access path restriction is VERIFIED in general (D), but its effect on the specific stale R3 assets is **unverified**.
  5. Historical deployments containing revoked content must be deleted (as with Owner Decision 6, deletion is a mandatory publishing-workflow step).
  6. The Owner accepts these operational limitations rather than rejecting Cloudflare solely for asset retention.
- **Scope:**
  - Netlify stays rejected in its tested configuration.
  - No further Cloudflare Pages, Netlify or alternative static-host experiments, and no new cache experiment without authorization.
  - Neon remains the intended PostgreSQL candidate; its verification (step 8) is deferred.
  - No Fastify API host is selected.
  - No Neon, Render, Cloud Run or other provisioning, and no architecture or production-code change.
  - No commit yet; Story 2.1 is not `done` until the AC implications are reviewed.
- **Relation to the ticket rules:**
  - The ticket rule says a candidate that "cannot safely … remove sensitive content is rejected, not engineered around" (AD-12, AD-23), and AC 2 records such a candidate as rejected.
  - Decision 8 overrides that outcome for Cloudflare Pages by Owner choice, with restriction through Access plus deployment deletion as the accepted mitigation. No custom infrastructure was built.
  - Because it departs from AD-12 and AD-23, the host decision record (2.11) and, if the Owner agrees, the initiative Notes should carry it as a dated Decision.

#### Owner Decision 9 (2026-11-26): Cloudflare V1 accepted, limitations accepted, cleanup authorized

- **The Owner accepts the final Cloudflare checkpoint** and closes the static-host evaluation. Cloudflare Pages with Zero Trust Free stays selected. No further static-host provider evaluations or Cloudflare experiments.
- **Evidence preserved as observed:**
  - VERIFIED: historical deployment protection and deletion; preview Access, Owner login and production emergency restriction; HTML integrity and hydration; path-specific Access restriction.
  - **FAILED:** R3 immediate removal through deployment alone.
  - **Accepted operational limitation:** Cloudflare edge asset retention, for ordinary content.
  - **NOT VERIFIED:** whether Access is effective against the specific stale R3 assets.
  - **NOT RUN:** every untested requirement stays as such.
  - The original acceptance criteria are unchanged; no failed test is converted into a pass.
- **The Owner explicitly accepts the known limitations** listed under Owner Decision 8 and in "Remaining uncertainty".
- **Unresolved requirement carried into the future publishing workflow (not implemented now):**
  - NDA-sensitive content must not be considered safely removed while it is publicly accessible.
  - The publishing workflow must handle this, for example by Access restriction until edge expiry plus deletion of the deployments that contain it. No workaround is built in V1.
- **Cleanup authorized:**
  - delete the disposable Pages project and its deployments, and the Pages-created Access application;
  - revoke the temporary `v1-spike` token and remove the local credentials;
  - **keep** the Cloudflare account and the Zero Trust Free subscription.

### Cloudflare Workers Static Assets (conditional fallback)

Not triggered. If it is, it inherits no Pages result: every applicable requirement in steps 1–7 is re-verified on Workers before it counts as a passing static host.

### API hosts: Render (stack B) and Cloud Run (stack A)

DOC only in V1 (Q2, Q3). No Render or Cloud Run resource was created.
- **The DOC rows the plan intended (capabilities, limits, runtime, inactivity, cost) were not written.** Phase 4 did not run.
- The Owner's verdict (2026-11-26) defers the API host selection, so these rows are **deferred to V3 (2.9) and the host decision record (2.11)**. That is a recorded gap, not a pass.
- The provider facts noted at planning on 2026-11-24 are in `docs/contribution-log.md` (plan decisions) without source URLs, so they are not evidence rows here.
- **No API-host requirement is VERIFIED in V1.**

### Neon (shared by both stacks, step 8)

| Requirement | Check | Class | Result | Observation |
|---|---|---|---|---|
| Backup or PITR window and retention on the free plan | Write a row, note the time, change it, restore to that point into a branch, time the restore | NOT RUN | — | Neither the restore window nor a daily independent dump is assumed to meet NFR-REL-3 without evidence. No backup system is built in V1. |
| Restore within 24 h, data loss at most 24 h (NFR-REL-3) | As above | NOT RUN | — | Remaining NFR-REL-3 gap: unknown until step 8 runs. |

## CSP comparison (AC 3)

**Inputs.** The fixture is built with Next 16.4.5 (Turbopack) and React 19.3.1 under `output: "export"`. Its HTML carries Next's real inline scripts, the `_R_` Turbopack bootstrap and the `self.__next_f` flight-data pushes, plus the throwaway theme and locale head scripts. Fixture pages have 8–9 inline scripts with inline head scripts, and 6–7 when the head scripts are external. The `apps/site/out` export on disk (built 2026-11-22, not rebuilt for this run) has 3 inline scripts per page.

**LOCAL run, 2026-11-24.** Node 26.13.0, Playwright 1.65.0, Chromium, Firefox and WebKit, against `csp/serve.mjs`. On each option and engine: 8 page loads (5 pages and 3 unknown paths), one client-side navigation and one stored-locale redirect, so 150 tests. All 150 passed, with every result matching its expectation. Raw rows: [`v1-harness/csp/results.json`](v1-harness/csp/results.json). **Re-runs 2026-11-26**, after the spec gained the `reactErrors` capture and again after the review's `serve.mjs` path-check fix: 150/150 passed each time, and only timing values (`themeRanAt`, `fcp`) differed. That run used Node 24.12.0, not the pinned 26.13.0, so the cited `results.json` is the original pinned run. The re-run's per-engine rows stayed in the gitignored `csp/results/`. `results.json` does not carry the `reactErrors` field; its absence on clean options is shown only by the passing soft assertion.

| Option | Delivery | LOCAL Chromium | LOCAL Firefox | LOCAL WebKit | 404 bodies under `script-src` | Host-delivered: Netlify | Host-delivered: Cloudflare Pages |
|---|---|---|---|---|---|---|---|
| none (control) | No CSP | 0 violations; head scripts before paint 8/8; hydrated 8/8; navigation and redirect OK | Same | Same | No | NOT RUN (not deployed) | **VERIFIED** (C12): 0 violations, theme before paint and kept 8/8, hydrated 8/8, 0 React errors, navigation and redirect OK on 3 engines |
| A | Per-page SHA-256 hash CSP in `_headers` (one rule per page path) | 0 violations; 8/8; 8/8; OK | Same | Same | **No**: unknown paths match no page rule, so they get only `frame-ancestors` | **VERIFIED:** page CSP byte-identical, single policy; 0 violations on the site's scripts; navigation and redirect OK on 3 engines; Netlify badge iframe inline blocked (expected). **404 bodies: no `script-src`** (even with a rule at `/en/404.html`). Theme lost after hydration (host comment, see "Host HTML modification") | **Header VERIFIED** (R3-A): page header byte-identical to the documented merge (page policy comma-joined with `/*` `frame-ancestors`). Browser run and 404 coverage NOT RUN |
| B | Early meta CSP with hashes, inserted directly after `<meta charset>` by a post-export rewrite; `frame-ancestors` stays in a `/*` header | 0 violations; 8/8; 8/8; OK; meta before every script on 8/8 | Same | Same | **Yes**: the policy travels inside each HTML file | **VERIFIED:** meta CSP enforced on all 8 responses **including 404 bodies** (badge iframe blocked on each); 0 violations on the site's scripts; navigation and redirect OK on 3 engines. Host comment lands between `<meta charset>` and the meta CSP, still before every script. The meta element is removed from the DOM by the hydration re-render (enforcement continues). Theme lost after hydration | NOT RUN (R3-B generated, not deployed). HTML is served byte-identical on Cloudflare (C12), so the meta position would be preserved: inference, not verified |
| C | Head scripts externalized to `/v1-head/*.js`, plus a per-page hash header for Next's own inline scripts | 0 violations; 8/8; 8/8; OK | Same | Same | **No** (as A) | **VERIFIED:** as A (single policy, byte-identical, 7 hashes; 0 violations; 404 bodies uncovered). Theme lost after hydration | NOT RUN (R3-C generated, not deployed) |
| C0 (control) | Head scripts externalized, `script-src 'self'` only, no hashes | 68 violations (`script-src-elem`, inline); head scripts still before paint 8/8; hydrated **0/8**; client navigation fails (full reload) | Same | Same | Yes, and it blocks Next | NOT RUN (not deployed) | NOT RUN |

**LOCAL findings (not host evidence):**

1. Next's own inline scripts need hashes on every page. Externalizing only our head scripts (C0) leaves hydration and client navigation broken on all three engines. Option C therefore still needs per-page hashes: it removes two hashes per page, not the hash mechanism.
2. A, B and C all ran with zero violations and no `unsafe-inline`. The head scripts ran before `<body>` existed and before first contentful paint, which all three engines reported. Hydration, client-side navigation (RSC `.txt` fetch under `connect-src 'self'`) and the stored-locale redirect all worked.
3. The hashes change on every build, because the flight data embeds the build id and content. A and C regenerate `_headers` per build; B rewrites every HTML file after export. Neither can come from Next itself, since Next cannot hash its own inline scripts at render time.
4. **404 bodies.** Header rules match the request path, not the file served, so with A or C the localized 404 bodies at unknown paths have no `script-src` policy. A wildcard CSP rule cannot fix this, because both hosts apply every matching rule (DOC for Cloudflare), which would put two conflicting policies on every page. Only B covers them, by carrying the policy in the file. A hybrid (A or C for pages, a meta CSP in the 404 files only) was not tested.
5. B relies on browsers accepting a meta CSP that precedes every script. It held on 8/8 pages on all three engines, and React 19 hydration tolerated the extra `<meta>`. Header-only directives (`frame-ancestors`, reporting, `sandbox`) cannot go in a meta CSP and stay in a header.
6. The 404 bodies hydrate at the unknown URL without rewriting it (`/en/x` stays `/en/x`).

**Header sizes against DOC host limits (read 2026-11-24).**

| Option | Fixture `_headers` rules | Longest line (chars) | Per-page policy (chars) | Cloudflare Pages: 100 rules, 2,000 chars per line | Netlify |
|---|---|---|---|---|---|
| A | 10 (7 page paths + 3 site-wide) | 705 | 626–680 | Within limits for the fixture. Scaling limit: one rule per HTML path, so about 97 page paths per deployment alongside these site-wide rules. Each hash adds 54 chars to a base of 219, so about 32 inline scripts per page fit in 2,000 chars | No limit documented; unknown until measured |
| B | 3 | 60 | 602–656 in each HTML file, about 0.6 KB uncompressed per page | Within limits; does not grow with page count | No limit documented |
| C | 10 | 597 | 518–572 | As A: rule count grows with page count | No limit documented |
| C0 | 3 | 219 | 194 | Within limits | No limit documented |

The product's page count is not estimated here. Under A or C on Cloudflare Pages the rule cap applies once the export reaches about 97 HTML paths across both locales.

**Recommendation (proposed, for the Owner):** **option B (early meta CSP)**.
- It is the only option that covers the localized 404 bodies (LOCAL, and host-delivered on Netlify).
- It does not grow `_headers` with the page count (Cloudflare's 100-rule cap would bind A and C at about 97 HTML paths).
- Cloudflare serves HTML byte-identical (C12), so the meta element would stay before every script.
- **Gap:** B has not been host-delivered on Cloudflare. A 3-engine run of an R3-B deployment is the remaining check for AC 3 on the selected host. If it is not run, the recommendation rests on LOCAL and Netlify evidence, an Owner-accepted deviation. No `unsafe-inline` anywhere.

## Operations and cost (AC 4)

| Item | Netlify + Render (B) | Cloudflare + Cloud Run (A) | Neon (both) |
|---|---|---|---|
| Managed backup or PITR window | — | — | NOT RUN (step 8) |
| Inactivity policies (suspension, expiry, deletion) | NOT RUN | NOT RUN | NOT RUN |
| Credential and token expiry | NOT RUN | Pages token was set to expire 2026-12-02 (VERIFIED via `check`), and was revoked at cleanup (401 VERIFIED 22:11:05 UTC). Cloud Run NOT RUN | NOT RUN |
| Runtime gates (Node security-supported LTS ≥ 24, PostgreSQL ≥ 17) | NOT RUN (Render DOC only) | NOT RUN (Cloud Run DOC only) | NOT RUN |
| Provider-terms fit | NOT RUN | NOT RUN | NOT RUN |
| Expected and plausible worst-case monthly cost | NOT RUN | Pages Free and Zero Trust Free: $0/month, up to 50 users; "usage beyond included allowances may be billed monthly" (Owner observation); a payment method is on file. Worst case NOT RUN. Cloud Run NOT RUN | NOT RUN |

## Static-host verdict

**Selected: Cloudflare Pages with Cloudflare Zero Trust Free (Owner Decision 8, 2026-11-26).** The selection rests on the evidence below; it is not a claim that every V1 requirement passed.

| Requirement | Cloudflare Pages result |
|---|---|
| Step 1, historical URLs (C1) | **Pass**, VERIFIED (deletion on two networks; Access protection, Experiments A and B) |
| Step 2, removal (C2) | **FAIL by deployment**, VERIFIED (edge asset retention up to a week; no `pages.dev` purge). Accepted deviation (Decision 8) |
| Step 2, manual takedown (C3) | **Pass**, VERIFIED (whole site and single path through Access); not verified against stale assets |
| Step 3, atomic deploy (C4) | **Pass for paths in both releases**; stale mix on removed paths (same root cause as C2) |
| Step 4, API identity (C5) | **Partial**: VERIFIED after promotion; after rollback NOT RUN |
| Step 5, rollback (C6) | **NOT RUN** |
| Step 6, staging auth (C7) | **Pass for the tested mechanisms**, VERIFIED (non-member rejection not tested) |
| Step 6, headers (C8) | **Pass**, VERIFIED (stale cached responses lack them) |
| Step 6, CSP (C9) | **Partial**: option A header byte-identical; browser runs and options B and C NOT RUN |
| Step 7, per-locale 404 (C10) | **Pass**, VERIFIED |
| Host HTML integrity (C12) | **Pass**, VERIFIED |
| Step 9, operations and cost (C11) | **NOT RUN** (partial facts only) |

- **Netlify Free** (default `*.netlify.app` hostname): **rejected** (Owner Decision 4, 2026-11-25). Steps 1–7 were observed:
  - N1–N2, N4–N8 and N10 passed with recorded caveats;
  - N3 passed only for the whole site (single path accepted as a limitation);
  - N9 passed for pages only (A and C leave 404 bodies without `script-src`).
  - The rejection is for host HTML modification breaking hydration.

## Host-stack verdict

Not reached. Only the static host is selected. Neon verification (step 8) is deferred by the Owner. No API host (Render, Cloud Run) is selected, verified or provisioned; their rows stay DOC-only or NOT RUN. V1 claims no end-to-end stack verification.

## What V3 (2.9) must verify before final host selection

List from the plan's Q2 and Q3 and the V3 gate. The step 9 DOC findings for the API hosts were not written in V1; they are deferred to 2.9 and 2.11 (Owner verdict 2026-11-26):

- SP-A1: CMS-origin forwarding keeps `Cookie`, `Origin` and `Sec-Fetch-*`, sets no cache, and the client IP cannot be spoofed, on the real API host.
- SP-A2: Argon2id memory and latency on the candidate API host.
- The API host's runtime gate (Node security-supported LTS ≥ 24) and inactivity behaviour, observed on the provider rather than read from documentation.
- The API host's real cost and limits under the P0 rule (no payment method in V1).

## Proposed AD confirmations or reopenings

For the Owner (or Sofia) to record; not applied here:
- **AD-12 and AD-23 (host requirements; "rejected, not engineered around"):** Cloudflare Pages fails immediate removal by deployment because of documented asset retention, and is selected anyway (Owner Decision 8). Propose a dated Decision recording the accepted deviation and its operating rules:
  - deletion of revoked deployments;
  - Access path restriction for sensitive removals until the cache expires (up to a week);
  - "Restrict previews" kept on.
- **AD-17 (CSP):** propose option B (early meta CSP), pending its Cloudflare host-delivered run or an Owner-accepted deviation. LOCAL finding 1 stands: Next's inline scripts need per-page hashes.
- **AD-21 (managed backups):** unchanged. Neon step 8 is deferred, so NFR-REL-3 stays unverified.

## Remaining uncertainty

**Cloudflare (selected):**
- Whether an Access path restriction blocks the **stale edge-cached** copies of removed files (inference from D, not verified).
- How long stale copies actually persist (DOC: up to a week, "can also disappear at any time"); per data center, so other networks may differ. Not measured.
- Rollback (C6) and identity after rollback: NOT RUN. Rolling back re-publishing removed content is likely (DOC rollback semantics; VERIFIED on Netlify) but not observed on Cloudflare.
- Option B and C CSP delivery and the 3-engine browser runs on Cloudflare: NOT RUN. Option A browser run: NOT RUN.
- Access: non-member rejection not tested. Whether Pages rewrites its managed application (for example when "Restrict previews" is toggled) and drops added destinations: not tested.
- Save-to-effect latencies for Access changes are approximate (C restore and D not measurable from the Owner's timestamps).
- Wrangler now delegates `pages project create` to Workers. Classic Pages is reachable only through the dashboard, and Cloudflare directs new investment to Workers. This is a longevity and maintainability risk for the selected product (DOC).
- Step 9: inactivity policies, terms fit and worst-case cost NOT RUN. Zero Trust Free has a payment method on file, and "usage beyond included allowances may be billed monthly".
- Single-network observations for C, D and R3. The R3 build with external head scripts used Node 24.12.0, not the pinned 26.13.0 (option C not deployed).

**Not selected or deferred:**
- Neon step 8 (NFR-REL-3) deferred by the Owner.
- Render and Cloud Run step 9 DOC rows NOT RUN.
- V3 items as listed above.

**Netlify (rejected; kept for the record):**
- N11 not run (moot).
- `_headers` precedence undetermined.
- Manual dashboard deploy not run.
- Traffic Rules path matching not observed.
- Restore latency after Enable project not measured.
- Free private projects are Owner-only (DOC).
- Custom-domain behaviour of the injected comment untested.

## Epic Notes line

Recorded on 2026-11-26 as a dated Decision line in the epic's Notes (`../epic-publishing-hosting-validation.md`) and, in its own wording, in the initiative Notes (`../../../initiative-portfolio-cms.md`). The recorded text in those files is authoritative.
- In the epic's Gates line, V1 is marked as run with the Owner verdict dated. The ticket's `gate_status` stays `pending` (the Owner or Sofia sets it).

## Data handling

Tokens are created by the Owner with least scope and kept only in the harness's gitignored `.env.local`. Both spike tokens (Netlify, Cloudflare) are revoked, with the rejection VERIFIED, and `.env.local` is empty. The probe sends no credentials or cookies, follows no redirects, and writes only placeholders for hostnames. It refuses to write if a real hostname, site name or deployment ID survives. Account, team, project, site and deployment IDs, deployment hashes and hostnames never appear in this record.

**Final Netlify resource state (2026-11-25):**
- **Deploys:**
  - The four obsolete deploys `<deploy-R3>`, `<deploy-R2-A>`, `<deploy-R2-B>` and `<deploy-R2-C>` were deleted on 2026-11-24 at 23:11 UTC through `DELETE /api/v1/deploys/{id}`, each returning 204. Their URLs return 404 (VERIFIED, `hosts/results/netlify-final-state.json`).
  - R1 and R2 were deleted in Phase 1.
- **Kept:**
  - The disposable project with its only deploy, the published `<deploy-R3-B>`.
  - Visibility Private for "Production and previews": `<site>` and `<deploy-R3-B>` return 401 (VERIFIED).
  - Badge off. Not deleted and not public, per the Owner.
- **Token:** `v1-spike` revoked and removed (below).
- **Identifiers:** real ones exist only in the gitignored `hosts/.state/`, `hosts/probe-targets.json` and `hosts/netlify/.netlify/`. They stay local and are deleted with the harness.

**Token revocation (2026-11-25):**
- The Owner deleted the `v1-spike` personal access token in User settings → Applications → Personal access tokens. The API documents no self-revocation.
- Verified at 2026-11-24 23:13 UTC: one `GET /api/v1/accounts` with the old token returned **401**.
- The token line was then removed from the harness's `.env.local`, now empty with mode 600, without being displayed.
- The Netlify CLI's global config never held a token.
- No Netlify credential remains on this machine.

**Cloudflare cleanup (Owner Decision 9; 2026-11-25 22:06–22:11 UTC):**

| Time (UTC) | Action | Result | Class |
|---|---|---|---|
| 22:06:18 | Pre-cleanup state (API) | 1 Pages project. 4 deployments: `<deploy-R3-A>` (production, canonical), `<deploy-R2-REDEPLOY>` and `<deploy-R2>` (historical production), `<deploy-R2-preview>` (alias `<alias-preview-r2>`) | VERIFIED |
| 22:06:29 | Probe before deletion (`cloudflare-final-01-before-delete`) | `<site>`: R3 on `/en/` and `/version.json`; **removed `/en/work/b/` still R2 (`HIT`) and media still 200 (`HIT`)** about 13.5 min after R3 went live; per-deployment URLs 302 Access | VERIFIED |
| 22:06:33 | `DELETE /accounts/{a}/pages/projects/{p}` (token, Owner-authorized) | **HTTP 200** | VERIFIED |
| 22:06:3x | API after deletion | 0 Pages projects; `GET` project → 404 "Project not found"; `GET` deployments → 404 | VERIFIED |
| 22:06:54 | Unauthenticated requests, 4 paths per URL (`cloudflare-final-02-after-project-delete`, written by an inline error-tolerant variant of the probe, because `probe.mjs` aborts on TLS failures; same redaction guard) | Snapshot: all six per-deployment, preview and alias hostnames **TLS handshake failure**; `<site>` **522 / 530**, no fixture content | VERIFIED (primary network) |
| 22:06:35 – 22:24:04 | 1 s watchers from Experiment D (local logs) | `<site>/en/work/b/` had served the **stale R2 page continuously from 21:50:01 until 22:06:35**, 2 s after the project DELETE: no transition at the R3 switch, so the removed page was public for about 13.7 min after R3. Then 522, then 530 from 22:08:36. `<site>/en/work/a/`: 522 from 22:06:34.8, 530 from 22:08:35. `<deploy-R2-REDEPLOY>/en/`: **alternating 530 and 302 (Access) until 22:07:31, 530 until 22:18:36, then TLS failure**, so the TLS snapshot above was not yet stable everywhere. No response after the deletion carried fixture content | VERIFIED (primary network) |
| after 22:06 | Owner: Zero Trust → Access → Applications; delete the Pages-created application if present | **No test Access application remains** (Owner dashboard observation, final check, 2026-11-26). How the Pages-created application went (automatically with the project deletion, or deleted by the Owner) was **not reported**: both reports carried the template placeholder. So whether Pages project deletion removes its Access application is not established | VERIFIED (Owner dashboard observation) |
| before 22:11 | Owner: My Profile → API Tokens → delete `v1-spike` | Owner reports deleted. **No test API token remains** (Owner final check) | VERIFIED (Owner dashboard observation) |
| 22:11:05 | Old token: `GET /user/tokens/verify`; `GET …/pages/projects` | **401** "Invalid API Token"; **401** "Authentication error" | VERIFIED |
| 22:11 | Local `.env.local` | Both Cloudflare lines removed without display; file empty (0 bytes, mode 600). No wrangler global config exists (`~/.wrangler`, `~/.config/.wrangler` absent) | LOCAL |

- **Cleanup complete (Owner, 2026-11-26):** no test project, deployment, Access application or API token remains.
- **Kept (Owner):** the Cloudflare account and the Zero Trust Free subscription (active, unchanged), with the Owner-entered payment method.
- No further Cloudflare experiments are authorized.
- **Local identifiers:** only in gitignored files: `hosts/.state/` (state, watcher and wrangler logs, D and atomic targets) and `hosts/probe-targets-cloudflare.json`. They reference only deleted resources and are deleted with the harness archive.
- **Netlify:** unchanged since 2026-11-25 (disposable project private, token revoked). Optional deletion left to the Owner.

## Reproduce (Phase 0)

From the harness folder, with Node 26.13.0:

```sh
pnpm install --ignore-workspace
RELEASE=R1 pnpm build && RELEASE=R2 pnpm build && RELEASE=R3 pnpm build
RELEASE=R1 HEAD_SCRIPTS=external pnpm build
```

From the repository root:

```sh
pnpm exec playwright test -c _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-harness/csp/playwright.config.ts
```

## Acceptance criteria reconciliation (2026-11-26, for the Owner's review)

**Satisfied by VERIFIED evidence and the Owner's dated verdict:**
- **ACs 5–6:** the Owner's dated verdict (2026-11-26) names the continuing candidate (Cloudflare Pages) and states pass/fail against the criteria, keeping FAILED and NOT RUN results as such.
- **Netlify** (rejected candidate): N1–N10 with caveats; the rejection is recorded with its failing request and no workaround (**AC 2 for Netlify**).
- **Cloudflare Pages** (selected):
  - historical URLs deletable (C1, two networks) and Access-protected, including historical production (Experiments A and B);
  - whole-site and single-path takedown through Access, with Owner One-time PIN login (C3);
  - private access to every per-deployment, preview and alias URL (C7);
  - security headers (C8);
  - per-locale 404 with real statuses (C10);
  - unmodified HTML with clean hydration on 3 engines (C12);
  - atomic switch for paths present in both releases (C4);
  - API identity after promotion (C5);
  - option A CSP header byte-identical (C9).
- **CSP comparison against real Next.js inline scripts and head scripts:** LOCAL on 3 engines, and host-delivered on Netlify (**AC 3 comparison part**).

**Explicitly accepted deviations (Owner Decisions 6, 8 and 9):**
- **AC 2 and AD-12/AD-23 for Cloudflare:** removal by deployment **FAILED** (edge asset retention, up to about 7 days, no `pages.dev` purge), and the candidate is selected anyway. Edge retention is accepted for ordinary content. Deployments with revoked content must be deleted. Access restriction is the emergency mechanism.
- **C4:** a stale mix on removed paths, from the same root cause.
- **Historical-URL deletion as an alternative to permanent protection** (Decision 6), with the recorded exposure window. It is narrowed by Access, as observed in Experiment B.

**Cannot honestly be marked passed:**
- **NDA-safe removal:** not achieved by deployment, and Access against the stale R3 assets is NOT VERIFIED. Carried into the publishing workflow as an unresolved requirement (Decision 9).
- **Rollback (C6) and identity after rollback (C5):** NOT RUN.
- **CSP on the selected host (AC 3 recommendation):** option B proposed but not host-delivered on Cloudflare; no browser run under A, B or C on Cloudflare.
- **AC 4:** Cloudflare step 9 (inactivity, terms, worst-case cost) NOT RUN; Neon step 8 and NFR-REL-3 NOT RUN (deferred); no API host selected or verified.
- **Access non-member rejection:** not tested.
- **AC 1 in the ticket's strict sense** (pass/fail for every requirement): not met because of the items above. The plan's weaker form (VERIFIED or explicit NOT RUN or DOC rows) is met.
- *(ACs 5–6 are satisfied: see below.)*

**Final disposition (Owner verdict 2026-11-26):**

| AC | Disposition |
|---|---|
| 1 | **Not met in the strict sense.** It is met in the plan's form: every requirement has a VERIFIED, DOC or NOT RUN row. The NOT RUN items are deferred to existing tickets (see "Follow-up mapping") |
| 2 | **Netlify: satisfied. Cloudflare: accepted deviation** (removal by deploy FAILED; selected with recorded safeguards; AD-12/AD-23 deviation recorded) |
| 3 | **Partly met:** the comparison is done and option B is proposed. Host-delivered verification is deferred to 4.4 and 6.3 |
| 4 | **Not met, deferred:** Cloudflare step 9 to 2.11, Neon to 11.7 and 2.11, API host to 2.9 and 2.11 |
| 5 | **Satisfied** (Owner verdict, dated) |
| 6 | **Satisfied** (Owner verdict, dated; no failed or untested result reported as passed) |

**Minimum work remaining before `done`:** review of this story (bmad-build Review), the Owner's authorization of completion under definition-of-done item 9 with these dispositions, and the commits on request (the reserved Story 5.9 closure first). No further provider work.

## Follow-up mapping (existing tickets only; no new stories)

| Unmet or deferred item | Owner disposition (verdict 2026-11-26) | Existing ticket(s) |
|---|---|---|
| Cloudflare rollback (C6) and active identity after rollback (C5) | Deferred, NOT RUN | **9.19** failed-release and conventional rollback runbooks with guard tests; **2.2** (V2) reads the active version from host metadata on the selected host |
| CSP on the selected host: option B (proposed) host-delivered, 3-engine browser runs | Deferred, NOT RUN | **4.4** HTTPS, HSTS, security headers and per-locale 404 routing (CSP option on staging); **6.3** SP-F3 head scripts before paint under the chosen CSP (waits on 2.1) |
| Removal on Cloudflare: edge asset retention, no `pages.dev` purge; Access against stale assets NOT VERIFIED | FAILED (removal by deploy), accepted for ordinary content | **2.2** step 8 (Unpublish purge → 404 on public and historical URLs; must expect the retention window); **9.11** cache policy, purge, superseded-deployment clean-up; **12.7** removal verification and removal states |
| NDA-safe removal (mandatory before the publishing workflow is production-ready) | Mandatory follow-up | **9.20** emergency takedown runbook and staging drill (Access path or whole-site restriction); **9.11** deletion of deployments containing revoked content; **epic 16** (NDA publishing) |
| Staging protection in the product setup: Access on every origin, "Restrict previews" kept on, non-member rejection | Safeguard required, partly VERIFIED | **4.3** staging access protection on every origin; **9.17** preflight proves staging protection, historical-URL protection and headers |
| Step 9 for Cloudflare: inactivity, terms, expected and worst-case cost | NOT RUN | **2.11** host decision record (costs, version gates, fallbacks) |
| Neon backup and restore window (NFR-REL-3) | Deferred, not passed | **11.7** managed PostgreSQL backups configured and recovery window verified; recorded in **2.11** |
| API host selection and V3 checks | Deferred, not selected | **2.9** V3 (SP-A1 + SP-A2); **2.11** |

## Required publishing safeguards (Owner verdict 2026-11-26)

These are conditions on the future publishing workflow, not implemented in V1:
1. **Delete every obsolete deployment** that contains revoked or removed content (Cloudflare API; the canonical deployment can only be replaced, then deleted).
2. **Keep Access protection** on every per-deployment, preview and alias URL ("Restrict previews") at all times.
3. **NDA-sensitive content is never considered removed while it is publicly reachable.** Until edge expiry (up to about 7 days), it needs a provider-native restriction. Access on the path and on its media path is the candidate; its effect on stale cached assets is NOT VERIFIED and must be verified (9.20, 2.2) before the workflow counts as production-ready.
4. Ordinary content may expire from edge caches on Cloudflare's schedule (accepted limitation).

## Owner verdict

- **Date:** 2026-11-26.
- **Verdict:** the Owner confirms **Cloudflare Pages with Cloudflare Zero Trust Free** as the selected static hosting for the portfolio. No further static-host comparisons or experiments.
  - **Accepted decisions:**
    1. Asset retention is accepted as an operational limitation for ordinary public content.
    2. The R3 immediate-removal failure stays **FAILED**.
    3. The deviation from AD-12/AD-23 is recorded explicitly, without rewriting the original requirements.
    4. Safe NDA-sensitive removal is a **mandatory follow-up** before the publishing workflow can be considered production-ready.
    5. Deletion of obsolete deployments and Access protection are required publishing safeguards.
    6. Rollback and CSP verification are deferred to existing tickets (see "Follow-up mapping").
    7. Neon backup and restore verification and the API host selection are deferred; neither is passed or selected.
    8. Further static-host comparisons are cancelled.
    9. Every unverified result stays NOT RUN.
  - **Continues to V2 (2.2) and the host decision record (2.11):** Cloudflare Pages (Zero Trust Free). Netlify does not continue (rejected, Decision 4).
  - The complete hosting stack is **not** validated, and not every original acceptance criterion passed (see "Acceptance criteria reconciliation").
- **Teach-back:** met by the Owner Learning Summary in the plan (definition-of-done.md); never blocks `done`.
