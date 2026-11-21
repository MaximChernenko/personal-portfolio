# personal-portfolio

Personal full-stack portfolio and CMS built with Next.js, Node.js and TypeScript

## Prerequisites

- Node.js 26.13.0, selected by `.nvmrc`. With nvm: `nvm install` once, then `nvm use` in the repo root.
- pnpm 12.18.0. Corepack is not bundled with Node 25+, so install it into the Node 26 global packages: `npm install -g pnpm@12.18.0`.
- gitleaks 8.30.1, required by the pre-commit hook (macOS: `brew install gitleaks`).

## Workspace

| Unit                 | Package                | Build                                                                                                                                                                                                                                                                                                                                               |
| -------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/site`          | `@portfolio/site`      | Next.js static export to `apps/site/out/`. `pnpm build` is a fixture build (`SITE_EXPORT_FILE=fixtures/site-export.json`); `build:export` requires `SITE_EXPORT_FILE`, has no default and is the publication entry point, never with the fixture                                                                                                    |
| `apps/cms`           | `@portfolio/cms`       | Next.js                                                                                                                                                                                                                                                                                                                                             |
| `apps/api`           | `@portfolio/api`       | `tsc` to `dist/` (tests, the test harness, fixtures and the `src/testing/` test root excluded); `pnpm --filter @portfolio/api start` needs `DATABASE_URL` (a `postgres://` URL), listens on `PORT` (default 3001) and serves `GET /api/health` and the owner-only Project routes (see "API"); `migrate` applies the SQL migrations (see "Database") |
| `packages/contracts` | `@portfolio/contracts` | `tsc` to `dist/` (ESM + `.d.ts`)                                                                                                                                                                                                                                                                                                                    |
| `packages/public-ui` | `@portfolio/public-ui` | source-only; `tsc --noEmit` type check                                                                                                                                                                                                                                                                                                              |

## Install and build

```sh
nvm use
pnpm install --frozen-lockfile
pnpm build
```

`pnpm build` runs `pnpm -r build`, which builds every unit in dependency order. All versions are pinned exactly; after changing a `package.json`, run `pnpm install` and commit the updated `pnpm-lock.yaml`.

## Checks

