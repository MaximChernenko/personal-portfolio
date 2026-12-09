---
type: epic
title: "Publishing and hosting assumptions proven or reopened"
parent: initiative-portfolio-cms
covers: []
after: []
refined: true
status: done
risk: high
---

# Publishing and hosting assumptions proven or reopened

## Description

Timeboxed, disposable validation on real candidate hosts (re-sliced 2026-11-07, Owner-approved Simplification C): V1 host capabilities (two candidate stacks, progressive elimination, ~12 h cap; absorbs SP-2 release isolation, SP-F1 CSP delivery and the managed PostgreSQL backup window) -> V2 publish→visible, ordering, failure and removal on a throwaway `site-sync` prototype on the V1-passing host (~10 h, at least 20 runs, the OQ-2 gate verdict for PRD-H6), with V3 = SP-A1 proxy trust + SP-A2 Argon2id cost (~4 h) in parallel -> the host decision record presented for Owner approval (~2 h). Ends with evidence records and AD-1/10/11/12/14/17/20/21/23 confirmed or explicitly reopened. De-risks R20, R22, R30, R32, R44, R52, R54, R61.

## Outcome

The Owner knows, from recorded evidence on real hosts, whether a host can carry durable publication with normal capabilities (atomic deploy, historical-URL protection, removal, takedown, latency, catch-up), and has a staging host decision to approve.

## Requirements

- R1 (architecture Validation Gates V1; AD-12 host requirements, AD-17, AD-21, AD-23; parents R44, R54, R61): two candidate stacks are judged by progressive elimination on atomic or non-partial production deploy; authenticated staging incl. per-deployment URLs; protected or removable historical and per-deployment URLs; the active deployment's version readable from deployment metadata; standard rollback; practical manual emergency access restriction or takedown; HSTS, noindex and a CSP delivery option that works with real Next.js inline scripts and the head scripts (never automatic `unsafe-inline`); per-locale 404; a managed PostgreSQL backup window meeting <=24 h loss and restore within 24 h; inactivity policies; acceptable expected and worst-case cost. A candidate that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around.
- R2 (Validation Gates V2; AD-10, AD-11, AD-12; parents R52, R30, R32): on the V1-passing candidate with a throwaway site-sync prototype, Publish commit → production serving the version is timed over at least 20 runs with per-step timings (CI scheduling and Verify gates included) and p50/p95 compared with the provisional ~1-minute target, never reported as met before this; lost-dispatch catch-up, duplicate and delayed runs, a forced build failure (old site keeps serving, failure shown), an old run re-run refused by the check, an unreadable production version shown as Not confirmed, Unpublish purge → 404 on public and historical URLs and emergency takedown timing each have a recorded result.
- R10 (Validation Gates V3 = SP-A1, SP-A2; AD-14, AD-23): CMS-origin forwarding preserves Cookie, Origin and Sec-Fetch-* and sets no cache, the client IP cannot be spoofed behind the verified proxy chain, and Argon2id memory and latency are measured on each candidate API host.
- R11 (Validation Gates V1 output; AD-23): the staging host decision record compares only candidates that passed every requirement on latency, expected and worst-case cost, lock-in and operations effort, records each mechanism, whether the host enforces conditional promotion (else the accepted residual race), runtime version gates and fallbacks, and is approved by the Owner before host-specific integration starts.

## Constraints

