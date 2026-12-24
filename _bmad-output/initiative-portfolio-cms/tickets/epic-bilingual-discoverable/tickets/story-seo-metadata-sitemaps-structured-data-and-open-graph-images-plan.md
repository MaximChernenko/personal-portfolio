---
title: 'Story 18.1: SEO metadata, sitemap, structured data and link previews'
type: 'feature'
ticket: '1'
created: '2026-12-24'
status: 'done'
baseline_revision: 'a01b770c5c8b93f9f2b7fe50fe921cf6e110def7'
route: 'full'
route_source: 'auto'
risk: 'medium'
review: 'quick'
review_source: 'pinned'
lenses_ran: ['quick']
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Pages have titles only. Most share the Homepage's description, `/` has a relative canonical link, and there are no alternates, sitemap, robots file, structured data or link previews. Nothing says how a production build becomes indexable.

**Approach:** Build all of it in `apps/site` with Next.js's own metadata API, from the export that exists today. Two build settings, the site's origin and an indexing switch that is off by default, are all that differs between staging and production, so the domain can be chosen later (19.1).

## Boundaries & Constraints

**Always:**
- Every value comes from the validated export or the dictionaries: live, public content only.
- Metadata is in the language of the content shown, not of the address (FR-16).
- An unset, malformed or contradictory setting stops the build or the release. It never results in an indexable site.
- Every new public file of a Project or ADR page is on the list the removal check asks (AD-11).
- **Guarantees (Owner, 2026-12-24):**
  - **G1. Preview images are local and deterministic.** They use only fonts and assets in the repository. No external font or emoji request is possible, and no page content reaches a third party: text the font cannot draw takes the fallback card, and any request the renderer still tries is refused and fails the build. The same content gives the same bytes.
  - **G2. `hreflang` is reciprocal and genuine.** Each page names the other and itself, and only pages with content of their own in that language are named, never an English Fallback.
  - **G3. Verified removal covers preview images.** The check asks for the `og.png` of the Project and of each of its ADRs, in both languages, whichever languages the withdrawn version had.
  - **G4. Production stays `noindex` until the Owner enables indexing at Launch sign-off (20.2).** No workflow, provisioning script or default sets the switch.

**Never:** a CMS field, export version, migration, dependency, CI job or browser test in CI; analytics; a slug change or redirect; per-page illustrations; the production environment, domain or Search Console (19.1, 20.2); the 18.2 indicators.

**Owner decisions, 2026-12-24** (D1 to D8 as recommended; one story, at its full plan length):
- **D1. Two settings.** `SITE_ORIGIN` is required. `SITE_INDEXABLE` is `true` or absent. Production can therefore be deployed and filled while still `noindex`, and opened at sign-off (20.2). `true` is refused for a staging release and for a `pages.dev`, loopback or non-HTTPS origin.
- **D2. English Fallback.** A Ukrainian address that shows English content has the English page as canonical, no alternates and no sitemap entry. The same goes for an ADR without a translation.
- **D3. Alternates.** `en`, `uk` and `x-default` (the English page), only where both languages exist. `/` keeps `/en/` as canonical and is not in the sitemap. The Work index counts as available in both.
- **D4. Staging robots.** `robots.txt` allows crawling, because a blocked crawler never sees `noindex` and link previews would fail. It names no sitemap, and `sitemap.xml` is empty.
- **D5. Not-found pages** carry `noindex` and no canonical, alternates or preview. This settles F11: `/en/404` may keep answering 200 on Pages. Unknown paths keep answering 404.
- **D6. Preview images.** One 1200×630 PNG per page at `<page>og.png`: section, title, name and professional title in the dark theme. If any character is not in our font, the card shows fixed text only (the static fallback).
- **D7. Structured data.** One `Person` on the Homepage: name, job title, description, address, GitHub and LinkedIn. No employer, e-mail, Experience or Education, so no Anonymized name has a way in.
- **D8. No `lastmod`** in the sitemap: the export has no per-item date, and a build date would be false.
- **D9. SEO check in Verify.** The existing Verify step of `deploy-site` also checks the SEO files. No separate CI job.
- **D10. Staging origin.** `SITE_ORIGIN` in the GitHub environment `staging-site-build` holds the existing staging origin. Staging stays non-indexable.

