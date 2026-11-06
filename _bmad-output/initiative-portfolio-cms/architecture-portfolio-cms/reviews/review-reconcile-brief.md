---
title: "Review: reconcile architecture spine against Product Brief"
reviewed: architecture-portfolio-cms/architecture-portfolio-cms.md (status: draft, 2026-11-06)
inputs:
  - brief-portfolio-cms/brief-portfolio-cms.md
  - brief-portfolio-cms/addendum.md
  - brainstorm-portfolio-cms-product-concept/open-questions-handoff.md (rules header + Winston section; other sections only where the Brief points to them)
  - architecture-portfolio-cms/.memlog.md (decision log, authoritative on what was decided)
  - architecture-portfolio-cms/checkpoint.md (deliverable state only)
date: 2026-11-06
---

# Review: spine vs Product Brief

## Verdict

The spine carries the Brief's hard technical constraints faithfully: no live-backend dependency for page views, strict public/admin separation, free-first cost control, the NDA backend safety boundary, and learning-driven technical depth. It drops the Brief's **process and principle layer**: Principle 1 and the teach-back Definition of Done, the honest "Why a custom CMS" ADR, the capacity trade-off rule, and the public-site priority order. It also says nothing about how the system survives the Owner's long gaps between uses. No finding is critical. Four are high.

Legend. Class: **(a)** missing from spine but decided in memlog; **(b)** missing and undecided; **(c)** contradicted by spine; **(d)** correctly outside architecture scope. Severity: critical / high / medium / low.

## Summary

| # | Finding | Class | Severity |
|---|---|---|---|
| H1 | Principle 1 and the teach-back Definition of Done are absent | (b) | high |
| H2 | "Why a custom CMS" ADR and ADR seeds not landed or tracked | (a) | high |
| H3 | Capacity rule ("buffer comes from implementation depth") has no levers in spine | (a)+(b) | high |
| H4 | Bursty use / long idle gaps not an ops or hosting requirement | (b) | high |
| M1 | Public-site priority order not recorded | (a) | medium |
| M2 | "Validate preview early" not reflected in gate priority | (a) | medium |
| M3 | MVP is staging-only, but Live/marker/isolation are defined against a "production hostname" | (b) | medium |
| M4 | Public engineering evidence (tests, CI, a11y, perf) has no production/retention rule; tension with AD-22 | (b) | medium |
| M5 | NDA gate depth exceeds "simple checklist comes first" | (c), decided | medium |
| M6 | No provenance capture for the "honest account of the BMAD and Claude Code contribution" | (b) | medium |
| L1 | Brief's "admin in the same frontend" assumption replaced without a trace in spine | (c), decided | low |
| L2 | Allowed request-time exceptions (analytics, contact form) have no path | (b) | low |
| L3 | "Small, well-justified stack" / simple-ops principle not stated | (a) | low |
| L4 | Why Next.js for a static-only public site is not recorded | (a) | low |
| L5 | Translation-status indicator and future reuse (PDF CV) not mapped explicitly | (a) | low |
| L6 | Theme token invariants (same identity, per-theme surfaces) not stated | (a)/(d) | low |
| L7 | Motion-off identity / reduced motion has no frontend convention | (d) | low |
| L8 | Manual accessibility testing not in the verification picture | (d) | low |
| L9 | "Deep walkthrough" of auth during implementation | (a)/(d) | low |
| L10 | Experience Entry NDA default and "Illustrative" label scope | (a)/(d) | low |
| L11 | Proportionality: "deployable increments over piles of documents" | (b) | low |
| L12 | Handoff's "real production environment early" vs spine's staging-only MVP | (d) | low |
| L13 | Owner action: PM/employer disclosure check | (d) | low |
| L14 | Positioning, hero copy, tone of honesty | (d) | low |

Totals: 0 critical, 4 high, 6 medium, 14 low.

---

## High

### H1. Principle 1 and the teach-back Definition of Done are absent

