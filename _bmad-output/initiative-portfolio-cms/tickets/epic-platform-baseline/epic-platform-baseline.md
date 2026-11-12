---
type: epic
title: "Platform baseline and shared contracts"
parent: initiative-portfolio-cms
covers: [R48, R57, R59, R63, R64, R66]
after: []
refined: true
risk: medium
---

# Platform baseline and shared contracts

## Description

The pnpm monorepo (apps/site, apps/cms, apps/api, packages/public-ui, packages/contracts) builds and every PR runs the blocking CI gates: typecheck, lint with import boundaries, unit tests, the real-PostgreSQL integration harness (PostgreSQL 18; 17 conditional) and migration runner, Playwright smoke on Chromium/Firefox/WebKit against a committed browserslist, automated accessibility checks, dependency audit, secret scan and the public-bundle composition check. packages/contracts holds the shared v1 contracts other epics build against in parallel: ProblemCode registry and problem+json shape, visibility and removal status values, Project draft and publish schema tiers, rich-text paragraph/text subset (SP-F4a round-trip run here before it is fixed), Project render-model v1 with the export schema version, and RouteRef/MediaRef path functions. The PRD-H1/H2/H3 handoffs land before the Project schema is fixed. The contribution log (LR-2) starts here. Built incrementally: each mandatory gate lands in the story that first needs it and is blocking by the milestone that requires it; the earliest spikes never wait on unrelated tooling.

## Outcome

Every later epic builds on a workspace whose boundaries, shared contracts and mandatory CI gates already hold, so mistakes are caught on the pull request instead of on staging.

## Requirements

- R1 (parent R48): public bundle analysis shows no CMS, editor or admin-only modules; the check blocks merge.
- R2 (parent R57): a committed browserslist defines the supported browsers (current and previous Chrome, Edge, Firefox, Safari incl. iOS Safari and Android Chrome) and Playwright runs Chromium, Firefox and WebKit.
- R3 (parent R59): every CI build runs automated accessibility checks; serious and critical violations block merge.
- R4 (parent R63): no secret can be committed: pre-commit and CI secret scanning block it; only `.env.example` is tracked.
- R5 (parent R64): dependency and security scanning runs in CI; critical applicable findings block, low-confidence or non-exploitable ones are routed to review.
- R6 (parent R66): build, type checks, lint, tests of critical functionality, the accessibility baseline and critical security checks block merge, each by the milestone that requires it.
- R7 (architecture AD-2): imports follow the dependency-direction diagram; an import-boundary lint blocks violations, including any cycle.
- R8 (architecture AD-3): migrations are hand-written SQL run by a separate runner under a dedicated migration role with lock and statement timeouts; DB types are regenerated in CI on PostgreSQL 18, and on 17 in a conditional job while 17 stays an approved fallback, and any diff fails (hand-written fallback if kysely-codegen fails).
- R9 (architecture Consistency Conventions, AD-6, AD-8, AD-11, AD-18, AD-24): packages/contracts is the single browser-safe source of the ProblemCode registry and problem+json shape, the visibility and removal status values and their CMS mapping, the Project draft and publish schema tiers, the rich-text paragraph/text subset, Project render-model v1, the export schema with its export schema version, and the RouteRef/MediaRef path functions.
- R10 (architecture Validation Gates SP-F4a): the paragraph/text subset converts bidirectionally with the candidate editor before the rich-text schema is relied on.
- R11 (architecture Consistency Conventions, Contribution log; parent R70): the contribution log exists from the first commit and records what AI proposed and what the Owner changed or rejected, never in commit trailers.

## Constraints

- Stack versions and starter overrides per architecture Stack (no Tailwind, no Cache Components, telemetry off in CI, explicit AGENTS.md choice); every dependency pinned exactly with a committed lockfile (AD-22).
- CI hardening from the first workflow: third-party actions pinned by commit SHA, no `pull_request_target` (AD-20, AD-22).
- Finalized PRD and UX documents change only through `bmad-prd` / `bmad-ux` Update with Owner approval (initiative Decision).
- Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).

## Done when

