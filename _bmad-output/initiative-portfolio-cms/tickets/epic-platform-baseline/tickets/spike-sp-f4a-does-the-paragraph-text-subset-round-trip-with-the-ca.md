---
id: 5
type: spike
title: "SP-F4a: does the paragraph/text subset round-trip with the candidate editor?"
parent: epic-platform-baseline
covers: [R10]
after: [1]
refined: true
hitl: true
risk: medium
---

# SP-F4a: does the paragraph/text subset round-trip with the candidate editor?

## Description

**Question.** Does the paragraph/text rich-text subset convert both ways with the candidate editor (Tiptap) without loss?

**Hypothesis.** The constrained JSON subset maps losslessly to Tiptap's document model and back for the MVP's paragraph and text nodes.

**Who waits.** Story 1.6 (schema), epic 8's editor, AD-18.

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/evidence/`, then the epic's Notes.

## Approach

**Timebox:** 4 h of Owner effort (Claude Code assisted); a cap, not an estimate.

**Prerequisites:**

- Story 1.1 workspace; a throwaway page with Tiptap pinned exactly.

**Experiment:**

1. Write 20 sample bodies: empty, long, Unicode (incl. Ukrainian), whitespace edge cases, maximum length.
2. Convert schema → Tiptap → schema for each; compare structurally.
3. Paste plain and rich text into the editor; confirm unsupported content is dropped or refused without corrupting the subset.

**Rules:**

- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, present options to the Owner; never mark the gate passed and never extend the timebox automatically.
- Status: `refined: true` means the plan is approved; evidence status stays **not run, gate pending** until the evidence record says otherwise.
- Spike code is disposable unless later reviewed and tested like product code.

## Acceptance Criteria

1. **Every sample round-trips structurally identical, or each difference is listed**
   Verify: `evidence/sp-f4a-rich-text.md` in the epic folder
2. **Paste behaviour is recorded**
   Verify: same file
3. **The Owner accepts the verdict or approves a schema adjustment before story 1.6**
   Verify: same file, dated

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-platform-baseline/epic-platform-baseline.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-18; Validation Gates SP-F4a

## Notes

- On failure: Adjust the schema before content accumulates (Validation Gates SP-F4a); AD-18 stays editor-independent.
- Human step: the Owner reviews the evidence and dates the verdict.
