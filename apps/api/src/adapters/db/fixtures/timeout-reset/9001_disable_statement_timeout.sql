-- A transactional file that turns statement_timeout off for the session. The
-- runner sets the timeouts again before the next file, so 9002 still times out.
SET statement_timeout = 0;
