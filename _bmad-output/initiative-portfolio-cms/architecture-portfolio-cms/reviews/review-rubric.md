# Rubric Walker Review: Portfolio CMS Architecture Spine

- Spine: `_bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md` (altitude: initiative, status: draft)
- Authority: `.memlog.md` (186 entries), with the approved `.working/*` rounds used only to trace rules the memlog summarizes
- Checklist: `.claude/skills/bmad-architecture/references/reviewer-gate.md` (good-spine checklist)
- Deterministic pass: `lint_spine.py` returned `ok: true`, 0 findings
- Date: 2026-11-06

## Verdict

The spine is not ready to finalize. Its structure is strong: it is lint-clean, every stack version matches the memlog, FR-1..FR-43 are fully mapped, and the operational envelope is decided. But 7 high findings remain. Two ADs are marked Approved although they contain coach-only or spike-conditional calls. Two cross-unit contradictions are unresolved. Three operational paths (code_release enqueue, host credentials, backup job credentials) have no owner or identity. One explicit UX request for an Architecture input (Save-time validation) gets no answer.

Severity counts: critical 0, high 7, medium 9, low 14.

## What passes

- **Lint:** no placeholders, duplicate IDs, missing Binds/Prevents/Rule or unpinned versions.
- **Stack fidelity:** all 21 rows match memlog `(version)` entries (L33, L34, L42, L99, L141): Next 16.4.5, React 19.3.1, Fastify 5.12.8, Kysely 0.29.8, kysely-codegen 0.20.0, Zod 4.6.7, pnpm 12.18.0, Vitest 5.1.0, Playwright 1.65.0, Testcontainers 12.2.1, PG 18.6, better-auth 1.7.18, sharp 0.35.5, file-type 22.3.0, @tiptap/core 3.33.0, react-aria-components 1.22.1, otpauth, simplewebauthn, argon2. TS 6.0.x is correctly justified by the typescript-eslint peer range (L42). The unverified Sass compiler is disclosed.
- **Coverage:** the capability map covers every FR-1..FR-43 and every NFR family named in `binds`.
- **Operational envelope:** environments (AD-20), provider strategy and cost (AD-23 plus Deferred), operations, secrets and monitoring (AD-22), and backups (AD-21) are all decided or deferred with a revisit condition. No dimension is left silent.
- **Conditional ADs:** AD-10, 11, 12, 14..19 carry explicit gate IDs, and every gate appears in Validation Gates with "On failure" behaviour.
- **Diagrams:** all four mermaid blocks parse by inspection (flowchart, flowchart TB with subgraphs, sequenceDiagram, erDiagram) and convey real structure. The dependency diagram doubles as the AD-2 rule.
- **Deferred:** most items are genuinely single-unit or evidence-gated. The exception is noted in M3.
- **Handoffs:** PRD-H1..H5 and UX-H1..H5 match memlog L61, L70, L81, L96 and L185 exactly.

## AD status vs memlog

