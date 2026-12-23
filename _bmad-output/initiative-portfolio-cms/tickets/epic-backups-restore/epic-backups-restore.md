---
type: epic
title: "Content survives a disaster and the Owner is alerted"
parent: initiative-portfolio-cms
covers: [R54]
after: []
refined: true
risk: high
status: done
---

# Content survives a disaster and the Owner is alerted

## Description

One story (11.7, Simplification 2): managed PostgreSQL backups plus an encrypted dump every 12 hours, with the media, to separate storage with a heartbeat alert, offline key escrow, the admin CLI post-restore step, one timed restore rehearsal (MV-5) and a short ops runbook. Done before real content is entered.

## Outcome

The Owner can lose the database and get the content back within 24 hours, and is alerted if backups stop.

## Requirements

- R1 (parent R54): at most 24 hours of data loss and restore within 24 hours, through managed backups plus an independent encrypted copy with its own alerting.
- R2 (AD-21): the dump job can neither delete nor overwrite a dump for 30 days, nor an image ever; the key is escrowed offline; after a restore, db_epoch is regenerated, sessions revoked and content_version raised, and nothing rebuilds until the Owner presses Rebuild site.

## Constraints

- Stories follow the delivery workflow in CLAUDE.md and definition-of-done.md: compact plan, one review, honest implemented vs verified status.

## Done when

- 11.7 is done with its rehearsal time recorded.

## Boundaries

- The Launch restore drill with media is 19.2.

## References

- parent — _bmad-output/initiative-portfolio-cms/initiative-portfolio-cms.md, Requirements
- architecture — _bmad-output/initiative-portfolio-cms/architecture-portfolio-cms/architecture-portfolio-cms.md, AD-21, AD-22; Validation Gates MV-5

## Notes

- Decision: 2026-12-09, Owner (Simplification 2, `../../simplification-proposal-2026-12-09.md`). Re-sliced as above; the merged, removed and replaced entries are dropped through their plans and named in the surviving entries. Older Notes below are history.
- Waits on epic-staging-delivery because: the staging database and secret inventory.
- Waits on epic-publish-project because: site_state, the export and the Decide step (9.6, 9.18), for the post-restore procedure and MV-5 only; backups and alerting start as soon as staging holds valuable data.
- Gates: MV-5 (none has run; see architecture Validation Gates).
- Waits on epic-project-content-api because: the 412 `restored` check (5.3); and on epic-owner-auth because: session revocation checked in MV-5 (7.4).
- Decision: 2026-11-07, Owner (Simplification F; REPLAN by Sofia). Epic re-sliced to 11.7 (managed backups, new, first), 11.1 (encrypted off-provider dump with heartbeat), 11.4 (offline key and restore procedure), 11.6 (post-restore procedure, new semantics) and 11.5 (MV-5).
- Dropped: 2026-11-07. 11.2 (backup manifests under the backup policy: removed by the Simplification, no backup policy endpoint) and 11.3 (heartbeat monitor: merged into 11.1).
- Waits on epic-publishing-hosting-validation because: the managed backup window recorded in V1 and the host decision record (through 4.1).
