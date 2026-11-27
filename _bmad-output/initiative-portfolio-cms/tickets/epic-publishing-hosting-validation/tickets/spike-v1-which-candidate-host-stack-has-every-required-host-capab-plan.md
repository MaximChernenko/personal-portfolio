---
title: 'V1: which candidate host stack has every required host capability?'
type: 'chore'
ticket: '1'
created: '2026-11-24'
status: 'done'
baseline_revision: 'fd7a74e5c51ef715ed53594e0aad6d6875713df5'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** AD-1/10/12/17/20/21/23 are Approved-conditional on V1, and V2, 2.11, epic 4, SP-F3 and epic 9's deploy job all wait on it. No host has been tested on real infrastructure. Gate status: **not run, pending**.

**Approach:** A disposable Next.js 16.4.5 fixture site (every AD-12 output type, throwaway theme and locale head scripts, `/en/` and `/uk/` 404 pages, releases R1/R2/R3) is deployed by CLI to the free static hosts, rejection tests first (ticket steps 1–2). Only survivors get steps 3–7. Neon (shared by both stacks) gets step 8, and step 9 is recorded per stack. Results go to `evidence/v1-host-capabilities.md` with a proposed verdict for the Owner.

## Boundaries & Constraints

**Decisions (Owner, 2026-11-24):**
- **Plan size:** one plan of about 2,900 tokens, kept above the guideline because the matrix is the spike's test list. No split and no new planning artifacts.
- **Q1, payment methods: none.** No card, billing account, paid subscription, trial or usage-based spend. If Cloudflare Access or any other required capability asks for a payment method, stop that provider's setup, record the step NOT RUN, and request a separate Owner Decision. Never substitute a paid service.
- **Q2, Render: DOC only.** No Render deployment in V1. Its capabilities and limits are recorded as DOC rows. Real API-host experiments belong to V3 (2.9).
- **Q3, Cloud Run: DOC only.** No Google Cloud billing account and no deployment in V1. Real API-host evidence belongs to V3.
- **Q4, Cloudflare: Pages first, Workers Static Assets as a conditional fallback.** Workers is considered only if Pages fails the historical-URL or removal gate (steps 1–2), and only when a documented, normal Workers capability addresses that exact failure. It stays inside the 12 h cap. A Workers pass on the failed step inherits no Pages result: every applicable mandatory requirement (steps 1–7) is re-verified on Workers before it counts as a passing static-host candidate.
- **Netlify:** the Free plan's private project visibility counts only when the real permanent deploy URLs (`<deploy-id>--<site>`) are requested unauthenticated on the provider and refused. The documentation alone does not pass the gate.
- **Neon:** record the actual retention, recovery capability, limits and any remaining NFR-REL-3 gap. Neither the 6 h window nor a daily independent dump is assumed to meet the requirements without evidence. No backup system is built in V1.
- **Static-host vs full-stack verdict:** the verdict separates verified static-host results from the full host-stack verdict. Untested API-host requirements are never VERIFIED, no end-to-end stack verification is claimed, and the requirements V3 must verify before final host selection are listed.
- **Three evidence classes:** DOC (provider documentation), LOCAL (harness on this machine) and VERIFIED (real provider). A locally passing CSP does not establish that the host-delivered CSP works.

