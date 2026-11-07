---
title: "Architecture run checkpoint: Portfolio CMS"
updated: 2026-11-07
workflow: bmad-architecture (Create mode, Coaching path; Updates 2026-11-07 for E1-E3 and the Simplification)
status: complete (spine final, conditional; Architecture closed 2026-11-07)
next_step: "Implementation Planning per implementation-readiness.md §4 (add PO agent via /bmad, or route to PM)"
---

# Architecture run checkpoint: Portfolio CMS

This is the handoff for a fresh session. **`.memlog.md` is the canonical decision log** (append-only); this file indexes it. The spine `architecture-portfolio-cms.md` is still the unfilled template; it is distilled from the memlog at Finalize, not written as decisions land.

## Resume

1. Run `/bmad-architecture`. It detects this run folder and offers to resume from `.memlog.md`.
2. Read this file, then `.memlog.md` in full.
3. Do not reopen decisions logged as `(decision by user)` unless you find a material contradiction.

## Ground rules (from the user, 2026-11-06)

- Coaching path. For each consequential call: problem and requirements, realistic alternatives, recommendation, risks and migration, then explicit approval before locking.
- Extra depth on backend and database reasoning.
- Keep product requirements, architecture decisions, implementation details and future enhancements distinct.
- No implementation, scaffolding or commits.
- The PRD is the source of truth for requirements and milestones (the initiative ticket has no Requirements section). The final UX spines are authoritative for experience and visuals.

## Workflow state

