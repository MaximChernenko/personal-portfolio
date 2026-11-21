---
title: 'Refactor sweep'
type: 'chore'
ticket: '9'
created: '2026-11-22'
status: 'ready-for-dev'
baseline_revision: '04e7c16fb750d061ccb264e5c27fccad76b922c3'
route: 'full'
route_source: 'pinned'
risk: 'low'
review: ''
review_source: ''
lenses_ran: []
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epic 5 left about 30 deferred or Owner-raised findings across the 5.1–5.8 plans and `deferred-work.md`. Epic 9 needs to know which are settled, which it owns, and which are accepted residuals (AC1). Nothing may regress on PostgreSQL 18 and 17 (AC2).

**Approach:** An audit found **no code, contract, migration or test defect** that is safe to fix without adding behaviour. The sweep is documentation only. It records each finding's disposition (matrix below), fixes three verified README inaccuracies, appends a short `deferred-work.md` section for the ownership facts the audit established, and reruns the full regression gate. Story 5.8's approved `done` closure is Commit 1.

## Owner Decisions (2026-11-22, invocation)

1. **Story 5.8 closure approved:** the first, separate `docs(bmad)` commit of this story's PR, only after explicit commit authorization. Evidence, re-checked 2026-11-22: PR #31 head `410412a285b1c2eb901af7b9b43f530dbf690517`, PR run `44955306055` (7/7); merge `04e7c16fb750d061ccb264e5c27fccad76b922c3` (parents `2403d6c…`, `410412a…`), merge tree = head tree `3ce9f5c`; post-merge run `44955939226` (7/7); independent GitHub review by the Owner with no blocking findings (GitHub holds no review objects, so the plan is the record); branch gone locally and remotely; `main` clean = `origin/main`.
2. **Scope:** no endpoint, feature, lifecycle behaviour, migration, infrastructure change, broad refactor, abstraction, test framework or new documentation process. Previous Owner Decisions stand.

## Owner Decisions (2026-11-22, plan review)

3. **One complete plan.** The plan stays one document at about 2,500 tokens, because the matrix below is AC1's evidence. Keep these four outcomes distinct: 12 resolved findings, 14 intentionally deferred findings, no actionable production-code defect, no unresolved requirement gap. `deferred-work.md` gets only genuinely new dispositions, ownership clarifications and handoffs, never a copy of the audit.
4. **pg-pool acquire timeout (D15): Option A, accepted non-blocking limitation.** Under artificial pool saturation, some requests may get 500 instead of the preferable retryable 503. This story adds no contract, error mapping or infrastructure for it.
   - Document it accurately in README "Known limits" and in a `deferred-work.md` entry.
   - Revisit if real production load or concurrent-session behaviour makes it significant, for example in deployment capacity planning (epic 4) or CMS concurrency work (epic 8).
   - A connection pooler does not by itself fix the error classification.
   - No new story is created for it.
5. **Documentation-only scope.** The three README corrections are approved:
   - `apps/api/src/domain/` and its existing static-import boundary;
   - the pg-pool saturation limit;
   - "Queries will use Kysely" becomes "Queries use Kysely".

   No change to production code, contracts, migrations, API behaviour, dependencies or tests unless a concrete defect is discovered.
6. **Epic 5 staging verification (D13).** Epic 5 being implementation-complete stays distinct from its staging verification. Story 4.5 is the proposed owner of the staging smoke dependency. The handoff goes in a `deferred-work.md` entry under the existing convention: the PO adds the link to the ticket tree, and `bmad-build` never writes ticket files. Nothing claims the external staging gate has passed.

## Boundaries & Constraints

**Always:** existing `deferred-work.md` entries and other stories' plans are never edited (append only); ticket files are never written; each disposition cites its evidence (Owner Decision, plan row, file or command).

**Never:** changes under `apps/`, `packages/` or `apps/api/migrations/`; new tests; a ProblemCode; mapping pg-pool errors by message text.

## I/O & Edge-Case Matrix — Disposition of Epic 5 findings