| Command                 | What it does                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm format`           | Formats the repository with Prettier (defaults).                                                                                            |
| `pnpm format:check`     | Fails if any file is not Prettier-formatted.                                                                                                |
| `pnpm lint`             | ESLint: typescript-eslint, Next.js rules for `site`, `cms`, `public-ui`, import boundaries, cycles                                          |
| `pnpm lint:motion`      | Fails on any motion declared in hand-written styles (see "No decorative motion").                                                           |
| `pnpm typecheck`        | `tsc --noEmit` in every unit; the Next apps run `next typegen` first.                                                                       |
| `pnpm test`             | Vitest, once (`vitest run`).                                                                                                                |
| `pnpm test:build`       | `next build` on invalid exports and `next analyze` on planted imports. Deletes `apps/site/out`, so run it before `pnpm build`.              |
| `pnpm test:integration` | Builds `apps/api`, then runs the real-PostgreSQL suite (`vitest.integration.config.mts`). Needs `TEST_DATABASE_ADMIN_URL` (see "Database"). |
| `pnpm test:e2e`         | Playwright smoke and axe tests on the built site and CMS (see "Browser and accessibility").                                                 |
| `pnpm build`            | Builds every unit.                                                                                                                          |
| `pnpm build:contracts`  | Builds `packages/contracts` only. Run it after a fresh install: typecheck and tests resolve its compiled `dist/`.                           |
| `pnpm check:workflows`  | Workflow-hardening check over `.github/workflows/`.                                                                                         |
| `pnpm audit:deps`       | Dependency audit gate (see "Dependency audit and public bundle"). Needs network access to the npm registry.                                 |
| `pnpm check:bundle`     | Public-bundle composition gate on `apps/site` (see "Dependency audit and public bundle"). Needs `pnpm build:contracts` first.               |
| `pnpm tokens`           | Regenerates `tokens.css`, `tokens.ts` and `_breakpoints.scss` from `tokens.json`.                                                           |
| `pnpm tokens:check`     | Fails if a generated token file is stale or missing, or a hand-written SCSS variable reuses a token name.                                   |
| `pnpm tokens:drift`     | Warns (never fails) where DESIGN.md differs from `tokens.json`.                                                                             |
| `pnpm tokens:reconcile` | Records the current DESIGN.md token sections as reviewed (rewrites the `reconciledWith` hashes only).                                       |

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

### Dependency audit and public bundle

`pnpm audit:deps` (`tooling/dependency-audit.mjs`) runs `pnpm audit --prod --json` and `pnpm audit --json` and classifies the JSON, not pnpm's exit code. An advisory **blocks** only when it is `critical` AND in the production graph AND (a fix exists OR no unexpired entry in `tooling/dependency-audit-allowlist.json` covers it). Every other advisory (lower severity, dev-only, or allowlisted with no fix) is a non-blocking review finding: a `::warning` line in the log and a row in the CI job summary, handled through [docs/dependency-review.md](docs/dependency-review.md). An allowlist entry has exactly `ghsa`, `package`, `reason`, `added` and `expires` (dates as `YYYY-MM-DD`); it only applies while no fix exists and stops suppressing anything the day after `expires`. A registry error, unparsable output or a malformed allowlist fails the gate. `--ignore-registry-errors` and `--ignore-unfixable` are never used.

`pnpm check:bundle` (`tooling/check-public-bundle.mjs`) runs Next.js's own Turbopack analyzer on `apps/site` (`next analyze -o`, then `next analyze export`, about 2 s; output in the gitignored `.next/diagnostics/analyze/`, `out/` untouched) and checks every module that reaches the browser by origin: package name or workspace path, never module counts or numeric IDs. Browser modules are those in `[client-fs]` outputs and parts plus everything reachable from them through module dependencies, because production builds merge some modules into others.

- **Deny list** (always "forbidden", no allowlist entry overrides it): `apps/cms/`, `apps/api/`, `pg*`, `kysely*`, `fastify` and `@fastify/*`, `better-auth` and `@better-auth/*`, `@tiptap/*`, `prosemirror-*`, and a Node.js built-in that reaches the browser as an external module (`[externals]/…`, e.g. `node:fs`). Built-ins that Next.js polyfills or stubs for the browser (for example `path`, `buffer`, `events`, `crypto`, which resolve to `next/dist/compiled/…` browser polyfills) have origin `next` and are allowed with it; `fs` and `child_process` in a client component are rejected by the Turbopack build itself. An npm package that only shares a built-in's name (such as `events`) is an ordinary package: not allowed unless allowlisted.
- **Browser allowlist** (`ALLOWED_PACKAGES`, `ALLOWED_WORKSPACE_PATHS`): `next` (with its own polyfills and the Turbopack runtime), `react`, `react-dom`, `scheduler`, `@swc/helpers`, `clsx`, `apps/site/` and `packages/public-ui/`. Any other origin is "not allowed in the public bundle"; adding one is a deliberate, reviewed one-line change. `zod` and `@portfolio/contracts` are not on it: the browser does not need them today.

Each violation names the origin, a module, the route(s) and, where the graph has one, the importer chain. A build error, a missing or empty graph, a `schema_version` other than 1 or a route without browser output fails closed, so a Next upgrade that changes the format fails loudly. The gate validates the browser module composition the analyzer can observe, not every original source-level import: a Node built-in that Turbopack turns into a Next.js-owned browser module counts as `next`. `apps/site/build-tests/public-bundle.test.ts` runs the real analyzer on `apps/site/build-tests/fixtures/public-bundle-app` clean and with planted `"use client"` leaves. Our check catches `@portfolio/contracts` → `zod` and an `apps/cms/` module reached through an intermediate file; `node:fs` in a client leaf is rejected earlier by Turbopack itself, which the check reports as "analysis failed (build rejected)".

## API

`apps/api` is a Fastify server built by one security frame, `buildApp` (`apps/api/src/adapters/http/app.ts`), which both composition roots use: production (`production.ts`, started by `server.ts`) and the test root (`src/testing/test-app.ts`). Production serves `GET /api/health` (and its `HEAD` twin), the only public route: `200 {"status":"ok"}` with `cache-control: no-store`, no database check. It also registers the Project routes as `owner`, so they answer `401 unauthenticated` to every request until authentication exists (epic 7); see "Project routes" below. Startup fails with exit 1 when `DATABASE_URL` is unset or not a `postgres://` or `postgresql://` URL; the message names the variable, never its value. The database pool is lazy: nothing connects until a query runs.

- **Route policies, fail-closed.** Every route declares exactly one `config.policy`: `public`, `owner` or `export`. A route with a missing, invalid or conflicting policy, registered anywhere (plugins at any depth, `route()`, generated `HEAD` routes), stops startup naming the route; a `GET` and the `HEAD` of the same URL must share one policy. The first root `onRequest` hook enforces the policy recorded at startup, before body parsing, validation, plugin hooks, handlers or the database, and answers every unmatched request with 404 itself. `owner` and `export` answer every request with the same `401 unauthenticated` until authentication exists (epic 7). `src/route-policies.test.ts` lists every production route with its policy, checks the public routes against an explicit list and requests every other route expecting 401: adding a public route means editing that list.
- **problem+json.** Every error response is `application/problem+json; charset=utf-8` with a code from the contracts registry (`@portfolio/contracts`). The frame's own problems are exactly `{ title, status, code }` and never carry an exception message, stack or framework error text: validation errors are 422 `validation_failed`, unknown routes, undecodable URLs and over-long route parameters 404 `not_found`, unexpected exceptions 500 `internal_error`. A valid problem document a handler sends passes through as sent, and its members are that handler's responsibility. A root `onSend` backstop replaces any other error body (for example from a plugin's own error handler, or a web `Response` with an error status) with the generic problem for its status; if an `onSend` hook fails after it, the 500 problem is written directly to the socket.
- **Log redaction.** Logs are JSON lines. Requests log only id, method and route pattern; responses only the status; never headers, bodies, query strings, cookies or IP. Errors log only their type, a safe `code` and stack frames, never the message. Any other logged object has values under sensitive keys (password, secret, token, cookie, authorization, session, API and private keys, credentials, JWT, bearer, connection strings and database URLs, TOTP/OTP, backup and recovery codes) replaced by `[Redacted]`, child-logger bindings included. To log a detail, add it as a named, non-sensitive field; never log an error message.
- **Project routes (owner).** `POST /api/projects` creates a Draft Project and `GET /api/projects/:id` (with `HEAD`) reads a Project in any Content State: its Working Copy when it has one, otherwise (a Published item) its current live revision's body and governance, read as stored, in the same statement as the ETag. The request body is `{ body, governance }`, validated with the contracts' `projectSaveSchema` before any database call; a violation is `422 validation_failed` with an `errors` member, `[{ path, message }]` (`path` from the body's root, array positions as integers), and opens no connection. Create inserts the `content_item` and `project` rows in one transaction and answers `201` with `Location`. Both answer `{ id, contentState, body, governance, savedAt }` (`projectItemSchema`; `id` is the `bigint` as a decimal string, `contentState` is read from the database's generated column) with `cache-control: no-store` and a strong `ETag`, `"<site_state.db_epoch>.<edit_version>"`, which clients treat as opaque. A malformed or out-of-range id is 404 without a query; only JSON bodies are accepted (`text/plain` is 415). Stored content is returned as stored, never re-validated. Every item response also carries `savedAt`, PostgreSQL's `working_saved_at` as RFC 3339 UTC with milliseconds, `null` only for an item without a Working Copy (a Published item, read from its live revision). An unknown stored schema version, in the Working Copy or the live revision, is a 500.
- **Save (owner).** `PUT /api/projects/:id` writes a Project's Working Copy in any Content State: it replaces it on a Draft, a Published item with Pending Changes or an Unpublished item, and creates it on a Published item, which becomes Published with Pending Changes (the generated `content_state`). Only the Working Copy columns, `discarded_at` (always cleared: the item's latest change is now this Save) and `edit_version` change; the live revision, the live pointer, `first_published_at`, references, slugs and `site_state` are never written, and `portfolio_api` has no grant that could write them. It requires `If-Match` with exactly one strong ETag in the API's format; a missing, empty, `*`, weak, unquoted, foreign or multiple value is `428 precondition_required`. Checks run in this order, the first three without a database connection: id syntax (404), `If-Match` syntax (428), `projectSaveSchema` (422 with `errors`). Then one READ COMMITTED transaction sets `lock_timeout` to 2 s, locks the item row `FOR UPDATE`, compares the ETag with the locked row and either writes (`edit_version + 1`, `working_saved_at` from the database clock, `200` with the item and the new ETag) or rolls back, writing nothing, and answers a stale-write 412 (below). An unknown id is 404. A lock wait that ends in PostgreSQL's lock timeout (`55P03`) or as a deadlock victim (`40P01`) is `503 lock_timeout` on any route; nothing was written and the client may retry with the same ETag. The server never retries a Save.
- **Discard (owner).** `POST /api/projects/:id/discard` removes the Working Copy of a Published item with Pending Changes, which becomes Published. It takes no body and must be sent with neither a body nor a `Content-Type`: as on every route, the frame's content-type parsing answers such a request first, without a database connection (`application/json` with an empty body is `422 validation_failed`, a body without a parser `415`, an oversize body `413`), before the checks below. It requires `If-Match` like Save. Checks run in this order: id syntax (404) and `If-Match` syntax (428), both without a database connection; then one READ COMMITTED transaction with the same `lock_timeout` and `FOR UPDATE` row lock as Save: unknown id (404), a stale ETag (412, below), a Content State other than Published with Pending Changes (`409 conflict`: a Draft, a Published or an Unpublished item), then a fail-closed check that the item's own `working`-slot `content_reference` set is empty (a v1 Project body cannot produce one; if it is not empty, the Discard answers `500` and changes nothing, and deleting such references is left to the first story that adds internal references). Only then one `UPDATE` clears the four Working Copy columns, sets `discarded_at` to the database clock at that statement and raises `edit_version` by 1, and the response is `200` with the item as Read returns it (the live revision, `savedAt: null`) and the new ETag. The live revision, the live pointer, `first_published_at`, references, slugs and `site_state` are never written. Every rejection rolls back and writes nothing; `55P03` and `40P01` are `503 lock_timeout`, and nothing is retried.
- **Stale-write 412.** A Save or Discard whose ETag no longer names the item answers `412 precondition_failed` with `reason`, `savedAt` and `savedFrom: null` (`staleWriteProblemSchema`; no trustworthy save-origin source exists yet). Under the held row lock, a second statement classifies the item's latest change: a Working Copy means a Save (`saved_elsewhere`, its `working_saved_at`); else a set `discarded_at` means a Discard (`discarded`, `discarded_at`); else the content dates from the current live revision (`saved_elsewhere`, its `published_at`). When the ETag's epoch differs from `site_state.db_epoch` the reason is `restored`, with the same `savedAt`. The `0005` CHECK allows `discarded_at` only without a Working Copy and every Save clears it, so a set marker always means no Working Copy has existed since that Discard; no timestamps are compared. The 412 also carries an `ETag` header with the item's current version, as the locking statement read it: conflict metadata for the client, not an authorization to retry. A stale ETag is refused whatever the reason says; the reason and `savedAt` only describe what the item now holds.
- **List (owner).** `GET /api/projects` (with `HEAD`) lists every Project as `{ items: [{ id, contentState, title, savedAt }] }` (`projectListSchema`), with `cache-control: no-store` and no `ETag`: the editor reads an item for its ETag. One read-only statement, with no transaction or lock, joins `content_item`, `project` and the current live revision. `contentState` is the generated column as stored; `title` is the stored localized title of the current editorial content (the Working Copy when present, else the live revision, as Read chooses it), and the key is absent when that body has no title; no other body field, governance, slug, revision or version leaves the database. `savedAt` has Read's meaning: `working_saved_at`, or `null` for an item without a Working Copy (a Published item), never another timestamp. The order is last saved first, `working_saved_at DESC NULLS LAST, id DESC`: items without a Working Copy come after every saved item, and equal times (compared in microseconds, so two items may show the same millisecond `savedAt`) put the higher id, the newer item, first. There is no pagination, filter, query parameter or sorting option. An item whose current content has an unknown schema version makes the whole list a 500.
- **Test root.** `buildTestApp` adds `/__test` probe routes on the same frame, with no authenticator, so tests exercise owner and export denial before real protected routes exist. It also serves the production Project handlers as `public` routes under `/__test/api/projects`, so the integration suite reaches create, list, read, Save and Discard over HTTP; production never registers them. It lives in `src/testing/`, is excluded from the build, and `src/testing/isolation.test.ts` fails if the production build program reaches it. Nothing selects it at runtime.
- **Imports.** Cross-directory imports inside `apps/api` use the native package.json subpath import `#api/*` (`#api/adapters/db/client.js`); same-directory imports stay `./`. Its `types` and `development` conditions point at `src/` for TypeScript, ESLint's resolver and Vitest, and its default points at `dist/`, so `tsc` emits the specifier unchanged and `node dist/server.js` resolves it with no loader or path rewriting. Do not start the built API with `--conditions=development`.
- **Domain core.** `apps/api/src/domain/` holds framework-free rules; today only the publish-readiness check (`checkProjectPublishReadiness`, story 5.8), which Publish (story 9.5) will call. `pnpm lint` (`boundaries/apps/api/domain` in `eslint.config.mjs`) limits the static imports of its non-test files to `@portfolio/contracts`, `./…` and `#api/domain/…`, never a `..` segment, so it cannot reach Fastify, Kysely, PostgreSQL or the adapters. Dynamic `import()` and `require()` are not covered.
- **Known limits.** A plugin's own `onSend` hook runs after the backstop, so it can still rewrite an error body or a denied 401; plugins must not change error responses in `onSend` or do authorization-dependent work in response-phase hooks (`onSend`, `onResponse`, `onTimeout`, `onRequestAbort`), which also run for denied requests. Malformed HTTP rejected below Fastify (a bad header byte, oversized headers, a request timeout) gets Fastify's generic JSON error, not problem+json, with no request data. Fastify's "Reply was already sent" warning, raised by a handler that writes `reply.raw` and then returns, logs the raw URL. When every pool slot stays taken for 5 s (`CONNECTION_TIMEOUT_MS`), whether by busy connections (for example under artificial pool saturation) or by connection attempts still hanging on an unreachable database, pg-pool fails the acquire, so some requests may get 500 `internal_error` rather than a retryable 503; the request never reached the database, so nothing is written. Neither that acquire error nor pg-pool's new-connection timeout error carries a SQLSTATE or is a lock wait, so neither is mapped to `lock_timeout` (and never by its message text). This is accepted and non-blocking; a connection pooler would not by itself change the classification.

## Database

`apps/api` is the only unit that talks to PostgreSQL (AD-1). Queries use Kysely, with no ORM; the schema is authoritative and the TypeScript DB types are generated from it (AD-3). All database code lives in `apps/api/src/adapters/db/`.

### Roles

| Role                 | Used by                   | Privileges                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| -------------------- | ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `portfolio_migrator` | the migration runner only | Owns the database, so it owns the `public` schema and every object it creates. Not a superuser, no `CREATEDB` or `CREATEROLE`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `portfolio_api`      | the API at runtime        | `USAGE` on `public`, and `SELECT`, `INSERT`, `UPDATE`, `DELETE` on tables (plus `USAGE`, `SELECT` on sequences) only through the default privileges in `0001_baseline.sql`, narrowed per table by later migrations (`0002`: `SELECT` only on `site_state`; on `content_item`, `SELECT` plus `INSERT` on `type` and the four Working Copy columns only, no `DELETE`, and no privilege on its identity sequence `content_item_id_seq`; no `UPDATE` or `DELETE` on `project`; `0003`: `UPDATE` on `content_item`'s four Working Copy columns and `edit_version` only, never `type`, `first_published_at` or `live_revision_id`; `0004`: `SELECT` only on `published_revision`, `slug_registry` and `content_reference`, never `UPDATE` on `published_revision`, nothing on `published_revision_id_seq` and no `EXECUTE` on the trigger function; `0005`: `UPDATE` on `content_item.discarded_at`, no `INSERT`; write grants arrive with the stories that write). No `CREATE` on the schema and no access to `portfolio_migrations`. No `CREATE` or `TEMP` on the database once provisioning has revoked them (below). |

Staging and production roles are provisioned by the deployment stories (epic 4), not here. The test harness creates both roles as `NOSUPERUSER NOCREATEDB NOCREATEROLE` on its throwaway server and creates each test database owned by `portfolio_migrator`.

`REVOKE TEMP, CREATE ON DATABASE … FROM PUBLIC` is a **provisioning step**, not part of `0001_baseline.sql`: PostgreSQL grants `TEMP` on every new database to `PUBLIC` by default, so without it `portfolio_api` could create temporary tables. The harness does it for each test database; the deployment stories in epic 4 must do it for staging and production.

### Migrations

Migrations are hand-written, reviewed SQL in `apps/api/migrations/NNNN_snake_name.sql`, applied in name order. They run as their own step, never on app start:

```sh
pnpm --filter @portfolio/api build
MIGRATION_DATABASE_URL=… pnpm --filter @portfolio/api migrate
```

| Variable                      | Default  | Meaning                                                                                                                             |
| ----------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `MIGRATION_DATABASE_URL`      | required | Connection as `portfolio_migrator`. Never printed: logs show `user@host/db`.                                                        |
| `MIGRATION_LOCK_TIMEOUT`      | `5s`     | `lock_timeout` for every migration statement: a PostgreSQL duration with a unit (`ms`, `s`, `min`, `h`), e.g. `5s`. `0` is refused. |
| `MIGRATION_STATEMENT_TIMEOUT` | `5min`   | `statement_timeout` for every migration statement: a PostgreSQL duration with a unit, e.g. `5min`. `0` is refused.                  |

Exit codes: `0` applied or already up to date, `1` the run failed (the report is on stderr), `2` the configuration is missing or invalid (checked before connecting).

What the runner (`migrator.ts`, a small hand-written runner on `pg`) does, in order, on one dedicated connection:

1. Refuses any role but `portfolio_migrator`, and refuses a superuser, before it reads a file. The session itself must be `portfolio_migrator`: a session that started as another role and switched (for example a superuser connecting with `-c role=portfolio_migrator`) is refused, since it could switch back.
2. Takes a session advisory lock that covers the whole run, including non-transactional files. If another run holds it, it exits `1` at once with `migration already running`.
3. Sets `lock_timeout` and `statement_timeout` (and sets them again before each file, so a file that changes them cannot affect the next), and creates the ledger `portfolio_migrations.applied` (name, SHA-256 of the file, time) if needed.
4. Checks everything before running anything: every file name matches `NNNN_snake_name.sql` with no repeated number; every applied file still exists with the recorded checksum; no pending file sorts before the latest applied one. Any violation names the file, and nothing runs.
5. Applies the pending files in order and stops at the first failure. On success and on every failure it releases the lock and closes the connection.

**Transactional files** (the default) run in one transaction together with their ledger row: both commit, or neither does. A file must not contain its own `BEGIN`, `COMMIT` or `ROLLBACK`.

**Non-transactional files** start with the exact first line `-- migrate:no-transaction` and hold exactly one statement, for operations PostgreSQL refuses inside a transaction such as `CREATE INDEX CONCURRENTLY` (a second statement makes PostgreSQL run the file as one implicit transaction, which it then rejects). They are **not atomic**:

- The statement runs first and the ledger row is written afterwards. A crash between the two leaves the change applied but unrecorded, and the next run tries the file again and fails (for example `relation … already exists`).
- A failed statement can leave partial state. A failed `CREATE INDEX CONCURRENTLY` leaves an `INVALID` index behind.

**When a run fails**, the report names the file, whether it was transactional, the SQLSTATE and PostgreSQL's message. A non-transactional failure says `may be partially applied` (or `applied but not recorded` when only the ledger write failed). Nothing after the failed file runs, and nothing is cleaned up or rolled back automatically. To recover:

1. Read the report. A transactional failure was rolled back completely: fix the cause (for example, wait for the lock holder, or correct a new, unapplied file) and rerun.
2. For a non-transactional failure, inspect the database first, for example `SELECT indexrelid::regclass FROM pg_index WHERE NOT indisvalid;` for invalid indexes.
3. Undo the partial state by hand (for example `DROP INDEX CONCURRENTLY <name>;`) and rerun. If the change is complete and only the ledger row is missing, either drop the change and rerun, or record it by hand with the checksum of the file as committed. Never edit an applied file: its checksum must keep matching.

**Product migrations:** `0001_baseline.sql` (schema privileges, no tables), `0002_content_item_project.sql`: the `site_state` singleton (`db_epoch`, half of every item ETag), the `content_item` supertype (identity, lifecycle facts, the Working Copy columns, `edit_version`, and `content_state`, a `STORED` generated Content State that nothing can write), the `project` subtype linked by `(item_id, item_type)`, the lifecycle checks LC-1 and LC-2 plus Working Copy wholeness, and the narrowed `portfolio_api` grants (see "Roles": the API can create an item's type and Working Copy but cannot set its id, `edit_version` or lifecycle facts, update it, or call `nextval()` on its sequence), and `0003_project_save.sql` (Save): `UPDATE` for `portfolio_api` on the four Working Copy columns and `edit_version` only, and a `BEFORE UPDATE` row trigger, `content_item_edit_version_step`, that refuses with `23514` any `UPDATE` of `content_item`, by any role, that does not raise `edit_version` by exactly 1 (a rewind, `+0`, `+2`, or an update that leaves it out), so an old ETag cannot become valid again, as long as a restore from backup rotates `db_epoch` before the API takes traffic (AD-21, the restore runbook); `EXECUTE` on its function is revoked from `PUBLIC`. The table owner or a superuser can still drop or disable the trigger, which `portfolio_api` cannot. BEFORE row triggers fire in name order, so a later migration must not add a `BEFORE UPDATE` trigger on `content_item` that writes `edit_version` (it would run after this check); such a rule would need an `AFTER ROW` re-check. `src/adapters/db/content-schema.integration.test.ts` tests these invariants. `0004_published_revision_storage.sql` (published revisions, expand-only): `published_revision` (`body`, `governance`, `schema_version`, `revision_no` unique per item, `published_at`), immutable (LC-4) by a `BEFORE UPDATE` row trigger, `published_revision_immutable`, that refuses every `UPDATE` with `23001` for every role and is `ENABLE ALWAYS`, so it also fires under `session_replication_role = replica` (the table owner or a superuser can still disable, drop or replace it; reviewed migrations are the control), plus no `UPDATE` grant for `portfolio_api` (which therefore sees `42501`); it replaces the 0002 guard that held `live_revision_id` `NULL` with a foreign key `(live_revision_id, id)` → `published_revision (id, item_id)`, so the live pointer can name only one of the item's own revisions and LC-1 and LC-2 now apply to Published, Published with Pending Changes and Unpublished items; `slug_registry` keeps each `(type, slug)` reserved forever, and deleting its item only sets `item_id` to `NULL` (a tombstone, `ON DELETE SET NULL (item_id)`); `content_reference` has exactly two slots, `working` and `live`, no self-reference, and `ON DELETE RESTRICT` on its target (PostgreSQL 18 answers `23001`, 17 `23503`). Some writes are stopped only by grants, so the migrator or a superuser can still make them, for example: deleting a non-live revision, replacing a revision by `DELETE` and re-`INSERT` of the same id in one statement, re-pointing, renaming or deleting a slug row, writing or moving a `live` reference, setting or clearing `first_published_at` on an item that is not live, deleting a live item (its revisions and references go with it; its slug becomes a tombstone), `TRUNCATE published_revision CASCADE` (`content_item` references it through the live pointer, so it also empties `content_item`, `project`, `slug_registry` and `content_reference`: every item, Drafts and tombstones included) and any DDL. Foreign keys do not fire under a superuser's `session_replication_role = replica`. With live items reachable, the `0003` Working Copy grant lets `portfolio_api` add or clear the Working Copy of a live item; since story 5.6, Save adds it to a Published item (which becomes Published with Pending Changes) and never clears it; since story 5.7, Discard clears it. `0004` takes `ACCESS EXCLUSIVE` on `content_item` up front, for the whole migration, so reads and Saves wait for it, and an in-flight Save finishes first instead of being deadlocked by a lock upgrade. `src/adapters/db/lifecycle-schema.integration.test.ts` tests these invariants and records every forbidden write for the three roles. `0005_project_discard.sql` (Discard): a nullable `content_item.discarded_at timestamptz`, the database instant of the Discard that removed the Working Copy, and the CHECK `content_item_discarded_without_working_copy` (`discarded_at IS NULL OR working_body IS NULL`), so for every role a marker exists only without a Working Copy; Discard sets it, every Save clears it, Publish (9.5) must never set it and Unpublish (12.1) must clear it when it materializes a Working Copy (`deferred-work.md`). `UPDATE (discarded_at)` for `portfolio_api`, no `INSERT` (create leaves it `NULL`); the `0003` trigger still requires the `edit_version` bump on every write of it. One `ALTER TABLE` statement adds the column and the CHECK, so `content_item` is locked `ACCESS EXCLUSIVE` once, with no lock upgrade; the CHECK's validation scans an all-`NULL` column. The table owner or a superuser can still write the marker within the CHECK and the trigger, or drop either. `src/adapters/db/content-schema.integration.test.ts` tests the grant, the CHECK and the trigger.

**Review rules** that the runner does not enforce: every migration is expand/contract, so it stays compatible with every API, CMS and site version that may run beside it, and destructive steps wait for a later release (AD-3). There are no down migrations. A migration must not change session settings (`SET` or `RESET` of the timeouts or the role, `RESET ALL`, `SET SESSION AUTHORIZATION`), call advisory-lock functions, use `DISCARD`, or contain transaction control (`BEGIN`, `COMMIT`, `ROLLBACK`). Write `GENERATED ALWAYS AS (…) STORED` explicitly, and use no PostgreSQL 18-only feature (`uuidv7()`, virtual generated columns, `OLD`/`NEW` in `RETURNING`) while 17 is an approved fallback.

### DB types

`apps/api/src/adapters/db/database.ts` is generated by kysely-codegen from a freshly migrated database, never edited by hand. The integration suite regenerates it with `--verify` on PostgreSQL 18 and 17, and any difference fails. A test-only fixture schema (`fixtures/generated-column/`, types in `fixtures/fixture-database.ts`) covers a `STORED` generated column. kysely-codegen 0.20.0 types such a column as `Generated<T>`, which lets an insert write it, so the fixture uses a hand-written override `GeneratedAlways<T>`, listed in `types.integration.test.ts`. A test checks that each override names a live `STORED` column and is still needed, and an insert or update of the column fails to compile. Product tables get the same treatment through `PRODUCT_OVERRIDES` (today `content_item.content_state`): a test fails, naming the column, for any `STORED` column of the product schema without an entry, and each entry must name a live `STORED` `NOT NULL` column.

After a migration changes the schema, regenerate both files and commit them with the migration:

```sh
TEST_DATABASE_ADMIN_URL=… pnpm --filter @portfolio/api db:types
```

Both files are excluded from Prettier and ESLint, because `--verify` compares them exactly, ignoring only leading and trailing whitespace.

### Integration tests

`pnpm test:integration` runs `apps/api/src/**/*.integration.test.ts` on real PostgreSQL. The harness (`test-harness.ts`) reads only `TEST_DATABASE_ADMIN_URL`. The run fails, without connecting, when the variable is unset, is not a `postgres://` URL on a loopback host (`127.0.0.1`, `[::1]`, `localhost`) or carries query parameters; nothing is skipped. Each test works in its own `pf_test_<random>` database, which the harness creates and drops.

