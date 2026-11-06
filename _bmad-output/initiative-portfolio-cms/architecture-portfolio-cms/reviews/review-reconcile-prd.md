# PRD Reconciliation Review: Portfolio CMS Architecture Spine

- Spine: `_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md` (status: draft)
- Requirements authority: `_bmad-output/initiative-portfolio-cms/prd-portfolio-cms/prd-portfolio-cms.md` (final) and `prd-portfolio-cms/addendum.md`
- Decision context: `architecture-portfolio-cms/.memlog.md` (186 entries); `.working/*` rounds consulted only to trace numbers
- Scope: every FR-1..FR-43, every NFR in §5, LR-1..LR-5, the open questions assigned to Architecture (OQ-1..OQ-6, OQ-10), and the §6 milestone rules (MVP never-cut, foundations, baseline, cuttable, capacity rule)
- Date: 2026-11-06

## Verdict

The spine reconciles well with the PRD overall. No requirement is fully dropped, every MVP never-cut item has a governing AD, the MVP/Launch split is respected, and all spine numbers trace to the PRD, memlog or approved working rounds. PRD-H1..H5 are correctly marked as handoffs, not presented as original requirements. It still needs targeted fixes before finalization. Four high findings:

1. Content publications are site deployments, but the CI quality gates the PRD requires on every deployment (including link validation) only run on code PRs.
2. No rule keeps Anonymized employer names and other Owner-only fields out of the render model.
3. OQ-2 is deferred past Architecture finalization, which its revisit condition does not allow, and the spine gives no achievability or cost estimate.
4. The capacity rule is not reconciled against the MVP scope the spine implies.

Several product-visible behaviours introduced by architecture are also not routed as PRD handoffs.

Severity counts: critical 0, high 4, medium 8, low 17.

## What passes

- **Never-cut MVP items (§6.1):** all seven are governed.
  - Auth with MFA: AD-14, AD-15, SP-A3.
  - Real API and DB: AD-1, AD-3.
  - Persisted Project type: AD-4.
  - Draft and Publish with feedback: AD-10, AD-11.
  - Projects on the deployed public site: AD-8, AD-12.
  - Minimal real-component Preview: AD-13, AD-24.
  - Real deployment and CI/CD: AD-20.
- **Foundations and MVP baseline:**
  - Locale routing and the Language Switch on staging: AD-19, SP-7 (MVP).
  - Theme-ready tokens with Dark-only in the MVP: AD-17.
  - FR-27: AD-5, AD-14.
  - NFR-REL-1 drill: AD-1, SP-8.
  - NFR-PERF-3: AD-2, PR gate.
  - NFR-SEC-1..4: AD-12, AD-17, AD-18, AD-20, AD-22.
- **Cuttable Unpublish/Delete (§6.1, addendum A):** handled correctly.
  - The Deferred row "Unpublish/Delete in MVP | Owner capacity decision (PRD §6.1)" leaves the cut with the Owner.
  - AD-4 says "A lifecycle transition not shipped in a milestone is rejected by the backend, with no misleading UI".
  - AD-10 already models an `unpublish` operation kind, so adding these later needs no rework.
- **Content State Transitions table (§4.6):** AD-4 matches every row.
  - "Unpublish from Published copies the live body and governance into W, from Pending keeps W."
  - "Delete only for Draft or Unpublished items with no inbound references."
  - "Singletons cannot be Unpublished or Deleted (409)."
  - "W is cleared only when the new revision is confirmed Live; a failed publish keeps W."
- **FR-29 Publish requested vs Live, plus asynchronous failure (addendum A):** AD-10 and AD-11 (intent vs fact) cover it, and UX-H5 carries the copy.
- **Locale precedence (addendum A):** "explicit locale URLs always win; language is never inferred from the browser" (AD-19) matches FR-12 and §7.
- **Handoffs:** PRD-H1..H5 match memlog L61 (I-1..I-4) and L70 (PRD-H5), with "Needed by" timing that matches L185. The spine states that finalized PRD and UX documents "are never silently rewritten".
- **Number grounding:** every numeric value in the spine traces to a source.

| Spine value | Source |
| --- | --- |
| ≥ 20 publications (AD-10) | memlog L74 (PB-8) |
| 24 h absolute, 30 min idle, 2 min warning, heartbeat ≤ 1/min, 10 min step-up | L100, L108, L119, L122 |
| 10 IP failures / 15 min, 5, 5/h, IPv6 /64 | L107, L112 |
| 90-day `security_event` retention | L111 |
| 10 MB, 40 MP, widths 320..1920, 24 h orphan grace | L124, L131, L138 |
| 30 d, 37 d, 72 h, 26 h (AD-21) | L167, L178 |
| $0, $0–10, $20–30 (AD-23) | L21 |
| +25 KB JS candidate | L151 |
| Contract versions N / N−1 | L176 |
| All Stack versions | L33, L99 |

  The one weak trace is "SP-A3 … (22 checks)". See L11.