| AD | Spine status | Memlog basis | Assessment |
| --- | --- | --- | --- |
| AD-1 | Approved | L27 (approved *with condition*: operational feasibility), L76 (PB-2 amendment), L75 (PB-1 static export = **preferred direction, subject to spike**) | **Overstated.** See H2 |
| AD-2 | Approved | L76, L153 | OK |
| AD-3 | Approved | L40, L159, L165, L173 | OK (kysely-codegen was "candidate", see L8) |
| AD-4 | Approved | L45, L46, L50, L51, L54, L68, L69, L182; details traced to approved `.working/data-model-round-2.md` and `mvp-launch-mapping-round-1.md` | OK |
| AD-5 | Approved | L48, L52, L81, L90 (L90 explicitly leaves the 412 mechanism unresolved) | Contains an unresolved contradiction. See H3 |
| AD-6 | Approved | L47, L53 | OK |
| AD-7 | Approved | L55, L63, L65 | OK |
| AD-8 | Approved | L56, L66, L149 | OK |
| AD-9 | Approved | L57, L67, L180 user-approved; **L92 (PENDING at request, void before exposure, "exposed, not Live" audit) is `decision by coach`, never user-approved** | **Overstated.** See H1 |
| AD-10 | Approved-conditional | L80, L95, L163, L175 user; L164 and L176 coach, approved only via event L186 | OK, see L1 |
| AD-11 | Approved-conditional | L88 user; **L89 evidence rules are `decision by coach`, no approval entry** | See M1 |
| AD-12 | Approved-conditional | L75, L83, L91, L92 | OK |
| AD-13 | Approved | L82 | OK |
| AD-14 | Approved-conditional | L114..L129 | OK, with Argon2id caveat (L13) |
| AD-15 | Approved-conditional | L105, PB-10/PB-11 | OK, but a policy gap exists (H4) |
| AD-16 | Approved-conditional | L130..L139, L131 coach (consistent with L136) | OK |
| AD-17 | Approved-conditional | L143..L153 | Wording conflict on CMS theme (M6) |
| AD-18 | Approved-conditional | L152, L181 | OK |
| AD-19 | Approved-conditional | L94, L148 | OK |
| AD-20 | Approved | L157, L162, L163 | OK, but enqueue path gap (H4) |
| AD-21 | Approved | L166, L177 user; L167 and L178 coach, approved via event L186 | OK, see L1 |
| AD-22 | Approved | L168, L169, L97, PB-10 | OK, but host-credential contradiction (H5) |
| AD-23 | Approved | L21, L22, L158, L160, L170, L173, L174 | OK |
| AD-24 | Approved | L60, L164, L176 | OK |

## High findings

### H1. AD-9 is marked Approved but rests on a coach-only mechanism that changes an approved rule

- **Where:** AD-9, Rule bullet "Confirmations are stored PENDING at request … voids them … 'exposed, not Live' audit record".
- **Problem:** this comes from memlog L92, `(decision by coach) [PB-10 exposure boundary]`. No later `(decision by user)` entry approves it. The PB-10 user approval (L91) covers security requirements and S2 as a candidate, not the NDA confirmation timing. It also modifies the user-approved DM-12 (L57: "confirmation written only at confirmed Live") into "written at request as PENDING, effective at Live". That may well be the right design, but the spine presents it as approved.
- **Fix:** either obtain and log Owner approval of L92, or mark AD-9 "Approved-conditional (pending Owner approval of the exposure-boundary/PENDING mechanism)". Reconcile the wording with DM-12.

### H2. AD-1 is Approved but presents a spike-conditional call as settled

- **Where:** AD-1 Rule bullets "`apps/site` (statically exported public Next.js app)" and "NFR-REL-1 is proven by a drill".
- **Problem:** the original AD-1 approval (L27) carries "Condition: operational feasibility and cost validated in the stack, publishing and hosting steps". Static export is PB-1, approved only as "PREFERRED DIRECTION, subject to early feasibility spike" (L75), and the hosting step closed with providers conditional on SP-H1 (L171). AD-12 is correctly conditional on SP-2/SP-3/SP-H1, but AD-1, the root AD every unit binds to, states the static deployable as final.
- **Fix:** mark AD-1 "Approved-conditional (gate: SP-2, SP-8, SP-H1)" for the static-delivery bullet, or split it: the unit and ownership shape is Approved, while static delivery is conditional and cross-referenced to AD-12.

### H3. AD-5 and AD-11 contradict each other on `edit_version` at the Live transaction

- **Where:** AD-5 "`content_item.edit_version` increments on every item mutation" and "Finalization must not cause a spurious 412 for an editor left open during Publishing". AD-11 says the Live transaction "moves the live pointer … clears W only if no Save occurred after the request".
- **Problem:** the Live transaction mutates `content_item` (live pointer, W columns). Under AD-5's literal rule it bumps `edit_version`, and an open editor's next Save then receives a spurious 412. Memlog L90 records this exact tension as "Implementation detail to resolve consistently with DM-7", and it was never resolved. The API implementer and the CMS editor implementer can choose incompatibly: bump and expect a re-fetch, or don't bump and expect a W re-create on Save.
- **Fix:** add one rule that fixes it, for example: "`edit_version` increments only on Owner-initiated mutations of W or governance; system transitions (Live transaction, publication status) never change it", or define a separate `lifecycle_version`. Also state how "no Save occurred after the request" is detected (compare with the `edit_version` captured on the publication row, per `.working/publishing-round-1.md` §9).

