---
title: 'SP-F3: do theme and locale head scripts run before paint under the chosen CSP?'
type: 'chore'
ticket: '3'
created: '2026-11-27'
status: 'done'
baseline_revision: 'b596dc877095b83401cd4c4b08cdd667337cdb1a'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-host-capabilities.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** AD-17 and AD-19 are Approved-conditional on SP-F3. V1 (2.1) proved throwaway head scripts pre-paint under options A, B and C on a standalone fixture (LOCAL, 3 engines). Three things are still unproven: the scripts in the real `apps/site` export (6.1 page and 6.4/6.5 shell, real fonts and tokens), a stored preference that survives a reload, and no paint of `/` before a stored-locale redirect. Stories 6.6 and 6.7 and epic 17 also need a storage decision.

**Approach:** Build the real export once with a disposable head-script patch, then run it under option B (early meta CSP), the CSP candidate V1 recommended, and a no-CSP control. Use V1's policy builder and local server. Run Playwright on Chromium, Firefox and WebKit, record the rows, and write `evidence/sp-f3-head-scripts.md` with the storage decision for the Owner's verdict.

## Owner Decisions (2026-11-27)

1. **CSP under test:**
   - Option B plus a no-CSP control. A and C are not re-run.
   - B stays a candidate. It is not an approved production CSP: approval belongs to 2.11.
   - Real-host verification of B (4.4, 9.17, 9.13) and the full V1 gate stay pending.
2. **Preference storage:**
   - `localStorage`, with one theme key and one locale key, and allowlisted values only.
   - No cookie. Revisit only if L2 (the host cookie redirect) is triggered.
3. **Target:** the real `apps/site` export, through a disposable patch kept in the evidence harness. Product code is unchanged.
4. **AC 1 measurement:**
   - Paint Timing (FCP) and script timestamps, recorded by Playwright, plus the `/` document's paint entries captured at `pagehide`.
   - "Hard reload" means a load in a fresh context with a stored `storageState`, then `page.reload()`.
   - No trace archives or video.
5. **Plan length:** kept as a single plan. The length guideline is no reason to split a cohesive spike.

## Boundaries & Constraints

**Always:**
- Evidence class LOCAL only, labelled as such. Host-delivered option B stays NOT RUN and is mapped to 4.4, 9.17 and 9.13.
- Every file under `apps/` and `packages/` is unchanged at the end (`git status` clean there). The patch lives only in the harness.
- Fail gracefully on preference errors:
  - Both scripts wrap every storage access in try/catch and accept allowlisted values only.
  - When storage is unavailable or holds an invalid value, the theme falls back to the system theme and there is no redirect.
  - No uncaught error.
- A missing, unsupported or zero FCP entry is never a pass. That row is recorded as inconclusive for that engine.
- No `unsafe-inline`. Violations and errors are recorded, never hidden.
- Timebox: 4 h of Owner effort, as a cap. An inconclusive result is recorded as inconclusive with options, never as passed. Only hours the Owner reports are recorded.

**Never:**
- A Cloudflare or other host experiment, or reopening the host selection. V1 `gate_status` stays `pending`.
- Production locale routing, `/uk/` pages, the Language Switch (6.6, 6.7), a theme toggle or Light tokens (epic 17), SP-7 cases (Back/Forward, no-JS).
- Re-running options A or C. Adding a dependency or infrastructure. Committing traces, videos, screenshots or per-run logs.
- Editing AD-17, AD-19 or `gate_status`. The evidence only proposes changes. The epic Notes line is recorded only after the Owner accepts the verdict.

## I/O & Edge-Case Matrix

Each row runs on Chromium, Firefox and WebKit, under option B and the control. Every page also asserts:
- 0 CSP violations, and under B, a meta CSP before every script;
- the page hydrated;
- 0 console errors and 0 page errors, of any kind;
- `data-theme` and `lang` unchanged after hydration.