## Findings

### High

**H1. Content publications bypass the deployment quality gates (NFR-CI-1, NFR-A11Y-2, NFR-CI-2; FR-3, FR-10, LR-3).**

- **What the PRD requires:**
  - NFR-CI-1: "every deployment passes build and type checks, linting, automated tests of critical functionality, baseline automated accessibility checks … A failed gate blocks deployment."
  - NFR-A11Y-2: "Every CI build runs automated accessibility checks … Serious and critical violations block deployment."
  - FR-10: "Every Evidence Link on published content resolves for an unauthenticated request, which the link validation in NFR-CI-2 verifies."
  - FR-3 and LR-3 rely on the same link validation.
- **What the spine does:**
  - Every content Publish produces a new whole-site release (AD-12: "Each publication builds a whole-site static export as an immutable release"). That makes each publication a deployment, and content is the main source of broken links and missing-alt or heading violations.
  - The spine places all gates in AD-20 "PR gates (blocking)" and "Launch adds link validation". PR gates run on code, not on content.
  - The publication pipeline says only "The complete build is verified inside the runner before promotion" (AD-12), with no statement of what Verify checks.
  - As written, a Commercial Case Study containing a private-repo Evidence Link passes the pipeline. The NDA checklist item 7 is only a manual control.
- **Fix:** define the Verify step contents in AD-10 or AD-12, per milestone. Proposed:
  - MVP: build succeeds, bundle digest and schema checks, an automated a11y scan of the affected page set that blocks on serious or critical issues.
  - Launch: internal, contact and Evidence Link validation. Decide how flaky external links are handled (block, or retry then `failed` with a reason).
- **Cost:** link validation and the a11y scan add latency against NFR-PUB-1, so feed them into SP-1. If they are scoped differently, record a PRD handoff.

**H2. No rule keeps Anonymized employer names and other Owner-only fields out of render models and releases (FR-5, FR-16, FR-41, FR-19).**

- **What the PRD requires:**
  - FR-5: "When Employer Disclosure is *Anonymized*, the Public Site shows the neutral descriptor and never the employer's name. This applies to page content, metadata and Open Graph previews."
  - FR-41: "never contains Anonymized employer names."
  - FR-19: "No public page, public asset or public response includes … Owner-only data."
- **What the spine does:**
  - The data model puts "Employer Disclosure and descriptor" in the JSONB body (`.working/data-model-round-2.md` L130), so the real employer name exists in every live revision.
  - The spine never mentions Employer Disclosure. AD-10 restricts bundles only by revision ("Bundles contain only live revisions plus the operation's own candidate, never Working Copies"), not by field. AD-24 gives the render-model builder no projection rule.
  - With static export, any value that reaches a client component is serialized into public RSC payloads. FR-41 is mapped to "AD-12, AD-19", but neither AD says anything about structured data.
- **Fix:** add to AD-24 (or AD-9) a rule that the render-model builder emits only public-presentable fields:
  - no employer name when Anonymized;
  - no NDA flags, governance internals or Owner notes.
- **Test:** a release-level check (scan of the built output and bundle) that fails on any Anonymized employer string.

**H3. OQ-2 is deferred past Architecture finalization, against its own revisit condition, and the spine gives no achievability or cost estimate (NFR-PUB-1, OQ-2, addendum A).**

- **What the PRD and addendum require:**
  - OQ-2: "Validate against the publishing and rendering strategy *before the Architecture document is finalized*."
  - Addendum A: "The rendering and publishing strategy must report back how achievable it is and what it costs."
- **What the spine does:**
  - "NFR-PUB-1 stays provisional at about 1 minute" (AD-10), and the Deferred row "NFR-PUB-1 final value | SP-1; PRD adjustment if missed" defers to an MVP spike.
  - The chosen design adds latency at every step:
    - CI dispatch and queueing on a candidate GitHub Actions runner;
    - checkout and install;
    - a full Next.js static export;
    - upload;
    - marker observation with cache bypass;
    - a single FIFO lane, where one publication waits for earlier ones;
    - possible free-tier API cold starts (memlog L21, L29).
  - No per-step estimate is recorded. Memlog L84 shows the Owner accepted measurement-first, but the spine does not record that this departs from OQ-2's timing.