| # | Step | State |
|---|---|---|
| 0 | Activation: inputs read, run folder seeded | ✅ Done |
| 1 | Calibration: Coaching, initiative altitude, hosting strategy (approved constraint, providers not locked), three deliverables (spine, learning explainer, case-study + Public ADR seeds) | ✅ Locked |
| 2a | AD-1 System shape: web app (public + CMS UI + Preview) + separate TS/Node API as sole DB owner; published-site independence constraint (framework cache is not evidence) | ✅ Approved |
| 2b | Stack and Starters: S1 Next.js 16 App Router (Cache Components off until publishing step); S2 Fastify 5 (background execution model NOT decided); S3 Kysely, SQL-first hand-written migrations, DB-generated types, no ORM; S4 pnpm workspaces (web/api/contracts), Zod 4, Node 26 (24 fallback), PostgreSQL 18 (17-compatible), TypeScript 6.0.x line, Vitest + real-Postgres integration tests + Playwright; no Turborepo; no scaffolding | ✅ Approved |
| 2c | Data model round 1: DM-1 B relational spine + JSONB bodies; DM-2 B working copy + immutable revisions + live pointer, derived state (pointer timing open until publishing step); DM-3 B locale maps in body, rules in contracts, UI strings in repo; DM-4 C optimistic tokens + short row locks, READ COMMITTED | ✅ Approved |
| 2d | Data model round 2 (`.working/data-model-round-2.md`): approved DM-5..DM-15 = A1–A4, B (except parent rule), C1/C3/C5, D1–D4, E1–E5, F, G1–G3, H (concept/direction), I-1..I-4 (Owner product decisions, recorded as PRD additions/clarifications) | ✅ Partly approved |
| 2d′ | Round 2b: DM-16 (J1 reference semantics, semantic model only; delivery questions moved to Publishing), DM-17 (J2 slots + RI-2..RI-4), DM-18 (J3 tombstones, 404), DM-19 (J4 option C + NDA-1..NDA-3), DM-20 (J5), DM-21 (J6) | ✅ Approved; **Data Model step closed** |
| 2e | Publishing round 1 (`.working/publishing-round-1.md`): PB-1 static export + immutable releases (preferred direction, spike-gated); PB-2 **AD-1 amended** (apps/site, apps/cms, apps/api, packages/public-ui, packages/contracts); PB-3 pipeline directional (no atomicity claim); PB-4 CI executor as preferred candidate; PB-5 in-flight matrix + UX-H4; PB-6 Preview + parity checks; PB-7 baseline (FR-12 open); PB-8 measurement method | ✅ Approved with conditions (memlog) |
| 2e′ | Publishing round 2: PB-9 (intent vs fact, A1–A7, three observations O1–O3, no destructive repair on a stale marker), PB-10 (T1–T5 requirements; S2 preferred candidate, not proven; exposure boundary + NDA audit), PB-11, PB-12 (L1), PB-13 (spike = mandatory validation gate; priority SP-2, SP-1, SP-8), UX-H5 | ✅ Approved; **Publishing step closed**. Provisional/deferred until spike: S2 vs S3, executor, rollback, host, NFR-PUB-1 |
| 2g | Auth round 1 (`.working/auth-round-1.md`): AU-2 T1, AU-3 (properties), AU-4 password+TOTP (no AAL2 claim), AU-5, AU-6 (requirement), AU-7 (principle; thresholds provisional), AU-8 (provisional defaults), AU-9, AU-10 (requirements), AU-11 (90-day retention) | ✅ Approved as principles; **AU-1 open** (C rejected for now; Owner prefers B) |
| 2g′ | Auth round 2/2b (`.working/auth-round-2.md` §1–§7): **AU-1 = Better Auth, conditionally approved**; MFA stamp = mandatory boundary; plaintext-token risk NOT accepted (source: signed cookie, test pending); TOTP replay absent in source → extension; restricted recovery context required; activity semantics; mechanisms AM-1..AM-4 proposed; SP-A3 extended to 18 checks, all Unresolved | ✅ **Auth step closed conditionally** (principles locked; AM-1..AM-4 awaiting approval; SP-A3 gate) |
| 2h | Media round 1: ME-1..ME-8 approved as principles/preferred directions (hash over normalized master; per-asset keys; candidate refs restrict delete; restore must verify masters; limits provisional) | ✅ **Media step closed** (SP-M1..M3 Launch-phase; ME-4 also gated by SP-2/SP-3) |
| 2h′ | Auth AM decisions: AM-1 approved conceptually (+trustDevice override, full endpoint enumeration), AM-2 approved, AM-3 R2 = verification candidate, AM-4 conditional; SP-A3 now 22 checks | ✅ Recorded; Auth remains conditionally closed |
| 2i | Frontend round 1 + 1b (`.working/frontend-round-1.md`): FE-1 **SCSS Modules** + CSS custom properties; FE-2 tokens.json = implementation source of truth, DESIGN.md = reference, drift warn/Launch-gate; FE-3; FE-4; FE-5 (corrected: next-intl supports static export; skipped for simplicity); FE-6 flat URLs; FE-7 hash CSP investigation (no automatic unsafe-inline); FE-8 measured budget; FE-9 constrained JSON + hardened renderer, Tiptap via SP-F4 PoC; FE-10 boundaries incl. RSC/client and no cycles | ✅ **Frontend step closed** (gates SP-F1..SP-F4) |
| 2j | Hosting round 1 + 1b (`.working/hosting-round-1.md`): HO-1..HO-10 approved as principles; mechanisms recorded: version gates (Node >= 24 LTS, PG >= 17; targets 26/18 unchanged), cost-control rule, HO-5 release identity (content manifest + site_code_ref + contract version + materialized bundle; FIFO lane; site_live_code_ref), HO-7 dump-then-sync + deferred master deletion + protected backup bucket + offline key escrow + external heartbeat; VPS = full bake-off candidate | ✅ **Hosting step closed** (providers, costs, fallbacks conditional on SP-H1) |
| 2k | MVP vs Launch mapping (`.working/mvp-launch-mapping-round-1.md`): MV-1 approved with WORKSTREAM-SPECIFIC gates (no blanket Gate 0); MV-2 approved + MVP backend block on NDA-sensitive/Commercial Publish; MV-3 + early SP-F4a schema/editor check; MV-4 cuttable, no 'cheap' claim; MV-5 DB restore rehearsal in MVP; MV-6 both repo options open; handoff timing approved. Hosting mechanisms approved: version gates, cost control, release identity frozen at DEQUEUE with bundle digest, BK-INV retention (37-day backup expiry, backup-verified primary deletion, deletion gate) | ✅ **Step closed** |
| 3 | Finalize: spine distilled (AD-1..AD-24) → 7 reviews → triage (A1–A28 applied) → Owner decisions D1–D9 recorded (D5, D9 amended; D4 conflict awaiting PRD-H7; D3 OQ-2 open) → all 7 new handoffs approved → seeds (`case-study-and-adr-seeds.md`), handoffs + readiness (`implementation-readiness.md`) | ✅ **Finalized** (conditional): status final, lint clean |
| 4 | Update (2026-11-07): E1 Working Copy lifecycle generation (AD-5), E2 provisional two-release rollback window (AD-24), E3 promotion fencing + H-FENCE-1 (AD-10, AD-11, AD-12) approved and applied in place; SP-8/SP-H1 extended; UX-H9 proposed; seam review in `reviews/review-e1-e3.md` | ✅ **E1–E3 closed**; hosting-dependent parts conditional |
| 5 | Close (2026-11-07): E2 interpretation confirmed (code releases only; rebuild against current authorized Live content); UX-H9 approved (MVP); UX-H7 extended (queue, repair, code rollback, uncertain outcomes); `edit_conflict` renamed `version_mismatch`; final mechanical checks run | ✅ **Architecture closed**; ready for Implementation Planning |
| 6 | Update (2026-11-07, Simplification, Owner-approved; decision record `.working/simplification-2026-11-07.md`): AD-10/AD-11 replaced (transactional publish + idempotent `site-sync`, derived visibility, removal + manual emergency takedown); AD-4, AD-5, AD-7, AD-8, AD-9, AD-12, AD-13, AD-15, AD-16, AD-20..AD-24 amended; E1–E3 superseded, D5 amended, D7 simplified, floors restated; gates rewritten (V1–V3, reduced SP-A3); handoffs updated; readiness rewritten; lint clean | ✅ **Spine final (conditional)**; reviewer subagents not run (rate limit) |

