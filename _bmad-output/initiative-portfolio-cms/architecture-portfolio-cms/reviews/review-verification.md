# Review — Verification of Technology Claims

- **Spine:** `architecture-portfolio-cms.md` (status draft, updated 2026-11-06)
- **Lens:** every committed decision must be web-researched or reality-checked, not asserted from training data: current versions, that each named technology still exists and fits, and the live defaults of any starter the spine leans on.
- **Reviewed:** 2026-11-06
- **Method:** each named technology, version, limit and behaviour in the Stack table, ADs, Validation Gates and Deferred was matched against the dated `(version)` entries in `.memlog.md` (lines 33, 34, 42, 73, 86, 99, 112, 121, 141, 155, 159). Every Stack version and most behaviour claims were then re-checked today with `npm view` (versions, dist-tags, peers, engines, publish dates), official docs (nextjs.org, postgresql.org, nodejs Release schedule, sharp, Better Auth, next-intl, Fastify, Playwright, GitHub, Neon, RFC Editor) and a read of the published `better-auth@1.7.18` tarball. "Unverifiable" means I could not find an authoritative source today. It does not mean the claim is wrong.

## Verdict

The memlog's verification is real and current: every Stack version matches the npm `latest` tag as of today, and the runtime and database support windows match official sources. Four things need a spine change. The spine leans on `create-next-app` without recording the starter's live defaults. The `next/font/local` subset plan does not match what the API supports. kysely-codegen is treated as settled, but it has had no release since Kysely 0.29 shipped. And the Better Auth facts are not tied to the pinned release, while 1.8 is already in beta.

## Findings that require a spine change

| # | Where | Finding | Evidence | Suggested change |
| --- | --- | --- | --- | --- |
| F1 | Stack / AD-20 (starter) | The spine never names the starter or its overrides. The memlog's S4 decision (create-next-app; "no Tailwind, Cache Components or other optional starter defaults until decided") did not reach the spine. Today's recommended defaults are TypeScript, ESLint, Tailwind CSS, App Router, **Cache Components**, **AGENTS.md**, **Agent feedback** (new; the memlog does not record it) and Turbopack. Tailwind and Cache Components contradict AD-17 and AD-12. AGENTS.md can collide with the repo's own agent-instruction files. Agent feedback prepares anonymized feedback for Vercel, which matters under AD-22 ("assume the repository may be public"). Next.js telemetry is also opt-out and records CI runs. | nextjs.org `create-next-app` docs, lastUpdated 2026-09-29; nextjs.org/telemetry (fetched 2026-11-06) | Add a Starter row: `pnpm create next-app` for `apps/site` and `apps/cms` with `--no-tailwind --no-cache-components --no-agent-feedback`, an explicit `--agents-md` choice, linter left to the Deferred ESLint/Biome decision, and `NEXT_TELEMETRY_DISABLED=1` in CI. Record that the Fastify app is assembled by hand (memlog S4). |
| F2 | AD-17 fonts | The fonts line says "`next/font/local` (…; Latin, Cyrillic, Cyrillic Extended)". `next/font/local` has **no `subsets` option** (that option is Google-only), and `src` entries carry only `path`/`weight`/`style`, with no per-file `unicode-range`. The 8-file subset set checked in UX validation came from the Google Fonts css2 API, so it does not map 1:1 onto one `localFont` call. `preload` is set once per call, so preloading only the critical faces needs separate calls. A workaround with several calls that share one family via `declarations` (`font-family`, `unicode-range`) looks possible but is unproven. | nextjs.org Font API reference, lastUpdated 2026-09-24; UX `.working/key-validation-public.md` line 23 | State the delivery shape: either one full-coverage WOFF2 per weight (Latin + Cyrillic + Cyrillic Ext.) or the multi-call/`declarations` approach proven in SP-F3 (or a new font check under SP-F2). Measure the byte cost of each option. |
| F3 | AD-3, Stack (`kysely-codegen 0.20.0`) | The version is current, but it is **stale**. The last release and the last commit to the repo were both on 2026-02-16, which is before Kysely 0.29.0 (2026-05-08); the repo has 82 open issues. The peer range (`kysely >=0.27 <1.0`) allows 0.29.8, but no release has been tested against it, and Kysely 0.30 is already in beta. The memlog records only the npm version, not whether it fits. AD-3 treats it as settled ("generated from the DB (kysely-codegen)"), while the memlog's S3 decision called it a "candidate". | `npm view kysely-codegen time`, `npm view kysely time`, GitHub API repo/commits (2026-11-06) | Mark kysely-codegen as a candidate in AD-3 and the Stack. Add a CI check that regenerates types on PostgreSQL 17 and 18, including STORED generated columns, and fails on diff. Name a fallback (another generator, or introspection script) if the check fails. |
| F4 | AD-14, SP-A3, Stack (`better-auth 1.7.18`) | `better-auth@1.8.0-beta.6` was published 2026-11-05, and the Stack note says versions are "revalidated at implementation start". The memlog's source-read facts (line 121) came from **better-auth `main`**, not the pinned tag, and at least one is wrong for 1.7.18: the published two-factor plugin **defaults `storeBackupCodes` to `"encrypted"`**, not `plain`. 1.7.18 also exposes `trustDeviceMaxAge` and `accountLockout {enabled, maxFailedAttempts=10, durationSeconds=900}`, which the memlog calls undocumented. | `npm view better-auth dist-tags/time`; `better-auth-1.7.18.tgz` `dist/plugins/two-factor/index.mjs` line 60, `verify-two-factor.mjs` lines 119–124 | In AD-14 and SP-A3, require that SP-A3 runs against the exact pinned published version, and that **any Better Auth version change (including 1.8) re-runs SP-A3** before merge. Keep `storeBackupCodes: 'encrypted'` explicit. Point "2FA lockout tuned short" at `accountLockout`. |
| F5 | Deferred, "Cache Components in `apps/cms`" | AD-17 allows nonce CSP in the CMS. The Next.js CSP guide says nonces require dynamic rendering and that "Partial Prerendering (PPR) is incompatible with nonce-based CSP". Turning on Cache Components later would therefore conflict with the CMS CSP choice, but the Deferred row does not say so. | nextjs.org CSP guide, lastUpdated 2026-03-20 | Add to the Deferred row's revisit condition: "only together with a CMS CSP decision; nonce CSP is incompatible with PPR / static shells." |

