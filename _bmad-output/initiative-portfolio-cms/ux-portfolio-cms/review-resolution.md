# Review resolution — Portfolio CMS UX

Applies the approved Finalize triage (Section A + F1–F12, `.memlog.md`) to [DESIGN.md](DESIGN.md) and [EXPERIENCE.md](EXPERIENCE.md). Source findings: [review-rubric.md](review-rubric.md), [review-accessibility.md](review-accessibility.md), [review-prd-consistency.md](review-prd-consistency.md), consolidated in [validation-report.md](validation-report.md). Rubric findings carry no ids in the source; they are numbered here (R-) in report order. Spine locations: D = DESIGN.md, E = EXPERIENCE.md.

**Totals:** High 9/9 fixed · Medium 32 fixed (parts of 5 handed off, noted) · Low 28 fixed, 1 deferred · 0 not applied (one partial, R-L11/P-L1).

## Rubric walker

| Id | Finding | Sev | Resolution | Spine location |
|---|---|---|---|---|
| R-H1 | Preview bar has no theme rule under a Light Preview | High | Fixed: bar and controls always use explicit `dark-*` tokens; general "nothing focusable on band" rule; Dark band rows added (13.64 / 3.30 / 10.38, recomputed) | D `components.preview-bar`, Colors → Rules, Contrast targets, CMS Preview bar row; E CMS Preview bar |
| R-H2 | Case Study composition not committed | High | Fixed: composition committed, Tier boundary placed after Key outcomes, stations named, V2 order superseded; Role/Problem readout pairs and Related records rows added in both spines; Project, Public ADR and Homepage compositions added | E IA → Page compositions, Case Study rail, Related records, Role/Problem readout pairs; D same rows + Visual references |
| R-M1 | UJ-4 step 8 label contradiction | Medium | Fixed: action bar "Publish"; Publish Review confirm "Publish project" or "Publish with English fallback" when FR-18 applies | E UJ-4 step 8, Publish Review, Voice CMS |
| R-M2 | Fluid type not machine-readable | Medium | Fixed: declared `fluid` / `fontSizeDesktop` extensions, rem-based clamps, per-locale hero rules | D `typography` |
| R-M3 | `rounded` repurposed as chamfers | Medium | Fixed: `rounded.none: 0px`, new `chamfer` extension, every reference updated | D `rounded`, `chamfer`, Shapes |
| R-M4 | No checkbox, no interaction-state visuals | Medium | Fixed: Checkbox component (incl. locked/inherited as status text) in both spines; Button states line (pressed/selected, expanded, unavailable, focus; hover has no visual in V2 or the key screens, stated) | D Checkbox, Button, `button-*` tokens; E Checkbox |
| R-M5 | Slug field dropped | Medium | Fixed: Slug field row (full URL, redirect note, Launch) | D/E Slug field |
| R-M6 | Signal plate "view" undefined, Homepage has three | Medium | Fixed: view = viewport; Homepage exception as rendered in V2 (monogram, bay tab, featured CTA), CTA rule stated | D Signal plate, Do's and Don'ts |
| R-M7 | Save-time validation and Publish gate order | Medium | Fixed: Save validation state; gate order unsaved → validation → parent live → Publish Review | E CMS State Patterns, State × action matrix |
| R-M8 | Visual references not inline; wireframe scope unclear | Medium | Fixed: key-screen links with captions, V2 frames cited by name at Colors, header, Case Study, 320 UK; wireframe = site map only; mock deviations listed; outside click closes disclosures (F2) | D intro, Components → Visual references; E intro |
| R-M9 | Memlog codes undefined | Medium | Fixed: codes removed from consumer text; one-line pointer to `.memlog.md`; motion tiers keep M0/M1/M2 | D/E intros, throughout |
| R-L1 | UJ-2 breadcrumb omits Home | Low | Fixed: Home is the first ancestor | E UJ-2 step 2, Level nav; D Level nav |
| R-L2 | Prose/composite token values | Low | Fixed: split into atomic fields, `milestone: launch`, or `note` | D `components`, `effects` |
| R-L3 | Missing contrast rows | Low | Fixed: data/focus on chrome and sunken, line-strong on chrome and sunken (recomputed) | D Contrast targets |
| R-L4 | Skip link, sign-in, Overview compositions | Low | Fixed: Skip link rows; sign-in built from Field and Button; Overview uses linked lists | D/E Skip link; E IA CMS |
| R-L5 | Sign-in throttled, MFA failure, recovery states | Low | Fixed: rows added, throttling says when to retry | E CMS State Patterns |
| R-L6 | Parent-not-live banner too narrow | Low | Fixed: "Parent ‹type› is ‹state›. Publish it first." | E Voice CMS, Banner, CMS states |
| R-L7 | Edge states (long Publishing…, media upload, Preview failure) | Low | Deferred to Architecture (OQ-2, OQ-5/OQ-10, OQ-6), with explicit rows | E CMS State Patterns, Open Questions |
| R-L8 | "tokens draft §3" citation | Low | Fixed: citation dropped; validation results linked | D Contrast targets, Typography; E Open Questions |
| R-L9 | Content restates PRD | Low | Fixed: checklist items marked "copy from FR-36; the PRD wins"; browser/performance/verification lines reduced to citations; Localization rows keep only UX consequences with FR ids | E Evidence & Disclosure, Responsive, Accessibility Floor |
| R-L10 | Pixel literals where tokens exist | Low | Fixed: 24/56/48/32px mapped to `spacing.6/14/12/8`; remaining literals declared component-intrinsic | D tokens, Layout & Spacing |
| R-L11 | Terms drift from PRD glossary | Low | Fixed: Homepage, NDA-safe Publishing Checklist, Translation Status Indicator, Language Switch, "beam" removed, Evidence Label chip (Commercial). Partial: component name "Theme switch" kept (PRD "Theme toggle" is the same control; not in the approved glossary list) | D/E throughout |

