-- Published revisions, the live pointer, slug tombstones and content
-- references (story 5.5; AD-4, AD-5, AD-7, AD-8; LC-1..LC-4, R9). Runs as
-- portfolio_migrator in one transaction. Expand-only: the 5.3 API keeps
-- working unchanged, and no Publish or Unpublish exists yet.
--
-- Lifecycle invariants, all enforced by PostgreSQL for every role:
-- - LC-1: an item has a live revision or a Working Copy (content_item_lc1,
--   0002). LC-2: an item with a live revision was published
--   (content_item_lc2, 0002). Both are CHECKs on the new row; dropping the
--   0002 guard content_item_live_revision_pending makes them reachable.
-- - LC-3: Content State is generated, never written (0002, content_state).
-- - LC-4: a published revision is never changed. The BEFORE UPDATE row
--   trigger published_revision_immutable refuses every UPDATE, by every role,
--   with restrict_violation (23001), even a no-op `SET body = body` or the
--   update arm of INSERT ... ON CONFLICT. It is ENABLE ALWAYS, so it also
--   fires under session_replication_role = replica (which silences ordinary
--   triggers, including 0003's content_item_edit_version_step). The table
--   owner (portfolio_migrator) or a superuser can still disable, drop or
--   replace it; reviewed migrations are the control for that. portfolio_api
--   also has no UPDATE grant, so PostgreSQL refuses it with 42501 before the
--   trigger runs. The trigger covers UPDATE only: a row trigger cannot see
--   TRUNCATE or DDL (ALTER COLUMN ... USING rewrites rows), and DELETE plus a
--   re-INSERT of the same id replaces a row's content; only grants keep those
--   from portfolio_api (below).
--
-- The live pointer (live_revision_id, id) references published_revision
-- (id, item_id), so it can name only a revision of the same item. A NULL
-- pointer is not checked (MATCH SIMPLE). The default NO ACTION refuses
-- deleting the live revision on its own, while deleting the whole item
-- cascades its revisions in the same statement. NO ACTION is checked at the
-- end of the statement, so one statement that deletes the live revision and
-- re-inserts the same (id, item_id) passes it.
--
-- slug_registry keeps every (type, slug) reserved forever: deleting the item
-- sets only item_id to NULL (a tombstone) and keeps type and slug. No slug
-- format rule here; AD-8's owners add it.
--
-- content_reference has exactly two slots, working and live (AD-7), no self
-- reference, and RESTRICT on its target, so an item another item references
-- cannot be deleted. A source's rows go with it (CASCADE).
--
-- No referential action here UPDATEs content_item (that would have to raise
-- edit_version, 0003): only CASCADE deletes and slug_registry's SET NULL.
--
-- portfolio_api gets SELECT only on the three tables, nothing on
-- published_revision_id_seq and no EXECUTE on the trigger function. Writes
-- come with the stories that make them (5.6 references, 9.5 Publish, 12.1
-- Unpublish). Some writes only grants prevent: the migrator and a superuser
-- can, for example, DELETE a non-live revision, replace a revision by DELETE
-- and re-INSERT, re-point, rename or delete a slug row, write or move a live
-- reference, set or clear first_published_at on an item that is not live,
-- delete an item that is live, and TRUNCATE published_revision CASCADE
-- (content_item references it through the live pointer, so it also empties
-- content_item, project, slug_registry and content_reference: every item,
-- Drafts and tombstones included), besides any DDL. The check-beyond
-- matrix in lifecycle-schema.integration.test.ts is the full record. Foreign
-- keys and their actions are internal triggers that a superuser's
-- session_replication_role = replica also silences; CHECKs and the ENABLE
-- ALWAYS trigger still hold there.
--
-- With live items now reachable, 0003's Working Copy UPDATE grant lets
-- portfolio_api add or clear the Working Copy of a live item (Published to
-- Published with Pending Changes and back), within LC-1 and the edit_version
-- step; only the application's Draft-only Save keeps it from doing so today.
--
-- Locks: the first statement takes ACCESS EXCLUSIVE on content_item for the
-- whole migration, so every read and Save of content_item waits for it (and
-- queues behind it while it waits, bounded by the migrator's lock_timeout).
-- Taking it up front means no lock upgrade (the FK first takes SHARE ROW
-- EXCLUSIVE, dropping the 0002 check needs ACCESS EXCLUSIVE), so a Save that
-- already holds its row lock finishes first instead of deadlocking. The
-- foreign key's validation scans an all-NULL column.

-- Up front, so no lock upgrade: an in-flight Save finishes first instead of deadlocking.
LOCK TABLE content_item IN ACCESS EXCLUSIVE MODE;

CREATE TABLE published_revision (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE CASCADE,
  revision_no integer NOT NULL CHECK (revision_no >= 1),
  schema_version integer NOT NULL CHECK (schema_version >= 1),
  -- A JSON null stored in jsonb is not SQL NULL: only objects count.
  body jsonb NOT NULL CHECK (jsonb_typeof(body) = 'object'),
  governance jsonb NOT NULL CHECK (jsonb_typeof(governance) = 'object'),
  published_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  -- AD-5 backstop: one revision number per item.
  UNIQUE (item_id, revision_no),
  -- The target of the same-item live pointer.
  UNIQUE (id, item_id)
);

CREATE FUNCTION published_revision_immutable() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'published revisions are immutable'
    USING ERRCODE = 'restrict_violation';
END $$;

-- PostgreSQL grants EXECUTE on new functions to PUBLIC; nobody calls this
-- one directly. Firing a trigger needs no EXECUTE privilege.
REVOKE EXECUTE ON FUNCTION published_revision_immutable() FROM PUBLIC;

CREATE TRIGGER published_revision_immutable BEFORE UPDATE ON published_revision
  FOR EACH ROW EXECUTE FUNCTION published_revision_immutable();

-- Fires in every session_replication_role, replica included (Decision 3).
ALTER TABLE published_revision ENABLE ALWAYS TRIGGER published_revision_immutable;

ALTER TABLE content_item
  DROP CONSTRAINT content_item_live_revision_pending,
  ADD CONSTRAINT content_item_live_revision
    FOREIGN KEY (live_revision_id, id) REFERENCES published_revision (id, item_id);

CREATE TABLE slug_registry (
  -- Widened by later subtypes, like content_item.type.
  type text NOT NULL CHECK (type IN ('project')),
  slug text NOT NULL CHECK (slug <> ''),
  -- NULL once the item is deleted: a tombstone keeping the slug reserved.
  item_id bigint,
  PRIMARY KEY (type, slug),
  FOREIGN KEY (item_id, type) REFERENCES content_item (id, type)
    ON DELETE SET NULL (item_id)
);

-- For the SET NULL action on every item delete and for an item's slugs.
CREATE INDEX slug_registry_item_id ON slug_registry (item_id);

CREATE TABLE content_reference (
  source_item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE CASCADE,
  slot text NOT NULL CHECK (slot IN ('working', 'live')),
  target_item_id bigint NOT NULL REFERENCES content_item (id) ON DELETE RESTRICT,
  PRIMARY KEY (source_item_id, slot, target_item_id),
  CONSTRAINT content_reference_no_self CHECK (source_item_id <> target_item_id)
);

-- For the RESTRICT check on every item delete and for inbound lookups.
CREATE INDEX content_reference_target_item_id ON content_reference (target_item_id);

-- The 0001 default privileges gave portfolio_api SELECT, INSERT, UPDATE and
-- DELETE on these tables and USAGE, SELECT on the identity sequence; narrow
-- them to SELECT. Never UPDATE on published_revision.
REVOKE INSERT, UPDATE, DELETE ON published_revision, slug_registry, content_reference
  FROM portfolio_api;
-- An identity insert needs no sequence privilege; nextval() is refused.
REVOKE ALL ON SEQUENCE published_revision_id_seq FROM portfolio_api;
