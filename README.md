# personal-portfolio

A bilingual (English and Ukrainian) personal portfolio with its own CMS. The owner writes projects, case studies, architecture decision records and a profile in the CMS; publishing rebuilds a fully static public site.

The public site never talks to the API or the database: it is built from one JSON export of the published content, so it stays up when everything else is down.

## Architecture

| Unit                 | What it is                                                                                      |
| -------------------- | ----------------------------------------------------------------------------------------------- |
| `apps/site`          | The public site: a Next.js static export, built from the content export                         |
| `apps/cms`           | The CMS: a Next.js static export, served by the API on one origin                               |
| `apps/api`           | The Fastify API: sign-in, content lifecycle, publishing, media. The only unit with the database |
| `packages/contracts` | Zod schemas and types shared by the API and both apps                                           |
| `packages/public-ui` | The public pages' components, copy and design tokens, shared by the site and the CMS Preview    |

A publish commits a new revision in PostgreSQL, then starts the `deploy-site` workflow, which fetches the export and its images, builds the site, checks it and deploys it. Images are kept in a private bucket. The API gives the build only those that published content shows, and the site serves its own copies; a draft's images reach only the signed-in owner.

`pnpm lint` enforces which unit may import which. The decisions behind all of this are in the [architecture document](_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md); code comments cite them as AD-n.

**Stack:** TypeScript, React and Next.js, Fastify, PostgreSQL 18 with Kysely, Better Auth, Tiptap, Sass modules, sharp, Vitest, Playwright, pnpm workspaces. **Hosting:** Google Cloud Run and Cloud Storage, Neon, Cloudflare Pages.

## Getting started

You need:

- Node.js 26.13.0 (`nvm install` reads `.nvmrc`) and pnpm 12.18.0 (`npm install -g pnpm@12.18.0`)
- gitleaks 8.30.1 for the pre-commit secret scan (`brew install gitleaks`)
- Docker, for the integration tests, the CMS and its browser tests

```sh
pnpm install --frozen-lockfile   # also installs the Git hooks
pnpm build:contracts             # typecheck and tests need it once
```

**Public site**, with sample content, on http://localhost:3000:

```sh
pnpm --filter @portfolio/site dev
```

Its images show only in a built site: the build puts the files in place, `dev` does not.

