---
title: "Input Reconciliation: Product Brief → PRD (Portfolio CMS)"
created: 2026-11-01
step: PRD Finalize — input reconciliation
sources:
  - ../brief-portfolio-cms/brief-portfolio-cms.md
  - ../brief-portfolio-cms/addendum.md
target:
  - prd-portfolio-cms.md
  - addendum.md
---

# Input Reconciliation: Product Brief → PRD

Read-only check. Nothing in the Brief or the PRD was edited. Owner-decided PRD additions (localization rules, MFA, Pending Changes, Homepage singleton at Launch, Unpublish/Delete MVP-cuttable, NFR numbers) are treated as legitimate unless they conflict with a locked Brief decision.

**Overall:** the PRD preserves the Brief well. The MoSCoW Should and Could lists (§6.2) match addendum §B word for word. The Won't list (§7) matches the Brief's Out of Scope. The MVP never-cut list (§6.1) is complete and mapped to FRs. The findings below are mostly edge contradictions and missing traces, not structural problems.

Severity: **High** = changes or blurs a locked decision. **Medium** = a Brief requirement or risk is weakened or untraced. **Low** = wording, traceability or consistency.

---

## 1. Contradictions (PRD text that changes a locked Brief decision)

### C-1 (High) — Homepage "featured content" overlaps a locked Could
- **Brief:** addendum §B Could: "Featured-project and content-ordering management".
- **PRD:** §3 Glossary (Homepage: "hero content, introduction and featured content") and FR-24 last consequence ("references to featured content", *Launch · Must*). Also PRD addendum §B.
- **Issue:** a Launch-Must Homepage singleton that manages featured-content references reads as the Could item promoted to Must. The Homepage singleton itself is an Owner decision, but this field is not separated from the Could.
- **Minimal fix:** add one line to FR-24: "Featured content is a simple fixed selection of references. Featured-project and content-ordering management (ordering, ranking, scheduling) remains Could (§6.2)." Or drop "featured content" from the Launch singleton.

### C-2 (High) — NFR-PRIV-1 rules out a Could at Launch
- **Brief:** addendum §B Could: "Basic privacy-friendly analytics". "May be unfinished at launch: … advanced analytics" implies basic analytics may be present.
- **PRD:** NFR-PRIV-1: "At Launch, the Public Site loads no third-party behavioral trackers and no analytics."
- **Issue:** this makes analytics a Won't at Launch, which changes a locked Could. NFR-PRIV-4 already governs how analytics is introduced.
- **Minimal fix:** reword NFR-PRIV-1 to: "At Launch, the Public Site loads no third-party behavioral trackers. Analytics is present only if the Could item is implemented and has passed NFR-PRIV-4."

### C-3 (Medium) — "Essential MVP lifecycle … treated like never-cut" extends the locked never-cut list
- **Brief:** Scope → Technical MVP lists exactly seven never-cut items. Key Risk: "Almost all MVP capabilities are never-cut, so any buffer has to come from implementation depth." Capacity rule: drop optional capabilities first.
- **PRD:** §6.1 "Essential MVP lifecycle (derived from PRD decisions; treated like never-cut)" adds FR-25, FR-27, FR-30, NFR-REL-1, NFR-REL-3 (daily backups) and NFR-SEC-1 to NFR-SEC-4. FR-23 adds "recovery path documented and tested before the Technical MVP is complete".
- **Issue:** most of these are reasonable readings of "secure auth", "correctness" or "Draft and Publish". Calling them never-cut, though, shrinks the only buffer the Brief allows. The Brief's Scope-vs-capacity risk then has no stated mitigation in the PRD. NFR-REL-1 and NFR-REL-3 were Brief success criteria with no milestone, and the PRD now fixes them at the MVP.
- **Minimal fix:** in §6.1, say these items are Owner-decided PRD additions. State that, under capacity rule step 1, their *implementation depth* may be simplified (for example, managed backups only, minimal Pending Changes UI) while their correctness may not. Alternatively, rename the heading "Essential MVP lifecycle (Owner decision; protected, depth may be simplified)".