## I/O & Edge-Case Matrix

| Scenario | State | Expected |
|---|---|---|
| Bilingual page | EN and UK exist | Own title, description and canonical; the same three alternates on both pages; both in the sitemap |
| Fallback page | `/uk/`, English content | D2; English title, name, description, image and `og:locale` |
| Not indexable | Staging, or switch absent | `X-Robots-Tag: noindex` everywhere, D4; canonical and previews still absolute |
| Indexable | Production, `true` | No such header on the domain, still one on `*.pages.dev`; `robots.txt` names the sitemap |
| Contradiction | Staging with `true`; production with `pages.dev` | Release or build fails; the old site keeps serving |
| No Projects or ADRs | Empty live set | Build passes; the sitemap has the six fixed pages |
| Long or multi-block summary | Rich text | First block with text, plain, at most 160 characters, cut at a word |
| Hostile text | `</script>`, quotes, `&` | Escaped in tags and in JSON-LD |
| Emoji or CJK in a title | Not in the font | Fixed-text card; no network request |
| Item unpublished | Next build | Its pages and image are gone, it is not in the sitemap, and the check asks for `og.png` |

</frozen-after-approval>

## Code Map

- `apps/site/app/**/{layout,page}.tsx` -- seven `generateMetadata`. The locale layout's description is inherited by every page.
- `apps/site/app/cms-link.ts` -- the pattern for an origin setting (strict parse, build fails).
- `apps/site/app/site-export.ts`, `site-addressing.ts` -- `siteExport()`, `siteRouteHref`; `NO_PROJECTS_PARAM` for empty routes.
- `packages/contracts` -- `availableLocales`, `fallback`, `lang` (per ADR too), `richTextBlockTexts`, `PAGE_DATA_FILES` (read by `apps/api/src/application/removal-check.ts`; `invalid-export.test.ts` compares it with a real build).
- `packages/public-ui/src/site/dictionaries.ts` -- `siteTitle`, `documentTitle`, section names; `tokens.ts` has the card's colours.
- `tooling/site-release/{release,verify,csp}.mjs` -- `headersFile`, the Verify gates; `inlineScripts` already skips JSON-LD.
- `.github/workflows/deploy-site.yml` -- the build job reads `SITE_EXPORT_URL` only. `SITE_ORIGIN` is set in its environment since 2026-12-24 (D10), not read yet.
- Leave alone: Preview, the shared page components, the deploy job.

## Tasks & Acceptance

