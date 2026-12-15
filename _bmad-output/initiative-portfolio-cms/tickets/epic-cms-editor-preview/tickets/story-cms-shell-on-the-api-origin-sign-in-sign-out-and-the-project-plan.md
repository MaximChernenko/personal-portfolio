---
title: 'Story 8.1: CMS shell on the API origin: sign-in, sign-out and the Project list'
type: 'feature'
ticket: '1'
created: '2026-12-14'
status: 'done'
baseline_revision: 'a21271dbc5d033c8beea4ab71cc1c5622a4b9499'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** `apps/cms` is a "Hello world" static export. The API already serves it (`cms-static.ts`), and the API already has the five auth routes, the CSRF guard and `GET /api/projects`. The Owner still cannot sign in, sign out or see their Projects. The CMS also has no script CSP, and its browser tests never reach the API.

**Approach:** A client-only CMS in the static export: session state from `GET /api/auth/get-session`, an in-place two-step sign-in gate, a shell with nav and Sign out, and the Project list with State chips and the state explainer. The API sends a per-file hash CSP for the CMS HTML. Playwright (Chromium) drives the built CMS served by the test composition root on real PostgreSQL.

## Owner Decisions (2026-12-14)

- **D1 Routing:** fixed static-export pages with the item id in the query string (`/projects/edit/?id=‹id›`, later `/projects/preview/?id=‹id›`). No wildcard Fastify route.
- **D2 Sign-in:** in place, on the requested CMS URL, with path and query preserved through authentication.
- **D3 Test server:** the test composition root is compiled with the existing `tsc`, through a narrowly scoped `e2e` import condition. The real-API, PostgreSQL-backed CMS suite runs on Chromium only, with the CI scope changes approved. The public site's cross-browser gates are unchanged.
- **D4 UX departures:**
  - (a) One generic failure message, plus [Start again] on the code step; there is no "code expired" message.
  - (b) Retry time from the actual `Retry-After`, never earlier than the server allows.
  - (c) "View public site" moves to 9.12, [New project] to 8.3, and the mobile Menu button to the point where the nav outgrows its two items.
  - (d) The Published explanation stays accurate today and does not imply publishing features that are not built yet.
- **D5 CSP:** startup hashing of the exported inline scripts is approved. The CSP is verified against the production export: hydration, client navigation and auth interactions. It is never weakened to make the CMS work.
- **D6 Size:** one story and one plan. The size is accepted.
- **D7 Visual approval:** after Build and before commit, the Owner reviews the screenshots and approves. Passing tests alone do not approve the UI.

## Boundaries & Constraints

**Always:**
- Requests are same-origin `fetch` calls with the default cookie handling, `cache: "no-store"`, and responses validated with `@portfolio/contracts` schemas. Every non-GET request carries `CSRF_HEADER`, imported, never copied as a literal, including the bodyless sign-out.
- The session lives only in the HttpOnly cookie and in React memory. Nothing goes into `localStorage`, `sessionStorage` or a readable cookie, and there is no second auth system.
- Until `get-session` confirms an Owner session, the page shows only a neutral loading status: no nav, no list and no Owner request. The exported HTML contains no protected data.
- A 401 on an Owner request is reported to the page, never handled by a global unmount. The list falls back to the gate. 8.3's editor can keep its content and show its banner instead. The initial gate is the only global one.
- Copy: the EXPERIENCE.md CMS strings verbatim. Strings the spec lacks (network or service failure, list load failure, "Not edited since publishing", "Untitled project") are Draft copy for the Owner's visual review. Dark only, English only.
- Visual design follows the DESIGN.md CMS register: Fira Sans `body`, `heading-section` H1, Martian Mono only for metadata, `sm`/`md` chamfers, token colours, M0 motion. It is calm and coherent, with no generic SaaS styling or decoration.
- Sign-in uses `autocomplete` `username` / `current-password` / `one-time-code`, paste works everywhere, there is one code input at a time, and the email is kept across steps and failures.
- The API stays fail-closed. No route policy, CSRF rule, header or limiter is relaxed. The public site's CSP (`tooling/site-release`) and bundle isolation are untouched.
- Tests use the real API, real PostgreSQL, production's `AUTH_RATE_LIMIT`, the two-factor lockout and TOTP replay claims. The only browser-side interception is an aborted request for the network-error case.

