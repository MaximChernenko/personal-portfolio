---
id: 7
type: story
title: "Render-model builder for Project in the API domain"
parent: epic-cms-editor-preview
covers: [R5, R9]
after: [1.6, 5.6, 9.5]
refined: true
hitl: false
risk: high
---

# Render-model builder for Project in the API domain

## Description

One pure, Project-specific builder in the API domain turns one Project's stored content (a saved Working Copy, or a published revision) into render-model v1. It is the single transformation that Preview (8.8) and the export (9.6) share (AD-24), so the two cannot drift. It holds no access policy: choosing the content source, authorizing the caller and deciding whether content may be disclosed publicly stay with those consumers. A built model proves only that its fields are on the public allowlist and well formed, never that the content is safe or authorized for public disclosure.

**Input** (two entry points, one shared core; no consumer, audience or caller parameter):

- Working Copy: `schemaVersion`, `body`, `governance` and `slug`. Availability is computed by the shared availability function.
- Revision: `schemaVersion`, `body`, `governance`, `slug` and the persisted `availableLocales`.
- `body`, `governance` and `availableLocales` are untrusted stored data, validated by the builder. The slug is always supplied by the caller and never derived by the builder.

**Output:**

- Success: the render-model v1 value, as the render-model schema's parse result, never the input or an object sharing structure with it.
- Refusal: a reason (`unsupported_schema_version`, `invalid_source`, `not_publishable`, `inconsistent_availability` or `invalid_model`) and issues, each only a field path and an issue code.

## Requirements

1. **One builder serves both sources** (R5, R9)
   **Given** publish-ready Project content and a valid slug
   **When** a model is built from a Working Copy, or from a revision
   **Then** the result is a render-model v1 value that passes the render-model schema
   **And** the transformation takes no consumer, audience or caller identity, and its result for the same content and slug does not depend on who calls it

2. **The model holds only allowlisted public fields, mapped field by field** (R9)
   **Given** any accepted input
   **When** the model is built
   **Then** it holds exactly `kind`, `slug`, `availableLocales`, `evidenceLabel`, `technologies`, `period` (only when authored), and `locales` holding, for each Locale, `lang`, `fallback`, `route`, `title`, `summary`, `role` and `keyOutcomes`
   **And** each output field is assigned from its named source field and the output is validated by the render-model schema before it is returned: no object or array in the result is the same object as one in the input, and changing the input after building leaves the model unchanged
   **And** it never holds `ndaSensitive`, the effective-NDA snapshot, the item id, `edit_version`, `db_epoch` or the ETag, saved-at or saved-from, `revision_no`, `published_at`, `first_published_at`, `content_version`, `schema_version` or the Content State

3. **Unknown source fields are refused, not stripped** (R9)
   **Given** a body or governance holding a key outside the Project contract
   **When** a model is built
   **Then** the builder refuses with `invalid_source`; it never silently drops the key and returns a model

4. **Nothing non-public leaks through a model or a refusal** (R9)
   **Given** inputs in which every non-public value (governance flags, the names and values of unknown keys, and the content of fields that make the build fail) holds a unique marker string
   **When** each is built, successfully or not
   **Then** no marker appears anywhere in the serialized result
   **And** a refusal's issues carry only field paths and issue codes: never a source value, a raw validation message or any other content

5. **Working Copy availability and whole-item English Fallback** (R5, R9)
   **Given** a publish-ready Working Copy
   **When** a model is built
   **Then** `availableLocales` is the shared availability function's result in Locale order
   **And** a Locale outside `availableLocales` is a whole-item English Fallback (`lang` English, `fallback` true, the English content in every field); Locales are never mixed within one item, and English never falls back
   **And** each Locale's route is the Project route for that Locale and the given slug

6. **A revision uses its persisted availability, and a disagreement fails closed** (R9)
   **Given** a revision whose persisted available Locales differ from the shared availability function's result for the same body
   **When** a model is built
   **Then** the builder refuses with `inconsistent_availability`
   **And** when they agree, the persisted value is the model's `availableLocales`

7. **A Working Copy and the revision Publish makes from it give the same model** (R5, R9)
   **Given** a Project published through the real Publish transaction on real PostgreSQL, including after Pending Changes were added and Discarded
   **When** models are built from the Working Copy as it was published and from the resulting revision, with the item's registered slug
   **Then** the two models are equal

8. **Stored content passes through unchanged** (R9)
   **Given** publish-ready content
   **When** a model is built
   **Then** the title, rich text (empty paragraphs included), technology names and their order, and the period appear exactly as stored: nothing is trimmed, normalized, sorted, defaulted or turned into HTML; the one default is that an absent technology list becomes an empty list, as render-model v1 requires the list and the publish tier does not

9. **Content that is not publish-ready is refused** (R5)
   **Given** content that fails the existing publish tier, such as a Draft missing a required English field or its Evidence Label
   **When** a model is built
   **Then** the builder refuses with `not_publishable` and the failing field paths, using the same publish-tier rules Publish uses, and returns no partial model

10. **Malformed or unsupported data fails closed** (R5, R9)
    **Given** an unknown schema version; a body or governance with a wrong type, a save-tier violation or a forbidden code point; an invalid slug; available Locales that are malformed, duplicated or lack English; or an output that would fail the render-model schema
    **When** a model is built
    **Then** the builder refuses with `unsupported_schema_version` for an unknown schema version, `invalid_source` for a wrong type, a save-tier violation, a forbidden code point, an invalid slug or malformed available Locales, and `invalid_model` for a failing output; it never throws an unhandled error and never returns a partial model
    **And** revisions deliberately corrupted outside the API on real PostgreSQL are refused the same way