- **Fix:** add a desk estimate per step (best, typical, worst, with the lane-wait case) and a cost note (CI minutes per publish). State explicitly that OQ-2 closes at SP-1 by Owner decision. Promote "Conditional PRD: NFR-PUB-1 revision" to a tracked PRD handoff with a decision date.

**H4. The capacity rule (§6.1) and SM-C3 are not reconciled with the MVP scope the spine implies.**

- **What the PRD requires:**
  - Capacity rule step 1: "Simplify implementation depth and drop optional capabilities first."
  - Step 3: "If the scope is still unrealistic, raise the scheduling trade-off explicitly."
  - Guardrail: "About 10–15 hours a week". With a ~2-month target, that is roughly 85–130 hours. This figure is computed here from PRD numbers. It is a guess at magnitude, not an estimate.
- **What the spine puts in the MVP:**
  - The full publication core: lane, outbox, reconciler with O1/O2/O3, `needs_attention`, `repair`, `code_release`, contract versions N and N−1.
  - The 22-check SP-A3 and about 16 MVP gates.
  - PostgreSQL 17 + 18 CI.
  - SP-F4a.
  - MV-5. NFR-REL-4 places the restore test before Launch, not before MVP completion.
- **What the spine does about it:** it only says "MVP schedule (10–15 h/week, ~2-month target) | Not asserted before estimation". Memlog L180 records the Owner's "Scope honesty: the MVP is substantial". The spine does not carry that warning or name any step-1 simplification candidates. Examples:
  - drop the PG17 leg unless the chosen host forces PG17;
  - postpone N−1 contract materialization until the first code rollback is needed;
  - keep MV-5 at Launch, as the PRD allows;
  - make `repair` automation Owner-initiated only.
- **Fix:** add an explicit capacity-risk statement plus a ranked list of step-1 simplification candidates that do not touch security, accessibility or correctness. This lets Implementation Planning apply the rule rather than rediscover it.

### Medium

**M1. AD-9's conservative NDA gate contradicts FR-35 and is not a PRD handoff.**

- AD-9: "the checklist is required if the candidate *or the current live revision* is effectively sensitive."
- FR-35: "Personal and non-commercial content never triggers the checklist."
- The rule is defensible, because de-sensitizing is itself a disclosure decision (memlog L49, L57). But it changes product behaviour: the checklist appears when publishing a now-Personal candidate. Add a PRD-H6 clarification.

**M2. AD-19 knowingly deviates from FR-12 without a PRD handoff.**

- FR-12: "A URL without an explicit Locale serves the Visitor's remembered manual choice."
- AD-19: "Documented limitation: with JS disabled after a stored preference, locale-less URLs show English."
- The deviation is reasonable for static export, but it is a requirement change and must go through a PRD clarification, not a spine note. The L2 host-cookie alternative remains Deferred.

**M3. The NFR-REL-3 recovery-time target is not addressed.**

- PRD: "A recoverable failure is restored within 24 hours."
- AD-21 and the MV-5 / Launch drill gates check integrity and rebuild, but never record or assert restore duration.
- Add "drill records elapsed time; > 24 h fails" to MV-5 and the Launch restore drill.

**M4. AD-21's backup design conflicts with the PRD's preference for managed backups and its §7 non-goal, without a stated justification.**

- NFR-REL-3: "Managed infrastructure capabilities are preferred over custom backup systems."
- §7: "No custom … backup system."
- AD-21 specifies a scripted daily dump, a separate-account versioned bucket, the BK-INV deletion gate and a heartbeat. The reason is in the memlog only (L155: the free-tier PITR window is 6 h).
- State in AD-21 why provider capabilities alone are insufficient. Keep the job to managed primitives (pg_dump, bucket versioning and lifecycle).

**M5. NFR-SEC-2's metadata, structured-data and Open Graph rendering paths are not governed.**

- PRD: "including rich text, metadata, structured data and Media Asset attributes."
- AD-18 covers rich text only. JSON-LD serialized into a `<script>` (FR-41) and OG/meta values from content need an explicit escaping rule, for example "JSON-LD serialized with `<`/`>`/`&` escaping; no `dangerouslySetInnerHTML` outside one audited helper".

**M6. NFR-COMPAT-1 (MVP Must) has no governing rule.**

- The capability map assigns it to AD-2, AD-17 and AD-20, but none of these mentions browser support.
- Several spine mechanisms depend on browser behaviour:
  - `Sec-Fetch-Site` CSRF checks and `__Host-` cookies (AD-14);
  - the pre-paint theme script and early locale redirect (AD-17, AD-19);
  - WebP-only media (AD-16; justified only in `.working/media-round-1.md` L67).