**Standing constraint:** the repository may become public later. Design for it; commit nothing sensitive; a history security review is required before any visibility change.

**Owner background (binding for explanations):** React/TypeScript SPA expert; Next.js is a learning track, not a strength; backend and database are the top learning priority.

## Handoffs collected so far (to raise at Finalize)

Tracked only; Architecture does not run other workflows or edit finalized PRD/UX documents.

- **PRD (bmad-prd Update or PO ticket):** PRD-H1 I-1 Project period (addition); PRD-H2 I-2 Project label options (clarification); PRD-H3 I-3 MVP slugs (clarification); PRD-H4 I-4 ADR global numbering (addition); PRD-H5 FR-37 clarification: a confirmation is recorded per covered revision, coverage own/inherited (approved, J4). Possible: NFR-PUB-1 revision if the PB-8 spike misses the target.
- **UX (bmad-ux Update):** UX-H1 Publish Review NDA section "These live items become NDA-sensitive" block with names and links, eight-item checklist unchanged (approved, J4); UX-H2 parent selector editable only before first publication (approved, J5); UX-H3 reconcile DESIGN.md ADR-row / evidence-bus visuals with EXPERIENCE.md (approved, J6). UX-H4 "Unpublishing…" asynchronous status with progress/error handling + the in-flight matrix cells (approved, PB-5). Approved: UX-H5 Publishing… copy "Publish requested. Not confirmed live yet." + needs_attention presentation (PB-9).

## Deliverables in this folder

