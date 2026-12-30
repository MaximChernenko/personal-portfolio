---
title: "Deep Case Study and Public ADR seeds — Portfolio CMS"
status: seed (raw material for later authoring; not publishable as-is)
date: 2026-11-06
grounding: architecture-portfolio-cms.md (spine) and .memlog.md decisions only
---

# Deep Case Study and Public ADR seeds

> **Superseded in part (2026-11-07):** sections on the publication lane, promotion fencing, the reconciler/repair, the Working Copy generation and the code rollback window were superseded by the Owner-approved Simplification of 2026-11-07. See the spine's Owner Decisions (Simplification) and AD-10/AD-11; kept here as history.

**How to use this file.** These are seeds for LR-2 (the Deep Case Study of this system, with 2–3 Public ADRs), to be authored in the CMS at Launch.

**Status note (2026-12-30).** The tags below are those of 2026-11-06 and were not updated. For what has been verified since, use `docs/public-evidence.md`.

**Honesty rule.** Every statement below is a **decision or a plan**, not a result. Nothing has been built, measured or verified yet. Results are added only from real evidence: the spike reports, test runs, measurements and the restore drill. Each claim is tagged:

- **[Decided]** — an approved architecture decision (spine AD id).
- **[Planned]** — a validation or measurement that has not run yet.
- **[Verified]** — reserved for later, with a link to the evidence. *Currently empty.*

**Public-safety reminder.** Before publishing, run the NDA-safe Publishing Checklist (FR-36). The PRD classifies the Deep Case Study as Personal; it contains no commercial client material. Repository links depend on the MV-6 visibility decision and the history audit.

---

## 1. Architecture overview (seed)

**One-paragraph summary [Decided]:**
- A single-owner portfolio with a custom CMS, built as three deployable applications: a statically exported public site, a dynamically rendered CMS with authenticated Preview, and a Fastify API that is the only application writing to PostgreSQL.
- Public pages are immutable whole-site releases, so a visitor never depends on the API or database being up (AD-1, AD-12).
- Publishing is an asynchronous, serialized operation that records *intent* in PostgreSQL and confirms *fact* from what the public host actually serves (AD-10, AD-11).

**Diagram to adapt:** the container and publication-sequence diagrams in the spine's Structural Seed. Remove provider names if any are added later and they reveal account details.

**Constraints that shaped it [Decided]:**
- Free-first hosting: ~$0 for development and staging; low cost at Launch.
- One developer working 10–15 h/week.
- NDA restrictions on commercial work.
- A deliberate backend-learning goal.
- WCAG 2.2 AA in two themes and two locales.

## 2. Case Study seed: "A custom CMS that can't take the public site down"

| Section (FR-8 order) | Seed content |
|---|---|
| Summary | A single-owner CMS and portfolio whose public pages survive a CMS, API or database outage, publish through a verified, serialized pipeline, and protect NDA-sensitive drafts by design [Decided: AD-1, AD-9, AD-12] |
| Owner's role | Product owner and engineer: requirements, UX direction, architecture decisions (coached with BMAD), implementation. *The share of AI assistance is filled in from the contribution log (Conventions), never estimated* |
| Problem | Commercial work is under NDA, so public evidence of end-to-end engineering ownership must come from a system the Owner fully controls; the Brief notes that Markdown + Git would cover most content needs |
| Key outcomes | **None yet.** Add only measured results: publish latency p50/p95 (SP-1), the outage drill (NFR-REL-1), the restore drill (NFR-REL-4), accessibility and performance results (NFR-A11Y, NFR-PERF), the security verification (ASVS L1) |
| Context and constraints | Free-first hosting; 10–15 h/week; two locales and two themes; static delivery; single owner |
| Key decisions | Link to the ADRs below; decision items: static releases, intent vs fact, auth framework + security context, immutable revisions |
| Evidence board (authored rows only, J6) | Repository (pending MV-6), CI (pending), Accessibility (pending), Performance (pending), Process (BMAD artefacts and this architecture spine, after a disclosure review) |

**Honest account of BMAD and Claude Code (LR-2):** seed with *facts from the record only*:
- the coached architecture rounds;
- the independent reviewer gate (7 lenses) and what it found: four critical seams, all closed before finalization;
- the Owner's corrections, e.g. rejecting a custom-auth option, amending the timeout and throttling proposals, and catching an incorrect library-default claim later verified against the pinned release.

