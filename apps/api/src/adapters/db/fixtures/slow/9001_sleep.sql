-- Holds the migration lock long enough for a second runner to try.
SELECT pg_sleep(2);
