---
title: 'Story 8.8: Preview with a parity test'
type: 'feature'
ticket: '8'
created: '2026-12-19'
status: 'done'
baseline_revision: '05cc73f41aa6313384d85ece95dd60459de1746f'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Owner cannot see a saved, not-yet-live Project as the public site will render it. AD-13 requires a Preview that is Owner-only and no-store, uses the same builder and the same `public-ui` composition as the public site, and is proven by a permanent parity test.

**Approach:**
- An `owner`-policy, read-only API route builds the render model from the last saved Working Copy with the 8.7 builder.
- A Preview page in the static CMS renders it client-side under a Preview bar, through the same public Project page composition the site uses. That composition is moved into `packages/public-ui` so both apps render one source.
- Editor entry: [Preview], and [Save and preview] when there are unsaved edits.
- A Chromium spec proves DOM and visual parity with the static page.

## Owner Decisions (2026-12-19, plan approval)

- **D1 Composition (Q1 a):** the site's strings and identity move unchanged into `packages/public-ui/src/site/` (subpath export), with one composition component (header + Project page + fallback notice + footer). Both the site and Preview render it. There is one source of copy and identity, with no duplicate; the shape must not block the epic 13 Profile singleton replacing the identity data.
- **D2 Public origin (Q2 a):** `PUBLIC_SITE_ORIGIN` is required and validated like `AUTH_ORIGIN`, and it is never derived from request headers. The staging `SITE_ORIGIN` variable (GitHub `staging` environment) is provisioned and verified before merge.
- **D3 Title (Q3 a):** D8 stays: "Portfolio CMS" on Preview too. EXPERIENCE.md's Preview bar line is updated in place.
- **D4 Plan size:** the plan is kept whole (about 3,200 tokens).
- **D5 Clarifications:**
  - Owner-only through the existing MFA-stamped `owner` guard. `private, no-store`. Unpublished content never reaches the export, static artifacts, public caches or logs.
  - Preview renders only the last successfully saved Working Copy, never client-side data.
  - [Save and preview] reuses the existing Save flow (If-Match, conflict, session-expiry recovery, uncertain-outcome reconciliation) and opens Preview only after a confirmed Save.
  - Preview navigation never bypasses the unsaved-changes guard.
  - The locale switch keeps the Project and stays on the protected Preview route.
  - The parity test is permanent, deterministic and focused on the shared rendering. No committed baselines and no visual-testing infrastructure.
- **D6 Workflow:** this message is the plan approval. Subagents are allowed only for genuinely independent implementation tasks and one focused review. The background refinement is committed separately, after the 8.5 closure commit. Stop before commit, push or PR.

- **D7 Footer (2026-12-19, Owner, after Build and review):** the footer as built is accepted. `ProjectView` renders the header and the Project page; both apps render `SiteFooter` from the one shared builder, `siteFooterProps` (the site in its document layout, Preview after `ProjectView`). The shared footer builder and the existing layout composition stay unchanged. This settles review finding 2.
- **D8 Staging origin (2026-12-19, Owner-authorized, done):** `SITE_ORIGIN` was added to the GitHub `staging` environment, copied from `staging-site-deploy`: `https://portfolio-site-staging.pages.dev`, the staging Pages project `portfolio-site-staging`. Verified by reading it back (equal to the source; `https://`, no path, so it passes the deploy job's check) and by an unauthenticated `HEAD /`, which answered 302 to the Cloudflare Access login. The D2 before-merge step is complete.

- **D9 Refinements before final approval (2026-12-19, Owner), in this PR:**
  - (1) the Project page and Preview render the public metadata: Evidence Label chip, localized period with its ongoing state, technology chips in the Owner's order; empty optional metadata omitted; shared rendering only, NDA protections unchanged; the parity test asserts populated metadata explicitly;
  - (2) one 1440px content-container cap for the CMS, the public site and Preview, from one token;
  - (3) public rich text: body line height about 1.5–1.6, paragraph spacing about 0.65–0.8em, list items about 0.25–0.4em, at the shared renderer; the CMS editing surface and the Homepage typography unchanged;
  - (4) the Homepage introduction replaced by the approved two-paragraph EN/UK copy, in the existing dictionaries; "Senior Frontend Engineer" kept;
  - Firefox and WebKit checks on the final PR; no new dependency, refactoring or separate review cycle.
- **D10 Content completeness (2026-12-19, Owner):** a concise CLAUDE.md convention (Delivery workflow, "Content completeness"), in this PR.

- **D11 Final Owner approval (2026-12-19):** final visual and interactive approval for Story 8.8, the CMS background refinement and the four D9 refinements. The footer composition (D7) and no Project-level NDA notice are accepted. One last adjustment: Preview's links that leave it for live public pages (the header brand link and the level nav's Home) open in a new tab, with `noopener noreferrer` and the hidden localized note. [Back to editor], the Language Switch and same-page anchors stay in the tab, and public-site navigation is unchanged. Merge is approved when every applicable check, Firefox and WebKit included, passes on the final PR head and the PR is mergeable.

