-- Publish (story 9.5; AD-4, AD-5, AD-8, AD-9, AD-10, AD-21; R1, R2, R3, R6,
-- R9). Runs as portfolio_migrator in one transaction. Expand-only: Save,
-- Discard, Read and List keep working unchanged, and no column, constraint or
-- row is removed.
--
-- site_state.content_version: the desired content version the site follows
-- (AD-10). It starts at 0, and Publish raises it by exactly 1 in one atomic
-- `UPDATE site_state SET content_version = content_version + 1 RETURNING
-- content_version` (an application rule, proven by the integration tests;
-- Owner D5). The database only refuses a decrease, for every role, through
-- the BEFORE UPDATE trigger site_state_content_version_monotonic: AD-21's
-- post-restore step may raise it by more than 1, and the db_epoch rotation
-- updates site_state without changing it.
--
-- content_item.live_content_version: the content_version the item's current
-- live revision was published at. A live item always has one
-- (content_item_live_content_version_when_live); the CHECK is one-directional,
-- so Unpublish (12.1) may clear the live pointer and keep the value.
--
-- content_item.first_published_at is write-once: the BEFORE UPDATE trigger
-- content_item_first_published_at_write_once refuses, for every role, any
-- UPDATE that changes an established value or resets it to NULL; setting it
-- from NULL stays allowed (the first Publish). Its name sorts after 0003's
-- content_item_edit_version_step, so it fires after that check, and it never
-- writes edit_version or any other column (0003's name-order caveat).
-- Unpublish keeps the value (LC-2), Delete removes the row, and a restore
-- inserts rows, so no later path needs to change it.
--
-- published_revision gains the snapshot every revision carries from now on:
-- available_locales (the shared availability function's result: a non-empty
-- subset of en, uk, in LOCALES order), nda_effective_sensitive (the
-- effective-NDA audit snapshot) and slug (the item's registered slug, in the
-- slug format). No foreign key ties the revision's slug to slug_registry
-- (story plan, Not chosen); the integration tests prove they are equal.
--
-- slug_registry and published_revision both enforce the slug format of
-- packages/contracts (SLUG_PATTERN, SLUG_MAX_LENGTH = 100) for every role.
-- The regular expression is evaluated in the C collation, so its ranges are
-- ASCII whatever the database collation.
--
-- Guards: ENABLE ALWAYS, like 0004's published_revision_immutable, so they
-- also fire under session_replication_role = replica. The table owner or a
-- superuser can still disable, drop or replace them; reviewed migrations are
-- the control for that. Every new function revokes EXECUTE from PUBLIC
-- (deferred-work.md, Story 5.9); firing a trigger needs no EXECUTE privilege.
--
-- Grants (column-level only): portfolio_api may insert published revisions
-- (never their id or published_at, which stay the database's) and slug
-- registry rows, and update only live_revision_id, first_published_at and
-- live_content_version on content_item and content_version on site_state.
-- It keeps no UPDATE or DELETE on revisions or slug rows, nothing on
-- db_epoch, and nothing on content_reference. The ON CONFLICT DO NOTHING slug
-- reservation needs only INSERT, and its RETURNING the existing SELECT.
--
-- Existing data: every environment today holds no published revision (no
-- Publish path existed, and production answers every Project route 401;
-- deferred-work.md, Story 5.5, Owner Decision 1). The snapshot columns are
-- NOT NULL without a default, so rather than invent values for existing
-- revisions, this migration fails, changing nothing, on a database that holds
-- any (object_not_in_prerequisite_state, 55000).
--
-- Locks: the first statement takes ACCESS EXCLUSIVE on the four tables it
-- changes, content_item first, the order every existing statement uses, so
-- no lock is upgraded later: a Save or Discard that already holds its row
-- lock (and so a lock on content_item) finishes first, and one that arrives
-- later waits for the migration, bounded by its lock_timeout (503). Adding a
-- nullable column, or one with a constant default, rewrites nothing; the new
-- CHECKs scan tables with no live item and no revision.

LOCK TABLE content_item, published_revision, slug_registry, site_state
  IN ACCESS EXCLUSIVE MODE;

DO $$
BEGIN
  IF EXISTS (SELECT FROM published_revision) THEN
    RAISE EXCEPTION '0006 needs a database without published revisions'
      USING ERRCODE = 'object_not_in_prerequisite_state',
            HINT = 'Published revisions predate their snapshot columns; no values are invented for them.';
  END IF;
END $$;

ALTER TABLE site_state
  ADD COLUMN content_version bigint NOT NULL DEFAULT 0
    CONSTRAINT site_state_content_version_check CHECK (content_version >= 0);

CREATE FUNCTION site_state_content_version_monotonic() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.content_version < OLD.content_version THEN
    RAISE EXCEPTION 'content_version must never decrease'
      USING ERRCODE = 'check_violation',
            CONSTRAINT = 'site_state_content_version_monotonic';
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION site_state_content_version_monotonic() FROM PUBLIC;

CREATE TRIGGER site_state_content_version_monotonic BEFORE UPDATE ON site_state
  FOR EACH ROW EXECUTE FUNCTION site_state_content_version_monotonic();

ALTER TABLE site_state ENABLE ALWAYS TRIGGER site_state_content_version_monotonic;

ALTER TABLE content_item
  ADD COLUMN live_content_version bigint
    CONSTRAINT content_item_live_content_version_check CHECK (live_content_version >= 1),
  ADD CONSTRAINT content_item_live_content_version_when_live
    CHECK (live_revision_id IS NULL OR live_content_version IS NOT NULL);

CREATE FUNCTION content_item_first_published_at_write_once() RETURNS trigger
  LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.first_published_at IS NOT NULL
     AND NEW.first_published_at IS DISTINCT FROM OLD.first_published_at THEN
    RAISE EXCEPTION 'first_published_at is write-once'
      USING ERRCODE = 'check_violation',
            CONSTRAINT = 'content_item_first_published_at_write_once';
  END IF;
  RETURN NEW;
END $$;

REVOKE EXECUTE ON FUNCTION content_item_first_published_at_write_once() FROM PUBLIC;

-- Sorts after content_item_edit_version_step (0003) and writes nothing.
CREATE TRIGGER content_item_first_published_at_write_once BEFORE UPDATE ON content_item
  FOR EACH ROW EXECUTE FUNCTION content_item_first_published_at_write_once();

ALTER TABLE content_item ENABLE ALWAYS TRIGGER content_item_first_published_at_write_once;

ALTER TABLE published_revision
  ADD COLUMN available_locales text[] NOT NULL
    CONSTRAINT published_revision_available_locales_check
    CHECK (available_locales IN ('{en}'::text[], '{uk}'::text[], '{en,uk}'::text[])),
  ADD COLUMN nda_effective_sensitive boolean NOT NULL,
  ADD COLUMN slug text NOT NULL
    CONSTRAINT published_revision_slug_format
    CHECK (char_length(slug) <= 100 AND slug COLLATE "C" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

ALTER TABLE slug_registry
  ADD CONSTRAINT slug_registry_slug_format
    CHECK (char_length(slug) <= 100 AND slug COLLATE "C" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

GRANT INSERT (item_id, revision_no, schema_version, body, governance,
              available_locales, nda_effective_sensitive, slug)
  ON published_revision TO portfolio_api;
GRANT INSERT (type, slug, item_id) ON slug_registry TO portfolio_api;
GRANT UPDATE (live_revision_id, first_published_at, live_content_version)
  ON content_item TO portfolio_api;
GRANT UPDATE (content_version) ON site_state TO portfolio_api;