## 3. Public ADR candidates (choose 2–3 for LR-2)

### ADR candidate A — Publish whole-site static releases instead of on-demand regeneration

- **Context [Decided]:** NFR-REL-1 requires published pages to load with the CMS, API and database stopped, and the Owner ruled that framework caching is not evidence of that. FR-29 forbids visitors seeing a partially published item.
- **Decision [Decided: AD-12, AD-1]:** each publication builds the entire public site from a frozen snapshot into a new immutable release, verifies it, then promotes it.
- **Alternatives considered:**
  - server rendering with on-demand regeneration (depends on cache state);
  - incremental artefacts behind an edge router (kept as the migration path);
  - a full framework redeploy on a managed platform (couples the public site to the CMS runtime).
- **Consequences:**
  - The public site needs no running backend.
  - Every publish costs a full build; whether that meets the ~1-minute target is **[Planned] SP-1**, with a decided fallback ladder.
  - Release isolation (no reachable candidates or old releases) is **[Planned] SP-2**.

### ADR candidate B — Treat the database as intent and the public host as fact

- **Context [Decided]:** no transaction spans PostgreSQL and a CDN. A publish can be promoted and then lose its database connection, or vice versa.
- **Decision [Decided: AD-10, AD-11]:**
  - one serialized publication lane;
  - write-ahead promotion intent;
  - release identity (content snapshot + code commit + contract version + bundle digest) frozen when the operation takes its turn;
  - one authoritative state machine;
  - a reconciler that weighs the database record, the host's deployment record and the observed public marker;
  - uncertain evidence leads to `needs_attention`, never a guess.
- **Alternatives considered:** pretending atomicity; trusting a single marker read; independent site deploys outside the lane.
- **Consequences:** truthful Publishing… / Live / failed states (UX-H5, UX-H7). Recovery behaviour is **[Planned] SP-8**.

### ADR candidate C — Use an auth framework inside our API, plus an application-owned security context

- **Context [Decided]:** single owner; MFA mandatory (FR-20); no email-only recovery (FR-23); the Owner chose not to own security-critical protocol code.
- **Decision [Decided: AD-14, AD-15]:**
  - Better Auth inside Fastify, **conditional on SP-A3**;
  - password + TOTP;
  - a security-context table recording how each session was established, with a gate in front of every route, including the framework's own;
  - a single-use CLI enrolment token;
  - restricted recovery;
  - layered throttling without a weaponizable lockout.
- **Alternatives considered:** a hosted identity provider; composing primitives ourselves; an identity-aware proxy.
- **Consequences:** an extra gate and table to maintain. The source review found real gaps (no TOTP replay protection, no absolute session cap), closed through extension points; verification is **[Planned] SP-A3** against the exact pinned version.

### ADR candidate D (optional) — Immutable revisions with a derived Content State

- **Decision [Decided: AD-4, AD-5, AD-6]:**
  - a relational spine with JSONB revision bodies;
  - immutable published revisions;
  - Content State as a generated column;
  - optimistic `edit_version` on the working copy only (DM-7 as amended);
  - schema evolution by upgrade-on-read.
- **Consequences:** history can't be silently reinterpreted; a Save during Publishing becomes Pending Changes. Integration tests on real PostgreSQL are **[Planned]**.

### ADR seed — "Why a custom CMS for a single-author portfolio?"

- **Context:** the Brief states plainly that Markdown + Git could cover most content needs.
- **Decision [Decided, Brief + calibration]:** build a custom CMS anyway, for two honest reasons:
  1. it is a deliberate backend-learning goal: API design, data modelling, auth, publishing, operations;
  2. commercial work is under NDA, so this is the one place where complete, public engineering evidence can exist.
- **Costs to state openly:**
  - more scope than a static generator;
  - security responsibility for a CMS;
  - a substantial MVP whose schedule is still to be estimated (D2).
- **Guardrails:** single owner only; never a generic or multi-user CMS; free-first hosting; capacity rule (cut depth before quality).
- **Revisit:** if maintenance cost outweighs the learning and evidence value after Launch.

## 4. What must exist before these seeds become publishable

- Evidence for every outcome claim (spike reports, CI runs, drill records).
- The MV-6 repository-visibility decision and the Git-history audit.
- A disclosure review of any process artefacts that will be quoted.
- Ukrainian Tier-1 summary text where required (Tier-2 bodies may stay English-only).
