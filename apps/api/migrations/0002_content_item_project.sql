-- Content items and Projects (story 5.2; AD-3, AD-4, AD-5; LC-1..LC-3).
-- Runs as portfolio_migrator in one transaction.
--
-- site_state: one row holding db_epoch, the half of every ETag that changes
-- when the database is restored (AD-5, AD-21).
--
-- content_item: the supertype every content type shares (AD-4): identity,
-- lifecycle facts, the Working Copy (W) columns and edit_version. Its Content
-- State is a STORED generated column, a pure function of those facts; no
-- application code writes or derives it (AD-3: written STORED explicitly, so
-- PostgreSQL 18 does not make it virtual).
--
-- Lifecycle invariants:
-- - LC-1: an item has a live revision or a Working Copy (content_item_lc1).
-- - LC-2: an item with a live revision was published (content_item_lc2).
-- - LC-3: Content State is generated, never written (content_state).
-- content_item_working_copy_whole keeps the four W columns all set or all
-- empty. live_revision_id stays NULL (content_item_live_revision_pending)
-- until the published-revision story adds its table, so only Draft is
-- reachable here.
--
-- project: the Project subtype, linked to a Project item by the composite key
-- (item_id, item_type), so it can never point at another content type.
--
-- portfolio_api gets its DML through the 0001 default privileges; the REVOKEs
-- and the column grant below narrow them to what the API needs today. Later
-- stories add their grants in their own migrations (Save adds its UPDATE).

CREATE TABLE site_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  -- gen_random_uuid() exists on every supported version (not uuidv7).
  db_epoch uuid NOT NULL DEFAULT gen_random_uuid()
);

INSERT INTO site_state DEFAULT VALUES;

CREATE TABLE content_item (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Widened by later subtypes.
  type text NOT NULL CHECK (type IN ('project')),
  edit_version bigint NOT NULL DEFAULT 1 CHECK (edit_version >= 1),
  first_published_at timestamptz,
  live_revision_id bigint
    CONSTRAINT content_item_live_revision_pending CHECK (live_revision_id IS NULL),
  -- A JSON null stored in jsonb is not SQL NULL: only objects count as a body.
  working_body jsonb CHECK (jsonb_typeof(working_body) = 'object'),
  working_governance jsonb CHECK (jsonb_typeof(working_governance) = 'object'),
  working_schema_version integer CHECK (working_schema_version >= 1),
  working_saved_at timestamptz,
  content_state text GENERATED ALWAYS AS (CASE
    WHEN live_revision_id IS NOT NULL AND working_body IS NULL THEN 'published'
    WHEN live_revision_id IS NOT NULL THEN 'published_with_pending_changes'
    WHEN first_published_at IS NULL THEN 'draft'
    ELSE 'unpublished' END) STORED NOT NULL,
  UNIQUE (id, type),
  CONSTRAINT content_item_working_copy_whole CHECK (
    num_nulls(working_body, working_governance, working_schema_version, working_saved_at) IN (0, 4)
  ),
  CONSTRAINT content_item_lc1 CHECK (live_revision_id IS NOT NULL OR working_body IS NOT NULL),
  CONSTRAINT content_item_lc2 CHECK (live_revision_id IS NULL OR first_published_at IS NOT NULL)
);

CREATE TABLE project (
  item_id bigint PRIMARY KEY,
  item_type text NOT NULL DEFAULT 'project' CHECK (item_type = 'project'),
  FOREIGN KEY (item_id, item_type) REFERENCES content_item (id, type) ON DELETE CASCADE
);

-- The API reads the epoch but never changes it (only a restore does, AD-21).
REVOKE INSERT, UPDATE, DELETE ON site_state FROM portfolio_api;
-- Create only: the API inserts the type and the Working Copy, nothing else.
-- The id, edit_version and the lifecycle facts stay the database's. No
-- UPDATE until Save, no DELETE until the story that ships it.
REVOKE INSERT, UPDATE, DELETE ON content_item FROM portfolio_api;
GRANT INSERT (type, working_body, working_governance, working_schema_version, working_saved_at)
  ON content_item TO portfolio_api;
-- An identity insert needs no sequence privilege; nextval() is refused.
REVOKE ALL ON SEQUENCE content_item_id_seq FROM portfolio_api;
-- A subtype row is never re-pointed or removed on its own.
REVOKE UPDATE, DELETE ON project FROM portfolio_api;
