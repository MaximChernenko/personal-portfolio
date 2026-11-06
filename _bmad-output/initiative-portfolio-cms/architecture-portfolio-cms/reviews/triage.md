---
title: "Finalize triage — reviewer gate findings"
date: 2026-11-06
sources: review-reconcile-brief.md, review-reconcile-prd.md, review-reconcile-ux.md, review-rubric.md, review-verification.md, review-adversarial.md, review-security.md, plus the distiller's 11 ambiguity notes
---

# Finalize triage

There are three dispositions:

- **A — Apply now.** The finding corrects an error, closes a seam inside an approved principle, or tightens a security rule the Owner already required. Any *new mechanism* is tagged in the spine as `Provisional (pending Owner confirmation)` until confirmed.
- **D — Owner decision.** It changes product or UX behaviour, scope or capacity, or an approved decision's wording.
- **H — New tracked handoff.** PRD/UX documents are never edited during Architecture.

## A — Apply now (source in brackets)

| # | Fix | AD |
|---|---|---|
| A1 | **Status honesty:** AD-1's static-export clause → Approved-conditional (SP-1/SP-2). Coach-only mechanisms marked `Provisional (pending Owner confirmation)`: PB-9 evidence rules (AD-11), exposure boundary and pending/void/"exposed, not Live" NDA records (AD-9), per-asset keys and orphan sweep (AD-16), FE-2 mechanism (AD-17), freeze-at-dequeue release identity (AD-10), BK-INV (AD-21) [rubric H1/H2, distiller #1] | 1, 9, 10, 11, 16, 17, 21 |
| A2 | **One owner of `publication.status`:** fixed status enum in contracts; a single compare-and-set transition function keyed on `lease_epoch`; the executor only *reports events*; after `promoting`, only reconciler evidence can fail an operation [adversarial C1] | 10, 11, 15 |
| A3 | **Contract support window:** the API must materialize the contract versions of `site_live_code_ref` and of every unfinished `code_release`; a deploy-pipeline check blocks an API deploy that would drop one (replaces the bare "N and N-1") [adversarial C2] | 24, 20 |
| A4 | **Repair can always run:** a repair operation may bypass the FIFO queue (at most one at a time), started by the Owner or with control-plane evidence; its Live transaction resolves every `needs_attention` operation as failed, keeping exposure and NDA audit records [adversarial C3] | 10, 11 |
| A5 | **One `effectiveSensitivity()`:** a recursive function in the API domain used by every gate, list and badge; persisted values are audit-only [adversarial C4] | 9 |
| A6 | **`edit_version` semantics:** versions the *editable working copy* only; Publish requests and Live transactions never bump it; the working copy is cleared at Live only if `edit_version` equals the value captured at request. Resolves the DM-7 vs "no spurious 412" conflict. **Amends DM-7's wording**, so it is listed in D1 for confirmation [adversarial H1, rubric H3, distiller #2] | 5, 11 |
| A7 | **Slug and ADR number fixed in the Publish request transaction** as a pending `slug_registry` row, made permanent at promote-intent and released on failure; never written into the working copy [adversarial H2] | 8, 10 |
| A8 | **Unpublish decides the working copy's fate in its own Live transaction** (a Save during Unpublishing is not lost) [adversarial H3] | 4 |
| A9 | **`release` route policy:** CI OIDC; commit taken from the token's `sha` claim and required to be an ancestor of the protected branch; post-deploy smoke tests unauthenticated only [adversarial H6, rubric H4, security H7] | 15, 20 |
| A10 | **Typed `RouteRef`/`MediaRef`** in render models, resolved by an addressing context (public release paths vs Owner-only Preview routes) in `public-ui` [adversarial H5] | 24, 13, 16 |
| A11 | **Split host credentials:** `host-observe` (API, read-only, for O2) and `host-deploy` (CI deploy job only); purge of superseded releases runs as a CI job dispatched through the outbox; inventory updated [adversarial H7, rubric H5] | 12, 22 |
| A12 | **One master-deletion gate:** a `media_deletion` record; every physical deletion (outbox *and* orphan sweep) passes the same function, which checks the 72 h grace, backup presence and the 26 h freshness gate [adversarial H8] | 16, 21 |
| A13 | **Named database roles:** "the API is the sole *application* database owner". Migrations, the backup reader and break-glass use separate, named, least-privilege roles. The backup job reports manifests to the API via a `backup` policy, so the API never needs backup-bucket access [rubric H6] | 1, 3, 21 |
| A14 | **MFA cannot be bypassed during bootstrap or break-glass:** restore the approved AU-10 **single-use, CLI-issued enrolment token** (a password alone can't open enrolment); the 2FA-disable endpoint is blocked in every context (factor replacement = re-enrolment inside recovery); break-glass revokes all sessions and backup codes [security H1] | 14 |
| A15 | **TOTP brute-force ceiling:** progressive 2FA lockout (framework `accountLockout` configured) plus a persisted daily cap (≤ 50 TOTP failures/day, provisional); "password right, second factor wrong" raises a security event and an **external alert**; the two-step password oracle is recorded as a known FR-20 property [security H2] | 14 |
| A16 | **CDN and cache exposure:** a cache policy per output type; on Unpublish or redaction, removed paths are purged; the operation is Live only after removed paths return 404 at the environment's public hostname; SP-2/SP-3 extended to cover media, RSC payloads and OG images [security H3] | 12, 16 |
| A17 | **Restore safety:** after a restore the lane starts **closed**; all sessions are revoked; the Owner reviews a diff of the restored live set before the first republish; an unknown marker → `needs_attention`, never auto-repair [security H4] | 21, 11 |
| A18 | **Dump protection:** database dumps are versioned or object-locked; the backup credential cannot delete, overwrite or change lifecycle; dumps are checksummed [security H5] | 21 |
| A19 | **CI supply chain:** separate build and deploy jobs (the deploy token never coexists with dependency code); actions pinned by SHA; no `pull_request_target`; OIDC claims checked by immutable IDs; the marker includes the manifest digest; a foreign marker → `needs_attention` + alert [security H6] | 10, 15, 22 |
| A20 | **Provider-account inventory:** GitHub, hosts, database, storage, backup, DNS/registrar, monitor; phishing-resistant MFA, offline recovery codes, registrar lock; Launch-gate check [security H8] | 22 |
| A21 | **Publication-time quality gates:** every release built by the lane runs in the runner: structural checks, an automated accessibility baseline on affected pages, an internal-link check (MVP); evidence/external link validation (NFR-CI-2, Launch). Latency impact measured in SP-1 [PRD H1] | 12, 20 |
| A22 | **Public projection:** the render-model builder uses an explicit allowlist projection; Owner-only fields and Anonymized employer names never enter render models, bundles, metadata or JSON-LD; tested [PRD H2] | 24, 9 |
| A23 | **Rendering-safety rules:** JSON-LD/metadata serialization escapes (`</script>`, control characters); NFR-COMPAT-1 via a browserslist target + engine coverage in Playwright; ASVS L1 home = AD-22 Launch gate [PRD medium] | 17, 22 |
| A24 | **Verification corrections:** Starter row (`create-next-app` with no Tailwind, no Cache Components, explicit AGENTS.md choice, telemetry off in CI); font delivery shape (full-coverage files per weight, or multi-call, proven in SP-F3); kysely-codegen = candidate + CI regeneration check on PG 17/18 + fallback (hand-written types); Better Auth: SP-A3 against the exact pinned version, re-run on upgrade, 1.7.18 defaults noted; the Cache Components revisit coupled to the CMS CSP choice; TypeScript 6.0.3; Neon PG18 noted [verification 1–5] | Stack, 3, 14, 17 |
| A25 | **Bursty-use gate:** SP-H1 pass/fail adds provider inactivity policies, credential/token expiry, and dependency drift between bursts (automated update PRs) [brief H4] | 23 |
| A26 | **Wording fixes:** "production hostname" → "the environment's public hostname" (the MVP is staging-only); CMS stays Dark at both milestones (UX); canonical to `/en/` is a `<link rel=canonical>`, never a host redirect; localized not-found pages per locale; `tokens.json` divergences that change visuals require a UX handoff; auth accessibility floor (no CAPTCHA, paste, autocomplete, username kept, retry time, expired code) carried into AD-14; UX-H4 timing fixed (the in-flight matrix is MVP; only "Unpublishing…" depends on Unpublish) [brief/UX mediums] | 14, 17, 19 |
| A27 | **Process conventions** (handoffs to Implementation Planning): teach-back "can explain it" note in the Definition of Done for architecturally significant stories; a contribution log for LR-2's honest BMAD/Claude Code account (no commit trailers, per CLAUDE.md); curated public evidence published deliberately, never raw CI logs [brief H1, mediums] | Conventions |
| A28 | **Drills check NFR-REL-3's 24 h restore target**; a short rationale in the memlog for the custom dump job (provider PITR window too short for 30-day retention) [PRD medium] | 21 |

## D — Owner decisions needed

| # | Decision | Recommendation |
|---|---|---|
| D1 | **Confirm the coach mechanisms** now marked Provisional: PB-9 evidence rules (O1–O3); exposure boundary + pending/void/"exposed, not Live" NDA records; per-asset media keys + orphan sweep (24 h grace); FE-2 token mechanism; freeze-at-dequeue release identity; BK-INV; **and the A6 amendment to DM-7** | Confirm all; each closes a seam you asked for |
| D2 | **Capacity levers.** Floors (never cut): MFA + security context + CSRF + isolation; lane + write-ahead + reconciler; NFR-REL-1; daily backup + heartbeat; NDA backend block. **Simplify-first candidates for the MVP:** (a) PG 17 CI job only if SP-H1 keeps PG 17 as a candidate; (b) O2 observation only where the host offers it; (c) Preview parity = DOM equality + one visual snapshot for Project (full suite at Launch); (d) repair Owner-triggered only; (e) MV-5 timeboxed; (f) Unpublish/Delete per the PRD cut rule | Approve the floors and the candidate list; Implementation Planning applies them only if the estimate demands |
| D3 | **OQ-2 timing.** The PRD asks to validate NFR-PUB-1 "before the Architecture document is finalized", which is impossible without SP-1 | Finalize with OQ-2 explicitly open and gated by SP-1; track as **PRD-H6** |
| D4 | **FR-35 vs the conservative NDA gate.** DM-12 (approved) requires the checklist when the *current live* revision is sensitive, even if the new one is Personal. FR-35 says Personal content "never triggers the checklist" | Keep the conservative gate (safer) and raise **PRD-H7** to clarify FR-35; or align with FR-35 and drop the conservative clause |
| D5 | **Preview parity while code is pending.** `apps/cms` (with newer `public-ui`) deploys before the site `code_release` reaches Live, so Preview can briefly show newer UI than the live site | Enqueue the `code_release` immediately after the CMS deploy; while `site_live_code_ref` ≠ the CMS build ref, the Preview bar states it; via **UX-H6** |
| D6 | **Save-time vs Publish-time validation tiers** (EXPERIENCE.md asks Architecture) | Two schema tiers in contracts: a *draft* schema (shape, types, formats, lengths, URL syntax; every field optional) enforced on Save with field errors (content kept in the editor); a *publish* schema (required fields, cross-field rules, references, NDA/locale gates) enforced on Publish |
| D7 | **Delete as a lane operation?** | No: Delete (Draft/Unpublished only) changes nothing public, so it's a guarded database operation, blocked while any operation for the item is in flight |
| D8 | **Re-authentication via backup code during editing** (FR-27): it yields `recovery`, which can't Save | In-place re-authentication accepts TOTP only; a backup code starts the recovery flow; editor content stays in memory, and Save is retried after a fresh TOTP sign-in |

## H — New tracked handoffs (need Owner approval to add)

| # | Handoff | Needed by |
|---|---|---|
| UX-H6 | Auth surfaces: TOTP enrolment (bootstrap, enrolment token), backup-code view and regeneration, step-up re-authentication, session list / sign out everywhere, restricted recovery ending in a fresh sign-in, the re-authentication dialog (replacing the banner path), Preview code-version note (D5) | **MVP** (enrolment and recovery are FR-23 MVP) |
| UX-H7 | Extends UX-H5: "Publish failed" copy when exposure occurred ("The live site was briefly updated and has been restored"); MVP 409 copy for blocked NDA-sensitive/Commercial Publish; lane-level status (queued, closed by `needs_attention`) | **MVP** |
| UX-H8 | Preview render-failure state; media upload progress/failure; Save-time format-error display per D6 | Preview failure + format errors: MVP; media: Launch |
| PRD-H6 | OQ-2 / NFR-PUB-1 validated by the early spike, not before Architecture finalization (D3) | MVP |
| PRD-H7 | FR-35 clarification for the conservative NDA gate (D4) | Launch |
| PRD-H8 | FR-12: with JavaScript disabled, a stored Ukrainian preference falls back to English (approved limitation, PB-12) | MVP |
| PRD-H9 | Record that auth uses a framework in our API rather than a hosted provider (the addendum's implied preference), with the reasons | Informational |
