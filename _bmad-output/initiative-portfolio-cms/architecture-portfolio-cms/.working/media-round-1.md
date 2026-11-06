---
title: "Media — Round 1 proposal"
status: proposal under review (not authoritative; the memlog is)
date: 2026-11-06
---

# Media — Round 1 proposal

Proposals **ME-1 to ME-8**. Media is **Launch scope** (FR-33 is deferred from the MVP), but its shape must be fixed now, because it interacts with publishing (PB-1, PB-10), Preview (PB-6) and backups (NFR-REL-3). No provider is chosen.

## 0. Requirements and constraints

| Source | Requirement |
|---|---|
| FR-33 | Upload, attach, alt text; meaningful images need alt text (Tier rules); decorative explicitly marked; unsupported types and oversize files rejected with a clear message; images optimized for the viewport within the performance budget; referenced assets can't be deleted |
| OQ-5 | Architecture sets accepted types and size limits before the FR-33 stories |
| DM-13 (F1–F4) | Immutable assets with storage key, MIME type, bytes, pixel dimensions, content hash; usage metadata (alt per locale, decorative, Illustrative) at the usage site; delete blocked by `working`/`live` references; **draft-only media never publicly reachable** |
| FR-19, PB-10 | No non-live content through infrastructure we control, including historical deployment URLs |
| PB-6 | Preview shows draft media, Owner-only, uncached |
| NFR-REL-1 | Published pages, *including their images*, load with the API and database down |
| NFR-PERF-1 | LCP ≤ 2.5 s, CLS ≤ 0.1 on representative pages |
| NFR-REL-3/4 | Media included in daily backups and in the restore test from Launch |
| NFR-SEC-2 | XSS protection includes Media Asset attributes |
| NDA checklist item 3 | Images disclose no restricted screenshots or internal artefacts (human review stays) |
| UX | Media list shows where each file is used; rejected uploads name allowed types and sizes; upload progress and network failure are Architecture's (OQ-5/OQ-10) |
| Constraints | Free-first; portable; API sole database owner; repository may become public |

## ME-1. Where originals live

| | A. PostgreSQL `bytea` | **B. Private S3-compatible object storage, API-only access** | C. API host filesystem |
|---|---|---|---|
| Free-tier fit | Free databases are small; images inflate backups and restores | Several providers offer free storage tiers (amounts verified at Hosting) | Free hosts have ephemeral disks |
| Portability | High | High: the S3 API is a de-facto standard | Low |
| Backups | Together with content | Separate mechanism (ME-7) | — |

**Recommendation: B.** A private bucket; only `apps/api` holds credentials. Keys are **content-addressed**: `masters/<sha256>.<ext>`. An identical re-upload returns the existing asset.

## ME-2. Upload, validation and sanitization

**Path:** browser → CMS origin `/api/media` → API, streamed with a hard size limit.
- Single owner, few files: the simplest path that keeps validation on the server before anything is stored.
- Fallback if the CMS-origin proxy limits request size or duration (SP-M1): upload directly to the private bucket's `incoming/` prefix with a short-lived URL, then validate on the server before accepting.

**Validation, in order:**
1. Size limit (ME-8).
2. **File type from the bytes (magic numbers), never from the extension or the browser's MIME type.**
3. Decode with a pixel limit, to stop decompression bombs.
4. Accepted types only.

**Sanitization by re-encoding** with sharp (libvips; 0.35.x):
- Apply the EXIF orientation first. Sharp removes all metadata by default, including orientation.
- Then write a clean master: GPS, camera, author, XMP and IPTC are gone.
- **The raw upload is discarded**, so no metadata-bearing original is retained (privacy and NDA).
- Filenames are kept only as an Owner-facing label, never in public URLs.

**SVG is not accepted at Launch.** SVG is a document format that can carry scripts and external references (NFR-SEC-2). Diagrams are exported as PNG or WebP. Revisit only with a vetted sanitizer and a concrete need.

## ME-3. Variants

| | **A. Generate at upload, in the API** | B. Generate at publish, in the site build | C. External image service |
|---|---|---|---|
| Publish latency (SP-1) | Unaffected | Grows with every image | Unaffected |
| Exposure control | Variants are private until a release includes them | Same | URLs public at the provider; deletion semantics vary |
| Cost | API CPU and memory at upload (SP-M2) | CI minutes | Free tiers with limits; vendor |

