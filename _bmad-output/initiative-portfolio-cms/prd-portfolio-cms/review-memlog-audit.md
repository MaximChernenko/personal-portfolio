# Memlog Audit: PRD Portfolio CMS (Finalize)

Audited: `.memlog.md` (57 entries, lines 7–63) against `prd-portfolio-cms.md` and `addendum.md`. Read-only audit; no source files changed.

## Summary

| Class | Count |
|---|---|
| CAPTURED | 41 |
| CAPTURED-ADDENDUM | 0 (addendum reinforces several CAPTURED items, none rely on it alone) |
| PARTIAL | 11 |
| CONTRADICTED | 1 |
| SET-ASIDE-OK | 4 |

## Audit table

| # | Memlog line | Entry (short) | Class | Evidence / gap | Suggested fix |
|---|---|---|---|---|---|
| 1 | L7 | (event) Create mode, sources, Coaching, no commits, architecture open | SET-ASIDE-OK | Process. "Architecture left open" reflected in §0, §9. | — |
| 2 | L8 | Brief + addendum + brainstorm are authoritative baseline | CAPTURED | Frontmatter `inputs`, §0 "builds on the Brief… does not repeat them". | — |
| 3 | L9 | Stakes: rigorous testable FRs/NFRs; no ROI/monetization/enterprise approvals | CAPTURED | §4–§5 cover security, WCAG 2.2 AA, l10n, lifecycle, reliability, NDA, failure scenarios (UJ-4 edge cases, FR-29); §8 "not by hiring outcomes"; no ROI/monetization content. | — |
| 4 | L10 | Coaching, journey-led; five core journeys | CAPTURED | §2.3 UJ-1…UJ-5 match the five journeys one-to-one. | — |
| 5 | L11 | MVP on access-restricted non-indexed staging; primary domain reserved for Launch | CAPTURED | §6.1 Purpose; FR-42 ("The primary domain is not used for staging"); FR-40. | — |
| 6 | L12 | MVP/Launch boundaries preserved; each FR carries milestone | CAPTURED | §4 intro; every FR-1…FR-43 carries a milestone tag. (Some NFRs untagged, e.g. NFR-PERF-2, NFR-COMPAT-2, NFR-PRIV-2..4; decision only requires FRs.) | Optional: tag remaining NFRs. |
| 7 | L13 | (event) Web research skipped | SET-ASIDE-OK | Process only. | — |
| 8 | L14 | UJ-1/UJ-2 approved; Nordic fintech/Stockholm illustrative | CAPTURED | §2.3 lead-in: "Personas and their locations or industries are only examples…" | — |
| 9 | L15 | Education: lightweight Profile part at Launch; shown only with meaningful entries; no page/module; not MVP; not a new Must | CAPTURED | FR-7 (Launch, "does not add a new Must", "Not part of the MVP", OOS page/module); Glossary Profile/Tier-1. Wording: "at least one entry exists" vs "meaningful entries" — acceptable. | — |
| 10 | L16 | Employer names public when permitted; anonymization; NDA rules for clients/details/screenshots/metrics; credible without identities | CAPTURED | FR-5 Employer Disclosure (incl. metadata/OG); FR-36 items 2–4; FR-41 never contains Anonymized names; §4.2 description. | — |
| 11 | L17 | Public ADRs first-class, one parent, own URL, curated, Launch only, storage to Architecture | CAPTURED | Glossary Public ADR; FR-11 (Launch; OOS sync/storage); FR-4. | — |
| 12 | L18 | Identity/contact: 360px homepage; persistent nav; contact ≤1 interaction; reduced motion/slow connection never block essentials; layout UX | PARTIAL | 360px (FR-1), persistent nav (FR-2), layout to UX (FR-1 OOS), reduced motion (FR-39) captured. FR-3 wording is self-contradictory: "can be activated in no more than one interaction: one click… that reveals it, then the link itself" (reads as two). Slow-connection requirement exists only in UJ-1 edge case and §6.2 "progressive enhancement", no testable consequence. | Reword FR-3: "each contact link is visible, or revealed by at most one interaction, on every public page". Add a testable consequence to FR-1/FR-2 that identity, navigation and contact links are usable before non-essential effects/assets load (slow-connection profile). |
| 13 | L19 | ~30s recruiter assessment is UX objective, not perf requirement | CAPTURED | UJ-1 Climax states it verbatim; §7 Won't "separate 30-second mode". | — |
| 14 | L20 | Public code/CI evidence only Portfolio CMS + explicitly public personal projects | PARTIAL | Glossary Evidence Link captures the rule. FR-10's only enforcing consequence routes through the NDA checklist, which by FR-35 never triggers for Personal content (incl. the deep Case Study), so the rule is not testable there. FR-10 also cites placeholder "§4.x NDA-safe publishing", and checklist item 7 says "permitted public resources", not the two allowed targets. | Fix ref to §4.7 / FR-36. Add a consequence applying to all content (e.g. Evidence Links target only the Portfolio CMS repo or a project the Owner has marked explicitly public). Align FR-36 item 7 wording. |
| 15 | L21 | NDA-safe case studies explain evidence nature, not defensive/apologetic | CAPTURED | UJ-2 edge case; FR-9 (neutral tone, wording to UX); §1.2; addendum §B. | — |
| 16 | L22 | UJ-3 approved; Tier-1 / Tier-2 lists | CAPTURED | Glossary Tier-1/Tier-2 match item for item. | — |
| 17 | L23 | English default; no browser-language redirect/prompt; explicit URL > stored pref; remembered choice; switch preserves page | CAPTURED | FR-12, FR-13, §7 Non-Goals; addendum §A precedence order. | — |
| 18 | L24 | Tier-2 English in UK interface; UK chrome kept; accessible "Available in English"; never silently switch page | CAPTURED | FR-14 (incl. text indicator, AT exposure, WCAG 3.1.2); UJ-3 Climax. | — |
| 19 | L25 | Post-launch incomplete Tier-1: publish with warning; status indicator; no empty fields; English Fallback; does not downgrade Launch coverage | CAPTURED | FR-15, FR-17, FR-18, LR-1 ("publish-with-warning flexibility applies only to content updates after Launch"). | — |
| 20 | L26 | MVP staging keeps Language Switch with incomplete UK; Launch never partially translated | CAPTURED | FR-13 tag; FR-15 tag; §6.1 Foundations; LR-1. | — |
| 21 | L27 | Localized URLs and OG reflect actual content language; mechanisms to Architecture | CAPTURED | FR-16 (incl. fallback declared English, alternates only real translations); FR-4; §4.4 description. | — |
| 22 | L28 | FR-18: all required English fields complete before publication; optional may be empty | PARTIAL | Substance in FR-18 last consequence. But FR-18 is tagged *Launch · Must*, while MVP Project Publish depends on this rule (FR-26, MVP, says "Publish enforces all required fields (FR-18)"). The rule is effectively Launch-only by tag. | Move the required-English-field consequence to FR-26 (MVP) or mark that consequence *MVP*, leaving the Tier-1 warning in FR-18 at Launch. |
| 23 | L29 | Editing published content creates separate draft changes; live unchanged until publish | CAPTURED | FR-30 (MVP); Glossary Pending Changes; §6.1 essential lifecycle. | — |
| 24 | L30 | Unpublish + Delete; confirmation; unpublished-only delete; blocking on dependants with names; no cascade; dependency mgmt beyond Projects at Launch | CAPTURED | FR-31, FR-32, FR-34 confirmations; UJ-4 edge case. Milestone later superseded by L59 (cuttable), reflected. | — |
| 25 | L31 | Explicit Save, unsaved protection, navigate-away warning, session-expiry preservation, no crash recovery; autosave not required **in MVP** | PARTIAL | FR-25/FR-27 capture everything except scope: FR-25 says "Autosave is not required." unqualified (all milestones), broader than the decision. | Change to "Autosave is not required in the Technical MVP" or confirm with Owner that it is never required. |
| 26 | L32 | Auth from MVP: owner-only, MFA, brute force, session expiry/logout, recovery, no draft leakage; mechanisms to Architecture | CAPTURED | FR-19…FR-23 (all MVP); §4.5 description. | — |
| 27 | L33 | MFA preferred from MVP if safe; Architecture assesses; security not weakened; no multi-user | CAPTURED | FR-20 "subject to the feasibility assessment"; §4.5; OQ-1; OOS (4.5); addendum §A. | — |
| 28 | L34 | Minimal security logging; no custom log-review UI **in MVP**; never log secrets; mechanism to Architecture | PARTIAL | FR-21 captures logging and exclusions, but says "A custom CMS log viewer is not required." unqualified, broader than "in MVP". | Scope to "in the Technical MVP", or confirm with Owner that it applies at Launch too. |
| 29 | L35 | Alt text required; decorative marked; alt follows content language/Tier; no translation for decorative | CAPTURED | FR-33 consequences 1–2. | — |
| 30 | L36 | FR-29 latency open until NFR step; must become measurable | CAPTURED | Resolved by NFR-PUB-1 and OQ-2 (superseded by L49). | — |
| 31 | L37 | NDA checklist mandatory, manual in-CMS, blocks publish, not automated, does not replace external auth | CAPTURED | FR-36; Glossary NDA-safe Publishing Checklist; §4.7. | — |
| 32 | L38 | Checklist keeps all 8 items | PARTIAL | All 8 present in FR-36. Item 3 adds a constraint not in the decision: "Only simplified original diagrams are used." This would forbid any non-diagram image (e.g. an approved public screenshot) in NDA-Sensitive content. Item 6 wording ("presented as verified") is acceptable. | Drop the added sentence, or reword to "diagrams are simplified originals" so other approved images stay allowed. |
| 33 | L39 | Triggers on disclosure sensitivity; commercial CS/Projects, relevant Experience, media; personal exempt | CAPTURED | Glossary NDA-Sensitive Content; FR-35. | — |
| 34 | L40 | Before every publication of new/updated in-scope content, not on Save; timestamp tied to revision; no workflow | CAPTURED | FR-36 consequences; FR-37; OOS (4.7). | — |
| 35 | L41 | Checklist Launch Must; automated gate Could; nothing in MVP | CAPTURED | FR-36/FR-37 Launch; §4.7 OOS; §6.1 Deferred; §6.2 Could. | — |
| 36 | L42 | Theme at Launch: system first visit, toggle, remembered, no flash, both complete; MVP tokens only | CAPTURED | FR-38; §6.1 Foundations. | — |
| 37 | L43 | Motion: works with motion off, OS reduced-motion, no animation-only info, flash safeguards, no on-site toggle | CAPTURED | FR-39 (+ OOS toggle). | — |
| 38 | L44 | SEO at Launch: indexable, sitemap, canonical, localized metadata, alternates, Person data; no CMS feature; MVP non-indexable | CAPTURED | FR-40, FR-41, FR-16, FR-42. | — |
| 39 | L45 | Accessibility statement Should; does not reduce WCAG Must | CAPTURED | FR-43. | — |
| 40 | L46 | Privacy: no trackers or **unnecessary** analytics; minimal storage; no banner unless required; analytics Could after evaluation | CONTRADICTED | NFR-PRIV-1: "At Launch, the Public Site loads no third-party behavioral trackers **and no analytics**." Decision allows analytics (Could) after evaluation, and §6.2 Could lists "basic privacy-friendly analytics (subject to NFR-PRIV-4)", which NFR-PRIV-1 would forbid at Launch. | Reword NFR-PRIV-1: "no third-party behavioral trackers and no analytics unless introduced as the Could item after the NFR-PRIV-4 evaluation"; adjust the test to "no requests to tracking domains or undocumented analytics endpoints". |
| 41 | L47 | Perf: LCP≤2.5s, CLS≤0.1, TBT≤200ms, mobile lab, INP field-only, both themes/locales, multi-run, MVP non-blocking | PARTIAL | NFR-PERF-1/-2 capture all numbers and conditions. LR-5 says "NFR-PERF-1 targets are met on the final design **in both Themes**" and drops "both Locales". | LR-5: "in both Themes and both Locales". |
| 42 | L48 | No CMS-only code on public pages; JS budget to Architecture | CAPTURED | NFR-PERF-3, NFR-PERF-4, OQ-3. | — |
| 43 | L49 | Publish visibility **provisional** ≤1 min; requested vs live; cost raised as trade-off | PARTIAL | NFR-PUB-1 (≤1 min, provisional, [VALIDATE]) and FR-29 captured. But §6.1 "Never cut (Brief)" lists "Draft and Publish with feedback (FR-29, **NFR-PUB-1**)", which turns a provisional, validate-in-Architecture target into a never-cut item. | Remove NFR-PUB-1 from the never-cut bullet, or annotate it "(provisional, [VALIDATE])". |
| 44 | L50 | Published pages survive CMS/API/DB downtime; no SLA | CAPTURED | NFR-REL-1, NFR-REL-2. (Milestone MVP added by PRD; see #53.) | — |
| 45 | L51 | Backups daily (RPO≤24h), restore ≤24h, restore test before Launch, media later, managed infra | CAPTURED | NFR-REL-3, NFR-REL-4; addendum §A. (MVP · Must tag not stated in decision; see #53.) | — |
| 46 | L52 | Browsers current + previous; 320px reflow; 360px identity kept | CAPTURED | NFR-COMPAT-1, NFR-COMPAT-2, FR-1. | — |
| 47 | L53 | WCAG 2.2 AA public + CMS; CI a11y from MVP; manual keyboard/VoiceOver/NVDA before Launch | CAPTURED | NFR-A11Y-1…3; NFR-CI-1. | — |
| 48 | L54 | Security: HTTPS/HSTS/headers, XSS all paths, scanning, secrets; ASVS 5.0 L1 before Launch; critical blocks | CAPTURED | NFR-SEC-1…5; addendum §A. | — |
| 49 | L55 | CI gates incremental MVP → Launch; no brittle perf gates | CAPTURED | NFR-CI-1, NFR-CI-2. | — |
| 50 | L56 | Monitoring by Launch: uptime check + email; async publish failures in CMS; no email/push | CAPTURED | NFR-OPS-1; FR-29. | — |
| 51 | L57 | Numeric targets validated in Architecture; no unnecessary infra | CAPTURED | §0, §5 intro, [VALIDATE] tags, §7. | — |
| 52 | L58 | (change) Drafted spine | SET-ASIDE-OK | Verified: §0, §1, §1.1, §1.2, §2.1, §2.2, §6 (never-cut, MoSCoW, LR-1…5), §7, SM-1…7, SM-C1…5, OQ-1…9, §10, FR-29, §5.1–5.8 all present. | — |
| 53 | L59 | Unpublish/Delete MVP-cuttable; Draft/Save/Preview/Publish/Pending Changes essential; extensible later | PARTIAL | FR-31/FR-32 tags, §6.1 "MVP, cuttable", addendum §A capture it. Two gaps: (a) §6.1 "Essential MVP lifecycle… treated like never-cut" also includes FR-27, NFR-REL-1, NFR-REL-3 (daily backups), NFR-PERF-1 and NFR-SEC-1…4, beyond the five items in the decision; NFR-REL-3 is also [VALIDATE]. (b) SM-1 "Validates FR-19 to FR-32" includes the cuttable FR-31/FR-32. | (a) Limit the "treated like never-cut" list to the decided items and list the NFRs separately as the "MVP NFR baseline", or confirm with Owner. (b) SM-1: "FR-19 to FR-30 (FR-31/FR-32 unless cut) and FR-42". |
| 54 | L60 | Homepage singleton (hero, intro, featured), not page builder, Launch; MVP static | PARTIAL | Glossary, FR-24, §6.1 capture it. Unresolved overlap: FR-24 (Launch Must) gives the Homepage "references to featured content", while §6.2 Could lists "featured-project and content-ordering management". It is unclear whether selecting featured content is Must. | Clarify in FR-24: selecting featured items is part of the Must singleton; ordering or advanced featured management stays Could (or the other way round, as the Owner decides). |
| 55 | L61 | SM-C1…C5 reframed as Anti-Metrics | CAPTURED | §8 Anti-Metrics heading and guard sentence. | — |
| 56 | L62 | (override) Finalize closes with status **ready-for-review**, not final; no commits | PARTIAL (pending) | Frontmatter still `status: draft`; banner still "Draft: … Pending the Owner's review and Finalize". Expected while Finalize is running, but must be applied at close. | At Finalize close: set `status: ready-for-review` (not `final`), update the banner, bump `updated`. Do not commit. |
| 57 | L63 | (change) Applied Step 8; addendum created; Finalize started | SET-ASIDE-OK | Verified: FR-31/32 cuttable tags, Homepage in Glossary/FR-24/§6.1, Anti-Metrics, addendum.md present. | — |

## Other observations (not tied to a single memlog entry)

- FR-10 contains the unresolved placeholder "§4.x NDA-safe publishing".
- §3 Glossary still has the scaffold note "_Seeded; completed as journeys progress._"
- NFR-A11Y-3 (Must) records findings "as known issues (FR-43)", which is a Should. If FR-43 is cut, the known-issue record has nowhere to go. Consider "recorded as known issues (published in FR-43 when available)".
- The addendum has no `status` field. If Finalize sets status on all artifacts, add `status: ready-for-review` there too.