A loopback URL can still reach a real server through an SSH tunnel or a port-forward, so before any role change, `CREATE DATABASE` or `DROP DATABASE` the harness also checks the server itself (`assertExpectedCluster`): it refuses, changing nothing, when the server holds any database other than `postgres`, `template0`, `template1` and `pf_test_*`, or when that inspection fails. The check only refuses a server that visibly holds other data; it does not prove the server is disposable. The suite runs its files one at a time, because the test of this check briefly creates such a database.

The admin URL in CI and in the examples below, `postgres://postgres@127.0.0.1:<port>/postgres`, carries no password and points at a throwaway loopback server with `trust` auth, so it is not a secret and is committed. A connection URL that carries a password or reaches a real server is a secret: never commit or log it. The runner and the harness log a target only as `user@host/db`.

Run PostgreSQL 18 (the target) and 17 (the approved fallback) locally with the same digest-pinned images CI uses, bound to loopback, with `trust` auth and no volume, so nothing persists and no password exists:

```sh
open -a Docker   # macOS, if Docker Desktop is not running; wait for `docker info` to succeed
docker run -d --rm --name portfolio-pg18 -p 127.0.0.1:54318:5432 -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:18.6@sha256:e3d24f6906d0760bf4da0dae872415391ededefad23fd471c47dc53b0ddf3c42
docker run -d --rm --name portfolio-pg17 -p 127.0.0.1:54317:5432 -e POSTGRES_HOST_AUTH_METHOD=trust \
  postgres:17.12@sha256:dbb9623d5121b5d2c2c9e2fba56e40193cbb3510d4af7f035b1ab1823aff3205

TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres pnpm test:integration
TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54317/postgres pnpm test:integration

docker stop portfolio-pg18 portfolio-pg17   # removes them (--rm)
```

