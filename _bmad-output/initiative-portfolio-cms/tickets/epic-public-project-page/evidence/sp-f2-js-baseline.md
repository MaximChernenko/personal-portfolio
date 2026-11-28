---
spike: 6.8
title: "SP-F2: what are the initial JS and lab metrics of the MVP public pages?"
status: done (2026-11-28)
run: 2026-11-28 (LOCAL lab only)
verdict: accepted with the documented limitations (Owner, 2026-11-28)
---

# SP-F2 initial JS and lab metrics (6.8)

**Status (2026-11-28): run complete, LOCAL lab evidence only. Owner verdict (2026-11-28): accepted with the documented limitations; Launch JS budget approved on the offline gzip-6 basis ([Owner verdict](#owner-verdict)).** Plan: [`../tickets/spike-sp-f2-what-are-the-initial-js-and-lab-metrics-of-the-mvp-pub-plan.md`](../tickets/spike-sp-f2-what-are-the-initial-js-and-lab-metrics-of-the-mvp-pub-plan.md). Harness: [`sp-f2-harness/`](sp-f2-harness/) (disposable). Data of record: [`sp-f2-harness/results.json`](sp-f2-harness/results.json).

- **Runs:** 25 cold Lighthouse runs (5 URLs × 5), all completed with exit 0, no `runtimeError`, no `runWarnings`, no redirect; every URL has 5 clean runs, so every URL is conclusive.
- **NFR-PERF-1 (LOCAL lab, mobile profile):** every URL's median is within LCP ≤ 2.5 s, CLS ≤ 0.1 and TBT ≤ 200 ms. LCP medians 901.6–903.0 ms, TBT medians 5–8 ms, CLS medians 0–0.0574.
- **Initial external JS, identical on all 5 URLs:** 6 scripts, **137,532 B transferred (134.3 KiB)** on the local gzip-6 wire; 135,668 B (132.5 KiB) estimated gzip-6 body; 458,396 B (447.7 KiB) measured raw.
- **Attribution (approximate, estimate):** framework ≈ 136,789 B transferred (133.6 KiB; ≈ 99.5 % of transferred initial JS, approximate); application ≈ 743 B transferred (approximate), which is the `LocaleChoice` listener alone. `packages/public-ui` contributes CSS only, no browser JS.
- **Hypothesis supported:** the MVP pages sit at the framework baseline; the application adds 0.7 KiB of the 25 KiB candidate allowance.
- **Approved Launch budget (Owner, 2026-11-28; Launch-only, not gating the MVP, no CI gate yet):** initial external JS ≤ **160,835 B estimated gzip-6** (157.1 KiB) per public page, measured offline with gzip level 6 over the build artifacts: framework baseline 135,235 B estimated gzip-6 (approximate) + 25 KiB (25,600 B). Today 135,668 B estimated gzip-6; application 433 B estimated gzip-6 (approximate); headroom 25,167 B. This explicitly supersedes the transferred-byte method of the plan's Design Notes (162,389 B transferred), which stays reported for reference. [Derivation](#baseline-and-budget-derivation).
- **NFR-PERF-3:** pass (the repository's own bundle-composition check on the same analyzer graph: no CMS, editor, admin or server origin).
- **Findings, not fixed:** `/favicon.ico` 404 logs one console error on every run; the three non-preloaded font faces cause small, intermittent layout shifts, mainly on the Project page (CLS up to 0.0574, below 0.1; tiny Homepage shifts ≤ 0.0019 appeared only in the superseded run set). 0 CSP violations.
- **Option B stays a candidate:** host delivery is NOT RUN (4.4, 9.17, 9.13), and approval belongs to 2.11. V1 `gate_status` is unchanged (pending).

## Evidence classes

| Class | Meaning | Used here |
|---|---|---|
| **LOCAL lab** | This machine, Lighthouse simulated throttling, local gzip-6 proxy in front of the option-B static host on `127.0.0.1` | **Every result in this record** |
| **Host-delivered** | Real Cloudflare Pages compression, CDN, HTTP version and CSP headers | **NOT RUN**. Mapped to 4.4, 9.17 and 9.13 |
| **Field** | Real-user data | **No data**: NFR-PERF-2 has no data source |

Nothing here verifies a hosting, compression or security property under definition-of-done "External real-provider gate". Every table below is LOCAL lab.

**Size classes, never mixed** (Owner Decision 7). KB means KiB (1,024 B); raw bytes are always shown.

| Class | Meaning |
|---|---|
| **measured** | Raw bytes on disk: `apps/site/out` for assets; for HTML, the served option-B copy (which carries the meta CSP) unless labelled "export" |
| **transferred** | Lighthouse `transferSize` on the local gzip-6 wire: body plus response headers (about 240–310 B of headers per response). Identical in all 5 runs of every URL |
| **estimated** | Offline `node:zlib` compression of the file: gzip level 6, gzip level 9, brotli quality 11 |

## What ran

| Item | Value |
|---|---|
| Target | The real `apps/site` export at baseline revision `cbd53e5` (6.1–6.7: Homepage shell, Project page, locale routing L1, Language Switch, self-hosted fonts), built from `fixtures/site-export.json` with `pnpm build:contracts && pnpm --filter @portfolio/site build`. Product paths clean and identical to the baseline (asserted by `run.mjs`) |
| Host | `e2e/support/static-host.mjs`, unchanged, on port 3401: option-B copy (meta CSP), V1 host rules (301 slash redirect, nearest-locale 404), `cache-control: no-store`, uncompressed |
| Wire | [`proxy.mjs`](sp-f2-harness/proxy.mjs) on port 3400 (Owner Decision 1): Node built-ins, gzip level 6 for `text/*`, `application/javascript`, `application/json` and `image/svg+xml` bodies when the client accepts gzip; adds `Content-Encoding: gzip` and `Vary: Accept-Encoding`, drops `Content-Length`; status and every other header unchanged. WOFF2 is not recompressed |
| Proxy fidelity | 21 paths (the 5 URLs, every asset of `/en/`, 2 × 301, 4 × 404 including `/favicon.ico`) through the proxy vs the direct host: same status, CSP, `cache-control`, `content-type` and `location`, identical decoded body, gzip exactly where expected. **Pass** (checked before Lighthouse started) |
| URLs | `/`, `/en/`, `/uk/`, `/en/work/fixture-complete-project/`, `/uk/work/fixture-complete-project/` (Owner Decision 4) |
| Runs | 25, sequential, round-robin (run 1 of every URL, then run 2, …), 2026-11-28 20:55:51–20:59:51 UTC |
| Cold state | Each run is a fresh Chrome process launched by Lighthouse's chrome-launcher with a new temporary `--user-data-dir` (observed in the process list as `lighthouse.XXXXXXX.*`), `disableStorageReset: false`, no stored `locale`. Evidence in every run: `/` stayed `/` (no redirect to `/uk/`), and every request had a non-zero wire transfer (no cache hit) |

### Versions and machine

| Item | Value |
|---|---|
| Lighthouse | 13.6.0 (`pnpm dlx lighthouse@13.6.0`, no repo dependency) |
| Chromium | Playwright build `chromium-1254`, Google Chrome for Testing 158.0.8127.18, headless (`--headless=new`), via `CHROME_PATH` |
| Playwright | `@playwright/test` 1.65.0 (provides the browser build only) |
| Node | v26.13.0 (the repository pin in `.nvmrc`, asserted by `run.mjs`) |
| pnpm | 12.18.0 |
| Next.js / React | 16.4.5 / 19.3.1 |
| Machine | Apple M4 Max, 14 cores, 36 GiB, arm64 |
| OS | macOS 27.0 (26A428) |
| Power | AC power, battery 100 % (finishing charge) |

### Lighthouse profile (from each report's `configSettings`, identical in all 25 reports)

CLI: `CHROME_PATH=<chromium-1254> pnpm dlx lighthouse@13.6.0 <url> --only-categories=performance --only-audits=errors-in-console --form-factor=mobile --throttling-method=simulate --output=json --chrome-flags=--headless=new --quiet --output-path=<runs/id.json>`

| Setting | Value |
|---|---|
| `formFactor` | `mobile` |
| `throttlingMethod` | `simulate` |
| `throttling` | `rttMs` 150, `throughputKbps` 1638.4, `requestLatencyMs` 562.5, `downloadThroughputKbps` 1474.56, `uploadThroughputKbps` 675, `cpuSlowdownMultiplier` 4 |
| `screenEmulation` | mobile, 412 × 823, DPR 1.75 |
| `emulatedUserAgent` | Moto G Power (2022), Android 11, Chrome/136 |
| Waits | `maxWaitForFcp` 30,000 ms, `maxWaitForLoad` 45,000 ms, `pauseAfterFcpMs` 1,000, `pauseAfterLoadMs` 1,000, `networkQuietThresholdMs` 1,000, `cpuQuietThresholdMs` 1,000 |
| Storage | `disableStorageReset: false`; `clearStorageTypes`: file_systems, shader_cache, service_workers, cache_storage |
| Filters | `onlyCategories: ["performance"]`, `onlyAudits: ["errors-in-console"]` |
| `benchmarkIndex` | 3,976–4,404 across the 25 runs (per-URL medians 4,064–4,209) |

**Flag added to the plan's list:** `--only-audits=errors-in-console`. With `--only-categories=performance` alone, Lighthouse does not run that audit, which the plan's CSP-and-console row names. Lighthouse takes the union. Trial (not part of the 25 runs): 2 runs on `/en/` at about 20:44 UTC, through the same proxy and an unchanged static host started by hand, one with the flag (50 audits) and one without (49 audits). Both exited 0 and scored 1.00 (LCP 903.9 and 902.6 ms); the performance audit set was the same, plus `errors-in-console`, which has no performance weight. The trial reports are not retained in the repository.

## Results (LOCAL lab, 2026-11-28)

### Every run

Times in ms. "Final URL kept" means `finalDisplayedUrl` equals the requested URL. Console errors are `errors-in-console` items; all of them are the `/favicon.ico` 404.

| URL | Run | Start (UTC) | FCP | LCP | TBT | CLS | SI | TTI | Main thread | Score | `benchmarkIndex` | Final URL kept | Console errors | CSP violations |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| `/` | 1 | 20:55:51 | 902.0 | 902.0 | 7 | 0 | 902.0 | 2010.2 | 249.4 | 1.00 | 4040 | yes | 1 | 0 |
| `/` | 2 | 20:56:39 | 901.6 | 901.6 | 7 | 0 | 901.6 | 2009.7 | 241.0 | 1.00 | 4071.5 | yes | 1 | 0 |
| `/` | 3 | 20:57:27 | 901.5 | 901.5 | 6.5 | 0 | 901.5 | 2009.1 | 275.8 | 1.00 | 4063.5 | yes | 1 | 0 |
| `/` | 4 | 20:58:15 | 901.6 | 901.6 | 9.5 | 0 | 901.6 | 2012.5 | 268.1 | 1.00 | 4016 | yes | 1 | 0 |
| `/` | 5 | 20:59:03 | 901.6 | 901.6 | 8 | 0 | 901.6 | 2010.8 | 279.2 | 1.00 | 4117 | yes | 1 | 0 |
| `/en/` | 1 | 20:56:00 | 901.9 | 901.9 | 6 | 0 | 901.9 | 2009.1 | 241.9 | 1.00 | 4174.5 | yes | 1 | 0 |
| `/en/` | 2 | 20:56:48 | 901.8 | 901.8 | 7 | 0 | 901.8 | 2010.0 | 344.4 | 1.00 | 4163 | yes | 1 | 0 |
| `/en/` | 3 | 20:57:36 | 901.9 | 901.9 | 6 | 0 | 901.9 | 2009.0 | 318.9 | 1.00 | 3977 | yes | 1 | 0 |
| `/en/` | 4 | 20:58:24 | 903.9 | 903.9 | 7.5 | 0 | 903.9 | 2013.3 | 277.5 | 1.00 | 3992 | yes | 1 | 0 |
| `/en/` | 5 | 20:59:12 | 902.2 | 902.2 | 7.5 | 0 | 902.2 | 2011.0 | 240.4 | 1.00 | 4108 | yes | 1 | 0 |
| `/uk/` | 1 | 20:56:10 | 902.3 | 902.3 | 5 | 0 | 902.3 | 2008.5 | 323.9 | 1.00 | 4197.5 | yes | 1 | 0 |
| `/uk/` | 2 | 20:56:58 | 902.4 | 902.4 | 9 | 0 | 902.4 | 2013.0 | 239.0 | 1.00 | 3976 | yes | 1 | 0 |
| `/uk/` | 3 | 20:57:46 | 901.7 | 901.7 | 8 | 0 | 901.7 | 2011.0 | 243.6 | 1.00 | 4074 | yes | 1 | 0 |
| `/uk/` | 4 | 20:58:34 | 902.1 | 902.1 | 4.5 | 0 | 902.1 | 2007.6 | 297.6 | 1.00 | 4039 | yes | 1 | 0 |
| `/uk/` | 5 | 20:59:22 | 902.4 | 902.4 | 4.5 | 0 | 902.4 | 2008.0 | 302.1 | 1.00 | 4136 | yes | 1 | 0 |
| `/en/work/fixture-complete-project/` | 1 | 20:56:19 | 902.8 | 902.8 | 7.5 | 0.0292 | 902.8 | 2011.9 | 243.8 | 1.00 | 4179 | yes | 1 | 0 |
| `/en/work/fixture-complete-project/` | 2 | 20:57:07 | 903.6 | 903.6 | 5 | 0 | 903.6 | 2010.2 | 264.3 | 1.00 | 4153 | yes | 1 | 0 |
| `/en/work/fixture-complete-project/` | 3 | 20:57:55 | 902.2 | 902.2 | 7.5 | 0.0292 | 902.2 | 2011.0 | 239.4 | 1.00 | 4033 | yes | 1 | 0 |
| `/en/work/fixture-complete-project/` | 4 | 20:58:44 | 901.9 | 901.9 | 8 | 0 | 901.9 | 2011.3 | 315.2 | 1.00 | 4176.5 | yes | 1 | 0 |
| `/en/work/fixture-complete-project/` | 5 | 20:59:32 | 902.3 | 902.3 | 6 | 0 | 902.3 | 2009.6 | 276.1 | 1.00 | 4177 | yes | 1 | 0 |
| `/uk/work/fixture-complete-project/` | 1 | 20:56:29 | 903.5 | 903.5 | 11 | 0.0574 | 903.5 | 2016.6 | 254.1 | 1.00 | 3988.5 | yes | 1 | 0 |
| `/uk/work/fixture-complete-project/` | 2 | 20:57:17 | 902.5 | 902.5 | 8 | 0.0574 | 902.5 | 2012.0 | 243.8 | 1.00 | 4187 | yes | 1 | 0 |
| `/uk/work/fixture-complete-project/` | 3 | 20:58:05 | 903.0 | 903.0 | 8 | 0.0574 | 903.0 | 2012.6 | 276.1 | 1.00 | 4233.5 | yes | 1 | 0 |
| `/uk/work/fixture-complete-project/` | 4 | 20:58:53 | 902.6 | 902.6 | 7 | 0.0574 | 902.6 | 2011.0 | 241.2 | 1.00 | 4404 | yes | 1 | 0 |
| `/uk/work/fixture-complete-project/` | 5 | 20:59:41 | 903.2 | 903.2 | 6 | 0 | 903.2 | 2010.6 | 291.4 | 1.00 | 4208.5 | yes | 1 | 0 |

### Medians per URL (min–max over 5 runs)

| URL | LCP (ms) | CLS | TBT (ms) | FCP (ms) | Speed Index (ms) | TTI (ms) | Max potential FID (ms) | Performance score | `benchmarkIndex` |
|---|---|---|---|---|---|---|---|---|---|
| `/` | 901.6 (901.5–902.0) | 0 (0–0) | 7 (6.5–9.5) | 901.6 (901.5–902.0) | 901.6 (901.5–902.0) | 2010.2 (2009.1–2012.5) | 64 (63–69) | 1.00 (1.00–1.00) | 4064 (4016–4117) |
| `/en/` | 901.9 (901.8–903.9) | 0 (0–0) | 7 (6–7.5) | 901.9 (901.8–903.9) | 901.9 (901.8–903.9) | 2010.0 (2009.0–2013.3) | 64 (62–65) | 1.00 (1.00–1.00) | 4108 (3977–4175) |
| `/uk/` | 902.3 (901.7–902.4) | 0 (0–0) | 5 (4.5–9) | 902.3 (901.7–902.4) | 902.3 (901.7–902.4) | 2008.5 (2007.6–2013.0) | 60 (59–68) | 1.00 (1.00–1.00) | 4074 (3976–4198) |
| `/en/work/fixture-complete-project/` | 902.3 (901.9–903.6) | 0 (0–0.0292) | 7.5 (5–8) | 902.3 (901.9–903.6) | 902.3 (901.9–903.6) | 2011.0 (2009.6–2011.9) | 65 (60–66) | 1.00 (1.00–1.00) | 4177 (4033–4179) |
| `/uk/work/fixture-complete-project/` | 903.0 (902.5–903.5) | 0.0574 (0–0.0574) | 8 (6–11) | 903.0 (902.5–903.5) | 903.0 (902.5–903.5) | 2012.0 (2010.6–2016.6) | 66 (62–72) | 1.00 (1.00–1.00) | 4209 (3989–4404) |

- LCP equals FCP on every run: the LCP element is text painted in the first frame (the hero name `CHERNENKO`/`ЧЕРНЕНКО` on the Homepages, the `h1` title on the Project pages), with no images in the fixture.
- The ~0.90 s is set by Lighthouse's simulation of the document plus the two render-blocking stylesheets (`312y3nm89g2q0.css`, 4,261 B transferred; `39ft7z3-cbffj.css`, 2,307 B transferred) at 150 ms RTT, not by JS. The observed (unthrottled) LCP breakdown is TTFB 2.3–2.5 ms and element render delay 42.5–71.4 ms (medians).
- **Scores are reported only** (Owner Decision 7): 1.00 on all 25 runs. No score threshold applies.

### Main-thread cost (medians, min–max; ms)

Lighthouse multiplies observed main-thread time by `cpuSlowdownMultiplier` (4) under simulated throttling (`mainthread-work-breakdown.js` and `bootup-time.js` in Lighthouse 13.6.0), so these are 4× the observed time on this machine.

Groups below are Lighthouse's `mainthread-work-breakdown` groups. "Total" is the median of each run's total, so the group medians do not add up to it. Garbage collection appeared in 2 of 25 runs only (`/en/` 1.3 ms in 1/5, `/uk/` 1.1 ms in 1/5; median 0 everywhere) and has no column.

| URL | Parse HTML | Paint/composite/render |
|---|---|---|
| `/` | 4.2 (4.1–4.3) | 3.2 (3.0–3.4) |
| `/en/` | 4.3 (4.0–4.4) | 3.2 (2.7–4.7) |
| `/uk/` | 4.2 (4.1–4.4) | 3.5 (3.3–3.7) |
| `/en/work/fixture-complete-project/` | 4.3 (4.2–4.4) | 3.9 (3.6–7.0) |
| `/uk/work/fixture-complete-project/` | 4.3 (4.1–4.6) | 7.2 (4.1–7.7) |

| URL | Total | Script evaluation | Script parse/compile | Style & layout | Other | `bootup-time` per script, median total/scripting/parse-compile (runs listed) |
|---|---|---|---|---|---|---|
| `/` | 268.1 (241.0–279.2) | 104.3 (102.9–105.4) | 27.8 (27.3–28.8) | 28.6 (27.8–29.6) | 99.6 (73.3–113.3) | `0fsx9_h_xldei.js` 94.4/79.8/11.1 (4/5); Unattributable 86.5/6.7/0 (5/5); document 66.0/11.5/4.8 (5/5); `2yfaxds_4pkp9.js` 63.3/51.6/9.2 (1/5) |
| `/en/` | 277.5 (240.4–344.4) | 102.1 (100.7–110.9) | 27.5 (27.0–28.1) | 30.3 (27.5–32.6) | 99.9 (72.7–166.4) | document 65.2/9.7/4.3 (5/5); `2yfaxds_4pkp9.js` 64.0/52.0/9.4 (5/5); Unattributable 89.5/7.6/0 (5/5) |
| `/uk/` | 297.6 (239.0–323.9) | 102.6 (100.9–106.2) | 26.6 (26.4–27.8) | 28.3 (27.3–29.6) | 132.3 (71.3–157.5) | Unattributable 123.8/7.0/0 (5/5); `2yfaxds_4pkp9.js` 59.9/49.2/8.6 (5/5); document 62.2/10.9/4.5 (5/5) |
| `/en/work/fixture-complete-project/` | 264.3 (239.4–315.2) | 102.5 (98.1–103.8) | 26.8 (26.5–29.2) | 22.1 (21.5–28.9) | 110.0 (69.8–152.1) | `0fsx9_h_xldei.js` 92.8/78.2/11.4 (2/5); document 64.1/10.3/5.2 (4/5); Unattributable 99.3/6.7/0 (5/5); `2yfaxds_4pkp9.js` 61.9/50.5/8.7 (3/5) |
| `/uk/work/fixture-complete-project/` | 254.1 (241.2–291.4) | 103.8 (99.6–113.5) | 27.9 (26.8–29.5) | 30.6 (23.8–31.3) | 71.8 (68.4–128.6) | `2yfaxds_4pkp9.js` 65.6/53.4/9.4 (5/5); document 66.7/9.5/4.5 (5/5); Unattributable 59.8/5.9/0 (5/5) |

- Script evaluation (~100 ms) and parse/compile (~27 ms) are almost constant across pages: they are the framework's hydration cost. TBT stays at 4.5–11 ms because no task exceeds 50 ms by much under simulation.
- `bootup-time` lists only scripts above its 50 ms threshold, so a script's presence varies by run; the "runs listed" column says how often.

## Initial JS inventory

Every `Script` request of the cold load up to network quiet; the same 6 scripts on all 5 URLs, in every run.

| Script | Origin (approximate) | Measured (B) | Transferred (B) | Estimated gzip-6 (B) | Estimated gzip-9 (B) | Estimated brotli-11 (B) |
|---|---|---|---|---|---|---|
| `0fsx9_h_xldei.js` | framework (`next`) | 229,281 | 72,064 | 71,752 | 71,588 | 61,255 |
| `2yfaxds_4pkp9.js` | framework (`next`, `@swc/helpers`) | 187,343 | 50,327 | 50,016 | 49,866 | 42,015 |
| `3oajxxlyvge4r.js` | framework (`next`, `@swc/helpers`) | 17,168 | 6,356 | 6,045 | 6,044 | 5,320 |
| `turbopack-2u1d16houkiyo.js` | framework (Turbopack runtime, ships with `next`) | 9,974 | 4,215 | 3,905 | 3,905 | 3,484 |
| `1265_-95h13l8.js` | framework (`next`) | 13,990 | 3,827 | 3,517 | 3,511 | 3,134 |
| `1d9km8rjly--h.js` | application (`LocaleChoice`) | 640 | 743 | 433 | 433 | 339 |
| **Total** | | **458,396 (447.7 KiB)** | **137,532 (134.3 KiB)** | **135,668 (132.5 KiB)** | **135,347 (132.2 KiB)** | **115,547 (112.8 KiB)** |

- The 640 B application chunk transfers as 743 B: gzip adds framing and the headers add ~310 B, so on the wire it is larger than raw.
- Brotli-11 would cut the initial JS by an estimated 20,121 B (19.6 KiB, −14.8 %) against gzip-6. The host's real compression is unknown (Host-delivered: NOT RUN).

**Cross-check with the HTML and Next's stats.** Next's `route-bundle-stats.json` lists the same 6 chunks for `/`, `/[locale]`, `/[locale]/404` and `/[locale]/work/[slug]`, `firstLoadUncompressedJsBytes` 458,396, equal to the measured total. Each page's HTML has 7 `<script src>` tags. The 7th, `0cz1d0mv5g_q7.js` (112,594 B measured; 39,627 B estimated gzip-6), carries `noModule`: it is Next's legacy-browser polyfill bundle, which module-capable browsers do not download. Chromium never requested it, and Next's stats leave it out, so the three sources agree once `noModule` is accounted for. This explains the plan's stale-build observation (6 chunks in the stats, 7 tags in the HTML).

### Inline scripts (measured; inside the HTML, reported separately)

| URL | Locale head script | Turbopack `_R_` bootstrap | RSC flight data (`self.__next_f`) | Total inline | Estimated gzip-6 of all inline text | HTML document: measured (served) / transferred |
|---|---|---|---|---|---|---|
| `/` | 247 B (1) | 210 B (1) | 11,388 B (9) | 11,845 B | 2,927 B | 16,748 / 4,653 B |
| `/en/` | — | 210 B (1) | 9,951 B (8) | 10,161 B | 2,678 B | 14,887 / 4,312 B |
| `/uk/` | — | 210 B (1) | 10,245 B (8) | 10,455 B | 2,819 B | 15,475 / 4,469 B |
| `/en/work/fixture-complete-project/` | — | 210 B (1) | 13,870 B (9) | 14,080 B | 3,374 B | 21,117 / 5,220 B |
| `/uk/work/fixture-complete-project/` | — | 210 B (1) | 14,520 B (9) | 14,730 B | 3,729 B | 22,293 / 5,624 B |

Inline scripts travel inside the document, so their wire bytes are not separable from the document's transfer. The RSC flight data repeats the page content for hydration and grows with content; it is 65–68 % of each served HTML file. The served HTML is the option-B copy, 711–819 B larger than the export because of the meta CSP.

**Non-JS fetches.** No RSC `.txt` fetch occurred on any cold load (none to list apart). Besides the scripts and the document, each load fetched 2 stylesheets, 4 fonts and `/favicon.ico` (404).

## Attribution (approximate)

**Basis.** `pnpm check:bundle` runs Next's Turbopack analyzer (`next analyze -o`, then `next analyze export`). `report.mjs` reads that graph through the repository's `parseGraph` and `moduleOrigin` (`tooling/check-public-bundle.mjs`, unchanged) and sums the analyzer's raw part sizes per browser chunk and origin. Framework origins: `next` (including the Turbopack runtime; React, React DOM and Scheduler ship compiled inside `next`), `react`, `react-dom`, `scheduler`, `@swc/helpers`. Application origins: `apps/site/`, `packages/public-ui/`, `clsx`.

**The whole attribution is an estimate.** The analyzer's own build emits different chunk names than the export: only the `noModule` polyfill chunk shares its name. So the export's chunks were mapped to analyzer chunks:
- `1d9km8rjly--h.js` ↔ `3s3mgutwdgfau.js` by content: the only export chunk containing `a[data-language-switch]`, and the only analyzer chunk holding `apps/site/app/locale-choice.tsx`. This mapping is firm.
- The 5 others by nearest raw size, with differences of 23, 43, 89, 446 and 967 B (1,568 B in all).

**Why the estimate is still tight.** No chunk is mixed. Every analyzer browser chunk except the `LocaleChoice` one is 100 % framework origin, so any pairing among them leaves the class totals unchanged. The residual uncertainty is the analyzer-vs-export build difference itself, up to 1,568 B raw (0.3 % of 458,396 B) in chunks the analyzer shows as framework-only.

| Class | Chunks | Raw (analyzer, approximate) | Transferred (approximate) | Estimated gzip-6 (approximate) |
|---|---|---|---|---|
| Framework | 5 | `next` 455,288 B + `@swc/helpers` 986 B | 136,789 B (133.6 KiB) | 135,235 B (132.1 KiB) |
| Application | 1 | `apps/site/` 683 B: `locale-choice.tsx` 674 B and the `locale-head-script.ts` constant 9 B | 743 B (0.7 KiB) | 433 B (0.4 KiB) |
| `packages/public-ui`, `clsx` | 0 | 0 B of JS (`public-ui` reaches the browser as CSS only) | 0 B | 0 B |

**`LocaleChoice`:** 674 B raw module → a 640 B chunk (measured), 743 B transferred, 433 B estimated gzip-6. It is the only application JavaScript on every MVP public page.

## Fonts

Measured only (Owner Decision 7); the font implementation is unchanged.

| Face | File (measured B) | Transferred (B) | Preloaded | Priority | Request start / end (ms, median of `/en/`) |
|---|---|---|---|---|---|
| Fira Sans Extra Condensed 800 | 51,536 | 51,780 | yes (`<link rel="preload" as="font">`) | High | 12.5 / 15.7 |
| Fira Sans 400 | 47,712 | 47,956 | no (discovered in `312y3nm89g2q0.css`) | VeryHigh | 24.4 / 29.1 |
| Fira Sans 600 | 50,700 | 50,944 | no | VeryHigh | 25.6 / 29.5 |
| Martian Mono 500–600 | 23,100 | 23,344 | no | VeryHigh | 25.5 / 29.2 |
| **Total** | **173,048 (169.0 KiB)** | **174,024 (169.9 KiB)** | | | |

- **Every page loads all 4 faces on a cold load.** The font bytes (169.9 KiB transferred) exceed the initial JS (134.3 KiB). WOFF2 is not recompressed on the wire. Total page weight is 326,393–327,705 B transferred.
- **`font-display`:** `swap` on all 4 `@font-face` rules. next/font adds metric-adjusted fallback faces (`size-adjust` 87.31 % display, 102.87 % text, 142.45 % mono). Lighthouse's `font-display-insight` scores 1 with no items on every run.
- **Critical chain:** the longest chain on every run is document → `312y3nm89g2q0.css` → a non-preloaded Fira Sans file (600, or 400 on `/uk/work/…`). The preloaded FSEC 800 starts with the stylesheets, before the CSS-discovered faces.
- **LCP element:** text in the preloaded display face (hero name) on the Homepages, and the Project title `h1` on the Project pages. LCP = FCP everywhere, so the swap did not delay LCP in this profile.
- **Font-caused layout shift.** Lighthouse attributes every shift to "Web font loaded", naming Fira Sans 400, Fira Sans 600 and Martian Mono, the three non-preloaded faces:

| URL | Runs with a shift | CLS when it occurs |
|---|---|---|
| `/`, `/en/`, `/uk/` | 0/5 each | — |
| `/en/work/fixture-complete-project/` | 2/5 | 0.0292 |
| `/uk/work/fixture-complete-project/` | 4/5 | 0.0574 |

  All are below NFR-PERF-1's 0.1. Whether a shift lands inside the measured window depends on when the swap happens relative to first paint, which is why it is intermittent.

## Budget comparison

| Requirement | Target | LOCAL lab result | Outcome |
|---|---|---|---|
| NFR-PERF-1 LCP | ≤ 2.5 s | Medians 901.6–903.0 ms; max of any run 903.9 ms | Within, on all 5 URLs |
| NFR-PERF-1 CLS | ≤ 0.1 | Medians 0–0.0574; max of any run 0.0574 | Within, on all 5 URLs |
| NFR-PERF-1 TBT | ≤ 200 ms | Medians 5–8 ms; max of any run 11 ms | Within, on all 5 URLs |
| NFR-PERF-3 | No CMS, editor or admin-only module in the public bundle | `checkGraph` on the same analyzer graph: 0 violations; browser origins `@swc/helpers`, `apps/site/`, `next`, `packages/public-ui/` over 6 routes; `pnpm check:bundle` passed on this build | **Pass** |
| NFR-PERF-4 / AD-17 candidate | Framework baseline + 25 KB compressed | Application JS 433 B estimated gzip-6 (approximate; ≈ 743 B transferred), against a 25 KiB allowance; total 135,668 B estimated gzip-6, headroom 25,167 B against the approved 160,835 B estimated gzip-6 budget | Within the approved Launch budget (LOCAL lab, not a Launch gate result) |

NFR-PERF-1 is a Launch gate for Homepage, Project, Case Study and Public ADR in both themes and locales. This run covers the Homepage and the Project page, Dark theme only, LOCAL lab only. It is MVP measurement, non-blocking, and records no "passed" gate.

### Baseline and budget derivation

- **Framework baseline** = transferred bytes of the single-origin framework chunks + the framework share of mixed chunks = 136,789 B + 0 B = **136,789 B (133.6 KiB) transferred**. Mixed chunks: none, so the "all mixed as framework vs all as application" range collapses to 136,789–136,789 B. The remaining uncertainty is the analyzer-vs-export build difference above (≤ 1,568 B raw).
- **Same baseline as gzip-6 body** (estimated class, approximate, without response headers): **135,235 B (132.1 KiB)**. This is the basis the Owner approved on 2026-11-28 (option 2 below).
- **Candidate** (AD-17) = baseline + 25 KiB (25,600 B), each on its own basis:
  - transferred basis (Design Notes): 136,789 B transferred + 25,600 B = **162,389 B transferred (158.6 KiB)**; today 137,532 B transferred, headroom 24,857 B;
  - estimated gzip-6 body basis (departure, option 2): 135,235 B estimated + 25,600 B = 160,835 B estimated gzip-6 (157.1 KiB); today 135,668 B estimated gzip-6, headroom 25,167 B.
- The application share (743 B transferred, approximate) is far below 25 KiB, so no adjustment of the candidate is needed.

**Approved Launch JS budget (Owner, 2026-11-28). Launch-only, not gating the MVP. No CI gate is introduced now.**

> Initial external JavaScript per public page (every `Script` request of a cold load; `noModule` excluded; inline scripts reported, not budgeted) ≤ **160,835 B** (157.1 KiB), measured offline as the sum of gzip level 6 over the requested build-artifact files: the Next 16.4.5 / React 19.3.1 framework baseline (135,235 B estimated gzip-6, approximate) + 25 KiB (25,600 B) application allowance. Today: 135,668 B estimated gzip-6, of which 433 B (approximate) is application JS; headroom 25,167 B.

Rules that come with the approval:
- **Method.** Offline gzip-6 over the build artifacts explicitly supersedes the transferred-byte method of the plan's Design Notes for the Launch budget. It is a simpler, reproducible build-artifact measurement, independent of HTTP headers and of the host's compression.
- **Still reported separately, never mixed into the budget:** transferred bytes (137,532 B today), brotli-11 estimates (115,547 B today) and inline script sizes (measured 10,161–14,730 B per page today).
- **Attribution limits stay attached** to the baseline: chunk names differ between the analyzer build and the export, the match is by content for `LocaleChoice` and by size for the rest, and the residual is ≤ 1,568 B raw (see [Attribution](#attribution-approximate)).
- **Baseline review on framework upgrades.** Any Next.js or React upgrade requires an explicit review of the framework baseline, re-measured with this method, before the budget is applied again.

Options presented to the Owner (outcome: option 2 approved, with option 3's upgrade review):
1. **Transferred basis, 162,389 B (the plan's Design Notes derivation; not adopted).** It is what Lighthouse saw on the wire. It includes ~310 B of headers per response and depends on host compression and HTTP version, which only Host-delivered evidence (NOT RUN) can confirm.
2. **Estimated gzip-6 body basis, 160,835 B (a departure from Design Notes; approved 2026-11-28).** Baseline 135,235 B estimated gzip-6 (approximate) + 25 KiB. Rationale: it is the sum of `gzip -6` over the requested files, so CI can compute it offline from the build without a browser or a host; it excludes response headers; and it does not depend on what the host compresses with.
3. **Either, with the baseline re-derived on every Next or React upgrade.** The framework share is ≈ 99.5 % of today's transferred initial JS (approximate), so a framework upgrade moves the baseline more than any application change will. The budget would then be "baseline of the pinned framework + 25 KiB", re-measured with this method.

## Bottlenecks and findings (reported, not fixed)

1. **No bottleneck against NFR-PERF-1** in this profile. LCP is bounded by the HTML plus 2 render-blocking stylesheets under 150 ms simulated RTT, not by JS or fonts.
2. **The JS is the framework.** ≈ 99.5 % of transferred initial JS is Next/React (approximate). App code is one listener: 640 B measured. Shrinking the JS materially would need a framework-level change (for example, no client hydration on static pages), which is out of scope here, and AD-17 forbids trading accessibility or interaction quality for bytes. Recommendation: none now. Watch the application share as epic 17 (theme toggle) and later interactive features land.
3. **`/favicon.ico` 404 → one console error per run** (`errors-in-console` score 0 on all 25 runs). Chromium requests `/favicon.ico` automatically, and the export ships none. SP-F3's D2 exemption covers only the main document's intentional 404, so a console-clean Lighthouse or e2e check on public pages would flag this.
   - Recommendation: add a favicon (or an explicit icon link to a shipped file). Not fixed here.
   - **Owner decision (2026-11-28):** assigned to Story 6.9 Refactor sweep. It follows the existing MC visual identity and needs no separate story.
4. **Font swap layout shift, mainly on the Project page** (CLS 0.0292 EN in 2/5 runs, 0.0574 UK in 4/5; non-preloaded Fira Sans 400/600 and Martian Mono). Tiny Homepage font shifts (≤ 0.0019, `/` in 2/5 runs) appeared only in the superseded run set, and the Project-page counts also differ between the sets, so the pattern is intermittent. It is below 0.1, and the font verdict says to reconsider preloading only on real evidence of a noticeable problem. Recommendation: **no change now**. Re-measure on the final design at Launch, and in Light theme. Options, if it grows toward 0.1:
   - preload the Fira Sans call: the one approved fallback. On the measured pages it adds no bytes, because every cold load already downloads all 4 faces; its cost is request priority and bandwidth contention with the CSS and the preloaded display face. It would add bytes (98,412 B measured, 98,900 B transferred for Fira Sans 400 + 600) only on a future page that would not otherwise use those faces;
   - tune the fallback metrics;
   - `font-display: optional` for body text: visual trade-off, needs Owner approval.
5. **Fonts outweigh JS** (169.9 KiB vs 134.3 KiB) because every page needs all 4 faces, as the font verdict foresaw. That is not a target here: no font budget exists (plan "Never").
6. **CSP:** 0 CSP violations in 25 runs under the option-B copy (LOCAL). This is not a CSP claim: host-delivered CSP is NOT RUN.

## Limitations and remaining uncertainty

- **LOCAL lab only.** The wire is loopback HTTP/1.1 without TLS, behind a gzip-6 proxy; Lighthouse simulates the network and CPU (Lantern) on top. Real Cloudflare Pages compression (possibly brotli), HTTP version, CDN latency and headers are NOT RUN (4.4, 9.17, 9.13).
- **CPU.** Simulated 4× CPU throttling on an Apple M4 Max (`benchmarkIndex` 3,976–4,404) understates a real mid-range phone. Main-thread figures are the observed time × 4, not a device measurement.
- **Observed vs simulated.** FCP, LCP, Speed Index, TTI and TBT are simulated. CLS, the LCP breakdown and the request timings are observed on the unthrottled load.
- **Content.** The fixture has no images, so LCP is text. The Work index, Case Study, Public ADR and Light theme do not exist yet (NFR-PERF-1's Launch scope). Only the Dark theme was measured.
- **Engine.** Headless Chromium 158 only (Playwright build), mobile emulation; no real Android Chrome, Safari or Firefox.
- **Attribution** is an estimate (chunk names differ between the analyzer build and the export), tight as explained above.
- **Inline JS** (RSC flight data 9,951–14,520 B measured per page, 9.7–14.2 KiB) is not in the approved budget (reported separately). It grows with content and would show up in document size and main-thread time instead.
- **Cold first load only.** No warm or repeat view and no navigation between pages.
- **Metric availability (checked 2026-11-28 against `results.json`, no rerun).** Every planned lab metric is present in all 25 runs: FCP, LCP, TBT, CLS, Speed Index, TTI, Max potential FID, the Performance score, the `mainthread-work-breakdown` groups and `bootup-time`. Not available, by the nature of the method:
  - INP and other interaction metrics: Lighthouse navigation mode does not measure them, and Field data does not exist (NFR-PERF-2);
  - the wire bytes of inline scripts, which travel inside the document and cannot be separated from its transfer;
  - `bootup-time` for scripts under Lighthouse's 50 ms threshold, which the audit does not list;
  - Host-delivered transfer, compression and HTTP-version figures (NOT RUN).

## Run history (no discarded reports)

- **Flag trial (about 20:44 UTC):** 2 Lighthouse runs on `/en/`, with and without `--only-audits=errors-in-console`, both exit 0; see [the flag paragraph](#lighthouse-profile-from-each-reports-configsettings-identical-in-all-25-reports). Not part of the 25 runs; reports not retained in the repository.
- **Two attempts produced no report (about 20:46–20:49 UTC; exact stop times not recorded):**
  - the first was an accidental early start of `run.mjs` during development;
  - the second hit a harness defect: `run.mjs` spawned Lighthouse synchronously, which blocked the in-process proxy, and the first run of `/` stalled.
  - Both were stopped before any Lighthouse report was written. The defect was fixed by spawning Lighthouse asynchronously.
- **One complete 25-run set (20:49:31–20:53:31 UTC) is superseded; per-run reports not retained, summary ranges below.** Two harness edits followed it:
  - the power state is recorded without the battery's device identifier;
  - the baseline check compares the product paths with the baseline revision instead of requiring HEAD to equal it, so the closure commit does not block a rerun.
  - Neither edit touches measurement. The set above was rerun on the final harness so that the committed `results.json` matches the committed code.
  - Its raw reports were overwritten by the rerun; these summary values were read before that:
    - identical JS bytes (137,532 B transferred) and 5/5 clean runs per URL;
    - LCP medians 901.8–903.4 ms (range 901.3–905.9), TBT medians 4.5–7.5 ms (range 4.5–10);
    - CLS `/` 0–0.0019 (2/5 runs with a shift), `/en/work/…` 0.0292 (5/5), `/uk/work/…` 0.0574 (3/5); scores 1.00; `benchmarkIndex` 3,804–4,413.
  - It supports the same conclusions. The font-shift pattern differed: the superseded set had Homepage `/` shifts (2/5, ≤ 0.0019) and `/en/work/…` shifts in 5/5 runs, while the final set had 0/5 on the Homepages and 2/5 on `/en/work/…`. The shifts are intermittent.

## Proposed NFR-PERF-1 lab profile (OQ-3)

**Owner decision (2026-11-28):** the Lighthouse mobile profile used here is recorded as the **proposed** reproducible lab profile for NFR-PERF-1 and OQ-3. OQ-3 is not closed by this record, and no real-device equivalence is claimed.

- **Profile:** Lighthouse 13.6.0, `--form-factor=mobile --throttling-method=simulate`, default mobile settings as recorded in [Lighthouse profile](#lighthouse-profile-from-each-reports-configsettings-identical-in-all-25-reports): 150 ms RTT, 1,638.4 Kbps, 4× CPU slowdown, 412 × 823 at DPR 1.75, Moto G Power (2022) user agent. Cold runs, a fresh Chrome profile per run, storage reset on, 5 runs per URL, medians with min–max.
- **Browser:** Playwright's pinned Chromium build (`chromium-1254`, Chrome for Testing 158.0.8127.18), headless, via `CHROME_PATH`.
- **Limitations that stay attached:**
  - Simulated 4× CPU slowdown on fast hardware (Apple M4 Max, `benchmarkIndex` 3,976–4,404) understates a real mid-range phone. Main-thread figures are observed time × 4, not a device measurement.
  - FCP, LCP, Speed Index, TTI and TBT are simulated (Lantern); CLS is observed on the unthrottled load.
  - `benchmarkIndex` must be recorded with every run so results from different machines can be compared.

## Architecture reference note and epic Notes line (applied 2026-11-28, at Done)

On the Owner's Done approval (2026-11-28), the AD-17 note below was applied to the architecture spine as a narrow reference update. It is an AD-17 Results note plus a synced SP-F2 gate row, gates intro, Finalization Status line, Deferred row and memlog. The AD-17 Rule and status are unchanged, and no architecture workflow was started. The epic Notes line was applied to `../epic-public-project-page.md`, with the Gates line updated. The ticket files are not edited. The text as drafted at the verdict:

- **AD-17 (JS budget) reference note:**
  - SP-F2 LOCAL lab (2026-11-28; Lighthouse 13.6.0, mobile, simulated throttling, 5 cold runs × 5 URLs) measured the MVP public pages at 135,668 B estimated gzip-6 of initial external JS (137,532 B transferred on a local gzip-6 wire): ≈ 99.5 % framework (approximate; Next 16.4.5 / React 19.3.1) and 433 B estimated gzip-6 of application JS (approximate; `LocaleChoice`).
  - Launch JS budget (approved by the Owner 2026-11-28): initial external JS ≤ 160,835 B, measured offline as gzip level 6 over the build artifacts = framework baseline 135,235 B estimated gzip-6 (approximate) + 25 KiB. Launch-only, not gating the MVP, no CI gate yet. An explicit baseline review is required after every Next.js or React upgrade. Transferred bytes, brotli estimates and inline script sizes are reported separately.
  - NFR-PERF-1 medians were within target on Homepage and Project page in both locales, Dark theme, LOCAL lab; Case Study, Public ADR and Light theme are still to be measured at Launch. Host-delivered: NOT RUN. The profile used is the proposed NFR-PERF-1 lab profile (OQ-3 open).
- **Epic Notes line (for when the epic is next updated):** "Decision: 2026-11-28, Owner (SP-F2 verdict, Spike 6.8). Accepted with the documented limitations, as LOCAL lab evidence only (no real-host or field verification). LOCAL lab: 25/25 clean cold runs; NFR-PERF-1 medians within target on `/`, `/en/`, `/uk/` and both Project pages (LCP ≈ 0.90 s, TBT ≤ 8 ms, CLS ≤ 0.0574); initial JS 135,668 B estimated gzip-6 (137,532 B transferred), ≈ 99.5 % framework (approximate), `LocaleChoice` 433 B estimated gzip-6 (approximate). Launch JS budget approved: ≤ 160,835 B offline gzip-6 (framework baseline 135,235 B + 25 KiB), Launch-only, no CI gate yet, baseline review on Next/React upgrades. Lab profile proposed for NFR-PERF-1 (OQ-3 open). Findings: `/favicon.ico` 404 → Story 6.9; intermittent font-swap CLS below 0.1, no change. Evidence: `evidence/sp-f2-js-baseline.md`."

## Follow-up mapping and downstream implications (existing tickets only)

| Item | Where |
|---|---|
| Launch JS budget enforcement and multi-run performance-regression checks | NFR-CI-2 / epic 19's performance gate (Launch). No CI gate now (Owner, 2026-11-28); a later gate uses the approved offline gzip-6 method |
| Framework baseline review | Required with any Next.js or React upgrade, before the budget is applied again |
| Narrow architecture reference update recording the approved budget | Applied 2026-11-28 at Done: AD-17 Results note, SP-F2 gate row and Deferred row; the AD-17 Rule and status unchanged |
| NFR-PERF-1 lab profile | Proposed above; OQ-3 stays open until the Owner closes it |
| NFR-PERF-1 on Case Study, Public ADR, Light theme | Launch measurement (R46, R73) |
| Theme toggle JS within the budget | Epic 17 |
| Host compression, HTTP version, CSP as served | **4.4**, **9.17**, **9.13** (NOT RUN here); CSP approval in **2.11**. Option B stays a candidate; V1 `gate_status` stays pending |
| `/favicon.ico` | **Story 6.9 Refactor sweep** (Owner, 2026-11-28), following the existing MC visual identity; no separate story. The 6.9 ticket file is not edited here |
| Fonts, framework, dependencies | No change required (Owner, 2026-11-28) |

## Reproduce

From the repository root, with Node 26.13.0 (`.nvmrc`) and the `chromium-1254` Playwright build installed:

```sh
H=_bmad-output/initiative-portfolio-cms/tickets/epic-public-project-page/evidence/sp-f2-harness
pnpm install                                   # fresh checkout only
pnpm build:contracts && pnpm --filter @portfolio/site build && pnpm check:bundle
node "$H/run.mjs"                              # asserts versions and baseline, fidelity check, 25 runs into runs/
node "$H/report.mjs"                           # writes results.json
git status --short apps packages e2e tooling playwright.config.ts package.json pnpm-lock.yaml   # expected: empty
```

**Cleanup before a rerun:** if `run.mjs` stops on a fidelity failure, the static host it started stays on port 3401. Its 180 s per-run timeout kills only the `pnpm dlx` process, so a stuck Lighthouse or Chrome for Testing process may survive. Kill them before rerunning (for example `pkill -f e2e/support/static-host.mjs`, `pkill -f lighthouse/cli`, then check `ps` for leftover Chrome for Testing processes with a `lighthouse.` profile).

`run.mjs` refuses to start if a pinned version differs, if a product path differs from `cbd53e5` or is dirty, or if port 3400 or 3401 is busy. It needs network access once, for `pnpm dlx lighthouse@13.6.0`. The raw reports, logs and the option-B host copy (`runs/`, `host/`) are gitignored. A rerun overwrites `results.json`: compare with `git diff`, and restore the committed file rather than replace the evidence of record.

## Effort

Cap: 4 h of Owner effort. **Owner effort used: not reported.** Only hours the Owner reports are recorded.

## Owner verdict

- **Date:** 2026-11-28
- **Verdict:** **accepted with the documented limitations.**
- **Owner Decisions:**
  1. **Evidence scope.** The spike results are approved as LOCAL lab evidence. No real-host or field performance verification is claimed.
  2. **Launch JS budget.** Approved: initial external JS ≤ **160,835 B**, measured offline with gzip level 6 (framework baseline 135,235 B + 25 KiB = 25,600 B application allowance; current application footprint 433 B; headroom 25,167 B). Launch-only. This explicitly supersedes the transferred-byte method for the Launch budget. Transferred bytes, brotli estimates and inline script sizes stay reported separately. The attribution limitations are documented, and an explicit baseline review is required after Next.js or React upgrades. No CI gate is introduced now.
  3. **Lab profile.** The Lighthouse mobile profile used here is recorded as the proposed reproducible lab profile for NFR-PERF-1 and OQ-3, with its hardware and simulated-throttling limitations. OQ-3 is not closed, and real-device equivalence is not claimed.
  4. **Favicon.** The missing favicon is assigned to Story 6.9 Refactor sweep. It follows the existing MC visual identity and needs no separate story.
  5. **Effort.** Not reported.
- **No production change required:** no font optimization, framework change, dependency change or other production modification.
- **Unchanged at the verdict:** AD-17 stayed unchanged (the approved budget was recorded above for a narrow architecture reference update, applied at Done; see below). Option B stays a candidate (host delivery NOT RUN; approval in 2.11). V1 `gate_status` stays pending. The epic and the ticket files are not edited by this spike.
- **Preserved:** `results.json` and the Run history above are unchanged by the verdict.
- **Spike status:** `done` on 2026-11-28, with the Owner's authorization (definition-of-done item 9).
  - PR #38 merged as `85844ac`, and CI passed on the PR (run `46191275942`) and on `main` (run `46192042859`). The plan's Completion block holds the evidence.
  - At Done, the AD-17 reference note and the epic Notes line above were applied.
  - The verdict, limitations, decisions and measurements above are unchanged. OQ-3 stays open, option B stays a candidate, V1 stays pending, and no performance CI gate is added.
