---
title: 'SP-A3 AU-1 go/no-go on better-auth 1.7.29'
type: 'chore'
ticket: '1'
created: '2026-12-06'
status: 'done'
baseline_revision: '044d575a36455392d0d80054ea7f66c419549f01'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick', 'ad14-security']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** AD-14, AD-15, AU-1 and PRD-H9 are conditional on the SP-A3 go/no-go, and every auth-sensitive story in epic 7 (starting with 7.1) waits on its verdict. No check has run. Gate status: **not run, pending**.

**Approach:** better-auth is frozen at **1.7.29**. That was done at Plan start on 2026-12-06: it is npm `latest`, published 2026-11-28 with SLSA provenance; GitHub release v1.7.29 is not a prerelease, commit `1e479e3ef6690fac21e8e17b81eef2794c808d60`; 1.8 is still `1.8.0-beta.12`; no GHSA affects ≥ 1.7.18. The architecture, R5, 7.1 and R8 already name it. A disposable Fastify + Kysely + PostgreSQL 18.6 harness on exactly that version runs A3-1..A3-4, A3-20, A3-21 and A3-22 in ticket order, with an early stop. An atomicity review follows, then a verdict the Owner dates, in `evidence/sp-a3-go-no-go.md`.

## Boundaries & Constraints

**Decisions (Owner, 2026-12-06, plan approval):**
- The frozen version better-auth 1.7.29 is approved.
- All four plan choices are approved, as written in the Design Notes:
  1. A3-21 pairs use two separate fresh challenges with one fresh code, paced.
  2. Overlap is made deterministic with runner-only pair barriers (before the guard's INSERT; after each request's `twoFactor` read). Unobservable overlap means inconclusive.
  3. A3-4 runs through the gate and gate-less, each with a valid-cookie control.
  4. A minimal enrolment-token stand-in is used, and its properties are left to 7.11.
- The full plan (~4.5k tokens) is kept and not split.
- Scope, ticket ACs 1–9, the early-stop rules and the 12 h timebox are unchanged.
- No further planning or review cycle before Build.

**Always:**
- The ticket's Approach, Rules, ACs 1–9 and the 2026-12-06 Owner Decisions (D1–D4, AC5/AC6 tightening) are the contract. This plan only fixes how they are run.
- Pin exactly: better-auth `1.7.29`, fastify `5.12.8`, kysely `0.29.8`, plus `pg` and `typescript`, all exact. Commit the lockfile. Install with `pnpm install --ignore-workspace`. Node 26.13.0. PostgreSQL `postgres:18.6@sha256:e3d24f69…3c42` (README digest) on loopback, `trust`, no volume, under its own container name and port.
- Configure only emailAndPassword (`disableSignUp`) and `twoFactor` (`storeBackupCodes: 'encrypted'`), with `cookieCache` off and `disableSessionRefresh`. Use the framework defaults otherwise, and record them.
- Write `session_security_context` only in our `hooks.after`, as our own table with an FK to `session` `ON DELETE CASCADE`. It is never an `additionalField`.
- The gate runs as the first root `onRequest` hook and fails closed. Every route, including `/api/auth/*`, is checked against the policy map before the framework runs.
- Count an outcome as a success only when it is observed in the database: a session row exists and authenticates, a context row exists, a code was consumed. An HTTP status is never enough.
- Cite every source finding at tag v1.7.29 or the published 1.7.29 tarball.
- Generate secrets, the Owner password and TOTP seeds per run, in memory. Never commit them or write them to results. Results never contain a token, cookie, code or secret value.
- Early stop: a confirmed failure of A3-1..A3-4 or A3-20 stops the run. The remaining checks become "not run" and the verdict proposes reopening AU-1.

**Never:**
- Change product code, `apps/*`, `packages/*`, the root `package.json` or lockfile, CI, or `tooling/ci-scope.mjs`.
- Add a production-grade claim key (HMAC or a dedicated key), TTL or release logic, or key management. Never claim any §7.4 deferred property as verified.
- Run extra experiments, use a second PostgreSQL version, or add a CI job.
- Touch the main checkout, the V2 branch, its scheduler, evidence or commits.
- Report "implemented" as "verified", extend the timebox, or log hours the Owner did not report.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Unenrolled sign-in with the enrolment stand-in token | password plus harness token | session with `enrolment` | without the token → no context, so deny |
| Enrolment verify-totp (replaceSession) | `enrolment` session | the new session has no context row and is denied, except sign-out | an `owner` here fails A3-3 |
| Sign-in plus TOTP, no prior session | `two_factor` cookie and a valid code | new session with `owner` | — |
| Sign-in plus backup code | `two_factor` cookie and an unused code | new session with `recovery` | — |
| Trusted-device sign-in, `trustDevice: true` | — | never `owner` | the gate refuses a truthy `trustDevice` |
| Forged, missing, stale (idle > 30 min) or revoked-session context | — | gate deny, with marker header | — |
| Raw database token in every form | see Design Notes | never authenticates | a valid signed cookie in the same slot must authenticate (control) |
| Endpoint missing from or duplicated in the policy map | runtime enumeration | A3-20 fails | — |
| Guarded TOTP pair | two fresh challenges, one fresh code | exactly one `owner` session | zero or two fails A3-21 |
| Concurrent backup-code pair | one fresh challenge, one unused code | exactly one consumption and one session | zero or two fails A3-22 |

