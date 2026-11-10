---
title: "Implementation Planning readiness and consolidated handoffs — Portfolio CMS"
date: 2026-11-06
updated: 2026-11-10
basis: architecture-portfolio-cms.md (final, conditional; Simplification applied 2026-11-07) + .memlog.md + .working/simplification-2026-11-07.md
---

# Implementation Planning readiness and consolidated handoffs

**Bottom line.** Architecture is closed and ready for Implementation Planning. On 2026-11-07 the Owner approved a targeted Simplification (spine Owner Decisions): publication is one PostgreSQL transaction plus an idempotent `site-sync` rebuild with catch-up; code rollback is conventional; the ETag is (`db_epoch`, `edit_version`); validation is focused into V1–V3 plus a reduced SP-A3. **Nothing has been verified yet:** no validation gate has run. Several workstreams can start now; publishing, auth and hosting integration wait for their specific gates.

**The Simplification in planning terms:**
- **Publish** is a single transaction (AD-10). Its tests are ordinary lifecycle/integration tests, not a spike.
- **`site-sync`** is one GitHub Actions workflow (Decide → Build → Deploy → Verify) with three triggers plus Retry. The check-to-promotion race is an accepted residual risk; no strict non-regression claim.
- **CMS visibility** (Live / updating / Not confirmed / failed + Retry) is derived, never stored (AD-11).
- **Removal** = Unpublish transaction + removal record + external 404 verification; a **manual emergency takedown** is non-cuttable (epic 9) and drilled on staging before MVP completion.
- **Rollback** = `git revert` and redeploy, previous API digest, or host-level promotion only if nothing was removed since (AD-24).
- **Backups** = provider-managed backups/PITR + an encrypted independent `pg_dump` with a heartbeat (AD-21).

## 1. Readiness by workstream

| Workstream | State | Can start now | Blocked until |
|---|---|---|---|
| Monorepo skeleton, tooling, CI gates (lint, types, import boundaries, accessibility baseline, secret scan) | **Ready** | Scaffold with the Stack's starter overrides (no Tailwind, no Cache Components) | — |
| `packages/contracts` (draft and publish tiers, rich-text tree, ProblemCode registry, export schema version, visibility-status mapping) | **Ready** | Yes | Rich-text editor round-trip: SP-F4a before relying on the long-term schema |
| Design tokens + SCSS Modules + `public-ui` static components (dark) | **Ready** | Yes | Fonts: licence + glyph coverage (font verdict 6.11); CSP-dependent head scripts: V1 (CSP options) / SP-F3 |
| Data model + migrations for Project (Kysely, real PostgreSQL integration tests) | **Ready** | Yes | `kysely-codegen` fit (CI regeneration check; fallback defined) |
| Lifecycle API (Draft, Save, Publish transaction, Pending Changes, Discard; ETag (`db_epoch`, `edit_version`), 412 reasons, 428) | **Ready** | Yes | — (editor conflict presentation: UX-H9, simplified) |
| Auth (Better Auth + security context + gate) | **Conditional** | SP-A3 go/no-go itself and contract/schema design | **SP-A3 go/no-go** (A3-1..A3-4, A3-20, A3-21, A3-22), **V3** (SP-A1, SP-A2). Failure of A3-1..A3-4 or A3-20 reopens AU-1. The rest of SP-A3 is epic 7's regression suite (story 7.11), required before epic 7 counts as verified |
| Publication: export endpoint (`export` policy), `site_state`/`site_build`, `site-sync` workflow, visibility status | **Conditional** | Export projection, `site_state`, Publish transaction, visibility derivation, workflow skeleton with the CI hardening checklist (former SP-9) | **V1** (host capabilities) for the deploy job; **V2** (publish→visible, ordering, failure, removal) before the pipeline counts as complete |
| Unpublish + removal verification (epic 12, MVP-cuttable; Launch Must) | **Conditional** | Transaction and removal record | V1 (purge, historical-URL protection); V2 removal scenarios |
| Emergency takedown runbook (epic 9, non-cuttable) | **Conditional** | Draft procedure | V1 (host capability to restrict/takedown); staging drill before MVP completion |
| Preview (Project, dark, EN/UK) | **Conditional** | Render-model builder and addressing context | Auth gate (SP-A3 go/no-go); D5 commit-differs notice; parity tests (SP-6) are permanent MVP tests |
| Staging hosting integration | **Blocked** | — | **V1** (2 candidate stacks, progressive elimination, ~12 h cap); host decision record approved by the Owner |
| Backups (managed + independent dump + heartbeat) + MV-5 | **Conditional** | Dump job design, heartbeat, key escrow procedure | Hosting choice (V1: managed backup window) |
| Locale routing (L1) + dictionaries | **Ready** | Yes | SP-7 tests are permanent; head-script CSP via V1 |
| Launch-only: media (object versioning), Light theme, NDA gate, SEO, slug changes, OG images | **Later** | — | SP-M1, SP-M2, SP-F4, SP-5; Launch handoffs |

