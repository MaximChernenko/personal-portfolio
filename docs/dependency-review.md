# Dependency review

The manual review path for advisories that `pnpm audit:deps` reports but does not block (AD-20, NFR-SEC-4, story 1.9). The gate and its one blocking rule are described at the top of `tooling/dependency-audit.mjs`.

## When it runs

On any PR whose **Dependency audit and public bundle** job prints a review finding: a `::warning` annotation titled "Dependency review finding", also listed in the job summary. Review findings are every advisory that does not block:

- severity below `critical`, in any graph;
- any severity that is only in the development graph;
- a `critical` production advisory with no fix that an unexpired allowlist entry covers.

A finding that is already in the review log below, with an outcome that still holds and a revisit date that has not passed, needs no new review. A new advisory, a new path to a logged one, or a passed revisit date does.

A **blocking** advisory (critical, production graph, and a fix exists or no unexpired allowlist entry) fails the job. It is fixed in the PR, never logged as accepted.

## How to judge applicability

1. Read the advisory (the GHSA link) and note the vulnerable function or input.
2. Check the paths the audit prints: is the package in the production graph (`apps/site`, `apps/cms`, `apps/api`, `packages/*` dependencies) or dev-only tooling (lint, test, build)?
3. Decide whether the vulnerable code is reachable with attacker-controlled input in that context. Dev tooling run only on our own source on our machines and in CI is usually not exposed; anything the API or CMS runs on request data is.
4. Check whether a fixed version exists and whether the dependent package accepts it.

## Outcomes

- **Upgrade**: bump the direct dependency (or the parent that pins the vulnerable one) to a fixed version. Preferred whenever it is possible without a breaking change.
- **Override**: force the fixed version with a `pnpm.overrides`-style entry in `pnpm-workspace.yaml` when the parent has not released a fix yet, after checking the parent still works with it. Remove the override once the parent catches up.
- **Accept with a revisit date**: when the finding does not apply (for example dev-only tooling never fed untrusted input) or no safe fix exists yet. Log it below with the reasoning and a revisit date no more than three months out.
- **Allowlist** (`tooling/dependency-audit-allowlist.json`): only for a `critical` production advisory with **no fix** (`patched_versions` is `<0.0.0`), after this review concludes it is not exploitable here or is mitigated. The entry needs `ghsa`, `package`, `reason`, `added` and `expires`; when it expires the gate blocks again. An entry never suppresses an advisory that has a fix.

Never pass `--ignore-registry-errors` or `--ignore-unfixable` to `pnpm audit`, and never raise or lower the blocking threshold without an Owner decision.

## Review log

Newest last. One entry per advisory (and per new path, if the context changes).

| Date       | Advisory                                                                 | Package and path                                                                                                                                                                                                                                                                      | Severity, graph    | Outcome                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Revisit    |
| ---------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 2026-11-14 | [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) | `minimatch` 10.2.6 (fixed in >=11.0.1), 22 paths, all from the root dev dependencies `typescript-eslint`, `eslint-plugin-import`, `eslint-config-next` and `eslint-import-resolver-typescript`, through `@typescript-eslint/typescript-estree` (which requires `minimatch` `^10.2.2`) | moderate, dev-only | Accepted by the Owner on 2026-11-14 as an outstanding finding, not a fixed vulnerability; it stays a non-blocking review finding. Denial of service through glob-pattern amplification; minimatch only runs inside ESLint over our own source and config patterns, never on untrusted input, and no production unit depends on it. An override to 11.x would force a major version that typescript-estree does not declare support for; upgrade when typescript-eslint ships a release that accepts a fixed minimatch. | 2027-02-14 |
