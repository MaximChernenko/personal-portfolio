---
id: 1
type: spike
title: "V1: which candidate host stack has every required host capability?"
parent: epic-publishing-hosting-validation
covers: [R1]
after: [1.1]
refined: true
hitl: true
risk: high
gate_status: pending
---

# V1: which candidate host stack has every required host capability?

## Description

**Question.** Which of the two candidate host stacks meets every V1 host requirement, so that publication, removal and staging protection can rely on normal host capabilities instead of custom infrastructure?

**Hypothesis.** At least one of stack A (Cloudflare static + Cloud Run + Neon + R2) and stack B (Netlify + Render paid + Neon + R2) offers an atomic production deploy, authenticated staging including per-deployment URLs, protected or removable historical deployment URLs, the active deployment's version in deployment metadata, standard rollback, a practical manual way to restrict access or take content down, HSTS/CSP/noindex headers with a workable CSP delivery for Next.js static export, per-locale 404 routing, a managed PostgreSQL backup window meeting NFR-REL-3, acceptable inactivity policies and an acceptable cost.

**Who waits.** V2 (2.2) runs only on a candidate that passed; the host decision record (2.11); epic 4 (staging provisioning and headers); SP-F3 (6.3) for the CSP option; epic 9's deploy job and preflight; epic 11's managed-backup configuration. Adapted on 2026-11-07 from SP-2 (release isolation), which V1 now includes; it also absorbs SP-F1 (CSP delivery).

**Where the answer goes.** `_bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-host-capabilities.md`, then the host decision record (2.11), the epic's Notes and, where an AD is confirmed or reopened, the initiative Notes as a dated Decision.

## Approach

**Timebox:** 12 h of Owner effort (Claude Code assisted) for both candidates together. Reaching it without an answer is recorded as a result and brought to the Owner.

**Prerequisites:**

- The Owner creates free-tier accounts for stacks A and B with phishing-resistant MFA and usage limits configured where offered (hitl).
- Story 1.1's apps/site static-export skeleton, so the CSP checks run against real Next.js inline scripts, plus throwaway minimal theme and locale head scripts.
- A throwaway fixture site with every output type: HTML, an RSC payload file, a media variant, an OG image, hashed JS/CSS, sitemap, robots, `version.json`, and a localized 404 page per locale.

**Experiment (progressive elimination: the rejection criteria first, cheapest first):**

1. Deploy release R1 to production, then R2. Record every URL the host exposes for each deployment (production, per-deployment, preview, branch, hash URLs). Request R1's per-deployment URL unauthenticated after R2 is live: it must be protectable by genuine authentication or removable through normal host configuration (API, CLI or dashboard). If neither is possible, reject the candidate and stop its experiments.
2. Remove a page and a media file in R3, purge, and request the removed paths at the public hostname and the historical URLs. Then restrict access to one path, and to the whole site, through the host dashboard (manual emergency takedown) and time it. If sensitive content cannot be removed or restricted in practice, reject the candidate.
3. Check the production deploy is atomic or non-partial: request pages during a promotion and confirm no mix of R2 and R3 files is served.
4. Read the active deployment's identity (content version and commit from build metadata) from the host deployment API. Confirm it is authoritative without a cached `version.json`.
5. Roll back to the previous deployment with the host's standard mechanism and record what it changes.
6. Put staging behind genuine authentication covering every per-deployment URL; send `noindex`; set HSTS and the security headers; compare the CSP delivery options (per-page hash CSP in headers, early meta CSP, externalized bootstrap scripts) against the real Next.js inline scripts and the head scripts. Never fall back automatically to `unsafe-inline`.
7. Configure per-locale 404 routing (`/en/` and `/uk/`) and request unknown paths in both locales.
8. Record the managed PostgreSQL backup or PITR window and retention offered on the plan, and whether a restore into a scratch branch or instance is possible (NFR-REL-3: at most 24 h loss, restore within 24 h).
9. Record the inactivity policies (suspension, expiry, deletion), credential and token expiry, runtime version gates (Node security-supported LTS 24 or later, PostgreSQL 17 or later), provider-terms fit, and expected and plausible worst-case monthly cost.

**Rules:**

- **A candidate that cannot safely restrict old deployment URLs or remove sensitive content is rejected, not engineered around** (AD-12, AD-23). No custom edge routing, private release store or cleanup infrastructure is built to compensate.
- The requirements are proportionate: each is checked with the smallest test that proves it on the real host; weighted scoring (latency, cost, lock-in, operations effort) happens only among candidates that pass every requirement, in the host decision record.
- Evidence is curated and content-free: no secrets, tokens, account or project identifiers, private hostnames or raw CI logs; redact before writing (AD-22).
- Spike code lives outside the product units (a throwaway `spikes/` folder or a scratch repository) and is deleted or archived after the verdict unless the Owner decides to promote it through review and tests.
- Free-tier accounts only, with usage limits configured where offered (AD-23 P0).
- If the timebox is reached without conclusive evidence: record the result as inconclusive (or failed), name the remaining uncertainty and its impact, and present options to the Owner; never mark the gate passed and never extend the timebox automatically (Owner Decision 2026-11-07).
- Verification class: criteria 1–4 are an external real-provider gate (the evidence record names each candidate's environment, the date and the observations); criteria 5–6 are a documented manual check (the Owner's dated verdict note).
- Status: `refined: true` means this plan and its criteria are Owner-approved (re-approved 2026-11-07); it never means the experiment ran, the gate passed or the assumption is verified. Evidence status: **not run, gate pending**.

## Acceptance Criteria

1. **Each candidate has a pass/fail result for every V1 requirement, backed by the requests made and the responses observed**
   Verify: `evidence/v1-host-capabilities.md`, one table per candidate
2. **A candidate that failed the historical-URL restriction or the content-removal check is recorded as rejected, with no workaround proposed**
   Verify: same file, elimination section
3. **The CSP delivery options are compared against real Next.js inline scripts and the head scripts, and one option is recommended or the limitation is presented for approval**
   Verify: same file, CSP table
4. **The managed backup window, inactivity policies, runtime versions and expected and worst-case monthly cost are recorded per passing candidate**
   Verify: same file, operations and cost table
5. **The verdict names which candidates continue to V2 and the host decision record, and the Owner has read it**
   Verify: same file, verdict section with the Owner's dated note
6. **Pass/fail is stated against the criteria above, and "implemented" is never reported as "verified"**
   Verify: the verdict section, read and dated by the Owner

## References

- parent — _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/epic-publishing-hosting-validation.md, Requirements R1
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, Validation Gates V1; AD-12 (host requirements, cache policy); AD-17 (CSP); AD-21 (managed backups); AD-23; Deferred (hosting shortlist, CSP delivery mechanism)
- decision — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/.working/simplification-2026-11-07.md, §C

## Notes

- On failure: a rejected candidate is replaced by the next one (VPS fallback per the Owner's 2026-11-07 decision); if no candidate passes, AD-23 is reopened. A CSP limitation is presented for approval; `unsafe-inline` is never automatic (Validation Gates V1).
- Check beyond the criteria (high risk): re-request one historical URL from a different network (mobile hotspot) to rule out a cached local result.
- Human step: the Owner creates the accounts, performs the dashboard takedown, reviews the evidence and dates the verdict.
- Can explain it: the Owner writes a short teach-back of what the result means for publication, removal and staging protection.
- Decision: 2026-11-07, Owner (Simplification C). Adapted from SP-2, absorbing SP-F1; previous SP-2 plan superseded.
