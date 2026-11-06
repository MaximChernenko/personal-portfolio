---
title: "Frontend structure, tokens, themes, fonts, i18n, URL scheme — Round 1 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
---

# Frontend — Round 1 proposal

Proposals **FE-1 to FE-10**. This step answers the UX handoff items:
- OQ-10: tokens for two themes;
- FR-38: never the wrong theme first;
- font delivery under NFR-PRIV-1;
- OQ-3: JS budget and mobile lab profile;
- FR-4: URL scheme;
- rich-text storage and editor.

Already fixed and not reopened:
- PB-2: `apps/site` static, `apps/cms` dynamic, `packages/public-ui`.
- PB-7: no ISR, Cache Components or Proxy in `apps/site`.
- PB-12: L1 locale routing.
- DM-3: localized maps in bodies; UI strings in the repository.
- DM-11/DM-18: one non-localized slug per item; tombstones.
- I-4: global ADR numbers.
- S-step: **no Tailwind or other starter defaults**.

## FE-1. Styling approach

| | **A. CSS Modules + CSS custom properties** | B. vanilla-extract (typed, zero-runtime) | C. Tailwind with a token config | D. Runtime CSS-in-JS |
|---|---|---|---|---|
| Server Components and static export | ✓ Native to Next.js | Build plugin; Turbopack support to verify | ✓ | ✗ Poor fit with RSC; runtime cost |
| Fit with DESIGN.md (roles, chamfers, fluid type) | ✓ Tokens map directly to variables | ✓ | Utility vocabulary on top of tokens | — |
| Public JS cost | 0 | 0 | 0 | > 0 |
| Learning for an SPA engineer | Familiar CSS | New tool | Excluded by the S-step decision | — |

**Recommendation: A.** Theme switching is a variable swap on `<html data-theme>`. There is no CSS framework.

## FE-2. Token pipeline (OQ-10)

- **Source:** `DESIGN.md` frontmatter is the approved design contract.
- **Import into the code:** a one-way import script writes `packages/public-ui/tokens/tokens.json` and generates `tokens.css`. From then on the code owns the tokens: structure is seed, not spine.
- **Generated CSS:**
  - `:root[data-theme="dark"] { --color-surface: …; … }`
  - `:root[data-theme="light"] { … }`
  - Each **unprefixed role** maps to the theme's `dark-*` or `light-*` value, exactly as DESIGN.md defines. Typography, spacing, chamfer and effects become theme-independent variables.
  - Typed TypeScript constants are generated for the rare case where code needs a token value.
- **Drift check in CI:** the import records a hash of the DESIGN.md frontmatter. CI fails if DESIGN.md changed without a re-import, or if `tokens.css` was hand-edited.
- **MVP:** dark values only (DESIGN.md). The light theme is added at Launch without restructuring.
- **The CMS** consumes the same tokens in its own calm register (DESIGN.md).

## FE-3. Theme without a wrong first paint (FR-38, Launch)

The static export can't read a cookie on the server, so a tiny **inline script in `<head>`** sets `data-theme` before the body renders. This is the same technique as PB-12's locale script.
- **Order of choice:** a stored manual choice, else `prefers-color-scheme`.
- **Without JavaScript:** CSS falls back to `@media (prefers-color-scheme)`, so even then the theme matches the system.
- **Storage:** a first-party preference entry (NFR-PRIV-2 lists the theme as allowed). Cookie or `localStorage` is decided with the locale preference so both work the same way.
- **The MVP has no toggle** (PRD); dark tokens only.

## FE-4. Fonts (NFR-PRIV-1, NFR-PERF-1)

- **Self-hosted WOFF2** via `next/font/local`. No third-party font CDN, so no visitor IP goes to a font provider.
- **Families (DESIGN.md):**
  - Fira Sans Extra Condensed 800 (display);
  - Fira Sans 400/600 (text);
  - Martian Mono, variable, width 87.5% (mono).
- **Subsets:** Latin, Cyrillic and Cyrillic Extended, as the UX real-font validation confirmed (`key-validation-public.md`).
- **Licence:** the fonts are expected to be SIL OFL, which permits redistribution in a repository, including a public one. **Verify each licence before committing the files.**
- **Loading:** preload only the two above-the-fold faces (display 800, text 400). `next/font` generates metric-matched fallbacks to limit layout shift. Whether `font-display` is `swap` or `optional` is tuned against NFR-PERF-1 in the lab.

## FE-5. i18n mechanics

- **Routes:** `/en/…` and `/uk/…` from `generateStaticParams`. Locale-less English pages carry the L1 script (PB-12).
- **UI strings:** typed per-locale dictionaries in the repository, read in **Server Components only**, so they add no client JavaScript. Plurals and dates use the platform `Intl` APIs (`Intl.PluralRules` covers Ukrainian one/few/many).
- **Content strings** come from the render model's localized maps (DM-3). Fallback and Language Availability Indicator logic lives in the render-model builder (API), not in components.
- **Library:** none. ~~An i18n framework (e.g. next-intl) adds middleware-oriented features we can't use in a static export.~~ **Corrected (Round 1b):** next-intl documents a static-export mode without proxy or middleware, with limitations (locale prefix required, no server-side negotiation, no `pathnames`, static rendering required). We skip a library because the current requirements are small, not because it's impossible. **Revisit** if string volume or ICU message needs grow.
- **`lang` attributes** are set per page and per English-fallback section (FR-14, WCAG 3.1.2).

