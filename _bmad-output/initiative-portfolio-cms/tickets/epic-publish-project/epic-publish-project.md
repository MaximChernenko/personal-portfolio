---
type: epic
title: "The Owner publishes a Project and it goes Live on staging"
parent: initiative-portfolio-cms
covers: [R4, R29, R30, R31, R36, R52, R53]
after: []
refined: true
risk: high
---

# The Owner publishes a Project and it goes Live on staging

## Description

Durable publication (re-sliced 2026-11-07, Owner-approved Simplification A, B, E): the Publish transaction (revision from W, live pointer and references, slug at first Publish, MVP NDA/Commercial block, content_version) -> the read-only export endpoint (render models from epic 8's builder, live public projection) -> `site-sync` (Decide; build job with Verify gates and the public-safety scan; deploy job with version and ancestry check, atomic promotion and post-promotion verification; clean-up and purge) triggered by dispatch, the lazy check, the hourly run and Retry now, with a 3-retry cap and a 2 h dead-man alert -> derived CMS visibility (Live / updating / Not confirmed / failed + Retry now). Also: cache policy, superseded-deployment protection, version-skew mitigation, the commit-mismatch notice, the failed-release and conventional rollback runbooks, and the non-cuttable manual emergency takedown with its staging drill. Proven by the first-deploy preflight, the NFR-REL-1 drill, the V2 scenarios as a permanent regression suite and latency over 20+ runs against the provisional target.

## Outcome

The Owner publishes a Project and sees it Live on staging, with honest status, durable catch-up when a rebuild fails, and no path for drafts or superseded deployments to become public.

## Requirements

- R1 (parent R4): a published Project has a stable URL in each available Locale; its Slug is assigned from the English title in the first Publish transaction and never changes automatically; non-live URLs return 404.
- R2 (parent R30): Publish commits the revision and clears Pending Changes in one transaction; a rejected Publish changes nothing and states why; the CMS then shows Published, updating public site, and Live with a link only when the observed production version reaches the item; Not confirmed when production is unreadable (never failed); Public site update failed with the reason, the automatic retry and Retry now (no content re-entry); Publish is blocked while unsaved.
- R3 (parent R31, R36): publishing Pending Changes turns them into a new revision and returns Published; a Draft publish creates the first revision; the Publish rows of the transitions table hold.
- R4 (parent R52): Publish commit → production serving the version is measured over at least 20 staging runs of the product pipeline, p50/p95 against the provisional ~1-minute target, never claimed met unless it is; the result goes to PRD-H6.
- R5 (parent R53): published pages stay available with CMS, API and DB stopped (NFR-REL-1 drill).
- R6 (architecture AD-10, replaced 2026-11-07): Publish is one PostgreSQL transaction (If-Match on db_epoch and edit_version; readiness 422; MVP NDA/Commercial block 409; immutable revision from W; live pointer and live references; slug at first Publish; W cleared; edit_version and content_version incremented; live_content_version set); `site_state` and the append-only `site_build` log; one `site-sync` workflow triggered by dispatch, the lazy check, the hourly run and Retry now, duplicates harmless; Decide reads the desired version through the export credential and production metadata from the host API; the build job holds no deploy or DB credential; the deploy job checks version and commit ancestry, promotes atomically and verifies afterwards; the residual check-to-promotion race is recorded and no strict non-regression guarantee is claimed unless the host enforces it.
- R7 (architecture AD-11, replaced 2026-11-07): visibility is derived per item, never stored; at most 3 automatic retries per unchanged version and commit; an external alert after 2 h of unresolved divergence through a dead-man heartbeat; site_build rows completed from CI run status, with no CI write path into the API; the emergency takedown is a documented manual procedure drilled on staging before MVP completion (non-cuttable).
- R8 (architecture AD-12, amended 2026-11-07): public-only builds from the export; Verify gates (export schema, axe baseline, internal links, Anonymized-name and Owner-only-marker scan) before upload; the artifact uploaded only after the scan with 1-day retention; per-output cache policy and purge of removed or changed paths; superseded deployments protected or removed by host configuration, never the active one; staging access, per-deployment and historical URL protection evidenced before any content is published.
- R9 (architecture AD-8, AD-9, AD-15, AD-20, AD-22, AD-24): slug assigned in the Publish transaction (no pending rows); backend 409 for sensitive or Commercial content; the read-only `export` policy and credential (live public projection only; stored hashed, rotated, masked, build job only); the CI hardening checklist enforced in the workflow; the export schema version validated by the build (a mismatch fails safely); conventional code rollback documented (no CMS rollback UI, rollback window or code_release operations); the main pipeline runs `site-sync` only after the API deploy succeeded.
- R10 (architecture AD-13, D5 amended 2026-11-07; parent R29): Preview shows 'CMS commit differs from site commit' when the CMS commit differs from the observed production deployment commit.

## Constraints

- Every floor guarantee (public-only builds, historical deployment protection, durable catch-up with capped retry and alert, best-effort non-regressing promotion with detection, honest visibility status, manual emergency takedown) holds from the first story that publishes content; nothing is stubbed unsafely (Owner Decision; architecture MVP capacity rule).
- Build and deploy jobs split; the host deploy credential lives only in the deploy job running a pinned deploy CLI; no content in CI logs, artifacts or caches (AD-10, AD-22).
- No content is published on staging before story 17's preflight evidence (access protection, per-deployment and historical URL protection, served headers, per-locale 404) is signed off; the first site-sync run, with an empty live set, provides it; no standalone site deploy path exists (Owner Decision 2026-11-07, amended by the Simplification).
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.
- Residual risk: the race between the pre-promotion check and the promotion is accepted for a single Owner and recorded; never claim a strict non-regression guarantee unless the host enforces conditional promotion (AD-10).
- The emergency takedown runbook and its staging drill (story 20) are non-cuttable (AD-11).

## Done when

- Implemented: the Publish transaction (slug, NDA/Commercial block, versions); the export endpoint and credential; `site-sync` (Decide, build with gates and scan, deploy with checks, clean-up and purge); dispatch, lazy check, hourly run, retry cap and dead-man alert; derived visibility and Retry now in the CMS; cache policy and version-skew mitigation; the commit-mismatch notice; the failed-release, conventional-rollback and emergency-takedown runbooks.
- Safety: every floor guarantee holds from the first story that publishes content; no content is published on staging before the preflight (17) is signed off.
- Verified on staging: preflight evidence; NFR-REL-1 drill; the V2 scenario set re-run on the product pipeline as the permanent publication regression suite; at least 20 timed runs with p50/p95 against the provisional target, handed to PRD-H6 and never claimed met unless it is; the emergency takedown drilled; the residual race recorded.
- Teach-back notes exist for the Publish transaction and catch-up, desired vs observed version, the residual race and the export credential's scope.

## Boundaries

- Not here: Unpublish and removal verification (epic 12); the NDA checklist (epic 16); production (epic 19).
- Out by the Simplification (2026-11-07): lane, lease, fencing, reconciler, repair, code_release operations, contract-window check, CMS rollback UI and rollback window; no custom edge routing, automated DNS failover or cleanup infrastructure for takedown.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-8, AD-9, AD-10, AD-11, AD-12, AD-13 (D5), AD-15, AD-20, AD-22, AD-24; Publication sequence; Validation Gates V1, V2, NFR-REL-1 drill; MVP capacity rule (floors)
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §A, §B, §E, §G
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md, Publication visibility and removal statuses

## Notes

- Waits on epic-publishing-hosting-validation because: the Owner-approved host decision record (2.11) for the deploy job, and the V2 result and scenario scripts (2.2) for staging verification.
- Waits on epic-staging-delivery because: the staging pipeline, static host configuration and secret inventory (4.1, 4.3, 4.4, 4.5, 4.6).
- Waits on epic-public-project-page because: the static site build from the export (6.7).
- Waits on epic-cms-editor-preview because: the render-model builder, Pending Changes UI and Preview bar (8.6, 8.7, 8.8).
- Waits on epic-project-content-api because: revision storage and publish readiness (5.5, 5.8); and on epic-platform-baseline because: contracts and browser/a11y gates (1.8, 1.10).
- Gates: V1 (via the host decision record); V2; NFR-REL-1 drill (none has run; see architecture Validation Gates).
- Decision: 2026-11-07, Owner (earlier). Publishing was split into epic 9 and epic 10; superseded below.
- Decision: 2026-11-07, Owner (Simplification A, B, E; REPLAN by Sofia). Epic re-sliced to the durable-publication model: 13 active entries (5, 6, 15, 16, 17, 9, 18, 11, 12, 14, 19, 20, 13). Tracer bullet: 5 → 6 → 15 → 16 → 17 (first Publish reaching a site-sync deployment); the riskiest new parts (16 deploy check, 18 catch-up) come right after.
- Dropped: 2026-11-07. 9.1 (UX-H5/H7 landed in the Owner-approved UX Update); 9.2 (no lane, outbox or transition function; the remaining schema is in 9.5); 9.3 (no code_release operations; the main pipeline calls site-sync from 9.15); 9.4 (no contract-window check; the build validates the export schema version); 9.7 (no OIDC executor identity or lease; dispatch in 9.9, export credential in 9.6); 9.8 (no promote-intent or fencing; 9.16's version and ancestry check); 9.10 (no reconciler; catch-up in 9.18, failure status in 9.9).
- Decision: 2026-11-07, Owner (epic 10 cancelled). Still-required behaviour taken over explicitly: the clean-up guard that never touches the active deployment (from 10.3) in 9.11; conventional rollback and recovery runbooks with guard tests (from 10.4, 10.8) in 9.19; the permanent adversarial suite (from 10.7) becomes the V2 regression suite in 9.13.
- Decision: 2026-11-07, Owner (D5 amended). 9.14 simplified to the commit-mismatch notice.
- Decision: 2026-11-07, Sofia (proposed for Owner review). 9.13 re-runs V2's scenario scripts on the product pipeline instead of writing new ones; it is the only place R52 counts as verified, because V2 ran on a prototype.
- Decision: 2026-11-07, Sofia (proposed for Owner review). The Decide step lives in 9.18 with catch-up; until 9.18 lands every run builds, which is harmless because duplicates are idempotent and the deploy check refuses older builds.
- Decision: 2026-11-07, Owner. 9.20 emergency takedown is non-cuttable for the MVP. 9.13 reuses still-valid V2 evidence. Redundant rebuilds before 9.18 are acceptable and never reported as verified synchronization.
- Decision: 2026-11-29, Owner (Story 9.5 refinement, D1–D8). 9.5 refined, with its decisions recorded in its Notes. Scope moved, with no architecture decision reopened and no prerequisite changed:
  - the append-only `site_build` log moves from 9.5 to 9.9, its first writer;
  - `site_state.auto_rebuild_enabled` moves from 9.5 to 9.18, its first reader (Decide);
  - AD-10's state model (R6) is now built across 9.5, 9.9 and 9.18;
  - R6's "live references": 9.5 writes none (D6). The v1 Project body cannot hold a reference, so the live slot stays empty and unwritable until the first reference-bearing story builds that machinery (Story 5.6 Owner Decision 10).
- Decision: 2026-11-29, Owner (Story 9.5, D5 as narrowed at finalization and confirmed by the Owner). The database refuses any decrease of `site_state.content_version`, never a rise of more than 1, so AD-21's post-restore step (11.6) can set it above the deployed version. Each Publish raises it by exactly 1 (9.5 criterion 1).
- Decision: 2026-12-02, Owner (Story 9.6 refinement, D1–D10 with the Owner's clarifications). 9.6 refined, with its decisions in its Notes. No architecture decision reopened and no prerequisite changed:
  - the export credential is one 64-hex-character secret whose SHA-256 digest is API configuration; there is no credential table, rotation endpoint, overlap window or export database role;
  - the API's commit comes from required configuration (`API_COMMIT_SHA`) set by the deploy step (4.5);
  - the export reads in one `REPEATABLE READ, READ ONLY` transaction; any malformed, inconsistent or sensitive live revision fails the whole export with a generic 500, and the deployed site keeps serving;
  - downstream handoffs are recorded on the receiving entries: 9.15, 9.18, 4.5, 4.6 and 7.3.
- Source conflict: AD-15 (architecture) gives the export credential to the `site-sync` Decide step and the build job; R9 above and Simplification §A say build job only. 9.6 issues the same credential either way. To settle in 9.15 and 9.18 refinement; the architecture spine is the authoritative source until then (Owner D10, 2026-12-02).
- Decision: 2026-12-02, Owner (Story 9.6 D10, approved with the refinement). The conflict above is outside 9.6's scope: 9.6 issues one export credential, and its criteria hold whichever `site-sync` jobs hold it. 9.6 stays refined; 9.15 and 9.18 stay `refined: false` on R9's holder clause until their refinement settles it.
- Source conflict: entry 15's prerequisite `"6.7"` and the Notes line "the static site build from the export (6.7)" name Language Switch and English Fallback; the build from the export is 6.1 (Tracer: Project page from a fixture export). To correct in 9.15 refinement (Owner D10, 2026-12-02).