**Execution:**
- [x] `packages/contracts/src/page-files.ts` (+ tests; API removal tests) -- add `og.png` to both lists (G3); the API test expects it for the Project and each ADR in both languages.
- [x] `apps/site/app/site-settings.ts` (new, + test) -- D1.
- [x] `packages/public-ui/src/site/dictionaries.ts` -- descriptions for Work and Profile in both languages, without inflecting the name; draft copy for the Owner.
- [x] `apps/site/app/page-metadata.ts` (new, + test) -- one pure function from a `RouteRef` and the export to `Metadata`, plus the list of indexable pages. Every page, `/` and the 404s use it.
- [x] `apps/site/app/{robots,sitemap}.ts` (new) -- `force-static`, from the same list.
- [x] `apps/site/app/json-ld.tsx` (new, + test) -- the one serializer (escapes `<`, `>`, `&`, U+2028/9) and the `Person`; on the Homepage, outside the component Preview shares.
- [x] `apps/site/app/og-card.tsx` (new, + test), five `og.png/route.tsx`, `app/fonts/og/*.ttf`, `fonts/README.md` -- D6, G1. `og:image:alt` repeats the card's words, so the text scan covers them.
- [x] `apps/site/package.json` -- fixture builds use `https://site.example.test`, indexable.
- [x] `tooling/site-release/release.mjs` (+ test) -- the header follows D1; `pages.dev` rules for production.
- [x] `tooling/site-release/verify.mjs` (+ test), `static-host.mjs` -- the SEO check (D9): one absolute canonical per page on one origin; alternates reciprocal and never a page whose canonical is another (G2); sitemap, `robots.txt` and the `noindex` header agree; every preview address has its file and every `og.png` its page. Findings name files by number, as today.
- [x] `.github/workflows/deploy-site.yml`, `provision.sh`, `deploy-site-wiring.test.mjs` -- check and pass `SITE_ORIGIN`; never set the switch (G4), and a wiring test says so.
- [x] `apps/site/build-tests/` , `e2e/site/locale-routing.spec.ts` -- both modes on real builds; the canonical is now absolute.
- [x] AD-11, AD-12, AD-19, `docs/operations.md`, `docs/staging-checklist.md`, 19.1 and 20.2 tickets -- the settings, the hand-over and the checks below.

**Acceptance Criteria:**
- Given an indexable build, when its files are read, then every page but `/`, fallbacks and 404s is its own canonical, alternates are reciprocal, and the sitemap lists exactly those pages.
- Given a build without the switch, when it is released, then every response carries `noindex` and no file lists an address for crawlers.
- Given the fixture's Anonymized and Owner-only values, when all output is scanned, then none is in metadata, JSON-LD or an image's text.
- Given any page with a preview, when its image address is resolved, then it is a PNG of 1200×630 under 300 KB with correct Ukrainian letters.
- Given the network is blocked, when the cards of the fixture and of a title with emoji and CJK are rendered twice, then both runs succeed with identical bytes and no request is tried (G1).
- Given a Project with ADRs is withdrawn, when its removal is checked, then every `og.png` of it is asked in both languages, and one that still answers prevents "verified" (G3).
- Given a production release without the switch, when it is prepared, then it is `noindex` and passes Verify (G4).
- Given a new domain, when `SITE_ORIGIN` and `SITE_INDEXABLE` change, then no code changes.

## Implementation Notes

Where the code differs from the Code Map or decides what the plan left open:

- **The release reads the settings from the build, not from its environment.** `tooling/site-release/seo.mjs` (new) takes the origin from the Homepage's canonical link and indexability from `robots.txt`, so the header and the content cannot disagree, and no workflow has to name the switch. Verify's SEO check is in the same file.
- **`app/card-text.ts`** (new) holds the card's words and the list of characters it can draw, apart from the renderer, so `og:image:alt` describes the card that is really drawn (a fixed card says "Portfolio"). A test compares the list with both font files.
- **`data:` addresses pass the network guard:** the renderer loads its own WebAssembly from one. Every other `fetch` is refused and fails the build. The test also blocks sockets.
- **A production release for a `pages.dev` origin is refused also without the switch**, as the matrix row reads.
- **CI's release dry run is now a production one** (`ci.yml`, no new job): the fixture build is indexable, which staging refuses. The build tests release and verify the staging form.
- **`provision.sh`** sets the build job's `SITE_ORIGIN` in `cloudflare`, where the address is known.
- **An ADR's description** is the start of its Decision. A page's own `/uk/…/og.png` stays its preview on an English Fallback, drawn in English.
- **Bundle check:** the new file routes are listed as routes without browser code.

## Plan Change Log

**2026-12-24, Owner refinements before the commit** (they amend two rows of the matrix and D6; the approved block above keeps its original wording):

