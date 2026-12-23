-- The backup job's database role (story 11.7; AD-1, AD-21, AD-22). Run by
-- `tooling/staging/provision.sh backup-role` as the Neon project's owner role,
-- connected to the project's default database (roles are cluster-wide).
-- Targeted and idempotent: it creates portfolio_backup when it is missing and
-- sets its password only then (or when PORTFOLIO_BACKUP_ROTATE is on); it
-- touches no other role. The role gets no table here: migration 0014 lets it
-- read everything, so it must exist before that migration runs, and before a
-- dump is restored, whose grants name it.
--
-- The password comes from the environment through psql's \getenv, never from
-- this file, the command line or psql's history. The script prints exactly
-- one of the three `portfolio_backup:` lines below; provision.sh reads it to
-- decide whether to store a new password.
\set ON_ERROR_STOP on
\set QUIET on
\getenv backup_password PORTFOLIO_BACKUP_PASSWORD
\getenv rotate PORTFOLIO_BACKUP_ROTATE
\if :{?backup_password}
\else
DO $$ BEGIN RAISE EXCEPTION 'PORTFOLIO_BACKUP_PASSWORD is not set'; END $$;
\endif
\if :{?rotate}
\else
DO $$ BEGIN RAISE EXCEPTION 'PORTFOLIO_BACKUP_ROTATE is not set'; END $$;
\endif

SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'portfolio_backup')
  AS create_backup
\gset

\if :create_backup
CREATE ROLE portfolio_backup LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOBYPASSRLS PASSWORD :'backup_password';
\echo 'portfolio_backup: created'
\elif :rotate
ALTER ROLE portfolio_backup PASSWORD :'backup_password';
\echo 'portfolio_backup: password rotated'
\else
\echo 'portfolio_backup: exists, password unchanged'
\endif

-- Fail unless the role is a plain login role: no superuser, CREATEDB,
-- CREATEROLE, replication or RLS bypass, and no membership in any role
-- (neon_superuser and pg_read_all_data included).
DO $$
DECLARE
  bad boolean;
BEGIN
  SELECT r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication
         OR r.rolbypassrls OR NOT r.rolcanlogin
         OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid)
    INTO bad
  FROM pg_roles r
  WHERE r.rolname = 'portfolio_backup';
  IF bad IS NOT FALSE THEN
    RAISE EXCEPTION 'portfolio_backup is not a plain login role';
  END IF;
END $$;