| Scenario | Input / State | Expected |
|---|---|---|
| Stored theme | `theme=light` in `storageState`; first load, then `page.reload()`; `/` and one `/en/work/<slug>/` | `data-theme=light` is set while `<body>` is null and before a reported FCP, and is still set after hydration |
| System theme | No stored value; `colorScheme` light, then dark | `data-theme` follows the system |
| Invalid storage | `theme=blue`, `locale=fr` | Theme falls back to the system theme; no redirect; no errors |
| Unavailable storage | The `localStorage` getter throws | Same as the invalid-storage row |
| Stored `uk`, locale-less | `locale=uk`; `/?q=1#f` | `location.replace` to `/uk/?q=1#f`. The `/` document recorded no paint before `pagehide`. The destination's content belongs to 6.6 |
| Paint-probe control | No stored locale; open `/`, then navigate away | The `/` document's `pagehide` record contains FCP. This proves the probe detects a paint |
| Stored `uk`, explicit URL | `locale=uk`; `/en/work/<slug>/` | No redirect; the locale decision is recorded before FCP |
| 404 body | `/x` | Under B, the meta policy is present in the 404 body |

</frozen-after-approval>

## Code Map

- `apps/site/app/layout.tsx` -- root `<html lang="en">` with font classes. It has no `<head>`, no `data-theme` and no client island. The patch adds the `<head>` scripts, `suppressHydrationWarning` on `<html>` and a hydration-marker client component.
- `apps/site/out/` -- built by `pnpm --filter @portfolio/site build`. `<meta charSet="utf-8"/>` comes first in `<head>`. There are no inline styles.
- `packages/public-ui` `tokens.css:167` -- `:root, [data-theme="dark"]` (Dark only). Light has no visual effect, so the spike measures order, not colour.
- V1 harness `…/epic-publishing-hosting-validation/evidence/v1-harness/`:
  - Reuse `csp/generate.mjs` exports `policy`, `inlineScripts` and `sha256`. Its CLI is guarded, so importing them is safe.
  - Reuse `csp/serve.mjs --dir <dir> --port <n>` (Node built-ins only).
  - Patterns: `csp/csp.spec.ts` (instrumentation, `securitypolicyviolation`, rows) and `lib/head-scripts.mjs` (markers). Do **not** copy its `fcp === null ||` pass shortcut.
  - Do not modify any of these files.
- `playwright.config.ts` (root) -- product e2e on port 3100. Untouched. The spike uses its own config on ports 3301 and 3302.

## Tasks & Acceptance

**Execution:**
- [x] `apps/site/app/layout.tsx`, `apps/site/app/spike-head.tsx` (temporary) -- add the theme and locale scripts and a `data-hydrated` marker. Build. Save `git diff` as `…/epic-public-project-page/evidence/sp-f3-harness/head-scripts.patch`, then restore `apps/site` -- the product stays untouched and the run stays reproducible
- [x] `…/evidence/sp-f3-harness/prepare.mjs` -- copy the export into gitignored `variants/none` and `variants/B`. For B, insert the meta CSP after the charset meta with V1's `policy` and `sha256`, and add a `/*` `frame-ancestors` `_headers` -- reuses V1
- [x] `…/sp-f3-harness/playwright.config.ts`, `head-scripts.spec.ts`, `.gitignore` -- the matrix on 3 engines. Rows go to one committed `results.json`; everything else is gitignored -- LOCAL evidence
- [x] `…/evidence/sp-f3-head-scripts.md` -- the evidence record (AC 1–3):
  - per-engine results, with FCP support and the inconclusive rows;
  - the storage decision with its reasons;
  - B as a candidate, with a NOT RUN host column;
  - remaining uncertainty;
  - the proposed AD-17 and AD-19 notes and the epic Notes line;
  - reproduce steps and an Owner verdict placeholder

