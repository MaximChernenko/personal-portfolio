---
title: 'SP-F4a: paragraph/text subset round-trip with Tiptap'
type: 'chore'
ticket: '5'
created: '2026-11-12'
status: 'done'
baseline_revision: 'c51689c56ea5ede5fcd7951667bd62fd30d74ae4'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/CLAUDE.md'
  - '{project-root}/_bmad-output/initiative-portfolio-cms/definition-of-done.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** AD-18 is Approved-conditional. Story 1.6 cannot fix the rich-text schema until SP-F4a shows that the MVP paragraph/text subset converts to Tiptap's document model and back without silent loss (R10; Validation Gates SP-F4a). No gate evidence exists yet.

**Approach:** A disposable harness has a provisional Zod candidate of the subset, a converter in each direction, and a throwaway Vite page running a Tiptap editor with only Document, Paragraph and Text, pinned exactly. Playwright (Chromium) drives 20 sample bodies through schema → editor → schema and runs paste fixtures through the editor's real paste pipeline. Results go to `evidence/sp-f4a-rich-text.md` with a proposed verdict for the Owner.

## Boundaries & Constraints

**Decisions (Owner, 2026-11-12):**
- Candidate stored shape is a ProseMirror-like subset: `{type:"doc",content:[{type:"paragraph",content?:[{type:"text",text}]}]}`. It is defined by Zod with no Tiptap import, so it stays editor-independent (AD-18).
- The harness source is committed in `evidence/sp-f4a-harness/` without `node_modules` or its lockfile, so 1.6 and SP-F4 can re-run it. It is disposable and is not product code.
- The plan stays above the 1,600-token guideline, because the edge-case matrix is the spike's test list.
- **Round-trip classification (Owner approval, 2026-11-12):** every observed difference is recorded, none ignored. Each sample or fixture is classed as **exact** (deep-equal), **normalized** (an expected ProseMirror normalization that keeps content and meaning, with the cause named) or **loss/unsupported** (content or meaning lost, or behaviour unsupported). No hidden normalization exceptions. The candidate schema is not changed to make tests pass, and any schema rule goes into the evidence as a proposal for 1.6 with its trade-off.
- **Paste testing (Owner approval, 2026-11-12):** automate every planned paste fixture through Playwright wherever practical. The Owner's manual paste is a short, targeted check only where the automated evidence leaves meaningful uncertainty, for example real clipboard content from Google Docs or a word processor. It never repeats automated cases. If none is needed, the evidence says so and why.

**Always:**
- Timebox is 4 h of Owner effort, as a cap. If it is reached without conclusive evidence, record the result as *inconclusive* or *failed*, name the remaining uncertainty and its impact, and present options. Never mark the gate passed and never extend the timebox.
- The subset is `paragraph` + plain `text` only (AD-18 MVP): no marks, attributes, hard breaks or other nodes.
- Every difference is listed, including Tiptap normalisations that are *expected*. "Structurally identical" means deep equality after JSON parse, with no ignore-list.
- Every Tiptap package is pinned to one exact version, recorded in the evidence.
- The converters refuse out-of-subset input with an error. They never strip it silently.

**Never:**
- No change to `packages/contracts`, `apps/*`, the root `package.json`/lockfile, CI or e2e. The production schema is story 1.6 and the editor is epic 8.
- No marks, links, lists or subheadings. Those belong to SP-F4 (Launch).
- No harness tests in `pnpm test` or `pnpm test:e2e`. Don't make the harness reusable or abstract it.
- Never write to ticket files. The epic Notes line is proposed in the evidence, and the Owner or Sofia records it.

## I/O & Edge-Case Matrix