</frozen-after-approval>

## Code Map

All paths are under `_bmad-output/initiative-portfolio-cms/tickets/epic-auth-validation/`.

- `evidence/sp-a3-harness/` is new and lives outside the pnpm workspace (globs `apps/*`, `packages/*`). `_bmad-output/` is in `.prettierignore` and the ESLint ignores. Its `.ts` files put a PR in CI scope `full`, which is accepted; `ci-scope.mjs` stays unchanged. Unlike SP-F4a, it must **not** gitignore `pnpm-lock.yaml`.
- `evidence/sp-a3-go-no-go.md` is new: the evidence record and the verdict.
- `epic-platform-baseline/evidence/sp-f4a-harness/` is the layout precedent: `package.json`, a short `README.md` and committed `results.json`.
- `apps/api/src/adapters/http/app.ts` and the README "Route policies" section are the pattern to mirror, never import: exactly one policy per route, the first `onRequest` hook, 404 for unmatched requests, startup fails on a missing policy.
- Source facts at v1.7.29 (`BA` = `packages/better-auth/src`, `TF` = `BA/plugins/two-factor`):
  - Token: signed cookie `{prefix}.session_token` = `value.base64(HMAC-SHA256)`, read only by `getSignedCookie` (`BA/api/routes/session.ts:93-116`; better-call 1.4.6 `crypto.mjs`). No header, body or query token in core. `__Secure-` prefix comes from https or `useSecureCookies` (`BA/cookies/index.ts:66-132`).
  - Enumeration: entries of `auth.api` that have `path` and no `metadata.SERVER_ONLY`, with the `options.method` arrays expanded (`BA/api/to-auth-endpoints.ts:114`; better-call `router.mjs:20-25`). `/ok` and `/error` are included. `send-otp` and `verify-otp` are routed even without `sendOTP`. `/update-session` exists.
  - Hooks: `options.hooks` run before plugin hooks (`BA/api/dispatch.ts:292-328`). On `/sign-in/email` the after-hook therefore sees the first-factor session, which two-factor then deletes. `replaceSession` copies session fields (`TF/session.ts:10`). The final 2FA session comes from `createSession`, which sets `newSession` (`TF/verify-two-factor.ts:94-107`).
  - Pending 2FA state: a signed `two_factor` cookie, with the verification row value = userId and a 600 s TTL (`TF/index.ts:576-590`).
  - TOTP: SHA-1, 30 s, 6 digits, ±1 step. **No replay memory** (`TF/totp/index.ts:101`).
  - Backup-code consumption: a compare-and-swap `UPDATE … WHERE backupCodes = <old ciphertext>`, answering 409 on a miss. The code is burned before the challenge is consumed (`TF/backup-codes/index.ts:359-409`; `packages/kysely-adapter/src/kysely-adapter.ts:1029-1054`).
  - Defaults: lockout 10 / 15 min, applied on the sign-in path only (`TF/constant.ts:10-11`). Rate limiting is off outside production.
  - These are source reads only. Build re-confirms them while it writes the evidence.

## Tasks & Acceptance

**Execution:**
- [x] `evidence/sp-a3-go-no-go.md` -- Environment section (AC1):
  - the frozen version and how it was verified: npm metadata, provenance, tag, lockfile integrity `sha512-UuLwvDBf…`;
  - a review of every release note from v1.7.19 to v1.7.29 (`gh release view`) for two-factor, session, cookie, backup-code, verification and hook changes;
  - the re-checked 1.7.18 facts;
  - the PostgreSQL, Node and Fastify versions and the date.
  -- Freezes the evidence for the version taken at Plan.