**Always:**
- The ticket's ACs 1–6, Rules and the 12 h cap stand unchanged. At the cap: inconclusive, never passed, never extended.
- Progressive elimination per static host, in this order: **step 1 → step 2 → stop if either fails** (rejected, no workaround proposed). The first account experiment is Netlify, which needs no payment method; Cloudflare comes next.
- Every result row is labelled **VERIFIED** (request and response observed on the real provider, dated), **LOCAL** (harness result on this machine), **DOC** (provider documentation with URL and read date) or **NOT RUN**. Only VERIFIED rows pass an external-gate requirement (ACs 1–4).
- Mobile-hotspot re-request of one historical URL per host (the ticket's check beyond the ACs).
- Provider default hostnames only (`*.netlify.app`, `*.pages.dev`), with no custom domain or DNS. Custom-domain purge is left to V2 and 9.17, and the evidence says so.
- Tokens are created by the Owner, least-scope, and kept only in a gitignored `.env.local` in the harness. They are never printed, pasted or committed, and are revoked after the verdict. Each external action is announced before it runs.
- Redaction (AD-22): account, team, project, site and deployment IDs, hashes and hostnames become placeholders (`<site>`, `<deploy-R1>`). Record methods, paths, status codes and non-identifying header names and values. No cookies, tokens, raw CI or CLI logs, or screenshots showing identifiers.
- Spike code is committed in `evidence/v1-harness/` (SP-F4a precedent) without `node_modules` or its lockfile, and is marked disposable.

**Never:**
- No paid plan, subscription, trial, payment method or usage-based spend (Q1). No R2, Cloud Run or Render resources (Q2, Q3).
- No custom edge routing, worker, proxy, release store or cleanup script to make up for a missing capability (AD-12, AD-23).
- No automatic `unsafe-inline`. A CSP limitation is presented for Owner approval.
- No change to `apps/*`, `packages/*`, the root lockfile, CI, e2e or the ticket files, and no `gate_status` change. Epic Notes lines are proposed in the evidence; the Owner or Sofia records them.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected / recorded | Failure handling |
|---|---|---|---|
| Historical URL | R2 live; unauthenticated GET on R1's per-deployment URL (local network, then hotspot) | protected by genuine auth, or removed through host API, CLI or dashboard → 401/403/404 | neither → candidate **rejected**, remaining steps skipped |
| Removal | R3 drops one page and one media file | removed paths 404 at production and on historical URLs after protection or removal | still served → **rejected** |
| Manual takedown | Owner restricts one path, then the whole site, in the dashboard | timed. Restriction observed from outside | impractical → **rejected** |
| Partial deploy | repeated GETs during the R2 → R3 promotion | no response mixes R2 and R3 assets (`version.json` and HTML build ID agree) | mix seen → fail |
| Active identity | host deployment API after promotion and after rollback | deployment id and commit metadata match without reading `version.json` | stale or absent → fail (AD-23 rejection criterion) |
| CSP | the three AD-17 options, locally on 3 engines, then through the host's header delivery | zero CSP violations, head scripts run before paint, header delivered byte-identical and within host limits | limitation → presented, no `unsafe-inline` |
| Locale 404 | `/en/x`, `/uk/x`, `/x` | the matching localized 404 body with status 404 | fail |
| Backup | Neon free: write a row, note the time, change it, restore to that point into a branch | observed retention, restore capability and elapsed time recorded against NFR-REL-3 | any gap is recorded as a remaining NFR gap. No dump or backup system is built, and none is assumed to close the gap |
| Payment prompt | a provider asks for a card or billing account during setup | that provider step stops, recorded NOT RUN | separate Owner Decision requested (Q1) |
| Workers fallback | Pages failed step 1 or 2, and a documented Workers capability addresses that exact failure | Workers re-runs steps 1–7 with no inherited Pages results | still failing, or no documented capability → Cloudflare static rejected |

</frozen-after-approval>

## Code Map

- `../spike-v1-…-capab.md`: the ticket (steps 1–9, Rules, ACs 1–6). Read-only.
- `architecture-portfolio-cms.md`: AD-12 (l. 251–268) host requirements and cache policy; AD-17 CSP (l. 359); AD-21 (l. 416); AD-23 (l. 450); Validation Gates V1 (l. 691); Deferred hosting shortlist (l. 715). Read-only.
- `apps/site/next.config.ts:4-7`: `output: "export"` and `trailingSlash: true`. Mirror these in the harness. `apps/site` has no head scripts, no `/uk/`, no localized 404 and no headers, so it can't serve as the fixture directly. Don't modify it.
- `apps/site/out/index.html`: real Next 16.4.5 inline scripts (Turbopack `_R_` bootstrap, `self.__next_f` pushes) and `.txt` RSC payloads. These are the CSP targets.
- `.nvmrc` 26.13.0, `packageManager` pnpm 12.18.0; Next 16.4.5 and React 19.3.1 from `apps/site/package.json`. Pin the same versions.
- `evidence/` under `_bmad-output/` is outside ESLint, Prettier, Vitest and the workspace globs (`eslint.config.mjs:142`, `.prettierignore`). A top-level `spikes/` folder would fail CI lint and format, so the harness doesn't go there.
- Precedents: `epic-platform-baseline/evidence/sp-f4a-harness/` (`--ignore-workspace` install, local `.gitignore`, README marked disposable); `epic-public-project-page/evidence/font-verdict.md` (frontmatter `spike/status/run`, Proposed verdict, Owner verdict).
- `docs/contribution-log.md`: one LR-2 entry after the verdict.

## Tasks & Acceptance

**Execution:**
- [x] Branch `story/2-1-v1-host-capabilities` from `main`; set `baseline_revision`. The first commit is the separate `docs(bmad)` Story 5.9 Completion record (Owner-reserved).
- [x] `evidence/v1-harness/`: standalone Next app with the pinned versions. Routes `/`, `/en/`, `/uk/`, `/en/work/a/`, `/en/work/b/`; inline theme and locale head scripts; sitemap and robots (`force-static`); `version.json`; one media variant and one OG image; per-locale `404.html` files. The `RELEASE=R1|R2|R3` env var changes content and `version.json`, and R3 omits page `b` and the media file. Includes `package.json`, `.gitignore` (lockfile, `out/`, `.env.local`) and `README.md`.
- [x] `evidence/v1-harness/csp/`: a generator for the three options (per-page hash header, early meta CSP, externalized bootstrap) plus Playwright on 3 engines against a local static server, checking for `securitypolicyviolation` events, head-script ordering and no flash. It reports header sizes against host limits. Phase 0, no accounts.
- [x] `evidence/v1-harness/hosts/`: host config only (`_headers`, `_redirects`, `netlify.toml`) and a small probe script that records URL, status, selected headers and `version.json` to redacted JSON.
- [x] Phases 1–4 (Design Notes), executed only after the Owner's go-ahead for each provider. (Netlify steps 1–7; Cloudflare Pages steps 1–2 plus partial 3–7 and Access experiments A–D; Neon step 8 and step 9 deferred by the Owner, Decisions 8 and 9)
- [x] `evidence/v1-host-capabilities.md`: one table per candidate (requirement, check, VERIFIED/LOCAL/DOC/NOT RUN, pass/fail/inconclusive, redacted observation). Plus: elimination section, CSP table (LOCAL and host-delivered columns kept separate), operations and cost table, Render and Cloud Run DOC findings, Neon backup finding with any NFR-REL-3 gap, a **static-host verdict** separate from the **host-stack verdict**, a list of what V3 must verify before final host selection, proposed AD confirmations or reopenings, remaining uncertainty, effort vs cap, a proposed epic Notes line, and an empty **Owner verdict** with a teach-back prompt.
- [x] Revoke tokens; delete or leave free resources per the Owner's call, recorded. (Netlify 2026-11-25; Cloudflare 2026-11-25/26, Owner Decision 9; cleanup complete per the Owner's final check)
- [x] `docs/contribution-log.md` LR-2 entry; Owner Learning Summary in this plan.

