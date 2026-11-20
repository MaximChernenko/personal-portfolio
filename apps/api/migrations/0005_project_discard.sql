-- Discard (story 5.7; AD-4, AD-5, R4, R8). Runs as portfolio_migrator in one
-- transaction.
--
-- content_item.discarded_at marks the item's last Working Copy change as a
-- Discard: the database instant (statement_timestamp()) of the Discard that
-- removed the Working Copy, NULL otherwise. Discard sets it in the same UPDATE
-- that clears the four Working Copy columns and raises edit_version; every
-- successful Save sets it back to NULL in its own single UPDATE. A stale
-- write (412) on an item without a Working Copy reads it to answer
-- `discarded` with this instant, instead of the live revision's older
-- published_at, so an editor holding a pre-Discard ETag learns that the draft
-- was discarded and can never bring it back (the ETag check refuses it;
-- the marker only names the reason).
--
-- The CHECK content_item_discarded_without_working_copy allows a marker only
-- on an item without a Working Copy, for every role. So a set marker always
-- means that no Working Copy has existed since that Discard, and a Working
-- Copy means the newest Working Copy change was a Save: the 412 needs no
-- ordering of timestamps from two sources. Obligations it puts on later write
-- paths (deferred-work.md, Story 5.7):
-- - Publish (9.5) starts from a Working Copy, so from a NULL marker, and never
--   sets it. 9.5 also changes the 412 for a stale write on an item with
--   neither a Working Copy nor a marker to `published`; until then it is
--   `saved_elsewhere` with the live revision's published_at.
-- - Unpublish (12.1), when it materializes a Working Copy from the live
--   revision, must set discarded_at = NULL in the same UPDATE, or this CHECK
--   refuses it (23514).
-- Every UPDATE of content_item still raises edit_version by exactly 1 (the
-- 0003 trigger), so writing the marker alone is refused too.
--
-- Expand/contract (AD-3): the CHECK makes a pre-5.7 Save, which never clears
-- discarded_at, fail with 23514 on a discarded item. That is acceptable
-- because no pre-5.7 API can serve a Project Save against production data:
-- production answers every Project route 401 before any lookup until epic 7,
-- so no API version running beside this migration writes a Working Copy
-- without clearing the marker. Any later write path that creates a Working
-- Copy must clear it too.
--
-- portfolio_api gets UPDATE on discarded_at only, no INSERT: create leaves it
-- NULL. The table owner (portfolio_migrator) or a superuser can still write
-- it, within the CHECK and the 0003 trigger, or drop either; reviewed
-- migrations are the control for that, as in 0003 and 0004.
--
-- Locks: one ALTER TABLE statement adds the column and the CHECK, so
-- content_item is taken in ACCESS EXCLUSIVE once, with no lock upgrade; an
-- in-flight Save that holds its row lock finishes first. Adding a nullable
-- column without a default rewrites nothing, and the CHECK's validation scans
-- a table whose discarded_at is NULL in every row.

ALTER TABLE content_item
  ADD COLUMN discarded_at timestamptz,
  ADD CONSTRAINT content_item_discarded_without_working_copy
    CHECK (discarded_at IS NULL OR working_body IS NULL);

GRANT UPDATE (discarded_at) ON content_item TO portfolio_api;
