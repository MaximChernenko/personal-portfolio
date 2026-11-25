---
title: 'Refactor sweep'
type: 'chore'
ticket: '9'
created: '2026-11-22'
status: 'done'
baseline_revision: '04e7c16fb750d061ccb264e5c27fccad76b922c3'
route: 'full'
route_source: 'pinned'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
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
- [x] **Commit 1 `docs(bmad)`: Story 5.8 closure** (OD 1), on `story/5-9-refactor-sweep` from `main` at `04e7c16`, only on an explicit commit request. Re-check `git fetch`, `gh pr view 31`, `gh run view 44955306055 44955939226`, `git log -1 --format=%P 04e7c16`. Update the 5.8 plan and the contribution-log Completion. Then delete memory `story-5-8-closure-pending` and its `MEMORY.md` line. Effort: not reported.
- [x] `README.md` -- the three edits of OD 5, wording consistent with the 5.8 plan and README style. The pool limit says: some requests may get 500 `internal_error` rather than a retryable 503, nothing is written, and it is accepted and non-blocking.
- [x] `deferred-work.md` -- append `## Story 5.9 (Refactor sweep)` with only the new facts (OD 3):
  - D3: owner made concrete, 9.5.
  - D13: proposed owner 4.5; the PO links it; the external gate has not passed (OD 6).
  - D15: accepted limitation, revisit trigger, a pooler is not a fix (OD 4).
  - R10: the 1.7 handoff is resolved by `0003`/`0004`.
- [x] This plan -- Implementation Notes, a concise Owner Learning Summary, verification record. `docs/contribution-log.md` -- the Story 5.9 implementation entry, appended under the existing plan-decisions entry.

**Acceptance Criteria:**
- Given the matrix, when the Owner reviews it, then every Epic 5 deferred or Owner-raised finding has exactly one disposition with evidence: every finding is either resolved, explicitly accepted with a documented rationale, or deferred with a named owner or revisit trigger (documented manual check, AC1; wording per Owner Decision 8).
- Given the final tree, when the full gate and the PostgreSQL 17 integration run complete and the PR's seven CI jobs run, then all pass (CI-verifiable, AC2).
- Given `git diff --stat main`, then nothing under `apps/`, `packages/` or `apps/api/migrations/` changed.

## Verification

**Commands (once, on the final tree):**
- Full CI-order gate from `CLAUDE.md`, with `TEST_DATABASE_ADMIN_URL` set to the PostgreSQL 18 container -- expected: all 14 steps pass. `test:integration` there is the Epic 5 suite (342 tests at `04e7c16`).
- `pnpm test:integration` with the PostgreSQL 17 container -- expected: same count, all pass.
- Remote: PR CI, seven jobs, including Integration (PostgreSQL 18) and (PostgreSQL 17).

No new tests, mutation or stress runs: nothing executable changes. Review: the `bmad-build` quick lens only (DoD 5; low risk, so no independent pass).

## Implementation Notes

- Build 2026-11-22 on `story/5-9-refactor-sweep` at `04e7c16` (`baseline_revision`), planning artifacts uncommitted. No commit was requested, so Commit 1 (the Story 5.8 closure: 5.8 plan `done` with its Completion block, the contribution-log Completion entry, the memory deletion) was skipped and stays reserved for the first authorized commit, as in Stories 5.4 and 5.8. Nothing was committed.
- `README.md`, the three Owner Decision 5 edits:
  - API section: a **Domain core** bullet after **Imports**: `apps/api/src/domain/` holds framework-free rules (today only `checkProjectPublishReadiness`), and `boundaries/apps/api/domain` limits the static imports of its non-test files to `@portfolio/contracts`, `./…` and `#api/domain/…`, with no `..` segment; dynamic `import()` and `require()` are not covered (5.8 Decision 9).
  - API **Known limits**: the pg-pool acquire limit (Decision 4). After 5 s (`CONNECTION_TIMEOUT_MS`) with every pool connection busy, some requests may get 500 `internal_error` rather than a retryable 503, nothing is written, and the limit is accepted and non-blocking. It also says why the error is not mapped to `lock_timeout`: the acquire error fires when every pool slot stays taken, by busy connections or by attempts hanging on an unreachable database, and neither it nor the new-connection timeout error carries a SQLSTATE or is a lock wait (`pg-pool@3.14.0/index.js:216-225`, `:250-277`); message-text mapping is excluded (corrected in review, see Plan Change Log). A pooler would not by itself change the classification.
  - Database: "Queries will use Kysely" became "Queries use Kysely".