## Claim-by-claim results

Legend: **V** verified (source, date) · **V\*** verified, with a caveat · **C** corrected (memlog or spine wording is wrong) · **U** unverifiable today.

### Stack table

| Claim | Memlog | Result | Source / date / note |
| --- | --- | --- | --- |
| Node.js 26 LTS target | l.33 (2026-11-06) | V | nodejs/Release `schedule.json`: v26 "Lithium", LTS 2026-10-28, maintenance 2027-10-20, EOL 2029-04-30; nodejs.org/dist index: v26.13.0 tagged Lithium on 2026-10-28 (fetched 2026-11-06) |
| Node 24 fallback / Node 24 EOL | l.33 | V | schedule.json: v24 "Krypton", maintenance since 2026-10-20, EOL 2028-04-30 |
| TypeScript 6.0.x, TS 7 not used | l.33, l.42 | V | npm: `typescript@latest` = 7.0.2 (2026-07-08); latest 6.0 patch = **6.0.3** (2026-04-16); `typescript-eslint@8.72.1` peer `typescript >=4.8.4 <6.1.0` (2026-11-02). Note: **7.1.0-beta** came out 2026-10-20, so the Deferred "TypeScript 7" trigger may arrive soon. Whether Next.js 16.4 supports TS 7: U. |
| Next.js 16.4.5 | l.33 | V | npm `latest` 16.4.5 (published 2026-11-03); canary 16.5.0-canary.42; engines `node >=20.9.0`; peers accept React ^19 and sass ^1.3.0 |
| React 19.3.1 | l.33 | V | npm `latest` 19.3.1 (2026-10-14) |
| Fastify 5.12.8 | l.34 | V\* | npm `latest` 5.12.8; the v5.12.8 CI matrix tests Node 20/22/24/26 (GitHub, fetched 2026-11-06). Caveat: **6.0.0-alpha.6** published 2026-11-02. Per Fastify's LTS policy, v5 keeps security updates for 6 months after v6 ships, so this is not urgent. The Fastify LTS page still lists only Node 20/22 for v5; CI shows 24/26 are tested. |
| Kysely 0.29.8 | l.34 | V | npm `latest` 0.29.8; engines `node >=22`; 0.30.0-beta.2 in progress |
| kysely-codegen 0.20.0 | l.34 | V\* (see F3) | Current but stale: last release 2026-02-16, before Kysely 0.29.0 |
| Zod 4.6.7 | l.34 | V | npm `latest` 4.6.7. Better Auth 1.7.18 depends on `zod ^4.5.4`, so the versions are compatible. |
| pnpm 12.18.0 | l.34 | V | npm `latest` 12.18.0 (12.0.0 released 2026-08-26) |
| Vitest 5.1.0 | l.34 | V | npm `latest` 5.1.0; engines `^22.12 \|\| ^24 \|\| >=26` |
| @playwright/test 1.65.0 | l.34 | V | npm `latest` 1.65.0; playwright.dev intro: "Node.js: latest 22.x, 24.x or 26.x" |
| Testcontainers 12.2.1 | l.34 | V | npm `testcontainers` and `@testcontainers/postgresql` 12.2.1; engines `>= 22.22` |
| PostgreSQL 18.6 target; 17.x fallback | l.33 | V | postgresql.org/support/versioning (fetched 2026-11-06): 18 current 18.6, EOL 2030-11-14; 17 current 17.11, EOL 2029-11-08 |
| better-auth 1.7.18 | l.34, l.99 | V\* (see F4) | npm `latest` 1.7.18 (2026-11-05); 1.8.0-beta.6 on the same day; depends on `kysely ^0.28.17 \|\| ^0.29.0`, compatible with the Kysely pin |
| otpauth 9.6.0 | l.99 | V | npm, MIT |
| @simplewebauthn/server 14.0.3 | l.99 | V | npm |
| argon2 0.45.2 / @node-rs/argon2 2.2.2 | l.99 | V | npm; engines `>=16.17` / `>=10` (Node-API, no Node 26 blocker found). Prebuilt-binary availability for Node 26 on the chosen host image: U (check in SP-A2). |
| sharp 0.35.5 | l.141 | V | npm `latest` 0.35.5; engines `>=20.9.0` |
| file-type 22.3.0 | l.141 | V\* | npm; engines `node >=22`. Caveat: ESM-only package, so `apps/api` must be ESM or use dynamic import (implementation note). |
| @tiptap/core 3.33.0 | l.141 | V | npm `latest` 3.33.0, MIT |
| react-aria-components 1.22.1 | l.141 | V | npm `latest` 1.22.1, Apache-2.0, React 19 peer OK. A `3.0.0-nightly` tag exists (versioning may change), U. |
| "Packages without a verified version (e.g. Sass) pinned then" | none | V (info) | `sass@latest` 1.108.0 (2026-11-06). `@import` deprecation is consistent with AD-17's `@use`/`@forward`-only rule. |