## Boundaries & Constraints

**Always:**
- 8.7 handoffs D1, D2, D4 and D5 are binding:
  - The route passes the registry slug, or for a never-published item `slugify(title.en)` (provisional). That slug is never reserved, written, shown as a URL, or navigated to publicly.
  - A builder refusal renders only the UX-H8 failure state, with no partial render. Its reason never contains content.
  - Commercial and NDA-sensitive Drafts preview for the Owner (the builder makes no NDA decision).
- `GET /api/projects/:id/preview`:
  - `owner` policy; 401 before any lookup.
  - `Cache-Control: private, no-store` and the existing `X-Robots-Tag`.
  - Strictly read-only: no `edit_version`, revision, registry, `content_version` or export change.
- The response contract lives in `packages/contracts` (expand-only): `savedAt`, the public origin, and `result` = `{ status: "ready", model }` or `{ status: "unavailable", reason: "not_publishable" | "unrenderable" }`.
- The site and the Preview render one composition (header, Project page, footer) from one source of strings and identity. The site's static HTML is unchanged apart from class names, if those differ.
- AD-24 addressing in the CMS:
  - the previewed item's own routes resolve to its Preview route (`/projects/preview/?id=‹id›&locale=‹l›`);
  - every other internal ref resolves to the public origin;
  - the footer's Admin link goes to the CMS origin.
- Editor data safety is unchanged: [Save and preview] uses the existing Save flow and navigates only after a confirmed Save. Every failure keeps content and its message. Preview never shows unsaved edits.
- CMS register for the Preview bar (DESIGN.md `preview-bar`): normal flow, Dark band values, EXPERIENCE.md copy verbatim; strings EXPERIENCE.md lacks are Draft copy. Strict CSP. axe clean. Reflows at 320. Focus moves to the failure heading.
- The preserved uncommitted files are not edited by Build:
  - the Story 8.5 closure (`story-conflict-handling-…-plan.md`, `docs/staging-checklist.md`);
  - the approved background refinement (`apps/cms/**` styles, `globals.css`, `DESIGN.md`, `deferred-work.md`).
- Branch `story/8-8-preview` from `main` at Build start. The PR holds three commits in this order: the 8.5 closure, the background refinement, 8.8.