## FE-6. URL scheme (FR-4)

| Page | URL (per locale) | Notes |
|---|---|---|
| Homepage | `/{locale}/` | |
| Work index | `/{locale}/work/` | |
| Project | `/{locale}/work/{project-slug}/` | |
| Case Study | `/{locale}/case-studies/{slug}/` | **Flat**, not nested under the Project |
| Public ADR | `/{locale}/adr/{number}-{slug}/` | The number is permanent (I-4); a slug change redirects |
| Profile | `/{locale}/profile/` | Launch |
| Locale-less | the same paths without `/{locale}` | English + L1 script; `rel=canonical` to `/en/…` |

**Flat beats nested:** with nesting, renaming a Project's slug would change every child's URL and multiply redirects. Flat URLs depend only on the item's own slug, which matches the slug registry's per-type namespaces (DM-18).

**Details:**
- **Trailing slash:** one canonical form (`/x/` → `x/index.html`); the other form is redirected by host rules.
- **Slugs:** non-localized (DM-11).
- **Redirects:** old-slug redirects (FR-4) are emitted per release into the host's redirect file.

## FE-7. Security headers and CSP on a static site (NFR-SEC-1/2)

Verified in the Next.js CSP guide (updated 2026-03-20):
- nonce-based CSP **requires dynamic rendering**;
- experimental SRI adds `integrity` hashes to *script files* but doesn't cover inline scripts.

Static export pages contain inline scripts: Next's RSC payload pushes and our theme/locale head scripts.

| | A. `script-src 'self' 'unsafe-inline'` | **B. Per-page hashes of every inline script, computed after the build** | C. Make public pages dynamic for nonces |
|---|---|---|---|
| Protection | Weak against injected inline script | Strong | Strong |
| Static delivery | ✓ | ✓ | ✗ Breaks PB-1 |
| How | Header only | A post-build step hashes each HTML file's inline scripts and inserts `<meta http-equiv="Content-Security-Policy">`. Host headers carry what meta can't (`frame-ancestors`, HSTS, `X-Content-Type-Options`, `Referrer-Policy`) | — |

