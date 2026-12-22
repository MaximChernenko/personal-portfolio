// The API's database client (story 5.1): Kysely over a lazy pg pool. No
// connection is opened until the first query.
import { Kysely, PostgresDialect } from "kysely";
import pg from "pg";
import type { DB } from "./database.js";

/** How long acquiring a new connection may take before the query fails. */
export const CONNECTION_TIMEOUT_MS = 5_000;

export interface Database {
  readonly db: Kysely<DB>;
  readonly pool: pg.Pool;
  /** Ends the pool; safe to call more than once. */
  destroy(): Promise<void>;
}

export function createDatabase(connectionString: string): Database {
  const pool = new pg.Pool({
    connectionString,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
  });
  // An idle client's error (say, a server restart) is emitted on the pool and
  // would crash the process without a listener. The pool drops that client,
  // and the next query reports its own failure.
  pool.on("error", () => undefined);
  // The pool listens to idle clients only. A client in use that loses its
  // connection between two statements emits the error itself, which would
  // crash the process too: the media clean-up holds a transaction open while
  // it deletes objects (story 15.1). Its next query fails and rolls back.
  pool.on("connect", (client) => {
    client.on("error", () => undefined);
  });
  const db = new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
  let destroyed: Promise<void> | undefined;
  return {
    db,
    pool,
    destroy: () => (destroyed ??= db.destroy()),
  };
}
