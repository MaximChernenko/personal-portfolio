---
title: "Implementation Planning readiness and consolidated handoffs — Portfolio CMS"
date: 2026-11-06
updated: 2026-11-07
basis: architecture-portfolio-cms.md (final, conditional; E1–E3 closed, Architecture closed 2026-11-07) + .memlog.md
---

# Implementation Planning readiness and consolidated handoffs

**Bottom line.** Architecture is closed and ready for Implementation Planning. The Owner interpretation points E1–E3 are closed, the E2 interpretation is confirmed, UX-H9 is approved and UX-H7 is extended (spine Owner Decisions). **It is not evidence that anything works yet:** no validation gate has run. Several workstreams can start immediately. Publishing, auth and hosting integration wait for their specific spike exit criteria (MV-1, workstream-specific gates).

**E1–E3 in planning terms:**
- **E1:** the lifecycle API carries two concurrency tokens, `edit_version` and `working_generation` (AD-5). Their test suite is part of the lifecycle stories, not a spike.
- **E2:** a code rollback is a `code_release` to one of the two previous successful Live code versions (code releases only), rebuilding the older renderer against the current authorized Live content, with eligibility checks (AD-24). The contract-retirement check in the deploy pipeline uses this window.
- **E3:** promotion fencing (`lease_epoch` + `promotion_fence`) is pure domain/DB work. The host-side guarantee H-FENCE-1 is conditional on SP-H1, and its adversarial tests belong to SP-8.

## 1. Readiness by workstream

| Workstream | State | Can start now | Blocked until |
|---|---|---|---|
| Monorepo skeleton, tooling, CI gates (lint, types, import boundaries, accessibility baseline, secret scan) | **Ready** | Scaffold with the Stack's starter overrides (no Tailwind, no Cache Components) | — |
| `packages/contracts` (draft and publish schema tiers, rich-text tree, ProblemCode registry, status enum) | **Ready** | Yes | Rich-text editor round-trip: SP-F4a (early) before relying on the long-term schema |
| Design tokens + SCSS Modules + `public-ui` static components (dark) | **Ready** | Yes | Fonts: licence check + glyph coverage (SP-F3); CSP-dependent head scripts: SP-F1/SP-F3 |
| Data model + migrations for Project (Kysely, PG 17/18 integration tests) | **Ready** | Yes | `kysely-codegen` fit (CI regeneration check; fallback defined) |
| Lifecycle API (Draft, Save, Pending Changes, Discard; concurrency incl. `working_generation`, E1) | **Ready** | Yes | — (editor presentation for `working_copy_replaced`: UX-H9, approved MVP handoff) |
| Auth (Better Auth + security context + gate) | **Conditional** | Only SP-A3 itself and contract/schema design | **SP-A3** (22 mandatory checks, exact pinned version), SP-A1, SP-A2. Failure of A3-1..A3-4 reopens AU-1 |
| Publication pipeline (lane, release identity, executor, reconciler, repair, fencing, rollback window) | **Conditional** | Domain model and state machine in contracts; pure transition-function tests; DB fencing (`lease_epoch`, `promotion_fence`) and rollback eligibility logic | **SP-2** (isolation), **SP-1** (latency + CI startup), **SP-8** (failure recovery + E3 adversarial fencing tests), SP-3, SP-4, SP-9; host-side fencing H-FENCE-1 via **SP-H1** |
| Preview (Project, dark, EN/UK) | **Conditional** | Render-model builder and addressing context | Auth gate (SP-A3), D5 renderer-version disclosure; parity tests are permanent MVP tests |
| Staging hosting integration | **Blocked** | — | **SP-H1** staging part (hard pass/fail gates first); provider choice presented to the Owner |
| Backups + heartbeat + MV-5 rehearsal | **Conditional** | Dump/manifest design | Hosting choice (SP-H1); BK-INV storage features verified |
| Locale routing (L1) + dictionaries | **Ready** | Yes | SP-7 tests are permanent; head-script CSP via SP-F1 |
| Launch-only: media, Light theme, NDA gate, SEO, slug changes, OG images | **Later** | — | SP-M1..M3, SP-F4, SP-5; Launch handoffs |