| Scenario | Input | Expected / recorded | Error handling |
|---|---|---|---|
| Round-trip, valid | each of the 20 samples | identical, or every difference listed with its cause | — |
| Empty body | 0 paragraphs | record Tiptap's forced empty paragraph (`doc` is `block+`) | listed difference + proposed schema rule |
| Adjacent text nodes | 2+ `text` in one paragraph | record merge on load | proposed rule (≤1 text per paragraph?) |
| Whitespace | leading/trailing/multiple spaces, tab, NBSP, `\n`, `\r\n`, whitespace-only paragraph, empty paragraph | byte-exact or listed | — |
| Unicode | Ukrainian incl. `ʼ` U+02BC, NFC vs NFD, emoji ZWJ, combining marks, RTL, zero-width chars | byte-exact or listed | — |
| Large | generated probe ≥100 000 chars / ≥1 000 paragraphs | result + wall time recorded; this is a probe, not a limit (1.6 sets limits) | — |
| Invalid stored body | unknown node, mark, attr, nested paragraph, empty `text`, U+0000, lone surrogate | schema→Tiptap converter refuses; also record editor behaviour with `enableContentCheck: true` | error, no editor load |
| Out-of-subset Tiptap JSON | hand-made doc with a mark or heading | Tiptap→schema converter refuses | error |
| Paste plain | multi-line, blank lines, CRLF, tabs | resulting doc passes candidate schema; text and paragraph split recorded | — |
| Paste rich | bold/italic, heading, list, link, image, table, `<script>`/`on*`/`style`, Google Docs- and Word-style HTML | unsupported content dropped or flattened; doc passes candidate schema; no attribute/HTML survives | listed per fixture |

</frozen-after-approval>

## Code Map

- `_bmad-output/.../tickets/epic-platform-baseline/tickets/spike-sp-f4a-…-ca.md`: the ticket (ACs 1–3, Rules). Read-only.
- `_bmad-output/.../architecture-portfolio-cms/architecture-portfolio-cms.md`: AD-18 (l. 365–374) and Validation Gates SP-F4a/SP-F4 (l. 689–690). Read-only.
- `_bmad-output/.../tickets/epic-platform-baseline/tickets/story-project-schemas-and-render-model-v1.md`: 1.6, the consumer (Req 1, 3, 7). The verdict must be actionable there.
- `_bmad-output/.../tickets/epic-public-project-page/evidence/font-verdict.md`: evidence-record precedent (frontmatter `spike/status/run/accepted`, Proposed verdict, Owner verdict). Mirror it.
- `packages/contracts/package.json`: Zod `4.6.7`. The candidate uses the same exact version. Don't import it from contracts.
- Root `node_modules`: `@playwright/test` 1.65.0 and `vite` 8.3.6 resolve upward from the harness, so the harness `package.json` adds only `@tiptap/*` and `zod`.
- `_bmad-output/` is ignored by ESLint (`eslint.config.mjs` globalIgnores), Prettier (`.prettierignore`), Vitest `include` and `pnpm-workspace.yaml`, so a harness there cannot affect the repo gates. `node_modules/` is gitignored.
- `docs/contribution-log.md`: LR-2 entry for the verdict (font-verdict commit precedent).

## Tasks & Acceptance