### H4. Nothing defines who may enqueue a `code_release`, so the operation has no authorization path

- **Where:** AD-20 "Main: … deploy cms → enqueue `code_release` → smoke tests". AD-15 "Every endpoint declares exactly one policy: `public`, `owner` … or `executor` (operation-scoped)". AD-10 "Code changes … reach the public site only through a `code_release` operation".
- **Problem:** the CI deploy pipeline must call the API to create a `code_release` operation. `owner` requires a TOTP-verified human session. `executor` is scoped to an existing operation's lease. `public` is clearly wrong. Under AD-15, no policy permits the pipeline's call. The CI author and the API author will invent incompatible answers: a long-lived secret (forbidden by AD-15), an Owner click, or an unscoped OIDC policy.
- **Fix:** decide one of these: (a) a fourth policy `deployer` (OIDC from the main-branch deploy workflow and production environment, allowed only to create `code_release` for a commit reachable from the protected branch); (b) `code_release` is Owner-initiated in the CMS after the deploy; (c) the executor policy is extended with a pre-operation scope. Log it, then update AD-15, AD-20 and the containers diagram. See also M8.

### H5. Host credentials and superseded-release purge have no owner, and the spine's own rules conflict

- **Where:** AD-11 "O2 host control-plane assignment … O3 marker". The sequence diagram shows `API->>HOST: read marker … and control plane` and `API->>HOST: purge superseded release`. AD-22 says "the deploy token is an environment secret available only to the publish workflow on the protected branch". AD-12 says S2 includes "purge superseded releases".
- **Problem:** the diagram has the API reading the host control plane (O2) and deleting releases, both of which need host API credentials. AD-22 confines the only host credential to CI, and its secret inventory lists no API-held host credential. AD-12 does not say who purges. The executor implementer, the reconciler implementer and the secrets inventory will diverge. If the purge silently goes unowned, it breaks H-ISO-2, a security requirement.
- **Fix:** add a rule naming the purge owner: either the executor in a follow-up op-scoped step after Live, or the API with a separate read-and-delete-scoped host token. Add that credential (or "none; O2 unavailable to the API") to the AD-22 inventory. Align the sequence diagram with the rule.

### H6. Credential-ownership absolutes are contradicted by the backup job, migrations and break-glass, and the backup job has no runtime

- **Where:** AD-1 "`apps/api` is the sole owner of the database". AD-16 "only the API holds storage credentials". AD-21 "Each run: DB dump first, then masters sync" and "Primary physical deletion … requires … the object verified in the media backup". AD-3 "Migrations … run as a separate controlled deploy step". The source tree places `src/cli/` (break-glass) under `apps/api`.
- **Problem:** the backup job needs DB read access, primary-storage read access and backup-bucket write access. The migration step needs DDL credentials. The deletion gate needs someone (presumably the API) to read the backup bucket to verify key and hash. None of these is reconciled with the "sole owner" and "only the API" rules. Where the backup job runs is unstated: it is not in the deployables list, AD-1 forbids additional services, and AD-21 rejects scheduled CI as the only *monitor* but says nothing about the job's runtime. Two implementers following AD-16 literally cannot build AD-21.
- **Fix:** restate the absolutes as "`apps/api` is the sole *application* owner; named operational jobs (migration step, backup job, break-glass CLI) hold least-privilege credentials listed in AD-22". Decide or explicitly defer (with revisit at SP-H1) where the backup job runs. State which unit verifies backup presence, and with which read-only backup credential.

### H7. Save-time versus Publish-time validation is undecided, although UX explicitly asked Architecture for it

