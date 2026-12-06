---
id: 1
type: spike
title: "SP-A3 AU-1 go/no-go: are the security context, session token, TOTP replay and backup codes safe on the pinned better-auth 1.7.x release?"
parent: epic-auth-validation
covers: [R1, R3, R5]
after: []
refined: true
hitl: true
risk: high
gate_status: pending
---

# SP-A3 AU-1 go/no-go: are the security context, session token, TOTP replay and backup codes safe on the pinned better-auth 1.7.x release?

## Description

**Question.** Can better-auth, pinned at the latest stable 1.7.x release frozen at Plan start, carry the checks whose failure reopens AU-1 or a core auth decision? Those checks are: an unforgeable security context enforced on every endpoint; a raw stored token that cannot authenticate; TOTP replay refused under concurrency; and backup codes that cannot be consumed twice.

**Hypothesis.**
- `session_security_context` is written only by trusted after-hooks, so no client path forges or upgrades it.
- The gate enforces the context on every enumerated endpoint.
- A raw stored token cannot authenticate on any enabled session path without the signing secret.
- Two simultaneous requests with one valid TOTP code never both succeed. This is tested with our replay guard (R2 claim-before-verify). Whether the frozen release has TOTP replay tracking of its own is answered at its tag (see Notes). If it has, the evidence records it, and the upstream option in the architecture's Deferred table is reconsidered at the verdict.
- One backup code consumed concurrently succeeds at most once.