11. **The builder is deterministic and pure** (R9)
    **Given** any input
    **When** it is built twice
    **Then** the two results are deep-equal, the input is unchanged, and building needs no database, network, clock, environment or randomness

12. **Models match the current public Project page** (R5, R9)
    **Given** stored content equivalent to each Project in the public site's fixture export
    **When** each is built with its fixture slug
    **Then** the model equals that fixture's Project render model exactly

13. **The builder makes no NDA or publication decision** (R9)
    **Given** publish-ready content that is Commercial or marked NDA-sensitive
    **When** a model is built
    **Then** it builds, holds no NDA flag, and carries no claim that the content may be published; gating sensitive content stays with the consumer that selects the source

## Constraints

- The builder lives in the API domain layer and imports only the shared contracts package and the domain directory (the existing domain import boundary); it has no database, HTTP, authorization or framework dependency.
- Project only: no generic, multi-type or configurable render-model framework.
- Tests (DoD item 2, lean strategy): Vitest unit tests for criteria 1–6 and 8–13; real-PostgreSQL integration tests for criteria 7 and 10 on PostgreSQL 18 and 17 (CI's integration matrix); no Playwright, because the story has no browser surface.

## Boundaries

- Not here (8.8): the Preview endpoint and route, Owner authorization, reading the Working Copy and registry slug, the provisional slug, mapping a refusal to the UX-H8 failure state, and the commit-differs notice.
- Not here (9.6): the export endpoint and credential, the live-set snapshot query, the envelope (`contentVersion`, commit, duplicate slugs), the defence-in-depth sensitivity check and the export's behaviour on a refused item.
- Not here: CMS screens, the Work index, other content types, related-item data (PUB-REF-2; the first reference-bearing type), media references (epic 15), body upgrade functions (the first schema version 2), the Launch Slug override.
- Must not change: the render-model v1 and export schemas (the contracts package is unchanged); the public site's fixture export; public-ui components and the public Project page; Save, Discard, Publish, Read and List behaviour and response shapes; the revision snapshot Publish writes (slug, available Locales, effective-NDA audit value). No new HTTP route and no migration.

## Definition of Done

- The shared Definition of Done (_bmad-output/initiative-portfolio-cms/definition-of-done.md) applies. Every criterion is CI-verifiable; this story names no manual check or external gate.
- High risk: an independent security-focused review pass that tries to smuggle non-public data through a model or a refusal (as story 1.6's smuggling pass did).
- Owner Learning Summary: the epic's teach-back note for the render-model builder: why allowlisting differs from publication authorization, how one builder keeps Preview and the export from drifting, and how it fails closed.

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/epic-cms-editor-preview.md, Requirements R5, R9; Notes (Decisions 2026-11-30)
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-6 (availability function, schema version), AD-8 (slug at first Publish), AD-9 (one effective-sensitivity function), AD-13 (Preview), AD-19 (fallback in the builder), AD-24 (one builder, public allowlist, RouteRef)
- contract — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/tickets/story-project-schemas-and-render-model-v1.md, criteria 4–6 (render-model v1, allowlist, fallback)
- prerequisite — _bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/story-publish-transaction-revision-slug-nda-commercial-block-and-v.md, criteria 1, 5 and 7; Decisions D7, D8
- experience — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/EXPERIENCE.md, Preview bar (failure, UX-H8) and "Preview failed" copy
- consumers — _bmad-output/initiative-portfolio-cms/tickets/epic-cms-editor-preview/tickets/tickets.toml, entry 8; _bmad-output/initiative-portfolio-cms/tickets/epic-publish-project/tickets/tickets.toml, entry 6

## Notes

- Risk: high: a wrong builder lets Owner-only, NDA-sensitive or unpublished data reach the public export, or lets Preview drift from the public page.
- Check beyond the criteria: a seeded randomized test (no new dependency) over generated publish-ready content: the Working Copy and revision models are equal, and no key outside the allowlist appears.
- Waits on 1.6 because: render-model v1 and the public allowlist (done). Waits on 5.6 because: Working Copies on Published items (done). Waits on 9.5 because: the revision's slug and available-Locales snapshot and the real Publish the integration test uses (done).
- Decision: 2026-11-30, Owner (D1). The builder receives the slug and never derives one. The Preview consumer supplies the registry slug, or for a never-published item a provisional slug from the slug function; that provisional slug is a Preview concern only (handoff on 8.8).
- Decision: 2026-11-30, Owner (D2). Content that fails the publish tier produces no render model; Preview shows its UX-H8 failure state. Accepted product limitation: an incomplete Draft cannot be previewed until it meets the existing publish-tier rules. No partial or relaxed render model.
- Decision: 2026-11-30, Owner (D3). A revision's persisted available Locales are authoritative (AD-6); a disagreement with the shared availability function fails closed.
- Decision: 2026-11-30, Owner (D4). The builder makes no NDA or publication decision. Public-field allowlisting is not publication authorization: a built model is not proof the content is safe to disclose.
- Decision: 2026-11-30, Owner (D5). Source selection, reading and authorization belong to the consumers (8.8 one item; 9.6 the live set in its snapshot transaction). This story ships only the pure builder, with integration tests over rows written by the real Publish.
- Decision: 2026-11-30, Owner. Refusals are covered by the negative leakage tests like models (criterion 4); mapping is explicit field by field with output schema validation, never spreading or stripping (criteria 2, 3).
- Decision: 2026-11-30, Owner. 9.5 added as an explicit prerequisite.