**Recommendation: A.** At upload, produce responsive widths (proposal: 320, 640, 960, 1280, 1920 px, never upscaled) in **WebP**. Store them privately as `variants/<sha256>/<width>.webp`, and record their dimensions for the render model.
- **Why WebP only:** it is supported by every browser NFR-COMPAT-1 names (current and previous majors of Chrome, Edge, Firefox and Safari, including their mobile versions).
- **Why not AVIF:** it compresses better, but encodes much more slowly on small CPUs. Add it later only if SP-M2 shows it's affordable.

## ME-4. Public delivery: inside the release (ties to PB-1 and PB-10)

| | **A. Copied into each release** | B. Public bucket or CDN with immutable hashed URLs |
|---|---|---|
| NFR-REL-1 | ✓ Part of the static release | ✓ if the bucket is up |
| Draft media never public (F4) | ✓ Only assets referenced by the release's live revisions are copied | Needs a promotion step per asset |
| Unpublish or redaction | ✓ The next release omits the asset; superseded releases are purged (PB-10) | ✗ The object stays reachable unless separately deleted; another "historical exposure" surface |
| Publish time / release size | Grows with the media referenced by the live site (dedup across releases depends on the host, SP-M3) | Unaffected |
| Moving parts | None new | Bucket policy, deletion jobs, cache purges |

**Recommendation: A.** The build copies `variants/<sha256>/*` for exactly the assets referenced by the release into `/media/<sha256>/<width>.webp`. Pages reference them through `srcset`/`sizes`, with `width`/`height` from the render model (CLS). Media inherits every PB-10 guarantee instead of needing its own.
- **Migration path:** if SP-M3 shows release size or upload time is a problem, move to B, with explicit deletion on Unpublish and a separate exposure review.
- **Image component:** the static export has no default `next/image` optimizer. `packages/public-ui` renders `<img srcset>` (or `<picture>`) from the render model. Using `next/image` with a custom loader is a Frontend-step detail.

## ME-5. Preview (draft) media

- `GET /api/media/<asset-id>/<width>`, served by the API through the CMS origin.
- Policy `owner` with `Cache-Control: private, no-store`.
- The Preview render model points image URLs here, while the public render model points to `/media/…` in the release. Same components, different URL builder (PB-6 parity checks include images).

## ME-6. Deletion and cleanup

- **Database:** DM-13 F3 applies: `RESTRICT` while any `working` or `live` reference exists.
- **Storage:** deleting an unused asset removes its row in a transaction and writes an outbox entry. Object deletion happens after commit and is retried lazily (same pattern as PB-4).
- **Orphan sweep:** objects with no row are found and removed during an occasional, idempotent sweep.
- **Already-published copies** disappear from public delivery when the next release omits them and superseded releases are purged (PB-10). No revocation claim beyond our infrastructure.

## ME-7. Backups (Launch)

- Masters are the only irreplaceable media; variants can be regenerated.
- Requirement for the Hosting/Ops step: masters are backed up at least daily, alongside the database, using provider-native features where available (versioning or replication). The restore test (NFR-REL-4) includes regenerating variants from restored masters.

## ME-8. OQ-5 limits (provisional)

| Limit | Proposal | Why |
|---|---|---|
| Accepted input types | JPEG, PNG, WebP | Covers screenshots, diagrams and photos; detected from bytes |
| Not accepted | SVG, GIF, HEIC, AVIF input, PDF | Security (SVG), complexity, or no need yet |
| Max file size | 10 MB | Generous for 1920 px outputs; bounds memory use |
| Max pixels | 40 megapixels | Decompression-bomb guard; tested in SP-M2 |
| Output | WebP variants (ME-3), quality tuned in SP-M2 | NFR-PERF-1 |

The CMS message names these limits exactly (UX). Upload progress and failure behaviour follow EXPERIENCE.md; the API returns `413`/`415`/`422` with RFC 9457 problem details.

## Spikes (Launch-phase; not part of the MVP gate)

- **SP-M1:** upload through the CMS-origin proxy: size and time limits; streaming.
- **SP-M2:** sharp on the candidate API host: memory and time per upload at 40 MP; WebP quality settings; whether AVIF is affordable.
- **SP-M3:** release size and file count with realistic media on candidate hosts; whether hosts skip unchanged files on upload; effect on SP-1 publish latency.

## What is decided vs deferred

- **To decide now:** ME-1 to ME-8 as architecture.
- **Deferred to Hosting:** the storage provider, bucket configuration and backup mechanism.
- **Deferred to the Frontend step:** the image component details.
- **Deferred to SP-M1..3:** limits tuning and the fallback upload path.