| File | State |
|---|---|
| `architecture-portfolio-cms.md` (spine) | **Final (conditional)**: AD-1..AD-24 (Simplification applied 2026-11-07), Validation Gates V1–V3 + reduced SP-A3, Deferred, Owner Decisions (E1–E3 superseded by the Simplification), Open Handoffs |
| `learning-explainer.md` | Growing: AD-1, Stack, Data model foundations, Worked examples 1–8 (approved), Publishing primer, Publishing in practice P1–P7 (approved principles), Auth foundations (principles approved), Auth with a framework (AU-1 conditional; AM proposals), Media primer (approved principles), Frontend primer (approved principles), Hosting primer (approved principles; examples 6–9: release identity, two-store backups, freeze timing, BK-INV), Finalize review lessons, Closing E1–E3 (generation vs version, rollback window, fencing tokens) |
| `.working/data-model-round-2.md` | Data model rounds 2/2b (closed; memlog authoritative) |
| `.working/publishing-round-1.md` | Publishing round 1 (approved with conditions; memlog authoritative) |
| `.working/publishing-round-2.md` | Publishing round 2 (approved with qualifications; memlog authoritative) |
| `.working/auth-round-1.md` | Auth round 1 (principles approved; AU-1 open) |
| `.working/auth-round-2.md` | Auth round 2 + §7 (2b): AU-1 conditional; AM-1..AM-4 proposed; SP-A3 table |
| `.working/media-round-1.md` | Media round 1 (approved; memlog authoritative) |
| `.working/frontend-round-1.md` | Frontend round 1 + 1b (approved; memlog authoritative) |
| `.working/hosting-round-1.md` | Hosting round 1 + 1b (approved; memlog authoritative) |
| `.working/mvp-launch-mapping-round-1.md` | MVP vs Launch mapping (approved with amendments; memlog authoritative) |
| Implementation-plan carry-over | PB-13 spike SP-1..SP-9 (early MVP), PB-5 concurrency test, PB-6 parity suite, SP-8 failure drills; auth spikes SP-A1 (proxy headers/trust), SP-A2 (hash cost), SP-A3 (Better Auth verification gate, 22 checks); Launch-phase media spikes SP-M1..SP-M3; frontend spikes SP-F1 (hash CSP), SP-F2 (JS baseline), SP-F3 (head scripts) inside the early spike, SP-F4 editor PoC; hosting bake-off SP-H1 (with SP-2/1/3/8, SP-A1, SP-F1) |
| `case-study-and-adr-seeds.md` | Seeds: overview, case study, ADR candidates A–D, 'Why a custom CMS?' (all [Decided]/[Planned], nothing [Verified]) |
| `implementation-readiness.md` | Readiness by workstream, open items, consolidated handoffs (owner/timing/dependents/blocks), how to start Implementation Planning |
| `reviews/` | 7 gate reviews + triage.md |

## Inputs

Paths relative to `_bmad-output/initiative-portfolio-cms/`.

| Input | Path |
|---|---|
| PRD (source of truth) | `prd-portfolio-cms/prd-portfolio-cms.md`, `prd-portfolio-cms/addendum.md` |
| Brief | `brief-portfolio-cms/brief-portfolio-cms.md`, `brief-portfolio-cms/addendum.md` |
| Brainstorm architecture handoff | `brainstorm-portfolio-cms-product-concept/open-questions-handoff.md` (Winston section) |
| UX handoff and spines | `ux-portfolio-cms/ux-portfolio-cms.md`, `EXPERIENCE.md`, `DESIGN.md`, `review-resolution.md` |
| Visual reference only | `ux-portfolio-cms/mockups/engineered-megastructure-v2.html` |

## Environment note

`bmad-architecture` was installed this session (`.claude/skills/bmad-architecture/`, `skills-lock.json`). `bmad-agent-po` (Sofia) is not installed. Finalize step 6 (adopt the spine as a ticket companion) needs her or a manual edit.