| # | Finding (source) | Disposition | Evidence / owner |
|---|---|---|---|
| R1 | Monotonic `edit_version`, Working Copy-only grants (5.2 → 5.3) | Resolved | `0003` trigger + column grants |
| R2 | `../` imports in `apps/api` (5.2 row 1) | Resolved | 5.2 OD 8, `#api/*` |
| R3 | 5.6 needs `content_reference` INSERT/DELETE (5.5) | Superseded | 5.6 OD 2 → D6 |
| R4 | `FOR UPDATE` vs `FOR NO KEY UPDATE` (5.3 row 13, 5.5) | Settled | 5.6 OD 3; revisit trigger recorded |
| R5 | API can add/clear a live item's Working Copy (5.5 row 7) | Resolved | Save adds (5.6), Discard clears (5.7) |
| R6 | 412 `savedAt` after a Discard (5.6 row 20) | Resolved | 5.7 OD 2 (`discarded`) |
| R7 | Privileged DELETE+re-INSERT and TRUNCATE (5.5 rows 1–2) | Settled | 5.5 OD 9, 10; README |
| R8 | Body parsed before 404/428 (5.3 row 2, 5.7 row 2) | Accepted deviation | README Discard paragraph |
| R9 | Later `BEFORE UPDATE` trigger (5.3 row 7) | Accepted, documented | README `0003` paragraph |
| R10 | First PG function / identity column (1.7 handoff, reached in Epic 5) | Resolved | `REVOKE EXECUTE … FROM PUBLIC` in `0003:43`, `0004:101`; identity typing 5.2 row 3 |
| R11 | 5.1 residuals: malformed-HTTP JSON, `onSend` after backstop, "already sent" warning | Accepted | README "Known limits" |
| R12 | Wrong pointer in 5.6 deferred entry (5.6 row 5); 5.8 log numbering (row 5) | Resolved | Current text; 5.8 OD 10 |
| D1 | `savedFrom` provenance (5.3 OD 2) | Deferred | epic 7 sessions, 8.5 |
| D2 | Publish: grants, snapshot columns, slug check; never set `discarded_at`; 412 `published`; readiness call order | Deferred | 9.5 (5.5 OD 1, 5.7 OD 2, 5.8 OD 6) |
| D3 | `ACCESS SHARE` on `published_revision` vs a future migration's lock order (5.6 rows 9, 19) | Deferred, owner made concrete | 9.5, whose migration adds `published_revision` columns |
| D4 | Unpublish clears `discarded_at` when it materializes a Working Copy | Deferred | 12.1 / 12.2 |
| D5 | Delete removes `content_reference` rows first (RESTRICT order) | Deferred | 12.3 Guarded Delete |
| D6 | Working-slot references, live-slot write design, Discard of working refs | Deferred | first reference-bearing field (epic 14 / AD-18) with 9.5 |
| D7 | Media reference targets | Deferred | epic 15 |
| D8 | Any new write raising `edit_version` without a Working Copy clears `discarded_at` | Deferred rule | the story adding that path |
| D9 | CMS: never auto-retry on 412; Discard with neither body nor `Content-Type`; conflict UX | Deferred | 8.5, 8.6 |
| D10 | CMS list uses `GET /api/projects` as served | Deferred | 8.2 |
| D11 | Public Work index ordering (5.4 OD 3) | Deferred by Owner Decision | Work index stays unticketed (epic 6 Decision 2026-11-10); not a new gap |
| D12 | Restore must rotate `db_epoch` before traffic; epoch read pre-wait (5.3 row 5, 5.6 row 22) | Deferred | 11.6 post-restore procedure (AD-21) |
| D13 | Epic 5 "staging-verified" criterion: "linked when epic 4 is planned" | Deferred, proposed owner (OD 6) | 4.5 smoke tests (verify names 401/404 on protected routes); PO adds the link; external gate not passed |
| D14 | Timing-sensitive race tests; one unexplained 5.6 failure (5.6 row 12, 5.7 row 4) | Monitored residual | 0 failed CI runs since Epic 5 began (last 100 runs: 3 failures, all ≤ 2026-11-14, two deliberate red branches); keep the output of the next failure |
| D15 | pg-pool acquire timeout → 500 instead of 503 (5.3 row 6) | Accepted non-blocking limitation (OD 4) | README "Known limits"; revisit trigger in `deferred-work.md`; no story |
| — | Unresolved requirement gaps | None found | — |