**Acceptance Criteria:**
- Given the patched export, when every matrix row runs on 3 engines under B and the control, then `results.json` holds the expected outcome for each row. Otherwise the evidence names each deviation as failed or inconclusive.
- Given the run is complete, when `git status --short apps packages` runs, then it prints nothing.
- Given the evidence file, when the Owner reads it, then the storage decision, LOCAL vs host-delivered, B's candidate status and the follow-up tickets are explicit.

## Design Notes

- Use the inline `<script>` form that 6.6 and epic 17 would use. `next/script` `beforeInteractive` does not guarantee pre-paint execution in the App Router.
- FCP comes from `performance.getEntriesByType("paint")`. "Ran while `<body>` was null" is recorded as support, never as a replacement for a missing FCP.
- Production React does not report attribute-only hydration mismatches. The attribute-survival check and the zero-error capture together cover that gap.
- `pagehide` probe: the control row proves it detects a paint on each engine. Without a positive control, that engine's redirect row is inconclusive. A paint queued but not yet dispatched at unload remains a named residual uncertainty.

## Verification

**Commands:**
- With the patch applied, `pnpm --filter @portfolio/site build`, then `node <harness>/prepare.mjs` -- expected: both variants written; under B, the meta CSP immediately follows the charset meta in every HTML file
- `pnpm exec playwright test -c <harness>/playwright.config.ts` -- expected: rows for 3 engines × 2 variants; failures recorded, not suppressed
- `git apply -R` the patch, then `git status --short apps packages` -- expected: empty
- `pnpm format:check && pnpm lint` -- expected: pass

## Implementation Notes

2026-11-27, implementation (LOCAL run). Evidence: `../evidence/sp-f3-head-scripts.md`; harness: `../evidence/sp-f3-harness/`.

- **Patch:** `head-scripts.patch` adds the two inline head scripts to `layout.tsx`, plus `suppressHydrationWarning` on `<html>`. It also adds `spike-head.tsx`, a client `SpikeHydrationMarker`. The script strings stay in `layout.tsx` because a `"use client"` module cannot export plain strings to a Server Component. The export was built with Node 26.13.0, then the patch was reverted: `git status --short apps packages` is empty. `prepare.mjs` refuses an export without the SP-F3 scripts.
- **Keys tested:** `theme` (`light`/`dark`) and `locale` (`en`/`uk`), as the matrix names them.
- **Harness adaptations:**
  - `prepare.mjs` copies the root `404.html` to `en/` and `uk/404.html`, because V1's `serve.mjs` crashes on a missing `<locale>/404.html` (the export has none until 6.6).
  - The `pagehide` record goes to `sessionStorage`, so the next same-origin document can read it.
  - `report.mjs` is the Playwright `globalSetup`, and its returned teardown merges the rows into `results.json`. It applies the control rule: the redirect's no-paint check becomes inconclusive without a positive control.
- **Fallback rows:** the unavailable-storage row stores valid `light`/`uk` values behind the throwing getter, so a broken guard would show.
- **Result:** 55 pass, 5 fail, 0 inconclusive. All 5 failures are the `/x` 404 body:
  - **D1:** under B, Next's default not-found body has inline styles, so 5 `style-src` violations on 3 engines;
  - **D2:** Chromium and WebKit log the document's own 404 status as a console error, under both variants.
  - Every other row passed on 3 engines × 2 variants, with FCP reported on 66/66 loads.
- **Harness defect fixed:** the first run identified the 404 body by `document.title`, which Next replaces after hydration. The check now reads `.next-error-h1`.
- **Not done here:** the Owner verdict, the AD-17/AD-19 notes and the epic Notes line are only proposed in the evidence. The contribution log was not updated (the plan has no task for it).
- **Owner verdict (2026-11-27):**
  - Accepted, with the documented evidence limitations. Execution before FCP is shown on 3 engines; execution before FP and the absence of a visual flash are not established.
  - D1, D2 and `localStorage` storage approved. The evidence and the epic Notes record them.
  - AD-17 and AD-19 stay unchanged for now. B stays a candidate, and the V1 gate stays pending.
  - The 6.3 contribution-log entry is deferred to the formal `done` closure, with merge and CI evidence. Status stays `built`.

