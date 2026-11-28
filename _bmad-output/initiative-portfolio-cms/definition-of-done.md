# Definition of Done: Portfolio CMS stories

Every story's own Definition of Done section lists only what this file does not cover. Sources: initiative C1, C5, the Owner decisions of 2026-11-07 (including the proportionality rules of the approved Simplification, §J) and 2026-11-09 (Owner Learning Summary, completion and effort rules), and the architecture's Consistency Conventions.

## Three kinds of verification

Every acceptance criterion belongs to exactly one class, and the story says which when it is not CI:

- **CI-verifiable.** An automated check in CI proves it: unit, integration on real PostgreSQL, Playwright, axe, lint or a build check. This is the default.
- **Documented manual check.** A person checks it, for example an Owner approval, a judgement about wording, or a screen-reader pass. The plan records who checked it, when and what was observed.
- **External real-provider gate.** Only evidence from real infrastructure proves it: hosting isolation, access protection, headers as served, propagation, purge, restore, a drill, or a real proxy chain. The evidence record names the environment, the date and the observations.

Passing CI never proves a hosting, recovery or security property that needs real-world evidence. A local or CI test of such a property shows the *implementation* behaves as designed. The property counts as *verified* only when its external gate evidence exists.

## Every story

1. Every CI-verifiable criterion passes as an automated check in CI. Every documented manual check and external gate the story names has its record, or the story stays *implemented, not verified*.
2. The tests sit at the levels the story names, scaled by risk. Security, data-integrity and publication stories get full negative and failure-path tests, one test per failure path in the criteria; UI components get concise observable criteria. Integration tests run on real PostgreSQL 18; PostgreSQL 17 runs only in the conditional CI job kept while 17 stays an approved fallback. Playwright on public pages and critical CMS flows (sign-in, enrolment and recovery; editor Save and conflict; Preview; Publish and visibility status; Unpublish and removal status) is Chromium-primary (Owner decision 2026-11-29, Story 6.9): Chromium runs every functional and axe test, with axe on every distinct public page. Firefox and WebKit run the tests tagged `@cross-engine`: the whole SP-7 suite, the security checks, and the engine-sensitive checks (layout and reflow, keyboard, fonts, no-JavaScript behaviour, storage) plus axe on representative pages. A new test is tagged when it is engine-sensitive, a security check or an SP-7 row. The CMS runs on Chromium only until its first critical flow; the story that adds that flow adds the Firefox and WebKit CMS projects with the same tag `grep`. Other CMS screens get Playwright on one engine plus axe. Supported browsers (`.browserslistrc`) and the WCAG 2.2 AA target are unchanged. A check already proven at one level is not repeated at another unless the story names why.
3. The CI gates in force at the time pass: types, lint and import boundaries, tests, accessibility (no new serious or critical axe violation), secret scan, dependency audit, public-bundle composition.
4. Nothing sensitive is committed or logged. No secret, token, credential or private content appears in the repository, images, CI logs, artifacts or caches.
5. The change was reviewed by the `bmad-build` review. Only high-risk security and data stories (authentication and authorization, DB transactions and migrations, publication and deployment credentials, backups and restore) also get an independent review pass (a second agent or `bmad-code-review`) focused on their invariants and failure paths.
6. A story that changes behaviour covered by a runbook, the secret inventory or `AGENTS.md` updates it in the same change.
7. The contribution log records what AI proposed and what the Owner changed or rejected, for any significant decision in the story (LR-2).
8. Status is honest. *Implemented*, *verified* and *done* are distinct. The plan says *implemented* when the code and CI checks pass, and *verified* only when the story's named verification (a staging drill, gate evidence, a measurement) has run and its evidence is recorded. Compiling or passing local unit tests never counts as verified. GitHub branch protection, deployment safety and external security requirements are never claimed as verified without evidence.
9. The build moves the plan to `built`. The story is `done` when its acceptance criteria are satisfied, the required implementation review has passed, every mandatory verification gate that applies to it has passed (or the story is explicitly scoped as implementation-only, with external verification tracked separately), no material blocker remains, and the Owner has authorized completion.
10. Effort tracking is optional. When the Owner reports hours, one line in `effort-log.md` records them by category. Missing or imprecise effort never blocks `done`, and effort is never invented.
11. Claude writes the story's Owner Learning Summary (below).

## Owner Learning Summary (Owner decision 2026-11-09)

After every implementation story, Claude writes an **Owner Learning Summary** in the story plan, headed as AI-generated learning material. It covers:

1. **What was implemented:** main changes, the modules involved and their responsibilities.
2. **How it works:** the important technical mechanisms and data flow.
3. **Why this approach:** architectural choices and meaningful trade-offs.
4. **Important details:** limitations, failure scenarios, security considerations and pitfalls.
5. **Verification:** checks performed, tests passed, and anything still unverified.

Depth follows the story: concise for simple UI or configuration stories; a deeper technical explanation with examples for backend, authentication, database, security, concurrency and publishing stories. The reader is an experienced frontend developer learning backend and full-stack engineering, so familiar React and TypeScript fundamentals are not explained unless asked.

The Owner may ask for clarification or a walkthrough but does not rewrite or approve the summary, and the summary never blocks `done` on its own.

This replaces the earlier owner-written can-explain-it note. Every "can-explain-it note", "can explain it" or "teach-back" requirement in the initiative, epic, story and spike tickets, and the architecture's teach-back convention, is met by this summary and never blocks `done`. The PRD, architecture and UX documents are not edited for this; `learning-explainer.md` stays the architecture-level companion.

## Spikes

A spike's Definition of Done is its acceptance criteria plus a dated Owner verdict in its evidence record. `refined: true` means the plan is approved. It never means the gate has passed. Spike code is disposable unless it is later reviewed and tested like product code.

## Proportionality (Owner-approved 2026-11-07)

The verification classes and the implemented-versus-verified rule above are never relaxed. What scales with risk is test depth, browser coverage, review and documentation. Tiny stories are merged rather than given their own verification, and each property is verified once, at the level that can prove it. No enterprise process is added; effort pressure is reported as a cost driver with alternatives, never met by shrinking estimates or skipping a gate.
