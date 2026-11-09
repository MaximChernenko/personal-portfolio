---
title: 'Minimal workspace with unit boundaries'
type: 'chore'
ticket: '1'
created: '2026-11-09'
status: done
baseline_revision: '959f96cec90388fe253f8758073ec4dfc9c67e10'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The repository holds only planning documents; no story or spike (V1, V2, V3) can start because there is no buildable workspace on the pinned stack (R11, AD-22).

**Approach:** Create one pnpm 12.18.0 workspace with the five approved units, each building from a frozen install with exact pins. `apps/site` and `apps/cms` come from the Owner-run `create-next-app@16.4.5` starter with the Stack overrides; `apps/api`, `packages/contracts` and `packages/public-ui` are assembled by hand as minimal placeholders. A contribution log records AI proposals and Owner changes.

## Boundaries & Constraints

**Always:**
- Exact versions from the Stack table: Next 16.4.5, React/React DOM 19.3.1, TypeScript 6.0.3, Fastify 5.12.8, pnpm 12.18.0. Unlisted packages pinned to an exact published version (`@types/node` 26.6.6, `@types/react` 19.3.0, `@types/react-dom` 19.3.0). No `^`, `~`, `latest` or git refs; internal edges use `workspace:*`.
- One root `pnpm-lock.yaml`; no nested lockfiles, `pnpm-workspace.yaml` files or `.git` dirs inside units.
- Workspace dependency edges follow the AD-2 diagram only: site → public-ui, contracts; cms → public-ui, contracts; public-ui → contracts; api → contracts.
- Starter overrides: no Tailwind, no Cache Components, no React Compiler, Agent feedback off, no linter (ESLint/Biome is decided in a later story), explicit AGENTS.md choice, git init skipped, install skipped.
- `apps/site` uses `output: 'export'` and produces `apps/site/out/index.html`.

**Decisions (Owner, 2026-11-09):**
- Node 26.13.0 for this project only: installed with nvm, selected by `.nvmrc`; the nvm default stays 24.12.0 for other projects. pnpm 12.18.0 is installed into Node 26's global packages.
- Starter runs with `--no-agents-md`; root `CLAUDE.md` stays the only agent instructions.
- Hybrid package build: `contracts` compiles with `tsc` to `dist/` (ESM + `.d.ts`, `exports` → dist); `public-ui` is source-only (`exports` → `src`), listed in both Next apps' `transpilePackages`, `build` = `tsc --noEmit`.

**Never:**
- CI workflows, lint rules or tools, tests, product code, routes, tokens, Sass, Turborepo, Docker, standalone output or env files (stories 1.2+, later epics).
- Commits (Owner commits after review), marking the story done, editing ticket files.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Clean build | fresh clone, Node 26.13.0, pnpm 12.18.0; `pnpm install --frozen-lockfile && pnpm -r build` | all five units build; `apps/site/out/index.html` exists | No error expected |
| Lockfile drift | a manifest edited without updating the lockfile | `--frozen-lockfile` install fails | Owner re-runs `pnpm install` and commits the lockfile |
| Range sneaks in | any manifest containing `^`, `~` or a git URL | manual grep check finds it | replace with exact version before review |

</frozen-after-approval>

## Code Map

- `.gitignore` -- keep existing rules; add `node_modules/`, `dist/`, `*.tsbuildinfo`.
- `README.md` -- extend with prerequisites (Node, pnpm) and install/build commands.
- `CLAUDE.md` -- repo agent instructions; must not be shadowed by generated agent files. Do not change.
- `_bmad-output/**`, `_bmad/**`, `.claude/**`, `skills-lock.json` -- planning and tooling; do not change.
- Starter probe (scratchpad, create-next-app 16.4.5 with the overrides and `--empty`) emits: `package.json` (react **19.3.0**, `@types/*` and `typescript ^5` ranges -- must be re-pinned), per-app `pnpm-workspace.yaml` with `allowBuilds: {sharp: false, unrs-resolver: false}` (move to root, delete per-app), `next.config.ts`, `tsconfig.json`, `app/layout.tsx`, `app/page.tsx`, `.gitignore`, `README.md`, `next-env.d.ts`. `--no-agents-md` suppresses AGENTS.md; `--disable-git` skips git init.
- Toolchain: Node 26.13.0 is LTS since 2026-10-28; this machine has Node 24.12.0 (nvm) and no pnpm. Corepack is not bundled with Node 25+, so pnpm is installed explicitly.

## Tasks & Acceptance

**Execution:**
- [ ] `package.json`, `pnpm-workspace.yaml`, `.nvmrc` -- root: private, `packageManager: pnpm@12.18.0`, scripts `build` (`pnpm -r build`); workspace globs `apps/*`, `packages/*`, `saveExact: true`, `allowBuilds` from the starter; `.nvmrc` = `26.13.0`.
- [ ] Owner (hitl) -- run the starter for `apps/site` and `apps/cms` with the agreed flags; record flags in the contribution log.
- [ ] `apps/site/*`, `apps/cms/*` -- names `@portfolio/site` / `@portfolio/cms`; exact pins; add workspace deps per AD-2; delete per-app `pnpm-workspace.yaml` and `README.md`; site `next.config.ts` gets `output: 'export'`; placeholder titles.
- [ ] `apps/api/{package.json,tsconfig.json,src/server.ts}` -- `@portfolio/api`, ESM, Fastify 5.12.8, `build` = `tsc`, `start` = `node dist/server.js`; server creates a Fastify instance and listens on `PORT` (default 3001); no routes.
- [ ] `packages/contracts/*`, `packages/public-ui/*` -- `@portfolio/contracts`, `@portfolio/public-ui`; placeholder `src/index.ts`; build model per the hybrid Decision.
- [ ] `docs/contribution-log.md` -- LR-2 log: format, then entries for this story's AI proposals and Owner changes/rejections.
- [ ] `pnpm-lock.yaml` -- produced by one root `pnpm install`.

