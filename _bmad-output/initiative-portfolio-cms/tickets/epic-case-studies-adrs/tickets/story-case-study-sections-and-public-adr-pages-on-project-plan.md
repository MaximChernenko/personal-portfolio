---
title: 'Story 14.2: Case-study sections and Public ADR pages on Project'
type: 'feature'
ticket: '2'
created: '2026-12-21'
status: 'done'
baseline_revision: '8683424a65a7d081c2ff1de11c85ee8bcec6147b'
route: 'full'
route_source: 'pinned'
risk: 'high'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-profile-homepage/tickets/story-experience-primary-expertise-skills-and-education-in-the-pro-plan.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A Project holds only a summary, role, key outcomes, technologies and period. The Owner cannot publish a case study (FR-8, FR-9) or a Public ADR (FR-11), and stories 14.3, 15.1, 16.1 and 18.1 wait for both.

**Approach:** Add optional case-study sections and ADR sections to the Project body, and carry them through the whole lifecycle: CMS editing, both validation tiers, Publish, export v4, public pages and Preview. Publish gives each new ADR a permanent number within its Project. Each ADR gets its own page at `/<locale>/work/<slug>/adr/<n>/`.

## Boundaries & Constraints

**Owner decisions (2026-12-21):**
- **D1** One story and one PR, built in logical layers. If a Build session fills up, a second one continues on the same branch.
- **D2** On a page with a case study, Technologies is the last numbered section, after Evidence. Plain Projects keep today's order.
- **D3** Context, Key decisions and Evidence form one group for English fallback, with one notice (rules under Localization).
- **D4** Permanent ADR numbering and its publication guarantees, as below.

**Always:**
- **Content model** (body `schema_version` stays 1; every key optional, so stored bodies stay valid):

  | Field | Shape | Tier |
  |---|---|---|
  | `problem` | localized rich text | 1 |
  | `commercialStatement` | localized plain text | 1 |
  | `constraints`, `architecture` | localized rich text | 2 |
  | `keyDecisions[]` | id, localized title, localized plain rationale, optional `adrId` | 2 |
  | `evidence[]` | id, type (Repository, CI, Accessibility, Performance, Process), localized label, `https://` URL | 2 |
  | `adrs[]` | UUID id, localized title, date, localized rich-text context, decision, alternatives, consequences | 2 |

  Role, summary and key outcomes are the existing fields. The Case Study Class is the existing Evidence Label.
- **A case study exists** when any case-study field has content. Publish then requires `problem` in English. ADRs do not need a case study.
- **Publish tier:** every listed decision, evidence row and ADR is complete in English, and every `adrId` names an ADR of the same body. A new field with a Ukrainian value but no English one is refused too. Otherwise 422 names the fields. An unfinished ADR therefore blocks the Project's Publish, because they publish together.
- **Numbering (AD-8):**
  - An append-only registry holds `(item, ADR id, number)`, unique per item and number. The API role may only select and insert.
  - Publish assigns `max + 1` in authored order, under the item's row lock, in the same transaction.
  - Removing an ADR keeps its number reserved. A rejected Publish assigns nothing.
  - Numbers never enter the body or a Save, so a client cannot set one.
- **Localization:**
  - Tier-1 and whole-item fallback keep their rules. A Project with a case study is available in Ukrainian only when `problem` (and a customized statement) is Ukrainian too.
  - On a Ukrainian page, the D3 group is Ukrainian when every part of it that exists in English also exists in Ukrainian; otherwise the whole group is English behind one boundary notice. An absent optional section is not a missing translation. A group with no content shows no notice.
  - On a whole-item fallback page the page notice covers everything, so the group adds no second one.
  - Each ADR falls back to English as a whole, independently of the group, with the indicator on its page and the "англійською" tag on links to it.