### C-4 (Medium) — NDA checklist drifts toward the Could "disclosure-status gate"
- **Brief:** Must: "an NDA-safe publishing checklist". Could: "An automated disclosure-status publishing gate (the simple checklist comes first)". Brainstorm §9: "Simple NDA-safe publishing checklist".
- **PRD:** FR-35 (a per-item NDA-Sensitive status that triggers a gate), FR-36 (a CMS-enforced blocking checklist on every Publish, including Pending Changes) and FR-37 (per-revision timestamped confirmation records, never carried over).
- **Issue:** the gate is not automated, so this is not a direct contradiction. But a status flag that blocks Publish, plus per-revision audit records, is close to a "disclosure-status publishing gate". It also goes beyond "simple". This adds Launch scope under a Must label.
- **Minimal fix:** add one sentence to §4.7: "FR-35 to FR-37 are the simple checklist. They do not evaluate a disclosure status or content automatically; that remains Could." Consider whether the FR-37 per-revision record is Must or could be simplified to "last confirmed at" (low cost either way, but say so explicitly).

### C-5 (Low) — Inconsistent milestone tags
- FR-13 is tagged "*MVP · Must*", but §6.1 lists it under "Foundations only". Use the same "Foundation in MVP; complete at Launch" form as FR-12 and FR-15.
- SM-1 "Validates FR-19 to FR-32" includes FR-31 and FR-32 (MVP-cuttable) and the Launch scope of FR-24 and FR-28. Change it to: "Validates the MVP scope of FR-19 to FR-30 (FR-31 and FR-32 unless cut under §6.1) and FR-42."
- FR-10 cites "§4.x NDA-safe publishing". It should cite §4.7 (FR-36 item 7).

---

## 2. Gaps (Brief content missing or weakened)

### G-1 (Medium) — Identity-first header weakened
- **Brief:** "From any entry page, a visitor can see who the owner is, their level and how to make contact." Launch Must: "an identity-first header on every page".
- **PRD:** FR-2: "recognize the Owner's identity **or reach it** through persistent navigation". The consequence requires "name **or brand**" and does not require the level or professional title. UJ-1 assumes that the header shows name and professional title.
- **Minimal fix:** FR-2 statement → "On every public page, a Visitor can see the Owner's name and professional title in a persistent header." Consequence → "name and professional title as text", not "name or brand".

### G-2 (Medium) — Brief Delivery Guardrails have no PRD trace
- **Brief:** capacity of about 10–15 h/week (a baseline, not a cap). Estimates include learning, testing and review. Rhythm: deployable increments over documents or half-built features, plus regular scope reviews. "A focused, excellent product beats an expanding one."
- **PRD:** §6.1 carries the 2-month target and the capacity rule but none of these. SM-C3 partly covers delivery speed.
- **Minimal fix:** add a 3-bullet "Delivery guardrails (Brief, provisional)" block to §6.1, or a pointer to Brief §Delivery Guardrails for Implementation Planning.

### G-3 (Medium) — "Progressive enhancement" and "responsive design" have no testable trace
- **Brief:** Launch Must: "responsive design for desktop and mobile"; "identity that works with motion off, **and progressive enhancement**".
- **PRD:** these appear only in the §6.2 restatement. FR-1 hands responsive behavior to UX. NFR-COMPAT-2 covers reflow at 320 px. FR-39 covers motion. No FR or NFR says that essential content and navigation work when enhancements (client-side JS or effects) fail or are unavailable.
- **Minimal fix:** add an NFR (for example NFR-COMPAT-3): "Essential content, navigation and contact links of published pages are available without client-side enhancement. Effects and interactions only enhance them." Add "Layouts are verified at mobile and desktop widths" to NFR-COMPAT-2.

### G-4 (Low) — Project pages "lead with outcomes" not specified
- **Brief:** "Project and case-study pages lead with outcomes."
- **PRD:** FR-8 covers Case Studies only. There is no FR for Project page structure or Project Content Type fields, although Project is the MVP Content Type.
- **Minimal fix:** add one consequence to FR-4 or FR-24: "A Project page leads with its summary and outcomes before technology details."

### G-5 (Low) — Locked principles abridged
- §1.1 is labelled "(locked)" but shortens the Brief:
  - Principle 1 drops "AI may generate code and propose architecture" and "judges trade-offs, security and quality".
  - Principle 2 drops "Bold, but never at the cost of accessibility, performance or clarity". §1.2 then emphasises "never diluted into a generic minimalist portfolio", which leaves only the opposite half of the balance.
- **Minimal fix:** restore the Brief wording for Principles 1 and 2 verbatim.

