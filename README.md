# personal-portfolio

Personal full-stack portfolio and CMS built with Next.js, Node.js and TypeScript

## Prerequisites

- Node.js 26.13.0, selected by `.nvmrc`. With nvm: `nvm install` once, then `nvm use` in the repo root.
- pnpm 12.18.0. Corepack is not bundled with Node 25+, so install it into the Node 26 global packages: `npm install -g pnpm@12.18.0`.
- gitleaks 8.30.1, required by the pre-commit hook (macOS: `brew install gitleaks`).

## Workspace

| Unit                 | Package                | Build                                                                                                                                                                                                                                            |
| -------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `apps/site`          | `@portfolio/site`      | Next.js static export to `apps/site/out/`. `pnpm build` is a fixture build (`SITE_EXPORT_FILE=fixtures/site-export.json`); `build:export` requires `SITE_EXPORT_FILE`, has no default and is the publication entry point, never with the fixture |
| `apps/cms`           | `@portfolio/cms`       | Next.js                                                                                                                                                                                                                                          |
| `apps/api`           | `@portfolio/api`       | `tsc` to `dist/`; `pnpm --filter @portfolio/api start` listens on `PORT` (default 3001)                                                                                                                                                          |
| `packages/contracts` | `@portfolio/contracts` | `tsc` to `dist/` (ESM + `.d.ts`)                                                                                                                                                                                                                 |
| `packages/public-ui` | `@portfolio/public-ui` | source-only; `tsc --noEmit` type check                                                                                                                                                                                                           |

## Install and build

```sh
nvm use
pnpm install --frozen-lockfile
pnpm build
```

`pnpm build` runs `pnpm -r build`, which builds every unit in dependency order. All versions are pinned exactly; after changing a `package.json`, run `pnpm install` and commit the updated `pnpm-lock.yaml`.

## Checks