- *Descriptions* over 160 characters end after the last whole sentence that fits, else after a clause, else after a word, the last two with "…". CMS text needs no SEO length.
- *Preview titles:* common signs the font lacks are replaced (→ becomes ›), emoji are left out, and the fixed card stays for what still cannot be drawn, such as CJK. The page's own title is unchanged.
- *Approved:* the EN and UK copy, the ADR description from its Decision, and CI's production-mode dry run as verification only. A wiring test proves that its job has no secret, environment, upload or deployment.

**2026-12-24, Owner approval:** the preview cards, the EN and UK metadata copy and the final refinements are approved. Commit, push and PR are authorized; the merge waits for its own approval.

## Review Triage Log

Quick lens, 2026-12-24: every acceptance criterion met, four findings, all patched.

| # | Finding | Verdict | Evidence | Route |
|---|---|---|---|---|
| 1 | A short title with long words takes more lines than the card holds; the last is cut, while the image's alternative text states the whole title | medium | Rendered: "Керування впровадження впровадження документами" lost its last word | patch: the size now follows the counted lines (`titleSize`, tested) |
| 2 | Only the title is composed (NFC); a decomposed "й" in the Owner's name or professional title turns every card of that language into the fixed one | medium | `isDrawable` reads every word, and nothing upstream composes text | patch: name and professional title too, tested |
| 3 | The SEO check accepts a canonical that is another page, and a bilingual page without alternates | medium | `checkSeo` asked only whether the target is a page of its own; no page is wrong today | patch: two more findings, tested |
| 4 | The new `SITE_ORIGIN` error names a README section that no longer exists | low | README has "Staging" only | patch: names `docs/operations.md` |

## Design Notes

**Measured in a throwaway build (Next.js 16.4.5, 2026-12-24):**
- Next's `opengraph-image` file convention exports a file without an extension, which a static host would not serve as an image. A route handler in a folder named `og.png` exports a real `.png`. It must list every parameter itself, the locale included.
- The image renderer does not read WOFF2. Two of our faces unpack to TTF (301 KB together, build only, never served).
- For a character its font lacks, the renderer sends the text to Google Fonts, or fetches the emoji from a CDN. Hence the check before rendering in D6. A test renders every accepted character with the network blocked.
- Cards are 27–66 KB. The whole site builds in about 5 s.

**Why no version in the image address:** a `?v=` would refresh previews sooner, but an edge copy under that address would escape the removal check, which asks the plain one.

**Risks:**
- *Copies outside our control.* LinkedIn, Slack and search engines keep their own copy of a title, description and image after a removal. Page text has the same limit today (AD-12). 19.3's runbook should name their refresh tools.
- *Stale image at the edge.* On `pages.dev` a removed image can stay cached for days, like today's images. The check then reports a cached copy, not "removed". In production the purge covers it.
- *Next's data files (`.txt`)* repeat page text and carry no `noindex` in production. Nothing links to them; Search Console is checked after Launch.

## Verification

**Commands:**
- The full gate of CLAUDE.md "Local verification", once, on the final tree -- every step passes; the bundle check shows no image code in the browser.
- `pnpm test:e2e:cross-engine` -- the `<head>` changes on `/`, where the early language redirect runs.
- `release.mjs` and `verify.mjs` on the fixture export, as staging and as production -- pass; the two contradictions fail.

**Manual, before review:** the cards of each page type in both languages, and the draft descriptions, shown to the Owner.

**Staging, after the merge:** on both Homepages, a Project and an ADR: `noindex` header, absolute canonical, reciprocal alternates; `robots.txt` without a sitemap, `sitemap.xml` empty; `og.png` answers `image/png`; `/en/404` carries `noindex`, an unknown path answers 404; validator.schema.org reports no error; a real link preview in one messenger; withdraw a synthetic Project and see its `og.png` checked.

**Production, recorded for 19.1 and 20.2:** first deployed without the switch and checked as staging is; at sign-off, `SITE_INDEXABLE=true` and a rebuild; then no `noindex` on the domain, still one on `pages.dev`, the sitemap equal to the live pages, the domain in every address, Search Console accepts the sitemap, and the LinkedIn preview is right.