- **Sources:**
  - Brief, Guiding Principles 1: "**AI-assisted implementation, human-owned engineering.** AI may generate code and propose architecture. The owner owns scope, approves significant architecture, judges trade-offs, security and quality, and must be able to explain and defend every critical part. Significant or unfamiliar work includes a "can explain it" note in its Definition of Done."
  - Handoff, rules for every resolver: "**Definition of Done (teach-back):** architecturally significant stories and unfamiliar concepts need a short "can explain it" note. This applies especially to backend work, auth, data modeling, rendering, caching and deployment. The note covers how it works, why it was chosen, and its important failure scenarios."
  - Brief, Key Risks: "**Interview liability.** If the owner can't explain AI-built parts, the core claim is undermined. Teach-back notes mitigate this."
  - Brief, Success Criteria (Learning): "Significant work has teach-back notes."
- **Spine:** no mention of the principle, teach-back, "can explain it", or Owner approval at implementation time. The memlog has no teach-back entry either. The calibration decision on the Learning Explainer (memlog line 26) is architecture-level education, not a per-story DoD, and the spine does not reference it.
- **Class:** (b). The Owner resolved teach-back as a process requirement in the brainstorm, but Architecture never bound it to the build substrate.
- **Why high:** the spine is the contract AI build agents read. Without a binding here, `bmad-build` stories touching AD-3/4/5/10/11/14/15/21 can close without the note. That reopens the Brief's named mitigation for its core credibility risk.
- **Fix:** add a short "Engineering ownership" convention to the spine (Consistency Conventions or a preamble). (1) Stories that implement or change AD-1, AD-3..AD-5, AD-7, AD-9..AD-16 or AD-21..AD-22, or that introduce an unfamiliar concept, carry a "can explain it" note (how, why, failure scenarios), proportional, with trivial work exempt. (2) Changing an Approved AD, or resolving a failed gate, needs the Owner's explicit approval (already implied by "reopens the named decision explicitly"; make the approver explicit). (3) Point to `learning-explainer.md` as the architecture-level companion. Consider also recording the DoD in the project AGENTS.md via `bmad-project-context`.

### H2. "Why a custom CMS" ADR and ADR seeds not landed or tracked

- **Sources:**
  - Handoff, Winston: "**Write an honest ADR: "Why a custom CMS for a single-author portfolio?"** ... The owner acknowledged that Markdown + Git could cover most content needs. ... The ADR must be honest."
  - Brief, The Solution: "**Why a custom CMS:** Markdown and Git could cover most content needs. ... An honest ADR will record this."
  - Brief, Launch Must (Evidence): "one deep case study of this project. It covers ... the architecture, 2–3 ADRs ..."
- **Memlog:** calibration (line 26) decided a third deliverable: "Deep Case Study + Public ADR seeds = architecture overview draft, 2-3 Public ADR candidates, dedicated 'Why a custom CMS?' ADR seed; clearly separate planned architecture from implemented/verified outcomes; never invent benchmarks". `checkpoint.md` lists it as "Not started" and places it after the reviewer gate in Finalize.
- **Spine:** no mention. It is not in Deferred or Open Handoffs, and it has no companion-deliverable pointer.
- **Class:** (a). Decided and scheduled, but not produced and not traceable from the spine.
- **Why high:** this is the one Winston handoff item with no trace in the spine. It is also the Tech Lead test the Brief calls out. If Finalize is closed from the spine alone, it gets lost.
- **Fix:** before setting the spine to final, produce the seeds file. It needs the honest two-part rationale (deliberate backend learning goal; NDA makes this the only fully public evidence) and must name the Markdown + Git alternative. Add a one-line pointer in the spine (frontmatter `companions:` or Open Handoffs) so the deliverable is visible.

### H3. Capacity rule has no levers in the spine

- **Sources:**
  - Brief, Key Risks: "**Scope vs capacity.** Almost all MVP capabilities are never-cut, so any buffer has to come from implementation depth."
  - Brief, Scope (Technical MVP): "**When capacity is tight:** simplify implementation depth and drop optional capabilities first. Security, accessibility, correctness and the essential end-to-end workflow are never compromised. If the target still isn't realistic, raise the scheduling trade-off explicitly."
  - Brief, MVP never-cut: "a **minimal** draft preview using the real public components, for that content type only".
  - Brief, Delivery Guardrails: "about 10–15 hours a week ... Estimates include learning, testing and review, not only code generation."