- **Commercial statement:** shown only for a Commercial case study; the EXPERIENCE.md default wording is used when the field is empty.
- **NDA:** the Project's own flag covers its sections. The 409 Publish block and the export's fail-closed check do not change. Ids never reach a render model.
- **Presentation:** follow DESIGN.md and V2 frames *04a*, *04b*, *05b* and *07b*. Empty sections render nothing (LR-3). Rail, TOC and page are complete without JavaScript; only the current-station highlight needs it.
- **Theme-safe components, public and CMS:** 17.1 gives both apps a Light theme. Use role tokens only (`--color-*`, `--border-width-frame`, `signal-edge` around every signal fill). Never name a `dark-` token or a literal colour, put nothing focusable on `band`, and never put `ink` text on it (`band-ink` only). A hover, pressed or selected state never relies on a surface-to-surface fill change alone.
- **CMS:** repeatable entries are `EntityCard`s in a `ReorderList`; all fields use the shared rich-text editor, live validation, conflict copy and "changed fields" text.

**Never:**
- Images or illustrative diagrams (15.1), section-level NDA flags or the checklist (16.1), featured Projects (14.3), JSON-LD or sitemaps (18.1), Unpublish or Delete (12.1), glow or other effects (17.2).
- Light tokens, `data-theme`, the Theme switch, the site header component, `site-document.tsx`, the CMS root layout, `cms-shell/`, `styles/_cms.scss`, `e2e/support/axe.ts` or `playwright.config.ts` (17.1).
- A separate Case Study type or page, a global ADR index, an ADR status field, a new token or dependency.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Plain Project | No new field | Page and order unchanged, plus the section navigation (Owner, 2026-12-22) | — |
| First Publish, 3 ADRs | None numbered | 1, 2, 3 in authored order | — |
| Reordered, one added | 1–3 exist | Existing numbers kept; the new one is 4 | — |
| ADR 3 removed, then a new one | 3 was the highest | New ADR is 4; `/adr/3/` is 404 | — |
| Concurrent Publish | Same ETag twice | One succeeds; no gap or duplicate | 412 for the other |
| Decision names a removed ADR | Dangling `adrId` | CMS clears it on removal | 422 at Publish |
| Decision without an ADR | No `adrId` | "No ADR" as plain text | — |
| Group partly translated | Constraints in both Locales, one decision only in English | `/uk/` shows the whole group in English, one notice | — |
| Optional section absent | No architecture; the rest of the group translated | `/uk/` shows the group in Ukrainian, no notice | — |
| Never-published Project in Preview | No registry rows | Provisional numbers, nothing written | — |
| No ADR on the whole site | `adrs` empty everywhere | Site builds; no stray output | — |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/`: `project.ts` (schemas, `PROJECT_FIELDS`, `projectAvailableLocales`, publish tier); `project-render-model.ts` (model, `EXPORT_SCHEMA_VERSION` 3 → 4); `routes.ts` (`adr` path becomes `work/<slug>/adr/<n>/`; remove the unused `case_study` kind); `content-item.ts` (the item gains `adrNumbers`). Reuse the UUID id and trimmed-text rules from `profile.ts`.
- `apps/api/migrations/0011_*.sql`: the registry table and grants, expand-only.
- `apps/api/src/`: `application/content-lifecycle.ts` (a type hook beside `spec.slug`; the revision stays a SQL copy of the Working Copy); `application/projects.ts`, `application/export.ts` (read numbers in the same snapshot); `domain/project-render-model.ts` (numbers as input, `PATH_SEGMENTS`), `project-preview.ts`, `project-export.ts`.
- `packages/public-ui/src/components/`: extend `project-page`, `project-view`, `work-index` (case study and ADR availability). New: rail and TOC, role/problem pairs, decision item, ADR port, evidence board, related records, ADR page with sibling nav, external marker, statement note, and the Tier-2 form of `language-availability-indicator`. The rail highlight is a small client leaf without contracts or zod.
- `packages/public-ui/src/site/`: `compose.ts` (`projectPageProps`, `workIndexProps`, `currentSection`, new `adrPageProps`), `dictionaries.ts` (new keys; Ukrainian dates need genitive month names).
- `apps/site/`: new `app/[locale]/work/[slug]/adr/[number]/page.tsx`. With no ADR it builds one placeholder under `NO_PROJECTS_PARAM`, which `finalize-export.mjs` already deletes. Extend `fixtures/site-export.json`.
- `apps/cms/`: `lib/project-form.ts` has a fixed key per field; follow the per-entry keys of `lib/profile-form.ts`. `components/project-editor/ProjectEditor.tsx` (new sections as separate components, like `profile-editor/ExperienceFields.tsx`). `lib/preview.ts` and `PreviewPage.tsx`: an `adr` query parameter; the item's own ADR links stay in Preview.

## Tasks & Acceptance

**Execution:**
- [x] Create `story/14-2-case-studies-adrs` from `main`, and prepare the 17.1 worktree once (the 17.1 plan moves there and is never committed here). Commit 1 is the 14.1 closure: its plan, `deferred-work.md`, `docs/staging-checklist.md`, only the changes already in the tree.
- [x] Contracts, with unit tests for every rule and matrix row a schema can decide.
- [x] Migration, Publish hook, builder, Preview and export, with integration tests for numbering, grants and concurrent Publish.
- [x] Public components, compose, dictionaries, the ADR route and the fixture.
- [x] CMS sections and Preview of ADR pages.
- [x] Playwright and axe, once per new template: case-study page and ADR page. Parity covers one of each.
- [x] AD-4, AD-8 and AD-24, EXPERIENCE.md "Page compositions", README, and the staging row.

**Acceptance Criteria:**
- Given a published case study, when either Locale opens, then summary, role, problem and key outcomes precede everything else, and the Evidence Label is text near the title.
- Given an ADR URL, when it is opened directly, then the page is complete, links back to its Project and offers its siblings.
- Given a saved Project, when it is published and reopened, then every new field round-trips and appears where intended on the public page and in Preview.
- Given 320 px, 200% text or a keyboard only, when either new template is used, then nothing is lost, clipped or unreachable, and axe reports no serious or critical violation.
- Given a Commercial case study in Preview, when it renders, then the statement sits under the title; Publish still answers 409.

## Design Notes

- **Registry instead of a number in the body.** The body would let a Save carry a number, and Publish would have to rewrite content that today is copied unchanged. A table gives the uniqueness AD-4 asks the database to enforce. AD-8's "stored on the section" is updated to match.
- **Editor weight.** Each ADR adds eight rich-text values. Mount a card's body when it is first opened and keep it mounted afterwards, so history survives. Check the 1 MiB request limit at the maximum counts.
- **Release order.** As with export v2 and v3, the API deploys before the site, and the old site keeps serving if a build is refused. Reverting after new content is saved needs that content removed first, because older strict schemas refuse it.

**Risks:** numbering is permanent, so an error cannot be corrected after Publish; this story is about the size of 13.2 and 13.3 together; `project-form.ts` changes shape under existing editor tests.

**Parallel work with 17.1.** This branch owns contracts, API, migrations, the fixture, Project, Work and ADR components, `ProjectEditor.tsx`, `project-form.ts`, `finalize-export.mjs` and the 14.1 closure. New CMS sections get their own style files. Shared files, small additions only: `dictionaries.ts`, `compose.ts` (not `siteHeaderProps`), `public-ui/src/index.ts`, `PreviewPage.tsx`, `apps/cms/lib/preview.ts` (`previewPath` takes one options object), `e2e/site/pages.ts`, README. `ProjectEditor.module.scss` belongs to this branch; 17.1 reports a Light problem there instead of editing it before integration.

**Not this branch's files (17.1 owns them):** tokens and `tooling/tokens.mjs`, the theme module, `site-document.tsx`, `site-header/`, the CMS layout, `cms-shell/`, `styles/_cms.scss`, existing CMS control styles, `Preview.module.scss`, `playwright.config.ts`, `e2e/support/axe.ts`, `verify.mjs`, `public-ui/package.json`. If one of them must change, stop and report why. DESIGN.md, EXPERIENCE.md, the architecture document, `deferred-work.md` and `docs/staging-checklist.md` are shared too: small additions only. Never touch `~/Desktop/personal-portfolio-17-1` or its container `portfolio-pg18-17-1` (port 54319).

**If this branch merges second:** merge `main` in and resolve shared files keeping both sides. Then:
- keep the `theme` and `adr` Preview parameters across every in-Preview link;
- run the full gate: 17.1's `axe.ts` then checks every state in both themes, including the new pages and editor sections;
- add one Light parity case for the case-study page and one for an ADR page;
- have the Owner review the case-study page, an ADR page and the new CMS sections in both themes, at 360 and 1280.

## Verification

**Commands:**
- The full gate in CLAUDE.md "Local verification", with `TEST_DATABASE_ADMIN_URL` on port 54318 -- all pass. Run `pnpm test:e2e` only while the 17.1 session is not using ports 3100–3103.
- The `cross-engine` PR label -- Firefox and WebKit pass (sticky rail, new layouts).

**Environment:**
- Node 26.13.0: prefix commands with `PATH="$HOME/.nvm/versions/node/v26.13.0/bin:$PATH"` (the default shell has Node 24).
- PostgreSQL: container `portfolio-pg18`, `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres`.
- Ports 3100-3103 are shared with the 17.1 session. If Playwright reports a port in use, wait in the background until `lsof -nP -iTCP:3100-3103 -sTCP:LISTEN` finds nothing, then run again. Never kill a process this session did not start, and never change the ports.
- No commit: the changes stay uncommitted for the Owner's review.

**Manual checks:**
- Owner visual review of the case-study and ADR pages and the CMS sections, from the shipped build.
- Staging: publish a Personal Project with a case study and two ADRs, open each ADR URL directly in both Locales, and record the row.

## Implementation Notes

Routine choices made during the build (no Owner decision needed):

- **Limits:** 12 key decisions, 20 evidence rows, 20 ADRs; titles and labels 160 characters, rationale and statement 600. 20 ADRs with eight 2,000-character Ukrainian texts each fit the 1 MiB request limit (unit test); past it the editor's existing size message applies.
- **Save tier:** each list refuses a duplicate or non-UUID id, a non-`https://` link and an impossible date. Every completeness rule is publish-tier.
- **Registry:** `project_adr_number` (migration 0011), with an update-refusing trigger for every role beside the grants. The one numbering rule is `domain/adr-numbers.ts`, shared by Publish and Preview. The builder refuses an ADR without a number, so the export fails closed.
- **Item response:** `adrNumbers` holds every registered number, removed ADRs included. Save now answers with the item as Read returns it (one more statement in its transaction), so all writes return the same shape.
- **Render model:** the case study is `caseStudy { problem, statement?, detail? }` per Locale; `detail` is the D3 group with its own `lang`; `adrs` are ordered by number, each with its own `lang`. A statement reaches the model only on a Commercial Project.
- **Rail:** one list drawn as a sticky column from 1100 px and as a row of squares below it. Technologies is a numbered section (D2), so it is also a station. The rail sticks only in a viewport at least 30rem tall.
- **ADR page:** the notice is the boundary string "Далі текст англійською", because an English-only ADR is not a missing translation. "n of m" is the place among the live ADRs, not the number (Owner, 2026-12-22). The position is not set in capitals: a Ukrainian capital "З" reads as a 3.
- **Key outcomes** stay one rich-text field, so DESIGN.md's Key outcome row does not apply.
- **Level nav:** an ancestor may carry a `lang` (the Project title above its ADR); that label wraps and the ADR id stays whole.
- **CMS:** the ADR date is a full-date picker built from the month picker's parts (Owner, 2026-12-22), the Commercial statement shows only while the label is Commercial or it still holds text, and [Copy my changes] copies a changed section in full. The new CMS browser tests live in `editor.spec.ts` and `preview.spec.ts`, because `playwright.config.ts` (17.1's) lists the editor specs by name.
- **Contracts typings:** `RichTextSchema` is a named interface. The deeper model made TypeScript emit `any` in the declarations; naming it also cut them from 3.6 MB to 0.2 MB.