**Never:**
- Publication, export, deploy or slug writes from Preview.
- A relaxed or partial render model.
- A `public` test twin of the preview route.
- Theme or Language toggles in the bar, or other content types (Launch).
- `'use client'` in `packages/public-ui`.
- A new dependency, `unsafe-inline`, or a wildcard route.
- Committed visual baselines.
- Committing or pushing.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Draft, publish-ready | `?id=D` | Bar "PREVIEW · Not live · Saved HH:MM" + [Back to editor]; the en page with its provisional slug | — |
| Pending Changes or Unpublished | `?id=P&locale=uk` | The Working Copy's uk page (or its English Fallback with the notice), registry slug | — |
| Language Switch in Preview | Activate it | The same Preview in the other locale | — |
| Not publish-ready | Draft missing an English summary | Bar "PREVIEW · Not live · Could not render"; "Preview could not be shown: ‹reason›. Your saved content is unchanged." + [Try again] / [Back to editor] | Focus on the message heading; no model is sent |
| Published, no Working Copy | Route returns 409 `conflict` | "Nothing to preview: the published version matches your saved version." + [Back to editor] | Editor: [Preview] is `aria-disabled`, described by the Published explanation |
| Missing or unknown id | 404 | The existing not-found state | — |
| No session | 401 | Sign-in gate in place; no content and no existence signal | — |
| Network or 5xx | — | Failure state with the reason "the CMS could not be reached" | [Try again] |
| Editor with unsaved edits | [Preview] | Dialog [Save and preview] / [Cancel] | A Save failure (422, 412, 401) stays in the editor with its message |
| New, never-saved Project | No id | [Preview] unavailable, reason "Save the project to preview it." | — |

</frozen-after-approval>

## Code Map

- `apps/api/src/domain/project-render-model.ts` -- `buildProjectRenderModelFromWorkingCopy({schemaVersion, body, governance, slug})`. Reuse it, do not change it. Map `not_publishable` → `not_publishable`; every other reason → `unrenderable`. Drop the issues.
- `apps/api/src/application/projects.ts` -- add `readProjectPreview(db, id)`, one query: the raw `working_*` columns as `unknown`, `working_saved_at`, the item's `slug_registry.slug` (or null). It never goes through `toRecord`. The provisional slug comes from `slugify` (`packages/contracts/src/routes.ts:72`).
- `apps/api/src/adapters/http/projects.ts` -- a `preview` handler, registered `owner` in `projectRoutes`.
  - The id goes through `contentItemIdSchema` first: a malformed id gets 404 without a query.
  - No Working Copy → `sendProblem(reply, "conflict")`.
