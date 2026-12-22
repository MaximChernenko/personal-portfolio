-- Public ADR numbers (story 14.2; AD-4, AD-5, AD-8). Runs as
-- portfolio_migrator in one transaction. Expand-only: one new table, so
-- Save, Discard, Publish, Read, List and the export of the deployed API keep
-- working unchanged.
--
-- project_adr_number is an append-only registry: one row per ADR section that
-- a Publish has numbered, holding the section's id (the UUID in the Project
-- body) and its permanent number within the Project, the <n> of
-- /<locale>/work/<slug>/adr/<n>/. The number is never stored in a body and no
-- Save carries one.
--
-- - One number per ADR (the primary key) and one ADR per number (UNIQUE), for
--   every role: AD-4's database backstop behind Publish, which assigns
--   max + 1 in authored order under the item's row lock.
-- - Removing an ADR from the body keeps its row, so its number stays
--   reserved. A rejected Publish rolls its rows back, so it assigns nothing.
-- - A row is never changed: the BEFORE UPDATE trigger refuses every UPDATE by
--   every role (restrict_violation, 23001), ENABLE ALWAYS like 0004's
--   published_revision_immutable. The table owner or a superuser can still
--   disable, drop or replace it; reviewed migrations are the control.
-- - Deleting the Project (no path today) removes its rows. Its slug stays a
--   tombstone in slug_registry, so no ADR URL can be taken by another item.
--
-- Grants: the 0001 default privileges give portfolio_api full DML on a new
-- table; it keeps SELECT and a column-level INSERT only.
--
-- Locks: creating the foreign key takes SHARE ROW EXCLUSIVE on project, which
-- waits for a Project create in flight and is held for this one statement
-- batch; nothing is scanned.

CREATE TABLE project_adr_number (
  item_id bigint NOT NULL REFERENCES project (item_id) ON DELETE CASCADE,
  adr_id uuid NOT NULL,
  number integer NOT NULL CHECK (number >= 1),
  PRIMARY KEY (item_id, adr_id),
  UNIQUE (item_id, number)
);

CREATE FUNCTION project_adr_number_immutable() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'ADR numbers are permanent'
    USING ERRCODE = 'restrict_violation';
END $$;

REVOKE EXECUTE ON FUNCTION project_adr_number_immutable() FROM PUBLIC;

CREATE TRIGGER project_adr_number_immutable BEFORE UPDATE ON project_adr_number
  FOR EACH ROW EXECUTE FUNCTION project_adr_number_immutable();

ALTER TABLE project_adr_number ENABLE ALWAYS TRIGGER project_adr_number_immutable;

REVOKE INSERT, UPDATE, DELETE ON project_adr_number FROM portfolio_api;
GRANT INSERT (item_id, adr_id, number) ON project_adr_number TO portfolio_api;
