-- Must fail with statement_timeout (57014) despite 9001.
SELECT pg_sleep(30);