- **Memlog:** MV-1 (line 179): "an unrealistic ~2-month target is reported as a schedule/capacity trade-off, never by reducing mandatory security or reliability". MV-2 (line 180) gives a scope-honesty note: "the MVP is substantial (multiple deployables, Better Auth + MFA, concurrency, immutable revisions, async publication and recovery, Preview parity, localization, CI/CD and backups)".
- **Spine:** Deferred says only "MVP schedule ... Not asserted before estimation". Validation Gates say "Mandatory security and reliability checks are never waived". The spine nowhere separates depth that is essential at MVP from depth that can be deferred to Launch. Mechanisms that look like depth rather than security or correctness floors are all stated as MVP-binding with no deferral path:
  - the PostgreSQL 17 + 18 dual CI matrix (AD-3)
  - O2 control-plane observation and automatic repair (AD-11)
  - the full multi-dimension Preview parity suite (AD-13), against the Brief's "minimal" MVP preview
  - dual-version render-model materialization N/N−1 (AD-24)
  - a separate `apps/cms` deployable plus OCI image promotion (AD-20)
  - 13+ MVP gates
- **Class:** (a) for the trade-off-reporting rule (decided, only partly carried). (b) for the missing depth-reduction levers.
- **Why high:** the Brief defines one buffer, implementation depth, and the spine closes most of it without saying which parts are floors. Implementation Planning will then have to estimate against an all-mandatory surface at 10–15 h/week. This is a judgement, not a measured estimate; no effort numbers are claimed here.
- **Fix:** add an "MVP depth ladder" to the spine or the MV mapping. For each MVP-bound mechanism, mark it **floor** (security, correctness, NFR-REL-1, NDA block: never cut) or **depth** (may be simplified or moved to Launch with a stated residual risk). Copy the Brief's trade-off sentence into the Deferred "MVP schedule" row.

### H4. Bursty use and long idle gaps are not an ops or hosting requirement

- **Sources:**
  - Brief, The Solution: "The CMS is used in bursts, so it must stay understandable after long gaps."
  - Handoff, Sally: "The owner uses the CMS occasionally, for example before job hunts. ... Understandable after months away."
  - Brief, Problem: the asset must be ready "When the next opportunity comes".
- **Spine:** treats this only as UX (session and idle limits). AD-23's SP-H1 pass/fail gates list isolation, authenticated staging, CSP, deployment and recovery semantics, backup and restore, terms and runtime. None of them is **survival through months of Owner inactivity**. The memlog's hosting principle (4) mentions evaluating "sleep behavior", which covers cold starts, not inactivity. Inactivity is a different risk. Free-tier providers may suspend, expire or delete idle projects or databases. Deploy tokens, OIDC trust or secrets can expire. Scheduled CI in a public repo auto-disables after 60 days without activity (memlog line 86; the spine treats scheduled CI as a backstop only, which helps). Dependencies and Node/PostgreSQL versions also drift out of support between bursts.
- **Class:** (b). This is an inference from the Brief's usage pattern. The Brief does not state it as an ops requirement.
- **Why high:** the product's moment of use is a burst after a long gap, often under job-search time pressure. A free-first stack that fails then (DB expired, token revoked, image no longer deployable) fails the product's purpose. Backups and the external monitor reduce data loss but do not guarantee publish readiness.
- **Fix:** (1) add an SP-H1 pass/fail gate: provider inactivity policies (suspension, expiry, deletion) for DB, API host, storage and static host, verified from terms, compatible with gaps of 6+ months, or covered by a documented keep-alive. (2) Record a credential-expiry inventory column (AD-22). (3) Add a "returning after a gap" runbook: dependency and security update, smoke publish to staging, restore check.

---

## Medium

### M1. Public-site priority order not recorded