**Field classification (CLAUDE.md "Content completeness").** Public-facing: `problem`, `commercialStatement` (Commercial only), `constraints`, `architecture`, `keyDecisions` (title, rationale, the linked ADR as its number), `evidence` (type, label, link) and `adrs` (title, date, four texts, number). Owner-only: every entry id. The registry row is operational; its number is public in the ADR's address.

**Verification (2026-12-22):**

- After the review patches: the full gate of CLAUDE.md "Local verification" in CI order, Node 26.13.0, PostgreSQL 18 on port 54318: every step passed (unit 2,827, integration 650, build regression 11, Chromium 389).
- After the Owner's refinements 1 to 7: focused checks only (Owner). 348 unit tests of the CMS and `public-ui`, 310 Chromium tests (site and editor projects), the 85 `@cross-engine` tests on Firefox and on WebKit, types, lint, motion lint, tokens and the public bundle. The Publish and Profile browser specs passed before the rail's last naming change.
- After refinement 8: 80 unit tests of `public-ui` and 50 Chromium tests (ADR and case-study pages, axe, Preview parity).
- **Owner visual approval:** 2026-12-22, all refinements included.
- **On the combined tree with 17.1:** the full gate in CI order passed (unit 2,888, integration 650, build regression 11, Chromium 472), then the 106 `@cross-engine` tests on Firefox and on WebKit. A first run found that the suggested button fix showed Publish Review's phone-only [Cancel] on desktop; it now changes the fill only.
- **After the Owner's last refinements (final tree, 2026-12-22):** every step of the full gate passed: unit 2,888, integration 650, build regression 11, Chromium 476; then the 106 `@cross-engine` tests on Firefox and on WebKit. In a first run one integration test of `owner-admin` (untouched here) got a 401; the suite passed when run again by itself. The cause is not confirmed (`deferred-work.md`).
- **Owner's final visual approval:** 2026-12-22, the integration, every refinement and the sign-in Theme switch included.
- **PR CI, merge and staging:** see "Closure".

