---
title: 'Story 13.1: Profile Singleton on the content lifecycle'
type: 'feature'
ticket: '1'
created: '2026-12-19'
status: 'done'
baseline_revision: '967ea9acb4ab17636b7adc8b7394e82d3c187d88'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The Owner's public identity (name, professional title, Homepage introduction, contacts) is hardcoded in `packages/public-ui`, so the Owner cannot edit, preview or publish it.

**Approach:** The Profile Singleton (AD-4: a `content_item` of type `profile`, no subtype table, unique per type) is seeded by an expand migration, already Published with today's approved identity. It is edited in the CMS through the lifecycle Projects already use, extracted into one shared core. It is exported as a v2 render model, from which the public Homepage, header, footer and the CMS Preview render. The hardcoded identity is removed.

## Boundaries & Constraints

**Always:**
- **Owner decisions (2026-12-19).**
  - D1: split. Experience, primary expertise, Skills and Education are 13.3, and 13.2 follows 13.1 and 13.3.
  - D2: seed by migration with exactly today's EN/UK name, title, introduction and contacts. No invented facts, no entries. Never overwrite an existing Profile. One consistent first revision. `content_version` raised once.
  - D3: grouped Skills belong to 13.3.
  - The shared lifecycle is approved in principle, with no speculative abstractions.
- **Fields.**
  - Name and professional title: localized safe text.
  - Introduction: localized list of plain paragraphs, as the Homepage renders it today.
  - Email, GitHub URL and LinkedIn URL: not localized; the display text is derived exactly as today (`github.com/MaximChernenko`).
  - Publish requires name, title and introduction in English. Ukrainian is available when all three are present; otherwise the whole item is an English Fallback (AD-6).
- **Lifecycle.** Profile Save, Discard and Publish use the same lock, ETag, `edit_version`, `content_version`, deployment status, dispatch and Rebuild as Projects. Project behaviour and every existing test stay as they are.
- **Public output and NDA.** The export carries only allowlisted Profile keys. Profile governance is `{}`, and anything else is treated as NDA-sensitive: fail closed, as AD-9 requires.
- **Visuals.** The Homepage, header and footer keep their exact visual composition.
- **Owner clarifications at approval (2026-12-19).**
  - The introduction stays plain paragraphs, rendered as escaped text in `<p>` elements. No rich-text or Markdown parsing.
  - Contact URLs are validated on parsed `URL` components: scheme `https:`, an exact host from an allowlist (`github.com`; `linkedin.com`, `www.linkedin.com`), no credentials or port, and a non-empty path. E-mail is a validated address, turned into `mailto:` by the code.
  - Singleton uniqueness is enforced by the partial unique index. The fixed revision slug `profile` never enters `slug_registry` and has its own route (`/<locale>/profile/`), so it cannot collide with a Project slug or a `/work/<slug>/` route.
  - In the window between migration and API deploy, an incompatible export fails `deploy-site` before upload, and the served site is never replaced.
  - Deployment status keeps `deriveVisibility` unchanged. The seeded Profile is "Not yet deployed" (or "Status unavailable") until the served `version.json` reaches its version, then Live. "Deploying" appears only with a dispatch attempt or run that covers it, never from a higher `content_version` alone.
  - Profile Preview renders the saved Working Copy everywhere, header, footer and contacts included. Project Preview renders the published Profile, never unpublished Profile changes.
  - Every existing Project behaviour and regression test is preserved.

