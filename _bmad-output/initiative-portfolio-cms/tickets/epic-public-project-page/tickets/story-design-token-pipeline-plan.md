---
title: 'Design token pipeline'
type: 'feature'
ticket: '2'
created: '2026-11-09'
status: 'done'
baseline_revision: '26652a2b4048fa2641e0be5837c0593e242db8d1'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 1
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** No design values exist in code yet, so the public-ui stories that follow (6.4 onwards) would hard-code values that drift from DESIGN.md (R6, R13, AD-17 FE-2).

**Approach:** Add a hand-edited `packages/public-ui/tokens/tokens.json`, reconciled with DESIGN.md's frontmatter token sections. One dependency-light Node script (`tooling/tokens.mjs`) generates the committed `tokens.css` (Dark palette plus role mapping under `data-theme`) and `tokens.ts`, and checks three things: that the generated files are current (blocking), that no SCSS variable reuses a token name (blocking), and DESIGN.md drift against `reconciledWith` (warning only). All three run in a dedicated `tokens` CI job.

## Owner Decisions (2026-11-09)

1. **Breakpoints (1a):** `_breakpoints.scss` is generated from `tokens.json` (`spacing.bp-*`) as a third generated artifact. It has the same deterministic generation and stale-file check as `tokens.css` and `tokens.ts`, and the breakpoints are not emitted as custom properties.
2. **SCSS proof now (2a):** add a pinned `sass` to apps/site and prove that Next.js 16 compiles an SCSS Module consuming the shared tokens. Use the existing scaffold page (`apps/site/app/page.tsx` with a `page.module.scss`), not a new unused placeholder. Import across packages only by workspace package name through `@portfolio/public-ui` `exports`, never by relative paths across package boundaries. If package resolution fails, fix it in configuration that keeps package-name imports (for example `sassOptions`), or stop and report.
3. **Font stacks (3a):** `fontStacks` with `display`, `text` and `mono`, each the DESIGN.md family followed by suitable system fallbacks. Typography roles reference them through `var(--font-*)`, so Story 6.10 can put the self-hosted families in front of the stacks without renaming any role token.
4. **Generated SCSS is excluded** from the hand-written SCSS duplicate scan.
5. **Reconcile never hides a mismatch:** `tokens:reconcile` updates only the section hashes. The per-token value comparison runs independently of the hashes, so a DESIGN.md ≠ `tokens.json` value keeps warning until the values match or an explicit `divergences` entry with a reason is recorded.
6. Plan length accepted; the story stays a single implementation unit.
7. **DESIGN.md-only tokens warn too (2026-11-09, review loop 1):** drift also walks DESIGN.md's compared sections and warns for each path missing from `tokens.json`, independently of the hashes, so reconcile cannot hide it. Out-of-scope rules live in code: `light-*` keys, typography `note`, and the `effects` section. The 5 Launch effect colours are recorded as `divergences` entries with a reason. Only a divergence with a non-empty `reason` suppresses a warning. The fix is patched in place, with no revert.

## Boundaries & Constraints

**Always:**
- `tokens.json` is the only place a design value is written. Generated files carry a "generated, do not edit" header and are byte-for-byte reproducible: no timestamps, and output order follows the order in `tokens.json`.
- MVP scope per EXPERIENCE.md: Dark colour roles, typography, spacing, chamfer, borderWidth and rounded. Keys mirror the DESIGN.md frontmatter (`colors.dark-surface`, `spacing.4`) so drift can be compared by path.
- Each colour exists twice in `tokens.css`: as a fixed palette value (`--color-dark-surface`, which never follows the theme) and as a role (`--color-surface: var(--color-dark-surface)`) under `:root, [data-theme="dark"]`, together with `color-scheme: dark`. Keys with a theme prefix in `borderWidth` (`dark-frame`) map to a role the same way.
- Drift never fails a build: it prints GitHub `::warning` annotations and exits 0.
- The script uses only Node built-ins plus the existing root `yaml` devDependency. The new CI job meets `pnpm check:workflows`: SHA-pinned actions, no cache, no artifacts.

