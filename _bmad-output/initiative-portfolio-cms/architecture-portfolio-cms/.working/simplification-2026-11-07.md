# Owner-approved simplification decisions (2026-11-07): single source for the BMAD Updates

Initiative folder: _bmad-output/initiative-portfolio-cms/.
Every decision below was approved by the Owner on 2026-11-07, and updates to the finalized documents are authorized. Record the decisions dated 2026-11-07 "by the Owner". Do not reopen anything not listed here. Do not commit. Do not install anything. Preserve the original rationale in the decision history (memlogs, Owner Decisions section, superseded notes), but remove obsolete mechanisms from the *active* rules.

## Unchanged (do not touch)
- Monorepo: apps/site, apps/cms, apps/api, packages/public-ui, packages/contracts.
- Stack: Next.js site and CMS, Fastify API as sole DB owner, PostgreSQL/Kysely, Zod contracts.
- Static public site independent of the API/DB at view time (NFR-REL-1).
- One render-model builder in apps/api; Preview through public-ui.
- Better Auth 1.7.18 with MFA, the security context and gate, CSRF, sessions, throttling (AD-14/AD-15 auth rules unchanged).
- Design system, SCSS Modules, a11y, i18n, SEO, product scope (MVP/Launch), MVP backend NDA/Commercial block, conservative Launch NDA gate (PRD-H7 unchanged).
- AD-1 (unit shape), AD-2, AD-3, AD-6, AD-14, AD-16, AD-17, AD-18, AD-19.

## A. Publication: replaces AD-10 and AD-11
- **State.**
  - `site_state` singleton: `content_version` (desired, bigint), `db_epoch` (random, regenerated on every DB restore), `auto_rebuild_enabled`.
  - `content_item.live_content_version`.
  - A `site_build` log (requested at, version, commit, CI run id, result). It is a log, not a state machine.
- **Publish** is one PostgreSQL transaction:
  - `If-Match` on (`db_epoch`, `edit_version`); publish readiness (422); MVP NDA/Commercial block (409);
  - write the immutable `published_revision` from the Working Copy;
  - move the live pointer and live references; assign the slug at first publish (no pending rows);
  - clear the Working Copy; increment `edit_version` and `content_version`; set `live_content_version`.
  - No candidate, lane, lease, fencing or operation state machine.
- **Rebuild triggers** all run one workflow, `site-sync`, and duplicates are harmless:
  - the API dispatches right after commit (dispatch failure is logged);
  - a lazy check on CMS activity re-dispatches if production is behind desired and nothing was attempted in the last 10 min;
  - an hourly scheduled run.
- **`site-sync`** runs in one GitHub concurrency group (best-effort serialization only):
  - **Decide:** read the desired version and export schema version via the read-only export credential; read the current production deployment's metadata from the host deployment API (authoritative; never a cached `version.json`). If in sync → heartbeat "in sync" and exit. If `auto_rebuild_enabled` is false → stop and alert. If the last 3 runs for the same version and commit failed → skip and alert.
  - **Build job** (no deploy or DB credential): fetch the export (live set only, public allowlist projection, one snapshot transaction, with its version); Zod-validate; static export plus `version.json`; gates (axe, internal links, Anonymized-name and Owner-only-marker scan). Upload the artifact only after the scan, 1-day retention.
  - **Deploy job** (host credential only): upload without promoting where the host supports it; check immediately before promotion that production's content version ≤ ours and production's commit is an ancestor of, or equal to, ours; promote with the host's atomic, non-partial production deploy; verify after promotion and alert on mismatch.
  - **Clean up:** protect or remove superseded deployments through normal host configuration; purge removed paths.
- **Residual risk (record it explicitly):** a race between the check and the promotion when the host has no conditional promotion. Accepted for a single Owner. Mitigations: best-effort serialization, the version and ancestry checks, the deploy credential held only by CI, post-promotion detection, correction on the next run. **Never claim a strict non-regression guarantee** unless the host enforces it. No CAS pointer system, distributed locks, fencing or extra orchestration.
- **CMS visibility** is derived, not stored:
  - "Live" when production's observed version ≥ the item's `live_content_version`;
  - "Published, updating public site";
  - "Not confirmed" when production is unreadable (never shown as failed);
  - "Public site update failed" with the reason and "Retry now" (an idempotent rebuild needing no content input).
