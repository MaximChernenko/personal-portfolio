---
title: "MVP vs Launch mapping — Round 1 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
---

# MVP vs Launch mapping — Round 1 proposal

Proposals **MV-1 to MV-6**. This step changes no product scope. PRD §6 is restated from the Brief and stays authoritative. It maps the **approved architecture** onto the milestones:
- what the Technical MVP must implement;
- what it only prepares (schema- or interface-ready);
- what waits for Launch;
- which validation gates sit where.

Sequencing stories and estimating effort belong to Implementation Planning (PO/Sofia), not here.

## MV-1. Architecture-validation gate before MVP feature work

The approved spikes are many for a 10–15 h/week schedule, so they're split by **when their answer is needed**.

| Gate | Checks | Why at this point |
|---|---|---|
| **Gate 0: early validation (before MVP feature stories)**, in this order | 1. **SP-2** isolation; 2. **SP-1** latency + CI startup; 3. **SP-8** failure recovery; then **SP-A3** (all mandatory auth checks), **SP-A1** proxy trust, **SP-A2** hash cost, **SP-F1** CSP, **SP-F2** JS baseline, **SP-F3** head scripts, **SP-3** propagation, **SP-4** version skew, **SP-9** CI security, **SP-H1 (staging part)**: pick the staging combination | MVP publishing, auth and the security baseline all depend on them. A failure here reopens an architecture decision *before* code is built on it |
| **Built into the MVP as permanent tests** | **SP-6** Preview parity (Projects, dark theme); **SP-7** locale routing; the PB-5 Save-during-Publishing test; AU-9 Playwright re-authentication tests | FR-28, FR-12, FR-13 and FR-27 are MVP requirements |
| **Launch phase** | **SP-5** Open Graph images; **SP-M1..M3** media; **SP-F4** editor PoC; **SP-H1 (production part)**: production provider decision | FR-16, FR-33 and rich authoring are Launch scope; production hosting is decided at the Launch gate (HO-3) |

**Rule:** spike code is disposable by default. Anything kept goes through normal review and tests. If a spike invalidates an assumption, the affected decision is reopened explicitly (PB-13).

**Honest risk:** Gate 0 is substantial. Implementation Planning should timebox it and report. If it threatens the ~2-month MVP target, that is a **scheduling trade-off to raise** (capacity rule step 3), never a reason to skip a mandatory security check (step 2).

## MV-2. What the MVP implements, prepares and defers

| Area | **MVP implements** | **MVP prepares** (no rework later) | **Launch** |
|---|---|---|---|
| System shape (AD-1 amended) | All five units: `apps/site`, `apps/cms`, `apps/api`, `public-ui`, `contracts` | — | — |
| Data model | Spine for **Project**: `content_item`, `project`, `published_revision`, `publication`, `slug_registry`, security tables; LC-1..LC-4; edit tokens; locking | `content_reference` table and slots exist; subtype pattern ready | Other types' subtype tables (expand migrations); ADR numbering; `nda_confirmation` |
| Lifecycle | Draft, Save, Preview, Publish, Pending Changes, Discard | Unpublish and Delete as publication-lane operation kinds (**cuttable** to Launch, FR-31/32) | Dependency guards across types |
| Publishing | **Full core:** lane, frozen release identity (HO-5), in-runner verify, promote-intent, promote, confirm, Live transaction, reconciler, `needs_attention`, repair operation, code releases through the lane | Candidate-reference guards (used once references exist) | NDA pending → effective confirmations; dependent-set breadth |
| Preview | Projects; dark theme; EN + UK; Owner-only; parity test | — | All types; both themes; theme and language toggles |
| Auth | **Everything in AU/AM:** password + TOTP, security context + gate, recovery codes, restricted recovery, break-glass drill, idle/absolute expiry, CSRF, throttling, audit log, in-place re-authentication (FR-19..23, FR-27 are never cut) | — | Optional WebAuthn; ASVS 5.0 L1 verification |
| i18n | `/en`, `/uk` routes, L1 locale script, dictionaries, fallback and indicators on staging (FR-12/13/15) | — | Complete Tier-1 content; localized Open Graph (FR-16) |
| Frontend | SCSS Modules; tokens (**dark values**); self-hosted fonts; basic interface; CSP (NFR-SEC-1); import boundaries | Theme-ready token structure | Theme initializer + Light theme + toggle; full design system and effects |
| Rich text | See MV-3 | Constrained schema in contracts | Tiptap (after SP-F4) |
| Media | — | `media_asset` design documented only | ME-1..ME-8 |
| SEO | Staging `noindex` + access restriction (FR-42) | — | Sitemap, robots, structured data (FR-40/41) |
| Hosting | Staging on **P0** (chosen via SP-H1 staging gates) | Images built once and promoted by digest | Production decision at the Launch gate |
| CI/CD | NFR-CI-1 gates incl. automated accessibility (NFR-A11Y-2), security scans, bundle check (measured, not gating) | — | NFR-CI-2: link validation, performance-regression gating |
| Backups and ops | Daily encrypted database dump + **external heartbeat alert** (NFR-REL-3 is MVP); redacted logs; runbooks for publish and auth | — | Master backups, full restore drill (NFR-REL-4), public-site availability alert (NFR-OPS-1) |

