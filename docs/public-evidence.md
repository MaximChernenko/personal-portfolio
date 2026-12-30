# Public evidence

What has been built, what has been checked, and what is still open in Personal Portfolio & CMS. Last updated: 30 December 2026.

- **Implemented** means that it is in the code and released.
- **Verified** means that the check was run and its result recorded, on the date given.
- **Open** means that it must still be done before Launch.

The site is live but closed to search engines until Launch. The production checks below used test content. They are preliminary results, not the final Launch verification, which will be done on the real content.

## Repository and architecture

**Implemented**

- A static public site, a CMS and a Fastify API in one TypeScript monorepo.
- The API is the only application runtime with access to the PostgreSQL database. Migrations, backups and the admin command line connect separately, each with a database role of its own and only the rights it needs.
- The public site is built from an export of the published content. It does not call the API or the database when someone visits.
- Lint rules enforce which part of the code may import which.

**Verified on production with test content, 28 December 2026**

- With the API closed to outside requests, all 13 public pages still loaded, with their images.
- A backup of the database and images was restored on a separate computer. The site rebuilt from it matched the live one, apart from build identifiers.

More: [README](../README.md), [architecture decisions](../_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md), [requirements](../_bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md).

## CI and automated checks

**Implemented**

- Pull requests go through formatting, lint, type, unit, integration and build checks, a secret scan and a dependency audit. A pull request skips checks that its files cannot affect; every push to `main` runs them all.
- Integration tests run on a real PostgreSQL 18.
- `main` accepts changes only through pull requests whose required checks pass. A production release also needs my approval.
- Each site release is checked for broken internal links, missing images, SEO data, JavaScript size and data that must stay private.

**Verified**

- 27 December 2026: GitHub refused to merge a test pull request with a failing check.
- 30 December 2026, CI on `main`: 3,711 unit, 817 integration and 16 build tests passed.
- 30 December 2026, run locally: 677 browser tests passed in Chromium. In Firefox and WebKit, 141 selected tests each passed on the last version that changed the public site.

Browser and accessibility tests run locally, not in CI. A green CI run therefore says nothing about them.

More: [CI workflow](../.github/workflows/ci.yml).

## Accessibility

The target is WCAG 2.2, level AA. **I do not claim conformance:** the manual checks are not complete, and no outside organisation has audited the site.

**Implemented**

- Dark and light themes, in English and Ukrainian.
- A public accessibility statement in both languages, with the known issues.

**Verified on test content**

- 30 December 2026, run locally: automated axe checks on every kind of public page, in both themes, found no serious or critical problem. Such tools find only part of the possible problems.
- 28 December 2026: I went through the main user journeys on production with the keyboard alone and with VoiceOver on macOS. The accessibility defects found were fixed. The interface has changed since then, and this pass has not been repeated.

**Open**

- The manual check with NVDA on Windows.
- A repeat of the manual checks on the real content.

More: [accessibility statement](https://maksymchernenko.com/en/accessibility/).

## Performance

**These are preliminary results on test content, not final Launch results.** They are medians of five Lighthouse 13.6.0 runs per page, language and theme, with the simulated mobile profile, on the production site.

| Pages                                        | Measured         | LCP (limit 2,500 ms) | CLS (limit 0.1) | TBT (limit 200 ms) |
| -------------------------------------------- | ---------------- | -------------------- | --------------- | ------------------ |
| Home, Work, Profile, accessibility statement | 28 December 2026 | 909–930 ms           | 0               | 12 ms at most      |
| Case study                                   | 29 December 2026 | 910–918 ms           | 0               | 12 ms at most      |
| Architecture decision record                 | 29 December 2026 | 1,258–1,517 ms       | 0               | 12 ms at most      |

The decision record page first missed the LCP limit, at about 2,560 ms, because its first image loaded too late. The table shows the result after the fix.

Every release also has a JavaScript limit of 160,835 bytes per page, compressed. In the release of 30 December 2026 the largest page used 141,790 bytes.

These are lab measurements; there is no data from real visitors. The public site has changed since they were taken.

**Open:** the same measurement on the final site with the real content.

More: [measurement script](../tooling/lighthouse.mjs).

## Engineering process and AI contribution

I built this project with Claude Code, an AI coding agent, and BMAD, a method with workflows for requirements, architecture, story plans and reviews. The [contribution log](contribution-log.md) records what the AI proposed and what I accepted, changed or rejected.

**My part**

- I set the scope and priorities, and decided on requirements, architecture, design and acceptable risk.
- I approved or changed the plans, reviewed the results and approved merges and production releases.
- I handled provider accounts and credentials, and did the keyboard, VoiceOver and backup restore checks.

**Claude Code and BMAD's part**

- Claude Code proposed plans and options. The log records the implementation work, including code, tests and documentation, as its contribution.
- It ran automated checks and measurements, and carried out Git operations that I had authorised.
- BMAD workflows structured the planning and the AI-run code reviews. Those reviews found defects that were fixed before merge, among them an API error path that could expose an internal error message.

**Decisions that shaped the project**

- **A simpler architecture, 9 December 2026.** The AI audited the remaining scope and proposed five simplifications, such as one deployment workflow and two content types instead of five. I approved them and added conditions, for example that public pages must be shown to work without the API, not assumed to.
- **Deployment safeguards, 9 and 26 December 2026.** I required that an old deployment can never overwrite a newer one, and that the CMS's access to GitHub cannot get around my approval of a production release. In a test on 27 December, a release restarted with that access stopped and waited for a new approval.
- **What belongs in CI, 22 December 2026.** I removed browser and accessibility tests from CI, because their cost and instability were out of proportion to the project. The price is that CI proves nothing about browser behaviour, so these tests run locally and their results are recorded.
- **An accepted limitation, 28 December 2026.** A test on production showed that withdrawn pages could stay in the host's caches after a normal removal. I accepted that for a personal portfolio, on condition that an emergency procedure can close such pages at once. That procedure passed in the same test. The failed removal stays recorded as a failure.

The log covers each story in detail until 9 December 2026. After that it records only selected significant decisions. Commit messages do not mention AI assistance; the log does that instead.

**Verified:** a [security self-assessment](security-asvs-l1.md) against OWASP ASVS 5.0, Level 1, on 28 December 2026. Of 70 requirements, 56 are met, 13 do not apply and 1 is met in another way. It is not an independent audit.

## Open Launch checks

- Publish the real content in English and Ukrainian.
- Complete the NVDA check, and repeat the keyboard and VoiceOver checks on the real content.
- Repeat the performance and link checks on the real content.
- Complete the Launch sign-off, then open the site to search engines.