- `deferred-work.md`: appended `## Story 5.9 (Refactor sweep)` with four entries in the `source_plan`/`summary`/`evidence` format: D3 (owner 9.5), D13 (proposed owner 4.5, the PO links it, external gate not run), D15 (accepted limitation, revisit trigger, a pooler is not a fix) and R10 (the 1.7 handoff resolved by `0003:43`, `0004:101` and 5.2 review row 3). Existing entries were not edited.
- Evidence checked while writing: `REVOKE EXECUTE … FROM PUBLIC` at `0003_project_save.sql:43` and `0004_published_revision_storage.sql:101`; story 4.5 is epic 4 `tickets.toml` entry 5, whose verify names 401/404 on protected routes; 9.5 owns the `published_revision` snapshot columns and grants (Story 5.5 deferred entry, Owner Decision 1); the existing Story 5.3 deferred entry already records the D15 reproduction.
- No change under `apps/`, `packages/` or `apps/api/migrations/`, and no test, contract, dependency or ProblemCode change. No concrete defect was found that would have reopened that scope.
- Not done here: the `bmad-build` quick review lens, the plan's `built` status, and remote CI (it needs a PR, which needs commit and push authorization).
- The `bmad-build` quick review ran on 2026-11-22; its patches are listed in the Review Triage Log.
- Commit 1 at commit time: `docs/contribution-log.md` already holds the uncommitted Story 5.9 entries, so it cannot be staged by path. Non-interactive method: build the intermediate file (the `HEAD` version plus only the Story 5.8 `### 2026-11-22: Completion` entry, placed above `## Story 5.9`), write it with `git hash-object -w <file>`, stage it with `git update-index --cacheinfo 100644,<blob>,docs/contribution-log.md`, stage the 5.8 plan by path and commit; then add the Completion entry above `## Story 5.9` in the working-tree file (which then holds both) and stage it for the later Story 5.9 commit.

**Verification record (final tree, 2026-11-22):**
- Full gate in CI order on PostgreSQL 18.6 (`TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres`): all 14 steps passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1128 tests in 27 files), `test:integration` (342 in 10 files), `test:build` (6 in 2 files), `build`, `tokens:check`, `check:workflows`, `audit:deps` (only the known dev-only `minimatch` GHSA-g3hv-75wg-m249 review finding), `check:bundle`, `test:e2e` (98 passed on three engines).
- `pnpm test:integration` on PostgreSQL 17.12 (`…:54317`): 342 passed in 10 files. Both containers run the digest-pinned README images.
- After the gate only this plan and `docs/contribution-log.md` changed; `pnpm format:check` passed again on the final tree.
- `git diff --stat main`: only `README.md`, `deferred-work.md`, `docs/contribution-log.md` and this plan; nothing under `apps/`, `packages/` or `apps/api/migrations/` (AC3).
- AC1 (documented manual check): the matrix gives each finding one disposition with evidence. Every finding is either resolved, explicitly accepted with a documented rationale, or deferred with a named owner or revisit trigger (wording per Owner Decision 8). The Owner reviewed it at the build review.
- AC2: local part passed; the PR's seven CI jobs have not run yet. **Implemented and locally verified, not `done`.**
- Build orchestrator, independently, on the final tree after the review patches (2026-11-22). Fresh digest-pinned README containers; stopped afterwards.
  - Full gate in CI order on PostgreSQL 18.6: all 14 steps passed. `test` 1128 in 27 files; `test:integration` 342 in 10 files; `test:build` 6; `test:e2e` 98 on three engines; `audit:deps` only the known dev-only `minimatch` GHSA-g3hv-75wg-m249.
  - `pnpm test:integration` on PostgreSQL 17.12: 342 passed in 10 files.
  - `git diff --stat 04e7c16 -- apps packages`: empty.
