# V1 harness (disposable)

Spike code for [`../v1-host-capabilities.md`](../v1-host-capabilities.md). It is not product code, not part of the pnpm workspace and not run by `pnpm test` or `pnpm test:e2e`. Nothing should import from it. It is deleted or archived after the Owner's verdict unless the Owner promotes it through review and tests.

Pinned like the repository: Node 26.13.0 (`.nvmrc`), pnpm 12.18.0, Next 16.4.5, React 19.3.1. The lockfile is gitignored (SP-F4a precedent).

## Fixture

A standalone Next app with `output: "export"` and `trailingSlash: true`, mirroring `apps/site/next.config.ts`, plus a deterministic build id `v1-<release>`.

| Output type | Path |
|---|---|
| HTML | `/`, `/en/`, `/uk/`, `/en/work/a/`, `/en/work/b/` |
| RSC payloads | `index.txt` and `__next.*.txt` next to each page |
| Media variant | `/media/project-b-640.png` (absent in R3) |
| OG image | `/og/project-a.png` (referenced by page `a`) |
| Hashed JS/CSS | `/_next/static/…` |
| Sitemap, robots | `/sitemap.xml`, `/robots.txt` (`force-static` route handlers) |
| `version.json` | `{ release, contentVersion, buildId, headScripts }` |
| Localized 404 | `/404.html` (root), `/en/404.html`, `/uk/404.html` |

Throwaway head scripts (`lib/head-scripts.mjs`): a pre-paint theme script and a locale script that redirects `/` to `/uk/` when `v1-locale=uk` is stored. Both record when they ran and whether `<body>` existed yet. Every page carries `data-release` and `data-build-id` on `<body>` and a client component that sets `data-hydrated` on `<html>` once Next has hydrated.

Fixture simplifications: one root layout with `<html lang="en">` (each locale wraps its content in `lang`); the work pages live under a static `app/en/` segment because a `[locale]` parent may not return an empty list for `uk` under `output: "export"`; the per-locale 404 bodies are rendered at `/<locale>/404/` and moved to `<locale>/404.html` by `scripts/build.mjs`, which deletes the `/<locale>/404/` route so it never answers 200.

## Build

```sh
cd _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-harness
pnpm install --ignore-workspace
RELEASE=R1 pnpm build
RELEASE=R2 pnpm build
RELEASE=R3 pnpm build                       # drops /en/work/b/ and the media file
RELEASE=R1 HEAD_SCRIPTS=external pnpm build # head scripts as /v1-head/*.js (CSP option C)
```

Each build writes `out/` and copies it to `releases/<release>[-external]/`, then self-checks the release-specific outputs.

## CSP experiment (Phase 0, LOCAL evidence only)

```sh
# from the repository root, after the R1 and R1-external builds
pnpm exec playwright test -c _bmad-output/initiative-portfolio-cms/tickets/epic-publishing-hosting-validation/evidence/v1-harness/csp/playwright.config.ts
```

`csp/serve.mjs` generates each variant into `csp/variants/<option>/` with `csp/generate.mjs` and serves it locally, emulating the documented host behaviour (all matching `_headers` rules apply, duplicate names comma-joined; nearest locale 404 with status 404; `.txt` as `text/plain`). The run checks Chromium, Firefox and WebKit and rewrites `csp/results.json` (merged by `csp/report.mjs`). Options: `none` (control), `A` per-page hash header, `B` early meta CSP, `C` externalized head scripts plus a per-page hash header for Next's own inline scripts, `C0` externalized head scripts with `script-src 'self'` only (expected to fail). `node csp/generate.mjs --measure <export dir>` prints inline-script counts and header sizes for any export.

A locally passing CSP says nothing about the CSP a host delivers. That is a separate, host-delivered column in the evidence.

## Hosts (written in Phase 0; run against Netlify and Cloudflare Pages from Phase 1)

- `hosts/_headers`: base headers shared by Netlify and Cloudflare Pages; `csp/generate.mjs` appends the CSP rules of the chosen option.
- `hosts/netlify/_redirects`: per-locale 404 rules. `hosts/netlify/netlify.toml`: no build on Netlify; deploy prebuilt from this folder with `netlify deploy --dir <deploy dir>`.
- Cloudflare Pages needs no `_redirects`: it serves the nearest `404.html` up the directory tree (DOC).
- Deploy dir for a host, release and option: `node csp/generate.mjs --option <A|B|C> --release <R1|R2|R3> --out deploy/<host>-<release> --host <netlify|cloudflare-pages>`. Option C needs the `HEAD_SCRIPTS=external` build of that release.
- `hosts/probe.mjs`: unauthenticated GETs from a gitignored `hosts/probe-targets.json` (format in `hosts/probe-targets.example.json`), written to redacted JSON in `hosts/results/`. It refuses to write if a real hostname survives redaction. `hosts/results/local-selftest.json` is its LOCAL self-test against `csp/serve.mjs`.

Tokens, if any, live only in a gitignored `.env.local` here; the probe needs none.