**CMS and API**, with sample content and everything external replaced by stand-ins. Start PostgreSQL first ([Integration tests](#integration-tests)), then:

```sh
pnpm --filter @portfolio/cms build && pnpm --filter @portfolio/api build:e2e
TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres \
  node --conditions=e2e apps/api/e2e-dist/testing/e2e-server.js \
  --port 3101 --origin http://localhost:3101 --cms apps/cms/out --seed all
```

Open http://localhost:3101 and sign in as `owner@example.org` with `OWNER_PASSWORD` from [owner-fixture.ts](apps/api/src/testing/owner-fixture.ts) and a one-time backup code:

```sh
curl -X POST http://localhost:3101/__test/e2e/backup-code
```

Ctrl+C stops the server and drops its database and images.

## Commands

| Command                                              | What it does                                                          |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| `pnpm build`                                         | Builds every unit; the site from its sample export                    |
| `pnpm lint`, `pnpm lint:motion`                      | ESLint with the import boundaries; no undeclared motion in the styles |
| `pnpm typecheck`                                     | TypeScript in every unit                                              |
| `pnpm format`                                        | Prettier (`format:check` only checks)                                 |
| `pnpm test`                                          | Unit tests                                                            |
| `pnpm test:integration`                              | API tests on real PostgreSQL                                          |
| `pnpm test:build`                                    | Build regressions. Deletes `apps/site/out`: run it before `build`     |
| `pnpm test:e2e`                                      | Browser and accessibility tests in Chromium                           |
| `pnpm test:e2e:cross-engine`                         | The tagged site tests in Firefox and WebKit                           |
| `pnpm tokens`                                        | Regenerates the design-token files (`tokens:check` verifies them)     |
| `pnpm --filter @portfolio/api db:types`              | Regenerates the database types; needs `TEST_DATABASE_ADMIN_URL`       |
| `pnpm audit:deps`, `check:bundle`, `check:workflows` | Dependency audit, public bundle and workflow hardening                |
| `node tooling/lighthouse.mjs <origin>`               | Page speed of a running site: medians of five runs per kind of page   |
| `node tooling/check-links.mjs <origin>`              | Every page and every external link of a running site                  |

[CLAUDE.md](CLAUDE.md) has the full gate as one command, which checks a change needs, and the code conventions.

**Changing a design value:** edit `packages/public-ui/tokens/tokens.json`, run `pnpm tokens` and commit the generated files with it.

**Changing the database:** add `apps/api/migrations/NNNN_snake_name.sql`, then run `db:types`. A migration must stay compatible with the API version already running, contains no `BEGIN` or `COMMIT`, and is never edited once applied. There are no down migrations.

## Testing

### Integration tests

They need a throwaway PostgreSQL 18, the version the environments run:

```sh
docker run -d --rm --name portfolio-pg18 -p 127.0.0.1:54318:5432 -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42

TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres pnpm test:integration
```

**Never point `TEST_DATABASE_ADMIN_URL` at a server that holds data.** The tests create roles and create and drop databases. They refuse a non-loopback URL and a server with other databases, but that is a safety net, not permission.

### Browser and accessibility

```sh
pnpm exec playwright install     # once, and after a Playwright upgrade
pnpm build                       # the tests run against the built apps
TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres pnpm test:e2e
```

These run locally only, never in CI: a green pull request says nothing about browser behaviour, so record the local result in it. axe finds only part of what WCAG 2.2 AA asks for; keyboard and screen-reader checks stay manual.

**Coverage matrix.** Chromium runs everything. Firefox and WebKit run the site tests tagged `@cross-engine`: locale routing, security checks, and health, axe and reflow on the pages in `REPRESENTATIVE_PAGES`. A new public page goes into `PAGES` in [pages.ts](e2e/site/pages.ts), and into `REPRESENTATIVE_PAGES` only when it brings something engine-sensitive that the others lack.

## CI and deployment

[ci.yml](.github/workflows/ci.yml) checks every pull request. A push to `main` runs every check again, builds the API image once and runs it on a throwaway database. After the owner approves the run, **production** gets that image: database migration, API, public site, smoke tests. The repository variable `PRODUCTION_ENABLED` switches this off.

A publish builds the site from the commit its API runs, so it never releases merged code that production has not approved.

**Never merge a red pull request.** The rules of `main` on GitHub enforce this (`provision.sh ruleset`).

### Change scope

A pull request skips the jobs its files cannot affect. [ci-scope.mjs](tooling/ci-scope.mjs) sorts it into docs-only, backend, frontend or full, and anything unknown runs everything. When one side starts to depend on the other's files, update its path lists in the same pull request.

### CI performance budgets

Targets to watch, not gates: about 60 s for the integration tests, 150 s for the Checks job and 4 minutes for a pull request. React to a trend, not to one slow run. Profile first (`gh run view <run-id> --json jobs`), then parallelize, cut setup or remove redundant tests.

## Environments

Production is the only environment. It is live on its domain and open to search engines since 31 December 2026.

| Part          | Where                                                                       |
| ------------- | --------------------------------------------------------------------------- |
| API and CMS   | Cloud Run, `europe-west3`: one image serves the CMS at `/` and `/api/`      |
| Database      | Neon PostgreSQL 18, Frankfurt                                               |
| Images        | A private Cloud Storage bucket                                              |
| Backups       | Encrypted, in a Cloudflare R2 bucket of a separate account                  |
| Public site   | Cloudflare Pages, public                                                    |
| Configuration | GitHub environments and Secret Manager; nothing secret is in the repository |

A page removed from the site can stay readable in Cloudflare's caches for up to two weeks ([withdrawn content](docs/operations.md#withdrawn-content)). Backups run every 12 hours, and a restore has been rehearsed ([checklist](docs/staging-checklist.md)).

[docs/operations.md](docs/operations.md) covers provisioning, production releases, the admin CLI, secrets and their rotation, backup and restore, incidents, failed migrations, rollbacks and cost.

To check an API image as CI does before it is pushed, with only Docker and no cloud access (about 10 seconds after the build):

```sh
docker build -t portfolio-api:local .
tooling/check-image.sh portfolio-api:local
```

## Security

- Never commit a secret or an `.env` file. The pre-commit hook and CI scan for secrets; never bypass the hook. If one gets out, rotate it first ([docs/operations.md](docs/operations.md#secret-inventory-and-rotation)), then clean the history.
- Every API route declares who may call it, and the server refuses to start when one does not.
- The API's logs never hold content, addresses, credentials or error messages. Keep it that way when you add one.

## Documentation

| Document                                                                                                                                                                                                     | Content                                                         |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| [Architecture](_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md), [requirements](_bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md) | Decisions (AD-n) and what the product must do                   |
| [Design](_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md), [experience](_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md)                                               | How it looks and how it behaves                                 |
| [Tickets and plans](_bmad-output/initiative-portfolio-cms/tickets), [deferred work](_bmad-output/initiative-portfolio-cms/deferred-work.md)                                                                  | The roadmap, the plan of each story and what was postponed      |
| [CLAUDE.md](CLAUDE.md)                                                                                                                                                                                       | Conventions, verification, CI policy and delivery workflow      |
| [Operations](docs/operations.md), [staging checklist](docs/staging-checklist.md)                                                                                                                             | Running the environments, and what has been verified on them    |
| [Dependency review](docs/dependency-review.md)                                                                                                                                                               | How audit findings are handled                                  |
| [Public evidence](docs/public-evidence.md)                                                                                                                                                                   | What has been verified, with dates and limits, and who did what |
| [Privacy inventory](docs/privacy.md)                                                                                                                                                                         | What the site and the CMS store, send and log                   |
| [Security self-assessment](docs/security-asvs-l1.md)                                                                                                                                                         | OWASP ASVS 5.0, Level 1                                         |
