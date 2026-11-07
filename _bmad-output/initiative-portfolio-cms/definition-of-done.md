# Definition of Done: Portfolio CMS stories

Every story's own Definition of Done section lists only what this file does not cover. Sources: initiative C1, C5, the Owner decisions of 2026-11-07 (including the proportionality rules of the approved Simplification, §J), and the architecture's Consistency Conventions.

## Three kinds of verification

Every acceptance criterion belongs to exactly one class, and the story says which when it is not CI:

- **CI-verifiable.** An automated check in CI proves it: unit, integration on real PostgreSQL, Playwright, axe, lint or a build check. This is the default.
- **Documented manual check.** A person checks it, for example an Owner approval, a judgement about wording, or a screen-reader pass. The plan records who checked it, when and what was observed.
- **External real-provider gate.** Only evidence from real infrastructure proves it: hosting isolation, access protection, headers as served, propagation, purge, restore, a drill, or a real proxy chain. The evidence record names the environment, the date and the observations.

Passing CI never proves a hosting, recovery or security property that needs real-world evidence. A local or CI test of such a property shows the *implementation* behaves as designed. The property counts as *verified* only when its external gate evidence exists.

## Every story

1. Every CI-verifiable criterion passes as an automated check in CI. Every documented manual check and external gate the story names has its record, or the story stays *implemented, not verified*.
2. The tests sit at the levels the story names, scaled by risk. Security, data-integrity and publication stories get full negative and failure-path tests, one test per failure path in the criteria; UI components get concise observable criteria. Integration tests run on real PostgreSQL 18; PostgreSQL 17 runs only in the conditional CI job kept while 17 stays an approved fallback. Full three-engine Playwright (Chromium, Firefox, WebKit) covers public pages and critical CMS flows only (sign-in, enrolment and recovery; editor Save and conflict; Preview; Publish and visibility status; Unpublish and removal status); other CMS screens get Playwright on one engine plus axe. A check already proven at one level is not repeated at another unless the story names why.
3. The CI gates in force at the time pass: types, lint and import boundaries, tests, accessibility (no new serious or critical axe violation), secret scan, dependency audit, public-bundle composition.
4. Nothing sensitive is committed or logged. No secret, token, credential or private content appears in the repository, images, CI logs, artifacts or caches.
5. The change was reviewed by the `bmad-build` review. Only high-risk security and data stories (authentication and authorization, DB transactions and migrations, publication and deployment credentials, backups and restore) also get an independent review pass (a second agent or `bmad-code-review`) focused on their invariants and failure paths.
6. A story that changes behaviour covered by a runbook, the secret inventory or `AGENTS.md` updates it in the same change.
7. The contribution log records what AI proposed and what the Owner changed or rejected, for any significant decision in the story (LR-2).
8. Status is honest. The plan says *implemented* when the code and CI checks pass, and *verified* only when the story's named verification (a staging drill, gate evidence, a measurement) has run and its evidence is recorded. Compiling or passing local unit tests never counts as verified.
9. The build moves the plan to `built`. Only the Owner marks `done`, after signing off the manual checks and external evidence the story names.
10. One line in `effort-log.md` records the story's actual effort by category.

## Significant or unfamiliar work

A story that touches AD-1, AD-3..AD-5, AD-7, AD-9..AD-16 or AD-21..AD-22, or introduces a concept new to the Owner, also carries a lightweight **can-explain-it note** in its plan: a few sentences on how it works, why it was chosen, and its important failure scenarios, in the Owner's own words. No separate document or template is required; `learning-explainer.md` is the architecture-level companion.

## Spikes

A spike's Definition of Done is its acceptance criteria plus a dated Owner verdict in its evidence record. `refined: true` means the plan is approved. It never means the gate has passed. Spike code is disposable unless it is later reviewed and tested like product code.

## Proportionality (Owner-approved 2026-11-07)

The verification classes and the implemented-versus-verified rule above are never relaxed. What scales with risk is test depth, browser coverage, review and documentation. Tiny stories are merged rather than given their own verification, and each property is verified once, at the level that can prove it. No enterprise process is added; effort pressure is reported as a cost driver with alternatives, never met by shrinking estimates or skipping a gate.
