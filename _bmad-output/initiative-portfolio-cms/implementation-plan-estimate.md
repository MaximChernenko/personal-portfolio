---
title: "Technical MVP estimate, critical path and schedule — Portfolio CMS"
date: 2026-11-07
status: Baseline v2 (2026-11-07, after the approved simplification) is current; Baseline v1 kept below for comparison. A forecast, not a delivery commitment.
basis: tickets/ (112 MVP stories and spikes in epics 1–12), definition-of-done.md, architecture spine (final, conditional), PRD §6.1
---

# Technical MVP estimate, critical path and schedule

> **Current: Baseline v2 (§9, end of document).** Sections 1–8 are Baseline v1 (pre-simplification), kept for comparison.

**Bottom line.** The Technical MVP as specified is about **560–985 hours of Owner effort**, with a most-likely value of about 720 hours.

| Weekly capacity | Calendar time |
|---|---|
| 10 h/week | 56–99 weeks |
| 12.5 h/week | 45–79 weeks (most likely ≈ 13 months) |
| 15 h/week | 37–66 weeks |

On top of that come 2–4 weeks of external waiting that cannot be filled with other work. The provisional 2-month target (≈ 85–130 h) covers roughly the validation spikes plus the platform baseline, not the MVP. The capacity rule's options (§6) save about 35–65 h. That does not change the order of magnitude, and the never-cut floors are untouched.

## 1. How this was estimated

- **Per story, bottom-up.** Every one of the 112 entries got a low–high range, scaled by risk:
  - low-risk stories: 2–5 h;
  - medium: 3–9 h;
  - high: 4–14 h.