## Owner Learning Summary

(AI-generated.) A number that is part of a public address belongs outside the editable content: a separate append-only table lets the database itself guarantee "unique and never reused", and a Save has nowhere to put a number. Preview can still show the right number, because it runs the same rule without storing the result.

## Closure (2026-12-22)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's merge approval and the Owner's staging approval (2026-12-22). Merged as **60d20dc** (PR #66, merge commit pinned to head c491f5d; the branch also carried the closures of 14.1 and 17.1).

- **PR checks:** CI run 50941328321 and the requested cross-engine run 50941329736 (Firefox and WebKit) passed on attempt 1.
- **`main` run 50942563367:** every job passed on attempt 1: Staging migrate applied `0011_project_adr_number.sql`, Staging deploy (API revision `portfolio-api-staging-00021-p7p`, 100% of traffic), `deploy-site` (export schema version 4, content version 10 at 60d20dc) and Staging smoke (7 of 7).
- **Existing content:** the 11 public staging pages answered the same before and after; the four Project pages gained only the section navigation.
- **Staging:** the Owner's manual check passed. Recorded in `docs/staging-checklist.md`, row "Case study and Public ADRs".
- **Follow-ups** in `deferred-work.md`: the `owner-admin` test's 401 (cause not confirmed), and in-page section navigation for the CMS editors.

