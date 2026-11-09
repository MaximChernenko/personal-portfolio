# Contribution log

This log is the honest account of the BMAD and Claude Code contribution to this project (LR-2). It records what the AI proposed and what the Owner changed or rejected for each significant decision. Commit messages never carry AI attribution (CLAUDE.md); this log replaces that.

## Format

One entry per significant decision, newest story last.

- **Date / story**: when it was decided and which story it belongs to.
- **AI proposed**: what Claude Code or a BMAD agent suggested or implemented.
- **Owner**: `accepted`, `changed` (what changed), `rejected` (why), or `pending review`.
- **Notes**: optional context, such as deviations or follow-ups.

Entries marked *pending review* were written by the AI during implementation. The Owner sets the outcome when reviewing the story.

## Story 1: Minimal workspace with unit boundaries

### 2026-11-09: Node and pnpm toolchain

- **AI proposed**: Node 26 LTS per the Stack table. Since Corepack is not bundled with Node 25+, install pnpm 12.18.0 explicitly.
- **Owner**: changed. Node 26.13.0 is used for this project only: installed with nvm and selected by `.nvmrc`. The nvm default stays 24.12.0 for other projects, and pnpm 12.18.0 is installed into Node 26's global packages only.

### 2026-11-09: Next.js starter and agent instructions

- **AI proposed**: generate `apps/site` and `apps/cms` with `create-next-app@16.4.5` using the Stack overrides, probed first in a scratch directory.
- **Owner**: accepted. Ran the starter in `apps/` with no prompts and no flag changes:
  `NEXT_TELEMETRY_DISABLED=1 npx create-next-app@16.4.5 <site|cms> --ts --app --empty --no-src-dir --import-alias "@/*" --no-tailwind --no-cache-components --no-react-compiler --no-linter --no-agents-md --no-agent-feedback --use-pnpm --skip-install --disable-git --yes`.
  Explicit AGENTS.md choice: `--no-agents-md`, so the root `CLAUDE.md` stays the only agent instructions.
- **Notes**: unresolved: the linter choice (ESLint or Biome) is deferred to the story that introduces linting (architecture Deferred).

### 2026-11-09: Package build model

- **AI proposed**: three options, recommending (a).
  - (a) Hybrid: `contracts` compiled by `tsc` and `public-ui` source-only, because `public-ui` will need `.module.scss`, which `tsc` cannot emit.
  - (b) Both compiled to `dist/`, deferring Sass handling to epic 6.
  - (c) Both source-only, so the API would need a TS loader or bundler.
- **Owner**: accepted (a). `packages/contracts` compiles with `tsc` to `dist/` (ESM + `.d.ts`, `exports` pointing to `dist`). `packages/public-ui` is source-only (`exports` pointing to `src`), is listed in both Next apps' `transpilePackages`, and its `build` is `tsc --noEmit`.
- **Notes**: the architecture did not specify a package build model, so this was settled in the story.

### 2026-11-09: Workspace assembly (implementation)

- **AI proposed**:
  - Root `package.json` (private, `packageManager: pnpm@12.18.0`, `build` = `pnpm -r build`) and `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `saveExact: true`). The starter's per-app `allowBuilds` (`sharp: false`, `unrs-resolver: false`) moves to the root.
  - Starter output re-pinned to exact versions: `react`/`react-dom` 19.3.0 to 19.3.1, `@types/node` `^20` to 26.6.6, `@types/react` and `@types/react-dom` `^19` to 19.3.0, `typescript` `^5` to 6.0.3.
  - From each app, removed the per-app `pnpm-workspace.yaml`, `README.md` and `packageManager` field. Each app's `tsconfig.json` and placeholder page stay as generated.
  - Review fixes (bmad-build quick review):
    - `!.env.example` added to each app's `.gitignore`, so the env-template policy holds.
    - `apps/site` has no `start` script, because `next start` does not work with a static export.
    - The API falls back to port 3001 when `PORT` is empty.
  - Packages renamed to `@portfolio/*`. Workspace edges follow AD-2 only: site and cms depend on public-ui and contracts, public-ui on contracts, and api on contracts.
  - `apps/site` uses `output: "export"`. Both apps set `transpilePackages: ["@portfolio/public-ui"]`. Placeholder titles are "Portfolio" and "Portfolio CMS".
  - `apps/api`: ESM, Fastify 5.12.8, `tsc` to `dist/`, with explicit `types: ["node"]`. The server enables Fastify's JSON logger and listens on `PORT` (default 3001) on Fastify's default host (localhost). It has no routes.
  - `contracts` and `public-ui` placeholder entry points are an empty module (`export {}`), so no product code is introduced.
- **Owner**: accepted on 2026-11-09 after the bmad-build review and a final diff check.
- **Notes**: unresolved: the review found `packages/public-ui` sets `jsx: react-jsx` but declares no `react` or `@types/react`. This was rejected for this story and must be resolved by the first story that adds a component.