**Never:**
- No Experience, Skills, Education, primary expertise, readout, Profile page, Work index, nav cells or featured references (13.2, 13.3).
- No Unpublish or Delete, no create endpoint (the Singleton always exists), no generic type registry or framework.
- Never keep a second copy of the identity in code after the Profile is the source.
- Never enter real Experience or other valuable content before 11.7.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Migration | Fresh or existing database | One Published Profile, revision 1, `content_version` +1, Homepage unchanged | An existing Profile is left untouched |
| Save | Valid partial body, current ETag | 200, Pending Changes, new ETag | 422 keeps input; 412 with reason; 428 |
| Publish | Saved Working Copy | Revision n+1, `content_version` +1, one dispatch, then Live | 422 issues; 409 without a Working Copy |
| Discard | Published with Pending Changes | Live revision byte-identical | 409 otherwise |
| UK missing | Ukrainian introduction empty | `availableLocales ["en"]`; UK pages show the English identity with the fallback notice | — |
| Invalid contact | `http:` URL, a foreign host, or a malformed e-mail address | — | 422 on that field |
| Project Preview | Any Project, Profile with Pending Changes | Header and footer from the live Profile, never its Working Copy | — |
| Profile Preview | Saved Working Copy | Homepage, header, footer and contacts all from that Working Copy | — |
| Contact URL | `https://github.com.evil.example/x`, `https://user@github.com/x`, `https://github.com:444/x` | — | 422 on that field |
| Window between migration and API deploy | A new-commit build against the old v1 API | Fails at the schema check; nothing deployed; served site unchanged | Rebuild after the API deploy |

</frozen-after-approval>

## Code Map

- `apps/api/migrations/0010_profile.sql` (new) -- widen `content_item`'s type CHECK to `profile`; unique index `ON content_item (type) WHERE type = 'profile'`. Seed under `WHERE NOT EXISTS`, in this order: item with the Working Copy (LC-1), then revision 1 (`slug 'profile'`, `{en,uk}`, NDA `false`), then `site_state.content_version + 1`, then the item's live pointer, `live_content_version`, `first_published_at` and `edit_version + 1`, with the Working Copy cleared (0003 and 0006 triggers).
- `apps/api/src/application/projects.ts` -- move `lockForWrite`, `latestChange` and the Save, Discard and Publish transaction bodies into `content-lifecycle.ts`, parameterized by a `ContentTypeSpec` {type, schemaVersion, readiness, sensitive, availableLocales, slug, read}. The `project` join and slug registry stay in the Project spec, and the exported `saveProject` and the others keep their signatures.
- `apps/api/src/application/export.ts`, `domain/project-export.ts`, `domain/project-render-model.ts`, `nda.ts` -- patterns for `domain/profile-render-model.ts` and the Profile fold; the live Profile read in the same snapshot, failing closed when it is missing.
- `apps/api/src/adapters/http/projects.ts`, `site.ts` (`dispatchAfterPublish`), `app.ts`, `route-policies.test.ts` -- pattern for `profile.ts`: `GET`/`PUT /profile`, `POST /profile/discard`, `POST /profile/publish`, `GET /profile/preview`, all `owner`. The Project preview response gains the live Profile model.
- `packages/contracts/src/project.ts` (`localized`, `safeTextSchema`, the tier pattern) -- for the new `profile.ts` and `profile-render-model.ts`. `project-render-model.ts`: `EXPORT_SCHEMA_VERSION = 2`, `profile` required in `exportSchema`. `preview.ts`: the Profile preview shape.
- `packages/public-ui/src/site/identity.ts`, `dictionaries.ts`, `compose.ts`, `components/project-view` -- `homePageProps`, `siteHeaderProps` and `siteFooterProps` take the Profile's locale page; `identity.ts` keeps only the monogram (a visual mark).
- `apps/site/app/{[locale],(locale-less)}/page.tsx`, `site-header.tsx`, `site-document.tsx`, `not-found` pages, `fixtures/site-export.json` -- pass `export.profile`.
- `apps/cms/lib/{save,publish,conflict}-flow.ts`, `preview.ts`, `projects.ts`, `nav.ts`, `components/cms-shell` -- parameterize paths, schemas and the noun by kind, leaving the Project copy unchanged; add the Profile nav item before Projects.
- `apps/cms/components/project-editor/*` -- `EditorActions`, `EditorField`, `LocalizedField`, `ConflictBanner`, `ErrorSummary`, `LeaveDialog`, `ConfirmDialog`, `PublishReview` and `SessionBanner` are reused by the new `profile-editor`; `ProjectEditor.tsx` is not grown.