- Add a browser/engine matrix to AD-20's Playwright gate (Chromium, Firefox and WebKit at minimum) and record WebP support as the basis for the AD-16 rule.

**M7. OQ-6 and capacity rule step 4 ("Validate Preview feasibility early") are not sequenced.**

- SP-6 appears only as "MVP permanent test", with no blocking scope. The approved early order (memlog L172, L179) also omits it.
- Preview is the Brief's "top technical risk". It renders the same `packages/public-ui` in a dynamic app while the public site is a static export (fonts via `next/font/local`, client islands, tokens).
- Give SP-6 a minimal early slice, such as one Project rendered in both apps with DOM parity, before the AD-24 builder is built out.

**M8. Architecture-owned open questions are never explicitly closed, and the OQ-1 departure from the addendum is unrecorded.**

- The spine never cites OQ-1..OQ-10. The answers are scattered:

  | Open question | Where the spine answers it |
  | --- | --- |
  | OQ-1 | AD-14 + SP-A3 |
  | OQ-2 | AD-10 + SP-1 |
  | OQ-3 | AD-17 + SP-F2 |
  | OQ-4 | AD-14, provisional |
  | OQ-5 | AD-16, provisional |
  | OQ-6 | AD-13/AD-24 + SP-6 |
  | OQ-10 | AD-12, AD-16, AD-17, AD-23 |

- Addendum A states "using a provider rather than building custom auth is the implied preference". AD-14 chooses an embedded framework (Better Auth) and explicitly rejects a hosted IdP. Memlog L100 records this as a departure, but the spine does not.
- Add a short "PRD open questions" table with status (resolved / provisional / gated) and the departure note.

### Low

- **L1.** AD-11 narrows what "Live" means: "'Live' means the production hostname serves the marker as observed from the API, not every CDN edge." FR-29 says "Live only once the change is actually available on the Public Site". This is a sensible definition (HTML carries revalidation headers), but it should be a PRD clarification, because it is what NFR-PUB-1 is measured against.
- **L2.** AD-9's MVP rule ("the backend rejects Publish of effectively NDA-sensitive or Commercial content (409)") narrows the MVP to Personal Projects. It is approved (memlog L180) and safe, but not listed as a PRD clarification.
- **L3.** AD-4 makes parent immutable after first Publish ("immutable after first Publish"). Only UX-H2 carries this. FR-11 does not forbid re-parenting, so add a PRD counterpart.
- **L4.** AD-4: "All Published Revisions are retained for the item's lifetime." For NDA content later redacted by a new revision, the only purge path is a full item Delete. Mention this in AD-9 and runbooks; it affects backups too.
- **L5.** The capability map claims coverage that has no rule behind it:
  - FR-39 → AD-17 (no motion rule; legitimately UX-owned);
  - FR-43 → AD-17 (statement storage, repo vs CMS, not decided);
  - FR-41 → AD-12/AD-19 (see H2, M5).
  Mark these "UX/content-owned" or add the rule.
- **L6.** FR-17 and FR-18 are implied by AD-6's "one shared availability function" but not stated. Say that the Translation Status Indicator and the publish warning evaluate the same function over W (counting Tier-1 required fields only).
- **L7.** FR-42 is only implied in two places. Staging `noindex` headers are implied by "`noindex` is never access control" (AD-12). "The primary domain is not used for staging" is not stated.
- **L8.** NFR-SEC-5 (ASVS 5.0 L1 before Launch; LR-5) is not mentioned anywhere in the spine, though `.working/auth-round-1.md` L203 plans an ASVS checklist from the MVP onward. HSTS (NFR-SEC-1) is not named either.
- **L9.** AD-20's gates are coarser than the PRD's severity policies:
  - "dependency audit" does not reflect NFR-SEC-4's policy that "critical, applicable issues block … low-confidence … reviewed rather than blocking";
  - "automated accessibility checks" does not state NFR-A11Y-2's "serious and critical violations block".
- **L10.** NFR-PUB-1 measurement says "p50 and p95" but not which percentile must meet ~1 min.
- **L11.** The SP-A3 check count is not traceable to the memlog: "SP-A3 Better Auth verification (22 checks)". The last memlog entry says "SP-A3 extended to 18 checks" (L123). The 22 checks exist only in `.working/auth-round-2.md` and `checkpoint.md`. Add a memlog entry.
- **L12.** Addendum A's "ADR to write: 'Why a custom CMS'" is not tracked in the spine. It appears in memlog L13 and L26 only. It is also LR-2 evidence material.
- **L13.** The out-of-scope NFRs are silently skipped rather than acknowledged:
  - NFR-PERF-2 (INP is conditional, no RUM);
  - NFR-PRIV-3 (no consent banner);
  - NFR-PRIV-4 (analytics evaluation, Could).
  One line each in the map would make the scope explicit.
