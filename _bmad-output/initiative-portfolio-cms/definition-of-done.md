# Definition of Done: Portfolio CMS stories

Every story's plan lists only what this file does not cover. Rewritten 2026-12-09 for Simplification 2 (`simplification-proposal-2026-12-09.md`, Owner approval section); the earlier Owner decisions of 2026-11-07 and 2026-11-09 are kept where they still apply. The workflow itself is in CLAUDE.md, "Delivery workflow".

## Four kinds of verification

Every acceptance criterion belongs to exactly one class, and the plan says which when it is not CI:

- **CI-verifiable.** An automated check in CI proves it: unit, integration on real PostgreSQL, lint or a build check. This is the default.
- **Local automated check.** Playwright or axe proves it, run locally during Build and Review; CI has no browser or accessibility tests (Owner Decision 2026-12-22, CLAUDE.md "CI Philosophy"). The plan and the PR record the command and the result on the final tree.
- **Documented manual check.** A person checks it, for example an Owner visual approval, a wording judgement or a screen-reader pass. The plan records who checked it, when and what was observed.
- **External real-provider gate.** Only evidence from real infrastructure proves it: access protection, served headers, proxy behaviour, removal, restore, a drill. The result goes into `docs/staging-checklist.md` with the environment, date and observations.

Passing CI never proves a hosting, recovery or security property that needs real-world evidence. Until its external check is recorded, such a property is *implemented*, not *verified*.

## Every story

1. Every CI-verifiable criterion passes as an automated check in CI, and every local automated check passes on the final tree with its result recorded. Every manual check and external gate the story names has its record, or the story says it stays *implemented, not verified* and the check is listed in `docs/staging-checklist.md`.
2. Tests sit at the lowest level that proves the property (CLAUDE.md "CI scalability"): unit first; real PostgreSQL for SQL, constraints, transactions, concurrency and the auth invariants; Playwright on Chromium for real-browser behaviour, run locally, with `@cross-engine` only where engine-sensitive. Security and data-integrity changes get a focused test per failure path in the criteria. Prefer deterministic tests over repeated experiments, and focused regression tests after a localized fix.
3. The CI gates in force pass: types, lint and import boundaries, unit and integration tests, build, secret scan, dependency audit, public-bundle composition, tokens. A change that can reach a served page also passes the local browser suite, with no new serious or critical axe violation.
4. Nothing sensitive is committed or logged: no secret, token, credential or private content in the repository, images, CI logs, artifacts or caches.
5. One focused review of the change (`bmad-build`, quick by default), with material findings fixed. An additional or independent review only when a concrete significant risk warrants it, for example a change to authentication, a migration that touches existing data, deployment credentials or backup and restore. A high-risk label alone does not trigger it.
6. A change to behaviour covered by the ops runbook, the secret inventory or CLAUDE.md updates it in the same change.
7. Status is honest. *Implemented*, *verified* and *done* stay distinct; branch protection, deployment safety and external security properties are never claimed without evidence.
8. **Done** means: the criteria are satisfied, the review findings are resolved, every external check the story owns is recorded (or explicitly left open), CI is green, and the Owner has approved the merge.
9. Claude writes a short Owner Learning Summary in the plan (below).
10. Effort tracking is optional: when the Owner reports hours, one line in `effort-log.md`; never invented, never blocking.

## Owner Learning Summary

AI-generated learning material, headed as such, written after implementation. Keep it short and useful: what was built and how it works, why this approach, the important pitfalls and failure modes, and what is verified versus still open. A few lines for trivial or UI changes; more depth with examples for backend, auth, database, concurrency, publishing and infrastructure work. The reader is an experienced frontend developer learning backend and full-stack engineering. The Owner does not rewrite or approve it, and it never blocks `done`. It meets every older "can explain it" or "teach-back" requirement.

## Spikes

A spike only when an uncertainty cannot be settled safely inside the story that needs it: timebox at most 4 hours, prove it in product code where possible, and close with a dated Owner verdict in the plan. Spike code is disposable unless reviewed and tested like product code.

## Documentation

One home per fact: requirements in the PRD, architecture decisions in the AD text, backlog and status in `tickets.toml` and plan frontmatter, story decisions and verification in the plan, external evidence in `docs/staging-checklist.md` (or an evidence record when a gate needs more). Do not append decision notes to epic, initiative or memlog files for ordinary technical decisions; the contribution log records only significant AI-vs-Owner decisions (LR-2).