**Recommendation: B, verified in spike SP-F1** (Next's inline-script output must be stable and hashable). Fallback: A, with documented reasoning. The public site has no user input at runtime and renders content only through escaped React and the controlled rich-text renderer (FE-9), so A's residual risk is modest, though real.

**`apps/cms`** uses nonce-based CSP through Next.js Proxy (dynamic rendering is fine there).

## FE-8. JS budget and mobile lab profile (OQ-3, NFR-PERF-4)

- **Rule:** public components are **Server Components by default**. Client "islands" exist only where behaviour needs them:
  - the Language Switch preference write;
  - the theme toggle (Launch);
  - the compact sticky header;
  - the Case Study rail highlight;
  - the Contact disclosure, if native `<details>` is insufficient.
- **Budget method:** I can't state a responsible number without measurement. Spike SP-F2 measures the compressed initial JS of a minimal Next 16 static-export page (the framework baseline). The budget is then set as **baseline + a fixed allowance for our islands**, proposed at **+25 KB compressed**. Launch visual effects must fit inside it.
- **Lab profile:** Lighthouse's default mobile emulation with a pinned Lighthouse version, median of 5 runs per page. That is not a single run, as NFR-CI-2 requires. Pages: the four named in NFR-PERF-1, both themes, both locales.
- **Enforcement:** bundle analysis in CI fails when CMS-only modules appear in public chunks (NFR-PERF-3) or the budget is exceeded.

## FE-9. Rich text: storage format and editor

**Storage (architecture, decided now): a constrained JSON document tree** inside revision bodies, validated by a Zod schema in `packages/contracts`.
- **Allowed nodes:** paragraph, heading (levels fixed by page composition), bullet and numbered lists, link, emphasis, strong, inline code, code block (with language label, for snippets marked Illustrative), and a media reference by asset ID with usage-site alt text (DM-13 F2, ME-4).
- **Never stored:** raw HTML. This removes the "sanitize stored HTML" problem entirely (NFR-SEC-2).
- **Links:** scheme allowlist (`https`, `mailto`); internal links stored as item references (C1), not URLs.
- **Rendering:** `packages/public-ui` maps nodes to components, so Preview and public pages render identically (FR-28).

| Editor (CMS only, never in public bundles) | Tiptap 3.x (ProseMirror; MIT core) | Lexical 0.x (MIT) | Markdown textarea |
|---|---|---|---|
| Fits a constrained schema | ✓ Schema-first; disable everything else | ✓ | Parser + AST mapping |
| Maturity | ProseMirror is long-established | Pre-1.0 version line | Simple |
| Accessibility of editing | Good baseline (contenteditable) | Good | Best (plain textarea) |

**Recommendation:** Tiptap as the editor candidate, mapped to and from our own schema. Our schema is the contract, so the editor stays replaceable.

## FE-10. Package and dependency boundaries

```text
apps/site  ──► packages/public-ui ──► packages/contracts
apps/cms   ──► packages/public-ui, packages/contracts, cms-only modules (editor, auth client)
apps/api   ──► packages/contracts (+ render-model builder in its domain layer)
```

- **Enforced by a lint rule in CI** (an import-boundary checker):
  - `apps/site` and `packages/public-ui` can never import from `apps/cms`, the editor, the auth client or the API;
  - `packages/public-ui` contains no data fetching.
- **Accessible primitives for complex CMS widgets** (dialogs, alert dialogs, menus): React Aria Components (Apache-2.0) is a candidate for `apps/cms` only. Public pages use native elements (`<details>`, links, buttons).

## Spikes

- **SP-F1:** per-page CSP hashing of static-export inline scripts: stable output, meta-CSP insertion, and no breakage of client navigation.
- **SP-F2:** framework JS baseline of a minimal Next 16 static export; budget fixed afterwards.
- **SP-F3:** the L1 locale script and FE-3 theme script together: no flash, correct ordering, CSP-hashed. Includes PB-12's test list.

SP-F2 and SP-F3 can run inside the PB-13 early spike, which already builds a minimal `apps/site`.

---

## Round 1b — Owner decisions and resolutions (2026-11-06)

All FE items are approved as principles; the memlog has the full wording.

**FE-1 (amended): SCSS Modules + CSS custom properties.** One boundary:
- **CSS custom properties:** anything theme-, runtime- or inheritance-dependent, including every design token.
- **SCSS:** compile-time constants (breakpoints and media-query mixins), reusable patterns, calculations.
- **Rules:** `@use`/`@forward` only; no token duplicated as an SCSS variable.

**FE-2 ownership policy:**

| Artifact | Role | Changes by | CI |
|---|---|---|---|
| `DESIGN.md` (UX spine) | Approved design reference; initial import source | `bmad-ux` Update only | Read for the drift report |
| `packages/public-ui/tokens/tokens.json` | **Implementation source of truth**; `reconciledWith` = hash of DESIGN.md's token sections; `divergences` = reviewed differences with reasons | Code review | — |
| `tokens.css`, `tokens.ts` | Generated, committed | Generator only | **Blocking:** regenerate and diff |
| Contract-drift report | DESIGN.md token values vs `tokens.json` | — | **Warning on PRs; blocking only at the pre-Launch release gate**, unless each difference is a listed divergence |

Prose edits to DESIGN.md never affect CI, because only the token sections are hashed.

**FE-5 correction:** see the struck-through line in FE-5.

**FE-7: the three CSP delivery options, compared in SP-F1.**

| | 1. Per-page hashes in HTTP headers | 2. Meta CSP inserted first in `<head>` | 3. Our bootstrap scripts as external files |
|---|---|---|---|
| Covers | Every directive | Not `frame-ancestors`, not Report-Only; scripts *before* the meta tag aren't covered, so it must be the first element after `<meta charset>` | Removes *our* inline scripts. Next's per-page RSC payload scripts remain inline and still need hashes |
| Host dependency | Needs per-path header rules at our page count. Some hosts cap rule counts (Cloudflare Pages documents 100 `_headers` rules), so it may need an edge function | None (post-build HTML rewrite) | None; costs one small, blocking, cacheable request (check LCP) |
| Likely combination | 3 + 1 where the host supports it at scale; otherwise 3 + 2. Header-only directives (`frame-ancestors`, HSTS, etc.) always in real headers | | |

`unsafe-inline` is **not** a pre-approved fallback.

**FE-8:** budget measured per route (Homepage, Work index, Project, Case Study), including shared and route-specific chunks and main-thread execution. +25 KB is a provisional candidate only.

**FE-9:** the schema includes nesting limits, URL validation and reference validation. The renderer is hardened independently (no `dangerouslySetInnerHTML`; link schemes re-checked at render). **SP-F4: editor PoC** (Tiptap ↔ schema round-trip, paste, unsupported nodes, keyboard accessibility, Preview and immutable revisions) before Tiptap is locked.

**FE-10 additions, enforced in CI:**
- Server/Client Component boundary checks: `server-only`/`client-only` markers; no `use client` in shared roots.
- Browser-safe `packages/contracts`.
- Node-only modules banned from client bundles.
- No circular imports.

**Validation gates retained:**
- SP-F1 (CSP);
- SP-F2 (JS baseline);
- SP-F3 (head scripts);
- **new SP-F4** (editor PoC).
