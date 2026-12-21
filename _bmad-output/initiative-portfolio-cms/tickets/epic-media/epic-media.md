---
type: epic
title: "The Owner uploads images that are safe and optimized"
parent: initiative-portfolio-cms
covers: [R34, R54]
after: []
refined: true
risk: high
---

# The Owner uploads images that are safe and optimized

## Description

Validated, metadata-stripped, re-encoded uploads with per-asset keys and responsive WebP variants, usage-site alt text, inline images in every rich-text field through the shared editor, only referenced and authorized media in builds, owner-only draft media, media in the nightly backup. No ordinary media deletion in v1 (Simplification 2).

## Outcome

The Owner publishes images safely, and they are optimized for visitors.

## Done when

- SP-M1..M3 evidence recorded; upload validation and metadata-stripping tests pass; restrict-on-reference and object-versioning retention tests pass; media backups verified for epic 19's restore drill.

## Boundaries

- Not here: the Launch restore drill itself (epic 19).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-16, AD-21 (media object versioning); Validation Gates SP-M1..M3

## Notes

- Waits on epic-backups-restore because: the DB backup retention baseline that media object-version retention must meet.
- Waits on epic-case-studies-adrs because: content references and dependency protection across types.
- Gates: SP-M1; SP-M2; SP-M3 (none has run; see architecture Validation Gates).
- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Sliced into the stories in `tickets/tickets.toml`, each with explicit criteria; no separate refinement. Older Notes below are history.
- Decision: 2026-11-07, Owner (Simplification; REPLAN by Sofia). The 72-hour backup-aware deletion gate and backup manifests are replaced by object versioning (AD-21 amended, Simplification F); SP-M3 no longer depends on the lane.