**Never:**
- No Light values, no `[data-theme="light"]` block, no theme switch or pre-paint script (epic 17, 6.3); no effects; no header or Homepage components (6.4); no fonts (6.10).
- No token framework (Style Dictionary or similar), no Stylelint, no edits to DESIGN.md or EXPERIENCE.md.
- No hand-edits to generated files, and no token value duplicated between CSS custom properties and SCSS variables.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Current | committed files equal fresh generation | `tokens:check` exits 0 | — |
| Stale | `tokens.json` edited, not regenerated | exits 1, names each stale or missing file, suggests `pnpm tokens` | — |
| Invalid source | bad hex, non-string value, divergence without `reason`, two paths producing one CSS name | generation refuses with the offending path | exit 1 |
| SCSS duplicate | `$color-surface` or `$color_surface` in a hand-written `.scss` | exits 1 with `file:line` and the token name | comments ignored; generated partial skipped |
| Drift: section | DESIGN.md `colors` changed since reconcile | warning names the changed section(s) | exit 0 |
| Drift: value | `colors.dark-ink` differs between DESIGN.md and tokens.json, not in `divergences` | warning names the path and both values | listed divergence → no value warning |
| Drift: DESIGN.md-only path | `colors.dark-rail` in DESIGN.md, absent from tokens.json, not in `divergences` (also after reconcile) | warning names the path and the DESIGN.md value | `light-*`, typography `note`, `effects` and listed divergences → no warning; exit 0 |
| Drift: source unreadable | DESIGN.md missing or frontmatter unparsable | one warning saying the source cannot be read | exit 0 |
| Reconcile | `pnpm tokens:reconcile` | rewrites only the `reconciledWith` hashes; output is Prettier-stable | — |
| Reconcile with mismatch | values differ, hashes reconciled, no divergence | section warning gone; value warning for that path remains | exit 0 |
| Generated partial | `_breakpoints.scss` defines `$bp-*` | not scanned for duplicates | — |

</frozen-after-approval>

## Code Map

- `_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md:1-807` -- YAML frontmatter is the reconciliation source. Token sections: `colors`, `typography`, `rounded`, `chamfer`, `borderWidth`, `spacing`, `effects`. Excluded: `components` (component specs) and the metadata keys. The 26 `dark-*` colours are 21 roles plus 5 Launch-only effect colours (`dark-lit-edge`, `dark-lit-glow`, `dark-grid`, `dark-slab`, `dark-wash`), which stay out of `tokens.json`. Parses cleanly with `yaml.parse` (verified).
- `tooling/check-workflows.mjs` and `.test.mjs` -- pattern to reuse: pure exported functions plus a thin CLI, `yaml` import, and Vitest with temporary directories.
- `vitest.config.mts` -- already includes `tooling/**/*.test.mjs`; no change.
- `packages/public-ui/package.json`, `tsconfig.json` (`include: ["src"]`), `src/index.ts` (placeholder) -- need the tokens exports and include.
- `apps/site/app/layout.tsx`, `page.tsx` -- placeholder; `next.config.ts` already sets `transpilePackages: ["@portfolio/public-ui"]`.
- `.github/workflows/ci.yml` -- jobs `checks` and `secret-scan`; copy the setup steps (checkout, setup-node, pnpm 12.18.0, frozen install) as they are.
- `.prettierignore` -- has a "generated files" section; `eslint.config.mjs` -- leave unchanged (generated TS must lint clean).
- `README.md` -- command table; `docs/contribution-log.md` -- LR-2 entries.

## Tasks & Acceptance

**Execution:**
- [x] `tooling/tokens.mjs` -- `loadTokens`/`validate`, `generate()` returning `{path: content}`, `checkGenerated`, `findScssDuplicates`, `designDrift`, `reconcile`, and a CLI (`generate | check | drift | reconcile`) -- one small, testable script
- [x] `packages/public-ui/tokens/tokens.json` -- MVP values transcribed from DESIGN.md (no `note` fields), `fontStacks` (decision 3), `divergences` (the 5 Launch effect colours, Decision 7), `reconciledWith` filled by `reconcile` -- single source
- [x] `packages/public-ui/tokens/{tokens.css,tokens.ts,_breakpoints.scss}` -- generated with `pnpm tokens` and committed; never hand-edited
- [x] `package.json` -- scripts `tokens`, `tokens:check`, `tokens:drift`, `tokens:reconcile`
- [x] `packages/public-ui/package.json`, `tsconfig.json`, `src/index.ts` -- exports `./tokens.css`, `./tokens` and `./breakpoints.scss`; include `tokens`; re-export `tokens`
- [x] `apps/site/app/layout.tsx`, `page.tsx`, new `page.module.scss`, `package.json` -- import `@portfolio/public-ui/tokens.css` once in the layout; add a pinned `sass`; the scaffold page's module uses `var(--color-*)` and `@use "@portfolio/public-ui/breakpoints.scss"` (decision 2)
- [x] `.github/workflows/ci.yml` -- new `tokens` job: install, then `pnpm tokens:check` (blocking), then `pnpm tokens:drift` with `if: ${{ !cancelled() }}`
- [x] `tooling/tokens.test.mjs` -- one test per I/O matrix row, plus determinism (two runs identical), the Dark mapping under `data-theme`, and no Light output
- [x] `.prettierignore`, `README.md`, `docs/contribution-log.md` -- ignore the generated CSS, SCSS and TS; document the commands and the reconcile flow; log the decisions