- Every spike is timeboxed (caps, not estimates). Reaching a timebox without conclusive evidence is recorded as inconclusive or failed with the remaining uncertainty, its impact and options for the Owner; the gate is never marked passed and the timebox never extended automatically (Owner Decision 2026-11-07).
- Progressive elimination: a candidate that fails a rejection criterion (cannot safely restrict old deployment URLs or remove sensitive content) stops its remaining experiments and is rejected, not engineered around; passing V1 alone never selects a host; V2, V3, cost, security, operability and recovery all feed the host decision record; the Owner approves the final choice (AD-12, AD-23).
- `refined: true` on a spike means its plan is approved; evidence status stays pending until the evidence record says otherwise.
- Spike code is disposable unless later reviewed and tested like product code; it never merges into product units by default (architecture Validation Gates).
- A failed exit criterion reopens the named AD explicitly; no host is accepted by weakening a deployment-isolation or removal requirement because it lacks a capability (AD-12, D2).
- P0 cost: candidate staging accounts at about $0/month; free plans that reject work preferred; usage limits configured; no paid production infrastructure (AD-23).
- Evidence is curated and content-free: no secrets, account identifiers, tokens or raw CI logs in the repository (AD-22, implementation-readiness §3).
- Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).
- Proportionate host criteria: each requirement is checked with the smallest test that proves it on the real host; no custom edge routing, private release store, fencing or cleanup infrastructure is built to compensate for a missing capability (Simplification C; AD-11, AD-12).

## Done when

- Every active spike in this epic (V1, V2, V3, host decision record) has a recorded pass/fail verdict with its evidence in `tickets/epic-publishing-hosting-validation/evidence/`.
- Each AD named in the gates (AD-1, AD-10, AD-11, AD-12, AD-14, AD-17, AD-20, AD-21, AD-23) is recorded as confirmed, or as reopened with the failing evidence and the decision ladder step chosen.
- The V2 result is ready for PRD-H6; if p50 or p95 misses the target, the decision ladder (caching → PRD revision → incremental delivery) is presented, never a weaker security or reliability rule. R52 itself is verified only on the product pipeline (epic 9, 9.13).
- The staging host decision record (mechanisms, residual race, costs, fallbacks) is approved by the Owner, which unblocks epic 4.

## Boundaries

- Not here: product publication code (epic 9), the staging environment build (epic 4), the Better Auth go/no-go (epic 3), the production host check (epic 19).
- Shortlist from architecture Deferred: A (Cloudflare static + Cloud Run + Neon + R2), B (Netlify + Render paid + Neon + R2), VPS as fallback candidate.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Validation Gates V1, V2, V3; AD-10, AD-11, AD-12, AD-14, AD-17, AD-21, AD-23; Deferred (hosting shortlist, CSP delivery, host-enforced conditional promotion); Publication sequence
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/implementation-readiness.md, §1 critical path; §2 open items
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §C
- learning — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/learning-explainer.md, Publishing primer

## Notes

