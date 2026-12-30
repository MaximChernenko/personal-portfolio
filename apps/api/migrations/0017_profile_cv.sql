-- The Profile's downloadable CV (story 20.3; AD-3, AD-4, AD-16, FR-44). Runs as
-- portfolio_migrator in one transaction. Expand-only: two new tables and their
-- grants; no existing table, column, constraint or row changes, so the deployed
-- API keeps working unchanged.
--
-- cv_document: one uploaded PDF, byte for byte, named by the SHA-256 of its
-- bytes. The same file uploaded twice is one row: the second upload only sets
-- the file name and the time again. The database checks the hash, the `%PDF-`
-- start and the 5 MB limit itself, so a restored file is the uploaded one.
-- `file_name` is the original file's name: Owner-only, never in public output
-- or a log. It is in PostgreSQL and not beside the images, so that it is
-- published, backed up and restored with the Profile that names it (Owner,
-- 2026-12-29).
--
-- cv_reference: which file the Profile's Working Copy (`working`) and its live
-- revision (`live`) name, at most one each. It mirrors the bodies, as
-- media_reference does (0013), and is written in the transaction that writes
-- them. The foreign key keeps a referenced file, for every role.
--
-- A file that nothing references is deleted by a later Save, Discard or
-- Publish of the Profile once its last upload is a day old
-- (src/application/cv-references.ts), so an upload that is not saved yet survives and a
-- replaced CV does not linger.
--
-- Grants: the 0001 default privileges give portfolio_api full DML on every new
-- table, so all of it is revoked first. A stored file's bytes and hash never
-- change. portfolio_backup reads both tables by 0014's default privileges.
--
-- Existing data: none.
--
-- Rollback: keep this file. Both tables are harmless to an older API, but one
-- older than this story cannot read a Profile that names a CV: its export
-- fails, and the public site stops updating (docs/operations.md, "Rolling back
-- the CV").

CREATE TABLE cv_document (
  content_hash text PRIMARY KEY,
  content bytea NOT NULL,
  file_name text NOT NULL CHECK (file_name <> ''),
  uploaded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT cv_document_hash CHECK (content_hash = encode(sha256(content), 'hex')),
  CONSTRAINT cv_document_pdf CHECK (substring(content FROM 1 FOR 5) = '\x255044462d'::bytea),
  CONSTRAINT cv_document_size CHECK (octet_length(content) <= 5242880)
);

CREATE TABLE cv_reference (
  source_item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('working', 'live')),
  content_hash text NOT NULL REFERENCES cv_document (content_hash),
  PRIMARY KEY (source_item_id, slot)
);

REVOKE ALL ON cv_document, cv_reference FROM portfolio_api;

GRANT SELECT, DELETE ON cv_document TO portfolio_api;
GRANT INSERT (content_hash, content, file_name) ON cv_document TO portfolio_api;
GRANT UPDATE (file_name, uploaded_at) ON cv_document TO portfolio_api;

GRANT SELECT, DELETE ON cv_reference TO portfolio_api;
GRANT INSERT (source_item_id, slot, content_hash) ON cv_reference TO portfolio_api;