- **Where:** AD-4 "editorial content lives in versioned JSONB bodies validated by Zod at the API write boundary". AD-18 "Zod schema … enforced server-side". Nothing else covers it.
- **Problem:** EXPERIENCE.md L341 says "Whether a given format error blocks persistence is an Architecture input". The PRD requires "Save may accept an incomplete Draft" (FR-26, L450) and "missing English required fields always block Publish". The memlog lists this as a UX handoff (L17), but no decision entry exists. Without a rule, the `packages/contracts` author will write one strict schema (required fields required), and the CMS editor will expect partial saves. That is a guaranteed cross-unit divergence on the first story.
- **Fix:** add a rule, for example to AD-6: "Two validation tiers in `packages/contracts`. *Save schema* = structural validity (types, rich-text tree, URL/slug *format*, reference shape); required-ness is never checked. *Publish schema* = Save schema plus required Tier-1 English fields, completeness and governance. Format errors {block | do not block} Save." The block/keep choice for format errors needs the Owner.

## Medium findings

- **M1 (AD-11).** The evidence rules (roll forward needs O2 = X and O3 = X; Failed needs O2 ≠ X after the propagation bound; automatic repair only with control-plane evidence) come from L89 `(decision by coach)` with no approval entry. AD-11's status lists only spike gates. Add "pending Owner approval of evidence rules" or log the approval.
- **M2 (AD-10).** The status set is labelled "(illustrative)". The CMS (Publishing…, Publish failed, needs_attention per UX-H5), the API reconciler and the executor callbacks all depend on this enum, so it is a cross-unit contract. Fix the enum and its terminal and non-terminal classification now. Add states later via expand.
- **M3 (Deferred: locale/theme preference storage).** Deferring "cookie vs localStorage" to "implementation of FE-3 / PB-12 scripts" can let two units diverge: the MVP locale switcher (writer), the head script (reader) and the Launch theme switch. Fix the mechanism and key names now, or at least bind them to one shared module in `packages/public-ui` that both scripts must use.
- **M4 (AD-14).** Where throttle and rate-limit state is stored is undecided. Better Auth supports `memory | database | secondary` (memlog L112). With scale-to-zero or restart-prone free-tier hosting (AD-23), memory counters reset and the 10-per-15-min and 5-per-hour thresholds become bypassable. Decide "database" (or durable) storage, or name it as an SP-A3 check.
- **M5 (AD-3).** The migration runner and ledger are neither decided nor deferred. Kysely's Migrator expects TS migrations, while the rule says hand-written `.sql`. Better Auth's generated SQL must land in the same ledger, and the CI matrix (PG 17/18) and the deploy step both invoke it. Decide the tool or add a Deferred row with a revisit condition (memlog L34 verified kysely-ctl 0.22.0 but it was never chosen).
- **M6 (AD-17).** "MVP public site and CMS are Dark-only; Light + switch at Launch" reads as if the CMS gets Light at Launch. The UX spines (memlog L16) say the CMS is Dark-only at **both** milestones. Reword: "CMS Dark-only at all milestones; public site Dark-only at MVP, Light + switch at Launch".
- **M7 (capability map, Validation Gates).** NFR-SEC-5 (OWASP ASVS 5.0 L1 verified before Launch, a LR-5 item) has no AD and no gate. The map lumps NFR-SEC-1..5 into ADs, none of which mention ASVS. Add a Launch gate row, or name the AD that owns the ASVS evidence.
- **M8 (AD-10, AD-22).** `code_release` commit provenance is unconstrained, and the executor runs `next build` on the checked-out frozen ref in a job that holds the deploy token. On GitHub, any SHA in the fork network is fetchable from the parent repo, and the repo may become public (L97). Add these rules: a `code_release` commit must be reachable from the protected branch (verified by the API at request and by the executor at checkout), and the deploy token is exposed only to the upload step, never to the build step.
- **M9 (whole spine).** Rationale and detail bloat: 680 lines / 69 KB for a build substrate. Examples:
  - AD-14 (16 bullets, down to throttle numbers and TOTP digits).
  - The SP-A3 gate row enumerates 22 checks, which belongs in a test plan.
  - AD-4 content-model specifics (Project period, Evidence board rows) restate PRD/UX handoffs.
  - Disclaimers that are rationale, not rules: AD-12 "noindex is never access control. No claim of revoking…", AD-24 "Shared code alone is not proof…", AD-17 "Accessibility and interaction quality are never traded for a KB number", AD-14 "the 20-hour WCAG exception is never used to justify…".

  Move these to the learning explainer or the memlog, and link the SP-A3 detail to `.working/auth-round-2.md`.

