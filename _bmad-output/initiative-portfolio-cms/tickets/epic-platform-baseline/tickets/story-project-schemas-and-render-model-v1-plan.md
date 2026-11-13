---
title: 'Project schemas and render-model v1'
type: 'feature'
ticket: '6'
created: '2026-11-12'
status: 'done'
baseline_revision: 'bc3ce28f7269cf67559f74f4b48cb92cc6b8affb'
route: 'full'
route_source: 'auto'
risk: 'high'
review: 'thorough'
review_source: 'pinned'
lenses_ran: ['blind-hunter', 'edge-case-hunter', 'verification-gap', 'intent-alignment', 'owner-only-smuggling']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/evidence/sp-f4a-rich-text.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Epics 5 (API Save/Publish), 6 (public page), 8 (CMS editor, render-model builder 8.7) and 9 (Publish, export 9.6, site-sync) build in parallel against a Project shape that does not exist yet. Without one contract for the persisted body, the two validation tiers and the public render model, each unit would invent its own, and Owner-only data could reach public output (R9; AD-6, AD-18, AD-24).

**Approach:** Add three browser-safe Zod modules to `packages/contracts`: the AD-18 rich-text paragraph/text subset with SP-F4a rules R1–R6; the Project body and governance schemas with a save tier, a publish tier and one field classification table; and Project render-model v1 with the versioned export schema. Contract tests prove the tiers, the allowlist and the classification.

## Boundaries & Constraints

**Decisions (Owner, 2026-11-12):**
- **Plan length:** keep the three schemas in one plan; rich text is not split into another story.
- **Field set (option A).** Wire names camelCase. Body:

  | Field | Kind | Localization | Publish | Exposure | Source |
  |---|---|---|---|---|---|
  | `title` | plain single-line text | Tier-1 | required (`en`) | public | FR-4/PRD-H3, glossary Tier-1 |
  | `summary` | rich text | Tier-1 | required (`en`) | public | FR-8, glossary Tier-1 |
  | `role` | rich text | Tier-1 | required (`en`) | public | FR-8 |
  | `keyOutcomes` | rich text, one outcome per paragraph | Tier-1 | required (`en`) | public | FR-8, UX Key outcome row |
  | `technologies` | list of short names; no leading/trailing whitespace; unique ignoring case | not localized | optional | public | FR-8 |
  | `period` | `{start:{year,month}, end?:{year,month}}`; omitted `end` = ongoing | not localized | optional; end ≥ start when present | public | FR-24, PRD-H1 |

  Governance (AD-4, separate from the body):

  | Field | Kind | Publish | Exposure | Source |
  |---|---|---|---|---|
  | `evidenceLabel` | `commercial` \| `personal` | required | public | FR-9, PRD-H2 |
  | `ndaSensitive` | boolean; must be `true` while Commercial | — | Owner-only | FR-9, PRD-H2, AD-9 |

  Media is excluded (epic 15, Launch).
- **`keyOutcomes` are qualitative-friendly.** Publish requires only that the English field contains text. No numeric, metric or format rule is applied to outcomes.
- **Size limits (option A), each applied independently per field and per locale:** `title` 1–200; each rich-text field ≤ 200 paragraphs and ≤ 20,000 characters of text summed over its text nodes; `technologies` ≤ 30 unique items of 1–60; `period` years 1900–2100, months 1–12.
- **Length semantics:** every limit counts Unicode code points, measured only after the value is proven well-formed UTF-16 (so astral characters such as emoji count as 1, combining marks count separately). One shared length helper serves every limit.
- **Text safety (option A), one shared rule for every user-controlled string (`title`, each `technologies` item, each rich-text text node):** non-empty; well-formed UTF-16; no U+0000–U+001F except TAB (U+0009); no DEL (U+007F); no C1 controls U+0080–U+009F; no U+2028 (Line Separator) or U+2029 (Paragraph Separator); no U+202A–U+202E (bidi embeddings and overrides); no U+FEFF; no tag characters U+E0000–U+E007F. Allowed: TAB, LRM, RLM, isolates U+2066–U+2069, ZWJ, ZWNJ, NBSP, combining marks and all other Unicode. This subsumes R4 and R6 for plain strings too, so no stored string carries `\r` or `\n`.
- **Text-safety extension (Owner, 2026-11-12, at plan approval):** C1 controls and U+2028/U+2029 are rejected because the MVP content model does not need them and the separators may cause edit-path loss like CR/LF did in SP-F4a. This is general text-safety policy, not a change to the SP-F4a findings: R1–R6 stay exactly as accepted.
- **Build-review decisions (Owner, 2026-11-12, after the `bmad-build` review):** (1) `period.end` may be omitted in the body and the render model; omitted means ongoing, a present end must not precede the start; no ongoing flag or "Present" sentinel. (2) `technologies` items reject empty, whitespace-only and leading/trailing-whitespace names and case-insensitive duplicates (`React`/`react`); values are never trimmed, normalized or deduplicated. (3) Publish-tier required text and render-model text need visible content: whitespace, default-ignorable and format characters, joiners, combining marks and direction controls never count on their own, but stay allowed inside meaningful text. Drafts stay saveable. (4) Text safety also rejects U+FEFF and U+E0000–U+E007F; no blanket noncharacter ban. (5) Empty locale maps and empty arrays stay valid at Save; canonical persistence is not this story's. Confirmed: `ndaSensitive` optional at Save and its absence is never an NDA clearance; a full 40-character SHA-1 `commit` for export v1; render-model `technologies` present, possibly empty; the reviewed render-model invariants stay; 8.7 serializes the parsed, allowlisted result, never the input object.
- **Evidence Label (option A):** required by the publish tier from the MVP. The schema never converts, defaults or rewrites governance values to make validation pass. A Commercial Project that passes the publish tier is still refused by epic 9's MVP NDA/Commercial block (409, story 9.5), not here. A Personal label exempts nothing: every other rule still applies.