- **L14.** NFR-REL-3 is an MVP Must, but AD-21 does not say the daily DB backup job and heartbeat run from the MVP. It only says "Media backups start at Launch" and "MVP: DB-only restore rehearsal".
- **L15.** FR-13 says the Language Switch never leads to a not-found page, and the Glossary says an item "can be reached under every Locale URL". AD-19 and AD-6 do not state that every live item is generated under both locale prefixes, with only `available_locales` in sitemaps and alternates.
- **L16.** FR-21 says the Owner can access the security event log through provider or infrastructure. `security_event` is stored, but no access path (a CLI query or runbook) is named.
- **L17.** The PRD-H1..H4 content is written into AD-4, AD-8 and AD-9 rule text with no inline handoff tag. Examples: "optional Owner-authored Project period", "Project Evidence Label is Commercial or Personal", "MVP slug is generated from the English title", "Public ADR numbers are global". It is correctly listed under Open Handoffs, but add "(PRD-Hn)" inline so a story writer reading one AD does not take it for an original requirement.

## Coverage table

Legend:

| Status | Meaning |
| --- | --- |
| **Gov** | Governed by an AD |
| **Gate** | Plus a Validation Gate |
| **Def** | Deferred with a revisit condition |
| **OOS** | Legitimately out of architecture scope (UX, content or process) |
| **Partial** | Governed, but a testable consequence has no rule (finding referenced) |
| **Gap** | No governing rule |

### Functional requirements

