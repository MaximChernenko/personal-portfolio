-- Unpublish and Delete (story 12.1; AD-4, AD-5, AD-7, AD-8, AD-11). Runs as
-- portfolio_migrator in one transaction. Expand-only: new nullable columns, one
-- new table, two triggers and grants, so the deployed API keeps working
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
-- - check_* and checked_*: the last check from outside (AD-11). `removed`: every
--   address answered 404; `reachable`: one did not; `inconclusive`: no clear
--   answer; the last two with their cause. The removal is verified while the
--   last check says `removed` and was made in the current db_epoch: after a
--   restore the site may show something the restored database knows nothing
--   about.
--
-- Who may record a check: portfolio_api may update the result, its cause and the
-- dispatch attempt it followed, and nothing else; the trigger
-- item_removal_check_guard sets the time and the epoch itself and refuses, for
-- every role (restrict_violation, 23001; ENABLE ALWAYS):
-- - a changed identity (item, revision, version, request time);
-- - a check of an item that is live;
-- - a check that does not follow the last dispatch attempt, or one whose
--   attempt was not dispatched, started before the Unpublish or in another
--   db_epoch, so a late result cannot reach a newer removal;
-- - any check after a verification in the same db_epoch: it is final.
-- That the attempt's run succeeded, and what the addresses answered, only the
-- application can know (src/application/removal-check.ts).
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
  check_result text CHECK (check_result IN ('removed', 'reachable', 'inconclusive')),
  check_cause text,
  checked_attempt bigint CHECK (checked_attempt >= 1),
  checked_at timestamptz,
  checked_db_epoch uuid,
  -- The withdrawn revision is one of this item's.
  FOREIGN KEY (revision_id, item_id) REFERENCES published_revision (id, item_id)
    ON DELETE CASCADE,
  CONSTRAINT item_removal_check_whole CHECK (
    num_nulls(check_result, checked_attempt, checked_at, checked_db_epoch) IN (0, 4)
  ),
  CONSTRAINT item_removal_check_cause CHECK (
    CASE check_result
      WHEN 'reachable' THEN
        coalesce(check_cause IN ('cached_copy', 'still_served'), false)
      WHEN 'inconclusive' THEN
        coalesce(check_cause IN ('server_error', 'no_answer', 'access',
                                 'unexpected', 'site_version', 'time_limit'), false)
      ELSE check_cause IS NULL
    END
  )
);

CREATE FUNCTION item_removal_check_guard() RETURNS trigger
  LANGUAGE plpgsql AS $$
DECLARE
  site site_state%ROWTYPE;
BEGIN
  SELECT * INTO STRICT site FROM site_state;
  IF (NEW.item_id, NEW.revision_id, NEW.content_version, NEW.requested_at)
       IS DISTINCT FROM
     (OLD.item_id, OLD.revision_id, OLD.content_version, OLD.requested_at)
     OR (OLD.check_result = 'removed' AND OLD.checked_db_epoch = site.db_epoch)
     OR NEW.checked_attempt IS DISTINCT FROM site.dispatch_attempt
     OR site.last_dispatch_outcome IS DISTINCT FROM 'dispatched'
     OR site.last_dispatch_db_epoch IS DISTINCT FROM site.db_epoch
     OR site.last_dispatch_content_version < NEW.content_version
     OR EXISTS (SELECT FROM content_item
                 WHERE id = NEW.item_id AND live_revision_id IS NOT NULL) THEN
    RAISE EXCEPTION 'this check cannot be recorded for this removal'
      USING ERRCODE = 'restrict_violation',
            CONSTRAINT = 'item_removal_check_guard';
  END IF;
  NEW.checked_at := statement_timestamp();
  NEW.checked_db_epoch := site.db_epoch;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION item_removal_check_guard() FROM PUBLIC;

CREATE TRIGGER item_removal_check_guard BEFORE UPDATE ON item_removal
  FOR EACH ROW EXECUTE FUNCTION item_removal_check_guard();

ALTER TABLE item_removal ENABLE ALWAYS TRIGGER item_removal_check_guard;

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
GRANT UPDATE (check_result, check_cause, checked_attempt) ON item_removal TO portfolio_api;