- Owner build review (2026-11-22, Decisions 7–8):
  - **Decision 7.** The Owner accepted the documentation-only implementation:
    - the three README corrections and the four `deferred-work.md` entries;
    - the findings inventory (12 resolved, 14 intentionally deferred), with no actionable production-code defect and no unresolved requirement gap;
    - no runtime, contract, migration, test, dependency or infrastructure change;
    - the local verification on PostgreSQL 18.6 and 17.12;
    - the seven quick-review fixes, including the distinction between pg-pool acquire timeouts, connection failures and PostgreSQL lock timeouts.

    The dev-only `minimatch` advisory stays acknowledged and non-blocking.
  - **Decision 8.** AC1's wording becomes "every finding is either resolved, explicitly accepted with a documented rationale, or deferred with a named owner or revisit trigger". R8, R9 and R11 stay accepted with no artificial owner or trigger, which resolves review row 4. A documentation-only clarification: no further tests or review cycle.
  - **Authorized:** the Story 5.8 closure as the first, separate commit, the Story 5.9 commits, the push, the PR and CI. Merge and `done` need separate approval after an independent GitHub review.
  - **After this note:** only plan and contribution-log text changed, so formatting was rechecked (Prettier) and the gate was not rerun.
- Commits on `story/5-9-refactor-sweep` (from `04e7c16`), evidence re-checked first (`git fetch`, `gh pr view 31`, `gh run view 44955306055` and `44955939226`, `git log -1 --format=%P 04e7c16`):
  - Commit 1 (Story 5.8 closure): `881ac58efb2246eb950b05290890b44f959f6344`. Only the 5.8 Completion hunk of `docs/contribution-log.md` was staged, through an intermediate file, `git hash-object -w` and `git update-index --cacheinfo`. The `story-5-8-closure-pending` memory and its `MEMORY.md` line were then deleted.
  - Commit 2 (approved plan, `ready-for-dev` state, with the plan-decisions entry): `6d1d5487ff3a2564e58272b3065b7cc44fd5a7ed`.
  - Commit 3 (README): `f0ffb0ed5a71f388d1d2b708427b6613683fe47a`.
  - Commit 4 (this build, review and Owner record) follows.

**Completion (2026-11-26):**
- **PR #32** (`story/5-9-refactor-sweep`; commits `881ac58` (Story 5.8 closure), `6d1d548`, `f0ffb0e`, `c0f526e`): PR run `44959889320` on head `c0f526eed816ab296316e4172fea1064f222d034` passed all seven jobs.
- **Independent review of PR #32:** the Owner reviewed head `c0f526e` directly on GitHub and approved it with no blocking findings. GitHub holds no review objects for PR #32, so this plan is the record. The local build review is in the Review Triage Log.
- **Accepted residual risks and deferrals:**
  - the pre-existing dev-only `minimatch` advisory, acknowledged and non-blocking;
  - the accepted findings R8, R9 and R11, and the 14 intentionally deferred findings, each with its owner or revisit trigger (Owner Decisions 7 and 8);
  - the pg-pool acquire limit as documented.
