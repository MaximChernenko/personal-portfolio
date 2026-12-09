---
id: 2
type: spike
title: "V2: how long does Publish→visible take, and do ordering, failure and removal behave as designed?"
parent: epic-publishing-hosting-validation
covers: [R2]
after: [1, 1.1]
refined: true
hitl: true
risk: high
gate_status: pending
---

# V2: how long does Publish→visible take, and do ordering, failure and removal behave as designed?

## Description

**Question.** On the selected static host (Cloudflare Pages, Direct Upload, with Cloudflare Zero Trust Free; V1 verdict 2026-11-26), how long does a `site-sync`-shaped GitHub Actions run take from dispatch until the host serves the new content version (p50, p95, success rate)? Do the ordering, failure and removal rules of AD-10 to AD-12 hold, given what V1 already established?

**Hypothesis.** The `site-sync` shape works on this host:

- Decide reads the production version from the host's deployment metadata with a read-only credential.
- A lost dispatch is caught up by a scheduled run, a duplicate is harmless, and the version and ancestry check refuses delayed and re-run old runs.
- A failed build keeps the old site, and an unreadable host gives "Not confirmed".
- After a version without the Project is published and its superseded deployments are deleted, those deployments stop serving. An Access path rule blocks the removed page and its media, including copies still in the edge cache.

Latency is expected to miss about 60 s on hosted runners (an expectation, not evidence). The spike's main output is then the step breakdown that picks the decision-ladder rung.

**Who waits.**

- OQ-2 and PRD-H6, under Owner Decision 2026-12-03:
  - A V2 result over 60 s establishes that the measured configuration and workload miss the latency budget, and it triggers the decision ladder at V2's exit. It does not establish that the requirement is unattainable after optimization.
  - A V2 result within 60 s is partial evidence only. End-to-end NFR-PUB-1 verification and OQ-2 closure then stay with 9.13 (Owner Decision 2026-11-07).
- The host decision record (2.11): mechanisms, the residual race and the latency row.
- Epic 9:
  - 9.16: the version and ancestry check;
  - 9.18: catch-up;
  - 9.11: cleanup and removal;
  - 9.20: takedown timing;
  - 9.13: reuses the scenario scripts as the permanent publication regression suite.

V2 cannot change the host choice unless a hard scenario fails; then it reopens the named AD.

**Human part.** The Owner:

- authorizes provisioning;
- creates the Pages project in the dashboard and turns on "Restrict previews";
- creates and revokes both tokens;
- enters the secrets;
- saves and lifts the Access rule;
- attends the scenario session;
- dates the verdict.

Notes refers back to this list.

**Where the answer goes.**

- Evidence: `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v2-publish-visible.md`, with the scripts in `evidence/v2-harness/`.
- Then the epic's Notes, the host decision record and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox and limits.** Each limit is a cap, not an estimate. Reaching one stops new runs; the evidence collected so far is reported, and the Owner decides. A cap is never extended automatically.

- 10 h of Owner effort.
- 14 calendar days from the first measurement run.
- **450 billed GitHub Actions minutes for the whole spike:** preparation, dry runs, scheduler runs and scenarios. Billed minutes are each job rounded up to a whole minute, summed.
- Cloudflare cost: $0.

**Prerequisites:**

- V1 verdict (2.1), done. Story 1.1, done.
- Before any provisioning:
  - the Owner authorizes the provisioning step itself (refinement approval is not that authorization);
  - the available Actions quota and the $0 spending limit are confirmed and recorded.
- Owner-controlled setup:
  - one private scratch GitHub repository holding a pinned snapshot of `main`;
  - one temporary Pages project created in the dashboard, with "Restrict previews" on;
  - two short-lived Cloudflare tokens, entered by the Owner as repository secrets: deploy (Pages edit) and observe (read-only);
  - the tokens expire no later than 2 days after the calendar cap.

**Workload, pinned for every run:**

- The snapshot commit of `apps/site`, built as a static export.
- Synthetic content from a deterministic generator: 10 Projects in both locales, using the export schema version. The generator produces a content change in every version, plus one directly accessible media file per Project.
- The spike build adds `version.json` (content version, commit).
- The four AD-12 Verify gates run in the build job, timed with their setup:
  - export schema validation;
  - the accessibility baseline;
  - internal-link validation;
  - the scan for anonymized names and Owner-only markers.

  Each is a minimal representative implementation, reusing existing tooling where practical. No full product CI, multi-browser matrix or regression suite.