- Implemented: the five units build in one pnpm workspace; contracts v1 exist; the real-PostgreSQL harness (18, plus the conditional 17 job) and migration runner run in CI.
- Every MVP-mandatory CI gate (R1–R7) blocks merge no later than the first story whose code it guards, and all of them before epic 9 promotes anything.
- Verified: a deliberately violating pull request (boundary import, committed secret, serious axe violation, failing PostgreSQL test, CMS module in the public bundle) is blocked; the evidence is recorded in the epic folder.
- SP-F4a result recorded and the MVP PRD/UX handoffs landed (or answered by a dated Owner Decision) before the Project schema story starts.

## Boundaries

- Not here: staging environment and deploys (epic 4), product endpoints (epic 5), public-ui components and the token pipeline (epic 6), publication workflows (epic 9).
- Must not block: epic 3's SP-A3 go/no-go starts without this epic; epic 2's V1, V2 and V3 need only the minimal workspace story.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Stack; Invariants AD-2, AD-3; Consistency Conventions; Validation Gates SP-F4a
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/implementation-readiness.md, §1 rows Monorepo skeleton and packages/contracts; §3 consolidated handoffs (PRD and UX Updates of 2026-11-07)

## Notes

- Assumption: the MVP PRD handoffs (story 3) and the spike-independent UX handoffs UX-H4 cells, H6, H8, H9 (story 10) land here as Owner-run stories, because several MVP epics wait on them (Sofia: shared decisions live in the opening epic). UX-H5 and H7 were replaced (visibility and removal statuses) and landed with the other handoffs in the Owner-approved UX Update of 2026-11-07.
- Decision: 2026-11-07, Owner. No refactor sweep in this epic. Sweeps elsewhere stay bounded cleanup and verification, never containers for unfinished requirements.
- Open question: ESLint vs Biome and Testcontainers vs a CI PostgreSQL service (architecture Deferred) are settled inside the stories that introduce them, with a dated Decision.
- Decision: 2026-11-09, Owner (story 1.2). Linting is ESLint 9 with eslint-config-next, typescript-eslint and eslint-plugin-import (AD-2 boundaries and cycles); formatting is Prettier with defaults and `eslint-config-prettier`, checked in CI. Biome rejected: no Next.js rule set, partial jsx-a11y coverage, riskier boundary and cycle checks for R7. ESLint 10 rejected until the import, react and jsx-a11y plugins support it. Testcontainers vs a CI PostgreSQL service stays open for story 1.7.
- Gates: SP-F4a (5) accepted 2026-11-12 with schema adjustments (see architecture Validation Gates).
- Decision: 2026-11-07, Owner. Tracer bullet is entry 1 (minimal workspace), because SP-1, SP-4, SP-9 and SP-F1 need only it; handoff story 3 runs in parallel because it needs no code.
- Decision: 2026-11-07, Owner (Simplification A, B, J; REPLAN by Sofia). 1.4 (visibility and removal statuses instead of the publication status enum), 1.6 (export schema + Zod validation instead of the bundle digest) and 1.7 (PostgreSQL 17 job conditional) amended; their criteria went back to `refined: false`. 1.1's description now names V1, V2, V3.
- Open question: 2026-11-07. Stories 1.3 (PRD handoffs) and 1.10 (UX handoffs) look satisfied by the Owner-approved PRD and UX Updates of 2026-11-07; only the Owner marks them done (their dependents 1.6, 6.6, 8.1, 8.12 and 9.12 wait on them).
- Decision: 2026-11-12, Owner. SP-F4a accepted with schema adjustments (`evidence/sp-f4a-rich-text.md`). On Tiptap 3.33.1 (Chromium only), the paragraph/text subset loads and reads back without text loss: 17/20 samples exact, 2 normalized (adjacent text merged, `content: []` omitted) and 1 unsupported (empty doc). On the edit path, `\r`/`\n` in text is silently turned into spaces. Story 1.6 enforces R1–R6 in the stored schema (≥1 paragraph; ≤1 text node per paragraph; empty paragraph without `content`; non-empty text, no U+0000, well-formed UTF-16; strict objects; no `\r`/`\n` in text) and encodes the canonical structure instead of relying on Tiptap to repair invalid stored documents. Intentional inline line breaks belong to SP-F4. All 18 paste fixtures yielded schema-valid docs; dropped blank lines count as loss, and paste fidelity and other engines go to SP-F4. The manual paste check was skipped with approval. This approves the provisional schema direction, not the production editor.