- **Source (handoff, Winston, rendering):** "Public-site priorities, in order: (1) fast load and navigation, (2) SEO and accessibility, (3) reliable publishing, (4) reasonable hosting and ops cost, (5) no unnecessary live-backend dependency."
- **Memlog:** line 13 records it as binding via PRD OQ-10.
- **Spine:** the decisions are consistent with the order (static export, measurement-first JS), but the order itself is not written down.
- **Class:** (a).
- **Why it matters:** the spine leaves many decisions to be resolved later by gates (SP-1 latency miss, SP-H1 scoring, SP-F1 CSP limitation, S2 vs S3). The priority order is the Brief's tie-breaker for exactly those calls. Example: an SP-1 miss weighs (3) reliable publishing against (4) cost.
- **Fix:** add one line under Design Paradigm or AD-23 stating the order as the tie-breaker for gate outcomes.

### M2. "Validate preview early" not reflected in gate priority

- **Sources:** Brief, Key Risks: "**Draft preview.** Using the real public components is likely the hardest item ... Validate it early." Brief, MVP: "Validate preview feasibility early." Handoff: "This is a launch MUST and probably the hardest technical item."
- **Memlog:** line 14 records PRD OQ-6 "Preview feasibility ... (top technical risk, validate early)".
- **Spine:** SP-6 is "MVP permanent test" with no priority. The ranked early gates are SP-2, SP-1 and SP-8. The architecture moved the risk rather than removing it. Preview now runs in a dynamic `apps/cms` while public output comes from a static export of `apps/site`. Known divergence points are the image loader (static export needs a custom loader), `next/font/local` in two apps, and RSC payload differences. The spine does not name these as early risks.
- **Class:** (a).
- **Fix:** rank SP-6 (at least a DOM-parity smoke on one Project page across the two apps) inside the early spike, and list the known divergence points.

### M3. MVP is staging-only, but Live, the marker and isolation are defined against a "production hostname"

- **Sources:** Brief, Technical MVP: "an access-restricted staging deployment that proves the full Edit → Preview → Publish lifecycle". Brief, Visibility: "a separate staging environment ... with restricted access, not indexed or promoted. The primary domain is reserved for launch."
- **Spine:** AD-11: "O3 marker read through the production hostname with cache-bypassing reads"; "'Live' means the production hostname serves the marker". AD-12 H-ISO-3: staging is "fully authenticated". AD-20 runs a lane per environment. The spine never says what "production hostname" means for the MVP, which has no production, or how the API reads O3 through genuine staging authentication (e.g. a service token for Cloudflare Access) without weakening it. The SP-2 and SP-3 exit criteria do not cover this.
- **Class:** (b). `.working/hosting-round-1.md` covers staging access control but not the marker read.
- **Fix:** define "target hostname per environment" in AD-11. Add to SP-2/SP-3: the API reads the staging marker through authenticated access with a scoped service credential that is listed in the AD-22 inventory.

### M4. Public engineering evidence has no production or retention rule

- **Sources:** Brief, What Makes This Different: "Visitors can inspect the system behind the page: code, decisions, tests, CI, and measured accessibility and performance." Brief, Launch Evidence: "test, accessibility, performance and CI evidence, public GitHub links".
- **Spine:** measurement exists (SP-F2, pinned Lighthouse, automated a11y checks in CI), and Evidence-board rows are "authored only". AD-22 also says "build output never uploaded as a CI artifact" and "no content in CI logs". Nothing defines which verification outputs (Lighthouse and axe reports, test summaries, CI run links) are kept and how they can be public without breaking AD-22.
- **Class:** (b). Memlog MV-6 keeps both repo-visibility options open but does not cover evidence artifacts.
- **Fix:** add a rule to AD-20/AD-22: verification reports are content-free artifacts, may be kept and linked publicly, and are produced against the public site or fixtures only. Evidence links must point to reports that are reproducible or kept long enough.

### M5. NDA gate depth exceeds "simple checklist comes first"