- [x] `evidence/sp-a3-harness/package.json`, `pnpm-lock.yaml`, `.gitignore`, `tsconfig.json`, `README.md` -- exact pins, `--ignore-workspace` install, run steps. Gitignore `node_modules` and `.state/`. -- D4.
- [x] `evidence/sp-a3-harness/src/db.ts` -- Kysely and `pg` pool. Create the framework schema with better-auth's own `getMigrations` at 1.7.29; if that is not exported, hand-write SQL from the tag's schema and record it. Our tables:
  - `session_security_context`, with an FK cascade;
  - `totp_claim`, with a unique key on (user_id, two_factor_id, scope, code);
  - an enrolment stand-in token.
  Add a Kysely plugin that records the timestamps of `twoFactor` reads and writes per request, read through AsyncLocalStorage. -- Schema and consumption-boundary instrumentation.
- [x] `evidence/sp-a3-harness/src/app.ts` -- the better-auth config, the after-hook context writer, the R2 guard (`hooks.before` on `/two-factor/verify-totp`), the policy map and gate, the Fastify mount of `/api/auth/*` through `auth.handler`, and the harness routes `/api/health` (public), `/api/owner-probe` (owner) and `/api/export-probe` (export). Runner-only switches, read at startup: `GUARD=off` for the control and `BARRIERS=on` for the paired runs. Only with `BARRIERS=on` is the `x-harness-pair` header bound to AsyncLocalStorage, so it never changes security behaviour. -- System under test.
- [x] `evidence/sp-a3-harness/src/client.ts` -- cookie jar, sign-in, TOTP code generation, backup-code fetch through the server-only `viewBackupCodes`, and observed-outcome probes (database rows plus `get-session` with the returned cookie). -- One way to judge success.
- [x] `evidence/sp-a3-harness/src/checks.ts` -- A3-1..A3-3 covers every attempt in ticket step 2, with its request sequence recorded:
  - the trusted-device and password-only paths;
  - forged `session_security_context` input on update-session and update-user, through the gate and gate-less;
  - re-verify inside `enrolment` or `recovery`, which creates no new session, so there must be no upgrade;
  - replayed hook inputs: the `two_factor` cookie reused after success;
  - an idle-stale context, the cookie of a revoked session, and enrolment's replacement session.

  It then runs A3-1..A3-3, A3-4, A3-20, A3-21 and A3-22 in order, applies the early stop, writes a redacted `results.json` and prints the tables. -- ACs 2–6, 9.
- [x] `evidence/sp-a3-go-no-go.md` -- one section and table per check (ACs 2–6), the atomicity section (AC7), and the verdict with the decision each failure triggers, the 7.11 handover (§7.4 properties plus the new findings in Design Notes) and the PRD-H9 position (AC8–9). The Owner adds the dated acceptance and the teach-back. -- Gate output.

**Acceptance Criteria:**
- Given ticket ACs 1–9, when the Owner reads the evidence, then each is met as worded there, with every check marked pass, fail, inconclusive or not run.
- Given a harness bug that refuses everything, when A3-4 or A3-20 runs, then the valid-cookie and allowed-context controls fail, so the result is inconclusive, not a pass.
- Given the finished run, when `git diff 044d575 --stat` is read, then only `_bmad-output/` changed, and the harness folder holds no secret (gitleaks clean).

## Implementation Notes

