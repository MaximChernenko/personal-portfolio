---
type: epic
title: "Content survives a disaster and the Owner is alerted"
parent: initiative-portfolio-cms
covers: [R54]
after: []
refined: true
risk: high
---

# Content survives a disaster and the Owner is alerted

## Description

Managed backups plus an independent copy (re-sliced 2026-11-07, Owner-approved Simplification F): the provider's managed PostgreSQL backups or PITR are configured and their recovery window verified; a lightweight scheduled encrypted pg_dump goes through the read-only backup role to independent storage at a separate provider, with an external heartbeat emailing after 26 h of silence and an offline-escrowed key. The post-restore procedure regenerates db_epoch, revokes sessions and keeps auto_rebuild_enabled false until the Owner reviews the diff against the deployed site, then raises content_version above the deployed version. The MV-5 rehearsal restores into scratch PostgreSQL and records elapsed time against 24 h. No manifests, backup policy endpoint or deletion gates.

## Outcome

The Owner can lose the staging database and get the content back within 24 hours, and is alerted if backups stop.

## Requirements

- R1 (parent R54): the staging DB is backed up at least daily (at most 24 h loss) and restorable within 24 h, through the provider's managed backups plus an independent encrypted copy with its own alerting.
- R2 (architecture AD-21, amended 2026-11-07): provider-managed PostgreSQL backups or PITR are on and their recovery window and restore capability verified; plus a scheduled encrypted pg_dump through the read-only backup role to independent storage at a separate provider or account (30-day retention baseline) that the job cannot delete or overwrite; no backup manifests, backup policy endpoint, deletion gates or custom orchestration.
- R3 (architecture AD-21, AD-22): the dump job pings an external monitor on success and the monitor emails the Owner after 26 h without a ping; the encryption key is escrowed offline (password manager plus a second offline copy), never only in CI or the hosting account.
- R4 (architecture AD-21, Validation Gates MV-5): after any restore, db_epoch is regenerated, all sessions are revoked and auto_rebuild_enabled stays false until the Owner reviews a diff of the restored live set against the deployed site; re-enabling raises content_version above the deployed version; a restore never auto-publishes; the MV-5 rehearsal records elapsed time against 24 h.

## Constraints

- Backups start with the first valuable staging data, not after epic 9 (Owner Decision); only MV-5 waits on epic 9.
- Every story carries explicit, testable acceptance criteria and a Definition of Done (initiative Decision 2026-11-07; shared DoD in definition-of-done.md); significant or unfamiliar work adds a can-explain-it note.

## Done when

- Managed backups and the encrypted off-provider dump with its external heartbeat are active from the first story that puts valuable data in the staging database, not postponed behind epic 9 (Owner Decision 2026-11-07).
- The managed recovery window is verified by a provider restore; the dump credential cannot delete or overwrite; the key is escrowed offline.
- The post-restore procedure is implemented and tested (db_epoch, sessions, auto_rebuild_enabled, diff, content_version).
- MV-5 rehearsal done once schema and live content exist (story-level wait on epic 9); elapsed time recorded against 24 h.

## Boundaries

- Not here: media backups (epic 15), the Launch restore drill and production backups (epic 19).

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-21, AD-22; Validation Gates MV-5

## Notes

- Waits on epic-staging-delivery because: the staging database and secret inventory.
- Waits on epic-publish-project because: site_state, the export and the Decide step (9.6, 9.18), for the post-restore procedure and MV-5 only; backups and alerting start as soon as staging holds valuable data.
- Gates: MV-5 (none has run; see architecture Validation Gates).
- Waits on epic-project-content-api because: the 412 `restored` check (5.3); and on epic-owner-auth because: session revocation checked in MV-5 (7.4).
- Decision: 2026-11-07, Owner (Simplification F; REPLAN by Sofia). Epic re-sliced to 11.7 (managed backups, new, first), 11.1 (encrypted off-provider dump with heartbeat), 11.4 (offline key and restore procedure), 11.6 (post-restore procedure, new semantics) and 11.5 (MV-5).
- Dropped: 2026-11-07. 11.2 (backup manifests under the backup policy: removed by the Simplification, no backup policy endpoint) and 11.3 (heartbeat monitor: merged into 11.1).
- Waits on epic-publishing-hosting-validation because: the managed backup window recorded in V1 and the host decision record (through 4.1).