**Completion (2026-11-27):**
- **PR #35** (`story/6-3-sp-f3-theme-locale-head-scripts`; commits `c0d2435` (Story 6.5 closure), `428740c`): PR run `46071579898` on head `428740cc09331b2e70458e1aa941ddf8bcc7b598` passed all seven jobs.
- **Review:** the bmad-build review (quick lens; 5 findings: 3 patched, 2 rejected; no loopback) is in the Review Triage Log. The Owner accepted the verdict and approved the merge. GitHub holds no review objects for PR #35, so this plan is the record.
- **Merge:**
  - The Owner approved it. Before merging, the head, all seven PR checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed, and the merge was pinned to that head.
  - It merged on 2026-11-27 at 21:44:48 UTC as merge commit `4897da1e729d7550d127de0a766f47f722c23804` (parents `b596dc877095b83401cd4c4b08cdd667337cdb1a`, `428740cc09331b2e70458e1aa941ddf8bcc7b598`; `docs(bmad): merge spike 6.3 sp-f3 head scripts verdict and evidence (#35)`).
  - The merge tree equals the head tree (`5673838`).
- **`main`:** the `push` run `46072271505` on `4897da1` passed all seven jobs. Local `main` equals `origin/main`.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Spike status:** `done` here means the spike's work and the Owner's dated verdict are complete. Preserved as recorded:
  - the accepted verdict and every evidence limitation: LOCAL only; execution before FCP shown on 3 engines; execution before FP and the absence of a visual flash not established;
  - D1 and D2;
  - the `localStorage` preference-storage decision;
  - option B as a candidate only: host delivery NOT RUN (4.4, 9.17, 9.13), approval in 2.11;
  - the **V1 `gate_status` stays `pending`**;
  - AD-17 and AD-19 are unchanged.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-27** with `gh pr view 35`, `gh run view 46071579898`, `gh run view 46072271505` and `git log -1 --format=%P 4897da1`.
- **Owner:** authorized marking Spike 6.3 `done` on this evidence (2026-11-27). The closure is reserved for the first separate `docs(bmad)` commit of the next authorized story PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (definition-of-done.md). It is not Owner-authored and does not block `done`.*

1. **What was implemented.** No product code. A disposable harness in `evidence/sp-f3-harness/`:
   - **`head-scripts.patch`:** adds two inline scripts in `<head>` (theme, locale), `suppressHydrationWarning` on `<html>`, and a client marker that proves hydration.
   - **`prepare.mjs`:** builds a no-CSP variant and an option-B variant of the real export, reusing V1's policy builder.
   - **A 3-engine Playwright matrix:** its rows are merged into the committed `results.json`.
   - **Records:** the evidence record and the epic Notes carry the Owner's decisions.
2. **How it works.** A classic inline `<script>` in `<head>` blocks the HTML parser. The browser cannot build `<body>`, so it cannot paint content, until the script finishes.
   - **Theme script:** reads `localStorage.theme` in `try/catch`, accepts only `light`/`dark`, otherwise falls back to `prefers-color-scheme`, then sets `data-theme` on `<html>`.
   - **Locale script:** on the locale-less `/` only, and only with `locale=uk` stored, it calls `location.replace('/uk/' + search + hash)`. `replace` leaves no history entry for `/`.
   - **Option B:** an early `<meta http-equiv="Content-Security-Policy">` placed directly after the charset meta. It lists a SHA-256 hash for each inline script, so the policy is active before any script is parsed.
   - **Measurement:** Paint Timing gives `first-contentful-paint`. A `pagehide` listener saves the paint entries a document had when it unloaded, which shows the redirected `/` never painted. A positive control proves that probe sees a paint.