| Req | Milestone | Spine coverage | Status | Finding |
| --- | --- | --- | --- | --- |
| FR-1 Identity-first Homepage | Launch | AD-12 static export, AD-17 Server Components (text without JS); layout UX | Gov | — |
| FR-2 Persistent identity/nav | MVP basic / Launch | AD-12, AD-17; NFR-PE-1 by static HTML | Gov | — |
| FR-3 Contact in one interaction | Launch | Contact links in Profile content; link validation only in AD-20 PR gates | Partial | H1 |
| FR-4 Deep links, slug redirects | MVP Projects / Launch | AD-8 (`slug_registry` tombstones, per-release redirects, 404), PRD-H3 | Gov | L17 |
| FR-5 Experience + Employer Disclosure | Launch | AD-4 subtype; no Anonymized projection rule | Partial | H2 |
| FR-6 Skills, primary expertise | Launch | AD-4 Profile body, AD-8 `/profile/` | Gov | — |
| FR-7 Optional Education | Launch | AD-4 Profile body; empty-state UX | Gov | — |
| FR-8 Outcome-first pages | Launch | AD-7 PUB-REF-2, AD-24; ordering UX | Gov | — |
| FR-9 Case Study Class, Evidence Label | Launch | AD-4 governance snapshot, AD-9 own flag, PRD-H2 | Gov | L17 |
| FR-10 Public Evidence Links only | Launch | Not validated in the publication path | Partial | H1 |
| FR-11 Public ADRs | Launch | AD-4, AD-7 (live parent), AD-8 numbering, PRD-H4 | Gov | L17 |
| FR-12 Locale URLs, English default | MVP foundation / Launch | AD-19, SP-7; JS-disabled deviation | Partial + Gate | M2 |
| FR-13 Language Switch, remembered | MVP | AD-19, SP-7; storage Deferred (FE-3/PB-12) | Gov + Gate + Def | L15 |
| FR-14 Tier-2 inside UK UI | Launch | AD-19 `lang` per section, AD-24 builder | Gov | — |
| FR-15 English Fallback | MVP staging / Launch | AD-6 whole-item fallback, AD-24 | Gov | — |
| FR-16 Localized metadata/OG | Launch | AD-6 `available_locales`, AD-19, SP-5 | Gov + Gate | H2 |
| FR-17 Translation Status Indicator | Launch | Implied by AD-6 availability function | Partial | L6 |
| FR-18 Warning on incomplete Tier-1 | Launch | Implied by AD-6 ("rule change affects next Publish") | Partial | L6 |
| FR-19 Owner-only access | MVP | AD-15 (deny-by-default, 401 first), AD-13, AD-12 | Gov + Gate | H2 (Owner-only data) |
| FR-20 MFA sign-in | MVP | AD-14 password + TOTP, SP-A3 | Gov + Gate | M8 |
| FR-21 Brute-force, security log | MVP | AD-14 throttling, `security_event` 90 d | Gov + Gate | L16 |
| FR-22 Session expiry, sign-out | MVP | AD-14 24 h / 30 min, revocation | Gov + Gate | — |
| FR-23 Safe recovery | MVP | AD-14 backup codes, restricted recovery, break-glass drill | Gov + Gate | — |
| FR-24 Structured Content Types | MVP Project / Launch | AD-4, AD-6, AD-18, PRD-H1 | Gov + Gate (SP-F4a) | L17 |
| FR-25 Save, unsaved, conflicts | MVP | AD-5 (`If-Match`, 412, no silent LWW) | Gov | — |
| FR-26 Validation, accessible errors | MVP | AD-5 (422 problem docs), AD-6 required metadata; a11y UX | Gov | — |
| FR-27 Expiry during editing | MVP | AD-5 retry with original `If-Match`, AD-14 in-place re-auth | Gov | — |
| FR-28 Real-component Preview | MVP minimal / Launch | AD-13, AD-24, SP-6 | Gov + Gate | M7 |
| FR-29 Publish feedback | MVP | AD-10, AD-11, AD-12; SP-1, SP-3, SP-8 | Gov + Gate | H3, L1 |
| FR-30 Pending Changes | MVP | AD-4 working copy W, AD-5 Save during Publishing | Gov | — |
| FR-31 Unpublish + dependency protection | MVP-cuttable / Launch | AD-4, AD-7, AD-10 `unpublish` op; MVP cut Deferred | Gov + Def | — |
| FR-32 Delete with safeguards | MVP-cuttable / Launch | AD-4, AD-7 RESTRICT, AD-8 tombstones | Gov + Def | — |
| FR-33 Media Assets | Launch | AD-16, AD-21; SP-M1..M3 | Gov + Gate | — |
| FR-34 Understandable after gaps | Launch | AD-4 (state vs operation status); copy and confirmations UX | Gov / OOS | — |
| FR-35 Mark NDA-Sensitive | Launch | AD-9 own/effective sensitivity, PRD-H2 | Gov | M1 |
| FR-36 NDA checklist | Launch | AD-9 gate, versioned definitions (AD-6), UX-H1 | Gov | M1 |
| FR-37 Confirmation record | Launch | AD-9 per-revision confirmation, PRD-H5 | Gov | — |
| FR-38 Theme selection | Launch (MVP tokens) | AD-17 pre-paint script, SP-F3 | Gov + Gate | — |
| FR-39 Motion safety | Launch | UX-owned; map points to AD-17 without a rule | OOS | L5 |
| FR-40 Discoverability, sitemap | Launch | AD-12 `force-static` sitemap/robots, AD-6 `available_locales`, AD-13 CMS noindex | Gov | — |
| FR-41 Person structured data | Launch | Map says AD-12/AD-19; no rule | Partial | H2, M5, L5 |
| FR-42 Restricted staging | MVP | AD-12 H-ISO-3, AD-20 staging protection | Gov + Gate (SP-2) | L7 |
| FR-43 Accessibility statement | Launch (Should) | Content/UX; map says AD-17 without a rule | OOS | L5 |

FR totals (43): 34 governed (Gov, including Gov/OOS FR-34), 7 partial (FR-3, 5, 10, 12, 17, 18, 41), 2 out of scope (FR-39, FR-43), 0 gaps, 0 silently dropped.

### Non-functional requirements