## Accessibility (WCAG 2.2 AA)

| Id | Finding | Sev | Resolution | Spine location |
|---|---|---|---|---|
| A-H1 | Sticky chrome height budget, reflow, 2.4.11 | High | Fixed (F1): 25% budget, in-flow fallback when height is insufficient, one-row action bar at 320, not sticky on touch while typing, Preview bar in flow, offsets from rendered size | E Interaction Primitives → Focus and sticky chrome, Action bar, Preview bar; D Action bar, Preview bar |
| A-H2 | Disclosures hide focus; Escape moves focus | High | Fixed (F2): close on focus leaving or outside click; Escape anywhere; focus returns only if it was inside; panel follows trigger in DOM | E Interaction Primitives → Disclosures, Contact disclosure, Header menu |
| A-H3 | Language switch fails Label in Name | High | Fixed (F3): link, names "УКР — Українська версія" / "EN — English version", `lang` on token; "Switch to Ukrainian" removed | E Voice, Language Switch, UJ-3; D Language Switch |
| A-H4 | Dialog initial focus and post-action focus | High | Fixed (F4): title focus for content-first dialogs, Cancel for short destructive ones, viewport-capped height, mobile top Cancel, no close icon, focus to state block after action | E Interaction Primitives → Dialogs; D Dialog, Publish Review |
| A-H5 | Sign-in/MFA accessibility contract | High | Fixed: 3.3.8/3.3.7 constraints (autocomplete, paste, single code input, no CAPTCHA, username kept, expired code, throttling), also an Architecture constraint | E Accessibility Floor → Authentication, CMS State Patterns, Open Questions |
| A-M1 | Incomplete checklist announcement | Medium | Fixed: `aria-invalid` + `aria-describedby` on unconfirmed boxes; message in DOM beforehand; only live text is "N of 8 confirmed" | E NDA checklist |
| A-M2 | No live-region policy | Medium | Fixed: one polite region per editor, short deltas, state block not live, "Unsaved changes" once per dirty cycle, alert for save failure and expiry | E Interaction Primitives → Live regions, State block, Banner |
| A-M3 | Required and tier not exposed | Medium | Fixed: in `aria-describedby`; never native `required`; `aria-required` only on publish-required fields | E Field |
| A-M4 | Language of parts, mixed names, Ukrainian hidden strings | Medium | Fixed: `lang` placement rules, DOM-built mixed names, Ukrainian variants drafted (F12) | E EN/УКР field pair, ADR port, Accessibility Floor, Draft copy |
| A-M5 | Links by colour alone | Medium | Fixed: links in text always underlined | D Colors → Rules; E Interaction Primitives |
| A-M6 | Controls on band fail in Light | Medium | Fixed: Preview bar Dark-only; nothing focusable on band unless band-ink level | D Colors, Preview bar |
| A-M7 | Fixed heights, hero overflow, vw-only type | Medium | Fixed: heights are minimums, no `overflow: hidden` on text, hero may wrap, rem in every clamp | D spacing, Layout & Spacing, typography; E Accessibility Floor |
| A-M8 | Idle warning timing and focus | Medium | Fixed: alertdialog ≥ 2 min ahead (20 s floor), non-live remaining time, focus/caret restored, expiry message focused or alert | E CMS State Patterns → Session |
| A-M9 | Rich-text keyboard trap and semantics | Medium | Fixed: constraints for Architecture (Tab leaves, named toolbar with `aria-pressed`, same label/description/lang, heading levels) | E Field, Open Questions |
| A-M10 | Duplicate header copies | Medium | Fixed: single header element or inert inactive copy; one banner landmark; open state carries over or closes | E Header (compact sticky), Header (full) |
| A-L1 | Error-summary link behaviour | Low | Fixed: focus into the input, clear sticky bars, same pattern for the Case Study Class Save block, re-rendered/removed | E Error summary |
| A-L2 | Unavailable and locked controls | Low | Fixed: `aria-disabled`, focusable, reason via `aria-describedby`; locked values as status text | E Interaction Primitives, Item actions, Checkbox |
| A-L3 | Headings, landmarks, titles, aria-current | Low | Fixed: Homepage H1, CMS landmarks, unique titles, route-change focus, header `aria-current` page/true, CMS nav `page`, "‹" hidden; skip link now a rule | E Accessibility Floor, Header (full), CMS nav, Level nav, Skip link |
| A-L4 | Tables at narrow widths | Low | Fixed: stacked evidence rows keep semantics; CMS list stacks below 720 | E Evidence board, List table; D List table |
| A-L5 | Theme switch state pattern | Low | Fixed: fixed name + `aria-pressed` | E Theme switch |
| A-L6 | Checklist reset as 3.3.7 exception | Low | Fixed: recorded as deliberate exception; confirmations survive an incomplete attempt | E Accessibility Floor, NDA checklist |