**Acceptance Criteria:**
- Given a `tokens.json` edit without regeneration, when CI runs, then the `tokens` job fails and names the stale files (R13 AC1).
- Given a changed DESIGN.md token section, when CI runs, then the `tokens` job passes and shows a warning that names the section and any differing token path (R13 AC2).
- Given the committed `tokens.css`, when it is inspected or tested, then every Dark role is mapped under `:root, [data-theme="dark"]`. Given a hand-written SCSS variable with a token's name, when `tokens:check` runs, then it fails (R6 AC3).
- Given a clean checkout, when `pnpm build` runs, then apps/site builds with the tokens CSS imported and the scaffold page's SCSS Module compiled from package-name imports.

## Implementation Notes

Status: *done* (DoD item 9). The acceptance criteria are verified in CI on the PR and on `main`, the `bmad-build` review is complete (two loops), the story has no manual or external gates, no material blocker remains, and the Owner authorized completion on 2026-11-09. See Completion below.

- `tokens.json` was transcribed from DESIGN.md with a one-off script (not committed): the 21 Dark roles (the 5 Launch effect colours left out), 16 typography roles without `note`, `rounded`, `chamfer`, `borderWidth` without `light-frame`, and all 37 `spacing` entries in DESIGN.md order. `reconciledWith` was then filled by `pnpm tokens:reconcile`. `divergences` records the 5 Launch effect colours (Decision 7).
- `tokens.json` is read with `yaml.parseDocument(...).toJS({ mapAsMap: true })` after a strict `JSON.parse`. Plain objects reorder integer-like keys (`spacing.4` before `spacing.0.5`), which would break the file-order rule and make reconcile reorder the file.
- Typography `fontFamily` keeps the DESIGN.md family (drift-comparable); the generator resolves it to the `fontStacks` entry starting with that family and emits `var(--font-*)`. An unknown family is a validation error.
- **Decision 7 (review loop 1):** `designDrift` also walks DESIGN.md's compared sections (not `effects`, not `fontStacks`) and warns for each path missing from `tokens.json`, independently of the hashes, so reconcile cannot hide it. `light-*` top-level keys and typography `note` leaves are skipped. Only divergences with a non-empty `reason` are honoured. With the 5 effect-colour divergences, `pnpm tokens:drift` on the real repo still prints "No DESIGN.md drift."; without them it names exactly those 5 paths, so no other DESIGN.md-only path exists. Same pass: `/*` and `*/` rejected in values; `.sass` scanned as well as `.scss`; 5 tests added (30 in the file).
- The duplicate scan includes the generated `$bp-*` names (a hand-written `$bp-medium` is a duplicate too); the generated partial itself is skipped by path.
- `sass` 1.106.1; `@parcel/watcher` build script denied in `pnpm-workspace.yaml` `allowBuilds` (prebuilt binaries ship as optional dependencies). Turbopack resolved `@use "@portfolio/public-ui/breakpoints.scss"` through `exports` with no `sassOptions`. The built CSS contains `@media (min-width:720px)` from the module and the `:root, [data-theme="dark"]` role block.
- `main(command, root)` is exported so the CLI messages (stale names, `pnpm tokens` hint, `file:line`, `::warning`) are tested against temporary repositories.
- README: the "CI is advisory" line now says "the jobs" instead of "both jobs", since there are three.

**Verification run (2026-11-09, local, Node 26.13.0):**

