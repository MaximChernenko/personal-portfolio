# personal-portfolio

Personal full-stack portfolio and CMS built with Next.js, Node.js and TypeScript

## Prerequisites

- Node.js 26.13.0, selected by `.nvmrc`. With nvm: `nvm install` once, then `nvm use` in the repo root.
- pnpm 12.18.0. Corepack is not bundled with Node 25+, so install it into the Node 26 global packages: `npm install -g pnpm@12.18.0`.
- gitleaks 8.30.1, required by the pre-commit hook (macOS: `brew install gitleaks`).

## Workspace

| Unit                 | Package                | Build                                                                                   |
| -------------------- | ---------------------- | --------------------------------------------------------------------------------------- |
| `apps/site`          | `@portfolio/site`      | Next.js static export to `apps/site/out/`                                               |
| `apps/cms`           | `@portfolio/cms`       | Next.js                                                                                 |
| `apps/api`           | `@portfolio/api`       | `tsc` to `dist/`; `pnpm --filter @portfolio/api start` listens on `PORT` (default 3001) |
| `packages/contracts` | `@portfolio/contracts` | `tsc` to `dist/` (ESM + `.d.ts`)                                                        |
| `packages/public-ui` | `@portfolio/public-ui` | source-only; `tsc --noEmit` type check                                                  |

## Install and build

```sh
nvm use
pnpm install --frozen-lockfile
pnpm build
```

`pnpm build` runs `pnpm -r build`, which builds every unit in dependency order. All versions are pinned exactly; after changing a `package.json`, run `pnpm install` and commit the updated `pnpm-lock.yaml`.

## Checks

| Command                | What it does                                                                                                      |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `pnpm format`          | Formats the repository with Prettier (defaults).                                                                  |
| `pnpm format:check`    | Fails if any file is not Prettier-formatted.                                                                      |
| `pnpm lint`            | ESLint: typescript-eslint, Next.js rules for `site`, `cms`, `public-ui`, import boundaries, cycles                |
| `pnpm typecheck`       | `tsc --noEmit` in every unit; the Next apps run `next typegen` first.                                             |
| `pnpm test`            | Vitest, once (`vitest run`).                                                                                      |
| `pnpm build`           | Builds every unit.                                                                                                |
| `pnpm build:contracts` | Builds `packages/contracts` only. Run it after a fresh install: typecheck and tests resolve its compiled `dist/`. |
| `pnpm check:workflows` | Workflow-hardening check over `.github/workflows/`.                                                               |

### Import boundaries

`pnpm lint` enforces the AD-2 dependency direction. The only permitted edges between units are:

- `apps/site` and `apps/cms` import `packages/public-ui` and `packages/contracts`.
- `packages/public-ui` and `apps/api` import `packages/contracts`.
- `packages/contracts` imports no unit.

Every other edge is a lint error, whether written as a package name (`@portfolio/api`) or a relative path (`../../api/src/server`), and the error names the import. `apps/site` and `packages/public-ui` also may not import the editor (`@tiptap/*`) or the auth client (`better-auth*`, `@better-auth/*`). Import cycles fail `import/no-cycle`.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

- **Checks**: frozen install, contracts build (so typecheck and tests can resolve `@portfolio/contracts`), a tracked-env-file check (only `.env.example` files may be committed), the workflow-hardening check, format check, lint, typecheck, test and build, each as its own step.
- **Secret scan**: gitleaks 8.30.1 (checksum-verified download) scans every commit reachable from the checked-out commit, with findings redacted.

The workflow-hardening check fails any workflow that uses an action not pinned to a full commit SHA, triggers on `pull_request_target`, uses `actions/upload-artifact`, caches anything other than npm or pnpm dependencies through `actions/setup-node`, or does not set `NEXT_TELEMETRY_DISABLED: "1"` at workflow level.

**CI is advisory for now.** The repository plan does not support required status checks, so GitHub does not block a red PR. The rule is: **never merge a red PR**. A branch ruleset requiring both jobs is added once the plan or the repository visibility allows it.

### Pre-commit secret scan

`pnpm install` installs the shared Git hooks from `lefthook.yml` (through Lefthook's install script; it is skipped when `CI` is set). The only pre-commit job runs `tooling/pre-commit-secret-scan.sh`, which scans the staged changes with gitleaks using the same flags as CI (`--redact`, default rules). It blocks the commit when:

- gitleaks finds a possible secret (values are printed as `REDACTED`);
- gitleaks is not installed (the message names the version CI uses);
- gitleaks fails for any other reason.

It warns when the local gitleaks version differs from the one in `.github/workflows/ci.yml`. Lint, typecheck, tests and build do not run on commit; CI runs them. The CI secret scan stays as an independent check.

If the hook is missing in an existing clone (for example, it was cloned before the hook existed and `pnpm install` had nothing to do), run `pnpm exec lefthook install`. Do not bypass the hook (`--no-verify` or `LEFTHOOK=0`).

To scan the whole history the way CI does: `gitleaks git --redact --verbose --log-opts=HEAD .`

If a scan finds a real secret, rotate it first, then remove it from the branch history before pushing.