**Never:**
- Project editor, unsaved-changes handling, Preview, Publish, Discard, create, backups, enrolment or recovery screens.
- Placeholder features, dead links or needless disabled controls.
- Real portfolio content (wait for 11.7). Build never touches the staging Owner account or its factors.
- New dependencies outside the lockfile, a UI library, `unsafe-inline` or wildcard routes.
- CMS code in `apps/site` or `packages/public-ui`.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Session unknown | `get-session` pending | Loading status only | — |
| Signed out, any CMS URL | `get-session` → `null` | Sign-in gate at the same URL (path + query kept); no Owner request | — |
| Password ok | `200 {twoFactorRequired}` | Code step; email kept; focus on the code input; "Use a backup code" toggles the input's label, format and autocomplete | — |
| Code ok (TOTP or backup) | `200 {signedIn}` | `get-session` again, then the requested URL renders (`/` → `/projects/`) | — |
| Auth refused | 401 from a sign-in or verify request | "Sign-in failed. Check your details and try again." as `role="alert"`; the code step also offers [Start again] (back to the password step, email kept) | Never says which factor failed |
| Throttled or locked | 429 + `Retry-After` N | N < 60: "Too many attempts. You can try again in N seconds."; else "…after HH:MM", from arrival time + N, rounded up to the minute | No auto-retry; the button stays usable; an early try gets a fresh 429 and a fresh time; missing or invalid header → "Too many attempts. Try again later." |
| Network or service failure | fetch rejects, 5xx, or an invalid body | "Could not reach the CMS. Check your connection and try again." (distinct from auth failure) | Entered email kept |
| Badly formatted code | Fails the contracts regex after normalizing | Field error "Enter the 6-digit code" / "Enter a backup code like abcde-fghij"; nothing sent | — |
| Sign out | `POST /api/auth/sign-out`, no body | Gate shown; focus on the sign-in H1 | Failure → "Could not sign out. Try again." and the session is kept |
| List | `200 {items}` | Table with Title, State chip, Last saved (`<time>`, local); stacked labelled rows below 720 px | No title → "Untitled project"; `savedAt: null` → "Not edited since publishing" |
| List empty | `items: []` | "No projects yet." | — |
| List 401 | Session expired | Sign-in gate in place | — |
| List network/5xx | — | "Could not load projects." + [Try again] (alert) | — |

</frozen-after-approval>

## Code Map

- `apps/api/src/adapters/http/cms-static.ts` -- loads the export into memory, one route per file. Extend `CmsFile` with the inline-script hashes of each HTML file. Keep the refusals and the exact-route model.
- `apps/api/src/adapters/http/security-headers.ts` -- the root `onSend` hook overwrites the headers. The CSP becomes the full policy, with per-route hashes from route config (no handler-chosen header).
- `tooling/site-release/csp.mjs` -- reference for the hash policy and the inline-script rules. Port the logic; never import `tooling/` from `apps/api`.
- `apps/api/src/adapters/http/auth-routes.ts`, `csrf.ts`, `projects.ts` -- existing contracts. No backend capability is missing.
- `packages/contracts/src/{auth,content-item,problem}.ts` -- `CSRF_HEADER`, `sessionResponseSchema`, the auth schemas, `projectListSchema`, `contentItemIdSchema`, `problemDocumentSchema`. `visibility.ts` is the precedent: explanation copy stays in the CMS.
- `apps/api/src/testing/test-app.ts` -- `buildTestApp`: add `origin`, `cms` and `rateLimit` passthrough (defaults unchanged). `owner-fixture.ts`: `adminHandle`, `ScriptedIo`, enrolment, backup codes. `lifecycle-seed.ts`, `totp.ts` (`codeFromUri`).
- `apps/api/src/adapters/db/test-harness.ts` -- `setup`, `createTestDatabase`. No vitest import, so it can be reused.
- `apps/api/package.json` `imports` -- add `"e2e": "./e2e-dist/*"` before `default`. `src/testing/isolation.test.ts` stays green.
- `playwright.config.ts`, `e2e/cms/pages.spec.ts`, `e2e/support/{axe,csp,page-health}.ts`; `e2e/support/static-dir.mjs` (CMS-only: removed).
- `.github/workflows/ci.yml` e2e job, `tooling/ci-scope.mjs` (+ tests), `tooling/ci-workflow-wiring.test.mjs`.
- `apps/site/app/brand-fonts.ts` + `fonts/` -- the font pattern. `packages/public-ui/tokens/tokens.css` (`--color-dark-*`), `breakpoints.scss`.