## Low findings

- **L1 (AD-10, AD-21).** Coach mechanisms L176 (freeze at dequeue, N/N−1) and L178 (BK-INV, 37-day expiry) are approved only through event L186 ("Hosting mechanisms 1-4 approved"), not a `(decision by user)` entry. Append explicit decision lines so the audit trail is uniform.
- **L2 (containers diagram).** `bjob -->|encrypted dump| pg` points the wrong way semantically (the job reads the database). The masters read edge `bjob --> obj` is missing. There is no edge for the CI deploy pipeline calling the API (code_release enqueue, H4), and no migration step.
- **L3 (ER diagram).** `framework_session ||--|| session_security_context` should be `||--o|`, because a missing context is a modelled state (fails closed).
- **L4 (Stack).** The `pg` driver (8.23.1, verified at L34) is required by Kysely but not listed. How Fastify validates against Zod (fastify-type-provider-zod 7.0.0 verified, never decided) is open, so routes may diverge between JSON Schema and Zod.
- **L5 (Consistency Conventions).** The conventions don't cover ID type (bigint vs UUIDv4), `timestamptz`, or TS-side casing (Kysely CamelCasePlugin and kysely-codegen camelCase vs snake_case in TS).
- **L6 (AD-13).** Preview render-failure behaviour (UX OQ-6, memlog L17) is not addressed.
- **L7 (capability map).** Analytics (NFR-PRIV-3/4, "Could") is neither deferred nor excluded. HSTS (NFR-SEC-1) is not named in the header rules (AD-12, AD-17).
- **L8 (AD-3).** The rule binds kysely-codegen, but memlog L40 calls it a "candidate". Either mark it a candidate or log the lock.
- **L9 (AD-15).** "validates … that the run holds the operation's lease, then issues" reads as circular. The sequence diagram shows the lease being acquired during the exchange. State "acquires or validates the lease during the exchange".
- **L10 (AD-16).** RESTRICT covers working, candidate and live references only. Retained historical revisions (AD-4) may reference deleted assets. That is acceptable because repair and restore use the live set, but state it so nobody adds history-revision restrictions later.
- **L11 (fidelity).** The brainstorm public-site priority order, binding via PRD OQ-10 (memlog L13: fast load, then SEO and a11y, then reliable publishing, then cost, then no live-backend dependency), is not carried as a tie-break rule for the level below.
- **L12 (Deferred: hosting).** HO-2's "distinguish Cloudflare Pages from Workers Static Assets" (L158) is missing from the hosting Deferred row and the SP-H1 description.
- **L13 (AD-14).** The "Argon2id candidate" comes from the rejected AU-1 option C (`.working/auth-round-1.md` L180) and was never re-decided under Better Auth, whose default is scrypt (L112). Replacing it adds security-sensitive hook code. Log an explicit decision, or keep the framework default subject to SP-A2.
- **L14 (AD-14).** AM-4's required exposure analysis (DB-only vs DB plus key compromise for reversible backup codes, L128) is not recorded as a gate check or a doc deliverable.

## Suggested triage

| Finding | Action |
| --- | --- |
| H1, H2, M1, L1, L8, L13 | Owner decision or status relabel, plus memlog append. No design work |
| H3, H5, H6 | Autofix candidates once the Owner picks between the two stated options. Small rule additions |
| H4, M8 | Discuss: new policy or Owner-initiated release. Affects AD-15, AD-20, AD-10 |
| H7 | Discuss with the Owner (format-error blocking); the tier split itself can be autofixed |
| M2, M3, M4, M5, M6, M7 | Autofix or add a Deferred row with a revisit condition |
| M9 | Polish pass after the fixes land; move the text to the explainer |
| L2–L7, L9–L12, L14 | Autofix |