| Req | Milestone | Spine coverage | Status | Finding |
| --- | --- | --- | --- | --- |
| NFR-PERF-1 LCP/CLS/TBT | MVP measure / Launch gate | AD-17 pinned Lighthouse and lab profile, repeated runs; AD-20 Launch regression | Gov + Gate (SP-F2) | — |
| NFR-PERF-2 INP (conditional) | not a gate | Not mentioned | OOS | L13 |
| NFR-PERF-3 No CMS code on public | MVP | AD-2 import lint, AD-20 bundle composition check | Gov | — |
| NFR-PERF-4 JS budget | Launch | AD-17 measurement-first; Deferred "JS budget number / SP-F2" | Def + Gate | — |
| NFR-PE-1 Progressive enhancement | Launch (MVP principle) | AD-12 static HTML, AD-17 Server Components and leaf islands | Gov | — |
| NFR-PE-2 Responsive | Launch | UX, test plan | OOS | — |
| NFR-PUB-1 ≤ 1 min | MVP [VALIDATE] | AD-10 metric, SP-1; Deferred final value | Gov + Gate + Def | H3, L10 |
| NFR-REL-1 Pages survive backend down | MVP | AD-1 drill, AD-12, SP-8 | Gov + Gate | — |
| NFR-REL-2 No SLA | — | AD-23 | Gov | — |
| NFR-REL-3 Daily backup, 24 h RPO/RTO | MVP | AD-21 (RPO yes; RTO no; custom job unjustified) | Partial | M3, M4, L14 |
| NFR-REL-4 Restore test | before Launch | AD-21, Launch restore drill (plus MV-5 in MVP) | Gov + Gate | H4 (MV-5 scope) |
| NFR-OPS-1 External monitor | Launch | AD-22 | Gov | — |
| NFR-COMPAT-1 Browsers | MVP | No rule | Gap | M6 |
| NFR-COMPAT-2 320 px reflow | — | UX | OOS | — |
| NFR-A11Y-1 WCAG 2.2 AA | MVP baseline / Launch | AD-17 ("never traded"), AD-20 checks; design UX | Gov | — |
| NFR-A11Y-2 Automated a11y in CI | MVP | AD-20 PR gates only; not on publication deployments | Partial | H1, L9 |
| NFR-A11Y-3 Manual AT verification | before Launch | Process (LR-5) | OOS | — |
| NFR-SEC-1 HTTPS, HSTS, headers | MVP | AD-12 host headers, AD-17 CSP, AD-23 host gate, SP-F1 | Gov + Gate | L8 |
| NFR-SEC-2 XSS on all paths | MVP | AD-18 rich text, AD-16 media; metadata and JSON-LD not covered | Partial | M5 |
| NFR-SEC-3 Secrets | MVP | AD-22, AD-15 (no long-lived CI secret) | Gov + Gate (SP-9) | — |
| NFR-SEC-4 Dependency scanning | MVP | AD-20 dependency audit, secret scan | Gov | L9 |
| NFR-SEC-5 ASVS 5.0 L1 | Launch | Not mentioned | Gap (process) | L8 |
| NFR-CI-1 Deployment gates | MVP | AD-20 for code; publication lane unspecified | Partial | H1 |
| NFR-CI-2 Link + perf regression | Launch | AD-20 "Launch adds…" for PRs only | Partial | H1 |
| NFR-PRIV-1 No trackers | Launch | AD-17 self-hosted fonts; AD-22 error tracking optional | Gov | — |
| NFR-PRIV-2 Minimal client storage | MVP | AD-17; storage mechanism Deferred | Gov + Def | — |
| NFR-PRIV-3 No unnecessary consent banner | — | Implied | OOS | L13 |
| NFR-PRIV-4 Analytics evaluation | Could | — | OOS | L13 |

NFR totals (28): 15 governed (including deferred-with-revisit), 5 partial, 2 gaps (COMPAT-1, SEC-5), 6 out of scope.

### Launch Readiness

| Req | Spine coverage | Status | Finding |
| --- | --- | --- | --- |
| LR-1 Tier-1 complete, no fallback on launch content | AD-6 availability (content task, checked via FR-17) | Gov | L6 |
| LR-2 Deep Case Study, public GitHub | Deferred "Repository visibility … Before Launch (LR-2)"; AD-22 history audit | Gov + Def | L12 |
| LR-3 Singletons published, link validation, no placeholders | Link validation only in PR CI | Partial | H1 |
| LR-4 NDA checklist on all sensitive content | AD-9 ("LR-4 Overview listing stays as a defensive consistency check") | Gov | — |
| LR-5 A11Y-3, SEC-5, REL-4, OPS-1, PERF-1 | Restore drill, AD-22 monitor, SP-F2 / AD-20; ASVS missing | Partial | L8 |

### Open questions assigned to Architecture

| OQ | Resolution in spine | Status | Finding |
| --- | --- | --- | --- |
| OQ-1 MFA in MVP | AD-14 password + TOTP via Better Auth, conditional on SP-A3; MVP | Resolved, gated | M8 (addendum departure unrecorded) |
| OQ-2 Publish ≤ 1 min | AD-10 provisional, SP-1 | Deferred past finalization, contrary to OQ-2 | H3 |
| OQ-3 JS budget + lab profile | AD-17, SP-F2; budget gates at Launch | Deferred with revisit (before NFR-CI-2 gate) | — |
| OQ-4 Security parameters | AD-14 provisional values, recovery factor = backup codes, 90-day retention | Resolved, provisional | — |
| OQ-5 Media limits | AD-16 JPEG/PNG/WebP, 10 MB, 40 MP, provisional; SP-M1/M2 | Resolved, provisional (before FR-33 stories) | — |
| OQ-6 Preview feasibility | AD-13, AD-24, SP-6 | Resolved by design; validation not sequenced early | M7 |
| OQ-10 Platform choices | Rendering AD-12; media AD-16; tokens AD-17; hosting and cost AD-23 + Deferred providers | Resolved / deferred to SP-H1 | — |

