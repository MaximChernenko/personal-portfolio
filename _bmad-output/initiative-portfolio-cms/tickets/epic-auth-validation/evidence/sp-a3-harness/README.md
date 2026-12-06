# SP-A3 harness (disposable)

Spike code for [`../sp-a3-go-no-go.md`](../sp-a3-go-no-go.md). It is not product code, not part of the pnpm workspace and not run by `pnpm test` or CI. Reusing any of it in epic 7 needs review and tests like product code (7.11).

Pinned exactly, with the lockfile committed: better-auth 1.7.29, fastify 5.12.8, kysely 0.29.8, pg 8.23.1, typescript 6.0.3. Node 26.13.0. PostgreSQL 18.6 (`postgres:18.6`, README digest) on loopback.

Re-run from this folder:

```sh
pnpm install --ignore-workspace --frozen-lockfile
pnpm exec tsc --noEmit
node src/checks.ts   # about 65 min: A3-21 is paced by one fresh TOTP code per 30 s step
RERUN=1 node src/checks.ts   # about 7 min: A3-1..A3-3, A3-4, A3-20, two-challenge A3-22; re-evaluates results.json's A3-21
```

`results.json` is the full run (run 1, before the review patches) and is never written by `RERUN=1`, which writes `results-rerun.json` (run 2) instead.

The runner drops and recreates the `pf_sp_a3` database on `HARNESS_ADMIN_URL` (default `postgres://postgres@127.0.0.1:54338/postgres`, a disposable container with `trust` auth). Never point it at a server holding real data. Secrets, passwords and TOTP seeds are generated per run in memory and reach the server processes only through their environment; nothing is written to disk except the redacted `results.json`.

Files:
- `src/db.ts`: Kysely and `pg` pool, the framework schema through better-auth's own `getMigrations`, the harness tables (`session_security_context`, `totp_claim`, `enrolment_token`, `harness_observation`), and the Kysely plugin that records `twoFactor` reads and writes per request (AsyncLocalStorage) and holds the A3-22 pair barrier.
- `src/app.ts`: the system under test. better-auth config, the context writer (`hooks.after`), the R2 guard (`hooks.before` on `/two-factor/verify-totp`), the policy map and the gate (first root `onRequest` hook), the Fastify mount of `/api/auth/*`, and the harness routes. Spawned by the runner as a child process; runner-only switches `GUARD=off` (A3-21 control) and `BARRIERS=on` (paired runs) are read at startup.
- `src/client.ts`: cookie jar, HTTP client, an independent RFC 6238 TOTP generator, backup-code fetch through the server-only `viewBackupCodes`, and the observed-outcome probes.
- `src/checks.ts`: the runner. A3-1..A3-3, A3-4, A3-20, A3-21, A3-22 in order with the early stop; writes `results.json` and prints the tables. `PAIRS` and `CONTROL_PAIRS` exist only for quick local iterations; the recorded run uses the defaults (100 and 5).