**Acceptance Criteria:**
- Given each surviving candidate, when the evidence is read, then every V1 requirement has a VERIFIED or explicitly NOT RUN/DOC row, and only VERIFIED rows pass ACs 1–4.
- Given a rejected candidate, then the elimination section names the failing step, its redacted request and response, and proposes no workaround (AC 2).
- Given Render and Cloud Run are DOC-only, when the verdict is read, then no API-host requirement is VERIFIED, no end-to-end stack verification is claimed, and the V3 requirements are listed.
- Given the finished spike, when `git status` is inspected, then only `_bmad-output/` and `docs/contribution-log.md` have changed, and the gitleaks staged scan is clean.

## Implementation Notes

- **2026-11-24, Owner run scope: Phase 0 only.** This run implements the branch task (already done: `story/2-1-v1-host-capabilities` from `fd7a74e5c51ef715ed53594e0aad6d6875713df5`), the `evidence/v1-harness/` fixture, the `csp/` local experiment, the `hosts/` config and probe script (written, never run against a provider), and an evidence skeleton `evidence/v1-host-capabilities.md` holding the Phase 0 LOCAL CSP results, header-size estimates against DOC host limits, and every provider row as NOT RUN. Out of scope until the Owner approves Phase 1: any account, token, deployment, network call to a provider, Neon, rejection experiment, token revocation, contribution-log LR-2 entry, Owner Learning Summary, `gate_status` change or verdict. No commits. `evidence/` means `../evidence/` (the epic's evidence folder, currently empty). Record Phase 0 Owner effort only as reported by the Owner; none reported yet.
- **2026-11-24, Phase 0 checkpoint.** Harness, `csp/` run (150/150 LOCAL tests, 3 engines) and `hosts/` config and probe exist; the evidence file is a skeleton with every provider row NOT RUN. Stopped at the Owner checkpoint before step-04 review, which runs once the spike's remaining phases are done. Matrix audit: only the CSP row and the locale-404 row have LOCAL coverage; every other row is NOT RUN by the Phase 0 scope, not missing. Fixture byproducts to watch in Phase 1: the export also publishes `/404/` and `/_not-found/` as 200 pages.
- **2026-11-24/25, Phase 1 (Netlify steps 1–2), Owner-approved.**
  - Run directly by the orchestrator, not a subagent, because each dashboard, token and network step needed the Owner.
  - Added `hosts/netlify/run.mjs`, `hosts/watch.mjs` and the pinned `netlify-cli` 27.17.0 devDependency. `probe.mjs` now also refuses to write if any `redactCheck` value survives.
  - Results: N1 and N2 pass, VERIFIED. Whole-site takedown (Disable project) VERIFIED. Firewall block-all could not be saved. Single-path dashboard restriction is not available on Free, and that is the Owner's judgement (evidence N3).
  - The disposable project is left enabled with R3, and the token is left active, both pending the Owner's call.
  - Netlify steps 3–9 and Cloudflare are NOT RUN, awaiting approval. Owner effort: none reported.
- **2026-11-25, Netlify steps 3–7, Owner-approved (Decisions 1–3).**
  - Run by the orchestrator because dashboard steps needed the Owner.
  - Harness additions:
    - CSP spec host mode and `csp/playwright.host.config.ts`.
    - `generate.mjs --rules-404` (opt-in).
    - Probe CSP directive summary.
    - `run.mjs published` and `rollback`.
  - Results: N4–N10 VERIFIED with caveats recorded in the evidence:
    - Rollback re-publishes removed content unless the old deploy is deleted.
    - `commit_ref` is null for CLI deploys.
    - Netlify's own HSTS replaces the configured value on `*.netlify.app`.
    - A and C leave 404 bodies without `script-src`; B covers them.
    - Private staging is Owner-only on Free.
  - **Open Owner decision:** Netlify injects an undocumented HTML comment into production `<head>` that the badge toggle does not remove. It causes React #418 and resets the head-script theme on 3 engines (VERIFIED; cause attributed LOCAL).
  - The project is left all-private with the badge off. Single-path limitation recorded per Owner Decision 1.
- **2026-11-25, Netlify finalized (Owner Decision 4).**
  - Netlify Free on the default `*.netlify.app` hostname is **rejected**: an undocumented host-injected `<head>` comment breaks React hydration on 3 engines and resets the head-script theme. The badge toggle does not remove it.
  - The rejection is scoped to the tested configuration. The N1–N10 capability results are kept as observed. No workaround, product mitigation or custom-domain test.
  - Cleanup:
    - The four obsolete deploys were deleted (API 204; URLs 404).
    - The disposable project is kept with only the published `<deploy-R3-B>`, Private for production and previews (401 verified).
    - The PAT was revoked by the Owner (old token → 401) and removed from `.env.local`.
  - Not run: Cloudflare Pages (next static candidate), Netlify step 9 (moot after rejection), Neon step 8, Render and Cloud Run DOC rows. Gate pending. Owner effort: none reported.
- **2026-11-25, Cloudflare Pages preparation (Owner-authorized: preparation and steps 1–2).**
  - Done without any provider account:
    - DOC research on historical-URL protection, deletion, takedown and Zero Trust Free.
    - `hosts/cloudflare/run.mjs` (wrangler 4.160.1 pinned; explicit git metadata; separate gitignored `hosts/probe-targets-cloudflare.json`).
    - `hosts/html-integrity.mjs` and a `reactErrors` capture in `csp/csp.spec.ts`, as the targeted regression check for Owner Decision 4.
    - Deploy dirs `cloudflare-pages-R{1,2,3}` (option `none`).
  - LOCAL self-test: the clean copy passes 24/24. A newline-wrapped `<head>` comment reproduces #418 and the theme loss on 3 engines. A bare comment does not (a refinement of the Netlify attribution; Decision 4 unchanged).
  - **DOC risk (Q1):** Zero Trust onboarding has a payment-details step that "is still needed" on the Free plan. Whether a card is mandatory is not stated.
  - DOC gaps:
    - Whether the preview access policy covers older production hash URLs.
    - Any Pages takedown other than Access or project deletion.
  - **Stopped before creating any Cloudflare account, token, project or Access application:** Owner authorization requested (evidence, "Cloudflare Pages preparation"). Owner effort: none reported.
- **2026-11-25, Cloudflare Pages provider run (Owner-approved: account, Pages-only token, one Direct Upload project, R1 and R2, public-access and HTML checks; no Zero Trust, no deletion).**
  - Token check passed: active, expires 2026-12-02, 0 projects. The Owner reports no payment details were requested.
  - **Stopped at a material blocker:** wrangler 4.160.1 delegates `pages project create` to Workers ("now part of Cloudflare Workers"). The delegated call failed and nothing was created (VERIFIED: 0 projects).
  - The hidden `--force` flag that reaches classic Pages was not used.
  - Driver guard and `adopt-project` added.
  - Owner decision requested: how to create the classic Pages project, or whether to re-scope. Owner effort: none reported.
- **2026-11-25, Owner Decision 5 and the Priority 1 run.**
  - The Owner created the classic Pages project in the dashboard; it was adopted with 0 deployments and no Git source.
  - R1 and R2 went to production and R2 to a preview, with no delegation.
  - VERIFIED:
    - Every URL is public, including old production `<deploy-R1>` serving R1. Production deployments get no alias; the preview gets a branch alias.
    - C12 HTML integrity: 15/15 byte-identical on 5 URLs; 30/30 browser checks on 3 engines; 0 React errors.
  - Harness fix: preview state key and the `sync` command.
  - C1 open: needs Access or deletion. Stopped at the Zero Trust decision. Owner effort: none reported.
- **2026-11-25, R1 deletion (Owner-approved, R1 only).**
  - API `DELETE` without `force` → 200.
  - `<deploy-R1>` returned 404 "Deployment Not Found" on all 8 paths (page, media, version and unknown paths) for 7 rounds over 93 s, from ≤ 4.8 s after the delete.
  - R2 production, the preview and its alias were unchanged (VERIFIED, primary network).
  - Driver: deleted deployments stay in the probe targets.
  - Hotspot re-request (gateway 172.20.x.x, 20:33–20:34 UTC): identical results. C1 is a pass by removal, VERIFIED on two networks. Access protection is NOT RUN.
- **2026-11-25, Owner Decision 6.**
  - Cloudflare step 1 is accepted, passed by deletion. Deletion of obsolete deployments must be a mandatory publishing-workflow step.
  - Exposure window recorded; ACs unchanged.
  - Authorized next: a Zero Trust Free onboarding attempt (dashboard, with the Owner). Stop at any payment field, and before any Access application or policy.
- **2026-11-25, Zero Trust Free onboarding stopped (Q1).**
  - The checkout requires a payment method: Apple Pay, Google Pay, PayPal or card. It shows $0 due, up to 50 users, and that overage may be billed.
  - The Owner entered nothing.
  - Cloudflare Access is NOT RUN; Pages is **not** rejected on this basis (Owner).
  - C3 (Access takedown) and C7 (private staging) are unverified.
  - No alternative authentication was configured and no resources were created. Awaiting the Owner decision. Owner effort: none reported.
- **2026-11-25, Owner Decision 7.**
  - Zero Trust Free ($0/month, up to 50 users) may be activated with an Owner-entered payment method. This is a scoped Q1 exception: Free plan only, with no paid subscription, add-on, trial or billable service.
  - Pre-confirmation checks: plan, $0/month, $0 due today, nothing else selected.
  - Payment details are never handled by the assistant.
  - After activation: verify the plan and capabilities, then propose (not apply) Access configurations for previews and aliases, historical production URLs, and whole-site or one-path restriction.
  - Stop at the first Owner-dependent configuration step.
  - **Activated (2026-11-25, Owner-reported):** subscription active, Zero Trust Free, $0/month, up to 50 users, no paid services. The payment method was entered by the Owner in Cloudflare only. The post-payment re-check was not relayed before confirmation (recorded).
  - No Access application or policy yet. Next: read-only capability check, then a configuration proposal for approval.
- **2026-11-25, Experiment A (Owner-approved, preview protection only).**
  - Read-only check: Free plan, 0 of 50 seats, Cloudflare IdP, no applications.
  - The Owner enabled "Restrict previews". Cloudflare auto-created a `*.<project>.pages.dev` Access application: 1 policy "Allow Members - Cloudflare Pages", OTP login, 24 h session.
  - VERIFIED (one network), from about 21:08:13 UTC: the preview URL, its alias and the current production deployment URL return 302 to Access login on all 8 paths. `<site>` stays 200 R2.
  - The deleted R1 URL now also returns 302, so deletion is no longer observable unauthenticated; use the API.
  - Not run: authenticated login, B, C, D, second network. No additional deployments or production applications.
- **2026-11-25, Owner review of A, login, hotspot and Experiment B (Owner-approved).**
  - R1 deletion confirmed through the API.
  - Owner OTP login: one option (email OTP); the PIN was accepted and the fixture root loaded (VERIFIED).
  - Hotspot: results identical to the primary network.
  - B: one production redeploy of the byte-identical R2 files (`R2-REDEPLOY`). The previous `<deploy-R2>` became historical and returns 302 to Access on all paths; `<site>` stays 200 R2 (VERIFIED, hotspot).
  - Rollback and removal implications recorded: Access restricts but does not remove, so deletion is still needed for NDA removal.
  - Stopped; C and D need separate approval. Owner effort: none reported.
- **2026-11-25, Experiment C preparation (Owner-authorized, C only).**
  - A and B accepted by the Owner.
  - Baseline: `<site>` 200; all per-deployment URLs 302 (VERIFIED).
  - The DOC procedure (strip the wildcard, then re-enable previews) would briefly unprotect previews, so it is not proposed. An add-destination alternative is proposed pending the Owner's read-only inspection and confirmation. No change made.
- **2026-11-25, Experiment C run (option C1).**
  - The Owner added the bare production hostname as a second destination on the existing application (saved at about 21:34 UTC).
  - `<site>` went 200 → 302 at 21:34:20.4 on every path. The Owner's OTP login reached production.
  - The Owner removed the destination. `<site>` 302 → 200 at 21:40:49.5; the final state matches the baseline.
  - Per-deployment and preview URLs stayed 302 throughout (VERIFIED, primary network).
  - Restore save time reported as 23:41 Kyiv (21:41 UTC, minute precision), with no warnings. That is later than the observed restore (21:40:49.5), so the restore latency is not measurable.
  - Stopped; D, R3 and the remaining checks are not started.
  - Limitations recorded: public window until deletion; canonical, aliased and dashboard deletion and rollback not tested. Owner effort: none reported.

- **2026-11-25, Experiment D and R3 (Owner-authorized).**
  - D: a path destination `en/work/b` on the existing application restricted the page, its sub-paths and RSC payloads, and bypass variants (302). Unrelated paths stayed public; the media needs its own path. Restored at 21:50:01.9, with per-deployment URLs 302 throughout (VERIFIED).
  - R3-A to production at 21:52:53. Existing paths switched once. **Removed `/en/work/b/`, its RSC payload and the media stayed 200 on `<site>` from the edge cache** (`HIT`, `s-maxage=604800`); cache-busted URLs got 404 (VERIFIED).
  - DOC "Asset retention": up to one week per data center; no `pages.dev` purge.
  - **Stopped under the elimination rules: step 2 removal fails.** Owner decision needed on whether Access path restriction counts as "restricted in practice". Steps 3–7 not continued; no workaround applied.
  - Cleanup scope proposed (three R2 deployments), not deleted.
  - Harness: `rollback` command (unused), D and atomic targets in the gitignored `.state/`. Owner effort: none reported.

- **2026-11-26, Owner Decision 8: Cloudflare Pages selected; provider comparison stopped.**
  - Cloudflare Pages with Zero Trust Free is the intended static host, despite the VERIFIED R3 removal-by-deploy failure (edge asset retention up to about 7 days, no `pages.dev` purge). This is recorded as an accepted deviation, not a pass.
  - Accepted: delayed cache expiry for ordinary removals; Access restriction for NDA or emergency removals (not verified against stale assets); mandatory deletion of deployments containing revoked content.
  - Netlify stays rejected. Neon verification deferred; no API host selected. No further provider experiments.
  - Evidence finalized from the recorded data, with no new requests:
    - C1, C3, C7, C8 and C10 pass;
    - C4 passes for paths in both releases, with a stale mix on removed paths;
    - C5 is partial; C9 is option A header only;
    - C6 and C11 NOT RUN.
  - Added: an acceptance-criteria review, the option B CSP recommendation with its Cloudflare gap, proposed AD-12/AD-23/AD-17 notes, an epic Notes line and a cleanup proposal (nothing deleted).
  - Story 2.1 is not `done`; nothing committed. Owner effort: none reported.

- **2026-11-26, Owner Decision 9 and cleanup.**
  - The Owner accepts the final Cloudflare checkpoint and closes the static-host evaluation. Evidence is kept as observed (R3 removal by deploy FAILED; Access against stale assets NOT VERIFIED; untested items NOT RUN).
  - The NDA-safe removal requirement is carried into the future publishing workflow, with nothing implemented now.
  - Cleanup:
    - Pages project deleted through the API (200 at 22:06:33 UTC). The API shows 0 projects; the old hostnames fail TLS or return 522/530 with no fixture content (VERIFIED).
    - `v1-spike` deleted by the Owner; the old token returns 401 (VERIFIED 22:11:05).
    - `.env.local` emptied.
    - Account and Zero Trust Free kept.
    - **Owner final check:** no test Access application or API token remains; account and Zero Trust Free active and unchanged. **Cleanup complete.** How the Pages-created Access application went was not reported (placeholder text).
  - Evidence finalized with an AC reconciliation (satisfied, accepted deviations, cannot-be-passed, minimum follow-up). Story 2.1 not `done`; nothing committed. Owner effort: none reported.

- **2026-11-26, Owner verdict and preparation for Review.**
  - The Owner's dated verdict is recorded in the evidence. Cloudflare Pages with Zero Trust Free is selected; the AD-12/AD-23 deviation is explicit; NDA-safe removal is a mandatory follow-up; rollback, the host CSP, Neon and the API host are deferred to existing tickets (9.19, 4.4, 6.3, 2.11, 11.7, 2.9; removal: 2.2, 9.11, 9.20, 12.7, epic 16).
  - Recorded as dated Decisions in the epic Notes and the initiative Notes, at the Owner's instruction. This supersedes the plan's "Owner or Sofia records them" for this line.
  - Ticket files and `gate_status` are unchanged.
  - Harness README updated; contribution-log LR-2 entry and Owner Learning Summary written. Nothing committed.
  - **Final verification on the final tree (2026-11-26):**
    - `pnpm format:check`, `pnpm lint` and `git diff --check` pass.
    - Local CSP suite (`csp/playwright.config.ts`): 150/150 on 3 engines after the `reactErrors` spec change. Node 24.12.0, not the pinned 26.13.0; the original pinned `results.json` is kept.
    - `gitleaks dir` on all 96 changed or untracked files: no leaks. `gitleaks git --pre-commit --staged`: no leaks (nothing staged).
    - Identifier scan (Cloudflare and Netlify project, site, account and deployment ids, real hostnames, emails): none; only the DOC example `user-example.pages.dev`.
    - No gitignored outputs, lockfile, `node_modules` or `.env*` in the untracked set.

- **2026-11-26, commits (Owner-authorized post-review Git flow).** On `story/2-1-v1-host-capabilities` from `fd7a74e5c51ef715ed53594e0aad6d6875713df5`:
  - Commit 1 (Story 5.9 closure): `5b9f8439dcc9a3be4f42ef94c3de68134e3bb6c9`. Only the 5.9 plan and the 5.9 Completion hunk of `docs/contribution-log.md` were staged, through an intermediate file, `git hash-object -w` and `git update-index --cacheinfo`. The `story-5-9-closure-pending` memory was then deleted.
  - Commit 2 (this spike: evidence, harness, plan, decisions, review fixes, contribution log) follows.
  - Story 2.1 stays `built` and `gate_status` stays `pending` until the PR is merged and the post-merge verification is complete.

**Completion (2026-11-26):**
- **PR #33** (`story/2-1-v1-host-capabilities`; commits `5b9f843` (Story 5.9 closure), `a37d3b1`): PR run `45715024108` on head `a37d3b1aac023b57df7e82d3e14f98b41d9c2baa` passed all seven jobs.
- **Review:** the BMAD Review (quick lens; 10 findings patched, none blocking, no loopback) is in the Review Triage Log. The Owner accepted it and approved the merge after reviewing the final checkpoint. GitHub holds no review objects for PR #33, so this plan is the record.
- **Merge:** approved by the Owner and merged on 2026-11-25 at 22:43:43 UTC as merge commit `f9adece847f70f82aff277980afb44aaadf49726` (parents `fd7a74e5c51ef715ed53594e0aad6d6875713df5`, `a37d3b1aac023b57df7e82d3e14f98b41d9c2baa`; `docs(bmad): merge spike 2.1 v1 host verdict and evidence (#33)`). The merge tree equals the head tree (`1dc3d14`).
- **`main`:** the `push` run `45715684947` on `f9adece` passed all seven jobs.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Spike status:** `done` here means the spike's work and the Owner's dated verdict are complete. **The V1 `gate_status` stays `pending`.** The full hosting stack is not validated, and the following are preserved as recorded:
  - the dated Cloudflare Pages selection (Zero Trust Free);
  - the accepted AD-12/AD-23 deviation (removal by deployment FAILED);
  - the mandatory NDA-safe publishing follow-ups (9.20, 9.11, epic 16);
  - the deferrals (9.19, 4.4, 6.3, 2.11, 11.7, 2.9).
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-26** with `gh pr view 33`, `gh run view 45715024108` and `gh run view 45715684947`, and `git log -1 --format=%P f9adece`.
- **Owner:** authorized marking Story 2.1 `done` on this evidence (2026-11-26). The closure is reserved for the first separate `docs(bmad)` commit of the next authorized story PR, as the CLAUDE.md Branches rule allows.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

Owner-authorized departures from the frozen intent. The intent text itself is unchanged:
- **2026-11-25, Owner Decision 5:** the classic Pages project was created in the dashboard, because wrangler 4.160.1 delegates `pages project create` to Workers. The Workers fallback (Q4) was not triggered.
- **2026-11-25, Owner Decision 7:** a scoped exception to Q1. A payment method was added for Zero Trust Free ($0) only; no paid service.
- **2026-11-26, Owner Decisions 8 and 9 and the verdict:** Cloudflare Pages is selected although step 2 removal by deployment FAILED. The matrix outcome ("still served → rejected") is recorded as an accepted deviation (AD-12/AD-23), not a pass.
  - The remaining steps (rollback, CSP browser runs), Neon step 8 and step 9 are deferred to existing tickets instead of run inside the cap.
  - Epic and initiative Decision lines are recorded directly at the Owner's instruction.

## Review Triage Log

Review 2026-11-26, lens `quick` (one context-free subagent, inspection only). The diff since `fd7a74e5c51ef715ed53594e0aad6d6875713df5` was staged to a temp file, excluding the redacted JSON result data, which gitleaks and the identifier scan checked separately.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | Render/Cloud Run DOC rows absent while the task line is ticked | medium | The evidence API-host section promised DOC rows "until Phase 4"; Phase 4 never ran, and the Owner verdict defers the API host | patch (evidence: rows recorded as not written and deferred to 2.9/2.11; V3 list reworded). The task-tick part is rejected: its fix edits this plan |
| 2 | Stale statements: frontmatter `status`, Phase 5 row, the pre-Access R1 block, C2 "pending", C11 "DOC in preparation", token row, README heading | medium | Each line read and confirmed stale against the verdict, Experiments A–B and the cleanup | patch (frontmatter `status: accepted` per the font-verdict precedent; point-in-time notes; rows updated; heading fixed) |
| 3 | Epic Gates line reads as V1 concluded while `gate_status` stays pending | low | The line was accurate but omitted that `gate_status` is still pending | patch (line states `gate_status` pending, set by the Owner or Sofia) |
| 4 | The evidence's "Epic Notes line" quote differs from the recorded text; the initiative line omitted the step 9 deferral | low | Compared the evidence quote with the epic and initiative files | patch (the evidence points to the recorded lines; the initiative line adds step 9 → 2.11) |
| 5 | Some committed evidence not reproducible from committed harness (Netlify hand-edited targets, inline final-02 script, uncommitted summary aggregation, re-run rows not retained) | low | `writeTargets` drops 204-deleted deploys; `cloudflare-final-02` has `error` keys; no generator for `results-*.json` | patch (provenance notes in the README and evidence; no code change to closed Netlify runs) |
| 6 | Fifth evidence class "Owner observation" | low | Two cleanup-table cells used it | patch (relabelled VERIFIED with "Owner dashboard observation", matching the earlier Zero Trust rows) |
| 7 | Community citations without URLs or read date | low | Bare thread numbers only | patch (URLs and read date added; still marked unverified) |
| 8 | AC 4's staged gitleaks scan not shown | low | Nothing is staged, so the recorded staged scan proves nothing | rejected: its fix edits this plan. The staged scan runs at commit (Lefthook pre-commit) |
| 9 | `csp/serve.mjs` prefix check lets `..%2f` reach a sibling folder | low | Reproduced: `/..%2fcloudflare-pages-R2-REDEPLOY/version.json` was served from `cloudflare-pages-R2` before the fix | patch (separator-aware check). After the fix: 404 for the traversal, 200 and 404 otherwise; local CSP suite 150/150 |
| 10 | Netlify driver usage message omits `published` and `rollback` | low | Line 177 confirmed | patch |

No intent_gap or bad_plan entries, so no loopback (`review_loop_iteration` stays 0). No deferred-work entries.

## Design Notes

**Phases and cap (12 h Owner effort):**
0. Harness and local CSP (no accounts): 2.0 h
1. Rejection steps 1–2: Netlify 1.5 h, then Cloudflare Pages 1.5 h (including account setup). A conditional Workers fallback comes out of the reserve and Cloudflare's phase-2 time, never above the cap.
2. Steps 3–7 on survivors: 1.5 h per host
3. Neon step 8 (free account, no card): 1.0 h
4. Step 9 per stack (runtime, inactivity, cost; Render and Cloud Run DOC only, Q2 and Q3): 1.0 h
5. Evidence and verdict review: 1.5 h

Reserve: 0.5 h. A rejected host's phase-2 time is not reallocated.

**Accounts, in the order they are needed:** none for Phase 0 → Netlify Free (no card) → Cloudflare Free (Pages; Zero Trust Access for steps 1 and 6; stop if a card is requested) → Neon Free. Not created in V1: R2, Google Cloud, Render.

## Owner Learning Summary

> AI-generated learning material, written by Claude (2026-11-26). Not written or approved by the Owner; it does not gate `done`.

**1. What was implemented**
- No product code. A disposable evidence harness in `evidence/v1-harness/`:
  - a standalone Next.js 16.4.5 static-export fixture with releases R1, R2 and R3;
  - a CSP variant generator and a Playwright spec that runs locally or against a host;
  - host drivers for Netlify (CLI and REST) and Cloudflare Pages (wrangler and REST);
  - `probe.mjs`: redacted, unauthenticated GETs;
  - `watch.mjs`: 1 s status-transition timer;
  - `html-integrity.mjs`: byte comparison of served bodies with deployed files.
- The output is `evidence/v1-host-capabilities.md`: per-requirement VERIFIED, LOCAL, DOC or NOT RUN rows, the Owner Decisions 1–9 and the dated verdict.

**2. How it works**
- **Progressive elimination.** Each static host first faces the two rejection tests:
  - Step 1: can an old deployment's permanent URL be protected or removed?
  - Step 2: does removed content disappear, and can the Owner take content down?
  - Only survivors get the remaining checks.
- **Every claim is an observed request and response.** The probe sends no credentials, follows no redirects, and refuses to write if a real hostname or ID survives redaction. Timings come from watchers polling every second, not from human clocks. That mattered twice, when the reported save times did not match the observed transitions.
- **On Cloudflare Pages, each deployment gets a permanent `<hash>.<project>.pages.dev` URL.** It stays public until deleted.
  - "Restrict previews" puts a Cloudflare Access application on `*.<project>.pages.dev`. That wildcard covers every deployment URL (preview and production, current and historical) but not the bare production hostname.
  - Adding the bare hostname, or a path on it, as an extra destination of the same application restricts the whole site or one path. The browser gets a 302 to the Access login, and the Owner gets in with a One-time PIN.

**3. Why this approach**
- Hosting assumptions (atomic deploys, removable history, takedown) are the base of the publishing design (AD-12, AD-23). Proving them on real providers with a throwaway fixture is cheaper than discovering a gap after epic 9 builds `site-sync`.
- The harness mirrors `apps/site`'s export settings but lives under `_bmad-output/`, outside lint, CI and the workspace, so it cannot leak into product code.
- The Owner chose provider-native controls only (no custom proxy or worker), and accepted documented limitations instead of engineering around them.

**4. Important details**
- **CDN caches outlive deployments.** Cloudflare Pages keeps assets in each data center's edge cache for up to a week (documented "Asset retention").
  - After R3 removed a page and an image, production kept serving the old copies (`cf-cache-status: HIT`, `s-maxage=604800`) for every URL already cached, while a cache-busted URL got the correct 404.
  - There is no purge for `pages.dev`. "Deployed without the file" therefore does not mean "unreachable".
  - That is why NDA-safe removal is a mandatory follow-up and why deleting old deployments is a workflow step.
- **Hosts can modify your HTML.** Netlify inserted a comment, with surrounding whitespace, into `<head>`. React 19 treats the extra whitespace text nodes as a hydration mismatch (#418) and re-renders, which wiped the pre-paint theme. A bare comment alone did not trigger it (LOCAL). The byte-comparison check now catches any such change.
- **Access changes what "deleted" looks like.** Behind Access, a deleted deployment and a live one both answer 302, so deletion must be confirmed through the API.
- **CSP with static export.** Next's own inline scripts need per-page hashes. Only the early meta CSP (option B) also covers the localized 404 bodies, because header rules match the request path, not the file served.
- **Vendor drift.** Wrangler now sends `pages project create` to Workers, and classic Pages is reachable only through the dashboard. This is a maintainability signal for the chosen product.

**5. Verification**
- **VERIFIED** (real provider, dated): Netlify N1–N10. Cloudflare C1, C3, C4 (paths in both releases), C5 (after promotion), C7, C8, C9 (option A header), C10 and C12, and Access experiments A–D. The R3 removal failure is also VERIFIED.
- **LOCAL:** 150 CSP tests on 3 engines; the injected-comment attribution.
- **NOT RUN:** Cloudflare rollback, the CSP browser runs and options B and C on the host, step 9, Neon step 8, all API-host requirements, Access non-member rejection, and Access against the stale cached assets.
- Format, lint, gitleaks and the identifier scan pass on the files that would be committed. All Cloudflare and Netlify credentials are revoked (VERIFIED 401).

## Verification

**Commands:**
- `pnpm --dir <harness> build` for R1, R2 and R3 -- expected: three `out/` trees whose `version.json` differ, and R3 without page `b` or the media file.
- `pnpm exec playwright test -c <harness>/csp/playwright.config.ts` -- expected: per-option results recorded; violations recorded, not hidden.
- `pnpm format:check && pnpm lint` -- expected: unchanged and passing (harness ignored).
- `gitleaks git --pre-commit --staged --redact` -- expected: no findings.

**Manual checks:**
- Grep the evidence and harness for account, site and deploy-ID patterns and real hostnames → none.
- The Owner reads the verdict and dates it (ACs 5–6).