**Always:**
- Persisted content, API wire shapes and public render data stay three distinct schemas. The render model is defined by an explicit public allowlist, never by copying the body and stripping private keys.
- Rich text enforces R1–R6 exactly as accepted in SP-F4a: R1 ≥1 paragraph; R2 ≤1 text node per paragraph; R3 empty paragraph is `{"type":"paragraph"}` with no `content`; R4 text non-empty, no U+0000, well-formed UTF-16; R5 strict objects, no `attrs`, `marks` or unknown keys; R6 no `\r`/`\n` in text. Invalid input is rejected, never repaired, stripped or normalized.
- Every schema is a strict object. Unknown keys fail at every level.
- Save tier: incomplete Drafts pass, including an empty body. Wrong type, oversize value, unsafe character or disallowed rich-text node fails with a Zod issue whose `path` names the field. Publish tier = save tier plus required English fields with visible text, required Evidence Label and `period` order. Missing Ukrainian fields never fail it.
- One `PROJECT_FIELDS` classification covers every body and governance field with the attributes and source above. `tsc` and a test fail when a field is unclassified.
- Internal targets in render models are `RouteRef`s, never URL strings. English Fallback is whole-item and pre-resolved per locale (AD-6, AD-19).
- Export: strict, carries `exportSchemaVersion` (literal 1), `contentVersion`, the API `commit` and the live Project render models.
- Reuse `localeSchema`, `slugSchema`, `routeRefSchema`. Named exports only, re-exported by name from `src/index.ts`.

