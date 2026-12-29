---
type: epic
title: "Production is provisioned and every Launch gate is ready to run"
parent: initiative-portfolio-cms
covers: [R35, R45, R46, R47, R49, R55, R56, R58, R65, R67, R68]
after: []
refined: true
risk: high
---

# Production is provisioned and every Launch gate is ready to run

## Description

Production on the staging providers with a custom domain and manual approval, an uptime monitor, and the Launch checks: performance and link gates, ASVS 5.0 L1 self-assessment, provider-account MFA, Git-history audit, the manual accessibility pass, the accessibility statement and the Launch restore drill.

## Outcome

Production is provisioned and every Launch gate is ready to run.

## Done when

- The Owner approved the production environment (V1-style production host check); performance and link gates run in CI; the Launch restore drill (DB + media) is documented within 24 h; the external monitor alerts; ASVS 5.0 L1 documented; provider-account inventory, privacy inventory and Git-history audit complete; accessibility statement drafted.
- Staging is decommissioned on recorded evidence, with the Owner's approval of the inventory (19.4).
- R47 (INP) handled as conditional and parked.

## Boundaries

- Not here: the final gate runs against real content (epic 20's sign-off story).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-20, AD-21, AD-22, AD-23; Validation Gates Launch rows

## Notes

- Decision: 2026-12-28, Owner (drill of 19.3). Production's purge does not reach the copies that Cloudflare Pages keeps, so withdrawn content can stay public for a while after an Unpublish. That is accepted as a known limitation, not a Launch blocker, provided that the emergency takedown works, and the drill showed that it does. Had it failed, that would be a Launch blocker. It replaces the rule that both have to pass. Evidence: `docs/staging-checklist.md`, "Removal drill".
- For 19.3 (2026-12-24, from the 500s investigation, `../../deferred-work.md`):
  - `deploy-site` waits 180 s before it deletes superseded deployments and purges the custom domain (AD-12). The drill must measure what stays reachable during that time.
  - The emergency takedown stays a manual procedure and does not go through this wait: the runbook closes the domain first. (Changed 2026-12-28: deleting and purging by hand reaches no old copy, so the runbook leaves both to the run.)
  - Count only a 404 (or Access's refusal, where Access is the measure) as unreachable, never a 500, and check from more than one network.
  - A deleted deployment's own address may keep answering for a while (community reports, unverified). Check it, and keep Access on every per-deployment address.
- For 19.3 (2026-12-24, Owner, from the staging trial of 12.1, `docs/staging-checklist.md` "Verified removal"):
  - Verify the production cache purge explicitly. On staging, which has none, the API's check in Frankfurt found all 24 addresses gone while Cloudflare Kyiv still served every one of them from its cache. In production: open the addresses from at least two locations, withdraw the item, and show that the plain addresses answer 404 in each of them after the purge.
  - Consider renaming "Removed — verified" to "Removal check passed", which says better what one check from one place covers. Decide with the drill's result; it changes the contracts label, the CMS texts and EXPERIENCE.md.
- Decision: 2026-12-26, Owner. Production is the only permanent cloud environment after Launch and depends on nothing of staging. All existing accounts are reused, the separate backup account included. CI runs the release image before it can be approved, in place of staging. Staging goes in 19.4, before the sign-off 20.2, on evidence and not after a fixed wait. The details are in the plan of 19.1.
- Waits on epic-media because: media backups for the full restore drill.
- Waits on epic-nda-publishing because: the NDA flows for ASVS and FR-34 review.
- Waits on epic-design-system-themes because: the final design for performance and a11y verification.
- Waits on epic-bilingual-discoverable because: the SEO and localization surface.
- Gates: V1-style production host check (production part); Launch restore drill; Launch security gate (none has run; see architecture Validation Gates).
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification C; REPLAN by Sofia). The SP-H1 production part becomes a V1-style production host check; a production candidate that cannot restrict old deployment URLs or remove sensitive content is rejected, not engineered around.
- Finished 2026-12-29, closed with the merge of 19.4's second pull request. All four stories are complete: 19.1 (`dcd825c`), 19.2 (`45b2740`, `8b6c0b5`), 19.3 (`f8ba8ac`) and 19.4 (`e4c6802` and that merge). The evidence is in `docs/staging-checklist.md`. Each requirement:
  - *R35:* every state, status and destructive action is explained and confirmed, reviewed against the PRD's table (19.2). SM-5, the Owner's own judgement after real use, comes with the real content.
  - *R45:* the accessibility statement is public in both Locales, with its known issues (19.2).
  - *R46:* all six kinds of page meet LCP, CLS and TBT in both Themes and Locales on production (19.2). Measured again with the real content at the sign-off (20.2).
  - *R47:* parked: there is no field data.
  - *R49:* 160,835 B of JavaScript per page, a gate of every release (19.2).
  - *R55:* the restore drill of the database and the images, with a rebuilt site, took about 12 minutes (19.2).
  - *R56:* the uptime check e-mails the Owner; proved on 2026-12-27 and again on 2026-12-29 without staging.
  - *R58:* automated checks on three engines, the keyboard and VoiceOver (19.2). **Open:** NVDA, in 20.2.
  - *R65:* `docs/security-asvs-l1.md`, no gap open (19.2).
  - *R67:* internal links and the JavaScript budget are gates; external links and page speed are checked by hand (Owner, 2026-12-28).
  - *R68:* `docs/privacy.md`: no cookie, no other host, no analytics (19.2).
  - *Staging:* removed on evidence and on the Owner's dated approval; `docs/operations.md`, "What exists", lists what remains.
  - *Follow-up, holding nothing back:* the end of the removal drill's restrictions, not before 2027-01-05.