- `pnpm tokens` twice: identical SHA-1 of all four files (deterministic). The generated files are new, so `git diff --exit-code` has nothing to compare until they are committed.
- `pnpm tokens:check` and `pnpm tokens:drift`: exit 0, "Token check passed.", "No DESIGN.md drift."
- Final run after review loop 2: `pnpm install --frozen-lockfile`, `pnpm test` (109 tests in 3 files, 30 of them in `tooling/tokens.test.mjs`, none skipped), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm check:workflows` and `pnpm build` all pass. The site build emits the SCSS Module as `@media (min-width:720px)` from `breakpoints.$bp-medium` (package-name `@use`) and the `:root,[data-theme=dark]` role block.
- After loop 1, on the real repo (backed up and restored byte for byte): `dark-ink` changed and `dark-rail` added in DESIGN.md → drift warned about the section, the value and the missing path; after `tokens:reconcile` the value and missing-path warnings remained and the section warning was gone; exit 0 throughout.
- Manual: `colors.dark-ink` changed to `#ebece9` in `tokens.json` → `tokens:check` exit 1 naming `tokens.css` and `tokens.ts` as stale; `tokens:drift` warned with the path and both values, exit 0. `dark-ink` changed to `#ffffff` in DESIGN.md → `tokens:drift` warned "section(s) changed …: colors" plus the value warning, exit 0. `$color_surface: red;` appended to `page.module.scss` → `tokens:check` exit 1 with `apps/site/app/page.module.scss:18`. All three edits reverted; `git diff` on DESIGN.md is empty and both commands pass again.
- CI on PR #4, run 42679929648, head `0a36ec649b50423c2548fdfa89e1db05fc253f34` (2026-11-09): `Checks` passed (frozen install, contracts build, env-file check, workflow check, format, lint, typecheck, test, build), `Secret scan` passed, and `Tokens` passed as its own check. In `Tokens`, `tokens:check` printed "Token check passed." and `tokens:drift` printed "No DESIGN.md drift." with 0 annotations. CI is advisory on this repository plan (README), so this is not branch protection.
- Owner approval (2026-11-09): the implementation, review results, acceptance-criteria verification and documented limitations were accepted, and PR #4 was approved for merge. Before commit, the Owner asked for one README clarification: component-specific layout values may be defined locally, while shared design-system values always come from the tokens.

**Completion (2026-11-09):** PR #4 was merged into `main` as merge commit `a4b8c6cc1dc785b532b5f35b8c7f656398a6f7fb` (`feat(public-ui): merge design token pipeline (#4)`), pinned to the verified head `c82a38a4c7258cab94bbecd3568aff3637f9fdfe`, with no checks bypassed. The final PR run `42681651333` on `c82a38a` passed `Checks`, `Secret scan` and `Tokens`. The post-merge `push` run on `main`, `42681902565`, passed all three jobs. All four story commits (`179056c`, `0a36ec6`, `a97259c`, `c82a38a`) are in `main`, and the branch tree equalled `main`; the branch was then deleted locally and on GitHub. Effort was not reported, so there is no `effort-log.md` row, which does not block `done`. Merge blocking stays **not verified**: CI is advisory on this repository plan.

## Plan Change Log

- **2026-11-09, review loop 1.** *Trigger:* triage finding 1, intent_gap: drift compared values only from tokens.json to DESIGN.md, so a DESIGN.md-only token was never named and was silenced by reconcile. *Amended:* Owner Decision 7 and a "Drift: DESIGN.md-only path" matrix row, both added by the Owner's decision. *Known-bad state avoided:* a reconciled DESIGN.md addition that never reaches code and never warns. *KEEP:* everything else in the implementation. The Owner chose to patch in place, not revert. The held patches (findings 2, 4, 5, 6) are applied in the same pass.

## Review Triage Log

Iteration 1, lens `quick` (2026-11-09). Finding 1 was an intent_gap, so the loopback halted for the Owner, who resolved it as Decision 7 and chose to patch in place without a revert. The Decision 7 fix and patches 2, 4, 5 and 6 were then applied in one pass.