**Critical path (to be estimated by Implementation Planning, not asserted here):**
1. SP-2 → SP-1 → SP-8;
2. SP-H1 (staging);
3. publication pipeline;
4. end-to-end Edit → Preview → Publish on staging;
5. MV-5.

Auth (SP-A3) runs in parallel and must finish before any Owner-facing CMS story ships. The ~2-month MVP target is **not** asserted (D2). If the estimate exceeds it, raise the capacity trade-off; never cut the floors.

**MVP never-cut floors (D2):**
- MFA + server-side authorization;
- CSRF;
- candidate and historical-release isolation;
- the lane, reconciler and recovery semantics;
- public availability without the API;
- backups + independent alerting;
- the MVP backend block on NDA-sensitive and Commercial Publish.

**Approved simplify-first options:**
- conditional PG 17 CI;
- reduced but meaningful Preview parity;
- Owner-triggered repair;
- a timeboxed MV-5;
- the PRD rule for Unpublish/Delete.

## 2. Open items that stay visible

| Item | State | Consequence |
|---|---|---|
| OQ-2 / NFR-PUB-1 (~1 min) | **Unresolved; target provisional** | SP-1 measures p50/p95. If it misses: caching → PRD revision (PRD-H6) → incremental delivery (option C) |
| FR-35 vs the conservative NDA gate | **Conflict awaiting formal reconciliation** (PRD-H7) | The safer behaviour applies meanwhile |
| Hosting providers, exact costs, runtime fallbacks | **Not selected** | SP-H1 decision record → Owner approval |
| S2 vs S3 delivery, executor, rollback mechanism | **Preferred candidates only** | SP-2 / SP-1 / SP-3 / SP-8 |
| JS budget number, CSP delivery, Tiptap | **Measurement / PoC pending** | SP-F2, SP-F1, SP-F4 |
| Repository visibility for LR-2 | **Both options open** (MV-6) | Git-history and secret audit is a Launch-gate task |
| Deployment-adapter fencing (H-FENCE-1, E3) | **Conditional until tested** | SP-H1 + SP-8 adversarial set. A host that can't meet it fails SP-H1, and any affected repair stays `needs_attention` |
| Rollback window size (E2) | **Provisional: current + 2 previous Live code refs** | Revisit after SP-8, SP-H1 and the first real deployment/recovery tests |

## 3. Consolidated handoffs

Finalized PRD/UX documents are never edited silently. Each handoff lands through the named workflow.

