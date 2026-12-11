-- The admin CLI's database role (story 7.1; AD-1, AD-22, Owner Decisions 2
-- and 3; README "Staging"). Run by `tooling/staging/provision.sh admin-role`
-- as the Neon project's owner role, connected to the project's default
-- database (roles are cluster-wide).
-- Targeted and idempotent: it creates portfolio_admin when it is missing and
-- sets its password only then (or when PORTFOLIO_ADMIN_ROTATE is on); it never
-- touches portfolio_migrator or portfolio_api. The role gets no table here:
-- migration 0007 grants it the auth tables only, so it must exist before
-- that migration runs.
--
-- The password comes from the environment through psql's \getenv, never from
-- this file, the command line or psql's history. The script prints exactly
-- one of the three `portfolio_admin:` lines below; provision.sh reads it to
-- decide whether to store a new connection URL.
\set ON_ERROR_STOP on
\set QUIET on
\getenv admin_password PORTFOLIO_ADMIN_PASSWORD
\getenv rotate PORTFOLIO_ADMIN_ROTATE
\if :{?admin_password}
\else
DO $$ BEGIN RAISE EXCEPTION 'PORTFOLIO_ADMIN_PASSWORD is not set'; END $$;
\endif
\if :{?rotate}
\else
DO $$ BEGIN RAISE EXCEPTION 'PORTFOLIO_ADMIN_ROTATE is not set'; END $$;
\endif

SELECT NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'portfolio_admin')
  AS create_admin
\gset

\if :create_admin
CREATE ROLE portfolio_admin LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOBYPASSRLS PASSWORD :'admin_password';
\echo 'portfolio_admin: created'
\elif :rotate
ALTER ROLE portfolio_admin PASSWORD :'admin_password';
\echo 'portfolio_admin: password rotated'
\else
\echo 'portfolio_admin: exists, password unchanged'
\endif

-- Fail unless the role is a plain login role: no superuser, CREATEDB,
-- CREATEROLE, replication or RLS bypass, and no membership in any role
-- (neon_superuser included).
DO $$
DECLARE
  bad boolean;
BEGIN
  SELECT r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication
         OR r.rolbypassrls OR NOT r.rolcanlogin
         OR EXISTS (SELECT FROM pg_auth_members m WHERE m.member = r.oid)
    INTO bad
  FROM pg_roles r
  WHERE r.rolname = 'portfolio_admin';
  IF bad IS NOT FALSE THEN
    RAISE EXCEPTION 'portfolio_admin is not a plain login role';
  END IF;
END $$;