- Dependency cache on, with a fixed key. No Next.js build cache.
- Node from `.nvmrc`, and pinned pnpm and wrangler versions. The runner image version is recorded per run.

**Experiment:**

1. **Instrument.**
   - T0 is taken immediately before the dispatch call, after the desired version is raised, so scheduling and runner pickup are included.
   - Then: workflow queued and started; each job and step start and end; Verify end; upload; pre-promotion check; promotion.
   - T_visible is the first observation of the new version at the production hostname: `version.json` and one changed page, with a query-string cache-buster, polled at 2 s or finer.
   - Three runs are cross-checked with a local watcher.
2. **Latency window (unattended).** A minimal scheduled job raises the version and dispatches. The calendar rule:
   - runs at least 15 min apart, at most 8 per day, not on the hour;
   - over at least 3 calendar days;
   - in at least 4 six-hour UTC windows, with at least 3 runs each, covering European and US daytime;
   - until 20 successful runs, then 5 runs with the dependency cache disabled.

   An attempt counts as successful when its version is observed within 15 min of T0. Otherwise it is failed (timeout or error), and its recovery latency runs from its T0 to the first observation of an equal or newer version.
3. **Auto-stop.** The scheduler stops by itself on any of these:
   - the 20 successful runs meet the calendar rule and the 5 cache-disabled runs are done;
   - 35 scheduled latency attempts are reached;
   - the calendar cap is reached;
   - the next run could exceed the budget, judged as the cumulative billed minutes plus the largest run so far;
   - cleanup begins (its first step disables the scheduler).

   The token expiry is the last backstop. 35 attempts and 450 minutes are ceilings, not targets.
4. **Scenarios, in one Owner-attended session with the scheduler paused:**
   - Lost dispatch: raise the version without dispatching, and let a temporarily enabled schedule catch it up; record the schedule's delay.
   - Duplicate run for one version.
   - Delayed run overtaken by a newer promotion.
   - Forced build failure.
   - Re-run of an old workflow run after a newer promotion.
   - Invalid observe token (a separate invalid token, so no live credential is revoked).
   - One rollback through the API, then reading the identity from metadata.
   - Record also: whether Direct Upload can upload without promoting, whether the host offers conditional promotion, and the measured window between check and promotion.
5. **Removal and takedown.**
   - Publish a version without one Project, after first making sure its page and media are cached at the edge.
   - Delete the superseded deployments.
   - The Owner saves an Access path rule on the removed page and its media path; a script records the save moment. Lift it the same way.
   - Observe from at least two vantage points, with and without a cache-buster.
6. **Cleanup.** Disable the scheduler, then remove the project and the scratch repository unless the Owner decides otherwise. Revoke both tokens and confirm 401.

**Rules:**

- **Scope.**
  - Bounded exception to V1 Decisions 8 and 9, for this spike only: one scratch repository, one temporary Pages project, synthetic content, narrowly scoped short-lived credentials.
  - No paid features, custom domains, DNS changes, production resources or other external services. No broader token permissions.
- **Owner control.** Credential creation, secret entry, Access policy changes and dashboard actions stay under explicit Owner control. Everything else is scripted.
- **V1 stays as recorded.** The V1 verdict and the accepted removal deviation are preserved:
  - V2 never reopens the host selection;
  - V2 never claims that removal by deployment or purge passes;
  - production-domain purge and verification stay with 9.11, 9.17 and epic 19.
- **Every attempted run stays in the evidence**: failures, dropped triggers, timeouts and incident-related delays. Runs are never silently retried or replaced. A run during a declared GitHub incident is kept and annotated.
- **Reporting.**
  - Success rate, failed attempts and recovery latency are reported separately from the percentiles of successful runs. The 5 cache-disabled runs are reported apart.
  - The measurement resolution is stated.
  - Percentiles use nearest rank. The median comes with its distribution-free 95% interval (6th to 15th of 20 ordered values). p95 is the 19th value, an estimate set by one or two runs, not a bound.
