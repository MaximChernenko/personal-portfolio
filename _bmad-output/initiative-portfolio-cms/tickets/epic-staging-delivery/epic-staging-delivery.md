---
type: epic
title: "Restricted staging environment and delivery pipeline"
parent: initiative-portfolio-cms
covers: [R44, R61, R63, R66]
after: [epic-publishing-hosting-validation]
refined: true
risk: high
---

# Restricted staging environment and delivery pipeline

## Description

The Owner-approved staging hosts run apps/api and apps/cms as OCI images deployed by digest, and the staging static host is fully authenticated, including per-deployment URLs, with historical deployment URLs protected or removed, noindex, per-locale 404 routing and HTTPS/HSTS headers plus the CSP option approved from V1. Separate staging credentials and a documented secret inventory. The main workflow runs build -> expand-only migrate (epic 1's runner) -> deploy api -> deploy cms -> unauthenticated smoke tests; epic 9 adds the `site-sync` call after the cms deploy (9.15). No contract-window check (AD-20, amended 2026-11-07).

## Outcome

The Owner has a restricted staging environment where every later epic is deployed and verified the way production will be.

## Requirements

- R1 (parent R44): staging and every non-production origin deny unauthenticated requests, send noindex, never appear in a public sitemap and never use the primary domain.
- R2 (parent R61): every staging origin is HTTPS-only with HSTS and the security headers, including the CSP option approved in the host decision record from V1.
- R3 (parent R63): no secret is in the repository, images or CI logs; config and secrets stay outside images.
- R4 (parent R66): the main workflow deploys only images that passed every gate, in the AD-20 order.
- R5 (architecture AD-20): api and cms are OCI images built once, deployed by digest, never by mutable tag; migrations run expand-only as a separate step under the migration role before app deploys.
- R6 (architecture AD-12): the staging static host is fully authenticated, including per-deployment URLs; historical (superseded) deployment URLs are protected or removed through normal host configuration; per-locale 404 routing.
- R8 (architecture AD-14 topology; SP-A1): the CMS origin is the only browser-facing origin and forwards /api/* to the API without caching, preserving Cookie, Origin and Sec-Fetch-*, with trustedProxies set to the verified chain.
- R7 (architecture AD-22): a staging secret inventory lists each secret's owner, storage and rotation; host credentials are split into host-observe and host-deploy.

## Constraints

- Only the hosts approved in the staging host decision record (2.11); P0 cost limits configured (AD-23).
- Post-deploy smoke tests are unauthenticated only; no Owner credential or TOTP seed in any CI environment (AD-15).
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.

## Done when

- Implemented: api and cms images deploy by digest through the main workflow (expand-only migration, deploy, unauthenticated smoke tests); the staging static host is configured.
- Verified: unauthenticated requests to every staging origin (CMS, API, static host incl. per-deployment and historical deployment URLs) are denied; noindex, HTTPS/HSTS and the approved CSP headers are observed; per-locale 404s are served; evidence recorded (static host: 9.17's preflight).
- Staging secret inventory documented (owner, storage, rotation); no secret in the repository, images or CI logs.
- A failed migration stops the pipeline before any image deploys (tested).

## Boundaries

- Not production (epic 19); not the `site-sync` workflow (epic 9); not backups (epic 11).
- Deploys whatever epics 5, 7 and 8 have built; their staging verification happens through this pipeline.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-12 (host requirements, historical deployment protection), AD-17 (CSP), AD-20, AD-22, AD-23; Validation Gates V1, V3

## Notes

- Waits on epic-platform-baseline because: the monorepo, CI gates and migration runner.
- Waits on epic-publishing-hosting-validation because: the Owner-approved host decision record (2.11) with the V1 CSP result, and V3 (2.9) for the CMS-origin forward.
- Gates: V1 passed and host decision record approved by the Owner; V3 (none has run; see architecture Validation Gates).
- Waits on epic-project-content-api because: the API skeleton (5.1) to deploy.
- Decision: 2026-11-07, Owner (Simplification B, C; REPLAN by Sofia). 4.1 and 4.4 wait on the host decision record (2.11) instead of SP-H1 (2.10) and SP-F1 (2.8); 4.3 adds historical deployment URL protection; static-host verification is 9.17; no contract-window check or code_release enqueue step is added to the main workflow.
