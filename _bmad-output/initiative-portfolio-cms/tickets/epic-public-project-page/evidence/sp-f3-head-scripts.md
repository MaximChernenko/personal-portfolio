---
spike: 6.3
title: "SP-F3: do theme and locale head scripts run before paint under the chosen CSP?"
status: accepted
run: 2026-11-27 (LOCAL only)
verdict: 2026-11-27, Owner, accepted with the documented evidence limitations
---

# SP-F3 head scripts before paint (6.3)

**Status (2026-11-27): run complete, LOCAL evidence only. Owner verdict 2026-11-27: accepted with the documented evidence limitations ([Owner verdict](#owner-verdict)).** Execution before **FCP** is demonstrated on all three engines. Execution before **first paint (FP)** is not established in general, and the absence of a visual flash is **not established** on any engine ([FP vs FCP](#first-paint-fp-vs-first-contentful-paint-fcp)). Plan: [`../tickets/spike-sp-f3-do-theme-and-locale-head-scripts-run-before-paint-unde-plan.md`](../tickets/spike-sp-f3-do-theme-and-locale-head-scripts-run-before-paint-unde-plan.md). Harness: [`sp-f3-harness/`](sp-f3-harness/) (disposable). Raw rows: [`sp-f3-harness/results.json`](sp-f3-harness/results.json).

- **Head scripts:** on Chromium, Firefox and WebKit, under option B and the no-CSP control, the theme and locale scripts in the real `apps/site` export ran while `<body>` was null and before a reported FCP on **every recorded page load (22 per engine, 66 in all; the redirected `/` document is reported separately)**. This is an FCP result, not an FP result: FP timestamps exist only for 2 Chromium loads, and Firefox and WebKit expose no FP. The stored preference survived `page.reload()`. `data-theme` and `lang` stayed unchanged through hydration, with 0 script-src violations and 0 page errors.
- **Stored-locale redirect:** `/?q=1#f` was replaced by `/uk/?q=1#f` on all 6 engine and variant runs. The `/` document recorded **no paint entry** before `pagehide`, and its `<body>` never existed. On Chromium that means neither FP nor FCP; on Firefox and WebKit it means no FCP, while FP is not observable there. It also had 0 console errors, 0 CSP violations and 0 page errors, and under B its body carried the meta CSP before every script. On the same engines, the positive control proved the probe detects a paint.
- **Deviations, recorded as FAILED (5 of 60 rows), all on the `/x` 404 body:**
  1. Under B, on all 3 engines, Next's **default not-found body** carries 4 inline `style` attributes and 1 inline `<style>` element. `style-src 'self'` blocks them: 5 `style-src-attr`/`style-src-elem` violations per load. The meta CSP itself was present in the 404 body and came before every script; scripts, hydration and the theme were unaffected.
  2. Under both variants, Chromium and WebKit log `Failed to load resource: … 404 (Not Found)` for the document's own, intended 404 status. That breaks the plan's "0 console errors of any kind" rule. Firefox logs nothing.
- **Storage decision (Owner Decision 2, approved at the verdict):** `localStorage`, keys `theme` and `locale`, allowlisted values only, no cookie. It held under invalid and unavailable storage, with the system theme, no redirect and no uncaught error.
- **Option B stays a candidate.** Host-delivered B is **NOT RUN** (4.4, 9.17, 9.13). CSP approval belongs to 2.11. V1 `gate_status` is unchanged (pending).

## Evidence classes

| Class | Meaning | Used here |
|---|---|---|
| **LOCAL** | Harness result on the Owner's machine, against V1's `csp/serve.mjs` on `127.0.0.1` | Every result in this record |
| **Host-delivered** | Real provider serving the policy, dated | **NOT RUN**. Mapped to 4.4, 9.17 and 9.13 |

A locally passing CSP says nothing about the CSP a host delivers (V1). Nothing here verifies a hosting or security property under definition-of-done "External real-provider gate".

## What ran

| Item | Value |
|---|---|
| Target | The real `apps/site` export (6.1 Project page, 6.4/6.5 shell, real self-hosted fonts and tokens), built from `fixtures/site-export.json` with [`head-scripts.patch`](sp-f3-harness/head-scripts.patch) applied, then reverted (`git status --short apps packages` empty) |
| Versions | Node 26.13.0 (pinned), Next 16.4.5, React 19.3.1, Playwright 1.65.0; Chromium 158.0.8127.18, Firefox 159.0, WebKit 27.2 (Playwright builds, headless, desktop device profiles) |
| Variants | `none`: no CSP (control). `B`: V1's `policy()` with the per-file SHA-256 hashes of every inline script (V1's `inlineScripts()` and `sha256()`), as `<meta http-equiv="Content-Security-Policy">` directly after `<meta charSet="utf-8"/>` in every HTML file, plus a `/*` `Content-Security-Policy: frame-ancestors 'none'` header. No `unsafe-inline` |
| Policy size (B) | 9–12 inline scripts per page; meta policy 656–818 chars. The meta CSP directly follows the charset meta and precedes every script in 8/8 HTML files (prepare self-check, and again in every response body) |
| Server | V1 `csp/serve.mjs --dir <variant>` (unchanged), ports 3301 and 3302 |
| Run | 10 rows × 3 engines × 2 variants = 60 Playwright tests, 33 recorded page loads per variant. No traces, video or screenshots. Four runs on 2026-11-27. The first had a harness defect in the 404 rows (below). The three runs after the fix gave identical outcomes (55 pass, 5 fail, 0 inconclusive), with only timing values differing. The last of them added two checks to the redirect row (below) and was run from a fresh build of the patched export. `results.json` is that last run |

**Head scripts under test** (the inline `<script>` form 6.6 and epic 17 would use; `next/script` `beforeInteractive` was not used):

- **Theme:**
  - reads `localStorage.theme` inside `try/catch` and applies it only if it is `light` or `dark`;
  - otherwise uses `matchMedia('(prefers-color-scheme: light)')` to pick `light` or `dark`;
  - sets `data-theme` on `<html>`.
- **Locale:** reads `localStorage.locale` inside `try/catch` and accepts only `en` or `uk`. Only on the locale-less `/` (or `/index.html`) with `uk` stored, it calls `location.replace('/uk/' + location.search + location.hash)`.
- **Both:**
  - wrapped in an outer `try/catch`;
  - record when they ran and whether `<body>` existed, in `window.__spf3` (spike instrumentation only).
- `<html>` gets `suppressHydrationWarning`, and a client component sets `data-hydrated` once React has hydrated.

**Instrumentation per page** (Playwright init script):
- `securitypolicyviolation` events and CSP console messages;
- every console error and page error;
- a `MutationObserver` on `data-theme` and `lang` of `<html>`. A pass needs exactly one `data-theme` write (the head script's) and no `lang` write;
- Paint Timing: the `first-contentful-paint` time, and the names of all paint entries per load. A `first-paint` time is kept only in `pagehide` records;
- a `pagehide` record of the document's paint entries, kept in `sessionStorage` for the next document to read.

"Hard reload" is a fresh context with a stored `storageState`, then `page.reload()` (Owner Decision 4).

## Results (LOCAL, 2026-11-27)

Each cell is the row outcome. A row passes only when every check is met. A missing, unsupported or zero FCP makes the row inconclusive, never passed. No row was inconclusive.

| Row | Input | none: Chromium | none: Firefox | none: WebKit | B: Chromium | B: Firefox | B: WebKit |
|---|---|---|---|---|---|---|---|
| Stored theme `/` | `theme=light`, system dark; first load, then reload | Pass | Pass | Pass | Pass | Pass | Pass |
| Stored theme `/en/work/fixture-complete-project/` | Same | Pass | Pass | Pass | Pass | Pass | Pass |
| System theme light | No stored value, `colorScheme: light` | Pass | Pass | Pass | Pass | Pass | Pass |
| System theme dark | No stored value, `colorScheme: dark` | Pass | Pass | Pass | Pass | Pass | Pass |
| Invalid storage | `theme=blue`, `locale=fr`, system dark | Pass | Pass | Pass | Pass | Pass | Pass |
| Unavailable storage | `theme=light`, `locale=uk` stored, but the `localStorage` getter throws `SecurityError`; system dark | Pass | Pass | Pass | Pass | Pass | Pass |
| Paint-probe control | No stored locale; open `/`, then navigate away | Pass | Pass | Pass | Pass | Pass | Pass |
| Stored `uk`, locale-less | `locale=uk`; `/?q=1#f` | Pass | Pass | Pass | Pass | Pass | Pass |
| Stored `uk`, explicit URL | `locale=uk`; `/en/work/fixture-complete-project/` | Pass | Pass | Pass | Pass | Pass | Pass |
| 404 body | `/x` | **FAIL** (own-status console log) | Pass | **FAIL** (own-status console log) | **FAIL** (5 style violations + log) | **FAIL** (5 style violations) | **FAIL** (5 style violations + log) |

**What each passing row showed** (per load, on every engine and variant):
- **Common to every recorded load** (every row except the redirected `/` document, whose checks are listed under its row):
  - both scripts ran with `<body>` null, and the page hydrated;
  - 0 CSP violations, console errors or page errors;
  - one `data-theme` write and no `lang` change, through and after hydration;
  - under B, the meta CSP directly followed the charset meta and preceded every script, with no `script-src` in any header.
- **Stored theme:** `data-theme=light` from storage (source `stored`) under a dark system theme, set before FCP and kept after hydration, on the first load and after `page.reload()`.
- **System theme:** `data-theme` matched `colorScheme` (source `system`).
- **Invalid storage:** the stored values were read (`blue`, `fr`) and rejected. Result: `data-theme=dark` (system), URL stayed `/`, no redirect.
- **Unavailable storage:**
  - both scripts recorded the `SecurityError` and fell back to the system theme (`dark`), with no redirect;
  - the valid stored `light`/`uk` values were therefore provably not read;
  - no uncaught error, and Next hydrated normally.
- **Paint-probe control:** the `/` document's `pagehide` record held `first-contentful-paint` (22–37 ms), so the probe detects a paint on all three engines.
- **Stored `uk`, locale-less:**
  - the final URL was exactly `/uk/?q=1#f`;
  - the `/` document's `pagehide` record had **no paint entry**, `<body>` null and `readyState` `complete`. On Chromium this rules out both FP and FCP. On Firefox and WebKit it rules out FCP only, because they expose no FP entry;
  - its locale script recorded `redirect: true` with `<body>` null and no CSP violation.
  - **Checks applied to the `/` document:**
    - redirect target with query and fragment;
    - redirect decided while `<body>` was null;
    - `pagehide` record present, with no paint entry and no CSP violation;
    - 0 page errors;
    - 0 console errors located in the `/` document (errors located in `/uk/` belong to the destination and are recorded as data);
    - the CSP delivery rule on the `/?q=1` response body: under B, the meta CSP directly follows the charset meta and precedes every script, with no `script-src` header; under the control, no CSP at all.
  - **Checks that cannot apply to `/`:** hydration, and `data-theme` and `lang` after hydration. The document is replaced while its `<body>` is still null, so React never hydrates it and there is no "after hydration" state to read. Its single pre-redirect `data-theme` write is recorded in the `pagehide` record as data.
- **Stored `uk`, explicit URL:** no redirect (`locale` read as `uk`, `redirect: false`), and the locale decision came before FCP.

**FCP support and margins** (final run; all 22 loads per engine across both variants reported a positive FCP; Firefox and WebKit report whole milliseconds):

| Engine | Both head scripts ran at (ms) | FCP (ms) | FCP minus the later head script (ms) | Paint entries reported |
|---|---|---|---|---|
| Chromium | 4.9–8.2 | 12.0–36.0 | 6.8–30.0 | `first-paint`, `first-contentful-paint` |
| Firefox | 10.0–72.0 | 21.0–80.0 | 8.0–23.0 | `first-contentful-paint` only |
| WebKit | 7.0–22.0 | 14.0–49.0 | 7.0–38.0 | `first-contentful-paint` only |

### First paint (FP) vs first contentful paint (FCP)

FP (`first-paint`) is the first time the browser renders anything, including a background. FCP (`first-contentful-paint`) is the first render of text, an image or other content. A flash of the wrong theme could occur at FP, before any content. The run was designed and judged on FCP (plan matrix: "before a reported FCP"), so the two are reported separately:

| Engine | FP exposed | FP timestamp recorded | Head scripts before FP | FP criterion |
|---|---|---|---|---|
| Chromium | Yes, on all 22 loads | Only in the 2 paint-probe control `pagehide` records: FP 32 ms, equal to FCP, both head scripts at 5.6–6.6 ms. The other 20 loads report an FP entry, but its time was not captured | Yes on those 2 loads; **not established** on the other 20 | Supported on 2 loads only, not demonstrated across the matrix |
| Firefox | No (no `first-paint` entry) | None | **Not observable** | **Not evaluated; not passed** |
| WebKit | No (no `first-paint` entry) | None | **Not observable** | **Not evaluated; not passed** |

- **Demonstrated:** both head scripts ran before FCP on every recorded load, on all three engines, and while `<body>` was null.
- **Not established:** that they ran before FP everywhere, and that no visual flash occurs on any engine. A paint before the head scripts would have to happen before `<body>` exists, so it could show only the canvas background, not content. That narrows the risk but does not exclude it.
- **Redirect row:** "no paint entry" rules out FP and FCP on Chromium, and FCP only on Firefox and WebKit.
- A visual no-flash check belongs to epic 17, once Light tokens make a wrong theme visible.

### Deviations

**D1. Option B blocks the inline styles of Next's default not-found body (FAILED, 3 engines).**
- **Cause:** `apps/site` has no custom not-found page yet (localized not-found pages belong to 6.6), so `/x` serves Next's built-in body. That body carries one `<style>` element (`body{color:#000;background:#fff;…}.next-error-h1{…}`) and four `style` attributes. V1's `style-src 'self'` blocks them: 5 violations per load (`style-src-elem` ×1, `style-src-attr` ×4), as `securitypolicyviolation` events and console errors on all three engines.
- **Unaffected:**
  - the meta CSP was in the 404 body, directly after the charset meta and before every script (the plan's expected outcome for this row);
  - 0 `script-src` violations, so the head scripts ran pre-body and the page hydrated;
  - `data-theme` and `lang` were unchanged.
- **Not caused by B:** under the control the same body renders its inline styles. V1 did not see this because its fixture had its own not-found page.
- **Owner decision D1 (2026-11-27, approved):** 6.6's localized not-found pages must not use inline `<style>` elements or `style` attributes, as the other `apps/site` pages already do (0 inline styles). The CSP is **not** weakened to accommodate Next's default 404 page: `'unsafe-inline'` stays excluded, and no `'unsafe-hashes'` is added for `style` attributes.
- **The redirect row's destination:** the stand-in `/uk/` was served by the copied root 404 body, so it showed the same violations under B. They are recorded as data in that row and not judged there, because the destination's content belongs to 6.6.

**D2. Chromium and WebKit log the 404 status of the document itself (FAILED under the strict rule, both variants).**
- Both engines emit `Failed to load resource: the server responded with a status of 404 (Not Found)` for the `/x` document. The 404 status is intended (AD-12, real 404 statuses). Firefox logs nothing.
- It is a browser network log, not a script error. Under the control, it is the only console error on those rows (`consoleErrorsBesidesOwnStatusLog: []` in `results.json`).
- The check was kept strict, as the plan requires "0 console errors of any kind".
- **Owner decision D2 (2026-11-27, approved):**
  - Permanent tests may exclude **only** the expected browser console message tied to the main document's intentional HTTP 404 response, and only in the test scenario that requests that 404 URL.
  - Resource-loading errors (any other failed request), CSP violations, hydration errors and every other runtime error remain failures.
  - The strict rule stays in this record's results; D2 changes no outcome here.

**Harness defect fixed during the run (not a product finding):** the first run identified the 404 body by `document.title`. After hydration, Next's default not-found page reports the site title, so the check failed on every engine. The check now reads Next's `.next-error-h1` heading. The re-run's outcomes are the ones above.

## Storage decision (Owner Decision 2, 2026-11-27; approved as proposed at the verdict)

**`localStorage`, one theme key and one locale key, allowlisted values only. No cookie.**

| Aspect | Decision as tested |
|---|---|
| Keys | `theme` (values `light`, `dark`), `locale` (values `en`, `uk`). The key names are proposals that 6.6 (locale) and epic 17 (theme toggle) adopt or rename together |
| Read | Synchronously in the inline head scripts, each access inside `try/catch` |
| Invalid value | Ignored: system theme, no redirect (LOCAL: invalid-storage row) |
| Storage unavailable | Same as invalid; no uncaught error (unavailable-storage row) |
| Write | Not part of this spike: written only on an explicit choice by the Language Switch (6.7) and the theme toggle (epic 17) |

**Reasons:**
- **Read synchronously, before paint, on a static host.** The pre-paint scripts need the preference before `<body>` exists. `localStorage` is readable synchronously in the head script, and the run shows it works before paint on three engines. A cookie would add nothing a static host uses: under L1 no server reads it.
- **Privacy and AD-17.** A cookie travels with every request to the host. `localStorage` stays in the browser, which fits AD-17's "client-side storage on public pages is limited to the locale and theme preferences" and NFR-PRIV.
- **Fails safe.** The allowlist means any other stored value is ignored, and a throwing getter falls back to the system theme without a redirect.
- **Revisit only if L2 (the host cookie redirect) is triggered** (SP-7 fallback). L2 would need a cookie the host can read.

## B as a candidate

| | LOCAL (this record) | Host-delivered |
|---|---|---|
| B on pages (`/`, Project page) | 0 violations, head scripts before body and FCP, hydration, theme kept; 3 engines | **NOT RUN**: 4.4 (HTTPS, HSTS, security headers, per-locale 404 routing and the CSP option on staging), 9.17 (static-host preflight: headers), 9.13 (V2 regression suite on the product pipeline) |
| B on the 404 body | Policy present and ordered; **D1** style violations on Next's default body | **NOT RUN**: same tickets, once 6.6's localized not-found pages exist |
| Stored-locale redirect under B | No paint entry for `/` (no FP or FCP on Chromium; no FCP on Firefox and WebKit, where FP is not exposed), query and fragment kept, 0 violations on `/` | **NOT RUN** |

B is not an approved production CSP. Approval belongs to the host decision record (2.11). Options A and C were not re-run (Owner Decision 1). V1's finding that Cloudflare serves HTML byte-identical (C12) suggests the meta position would survive host delivery. That is an inference, not a verification.

## Remaining uncertainty

- **LOCAL only.** Real network timing, compression, HTTP/2 and host behaviour were not exercised. Under B, the ordering relies on the parser meeting the meta before any script, which is structural (the file's byte order), not timing-dependent. Host delivery could still alter it (compare Netlify's injected comment in V1).
- **Paint queued at unload.** The `pagehide` probe reads the paint entries dispatched by then. A paint queued but not yet reported when the `/` document unloads would be missed. It is supported, not excluded, by two observations: on all engines the `/` document's `<body>` never existed, and the positive control recorded FCP.
- **Slow networks.** With the local server the destination answered at once. Whether some engine keeps parsing, and could paint, the `/` document while a slow `/uk/` response is pending was not measured (no throttling).
- **Non-contentful paint, and no visual-flash claim.** FCP covers contentful paint only. Firefox and WebKit report no `first-paint` entry, so a background-only paint before the theme script cannot be excluded there by Paint Timing. On Chromium, FP timestamps were captured for 2 loads only. The absence of a visual flash is therefore **not established** on any engine ([FP vs FCP](#first-paint-fp-vs-first-contentful-paint-fcp)). Light tokens have no visual effect yet (`tokens.css` is Dark only), so this run proves **order, not colour**. A visual no-flash check belongs to epic 17 once Light exists.
- **Hydration mismatch blind spot.** Production React does not report attribute-only hydration mismatches. The `MutationObserver` (exactly one `data-theme` write, no `lang` write) and the zero-error capture cover it here. A future change to `<html>` attributes needs the same checks.
- **Engines.** Playwright's headless builds on desktop profiles, not branded Chrome, Firefox or Safari, and no mobile engines.
- **Out of scope** (plan "Never"): SP-7 cases (Back/Forward, no-JS), `/uk/` pages, the Language Switch, the theme toggle and Light tokens.
- **History entry.** `location.replace` was used. `history.length` after the redirect was 2 on Chromium and WebKit (Playwright's initial `about:blank` plus `/uk/`) and 1 on Firefox. That `/` left no Back entry was not asserted (SP-7 Back/Forward).
- **Harness adaptations** (documented in `prepare.mjs`):
  - V1's server answers `/uk/…` with `uk/404.html`, which the export lacks, so the root `404.html` is copied to `en/404.html` and `uk/404.html`, emulating Cloudflare's nearest-`404.html` fallback;
  - the B variant's `_headers` holds only `frame-ancestors`, not V1's base security headers.

## Proposed architecture notes (not applied)

AD-17 and AD-19 are not edited by this spike (plan "Never"). The notes below go to the architecture spine through a `bmad-architecture` reference update, as the font verdict's did (epic Notes, 2026-11-10).

- **AD-17:**
  - Theme head script: SP-F3 LOCAL (2026-11-27) shows the inline theme script in the real `apps/site` export runs before `<body>` and before **FCP** under option B and with no CSP, on 3 engines, and survives hydration with `suppressHydrationWarning` on `<html>`. Execution before FP and the absence of a visual flash are not established. The visual no-flash check belongs to epic 17.
  - Preference storage: `localStorage` key `theme` (`light`/`dark`), allowlisted and guarded, no cookie.
  - CSP: B remains the proposed option, pending host-delivered verification (4.4, 9.17, 9.13) and approval in 2.11. Public pages carry no inline styles under `style-src 'self'`, and the CSP is not weakened for Next's default 404 page (D1).
- **AD-19:**
  - The L1 early redirect works as specified in SP-F3 LOCAL (2026-11-27): `/?q=1#f` → `location.replace('/uk/?q=1#f')` from a guarded `localStorage` key `locale` (`en`/`uk`). No paint entry was recorded for `/`: no FP or FCP on Chromium, no FCP on Firefox and WebKit, where FP is not exposed. Explicit locale URLs never redirect.
  - Storage is decided: `localStorage`, no cookie unless L2 is triggered.
  - SP-7 (Back/Forward, no-JS, crawler view) still gates the L1 routing.

**Epic Notes line:** recorded in [`../epic-public-project-page.md`](../epic-public-project-page.md) Notes on 2026-11-27, after the Owner accepted the verdict.

## Follow-up mapping (existing tickets only)

| Item | Ticket |
|---|---|
| Localized not-found pages without inline styles (D1); the scoped own-404 console exemption in permanent tests (D2); `/uk/` destination content; production head scripts and `locale` key | **6.6** Locale routing L1 and localized not-found pages |
| Writing `locale` on an explicit choice | **6.7** Language Switch and English Fallback |
| Theme toggle, writing `theme`, Light tokens; visual no-flash check, including the pre-FCP, FP-level paint not established here | **Epic 17** (The full design system ships in Light and Dark) |
| Back/Forward, no-JS, crawler view | **SP-7** (permanent suite, with 6.6) |
| Host-delivered option B on pages, 404 bodies and the redirect | **4.4**, **9.17**, **9.13** |
| CSP approval | **2.11** host decision record |

## Reproduce

From the repository root, with Node 26.13.0:

```sh
H=_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/sp-f3-harness
pnpm install                                  # fresh checkout only
pnpm build:contracts                          # apps/site imports @portfolio/contracts from its gitignored dist/
git apply "$H/head-scripts.patch"
pnpm --filter @portfolio/site build
git apply -R "$H/head-scripts.patch"         # apps/ stays untouched; out/ is gitignored
git status --short apps packages              # expected: empty
node "$H/prepare.mjs"                         # writes the gitignored variants/none and variants/B
pnpm exec playwright test -c "$H/playwright.config.ts"
```

The committed `results.json` is the raw evidence of record for the accepted verdict. A rerun overwrites it: compare with `git diff` and restore the committed file, never replace it. Per-engine rows (`results/<engine>/<variant>.jsonl`), Playwright output and `variants/` are gitignored. `node "$H/report.mjs" --merge` rebuilds `results.json` from the last rows.

## Effort

Cap: 4 h of Owner effort. **Owner effort used: not reported.** Only hours the Owner reports are recorded.

## Owner verdict

- **Date:** 2026-11-27
- **Verdict:** **Accepted**, with the documented evidence limitations (LOCAL only; [FP vs FCP](#first-paint-fp-vs-first-contentful-paint-fcp); [Remaining uncertainty](#remaining-uncertainty)).
  - The head scripts run before FCP on Chromium, Firefox and WebKit in the real export, under option B and with no CSP.
  - Execution before FP and the absence of a visual flash are not established.
  - The raw results (`sp-f3-harness/results.json`) and the 5 FAILED 404 rows stand as recorded.
- **Owner Decisions:**
  - **D1, approved:** 6.6's localized not-found pages must not use inline styles. The CSP is not weakened to accommodate Next's default 404 page.
  - **D2, approved:**
    - Permanent tests may exclude only the expected browser console message tied to the main document's intentional HTTP 404 response, in the corresponding test scenario.
    - Resource-loading errors, CSP violations, hydration errors and other runtime errors remain failures.
  - **Preference storage, approved as proposed:** `localStorage`, separate `theme` and `locale` keys, allowlisted values, no cookie.
- **Unchanged:**
  - Option B stays a candidate: host delivery is NOT RUN (4.4, 9.17, 9.13), and approval belongs to 2.11.
  - The full V1 gate stays pending (`gate_status` untouched).
  - AD-17 and AD-19 are not edited; see the proposed architecture notes above.
- **No further work:** no additional experiments, dependencies or infrastructure are required.
- **Epic Notes line recorded:** yes, 2026-11-27.
- **Spike status:** `done` on 2026-11-27, with the Owner's authorization (definition-of-done item 9). PR #35 merged as `4897da1`, and CI passed on the PR and on `main`; the plan's Completion block holds the evidence. The verdict, limitations and decisions above are unchanged.
