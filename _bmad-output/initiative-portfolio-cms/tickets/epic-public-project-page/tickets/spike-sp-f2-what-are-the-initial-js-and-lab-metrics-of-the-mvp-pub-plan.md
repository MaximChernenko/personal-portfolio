---
title: 'SP-F2: what are the initial JS and lab metrics of the MVP public pages?'
type: 'chore'
ticket: '8'
created: '2026-11-28'
status: 'built'
baseline_revision: 'cbd53e5a6156b32685f46ab3486813d73cd4013a'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/sp-f3-head-scripts.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/font-verdict.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** AD-17 is Approved-conditional on SP-F2. NFR-PERF-4 (R49) and the NFR-PERF-1 mobile lab profile (R46, OQ-3) also wait on it. Nobody has measured the initial JavaScript or the lab metrics of the real MVP static export. So the Launch JS budget, AD-17's candidate "framework baseline + 25 KB compressed", has no baseline.

**Approach:**
- Build the real `apps/site` export once at the baseline revision.
- Serve it through the existing option-B static host, behind a disposable gzip proxy.
- Run a pinned Lighthouse mobile profile on cold runs, 5 per representative URL.
- Measure initial JS (external and inline) in three clearly separated size classes.
- Attribute the JS approximately to the framework, the application and the `LocaleChoice` listener, through Next's analyzer.
- Evaluate font loading.
- Write `evidence/sp-f2-js-baseline.md` with medians, the comparison with the approved budgets and a proposed Launch budget, for the Owner's dated verdict.

## Owner Decisions (2026-11-28)

1. **Wire compression:**
   - A disposable, minimal gzip reverse proxy (Node built-ins only) runs in front of the unchanged static host.
   - It preserves HTTP status codes, all response headers including CSP and `cache-control`, MIME types, and the host rules (301 slash redirects, nearest-locale 404 bodies). It only adds `Content-Encoding: gzip` and `Vary: Accept-Encoding`, and drops `Content-Length` for encoded bodies.
2. **Compression basis and unit:**
   - The wire and the budget use gzip level 6.
   - KB means KiB (1,024 B). Raw byte counts are always shown too.
   - The offline table also shows gzip-9 and brotli-11, because the host's real compression is unknown.
3. **Framework baseline:** the framework-origin share of the real export, attributed with Next's analyzer. There is no separate empty-app build.
4. **URL set:** 5 URLs × 5 runs = 25 cold runs:
   - `/`, `/en/` and `/uk/`;
   - `/en/work/fixture-complete-project/` and `/uk/work/fixture-complete-project/`.
5. **Tooling:**
   - Lighthouse runs through `pnpm dlx lighthouse@13.6.0`, with no repo dependency.
   - It drives Playwright's pinned Chromium build (`chromium-1254`, `@playwright/test` 1.65.0) through `CHROME_PATH`.