## PRD and milestone consistency

| Id | Finding | Sev | Resolution | Spine location |
|---|---|---|---|---|
| P-H1 | English Fallback scoped post-Launch only | High | Fixed: MVP on staging (FR-15); production only for content updated after Launch, never initial launch content (LR-1); "(derived)" dropped | E Public State Patterns, Localization, Milestone Scope, UJ-3 |
| P-H2 | Operation status replaces Content State | High | Fixed: additive chip; rule "Content State always visible; operation statuses are additive" | E State chip, State block, Content States; D State chip |
| P-M1 | FR-27 reload loophole | Medium | Fixed: the re-authentication flow never loses content while the browser context exists; exclusions only for Owner-caused reload, closed tab, crash, device failure | E CMS State Patterns → Session, UJ-4 |
| P-M2 | FR-37 live-revision record disappears | Medium | Fixed: both lines shown | E Voice CMS, State block, UJ-5 |
| P-M3 | LR-4 never-confirmed live content | Medium | Fixed: state line + Overview listing; every Publish incl. republish from Unpublished starts a fresh checklist | E State block, CMS states, Evidence & Disclosure, IA CMS |
| P-M4 | No state × action matrix | Medium | Fixed: matrix with Publishing… rule and what clears Publish failed; in-flight semantics deferred to Architecture (OQ-2) | E State Patterns → State × action matrix |
| P-M5 | MVP Project/Work cite Launch components | Medium | Fixed: MVP Project composition; Evidence Label, links and availability tagged Launch | E IA, Page compositions, Work index row, Milestone Scope |
| P-M6 | FR-26 Save-time feedback | Medium | Fixed: field errors + summary when >1, content kept; whether a format error blocks persistence deferred to Architecture | E CMS states, Field, Error summary |
| P-M7 | Professional title on deep pages | Medium | Fixed (F6): title in the Contact disclosure; assumption removed | E Header (full), Contact disclosure, UJ-1; D Contact disclosure |
| P-M8 | FR-5 Employer Disclosure | Medium | Fixed: Employer Disclosure field; readout/timeline rule for Anonymized entries | D/E Employer Disclosure field, Readout bay |
| P-M9 | Work "year" implies a Project date | Medium | Fixed (F7): optional Owner-authored Project period, shown only when supplied, never from timestamps, first-publish date as hidden sort fallback; handed to Architecture/PO (reviewer's "required to publish" not adopted, per F7) | E IA, Work index row, Open Questions; D Work index row |
| P-M10 | Budget targets under Key outcomes | Medium | Fixed (F8): achieved results only; Budget badge removed | E Key outcome row, Voice, UJ-2; D Key outcome row |
| K2 | "Published · pending changes" vs PRD name | Medium | Fixed: exact PRD name in state block, explainer and chip; chip wraps; no short form | E Content States; D State chip |
| K3 | Commercial ⇒ NDA-sensitive lock | Medium | Fixed (F9): lock wording, label-change rule, safeguard sentence, pending marker; confirmation deferred to Architecture/PO | E Evidence & Disclosure, Checkbox, Open Questions |
| K5 | Illustrative on a whole Project | Medium | Fixed (F9): Project options Commercial/Personal; Case Study label from Class; confirmation deferred to PO | E Evidence Label chip, Evidence & Disclosure |
| P-L1 | Glossary drift in CMS strings | Low | Fixed: glossary nouns in state blocks, explainer, dialog titles and bodies; Tier-1/Tier-2 tags. Partial: "Theme switch" component name kept (see R-L11) | E Voice CMS |
| P-L2 | Parent banner hardcoded | Low | Fixed (parameterised) | E Voice CMS, Banner |
| P-L3 | Sign-in presumes two steps; thin FR-21/23 states | Low | Fixed: "sign-in including the second factor; presentation follows the OQ-1 method"; throttled and recovery states | E IA CMS, CMS states, UJ-4 |
| P-L4 | Incomplete Architecture handoffs | Low | Fixed: OQ-1/2/3/4/5/6/10, FR-38, FR-25, NFR-PRIV-2, font delivery, URL scheme, decision storage, Project period, Evidence Label/NDA rules; OQ-6 phrased as "how", FR-28 fixes the requirement | E Open Questions |
| P-L5 | Implementation hints; font delivery | Low | Fixed: clip-path and pseudo-element slabs marked non-binding; font delivery = Architecture (NFR-PRIV-1) | D Shapes, Elevation, Typography |
| P-L6 | Sample decisions pre-empt Architecture | Low | Fixed: decision titles, ADR ids/titles, evidence rows added to the placeholder list | D intro |
| P-L7 | Defaults asserting untrue facts | Low | Fixed: Commercial statement hint; statement shown in Publish Review; CTA follows what exists | E Voice, Publish Review, Featured platform, UJ-5; D Featured platform |
| P-L8 | Later column mixes Could and Won't | Low | Fixed: "Could (not designed)" and "Won't"; Light CMS theme tagged UX decision | E Milestone Scope |
| P-L9 | Preview targets for Singletons/Experience Entries | Low | Fixed | E IA CMS → Preview, Milestone Scope |
| P-L10 | MVP carve-outs | Low | Fixed: Publishing…/Live wording required in MVP (FR-29); Unpublish/Delete ship with confirmations | E Milestone Scope |
| K1 | MVP Publish confirmation vs FR-34 Launch | Low | Fixed: annotated early adoption of FR-34, cuttable, built on the Publish Review shell | E Milestone Scope, Publish Review |
| K4 | Compact sticky at Launch; stale "not rendered" | Low | Fixed (F11): Launch, MVP static header; stale notes replaced with measured 56px pass | D `spacing.header-compact-desktop`, Header (compact sticky); E IA header, Milestone Scope |

**Mechanical notes (validation report):** Milestone Scope now assigns Signal plate, Skip link and the CMS components. Tick scale is not assigned: whether MVP host components draw the decorative tick row is an implementation-depth choice under the capacity rule (deferred to Implementation planning). Stale real-font notes are replaced with the measured results.

## Triage decisions applied

- **F1** Sticky chrome budget, in-flow fallbacks, one-row action bar at 320, Preview bar in flow (360: status line + control row).
- **F2** Disclosure focusout/outside-click/Escape rules; supersedes Escape-returns-focus.
- **F3** Language Switch link, label-first names, `lang` on the token; "Switch to Ukrainian" replaced everywhere.
- **F4** Dialog initial focus, viewport-capped height, mobile top Cancel, no close icon, post-action focus.
- **F5** [Save and review publish] / [Cancel]; signal on the current primary only; neutral in-page destructive; ink bar on CMS nav; pressed toggles.
- **F6** Professional title in the Contact disclosure.
- **F7** Optional Owner-authored Project period, never from timestamps; hidden first-publish sort fallback; handoff.
- **F8** Key outcomes = achieved results; targets in Context; Budget badge removed.
- **F9** Evidence Label options, Commercial lock wording, label-change rule, safeguard sentence, pending marker.
- **F10** Level-nav wrap; per-locale hero fit at 99%, cap 148 (measured numbers cited); desktop compact sticky with direct nav; Menu on mobile only; readout key above value < 720; ≥ 1100 grid widths.
- **F11** Compact sticky = Launch; MVP static header.
- **F12** Draft strings (auth errors, rate limiting, idle warning, expiry, not-found, empty states, Ukrainian accessible strings), each marked `Draft copy — Owner approval required before Launch`.

## Open handoffs

- **Architecture:** OQ-1 sign-in/second factor/recovery (with the 3.3.8/3.3.7 constraints); OQ-2 publish timing and in-flight semantics; OQ-3 JS budget; OQ-4 session limits, idle timing, throttling, 2.2.1 evaluation, re-auth mechanism within FR-27; OQ-5 media limits and upload states; OQ-6 how real-component Preview is achieved and its failure state; OQ-10 token architecture, rendering, media storage; FR-38 no-wrong-theme mechanism; FR-25 conflict detection; NFR-PRIV-2 preference storage; font delivery (NFR-PRIV-1); URL scheme (FR-4, ambiguity #3); structured-decision storage; rich-text editor within the Field constraints; Save-time format-error blocking (FR-26).
- **Architecture + PO/PM:** Project period content-model addition (F7); Project Evidence Label options, Commercial ⇒ NDA-sensitive lock and label-change rule (F9; ambiguities #4, #5).
- **Owner (content):** every Draft copy string; hero copy, Profile data, primary expertise, Commercial statements.
- **Implementation planning:** MVP depth of decorative tick rows.
- **Still open in UX:** header, hero and rail switch points as numbers (real-font fit); Preview bar background (`dark-band` vs mock's `dark-surface-chrome`); State chip per-state colours; Related records placement on Project and its visuals; remaining [ASSUMPTION] items in both spines.
