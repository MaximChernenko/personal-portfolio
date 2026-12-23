-- The NDA checklist's approvals (story 16.1; AD-4, AD-9, FR-37). Runs as
-- portfolio_migrator in one transaction. Expand-only: one new table and its
-- grants, so the deployed API keeps working unchanged.
--
-- nda_confirmation: one row per published revision whose Publish needed the
-- NDA-safe Publishing Checklist and confirmed it. Publish writes it in the
-- transaction that writes the revision, so the two exist together or not at
-- all. It names the revision and the checklist version confirmed; the time is
-- the database's. It never expires: not with a later draft, a Publish of
-- another item, a rebuild, a restore that holds both or a newer checklist
-- version. A newer revision needs its own row.
--
-- The primary key is the revision, so a revision has at most one approval,
-- and none can point anywhere else. It goes with its revision (CASCADE), which
-- goes only with its item.
--
-- Whether a row makes a revision publishable is decided in one place,
-- src/domain/nda.ts, by Publish, the export and the build's image route.
--
-- Grants: the 0001 default privileges give portfolio_api full DML on every new
-- table, so all of it is revoked first. It reads, and inserts the two columns
-- that are its to say; it can neither set the time nor change or delete an
-- approval. portfolio_backup reads the table by 0014's default privileges.
--
-- Existing data: none, and nothing is backfilled. Until this story Publish
-- refused every NDA-sensitive version, so no published revision is one. A
-- sensitive revision without a row stays refused everywhere.
--
-- Rollback: keep this file. The table is harmless to an older API, but one
-- older than this story refuses the whole export once an approved sensitive
-- revision is live, so the public site stops updating: roll forward instead
-- (docs/operations.md).

CREATE TABLE nda_confirmation (
  revision_id bigint PRIMARY KEY REFERENCES published_revision (id) ON DELETE CASCADE,
  checklist_version integer NOT NULL CHECK (checklist_version >= 1),
  confirmed_at timestamptz NOT NULL DEFAULT statement_timestamp()
);

REVOKE ALL ON nda_confirmation FROM portfolio_api;

GRANT SELECT ON nda_confirmation TO portfolio_api;
GRANT INSERT (revision_id, checklist_version) ON nda_confirmation TO portfolio_api;