**Never:**
- No Tiptap or other editor import, converter or normalizer (AD-18).
- No render-model builder, endpoint, DB column, migration, editor UI, publishing pipeline, MVP 409 block, `slugify`, upgrade-function registry or Work-index ordering (8.7, 5.x, 8.x, 9.x, Work-index follow-up).
- No fields beyond the table above. No Media, Case Study, ADR, link, list, mark, `hardBreak` or reference node (SP-F4, epic 15).
- Neither `ndaSensitive`, `first_published_at` nor any other governance internal enters a render model or the export.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Empty Draft | `{body:{}, governance:{ndaSensitive:false}}` | save passes; publish fails naming each required English field and `evidenceLabel` | issue paths e.g. `body.title.en`, `governance.evidenceLabel` |
| Ukrainian missing | required `en` fields and label set, no `uk` | save and publish pass | none |
| Qualitative outcome | `keyOutcomes.en` = "Shipped the first accessible release." | publish passes | none |
| Wrong type / oversize | `title.en: 42`; 201-code-point title; 201 paragraphs; 20,001 characters | save fails | issue at that field |
| Code-point boundary | `title.en` = 200 emoji (400 UTF-16 units) | save passes; 201 emoji fails | issue at `body.title.en` |
| Out-of-subset rich text | HTML string, `heading`, `marks`, `attrs`, link with `javascript:` href, paragraph in paragraph | save fails | issue inside that field |
| Non-canonical rich text | `content: []` doc, `content: []` paragraph, two text nodes, empty text, `\n`, `\r`, U+0000, lone surrogate | save fails (R1–R6) | issue inside that field |
| Unsafe characters | BEL, ESC, DEL, U+0080, NEL U+0085, U+009F, U+2028, U+2029, U+202E, U+FEFF or a tag character U+E0000–U+E007F in `title`, a `technologies` item or a text node | save fails | issue at that string |
| Legitimate Unicode | TAB, LRM, RLM, U+2066–U+2069, ZWJ, ZWNJ, NBSP U+00A0 (first code point after C1), combining marks, Ukrainian, NFD | save passes, value unchanged | none |
| Reference by slug/URL | extra body key such as `relatedProject: "other-slug"` or `"/en/work/x/"` | save fails | unrecognized key |
| Commercial lock | `evidenceLabel:'commercial', ndaSensitive:false` | save fails, value not changed | issue at `governance.ndaSensitive` |
| Commercial, locked | `commercial` + `ndaSensitive:true`, complete body | both tiers pass; 409 refusal is 9.5's | none here |
| Whitespace-only required | `summary.en` whose only text is spaces | publish fails | issue at `body.summary.en` |
| Invisible-only required | `title.en` of only ZWSP, LRM/RLM, isolates, joiners, combining marks or Hangul fillers | save passes, publish fails | issue at that field |
| Meaningful Unicode text | required fields with isolates, LRM, emoji ZWJ sequences, combining marks, Ukrainian | publish passes, value unchanged | none |
| Period order | end before start | save passes, publish fails | issue at `body.period` |
| Ongoing period | `period: {start}` with no `end` | save, publish and render model pass | none |
| Period sentinel | `end: "Present"` or an `ongoing` key | save fails | issue at `body.period` |
| Unsafe technology | `" "`, `" Go"`, `"Go "`, or `["React", "react"]` | save fails | issue at that item |
| Smuggled key | render model with `ndaSensitive`, `firstPublishedAt` or `body` at top or locale level | rejected | unrecognized key |
| Fallback mismatch | `uk` fallback while `uk` ∈ `availableLocales`; `en` fallback; fallback page `lang:'uk'` | rejected | refinement issue |
| Internal link as string | `route: "/en/work/x/"` | rejected | invalid RouteRef |
| Export | `exportSchemaVersion: 2`, missing `contentVersion`, extra key, duplicate slug | rejected, naming the problem; valid version-1 export passes | issue path |

</frozen-after-approval>

## Code Map

- `packages/contracts/src/locale.ts` -- `LOCALES`, `localeSchema`. Use for locale maps and `availableLocales`.
- `packages/contracts/src/routes.ts` -- `routeRefSchema`, `slugSchema`. The render model's per-locale `route` is a `project` RouteRef; `slug` reuses `slugSchema`. Do not change. `MediaRef` stays unused.
- `packages/contracts/src/problem.ts` -- `validation_failed` (422) is what 5.x returns for these issues. No change, no new code.
- `packages/contracts/src/index.ts` -- add named re-exports only.
- `packages/contracts/tsconfig.build.json` -- already excludes `*.test.ts`. `tsconfig.json` is `nodenext`: relative imports need `.js`.
- `tooling/contracts-browser-bundle.test.mjs` -- bundles `src/index.ts`, so the new modules are covered. No change.
- `vitest.config.mts` -- already includes `packages/*/src/**/*.test.ts`.
- `eslint.config.mjs` -- contracts has zero allowed edges. No change.
- `.../evidence/sp-f4a-harness/candidate.ts` -- reference for the R1–R6 shape and the well-formed-UTF-16 check. Read only; never import (disposable harness outside the workspace).
- `docs/contribution-log.md` -- add a "Story 1.6" section after "Spike SP-F4a", in the 1.4 format.

## Tasks & Acceptance