Build, 2026-12-06/07 (details in `evidence/sp-a3-go-no-go.md`, "Implementation decisions and deviations from the plan"):
- Source facts re-confirmed at tag v1.7.29; two Code Map line references moved slightly (pending 2FA state is `TF/index.ts:573-632`, the backup-code CAS `TF/backup-codes/index.ts:388-409`; "no replay memory" is `TF/totp/index.ts:316-324` plus `@better-auth/utils` 0.5.1 `verifyTOTP`). A per-challenge attempt counter (`2fa-attempts-<id>`, budget 5) exists that the Code Map did not list; it, not the CAS, decides same-challenge concurrency in A3-22.
- `getMigrations` is exported (`better-auth/db/migration`), so no hand-written framework SQL was needed.
- A session whose context is missing, stale or invalid is a fifth gate state (sign-out only), reported as its own A3-20 column.
- A3-4 adds a second gate-less mount of an identical instance with `useSecureCookies: true`, because an http instance does not read the `__Secure-` cookie name and the plan's per-slot control could not pass there otherwise; and judges each form against a decoy of the same form (unknown token), after a smoke run showed a credential-less baseline mistakes schema-validation errors for authentication.
- Pacing: one TOTP secret gives one fresh code per 30 s step, so A3-21 takes about 53 min, not ~25 min.
- The idle-stale attempt moves `last_activity_at` back 31 min in the database instead of waiting.
- Review patches (2026-12-06, after the first build): the gate's `trustDevice` stage decodes with `TextDecoder` and fails closed on an unparseable verify body; positive controls on five attempts; `enrolment-replacement-session` filed under A3-3; a BOM-prefixed `trustDevice` attempt; regeneration failures make A3-22 inconclusive; the A3-21 verdict requires guard-decided successes; a two-challenge A3-22 variant that contends the CAS. Owner constraint: no new full run. `RERUN=1` reran A3-1..A3-3, A3-4, A3-20 and the two-challenge A3-22 into `results-rerun.json` (run 2); A3-21 and the one-challenge A3-22 are retained from run 1 (`results.json`, not overwritten), A3-21's verdict re-evaluated on its data. The evidence separates retained from newly verified. New unresolved security finding for the Owner: the recovery allowlist's `get-totp-uri` returns the current TOTP secret.
- Three smoke runs (2–3 pairs) preceded the recorded run; they found and fixed two harness defects (the query-form false positive above, and `twoFactor` reads not detected because the Kysely adapter's `findOne` selects from a subquery). Only the final run's `results.json` is kept.
- **Owner verdict, 2026-12-07:** accepted. AU-1 is confirmed on 1.7.29, subject to the recorded limitations and the mandatory downstream requirements, and the recovery-finding recommendation is approved for epic 7. The dated verdict and teach-back are in `evidence/sp-a3-go-no-go.md`. Status was `built` until merge; `done` followed with the Owner's authorization (see Completion).

## Plan Change Log

## Review Triage Log

Lenses: `quick` (pinned) plus `ad14-security`, the independent AI review of gate, hooks and guard against AD-14 (ticket Notes). Both ran on the harness revision of run 1. Patches went in one batch; no further review cycle (Owner instruction 2026-12-07).

| # | Lens | Finding | Verdict | Route | Evidence / outcome |
|---|---|---|---|---|---|
| 1 | quick, ad14 | `trustDevice` gate stage fails open on an unparseable body (a BOM-prefixed JSON body reaches the framework with `trustDevice: true`) | medium | patch | `app.ts` re-parsed with `Buffer.toString` and passed on `JSON.parse` failure; better-call uses `request.json()`, which strips the BOM. Fixed: `TextDecoder` and a fail-closed deny. A new A3-1 BOM attempt got a gate deny in run 2. |
| 2 | ad14 | A3-22 on one challenge never contends the backup-code CAS: the loser fails at the challenge's attempt marker | high | patch | Run 1: 100 × `401 INVALID_TWO_FACTOR_COOKIE`, `casMisses` 0. Added a two-challenge variant. Run 2: 100/100 single, every loser `409`/`rows=0`. The one-challenge run is retained and relabelled. |
| 3 | quick | Several A3-1/A3-2 negative attempts have no positive control | medium | patch | Controls added ("control failed" ⇒ inconclusive). Run 1's observations already satisfied them (`sessionRow` true, `INVALID_CODE`, status 200). Run 2 passes with them enforced. |
| 4 | ad14 | A3-21 verdict does not assert that the guard decided the loser | low | patch | Rule now requires `lost/won` and `INVALID_CODE`. Re-evaluated on run 1's data: 100/100. |
| 5 | ad14 | A3-21 overlap is true by construction (client-side stamps after the barrier) | medium | patch (evidence) | Meets the plan's definition but proves no server-side concurrent execution. The evidence now says so; correctness rests on PK + `ON CONFLICT DO NOTHING` (atomicity review). |
| 6 | quick | `ensureCodes` ignores the regeneration status (a harness fault would read as an A3-22 fail) | low | patch | It now throws, making the result inconclusive. Run 1 and run 2: every regeneration `200`. |
| 7 | quick | `enrolment-replacement-session` filed under A3-2; the frozen matrix says A3-3 | low | patch | Refiled under A3-3 in run 2. |
| 8 | quick | Evidence finding 9 has no observation behind it | low | patch (evidence) | Marked as source read / inference. |
| 9 | quick | `appName` missing from the recorded configuration | low | patch (evidence) | Added. |
| 10 | quick | Evidence placeholders unfilled | low | patch | The implementer filled them after the run; none remain. |
| 11 | quick, ad14 | Claim key has no time step and claims never expire, so a later legitimate equal code is refused (false A3-21 fail risk ≈0.6 %/run) | low | patch (evidence) + defer | A TTL is a §7.4 property the plan forbids here. None occurred (100/100 `lost/won`). Recorded in the atomicity review and the 7.11 handover. |
| 12 | ad14 | Recovery allowlist exposes `get-totp-uri` (current secret), while `enable` throws `TOTP_ALREADY_ENABLED`: recovery can reach `owner` without re-enrolment | high | defer (Owner decision) | Confirmed at `totp/index.mjs:70-113` and `index.mjs:185`. The map is the plan-approved design under test, so changing it is a security decision for the Owner. Reported as an unresolved finding in the evidence. |
| 13 | ad14 | Code accepted in the enrolment/recovery scope can be accepted once more on sign-in (scope is in the key) | medium | defer | Follows the approved key; untested. Handed to 7.11. |
| 14 | ad14 | Only idle staleness is tested; the 7-day default lifetime applies, not AD-14's 24 h, and the gate checks no context age | medium | patch (evidence) + defer | Stated as a limitation; handed to 7.11. |
| 15 | ad14 | A guard miss records no attempt or lockout and returns `INVALID_CODE` even while locked | low | defer | Handed to 7.11. |
| 16 | ad14 | Path-normalisation probes cover only trailing slash, `//`, HEAD, DELETE and unknown paths | low | patch (evidence) | The other variants rest on source reading; the evidence says so. |
| — | ad14 | Gate first and fail-closed; context writer; switches inert in normal runs; A3-4 forms and controls | false | reject | The reviewer found no defect in these areas. |

## Design Notes

**Policy map (AD-14/AD-15).** Each runtime endpoint has exactly one entry: an AD-15 policy (`public`: reachable without a session; `owner`: needs a context in its allowlist) and an AD-14 allowlist over the states none, enrolment, recovery and owner.

| Allowed in | Endpoints |
|---|---|
| none | sign-in/email, verify-totp, verify-backup-code |
| any state | get-session, sign-out |
| enrolment | enable, get-totp-uri, verify-totp |
| recovery | enable, get-totp-uri, verify-totp, generate-backup-codes, revoke-sessions |
| owner | list-sessions, revoke-session(s), revoke-other-sessions, change-password, generate-backup-codes, owner-probe |

Every other endpoint is `owner` with an empty allowlist, blocked in every state. That includes sign-up, social and callback, the reset and verify-email flows, change-email, delete-user, link and unlink, token and account-info, update-user, update-session, `/two-factor/disable`, send-otp and verify-otp. A gate refusal carries `x-harness-gate: deny`, so "reached the framework" is observed directly, not inferred from the status code.

**A3-4 forms.** On every session-reading endpoint, tried both through the gate and on a loopback-only, gate-less mount of the framework:
- cookie `better-auth.session_token` and `__Secure-better-auth.session_token`, each as raw, `raw.` (stripped), and `raw.<forged 44-char signature>`, plus one signed with a wrong secret;
- `Authorization: Bearer`;
- body `token` / `sessionToken`;
- query `?token=`.

The positive control is the valid signed cookie in each slot. A form counts as authenticating if the endpoint resolves the user or changes database state.

**A3-21.**
- Each pair uses **two separate fresh sign-in challenges** with one fresh valid code. That is the replay case the per-challenge attempt budget cannot stop, and it makes the unguarded control deterministic.
- Codes are T or T+1, each used once and at least 5 s before it leaves the ±1 window, so a 100-pair run is paced, about 25 min.
- The guard key is (user, two_factor_id, scope = sign-in | enrolment, code), claimed by `INSERT … ON CONFLICT DO NOTHING RETURNING` before verification. A miss gets the same error as a wrong code.
- The raw code is stored only in the disposable database. That storage form is a 7.11 property and is not evaluated here.
- Overlap is made deterministic, not hoped for: with `BARRIERS=on`, both requests of a pair wait at a pair barrier (2 s timeout) right before the INSERT. A pair overlapped when both entered the INSERT before either returned. A timeout counts as no overlap.

**A3-22.**
- One fresh challenge and one unused code per pair, as in the ticket.
- The barrier sits in the Kysely plugin, after each request's `twoFactor` read returns, so both reads finish before either CAS write. Overlap means both reads completed before the first write committed, observed through timestamps.
- The loser's failure point is recorded: the CAS 409, or the challenge.
- If AsyncLocalStorage does not carry through better-auth to Kysely, overlap is unobservable and the check is inconclusive, which is reported as such.

**New findings for the 7.11 handover:**
- after-hook ordering on sign-in;
- `replaceSession` copies fields, which is why our context lives in its own table;
- routed OTP endpoints and `/update-session`;
- a CAS false conflict when two different valid codes are consumed concurrently;
- the code burned before the challenge is consumed;
- the re-verify branch has no lockout;
- rate limiting is off outside production.

**Timebox:** 12 h of Owner effort. Hours are recorded only as the Owner reports them. Reaching the cap is reported as a result.

## Verification

**Commands** (in `evidence/sp-a3-harness/`, Node 26.13.0, Docker running):
- `pnpm install --ignore-workspace --frozen-lockfile && pnpm exec tsc --noEmit` -- expected: clean; the lockfile resolves `better-auth@1.7.29` with the integrity above.
- `node src/checks.ts` against a fresh `pf_sp_a3` database -- expected: every check prints a verdict; the run ends with the early stop or after A3-22.
- `gitleaks dir .` from the harness folder -- expected: no leaks.
- In the worktree: `git diff --stat 044d575 -- apps packages tooling .github package.json pnpm-lock.yaml` -- expected: empty. Then `pnpm format:check && pnpm lint && pnpm typecheck` -- expected: pass. Playwright is skipped, because nothing served is touched.

**Manual checks:**
- The Owner reads `evidence/sp-a3-go-no-go.md`, dates the verdict and writes the teach-back.
- An independent AI review of the gate, hooks and guard against AD-14 (ticket Notes) runs in Review.

**Results on the final tree:** (run 2026-12-06 22:09–23:08 UTC)
- `pnpm install --ignore-workspace --frozen-lockfile && pnpm exec tsc --noEmit`: both exit 0; the lockfile resolves `better-auth@1.7.29` with `sha512-UuLwvDBf…+wGvg==`, identical to npm.
- `node src/checks.ts` on a fresh `pf_sp_a3` (PostgreSQL 18.6): exit 0, no early stop; A3-1, A3-2, A3-3, A3-4, A3-20, A3-21, A3-22 all **pass**; redaction self-check passed (228 known secret values absent from `results.json`).
- `gitleaks dir .` (harness folder, and the whole `evidence/` folder): no leaks.
- `git diff --stat 044d575 -- apps packages tooling .github package.json pnpm-lock.yaml`: empty. `pnpm format:check`, `pnpm lint`: pass. `pnpm typecheck`: pass after `pnpm build:contracts` (the first attempt failed only because `packages/contracts` had not been built in this worktree, as the CI order expects). Playwright skipped: nothing served is touched.
- Rerun after the review patches (`RERUN=1`, run 2, 2026-12-06 23:12–23:19 UTC, fresh `pf_sp_a3`): exit 0; A3-1 (11 attempts), A3-2 (12), A3-3 (2), A3-4, A3-20 **pass**; A3-21 re-evaluated on run 1's data **pass**; two-challenge A3-22 **pass** (100/100 single, 100 overlapped, 100 losers at the CAS with 409); 10 regenerations, all `200`; redaction self-check passed (117 values). `results.json` unchanged (same SHA-1 before and after). `tsc --noEmit` clean; `gitleaks dir .` no leaks.
- Manual checks still open: the Owner's dated verdict, and the independent AI review in Review.

## Owner Learning Summary

*AI-generated learning material (definition-of-done.md, Owner decision 2026-11-09). It meets the ticket's teach-back requirement; the Owner does not rewrite or approve it, and it never blocks `done`.*

**1. What was implemented.** A throwaway harness in `evidence/sp-a3-harness/` that runs better-auth 1.7.29 inside Fastify against PostgreSQL 18.6, plus the evidence record `evidence/sp-a3-go-no-go.md`. Four files: `db.ts` (connection, schema, query instrumentation), `app.ts` (the system under test: auth config, the context writer, the replay guard, the gate), `client.ts` (an HTTP client with a cookie jar, an independent TOTP generator, database probes) and `checks.ts` (the runner that executes A3-1..A3-4, A3-20, A3-21, A3-22 and writes `results.json`). No product code changed.

**2. How it works.**
- *Security context.* better-auth only knows "this cookie belongs to session X". The architecture adds a second fact the framework cannot express: *how* the session was born (`enrolment`, `recovery` or `owner`). That fact lives in our own table, keyed by the session id with `ON DELETE CASCADE`, and is written in exactly one place: a `hooks.after` callback that runs after better-auth's endpoint succeeded. It writes `owner` only after `verify-totp` on the sign-in path (no session came in), `recovery` only after `verify-backup-code` on that path, and `enrolment` only after a password sign-in that also presents a single-use enrolment token. Because the row is keyed by the session id, revoking the session deletes the row automatically.
- *Gate.* Fastify's first `onRequest` hook runs before any body parsing, plugin or handler. It looks up the request in a hand-written policy map (one entry per endpoint, with the contexts allowed to call it), resolves the session through better-auth, reads the context row, and refuses with `x-harness-gate: deny` unless the context is in the allowlist. Unknown paths get 404. This is the same "every route declares one policy, fail closed" pattern as `apps/api/src/adapters/http/policies.ts`, extended with per-context allowlists.
- *Replay guard (R2).* TOTP codes are valid for about 90 s and better-auth 1.7.29 has no memory of used codes, so the same code could sign in twice. The guard runs in `hooks.before` on `verify-totp` and inserts (user, authenticator, scope, code) into a table with that tuple as the primary key, using `INSERT … ON CONFLICT DO NOTHING RETURNING`. PostgreSQL guarantees only one concurrent insert of a key wins; the loser gets no row back and is answered exactly like a wrong code.
- *Making concurrency observable.* Two requests started "at the same time" over HTTP rarely overlap inside the server. The harness forces it: in paired runs both requests of a pair wait at a barrier (a promise released when the second arrives) placed exactly where the race matters, and a Kysely plugin plus `AsyncLocalStorage` timestamps the database reads and writes of each request, so the record shows that both really were inside the critical step at once.
- *Raw-token check.* The cookie is `token.signature`, where the signature is HMAC-SHA256 of the token with the server secret. The check copies the token from the database and presents it in every way a client could (cookie under both names, stripped, forged or wrongly signed signature, `Authorization: Bearer`, body, query) on every endpoint that reads a session, and compares each response with the same request carrying an unknown token. Without the secret no valid signature can be produced, so none should authenticate.

**3. Why this approach.**
- The context is *not* a better-auth `additionalField`: framework endpoints such as `update-session` can write those, and `replaceSession` copies session fields into the new session after enrolment. A separate table written only by our hook avoids both.
- The gate runs *before* the framework, so a framework endpoint we never meant to expose (sign-up, social login, OTP, `update-user`) cannot run at all, even if it has a bug.
- R2 (claim before verify) was chosen over R1 (tracking the last used time step) because it never touches the decrypted TOTP secret: less security-critical code of our own.
- The harness is a separate package with its own lockfile so the spike cannot change the product's dependencies, and it is disposable: 7.11 rebuilds these checks as reviewed tests.

**4. Important details and pitfalls.**
- Hook order matters: our `hooks.after` runs *before* the two-factor plugin's own hook, so on a password sign-in of an enrolled user it sees a session the plugin is about to delete. The writer must ignore that case.
- A3-22's loser always failed at better-auth's per-challenge attempt counter, not at the backup-code compare-and-swap. Same-challenge races are decided earlier than expected; the CAS is only the deciding point for two *different* challenges, and two different valid codes consumed at once collide there (one gets a false 409).
- A trusted-device cookie makes later password sign-ins skip the second factor inside the framework; only the gate's refusal of `trustDevice` and the context writer keep such a session from becoming `owner`.
- Framework defaults that 7.1 must override: 7-day sessions (AD-14 wants 24 h), rate limiting off outside production, backup-code regeneration does not revoke other sessions, and an enrolment-context session can outlive enrolment.
- The guard stores raw codes and never releases claims; that is acceptable only in this disposable database. Storage form, TTL and release are 7.11 properties.

**5. Verification.** All checks passed: A3-21 and the one-challenge A3-22 in run 1 (retained), the others plus the two-challenge A3-22 in run 2 after the review patches (see "Results on the final tree" above): 25 context attempts as expected (run 2), 0 of 1,476 raw-token form requests authenticated, 46 endpoints matched the policy map with 230 gate decisions as expected, 5/5 unguarded control pairs double-succeeded while 100/100 guarded pairs succeeded exactly once with overlap, and 100/100 backup-code pairs consumed the code once with overlap, on one challenge (decided by the challenge marker) and on two challenges (decided by the CAS). One security finding is open for the Owner: recovery can read the current TOTP secret through `get-totp-uri`. Still unverified: the Owner's dated verdict (so gate status stays pending), the independent AI review, every §7.4 property handed to 7.11, multi-instance behaviour, and the product implementation of all of this in 7.1/7.11. The status is *implemented and run*, not *verified* and not *done*.

## Completion

2026-12-07. **Spike 3.1 (SP-A3 AU-1 go/no-go) is `done`, authorized by the Owner** (DoD item 9; spike DoD: acceptance criteria plus the dated Owner verdict in `evidence/sp-a3-go-no-go.md`). **`gate_status: passed`** in the ticket and in `tickets.toml`. AU-1 is confirmed on better-auth 1.7.29 as a framework feasibility verdict, not production authentication security approval.

- **PR #44** (`story/3-1-sp-a3-au1-go-no-go`) had two commits:
  1. `585f6aee277d06840724830425c54bcee0072816` `docs(bmad): refine and plan the sp-a3 au-1 go/no-go spike`;
  2. `f198005417fe8d981e0680cdf0006d77a6d432ff` `feat(spike): run the sp-a3 au-1 go/no-go on better-auth 1.7.29`.
- **PR CI run `47717345023`** (`pull_request`, head `f198005`): all ten jobs passed in 2m38s wall time. The classifier printed `full`, because the harness `.ts` files sit outside the known paths, as the plan expected.

  | Job | PR | `main` |
  | --- | --- | --- |
  | Change scope | 11s | 13s |
  | Checks | 2m3s | 1m34s |
  | Tokens | 23s | 23s |
  | Secret scan | 7s | 9s |
  | Dependency audit and public bundle | 35s | 34s |
  | Integration (PostgreSQL 18) | 1m47s | 1m41s |
  | Integration (PostgreSQL 17) | 1m55s | 1m51s |
  | Browser and accessibility (chromium) | 1m49s | 2m1s |
  | Browser and accessibility (firefox) | 2m18s | 1m56s |
  | Browser and accessibility (webkit) | 1m53s | 2m24s |

- **Merge.** The Owner approved it at the reviewed head.
  - Just before merging, the head `f198005`, all ten checks and the mergeability (`MERGEABLE`, `CLEAN`) were reconfirmed. The merge was pinned to that head with `--match-head-commit`.
  - It merged on 2026-12-06 at 23:43:41 UTC as `d22aa8d1148ac1a9a0e7eea5a1ece8d869473995`, `Merge pull request #44 from MaximChernenko/story/3-1-sp-a3-au1-go-no-go`.
  - Its parents are `044d575a36455392d0d80054ea7f66c419549f01` and `f198005417fe8d981e0680cdf0006d77a6d432ff`. The merge tree equals the head tree (`c6dbdae`).
- **`main`.** The `push` run `47717926175` on `d22aa8d` passed all ten jobs in 2m44s wall time (times in the table above).
- **Local final verification** (before the PR, on the committed tree):
  - the harness's frozen-lockfile install and `tsc --noEmit` passed;
  - `pnpm format:check`, `pnpm lint` and `pnpm typecheck` passed;
  - gitleaks was clean on the evidence folder and in the pre-commit hook;
  - the diff over product paths was empty.
- **Evidence:**
  - run 1 (full, retained): A3-21 and the one-challenge A3-22;
  - run 2 (focused rerun after the review patches, newly verified): A3-1..A3-3, A3-4, A3-20 and the two-challenge A3-22;
  - every check passed, and the Owner accepted both runs with their limitations.
- **Reviews:** the bmad-build Quick lens and the independent AD-14 security review (DoD item 5). There were 16 findings (Review Triage Log): patched in one batch, recorded as limitations or 7.11 handover, or decided by the Owner (the recovery finding).
- **Repository.**
  - The merged feature branch is deleted locally and on GitHub, after every branch commit was confirmed in `main`.
  - The temporary Story 3.1 worktree is removed. This closure is kept on the local branch `closure/3-1-sp-a3-done` (from `d22aa8d`).
  - The `sp-a3-pg18` container is removed. The main checkout, the V2 branch and the V2 experiment are untouched.
- **Preserved:**
  - Owner Decisions D1–D4, the AC5/AC6 tightening and the four plan choices;
  - the 2026-12-07 verdict, its limitations and the teach-back;
  - the recovery decision: no `get-totp-uri` secret exposure in recovery, the spike allowlist not approved for production, and re-enrolment resolved in epic 7;
  - the mandatory 7.11 handover (§7.4 properties, new findings 1–16) and the 7.1 defaults, recorded in the epic 3, epic 7 and initiative Notes;
  - the three `deferred-work.md` entries.
- **Not claimed:**
  - any production authentication property;
  - any §7.4 property;
  - multi-instance behaviour;
  - the epic 7 implementation;
  - V3 and the host decision record;
  - any branch-protection property.
- **Owner** authorized marking Spike 3.1 `done` (2026-12-07). This closure is reserved for the first separate `docs(bmad)` commit of the next appropriate PR, as the CLAUDE.md Branches rule allows; no standalone documentation PR.
- **Effort:** exact Owner effort tracking was waived by the Owner for this spike. No `effort-log.md` row is recorded, and this does not block `done`.