</frozen-after-approval>

## Code Map

- `README.md:126-140` (API section) -- no mention of `src/domain/` or the `boundaries/apps/api/domain` ESLint rule added in 5.8. Add one bullet.
- `README.md` "Known limits" bullet -- add the pool-acquire limit (D15, OD 4).
- `README.md:142` -- "Queries will use Kysely" is stale; Kysely is in use.
- `apps/api/src/adapters/http/problem.ts:163-197` -- `LOCK_FAILURES`, `toProblemCode`: the pool error is a bare `Error("timeout exceeded when trying to connect")` with no `code` (`pg-pool@3.14.0/index.js:224`). The same timer also fires when the DB host is unreachable (`:250-262`), so a 503 `lock_timeout` mapping would mislabel outages. Do not change.
- `_bmad-output/initiative-portfolio-cms/deferred-work.md` -- append `## Story 5.9 (Refactor sweep)` in the `source_plan`/`summary`/`evidence` format.
- `story-publish-readiness-check-for-the-publish-tier-plan.md` -- `status: 'built'` → `'done'` plus a Completion block in `83ab6de`'s format.
- `docs/contribution-log.md` -- Story 5.8 `### 2026-11-22: Completion`; Story 5.9 plan and implementation entries.

## Tasks & Acceptance

**Execution:**
- [ ] **Commit 1 `docs(bmad)`: Story 5.8 closure** (OD 1), on `story/5-9-refactor-sweep` from `main` at `04e7c16`, only on an explicit commit request. Re-check `git fetch`, `gh pr view 31`, `gh run view 44955306055 44955939226`, `git log -1 --format=%P 04e7c16`. Update the 5.8 plan and the contribution-log Completion. Then delete memory `story-5-8-closure-pending` and its `MEMORY.md` line. Effort: not reported.
- [ ] `README.md` -- the three edits of OD 5, wording consistent with the 5.8 plan and README style. The pool limit says: some requests may get 500 `internal_error` rather than a retryable 503, nothing is written, and it is accepted and non-blocking.
- [ ] `deferred-work.md` -- append `## Story 5.9 (Refactor sweep)` with only the new facts (OD 3):
  - D3: owner made concrete, 9.5.
  - D13: proposed owner 4.5; the PO links it; the external gate has not passed (OD 6).
  - D15: accepted limitation, revisit trigger, a pooler is not a fix (OD 4).
  - R10: the 1.7 handoff is resolved by `0003`/`0004`.
- [ ] This plan -- Implementation Notes, a concise Owner Learning Summary, verification record. `docs/contribution-log.md` -- the Story 5.9 implementation entry, appended under the existing plan-decisions entry.

**Acceptance Criteria:**
- Given the matrix, when the Owner reviews it, then every Epic 5 deferred or Owner-raised finding has exactly one disposition with evidence and an owner or a revisit trigger (documented manual check, AC1).
- Given the final tree, when the full gate and the PostgreSQL 17 integration run complete and the PR's seven CI jobs run, then all pass (CI-verifiable, AC2).
- Given `git diff --stat main`, then nothing under `apps/`, `packages/` or `apps/api/migrations/` changed.

## Verification

**Commands (once, on the final tree):**
- Full CI-order gate from `CLAUDE.md`, with `TEST_DATABASE_ADMIN_URL` set to the PostgreSQL 18 container -- expected: all 14 steps pass. `test:integration` there is the Epic 5 suite (342 tests at `04e7c16`).
- `pnpm test:integration` with the PostgreSQL 17 container -- expected: same count, all pass.
- Remote: PR CI, seven jobs, including Integration (PostgreSQL 18) and (PostgreSQL 17).

No new tests, mutation or stress runs: nothing executable changes. Review: the `bmad-build` quick lens only (DoD 5; low risk, so no independent pass).

## Implementation Notes

## Plan Change Log

## Review Triage Log