## Plan Change Log

**Owner review, 2026-12-22:** visually approved, with these refinements (the frozen matrix row "Plain Project" was renegotiated by point 6):

1. ADR date: a full-date picker sharing the month picker's trigger, popover and grids; the stored `YYYY-MM-DD` and its rules unchanged, no time zone involved (`lib/calendar.ts`).
2. Code blocks: the text inside `pre` takes the block's `code-mono` role instead of the browser's monospace (public pages and Preview; the CMS editor already did).
3. Dropdowns in entity cards open above the cards after them.
4. Key decisions: only the ADR link lights its wire and edge.
5. Section navigation: the last section is current at the page's end; an anchor's section is current until the reader scrolls.
6. One section navigation for every Project page, from three numbered sections (`section-rail`, formerly `case-study-rail`).
   The nav is named by `aria-label`, like the site's other navs: Playwright's Firefox 159 crashes when a script resolves its `aria-labelledby` twice.
7. The ADR position reads "n of m". The limits (12, 20, 20) are approved.
8. The ADR footer always shows its three slots; a missing neighbour is a muted "—" instead of a link.

**Integration with 17.1, 2026-12-22** (`main` at 2b23756 merged in, then 17.1's closure; handoff approved by the Owner):

1. Preview keeps `theme` and `adr` together across every in-Preview link, the bar and the Language Switch. It is keyed by the Project only, so a change of language or theme loads nothing again.
2. Every Project and Profile Preview opened from an editor starts in the CMS's current theme, read when it opens. Inside Preview the theme changes on its own and never touches a stored preference.
3. Secondary buttons in the state block, banners and dialogs show the raised plate instead of the page ground (`ProjectEditor.module.scss`); the Dark fill there changes from `#0b0d10` to `#15191e`.
4. The Evidence board's inset is the same in both themes, so a theme switch moves nothing on the new pages (tested). No new pair of colour roles was needed.
5. Light parity, pixels included, for the case-study page and an ADR page.

**Owner refinements after the integration, 2026-12-22** (the rest of the combined implementation approved, Light included), in the shared components, so Preview has them too:

1. The rail's EN marker continues the section title's text and wraps with it, whole. Below `bp-wide` it stays under its square.
2. In Light the ADR port's face takes a `data` tint on hover, focus and press. Dark, the decision row and "No ADR" are unchanged.
3. The ADR footer's language tag has a wider space before it, and the title's underline ends with the title. The three slots are unchanged. The same in Related records and the Work index (Owner, second pass).
4. In the CMS in Light a focused field, an open Select or date picker and a dragged chip have a 2px `focus` edge, and a hovered Select or date picker a 2px edge: their `ink` hairline did not show. Dark is unchanged.
5. The rail keeps the tick's place at every station, and the current title's weight no longer changes its width, so a change of section moves nothing.
6. The CMS sign-in page has the Theme switch (17.1 had left it out). The CMS stays English only, so it has no language switch.

## Review Triage Log

Quick review, 2026-12-22, one reviewer. Four findings, all patched.

| # | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|
| 1 | An evidence link that passes `evidenceUrlSchema` can crash Preview and every site build (`compose.ts`, `new URL(url).host`) | high | patch | Reproduced: `https://999.999.999.999/`, `https://1.2.3.4.5/`, `https://example.123/x` and `https://[::::]/` pass the schema and `new URL` throws on each. A published one would fail every later export build. (`https://xn--a/`, also cited, parses in Node.) |
| 2 | Focus after a structural edit bypasses `focusFor` (`ProjectEditor.tsx`) | low | patch | The element branch calls `.focus()` directly; the same branch in `ProfileEditor.tsx` uses `focusFor`. Its targets include buttons, so a tap could show the keyboard ring. |
| 3 | The Preview failure message does not name the missing problem (`apps/cms/lib/preview.ts`) | medium | patch | Constraints alone make `problem` required in English, the builder's issues are dropped, and the sentence lists only entries and ADRs, so every listed requirement looks met. |
| 4 | EXPERIENCE.md and DESIGN.md rows still describe the old Related records, rail stations and ADR ports | medium | patch | EXPERIENCE.md lines 283, 287, 289 and 344 and DESIGN.md line 996 contradict the rows this change updated;  14.3 and 15.1 build from them. The same words in flow UJ-2 (steps 2, 4 and 7) were corrected too. |