**Execution:**
- [x] Create branch `story/1-5-sp-f4a-rich-text-round-trip` from `main` and set `baseline_revision`.
- [x] `evidence/sp-f4a-harness/package.json`: pin `@tiptap/core`, `@tiptap/pm`, `@tiptap/extension-document`/`-paragraph`/`-text` to one exact current stable version, plus `zod@4.6.7`. Install with `pnpm install --ignore-workspace`. This keeps Tiptap out of the root lockfile.
- [x] `evidence/sp-f4a-harness/candidate.ts`: provisional Zod candidate (ProseMirror-like shape, Decisions) plus `toTiptap`/`fromTiptap`, each refusing out-of-subset input.
- [x] `evidence/sp-f4a-harness/samples.ts`: the 20 samples (matrix rows) and the large-probe generator, plus the invalid and out-of-subset negative set.
- [x] `evidence/sp-f4a-harness/index.html` + `page.ts`: a Vite page with `new Editor({ extensions: [Document, Paragraph, Text], enableContentCheck: true })`. It exposes `window.spike.roundTrip(json)`, `.pasteHTML(html)` and `.pasteText(text)` using `editor.view.pasteHTML/pasteText`, plus one synthetic `ClipboardEvent` case to confirm the handler path.
- [x] `evidence/sp-f4a-harness/playwright.config.ts` + `spike.spec.ts`: Chromium only, Vite `webServer`. Runs every matrix row, including all paste fixtures, and writes `results.json` with input, output, class (exact / normalized / loss-unsupported), candidate-schema validity and diff per sample/fixture.
- [x] Targeted Owner paste check (≤15 min, conditional): only for uncertainty the automated fixtures leave, for example real clipboard HTML from Google Docs or a word processor. Record what was checked and why, or record that it was not needed.
- [x] `evidence/sp-f4a-rich-text.md`: frontmatter, Tiptap version, candidate shape, the round-trip table (20 rows, each classed), the negative table, the paste table (automated, plus any targeted manual check), proposed schema rules for 1.6 with their trade-offs, remaining uncertainty (engines other than Chromium, marks → SP-F4), effort used vs timebox, proposed epic Notes line, and an empty dated **Owner verdict** section.
- [x] `evidence/sp-f4a-harness/README.md`: a few lines on how to re-run the harness, marked disposable. Add a local `.gitignore` for its `pnpm-lock.yaml` so only source and `results.json` are committed (Decisions).
- [x] `docs/contribution-log.md`: one LR-2 entry for what AI proposed (candidate, rules, verdict) and what the Owner changed. Filled after the verdict.
- [x] This plan: concise Owner Learning Summary (how ProseMirror normalises content and why refuse-not-strip).

**Acceptance Criteria:**
- Given the 20 samples, when the harness runs, then every sample is classed exact, normalized or loss/unsupported, and each difference is listed with its cause (AC 1).
- Given the automated paste fixtures, plus any targeted manual check, when they run, then each outcome is recorded with its class and the resulting doc's schema validity (AC 2).
- Given the evidence record, when the Owner reviews it, then the Owner verdict is dated, accepting the verdict or approving a named schema adjustment before 1.6 starts (AC 3; documented manual check).
- Given the finished spike, when `git status` is inspected, then nothing outside `_bmad-output/` and `docs/contribution-log.md` has changed.

## Implementation Notes

Status: *done* (DoD item 9). The Owner accepted the gate on 2026-11-12 with schema adjustments R1–R6 (AC 3), PR #16 is merged with CI successful on the PR and on `main`, and the Owner authorized completion on 2026-11-12. The schema rules are provisional decisions for 1.6, not verified production editor behaviour. The limitations stay acknowledged and unverified. See Completion below.

- **Tiptap 3.33.1** for all five packages. It was the current stable on 2026-11-12, published 2026-11-10. pnpm resolved prosemirror-model 1.25.13 and prosemirror-view 1.42.9 under `@tiptap/pm`. The harness has its own `node_modules` and a gitignored `pnpm-lock.yaml`; the root lockfile is untouched.
- **API names confirmed against the pinned version:**
  - prosemirror-view 1.42.9 has `EditorView.pasteHTML(html, event?)` and `pasteText(text, event?)`, both of which call the same `doPaste` the real paste handler uses.
  - Tiptap's constructor emits `contentError` and loads an unchecked fallback doc.
- **Deviation:** `window.spike.roundTrip` is named `load`. It returns the raw `getJSON()`, the `contentError`, timings and the DOM paragraph texts. The spec does the conversion and comparison, so negative bodies can use the same call. One extra reference row, `emptyEditorDefault`, records what an empty editor emits, as evidence for proposed rule R1.
- **The plan's prediction for the empty body did not hold.** It expected a forced empty paragraph. Instead, the content check raises `contentError` and the editor keeps an invalid `{"type":"doc"}`. The sample is recorded as loss/unsupported, and the candidate was not changed (Decisions).
- **Review fixes (2026-11-12):**
  - Added an edit-path probe (`setMain`/`mainJSON` in `page.ts`, a recorded `editPath` step in the spec). It types `X` at a paragraph's end in samples 09 and 10 and in a spaces-and-tab control. Stored `\r`/`\n` become spaces on the first keystroke (`readDOMChange` re-parse), and the control stays exact. The probe waits for Tiptap's `requestAnimationFrame` focus, because without that wait a first keystroke was sometimes dropped.
  - Paste classing now names its only normalization: blank lines dropped by `pasteText`. Every other difference is loss/unsupported.
  - Every paste row now carries a `differences` diff, and E1 now records `input`, `domElements` and `domAttributes`.
  - `versions` now records Node, Playwright and Vite.
  - Evidence wording corrected: the R6 trade-off, verdict consistency, the scope of the XSS counter, version drift and the timebox claim.
