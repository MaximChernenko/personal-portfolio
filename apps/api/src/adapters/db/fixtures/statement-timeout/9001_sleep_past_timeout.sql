-- Runs far longer than the test's statement_timeout: must fail with 57014.
SELECT pg_sleep(30);
