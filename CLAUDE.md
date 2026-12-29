# CLAUDE.md

## Command execution

- Run development commands yourself whenever terminal access permits: installing dev tools and dependencies, format, lint, typecheck, test, build, local verification, debugging, and inspecting git status and diffs. Do not hand the user commands to run.
- Involve the user only for: authentication or their personal accounts; significant architecture or security decisions; destructive operations or anything touching external infrastructure (push, PRs, repo settings); missing access or permissions.
- Production is the only cloud environment (story 19.4). `gcloud` has no default project: name the project ID in every command.
- Respect permission prompts; never bypass security controls or use elevated privileges unnecessarily.
- Never read, modify, clear or otherwise access the Owner's system clipboard, directly or indirectly (`pbcopy`, `pbpaste`, or any other tool or script). Text to be copied (a command, script, URL) goes into the chat in a copyable code block; the Owner manages the clipboard (Owner, 2026-12-28, permanent).

## Local verification

Warm-cache gates are fast: format, lint, typecheck, unit tests and build take 1–2 s each, and `test:e2e` (Chromium) takes under 10 s. What costs is tool calls, long output and screenshots read into context, so scope those, not the fast gates.

- **While iterating**, run only what covers the change: one fast gate per call is fine, or `pnpm exec playwright test --project=site-chromium e2e/site/<spec>.ts` after `pnpm --filter @portfolio/<app> build`. Playwright serves the built output. The CMS projects (`cms-chromium`) run the built CMS on the API's test server against PostgreSQL: they need `apps/cms/out`, the test server from `pnpm --filter @portfolio/api build:e2e` (rebuild it after any `apps/api` change; `pnpm test:e2e` does this itself), and `TEST_DATABASE_ADMIN_URL` set to the PostgreSQL 18 container's loopback URL. Without them `playwright.config.ts` refuses to load.
- **Once the code is stable**, run the full gate as one command, and read only the failing step's output. Its last step, `pnpm test:e2e`, runs nowhere else: CI has no browser or accessibility tests ("CI Philosophy"), so a local pass on the final tree is their only evidence.
  `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm test:integration && pnpm test:build && pnpm build && pnpm tokens:check && pnpm check:workflows && pnpm audit:deps && pnpm check:bundle && pnpm test:e2e`
  `pnpm audit:deps` needs network access to the npm registry; `pnpm check:bundle` runs Next.js's analyzer on `apps/site` and needs the contracts build. `pnpm test:integration` and `pnpm test:e2e` run with `TEST_DATABASE_ADMIN_URL` set to the PostgreSQL 18 URL on that step (see the next item).
