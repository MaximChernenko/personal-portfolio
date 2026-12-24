---
type: epic
title: "The full design system ships in Light and Dark"
parent: initiative-portfolio-cms
covers: [R1, R29, R40, R41, R51, R58]
after: []
refined: true
risk: medium
status: done
---

# The full design system ships in Light and Dark

## Description

Light theme with its own contrast concept and the no-flash toggle; the final Homepage visual refinement (production typography, mobile composition, reflow); responsive and motion polish across all page types; DESIGN.md drift resolved before Launch.

## Outcome

The full design system ships in equally polished Light and Dark Themes.

## Done when

- Both Themes meet WCAG 2.2 AA independently; no wrong-Theme first paint; reduced motion honoured; key journeys pass at 320, 360 and desktop widths; DESIGN.md drift resolved or listed.

## Boundaries

- Not here: final performance and accessibility sign-off on real content (epic 20).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-17
- design — _bmad-output/initiative-portfolio-cms/ux-portfolio-cms/DESIGN.md

## Notes

- Waits on epic-public-project-page because: the token pipeline and public-ui components.
- Waits on epic-profile-homepage because: Homepage and header.
- Waits on epic-case-studies-adrs because: Case Study and ADR pages to style and test responsively.
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Closed 2026-12-24. Both stories, 17.1 (2b23756) and 17.2 (4be2c37), are done, with the Owner's staging approvals in `docs/staging-checklist.md`. Each requirement:
  - *R1:* name and professional title are text in the first viewport at 360×640; nothing animates when a page opens (tests).
  - *R29:* Preview draws the same components, compact header included, in both themes and locales (parity tests).
  - *R40:* the system theme on a first visit, a remembered choice, no wrong first theme and a keyboard-operable switch (tests on three engines; staging and a phone, 17.1).
  - *R41:* no motion at all under reduced motion in either app; nothing flashes, moves by itself or hides information in an animation (tests).
  - *R51:* every public page type reflows at 320, 360, 768, 1280 and 1600, and at 200% text (tests and measurements; a real iPhone, 17.2).
  - *R58:* contrast in both themes and no serious or critical axe violation (tests). The manual WCAG 2.2 AA pass (keyboard, VoiceOver, NVDA) is 19.2's, and the sign-off on real content 20.2's, as this epic's Boundaries say.
  - *DESIGN.md drift:* resolved, or listed under "Known drift from V2". The one gap without a story is the highlighted phrase in the title band, which needs a content field.