| ID | Content | Lands via | Needed by | Dependent stories / workstreams | Blocks |
|---|---|---|---|---|---|
| **UX-H5** | Publishing… copy "Publish requested. Not confirmed live yet."; `needs_attention` presentation with safe recovery actions | `bmad-ux` Update | MVP | Publish UI, state block, Overview | MVP publish stories |
| **UX-H6** | TOTP enrolment (CLI token), recovery codes (shown only at generation/regeneration), step-up, session handling, restricted recovery, in-place re-authentication | `bmad-ux` Update | MVP | Auth workstream, editor re-authentication (FR-27) | MVP auth stories |
| **UX-H7** *(extended 2026-11-07)* | Queue status and unresolved operations; uncertain outcomes and possible external exposure, no misleading messages; `needs_attention` and manual repair (what it keeps public, explicit confirmation, `late_promotion_not_excluded`); code rollback initiation, eligibility, confirmation ("changes the renderer, not the Live content"), progress and failures; MVP backend NDA/Commercial block. Each with acceptance criteria | `bmad-ux` Update | MVP | Publish UI, Overview, repair UI, code rollback UI | MVP publish, repair and rollback stories |
| **UX-H8** | MVP: Preview failure state, Save-time format validation display. Launch: media upload progress/failure | `bmad-ux` Update | MVP / Launch | Preview, editor fields; media | Respective stories |
| **UX-H9** *(approved 2026-11-07)* | Editor presentation of 412 `working_copy_replaced`, distinct from `version_mismatch`: preserve local content, explain the clear/replace, no automatic retry with a new ETag, inspect or copy local changes, explicit Owner choice, never resurrect a discarded or replaced draft | `bmad-ux` Update | MVP | Editor Save and conflict handling | MVP editor conflict UI |
| **UX-H4** | In-flight matrix cells (MVP); "Unpublishing…" status | `bmad-ux` Update | Matrix: MVP; status: MVP only if Unpublish ships | Editor actions; Unpublish | Unpublish story |
| **PRD-H3** | MVP slugs from the English title at first Publish, frozen | `bmad-prd` Update or PO ticket | MVP | First Publish, URL generation | MVP publish stories |
| **PRD-H6** | OQ-2 validated by SP-1, not before Architecture finalization | `bmad-prd` Update | MVP | Publication pipeline | Milestone acceptance of NFR-PUB-1 |
| **PRD-H8** | FR-12: with JS disabled, a stored Ukrainian preference falls back to English (documented limitation) | `bmad-prd` Update | MVP | Locale routing | Locale stories' acceptance criteria |
| **PRD-H1** | Optional Project period; Work index sort | `bmad-prd` Update | Before dependent Project stories; latest Launch | Project model, Work index | Those stories |
| **PRD-H2** | Project Evidence Label: Commercial or Personal; Commercial ⇒ NDA-sensitive, locked | `bmad-prd` Update | Before dependent Project stories | Project model, NDA block | Those stories |
| **PRD-H4** | Global Public ADR number at first Publish; gaps allowed | `bmad-prd` Update | Launch | Public ADR type | Launch ADR stories |
| **PRD-H5** | FR-37: one confirmation per covered revision (own/inherited) | `bmad-prd` Update | Launch | NDA gate | Launch NDA stories |
| **PRD-H7** | FR-35 amendment for the sensitive → Personal transition (Owner approval of exact wording) | `bmad-prd` Update | Launch (behaviour already safe) | NDA gate | Launch NDA stories |
| **PRD-H9** | Auth via Better Auth inside our API, not a hosted IdP; conditional on SP-A3 | `bmad-prd` Update (informational) | Before auth stories | Auth | — |
| **UX-H1** | "These live items become NDA-sensitive" block in Publish Review | `bmad-ux` Update | Launch | NDA gate | Launch NDA stories |
| **UX-H2** | Parent selector editable only before first publication | `bmad-ux` Update | Launch | Case Study / ADR editors | Those stories |
| **UX-H3** | Reconcile DESIGN.md ADR-row visuals with authored-only Evidence rows | `bmad-ux` Update | Launch | Evidence board | Launch Case Study stories |
| **Conditional** | NFR-PUB-1 revision | `bmad-prd` Update | Only if SP-1 misses | — | — |

**Process handoffs to Implementation Planning (no document change needed):**
- the teach-back "can explain it" note in the Definition of Done;
- the contribution log for LR-2's honest AI account (no commit trailers);
- curated public evidence, never raw CI logs;
- timeboxes for every spike.

## 4. How to start Implementation Planning with BMAD

- **Sofia (`bmad-agent-po`) is not installed in this project.** The installed skills include `bmad`, `bmad-agent-pm` (John), `bmad-agent-architect`, `bmad-agent-dev` and `bmad-build`, but no PO agent.
- **Recommended path:** run `/bmad` and ask it to add the PO agent (installation is an explicit step you approve; nothing was installed here). Then ask Sofia to:
  1. adopt `architecture-portfolio-cms.md` as a companion of the initiative, citing AD ids;
  2. turn the handoff table into tickets with the owners above;
  3. slice the MVP into epics along the workstreams in §1, with the spikes as the first, timeboxed epic;
  4. produce the estimate and critical path the PRD capacity rule needs.
- **Fallback if you'd rather not add Sofia:** use `/bmad` to route to the PM agent (John) for the epic breakdown, and carry the AD ids and gate list in by hand.
- **Carry into planning (E1–E3):** the Working Copy lifecycle test suite as acceptance criteria on the lifecycle stories; the SP-8 and SP-H1 adversarial fencing tests inside the spike epic; rollback eligibility and the window-based contract-retirement check inside the publication-pipeline and CI epics; UX-H9 and the extended UX-H7 as `bmad-ux` Update tickets before their MVP stories.
- **First concrete step after planning:** the early validation spike in the order SP-2 → SP-1 → SP-8 (+ SP-A3 in parallel). It is small and deliberately disposable. A failed exit criterion reopens the named decision before any feature is built on it.