### ADs

| Claim | AD | Memlog | Result | Source / date / note |
| --- | --- | --- | --- | --- |
| PG18 defaults generated columns to VIRTUAL; write `STORED` explicitly | AD-3, AD-4 | l.159 | V | PG 18 `CREATE TABLE` docs: "`VIRTUAL` is the default"; PG 18 release notes: "Allow generated columns to be virtual, and make them the default" (2026-11-06) |
| `uuidv7()`, virtual generated columns and `OLD`/`NEW` in `RETURNING` are PG18-only | AD-3 | l.159 | V | PG 18 release notes (2026-11-06) |
| Content State as a STORED generated column from the live pointer, W presence and `first_published_at` | AD-4 | l.159 | V\* | PG docs: a generation expression may reference other columns of the same table but not other generated columns, and only immutable functions. This holds if every input is a plain column on `content_item`. |
| RFC 9457 problem documents; 428 for missing `If-Match` | AD-5 | none | V | rfc-editor.org: RFC 9457 (July 2023, obsoletes 7807); RFC 6585 §3 defines 428 |
| Better Auth: Fastify integration, `trustedOrigins` blocks cross-origin by default | AD-14 | l.99 | V | better-auth.com Fastify integration and options reference (2026-11-06) |
| `disableSignUp`, custom `password.hash`/`verify` | AD-14 | l.99, l.112 | V | Options reference |
| Sessions: default expiresIn 7 d / updateAge 1 d; `disableSessionRefresh`; `cookieCache` off by default | AD-14 | l.112 | V | Options reference (`cookieCache.enabled` default false); 1.7.18 `api/routes/session.mjs` line 181 reads `disableSessionRefresh` |
| `trustedProxies`; IPv6 grouped by /64 | AD-14 | l.112 | V | Options reference (`advanced.ipAddress.trustedProxies`); 1.7.18 source: `ipv6Subnet ?? 64` |
| `storeBackupCodes = 'encrypted'` | AD-14 | l.121 | V / **C** (memlog) | 1.7.18 dist: the two-factor plugin sets `storeBackupCodes: "encrypted"` as the default, and the allowed values are `"plain" \| "encrypted" \| {encrypt, decrypt}`. The memlog's "'plain' (effective default)" is **wrong for 1.7.18**. The spine is unaffected because it sets the value explicitly. |
| `trustDevice` must be rejected or overridden | AD-14 | l.112 | V\* | Docs: trusted for 30 days, refreshed on sign-in. 1.7.18 source has `trustDeviceMaxAge` (default 2,592,000 s), so "no documented server switch" is partly outdated. Overriding via hooks still has to be proven (A3-19). |
| Framework 2FA lockout "tuned short" | AD-14 | l.112 | V / **C** (memlog) | 1.7.18 source: `accountLockout` `{enabled: true, maxFailedAttempts: 10, durationSeconds: 900}`, configurable. The memlog says the thresholds are undocumented. |
| TOTP replay protection absent upstream (R2 candidate) | AD-14, SP-A3 | l.112, l.121 | V | Docs do not mention it; no replay tracking found in the 1.7.18 two-factor dist |
| `__Host-` cookie prefix supportable | AD-14 | l.112 | U | 1.7.18 source refers to `__Host-` only when stripping prefixes; default uses `__Secure-`. Already gated by A3-15. |
| Better Auth telemetry | (not in spine) | none | V (info) | better-auth.com telemetry: **disabled by default**; `BETTER_AUTH_TELEMETRY=0` makes that explicit. No change needed. |
| GitHub Actions OIDC claims (issuer, audience, repository, workflow, ref, environment) | AD-15 | l.87 (design) | V | docs.github.com OIDC reference: `iss`, `aud`, `repository`, `ref`, `environment`, `workflow_ref`, `job_workflow_ref`, `run_id` present. Token lifetime not documented (U). |
| sharp: auto-orient, then strip metadata | AD-16 | l.141 | V | sharp `api-output`: "By default all metadata will be removed, which includes EXIF-based orientation"; `api-operation`: `autoOrient()` applies and removes the tag, and `rotate()` with no angle calls it. Note: XMP `tiff:Orientation` is not handled. The default output also converts to sRGB and drops the ICC profile. |
| AVIF not generated; WebP variants | AD-16 | l.124 | V (design) | No version claim; gated by SP-M2 |
| Next.js static export: Server Components at build, `generateStaticParams`, `dynamicParams` false, GET route handlers need `force-static`; no ISR, Proxy, Server Actions, cookies, or next.config headers/redirects/rewrites; custom 404 | AD-12 | l.73 | V | nextjs.org Static Exports guide, lastUpdated 2026-08-09 (the list matches item by item; `out/404.html` is emitted) |
| Next.js 16 "Proxy" naming and "Cache Components" exist | AD-12, Stack | l.33 | V | Static Exports guide lists Proxy; create-next-app lists `--cache-components` |
| Version skew under static export | SP-4 | l.73 | U (correctly gated) | nextjs.org `deploymentId` docs: appends `?dpl=` and expects the CDN or origin to route. No official statement about `output: 'export'` was found. See other notes for a conflict with H-ISO-2. |
| `apps/cms` with standalone output as an OCI image | AD-20 | l.156 | V | nextjs.org `output` docs, lastUpdated 2026-09-18: `.next/standalone`, `server.js`, copy `public` and `.next/static` by hand, set `outputFileTracingRoot` in monorepos |
| Self-hosted fonts via `next/font/local` | AD-17 | l.142, l.147 | V\* (see F2) | Font API reference, lastUpdated 2026-09-24: build-time self-hosting, no browser requests to Google, `preload` default true and set per call, no `subsets` option for local fonts. Static export is not listed as unsupported. Licences (OFL) and glyph coverage are deferred to before files are committed: U here. |
| CSP: nonces require dynamic rendering; experimental SRI hashes JS files at build | AD-17, SP-F1 | l.141 | V\* | nextjs.org CSP guide, lastUpdated 2026-03-20. The guide says SRI "generates cryptographic hashes of your JavaScript files", which is consistent with the memlog. Two points are inferred, not stated: that inline scripts are not covered, and that SRI works with `output: 'export'` (U). SP-F1 must test both. |
| No i18n library is a choice, not a static-export constraint | AD-19 | l.148, l.155 | V | next-intl routing/middleware docs, section "Usage without proxy / middleware (static export)": prefix required, no server negotiation, no pathnames, static rendering required (2026-11-06). `next-intl@4.14.9` peers accept Next 16. |
| Fallback version gates: Node security-supported LTS ≥ 24, PG supported major ≥ 17 | AD-23 | l.159 | V | See Node and PG rows above |

