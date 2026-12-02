// 401 before any lookup on real PostgreSQL (story 5.1, AC2): with a seeded
// fixture_item and the API connecting as portfolio_api, unauthenticated owner
// and export requests for an existing and a missing id get the same 401 and
// open no connection, while the public control returns the row.
import { afterEach, expect, it } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { migrate, MIGRATOR_ROLE } from "#api/adapters/db/migrator.js";
import {
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "#api/adapters/db/test-harness.js";
import { buildTestApp, type Lookups } from "#api/testing/test-app.js";
import { problemBody } from "./problem.js";

const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

async function seededDatabase(): Promise<{ db: TestDatabase; id: number }> {
  const db = await createTestDatabase();
  cleanups.push(() => db.drop());
  const dir = await migrationsWith("app-table");
  cleanups.push(() => removeDir(dir));
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  const { rows } = await query<{ id: number }>(
    db.as(API_ROLE),
    "INSERT INTO fixture_item (label) VALUES ('seeded') RETURNING id",
  );
  return { db, id: rows[0].id };
}

it("owner and export probes answer one identical 401 without a connection; the public control reads the row", async () => {
  const { db, id } = await seededDatabase();
  const database: Database = createDatabase(db.url(API_ROLE));
  cleanups.push(() => database.destroy());
  const lookups: Lookups = { count: 0 };
  const app = await buildTestApp({
    database,
    lookups,
    logStream: { write: () => undefined },
  });
  cleanups.push(() => app.close());

  const missing = id + 1000;
  const responses = [];
  for (const itemId of [id, missing]) {
    for (const url of [
      `/__test/owner/items/${itemId}`,
      `/__test/export/items/${itemId}`,
    ]) {
      for (const headers of [
        {},
        { cookie: "session=bogus", authorization: "Bearer bogus" },
      ]) {
        const response = await app.inject({ url, headers });
        // Export refusals also carry no-store (story 9.6); otherwise the
        // refusals are identical.
        expect(response.headers["cache-control"]).toBe(
          url.startsWith("/__test/export/") ? "no-store" : undefined,
        );
        responses.push(response);
      }
    }
  }
  const shapes = responses.map((response) => {
    const headers: Record<string, unknown> = { ...response.headers };
    delete headers.date;
    delete headers["cache-control"];
    return JSON.stringify({
      status: response.statusCode,
      headers,
      body: response.body,
    });
  });
  expect(new Set(shapes).size).toBe(1);
  expect(responses[0].statusCode).toBe(401);
  expect(responses[0].body).toBe(problemBody("unauthenticated"));
  expect(lookups.count).toBe(0);
  expect(database.pool.totalCount).toBe(0);

  const control = await app.inject(`/__test/public/items/${id}`);
  expect(control.statusCode).toBe(200);
  expect(control.json()).toEqual({ id, label: "seeded" });
  expect(lookups.count).toBe(1);
  expect(database.pool.totalCount).toBe(1);
});