| Command                 | What it does                                                                                                                           |
| ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format`           | Formats the repository with Prettier (defaults).                                                                                       |
| `pnpm format:check`     | Fails if any file is not Prettier-formatted.                                                                                           |
| `pnpm lint`             | ESLint: typescript-eslint, Next.js rules for `site`, `cms`, `public-ui`, import boundaries, cycles                                     |
| `pnpm lint:motion`      | Fails on any motion declared in hand-written styles (see "No decorative motion").                                                      |
| `pnpm typecheck`        | `tsc --noEmit` in every unit; the Next apps run `next typegen` first.                                                                  |
| `pnpm test`             | Vitest, once (`vitest run`).                                                                                                           |
| `pnpm test:build`       | Real `next build` runs on invalid site exports (`vitest.build.config.mts`). It deletes `apps/site/out`, so run it before `pnpm build`. |
| `pnpm test:e2e`         | Playwright smoke and axe tests on the built site and CMS (see "Browser and accessibility").                                            |
| `pnpm build`            | Builds every unit.                                                                                                                     |
| `pnpm build:contracts`  | Builds `packages/contracts` only. Run it after a fresh install: typecheck and tests resolve its compiled `dist/`.                      |
| `pnpm check:workflows`  | Workflow-hardening check over `.github/workflows/`.                                                                                    |
| `pnpm tokens`           | Regenerates `tokens.css`, `tokens.ts` and `_breakpoints.scss` from `tokens.json`.                                                      |
| `pnpm tokens:check`     | Fails if a generated token file is stale or missing, or a hand-written SCSS variable reuses a token name.                              |
| `pnpm tokens:drift`     | Warns (never fails) where DESIGN.md differs from `tokens.json`.                                                                        |
| `pnpm tokens:reconcile` | Records the current DESIGN.md token sections as reviewed (rewrites the `reconciledWith` hashes only).                                  |

### Import boundaries

`pnpm lint` enforces the AD-2 dependency direction. The only permitted edges between units are:

- `apps/site` and `apps/cms` import `packages/public-ui` and `packages/contracts`.
- `packages/public-ui` and `apps/api` import `packages/contracts`.
- `packages/contracts` imports no unit.

Every other edge is a lint error, whether written as a package name (`@portfolio/api`) or a relative path (`../../api/src/server`), and the error names the import. `apps/site` and `packages/public-ui` also may not import the editor (`@tiptap/*`) or the auth client (`better-auth*`, `@better-auth/*`). Import cycles fail `import/no-cycle`.

### Design tokens

`packages/public-ui/tokens/tokens.json` is the only place a design value is written (AD-17 FE-2). Shared design-system values (colours, type, spacing, borders, breakpoints) always come from the tokens; a genuinely component-specific layout value, such as one component's grid column width, may be defined locally in that component's styles. Its token sections mirror the DESIGN.md frontmatter by path (`colors.dark-surface`, `spacing.4`); `fontStacks` adds system fallbacks behind each DESIGN.md family, after the self-hosted face's variable (see Brand fonts). MVP scope: Dark colours, typography, spacing, chamfer, border widths and radius; no Light theme and no effects.

`pnpm tokens` writes three committed files next to it. Never edit them by hand.

- `tokens.css`: every value except the `spacing.bp-*` breakpoints as a custom property under `:root` (`--color-dark-surface`, `--type-body-font-size`, `--space-0_5`), plus the Dark role mapping under `:root, [data-theme="dark"]` (`--color-surface: var(--color-dark-surface)`). Components use the roles. `apps/site` imports it once in its root layout as `@portfolio/public-ui/tokens.css`.
- `_breakpoints.scss`: the `spacing.bp-*` breakpoints as SCSS variables, because media queries cannot read custom properties. Use it with `@use "@portfolio/public-ui/breakpoints.scss";` and `breakpoints.$bp-medium`.
- `tokens.ts`: the raw values, exported as `tokens` from `@portfolio/public-ui`.

Names are `--{prefix}-{path}` with the prefixes `color`, `type`, `space`, `chamfer`, `border-width`, `radius` and `font`; camelCase becomes kebab-case and `.` becomes `_`. Hand-written SCSS must not define a variable with a token name (`$color-surface` or `$color_surface`); use the custom property instead.

To change a value: edit `tokens.json`, run `pnpm tokens`, commit all four files.

When DESIGN.md changes, `pnpm tokens:drift` warns with the changed section(s), every token path whose value differs, and every DESIGN.md token path missing from `tokens.json` (except `light-*` keys, typography `note` and the `effects` section, which are out of MVP scope). To reconcile:

1. Update or add the values in `tokens.json` to match, or, where code deliberately differs or leaves a DESIGN.md token out (such as the five Launch-only effect colours), add a `divergences` entry: `{ "path": "colors.dark-ink", "reason": "..." }`. Each entry names one leaf path (`typography.caption.fontSize`); a parent path (`typography.caption`) suppresses nothing.
2. Run `pnpm tokens:reconcile` to record the reviewed DESIGN.md sections, then `pnpm tokens`.

Reconciling never hides a value mismatch or a missing token: the path comparison ignores the hashes, so it keeps warning until the values match or a divergence with a non-empty reason is recorded.

### Brand fonts

The public site self-hosts the brand faces of the font verdict: Fira Sans Extra Condensed 800, Fira Sans 400 and 600, and Martian Mono 500–600 at width 87.5, as four WOFF2 files in `apps/site/app/fonts/`. They are subset to Latin, Latin Extended-A, Cyrillic and ₴, and licensed under the SIL Open Font License 1.1; each family's licence (`OFL-fira.txt`, `OFL-martian-mono.txt`) and the provenance (source commit, hashes, generation commands) sit beside the files in `apps/site/app/fonts/README.md`. No font is loaded from another host.

`apps/site/app/brand-fonts.ts` loads them with one `next/font/local` call per family; only Fira Sans Extra Condensed 800 is preloaded. next/font renames each family, so the faces are reached through CSS variables: the root layout puts the variable classes on `<html>`, and each `fontStacks` entry starts with its variable, for example `var(--font-face-text, 'Fira Sans'), system-ui, …`. Components keep using the `--type-*` tokens. Where the variables are absent (any page that uses `tokens.css` without these classes, such as a future CMS screen), the stack falls back to the family name and the system fonts.

### Public UI components

`packages/public-ui` holds the public site's components as React Server Components with SCSS Modules on the token custom properties. Each lives in `src/components/<folder>/` with an `index.ts`. They ship no client JavaScript, take every label as a prop, and are exported from `@portfolio/public-ui` (conventions: `CLAUDE.md`, "Frontend conventions"):

| Component     | What it renders                                                                                                                    |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `SkipLink`    | First focusable element; hidden until focused, then a secondary button that moves to `main` (`MAIN_CONTENT_ID`).                   |
| `SiteHeader`  | `banner` with the identity link (monogram + name, as text) and a Primary `nav` of page cells and actions. One 72px row from 720px. |
| `TickScale`   | Decorative measurement scale (`aria-hidden`): full-bleed rule with majors inset to the content column, or inline beside a label.   |
| `TitleBand`   | Full-bleed band with the statement in `heading-band`; renders a `p`, or an `h1` for the slim Project variant.                      |
| `SiteFooter`  | `contentinfo` with the contact group the header's Contact link jumps to.                                                           |
| `HomePage`    | The static Homepage: tick rule, H1 name, title band with the professional title, lede and Contact plate.                           |
| `ProjectPage` | The tracer Project page: H1 title, then Summary, Role and Key outcomes sections from one Locale of a Project render model.         |

`@portfolio/public-ui/base.css` is the shared floor (reset, page ground, focus ring, `.visually-hidden`); `apps/site` imports it once after `tokens.css`. Shared Sass mixins live in `packages/public-ui/src/styles/`: `_geometry.scss` (chamfers drawn with `clip-path` on pseudo-elements only, so focus rings are never clipped; tick scales), `_layout.scss` and `_type.scss`.

`apps/site/app/site-identity.ts` is the one place the Owner's public identity (name, monogram, professional title, lede, contact links) and the English UI strings live. Change content there, never in a component. A contact channel left out disappears from every page, and the header renders only navigation items with real destinations.

### No decorative motion

`pnpm lint:motion` (`tooling/motion-lint.mjs`) scans hand-written `.scss`, `.sass` and `.css` files under `apps/` and `packages/` (build output, dependencies and generated token files are skipped) and fails with `file:line` and the property for any `transition*`, `animation*` (vendor-prefixed too), `@keyframes` or `scroll-behavior: smooth`. Every declaration counts, including `none` resets. A functional exception goes in its `ALLOWLIST` with a file, property and reason; the list is empty at the MVP. `e2e/site/motion.spec.ts` checks the result in all three engines: on every public page, every element and `::before`/`::after` computes `animation-name: none` and a `0s` transition duration.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

- **Checks**: frozen install, contracts build (so typecheck and tests can resolve `@portfolio/contracts`), a tracked-env-file check (only `.env.example` files may be committed), the workflow-hardening check, format check, lint, motion lint, typecheck, test, build regression (`pnpm test:build`) and build, each as its own step.
- **Tokens**: frozen install, then `pnpm tokens:check` (blocking), then `pnpm tokens:drift`, which runs even after a failed check and only prints warning annotations.
- **Browser and accessibility**: frozen install, `pnpm build`, a download of Playwright's bundled Chromium, Firefox and WebKit with their system libraries (no cache, so on every run), then `pnpm test:e2e`. Failures appear in the job log and as GitHub annotations; no report, trace or screenshot is uploaded.
- **Secret scan**: gitleaks 8.30.1 (checksum-verified download) scans every commit reachable from the checked-out commit, with findings redacted.

The workflow-hardening check fails any workflow that uses an action not pinned to a full commit SHA, triggers on `pull_request_target`, uses `actions/upload-artifact`, caches anything other than npm or pnpm dependencies through `actions/setup-node`, or does not set `NEXT_TELEMETRY_DISABLED: "1"` at workflow level.

**CI is advisory for now.** The repository plan does not support required status checks, so GitHub does not block a red PR. The rule is: **never merge a red PR**. A branch ruleset requiring the jobs is added once the plan or the repository visibility allows it.

### Browser and accessibility

**Supported browsers** are declared once, in the root `.browserslistrc` (last two major versions of Chrome, Edge, Firefox, Safari, iOS Safari and Chrome for Android). Both Next apps find it through Next's own browserslist lookup, which walks up from the app to the root; `tooling/browserslist.test.mjs` fails if Next would fall back to its default targets, for example after a typo in the file. The resolved versions come from the caniuse data bundled with Next, so they move only when Next is upgraded.

**Declared support is not the tested matrix.** `.browserslistrc` sets what Next compiles for. Playwright tests only the Chromium, Firefox and WebKit builds bundled with the pinned `@playwright/test`, on desktop (Linux in CI). That proves the pages work in one build of each engine family, not in older releases, branded Chrome, Edge or Safari, or real mobile browsers.

`playwright.config.ts` serves the built site with Python's standard-library HTTP server on `127.0.0.1:3100` (started with a listen backlog of 128 instead of `python3 -m http.server`'s 5, which parallel workers overflowed) and the built CMS with `next start` on `127.0.0.1:3101`. Every run starts its own servers: if anything already listens on either port, the run stops and names the port. Each page runs on three engine projects per app (`site-chromium`, `site-firefox`, `site-webkit`, `cms-chromium`, `cms-firefox`, `cms-webkit`):

- a smoke test: HTTP 200, `html[lang]` set, a non-empty title, exactly one `main` landmark, no uncaught page error (`e2e/support/page-health.ts`), plus that page's own expectations;
- an axe test (`e2e/support/axe.ts`) with the WCAG 2.0, 2.1 and 2.2 A and AA tags plus `best-practice`. Only `serious` and `critical` violations fail; the message lists impact, rule id, help text, help URL and each element's CSS target.

The `axe-gate` project (Chromium) checks the axe helper itself on fixed fixtures.

**axe is an automated subset, not a WCAG 2.2 AA audit.** Keyboard, screen-reader and both-theme checks stay manual, as the PRD requires.

Public pages are listed once in `e2e/site/pages.ts` (`PAGES`); `pages.spec.ts` (smoke and axe), `header.spec.ts` (header, navigation and Homepage: blocked enhancements, link integrity, no JavaScript, keyboard and focus ring, 320px reflow and text spacing, the 360px first viewport) and `motion.spec.ts` run over it, so a new page is added there. CMS pages are listed in `e2e/cms/pages.spec.ts`. Page-specific expectations go in spec files beside these, never in `e2e/support/`. Assert real content, not scaffold text. Under the Definition of Done, CMS screens other than critical flows need one engine plus axe.

Keyboard tests press `Alt+Tab` in WebKit on macOS, where WebKit follows Safari's default of skipping links on Tab; everywhere else (including CI on Linux) they press Tab.

Run locally:

```sh
pnpm exec playwright install   # once, and after a Playwright upgrade
pnpm build                     # the tests run against the built apps
pnpm test:e2e
```

Every Playwright command needs `pnpm build` first, even one that selects only some projects (`--project=axe-gate`, `--project=cms-*`) or only lists tests (`--list`): the config stops when `apps/site/out/index.html` is missing, and both servers start for every project selection.

Merge blocking follows the advisory-CI rule above: a failing test fails the job, and a red PR is never merged, but GitHub does not enforce it. "Blocks the PR" is therefore implemented, not verified.

### Pre-commit secret scan

`pnpm install` installs the shared Git hooks from `lefthook.yml` (through Lefthook's install script; it is skipped when `CI` is set). The only pre-commit job runs `tooling/pre-commit-secret-scan.sh`, which scans the staged changes with gitleaks using the same flags as CI (`--redact`, default rules). It blocks the commit when:

- gitleaks finds a possible secret (values are printed as `REDACTED`);
- gitleaks is not installed (the message names the version CI uses);
- gitleaks fails for any other reason.

It warns when the local gitleaks version differs from the one in `.github/workflows/ci.yml`. Lint, typecheck, tests and build do not run on commit; CI runs them. The CI secret scan stays as an independent check.

If the hook is missing in an existing clone (for example, it was cloned before the hook existed and `pnpm install` had nothing to do), run `pnpm exec lefthook install`. Do not bypass the hook (`--no-verify` or `LEFTHOOK=0`).

To scan the whole history the way CI does: `gitleaks git --redact --verbose --log-opts=HEAD .`

If a scan finds a real secret, rotate it first, then remove it from the branch history before pushing.