- Decision: 2026-12-09, Owner (Simplification 2). Epic closed: V1 (2.1) and V2 (2.2) are done with `gate_status` pending as recorded; V3 (2.9) and the host decision record (2.11) are dropped (same-origin CMS, default hashing, API host chosen in 4.1).
- Decision: 2026-11-07, Owner. Stacks A and B first; the VPS is the fallback only if neither passes the mandatory gates.
- Decision: 2026-11-07, Sofia (reported to the Owner). SP-A1 and SP-A2 live here, not in epic 3, because the hosting decision needs them (AD-23).
- Decision: 2026-11-07, Owner. First entry is SP-2 (highest-priority gate, no prerequisites); evidence goes to evidence/ in this folder.
- Decision: 2026-11-07, Owner (Simplification C; REPLAN by Sofia). Epic re-sliced to V1 (2.1, adapted from SP-2 and absorbing SP-F1), V2 (2.2, adapted from SP-1), V3 (2.9, kept) and the host decision record (2.11, new). Total cap 28 h (was 78 h).
- Dropped: 2026-11-07. SP-3 (2.3), SP-8a (2.4), SP-8b (2.5), SP-9 (2.6), SP-4 (2.7), SP-F1 (2.8) and the separate SP-H1 bake-off (2.10) are removed by the Owner-approved Simplification C; reasons in each ticket's Notes. Dependents repointed: 4.1, 7.2 and 9.16 → 2.11; 4.4 → 2.11; 6.3 → 2.1.
- Decision: 2026-11-07, Sofia (proposed for Owner review). V2 runs on a throwaway prototype on the V1-passing host so the OQ-2 direction is known before epic 9 builds `site-sync`; epic 9's staging verification (9.13) re-runs the same scenario scripts against the product pipeline as its permanent regression suite and is the only place R52 is verified. The scripts are reused, not rewritten, to avoid duplicate verification.
- Decision: 2026-11-07, Sofia (proposed for Owner review). V1 waits on story 1.1 because its CSP comparison needs real Next.js inline scripts; account creation can start earlier.
- Waits on epic-platform-baseline because: the minimal workspace with an apps/site static-export skeleton (1.1), for V1, V2 and V3.
- Decision: 2026-11-26, Owner (V1 verdict, Spike 2.1). Static host selected: **Cloudflare Pages (classic, Direct Upload) with Cloudflare Zero Trust Free**. Netlify Free (default hostname) rejected (host-injected `<head>` comment breaks hydration).
  - VERIFIED on Cloudflare: historical deployment URLs deletable and Access-protected (including historical production); whole-site and path takedown through Access; unmodified HTML; per-locale 404; security headers.
  - **FAILED and accepted:** removal by deployment. Edge asset retention keeps removed files public for up to about 7 days on `pages.dev`, with no purge. This is a recorded deviation from AD-12/AD-23 (initiative Notes).
  - Required safeguards: delete deployments containing revoked content; keep "Restrict previews" on; NDA-safe removal is a mandatory follow-up (9.20, 9.11, epic 16).
  - Deferred: rollback (9.19), CSP option B on the host (4.4, 6.3), step 9 costs (2.11), Neon (11.7), API host (2.9, 2.11).
  - Evidence: `evidence/v1-host-capabilities.md`.
- Decision: 2026-12-03, Owner (V2 refinement, Spike 2.2). V2 is narrowed to the selected Cloudflare Pages host and runs in one private scratch repository with one temporary Pages project, synthetic content and short-lived, narrowly scoped credentials: a bounded exception to V1 Decisions 8 and 9 for this spike only. The V1 verdict and its removal deviation stand; V2 verifies Access only as an access-blocking safeguard. Caps: 10 h Owner effort, 14 calendar days, 450 billed GitHub Actions minutes, $0 Cloudflare. V2 excludes the API dispatch and export fetch, so NFR-PUB-1 compliance stays with 9.13. Approving the scope is not authorization to provision. Story 3.1 is preferred during the unattended window; 2.9 is decided separately.
- Decision: 2026-12-09, Owner (V2 early closure, Spike 2.2). V2 closed with a reduced scope.
  - Latency: 11 of 11 runs succeeded, p50 136.4 s and p95 158.4 s, both over 60.0 s. This is a miss for the measured three-job GitHub Actions configuration, not proof that 60 s is unattainable.
  - GitHub orchestration and tool setup dominate; Cloudflare promotion is fast. GitHub cron is best effort: 11 of 34 slots fired, 30–177 min late.
  - Ladder rung: the PRD revision, decided in the Personal Portfolio Simplification.
  - Not run: the ordering and failure scenarios (AC 3) and the removal and Access test (AC 4). AD-10 and AD-11 behaviour on the host stays unverified.
  - The V1 removal failure and the stale-cache risk stand. The removal safeguards are deferred to the simplification and later implementation, and removal safety is not verified.
  - Evidence: `evidence/v2-publish-visible.md`.
- Gates: V1 run 2026-11-24 to 2026-11-26, Owner verdict 2026-11-26 (static host selected with accepted deviations; full stack not validated; ticket `gate_status` still pending, set by the Owner or Sofia); V2 run 2026-12-04 to 2026-12-09, closed early by the Owner 2026-12-09 (latency miss established; ordering, failure and removal not run; `gate_status` pending); V3; host decision record (not run; see architecture Validation Gates).
