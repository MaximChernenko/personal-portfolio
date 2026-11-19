-- Save (story 5.3; AD-5, R8). Runs as portfolio_migrator in one transaction.
--
-- portfolio_api gets UPDATE on the four Working Copy columns and edit_version
-- only: never type, first_published_at, live_revision_id or DELETE.
--
-- A grant decides which columns a role may write, never which values, and a
-- CHECK sees only the new row. The BEFORE UPDATE row trigger below sees OLD
-- and NEW, so it makes every UPDATE of content_item, by any role, raise
-- edit_version by exactly 1: an UPDATE that rewinds, repeats, skips or forgets
-- the version fails with check_violation (23514). An old ETag therefore
-- cannot become valid again, as long as a restore from backup rotates
-- site_state.db_epoch before the API takes traffic (AD-21, the restore
-- runbook); a restore that keeps the epoch can bring an old version back.
-- A later write path that forgets the bump fails loudly. The trigger never
-- sets the value itself, so the increment stays visible in the writer's SQL.
--
-- Limits. The table owner (portfolio_migrator) or a superuser can drop or
-- disable the trigger (ALTER TABLE ... DISABLE TRIGGER, or a superuser's
-- session_replication_role = replica); portfolio_api can do neither, so the
-- guarantee covers the runtime role, and migrations are reviewed.
-- PostgreSQL fires BEFORE ROW triggers in name order, so a later BEFORE
-- UPDATE trigger on content_item whose name sorts after
-- content_item_edit_version_step would run after this check and could change
-- NEW.edit_version unchecked. Future migrations must not add such a trigger
-- that writes edit_version; if one is ever needed, re-check the version in
-- an AFTER ROW trigger (Story 5.3 Review Triage Log row 7).

GRANT UPDATE (working_body, working_governance, working_schema_version, working_saved_at, edit_version)
  ON content_item TO portfolio_api;

CREATE FUNCTION content_item_edit_version_step() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.edit_version IS DISTINCT FROM OLD.edit_version + 1 THEN
    RAISE EXCEPTION 'edit_version must increase by exactly 1'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC; nobody calls this
-- one directly. Firing a trigger needs no EXECUTE privilege.
REVOKE EXECUTE ON FUNCTION content_item_edit_version_step() FROM PUBLIC;

CREATE TRIGGER content_item_edit_version_step BEFORE UPDATE ON content_item
  FOR EACH ROW EXECUTE FUNCTION content_item_edit_version_step();
