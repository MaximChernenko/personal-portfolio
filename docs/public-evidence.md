# Public evidence

What has been built, what has been checked, and what is still open in Personal Portfolio & CMS. Last updated: 31 December 2026.

- **Implemented** means that it is in the code and released.
- **Verified** means that the check was run and its result recorded, on the date given.
- **Open** means that it has not been done yet.

The site is live with its real content, but closed to search engines until Launch. The automated accessibility, performance and link checks were repeated on that content on 31 December 2026. Where a check was done only on test content, the text says so.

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

- 31 December 2026, on the live site: none of the 20 public addresses and 7 addresses on other websites is broken. LinkedIn refuses automated requests, so I checked it by hand.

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

**Automated checks on the live site with its real content, 31 December 2026**

- axe found no serious or critical problem on any public page, in either theme.
- No page lost content at a width of 320 pixels, with text at 200 percent or with wider text spacing, in Chromium, Firefox and WebKit.
- A script reached every visible link and control with the Tab key, each with a visible focus indicator, at a phone's and a desktop's width in Chromium.
- Lighthouse gave each of the 18 pages an Accessibility score of 100.

Such tools find only part of the possible problems. A score of 100 is not proof of conformance.

**Manual checks on test content, 28 December 2026**

- I went through the main user journeys on production with the keyboard alone and with VoiceOver on macOS. The accessibility defects found were fixed.
- The interface and the content have changed since then. I accepted this pass for Launch and did not repeat it. I have looked through the published site on a phone and a tablet since, without assistive technology.

**Open**

- The manual check with NVDA on Windows. It has not been done; I plan it for after Launch.
- The CV is a PDF without accessibility tags.

More: [accessibility statement](https://maksymchernenko.com/en/accessibility/).

## Performance

Medians of five Lighthouse 13.6.0 runs per page, language and theme, with the simulated mobile profile, on the live site with its real content, 31 December 2026.

| Pages                                        | LCP (limit 2,500 ms) | CLS (limit 0.1) | TBT (limit 200 ms) |
| -------------------------------------------- | -------------------- | --------------- | ------------------ |
| Home, Work, Profile, accessibility statement | 907–916 ms           | 0.010 at most   | 11 ms at most      |
| Case studies                                 | 916–926 ms           | 0.019 at most   | 34 ms at most      |
| Architecture decision record                 | 910–914 ms           | 0               | 12 ms at most      |

One decision record of three was measured, in each language. In an earlier test, on 28 December, this kind of page missed the LCP limit, at about 2,560 ms, because its first image loaded too late. That was fixed the next day.

Every release also has a JavaScript limit of 160,835 bytes per page, compressed. In the release of 31 December 2026 the largest page used 141,790 bytes.

These are lab measurements; there is no data from real visitors.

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

## Still open

- The Launch sign-off, then opening the site to search engines.
- After Launch: the NVDA check on Windows.
