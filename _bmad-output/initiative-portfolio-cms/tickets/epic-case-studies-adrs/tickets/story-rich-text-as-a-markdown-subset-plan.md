---
title: 'Story 14.1: Rich text as a Markdown subset (close-out of the residual scope)'
type: 'chore'
ticket: '1'
created: '2026-12-21'
status: 'done'
baseline_revision: '9e35c48d01b1689c813c511ee54f3f91917d7e57'
route: 'full'
route_source: 'auto'
risk: 'low'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 8.3 already delivered most of the 14.1 ticket. D17 added the full AD-18 node set, D19 made Tiptap the editor for every rich-text field instead of the Markdown subset, and F9 added the link recheck at render. Only image usages remain, and they need the media asset model from 15.1. As written, the ticket also makes Epic 15 wait on 14.1.

**Approach:** Write no rich-text code. Move image usages to 15.1, reconcile AD-18 and the ticket tree, and close 14.1. One PR carries four commits, in this order:
1. The 13.2 closure.
2. The Work index arrow refinement, as visually approved.
3. The flaky skill-row test fix.
4. The 14.1 completion, including the documentation, architecture and backlog updates.

**Owner decisions (2026-12-21):**
- **D1 (1A) Images move to 15.1.** Inline images in the shared Tiptap editor are an explicit Owner requirement. 15.1 delivers them as one shared rich-text capability for every current and future rich-text field: Project Overview (`summary`), Role and Key Outcomes; Experience summaries; Case Study sections; ADR content. It reuses the shared editor, schema, validation, media reference resolution and renderer; there are no field-specific implementations. Images reference managed media assets, carry localized alt text per usage, and behave the same in CMS editing, Preview and published content. All existing rich-text safety, localization, accessibility, publication and NDA rules hold, and plain-text fields do not change. 15.1 planning decides the editing interaction, upload flow, validation and rendering. 14.1 adds no placeholder image node and no media infrastructure.
- **D2 (2A) Ticket and architecture edits.** The Build session updates the affected ticket descriptions and dependencies, and AD-18, directly. No PO session is needed. It verifies that the tree has no cycles and that 14.2, 15.1 and the stories after them keep correct prerequisites. Story 11.7 stays deferred.
- **D3 (3B) Risk is `low`.** This reflects the remaining scope, on the plan and on the 14.1 ticket.
- **D4 The PR structure** above is approved, with no change to the Work index refinement or the stationary-pointer behaviour (native browser behaviour). The test fix corrects the measurement synchronization and keeps the assertions, with no delays, retries or weaker checks. It is proved by 20 targeted runs, not by repeating the whole browser suite.

## Boundaries & Constraints

**Always:** Keep commits atomic and in the order above. Stage by explicit path. Keep the 14.1 title unchanged: the plan's file name comes from it. Keep the dated decision records (`simplification-proposal-2026-12-09.md`, reviews, memlogs) unchanged.

**Never:** Changes to `packages/contracts/src/rich-text.ts`, `apps/cms/components/rich-text-editor/*`, `apps/cms/lib/rich-text-extensions.ts` or `packages/public-ui/src/components/rich-text/*`. A Markdown parser. An image node or any media code. Changes to the Work index files. Push, a PR, or a merge without the Owner.

## I/O & Edge-Case Matrix

| Ticket element | Status | Evidence |
|---|---|---|
| Subheadings, lists, links, emphasis, inline code, code blocks | Delivered (8.3 D17) | `rich-text.ts` R1–R9; `rich-text.test.ts` |
| Safe renderer; F9 recheck | Delivered | `RichText.tsx` (`isAllowedLinkHref`); `RichText.test.tsx`; F9 resolved in `deferred-work.md` |
| Markdown subset parsed on Save | Superseded (D19) | identity converter; `rich-text-extensions.test.ts` |
| Raw HTML rejected | Delivered | strict schema; `sanitizePastedHtml`; e2e "pasted HTML keeps only what the contract allows" |
| Playwright for editing and Preview | Delivered | `editor-controls.spec.ts`, `project-page.spec.ts`, `profile.spec.ts` |
| Image usages | Moved to 15.1 (D1) | — |

</frozen-after-approval>

## Code Map