**Critical path (to be estimated by Implementation Planning, not asserted here):**
1. V1 (host capabilities) → staging hosting integration;
2. Publish transaction + export + `site-sync` workflow;
3. V2 (publish→visible, ordering, failure, removal);
4. end-to-end Edit → Preview → Publish on staging, emergency takedown drill;
5. MV-5.

Auth (SP-A3 go/no-go, V3) runs in parallel and must pass before any Owner-facing CMS story ships. The ~2-month MVP target is **not** asserted (D2). If the estimate exceeds it, raise the capacity trade-off; never cut the floors.

**MVP never-cut floors (D2, restated 2026-11-07):**
- MFA + server-side authorization;
- CSRF;
- public-only builds + historical deployment protection;
- durable publication: transactional publish, durable catch-up with capped retry and alert, best-effort non-regressing promotion with detection, honest visibility status, verified removal, manual emergency takedown;
- public availability without the API;
- backups + independent alerting;
- the MVP backend block on NDA-sensitive and Commercial Publish.

**Approved simplify-first options:**
- conditional PG 17 CI;
- reduced but meaningful Preview parity;
- a timeboxed MV-5;
- the PRD rule for Unpublish/Delete.

## 2. Open items that stay visible

| Item | State | Consequence |
|---|---|---|
| OQ-2 / NFR-PUB-1 (~1 min) | **Unresolved; target provisional** | V2 measures p50/p95 over ≥ 20 runs. If it misses: caching → PRD revision (PRD-H6) → incremental delivery |
| FR-35 vs the conservative NDA gate | **Conflict awaiting formal reconciliation** (PRD-H7) | The safer behaviour applies meanwhile |
| Hosting providers, exact costs, runtime fallbacks | **Not selected** | V1 host decision record → Owner approval |
| Check-to-promotion race | **Accepted residual risk** (AD-10) | Detected after promotion and corrected on the next run; strict non-regression only if a V1 host enforces it natively |
| JS budget number, CSP delivery, Tiptap | **Measurement / PoC pending** | SP-F2, V1, SP-F4 |
| Repository visibility for LR-2 | **Both options open** (MV-6) | Git-history and secret audit is a Launch-gate task |
| NFR-REL-1 drill (API and DB stopped) | **Rule in AD-1; former home SP-8 removed** | Owned by story 9.13 (epic 9 staging verification, before MVP completion; spine Validation Gates row) |

## 3. Consolidated handoffs

Finalized PRD/UX documents are never edited silently. On 2026-11-07 the Owner authorized one `bmad-prd` Update and one `bmad-ux` Update for the items below.