## Tasks & Acceptance

**Execution:**
- [x] `docs/staging-checklist.md` -- commit the pending "Staging site access" row first, as its own commit -- closure convention
- [x] `apps/api/migrations/0010_profile.sql` -- singleton, seed, version -- D2
- [x] `packages/contracts/src/{profile,profile-render-model,project-render-model,preview,index}.ts` (+ tests) -- tiers, availability, contact text, strict model, export v2
- [x] `apps/api/src/application/{content-lifecycle,projects,profile,export}.ts`, `domain/profile-*.ts` (+ unit tests) -- shared core, Profile spec, export fold
- [x] `apps/api/src/adapters/http/{profile,projects,app}.ts` -- routes, preview
- [x] `packages/public-ui/src/site/*`, `apps/site/app/*`, `apps/site/fixtures/site-export.json` -- identity from the Profile; hardcoded copy removed
- [x] `apps/cms/app/profile/{page,preview/page}.tsx`, `components/profile-editor/*`, `lib/profile-form.ts`, flow parameterization, nav -- editor and Homepage Preview
- [x] Integration tests -- the seed is valid under the publish tier and renders exactly today's strings; re-running the seed logic is a no-op; Profile Save, Publish, Discard, 412 and 428 (one HTTP-to-database path each); export v2 contains the Profile; the Project suites pass unchanged
- [x] Playwright -- `e2e/cms/profile.spec.ts` (form, validation, Save, Publish, Discard, Preview EN/UK, axe); `preview-parity` (Profile Preview vs the published Homepage); site `pages`/`header`/`footer` against the v2 fixture
- [x] `README.md` (routes, export v2), AD-4 seed note, a new staging checklist row "Profile on the real origin"

**Acceptance Criteria:**
- Given the deployed 13.1, when a visitor opens `/`, `/en/` or `/uk/`, then the name, title, introduction and contacts are exactly as before, in the same composition, and come from the export.
- Given the Owner edits and Saves the Profile, when Preview opens, then the Homepage with header and footer renders the saved content in EN and UK, marked as Preview.
- Given a Profile Publish, when the CMS shows Live, then the public Homepage, header and footer and every Project page show the new identity, with no hardcoded identity in the build.
- Given the main pipeline after merge, when migration, API deploy and `deploy-site` run in order, then the run is green, the Profile goes from "Not yet deployed" to Live (never "Deploying" without a run), and a Publish or Rebuild afterwards reaches Live.

## Design Notes

- **Rollout.** `0010` runs before the API deploy. For a short window the old API serves v1 to a new-commit build: a Publish or Rebuild in that window fails safely at deploy-site's schema check, before upload, and the main run's own deploy-site (after the API deploy) serves v2. The deployed site never fetches the export. Rollback is a revert, which brings v1 back. No dispatch attempt covers the seed's version, so `deriveVisibility` reports "Not yet deployed" until the main run serves it, then Live. Projects published earlier stay Live throughout.
- **Profile revisions.** They store slug `profile` (AD-8 `/<locale>/profile/`) and take no `slug_registry` row.
- **Introduction editing.** Plain paragraphs keep the composition exact. The CMS edits them in one text area per locale, with paragraphs separated by a blank line; rich text is not needed.

## Implementation Notes

Routine choices and deviations made during the build (no Owner decision was needed):