## Tasks & Acceptance

**Execution:**
- [x] `apps/api/src/adapters/http/cms-static.ts`, `security-headers.ts` (+ unit tests) -- compute SHA-256 hashes of the inline scripts at load. Send one policy to every API response: `default-src 'self'; script-src 'self' ‹that file's hashes›; style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`.
- [x] `apps/api/src/testing/test-app.ts`, new `src/testing/e2e-server.ts`, `tsconfig.e2e.json`, `package.json` (`build:e2e`, `e2e` condition), `.gitignore` (`e2e-dist/`) -- a test-only server with flags `--port`, `--origin` and `--seed all|empty`:
  - its own `pf_test_*` database, migrated;
  - an enrolled Owner;
  - with `all`, one item per Content State (Draft through the public test route; the others through `lifecycle-seed`);
  - the CMS from `apps/cms/out`, with `AUTH_RATE_LIMIT` and `trustProxyHops: 1`;
  - `/__test/e2e/` probes: a TOTP code for the current step, and the next backup code, each handed out once;
  - on SIGTERM, the database is dropped.
- [x] `apps/cms/app/{layout,page,globals.css}`, `app/projects/page.tsx`, `app/fonts/*` -- the Dark document, the Fira Sans 400/600 and Martian Mono faces (copied, with licence README), `/` → `/projects/` after sign-in, titles "‹Page› – Portfolio CMS".
- [x] `apps/cms/lib/{api,session,content-states,retry-time,otp-input}.ts(x)` (+ unit tests) -- a typed fetch result (`ok`, `unauthenticated`, `rate_limited{retryAfter}`, `unavailable`), the CSRF header on non-GET requests, the session context with page-level 401 handling, a `Record<ContentState, {label, explanation}>`, retry formatting (never earlier, no off-by-one at 59/60 s), code normalization.
- [x] `apps/cms/components/{auth-gate,sign-in-form,cms-shell,project-list,state-chip,state-explainer}/` (`*.tsx` + `*.module.scss`, `clsx`) -- per DESIGN.md: skip link, `nav` "CMS" with Projects (`aria-current`) and Sign out, one H1, the 2-item mobile top bar.
- [x] `apps/cms/package.json` -- add the workspace's pinned `sass` 1.106.1 and `clsx` 2.1.1 (already in the lockfile; installed during Build).
- [x] `playwright.config.ts`, `e2e/cms/*.spec.ts`, `e2e/support/cms.ts`, remove `static-dir.mjs` -- two web servers:
  - `cms` at `http://localhost:3101`, seed `all`;
  - `cms-empty` at `http://localhost:3102`, seed `empty`;
  - graceful SIGTERM shutdown, and each origin equal to its own `AUTH_ORIGIN`;
  - each test sets its own `X-Forwarded-For` (its own limiter key);
  - a setup project signs in once with a backup code and saves the shared storage state.
- [x] `.github/workflows/ci.yml`, `tooling/ci-scope.mjs`, `ci-scope.test.mjs`, `ci-workflow-wiring.test.mjs` -- the PostgreSQL 18 service (digest-pinned image) and `TEST_DATABASE_ADMIN_URL` for the chromium e2e job only. Changes under `apps/api/` also run the CMS browser tests.
- [x] `README.md`, `docs/staging-checklist.md` -- local CMS run and e2e prerequisites. A pending staging row for the Owner: sign-in with TOTP and with a backup code, sign-out, the list, and CSP with zero violations on the real origin.