- **Catch-up parameters:** hourly scheduled check plus the lazy check; at most 3 automatic retries per unchanged version and commit; external alert after 2 h of unresolved divergence (dead-man heartbeat); Owner-triggered Retry.
- **Pushes to main:** deploy api, then cms, then `site-sync` (the site job runs only if the API deploy succeeded, so export and site share a commit).
- **Export credential:** read-only, `export` policy only (live public projection). It cannot read drafts, Owner data, auth data or secrets. Stored hashed in the API; held as a CI environment secret; rotated; masked in logs; build job only. Build jobs get no deploy or DB credential.
- **Artifacts:** short retention, only after the public-safety scan, with repository access restrictions.

## B. Code rollback: replaces E2 and the AD-24 rollback window
- No CMS rollback UI, rollback window, contract-support window or code_release operations.
- Conventional rollback: `git revert` and redeploy; API image redeployed by previous digest; host-level promotion of an older site deployment only if no removal or redaction happened since (otherwise revert and rebuild).
- Expand/contract migrations keep previous versions compatible (AD-3 unchanged).
- The site build validates the export schema version; a mismatch fails safely and the old site keeps serving.

## C. Validation gates (rewrite the gates table)
- **V1 Host capabilities** (2 candidates, progressive elimination; ~12 h cap):
  - atomic or non-partial production deploy; secure staging; protected historical/per-deployment URLs; a reliable way to identify the active version (deployment metadata);
  - standard rollback; practical manual emergency access restriction or takedown;
  - HSTS/CSP/noindex headers (absorbs SP-F1); per-locale 404; managed PostgreSQL backup window; inactivity policies; acceptable cost.
  - **A candidate that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around.**
- **V2 Publish→visible, ordering and failure** (~10 h): ≥ 20 runs p50/p95 (closes OQ-2, PRD-H6); lost-dispatch catch-up; duplicate and delayed runs; forced build failure; old-run re-run refused by the check; unreadable version → "Not confirmed"; Unpublish purge→404 on public and historical URLs; emergency takedown timing.
- **V3** SP-A1 proxy trust + SP-A2 hash cost (~4 h).
- **SP-A3 reduced to the AU-1 go/no-go** (~12 h): A3-1..A3-4, A3-20, plus A3-21 (TOTP replay) and A3-22 (backup-code concurrency), the checks whose failure reopens decisions. All other SP-A3 checks become epic 7's permanent product regression suite (story 7.11), which must pass before epic 7 counts as verified and before any Better Auth version change. No security check is removed; the duplication is.
- SP-F4a, SP-F3 and SP-F2 unchanged.
- **Removed:** SP-3, SP-4 (it becomes a story mitigation), SP-8, SP-9 (its checklist moves into the workflow story), the separate SP-H1 bake-off (the host decision record stays, Owner-approved), SP-M3's dependence on the lane (SP-M1/M2 Launch unchanged). SP-5, SP-6 and SP-7 unchanged (permanent tests). MV-5 and the Launch restore drill kept.

## D. Content lifecycle and concurrency (amends AD-4, AD-5, AD-7, AD-8, AD-9)
- **Owner-facing states:** Draft, Published, Published with Pending Changes. Unpublished exists only where Unpublish ships (epic 12 MVP-cuttable; Launch Must).
- **ETag** = (`db_epoch`, `edit_version`). `edit_version` increments in **every** transaction that changes an item: Save, Publish, Discard, Unpublish, republish, parent change, Delete.
  - A stale ETag gives 412 with a reason: `saved_elsewhere | published | discarded | unpublished`. Missing `If-Match` gives 428.
  - `working_generation` and the `working_copy_replaced` mechanism are removed (E1 superseded).
- **Discard:** with `If-Match`, deletes the Working Copy and its working references; the live revision is byte-identical.
- **Reference slots:** working and live only (RI-2 removed; RI-4 runs in the Publish transaction).
- **Delete guard (D7 simplified):** refused while references need the item; no in-flight operation concept.
- **NDA (Launch):** a confirmation is bound to the exact immutable published revision and checklist version, recorded at Publish as an authorization. First public visibility is recorded separately. A rebuild retry of the same revision needs no new confirmation; any new revision needs one. LR-4 counts only visible revisions (PRD-H5 superseded).

## E. Unpublish and emergency takedown
- **Unpublish transaction:** state Unpublished; live pointer cleared; `content_version` incremented; a removal record lists every public path (both locales, old slugs).
- `site-sync` deploys without those paths and purges them.
- **Verification from outside, cache-bypassing:** 404 on every public path, and historical deployment URLs protected or removed.
- **CMS states:** "Removal requested — still publicly reachable" → "Removed — verified (date)" → "Removal failed — act now" after a 30-minute deadline, with an external alert.
- **Emergency takedown** is a non-cuttable, documented **manual** procedure in epic 9 using normal host capabilities: restrict access or block paths in the host dashboard; purge; verify externally; protect historical URLs; repair and rebuild; lift the restriction after normal removal is verified. No custom edge routing, automated DNS failover or cleanup infrastructure. Drilled on staging before MVP completion. Residual exposure beyond our infrastructure is stated, not hidden.