Never point `TEST_DATABASE_ADMIN_URL` at a server that holds data you need: the harness creates roles and databases on it. The preflight check is a safety net, not a permission.

The API cannot create Published, Published with Pending Changes or Unpublished items until Publish (9.5) and Unpublish (12.1) exist, so tests seed them with `seedProject` in `apps/api/src/testing/lifecycle-seed.ts`. It runs as `portfolio_migrator`, in one transaction, through every constraint and trigger (each `UPDATE` raises `edit_version` by 1), and the API role is refused by grants. Like everything under `src/testing/`, it is excluded from the build and no production route, flag or env var reaches it; `src/testing/isolation.test.ts` checks that it stays out of the production program.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on pushes to `main`:

- **Checks**: frozen install, contracts build (so typecheck and tests can resolve `@portfolio/contracts`), a tracked-env-file check (only `.env.example` files may be committed), the workflow-hardening check, format check, lint, motion lint, typecheck, test, build regression (`pnpm test:build`) and build, each as its own step.
- **Tokens**: frozen install, then `pnpm tokens:check` (blocking), then `pnpm tokens:drift`, which runs even after a failed check and only prints warning annotations.
- **Browser and accessibility**: frozen install, `pnpm build`, a download of Playwright's bundled Chromium, Firefox and WebKit with their system libraries (no cache, so on every run), then `pnpm test:e2e`. Failures appear in the job log and as GitHub annotations; no report, trace or screenshot is uploaded.
- **Integration (PostgreSQL 18 and 17)**: a matrix job on every PR, with a digest-pinned `postgres` service container (loopback port, `trust` auth, `pg_isready` health check): frozen install, contracts build, then `pnpm test:integration`. PostgreSQL 17 stays in the matrix while it is an approved fallback and is removed only by a dated Decision.
- **Dependency audit and public bundle**: frozen install, contracts build, `pnpm audit:deps`, then `pnpm check:bundle`, which runs even after a failed audit so both results show. Review findings appear as warning annotations and in the job summary; nothing is uploaded.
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