**Acceptance Criteria:**
- Given a signed-out visit to `/projects/?x=1`, when the Owner signs in with password + TOTP (and, in another test, password + backup code), then `/projects/?x=1` renders the list, and no `/api/projects` request was made before sign-in.
- Given a wrong password or code, then the generic message shows. Given an aborted auth request, then the network message shows instead. Given four rapid wrong-password attempts from one client, then the throttled message states a time no earlier than `Retry-After` allows.
- Given a signed-in Owner, when they activate Sign out, then the gate shows and a reload stays signed out.
- Given the seeded items, then each row shows its Content State. Given the explainer, then it lists the four states with their explanations. Given the empty server, then "No projects yet." shows.
- Given every flow above, on the production export, then no CSP violation is recorded: load, hydration, client navigation `/` → `/projects/`, sign-in, sign-out, list reload.
- Given each page and state, then axe reports no serious or critical violation. At 320 px nothing scrolls horizontally.
- Given `pnpm check:bundle` and the site e2e projects on three engines, then both pass unchanged.

## Design Notes

- **Content-state explanations:** Draft, Pending Changes and Unpublished use the EXPERIENCE.md text verbatim. Published reads only "Your saved version is the published version." until 9.12 adds the status beside it (D4 d).
- **Code input:** a hidden `username` field holds the kept email so password managers pair the code step. Spaces are dropped; a 10-character backup code gets its hyphen.
- **Determinism:** each run gets fresh databases.
  - TOTP is used once per run: one code from the probe, at most ±1 step from verification, which the API accepts. Replay claims cannot collide.
  - The probe hands out each backup code once, about 3 per run, so parallel tests never share one.
  - At most 2 wrong codes per run, far below the 10-failure lockout.
  - The throttle test uses its own limiter key.

## Verification

**Commands:**
- `pnpm --filter @portfolio/cms build && pnpm exec playwright test --project=cms-chromium` (Docker PostgreSQL 18, `TEST_DATABASE_ADMIN_URL`) -- expected: pass while iterating
- The CLAUDE.md full gate, in CI order, with `test:integration` on PostgreSQL 18 and 17 -- expected: every step passes

**Manual checks:**
- One Chromium launch at 1280×800 and 360×740, plus a 320 px reflow shot. Screenshots: password step, TOTP step, backup-code step, generic error, network error, throttled, the list with four states and the explainer open, the stacked list, the empty list. Shown to the Owner from the shipped build for visual approval before any commit (D7).

## Implementation Notes

Built 2026-12-14; uncommitted, awaiting the Owner's visual approval (D7) before any commit.

