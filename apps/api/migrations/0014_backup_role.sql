-- The backup role and the post-restore step (story 11.7; AD-21, AD-22). Runs
-- as portfolio_migrator in one transaction. Grants only: no table, column,
-- constraint or row changes, so the deployed API keeps working unchanged.
--
-- portfolio_backup (the backup job) reads everything and writes nothing.
-- pg_dump locks and reads every table and sequence, the migration ledger's
-- schema included: without it a restored database could not migrate again. The
-- default privileges cover every table and sequence a later migration
-- creates, so no future table can be missed. The role must exist before this
-- migration runs (tooling/staging/provision.sh backup-role; the test harness
-- creates it like the other roles).
--
-- portfolio_admin (the admin CLI) gains what `post-restore` needs of
-- site_state and nothing else of the content: it reads the row and updates
-- db_epoch and content_version. 0006's trigger still refuses a decrease.
--
-- Rollback: keep this file; the grants are harmless to an older API.

GRANT USAGE ON SCHEMA public, portfolio_migrations TO portfolio_backup;
GRANT SELECT ON ALL TABLES IN SCHEMA public, portfolio_migrations TO portfolio_backup;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA public, portfolio_migrations TO portfolio_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, portfolio_migrations
  GRANT SELECT ON TABLES TO portfolio_backup;
ALTER DEFAULT PRIVILEGES IN SCHEMA public, portfolio_migrations
  GRANT SELECT ON SEQUENCES TO portfolio_backup;

GRANT SELECT ON site_state TO portfolio_admin;
GRANT UPDATE (db_epoch, content_version) ON site_state TO portfolio_admin;