- **V2 is not the product measurement.** V2 measures the hosting mechanism only. It excludes the product API's dispatch path (Publish commit to dispatch) and the export fetch; the harness's own dispatch call is timed from T0. It cannot establish NFR-PUB-1 compliance, and the 1-minute target is never described as achieved or verified. R52 is verified only by 9.13.
- **The harness stays a spike.** It never becomes the production publishing pipeline.
- **Cache policy.** V2 observes and records cache behaviour only; the design and configuration of cache policies belong to 9.11.
- **Access is an access-blocking safeguard.** It is never reported as a cache purge or as proof that content was deleted.
- **Evidence** is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- **Spike code** lives outside the product units. The harness is kept minimal and handed to epic 9 as input, not merged as product code.
- **Verification class.** Criteria 1 to 5 are an external real-provider gate (the evidence names the host, dates and observations). Criterion 6 is a documented manual check (the Owner's dated verdict).
- **Status.** `refined: true` means this plan and its criteria are Owner-approved (re-approved 2026-12-03). It never means the experiment ran, the gate passed or the assumption is verified. Evidence status (2026-12-09): **closed early with reduced scope, gate not passed** (`gate_status: pending`); see the Notes Decision of 2026-12-09.

## Acceptance Criteria

1. **At least 20 successful latency runs meet the calendar rule. Each has T0, per-step timings and T_visible. p50 and p95 are compared with 60.0 s without rounding.**
   - Reported separately: the success rate, every failed attempt and dropped trigger with its cause, recovery latencies, and the 5 cache-disabled runs.
   - Also stated: the resolution, the percentile limits, and the pinned workload and versions.
   - The timing includes the four Verify gates and their setup.

   Verify: `evidence/v2-publish-visible.md`, run table and results section
2. **The step breakdown names the dominating steps, and states how V2's measurement differs from the full product latency: the product API's Publish-to-dispatch path and the export fetch are excluded, while the harness's own dispatch call is inside the timing from T0.**
   - If p50 or p95 exceeds 60.0 s, the decision ladder (caching → PRD revision via PRD-H6 → incremental delivery) is laid out with the rung proposed.
   - Each Verify gate's own time is shown.
   - A result over 60 s is stated as a miss for the measured configuration and workload, not as proof the target is unattainable.
   - A result within 60 s is stated as partial evidence that leaves OQ-2 to 9.13.
   - NFR-PUB-1 is never called met.

   Verify: same file, decision section
3. **Each ordering and failure scenario has a pass/fail result against the outcome stated in the Hypothesis, with what was observed. A forced failure passes only if the old site keeps serving and the run reports the failure.** The scenarios: lost dispatch, duplicate, delayed, forced failure, old-run re-run, unreadable host (the observe step reports "Not confirmed", not failed, and no promotion is based on the unreadable read), and identity after rollback.
   - Also recorded: the version-read mechanism and its read-only permission, whether upload without promotion exists, whether conditional promotion exists, and the residual check-to-promotion window.

   Verify: same file, scenario table and mechanisms section
4. **Removal is verified from outside, from two vantage points, with and without a cache-buster, for the removed page, its media URLs and its historical deployment URLs.**
   - Each observation is classified as blocked by Access, deployment deleted (confirmed through the API), stale cached response, or out of reach (previously downloaded copies).
   - The Access rule's time from save to effect and from lift to effect is recorded against AD-11's 30-minute removal window.
   - The evidence first shows the removed page and media served from the edge cache. It then states whether the Access rule blocked those stale copies: verified, failed or inconclusive.
   - The actual cache headers and behaviour observed are recorded per output type: HTML, `version.json`, static assets and media. No policy is configured.
   - The V1 removal deviation is restated, not re-judged.

   Verify: same file, removal section
5. **Wrap-up and cleanup are recorded.**
   - Cumulative billed Actions minutes stay at or under 450; Cloudflare cost is $0.
   - The scheduler is stopped.
   - Both tokens are revoked (401 confirmed).
   - The temporary resources are removed or kept as the Owner decided.
   - The scenario scripts are stored in `evidence/v2-harness/` for 9.13, and the evidence passes a redaction check.

   Verify: the evidence file's cost and cleanup section and the harness folder listing
6. **The verdict states pass/fail per criterion and never reports "implemented" as "verified".** The Owner has read it, dated it, written the teach-back, and chosen the next ladder rung if needed.

   Verify: the verdict section, with the Owner's dated note

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements R2; Notes, Decision 2026-12-03
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Validation Gates V2; AD-10 (NFR-PUB-1 statements, residual risk); AD-11 (visibility, catch-up, removal, emergency takedown); AD-12 (purge, historical URLs); AD-23 (P0 cost)
- evidence — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-host-capabilities.md, Owner Decision 8, Owner Decision 9, Owner verdict, Required publishing safeguards, Follow-up mapping
- decision — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Notes, Decision 2026-11-26 (Cloudflare selected, AD-12/AD-23 deviation)
- decision — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Notes, Decision 2026-11-07 (V2 validates the hosting mechanism; 9.13 verifies the integrated pipeline)
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §A, §C, §E

## Notes

- **On failure:**
  - A latency miss applies the ladder in order: caching → PRD revision via PRD-H6 → incremental delivery, which reopens AD-10 and AD-12.
  - An ordering or failure miss reopens AD-10 or AD-11.
  - An Access safeguard failure goes to the Owner with 9.20 and epic 16, because the V1 deviation then has no mitigation.
  - Never trade security or reliability for latency (Validation Gates V2).
- **Risk high:** a wrong result misdirects NFR-PUB-1, the `site-sync` design and NDA-safe removal.
- **Check beyond the criteria (high risk):** the 5 runs with the dependency cache disabled show how much of the result depends on caching.
- **Human steps:** as listed under Human part in the Description.
- **Can explain it:** the Owner writes a short teach-back of desired vs observed version and the residual race.
- **Parallel work:**
  - Story 3.1 (SP-A3) is preferred during the unattended window.
  - Story 2.9 is evaluated separately after V2 setup, with its own prerequisites and external-resource approval.
  - Independent product work is not blocked; the scratch repository measures a pinned snapshot.
- Open question: whether a read-only Pages permission exists for the observe token. If not, the Owner decides before provisioning; permissions are never broadened silently.
- Open question: whether the scheduled job can dispatch the workflow with the built-in workflow token, or needs another credential. Another credential needs the Owner's approval.
- Decision: 2026-11-07, Owner (Simplification C). Adapted from SP-1; previous SP-1 plan superseded.
- Decision: 2026-12-03, Owner. The refinement is approved with Q1–Q8 and these clarifications:
  - Q1: the bounded exception to V1 Decisions 8 and 9.
  - Q2: one private scratch repository with a pinned snapshot.
  - Q3: unattended latency runs.
  - Q4: the removal and takedown re-scope. Access is verified as an access-blocking safeguard; the V1 deviation stands.
  - Q5: 10 Projects in both locales.
  - Q6: the 14-day calendar cap alongside the 10 h effort cap.
  - Q7: the API dispatch and export fetch are excluded, so V2 cannot establish NFR-PUB-1.
  - Q8: 3.1 runs during the window, and 2.9 is decided separately.
  - Also: T0 is taken immediately before dispatch; every attempt is kept; the 450 billed Actions minutes budget; $0 on Cloudflare; the auto-stopping scheduler.
  - Approval of the scope is not authorization to provision.
- Decision: 2026-12-03, Owner (ticket-check answers):
  - (1) At most 35 scheduled latency attempts. Scheduling stops once the 20 successful runs meet the calendar rule and the 5 cache-disabled runs are done, or once an attempt, calendar or budget limit is reached. 35 attempts and 450 minutes are ceilings, not targets.
  - (2) All four AD-12 Verify gates run in minimal representative form, timed with their setup. No product CI reproduction, and the harness never becomes the pipeline.
  - (3) Cache headers and behaviour are observed per output type. Policy design and configuration stay with 9.11.
  - (4) The OQ-2 and PRD-H6 clarification is recorded in the initiative Notes.
- Decision: 2026-12-09, Owner. Early closure with reduced scope.
  - The latency window stopped after 11 attempts, all successful: p50 136.4 s, p95 158.4 s, both over 60.0 s. That is enough to establish a miss for the measured configuration.
  - Not run: further latency runs, the cache-disabled runs, the watcher cross-checks, the AC 3 scenarios and the AC 4 removal and Access test.
  - AC status: AC 1 partial; AC 2 met; AC 3 and AC 4 not run; AC 5 and AC 6 met.
  - Ladder rung: the PRD revision, decided in the Personal Portfolio Simplification.
  - The removal safeguards are deferred to that simplification and the implementation after it. The V1 removal failure and the stale-cache risk stand, and removal safety is not verified.
  - All temporary resources were deleted; 71 of 450 billed minutes were used.
  - `gate_status` stays `pending`. Evidence: `evidence/v2-publish-visible.md`.