- **CSP:** `cms-static.ts` hashes each HTML file's inline scripts at load (ported from `csp.mjs`) into `CmsFile.scriptHashes`, declared as route `config.scriptHashes`; `security-headers.ts` sends one policy everywhere (`contentSecurityPolicy`, which refuses anything but a `sha256-` source), hashless off the CMS HTML routes. The pre-routing and raw-500 paths keep `SECURITY_HEADERS` (hashless).
- **Zod and `eval`:** contracts' object schemas probe `new Function` when built, which the CSP reports even though Zod catches it. Fix: `packages/contracts/src/zod-config.ts` (`z.config({ jitless: true })`), exported as `@portfolio/contracts/jitless` and imported by `apps/cms/instrumentation-client.ts`, which Next runs before the app code. Not imported from contracts' `index.ts`: that side-effect import made Turbopack's analyzer crash on `apps/site` (`pnpm check:bundle`, Next 16.4.5, reproducible).
- **Test server:** `apps/api/src/testing/e2e-server.ts` (flags `--port`, `--origin`, `--cms`, `--seed`; `--cms` added so the API never reads a frontend path by literal), `tsconfig.e2e.json` → `e2e-dist/`, `"e2e": "./e2e-dist/*"` condition. Roles setup retries (two servers start at once). The TOTP probe never hands out the enrolment's claimed code (offset 0, else +1); a second TOTP in one step is refused (409), so `--repeat-each` fails the TOTP test by design.
- **`buildTestApp`:** `origin`, `cms` and `extraProbes` options; defaults unchanged. `rateLimit` already existed.
- **Fonts:** the CMS also loads Fira Sans Extra Condensed 800, because `heading-section` (the H1) is that face; four files copied byte-identical with `apps/cms/app/fonts/README.md`.
- **Routine choices:** Sass `@use "@portfolio/public-ui/breakpoints.scss"` (resolves under Turbopack); the CMS restates two geometry mixins in `apps/cms/styles/_cms.scss`; the public `SkipLink` is reused; non-focusable chips use a clipped real border (dashed for Unpublished), buttons and inputs the pseudo-element frame so focus rings are never clipped; list titles are plain text until 8.3's editor; dates `en-GB` local, 24-hour.
- **New copy, approved by the Owner at the visual review (2026-12-14):** "Loading…", "Loading projects…", "Could not reach the CMS. Check your connection and try again.", "Could not load projects.", "No projects yet.", "Untitled project", "Not edited since publishing", "Could not sign out. Try again.", "Too many attempts. You can try again in N second(s)." / "Try again later.", "Signing in as ‹email›", field labels and hints ("Authenticator code" – "The 6-digit code from your authenticator app."; "Backup code" – "One of your backup codes, like abcde-fghij. Each works once."), "Enter your email", "Enter your password", buttons "Verify code", "Use an authenticator code", "Try again".
- **CI:** e2e job skips only docs-only; a backend PR runs the Chromium job (Firefox/WebKit skip every step via `SKIP_ENGINE`); PostgreSQL 18 service and `TEST_DATABASE_ADMIN_URL` only on Chromium (empty `image` starts no service, per GitHub's workflow syntax); Chromium builds `build:e2e`. The old "browser tests off the API" tripwire is replaced by one asserting the new mapping; the `tracked()` helper skips files deleted in the working tree.
- **Also changed:** `.dockerignore` allows `apps/cms/{components,lib,styles}/` and `instrumentation-client.ts` (image build checked locally); `apps/site/build-tests/public-bundle.test.ts` now expects any `apps/cms/` module (the first one named is now a CSS module; the importer chain still names the page); vitest includes `apps/cms/lib/**/*.test.ts`.
- **Matrix audit, "Session unknown":** `e2e/cms/exported-html.spec.ts` fetches the exported HTML of `/` and `/projects/` with `request.get` (no interception) and asserts the neutral "Loading…" status and no CMS nav, table, form or Sign out in the markup.
- **Matrix audit, "Sign out failure":** `e2e/cms/sign-out.spec.ts` adds a test with its own backup-code session that aborts `**/api/auth/sign-out` (the aborted-request kind of interception, for sign-out's network failure) and asserts the alert in `main`, the nav and table kept, and a reload still signed in. Backup codes per run: the seeded server uses 4 of its 10 (setup, backup sign-in, two sign-out tests; 6 left), the empty server 1 (9 left).
- **Matrix audit, "List 401":** the list loading moved to `apps/cms/lib/projects.ts` (`fetchList`, returning the list state or `"expired"`), still called by `ProjectList`; `lib/projects.test.ts` stubs `fetch`: 401 → `"expired"`, valid 200 → loaded items, 5xx, invalid body or a rejected fetch → failed. The page's reaction (`signedOut("expired")` → the gate) is not driven in a browser, which would need a server hook the plan rules out.
- **Review fix, staging row:** the "CMS sign-in on the real origin" row is filed under M3 (8.1 opens M3, simplification-proposal §5), not M2.
- **Review fix, failure states in the browser:** axe now runs on the network-error and sign-out-failure alerts; new Chromium tests abort `**/api/auth/get-session` (gate unavailable) and `**/api/projects` (list failure, shared session) and check the alert in `main`, [Try again], recovery once the abort is removed, and axe. These are aborted requests for network-error cases only.
- **Review fix, README:** only the `@portfolio/contracts/jitless` entry turns Zod's JIT off, and only `apps/cms/instrumentation-client.ts` imports it; the specs' only interception is aborted requests for network-error cases.
- **Review fix, `test:e2e`:** the root script runs `pnpm --filter @portfolio/api build:e2e` before `playwright test`, so a local run never tests a stale compiled server (README e2e prerequisites updated; ci-scope tripwire follows). CLAUDE.md left to the Owner.
- **Review fix, blank titles:** `rowTitle` moved to `lib/projects.ts` and falls back to "Untitled project" for a whitespace-only English title (unit-tested).
- **Review fix, AuthGate retry:** the unavailable alert is keyed on completed retries (a repeated failure is announced again), a retry in flight ignores further clicks, and a gate that appears after a retry takes focus on its heading.
- **Review fix, session tests:** `readSession` takes an optional fetch, and the sign-out mapping is `signOutEnded` / `requestSignOut` (200 and 401 end the session, anything else keeps it), called by the hook; `lib/session.test.ts` covers both with a stubbed fetch.
- **Review fix, backup-code sign-in test:** it now also asserts the list renders and that no `/api/projects` request precedes the backup-code verification. Backup codes per run: unchanged, the seeded server 4 of 10 (6 left), the empty server 1 of 10 (9 left).
- **Owner visual-polish pass (2026-12-14):** desktop sign-in plate placed a little above the centre (2:3 flex spacers from bp-medium; they collapse on short windows, so nothing clips); below bp-medium the actions are full width and stacked; Start again is a tertiary underlined text button (44px target) under Verify code (primary) and the method switch (secondary); the stacked list puts every label above its value. Screenshots in `~/Desktop/story-8-1-visual-review-v2/` (1280, 360, 320 and two short viewports). CLAUDE.md "Local verification" now documents `build:e2e` and `TEST_DATABASE_ADMIN_URL` for the CMS browser tests (triage row 4b, done at the Owner's request); the focus-management requirement is recorded on 8.3's `tickets.toml` entry (`notes`). Verified on the polished tree: `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (1977), the CMS build and `cms-chromium` on PostgreSQL 18 (20 passed, axe, reflow and CSP included); the site was not touched.

### Verification (final tree, after review fixes, 2026-12-14)

- Full CLAUDE.md gate in CI order, one run: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (61 files, 1977 tests), `test:integration` on PostgreSQL 18 and on 17 (19 files, 591 tests each), `test:build`, `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory), `check:bundle`, `test:e2e` (builds the test server; all three engines, CMS on PostgreSQL 18: 294 passed). Every step passes; no `pf_test_*` database left behind.
- `docker build` (before the review fixes; they add no Dockerfile or `.dockerignore` change, and new CMS files sit in allowlisted directories): image builds; `/app/cms/projects/index.html` present.
- Screenshots for D7 (real Chromium, production export on the API's test server and real PostgreSQL), 1280×800 and 360×740 plus a 320px list reflow, in `~/Desktop/story-8-1-visual-review/` (21 files): password, TOTP and backup-code steps, auth failure on both steps, network error, throttled, the list with every Content State (explainer closed and open), the empty list.

### Owner visual approval (D7)

- 2026-12-14: the Owner reviewed both screenshot sets (`~/Desktop/story-8-1-visual-review/`, 21 shots; `~/Desktop/story-8-1-visual-review-v2/`, 32 shots after the polish pass) and completed an interactive review of the local CMS (production API composition root on a disposable local PostgreSQL 18 database, synthetic Owner and Projects; no staging data or factors). Functionality, visual quality and responsive layouts approved; D7 satisfied; no further visual changes requested.
- Status stays `built`. Still pending before `done`: the GitHub CI run on the PR, the Owner's merge approval, and the real-origin staging row "CMS sign-in on the real origin" in `docs/staging-checklist.md`.

### Merge and staging verification (2026-12-14)

- Merged as 9b34213 (PR #52, merge commit, pinned to the approved head a394eed; 7becf07 is the 7.4 closure). The PR run 49386144077 passed all 10 checks. Integration (PostgreSQL 18) passed on one re-run of the failed job, after a suspected pre-existing flake the Owner accepted (`deferred-work.md`).
- `main` run 49388021017 passed all 16 jobs: Staging image (API with the new CMS export), migrate (no new migration), deploy, Deploy site (build and verify, deploy), and Staging smoke. The merged branch is deleted locally and on the remote.
- Credential-free checks of `https://portfolio-api-staging-aivrhau2va-ey.a.run.app`: `/api/health` returns ok. `/` and `/projects/` return 200 with the full CSP (6 per-file `sha256-` script hashes, no `unsafe-*`, `frame-ancestors 'none'`), and their HTML holds only the loading status (no CMS nav, no table). Signed out, `get-session` returns `null`.
- Real-origin check (Owner, 2026-12-14, revision `portfolio-api-staging-00007-h6z`): passed as reported. Authentication, navigation, session persistence, the Project list and sign-out all work. The backup-code sign-in was not run (it would spend a real backup code), and a console CSP observation was not separately recorded; see `docs/staging-checklist.md`, "CMS sign-in on the real origin". Status stays `built` until the Owner approves `done`.

### Follow-up after the staging review (2026-12-14, Owner request; branch `story/8-1-loading-indicator-and-admin-link`)

- **Delayed session-loading indicator** (`apps/cms/components/session-loading/`):
  - The gate's loading state and the `/` redirect render a centred, compact indicator that ships unrevealed (opacity 0) in the exported HTML.
  - It fades in (160 ms opacity, none under `prefers-reduced-motion`) only if the check is still pending 200 ms after mount; the timer is cleared on unmount.
  - The resolved page replaces it at once. `role="status"` "Loading…" is unchanged, and so is the network-error state.
  - It departs from DESIGN.md's CMS M0 rule at the Owner's request: one motion-lint ALLOWLIST entry, and the allowlist test pins it.
  - New `e2e/cms/session-loading.spec.ts`:
    - fast signed-out and signed-in: never revealed;
    - slow signed-out, signed-in and failure: revealed, then the resolved page;
    - reduced motion.
  - The slow cases hold the real `get-session` and then continue or abort it; no faked response.
- **Test-isolation fix:** the seeded server's backup-code sign-ins raced (the API answers a concurrent backup-code verification for one Owner with 409 at its compare-and-swap, shown as "Could not reach the CMS"). The backup-code sign-in test moved into `sign-out.spec.ts`, which runs serially. No retry was added, and the API is unchanged.
- **Footer Admin link** (`packages/public-ui` SiteFooter, `apps/site/app/cms-link.ts`):
  - An understated, ordinary `<a target="_blank" rel="noopener noreferrer">` after the contact group, with a visually hidden "(opens in a new tab)".
  - Copy for Owner review: EN "Admin", UK "Адмін", "(відкривається в новій вкладці)".
  - Its URL comes from the build-time `SITE_CMS_URL` (https, or http only on loopback; malformed fails the build; unset means no link). `deploy-site` derives it from the environment's checked `SITE_EXPORT_URL`, so there is no hostname in code. The fixture build uses `https://cms.example.test/`.
  - No CMS code, request or session state reaches the public bundle. It departs from EXPERIENCE.md "Links: same tab everywhere" at the Owner's request.
- **Verification:** CI-order gate without `test:integration` (no `apps/api` change):
  - unit: 1987 passed;
  - build regression: 9 passed;
  - `check:bundle`, `lint:motion`, tokens, workflows, audit: pass;
  - `test:e2e` on three engines, CMS on PostgreSQL 18: 303 passed;
  - the CMS suite alone: 26 passed in three consecutive runs;
  - site release dry run: 178 internal links, safety scan, axe/status/CSP on 12 pages.
- **Screenshots:** `~/Desktop/story-8-1-followup-visual-review/` (14).
- **Owner approval (2026-12-14):** the visual and interactive local review was approved. Both improvements are accepted, including the Ukrainian copy, the motion and new-tab exceptions, and the backup-code race fix.

## Closure (2026-12-14)

`done`, with the Owner's conditional approval: every required check passed.
- **Story:** PR #52, merged as 9b34213 and deployed by `main` run 49388021017 (`portfolio-api-staging-00007-h6z`).
- **Follow-ups:** PR #53, merged as 00293f8, pinned to the approved head 4df70bc. All 10 PR checks passed. `main` run 49397387478 passed all 16 jobs after one Owner-approved re-run of Integration (PostgreSQL 18), a suspected flaky test (`deferred-work.md`). The run deployed `portfolio-api-staging-00008-w8c`, and the site's build-and-verify and deploy passed.
- **Observed directly on staging after the follow-up deploy** (credential-free):
  - `/api/health` returns ok;
  - `/` and `/projects/` return 200 with the full CSP (6 `sha256-` script hashes, no `unsafe-*`);
  - their HTML holds only the loading status, unrevealed (`data-session-loading="pending"`), with no CMS nav;
  - signed out, `get-session` returns `null`.
- **Owner-reported on staging** (revision 00007-h6z): sign-in with password and authenticator code, navigation, a session surviving a reload, the Project list, and sign-out.
- **Not observed on staging:**
  - the backup-code sign-in, skipped with the Owner's approval;
  - a console check that no CSP errors occur while signed in;
  - the rendered Admin link. The staging site is behind Cloudflare Access; `deploy-site` built it with `SITE_CMS_URL` taken from `SITE_EXPORT_URL`, whose origin is the staging CMS origin.
- **Covered by local and CI browser tests:** the backup-code path, zero CSP violations across the signed-in flows, the Admin link, and the loading-indicator timing.
- **Branches:** both merged branches are deleted locally and on the remote.

## Plan Change Log

## Review Triage Log

Quick lens, iteration 0 (2026-12-14):

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | `docs/staging-checklist.md` new row filed under M2 | medium | simplification-proposal §5: 8.1 opens M3; an M2 row is never re-checked | patch |
| 2 | axe not run on the network-error, sign-out-failure, gate-unavailable and list-failure states; the last two never render in a browser | medium | sign-in.spec "aborted request", sign-out.spec failure test have no axe call; no spec reaches AuthGate "unavailable" or ProjectList "failed" | patch |
| 3 | README: Zod JIT sentence names the main entry; "the suite's one interception" stale | low | README l.133 vs `zod-config.ts` (only `./jitless`); sign-out.spec now aborts too | patch |
| 4a | Stale `apps/api/e2e-dist` runs silently after API edits | medium | playwright.config only checks the file exists; root `test:e2e` never runs `build:e2e` | patch |
| 4b | CLAUDE.md "Local verification" gate lacks `build:e2e` and `TEST_DATABASE_ADMIN_URL` | medium | playwright.config refuses to load without both | defer (agent-context file) |
| 5 | Whitespace-only title renders a blank row header | low | contracts `project.test.ts` l.126: `{ en: "   " }` passes `save`; `rowTitle` only checks presence | patch |
| 6 | AuthGate "unavailable" retry: no re-announce, no busy guard, focus lost when the retry finds the Owner signed out | medium | alert has no changing key (SignInForm/CmsShell do); `readSession` returns cause `initial`, so the heading takes no focus | patch |
| 7 | `justSignedIn` never cleared; every later PageHeading mount would take focus | low | latent: one page uses PageHeading and same-route nav does not remount; fix adds context surface | reject (note for 8.3) |
| 8 | `/` title reads "Projects" while `get-session` is pending | low | cosmetic, sub-second, no announced change | reject |
| 9 | No unit tests for `session.tsx` mappings (plan task "+ unit tests") | low | no `session.test.ts`; 401-on-sign-out → signed out untested | patch |
| 10 | Backup-code sign-in test skips the list and the no-early-`/api/projects` checks of AC 1 | low | only the TOTP test asserts them | patch |
