---
title: "UX run checkpoint: Portfolio CMS"
updated: 2026-11-03
workflow: bmad-ux (Create mode, Coaching path)
status: paused-after-step-7
next_step: "Step 8: CMS UX (not started)"
---

# UX run checkpoint: Portfolio CMS

This is the handoff for a fresh session. **`.memlog.md` is the canonical decision log** (87 entries, append-only); this file indexes it. Do not re-extract sources, re-render visuals, or reopen locked decisions unless you find a material contradiction.

## Resume

1. Run `/bmad-ux`. Create mode detects this run because `DESIGN.md` has `status: draft`. **Resume it; do not start over.**
2. Read this file, then `.memlog.md` from the entry "Step 6 Page Patterns approved" onward. Read earlier entries only for a specific need.
3. Start **Step 8: CMS UX** (scope below). The working mode is the Coaching path: text decisions labelled C1–Cn, logged with `memlog.py append` after the user approves them.

## Workflow state

| # | Step | State |
|---|---|---|
| 1 | Calibration: stakes, form factors, first impression, references | ✅ Locked |
| 2 | IA and navigation (D1–D7, H1–H3) | ✅ Locked |
| 3 | Journeys walkthrough (UJ-1 to UJ-5 UX beats, J1–J4) | ✅ Locked |
| 4 | Visual direction: Engineered Megastructure V2 | ✅ Locked |
| 5 | Design tokens (T1–T6) | ✅ Locked |
| 6 | Page patterns (Case Study, ADR, Decision→ADR, Evidence, P1–P7) | ✅ Locked |
| 7 | Motion (M1–M5) | ✅ Locked |
| 8 | **CMS UX** | ⏳ **Next, not started** |
| 9 | **Finalize** | Pending, after Step 8 |

## Authoritative artifacts

Paths are relative to `_bmad-output/initiative-portfolio-cms/`.

| Artifact | Path |
|---|---|
| UX decision log (canonical) | `ux-portfolio-cms/.memlog.md` |
| UX run file | `ux-portfolio-cms/ux-portfolio-cms.md` |
| Spines (frontmatter only; distilled at Finalize) | `ux-portfolio-cms/DESIGN.md`, `ux-portfolio-cms/EXPERIENCE.md` |
| **Approved visual reference (V2)** | `ux-portfolio-cms/.working/direction-cxd-engineered-megastructure.html` |
| V1 snapshot (history only) | `ux-portfolio-cms/.working/direction-cxd-engineered-megastructure-v1.html` |
| **Approved tokens** (marked APPROVED, T4 applied) | `ux-portfolio-cms/.working/tokens-draft.md` |
| IA and header wireframes | `ux-portfolio-cms/.working/ia-2026-11-03.excalidraw` |
| Renderer briefs (history) | `ux-portfolio-cms/.working/directions-brief.md`, `convergence-brief.md` |
| Rejected directions (history) | `ux-portfolio-cms/.working/direction-{a-schematic,b-neon-noir,c-instrument,d-megastructure}.html` |
| UX source extracts | `ux-portfolio-cms/.working/extract-prd.md` (§6 has the CMS details), `extract-brief.md`, `extract-brainstorm.md` |
| Final PRD and addendum, PRD memlog | `prd-portfolio-cms/prd-portfolio-cms.md`, `prd-portfolio-cms/addendum.md`, `prd-portfolio-cms/.memlog.md` |
| Final Product Brief and addendum, Brief memlog | `brief-portfolio-cms/brief-portfolio-cms.md`, `brief-portfolio-cms/addendum.md`, `brief-portfolio-cms/.memlog.md` |
| Brainstorm artifacts | `brainstorm-portfolio-cms-product-concept/` (concept, one-pager, open-questions handoff, memlog) |

Where to find each group of decisions in the memlog:
- IA, header and journey decisions: the D1–D7, H1–H3 and J1–J4 entries.
- Page patterns: the "Case Study pattern" entry through P7.
- Motion: M1–M5.

## Locked decisions (summary; the memlog wins on detail)

- **Calibration:**
  - Stakes: public and career-critical, not regulated.
  - The public site is responsive from 320px up.
  - The CMS is fully responsive but desktop-first; on mobile it simplifies the editor, navigation and Preview.
- **IA:**
  - Pages: Home, Work (newest first), Project, Case Study (child of a Project), Public ADR (child of a Project or Case Study), Profile (full record; Home shows a derived summary), Not-found.
  - Footer: Accessibility statement (Should) and "How this site is built" → Portfolio CMS Case Study.
  - No Case Studies index and no global ADR index.
  - MVP pages: static Home, Work, Project, Not-found.
- **Header:**
  - Full header: two rows on mobile, with nav visible where it fits.
  - Compact sticky: surname, Contact and a Menu (Work, Profile, language, theme).
  - Contact: a non-modal disclosure, background not inert, links also in the footer.
  - The language switch shows the target language (EN / УКР) with an action label such as "Switch to Ukrainian".
  - The name links to Home.
  - The theme switch is Launch only.
- **Level nav = breadcrumb:**
  - `nav` with an `ol`. Ancestors are links; the current level has `aria-current`; deeper levels are muted and hidden from assistive tech.
  - L-codes are visual only for assistive tech.
  - No level nav on Home. Mobile shows "‹ parent | current".
- **Journeys:**
  - J2: key decisions are structured (title, rationale, optional ADR); the storage model is for Architecture.
  - J3: the "англійською" tag appears on links in the Ukrainian UI.
  - J4: Case Study evidence links to the accessibility statement, or to real test results if there is no statement.