| # | Finding | Verdict | Evidence | Route |
|---|---------|---------|----------|-------|
| 1 | `designDrift` compares values one way only (tokens.json → DESIGN.md); a token present only in DESIGN.md is never named, and after `tokens:reconcile` nothing warns | medium | Reproduced on the real repo: adding `colors.dark-rail` to DESIGN.md gave only "section(s) changed: colors" (no path); after reconcile, "No DESIGN.md drift". AC2 asks for "any differing token path". A reverse check has to skip the deliberate exclusions (`light-*`, the 5 Launch effect colours, typography `note`, `effects`), and the frozen intent does not say how those are recorded (code rule or `divergences`), so there is more than one valid design | intent_gap → Decision 7, applied |
| 2 | Drift honours a `divergences` entry that has no `reason` | low | Real in `tokens:drift` alone, since the set is built from every entry's `path`. In CI, `tokens:check` fails validation first, so the job still fails. The fix is a direct correction: honour only entries with a non-empty reason (Decision 5 wording) | patch, applied |
| 3 | A stale divergence (values match again) keeps suppressing future drift on that path | low | Real, but `divergences` is empty and the case is rare; the fix adds a new warning branch | rejected (low, unlikely, adds complexity) |
| 4 | `UNSAFE_VALUE` does not reject `/*`, so `"1px /* x"` comments out the rest of `tokens.css`; the contribution-log claim "a value cannot break out of its CSS declaration" overstates it | low | Confirmed from the regex `/[;{}<>\\\r\n]/`. Fix: also reject `/*` and `*/` and narrow the log wording. Checking that brackets and quotes balance is rejected (unlikely, adds a parser) | patch, applied |
| 5 | The SCSS duplicate scan reads only `.scss`, not `.sass` | low | Confirmed in `scssFiles` (`endsWith(".scss")`); no `.sass` files exist today. Fix is a direct one-pattern change | patch, applied |
| 6 | README says `tokens.css` holds "every value", but the breakpoints are deliberately not in it | low | Confirmed; one-word fix ("every value except the `bp-*` breakpoints") | patch, applied |

Iteration 2, lens `quick` (2026-11-09), on the patched tree. No intent_gap or bad_plan entry, so no further loopback.

| # | Finding | Verdict | Evidence | Route |
|---|---------|---------|----------|-------|
| 7 | Implementation Notes status said "*implemented*, verified locally only", against DoD item 8 | low | Confirmed: DoD 8 counts *implemented* only once CI passes, and CI has not run | rejected (fix edits this plan); wording corrected to *implemented, not verified* in the coordinator's status update |
| 8 | Triage log, the Tasks entry (`divergences: []`) and the Learning Summary (`.scss` only) were stale after loop 1 | low | Confirmed | rejected (fix edits this plan); bookkeeping updated by the coordinator |
| 9 | Verification run mixed the test counts from before and after the loop and gave no full-suite total for the re-run | low | Confirmed | rejected (fix edits this plan); counts from the final run recorded |
| 10 | A `divergences` entry matches only an exact leaf path, never a parent, and the README does not say so | low | Confirmed: `divergences.has(where)` compares full leaf paths only. A direct doc fix | patch, applied |
| 11 | A missing DESIGN.md is reported as "no YAML frontmatter" | low | Real (`readOrNull` → `frontmatter(null)`), but the matrix row is met (one warning saying the source cannot be read, exit 0) and the file always exists in the repo; fixing it adds a branch | rejected (low, unlikely, adds complexity) |
| 12 | An unknown command with an invalid tokens.json prints validation errors instead of the usage line | low | Real, but commands come only from the four fixed package.json scripts; the fix reorders `main` | rejected (low, unlikely, adds complexity) |
| 13 | The duplicate regex also matches keyword arguments, parameter defaults and `@use … with (…)` | false | These are Sass variables too (a parameter named `$bp-medium` shadows the token name), and the intent is "no SCSS variable reuses a token name"; the call-site keyword can only exist if such a parameter exists | rejected |
| 14 | The committed-file test asserts only `colors.dark-*` roles, not `--border-width-frame` | low | Confirmed: that role is asserted only against the fixture. Fix is one direct assertion | patch, applied |

## Design Notes

**Naming.** `--{prefix}-{path}`, with prefixes `color`, `type`, `space`, `chamfer`, `border-width`, `radius` and `font`; camelCase becomes kebab-case and `.` becomes `_` (`spacing.0.5` → `--space-0_5`). The SCSS duplicate check compares variable names with custom-property names, normalising `_` to `-` because Sass treats the two as the same character. It catches duplicated names, not hard-coded values; hard-coded values are left to review.

**Hashing.** `reconciledWith = { source, sections: { colors: "sha256:…", … } }`. Each hash covers the canonical JSON (sorted keys) of the parsed YAML section, so comment or whitespace edits never warn. Per-section hashes are what lets the warning name the changed section.

**Compile-time tokens (decision 1).** `spacing.bp-*` cannot be used as custom properties inside media queries, so they go only to the generated `_breakpoints.scss` (and `tokens.ts`). Every token therefore lands in exactly one CSS layer, matching AD-17.

