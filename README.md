# personal-portfolio
Personal full-stack portfolio and CMS built with Next.js, Node.js and TypeScript

## Prerequisites

- Node.js 26.13.0, selected by `.nvmrc`. With nvm: `nvm install` once, then `nvm use` in the repo root.
- pnpm 12.18.0. Corepack is not bundled with Node 25+, so install it into the Node 26 global packages: `npm install -g pnpm@12.18.0`.

## Workspace

| Unit | Package | Build |
| --- | --- | --- |
| `apps/site` | `@portfolio/site` | Next.js static export to `apps/site/out/` |
| `apps/cms` | `@portfolio/cms` | Next.js |
| `apps/api` | `@portfolio/api` | `tsc` to `dist/`; `pnpm --filter @portfolio/api start` listens on `PORT` (default 3001) |
| `packages/contracts` | `@portfolio/contracts` | `tsc` to `dist/` (ESM + `.d.ts`) |
| `packages/public-ui` | `@portfolio/public-ui` | source-only; `tsc --noEmit` type check |

## Install and build

```sh
nvm use
pnpm install --frozen-lockfile
pnpm build
```

`pnpm build` runs `pnpm -r build`, which builds every unit in dependency order. All versions are pinned exactly; after changing a `package.json`, run `pnpm install` and commit the updated `pnpm-lock.yaml`.