- Uncommitted on `main`, kept as is. Closure: the 13.2 plan (`…/epic-profile-homepage/tickets/story-identity-first-homepage-work-index-and-profile-page-plan.md`), `docs/staging-checklist.md` and `_bmad-output/initiative-portfolio-cms/deferred-work.md`. Refinement: `packages/public-ui/src/components/work-index/WorkIndex.tsx`, `WorkIndex.module.scss` and `e2e/site/work-index.spec.ts`.
- `e2e/cms/profile.spec.ts` ~L1560: the 390 px step of "a skill row keeps its labels, inputs and actions aligned…". It reads `boundingBox()` twice, and the page scrolls about 155 px between the reads.
- `deferred-work.md` L290–293: the flaky-test entry. Add `resolved:` in commit 3.
- `architecture-portfolio-cms.md`: AD-18 Status and Rule (L379, L385–386) and the Deferred row "WYSIWYG editor | Markdown subset at Launch" (L751, stale since D19).
- `tickets/tickets.toml`: the Epic 14 description (L144) and the Epic 15 `after` (L158). `epic-case-studies-adrs/epic-case-studies-adrs.md` L15. `epic-case-studies-adrs/tickets/tickets.toml`: the 14.1 description and `risk`. `epic-media/tickets/tickets.toml`: the 15.1 description and `after`.

## Tasks & Acceptance

**Execution:**
- [x] Create `story/14-1-rich-text-close-out` from `main`. Commit 1 is the three closure files. Commit 2 is the three Work index files.
- [x] `e2e/cms/profile.spec.ts` -- after the resize, read both inputs' `getBoundingClientRect()` in one `group.evaluate`, then apply the same two assertions. Mark the `deferred-work.md` entry `resolved:` with the 20-run result. Commit 3.
- [x] AD-18: images move to 15.1 as the shared capability (D1), and the Deferred row reflects D19.
- [x] Ticket tree:
  - 14.1: the description states the delivered scope and the move; `risk = "low"`.
  - 15.1: the description gains D1's requirements; `after = ["14.2"]`, so every listed field exists when 15.1 proves images in it.
  - Epic 15: `after` needs "case-study and ADR sections (14.2)"; the 11.7 need stays.
  - Epic 14: the descriptions say AD-18 rich text with the Tiptap editor.
- [x] This plan: Closure section, then commit 4.

**Acceptance Criteria:**
- Given the branch, when its commits are listed, then there are exactly the four above, in order, and none touches rich-text or Work index source.
- Given the fixed spec, when its test runs 20 times, then it passes every time, with both assertions unchanged.
- Given the edited tree, when `tickets.py status` runs, then it exits 0 and reports no new `order_conflict` beyond the existing epic-cms-editor-preview one. 14.2 keeps `after = [1, "13.1"]`, 15.2 keeps `[1, "11.7"]`, 14.3 keeps `["13.2", 2]`, and 15.1 shows `after = ["14.2"]`.
- Given AD-18 and the tickets, when a reader looks for rich-text images, then each names 15.1 as the owner, and none names a Markdown subset as the editor.

## Design Notes

15.1 waits on 14.2, not only on 8.3, because D1 lists Case Study sections and ADR content, which 14.2 creates. This matches the M4 order (14.2, then 15.1). It adds no cycle: Epic 14 waits on 13 and 8, and nothing in Epic 14 waits on 15. 15.1 must also reconcile EXPERIENCE.md and DESIGN.md "Media field" with inline images.

## Verification

**Commands:**
- `pnpm format:check && pnpm lint && pnpm typecheck` -- pass.
- `pnpm --filter @portfolio/cms build && pnpm --filter @portfolio/api build:e2e`, then the "skill row keeps" test of the `cms-profile` project with `--repeat-each=20 --workers=1` and `TEST_DATABASE_ADMIN_URL=postgres://postgres@127.0.0.1:54318/postgres` -- 20/20 pass (how it was run: Implementation Notes).
- `uv run _bmad/method/scripts/tickets.py status` -- exit 0, with the dependencies as in the criteria.
- PR CI (full scope: site, e2e and docs change) and the staging deploy cover the rest.

## Implementation Notes

- **Test project.** The approved command named `cms-chromium`, which ignores `profile.spec.ts` ("No tests found"). The spec runs in `cms-profile`, whose dependency chain runs every editor and Publish spec first. The 20 runs therefore used a temporary config outside the repository: `playwright.config.ts` with `cms-profile` depending only on `cms-editor-setup`. One worker, because the Profile is one item per server.
- **Input lookup.** The evaluate finds each input by its label's text ("Skill 1, English", "Skill 1, Ukrainian"), so it measures the same two inputs as before.
- **15.1 and 15.2.** Clarified by the Owner before the commits (2026-12-21): the two stories deliver the whole D1 capability together, with nothing dropped. 15.1 owns upload and storage, the schema node, editing, validation, reference resolution and the renderer; 15.2 owns delivery in Preview and in site builds, for every rich-text field. Until 15.2 is live, nothing may publish a broken or unresolved image reference; the gate itself is left to their planning. Decorative images with empty alt text are approved.
- **AD-18 Deferred row.** "WYSIWYG editor" became "Rich-text inline images", which points to 15.1.
- `epic-media.md` got the same description change as its `tickets.toml` entry, to keep the two equal.

