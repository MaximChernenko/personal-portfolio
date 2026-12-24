-- Unpublish and Delete (story 12.1; AD-4, AD-5, AD-7, AD-8, AD-11). Runs as
-- portfolio_migrator in one transaction. Expand-only: new nullable columns, one
-- new table, one trigger and grants, so the deployed API keeps working
-- unchanged.
--
-- content_item.unpublished_at marks an item's latest change as an Unpublish,
-- as 0005's discarded_at does for a Discard: the database instant, set in the
-- UPDATE that clears the live pointer. A stale write (412) then answers
-- `unpublished` with it, although the item has a Working Copy. The next Save or
-- Publish sets it back to NULL. No CHECK ties it to the pointer: an API older
-- than this story, after a rollback, would leave it set, and only the reason of
-- a 412 would be wrong.
--
-- item_removal: one row per withdrawn item, the removal of its public pages.
-- - Unpublish writes it in its own transaction, with the revision it withdrew
--   and the content_version that transaction raised, the first one whose build
--   leaves the item out.
-- - A Publish of the item deletes it: the item is meant to be public again.
-- - No address is stored. They follow from the revision when a check runs,
--   because an image can meanwhile be in use by another live item.
-- - verified_at and verified_db_epoch are set together. A verification counts
--   only in the db_epoch it was made in: after a restore the site may show
--   something the restored database knows nothing about.
-- - Only evidence from outside may set them (AD-11), and nothing gathers it
--   yet. portfolio_api therefore gets no UPDATE here and no INSERT on the two
--   columns, so no code of this release can report a removal as verified.
--
-- site_state.last_dispatch_db_epoch: the db_epoch the last dispatch attempt
-- (0009) started in. A run requested before a restore says nothing about the
-- removals of the restored database. NULL for an attempt older than this file.
--
-- Delete: portfolio_api may delete a content_item. A grant cannot restrict
-- rows, so the trigger content_item_delete_guard refuses, for every role, a
-- live item (Delete is never a shortcut around Unpublish) and the Profile
-- (restrict_violation, 23001; ENABLE ALWAYS like 0004's). That references
-- refuse it too is 0004's foreign key (RESTRICT); that an unpublished item's
-- removal must be verified first is the application's rule
-- (src/application/content-lifecycle.ts). The delete cascades to the item's
-- revisions with their approvals, its subtype row with its ADR numbers, its own
-- references and its removal; its slug stays as a tombstone (0004), and no
-- media asset is touched. Cascades run as the table owner: no other DELETE is
-- granted.
--
-- Existing data: none is Unpublished, because nothing could unpublish.
--
-- Rollback: keep this file. An older API reads and saves an Unpublished item as
-- any other; its Publish leaves the removal row behind, which the next
-- Unpublish replaces and which counts for nothing while the item is live.
--
-- Locks: ACCESS EXCLUSIVE on the three tables up front, content_item first, as
-- in 0006 and 0010, so no lock is upgraded; nothing is rewritten or scanned.

LOCK TABLE content_item, published_revision, site_state IN ACCESS EXCLUSIVE MODE;

ALTER TABLE content_item ADD COLUMN unpublished_at timestamptz;

ALTER TABLE site_state ADD COLUMN last_dispatch_db_epoch uuid;

CREATE TABLE item_removal (
  item_id bigint PRIMARY KEY REFERENCES content_item (id) ON DELETE CASCADE,
  revision_id bigint NOT NULL,
  content_version bigint NOT NULL CHECK (content_version >= 1),
  requested_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  verified_at timestamptz,
  verified_db_epoch uuid,
  -- The withdrawn revision is one of this item's.
  FOREIGN KEY (revision_id, item_id) REFERENCES published_revision (id, item_id)
    ON DELETE CASCADE,
  CONSTRAINT item_removal_verified_whole
    CHECK (num_nulls(verified_at, verified_db_epoch) IN (0, 2))
);

CREATE FUNCTION content_item_delete_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.live_revision_id IS NOT NULL OR OLD.type = 'profile' THEN
    RAISE EXCEPTION 'a live item and the Profile cannot be deleted'
      USING ERRCODE = 'restrict_violation',
            CONSTRAINT = 'content_item_delete_guard';
  END IF;
  RETURN OLD;
END $$;

REVOKE EXECUTE ON FUNCTION content_item_delete_guard() FROM PUBLIC;

CREATE TRIGGER content_item_delete_guard BEFORE DELETE ON content_item
  FOR EACH ROW EXECUTE FUNCTION content_item_delete_guard();

ALTER TABLE content_item ENABLE ALWAYS TRIGGER content_item_delete_guard;

GRANT UPDATE (unpublished_at), DELETE ON content_item TO portfolio_api;
GRANT UPDATE (last_dispatch_db_epoch) ON site_state TO portfolio_api;

-- The 0001 default privileges give portfolio_api full DML on every new table.
REVOKE ALL ON item_removal FROM portfolio_api;
GRANT SELECT, DELETE ON item_removal TO portfolio_api;
GRANT INSERT (item_id, revision_id, content_version) ON item_removal TO portfolio_api;