- **Shared lifecycle core.** `apps/api/src/application/content-lifecycle.ts` holds the lock, the latest-change lookup and the Save, Discard and Publish transactions, parameterized by a `ContentTypeSpec` {type, schemaVersion, subtype, unreadable, readiness, sensitive, availableLocales, slug, read, toRecord}. The Project spec keeps the `project` subtype check (an `EXISTS` on `project` in the lock statement instead of the former inner join; same rows), the slug registry and every exported signature (`saveProject`, `discardProject`, `publishProject`, `WRITE_LOCK_TIMEOUT`, the outcome types are re-exported). `toRecord` and `subtype` were added to the spec list for Save's `RETURNING` row and the subtype check.
- **Sensitivity.** `effectiveSensitivity(governance, "profile")` is an overload of the one AD-9 function: anything but exactly `{}` is sensitive. In practice non-empty Profile governance is refused earlier, by the publish tier (which re-runs the save tier's strict `{}`), so Publish answers 422, not 409; both change nothing. The export fold checks the snapshot and sensitivity as for a Project, plus the fixed slug.
- **Contacts.** URLs are parsed with the runtime's WHATWG `URL` (reached through `globalThis`, as contracts carries no DOM or Node typings). Besides the approved rules, a query or fragment is refused and the value must be in the parser's canonical form (this rejects `https://github.com:443/x`, an uppercase host or a backslash). E-mail is an ASCII dot-atom address with a DNS name of two or more labels. The render model carries each contact's `href` and derived `text`, re-checked by the schema.
- **Fallback.** On an English Fallback the Homepage carries `lang="en"` on the name, title band and introduction, and the existing English Fallback notice under the title band; the header's name gets `lang="en"`. Neither appears otherwise, so the built pages are unchanged (verified: every built page's markup equals `main`'s, scripts and hashed asset names aside).
- **CMS flows.** `save-flow.ts`, `conflict-flow.ts` and `publish-flow.ts` became factories over a `FormKind` (`lib/form-kind.ts`); their Project exports are bound to `PROJECT_FORM_KIND` with unchanged names, signatures and behaviour (every existing CMS unit test passes unchanged). `publishMessage` moved to `project-form.ts` (re-exported) to avoid an import cycle. `EditorField`, `ErrorSummary`, `LocalizedField` (string field names, an id prefix, a plain text area) and `PublishReview` (a `noun`) were widened backward-compatibly; `ProjectEditor.tsx` is unchanged. The Profile editor (`components/profile-editor/ProfileEditor.tsx`) has its own orchestration, mirroring the Project editor's without the create path.
- **Introduction editing.** One text area per Locale; paragraphs split at blank lines, line breaks inside a paragraph become spaces, lines are trimmed and empty paragraphs dropped. Edited name, title and contacts are trimmed; unchanged units are sent as stored.
- **Tests changed because the seed changes the database.** `projects.integration.test.ts` counts Project items only; `publish-schema.integration.test.ts` expects `content_version` 1 after migrating; the export tests expect v2, the seeded Profile and versions one higher; `route-policies.test.ts` lists the seven Profile routes. Contract, preview and site-export tests moved to export v2. Project behaviour assertions are otherwise unchanged.
- **Browser tests.** `e2e/cms/profile.spec.ts` runs in a new `cms-profile` project after `cms-publish` on the editor server, because the Singleton is shared by every test on that server and Project Preview renders its live revision. It adds an English Fallback check through Preview.

## Verification

**Commands:**
- The full gate from CLAUDE.md "Local verification", with `TEST_DATABASE_ADMIN_URL` set -- expected: every step passes.

**Manual checks (if no CLI):**
- Local: Homepage EN/UK screenshots (360 and 1280 px) identical to `main`. Staging after merge: edit, Preview, Publish and Rebuild the Profile; Live on the Homepage and the Project pages.

## Review Triage Log

Quick lens (one context-free reviewer, 2026-12-19), verified against the code:

| # | Finding | Verdict | Route | Evidence and outcome |
| --- | --- | --- | --- | --- |
| 1 | `profile.ts` e-mail rule allows `?`, `#`, `%`, `/`, `&`, `=`; `mailtoHref` does not encode, so `owner?cc=x@example.org` links to another recipient than it shows | medium | patch | Confirmed in the regex. The local part now allows only letters, digits, `.`, `_`, `+`, `-`; five refusal cases added to `profile.test.ts`. |
| 2 | `e2e/cms/profile.spec.ts` `restoreSeed` compares `JSON.stringify` of a `jsonb` body (keys in PostgreSQL's order) with the literal, so the shortcut never fires and every test republishes | low | patch | Confirmed (`jsonb` reorders keys). Compares key-sorted JSON now. |
| 3 | `HomePage.tsx` keys paragraphs by text; Owner-entered paragraphs may repeat (duplicate React keys in client-rendered Preview) | low | patch | Confirmed: no schema forbids equal paragraphs. Keyed by index; keys never reach the DOM. |
| 4 | Plan has no Owner Learning Summary (CLAUDE.md) | real | rejected as a review patch (its fix edits the plan) | Written below as story documentation. |
| 5 | New CMS fields not classified public-facing / Owner-only / operational (CLAUDE.md "Content completeness") | real | rejected as a review patch (its fix edits the plan) | Recorded below as story documentation; the code already keeps governance out of public output. |

After the patches the full gate was rerun on the final tree (see Verification Results).

## Field Classification (CLAUDE.md "Content completeness")

- **Public-facing:** name, professional title and introduction (localized), e-mail, GitHub URL, LinkedIn URL. Whole lifecycle in this story: CMS editing and validation, API contracts and persistence, export and render model, public rendering (Homepage, header, footer, titles, description) with Preview parity, and localization with its empty state (English Fallback). Tests assert each populated field is rendered.
- **Owner-only / operational:** governance (always `{}`; anything else NDA-sensitive) and the lifecycle columns; none reaches the render model or the export.

## Verification Results

Final tree, `TEST_DATABASE_ADMIN_URL` on the PostgreSQL 18 container: the full CI-order gate passed: `build:contracts`, `format:check`, `lint`, `lint:motion`, `typecheck`, `test` (2,544), `test:integration` (629), `test:build` (9), `build`, `tokens:check`, `check:workflows`, `audit:deps`, `check:bundle`, `test:e2e` (288, Chromium). Manual: every built public page's markup (`/`, `/en/`, `/uk/`, the 404s, Project pages) equals `main`'s apart from inline scripts and hashed asset names; CMS Profile editor screenshots at 360 and 1280 px checked. Not run: the Firefox/WebKit `@cross-engine` run (no engine-sensitive change; request it on the PR if wanted); staging (checklist row "Profile on the real origin").

## Owner Learning Summary

- A Singleton fits the same lifecycle as a collection item: what differs is a small spec (type, tiers, sensitivity, availability, slug, read). The lock, ETag, `edit_version`, `content_version` and dispatch code is now one copy for both types.
- Seeding content in a migration means every test database starts with it: tests that assumed an empty database (item counts, `content_version` 0) had to be scoped, which is a real behavioural change, not a regression.
- An export version bump is a deliberate break: an old site build refuses the new export, and the reverse, before upload, so the served site is never replaced by a half-understood build.
- Validating a URL means validating what it will do: parsing it and checking scheme, host, credentials and canonical form is safer than a pattern; the same holds for an e-mail address inside `mailto:` (finding 1).

## Closure (2026-12-20)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green and the Owner's merge approval. Merged as **695a254** (PR #60, pinned to head eea1a02). The PR checks passed (run 50542230276). The `main` run 50558137501 passed every job: `0010_profile.sql` was applied once ("1 migration(s) applied"), the API deployed, and `deploy-site` built from export v2 and served content version 5 (the seed) at 695a254, with the site root public and noindex. Anonymous checks of `/`, `/en/`, `/uk/` and both Locales of the synthetic Project page found the seeded identity exactly. The Owner's staging pass on the real origin (Save, Preview in EN and UK, Discard, Publish, Rebuild site, restore) passed; `deploy-site` runs 50559371899 and 50559716870 served content versions 6 and 7, and one run in between was cancelled before deploying (superseded in the concurrency group). The live Profile now carries an Owner-approved change made during that pass: the English professional title "Senior Full Stack Engineer" (Ukrainian unchanged, "Senior Frontend Engineer"); every other value equals the seed. Recorded in `docs/staging-checklist.md`, row "Profile on the real origin". Cross-engine was not requested (no engine-sensitive change).