### §6 milestone rules

| Rule | Spine coverage | Status | Finding |
| --- | --- | --- | --- |
| Never-cut: secure auth with MFA | AD-14, AD-15, SP-A3 (MVP) | Gov | — |
| Never-cut: real API + DB | AD-1, AD-3 | Gov | — |
| Never-cut: Project persisted | AD-4 ("MVP implements the Project spine only") | Gov | — |
| Never-cut: Draft + Publish with feedback | AD-10, AD-11 | Gov | H3 |
| Never-cut: Projects on deployed site | AD-8, AD-12 | Gov | — |
| Never-cut: minimal Preview | AD-13 | Gov | M7 |
| Never-cut: deployment + CI/CD | AD-20 | Gov | H1 |
| Foundations: locale routing, switch, fallback | AD-19, AD-6, SP-7 | Gov | M2 |
| Foundations: theme tokens, no toggle | AD-17 (Dark-only MVP) | Gov | — |
| Essential lifecycle incl. Pending Changes | AD-4, AD-5 | Gov | — |
| MVP baseline (FR-27, FR-2, FR-13, REL-1, REL-3, PERF-1/3, SEC-1..4, COMPAT-1) | All except COMPAT-1 | Partial | M6, L14 |
| MVP cuttable: Unpublish/Delete | Deferred + AD-4 backend rejection + AD-10 op kind | Gov + Def | — |
| Not in MVP: Homepage CMS | AD-4 Project only (static Homepage implied) | Gov | — |
| Capacity rule 1 (simplify first) | No simplification candidates named | Gap | H4 |
| Capacity rule 2 (never compromise security, a11y, correctness) | "Mandatory security and reliability checks are never waived" | Gov | — |
| Capacity rule 3 (raise trade-off) | Deferred "MVP schedule … Implementation Planning critical-path estimate" | Def | H4 |
| Capacity rule 4 (Preview early) | SP-6 not sequenced | Partial | M7 |

### Coverage statistics

| Group | Total | Governed / deferred | Partial | Gap | Out of scope |
| --- | --- | --- | --- | --- | --- |
| FR | 43 | 34 | 7 | 0 | 2 |
| NFR | 28 | 15 | 5 | 2 | 6 |
| LR | 5 | 3 | 2 | 0 | 0 |
| OQ (Architecture) | 7 | 6 (3 resolved, 3 provisional/deferred) | 0 | 1 (OQ-2 timing) | 0 |
| §6 rules | 17 | 13 | 2 | 1 | 0 (plus 1 Def) |

No MVP/Launch misplacements were found that contradict the PRD. The spine places the following in the MVP although the PRD does not require them there; all are user-approved (memlog L180, L181, L183):

- MV-5 restore rehearsal;
- SP-F4a;
- the NDA backend block.

They count toward H4, not as misplacements.

## Recommended edits (ordered)

1. AD-10/AD-12: define the publication Verify step per milestone (a11y scan, link validation at Launch, failure semantics) (H1).
2. AD-24: add a public-field projection rule and a release-scan test for Anonymized employer names and Owner-only fields (H2).
3. AD-10 + Open Handoffs: add a per-step NFR-PUB-1 desk estimate and CI cost, record the OQ-2 deferral as an Owner decision, and make the conditional NFR-PUB-1 change a tracked PRD handoff (H3).
4. Add a capacity-risk note with step-1 simplification candidates (H4).
5. Open Handoffs: add PRD-H6 (AD-9 live-or-candidate gate), PRD-H7 (FR-12 no-JS limitation), PRD-H8 (Live definition), PRD-H9 (MVP NDA publish block), PRD-H10 (parent immutability) (M1, M2, L1–L3).
6. AD-21: add a restore-duration assertion and the managed-vs-custom justification (M3, M4).
7. AD-18 or AD-17: add an escaping rule for metadata and JSON-LD (M5). AD-20: add a browser-engine matrix and severity thresholds (M6, L9).
8. Validation Gates: add an early SP-6 slice (M7). Add a PRD open-question resolution table (M8).