- **Merge:** merged on 2026-11-21 at 23:08:54 UTC as merge commit `fd7a74e5c51ef715ed53594e0aad6d6875713df5` (parents `04e7c16fb750d061ccb264e5c27fccad76b922c3`, `c0f526eed816ab296316e4172fea1064f222d034`). The merge tree equals the head tree (`0a0197c`).
- **`main`:** the `push` run `44960335549` on `fd7a74e` passed all seven jobs.
- **Branch:** every branch commit is in `main`. The branch is gone locally and on GitHub.
- **Owner Learning Summary:** present below.
- **Re-checked 2026-11-26** before the Story 2.1 commits, with `gh pr view 32`, `gh run view 44959889320` and `gh run view 44960335549`, and `git log -1 --format=%P fd7a74e`.
- **Owner:** authorized this closure on 2026-11-26 (the Story 2.1 post-review instruction). The closure is its own `docs(bmad)` commit, the first in the Story 2.1 PR, as the CLAUDE.md Branches rule allows. Epic 5's status is not changed here: Epic 5 is implementation-complete, staging verification is still pending, and its recording stays a separate Owner decision.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Plan Change Log

- **2026-11-22, review:** the Code Map's `problem.ts` bullet ("the same timer also fires when the DB host is unreachable") is superseded. In `pg-pool@3.14.0/index.js` the queue timer (`:216-225`) raises `timeout exceeded when trying to connect`, while a new client that cannot connect gets `Connection terminated due to connection timeout` (`:250-277`). The README, `deferred-work.md`, contribution-log and Owner Learning Summary wording now says the acquire error fires when every pool slot stays taken for 5 s, by busy connections or by attempts hanging on an unreachable database, and neither error carries a SQLSTATE or is a lock wait, so neither is mapped to `lock_timeout`. The frozen block and the Code Map are unchanged.

## Review Triage Log

Quick lens (iteration 0; context-free reviewer, inspection only). Each finding was checked by the orchestrator against the cited source. Verdicts: 1 medium, 6 low, 1 rejected (low: its fix edits this plan). Patches were applied by the implementer and read back by the orchestrator.

| # | Finding | Verdict | Route | Evidence |
|---|---------|---------|-------|----------|
| 1 | README "Known limits", the D15 entry, the contribution log and OLS §3 claimed the pool-acquire error is the same one an unreachable database produces | medium | patch | Confirmed in `pg-pool@3.14.0/index.js`: the queue timer (`:216-225`) raises `timeout exceeded when trying to connect`; a new client's timeout gives `Connection terminated due to connection timeout` (`:250-277`). Durable docs gave a wrong rationale. Reworded in all four places: the acquire error fires when every slot stays taken (busy connections, or attempts hanging on an unreachable database), and neither error has a SQLSTATE or is a lock wait. Plan Change Log records that the Code Map bullet is superseded. |
| 2 | D13 entry: "401/404 on protected routes" can be read as accepting 404, against Epic 5's "401 before lookup" | low | patch | Confirmed: `epic-project-content-api.md` "Done when" and 4.5's verify text. A direct sentence: the 4.5 smoke set must include an unauthenticated request for a nonexistent Project id that expects 401, never 404. |
| 3 | R10 entry said "Resolves" while `EXECUTE` still defaults to `PUBLIC` for every future function | low | patch | Confirmed: `0001_baseline.sql:10-17` sets default privileges for tables and sequences only; `0003:43`, `0004:101` revoke per function. The entry now says resolved for those functions and carries the rule forward (notably a `SECURITY DEFINER` live-slot function). Frozen row R10 is unchanged: it cites exactly those two functions. |
| 4 | AC1 says "an owner or a revisit trigger", but R8, R9 and R11 (accepted) name neither, and D11 omits its trigger | low | reject | The fix edits this build's plan (AC wording or the frozen matrix). Owner Decision 3 classifies R1–R12 as resolved or settled, which needs no owner. D11's trigger ("the Project page dependency chain is ready", `epic-public-project-page.md:77`) lives in the decision the row cites. Raised to the Owner at the checkpoint. Resolved by Owner Decision 8 (2026-11-22): AC1 now reads "resolved, explicitly accepted with a documented rationale, or deferred with a named owner or revisit trigger"; R8, R9 and R11 get no artificial owner or trigger. |
| 5 | D3 names only 9.5; 9.2's migration (publication, lane, outbox tables; `after = ["5.5", "1.4"]`) runs earlier and may lock the same tables | low | patch | 9.2's entry confirms an earlier migration; whether it locks `published_revision` is unverified (not refined). Direct correction: 9.5 is the "first known owner", and the 5.6 rule still applies to any earlier migration such as 9.2's. |
| 6 | Contribution-log plan-decisions item (2) omits "test framework" and says "new process" | low | patch | Confirmed against Owner Decision 2. Now quoted exactly (5.8 Decision 10 precedent). |
| 7 | Implementation Notes and OLS §5 say the quick review has not run | low | patch | True once the review ran. An appended Implementation Notes bullet (append-only) and an updated §5; `built` is set by the coordinator after verification. |
| 8 | Commit 1 cannot be staged by path: `docs/contribution-log.md` already holds the uncommitted 5.9 entries, and `git add -p` is interactive | low | patch | True: not a defect in the diff but an execution gap. An Implementation Notes bullet records the non-interactive method (an intermediate file staged with `git hash-object -w` and `git update-index --cacheinfo`). |

