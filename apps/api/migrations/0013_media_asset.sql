-- Media assets and the items that place them (story 15.1; AD-3, AD-4, AD-16).
-- Runs as portfolio_migrator in one transaction. Expand-only: two new tables
-- and their grants; no existing table, column, constraint or row changes, so
-- the deployed API keeps working unchanged.
--
-- PostgreSQL decides what exists. The bytes are objects in a private Cloud
-- Storage bucket, under keys made of the row's id and hash; an object without
-- a `ready` row means nothing.
--
-- media_asset: one row per distinct master image. `content_hash`, the SHA-256
-- of the master, is UNIQUE, so the same picture uploaded twice, on two API
-- instances at once included, is one row. Its state only moves forward:
--
-- - `processing`: claimed by an upload that is writing the objects. Never
--   listed, served or referable. A repeated upload of the same picture takes
--   the row over; 24 h after the last claim the next upload removes it.
-- - `ready`: every object is written. `ready_at` is set with it.
--
-- `claimed_at` is the last claim, on the database clock, which alone decides
-- who may still write and what may be removed. A row whose claim is 24 h old
-- gets a new id when it is claimed again (application/media.ts): its keys are
-- new, so a clean-up that stalled while deleting the old ones cannot reach
-- the replacement's objects.
--
-- `file_name` is the original file's name: Owner-only, never in a key, a log
-- or public output.
--
-- media_reference: which assets an item's Working Copy (`working`) and its
-- live revision (`live`) place, as content_reference holds the items (0004,
-- 0012); a separate table, because that one targets only items. It mirrors
-- the bodies and is written in the transaction that writes them. Until story
-- 15.2 nothing writes `live`: an item with an image is not published.
--
-- `asset_state` is a constant that makes the state part of the foreign key,
-- as slug_registry does with `type`: only a `ready` asset can be referenced,
-- and a referenced asset can neither leave that state nor be deleted, for
-- every role.
--
-- Grants: the 0001 default privileges give portfolio_api full DML on every new
-- table, so all of it is revoked first. On media_asset it reads, claims
-- (INSERT, and an UPDATE of the claim's own columns), finishes (UPDATE) and
-- removes abandoned uploads (DELETE); it never writes content_hash after the
-- INSERT. A grant cannot restrict rows: that only `processing` rows are
-- updated or deleted is the application's rule, with the foreign key as the
-- backstop for every asset in use. On media_reference it inserts and deletes;
-- a row never changes.
--
-- Rollback: keep this file. Both tables are harmless to an older API, but one
-- older than 15.1 cannot open an item whose Working Copy holds an image
-- (README "Rolling back images").

CREATE TABLE media_asset (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  content_hash text NOT NULL UNIQUE CHECK (content_hash ~ '^[0-9a-f]{64}$'),
  state text NOT NULL DEFAULT 'processing' CHECK (state IN ('processing', 'ready')),
  file_name text NOT NULL CHECK (file_name <> ''),
  -- The master's size and the widths of its variants, all of its objects.
  width integer NOT NULL CHECK (width >= 1),
  height integer NOT NULL CHECK (height >= 1),
  variant_widths integer[] NOT NULL
    CHECK (cardinality(variant_widths) >= 1 AND array_position(variant_widths, NULL) IS NULL),
  claimed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  ready_at timestamptz,
  CONSTRAINT media_asset_ready_at CHECK ((state = 'ready') = (ready_at IS NOT NULL)),
  -- The target of media_reference's foreign key.
  UNIQUE (id, state)
);

-- For the clean-up's search, which every upload runs.
CREATE INDEX media_asset_processing ON media_asset (claimed_at)
  WHERE state = 'processing';

CREATE TABLE media_reference (
  source_item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('working', 'live')),
  asset_id uuid NOT NULL,
  asset_state text NOT NULL DEFAULT 'ready' CHECK (asset_state = 'ready'),
  PRIMARY KEY (source_item_id, slot, asset_id),
  FOREIGN KEY (asset_id, asset_state) REFERENCES media_asset (id, state)
);

-- For the foreign key's check on every asset change.
CREATE INDEX media_reference_asset_id ON media_reference (asset_id);

REVOKE ALL ON media_asset, media_reference FROM portfolio_api;

GRANT SELECT, DELETE ON media_asset TO portfolio_api;
GRANT INSERT (content_hash, file_name, width, height, variant_widths)
  ON media_asset TO portfolio_api;
GRANT UPDATE (id, state, file_name, width, height, variant_widths, claimed_at, ready_at)
  ON media_asset TO portfolio_api;

GRANT SELECT, DELETE ON media_reference TO portfolio_api;
GRANT INSERT (source_item_id, slot, asset_id) ON media_reference TO portfolio_api;