**Who waits.**
- AU-1 (Better Auth) and PRD-H9's condition.
- Epic 7: every auth-sensitive story waits on the verdict, starting with 7.1. 7.1 also takes the version this spike freezes.
- Reduced on 2026-11-07 from SP-A3 group 1 plus A3-21 and A3-22 (formerly group 3). The verdict, formerly 3.5, is part of this spike.
- Every other SP-A3 check runs as epic 7's permanent regression suite (7.11).

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/evidence/sp-a3-go-no-go.md`, then the epic's Notes and the initiative Notes as a dated Decision (AU-1 confirmed or reopened).

**Human steps.**
- The Owner reviews the evidence and dates the verdict.
- The Owner writes the teach-back.

## Approach

**Timebox:** 12 h of Owner effort (Claude Code assisted). Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- None: starts on day 1. Local PostgreSQL 18 (container) and Node per the Stack.
- Independent of V2 (2.2): no shared accounts, repositories, workflows, tokens or local state. It may run during V2's unattended window.

**Version (Owner Decision 2026-12-06, D1):**

1. At Plan start, take the latest stable 1.7.x release from npm. Never a beta, release candidate, canary or other prerelease; 1.8 is not adopted.
2. Verify the published version.
3. Review every release note from 1.7.19 up to that version for changes to two-factor, session, cookie, backup-code, verification and hook code, and record the relevant changes in the evidence. At the frozen tag, re-check the facts the architecture states for 1.7.18: the `storeBackupCodes` and `accountLockout` defaults, the accepted Kysely range against the Stack's Kysely, and whether 1.8 is still a prerelease.
4. Freeze the exact version in the harness lockfile.
5. Write the version, and any re-checked fact that changed, into the architecture Stack table, AD-14 and the SP-A3 Validation Gates row, this epic's R5, and 7.1 and epic 7's R8. Those references now say the version is frozen here.
6. Base every source-level finding on the frozen release's tag or its published package, never on the development branch. The working notes' source findings were read from `main`; re-read them at the tag before relying on them.

**Experiment:**

1. **Build the harness.**
   - Stack: Fastify, Kysely/PostgreSQL 18 and the frozen better-auth, with only the email/password and two-factor plugins, plus `disableSignUp`.
   - The gate with per-context allowlists.
   - `session_security_context`, written only by after-hooks.
   - The R2 replay guard, through supported hooks only.
2. **A3-1..A3-3.**
   - Try to obtain, forge or upgrade the owner context without TOTP:
     - on the sign-in path;
     - through every other endpoint of the core and the two enabled plugins, including update-user and update-session if present;
     - by replaying hook inputs;
     - by in-place upgrade.
   - Try a stale or missing context, a context taken from a revoked session, and enrolment's replacement session.
3. **A3-4.**
   - From the frozen release's source, list every way a request can present a session token. That covers cookie names, including prefixed variants, plus headers and body or query fields.
   - Copy a raw session token from the database.
   - Try it on every enabled endpoint that reads a session, in each of those forms: the raw value, a stripped signature and a forged signature.
   - Record the cookie format and signing algorithm.
4. **A3-20.**
   - Build the endpoint list from the framework's router at runtime, together with the harness routes.
   - Compare it with the route policies (AD-15: `public`, `owner`, `export`) and the gate's per-context allowlists (AD-14). An endpoint without exactly one policy fails the check.
   - The list includes password change, factor enrolment and removal, backup-code generation and viewing, session listing and revocation, and every path that can grant or escalate Owner access.
   - Record the observed result per context.
5. **A3-21.**
   - Run the positive control first: the same harness with the replay guard disabled, concurrent pairs with one valid code, showing the unprotected race.
   - Check that a single request with a fresh valid code succeeds with the guard enabled.
   - Then send 100 pairs of simultaneous requests with the guard enabled. Each pair uses a fresh, valid challenge and code, so expiry or earlier use cannot decide the result.
   - Record how many guarded pairs overlapped inside the guard's claim step.
   - Count zero-success, single-success and double-success pairs separately. A success is a session actually created with the owner context, never an HTTP status alone.
   - This tests replay mechanism R2, the verification candidate in the architecture's Deferred table; it is not this epic's retired R2.
6. **A3-22.**
   - Check that a single request with a fresh, unused backup code on a fresh sign-in challenge succeeds.
   - Consume one fresh, unused backup code twice concurrently on a fresh, valid sign-in challenge, 100 times.
   - Count zero-success, single-success and double-success pairs separately. A success is the code actually consumed and a session actually created, never an HTTP status alone.
   - Record how many pairs overlapped at the consumption boundary: both requests read the stored codes before either write committed. Simultaneous HTTP starts do not count as overlap.
7. **Atomicity review.**
   - For the replay guard and for the frozen release's backup-code consumption, name the atomic primitive (for example a unique constraint or a conditional update).
   - Name the interleavings it covers and any it does not.
   - The test counts support the review; they are not proof under every interleaving.
8. **Write the verdict.**
   - Each check's result.
   - AU-1 confirmed or reopened.
   - The decision each failure triggers.
   - The list of checks and properties handed to 7.11.

**Rules:**

- **Version pin:** the harness pins the frozen better-auth version exactly with a committed lockfile. Source reads cite that release's tag (AD-14, AD-22).
- **Harness isolation:** the harness lives in the epic's evidence folder, outside the pnpm workspace, with its own committed lockfile. Production code, dependencies, the root lockfile and CI are unchanged.
- **Secrets:** harness secrets are generated locally and never committed. No real Owner credential or TOTP seed is used.
- **Throwaway harness:** reuse in epic 7 needs review and tests like product code.
- **Scope (D3):**
  - The spike keeps the replay-guard properties these checks depend on: the claim is scoped to user, authenticator and verification context, and the claim is atomic.
  - No production-grade key management, key lifecycle or retention infrastructure, and no unrelated auth features.
  - The deferred properties listed under Notes are handed to 7.11 and never claimed as verified here.
- **Inconclusive results (D2):**
  - A missing positive control or missing overlap evidence makes that check inconclusive, never a pass.
  - Inconclusive is also the result when the TOTP control shows no double success, or when no pair overlapped.
- **Early stop:** a confirmed failure of A3-1..A3-4 or A3-20 stops the experiment. The verdict then records AU-1 reopened and marks the remaining checks "not run".
- **Timebox:**
  - If the timebox is reached without conclusive evidence, record the result as inconclusive (or failed), name the remaining uncertainty and its impact, and present options to the Owner.
  - Never mark the gate passed, and never extend the timebox automatically (Owner Decision 2026-11-07).
- **Verification class:**
  - Every criterion is a documented manual check.
  - The evidence record names the harness environment (frozen better-auth version, PostgreSQL and Node versions), the date and the observed results, and the Owner dates the verdict.
  - The harness is disposable, not CI. The checks become CI-verifiable only in 7.11.
- **Status:**
  - `refined: true` means this plan and its criteria are Owner-approved (re-approved 2026-12-06).
  - It never means the experiment ran, the gate passed or the assumption is verified.
  - Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **The frozen version is a verified stable 1.7.x release; its relevant release-note changes since 1.7.18 and the re-checked 1.7.18 facts are recorded; every source citation is at its tag; and the architecture, R5, 7.1 and R8 name it**
   Verify: `evidence/sp-a3-go-no-go.md`, environment section; the architecture Stack row, AD-14 and the SP-A3 Validation Gates row; this epic's R5; the 7.1 entry and epic 7's R8
2. **A3-1, A3-2 and A3-3 each pass, fail or are inconclusive, with the request sequences recorded for every attempt in experiment step 2, including the revoked-session context and enrolment's replacement session**
   Verify: same file
3. **A3-4 passes, fails or is inconclusive, with the raw token tried in every presentation form the frozen release accepts, on every enabled endpoint that reads a session, each result recorded; a check limited to one cookie form is inconclusive**
   Verify: same file, raw-token table
4. **The endpoint enumeration (A3-20), generated from the router at runtime, lists every framework and harness endpoint, including the categories in experiment step 4, with its policy and observed result per context; any endpoint without exactly one policy fails the check**
   Verify: same file, enumeration table
5. **A3-21 reports the double successes of the unguarded control, the single valid-code check, the zero-, single- and double-success counts over 100 guarded pairs, and the guarded pairs that overlapped inside the claim step. It passes only if the single check succeeds, every guarded pair has exactly one success, the control shows at least one double success and at least one guarded pair overlapped; a zero- or double-success pair fails it; a missing control or overlap makes it inconclusive**
   Verify: same file, concurrency table
6. **A3-22 reports the single valid-code check, the zero-, single- and double-success counts over 100 concurrent pairs, and the pairs that overlapped at the consumption boundary. It passes only if the single check succeeds, every pair has exactly one success and at least one pair overlapped; a zero- or double-success pair fails it; missing overlap makes it inconclusive**
   Verify: same file, concurrency table
7. **For the replay guard and for backup-code consumption, the atomicity review names the atomic primitive and the interleavings it covers and does not cover**
   Verify: same file, atomicity section
8. **The verdict states AU-1 confirmed or reopened, the decision each failure triggers, and the checks and properties handed to 7.11, and the Owner has accepted it with a date**
   Verify: same file, verdict section with the Owner's dated note
9. **Each check is stated as pass, fail, inconclusive or not run (after an early stop) against the criteria above; after an early stop, criteria 2–7 are met by stating "not run" for the checks skipped; "implemented" is never reported as "verified", and no deferred property is claimed as verified**
   Verify: the verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/epic-auth-validation.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-14, AD-15; Stack (better-auth); Validation Gates SP-A3 AU-1 go/no-go; Deferred (TOTP replay mechanism)
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/auth-round-2.md, §7 (§7.1 source findings read from `main`; §7.4 A3-21 and A3-22 extended definitions)
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.memlog.md, version CORRECTION 2026-11-06 (source facts re-read at the 1.7.18 release)
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §C
- dependent — _bmad-output/initiative-portfolio-cms/tickets/epic-owner-auth/tickets/tickets.toml, entries 1 (7.1) and 11 (7.11)

## Notes

- On failure:
  - A3-1..A3-4 or A3-20 fail → reopen AU-1 (Better Auth).
  - A3-21 fail → R1 replay mechanism or an upstream fix.
  - A3-22 fail → reopen backup-code storage.
  - Never fall back automatically to custom auth (AD-14).
- Check beyond the criteria (high risk): an independent AI review of the gate, hooks and replay guard against AD-14's context rules.
- Human step: the Owner reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for the architecture and why.
- The harness folder is `evidence/sp-a3-harness/`. It is installed with `pnpm install --ignore-workspace`, like the SP-F4a harness but with its lockfile committed.
- Handed to 7.11, not verified here: the extended properties in the architecture working notes §7.4.
  - A3-21: raw codes never stored or logged; HMAC with a dedicated key outside the database; claim TTL covering the validity window plus skew; safe release on failure; interrupted claims fail closed; re-enrolment and recovery start a new scope.
  - A3-22: encrypted backup-code storage, with algorithm and key source; generation, viewing, consumption and regeneration limited to the right contexts; exposure under database-only versus database-plus-key compromise.
- Open question: does the frozen better-auth release track TOTP replay itself? The working notes found no replay tracking on `main` on 2026-11-06. The spike answers it at the frozen tag.
- The working notes' §7.1 call that backup codes are stored plain by default came from `main`. It was already corrected for 1.7.18 in the architecture memlog on 2026-11-06. It is re-checked at the frozen tag.
- Decision: 2026-11-07, Owner (Simplification C). SP-A3 was reduced to this go/no-go (~12 h cap). Groups 2–4 and the separate verdict were dropped; their remaining checks moved to 7.11.
- Decision: 2026-12-06, Owner (Story 3.1 refinement; D1–D4 approved with clarifications):
  - **D1. Version.**
    - Re-pin to the latest stable 1.7.x release at Plan start and freeze it in the harness lockfile. Verify the release and its relevant changes first. No beta or prerelease.
    - Update the Stack table, AD-14 and the 7.1 references.
    - Base source findings on the pinned release.
    - Any later Better Auth upgrade re-verifies the critical security invariants before it merges (AD-14).
  - **D2. Concurrency.**
    - A3-21 needs a meaningful positive control showing the unprotected race, plus evidence of real concurrency with the guard enabled.
    - A3-22 needs overlap at the consumption boundary, not just simultaneous HTTP starts.
    - A missing control or missing overlap means inconclusive, never a pass.
    - The atomicity of the implementation is reviewed. 100 passing pairs are not proof under every interleaving.
  - **D3. Scope.**
    - The working notes' additional properties are handed to 7.11 explicitly.
    - Properties needed for the validity of these checks stay here: replay-guard scope and atomicity.
    - No production key management, lifecycle infrastructure or unrelated auth features.
    - No deferred property is claimed as verified.
  - **D4. Harness.**
    - An isolated `evidence/sp-a3-harness/` folder outside the pnpm workspace, with a committed lockfile and PostgreSQL 18 only.
    - Production code and dependencies stay unchanged.
    - The early-stop rule for fatal failures is kept.
  - **A3-4** covers every enabled session-authentication path, not only one cookie representation.
  - The timebox and the minimal evidence requirements are unchanged.
- Decision: 2026-12-06, Owner (ticket-check answer; tightens AC5 and AC6):
  - Every guarded concurrent pair in A3-21 and A3-22 must have exactly one success. Zero-, single- and double-success pairs are counted and reported separately, and a zero- or double-success pair fails the check.
  - A standalone single-request check confirms that a valid code works.
  - Every attempt uses a fresh, valid challenge and code, so expiry or earlier use cannot invalidate the experiment.
  - A success means the observed outcome: a session created for TOTP sign-in, a code consumed for backup codes. An HTTP status alone is not a success.
  - The positive control, the overlap evidence and the atomicity review stay as approved.
