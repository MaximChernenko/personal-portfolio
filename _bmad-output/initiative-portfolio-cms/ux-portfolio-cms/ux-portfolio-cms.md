---
title: "UX: Portfolio CMS"
status: final
created: 2026-11-03
updated: 2026-11-04
initiative: portfolio-cms
---

# UX: Portfolio CMS

The two spines are the contract. They win on any conflict with a mock or wireframe.

- [DESIGN.md](DESIGN.md): visual identity contract (how it looks).
- [EXPERIENCE.md](EXPERIENCE.md): experience contract (how it works).

## Visual references

- [mockups/engineered-megastructure-v2.html](mockups/engineered-megastructure-v2.html): the approved public visual direction (Engineered Megastructure V2). A reference only, not production code.
- CMS key screens:
  - [mockups/key-cms-editor.html](mockups/key-cms-editor.html)
  - [mockups/key-cms-publish-review.html](mockups/key-cms-publish-review.html)
  - [mockups/key-cms-preview.html](mockups/key-cms-preview.html)
- [mockups/key-validation-public.html](mockups/key-validation-public.html) and [results](mockups/key-validation-public.md): real-font fit validation.
- [wireframes/ia-2026-11-03.excalidraw](wireframes/ia-2026-11-03.excalidraw): authoritative for the site map only. Its header frames are superseded.

## Review trail

- [validation-report.html](validation-report.html) and [validation-report.md](validation-report.md): consolidated findings from the three review lenses.
- Lens reports:
  - [review-rubric.md](review-rubric.md)
  - [review-accessibility.md](review-accessibility.md)
  - [review-prd-consistency.md](review-prd-consistency.md)
- [review-resolution.md](review-resolution.md): how each finding was resolved.
- `.memlog.md`: the canonical decision log. `.working/`: the audit trail.

## Handoff to Architecture

Open items are listed in [EXPERIENCE.md → Open Questions & Handoffs](EXPERIENCE.md#open-questions--handoffs). The ones that matter most:

1. Sign-in method and recovery (OQ-1), within the authentication constraints in the spine's Accessibility Floor. No CAPTCHA; paste and password managers must work.
2. Session limits (OQ-4). The absolute, non-extendable expiry must be evaluated against WCAG 2.2.1. Re-authentication must never lose editor content while the browser context still exists (FR-27).
3. Publish timing and what happens while a publish is in progress (OQ-2). How real-component Preview is achieved (OQ-6); FR-28 fixes the requirement.
4. Token architecture for two themes (OQ-10), a mechanism that never shows the wrong theme first (FR-38), font delivery under NFR-PRIV-1, and the JS budget (OQ-3).
5. To confirm with Architecture and the PO:
   - the Project period content-model addition
   - Project Evidence Label options (Commercial or Personal)
   - the Commercial ⇒ NDA-sensitive lock and the label-change safeguard (PRD ambiguities #4 and #5)
6. The URL scheme (FR-4), the storage model for structured key decisions, and the rich-text editor within the spine's Field constraints.

Content the Owner still has to supply: hero copy, Profile data, primary-expertise wording, and approval of every string marked `Draft copy — Owner approval required before Launch`.