**Execution:**
- [x] Branch `story/1-6-project-schemas-and-render-model` from `main`; set `baseline_revision` to the full `main` SHA.
- [x] `packages/contracts/src/text.ts` -- the shared text-safety rule and code-point length helper, `safeTextSchema(min, max)`; used by every user-controlled string.
- [x] `packages/contracts/src/rich-text.ts` -- `RICH_TEXT_LIMITS`, `richTextSchema` (R1–R6, text safety, limits), `RichText` type, `richTextHasText(doc)` (any visible character, per the build-review decisions).
- [x] `packages/contracts/src/project.ts` -- `PROJECT_FIELDS` (`as const satisfies` over body + governance keys), `projectBodySchema` and `projectGovernanceSchema` (strict, save tier, fields optional), `projectSaveSchema` and `projectPublishSchema` over `{body, governance}`, `PROJECT_BODY_SCHEMA_VERSION = 1`, `projectAvailableLocales(body)` (a locale is available when every required Tier-1 field has text in it).
- [x] `packages/contracts/src/project-render-model.ts` -- `projectRenderModelSchema` (Design Notes) with fallback refinements; `EXPORT_SCHEMA_VERSION = 1`, `exportSchema` with a duplicate-slug refinement; inferred types.
- [x] `packages/contracts/src/index.ts` -- named re-exports.
- [x] `packages/contracts/src/{text,rich-text,project,project-render-model}.test.ts` -- every I/O-matrix row; every R1–R6 case from the SP-F4a negative set; each limit at and over its boundary, including astral and combining characters; text-safety range boundaries in `text.test.ts`, applied once to each string kind: U+001F rejected and U+0020 allowed, U+007E allowed and U+007F rejected, U+0080 and U+009F rejected and U+00A0 allowed, U+2027 allowed, U+2028 and U+2029 rejected, U+202A and U+202E rejected and U+202F allowed, U+2066–U+2069 allowed; classification contract tests: classification keys equal the body and governance schema keys, the render model's localized keys equal the public localized fields, and a recursive walk of the render-model and export shapes finds no Owner-only field name.
- [x] `docs/contribution-log.md` -- Story 1.6 plan decisions and implementation entries.
- [x] This plan -- Owner Learning Summary covering the two tiers and why the render model is an allowlist.

**Acceptance Criteria:**
- Given the save and publish schemas, when the matrix bodies are validated, then each passes or fails exactly as listed, and every failure's issue path names the field (Req 1, 2, 3, 7).
- Given `PROJECT_FIELDS`, when a field is added to the body or governance schema without a classification, then `pnpm typecheck` or the contract test fails (Req 4).
- Given a render model or export carrying any key outside the allowlist at any depth, when it is parsed, then it is rejected; and the shape walk proves no Owner-only field is reachable (Req 4, 5, 6).
- Given any failing input, when it is validated, then the input object is unchanged and no corrected value is returned.
- Given `packages/contracts`, when `pnpm test` bundles it, then it still contains no Node built-in, and no editor package appears in `packages/contracts/package.json` (AD-18).

## Design Notes

**Render model v1 (one per live Project, fallback pre-resolved):**

```ts
{ kind: "project", slug, availableLocales: ["en"],          // non-empty, unique, contains "en"
  evidenceLabel: "personal", technologies: [...], period?: {...},
  locales: {
    en: { lang: "en", fallback: false, route: {kind:"project",locale:"en",slug}, title, summary, role, keyOutcomes },
    uk: { lang: "en", fallback: true,  route: {kind:"project",locale:"uk",slug}, /* English content */ } } }
```

Refinements: `fallback` ⇔ locale ∉ `availableLocales`; `en` never falls back; a fallback page has `lang: "en"`; `route.locale` equals its key and `route.slug` equals `slug`. Components read `lang` and `fallback`; they never compute them (AD-19). Pre-resolving duplicates English text in the export but keeps fallback logic in the builder only.

**Why tiers wrap `{body, governance}`:** AD-4 keeps governance in separate W columns, but publish rules span both (Evidence Label required, Commercial ⇒ NDA). Two schemas, one tier wrapper.

**Plain strings:** empty strings are rejected at save; writers omit absent values, mirroring R3. The publish tier also requires visible text in required fields.

**Links and references (Req 3, 7):** the MVP subset has no link node and the Project has no URL or reference field, so every link, slug reference and URL reference is rejected by strictness. Tests prove each case. `itemId` and URL schemas arrive expand-only with the stories that add references or links (Case Study parent, SP-F4).

**Schema version:** `PROJECT_BODY_SCHEMA_VERSION` is a constant; AD-4 derives `schema_version` onto the revision, so the body holds no version key and no upgrade function exists yet.

**Rejected code points, one table:** keep the forbidden ranges in a single constant in `text.ts` (U+0000–U+0008, U+000A–U+001F, U+007F–U+009F, U+2028–U+2029, U+202A–U+202E) so the rule and its tests read from one place.

## Verification