- `apps/api/src/production.ts` -- a new `PUBLIC_SITE_ORIGIN` variable, validated like `AUTH_ORIGIN` (D2). The test root and `e2e-server.ts` take `--public-site-origin`.
- `apps/api/src/route-policies.test.ts` -- add the GET route to the reviewed read-only inventory.
- `apps/api/src/testing/e2e-server.ts` -- a probe `POST /__test/e2e/seed-project` `{state, slug, body, governance}` → `seedProject` (`lifecycle-seed.ts`, which already accepts `slug`).
- `packages/contracts/src/project.ts` (or a new `preview.ts`, exported from `index.ts`) -- `projectPreviewSchema`, reusing `projectRenderModelSchema` and `savedAtSchema`.
- `apps/site/app/{dictionaries,site-identity}.ts`, `site-header.tsx`, `[locale]/work/[slug]/page.tsx` (`languageNotice`, `levelNav` assembly), `route-locale.ts` (`otherLocale`) -- the composition to move. Next-only code stays: `routeLocale`, metadata, fonts, islands, `cms-link.ts` (D1).
- `packages/public-ui/src/components/project-page/ProjectPage.tsx`, `site-header`, `site-footer` -- used as they are. They have no server-only APIs and no inline styles, so client rendering works and the CSP is unaffected.
- `apps/cms/app/projects/preview/page.tsx` (new) -- `AuthGate` with no `CmsShell` (AD-13: the bar sits above the public header). The page reads `?id`/`?locale` like `EditorRoute.tsx`.
- `apps/cms/app/globals.css` -- read only (it is a preserved file). Its `a`, `button` and `input` element rules must not change the preview subtree (visual parity). public-ui sets its own link colours and the composition has no buttons or inputs, so they probably don't reach it. If the visual check shows one does, neutralize it in the Preview page's own module.
- `apps/cms/components/project-editor/EditorActions.tsx`, `ProjectEditor.tsx`, `ConfirmDialog.tsx` -- [Preview] (secondary) beside Save; the dialog; `save("save")`, then `router.push` on success only.
- `apps/cms/lib/api.ts` -- the typed fetch result (`ok`, `unauthenticated`, `unavailable`). Parse with the new schema.
- `e2e/site/pages.ts` -- `SITE_EXPORT` (the fixture parsed with `exportSchema`). Fixture slugs: `fixture-tracer-project` = `slugify(title)` (Draft); `fixture-bilingual-project` and `fixture-complete-project` need registry slugs (seed as Pending Changes and Unpublished).
- `playwright.config.ts` -- the parity spec runs in the `cms-editor` project. It needs the site static host (3100) and the editor server started with `--public-site-origin http://localhost:3100`.
- `tooling/ci-scope.mjs` (+ tripwire tests) -- the CMS specs now read the site build and the fixture. Make sure `backend` scope still builds the site for the Chromium job, or make the change shared.
- `.github/workflows/ci.yml:637` -- the staging `--set-env-vars` gains `PUBLIC_SITE_ORIGIN=${{ vars.SITE_ORIGIN }}` from the `staging` environment (D2).

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts` -- `projectPreviewSchema` + unit tests -- the one wire shape.
- [x] `apps/api` application + http + production config + route inventory -- the read-only preview route and `PUBLIC_SITE_ORIGIN`.
  - Unit tests: the refusal mapping, slug selection, config validation.
  - Integration (PostgreSQL 18): 401 without a session or without an MFA stamp, before any query; 404; 409 for Published; `private, no-store`; a marker sweep (refusal bodies carry no content); `edit_version`, revisions, registry and `content_version` unchanged; the provisional slug is not registered; a registry slug wins over the provisional one.
- [x] `packages/public-ui` + `apps/site` -- move the composition (D1) and export it by name. The site page renders through it, and the existing site tests and e2e pass unchanged.
- [x] `apps/cms` -- the Preview page, the Preview bar, the failure, unavailable and not-found states, the addressing function, the preview-subtree style scope, the editor entry and the dialog, plus unit tests for the addressing, the reason copy and the Saved-time formatting.
- [x] `apps/api/src/testing/e2e-server.ts`, `playwright.config.ts`, `e2e/cms/preview.spec.ts`, `e2e/cms/preview-parity.spec.ts` -- the seed probe and the specs.
  - Every Matrix row.
  - CSP zero violations; axe on ready, failure and unavailable states; reflow at 320.
  - No `/api/projects/*/preview` request before sign-in.
  - Leaving the editor via [Save and preview] keeps data safety.
- [x] `tooling/ci-scope.mjs`, `ci-scope.test.mjs`, `.github/workflows/ci.yml`, `tooling/ci-workflow-wiring.test.mjs` -- scope rules and the staging variable.
- [x] `README.md`, `EXPERIENCE.md` (Preview bar title line, D3) -- the route, the variable, Preview's local run.

**Acceptance Criteria:**
- Given the three fixture Projects seeded in the CMS (tracer as a Draft, bilingual as Pending Changes, complete as Unpublished), when each is previewed in `en` and `uk`, then the normalized DOM of the public composition equals the static page's for all 6 pages. Normalization:
  - remove scripts and framework nodes;
  - map hrefs (public origin ↔ path, own Preview route ↔ `/‹l›/work/‹slug›/`, CMS origin ↔ `https://cms.example.test/`);
  - compare the page `lang` with the wrapper `lang`.
- Given the bilingual `en` page at 1280×800 in Chromium, when the static page and the Preview's composition are screenshotted in the same run, then the images are identical.
- Given Preview of any state, then no request writes, and the API's export and the site build are untouched.
- Given `pnpm check:bundle` and the site e2e on three engines (`@cross-engine` on request), then both pass unchanged.
- Given the full gate in CI order on the final tree, then every step passes. The preserved files' diffs are byte-identical to their pre-Build versions (checksums recorded at Build start).

## Implementation Notes

- **Implemented directly, not by a subagent** (D6): the change is coupled across contracts, API, public-ui and CMS, and a fresh agent would repeat the planning analysis. The one focused review ran as a subagent.
- **Branch and preserved files.** `story/8-8-preview` from `05cc73f`. The ten preserved files' diffs were checksummed at Build start and are byte-identical at the end. The four `git mv` renames, which `git mv` stages, were unstaged again: the index is empty.
- **Contract** (`packages/contracts/src/preview.ts`): `projectPreviewSchema`, `PREVIEW_UNAVAILABLE_REASONS`, and `isWebOrigin` / `webOriginSchema`, one origin rule now shared by `AUTH_ORIGIN`, `PUBLIC_SITE_ORIGIN` and the CMS's parse of the response. It is a pattern, because the package has no `URL` typing; it refuses default ports, as the old `URL`-based check did.
- **API.** `domain/project-preview.ts` (pure: slug choice, builder call, refusal → two reasons, issues dropped); `application/projects.ts` `readProjectPreview` (one SELECT; the registry slug as a scalar subquery, so two slugs fail closed); the handler `GET /projects/:id/preview` (`owner`, `private, no-store`, 404/409). `PUBLIC_SITE_ORIGIN` is required in `production.ts`. The test root reports `TEST_PUBLIC_SITE_ORIGIN` and has no public twin of Preview. `e2e-server.ts` has `--public-site-origin` and `POST /__test/e2e/seed-project` (`seedProject` with a slug, validated with the contracts' save tier).
- **Composition (D1).** `dictionaries.ts` and `site-identity.ts` moved unchanged (`git mv`, with their tests) to `packages/public-ui/src/site/`, plus `compose.ts` (`otherLocale`, `siteHeaderProps`, `siteFooterProps`, `projectPageProps`, moved from the site's header wrapper, route-locale and Project route) and `ProjectView` (header + Project page). They are exported as `@portfolio/public-ui/site`, with `#site` inside the package. The footer is not inside `ProjectView`: the site renders it in its document layout for every page, so both apps render `SiteFooter` from `siteFooterProps`. The site's exported HTML is identical to the baseline build's for all 12 pages once scripts and asset hashes are normalized away (class names included), checked against a worktree build of `05cc73f`.
- **CMS.** `/projects/preview/?id=&locale=`, behind `AuthGate`, with no shell. The Preview bar pins the role tokens to their Dark values (ready for 17.1). The page wrapper is `display: contents` with `lang`, so the composition lays out as on the site. The Admin link is the CMS's own origin. [Preview] in the action bar: a link when clean; a [Save and preview] / [Cancel] dialog when dirty or the outcome is unknown; `aria-disabled` with its reason shown beside it when never saved or Published (the reason is EXPERIENCE.md's "Preview unavailable, already published" line), and while a request runs. [Save and preview] calls the same `save()`, now returning its outcome. Preview opens only on `saved` with no edit typed during the request, through the new guarded `useLeaveGuard().go()` (it asks while dirty and replaces the history sentinel), once the clean state has been reported. `ConfirmDialog` gained `confirmTone="primary"`.
- **Copy.** The failure is the heading "Preview could not be shown", then "‹Reason›. Your saved content is unchanged.", which splits EXPERIENCE.md's one sentence so the heading can take focus. "Nothing to preview" is split the same way. The reasons and the dialog title and body are Draft copy.
- **Parity test.** DOM: 6 pages equal. Pixels: byte-identical with the Preview bar hidden. With the bar in the flow, 275 pixels differed by 1/255 in the tick-scale gradients, from the 60px offset; the offset was removed rather than the comparison loosened. One normalization beyond addressing: the Admin link's new-tab markup is ignored on both sides, because `ExternalLink` opens only `https:` links in a new tab and the test CMS runs on `http://localhost`. The specs passed 3× with `--repeat-each=3`; the parity seeding reuses fixture Projects already on the server.
- **CI scope.** No path-rule change: the Chromium job builds the site and the CMS and runs in the backend, frontend and full scopes; the contracts and the fixture are shared roots. The staging deploy passes `PUBLIC_SITE_ORIGIN=$SITE_ORIGIN` from the `staging` environment and checks it first (`ci-workflow-wiring.test.mjs`). `SITE_ORIGIN` was missing from the `staging` environment (it existed only in `staging-site-deploy`); it was provisioned and verified by D8.
- **At commit time:** the 8.8 row for `docs/staging-checklist.md` (a preserved file) is added after the 8.5 closure commit: Preview on staging with the real origins, CSP clean, links leaving to the staging site, refused without a session.
- **Deferred items** go into this plan, not `deferred-work.md` (frozen since Simplification 2, and preserved here).

### Refinements (D9, D10)

- **(1) Why the metadata was missing:** the render model always carried `evidenceLabel`, `technologies` and `period`, and the export and Preview built them, but `ProjectPage` deliberately rendered only title, summary, role and key outcomes (the 6.1 MVP decision, "No Evidence Label, technologies or period (Launch)"), and the site e2e even asserted their absence. Now:
  - `EvidenceLabel` (DESIGN.md `evidence-label`: 24px `sm` chip, label-mono 600, outline and 6px square in `label-personal` / `label-commercial`, hidden prefix "Evidence label:" / "Тип доказу:", EXPERIENCE.md Draft copy);
  - `TechnologyList` (a new DESIGN.md `technology-chip` row composed from tokens: code-mono as authored, `line-strong` `sm` outline), as §04 Technologies after Key outcomes, omitted when empty;
  - the period beside the chip in label-mono `ink-muted`, month names from the dictionaries (not `Intl`, so Node and the browser print the same), `<time datetime="YYYY-MM">`, ongoing "present" / "дотепер", a single month once.
  - Built once in `compose.projectPageProps`, so the site and Preview cannot diverge. The meta row sits above the title band (EXPERIENCE.md Project composition, now MVP).
  - **NDA notice:** none applies to a Project page. The approved design's only public NDA text is the Commercial statement note on a Commercial *Case Study* (Launch); the render model carries no NDA field (8.7 D4), and the MVP Publish still blocks Commercial and NDA-sensitive content. The Commercial Evidence Label is the public signal. Raised with the Owner rather than inventing copy.
- **(2) Width:** `page-max` is 1440px and `cms-content-max` is removed (DESIGN.md spacing, `tokens.json`, regenerated and reconciled). The CMS `.content` uses `--space-page-max`. The public column keeps its model (the cap includes the gutters); the header, band, footer and meta insets follow the same token, and the hero stays capped at 142px.
- **(3) Rich text:** the `body-long` line height is 1.55 (the token, used only by rich text and the not-found line). The renderer spaces blocks `0.75 × body-long` and list items `0.35 ×`, the reading size whatever the block's own size, so code blocks get the same rhythm. Subheading and section spacing are unchanged; the CMS editor is untouched.
- **(4) Homepage:** `introduction` (two paragraphs) replaces `lede` in the dictionaries; `HomePage` renders the paragraphs at the measure, `space-4` apart, `align-self: start` (not stretched to the Contact plate). The site description is the first paragraph.
- **Found while verifying:** with the longer Ukrainian introduction, `/uk/` scrolls, and a footer link focused at the very bottom was 0.2px outside the viewport (sub-pixel layout; its focus ring further). `base.css` gains `html { scroll-padding-block: var(--space-2) }`, so focus never lands flush on the edge (WCAG 2.4.11); the CMS overrides it with its sticky-bar padding. The assertion stays strict.
- **Tests:** the parity spec asserts each fixture page's label (with its hidden prefix), its period text and `<time>`, and the technologies in order, on the static page and in Preview, plus no NDA text. The site Project spec now asserts the metadata in design order (it asserted absence before). The Draft Preview spec asserts the omission of an unsupplied period and technologies. `compose.test.ts` covers localization, ongoing, omission and no internal keys.
- **Preserved files:** DESIGN.md and `CmsShell.module.scss` (background-refinement files) now also carry 8.8 hunks. The background refinement's exact patches are kept in `.git/story-8-8-keep/` and apply alone (`git apply --cached --check`), so the background commit stages them with `git apply --cached` and the 8.8 commit takes the rest. The other eight preserved files are byte-identical.

### Final adjustment (D11)

- An optional `opensInNewTab(ref)` joins the addressing context: `LevelNav`, `SiteHeader` (`homeNewTab`), `ProjectPage`, `compose` and `ProjectView` take it; the site never passes it. Preview passes `previewOpensInNewTab(slug)` (every ref but the item's own).
- The site export's HTML is identical before and after, all pages.
- Parity: the new-tab markup of Preview's leaving links (`target`, `rel`, hidden note) is compared away in Preview only; `preview.spec.ts` asserts that markup and that the Language Switch, the Contact anchor and [Back to editor] have none.
- Ran: unit tests, `format:check`, `lint`, the Preview e2e specs (25 passed).

## Plan Change Log

## Review Triage Log

Quick lens, iteration 0 (2026-12-19). Verdicts: high 0, medium 2, low 6, false 0, maybe-false 0, plus 2 rejected as plan edits.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | A never-saved Project with edits offered [Save and preview] (the frozen matrix row says unavailable); on that create path `router.replace(?id=)` and the Preview `push` were queued back to back | medium | `previewAction` checked `needsSave` before `confirmed.id === null` | patch: never-saved first; e2e covers edited and unedited |
| 2 | `ProjectView` leaves out the footer that D1 names | medium | The footer is built once (`siteFooterProps`) and parity-tested, but rendered by the site layout and by Preview. Moving it into page components would drop the footer from Next's built-in root `404.html`, which only the layout reaches | Owner decision D7: accepted as built |
| 3 | Identity read from module constants; the `identity.ts` comment claimed its users take it as a value | low | The comment was wrong. The coupling predates 8.8 (the site read the same constants); it now lives in one package | patch: the comment states the actual readers |
| 4 | Failure and "nothing to preview" copy split, not verbatim | low | `failedBody` and `nothingBody` split EXPERIENCE.md's sentences | patch: the verbatim sentence is the focused heading |
| 5 | `compositionTree` also normalizes the Admin link's new-tab markup | low | Needed: `ExternalLink` opens only `https:` links in a new tab and the test CMS is `http://localhost`; deployed CMS origins are `https:` (AUTH_ORIGIN) | reject: kept, documented in the helper and in Implementation Notes |
| 6 | The staging `SITE_ORIGIN` gate was not recorded | medium (operational) | `gh variable list --env staging` has no `SITE_ORIGIN` | resolved by D8 (provisioned and verified) |
| 7 | Plan sections empty at review; Code Map names `readProjectPreviewSource` | — | The fix is a plan edit | reject (plan edits); completed at hand-over |
| 8 | A bad `--public-site-origin` error names the variable, not the flag | low | `parseOptions` passed the error through | patch |
| 9 | The EXPERIENCE.md Preview bar row still described the removed D5 notice | low | AD-13 (Simplification 2): no commit-mismatch notice | patch: sentence replaced by the removal note |
| 10 | "No writes" checked for only some states | low | No before/after check for Unpublished, 409 or unrenderable; no browser no-write check | patch: added to the integration tests and the Draft e2e |

## Design Notes

- **Why 200 for a refusal:** the read succeeded; only the content cannot render. A closed `reason` keeps `ProblemCode` unchanged and gives the CMS UX-H8 copy without field paths. Draft copy:
  - `not_publishable`: "it does not meet the publish requirements yet: an English title, summary, role and key outcomes, and an Evidence Label";
  - `unrenderable`: "the saved content could not be turned into a page".
- **Document title:** D8 (Owner, story 8.3), "Portfolio CMS" on every CMS page, is newer than EXPERIENCE.md's "Preview – ‹title›". Kept by D3; the bar's visible "PREVIEW · Not live" is the marker.
- **Skip link:** each document keeps its own (the CMS layout's on Preview). Parity covers header, main and footer.
- **Visual check without baselines:** two screenshots in one browser, compared byte for byte. If they turn out non-deterministic, Build stops and reports it rather than loosening the check.
- **Risks:**
  - CSS-module class names may differ between the two Next builds; normalization then strips only the hash suffix.
  - Save + Preview + [Show message] at 320 must stay on one row (EXPERIENCE action bar).

## Verification

**Commands:**
- While iterating:
  - `pnpm exec vitest run <changed unit tests>` -- pass.
  - `TEST_DATABASE_ADMIN_URL=<pg18> pnpm test:integration` -- pass.
  - `pnpm build && pnpm --filter @portfolio/api build:e2e && pnpm exec playwright test --project=cms-editor e2e/cms/preview*.spec.ts` -- pass.
- Full gate on the stable tree (CLAUDE.md, CI order) -- all pass. Cross-engine requested in the PR: the site markup moves.

**Manual checks:**
- One Chromium launch at 1280×800, 360×740 and 320:
  - bar and page in `en` and `uk`;
  - the failure, unavailable and Save-and-preview dialog states;
  - the editor action bar.
- The Owner approves the shots from the shipped build before commit. A local review server is handed over with a fresh backup code.

## Verification Results

On the final tree (after review patches), 2026-12-19, local macOS, PostgreSQL 18.6 container. The full gate in CI order: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,287), `test:integration` (605, PostgreSQL 18), `test:build` (9), `build`, `tokens:check`, `check:workflows`, `audit:deps` (no blocking advisory), `check:bundle` (site bundle: no CMS modules) and `test:e2e` (267, Chromium) all pass. Also run: the Preview specs 3× (`--repeat-each=3`, 73 passed); the site export diffed against a worktree build of `05cc73f`, identical markup on all 12 pages; the preserved files' diffs byte-identical to the Build-start checksums; the index empty. Not run: the cross-engine suite (request the `cross-engine` label on the PR: the site's composition moved), and staging (`SITE_ORIGIN` is provisioned, D8; the staging row is added at commit time).

**After the D9 refinements (focused, per the Owner):**
- `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,292), `tokens:check` and `check:bundle` pass.
- `test:e2e` on Chromium: all projects, 267 passed.
- `test:e2e:cross-engine` locally: Firefox 68 and WebKit 68 passed. The PR still needs the `cross-engine` label run.
- Screenshots (Chromium) checked: Homepage EN and UK at 1440 and 360, a Project page at 1920 (1440 container, header and footer aligned), the CMS list at 1920, a long-form Preview at 1440 and 360.
- Not rerun: `test:integration` (the API is unchanged since the last full run).

## Closure (2026-12-19)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green and the Owner's merge approval. Merged as **f1086a6** (PR #57, pinned to head dc70c26). The PR checks passed (run 50426078920), and so did the `cross-engine` run on Firefox and WebKit (50426481289). The `main` run 50426736160 was cancelled on its first attempt (the Change scope job timed out while setting up Node.js). The Owner approved one rerun of the failed jobs, and attempt 2 passed all 13 jobs, deploying `portfolio-api-staging-00012-bjv` and the staging site, with the smoke checks passing. The Preview staging review passed (Owner-reported, Owner-approved, 2026-12-19; `docs/staging-checklist.md`). Parity between Preview and a published Project's live staging page was not checked on staging and stays pending until the 9.12 staging run.

## Owner Learning Summary

- **One composition, two renderers.** The public site renders `ProjectView` on the server at build time; Preview renders the same component in the browser from a render model fetched at runtime. Moving the strings and identity into `public-ui` made them a single source, and the parity test turns "same code" into proven "same output" (AD-24: shared code alone is not proof).
- **Normalization is where parity tests lie.** Each normalization is a place a real difference could hide, so they are few and explained: the addressing context (designed), and the Admin link's new-tab markup (an `http://localhost` artifact). The pixel check found anti-aliasing differences from a 60px offset; removing the offset kept the comparison exact instead of adding a tolerance.
- **Owner-only by construction.** Preview has no public test twin, refuses before any lookup, returns `private, no-store`, writes nothing, and never returns content in a refusal. The tests prove each of these, including that a missing and an existing item look the same without a session.
- **Data safety through reuse.** [Save and preview] is the existing Save plus one condition (a confirmed `saved`, nothing typed meanwhile), and navigation goes through the same leave guard as every link, so conflict, expiry and unknown outcomes behave exactly as before.