- **Spikes are bounded by their approved timeboxes (caps).** The low end assumes progressive elimination and early decisive results; the high end assumes the cap is used.
- **What a story estimate includes:** implementation, the automated tests its criteria require (unit, real-PostgreSQL 17/18 integration, Playwright on three engines), and the review loop inside `bmad-build`.
- **What is outside story estimates:** learning (teach-back notes, walkthroughs), integration and stabilization on staging, and planning (writing and reviewing the remaining stories' criteria). Each is listed separately in §2 so nothing is counted twice.
- **No double counting between spikes and implementation.** Spike code is disposable (architecture Validation Gates), so implementation estimates take **no credit** for reusing spike code. They do assume the knowledge from spikes exists, which is why epics 7, 9 and 10 are not higher. If you later promote reviewed spike code (e.g. the SP-A3 harness or the SP-1 workflow shape), expect 10–25 h less.
- **Assumptions about Claude Code:**
  - It writes most boilerplate, tests and configuration drafts.
  - You read, understand and approve every diff, and write the can-explain-it notes in your own words.
  - AI speeds up typing and first drafts (roughly 40–60% on routine code). It does not proportionally speed up debugging real hosts and CI, concurrency and security reasoning, or learning backend concepts for the first time, and those dominate this MVP.
  - The ranges assume the backend is new to you (PRD Owner background).

## 2. Effort by category

| Category | Hours | Notes |
|---|---|---|
| Validation spikes | 87–133 | Epics 2 (50–78) and 3 (28–41), plus SP-F4a, SP-F3, SP-F2 (9–14). Caps total 133 h |
| Platform, CI and infrastructure | 77–143 | Epics 1 (excl. spike), 4, 11 |
| Product implementation incl. automated tests | 316–559 | Epics 5, 6, 7, 8, 9, 10, 12 (excl. spikes). Tests are ≈ 35–40% of this, because the criteria demand real-DB concurrency, negative and three-engine tests |
| Learning (teach-back notes, walkthroughs) | 25–45 | About 40 significant stories × 0.5–1 h; required by C1 / SM-6 |
| Integration and stabilization on staging | 35–70 | Connecting epics on real hosts (pipeline, auth through the CMS origin, Preview parity), ≈ 8–10% |
| Planning and reviews | 20–35 | Criteria for the 62 not-yet-refined stories, handoff reviews (PRD/UX), scope reviews |
| **Total** | **≈ 560–985** | Most likely ≈ 720 |

## 3. Effort by epic (story sums, excluding the cross-cutting rows above)

| # | Epic | Stories | Hours | Main uncertainty |
|---|---|---|---|---|
| 1 | Platform baseline and shared contracts | 10 | 36–65 | kysely-codegen on PG 17/18; first-time CI hardening |
| 2 | Publishing and hosting validation (spikes) | 10 | 50–78 | Host behaviour; H-FENCE-1 may need the VPS fallback |
| 3 | Better Auth verification (spikes) | 5 | 28–41 | A3-1..A3-4 or A3-21 failing |
| 5 | Project lifecycle API | 9 | 46–79 | Concurrency semantics (E1 tokens) are new to you |
| 4 | Restricted staging and delivery | 7 | 27–51 | Provider access protection on every origin |
| 6 | Public Project page | 10 | 35–62 | Locale redirect without flash under CSP |
| 7 | Owner authentication | 12 | 59–104 | Gate coverage, throttling behind the real proxy chain |
| 8 | CMS editor and Preview | 12 | 52–92 | Conflict UX and parity suite |
| 9 | Publish a Project | 17 | 77–136 | Executor plus fencing on a real host; the largest integration surface |
| 10 | Recovery and rollback | 8 | 36–62 | Adversarial suite as a permanent test |
| 11 | Backups and restore rehearsal | 6 | 16–31 | Storage immutability features of the chosen provider |
| 12 | Unpublish and Delete (cuttable) | 6 | 18–34 | Purge→404 timing |
| | **Story sum** | **112** | **480–835** | |

## 4. Critical path

As a solo developer, total time is the sum of the work, because "parallel" means interleaved. The critical path therefore matters for **ordering**: it is the chain whose external gates and waits make it impossible to finish earlier, however you interleave.

**The long pole (epics 2, 4, 9 and 10 in full plus MV-5: ≈ 195–335 h, about 35% of the MVP). Sofia's ticket tool reports the same chain as the longest dependency path:**

SP-2 → SP-1 → SP-3 → SP-8a → SP-8b → SP-H1 decision (your approval)
→ staging (epic 4)
→ publication pipeline 9.3 → 9.6 → 9.7 → 9.15 → 9.8 → 9.16 → 9.9 → 9.17 preflight → 9.10
→ recovery 10.1 → 10.2 → 10.3 → 10.7
→ MV-5 (11.6 post-restore procedure, then 11.5 rehearsal)

- **Start it in week 1 and keep it fed.** It carries most of the external waiting: provider sign-ups, 20+ timed publications spread across times of day, your verdicts and the host decision.
- **Everything else interleaves around it** (≈ 360–640 h): epics 1, 3, 5, 6, 7, 8, the rest of 11, and 12.
- **First vertical slice on staging** (sign-in → create → Save → Preview → Publish → public page, ending at 9.9): about 75% of MVP effort (≈ 415–730 h), because the architecture forbids an unsafe thin publish path or an auth bypass (Owner decisions). Each epic's tracer story still gives earlier working evidence:
  - 5.2: API round-trip on real PostgreSQL;
  - 6.1: static page from a bundle;
  - 7.2: MFA sign-in;
  - 8.8: Preview.

## 5. Indicative milestones at 12.5 h/week (cumulative effort)

| Milestone | Cumulative effort | Week (range) |
|---|---|---|
| Decisive early evidence: SP-2 verdict, SP-A3 group 1 verdict, workspace and CI up | ≈ 30–50 h | 3–4 |
| Architecture validated: SP-H1 decision approved, AU-1 confirmed or reopened (epics 2 and 3 done, epic 1 mostly done) | ≈ 120–190 h | 10–15 |
| Lifecycle API and public page done; staging up (epics 4, 5, 6) | ≈ 230–380 h | 18–30 |
| First vertical slice on staging (through 9.9) | ≈ 415–730 h | 33–58 |
| Technical MVP complete: epics 10, 11 (MV-5) and 12; all verification evidence recorded | ≈ 560–985 h | 45–79 |

**External waiting (calendar time, not effort):** about 2–4 weeks that interleaving cannot absorb, such as:
- provider verification;
- your host decision and spike verdicts;
- the 26-hour heartbeat-silence test;
- scheduling the restore rehearsal;
- spreading the SP-1 runs over different times of day.

CI run time is absorbed by working on other stories.

## 6. Scope options allowed by the PRD capacity rule

The floors are never cut: MFA and server-side authorization, CSRF, release isolation, the lane, reconciler and recovery semantics, public availability without the API, backups with independent alerting, and the MVP NDA/Commercial block.

| Option | Saves | Status |
|---|---|---|
| Move epic 12 (Unpublish/Delete) to Launch | 18–34 h | Allowed by PRD §6.1. **Owner (2026-11-07):** stays MVP-cuttable and is not moved yet |
| Conditional PostgreSQL 17 CI | 3–6 h | Approved simplify-first (D2) |
| Timebox MV-5 tightly | 2–4 h | Approved simplify-first (D2) |
| Defer code rollback (10.4, 10.5, the rollback part of 10.6) to Launch | 12–22 h | **Declined by the Owner (2026-11-07):** epic 10 keeps its approved MVP scope |
| Reduced Preview parity; Owner-triggered repair only | — | Already assumed in these estimates |

All options together save about 35–65 h (≈ 5–8%).

**What else could move the date:**
- **More weekly hours.** A baseline, not a cap (PRD §6.1).
- **A visible intermediate milestone**, "architecture validated" (≈ weeks 10–15). It is portfolio-worthy evidence in itself.
- **A deliberate decision to revisit architecture depth** through `bmad-architecture`. Only by your explicit choice; the spine stays authoritative until then.

## 7. High-uncertainty risks that would widen the range

| Risk | Effect if it happens |
|---|---|
| Both candidate stacks fail a hard gate (e.g. H-FENCE-1), so the VPS is evaluated | +40–80 h, plus more ops work in epics 4 and 11 |
| SP-A3 A3-1..A3-4 fail, so AU-1 is reopened | +60–120 h and an architecture revisit before epic 7 |
| SP-1 misses the latency target | Decision ladder; caching is cheap, option C would reopen AD-10/AD-12 (large) |
| Long gaps between bursts of work | Context-restore cost of roughly 1–3 h per return; dependency drift handled by update PRs |
| First-time PostgreSQL concurrency and CI security work | The main reason the high ends of epics 5, 7 and 9 are wide |

## 8. Tracking and reforecast (Owner decision 2026-11-07)

- **Actuals.** Every completed story or spike gets a row in `effort-log.md`, split into Owner active, AI-assisted, learning and review, and unexpected work. External waiting is recorded in calendar days, separately.
- **Reforecast triggers:**
  - after the first 3–5 completed implementation stories;
  - after the first decisive SP-2 and SP-A3 results.

  A reforecast recomputes each remaining epic from the observed ratio of actual to planned hours for stories of similar risk. Each estimate is changed only by that observed ratio, never by hoped-for AI productivity.
- **Versions.** Each reforecast is a new dated section here (Baseline v2, v3…). This baseline stays as written for comparison.
- **Remaining criteria.** Epics 4 and 7–12 get full criteria just before each starts. That cost is in the "Planning and reviews" row; a reforecast adjusts it if it proves larger.

## 9. Baseline v2 (2026-11-07, after the approved architecture simplification)

**Basis:**
- the replanned backlog: 88 active MVP entries, 30 dropped;
- the simplified publication model (AD-10/AD-11 replaced);
- spike caps of 54 h;
- the proportionality rules in definition-of-done.md.

Same method as v1: risk-scaled bottom-up ranges, no credit for spike code, no AI-productivity optimism beyond v1's assumptions. **Launch is estimated for the first time**, top-down per epic, because its stories are not yet planned. Treat it as ±30%.

### 9.1 Technical MVP

| Epic | Active entries | Hours | Change vs v1 |
|---|---|---|---|
| 1 Platform baseline and contracts | 10 | 33–60 | Conditional PG 17 CI, risk-based browser coverage |
| 2 Validations V1, V2, V3 + host decision | 4 | 19–28 | Was 50–78 |
| 3 SP-A3 AU-1 go/no-go | 1 | 8–12 | Was 28–41; other checks moved to 7.11 |
| 4 Staging and delivery | 7 | 25–46 | No contract-window check |
| 5 Lifecycle API | 9 | 38–64 | One token (`db_epoch` + `edit_version`), two reference slots |
| 6 Public Project page | 10 | 32–56 | Export instead of bundle digest |
| 7 Owner auth | 12 | 60–105 | Absorbs the SP-A3 regression suite (7.11) |
| 8 CMS editor and Preview | 12 | 45–80 | Single 412; one-engine tests for non-critical screens |
| 9 Publish (durable publication) | 13 | 50–85 | Was 77–136 (plus epic 10's 36–62) |
| 10 Recovery and rollback | 0 (cancelled) | 0 | Essentials moved into epic 9 |
| 11 Backups and MV-5 | 5 | 12–22 | Managed backups + dump |
| 12 Unpublish and Delete (cuttable) | 5 | 13–24 | Synchronous in the DB, verified removal |
| **Story sum** | **88** | **335–582** | v1: 480–835 |
| Learning, integration on staging, just-in-time criteria for epics 4 and 7–12 | | 65–110 | |
| **MVP total** | | **≈ 400–690 h (most likely ≈ 520 h)** | v1: 560–985 (≈ 720) |

### 9.2 Professional Launch (first top-down estimate)

| Epic | Hours | Main content |
|---|---|---|
| 13 Profile, Experience, Homepage | 40–70 | Singletons, Experience Entries, identity-first Homepage |
| 14 Case Studies and Public ADRs | 60–100 | Two types, parent rules, ADR numbering, Tiptap editor (SP-F4), cross-type dependency protection |
| 15 Media | 45–80 | Upload pipeline, variants, alt text, object versioning, SP-M1..M3 |
| 16 NDA publishing | 25–45 | effectiveSensitivity, checklist, revision-bound authorization |
| 17 Design system Light and Dark | 50–90 | Light Theme contrast concept, toggle, motion, responsive polish |
| 18 Bilingual and discoverable | 40–70 | Translation status, Tier-1 warning, OG images (SP-5), sitemaps, JSON-LD, Slug change |
| 19 Production and Launch gates | 40–70 | Production host check, perf and link gates, restore drill, ASVS L1, privacy, provider security, history audit |
| 20 Launch content and sign-off | 40–80 | Bilingual content, Deep Case Study with 2–3 ADRs, manual VoiceOver/NVDA verification |
| Learning and integration (≈ 10%) | 35–60 | |
| **Launch total** | **≈ 375–665 h** | |

### 9.3 Whole project vs the Owner's budget goal

**Whole project ≈ 775–1,355 h, most likely ≈ 1,000 h**, against a goal of 300–400 h. The goal is **not credible for the current PRD scope**, even after the simplification.

| Weekly capacity | MVP | Whole project |
|---|---|---|
| 10 h/week | 40–69 weeks | 78–136 weeks |
| 12.5 h/week | 32–55 weeks | 62–108 weeks |
| 15 h/week | 27–46 weeks | 52–90 weeks |

The ranges are not inflated: each line is a risk-scaled bottom-up or per-epic figure.

**Largest cost drivers (whole project):**
1. **Launch content model, editor and media** (epics 13–15): ≈ 145–250 h.
2. **Publication, hosting and operations** (epics 2, 4, 9, 11, 12): ≈ 120–205 h, even simplified.
3. **Authentication security model** (epics 3 and 7): ≈ 70–115 h. The custom security context, enrolment tokens, restricted recovery, break-glass and layered throttling sit on top of Better Auth.
4. **Design polish and bilingual SEO** (epics 17–18): ≈ 90–160 h.
5. **CMS editor and lifecycle API** (epics 5 and 8): ≈ 85–145 h.
6. **Launch verification and real content** (epics 19–20): ≈ 80–150 h.

Testing is embedded in all of these (≈ 30–35%).

**Legitimate alternatives (none applied; each needs your decision):**

| Option | Saves | Kind of change |
|---|---|---|
| A. Plain structured fields plus a small Markdown-like subset instead of a WYSIWYG editor (Tiptap) for Case Studies and ADRs | 20–35 h | Within AD-18; the editor was always a candidate |
| B. Use Better Auth's standard two-factor and backup-code flows plus a CLI break-glass, dropping the custom enrolment-token and restricted-recovery contexts. MFA, server-side authorization, CSRF and sessions stay | 30–50 h | **Reopens AD-14** (your decision) |
| C. "Portfolio v1" launch: Projects, Profile/Homepage and the Deep Case Study as rich Projects; Public ADRs, media upload and the separate Case Study type in a later release | 120–200 h | **PRD scope change**: FR-11, FR-33, LR-2 wording |
| D. Launch Dark-only, Light Theme later | 25–45 h | **PRD change**: Launch Must "Light and Dark complete" |
| E. Cut epic 12 (Unpublish/Delete) from the MVP | 13–24 h | Allowed by PRD §6.1; stories move to Launch, so net zero for the whole project |

Applying A–D together brings the whole project to roughly 550–950 h. **A 300–400 h project needs a substantially smaller product**, for example a CMS for Projects and Profile only, with the other public pages authored in code. That is a product decision, not an estimating one.

### 9.4 Reforecast and first increment

- **Reforecast triggers (unchanged):** after the first 3–5 implementation stories, and after the V1 and SP-A3 go/no-go verdicts.
- **First increment (≈ 8–16 h):**
  - 1.1 minimal workspace, then 1.2 CI with secret scanning, then 1.8 and 1.9;
  - in parallel, once you re-approve them: 3.1 SP-A3 go/no-go and 2.1 V1 host capabilities.

## 10. Baseline v3 (2026-12-09, Simplification 2)

Same basis as §9 (risk-scaled ranges, no AI-productivity credit); the current figures are §9 less the completed entries, pro rata. **Estimates, not commitments**; effort tracking stays optional.

| Area | Before | After Simplification 2 |
|---|---|---|
| MVP epics 2, 4, 7, 8, 9, 11, 12 | 195–341 h | 86–156 h |
| Launch epics 13–20, incl. learning | 375–665 h | 235–430 h |
| **Total remaining** | **≈ 570–1,006 h** | **≈ 321–586 h** |

Backlog: 53 active entries plus 8 unsliced Launch epics became 27 stories to Launch (`tickets.py status`). Calendar observation, not a forecast: epics 1, 5 and 6 (estimated 103–180 h) and three spikes were completed between 2026-11-09 and 2026-12-09, which suggests this basis is pessimistic for AI-assisted work. Milestones and order: `simplification-proposal-2026-12-09.md` §5.