**Acceptance Criteria:**
- Given the plan's pins, when `grep -rnE '"[\^~]|git\+|github:' --include=package.json apps packages package.json` runs, then it prints nothing.
- Given the repo, when `find . -name pnpm-lock.yaml -o -name .git -o -name AGENTS.md -not -path ./node_modules/\*` runs outside `node_modules`, then only `./pnpm-lock.yaml` and `./.git` appear.
- Given the site build, when `apps/site/out/` is inspected, then it holds static HTML and no Tailwind or Cache Components config exists anywhere.
- Given `docs/contribution-log.md`, when the Owner opens it, then it lists this story's AI proposals and the Owner's changes or rejections.

## Implementation Notes

- 2026-11-09, pre-dispatch (hitl, done by orchestrator and Owner): Node 26.13.0 installed via nvm (nvm default left at v24.12.0); pnpm 12.18.0 installed globally under Node 26 only (npm 11 skipped pnpm's optional install scripts; `pnpm -v` works). `.nvmrc` created. Run every command with `source ~/.nvm/nvm.sh && nvm use` (or `nvm exec 26.13.0 ...`) from the repo root.
- 2026-11-09, Owner ran the starter in `apps/` with no prompts and no flag changes: `NEXT_TELEMETRY_DISABLED=1 npx create-next-app@16.4.5 <site|cms> --ts --app --empty --no-src-dir --import-alias "@/*" --no-tailwind --no-cache-components --no-react-compiler --no-linter --no-agents-md --no-agent-feedback --use-pnpm --skip-install --disable-git --yes`. Output matches the Code Map probe, plus a per-app `"packageManager": "pnpm@12.18.0"` field that must be removed (root only). The starter task is done; do not re-run it.
- 2026-11-09, implementation (subagent): all Execution tasks done per plan; see `docs/contribution-log.md` "Workspace assembly" for the full list. Kept as generated: app `tsconfig.json`, app `.gitignore` (ignores `.next/`, `out/`, `next-env.d.ts`), placeholder pages. API binds Fastify's default host (localhost); container host binding belongs to epic 4.
- 2026-11-09, orchestrator: filled the contribution-log alternatives for the package build model. Matrix audit, run in a clean copy (tracked + untracked files only) with an empty pnpm store, Node v26.13.0, pnpm 12.18.0: clean build: 75 packages downloaded, `pnpm build` exit 0, order contracts → public-ui → apps, `apps/site/out/index.html` present, `apps/cms` has no `out/`, lockfile byte-identical; lockfile drift (fastify 5.12.7 in manifest): frozen install exits 1 with `ERR_PNPM_OUTDATED_LOCKFILE`; range sneaks in (`^5.12.8`): the AC grep prints it. Real repo: range grep empty; lockfile has only `link:` workspace refs; only root `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `.git`, `CLAUDE.md`; no AGENTS.md, Tailwind, PostCSS, ESLint or Biome config.

## Plan Change Log

## Review Triage Log

Pass 1 (2026-11-09, lens `quick`): high 0, medium 1, low 3, false 1, maybe-false 0. No intent_gap or bad_plan; 3 patches applied by the implementer; 0 deferred.

| # | Finding | Verdict | Route | Evidence / action |
|---|---------|---------|-------|-------------------|
| 1 | `apps/site` `start` = `next start` fails with `output: "export"` | low | patch | Next 16.4.5 `dist/server/next.js` rejects start for export output; removed the site `start` script (cms keeps it). |
| 2 | `apps/api/src/server.ts` `PORT=` (empty) gives port 0 | low | patch | `Number("" ?? 3001)` = 0 confirmed; changed to `\|\|`; implementer verified `PORT=` listens on 3001. |
| 3 | App `.gitignore` `.env*` hides `apps/<app>/.env.example` | medium | patch | `git check-ignore -v` matched `apps/site/.gitignore:34`; added `!.env.example` to both; `.env.local` still ignored. |
| 4 | `public-ui` has `jsx: react-jsx` but no `react`/`@types/react` | low | rejected | Real, but not reachable until a component story adds React; the fix adds dependencies, beyond a direct correction and outside this story's scope. |
| 5 | Review diff omits `pnpm-lock.yaml` | false | rejected | Excluded from the diff by the orchestrator for size; the reviewer read it on disk and found exact specifiers, AD-2 `link:` edges, no git/tarball refs. |

Post-patch verification: frozen install OK, `pnpm build` exit 0 (contracts first), `apps/site/out/index.html` present, no `apps/cms/out`, range grep empty, nvm default still v24.12.0.

## Design Notes

Can-explain-it (pnpm workspace): pnpm links each `workspace:*` dependency as a symlink to the sibling folder, and `pnpm -r build` runs builds in dependency order, so declaring the AD-2 edges now makes build order follow the boundaries. Failure scenario: an edge outside the diagram compiles fine today; story 1.2's import-boundary lint is what blocks it.

## Verification

**Commands:**
- `node -v && pnpm -v` -- expected: `v26.13.0`, `12.18.0`
- `pnpm install --frozen-lockfile` -- expected: success, no lockfile change
- `pnpm -r build` -- expected: five units build, exit 0
- `test -f apps/site/out/index.html` -- expected: exit 0

**Manual checks (if no CLI):**
- Contribution log content and starter flags reviewed by the Owner (documented manual check, criterion 3).
- `nvm alias default` still resolves to v24.12.0 after the Node 26 install.