3. **Why this approach.**
   - **Inline `<script>`, not `next/script` `beforeInteractive`:** the App Router does not guarantee that `beforeInteractive` runs before paint.
   - **`localStorage`, not a cookie:** it is readable synchronously before paint. On a static host no server reads a cookie (L1), and it never leaves the browser (AD-17, NFR-PRIV).
   - **Meta CSP with hashes, not `unsafe-inline`:** the policy stays strict without host support. Host delivery is still to be proven (4.4, 9.17, 9.13).
   - **Real export, not a fixture:** this caught what V1's fixture could not, namely Next's default 404 page and its inline styles (D1).
4. **Important details for downstream work.**
   - **FCP is not FP.** The scripts ran before FCP on every load, but FP is not exposed on Firefox and WebKit, and Chromium FP times exist for 2 loads only. A background-only flash before the scripts is unlikely, since `<body>` does not exist yet, but it is not excluded. **Epic 17** must prove "no flash" visually once Light tokens exist.
   - **Hydration blind spot.** Production React stays silent about attribute-only mismatches on `<html>`. Keep `suppressHydrationWarning` there, and in **6.6's** permanent tests assert that `data-theme` and `lang` are written exactly once by the head script and never by React.
   - **CSP hashes change whenever an inline script changes**, including Next's own bootstrap scripts. The policy must be generated at build time per HTML file, never hand-maintained.
   - **D1:** any inline `<style>` or `style` attribute is blocked under `style-src 'self'`. **6.6's** localized not-found pages, and every future public page, use CSS Modules only. The CSP is not weakened.
   - **D2:** Chromium and WebKit log a console error for a document's own intended 404 status. **6.6's** tests may exclude exactly that message in the 404 scenario, and nothing else.
   - **Storage contract:**
     - keys `theme` (`light`/`dark`) and `locale` (`en`/`uk`);
     - every access in `try/catch`;
     - an invalid or unavailable value means the system theme and no redirect.
     - **6.7** writes `locale` only on an explicit choice, and **epic 17** writes `theme`.
   - **Redirect scope:** only the locale-less `/`; an explicit `/en/…` URL never redirects. **SP-7** still owns Back/Forward, no-JS and the crawler view.
5. **Verification.**
   - 60 rows on 3 engines × 2 variants: 55 pass, 5 fail, 0 inconclusive. All failures are the 404 body (D1, D2) and are recorded as FAILED, not hidden.
   - FCP was reported on 66 of 66 loads.
   - The product tree was unchanged throughout. PR CI and post-merge CI passed.
   - **Unverified:** option B delivered by a real host; FP on Firefox and WebKit; slow networks; mobile and branded browsers.

## Plan Change Log

## Review Triage Log

| # | Lens | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | quick | `stored-uk-locale-less` applies no console-error or meta-CSP-order check to the `/` document, yet the evidence reports it as Pass under the every-page invariants | medium | Checks are only `noPageErrors` and pagehide violations; `bodyInfo`/`cspDelivery` never run on `/?q=1#f`, and console errors (all from `/uk/` today, 0 from `/` in `results.json`) are not judged. Hydration and `data-theme`-after-hydration cannot apply: `/` never gets a `<body>` | patch |
| 2 | quick | Evidence "Head scripts ran at" Chromium cell covers the theme script only | low | `results.json`: Chromium theme 5.4–13.9 ms, locale 5.5–14.1 ms; Firefox and WebKit cells cover both scripts | patch |
| 3 | quick | Harness drops a row if `load()` throws before `finish()`, and a partial `--project` run overwrites `results.json` | low | Real but not met in the recorded run (all 60 rows present); harness is disposable, and the fix adds guards. Rejected under the low-severity rule | reject |
| 4 | quick | Reproduce steps fail on a fresh checkout | low | `apps/site` imports `@portfolio/contracts`, whose `exports` point to gitignored `dist/`; README requires `pnpm build:contracts` after install | patch |
| 5 | quick | Diff mixes the 6.5 closure edits | false | Owner-directed: the closure stays uncommitted in its two files for its own first `docs(bmad)` commit; nothing is staged or committed in this run | reject |