**Commands:**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm build && pnpm tokens:check && pnpm check:workflows` -- expected: all pass.
- `pnpm test:e2e` -- run once on the final tree; `pnpm build` rebuilds every app.

**Review:** high risk. The `bmad-build` review runs `thorough`, plus an independent pass that tries to smuggle an Owner-only value into a render model or export (ticket Notes, DoD 5).

## Implementation Notes

Status: *implemented* and *verified* locally, reviewed (`thorough` plus the independent smuggling pass, DoD 5; see the Review Triage Log). Not *done*: nothing is committed, CI has not run on this branch, and `done` needs the Owner's authorization (DoD 9). The story names no documented manual check or external gate.

- **Modules.** `text.ts` holds the one forbidden-code-point table (`FORBIDDEN_CODE_POINT_RANGES`), `codePointLength` (throws `TypeError` on malformed text, so a length is never measured before the well-formed check), `hasVisibleText` (at least one code point that is not White_Space, Default_Ignorable_Code_Point, a mark, a control, a format character or U+2800) and `safeTextSchema(min, max)`. Every user-controlled string goes through `safeTextSchema`: title (1–200), each `technologies` item (1–60) and each rich-text text node (1–20,000; the doc-level sum is checked separately). A string reports one issue for malformed UTF-16 or the first forbidden code point, else one length issue.
- **Rich text.** `richTextSchema` encodes R1–R6 with strict objects; R2 and R3 are `content: array.min(1).max(1).optional()`, R1 is `doc.content.min(1)`, R4/R6 come from the text rule. Issue messages name the SP-F4a rule. The 20,000-character limit is a doc-level refinement summing code points over text nodes; a single oversized node therefore reports both its own and the field's issue.
- **Project.** `projectBodySchema` and `projectGovernanceSchema` are strict with every field optional; locale maps are strict `{en?, uk?}` objects (`satisfies Record<Locale, …>`). The Commercial ⇒ NDA lock lives in the governance schema (save tier) and reports at `governance.ndaSensitive` without touching the value. `projectPublishSchema` = `projectSaveSchema` plus one refinement: every `PROJECT_FIELDS` body field with `localization: "tier1"` and `publish: "required"` must have visible English text (`body.<field>.en`), `evidenceLabel` must be set, and `period.end ≥ period.start` (`body.period`). `projectAvailableLocales` uses the same Tier-1 required-field list.
- **Classification.** `PROJECT_FIELDS` is `as const satisfies Record<ProjectFieldName, ProjectFieldClassification>`, where `ProjectFieldName` is `keyof ProjectBody | keyof ProjectGovernance`, so a missing or extra classification fails `tsc` (proved by a `@ts-expect-error` line). Tests also compare the classification keys per group with the schema keys at runtime and at the type level.
- **Render model and export.** Written field by field as an allowlist. Refinements: `availableLocales` unique and containing `en`; per Locale, `fallback` ⇔ Locale ∉ `availableLocales`; `lang` is `en` on a fallback page and the Locale's own code otherwise; `route` is a `project` RouteRef with the page's Locale and the model's slug; a fallback page's title and rich text equal the English page's; published title and rich-text fields need visible text; period ordered. `exportSchema` is strict with `exportSchemaVersion: 1`, `contentVersion` (non-negative safe integer), `commit` (40-character lowercase hex) and `projects`, with a duplicate-slug issue at `projects.<i>.slug`.
- **Choices the plan left open** (recorded in the contribution log): `ndaSensitive` optional at save (absence is never an NDA clearance, Owner-confirmed); render-model `technologies` is a required, possibly empty array; the extra render-model refinements above; small extra exports (`PROJECT_LIMITS`, `EVIDENCE_LABELS`/`evidenceLabelSchema`, `projectPeriodSchema`/`projectPeriodIsOrdered`, `projectTechnologiesSchema`, `projectRenderLocaleSchema`, `codePointLength`, `hasVisibleText`, `FORBIDDEN_CODE_POINT_RANGES`). `period` ongoing and `technologies` rules follow the Owner's build-review decisions.
- **Zod refinement order.** Zod 4 runs an object's refinements after child issues that are "continuable" (length, regex, custom), and skips them after type errors. Refinements therefore only see structurally valid data, but a failing value can report a follow-on issue (for example `availableLocales: []` also reports the missing `en`). The rich-text sum skips malformed nodes so it never measures them.
- **Not covered here, by design:** the render-model builder (8.7), the API 422 mapping (5.x), the 409 Commercial block (9.5), PostgreSQL's handling of U+0000 (R4, still unverified), links, references and media (SP-F4, epic 15).

**Verification on the final tree (2026-11-12):**
- `pnpm build:contracts && pnpm format:check && pnpm lint && pnpm lint:motion && pnpm typecheck && pnpm test && pnpm build && pnpm tokens:check && pnpm check:workflows`: all passed after the review patches and the Owner build-review decisions (Vitest: 14 files, 683 tests; 457 of them new in `text`, `rich-text`, `project` and `project-render-model` tests; the contracts browser-bundle check still passes). `packages/contracts/dist` holds only source modules, no tests. `packages/contracts/package.json` still depends on `zod` only.
- `pnpm test:e2e`: 56 passed.

**Completion (2026-11-13):**
- **PR #18** (`story/1-6-project-schemas-and-render-model`, commits `e5ddba0`, `a3b651a`, `0a67a52`): PR run `43317013980` on head `0a67a52368abd866be968df591ac74529ab53bf0`, with Checks, Tokens, Secret scan and Browser and accessibility all successful. Merged with the Owner's approval on 2026-11-12 (22:14 UTC) as merge commit `3da4bd40b11c79ba34a436ad156848c024e61d63` (`feat(contracts): merge project schemas and render model v1 (#18)`).
- **`main`:** the `push` run on `3da4bd4`, `43318100727`, succeeded in all four jobs: Checks, Tokens, Secret scan, Browser and accessibility.
- **Branch:** every branch commit is in `main`. The branch was deleted locally and on GitHub.
- **Owner:** authorized marking Story 1.6 `done` on this evidence, with the closure recorded in the next story PR (Story 6.1) under the CLAUDE.md Branches rule.
- **Effort:** not reported. No `effort-log.md` row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (Claude). It is not Owner-written or Owner-approved, and it does not block `done`.*

**1. What was implemented.** Four modules in `packages/contracts`, all plain Zod with no editor or Node dependency:
- `text.ts`: the one rule every user-typed string must pass (well-formed, no control or bidi-override characters) and the one way lengths are counted.
- `rich-text.ts`: the stored rich-text shape, a tiny ProseMirror-like tree of `doc` → `paragraph` → `text`, in exactly the canonical form SP-F4a accepted (R1–R6).
- `project.ts`: what a Project *is* in storage (body and governance), the two validation tiers (save, publish), the field classification table and the availability function.
- `project-render-model.ts`: what a Project looks like *to the public site*, and the export envelope the site build validates.

**2. How it works.** Data flows through three different shapes, each with its own schema:

```
CMS editor ──Save──▶ projectSaveSchema ──▶ W columns (body, governance)
                         │
               Publish ──▶ projectPublishSchema ──▶ revision
                                                     │
                                  builder (8.7) ──▶ projectRenderModelSchema ──▶ exportSchema ──▶ site build
```

*Two tiers.* Save answers "is this safe to store?": right types, safe characters, sizes within limits, only allowed rich-text nodes. It deliberately does not ask "is it finished?", so `{ body: {}, governance: {} }` saves. Publish answers "is it ready to be public?": it is the save schema plus one `superRefine` that checks the required English fields have real text, an Evidence Label is set and the period is in order. Every failure carries a `path` such as `["body", "summary", "en"]`, which 5.x maps to a 422 with field errors so the editor can highlight the field.

*Invisible text counts as empty for Publish.* A summary of `doc("   ")` or of only zero-width characters is a valid Draft (those are legal text) but fails Publish, because `richTextHasText` looks for a visible character. Joiners, marks and direction controls are fine inside real words; they just never count on their own. The canonical empty body `{"type":"doc","content":[{"type":"paragraph"}]}` is also "no text".

*Code points, not `.length`.* `"😀".length` is 2 in JavaScript (two UTF-16 units). The limits count code points, so 200 emoji fit a 200-character title. A combining accent is its own code point, so `"é"` written as `e` + U+0301 counts 2. Counting is only done after `isWellFormed()`, because a lone surrogate has no meaningful length.

*Fallback is pre-resolved.* A render model always has both `locales.en` and `locales.uk`. If a Project has no Ukrainian content, `uk` holds the English content with `fallback: true, lang: "en"`. The schema checks those flags agree with `availableLocales`, so components just read them (AD-19).

**3. Why this approach.**
- *The render model is an allowlist, not "body minus secrets".* If the render model were built as `{ ...body, ...governance }` with `ndaSensitive` deleted, any field added later (an Owner note, `firstPublishedAt`) would leak by default. Here every public key is written out, and every object is strict, so an unknown key, Owner-only or not, makes validation fail. A new field becomes public only when someone adds it to the render model deliberately, and a test fails until it is classified. Tests walk the whole schema tree and assert no Owner-only field name is reachable.
- *Body and governance stay separate* because AD-4 stores them in separate Working Copy columns, but Publish rules need both (Evidence Label, Commercial ⇒ NDA), so the tiers wrap `{ body, governance }`.
- *Reject, never repair.* The schema returns errors and never "fixes" input (trims, strips a mark, sets `ndaSensitive`). Silent repair is how data is lost without anyone noticing; SP-F4a showed the editor does exactly that with CR/LF.
- *One classification table* (`PROJECT_FIELDS`) drives the publish rule and availability, and `satisfies Record<ProjectFieldName, …>` makes `tsc` fail if a field is added to a schema without a classification.
- *Trade-off:* strict schemas make every future field an explicit, versioned change (expand-only). That is more ceremony than a loose object, and it is the point.

**4. Important details.**
- **Text safety is wider than R4/R6.** C0/C1 controls, DEL, U+2028/U+2029 and bidi overrides U+202A–U+202E are rejected in every string; TAB, LRM/RLM, isolates U+2066–U+2069, ZWJ/ZWNJ and NBSP are allowed. Writers must split lines into paragraphs; a soft line break cannot be stored until SP-F4 adds one.
- **Visible means visible.** `hasVisibleText` uses Unicode properties (`White_Space`, `Default_Ignorable_Code_Point`, marks, controls, format characters) rather than JavaScript's `\S`, which would count ZWSP or a Hangul filler as text.
- **Tag characters are rejected everywhere.** That includes the England, Scotland and Wales flag emoji, which are built from tag characters; other flags and emoji sequences are unaffected.
- **Commercial passes these tiers.** A Commercial, NDA-sensitive Project passes Publish validation here; the MVP refusal (409) is story 9.5's business rule. A schema that "fixed" it would hide the decision.
- **Follow-on issues.** Zod runs object-level refinements after "soft" child issues, so one mistake can report two paths (for example a 20,001-character text node reports the node and the field). Consumers should show all of them, not assume one.
- **PostgreSQL and U+0000** stay unverified (R4); the schema rejects U+0000 before it reaches the DB.

**5. Verification.** All CI-verifiable, run locally on the final tree: 457 new unit tests cover every I/O-matrix row, the SP-F4a negative set, each limit at and over its boundary (ASCII, emoji and combining marks), each text-safety boundary applied to titles, `technologies` items and text nodes, the classification and allowlist contracts, and that a failing input is never mutated or returned corrected. The `@ts-expect-error` lines and `expectTypeOf` checks run under `pnpm typecheck`. The full gate and `pnpm test:e2e` passed. The `bmad-build` thorough review and an independent attempt to smuggle Owner-only values into a render model or export found no leak; its four test-hardening findings were fixed (including a check that every object reachable from the render model and export is strict). Not yet done: CI on the PR and the Owner's review.

## Plan Change Log

- **2026-11-12, Owner build-review decisions.** Trigger: review findings 6, 7, 8, 9 and 18, surfaced to the Owner. Amended inside `<frozen-after-approval>` at the Owner's direction: the field table (`period.end` optional; `technologies` whitespace and case-insensitive uniqueness), the text-safety list (U+FEFF, U+E0000–U+E007F), the publish-tier sentence (visible text) and six I/O-matrix rows; outside it, the Tasks wording of `richTextHasText`, Plain strings, Implementation Notes and the Owner Learning Summary. Known-bad states avoided: an ongoing Project with an invented end date; blank, padded or case-duplicate technology chips; a Publish that passes on invisible text; BOM or hidden tag text in stored strings. KEEP: strict allowlisted render model and export, every reviewed render-model invariant, reject-never-repair, empty locale maps and arrays valid at Save, `ndaSensitive` optional at Save with absence never a clearance.
- **2026-11-12, regression review of the Owner decisions.** An independent review found no leak and no false positive on English or Ukrainian text, and two gaps against the decisions' stated goals, fixed narrowly: (a) a technology name must also have visible text (`hasVisibleText`), so a ZWSP- or mark-only name fails like a whitespace-only one; leading/trailing checks stay whitespace-only as decided; (b) `hasVisibleText` also excludes `\p{Cn}` (unassigned code points and noncharacters), which stay storable but never count as text. Left for the Owner: duplicate detection that ignores invisible characters or canonical equivalence (`React`/`React\u200b`, NFC/NFD `Café`), and whether private-use characters count as visible. KEEP: everything above.
- **2026-11-13, Owner Git-phase approval.** The Owner approved the implementation for the Git phase and accepted as non-blocking limitations: tag-character flag emoji (England, Scotland, Wales) rejected; no normalized or invisible-insensitive technology deduplication; technology-name boundaries checked for whitespace only; private-use characters allowed. No code change. Merge and `done` (DoD 9) await explicit Owner approval.

## Review Triage Log

Review 2026-11-12, `thorough` (blind-hunter, edge-case-hunter, verification-gap, intent-alignment) plus the plan's independent Owner-only smuggling pass. Iteration 0; no loopback.

| # | Lens | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|---|
| 1 | verification-gap | Fallback-content equality tested only for `title` and `keyOutcomes`; dropping `summary`/`role` from `LOCALIZED_CONTENT_KEYS` fails no test | medium | Pre-verified gap: only `project-render-model.test.ts` rows for `uk.title` and `uk.keyOutcomes` edit fallback content | patch |
| 2 | verification-gap | Render-model `evidenceLabel` and `technologies` being required is untested | low | Pre-verified gap: no `DELETE` edit targets either key; `keysOf` unwraps `ZodOptional` | patch |
| 3 | smuggling pass | Allowlist walk `keysOf` accepts loose/passthrough/catchall/strip objects, so a future non-strict nested object would carry Owner-only keys unnoticed | medium | The `ZodObject` branch reads only `schema.shape`; `z.looseObject` is a `ZodObject`. Today every object is strict and no leak was found | patch |
| 4 | blind, edge-case | Publish omits required-field issues after a non-continuable save issue; continuable + publish issues together not pinned | low | Zod 4 skips refinements after type errors (documented in Implementation Notes); type errors come from a faulty client, not the Owner. Pinning test is a direct addition | patch |
| 5 | blind | `technologies` duplicate check is O(n²) on oversized arrays | false | A 40,000-item array returns in 0 ms with only the length issue; the refinement does not run its quadratic loop | reject |
| 6 | blind, edge-case | Whitespace-only or padded `technologies` items (`" "`, `" Go"`) pass publish and the render model | low | Real but cosmetic, Owner is the sole author and sees Preview; the fix is a new publish-tier policy the plan does not settle | reject, surfaced to Owner |
| 7 | blind, edge-case, smuggling | `hasNonWhitespace` counts invisible characters (ZWSP, `\p{Cf}`, U+3164) as text | low | Real; a title of only ZWSP passes Publish. The plan defines "has text" as any non-whitespace character; nobody types only invisible characters in normal use | reject, surfaced to Owner |
| 8 | blind, smuggling | BOM, noncharacters, tag characters U+E0000–E007F etc. are neither rejected nor tested | false | The frozen text-safety decision allows "all other Unicode"; the implementation matches it | reject, surfaced to Owner |
| 9 | blind | `period` cannot express an ongoing Project (no open `end`) | false | Matches the frozen field table (`{start, end}`, end ≥ start). Product question for export v1 | reject, surfaced to Owner |
| 10 | blind, edge-case, smuggling | `availableLocales` and `projects` order not canonical | low | Real; the single builder (8.7) emits `LOCALES` order via `projectAvailableLocales`; no consumer depends on order. `.max` is implied by uniqueness plus the locale enum | reject |
| 11 | blind | Render-model `route` type is the full `RouteRef` union | low | Real typing nuisance for 6.x components; the plan prescribes reusing `routeRefSchema` and not changing `routes.ts` | reject |
| 12 | blind | Fallback equality relies on `JSON.stringify` key order | false | Both pages are compared after parsing by the same schema, which emits keys in schema order; the smuggling pass confirmed reordered input compares equal | reject |
| 13 | blind | Doc-sum and node-length issues share `too_big` with different meanings | low | Real; paths still distinguish them for the 5.x 422 mapping | reject |
| 14 | blind | Forbidden-character issue has no index or code-point params | low | Real editor convenience; message names the code point and path names the string | reject |
| 15 | blind | Test helpers duplicated across test files | low | No named divergence; each copy asserts the same unchanged-input contract | reject |
| 16 | blind | No cross-schema test tying `projectAvailableLocales` to render-model `availableLocales` | low | Builder contract belongs to 8.7; existing test covers the `["uk"]` case and Publish requires English | reject |
| 17 | blind | Review diff omits the plan file | false | Deliberate: the plan is the claims file, given to the edge-case lens separately | reject |
| 18 | edge-case | Empty locale map (`title: {}`) and `technologies: []` are a second stored form of "absent" | low | Real; no writer exists yet (5.x/8.x). Choosing canonical absent forms for maps and lists is not settled by the plan | reject, surfaced to Owner |
| 19 | smuggling | Caller hazards: publishing the input instead of `result.data`, or surfacing `reportInput` errors | false | Not a defect in these schemas; the parse output is a fresh allowlisted copy. A rule for the 8.7 builder | reject, noted for 8.7 |
| 20 | intent-alignment | Diff implements the contract-only reading; no projection from body to render model | false | The plan's Never list assigns the builder to 8.7; descriptive, no defect | reject |