### Validation Gates

| Gate claim | Result | Note |
| --- | --- | --- |
| SP-2 / SP-H1 host isolation behaviours (Vercel Standard Protection, Cloudflare Access for preview URLs) | V\* (memlog l.86, 2026-11-06) | Correctly treated as provider-specific and to be tested; no spine claim to correct |
| SP-9 relies on GitHub scheduled workflows only as best effort | V (memlog l.86: auto-disabled after 60 days without activity in public repos) | Not re-fetched; the spine already treats them as a backstop only |
| SP-A2 Argon2id baseline | V (memlog l.99: OWASP minimum 19 MiB, t=2, p=1) | Not re-fetched |
| SP-A3 Better Auth checks | V\* | See F4: bind to the pinned published version |
| SP-F1, SP-F3 | V\* | See F2 (fonts) and the CSP row |
| SP-5 OG images under static export | U | No source checked; correctly left as a Launch spike |

### Deferred

| Item | Result | Note |
| --- | --- | --- |
| Hosting shortlist A (Cloudflare static + Cloud Run + Neon + R2) | V\* / **C** (memlog) | The memlog said "Neon: PostgreSQL 18 support unverified". The Neon version policy page (2026-11-06) says Neon supports Postgres 14–18 and runs 18.6. GA vs preview is not labelled (U). Other free-tier numbers: memlog l.155, not re-fetched. |
| TypeScript 7 | V | See Stack row; 7.1 beta is out |
| Cache Components in `apps/cms` | V\* | See F5 |
| Testcontainers vs CI PostgreSQL service | V | Both viable; the Testcontainers engines fit Node 24/26 |
| ESLint vs Biome | V (info) | `eslint@latest` 10.14.0; `typescript-eslint` accepts ESLint ^8.57/^9/^10; `eslint-config-next@16.4.5` peer `eslint >=9` |
| WebAuthn later | V | `@simplewebauthn/server` 14.0.3 current |

