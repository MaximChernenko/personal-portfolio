---
type: epic
title: "Restricted staging environment and delivery pipeline"
parent: initiative-portfolio-cms
covers: [R44, R61, R63, R66]
after: [epic-publishing-hosting-validation]
refined: true
risk: high
status: done
---

# Restricted staging environment and delivery pipeline

## Description

A usable staging environment (Simplification 2): the API image, which also serves the static CMS, is deployed by digest through the main pipeline after an expand-only migration, on a host chosen in 4.1 by deploying to it. The static site reaches staging only through `deploy-site` (9.15); its stable hostname is public and noindex, with Cloudflare Access on `version.json` and every per-deployment and alias hostname (FR-42 as revised 2026-12-19).

## Outcome

Every later story is deployed and checked on staging the way production will be.

## Requirements

- R1 (parent R44, revised 2026-12-19): the staging site's stable hostname is public and holds only synthetic or Owner-approved public content; Access denies unauthenticated requests to `version.json` and every preview, per-deployment and alias URL; the site sends noindex and never uses the primary domain; the API/CMS origin protects all data with the owner policy and sends noindex (noindex is not access control).
- R2 (parent R61): HTTPS only with HSTS and the security headers on every staging origin.
- R3 (parent R63): no secret in the repository, image or CI logs; config and secrets outside the image; a staging secret inventory (owner, storage, rotation).
- R4 (parent R66; AD-20): one image built once and deployed by digest; expand-only migration under the migration role before the deploy; a failed migration stops the pipeline.
- R5 (AD-14): Fastify's proxy trust matches the host's proxy hop, checked on staging.

## Constraints

- Hosts within AD-23's cost limits; unauthenticated smoke tests only; no Owner credential or TOTP seed in CI (AD-15).
- Stories follow the delivery workflow in CLAUDE.md and definition-of-done.md: compact plan, one review, honest implemented vs verified status.

## Done when

- Story 4.1 is done and its staging checks are recorded in `docs/staging-checklist.md`.

## Boundaries

- Not the `deploy-site` workflow (9.15), backups (11.7) or production (19.1).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-12 (host requirements, historical deployment protection), AD-17 (CSP), AD-20, AD-22, AD-23; Validation Gates V1, V3

## Notes

- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Re-sliced as above; the merged, removed and replaced entries are dropped through their plans and named in the surviving entries. Older Notes below are history.
- Waits on epic-platform-baseline because: the monorepo, CI gates and migration runner.
- Waits on epic-publishing-hosting-validation because: the Owner-approved host decision record (2.11) with the V1 CSP result, and V3 (2.9) for the CMS-origin forward.
- Gates: V1 passed and host decision record approved by the Owner; V3 (none has run; see architecture Validation Gates).
- Waits on epic-project-content-api because: the API skeleton (5.1) to deploy.
- Decision: 2026-11-07, Owner (Simplification B, C; REPLAN by Sofia). 4.1 and 4.4 wait on the host decision record (2.11) instead of SP-H1 (2.10) and SP-F1 (2.8); 4.3 adds historical deployment URL protection; static-host verification is 9.17; no contract-window check or code_release enqueue step is added to the main workflow.
