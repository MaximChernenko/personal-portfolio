---
title: 'SP-F2: what are the initial JS and lab metrics of the MVP public pages?'
type: 'chore'
ticket: '8'
created: '2026-11-28'
status: 'done'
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
- [x] **Git** -- check the closure diff fingerprint, create the branch from `main`, and commit the two 6.7 closure files first as `docs(bmad)`, on the Owner's request -- CLAUDE.md Branches rule.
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

- **Completion (2026-11-28):**
  - **PR #38** (`story/6-8-sp-f2-initial-js-and-lab-metrics`): two commits.
    - `ee9033c6957790d8050e5f87023f7b9fb263d448` is the Story 6.7 closure. Its staged and committed diff both hash to SHA-256 `dd91aeda067f66d30c920a5a6ab255dd6ceeafe00cc0a11dfafb36d29635c990`, with blobs `0220d60` and `ceb5196`.
    - `dd73083e26ac5894b6d0ba25b2e909927c1d8f96` is this spike: the plan, the evidence, the harness and `results.json`.
    - Both commits passed the gitleaks pre-commit scan. A gitleaks scan over both found no leaks.
    - No production, dependency, fixture or CI file and no raw report was committed.
    - The PR run `46191275942` (`pull_request`, head `dd73083`) passed all seven jobs: Checks, Tokens, Browser and accessibility, Integration (PostgreSQL 18), Integration (PostgreSQL 17), Dependency audit and public bundle, and Secret scan.
  - **Review:** the bmad-build review is in the Review Triage Log: quick lens, 9 reported findings triaged as 10 rows (7 patched, 2 rejected, 1 intent gap resolved by the Owner), no loopback. GitHub holds no review objects for PR #38, so this plan is the record.
  - **Merge:** the Owner approved it.
    - Before merging, the head `dd73083`, all seven PR checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed, and the merge was pinned to that head.
    - It merged on 2026-11-28 at 21:31:41 UTC as merge commit `85844ac7f626d8d9b35b0f578cbbfd4756a2269a`, with subject `docs(bmad): merge spike 6.8 sp-f2 js baseline and lab metrics (#38)`.
    - Its parents are `cbd53e5a6156b32685f46ab3486813d73cd4013a` and `dd73083e26ac5894b6d0ba25b2e909927c1d8f96`. The merge tree equals the head tree (`378d792`).
  - **`main`:** the `push` run `46192042859` on `85844ac` passed all seven jobs. Local `main` equals `origin/main`.
  - **Branch protection:** `main` reports `protected: false`, so no protection property is claimed.
  - **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
  - **Applied at Done (Owner):**
    - the epic Notes Decision line and Gates line;
    - the narrow AD-17 / SP-F2 architecture reference update: an AD-17 Results note, the SP-F2 gate row, the gates intro, the Finalization Status line, the Deferred "JS budget number" row and the memlog. The AD-17 Rule and status are unchanged, and no architecture workflow was started.
  - **Spike status:** `done` means the spike's work and the Owner's dated verdict are complete. Preserved as recorded:
    - the accepted LOCAL lab verdict and every measurement limitation: no host or field verification; simulated CPU on fast hardware; approximate attribution; Launch pages and Light theme not measured;
    - the approved Launch-only budget: ≤ 160,835 B offline gzip-6 (framework baseline 135,235 B + 25 KiB), with the framework-upgrade baseline review and no performance CI gate;
    - OQ-3 open, with the profile proposed only;
    - option B as a candidate only: host delivery NOT RUN (4.4, 9.17, 9.13), approval in 2.11;
    - the **V1 `gate_status` stays `pending`**;
    - the favicon follow-up in Story 6.9.
  - **Owner Learning Summary:** present below.
  - **Re-checked 2026-11-28** with `gh pr view 38`, `gh run view 46191275942`, `gh run view 46192042859`, `gh api …/branches/main` and `git log -1 --format='%P %T' 85844ac`.
  - **Owner:** authorized marking Spike 6.8 `done` on this evidence (2026-11-28). This closure is reserved for the first separate `docs(bmad)` commit of the Story 6.9 PR, as the CLAUDE.md Branches rule allows.
  - **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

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

1. **JavaScript attribution.**
   - Next's analyzer lists each browser chunk with the raw size of every module in it, and the repo's `moduleOrigin()` names each module's origin (`next`, `apps/site/`, …).
   - Here ≈ 99.5 % of the initial JS is framework (Next/React). Application code is one 640 B listener (`LocaleChoice`).
   - **Why it's approximate:**
     - compression is not additive, so a mixed chunk's compressed bytes can only be split by raw share;
     - the analyzer's own build names its chunks differently from the export, so the chunks were matched by content and size.
   - It is still tight only because no chunk mixes framework and app code.
   - **Lesson:** the budget's real driver is the framework version, so every Next or React upgrade needs a baseline review.
2. **Compression methodology.** Three size classes answer different questions and are never added together:
   - **measured:** raw bytes on disk (parse and compile cost);
   - **transferred:** what the browser saw on the wire, including headers, and dependent on the host;
   - **estimated:** offline `zlib` gzip-6 / gzip-9 / brotli-11 of a file (reproducible from the build alone).
   - The approved budget uses offline gzip-6, so it doesn't depend on headers or host compression and a later CI check can compute it with no browser. Brotli would save about 15 %, but the host's real encoding is unknown.
   - **Watch for `noModule`:** a 7th script tag (a legacy polyfill) that modern browsers never download must stay out of the count.
3. **Lab versus field.**
   - **Lab tests prove less than they appear to.** Lighthouse `simulate` loads once, unthrottled, then models a slow network and a 4× slower CPU. On an M4 Max, that understates a real mid-range phone. FCP, LCP, TBT, Speed Index and TTI are modelled; CLS is observed.
   - **What lab data is good for:** reproducible comparison with a pinned version and profile, cold runs, medians with spread, and `benchmarkIndex` recorded.
   - **What it can't do:** replace real-host delivery (4.4, 9.17, 9.13) or real-user data (NFR-PERF-2 has no source). That is why the profile is only *proposed* for NFR-PERF-1 and OQ-3 stays open.
4. **Font costs.**
   - **Fonts outweigh the JavaScript.** The four faces are 169.9 KiB transferred, more than the 134.3 KiB of JS, and every page needs all four.
   - **Swap protects LCP but can shift layout.** `font-display: swap` with metric-adjusted fallbacks kept LCP unaffected, but the three non-preloaded faces still cause small, intermittent layout shifts (CLS ≤ 0.0574, below 0.1).
   - **Preloading doesn't add bytes here.** All faces already load, so preloading only changes priority and can compete with the CSS. Fixes are chosen from measurements, not done by reflex.
5. **Performance budgets.**
   - **The budget is derived, not guessed:** a measured framework baseline plus an explicit application allowance (25 KiB), with headroom tracked (25,167 B today).
   - **It records its own terms:** basis, unit (KiB), scope (external initial JS, inline reported separately), attribution limits and a re-baseline trigger, so later checks stay comparable.
   - **It is Launch-only and not yet enforced in CI:** the MVP is not gated on it, and enforcement belongs to NFR-CI-2.
   - **A budget never outranks accessibility or interaction quality** (AD-17).