- **Visual: Engineered Megastructure V2 (C × D):**
  - Hero about 4/5: a full-width monumental name, a full-bleed title band, and the readout docked in a bay.
  - Long-form about 3/5.
  - The CMS is calm and far less expressive.
  - Dark: one lit edge as the single glow. Light: graphite band, hard shadows, engraved hairlines.
  - Type: Fira Sans Extra Condensed, Fira Sans and Martian Mono. Standard Ukrainian letterforms are required (Sofia Sans is banned).
- **Tokens:**
  - 20 semantic colour roles per theme, with symmetric `light-`/`dark-` prefixes.
  - Signal: `#ffc21a` Dark, `#f7b81b` Light (always graphite-framed).
  - Chamfers 6/10/16; one 56px ADR port.
  - Body 16/1.5; long-form 17–18/1.65.
  - Mono labels ≥ 11px when they carry meaning; 10px only when decorative.
  - Content max 1280px; hero name ≤ 148px.
  - The MVP uses the Dark values, with no effects and no toggle.
- **Page patterns:**
  - The Case Study order follows FR-8, and the rail is generated only from sections that exist.
  - ADRs have fixed sections and **no status field**.
  - Decision → ADR uses an `ol`, ports labelled to include the ADR title, an honest "No ADR" state, and decorative wires.
  - Evidence Labels are text chips.
  - The evidence board is a table; missing evidence means no row.
  - Readout = Role, Primary expertise and Experience, from existing Profile data only, with a truthful timeline. It is responsive at 1100 and 720px.
  - Ukrainian indicator: "Далі текст англійською"; the fallback notice is also defined.
  - Non-sticky mobile table of contents.
  - External links open in the same tab.
  - Project pages get a slim title band.
  - The Commercial statement uses a general factual default and is editable by the Owner.
- **Motion:**
  - Tiers: M0 state changes; M1 120–200ms opacity/transform; M2 one ≤ 600ms decorative signature on Home only.
  - No scroll reveals, loops, parallax or glitch.
  - Connector highlight is colour/opacity only.
  - System view is deferred post-Launch and not designed.
  - The MVP is M0 only.

## Step 8: CMS UX scope (unresolved; decide in the next session)

The sources are PRD FR-17 to FR-37 and NFR-A11Y-1; see `ux-portfolio-cms/.working/extract-prd.md` §6, which covers content states, the transitions table, the NDA checklist items and failure scenarios. Questions to decide:
1. Which themes and interface languages the CMS offers (OQ-9, NFR-A11Y-1). The CMS must be WCAG 2.2 AA in whatever it offers.
2. How the CMS's visual register relates to the public identity. It must be calm and function-first while staying recognisable.
3. CMS IA: sign-in with MFA, the content-type lists showing Content State in plain language, the item editor, Preview and publish feedback.
4. The editor: the required/optional and Tier-1/Tier-2 field model, EN and UK fields, the explicit Save and unsaved indicator, validation errors, the stale-save conflict, session expiry mid-edit.
5. Preview: real components and visibly marked as a Preview. MVP covers Projects only; Launch adds the theme × locale switch.
6. Publish feedback: Publish requested vs Live (with a link), failure on the item, Pending Changes and Discard.
7. Distinct, labelled confirmations for Publish, Unpublish, Delete and Discard. Blocked Unpublish/Delete names the dependants and links to them.
8. The NDA checklist: 8 items, "quick but not clickable through as a single control", and the last-confirmed timestamp (FR-37).
9. The Translation Status Indicator (FR-17) and the warning about incomplete Ukrainian Tier-1 content (FR-18).
10. Long-gap self-explanation: plain-language state explanations (FR-34).
11. Mobile scope: which essential workflows must work on a phone.
12. The MVP vs Launch split for every item above.

## Deferred validation tasks (Finalize: key-screen mocks with real fonts)

- 320px Ukrainian header and readout fit with 11px meaning-bearing labels (assumed to fit; the compact level nav had 79px to spare at 10.5px).
- Ukrainian desktop hero: the fluid, fit-to-width display size for "МАКСИМ ЧЕРНЕНКО" at ≤ 148px.
- 56px desktop compact sticky header (never rendered).
- Readout bay layout at 720–1100px with long Ukrainian values.
- Mock coverage walk: classify every IA surface, including the CMS screens from Step 8, as mocked or spine-only.

## Deferred to other phases

- **Architecture:**
  - The storage and authoring model for structured key decisions (J2).
  - The token architecture for two themes (OQ-10).
  - The URL scheme within FR-4.
  - The JavaScript budget (OQ-3).
  - Whether Preview is feasible (OQ-6).
- **Implementation and testing:** token contrast is not proof of WCAG 2.2 AA. Components, states, keyboard use, zoom and responsive behaviour still need testing (NFR-A11Y-3).
- **Content:** hero copy, Profile data and the real primary-expertise wording. Every "sample" value in the prototype is a placeholder.

## Finalize (Step 9) outline

1. A subagent distils `DESIGN.md` and `EXPERIENCE.md` from the memlog and the `.working/` artifacts.
2. Reconcile the sources.
3. Offer the optional review lenses; accessibility is recommended.
4. Triage open items.
5. Render the key-screen mocks, covering the validation tasks above.
6. Promote V2 and the IA wireframe to `mockups/` and `wireframes/`.
7. Polish.
8. Set `status: final` on both spines.

Common next steps after the UX run: `bmad-architecture`, then the PO updates requirements, then `bmad-build`.

## Rules for the run

- No commits.
- No technology choices.
- Preserve the Technical MVP / Professional Launch boundaries and the MoSCoW priorities.
- Every displayed fact must be true; nothing invented.