## F. Backups: amends AD-21
- Provider-managed PostgreSQL backups or PITR with verified recovery capability, meeting NFR-REL-3 (≤ 24 h loss, restore within 24 h).
- Plus a lightweight scheduled encrypted `pg_dump` to independent storage, with an external heartbeat alert, and an offline-escrowed key.
- No manifests, backup policy endpoint, deletion gates or custom orchestration.
- **Post-restore:** regenerate `db_epoch`, revoke sessions, set `auto_rebuild_enabled` false until the Owner reviews a diff of the restored live set against the deployed site.
- MV-5 rehearsal (MVP) and the Launch restore drill kept; nothing counts as verified before testing.
- **Media (Launch):** object versioning with retention ≥ DB backup retention, instead of the 72-hour deletion gate.

## G. MVP never-cut floors (restated)
- MFA + server-side authorization; CSRF; public availability without the API; backups + independent alerting; MVP NDA/Commercial block: **unchanged**.
- "Candidate and historical isolation" → **public-only builds + historical deployment protection**.
- "Lane, reconciler and recovery semantics" → **durable publication**: transactional publish; durable catch-up with capped retry and alert; best-effort non-regressing promotion with detection; honest visibility status; verified removal; manual emergency takedown.

## H. PRD amendments (one bmad-prd Update)
- **FR-29.** Publish records the saved content as a new immutable published revision and clears Pending Changes in one step. The public site updates afterwards. The CMS shows Live only once the public site serves the version, and shows the update pending until then. On a failed or delayed update the public site keeps the previous version, the revision is kept, the CMS states the failure and the automatic retry, and Retry never requires re-entering content.
- **FR-31.** Removal is visible after deployment and verification. The CMS separates removal requested from removal verified (404 on public and historical URLs). A failed removal raises an alert and points to the documented emergency takedown.
- **FR-37.** Authorization is bound to the exact immutable revision and checklist version; public visibility is recorded separately; a rebuild retry of the same revision needs no new confirmation; a new revision needs a new one; a revision that never became visible is never reported as published evidence.
- **Content State Transitions:** Publish and Unpublish rows match.
- **NFR-REL-3 note:** managed backups + independent dump; targets unchanged.
- **Incorporate the compatible pending handoffs:**
  - PRD-H1 optional Project period and Work sort;
  - PRD-H2 Project Evidence Label Commercial/Personal, Commercial ⇒ NDA-sensitive and locked;
  - PRD-H3 MVP slug from the English title at first Publish, then frozen;
  - PRD-H4 global Public ADR number, gaps allowed;
  - PRD-H8 no-JS stored Ukrainian preference falls back to English;
  - PRD-H9 Better Auth inside the API, conditional on the AU-1 gate;
  - PRD-H5 superseded by the FR-37 wording.
- **Not now:** PRD-H6 (lands with V2's result) and PRD-H7 (Launch, needs exact wording approval).

## I. UX amendments (one bmad-ux Update)
- **Replace UX-H5 and UX-H7** with the visibility states (Live / updating / not confirmed / failed + Retry), the removal states (requested / verified / failed + takedown guidance) and authorized-vs-visible for NDA (Launch). No queue, repair or rollback screens.
- **UX-H4** reduced to the removal status; no Publishing blocking matrix.
- **UX-H9:** one 412 with a reason; keep local edits; never auto-retry; explicit Owner choice.
- **D5:** "CMS commit differs from site commit" notice.
- **Also land the still-pending compatible handoffs:** UX-H6 (auth surfaces), UX-H8 (Preview failure, Save-time validation, Launch upload states), UX-H2 (parent selector before first publication), UX-H3 (authored-only evidence rows), UX-H1 (NDA "items become sensitive" block).
- DESIGN.md visuals unchanged except UX-H3.

## J. Proportionality (Owner budget goal: whole project incl. Launch ideally 300–400 h; not a commitment, never a reason to falsify estimates)
- Risk-based testing: security, data-integrity and publication stories get full negative tests; UI components get concise observable criteria.
- Conditional PostgreSQL 17 CI (approved simplify-first).
- Full three-engine Playwright on public pages and critical CMS flows only.
- Independent second review only for high-risk security and data stories.
- Lightweight teach-back notes.
- No enterprise process; merge tiny stories; prefer deployable increments.
- Report the largest cost drivers and legitimate alternatives instead of shrinking numbers.