| ID | Content | Lands via | Needed by | Dependent stories / workstreams |
|---|---|---|---|---|
| **PRD-FR29** | Publish = new immutable revision + Pending Changes cleared in one step; site updates afterwards; Live only once served; failure keeps the old site and the revision, states the automatic retry; Retry never needs content re-entry | `bmad-prd` Update (2026-11-07) | MVP | Publish, visibility status |
| **PRD-FR31** | Removal requested vs verified (404 on public and historical URLs); failed removal alerts and points to the emergency takedown | `bmad-prd` Update (2026-11-07) | When Unpublish ships | Unpublish, removal status |
| **PRD-FR37** | Authorization bound to the immutable revision + checklist version; visibility recorded separately; never-visible revisions are never evidence (supersedes PRD-H5) | `bmad-prd` Update (2026-11-07) | Launch | NDA gate |
| **PRD-REL3** | NFR-REL-3 note: managed backups + independent dump; targets unchanged | `bmad-prd` Update (2026-11-07) | MVP | Backups |
| **PRD-H1, H2, H3, H4, H8, H9** | Project period; Commercial/Personal label; MVP slug at first Publish; global ADR numbers; no-JS locale fallback; Better Auth inside the API (conditional on AU-1) | `bmad-prd` Update (2026-11-07) | H3, H8, H9: MVP; H1, H2: before Project stories; H4: Launch | Respective stories |
| **PRD-H6** | OQ-2 result | `bmad-prd` Update after V2 | MVP, at V2 exit | NFR-PUB-1 acceptance |
| **PRD-H7** | FR-35 amendment, exact wording needs Owner approval | `bmad-prd` Update | Launch (behaviour already safe) | Launch NDA stories |
| **UX-H5** *(replaced)* | Visibility states: Live / Published, updating public site / Not confirmed / Public site update failed + Retry now | `bmad-ux` Update (2026-11-07) | MVP | Publish UI, Overview |
| **UX-H7** *(replaced)* | Removal states (requested / verified / failed + takedown guidance); NDA authorized vs visible (Launch); MVP 409 block | `bmad-ux` Update (2026-11-07) | Removal: with Unpublish; 409: MVP | Removal UI, Publish errors |
| **UX-H4** *(simplified)* | Removal status on the Unpublish flow only; no Publishing blocking matrix | `bmad-ux` Update (2026-11-07) | With Unpublish | Unpublish UI |
| **UX-H9** *(simplified)* | One 412 with a reason; keep local edits; never auto-retry; explicit Owner choice | `bmad-ux` Update (2026-11-07) | MVP | Editor conflict UI |
| **UX-H6** | Auth surfaces; "CMS commit differs from site commit" notice (D5) | `bmad-ux` Update (2026-11-07) | MVP | Auth stories, Preview bar |
| **UX-H8** | Preview failure, Save-time validation (MVP); media upload states (Launch) | `bmad-ux` Update (2026-11-07) | MVP / Launch | Preview, editor, media |
| **UX-H1, H2, H3** | NDA "items become sensitive" block; parent selector before first publication; authored-only evidence rows (only DESIGN.md change) | `bmad-ux` Update (2026-11-07) | Launch | Launch stories |
| **Conditional** | NFR-PUB-1 revision | `bmad-prd` Update | Only if V2 misses | — |

**Process handoffs to Implementation Planning (no document change needed):**
- the teach-back "can explain it" note in the Definition of Done;
- the contribution log for LR-2's honest AI account (no commit trailers);
- curated public evidence, never raw CI logs;
- timeboxes are caps (V1 ~12 h, V2 ~10 h, V3 ~4 h, SP-A3 go/no-go ~12 h); inconclusive is never passed.

## 4. How to start (re-plan) with BMAD

- *Done 2026-11-07:* the replan below ran (initiative Notes) and the authorized `bmad-prd` and `bmad-ux` Updates landed (PRD §0.1; EXPERIENCE.md change note). Kept for history.
- Sofia (`bmad-agent-po`) is now installed and the initiative's tickets exist. Ask her to **replan from this change**: refresh the spine as a companion of the initiative (AD IDs are stable; AD-10, AD-11 and AD-24 were retitled), remove lane, fencing, reconciler, repair and rollback-window stories and SP-1/2/3/4/8/9/H1 spike work, add V1–V3 and the reduced SP-A3, move the other SP-A3 checks into story 7.11, add the emergency-takedown runbook and drill (epic 9) and the publication regression suite, and re-estimate.
- Run the authorized `bmad-prd` and `bmad-ux` Updates (§3) before their dependent MVP stories.
- **First concrete step after re-planning:** V1 (host capabilities) with SP-A3 go/no-go and V3 in parallel. A failed exit criterion reopens the named AD before any feature is built on it.