- **Integration tests and the CMS browser tests need local PostgreSQL.** Before `pnpm test:integration` or `pnpm test:e2e`, confirm the Docker engine with `docker info` (on macOS, start Docker Desktop with `open -a Docker` and wait until it is ready), start the digest-pinned PostgreSQL 18 container from README "Integration tests" if it is not running, and set `TEST_DATABASE_ADMIN_URL` to its loopback URL (PostgreSQL 18 is the only verified version, AD-3; `pnpm test:e2e`'s CMS test servers create, migrate and on exit drop their own `pf_test_*` databases). Never point it at a server holding real data. Rerun it when a change could reach `apps/api` database code, migrations, fixtures or the integration config.
- **After a later change**, rerun the gate. Rerun Playwright when the change could affect browser behaviour, rendering, accessibility or the e2e environment, wherever the file lives. That includes markup, styles, tokens, page content, specs and their helpers, `playwright.config.ts`, and build, dependency or browser-target changes. Skip it only when the change demonstrably cannot reach a served page or the test run, for example documentation, BMAD plans, unit tests alone, or CI-only tooling. Redo a manual or visual check only if the change alters what it observed.
- **Reuse a result** only while the files it covers are unchanged since it ran and you saw its output. Someone else's "passed" is not evidence.
- **Visual iteration:** screenshot one engine at the one or two viewports the change affects, and batch all shots into one browser launch. Take the full viewport set the story names once, for the Owner review, from the shipped build.
- **No repeat setup:** run `pnpm install` only after `package.json` or `pnpm-lock.yaml` changes. Run `playwright install` only when a browser is reported missing. Don't re-read files or re-explore the repo when their contents are already in context.
- **Record verification once:** list the final commands and their results on the final tree, not a log of every run.
- CI scopes each PR by its changed paths (`tooling/ci-scope.mjs`, README "Change scope"): docs-only, backend and frontend PRs skip the checks their paths cannot reach, and anything unknown, mixed or failed runs every CI check. Secret scan, supply chain and tokens run on every PR, a push to `main` always runs every CI check, and the gitleaks pre-commit hook runs on every commit. Local scoping never replaces or weakens either.

## CI Philosophy

Owner policy, 2026-12-22. It applies to every story and every BMAD session.

Keep CI fast, stable, predictable, and proportionate to the project's actual risks.

- CI contains essential correctness, build, security, integration and deployment checks.
- Advanced E2E, cross-browser, accessibility and visual verification stays available locally and is run during BMAD Build/Review when relevant ("Local verification").
- Comprehensive verification is performed before Launch (story 19.2).
- Do not reintroduce automated browser or accessibility test gates into CI.
- Do not introduce new CI jobs, workflows or mandatory quality gates without a concrete justification and explicit Owner approval.
- Prefer local verification over expanding CI when both provide sufficient confidence.
- Avoid infrastructure complexity that increases development feedback time without proportional value.

## CI scalability

Keep CI time from growing with every feature. Budgets and the profiling steps are in README "CI performance budgets"; they are monitoring targets, not merge gates.

- **Unit first.** Logic (validation, mapping, render models, policies, problem bodies) gets unit tests. A higher layer tests only what the lower one cannot.
- **Real PostgreSQL** only for what needs the database: SQL, constraints and triggers, grants and roles, transactions, locking and isolation, migrations, and one HTTP-to-database path per kind of endpoint behaviour. Test a lock or deadlock wait (seconds each, by design) once per mechanism, not once per endpoint. Each integration file works in its own `pf_test_*` database and leaves cluster-wide state (roles, other databases) alone.
- **Browser tests** only for what needs a real browser: rendering and layout, focus and keyboard, CSP and runtime errors, routing and redirects, hydration, accessibility. They run locally only, never in CI: `pnpm test:e2e` on Chromium, and `pnpm test:e2e:cross-engine` for the `@cross-engine` tests on Firefox and WebKit. Run the second, and record the result in the PR, for engine-sensitive changes (layout, viewport sizing, focus or touch behaviour, locale routing, CSP, browserslist or build targets), at milestones and before a release. New tests are Chromium-only; tag `@cross-engine` only for engine-sensitive behaviour, security checks, SP-7 rows or the representative pages (README "Coverage matrix"). Add a page to `REPRESENTATIVE_PAGES` only when it brings something engine-sensitive the current ones lack.
- **axe** once per distinct page template or state; not again per viewport or locale unless the markup differs, and never inside stress, payload or timing tests.
- **Dependencies between sides.** When the browser tests or the CMS start depending on the API or PostgreSQL, or one side reads the other's files, update the path rules in `tooling/ci-scope.mjs` (and its tripwires) in the same PR. A new CI job, once the Owner approves it, gets its conditions in `tooling/ci-workflow-wiring.test.mjs`; a new Playwright project runs on one of the three tested engines.
- **Growth.** Review the PR and `main` CI times at each milestone (no per-story recording). React to a sustained trend, not one slow run: profile first, then shard, parallelize, cut setup or remove genuinely redundant coverage. Never add retries, raise workers past the runner's cores, or weaken assertions to win time.

## Delivery workflow

- **One session per ordinary story:** read the story's `tickets.toml` entry and the ADs and requirements it names, write a compact plan in the plan file (scope, acceptance criteria, test plan, risks; about one screen), implement, verify per "Local verification", run one focused `bmad-build` review (quick), fix material findings, and hand the change to the Owner as ready for review. Committing, pushing and opening the PR follow "Git and commits"; every merge needs the Owner's explicit approval. No separate refinement or Plan session and no intermediate Owner checkpoint unless a material decision is unresolved.
- **Owner decisions** only for substantial scope, security, cost, architecture or UX trade-offs. Make routine implementation choices yourself and record them in the plan.
- **Extra rigor only for concrete risk:** an additional or independent review, a separate Plan session or a longer experiment only when a specific significant risk warrants it (for example authentication, a migration touching existing data, deployment credentials, backup and restore). A high-risk label alone never triggers a multi-session workflow.
- **Spikes** only when an uncertainty cannot be resolved safely during implementation; timebox at most 4 h and prove it in product code where possible. Prefer deterministic tests and focused regression tests over long repetitive experiments.
- **Status:** a story is `done` under `definition-of-done.md` item 8: criteria met, review findings resolved, CI green and the Owner's merge approval. Keep *implemented*, *verified* and *done* distinct; record checks that need real infrastructure in `docs/staging-checklist.md`, and never claim branch protection, deployment safety or external security properties as verified without evidence.
- **Documentation per story:** the plan file (with a short Owner Learning Summary, AI-generated, never blocking `done`) and the ticket status. Edit a PRD requirement or an AD in place only when the story changes it. Do not append decision notes to epic, initiative or memlog files for ordinary decisions; the contribution log records only significant AI-vs-Owner decisions.
- **Effort tracking is optional:** record only hours the Owner reports, never invent them, and never block `done` on them. Estimates are not commitments.
- **Content completeness.** When a CMS content field is added or changed, classify it as public-facing, Owner-only or operational metadata. A public-facing field's implementation covers its whole lifecycle: CMS editing and validation, API contracts and persistence, export and render-model mapping, public rendering with Preview parity, and localization with its optional or empty state. Tests assert that a populated field is rendered where intended; save/read round trips and Preview parity alone do not prove it. Owner-only and operational fields stay out of public output. If public rendering belongs to a later story, record that dependency in the field's ticket instead of omitting it silently.
- **Verification inside `bmad-build`** follows "Local verification" above. The implementer runs the plan's `## Verification` commands once, on the stable tree. In review, reuse those results while the reviewed tree is unchanged; after patches, rerun only what the patches affect: the fast gate always; Playwright, screenshots and manual checks only under the rules above. The plan and the PR record the local browser and accessibility results, or why the change needs none, because CI does not run them. Reviewers stay inspection-only.

## Frontend conventions

### Class names

- Compose conditional or multiple CSS Module classes with `clsx` (`clsx(styles.a, isB && styles.b)`). A single static class is just `className={styles.a}`.
- No template-literal or array-join class strings, no custom `cn()` helper, no `tailwind-merge` or other class utilities.

### Imports

- `./…` only for files in the same directory. No `../…` imports in TypeScript.
- Across directories inside one unit, use that unit's alias:
  - `packages/public-ui`: package.json subpath imports, `#components/<folder>` and `#tokens`. These are used instead of tsconfig `paths` because apps compile its source, and only package.json imports resolve the same way under TypeScript, Turbopack and Node in every consumer.
  - `apps/site`, `apps/cms`: the tsconfig alias `@/*`.
  - `apps/api`: the package.json subpath import `#api/*`, mapping to `src/` for the `types` (TypeScript, ESLint's resolver) and `development` (Vitest) conditions and to `dist/` by default (Node). Write the path from `src/` with its `.js` extension: `#api/adapters/db/client.js`. No tsconfig `paths`, path-rewriting packages, loaders or bundler: `tsc` emits the specifier unchanged and Node resolves it natively. Do not run the built API with `--conditions=development`, which would point Node at `src/`.
  - `e2e`: the tsconfig alias `@e2e/*`.
- Across workspace packages, import public package exports only (`@portfolio/public-ui`, `@portfolio/public-ui/tokens`), never another package's files by path. Add a `workspace:*` dependency when a unit starts consuming a package.
- Add an alias only when code needs it. Never use one to bypass the AD-2 import boundaries or `import/no-cycle` in `eslint.config.mjs`.
- Exception: Sass `@use` stays relative (`../../styles/geometry`), because Turbopack's Sass resolver does not read package.json subpath imports.

### Component entry points and layout

- React components live in `packages/public-ui/src/components/<kebab-folder>/`: `Component.tsx`, `Component.module.scss` and an `index.ts` that names the component and its public types (`export { X, type XProps } from "./X";`). Inside the folder, import files directly with `./…`.
- `packages/public-ui/src/index.ts` re-exports the public components and types by name from `#components/<folder>`. Consumers import from `@portfolio/public-ui` only, never from a component file.
- Named exports only. No `export *`, no nested barrels, no layers such as `atoms/`, `organisms/` or `features/`. Shared styles, mixins and non-component files (`styles/`, `styles.d.ts`) stay outside `components/`.

### Interaction and layout conventions

New and changed UI in `apps/site`, `packages/public-ui` and `apps/cms` follows DESIGN.md "Interaction and layout conventions" by default; reviews check it:

- Viewport height: `body` fills `100svh` (`base.css`); pages fill it with flex, never their own `100vh`; no `overflow: hidden` on real content.
- CMS loading: `PageLoading` / `SessionLoading` (`components/delayed-loading`): delayed 200 ms, centred, announced, no placeholder heading, no minimum display time.
- Interactive states come from the shared families (`@portfolio/public-ui/states.scss`; in the CMS through `styles/_cms.scss`), never tones of a control's own: hover for hovering pointers only, eased over 120 ms on colour, and on a drawn arrow's short travel (`--hover`); press for touch and keyboard too; press, focus, disabled and selected change at once; persistent states never depend on hover or press. A hover change that is not a colour goes in `cms.hover`.
- Programmatic focus in the CMS goes through `focusFor` (`lib/focus.ts`): the ring shows for keyboard use only.
- Chamfered outlines stay continuous in every state (`chamfer-frame`, `chamfer-outline`, `chamfer-cut-lines`).
- A control with nothing to do is disabled visibly (`button-unavailable`); `aria-disabled` when it must keep focus; recovery actions are never blocked.
- CMS list pages put their primary creation action in the H1's row, right-aligned and centred from bp-medium, stacked and left-aligned below (`cms.list-header`).
- A page-level load failure is centred where its loading indicator was, the alert above [Try again] (`PageLoadError`; the auth gate's unreachable state); inline, Save, conflict and session messages keep their places.
- A nav item is current across its whole section (`navCurrent`): `aria-current="page"` on its own page, `"true"` on nested routes, drawn the same.
- Links to other websites use `ExternalLink` (new tab, `noopener noreferrer`, hidden "(opens in a new tab)"); internal links, anchors and `mailto:` do not.
- Every CMS form validates dynamically (EXPERIENCE.md "Validation (CMS standard)", `lib/live-errors.ts`): no errors before the form's trigger; after a failed attempt its fields, every field edited since and their dependent rules re-check on each change (untouched new entries stay quiet), clearing at once when valid; server-only errors stay until the next attempt.
- Repeatable CMS entities are `EntityCard`s in a `ReorderList` (collapsed on load, one open per section, handle-only drag, the Reorder menu kept, keyed by stable ids).

## Git and commits

### Permissions

- Commit only when the user explicitly asks in the current conversation. Finishing a task is not a request to commit.
- "create commit for current changes" is that explicit request: follow "Before committing", stage, write the message(s), and commit without asking the user to pick a message or confirm again. Claude Code's normal permission prompt is the only approval step. Leave anything that must not be staged unstaged and report it afterwards.
- Never push, amend, rebase, reset, force-push, skip hooks (`--no-verify`), or otherwise rewrite history unless the user explicitly authorizes that specific action.
- BMAD workflows never commit. This overrides any BMAD skill step that says to commit (e.g. the "Commit" step in `bmad-build`): skip it, leave the changes uncommitted, and tell the user they are ready for review.

### Branches

- Implementation stories are built on a feature branch created from `main` (`story/<epic>-<entry>-<slug>`) and merged through a PR to `main`; never commit story work directly on `main`.
- After a feature PR is merged and the CI run on `main` passes, delete the merged branch locally and on the remote without asking, once you have verified that every branch commit is in `main` and no uncommitted work would be lost. Never delete `main`, an unmerged branch, or a branch holding unique work.
- After a story's PR is merged and CI passes on `main`, its closure is one line: the plan's `done` status with the merge commit, in the next story PR (preferably its own commit) instead of a separate docs-only PR. Record only a merge and CI result that have already happened. This never bypasses Owner approval, required CI checks, security hooks or substantive architecture updates. When no next PR is planned, a standalone docs PR is still fine.

### Before committing

- Run `git status`, then read the complete diff of everything you plan to commit: `git diff`, `git diff --staged`, and the contents of new untracked files.
- Write the message from that diff, not from the conversation.
- Split unrelated changes into separate atomic commits. Stage by explicit path, not `git add -A` or `git add .`.
- The pre-commit hook (Lefthook, `lefthook.yml`) scans staged changes with gitleaks. If it blocks a commit, remove the cause; never bypass it with `--no-verify` or `LEFTHOOK=0`. If gitleaks is missing locally, install it (`brew install gitleaks`) rather than skipping the scan.
- Never stage secrets, `.env*` files (`.env.example` is fine), credentials, local or temporary files (`.claude/settings.local.json`, logs, build output), or changes unrelated to the request. If any are already staged, unstage them and tell the user.

### Message format

- Use Conventional Commits: `type(scope): description`.
- Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `style`.
- Scope is optional. Use one when the change sits in a single area, e.g. `web`, `api`, `cms`, `auth`, `ui`, `bmad`, `config`. Omit it for cross-cutting changes instead of inventing one.
- Description: English, imperative mood, lowercase start, no trailing period, header under 72 characters. Example: `feat(cms): add draft preview for project pages`.
- Add a body only when the reason for the change is not obvious from the header.
- Mark breaking changes with `!` after the type or scope and a `BREAKING CHANGE:` footer.
- Commit as the repository-local Git identity only; do not pass `--author` or change `user.name`/`user.email`.
- No AI attribution: no `Co-Authored-By` trailer, no "Generated with Claude Code" line, nothing similar. This overrides any default attribution guidance.