- **Results:** round-trip 17 exact, 2 normalized, 1 loss/unsupported. Edit path: 3 loss/unsupported, 1 exact (the control). Paste: 18 results, all schema-valid, 3 exact and 15 loss/unsupported, with no surviving markup and no script run. Full tables are in `evidence/sp-f4a-rich-text.md`.
- **Owner verdict (2026-11-12), recorded:**
  - Accept with schema adjustments R1–R6, including R6.
  - Paste classification: dropped blank lines are loss, not normalization. The classifier in `spike.spec.ts` no longer classes `blankLinesDroppedOnly` as `normalized` but still names the cause. The harness was re-run, and every observed output is identical to the previous run's; only P2 and P3 changed class (normalized → loss/unsupported).
  - The manual paste check was skipped with approval. The four expected failing assertions are documented separately from the harness defects found in review.
  - Recorded in the evidence record (`status: accepted`, Owner verdict section), the epic Notes (`Gates:` line and a dated `Decision:` line, at the Owner's explicit instruction, which overrides the plan's "never write to ticket files" for this line), and the contribution-log Owner line. The epic `.memlog.md` was not touched.
- **Owner effort hours:** not reported, none recorded.

**Verification on the final tree (2026-11-12):**
- `pnpm exec playwright test -c _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/evidence/sp-f4a-harness/playwright.config.ts`: the run completed and wrote `results.json` (final run 2026-11-12T20:12Z after the Owner's reclassification, Node v26.13.0 via `.nvmrc`). The one test is reported failed by four soft expectations, `01-empty-body class` and three edit-path rows (09 ×2, 10). These are findings, not harness errors. All observed outputs match the previous run; the only class changes are P2 and P3.
- Harness sources typecheck cleanly under a scratch `tsconfig` (TypeScript 6.0.3, strict, ES2024 + DOM); no file is added to the repo for this.
- `pnpm format:check`, `pnpm lint` and `pnpm test` (226 tests) pass, confirming the harness under `_bmad-output/` does not reach the repo gates.
- `git status --short`: only the evidence folder, `docs/contribution-log.md` and this plan.

**Completion (2026-11-12):**
- **Owner verdict:** accepted with schema adjustments R1–R6 on 2026-11-12 (`evidence/sp-f4a-rich-text.md`).
- **PR #16** (`story/1-5-sp-f4a-rich-text-round-trip`, commit `76c5df76cbf0e650a5f55f303695c4afa1284f43`):
  - PR run `43299879273` on that head succeeded: Checks, Tokens, Secret scan, and Browser and accessibility.
  - Merged on the Owner's explicit approval as merge commit `dee4e5839faf4ec6ac1e0e7b44901b083637c81d`.
- **`main`:** the `push` run on `dee4e58`, `43301566163`, succeeded in all four jobs: Secret scan 7 s, Tokens 26 s, Checks 65 s, Browser and accessibility 145 s.
- **Branch:** every commit of `story/1-5-sp-f4a-rich-text-round-trip` is in `main`. The branch was deleted locally and on GitHub.
- **Architecture:** AD-18 and the SP-F4a Validation Gates row record the accepted result and R1–R6, as a provisional schema direction.
- **Owner authorization:** the Owner authorized marking SP-F4a `done` on 2026-11-12.
- **Effort:** not reported. No effort row is recorded, and this does not block `done`.

## Owner Learning Summary

*AI-generated learning material (Claude). It is not Owner-written or Owner-approved, and it does not block `done`.*

**1. What was implemented.** A throwaway experiment, not product code, in `evidence/sp-f4a-harness/`:
- `candidate.ts`: a Zod schema for the stored rich-text shape (`doc` → `paragraph` → `text`) and two converters, `toTiptap` and `fromTiptap`.
- `index.html` and `page.ts`: a Vite page running a real Tiptap editor limited to those three node types.
- `spike.spec.ts`: a Playwright script that pushes 20 sample bodies through schema → editor → schema, types one character into bodies with line breaks (the edit path), feeds 11 invalid bodies and 5 out-of-subset editor documents to the converters, and pastes 17 plain-text and HTML fixtures (plus one synthetic clipboard event) through the editor's real paste code.

The findings and proposed rules are in `evidence/sp-f4a-rich-text.md`.

**2. How it works: ProseMirror normalises on load.** Tiptap is a wrapper around ProseMirror. When you hand ProseMirror JSON, `Node.fromJSON` builds an immutable document tree, and a few things change on the way in:
- **Adjacent text nodes merge.** `Fragment.fromArray` joins neighbouring text nodes that carry the same marks. `[{text:"a"},{text:"b"}]` comes back as `[{text:"ab"}]`.
- **Empty arrays disappear.** `Node.toJSON` writes `content` only when a node has children, so `{type:"paragraph",content:[]}` comes back as `{type:"paragraph"}`.
- **Content expressions are not auto-filled from JSON.** The schema says `doc` holds `block+`, at least one paragraph. The HTML parser fills that in, which is why an empty editor emits one empty paragraph. `fromJSON` does not: an empty `doc` stays invalid, and Tiptap's `enableContentCheck` reports it.

Editing adds a fourth case. The first keystroke makes prosemirror-view re-read the edited paragraph from the DOM, and the HTML parser turns `\n` and `\r` into spaces, even though loading kept them. That is why the Owner adopted R6 (no line breaks inside text) for 1.6.

The three load-time normalizations lose no text, but each one changes the stored body if the stored form isn't already canonical. That would show up as a spurious diff or revision on the first save. The fix is to make the canonical form the only valid form (R1–R3), not to add special cases in the editor.

**3. Why refuse, not strip.** The converters throw on anything outside the subset; they never quietly drop it. The run shows why. Given invalid input, the editor itself:
- replaces the whole body with an empty paragraph (unknown node, unknown mark, empty text);
- keeps an invalid tree (nested paragraph, text at doc level);
- silently drops the offending part (unknown `attrs`, unknown keys);
- or accepts it unchanged (U+0000, lone surrogates).

Each of these can turn into silent data loss the moment someone presses Save. A converter that strips would hide the same loss one layer earlier. A converter that throws makes the problem visible at the boundary, where the CMS can block editing and report it. That is AD-18's "no silent data loss on conversion" in practice.

**4. Important details.**
- Paste is safe at the structure level, because ProseMirror's parser can only create nodes the schema defines and parses clipboard HTML in a detached document, so no script runs. It is not faithful at the text level: `<br>` becomes a space, table cells are glued together, and Word's fake bullets survive as `·` plus NBSPs. That is editor UX work for epic 8 and SP-F4.
- U+0000 matters beyond the editor: PostgreSQL `jsonb` is expected to reject it. That has not been tested here.

**5. Verification.**
- Done: the harness run on Chromium 158 only, and repo gates confirmed unaffected.
- Not verified: Firefox and WebKit, real Google Docs and Word clipboard data, typing and IME, and PostgreSQL behaviour.
- The gate stays pending until the Owner dates a verdict.

## Plan Change Log

## Review Triage Log

Review 1 (quick lens, 2026-11-12). All survivors route to **patch**; no intent_gap or bad_plan.

| # | Location | Finding | Verdict | Route | Evidence |
|---|---|---|---|---|---|
| 1 | `evidence/sp-f4a-rich-text.md` Proposed verdict | Says "1.6 adopts R1–R6" while R6 is an open Owner choice everywhere else | medium | patch | Line 24 vs R6 row, Owner verdict field, Notes line and contribution log; the record the Owner dates is self-contradictory on the one open decision. |
| 2 | evidence R6 trade-off, sample 09/10 | "If not adopted, `\n` round-trips exactly" ignores the edit path, where re-parsing turns `\r`/`\n` into spaces | high | patch | Confirmed by a scratch probe on the pinned build (Chromium 158): typing one character at the end changed `"line one\nline two\n"` → `"line one line two X"` and `"windows\r\nline\rold-mac"` → `"windows line old-macX"`; spaces/tabs survived. Cause: prosemirror-view 1.42.9 `readDOMChange` (`preserveWhitespace: true`, dist l. 5145) → prosemirror-model 1.25.13 newline replacement (dist l. 2835). Silent loss on edit; not recorded. |
| 3 | `spike.spec.ts` `classifyPaste` | Generic whitespace/blank-line catch-all classes differences as normalized without a named cause | medium | patch | P2/P3 `causes` in `results.json` hold only counts; the catch-all `norm()` would also absorb tab/space changes. Conflicts with the frozen "cause named, no hidden normalization exceptions" decision. |
| 4 | `spike.spec.ts` paste rows, `results.json` | No per-fixture diff; R10's surviving bullet/NBSP and tab→space unrecorded; E1 row lacks `input`, `domElements`, `domAttributes` | medium | patch | Plan task requires "diff per sample/fixture"; verified the paste rows have no differences field and E1's DOM fields are absent. |
| 5 | evidence Security observations | Counter is said to be wired to `javascript:` and `<iframe>` vectors it cannot observe | low | patch | `<a href="javascript:">` runs only on click; an iframe's `javascript:` src runs in the iframe's window. The real evidence is the DOM element/attribute check. Wording fix. |
| 6a | harness README, evidence Version drift | Recorded ProseMirror versions are not reproducible: `@tiptap/pm` 3.33.1 uses caret ranges (`prosemirror-model ^1.25.12`) and the lockfile is not committed | low | patch | Verified in `node_modules/@tiptap/pm/package.json`. Lockfile exclusion is an Owner decision; fix is a note, not a lockfile. |
| 6b | `spike.spec.ts` `versions()` | Picks an arbitrary version if two are installed | false | reject | `.pnpm` holds exactly one version of each ProseMirror package, so the reported versions are the loaded ones. |
| 7 | evidence Effort vs timebox | "Reached without hitting the cap" asserted with no Owner hours reported | low | patch | Timebox is in Owner effort; the claim cannot be supported until hours are reported (DoD, CLAUDE.md effort rule). Wording fix. |
| 8 | evidence Setup "Runner" | Playwright/Vite/Node versions not in `results.json`; Node 26.13.0 is likely wrong | medium | patch | The shell and `pnpm exec node` resolve v24.12.0; `.nvmrc` says 26.13.0 and the run did not record which ran. Accuracy of the evidence record. |

## Design Notes

PROVISIONAL: ProseMirror normalises on load. `Fragment.fromArray` joins adjacent same-markup text nodes, `doc` content `block+` forces one paragraph, and empty text nodes are invalid. Most expected "differences" are therefore schema-rule questions, not converter bugs. The verdict should turn each one into a candidate rule for 1.6 (for example "≥1 paragraph, ≤1 text per paragraph, no empty text, no U+0000") rather than a workaround in the editor. The `pasteHTML`/`pasteText` API names come from prosemirror-view and must be confirmed against the pinned version. U+0000 matters because PostgreSQL `jsonb` rejects it (AD-3, real PostgreSQL).

## Verification

**Commands:**
- `pnpm exec playwright test -c _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/evidence/sp-f4a-harness/playwright.config.ts`: expected to complete and write `results.json`. Test "failures" are findings, not blockers.
- `git status --short`: expected to show only the evidence folder, `docs/contribution-log.md` and this plan.

**Manual checks:**
- The targeted Owner paste check, if needed, and the dated Owner verdict in `evidence/sp-f4a-rich-text.md`.
