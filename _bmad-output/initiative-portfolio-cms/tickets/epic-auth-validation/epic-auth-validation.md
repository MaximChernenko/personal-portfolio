---
type: epic
title: "Better Auth security verified or AU-1 reopened"
parent: initiative-portfolio-cms
covers: []
after: []
refined: true
status: done
risk: high
---

# Better Auth security verified or AU-1 reopened

## Description

SP-A3 reduced to the AU-1 go/no-go (re-sliced 2026-11-07, Owner-approved Simplification C; ~12 h cap): A3-1..A3-4, A3-20, A3-21 (TOTP replay under concurrency) and A3-22 (concurrent backup-code consumption) run against the pinned better-auth release (1.7.29, the latest stable 1.7.x release, frozen at SP-A3 (3.1) Plan start on 2026-12-06 (Owner Decision 2026-12-06)) inside a throwaway Fastify + PostgreSQL harness. Every other SP-A3 check (A3-5..A3-19, enrolment token, 2FA-disable blocked, layered throttling and its negative tests) is epic 7's permanent regression suite (7.11): no security check is removed, only the duplication. (SP-A1 and SP-A2 are V3 in epic 2.) Ends with a pass/fail evidence record per check; failure of A3-1..A3-4 or A3-20 reopens AU-1. De-risks R20, R21, R24.

## Outcome

The Owner knows, from recorded evidence, whether the pinned Better Auth release passes the checks whose failure would reopen AU-1 or a core auth decision, before any auth-sensitive code is written.

## Requirements

- R1 (architecture Validation Gates SP-A3 A3-1..A3-4, A3-20; AD-14, AD-15; parents R20, R21): the security context (enrolment, recovery, owner) is written only by trusted server-side hooks, cannot be forged or upgraded in place, and is enforced on every enumerated endpoint; the raw stored session token cannot authenticate without the signing secret.
- R3 (Validation Gates SP-A3 A3-21, A3-22; AD-14; parents R21, R24): two simultaneous requests with one valid TOTP code never both succeed, and one backup code consumed concurrently succeeds at most once.
- R5 (Validation Gates SP-A3 rules; AD-14): the go/no-go checks run against the exact pinned published version (1.7.29, the latest stable 1.7.x release, frozen at SP-A3 (3.1) Plan start on 2026-12-06 (Owner Decision 2026-12-06)) with source reads citing its release tag; the re-run before any Better Auth version change is epic 7's regression suite (7.11).

## Constraints

- On failure: A3-1..A3-4 or A3-20 reopen AU-1 (Better Auth); A3-21 → R1 replay mechanism or an upstream fix; A3-22 reopens backup-code storage. Never fall back automatically to a custom auth system (AD-14).
- The harness is throwaway; reusing it in epic 7 requires review and tests like product code (Validation Gates). The checks moved out of this epic (A3-5..A3-19, enrolment token, 2FA-disable, layered throttling and its negative tests) are owned by epic 7's story 7.11 and must pass before epic 7 counts as verified.
- No real Owner credential, TOTP seed or production secret is used; harness secrets are generated locally and never committed (AD-22).
- Timeboxes are caps, not estimates. Reaching one without conclusive evidence is recorded as inconclusive or failed with the remaining uncertainty and options for the Owner; never marked passed, never auto-extended. `refined: true` means plan approved, evidence pending (Owner Decision 2026-11-07).
- Every story in this epic carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07); significant or unfamiliar work adds a "can explain it" note (C1, architecture Consistency Conventions).

## Done when

- Every go/no-go check (A3-1..A3-4, A3-20, A3-21, A3-22) has a verdict of pass, fail, inconclusive or not run (after an early stop) with evidence in `tickets/epic-auth-validation/evidence/`.
- AU-1 is recorded as confirmed, or reopened with the failing checks, by the Owner.
- The checks handed to epic 7's regression suite (7.11) are listed in the verdict; throttling thresholds and session limits stay provisional until 7.11 fixes them.
- PRD-H9 (landed in the 2026-11-07 PRD Update as conditional on AU-1) is confirmed by the verdict, or revised if AU-1 is reopened.

## Boundaries

- Not here: product auth code, CMS surfaces and the permanent regression suite (epic 7, 7.11); proxy trust and hash cost on real hosts (V3 in epic 2).
- Starts immediately; waits on no other epic.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14, AD-15; Validation Gates SP-A3; Deferred (TOTP replay mechanism, throttling thresholds)
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/auth-round-2.md, §7 SP-A3 table
- learning — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/learning-explainer.md, Auth foundations; Auth with a framework

## Notes

- Decision: 2026-12-09, Owner (Simplification 2). Epic closed: 3.1 passed; groups 2–4 and the verdict stay dropped; the remaining invariants are 7.1 and 7.4 integration tests.
- Decision: 2026-11-07, Owner. First entry is group 1, the AU-1 go/no-go checks, so a fatal result costs the least effort.
- Decision: 2026-11-07, Owner (Simplification C; REPLAN by Sofia). Epic re-sliced to one spike (3.1, ~12 h cap, verdict included); total cap 12 h (was 41 h).
- Dropped: 2026-11-07. Groups 2–4 (3.2–3.4) and the separate verdict (3.5) are removed; A3-21/A3-22 moved into 3.1, the remaining checks into 7.11, the verdict into 3.1. Dependent repointed: 7.1 → 3.1.
- Gates: SP-A3 AU-1 go/no-go (run 2026-12-06/07 in 3.1; verdict accepted by the Owner 2026-12-07, AU-1 confirmed; `evidence/sp-a3-go-no-go.md`).
- Decision: 2026-12-06, Owner (Story 3.1 refinement; recorded by Sofia). D1–D4 approved with clarifications: re-pin to the latest stable 1.7.x frozen at Plan start (no prerelease); A3-21 needs a positive control and overlap evidence, A3-22 overlap at the consumption boundary, and missing controls make a result inconclusive; the working notes' extra A3-21/A3-22 properties go to 7.11; isolated harness on PostgreSQL 18 with a committed lockfile and the early-stop rule. Details in the 3.1 ticket's Notes.
- Decision: 2026-12-07, Owner (SP-A3 verdict, Spike 3.1). **AU-1 confirmed on better-auth 1.7.29**, accepted with the documented limitations (`evidence/sp-a3-go-no-go.md`). A3-1..A3-4, A3-20, A3-21 and A3-22 passed (A3-22 on one challenge and on two challenges); the early stop never triggered. This is a framework feasibility verdict, not production authentication security approval. The recovery finding's recommendation is approved: the recovery context must not expose the existing TOTP secret through `get-totp-uri`, the current recovery allowlist is not approved for production, and the recovery re-enrolment flow is resolved in epic 7; the finding does not reopen AU-1. The 7.11 handover in the evidence is mandatory downstream. Effort tracking waived.