- **Sources:** Addendum §B Could: "An automated disclosure-status publishing gate (the simple checklist comes first)". Handoff, Planning: "The disclosure-status publish gate was removed from SHOULD. A simple checklist comes first, and automated enforcement is a later COULD."
- **Spine:** AD-9 has computed effective sensitivity with parent inheritance, conservative gating on candidate or current live, review-set tokens (NDA-1..3), revision-specific confirmations with own/inherited coverage, PENDING confirmations with exposure audit, and a backend block at MVP.
- **Class:** (c), but decided by the Owner (memlog DM-12, DM-19/J4, MV-2) and grounded in the final PRD (FR-35..37, LR-4), which is the source of truth. The MVP backend block is a deliberate safety boundary, not scope creep.
- **Why it matters:** this is a lot of machinery against a Brief that asked for a simple checklist first, and it adds to H3. The spine does not acknowledge the escalation or why it was made.
- **Fix:** add one sentence to AD-9 saying why the gate goes beyond the Brief's "simple checklist" (inheritance through parent governance changes would otherwise break LR-4). If capacity forces a cut, mark inheritance handling as a depth item that blocks Launch, per the H3 ladder.

### M6. No provenance capture for the honest account of AI contribution

- **Source:** Brief, Launch Evidence: "an honest account of the BMAD and Claude Code contribution". Brief, What Makes This Different: "ADRs and teach-back notes show human ownership of AI-assisted work". Addendum §A: positive signals include "names what they rejected".
- **Spine:** no mechanism. The architecture memlog's `(decision by user)` / `(decision by coach)` tags are good provenance for this phase. Nothing carries that into implementation, and the repo's CLAUDE.md forbids AI attribution in commits, so Git history won't hold it.
- **Class:** (b).
- **Fix:** tie it to H1. The teach-back note template should include a short "AI proposed / Owner changed or rejected" line, and ADRs should keep a "Decided by" field. Keep the memlog tags as the architecture-phase record.

---

## Low

