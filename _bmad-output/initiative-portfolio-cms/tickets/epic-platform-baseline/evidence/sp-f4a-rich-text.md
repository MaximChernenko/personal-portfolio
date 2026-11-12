---
spike: SP-F4a
ticket: 5
title: "SP-F4a: does the paragraph/text subset round-trip with the candidate editor?"
status: accepted
accepted: 2026-11-12
run: 2026-11-12
---

# SP-F4a: paragraph/text subset round-trip with Tiptap

**Status: accepted by the Owner on 2026-11-12, with schema adjustments R1–R6** (see [Owner verdict](#owner-verdict)). The verdict approves the provisional schema direction for story 1.6, not the production editor implementation. The limitations under [Remaining uncertainty](#remaining-uncertainty) are acknowledged and remain unverified.

## Proposed verdict

**Pass with a schema adjustment.** Tiptap 3.33.1 loads and returns the paragraph/text subset without text loss. On the load path, all 20 samples kept every character byte-exact, including Ukrainian, NFD forms, ZWJ emoji, bidi controls, C0 controls, CR/LF and whitespace-only paragraphs. The three differences are all about how an empty body, an empty paragraph and split text are represented:

| Class | Samples |
|---|---|
| exact | 17 |
| normalized | 2: adjacent text nodes merged (04), `content: []` omitted (06) |
| loss/unsupported | 1: the empty body `content: []` is refused by the editor's content check and loads as an invalid doc (01) |

The proposal is that story 1.6 adopts rules R1–R5 below, so every stored body is already in the form the editor emits. R6 is the Owner's decision. (The Owner adopted R1–R6 on 2026-11-12.)

**The edit path is not lossless for line breaks.** Stored `\r` and `\n` survive loading (samples 09 and 10), but the first keystroke in that paragraph silently turns them into spaces (see [Edit-path probe](#edit-path-probe)). Unless R6 is adopted or a `hardBreak` node is added, any stored `\r` or `\n` is lost on the first edit of its paragraph.

With R1–R5, every remaining valid sample round-trips exactly on the load path. With R6 as well, no tested stored body changes on the edit path either.

Paste never produced a doc outside the candidate schema: 18 of 18 results were valid (3 exact, 15 loss/unsupported), with no mark, attribute or HTML surviving and no script run. It does lose text structure, for example `<br>` becomes a space and table cells are glued together. Those are paste-UX findings for epic 8 and SP-F4, not schema problems.

## Setup

| Item | Value |
|---|---|
| Editor | `@tiptap/core`, `@tiptap/pm`, `@tiptap/extension-document`, `-paragraph`, `-text`: all **3.33.1** exactly (current stable on 2026-11-12) |
| ProseMirror (resolved under `@tiptap/pm`) | prosemirror-model 1.25.13, prosemirror-view 1.42.9, prosemirror-state 1.4.4, prosemirror-transform 1.12.5 |
| Candidate | `zod` 4.6.7 (same exact version as `packages/contracts`), no Tiptap import |
| Editor config | `new Editor({ extensions: [Document, Paragraph, Text], enableContentCheck: true })`, Tiptap core extensions at their defaults |
| Runner | Playwright 1.65.0, Chromium 158.0.8127.18 only, Vite 8.3.6 dev server, Node v26.13.0 (the runner process, selected by `.nvmrc` through nvm). All are recorded in `results.json` `versions`. |
| Harness | [`sp-f4a-harness/`](sp-f4a-harness/) (disposable), raw output in [`sp-f4a-harness/results.json`](sp-f4a-harness/results.json), run 2026-11-12T20:12Z |

Round-trip path for each sample: `candidateDoc` check → `toTiptap` → a new `Editor` constructed with `content` (the load path an editor screen uses) → `editor.getJSON()` → `fromTiptap` → deep equality with the input (`util.isDeepStrictEqual`, no ignore-list). JSON crosses into the page as text, so lone surrogates and control characters arrive intact.

## Candidate shape (provisional)

```ts
text      = strictObject({ type: "text", text: string, min 1, no U+0000, well-formed UTF-16 })
paragraph = strictObject({ type: "paragraph", content?: text[] })
doc       = strictObject({ type: "doc", content: paragraph[] })
```

This is the Owner's ProseMirror-like shape, fixed before the run and not changed afterwards. The empty doc, empty `content` arrays and several text nodes per paragraph were deliberately left open, because they are the questions under test.

Because the stored shape and Tiptap's JSON coincide on this subset, both converters are an identity mapping behind a gate. Each one validates against the candidate, refuses anything else with an `OutOfSubsetError`, and builds a fresh object. Nothing is ever stripped silently.

## Round-trip results (AC 1)

| # | Sample | Class | Differences and cause |
|---|---|---|---|
| 01 | empty body, `content: []` | **loss/unsupported** | The content check fails with `Invalid content for node doc: <>`, because `doc` is `block+`. Tiptap emits `contentError` and falls back to an unchecked parse that keeps the invalid empty doc. The view renders no paragraph, and `getJSON()` returns `{"type":"doc"}` with no `content` key, which `fromTiptap` refuses. The plan expected a forced empty paragraph. That does **not** happen on the JSON load path: `Node.fromJSON` never fills required content. Only the HTML/text parse does, as a new empty editor shows by emitting `{"type":"doc","content":[{"type":"paragraph"}]}`. |
| 02 | single paragraph | exact | — |
| 03 | HTML-like text (`<script>`, `&amp;`, `javascript:`) | exact | Stays literal text. |
| 04 | 3 adjacent text nodes in one paragraph | normalized | `content.length 3 → 1`, with the text joined unchanged. Cause: `Fragment.fromArray` merges adjacent text nodes that have the same marks on load. |
| 05 | empty paragraph `{type:"paragraph"}` | exact | — |
| 06 | empty paragraph as `content: []` | normalized | `content: [] → absent`. Cause: `Node.toJSON` writes `content` only when the node has children. |
| 07 | leading, trailing and multiple spaces; single-space paragraph | exact | — |
| 08 | tab, NBSP | exact | — |
| 09 | `\n` inside text | exact (load path) | Exact on load. The editor DOM keeps the `\n`, and Tiptap's injected CSS (`white-space: break-spaces`) shows it as a line break (not checked visually). **It is silently lost on the first edit:** typing in the paragraph turns every `\n` into a space. See the [edit-path probe](#edit-path-probe). |
| 10 | `\r\n` and a lone `\r` inside text | exact (load path) | Exact on load. **It is silently lost on the first edit:** `\r\n` and `\r` each become one space. See the [edit-path probe](#edit-path-probe). |
| 11 | whitespace-only paragraphs (spaces, tab, NBSP, U+3000) | exact | — |
| 12 | Ukrainian: ʼ U+02BC, ’ U+2019, ґ є і ї, «», №, ₴ | exact | — |
| 13 | NFC vs NFD (é, й, ї) | exact | Not normalized to NFC; both forms are kept. |
| 14 | ZWJ emoji, flag, skin tone, VS15/VS16 | exact | — |
| 15 | combining marks (stress accent, stacked diacritics) | exact | — |
| 16 | RTL text, LRM, RLM, RLO/PDF, isolates | exact | — |
| 17 | ZWSP, ZWNJ, ZWJ, word joiner, soft hyphen, BOM | exact | — |
| 18 | BEL, ESC, DEL, NEL, U+2028/2029, U+FFFD, astral characters | exact | — |
| 19 | long realistic body: 40 paragraphs, one 12,000-char word | exact | — |
| 20 | generated probe: 1,000 paragraphs, 109,905 chars | exact | Compared in full; `results.json` keeps counts and a hash only. |

The rendered DOM text matched the output paragraphs for all 20 samples.

**Large probe (one run, indicative only):** editor construction plus `getJSON()` took 15.8 ms in the page, and 36 ms for the whole page call including transfer. Each converter took under 0.5 ms. Sample 19 took 65 ms, most likely the layout of the 12,000-char word. Neither result is a limit; 1.6 sets limits.

## Edit-path probe

The round trip above only loads a body and reads it back. This probe adds one real edit. Each body is loaded into the main editor with `setContent`, the cursor is placed after Tiptap's deferred focus, and Playwright types `X` on the keyboard. The expected result is the loaded doc with `X` appended at the cursor.

| Case | Cursor | Class | Difference |
|---|---|---|---|
| 09 `\n` in text | end of first paragraph | **loss/unsupported** | `"line one\nline two\nX"` → `"line one line two X"` |
| 09 `\n` in text | end of doc (the `"\n"` paragraph) | **loss/unsupported** | `"\nX"` → `" X"` |
| 10 `\r\n` and `\r` in text | end of first paragraph | **loss/unsupported** | `"windows\r\nline\rold-macX"` → `"windows line old-macX"` |
| control: `"a  b\tc d"` | end of first paragraph | exact | Double space and tab kept. |

**Cause.** The first keystroke makes prosemirror-view 1.42.9 re-read the edited paragraph from the DOM (`readDOMChange`), using `preserveWhitespace: true`. In that mode, prosemirror-model 1.25.13's `DOMParser` keeps spaces and tabs but replaces `\r?\n|\r` with a space. No error or event is raised. The control shows that other whitespace survives the same path.

Before the fix to wait for Tiptap's focus (it focuses inside a `requestAnimationFrame`), the first typed character of a run was sometimes dropped. The recorded run waits for focus and asserts it before typing.

## Invalid stored bodies

`toTiptap` refused all 11. The "Editor alone" column shows what the editor does with `enableContentCheck: true` when the raw body bypasses the converter.

| Case | Converter | Editor alone |
|---|---|---|
| N1 unknown node (`heading`) | refused | `contentError`, then **falls back to an empty paragraph** (content silently replaced) |
| N2 mark (`bold`) | refused | `contentError`, then empty paragraph |
| N3 `attrs` on paragraph | refused | **no error**: the attribute is silently dropped |
| N4 paragraph inside paragraph | refused | `contentError`, then loads the **invalid nested structure** |
| N5 empty text node | refused | `contentError`, then empty paragraph |
| N6 U+0000 in text | refused | **no error**: loaded unchanged |
| N7 lone high surrogate | refused | **no error**: loaded unchanged |
| N8 lone low surrogate | refused | **no error**: loaded unchanged |
| N9 text node directly in doc | refused | `contentError`, then loads the **invalid doc** |
| N10 `hardBreak` node | refused | `contentError`, then empty paragraph |
| N11 unknown key on doc | refused | **no error**: the key is silently dropped |

The content check is necessary but not enough. After a `contentError` the editor holds either an empty doc, so a save would wipe the body, or an invalid one. Some invalid input loads with no error at all. The schema and converter are the only reliable guard.

## Out-of-subset Tiptap JSON

`fromTiptap` refused all 5: a bold mark, a heading, a link mark with a `javascript:` href, paragraph `attrs`, and an empty `marks: []`.

## Paste (AC 2)

Every fixture starts from an empty editor and goes through prosemirror-view's own paste pipeline: `view.pasteText` for plain text and `view.pasteHTML` for HTML. The fixture's `expectParagraphs` were written before the run on one principle: every source line or text block (`p`, `h*`, `li`, `td`/`th`, a `<br>`-separated line) becomes one paragraph. The classes are computed from that.

| Fixture | Class | Valid | Text outcome and cause |
|---|---|---|---|
| P1 plain, 3 lines | exact | yes | One paragraph per line. |
| P2 plain, blank lines | loss/unsupported\* | yes | Blank lines collapse: 3 paragraphs, not 6; the 3 intended empty paragraphs are lost. Cause: prosemirror-view `pasteText` splits plain text on `(?:\r\n?\|\n)+`. |
| P3 plain, CRLF and lone CR | loss/unsupported\* | yes | CRLF and CR split lines correctly, but the blank line is dropped. Same cause as P2. |
| P4 plain, tabs | exact | yes | Tabs kept. |
| P5 plain, spaces, Ukrainian, ZWJ, NFD, NBSP, ZWSP | exact | yes | Byte-exact. |
| R1 bold, italic, underline, code | loss/unsupported | yes | Formatting dropped by design. Text identical. |
| R2 headings | loss/unsupported | yes | Headings become paragraphs. Text identical. |
| R3 nested and ordered lists | loss/unsupported | yes | Each item becomes a paragraph. Text identical. |
| R4 links incl. `javascript:` | loss/unsupported | yes | `href`, `title` and `target` dropped. Link text kept. |
| R5 images incl. `onerror` | loss/unsupported | yes | Images and `alt` text dropped. |
| R6 table | loss/unsupported | yes | **Cells glued without a separator**: `"Col ACol BA1B1"`. `td`, `th` and `tr` are not block tags in prosemirror-model's `DOMParser`, so word boundaries are lost. |
| R7 hostile (`style`, `on*`, `<script>`, `<style>`, `<svg onload>`, `<iframe>`) | loss/unsupported | yes | Only "Styled" and "End" kept. No attribute in the JSON or the editor DOM. |
| R8 `<br>` line breaks | loss/unsupported | yes | **Each `<br>` became a space**: `"Line one Line two"`, `"Next After double"`. Without a hard-break node, `leafFallback` inserts `\n`, and HTML whitespace collapsing turns it into a space. |
| R9 Google Docs-style HTML | loss/unsupported | yes | Bold and list dropped. The blank line between paragraphs (`<br>`) is lost, and Shift+Enter becomes a space (`"Soft break"`). The `docs-internal-guid` wrapper and styles are gone. |
| R10 Word-style HTML | loss/unsupported | yes | Word's fake list bullet **survives as text**: `"·"` plus 6 NBSP plus a space before "List item". The tab becomes a space. The empty Word paragraph becomes an NBSP-only paragraph. No `mso-` content survives. |
| R11 ProseMirror-origin HTML (`data-pm-slice`) | loss/unsupported | yes | Heading, list and bold flattened. Text identical. |
| R12 ProseMirror-origin with list context | loss/unsupported | yes | The `bulletList` context is ignored (unknown type). Text identical. |
| E1 synthetic `ClipboardEvent('paste')` with R9's `text/html` and `text/plain` | loss/unsupported | yes | Same doc as `pasteHTML(R9)`. This confirms the browser handler path uses the HTML flavour. |

Each paste row in `results.json` carries `differences`, an index-based diff of expected against output paragraphs.

\* **Reclassed by the Owner verdict (2026-11-12, point 3).** The first runs classed P2 and P3 `normalized`, because every character of text survives. The Owner ruled that dropped blank lines are not harmless: when intentional empty paragraphs or meaningful separators are lost, the result is `loss/unsupported`. `normalized` is reserved for transformations that keep meaningful content **and** paragraph structure. The harness classifier now applies that rule (it still names the cause), and the re-run's observed outputs are identical to the earlier run's; only the two classes changed. No paste result is `normalized`.

**Security observations (Chromium only):**
- Every fixture's resulting JSON held only `doc`, `paragraph` and `text`.
- The editor DOM held only `<p>` elements, with no attributes, in all 18 results.
- A `window.__spikeXss` counter covered the vectors that would run while parsing or inserting: `onerror`, `onload`, `onclick` and `<script>`. It stayed at 0, consistent with prosemirror-view parsing clipboard HTML in a detached document. (`onclick` would fire only on a click, so its 0 shows only that it did not run during paste.)
- The `javascript:` href and the `<iframe>` cannot be observed by that counter: an href runs only on click, and an iframe `src` runs in the iframe's own window. The evidence for those is different: no `<a>` or `<iframe>` element and no attribute reached the editor DOM, and the forbidden-string check found no `javascript:`, `href` or `__spikeXss` in the resulting JSON.

**Targeted Owner manual paste check: skipped, approved by the Owner on 2026-11-12** (the remaining uncertainty is paste UX and cross-browser behaviour, owned by follow-up work). The original reasoning follows. The fixtures are hand-written approximations of Google Docs and Word clipboard HTML, not captured clipboard data, so how faithfully real clipboard text survives remains uncertain. That uncertainty does not reach the 1.6 schema decision. The parser can only build `doc`, `paragraph` and `text` nodes, and in every fixture, including the hostile ones, the result was schema-valid. What real clipboards would change is text fidelity (bullets, line breaks, cells), which is epic 8's paste UX and moves to SP-F4. If the Owner wants it anyway (≤15 min), use the procedure in the harness README:

1. Paste from a real Google Doc and a real Word or Pages document, each containing bold text, a bullet list, a Shift+Enter line break and a small table.
2. Read the live JSON and the "Candidate schema" line under the editor.
3. Record any `INVALID` result here.

## Proposed schema rules for 1.6

| Rule | Evidence | Trade-off |
|---|---|---|
| **R1** `doc.content` has at least 1 paragraph. The canonical empty body is `{"type":"doc","content":[{"type":"paragraph"}]}`, exactly what an empty editor emits. | 01 | The publish tier's "required field is empty" check must test for text, not array length (1.6 Req 2). The alternative, allowing `[]` and mapping it to one paragraph in the converter, puts a normalization into the converter and changes the stored body on its first save. |
| **R2** No two adjacent text nodes with the same marks. In the MVP, with no marks, that means at most 1 text node per paragraph. | 04 | Worded this way it carries over to marks in SP-F4, where adjacent nodes with different marks are legitimate. Writers such as the MVP plain inputs must join text before saving. |
| **R3** An empty paragraph is `{"type":"paragraph"}`. If `content` is present it must be non-empty. | 06 | Strict on writers, but there is one canonical form, so a round trip never produces a revision diff. |
| **R4** Keep: text non-empty, no U+0000, well-formed UTF-16. | N5–N8 | The editor accepts U+0000 and lone surrogates silently, so the schema is the only guard. PostgreSQL `jsonb` is expected to reject `\u0000` and unpaired surrogate escapes. This is not tested here; 1.6 confirms it on real PostgreSQL. |
| **R5** Keep strict objects everywhere: no `attrs`, no `marks`, no unknown keys. | N3, N11, T1–T5 | The editor silently drops unknown attributes and keys even with the content check on. Only a strict schema turns that into an error. |
| **R6** (adopted by the Owner, 2026-11-12) Forbid `\r` and `\n` in text, so a line is always a paragraph. | 09, 10, the edit-path probe, P1–P3, R8 | For: stored `\r` and `\n` survive loading but are **silently lost on the first edit** of their paragraph, because prosemirror-view re-parses the edited paragraph and the parser turns each line break into a space. R6 rules that loss out. It also gives MVP plain inputs, paste and the editor one representation: paste already turns lines into paragraphs, and the renderer never has to handle a line break inside text. Multiple spaces are a separate renderer question either way. Against: the MVP plain-input adapter must split lines into paragraphs, and a soft line break inside a paragraph cannot be stored until a `hardBreak` node exists (SP-F4). If not adopted and no `hardBreak` node exists, `\n` round-trips only until someone types in that paragraph. Line structure written by plain inputs would then degrade to spaces without any error. |

Considered but **not** proposed as rules, left for 1.6 to decide:

- **Length limits.** The 110,000-char probe is cheap, so limits are a content decision.
- **Bidi overrides (U+202E) and other invisible controls.** They round-trip exactly (16–18). Rejecting them prevents spoofed text, but the same mechanism would also block the LRM/RLM marks and isolates that legitimate mixed-direction text uses.

## Findings for epic 8 (editor, not schema)

- Validate with `toTiptap` before loading. Treat any `contentError` as fatal, and never let a fallback doc be saved, because the fallback is empty or invalid (N1–N10).
- Expect the edit path to rewrite text. Typing in a paragraph re-parses it from the DOM, and line breaks inside text become spaces (edit-path probe). If R6 is not adopted, the editor needs a `hardBreak` node, or a `\n`-aware parse rule, before it edits any body that contains `\r` or `\n`.
- Wait for Tiptap's deferred focus (`requestAnimationFrame`) before sending input in tests; otherwise a first keystroke can be dropped.
- Plan paste transforms for SP-F4, for example via `transformPastedHTML`: turn `<br>` into a paragraph split or a hard break, give table cells separators, and strip Word `mso-list:Ignore` bullets and NBSP-only paragraphs.

## Expected failing assertions vs harness defects

The harness run reports its one Playwright test as **failed**. That is expected, and it is not a harness defect. The test uses soft expectations to mark findings, and exactly four of them fail. Each one records Tiptap/ProseMirror behaviour:

| Failing assertion | What it records |
|---|---|
| `01-empty-body class` | The empty body loads as an invalid doc (round-trip row 01). Answered by R1. |
| `09-lf-in-text edit path` | `\n` becomes a space on the first edit (edit-path probe). Answered by R6. |
| `09-lf-in-text (doc end) edit path` | The same, in a `"\n"`-only paragraph. Answered by R6. |
| `10-crlf-cr-in-text edit path` | `\r\n` and `\r` become a space on the first edit. Answered by R6. |

Neither the tests nor the candidate schema were changed to turn these green.

The review on 2026-11-12 found and fixed these **harness defects**, none of which changed an observed output:
- the paste classifier treated whitespace and blank-line differences as `normalized` without naming a cause;
- paste rows had no per-fixture diff, and the E1 row lacked its input and DOM fields;
- the runner, Vite and Node versions were not recorded;
- the first edit-path keystroke could be lost before Tiptap's deferred focus.

No known harness defect remains.

## Remaining uncertainty

The Owner acknowledged these limitations on 2026-11-12. They do not block the provisional verdict, but none of them is verified behaviour.

- **Engines.** Only Chromium 158 ran. Firefox and WebKit were not tested. WebKit has its own NBSP paste path (`restoreReplacedSpaces`). Impact: low for round-trip, because the JSON load path does not touch the DOM parser; medium for paste text fidelity. SP-F4 should run all three engines.
- **Real clipboard data.** See the manual-check note above.
- **Edit path.** One keystroke at a paragraph's end was probed (samples 09, 10 and a control), and it showed the line-break loss above. Other characters from samples 11–18 were not probed on the edit path, so the edit path may rewrite other characters too. The same goes for Enter/Backspace splitting and joining, and Ukrainian IME composition. All of these move to SP-F4 (keyboard accessibility). If R6 is not adopted, 1.6 should probe the edit path more widely before it relies on the round trip.
- **Marks, links, lists and subheadings** move to SP-F4 (Launch).
- **PostgreSQL** behaviour for U+0000 and surrogates is expected, not verified (R4).
- **Version drift.** The result holds for Tiptap 3.33.1 and the ProseMirror versions above. Any Tiptap upgrade should re-run the harness. The ProseMirror versions are not reproducible from committed sources: `@tiptap/pm` 3.33.1 depends on caret ranges (for example `prosemirror-model ^1.25.12`, `prosemirror-view ^1.42.6`), and the harness lockfile is gitignored by Owner decision. A re-run may therefore resolve newer ProseMirror versions; compare `results.json` `versions` before comparing results.

## Effort vs timebox

The timebox is a 4 h cap on Owner effort. The Owner has not reported any hours, so none are recorded here or invented. Whether the cap held is therefore unreported. The AI-assisted implementation and runs took one session, and each harness run takes about 3 s.

## Epic Notes line

Recorded in the epic Notes on 2026-11-12 at the Owner's instruction:

> Decision: 2026-11-12, Owner. SP-F4a accepted with schema adjustments (`evidence/sp-f4a-rich-text.md`). On Tiptap 3.33.1 (Chromium only), the paragraph/text subset loads and reads back without text loss: 17/20 samples exact, 2 normalized (adjacent text merged, `content: []` omitted) and 1 unsupported (empty doc). On the edit path, `\r`/`\n` in text is silently turned into spaces. Story 1.6 enforces R1–R6 in the stored schema (≥1 paragraph; ≤1 text node per paragraph; empty paragraph without `content`; non-empty text, no U+0000, well-formed UTF-16; strict objects; no `\r`/`\n` in text) and encodes the canonical structure instead of relying on Tiptap to repair invalid stored documents. Intentional inline line breaks belong to SP-F4. All 18 paste fixtures yielded schema-valid docs; dropped blank lines count as loss, and paste fidelity and other engines go to SP-F4. The manual paste check was skipped with approval. This approves the provisional schema direction, not the production editor.

## Owner verdict

**Date:** 2026-11-12 · **Owner:** the Owner (recorded from the Owner's written verdict)

- **Verdict: accept with schema adjustments.** The ProseMirror-like JSON structure is approved as the basis for story 1.6. This is the provisional schema direction, not the production editor implementation.
- **R1–R6 approved, including R6.** The stored paragraph/text subset must enforce all six rules, including no CR/LF characters inside text nodes. Future support for intentional inline line breaks belongs to SP-F4 and its owning implementation stories.
- **Round-trip findings accepted.** The 17 exact, 2 normalized and 1 unsupported cases are sufficient evidence for this limited subset. Story 1.6 must encode the resulting canonical structure, not rely on Tiptap to repair invalid stored documents.
- **Paste classification.** Dropped blank lines are not automatically harmless normalization. When intentional empty paragraphs or meaningful separators are lost, the result is `loss/unsupported`, so P2 and P3 are reclassed. `normalized` is reserved for transformations that keep meaningful content and paragraph structure. The observed outputs are unchanged.
- **Expected failing assertions** are kept as documented experimental failures, distinct from harness defects (see [Expected failing assertions vs harness defects](#expected-failing-assertions-vs-harness-defects)). Tests and the candidate schema were not modified to obtain a green result.
- **Targeted manual paste check: skipped, approved.** The remaining uncertainty is mainly paste UX and cross-browser behaviour, which belong to follow-up work.
- **Remaining limitations acknowledged:** Chromium-only coverage, synthetic Google Docs and Word fixtures, untested IME and paragraph-editing behaviour, unverified PostgreSQL U+0000 handling, and unpinned transitive ProseMirror versions. They do not block this provisional verdict, but must not be represented as verified behaviour.
- **Owner effort used:** not reported.