## MV-3. Rich text in the MVP

The MVP Project page shows summary, role and outcomes as plain sections (EXPERIENCE.md); there's no rich authoring in MVP scope.
- **Proposal:** the MVP stores these fields **already in the FE-9 tree schema**, using only `paragraph` and `text` nodes and edited with plain textareas.
- **At Launch:** Tiptap (after SP-F4) and more node types extend the same schema.
- **Why it works:** existing published revisions remain valid; a schema superset needs no migration (DM-8 upgrade-on-read still applies to any later change).

## MV-4. Unpublish and Delete

Architecture keeps them **cheap to add**: they are publication-lane operation kinds (Unpublish) and guarded deletes (Delete) on the same schema. Whether they ship in the MVP is the Owner's capacity decision (PRD §6.1). If Unpublish ships in the MVP, **UX-H4 ("Unpublishing…") must land first.**

## MV-5. MVP database restore rehearsal (proposal)

NFR-REL-4 requires one restore test before **Launch**. I propose a **database-only restore rehearsal at the end of the MVP**:
1. restore the latest dump to a scratch database;
2. run the integrity checks;
3. rebuild the staging site from it.

It's cheap, and it de-risks the full Launch drill. Optional; your call.

## MV-6. Launch dependency found: public GitHub links (LR-2)

LR-2 requires the deep Case Study to include **public GitHub links**. That means some source must be public by Launch, which triggers the standing constraint: **a repository and Git-history security review before any visibility change.**

There are two options, to decide before Launch (not now):
- **(a)** make the main repository public after the history audit;
- **(b)** publish a curated public repository (or subtree) containing selected source, ADRs and CI workflows.

Either way, the audit is a **Launch-gate task**.

## Handoff timing (when each tracked handoff must land)

| Handoff | Needed by | Reason |
|---|---|---|
| UX-H5: "Not confirmed live yet" copy + `needs_attention` presentation | **MVP** | The reconciler and `needs_attention` exist from the MVP |
| UX-H4: "Unpublishing…" | MVP **if** Unpublish ships in the MVP; otherwise Launch | MV-4 |
| PRD-H3 (I-3, MVP slugs) | **MVP** | Slug generation at first Publish |
| PRD-H1 (I-1, Project period), PRD-H2 (I-2, label options) | Before the Project stories that use them; at the latest by Launch | Content model |
| UX-H1, UX-H2, UX-H3; PRD-H4 (ADR numbering); PRD-H5 (FR-37) | Launch | Launch-scope features |

## Launch gate: architecture items (adds to LR-1..LR-5)

- SP-H1 production decision approved.
- SP-M1..M3, SP-F4 and SP-5 passed.
- FE-2 contract-drift check clean or every divergence reviewed.
- Full restore drill documented (HO-7, NFR-REL-4).
- ASVS 5.0 L1 documented (NFR-SEC-5).
- External public-site monitor active (NFR-OPS-1).
- NFR-PERF-1 met in both themes and locales with the measured budget (FE-8).
- Repository-visibility audit done (MV-6).