## Owner Learning Summary

_AI-generated learning material; the Owner does not rewrite or approve it._

**1. What was implemented.** No code. Story 5.9 audited every deferred or Owner-raised Epic 5 finding and gave each one disposition in the matrix above: 12 resolved, settled or accepted (R1–R12), 14 deferred with a named owner or revisit trigger (D1–D14), the D15 limitation accepted, no actionable production-code defect, no unresolved requirement gap. Three README sentences were corrected and four new ownership facts were appended to `deferred-work.md`.

**2. How it works.** The interesting mechanism is D15. `apps/api/src/adapters/db/client.ts` creates a `pg.Pool` (default `max` 10) with `connectionTimeoutMillis: 5000`. When all ten connections are checked out (say, Saves waiting on one held row lock), the eleventh request waits in pg-pool's queue; after 5 s pg-pool rejects it with `new Error("timeout exceeded when trying to connect")`, which has no `code`. `toProblemCode` in `problem.ts` maps only PostgreSQL SQLSTATEs `55P03` and `40P01` to 503 `lock_timeout`, so this error becomes 500 `internal_error`. Because the request never got a connection, nothing was written either way.

**3. Why this approach.** Mapping that error to 503 would need either its message text (brittle across pg-pool versions, and excluded by the Boundaries) or a wrapper that tags acquire failures. And the acquire error is not a lock wait: it fires whenever every pool slot stays taken for 5 s, whether by busy connections or by connection attempts still hanging on an unreachable database, and neither it nor pg-pool's separate new-connection timeout error (`Connection terminated due to connection timeout`) carries a SQLSTATE, so a "retry, it's just a busy lock" 503 could mislabel a real outage. A single-Owner CMS does not reach ten concurrent writes, so the Owner accepted the limitation with a revisit trigger (production load, epic 4 capacity planning, epic 8 concurrency) instead of adding contract surface now. A connection pooler such as PgBouncer moves where queuing happens but does not change how this error is classified.

**4. Important details.** "Implementation-complete" and "staging-verified" are different claims: Epic 5's staging criterion (401 before lookup through the real pipeline) is an external gate, proposed for story 4.5, and has not run. Deferred entries are append-only, so a resolution (R10) is a new entry pointing at the old one rather than an edit. D14 (timing-sensitive race tests) stays monitored: keep the output of the next failure.

**5. Verification.** The full CI-order gate passed locally on PostgreSQL 18.6 and the integration suite (342 tests) on 17.12, on the final tree; nothing executable changed, so no new tests were written. The `bmad-build` quick review ran on 2026-11-22 and its patches were applied (Review Triage Log). Not yet run: the PR's seven CI jobs and the Owner's AC1 review of the matrix.