### G-6 (Low) — Minor untraced details
- "Not indexed **or promoted**" (staging): FR-42 covers indexing only. Promotion is a behavioral rule. Optional one-liner in §6.1.
- "A real backend API and database" (never-cut): listed in §6.1 with no FR or NFR mapping. Acceptable as an Architecture constraint, but NFR-REL-1's testable check already assumes it.
- Vision: "Optional features are added only when they bring real value" was dropped from §1. It is implied by the supporting rules.

---

## 3. Dropped qualitative ideas (tone, voice, feel, positioning)

The PRD's §1.2 Tone and Feel recovers most of this well (evidence layers, honest positioning, "the engineer who shows the system", calm CMS). Remaining drops:

- **Balance of bold and disciplined** (Principle 2). See G-5. Without "never at the cost of accessibility, performance or clarity", §1.2 reads one-sidedly toward boldness.
- **"Wary of polished work its author can't explain"** (Brief, Problem). It is the reason for teach-back notes and for showing rejected AI suggestions. The PRD keeps teach-back (SM-6) but not the visitor-facing idea from Brief addendum §A: show what was rejected and reviewed. Consider adding to LR-2: "the honest BMAD/Claude Code account names decisions the Owner reviewed, changed or rejected".
- **"Positioning changes only as the evidence does"** (Vision). §7 keeps the prohibition but not the forward path: a Full-Stack title once there is credible evidence, with this project as a first piece, not proof. This is useful guidance for UX and hero copy. Optional one-liner in §1.
- **Forward-looking motivation**: "avoid a rushed, superficial result during an urgent job search". This is context only and can stay dropped.
- **"Contact is easy to find"** and **"on any device"** for recruiters are kept (FR-3, UJ-1).

---

## 4. Brief Key Risks: PRD traceability

The PRD has no risk section. Mapping:

| Brief risk | PRD trace | Status |
|---|---|---|
| Scope vs capacity | §6.1 capacity rule; SM-C3 | Partial. Weakened by C-3: more items are protected, and the buffer is not restated |
| Draft preview feasibility | OQ-6, §6.1 capacity rule step 4 | **Traced** |
| Frontend gravity (Launch Musts mostly frontend; MVP weighted to backend) | None. The MVP is backend-weighted in fact, but the risk and its rationale are not stated | **Missing** |
| Cyberpunk light theme needs its own contrast concept | FR-38 ("neither Theme is a reduced variant"); PRD addendum §B "contrast for the Light Theme" | Partial. "Not an inverted dark theme" is not in the PRD body |
| Conservative employers (no evidence on how the styling lands) | None. Brief addendum §A says no evidence was found | **Missing** |
| NDA exposure | FR-35 to FR-37, checklist item 8, LR-4, UJ-5 | **Traced** |
| Interview liability (cannot explain AI-built parts) | Principle 1, SM-6 | Traced as a metric, not as a risk |
| Stale presence until launch | None | Accepted in the Brief. No trace needed |

**Minimal fix:** add a short "§9a Key Risks (from Brief)" list, one line per risk with its mitigation or OQ:
- Frontend gravity: the MVP stays backend-weighted, and Launch planning protects the backend growth goal.
- Light theme: own contrast concept → UX (OQ-9).
- Conservative employers: unvalidated → UX may test with 1–2 conservative-sector reviewers; no requirement change.
- Interview liability: teach-back notes and "can explain it" DoD (SM-6).
- Scope vs capacity: capacity rule plus C-3 clarification.

---

## 5. Verified as preserved (no action)

- Should and Could lists (§6.2) are identical to Brief addendum §B. FR-43 is Should, and the extra Public ADRs (FR-11) are Should.
- The Won't list (§7) matches Brief Out of Scope, plus "roles", which is consistent.
- The MVP never-cut list (§6.1) has all seven items. "Foundations only" and "Accessible from day one" are carried.
- Launch Must list (§6.2) and LR-2 deep Case Study contents match the Brief Evidence Must.
- Success criteria map to SM-1 to SM-7, and the non-hiring-outcome framing is kept.
- Reliability caveats ("no rendering or caching strategy assumed", "not through unrelated infrastructure failures") are kept in NFR-REL-1 and PRD addendum §A.
- Preliminary assumptions (Next.js, admin in the same frontend, static-first) are held as "validate, not adopt" in PRD addendum §A. The "Why a custom CMS" ADR is carried.
- Positioning, no industry restriction, and hero copy left to UX are carried in §2.3, §7 and OQ-9.
- "The site is shared or listed on a CV only after Professional Launch" is in §6.2.