## Other notes (no spine change required)

1. **SP-4 and H-ISO-2 tension (U):** the usual static-export skew mitigation keeps previous builds' `_next/static` assets online. AD-12 and H-ISO-2 purge superseded releases. If SP-4 picks that mitigation, its scope (hashed JS/CSS only, never RSC payloads or HTML that carry content) needs an explicit exposure review. Source: nextjs.org `deploymentId` docs and community reports (2026-11-06); no official static-export guidance found.
2. **Fastify 6 alpha:** 6.0.0-alpha.6 (2026-11-02). Fastify 5 keeps security updates for 6 months after v6 GA (Fastify LTS page). Consider a Deferred row.
3. **Kysely 0.30 beta** (0.30.0-beta.2, 2026-09-14): Better Auth's kysely range (`^0.28.17 || ^0.29.0`) will lag any 0.30 upgrade, so keep Kysely on the range Better Auth accepts.
4. **TypeScript 6.0 patch:** pin 6.0.3 (latest 6.0.x), not 6.0.2.
5. **file-type is ESM-only:** `apps/api` module format should be ESM.
6. **sharp default strips the ICC profile and converts to sRGB:** this is intended for web output, but record it so colour handling is not a surprise. XMP orientation is not auto-applied.
7. **Next.js experimental SRI:** experimental; the docs list "may change or be removed". If SP-F1 chooses it, pin the Next.js minor and re-test on every upgrade.
8. **Argon2 native binaries on Node 26 / host image:** not checked; add to SP-A2.
9. **Better Auth `__Host-` prefix:** not confirmed in docs or source; A3-15 already covers it.
10. **Memlog l.121** should be marked superseded for the `storeBackupCodes` default, and l.112 for lockout thresholds and `trustDeviceMaxAge` (both now known from the 1.7.18 source).
11. **Memlog l.155:** Neon PostgreSQL 18 is now confirmed supported (version policy page).
12. **Fonts licences and Ukrainian glyph coverage:** UX validation checked Cyrillic rendering through Google Fonts css2, not the WOFF2 files that will be self-hosted. AD-17's "verified before committing files" is still open.

