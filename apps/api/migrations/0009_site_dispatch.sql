-- The deploy-site dispatch attempt (story 9.12; AD-10, AD-11, Owner D5, D6).
-- Runs as portfolio_migrator in one transaction. Expand-only: Publish, Save,
-- Discard, Read, List and the export keep working unchanged, and no column,
-- constraint or row is removed.
--
-- site_state keeps the last dispatch attempt only (AD-10: no build-log
-- table). After a Publish commits, and for [Rebuild site], the API starts an
-- attempt in one statement:
--
--   UPDATE site_state SET dispatch_attempt = dispatch_attempt + 1,
--     last_dispatch_at = statement_timestamp(),
--     last_dispatch_content_version = content_version,
--     last_dispatch_outcome = 'pending', last_dispatch_run_id = NULL
--   RETURNING dispatch_attempt
--
-- then sends the one dispatch request and writes its outcome with
-- `WHERE dispatch_attempt = <its own number>`, so an older response never
-- overwrites a newer attempt. Both are application rules, proven by the
-- integration tests; the database enforces only the shape below.
--
-- - dispatch_attempt: 0 until the first attempt, then that attempt's number.
-- - last_dispatch_at: the database clock when the attempt started; a
--   `pending` attempt older than 30 s is one whose process ended mid-request.
-- - last_dispatch_content_version: the desired content_version when the
--   attempt started (V); it covers every live item with
--   live_content_version <= V.
-- - last_dispatch_outcome: `pending` (the request is still running),
--   `dispatched` (GitHub answered 200 with the run's id), `unknown` (no
--   usable answer: GitHub may have started a run) or `failed` (GitHub refused
--   with a 4xx: no run started).
-- - last_dispatch_run_id: the `workflow_run_id` of that attempt's own
--   dispatch response, set exactly when the outcome is `dispatched`. A run is
--   never matched by name, actor, branch or time (Owner D6).
--
-- site_state_dispatch_whole: no attempt, and nothing recorded; or an attempt
-- with its time, version and outcome.
--
-- Grants (column-level only): portfolio_api may update the five columns
-- above and still nothing else of site_state but content_version (0006): no
-- db_epoch, INSERT or DELETE. The UPDATE reads dispatch_attempt and
-- content_version through the existing SELECT.
--
-- Existing data: the singleton row gets dispatch_attempt 0 and NULLs, which
-- the CHECKs accept. Locks: the ALTER takes ACCESS EXCLUSIVE on site_state, a
-- one-row table, and rewrites nothing; a Publish arriving meanwhile waits,
-- bounded by its own lock_timeout (503).

ALTER TABLE site_state
  ADD COLUMN dispatch_attempt bigint NOT NULL DEFAULT 0
    CONSTRAINT site_state_dispatch_attempt_check CHECK (dispatch_attempt >= 0),
  ADD COLUMN last_dispatch_at timestamptz,
  ADD COLUMN last_dispatch_content_version bigint
    CONSTRAINT site_state_last_dispatch_content_version_check
    CHECK (last_dispatch_content_version >= 0),
  ADD COLUMN last_dispatch_outcome text
    CONSTRAINT site_state_last_dispatch_outcome_check
    CHECK (last_dispatch_outcome IN ('pending', 'dispatched', 'unknown', 'failed')),
  ADD COLUMN last_dispatch_run_id bigint
    CONSTRAINT site_state_last_dispatch_run_id_check CHECK (last_dispatch_run_id >= 1),
  ADD CONSTRAINT site_state_dispatch_whole CHECK (
    CASE WHEN dispatch_attempt = 0
      THEN num_nulls(last_dispatch_at, last_dispatch_content_version, last_dispatch_outcome, last_dispatch_run_id) = 4
      ELSE num_nulls(last_dispatch_at, last_dispatch_content_version, last_dispatch_outcome) = 0
    END
  ),
  ADD CONSTRAINT site_state_dispatch_run CHECK (
    (last_dispatch_outcome = 'dispatched') = (last_dispatch_run_id IS NOT NULL)
  );

GRANT UPDATE (dispatch_attempt, last_dispatch_at, last_dispatch_content_version,
              last_dispatch_outcome, last_dispatch_run_id)
  ON site_state TO portfolio_api;