**Results on the final tree, 2026-12-24** (local macOS, Node 26.13.0, PostgreSQL 18.6; after the review patches; uncommitted):

- Format, lint, motion lint, types, tokens, workflows and dependency audit: passed. Unit tests: 3,457. Integration tests: 790. Build tests: 15.
- Build and bundle check: passed, 17 routes, no image code in the browser.
- Release and Verify: the fixture as production (indexable, 21 pages, 16 in the sitemap) and as staging (`noindex`, nothing listed) pass; an indexable build for staging and a `pages.dev` build for production are refused.
- Browser and accessibility: Chromium 617 passed, Firefox 127 passed, WebKit 127 passed.
- After the Owner refinements (site, tests and docs only, so the integration, CMS, Firefox and WebKit results above were not rerun): format, lint, types, workflows, 3,481 unit tests, 15 build tests, site build, bundle check, the production-form release and Verify, and 350 Chromium site tests passed.
- The real host was checked after the merge (see "Closure").

## Owner Learning Summary (AI-generated)

- **Canonical and `hreflang` answer two questions.** Canonical: which address is the real one for this content? `hreflang`: where is the same page in another language? The answers must agree in both directions, or search engines ignore them. So one function decides both, and the sitemap uses it too.
- **An English Fallback is not a translation.** `/uk/…` with English text is the English page at a second address. Calling it Ukrainian would offer Ukrainian readers a page they did not search for.
- **`noindex` works only when a crawler may fetch the page.** Blocking crawlers in `robots.txt` hides the `noindex` from them, and the bare address can still be listed. Staging therefore allows crawling and says `noindex`.
- **The safe state is the one nobody has to set.** Without `SITE_INDEXABLE` the site stays out of search, and a contradiction stops the build. A forgotten setting costs visibility for a while; the opposite default could publish staging.
- **A library can make requests you never asked for.** The image renderer fetches fonts from Google for characters it lacks. The card now gets only characters it can draw, and every request is refused while it is drawn.
- **A link preview is a copy in someone else's cache.** Telegram showed the Nexus preview from before this story while the site was already right. Compare the served page first, then refresh the copy.

## Closure (2026-12-24)

`done` under definition-of-done item 8: criteria met, review findings resolved, CI green, and the Owner's approvals of the cards and copy, the merge and staging, all on 2026-12-24. Merged as **430492d** (PR #79, merge commit pinned to head 4dd2a38; three commits, 69ff093 to 4dd2a38, after the 17.2 closure a01b770). Times are UTC.

- **PR checks:** CI run 51652206994 passed on the final head, integration tests on PostgreSQL 18 included. CI runs no browser or accessibility tests; the local results are under "Verification".
- **`main` run 51653646147** (19:33 to 19:43): all 12 jobs passed on the first attempt. No migration; API revision `portfolio-api-staging-00035-t8l`; the site deployed at content version 23; Staging smoke passed.
- **Staging, automated:** all 13 pages, 12 preview images, `robots.txt`, `sitemap.xml` and the not-found paths passed, again after the withdrawal below. validator.schema.org: one `Person` on each Homepage, no errors, no warnings.
- **Staging, the Owner:** Telegram previews; a new Project with an ADR published (run 51658767621, content version 24, 17 pages) with its cards; its withdrawal (run 51659425914, content version 25), which reached "Removed — verified" in the CMS; then its deletion. All staging checks are complete. Details in `docs/staging-checklist.md`, row "Search engines and link previews".
- **The old Nexus preview in Telegram** was Telegram's own cache: the served page and image were right, and `?v=2` showed the new card. No code change.

**Not seen on the real host:** `hreflang` on the Homepages and the Profile page, because the staging Profile has no Ukrainian version; tests and builds cover it, and the production row of the checklist checks it on real content.

**Handed on:** production settings to 19.1, turning indexing on to 20.2 (their tickets and the checklist).