## Plan Change Log

## Review Triage Log

Quick review, 2026-12-21, one reviewer.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | EXPERIENCE.md "CMS mobile scope" still says images come with 14.1 | low | Confirmed at L583; the only stale pointer left outside dated records | patch: 15.1 |
| 2 | 15.1 `verify` refuses missing alt text with no decorative choice and no tier | medium | R34 (FR-33) and the EXPERIENCE.md "Media field" row allow a decorative mark and require alt text only at Publish; the Save tier never blocks a safe Draft | patch: the 15.1 entry and AD-18 |
| 3 | 15.1 promises Preview and published behaviour that only 15.2 can prove | medium | 15.2 has `after = [1, "11.7"]` and did not mention inline images | patch: the dependency is stated in both entries |
| 4 | AC 1 says no commit touches Work index source, but commit 2 does | low | True as worded. The frozen D4 approves commit 2 and governs; read AC 1 as "outside commit 2" | reject (plan edit) |
| 5 | Staging `deferred-work.md` by path would put the `resolved:` line in commit 1 | low | True. Commit 1 takes the version without it, commit 3 adds the `resolved:` line, commit 4 the new entry from row 7 | reject (plan edit); handled when committing |
| 6 | 20 local passes cannot tell the fixed test from the old one, which also passed locally | low | True, and the entry says CI is the confirmation. 20 runs is the proof D4 set; the single evaluate removes the gap between the two reads | reject |
| 7 | DESIGN.md does not describe the Work index arrow | low | Confirmed at the `work-row` tokens and the "Work index row" entry. D4 fixes the files of commit 2 | defer |

## Closure (2026-12-21)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, the Owner's merge approval and the Owner's staging approval (2026-12-21). Merged as **6ad77a0** (PR #64, pinned to head 865a0e4; commits b2697ff 13.2 closure, f4f11cf Work index refinement, 4b1f448 flaky-test fix, 865a0e4 this story).

- **PR checks:** CI run 50901364806 passed on attempt 1 (352 Chromium tests), as did the requested cross-engine run 50901366731 (Firefox and WebKit).
- **`main` run 50902790112:** every job passed on attempt 1: Staging migrate and deploy (API revision `portfolio-api-staging-00019-4t9`), `deploy-site` (content version 10 at 6ad77a0) and Staging smoke.
- **Flaky skill-row test:** "a skill row keeps its labels, inputs and actions aligned…" passed on the first attempt, without a retry, in both the PR and the `main` run (881 ms and 871 ms).
- **Staging:** the automated checks of the Work index in both locales, the public pages, the Access gate and the owner API passed, and so did the Owner's manual check on a phone. Recorded in `docs/staging-checklist.md`, row "Homepage, Work and Profile on the real origin".

Story 14.1 closes without rich-text code. Story 8.3 had delivered its scope: the AD-18 node set, the safe renderer with the link recheck, and Tiptap as the editor of every rich-text field. Inline images are now a stated requirement of 15.1, which waits on 14.2.

**Verification on the final tree:**

| Check | Result |
|---|---|
| `pnpm format:check && pnpm lint && pnpm typecheck` | passed |
| "a skill row keeps…" × 20 (`cms-profile`, Chromium, one worker) | 20/20 passed |
| `tickets.py status` | exit 0; the only `order_conflict` is the earlier epic-cms-editor-preview / epic-publish-project one; 14.2 `[1, "13.1"]`, 14.3 `["13.2", 2]`, 15.1 `["14.2"]`, 15.2 `[1, "11.7"]` |
| Work index refinement: 37 targeted site specs and the Owner's visual approval | passed earlier on 2026-12-21; files unchanged since |

The rows of the I/O matrix were delivered and tested by 8.3; no file they cover changed here. The quick review gave seven findings: three patched, three rejected, one deferred.

**Owner Learning Summary (AI-generated):**

- Two `boundingBox()` calls are two round trips to the browser, and the page can scroll between them. Positions that are compared must be read in one `evaluate`.
- A backlog entry can be overtaken by an earlier story. Checking each element against the code first turned a high-risk story into a close-out.
- Moving a requirement changes dependencies too: images must work in case-study and ADR fields, so 15.1 waits on 14.2, which creates them.
