---
type: epic
title: "The Owner uploads images that are safe and optimized"
parent: initiative-portfolio-cms
covers: [R34, R54]
after: []
refined: true
risk: high
status: done
---

# The Owner uploads images that are safe and optimized

## Description

Validated, metadata-stripped, re-encoded uploads with per-asset keys and responsive WebP variants, usage-site alt text, inline images in every rich-text field through the shared editor, only referenced and authorized media in builds, owner-only draft media, media in the nightly backup. No ordinary media deletion in v1 (Simplification 2).

## Outcome

The Owner publishes images safely, and they are optimized for visitors.

## Done when

- The former SP-M1..M3 questions are answered in 15.1 and 15.2; upload validation and metadata-stripping tests pass; an image in use cannot be deleted (tested); a deleted or lost image is recoverable: 7-day soft delete on the media bucket and a locked copy in the backup, restored once in 11.7's rehearsal, for epic 19's restore drill.

## Boundaries

- Not here: the Launch restore drill itself (epic 19).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-16, AD-21 (media in the backup)

## Notes

- Waits on epic-backups-restore because: the backup that holds the media (11.7).
- Waits on epic-case-studies-adrs because: content references and dependency protection across types.
- Closed 2026-12-23. Stories 15.1 (4f68e6a) and 15.2 (ce64e59) are done. Object versioning was never set up; what it was for is covered another way, so the criterion now names that (Owner, 2026-12-23):
  - *Overwriting:* object names contain the asset's id and hash, and a repeated upload writes the same bytes, so there are no older versions to keep.
  - *Deletion:* the CMS cannot delete media, and the database refuses to delete an image in use (integration test, 15.1). The bucket keeps anything deleted for 7 days (soft delete; the setting was verified on staging, an undelete was not tried).
  - *Loss of the bucket:* the backup job stores every master and variant in Cloudflare R2, locked without an end date; overwriting and deleting with the job's own token were refused (11.7, `docs/staging-checklist.md`).
  - *Restore:* the rehearsal decrypted all 12 image files and each master matched its hash. Writing them back into a bucket is proven only by the local rehearsal (`tooling/backup/test-local.sh`), not on Google Cloud; the full drill with media is 19.2's.
- Gates SP-M1, SP-M2 and SP-M3 were removed as spikes on 2026-12-09; 15.1 and 15.2 checked what they asked (architecture, Validation Gates).
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). The 72-hour backup-aware deletion gate and backup manifests are replaced by object versioning (AD-21 amended, Simplification F); SP-M3 no longer depends on the lane.