## Sources (fetched 2026-11-06)

- npm registry (`npm view <pkg> version/dist-tags/peerDependencies/engines/time`) for every Stack package and next-intl, sass, eslint, eslint-config-next, typescript-eslint
- https://raw.githubusercontent.com/nodejs/Release/main/schedule.json ; https://nodejs.org/dist/index.json
- https://www.postgresql.org/support/versioning/ ; https://www.postgresql.org/docs/18/sql-createtable.html ; https://www.postgresql.org/docs/18/release-18.html
- https://nextjs.org/docs/app/guides/static-exports (lastUpdated 2026-08-09)
- https://nextjs.org/docs/app/guides/content-security-policy (lastUpdated 2026-03-20)
- https://nextjs.org/docs/app/api-reference/components/font (lastUpdated 2026-09-24)
- https://nextjs.org/docs/app/api-reference/cli/create-next-app (lastUpdated 2026-09-29)
- https://nextjs.org/docs/app/api-reference/config/next-config-js/output (lastUpdated 2026-09-18)
- https://nextjs.org/docs/app/api-reference/config/next-config-js/deploymentId ; https://nextjs.org/telemetry
- https://next-intl.dev/docs/routing/middleware
- https://sharp.pixelplumbing.com/api-output ; https://sharp.pixelplumbing.com/api-operation
- https://www.better-auth.com/docs/reference/options ; /docs/plugins/2fa ; /docs/integrations/fastify ; /docs/reference/telemetry
- `better-auth@1.7.18` published tarball (`dist/plugins/two-factor/index.mjs`, `verify-two-factor.mjs`, `backup-codes/index.mjs`, `api/routes/session.mjs`)
- https://fastify.dev/docs/latest/Reference/LTS/ ; fastify CI workflow at tag v5.12.8 and main
- https://playwright.dev/docs/intro
- https://docs.github.com/en/actions/reference/security/oidc
- https://neon.com/docs/postgresql/postgres-version-policy
- https://www.rfc-editor.org/rfc/rfc9457.txt ; https://www.rfc-editor.org/rfc/rfc6585.txt
- GitHub API: RobinBlomberg/kysely-codegen (repo and commits)