```css
:root, [data-theme="dark"] {
  color-scheme: dark;
  --color-surface: var(--color-dark-surface);
  --border-width-frame: var(--border-width-dark-frame);
}
```

## Verification

**Commands:**
- `pnpm tokens && git diff --exit-code packages/public-ui/tokens` -- expected: no diff (deterministic)
- `pnpm tokens:check` and `pnpm tokens:drift` -- expected: exit 0, no warnings
- `pnpm test && pnpm lint && pnpm typecheck && pnpm format:check && pnpm check:workflows && pnpm build` -- expected: all pass

**Manual checks:**
- Locally: edit a value in `tokens.json` → `tokens:check` fails; edit a dark hex in DESIGN.md → `tokens:drift` warns. Revert both and record the result in Implementation Notes.
- On the PR: the `tokens` job runs as its own check and is green.

## Owner Learning Summary

*AI-generated learning material (Owner Learning Summary, `definition-of-done.md`). Not reviewed or approved by the Owner.*

**What was implemented.** `packages/public-ui/tokens/tokens.json` holds every design value. `tooling/tokens.mjs` turns it into three committed files (`tokens.css`, `tokens.ts`, `_breakpoints.scss`) and guards them in a new `Tokens` CI job. `@portfolio/public-ui` exports the three files by package name; `apps/site` imports the CSS once in its root layout and proves an SCSS Module can use both the custom properties and the breakpoints.

**How it works.**

- *Generate:* each leaf becomes `--{prefix}-{path}`. Every `dark-*` colour (and `borderWidth.dark-frame`) is emitted twice: a fixed palette value under `:root`, and a role under `:root, [data-theme="dark"]` that points at it with `var()`. Components should use the role (`--color-surface`), so Light (epic 17) only needs a second block that remaps roles. `spacing.bp-*` skip CSS and go to `_breakpoints.scss`, because `@media (min-width: var(--x))` is not valid CSS.
- *Check (blocking):* regenerates in memory and compares byte for byte with the committed files, then scans hand-written `.scss` and `.sass` for `$name:` definitions matching a token name (Sass treats `_` and `-` as the same, so both spellings are caught).
- *Drift (warning):* hashes each DESIGN.md token section as sorted-key JSON and compares with `reconciledWith`, which names changed sections; separately it compares paths in both directions: every `tokens.json` value against DESIGN.md, and every DESIGN.md token path (minus `light-*`, typography `note` and `effects`) against `tokens.json` (Decision 7). The two checks are independent, so `tokens:reconcile` (which only rewrites hashes) can silence "the section changed" but never "this value differs" or "this token is missing". A deliberate omission, such as the 5 Launch effect colours, is a `divergences` entry with a reason; an entry without a reason suppresses nothing.

**Why this approach.** One dependency-light script instead of Style Dictionary keeps the pipeline readable and the output exactly as specified (AD-17). Committing generated files makes them reviewable in PRs and lets the app build without a codegen step; the stale-file check is what keeps that honest. Drift is a warning because DESIGN.md and code are reconciled deliberately (FE-2) and only blocks at the pre-Launch gate.

**Important details and pitfalls.**

- Custom properties that use `var()` are resolved where they are declared. `--type-body-font-family: var(--font-text)` is computed on `:root`, so Story 6.10 must override `--font-*` on `html`/`:root` (for example by putting the `next/font` class on `<html>`), not on `<body>`, or the typography roles will not see the self-hosted family.
- A nested `[data-theme="dark"]` element re-declares the roles there; that is what lets a subtree switch theme later.
- `JSON.parse` reorders integer-like keys; any future tool that rewrites `tokens.json` with plain objects would silently reorder `spacing`.
- The duplicate check catches reused *names*, not hard-coded values (`color: #0b0d10` in a module still passes); that is left to review.
- Font fallbacks were chosen by the AI and are not in DESIGN.md; drift does not cover `fontStacks`.
- A `divergences` entry names one leaf path (`typography.caption.fontSize`). A parent path (`typography.caption`) suppresses nothing, so leaving out a whole role takes one entry per leaf.
- A stale divergence (the values match again) is not reported, so remove it by hand when DESIGN.md and code converge.

**Verification.** Unit tests cover every row of the I/O matrix plus determinism, the Dark mapping in the committed `tokens.css` and the absence of Light output. Local lint, typecheck, format, workflow check and build pass, and the stale and drift cases were reproduced by hand. On PR #4, the `Checks`, `Secret scan` and `Tokens` jobs all passed, and `Tokens` ran as its own check.