6. **Plan length:** kept as one cohesive plan of about 3,000 tokens, as in the 6.3 precedent.
7. **Methodology clarifications:**
   - **Three size classes, never mixed.** *Measured* is raw bytes on disk. *Transferred* is the bytes Lighthouse saw on the local wire. *Estimated* is offline `node:zlib` compression of a file.
   - **Attribution is approximate.** Compression is not additive across modules in a shared chunk. Framework and application shares are presented as approximate, at module raw-size level or apportioned per chunk. They are never presented as exact compressed bytes.
   - **The budget is a proposal.** The evidence explains how the baseline and the Launch-only budget are derived, including the attribution uncertainty. The budget is presented for Owner approval and is not treated as approved.
   - **Every run is cold.** Each run uses a fresh Chrome process with a new temporary profile, Lighthouse's storage and cache reset left on, and no stored `locale` preference.
   - **The full run setup is recorded:** exact tool versions, the Lighthouse configuration and throttling settings (taken from each report's `configSettings`), CLI flags and the environment.
   - **Scores are reported only.** Lighthouse Performance scores are reported alongside the metrics, with no score threshold.
   - **Fonts are measured only.** Findings are reported; the font implementation is unchanged.

## Boundaries & Constraints

**Always:**
- **Evidence classes**, labelled on every table:
  - *LOCAL lab*: this machine, simulated throttling, local gzip proxy. This is the only class this spike produces.
  - *Host-delivered*: NOT RUN. This covers real Cloudflare Pages compression, CDN, HTTP version and CSP headers, and maps to 4.4, 9.17 and 9.13.
  - *Field*: no data exists, because NFR-PERF-2 has no data source.
- Every run is recorded, with no discarded runs. Medians are per metric over the 5 runs, with the min–max spread.
- **Product code stays unchanged.**
  - At the end, `git status --short apps packages e2e tooling playwright.config.ts package.json pnpm-lock.yaml` prints nothing.
  - Harness code lives only in `evidence/sp-f2-harness/`. It is disposable and uses Node built-ins only.
- **Findings are reported, not fixed.** A budget violation or significant bottleneck is reported with a practical recommendation and options; production code is never changed here.
- **Timebox:** 4 h of Owner effort, as a cap. An inconclusive result is recorded as inconclusive with options, never as passed. Only hours the Owner reports are recorded.
- **Branch and closure commit.**
  - The work happens on `story/6-8-sp-f2-initial-js-and-lab-metrics`, created from `main`.
  - Its first commit is a separate `docs(bmad)` commit holding the two Story 6.7 closure files unchanged: the 6.7 plan and `docs/contribution-log.md`.
  - Before staging, `git diff` of those two files must hash to SHA-256 `dd91aeda067f66d30c920a5a6ab255dd6ceeafe00cc0a11dfafb36d29635c990`, with blobs `0220d60` and `ceb5196`.
  - Commits and pushes happen only on the Owner's explicit request.

**Never:**
- New targets beyond NFR-PERF-1, NFR-PERF-3, NFR-PERF-4 and the AD-17 candidate. No Lighthouse score, main-thread or font budget.
- Gating the MVP on the result, or recording a "passed" gate.
- Trading accessibility or interaction quality for bytes.
- Expanding the experiment beyond the 25 runs, for example with desktop runs or extra pages.
- A dependency in any `package.json`, a CI job, a permanent monitor or a Lighthouse CI server.
- Host experiments, CSP changes or CSP claims. Option B stays a candidate (approval belongs to 2.11), and V1 `gate_status` stays `pending`.
- Committing raw Lighthouse reports, traces, screenshots or per-run logs. Only the trimmed `results.json` is committed.
- Editing AD-17, the epic or the ticket files. The evidence proposes the AD-17 note and the epic Notes line; they are applied after the verdict.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Cold lab run | Each URL × 5, pinned profile, fresh Chrome profile | Per-run metrics and Performance score in `results.json`; medians and spread in the evidence | A run with `runtimeError` or `runWarnings` is kept and flagged. A URL with fewer than 5 clean runs is inconclusive |
| No stored preference | `/` on a cold run | Final URL is `/`, with no redirect to `/uk/` | A redirect means the state was not cold: the run is invalid and the cause is recorded |
| Proxy fidelity | 200, 301 and 404 paths through the proxy vs the direct host | Same status, CSP, `cache-control`, `content-type` and `location`, and an identical decoded body | Any difference stops the run before Lighthouse starts |
| Initial JS inventory | The export's HTML and each report's Script requests | Per URL: measured, transferred and estimated bytes for external JS; inline script bytes separately | A mismatch between the HTML's `<script src>`, the report's requests and Next's `route-bundle-stats.json` is explained, never hidden |
| Attribution | The analyzer graph from `pnpm check:bundle` | Approximate framework, application and `LocaleChoice` shares, with their basis named | Without module sizes, attribution is per chunk and labelled approximate |
| CSP and console | The option-B copy | 0 CSP violations and 0 console errors (`errors-in-console`) | Any error is recorded as a finding, not suppressed |
| Font loading | The same runs | Font requests, bytes, preload use, `font-display`, the LCP element and its critical chain, font-caused layout shift | A bottleneck becomes a recommendation for the Owner |

</frozen-after-approval>

## Code Map

- `apps/site/next.config.ts` -- `output: "export"`, `trailingSlash`.
  - Build with `pnpm build:contracts && pnpm --filter @portfolio/site build`. It writes `apps/site/out/` and `apps/site/.next/diagnostics/route-bundle-stats.json`, which holds `firstLoadUncompressedJsBytes` and `firstLoadChunkPaths` per route.
  - Use the stats as a cross-check only. A stale local build shows 6 first-load chunks in the stats but 7 `<script src>` tags in `out/en/index.html`; the extra one is `0cz1d0mv5g_q7.js`. The spike re-measures this on the fresh build and explains it.
- `e2e/support/static-host.mjs` -- takes `--src --dir --port`.
  - It writes the option-B copy (`csp-emulation.mjs` `prepareOptionB`) and applies V1's host rules.
  - It serves uncompressed, with `cache-control: no-store`.
  - Run it unchanged on port 3401; the proxy listens on 3400. Do not modify it.
- `tooling/check-public-bundle.mjs` -- `analyzeApp()` runs `next analyze -o` and `next analyze export`.
  - `parseGraph`, `moduleOrigin` and `ALLOWED_PACKAGES` give each browser module's origin.
  - Import these exports for attribution; the CLI is guarded by a realpath check. Do not modify the file.
- `apps/site/app/locale-choice.tsx` -- the `"use client"` `LocaleChoice` listener, the only app client island.
- `apps/site/app/locale-head-script.ts` -- the inline head script on `/`.
- `apps/site/app/brand-fonts.ts` -- four `next/font/local` faces, all `display: "swap"`.
  - Only Fira Sans Extra Condensed 800 has `preload: true`.
  - The built WOFF2 files total about 173 KB (font verdict). The file stays unchanged.
- `e2e/site/pages.ts` -- the fixture slugs. `fixture-complete-project` fills every field.
- Environment:
  - Lighthouse `13.6.0` (npm stable, released 2026-10-27) is not installed.
  - `chromium-1254` is in `~/Library/Caches/ms-playwright`.
  - Node is v24.12.0.
- Precedent:
  - `evidence/sp-f3-harness/`: prepare and report scripts, `results.json`, gitignored artifacts.
  - `evidence/sp-f3-head-scripts.md`: evidence classes, Remaining uncertainty, Reproduce, Owner verdict.

## Tasks & Acceptance

**Execution:**
- [ ] **Git** -- check the closure diff fingerprint, create the branch from `main`, and commit the two 6.7 closure files first as `docs(bmad)`, on the Owner's request -- CLAUDE.md Branches rule.
- [x] `evidence/sp-f2-harness/proxy.mjs` -- a minimal gzip-6 reverse proxy implementing Owner Decision 1 -- realistic transfer without changing the host.
- [x] `evidence/sp-f2-harness/run.mjs`, `.gitignore` -- the run harness -- reproducible cold runs:
  - assert the pinned versions;
  - start the host and the proxy;
  - run the proxy fidelity check;
  - run `pnpm dlx lighthouse@13.6.0` sequentially, URL × 5, with `--only-categories=performance --form-factor=mobile --throttling-method=simulate --output=json --chrome-flags=--headless=new`, `CHROME_PATH` set and no `--disable-storage-reset`;
  - write the raw reports to gitignored `runs/`.
- [x] `evidence/sp-f2-harness/report.mjs` -- write the committed `results.json` -- one committed data file. It holds:
  - the environment and each report's `configSettings` and `benchmarkIndex`;
  - per-run metrics, scores, medians and spread;
  - the JS inventory in the three size classes, with inline bytes;
  - the offline gzip-6, gzip-9 and brotli-11 table;
  - the approximate attribution;
  - the font summary.
- [x] `evidence/sp-f2-js-baseline.md` -- the evidence record -- ticket AC 1–3. It covers:
  - evidence classes, the pinned profile, the environment and Reproduce steps;
  - the per-run and median tables;
  - the JS inventory and attribution, with the uncertainty stated;
  - fonts;
  - the budget comparison, and the baseline and budget derivation, proposed for approval;
  - bottlenecks, recommendations and limitations;
  - the proposed AD-17 note and epic Notes line;
  - effort and the Owner verdict placeholder.

**Acceptance Criteria:**
- Given the evidence file, when the Owner reads it, then it names:
  - the Lighthouse, Chromium, Node, pnpm and Next versions, with the machine, OS and power state;
  - the CLI flags, the throttling settings and `benchmarkIndex`;
  - every run with its per-URL medians (ticket AC 1).
- Given the budget section, when the Owner reads it, then it shows:
  - NFR-PERF-1 medians against LCP ≤ 2.5 s, CLS ≤ 0.1 and TBT ≤ 200 ms;
  - the NFR-PERF-3 check result;
  - the derivation of the framework baseline, with its uncertainty;
  - a Launch-only, non-MVP-gating budget in bytes, marked "proposed, pending Owner approval" (ticket AC 2).
- Given every reported size, when it is read, then it is labelled as measured, transferred or estimated, and attribution figures are labelled approximate.
- Given the run is complete, when the product-path `git status` runs, then it prints nothing.
- Given the Owner's review, when the Owner decides, then the verdict is recorded and dated in the evidence (ticket AC 3).

## Design Notes

- **Initial JS:**
  - Every `Script` request in the cold-load report up to network quiet.
  - Inline `<script>` bytes from the HTML (the head script and RSC flight data), reported separately.
  - RSC `.txt` prefetches are non-JS fetches and are listed apart.
- **Main-thread cost:**
  - TBT;
  - `mainthread-work-breakdown`, with script evaluation and parse/compile shown apart;
  - `bootup-time` per script.
- **Attribution:**
  - `moduleOrigin()` assigns each analyzer browser module to an origin.
  - Framework origins: `next` (including the Turbopack runtime), `react`, `react-dom`, `scheduler` and `@swc/helpers`. Application origins: `apps/site/`, `packages/public-ui/` and `clsx`.
  - Chunks that hold a single origin give firm compressed figures. Mixed chunks are apportioned by module raw size and labelled approximate.
  - The analyzer build's chunk names must match the export's. If they differ, the whole attribution is an estimate.
- **Budget derivation:**
  - Baseline = the transferred gzip bytes of single-origin framework chunks, plus the apportioned framework share of mixed chunks.
  - The candidate is that baseline + 25 KiB. The uncertainty range is stated (all mixed bytes counted as framework vs as application).
  - When the application share already exceeds 25 KiB, report options. Do not adjust the candidate silently.
- **Limitations to state:**
  - Simulated 4× CPU throttling on Apple Silicon understates a mid-range phone; `benchmarkIndex` is recorded for this.
  - The fixture has no images, so LCP is text.
  - The Work index, Case Study and Light theme do not exist yet.

## Implementation Notes

- **2026-11-28, plan approval:**
  - The Owner approved the plan, Owner Decisions 1–7 and the measurement methodology ("Approve and stop"). Build starts in a fresh session.
  - The proposed Launch JS budget needs a separate Owner approval after the Owner has reviewed the measured results.
  - Nothing has been run, staged or committed yet.
  - The 6.7 closure diff fingerprint `dd91aeda…c990` was re-verified at approval.
- **2026-11-28, build (spike run):**
  - Git: on `story/6-8-sp-f2-initial-js-and-lab-metrics` at `cbd53e5` (= `main`); the 6.7 closure diff re-hashed to `dd91aeda…c990` with blobs `0220d60` and `ceb5196`. The `docs(bmad)` closure commit is **not made**: it waits for the Owner's explicit request (task left open).
  - Harness in `evidence/sp-f2-harness/`: `proxy.mjs`, `run.mjs`, `report.mjs`, `.gitignore` (`runs/`, `host/`), committed data `results.json`. Node built-ins plus the unchanged `tooling/check-public-bundle.mjs` exports.
  - Result: 25/25 clean cold runs, proxy fidelity pass (21 paths), NFR-PERF-1 medians within target on all 5 URLs, NFR-PERF-3 pass, initial JS 137,532 B transferred (≈ 99.5 % framework, approximate; `LocaleChoice` ≈ 743 B transferred, approximate). Proposed Launch budget ≤ 162,389 B transferred (Design Notes derivation), pending Owner approval. Evidence: `evidence/sp-f2-js-baseline.md`.
  - Deviations:
    - `--only-audits=errors-in-console` added to the Lighthouse flags, because `--only-categories=performance` alone skips the audit the matrix names. The performance audit set is unchanged.
    - Node is the repository pin v26.13.0 (`.nvmrc`, as SP-F3), not the shell default v24.12.0 noted in the Code Map.
    - The analyzer build's chunk names differ from the export's, so the attribution is labelled an estimate, per Design Notes. The LocaleChoice chunk is mapped by content and the rest by size; there are no mixed chunks.
    - The evidence offers an alternative budget basis that departs from Design Notes: ≤ 160,835 B estimated gzip-6 body (framework baseline 135,235 B estimated gzip-6, approximate, + 25 KiB), because CI can compute it offline without a browser or host and it excludes headers. The headline proposal stays the Design Notes figure, 162,389 B transferred.
    - The harness's `run.mjs` first spawned Lighthouse synchronously, which stalled the in-process proxy; it was fixed before any report was written. One complete run set was superseded by a rerun after two non-measurement harness edits; it is summarized in the evidence's Run history.
  - Findings (reported, not fixed): `/favicon.ico` 404 console error on every run; intermittent font-swap CLS ≤ 0.0574, mainly on the Project page.
  - Verification on the final tree: see the evidence's Reproduce section. Owner verdict and effort: pending.

- **2026-11-28, review and final verification:**
  - Quick review lens: the reviewer reported **9 findings**, plus 2 items it marked as expected open items, not defects (the Owner verdict placeholder and the unchecked Git task). Its finding on `run.mjs` error paths names two separate defects, so it was triaged as rows 8a and 8b, which makes **10 triage rows**. Of the 10 rows: 7 patched (evidence text and this plan only; no harness, `results.json` or measurement change), 2 rejected with a Reproduce cleanup note, and 1 intent gap (the NFR-PERF-1 mobile lab profile, OQ-3), resolved by the Owner on 2026-11-28 (Owner Decision 3 below). An earlier status message said both "9 findings" and "10 issues"; this line is the reconciled count.
  - Lighthouse was not rerun after the patches: they change documentation only. The 25-run set of 20:55:51–20:59:51 UTC stands.
  - Final commands on the final tree, with their results:
    - `pnpm build:contracts && pnpm --filter @portfolio/site build && pnpm check:bundle`: pass. "Public bundle check for apps/site passed: 6 routes". The rebuild under Node v24.12.0 emitted the same measured chunk names (`0fsx9_h_xldei.js`, `2yfaxds_4pkp9.js`, `1d9km8rjly--h.js`, …).
    - `pnpm format:check && pnpm lint`: pass.
    - `git status --short apps packages e2e tooling playwright.config.ts package.json pnpm-lock.yaml`: empty.
    - The 6.7 closure diff still hashes to `dd91aeda…c990`. Nothing is staged, and no host, proxy or Lighthouse process is left running.
  - Status was left `in-review` at Owner Review, pending the Owner verdict and the budget approval.
- **2026-11-28, Owner verdict (Owner Review):**
  - **Verdict:** accepted with the documented limitations, as LOCAL lab evidence only. No real-host or field performance verification is claimed.
  - **Launch JS budget approved:** initial external JS ≤ 160,835 B, measured offline with gzip level 6 (framework baseline 135,235 B + 25 KiB; application 433 B; headroom 25,167 B). It is Launch-only and explicitly supersedes the Design Notes transferred-byte method. Transferred, brotli and inline sizes stay reported separately. Attribution limits are documented. A baseline review is required after Next.js or React upgrades. No CI gate now.
  - **Lab profile:** the Lighthouse mobile profile is recorded as the proposed NFR-PERF-1 / OQ-3 lab profile, with its limitations. OQ-3 is not closed, and no real-device equivalence is claimed.
  - **Favicon:** assigned to Story 6.9 Refactor sweep, following the existing MC visual identity, with no separate story.
  - **Effort:** not reported.
  - **No production change required:** fonts, framework and dependencies stay unchanged.
  - **Recorded:** the verdict, Owner Decisions, approved method and downstream implications are in the evidence's Owner verdict, budget derivation, the new "Proposed NFR-PERF-1 lab profile (OQ-3)" section, the architecture reference note and the follow-up mapping.
  - **Main-thread data:** the main-thread breakdown in the evidence gained the parse-HTML, paint/composite and garbage-collection groups, and Limitations gained a metric-availability statement. Both come from the existing `results.json`, with no rerun. Raw results and the Run history are unchanged.
  - **Still unchanged:** AD-17 (the approved budget is recorded for a narrow architecture reference update), Option B as a candidate, V1 `gate_status` pending, and the epic and ticket files. The `docs(bmad)` 6.7 closure commit and the `done` status still wait for the Owner.

## Review Triage Log

Quick lens, 2026-11-28, on the spike-run tree. Every claim was checked against the evidence, `results.json` and the harness.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | The headline budget (160,835 B gzip-6 body) departs from Design Notes' transferred-basis derivation (162,389 B) with no logged deviation; the summary calls 136,789 B the baseline and then adds 25 KiB to 135,235 B | medium | Design Notes "Baseline = the transferred gzip bytes…"; evidence summary, budget quote and AD-17 note use the body basis | patch (evidence text + deviation note) |
| 2 | Sizes without a class or "approximate" label (budget quote 135,235 B, AD-17 note figures, "99.5 %"), and "+99 KB" / "10–15 KB raw" not in KiB | low | AC "every reported size is labelled…"; Owner Decision 2 | patch |
| 3 | Finding 4 states preloading Fira Sans costs "+99 KB on every first view", but every measured page already downloads all 4 faces | medium | Evidence Fonts: "Every page loads all 4 faces on a cold load" | patch |
| 4 | The `--only-audits` flag trial runs are unrecorded; the superseded set keeps no per-run rows, so "superseded, not discarded" overstates it | low | Run history; `run.mjs` clears `runs/` per invocation | patch (disclose) |
| 5 | "Same font-shift pattern" is wrong: the superseded set had Homepage shifts (`/` 2/5, ≤ 0.0019) and `/en/work/…` 5/5 | low | Run history vs the final-set table | patch |
| 6 | Final verification commands and results are not recorded | low | CLAUDE.md "Record verification once" | patch (recorded after the final rerun) |
| 7 | No proposal for the NFR-PERF-1 mobile lab profile (R46, OQ-3), which the Intent says waits on SP-F2; no AC or task asks for it | medium | Intent Problem; ACs and Tasks omit it | intent_gap: put to the Owner at Owner Review; no revert, because resolving it only adds a section and cannot change a measurement. Resolved 2026-11-28: Owner Decision 3 records the profile as proposed, with OQ-3 open |
| 8a | `fail()` inside `main()`'s `try` exits without `stop()`, leaving the static host on 3401 | low | `run.mjs` `fail()` calls `process.exit(1)` | rejected: only after a visible fidelity failure in a disposable harness, and a code fix would desync the harness from `results.json`; Reproduce gets a cleanup note |
| 8b | The 180 s timeout SIGKILLs only `pnpm dlx`, which can orphan Lighthouse and Chrome | low | `lighthouseAsync` | rejected: the timeout never fired, and the fix adds process-group handling; Reproduce gets a cleanup note |
| 9 | No Owner Learning Summary, unlike the SP-F3 (6.3) precedent | low | DoD item 11; SP-F3 plan | patch |

## Verification

**Commands:**
- `pnpm build:contracts && pnpm --filter @portfolio/site build && pnpm check:bundle` -- expected: the export is built, the check passes and the analyzer data is written.
- `node <harness>/run.mjs && node <harness>/report.mjs` -- expected: the fidelity check passes, there are 5 cold runs per URL, and `results.json` is written. Failures are recorded, not suppressed.
- `git status --short apps packages e2e tooling playwright.config.ts package.json pnpm-lock.yaml` -- expected: empty.
- `pnpm format:check && pnpm lint` -- expected: pass.

## Owner Learning Summary

*AI-generated learning material (definition-of-done.md). It is not Owner-authored and does not block `done`.*

1. **What was done.** No product code. A disposable harness in `evidence/sp-f2-harness/` plus the evidence record `evidence/sp-f2-js-baseline.md`:
   - **`proxy.mjs`:** a gzip-6 reverse proxy (Node built-ins) in front of the unchanged option-B static host, so Lighthouse sees compressed bytes without changing the host.
   - **`run.mjs`:**
     - asserts the pinned versions and that the product paths equal `cbd53e5`;
     - checks proxy fidelity on 21 paths;
     - runs 25 cold Lighthouse runs into the gitignored `runs/`.
   - **`report.mjs`:** trims the raw reports into the committed `results.json`, with the metrics, the JS inventory in three size classes, the offline compression table, the attribution and the fonts.
2. **How it works.**
   - **Lighthouse `simulate` (Lantern):** it loads the page once, unthrottled, records the network and the main-thread trace, then replays them in a model with 150 ms RTT, ~1.6 Mbit/s and a 4× slower CPU. FCP, LCP, Speed Index, TTI and TBT come from that model. CLS and request timings are observed. Main-thread time is the observed time × 4.
   - **Cold runs:** chrome-launcher starts a fresh Chrome with a new temporary profile per run. Every request having a non-zero wire transfer, and `/` never redirecting to `/uk/`, prove there was no cache and no stored `locale`.
   - **Attribution:** Next's Turbopack analyzer lists every browser chunk and the modules (with raw sizes) inside it. The repo's `moduleOrigin()` turns a module path into an origin (`next`, `apps/site/`, …). A chunk's bytes on the wire are then split by its origins' raw share.
3. **Why this approach.**
   - **A proxy, not a changed host:** the host stays the same code the e2e suite uses. The proxy only adds compression, and the fidelity check proves it changes nothing else (status, CSP, `cache-control`, `content-type`, `location`, body).
   - **Three size classes:** raw, wire and offline-compressed bytes answer different questions. Mixing them, for example adding gzip-6 estimates to wire bytes, would make the budget meaningless.
   - **Framework baseline from the real export, not an empty app:** it measures what this site actually ships (Owner Decision 3).
   - **The approved budget uses offline gzip-6** (160,835 B) rather than the Design Notes transferred basis (162,389 B). The Owner chose it on 2026-11-28 because it is a reproducible build-artifact measurement that does not depend on HTTP headers or host compression. A later CI gate could compute it from the build alone, with no browser or host.
4. **Important details and pitfalls.**
   - **Compression is not additive.** Per-module compressed sizes do not sum to a chunk's compressed size. That is why attribution is per chunk and labelled approximate.
   - **`noModule`:** HTML lists 7 scripts but Chromium loads 6. The 7th is a legacy polyfill that modern browsers skip. Any budget must exclude `noModule` or it will count ~39 KiB (estimated gzip-6) that no modern visitor downloads.
   - **Analyzer vs export:** the analyzer builds the app again and names chunks differently. Mapping by content and size works today only because no chunk mixes framework and app code.
   - **The framework is ≈ 99.5 % of JS (approximate).** A Next or React upgrade moves the baseline more than any feature. Re-derive the baseline on upgrades.
   - **Harness pitfall:** a synchronous `spawnSync` of Lighthouse froze the in-process proxy, because both share one event loop. Long-running children next to an in-process server must be spawned asynchronously.
   - **Findings reported to the Owner** (favicon assigned to Story 6.9 on 2026-11-28; font CLS: no change):
     - `/favicon.ico` 404 console error. It falls outside SP-F3's D2 exemption.
     - Intermittent font-swap CLS ≤ 0.0574, mainly on the Project page. Preloading Fira Sans would add no bytes on these pages, because all 4 faces already load. Its cost is priority contention.
5. **Verification and what remains unverified.**
   - **Verified (LOCAL lab):**
     - 25/25 clean runs and proxy fidelity pass;
     - NFR-PERF-1 medians within target on `/`, `/en/`, `/uk/` and both Project pages;
     - NFR-PERF-3 pass (`pnpm check:bundle`);
     - product-path `git status` empty;
     - `pnpm format:check` and `pnpm lint` pass.
   - **Unverified:**
     - host-delivered compression, HTTP version and CSP (4.4, 9.17, 9.13);
     - real mid-range devices;
     - Case Study, Public ADR and Light theme (Launch scope);
     - other engines.
   - **Owner verdict (2026-11-28):** accepted with the documented limitations. Launch JS budget approved at ≤ 160,835 B offline gzip-6. Lab profile recorded as proposed (OQ-3 open). Favicon assigned to Story 6.9. Effort not reported.