- **L1. Admin placement assumption replaced, untraced (c, decided).** Brief: "a protected admin area in the same frontend, backed by a custom API". The spine uses a separate `apps/cms` on its own origin plus `packages/public-ui` (memlog AD-1 amended via PB-2). The Brief marks this "validated in Architecture", so the change is legitimate. The spine just doesn't say it validated and replaced the assumption. Add one line to AD-1.
- **L2. Allowed request-time exceptions have no path (b).** Handoff: "Possible request-time exceptions: analytics (depends on the solution), admin-only draft previews and future request-specific features." AD-1's "Public page requests never require a running API" is right for page views. However, the spine gives no rule for future Could items (privacy-friendly analytics, a contact form as a learning feature) covering CSP `connect-src`, uncredentialed cross-origin calls, or `public` policy endpoints. Note this in Deferred so the absolute wording isn't read as a ban.
- **L3. Small-stack / simple-ops principle not stated (a).** Brief: "a small, well-justified stack". Memlog hosting principle (8): "simple ops one developer can understand and maintain". AD-23 scores "ops effort" but doesn't state the principle. Shortlist A spans 5–6 providers (static host, API, DB, storage, separate backup account, monitor). Add the principle to AD-23 and count providers as part of ops effort.
- **L4. Why Next.js for a static-only public site (a).** Handoff: "Evaluate the preliminary Next.js assumption ... avoid unnecessary frontend and deployment complexity." Memlog S1 and line 36 record the choice, partly as a deliberate learning track, with Astro considered. The spine doesn't give that rationale, and with `output: 'export'` and no ISR, Proxy or Server Actions, the question is fair. A one-line rationale in Stack would answer it.
- **L5. Translation-status indicator and future reuse (a).** Brief CMS Must: "a lightweight Tier-1 translation-status indicator". Handoff: "Content must be structured enough for future reuse, such as a PDF CV later." AD-6 (required metadata in contracts, shared availability function) and AD-18 (no stored HTML) support both, but neither is mapped. Add them to the Capability map.
- **L6. Theme token invariants (a)/(d).** Handoff: "Identity, typography, components and hierarchy stay the same across themes. Surfaces, palettes, glow, shadows and the way depth is shown change per theme." AD-17 defers to DESIGN.md via `tokens.json` and role mapping. That is acceptable; the invariant could be a one-line rule for token review.
- **L7. Motion-off identity (d).** Brief: "identity that works with motion off, and progressive enhancement". This is UX-owned. AD-17 binds NFR-PE but has no reduced-motion convention, which is optional.
- **L8. Manual accessibility testing (d).** Brief: "WCAG 2.2 AA, verified with automated and manual tests across both themes and the key user journeys". The spine covers automated checks only, which is correct for architecture. Manual testing belongs to the test plan.
- **L9. Auth deep walkthrough (a)/(d).** Handoff: "the owner wants a deep walkthrough of it during implementation." The learning explainer covers architecture-level auth. Walkthroughs during implementation fall under H1.
- **L10. Experience Entry NDA default; "Illustrative" scope (a)/(d).** Brief: "content is NDA-safe by default". Handoff checklist: "Label each example as commercial, personal or illustrative." The spine makes Experience Entry sensitivity "owner-marked" with no default, and "Illustrative" exists only at media usage sites while Project labels are Commercial or Personal. Both follow the PRD/UX (PRD-H2). Confirm the Experience Entry default with the PRD.
- **L11. Proportionality (b).** Brief, Rhythm: "deployable increments over piles of documents"; Preparation: "It stays proportional". Architecture output is a 69 KB spine, a 77 KB explainer and a 111 KB memlog. That is the Owner's choice (coaching path, learning goal), but the spine's gate list should not delay the first deployable increment. MV-1's workstream gates help, so keep them visible.
- **L12. "Real production environment early" (d).** Handoff (hosting): "A real production environment is needed early for the Technical MVP." The Brief superseded this with access-restricted staging on real infrastructure, and the spine matches the Brief. Staging free tiers may differ from production providers, so SP-H1's production part at the Launch gate must re-prove the MVP gates (SP-1/2/3) on the chosen production host.
- **L13. Owner action: disclosure check (d).** Brief/handoff: "checking with the PM or employer before publishing any commercial case study". This is correctly left out of the architecture. The AD-9 checklist content belongs to the PRD/UX (eight items).
- **L14. Positioning and tone (d).** Brief: "never claims senior full-stack or backend expertise", "Hero copy is left to UX", "Honesty is part of the design". These are content and UX, correctly out of architecture scope. The spine's own honesty rules (no Live on guesswork, no deadlock-freedom claim, no AAL2 claim, versions verified) fit the tone.

---

## Correctly landed (no finding)

- **No live-backend dependency for page views:** AD-1 ("Public page requests never require a running API or database ... framework caching is never accepted as evidence"), AD-12, SP-8 drill. Matches the Brief's Reliability criterion, including "no rendering or caching strategy is assumed".
- **Strict public/admin separation, server-side authorization, no admin bloat in the public bundle:** AD-2 (import-boundary lint, public-bundle analysis), AD-14 ("public site entirely separate from Owner auth"), AD-15 ("Frontend navigation guards are UX conveniences, never the security boundary").
- **Cost/ops constraints:** AD-23 P0 ~$0 staging, P1 $0–10 preferred with $20–30 as the ceiling, "billing alerts are not caps", portability; AD-22 low-frequency health checks so free tiers aren't woken.
- **Learning goals ("don't cut technical complexity just because a simpler option exists"):** SQL-first Kysely, hand-written migrations, and real-PostgreSQL concurrency tests reflect it. Using a maintained auth framework (Better Auth) rather than owning auth protocols is an explicit Owner decision (memlog line 101) and consistent with it.
- **Frontend gravity mitigation:** the MVP is backend-weighted (Dark-only, Project spine only, plain inputs, media and rich editor at Launch).
- **NDA safety at MVP:** AD-9 backend rejects effectively sensitive or Commercial Publish (409), tested and not hidden in the UI.
- **"Every public feature is intentional and complete" / "No public experience is unfinished or misleading":** AD-4 "A lifecycle transition not shipped in a milestone is rejected by the backend, with no misleading UI."
- **Out-of-scope items** (multi-user, approval workflows, complex version history, generic CMS): respected. Revisions are kept without history UI; signup is disabled.
