---
title: "UX run checkpoint: Portfolio CMS"
updated: 2026-11-07
workflow: bmad-ux (Create mode, Coaching path)
status: complete
next_step: "UX final; 2026-11-07 Owner-approved Update applied. Next: PO updates tickets from the spines"
---

# UX run checkpoint: Portfolio CMS

This is the handoff for a fresh session. **`.memlog.md` is the canonical decision log** (144 entries, append-only); this file indexes it. Do not re-extract sources, re-render visuals, or reopen locked decisions unless you find a material contradiction.

## Resume

1. Run `/bmad-ux`. Both spines are final, so Create mode will not offer to resume this run; use Update mode for changes.
2. Read this file, then `.memlog.md` from the entry "Step 8 CMS UX started" onward. Read earlier entries only for a specific need.
3. **The UX run is complete.** `DESIGN.md` and `EXPERIENCE.md` have `status: final`. Reopen only through bmad-ux Update mode. The next phase is Architecture: see the handoff in `ux-portfolio-cms.md`.

## Update 2026-11-07 (Owner-approved, headless)

Applied section I of `architecture-portfolio-cms/.working/simplification-2026-11-07.md` (memlog entries 145–152). EXPERIENCE.md: visibility statuses (Live / Published, updating public site / Not confirmed / Public site update failed + Retry now; no success before Live) replace Publishing… and Publish failed; removal statuses for Unpublish with emergency takedown pointer; one stale-write conflict with a reason; NDA authorized vs publicly visible; landed UX-H1, UX-H2, UX-H6, UX-H8, D5; no queue, repair or rollback screens. DESIGN.md: UX-H3 only (authored-only evidence rows). Mockups untouched (the evidence ADR row in V2 is listed as a superseded mock deviation). Reviewer Gate not run. Open items: EXPERIENCE.md → Open Questions & Handoffs, "Open after the 2026-11-07 Update". Statuses stay final.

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
| 8 | CMS UX (C1–C13, error token role, guardrails) | ✅ Locked |
| 9 | Finalize (spines, review, triage F1–F12, promotion) | ✅ Complete 2026-11-04 |

## Authoritative artifacts

Paths are relative to `_bmad-output/initiative-portfolio-cms/`.

| Artifact | Path |
|---|---|
| UX decision log (canonical) | `ux-portfolio-cms/.memlog.md` |
| UX run file | `ux-portfolio-cms/ux-portfolio-cms.md` |
| **Spines (final, the contract)** | `ux-portfolio-cms/DESIGN.md`, `ux-portfolio-cms/EXPERIENCE.md` |
| Promoted visual references | `ux-portfolio-cms/mockups/` (V2, CMS key screens, real-font validation), `ux-portfolio-cms/wireframes/` |
| Review trail | `ux-portfolio-cms/validation-report.{html,md}`, `review-{rubric,accessibility,prd-consistency}.md`, `review-resolution.md` |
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
- CMS: C1–C13 and the "CMS guardrails" entry.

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

## Step 8: CMS UX (locked 2026-11-04; the memlog wins on detail)

- **C1:** English-only CMS interface, Dark only, at MVP and Launch. Bilingual content with `lang="uk"` on Ukrainian fields. A Light CMS theme is a post-Launch Could.
- **C2:** calm, function-first register. M0 motion only, no effects, and signal reserved for one primary action per screen. **Token extension:** a new `error` role (Dark `#ff5545`, Light `#c0281f`). It is semantically distinct from `level-marker` and always comes with text.
- **C3:** sign-in → MFA. The MVP lands on Projects; Launch adds the Overview ("What needs you", with no metrics). Flat per-type lists with a Parent column and a "Linked content" section in the parent editor. Singletons open straight into the editor.
- **C4:** list columns and plain-language state explanations. Publishing… and Publish failed are operation statuses, not new Content States.
- **C5:** field anatomy (Required/Optional, Tier tag); EN/УКР pairs (side by side from 1100px); explicit Save; unsaved indicator; leave warning; error summary; stale-save conflict with no diff; minimal rich text. A Commercial Project is automatically NDA-sensitive, but classification is not the same as confidentiality (handed off to Architecture and the PO). Session-expiry goal only, with no mechanism or guarantee (handed off to Architecture and security; WCAG 2.2.1 evaluation required).
- **C6:** same-tab Preview of the last saved version, with a fixed "PREVIEW · Not live" bar. Launch adds the Theme × Language controls.
- **C7:** persistent status in the item header, no toasts. "Publishing…" and "Live" stay distinct. Destructive actions sit in "Item actions".
- **C8:** labelled confirmations (verb + object). Blocked actions list their dependants. No cascades. Focus moves to a surviving destination after removal.
- **C9:** one Publish Review flow (FR-18 warning plus 8 separate checklist items, no "check all"). An incomplete Publish is a validation attempt, not a request. Scrolling is allowed. The confirmation is recorded only when the page goes Live.
- **C10–C12:** translation status in the Overview, lists and editor. Persistent explanations, no tours. Every essential workflow works from 320px.
- **C13:** the MVP/Launch split (see memlog).

## Validation tasks (resolved at Finalize)

The real-font checks all pass; see `mockups/key-validation-public.md`. The fixes came out as F10: the level-nav label wraps, the hero uses a per-language fit at 99% of the measure, the desktop compact sticky header has direct navigation, and the readout stacks each key above its value below 720px. The mock coverage walk is done. Mocked surfaces: V2 public frames plus the CMS editor, Publish Review and Preview bar. Every other surface is built from the spines alone.

## Deferred to other phases

- **Architecture:**
  - The storage and authoring model for structured key decisions (J2).
  - The token architecture for two themes (OQ-10).
  - The URL scheme within FR-4.
  - The JavaScript budget (OQ-3).
  - Whether Preview is feasible (OQ-6).
- **Implementation and testing:** token contrast is not proof of WCAG 2.2 AA. Components, states, keyboard use, zoom and responsive behaviour still need testing (NFR-A11Y-3).
- **Content:** hero copy, Profile data and the real primary-expertise wording. Every "sample" value in the prototype is a placeholder.

## Finalize (Step 9) outcome

1. A subagent distilled the spines. `imports/` was empty, so there was nothing to reconcile.
2. Reviewer Gate: rubric, accessibility and PRD-consistency lenses found 70 findings (0 critical, 9 high).
3. Triage F1–F12 was approved by the user with clarifications, and Section A corrections were applied. All highs are fixed; the rest are fixed or handed off (`review-resolution.md`).
4. Promotion to `mockups/` and `wireframes/`; a targeted consistency check; both spines set to `status: final`.

Common next steps: `bmad-architecture`, then the PO updates requirements from the spines, then `bmad-build`.

## Rules for the run

- No commits.
- No technology choices.
- Preserve the Technical MVP / Professional Launch boundaries and the MoSCoW priorities.
- Every displayed fact must be true; nothing invented.