## Netlify (Phase 1)

- `netlify-cli` 27.17.0 is a pinned devDependency, installed with `pnpm install --ignore-workspace` like the rest.
- `hosts/netlify/run.mjs` wraps the CLI (deploys) and the documented REST API (site and deploy reads, `DELETE /deploys/{id}`). Commands: `check`, `deploy <R> [--prod]`, `deploys`, `site`, `delete-deploy <R>`.
  - It reads `NETLIFY_AUTH_TOKEN` from `.env.local` and passes it to the CLI through the environment only, so nothing is written to the CLI's global config.
  - Real names and IDs go only to the gitignored `hosts/.state/netlify.json` and `hosts/probe-targets.json`. It prints placeholders only.
- `hosts/watch.mjs` polls one placeholder URL every second and prints status changes. It timed the dashboard takedown.
- Deploy dirs: `node csp/generate.mjs --option none --release <R> --out deploy/netlify-<R> --host netlify`.
- **Host-delivered CSP (steps 3–7):**
  - Deploy dirs: `node csp/generate.mjs --option <A|B|C> --release <R> --out deploy/netlify-<R>-<option> --host netlify --rules-404`. `--rules-404` adds rules at the 404 files' own paths; it is opt-in, so Phase 0 output is unchanged.
  - Browser run against the host, from the repository root: `V1_HOST_BASE=<url> V1_HOST_OPTION=<A|B|C> V1_HOST_LABEL=netlify pnpm exec playwright test -c <harness>/csp/playwright.host.config.ts`. The URL comes from the gitignored targets file and is never written; rows go to `csp/results/<engine>/<option>-netlify.jsonl` (gitignored) with the hostname redacted.
- **Driver additions:** `run.mjs published` reads the active deploy and its metadata; `run.mjs rollback <key>` restores a deploy through the API.

## Cloudflare Pages (run 2026-11-25; project deleted and token revoked 2026-11-25/26)

- `wrangler` 4.160.1 is a pinned devDependency. Its build scripts (workerd, esbuild) stay unapproved; a static `pages deploy` does not need them.
- `hosts/cloudflare/run.mjs`: `check`, `create-project`, `deploy <key> [--prod]`, `deployments`, `project`, `delete-deployment <key> [--force]`.
  - It reads `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` from `.env.local` and passes them only through the environment.
  - Metrics are off. Logs and real identifiers go to the gitignored `hosts/.state/`, and targets go to the gitignored `hosts/probe-targets-cloudflare.json`.
  - Git metadata is passed explicitly, so wrangler never reads this repository.
- Deploy dirs: `node csp/generate.mjs --option none --release <R> --out deploy/cloudflare-pages-<R> --host cloudflare-pages` (no `_redirects`; Pages serves the nearest `404.html`).
- **HTML integrity:** `node hosts/html-integrity.mjs --targets hosts/probe-targets-cloudflare.json --host "<site>" --dir deploy/cloudflare-pages-<R> --label <label>` compares served bodies byte for byte with the deployed files. The host-mode spec with `V1_HOST_OPTION=none` checks hydration, React errors (`reactErrors`) and the head-script theme on 3 engines.


- **As run:**
  - The classic Pages project was created in the dashboard (wrangler delegates `pages project create` to Workers) and recorded with `adopt-project`.
  - Further commands: `sync` (rebuild state from the API), `rollback <key>` (never run) and `delete-project` (cleanup).
  - Previews are keyed `<release>-preview`.
  - Deleted deployments stay in the probe targets.
  - The driver aborts if wrangler mentions delegation to Workers.
  - Option C needs `RELEASE=R3 HEAD_SCRIPTS=external pnpm build`, which ran on Node 24.12.0.
- **Results:** `hosts/results/cloudflare-*.json` (redacted) and `csp/results-cloudflare.json`.
- All identifiers stay in the gitignored `hosts/.state/` and `hosts/probe-targets-cloudflare.json`; they refer only to deleted resources.
- The Cloudflare token is revoked (401 verified), and `.env.local` is empty.

## Provenance notes (review 2026-11-26)

- **Netlify post-delete probes.** `hosts/netlify/run.mjs` drops a deploy from `hosts/probe-targets.json` once its DELETE returns 204. For the post-delete rows in `netlify-g1-04-R1-deleted`, `netlify-g1g2-03-hotspot`, `netlify-g2-02-R2-deleted` and `netlify-final-state`, the deleted deploys were re-added to the gitignored targets file by hand. The Cloudflare driver keeps deleted deployments in its targets.
- **Host browser summaries.** `csp/results-netlify.json` and `csp/results-cloudflare.json` were aggregated from the gitignored per-engine `csp/results/<engine>/<option>-<label>.jsonl` rows by one-off scripts that are not committed. `csp/report.mjs` covers only the LOCAL run.
- **`hosts/results/cloudflare-final-02-after-project-delete.json`** was written by an inline, error-tolerant variant of the probe (same placeholders and redaction guard), because `probe.mjs` aborts on TLS failures.
