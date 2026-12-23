// Save a Draft Project with If-Match over HTTP on real PostgreSQL (story 5.3,
// AC1-AC6). The test root serves the production handlers as public routes,
// connecting as portfolio_api; production wiring on the same database answers
// the same requests with 401 before any lookup. Lock contention is staged with
// a second, superuser session that holds the item's row lock (or, for the
// deadlock, an advisory lock a test-only trigger makes Save wait on).
import {
  fieldErrorSchema,
  problemDocumentSchema,
  projectItemSchema,
  staleWriteProblemSchema,
  type ProblemCode,
  type ProjectSave,
} from "@portfolio/contracts";
import type {
  FastifyInstance,
  InjectOptions,
  LightMyRequestResponse,
} from "fastify";
import pg from "pg";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest";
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
import { buildProductionApp } from "#api/production.js";
import {
  buildTestApp,
  productionTestEnv,
  TEST_CSRF_HEADERS,
} from "#api/testing/test-app.js";
import { PROBLEM_CONTENT_TYPE, problemBody } from "./problem.js";

const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };
/** Planted in saved content; it must never reach a log line. */
const CONTENT_SENTINEL = "content-sentinel-9c4e";
const SIX_HOURS = 6 * 60 * 60 * 1000;

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
const lines: string[] = [];

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  database = createDatabase(db.url(API_ROLE));
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line) => void lines.push(line) },
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

function doc(text: string) {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

const FIRST: ProjectSave = {
  body: { title: { en: "First version" } },
  governance: {},
};

const FULL: ProjectSave = {
  body: {
    title: { en: `Portfolio CMS ${CONTENT_SENTINEL}`, uk: "Портфоліо CMS 🚀" },
    summary: { en: doc("A headless CMS."), uk: doc("Безголова CMS — це 👍") },
    role: { en: doc("Sole developer.") },
    keyOutcomes: { en: doc("Shipped it."), uk: doc("Готово ✅") },
    technologies: ["TypeScript", "PostgreSQL", "Fastify"],
    period: { start: { year: 2025, month: 9 }, end: { year: 2026, month: 11 } },
  },
  governance: { evidenceLabel: "commercial", ndaSensitive: true },
} as ProjectSave;

function titled(en: string): ProjectSave {
  return { body: { title: { en } }, governance: {} };
}

async function admin<Row extends pg.QueryResultRow>(
  sql: string,
  values?: unknown[],
): Promise<Row[]> {
  return (await query<Row>(db.admin(), sql, values)).rows;
}

async function dbEpoch(): Promise<string> {
  const [row] = await admin<{ epoch: string }>(
    "SELECT db_epoch::text AS epoch FROM site_state",
  );
  return row.epoch;
}

async function dbNow(): Promise<Date> {
  const [row] = await admin<{ now: Date }>("SELECT now() AS now");
  return row.now;
}

interface StoredRow {
  edit_version: string;
  content_state: string;
  working_body: string;
  working_governance: string;
  working_schema_version: number;
  /** Full microsecond precision, for byte-identical comparisons. */
  saved_at_text: string;
  working_saved_at: Date;
}

/** The item's Working Copy, version and state, as stored. */
async function stored(id: string): Promise<StoredRow> {
  const [row] = await admin<StoredRow>(
    `SELECT edit_version, content_state, working_body::text AS working_body,
            working_governance::text AS working_governance, working_schema_version,
            working_saved_at::text AS saved_at_text, working_saved_at
       FROM content_item WHERE id = $1`,
    [id],
  );
  return row;
}

/** Spies on every pool's `connect`: Kysely acquires each connection through it. */
function spyConnect() {
  return vi.spyOn(pg.Pool.prototype, "connect");
}

function expectItem(response: LightMyRequestResponse, status: number) {
  expect(response.statusCode).toBe(status);
  expect(response.headers["content-type"]).toBe(
    "application/json; charset=utf-8",
  );
  expect(response.headers["cache-control"]).toBe("no-store");
  return projectItemSchema.parse(response.json());
}

function expectProblem(response: LightMyRequestResponse, code: ProblemCode) {
  expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
  const document = problemDocumentSchema.parse(response.json());
  expect(document.code).toBe(code);
  expect(response.statusCode).toBe(document.status);
  // Since story 5.7 a 412 carries the item's current ETag; no other problem does.
  if (code !== "precondition_failed") {
    expect(response.headers.etag).toBeUndefined();
  }
  return document;
}

async function expectStale(
  response: LightMyRequestResponse,
  reason: "saved_elsewhere" | "restored",
  id: string,
) {
  expectProblem(response, "precondition_failed");
  const problem = staleWriteProblemSchema.parse(response.json());
  expect(problem.reason).toBe(reason);
  expect(problem.savedFrom).toBeNull();
  // The item's current ETag, from the stored row: a rejected write changes
  // nothing, so this is the version the stale ETag was compared against.
  expect(response.headers.etag).toBe(
    `"${await dbEpoch()}.${(await stored(id)).edit_version}"`,
  );
  return problem;
}

async function create(
  input: ProjectSave = FIRST,
): Promise<{ id: string; etag: string }> {
  const response = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(input),
  });
  const item = expectItem(response, 201);
  return { id: item.id, etag: response.headers.etag as string };
}

function save(
  id: string,
  ifMatch: string | string[] | undefined,
  payload: unknown,
  options: Omit<InjectOptions, "method" | "url"> = {},
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string | string[]> = { ...JSON_HEADERS };
  if (ifMatch !== undefined) headers["if-match"] = ifMatch;
  return app.inject({
    method: "PUT",
    url: `${PROJECTS}/${id}`,
    headers: { ...headers, ...(options.headers as object) },
    payload: options.payload ?? JSON.stringify(payload),
  });
}

/** A superuser session holding the item's row lock until released. */
async function holdRowLock(id: string) {
  const client = new pg.Client(db.admin());
  client.on("error", () => undefined);
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT 1 FROM content_item WHERE id = $1 FOR UPDATE", [
    id,
  ]);
  let released: Promise<void> | undefined;
  return {
    client,
    /** Ends the transaction and the session; safe to call more than once. */
    release: () =>
      (released ??= (async () => {
        await client.query("ROLLBACK").catch(() => undefined);
        await client.end();
      })()),
  };
}

/** Waits until `count` portfolio_api sessions are waiting on a lock. */
async function lockWaiters(count: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const [row] = await admin<{ waiting: number }>(
      `SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND usename = $1
          AND wait_event_type = 'Lock'`,
      [API_ROLE],
    );
    if (row.waiting >= count) return;
    if (Date.now() > deadline) {
      throw new Error(`only ${row.waiting} of ${count} Saves wait on a lock`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("save with the current ETag", () => {
  it("answers 200 with the new content, a new ETag and the database's saved-at", async () => {
    const { id, etag } = await create();
    const epoch = await dbEpoch();
    expect(etag).toBe(`"${epoch}.1"`);

    const before = await dbNow();
    const response = await save(id, etag, FULL);
    const after = await dbNow();
    const item = expectItem(response, 200);
    expect(response.headers.etag).toBe(`"${epoch}.2"`);
    expect(response.headers.location).toBeUndefined();

    const row = await stored(id);
    expect(item).toEqual({
      id,
      contentState: "draft",
      savedAt: row.working_saved_at.toISOString(),
      nda: { review: "content", confirmedAt: null },
      adrNumbers: {},
      ...FULL,
    });
    expect(row).toMatchObject({
      edit_version: "2",
      content_state: "draft",
      working_schema_version: 1,
    });
    expect(JSON.parse(row.working_body)).toEqual(FULL.body);
    expect(JSON.parse(row.working_governance)).toEqual(FULL.governance);
    expect(row.working_saved_at.getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(row.working_saved_at.getTime()).toBeLessThanOrEqual(after.getTime());

    // Read returns the saved item and the same ETag.
    const read = await app.inject(`${PROJECTS}/${id}`);
    expect(expectItem(read, 200)).toEqual(item);
    expect(read.headers.etag).toBe(response.headers.etag);

    // The new ETag is the next precondition; the old one is now stale.
    const next = await save(id, response.headers.etag as string, FIRST);
    expect(expectItem(next, 200).body).toEqual(FIRST.body);
    expect(next.headers.etag).toBe(`"${epoch}.3"`);
    await expectStale(await save(id, etag, FULL), "saved_elsewhere", id);
    expect((await stored(id)).edit_version).toBe("3");
  });

  it("can empty a Working Copy that had content", async () => {
    const { id, etag } = await create(FULL);
    const item = expectItem(
      await save(id, etag, { body: {}, governance: {} }),
      200,
    );
    expect(item.body).toEqual({});
    expect(item.governance).toEqual({});
    expect(JSON.parse((await stored(id)).working_body)).toEqual({});
  });
});

describe("no usable precondition (AC1)", () => {
  const EPOCH = "0b6f2f4e-8c1a-4d55-9a0e-3f2a1c9d7e10";

  it.each<[string, (etag: string) => string | string[] | undefined]>([
    ["no If-Match", () => undefined],
    ["an empty If-Match", () => ""],
    ["the wildcard", () => "*"],
    ["a weak ETag", (etag) => `W/${etag}`],
    ["an unquoted ETag", (etag) => etag.slice(1, -1)],
    ["two ETags", (etag) => `${etag}, ${etag}`],
    ["the ETag and the wildcard", (etag) => `${etag}, *`],
    ["a repeated If-Match header", (etag) => [etag, etag]],
    ["a foreign format", () => '"v1"'],
    ["version 0", () => `"${EPOCH}.0"`],
    ["an uppercase epoch", (etag) => etag.toUpperCase()],
  ])(
    "answers 428 for %s, with no connection and nothing written",
    async (_name, ifMatch) => {
      const { id, etag } = await create();
      const before = await stored(id);
      const connect = spyConnect();
      const response = await save(id, ifMatch(etag), FULL);
      expect(response.body).toBe(problemBody("precondition_required"));
      expectProblem(response, "precondition_required");
      expect(connect).not.toHaveBeenCalled();
      expect(await stored(id)).toEqual(before);
    },
  );

  it("checks the id before If-Match, and If-Match before the body", async () => {
    const { id } = await create();
    const connect = spyConnect();
    expectProblem(await save("abc", undefined, FULL), "not_found");
    expectProblem(
      await save(id, undefined, { body: { slug: "x" } }),
      "precondition_required",
    );
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("two clients with the same ETag (AC2)", () => {
  it("lets the first write and answers the second 412 saved_elsewhere with the first's saved-at", async () => {
    const { id, etag } = await create();
    const a = await save(id, etag, titled(`A ${CONTENT_SENTINEL}`));
    const saved = expectItem(a, 200);
    const afterA = await stored(id);

    const b = await save(id, etag, titled("B"));
    expect(b.statusCode).toBe(412);
    const problem = await expectStale(b, "saved_elsewhere", id);
    expect(Object.keys(problem).sort()).toEqual([
      "code",
      "reason",
      "savedAt",
      "savedFrom",
      "status",
      "title",
    ]);
    expect(problem.savedAt).toBe(saved.savedAt);
    expect(problem.savedAt).toBe(afterA.working_saved_at.toISOString());

    // Nothing of B's was written: A's content, version 2, byte-identical.
    const after = await stored(id);
    expect(after).toEqual(afterA);
    expect(after.edit_version).toBe("2");
    expect(JSON.parse(after.working_body)).toEqual(
      titled(`A ${CONTENT_SENTINEL}`).body,
    );

    // B recovers by reading the current ETag and saving again.
    const read = await app.inject(`${PROJECTS}/${id}`);
    const retry = await save(id, read.headers.etag as string, titled("B"));
    expect(expectItem(retry, 200).body).toEqual(titled("B").body);
    expect((await stored(id)).edit_version).toBe("3");
  });
});

describe("how the Save transaction ends", () => {
  // A rejected Save must ROLLBACK, not COMMIT: committing writes nothing
  // today only because no statement precedes the comparison, and would
  // persist any statement later added there (Review Triage Log row 1).
  // Kysely ends a transaction with a literal `commit` or `rollback` sent
  // through the pool client, so the statements of one Save show its ending.
  const CONTROL = /^\s*(begin|start transaction|commit|rollback)\b/i;

  async function transactionControl(
    run: () => Promise<LightMyRequestResponse>,
  ): Promise<{ response: LightMyRequestResponse; control: string[] }> {
    const statements: string[] = [];
    const original = pg.Client.prototype.query;
    vi.spyOn(pg.Client.prototype, "query").mockImplementation(function (
      this: pg.Client,
      ...args: unknown[]
    ) {
      const [text] = args;
      if (typeof text === "string") statements.push(text);
      return (original as (...a: unknown[]) => unknown).apply(this, args);
    } as typeof original);
    const response = await run();
    vi.restoreAllMocks();
    const control = statements
      .filter((text) => CONTROL.test(text))
      .map((text) => text.trim().toLowerCase());
    return { response, control };
  }

  it("commits a successful Save", async () => {
    const { id, etag } = await create();
    const { response, control } = await transactionControl(() =>
      save(id, etag, FULL),
    );
    expectItem(response, 200);
    expect(control).toEqual(["begin", "commit"]);
  });

  it("rolls back a 412 saved_elsewhere", async () => {
    const { id, etag } = await create();
    expectItem(await save(id, etag, FIRST), 200);
    const { response, control } = await transactionControl(() =>
      save(id, etag, FULL),
    );
    await expectStale(response, "saved_elsewhere", id);
    expect(control).toEqual(["begin", "rollback"]);
  });

  it("rolls back a 412 restored", async () => {
    const { id, etag } = await create();
    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const { response, control } = await transactionControl(() =>
      save(id, etag, FULL),
    );
    await expectStale(response, "restored", id);
    expect(control).toEqual(["begin", "rollback"]);
  });

  it("rolls back a 404 for an unknown id", async () => {
    const { etag } = await create();
    const { response, control } = await transactionControl(() =>
      save("999999", etag, FULL),
    );
    expectProblem(response, "not_found");
    expect(control).toEqual(["begin", "rollback"]);
  });
});

describe("an ETag from before a restore (AC5)", () => {
  it("answers 412 restored and writes nothing", async () => {
    const { id, etag } = await create();
    const before = await stored(id);
    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const response = await save(id, etag, FULL);
    expect(response.statusCode).toBe(412);
    const problem = await expectStale(response, "restored", id);
    expect(problem.savedAt).toBe(before.working_saved_at.toISOString());
    expect(await stored(id)).toEqual(before);

    // The current ETag carries the new epoch and saves.
    const read = await app.inject(`${PROJECTS}/${id}`);
    expect(read.headers.etag).toBe(`"${await dbEpoch()}.1"`);
    expectItem(await save(id, read.headers.etag as string, FULL), 200);
  });

  it("reports restored, not saved_elsewhere, when the version differs too", async () => {
    const { id, etag } = await create();
    const read = await save(id, etag, FIRST);
    expectItem(read, 200);
    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const before = await stored(id);
    await expectStale(await save(id, etag, FULL), "restored", id);
    expect(await stored(id)).toEqual(before);
  });
});

describe("invalid content (AC3)", () => {
  const CASES: [string, unknown, (string | number)[]][] = [
    ["an unknown top-level key", { ...FIRST, slug: "x" }, []],
    ["an unknown body key", { body: { slug: "x" }, governance: {} }, ["body"]],
    [
      "an unknown locale",
      { body: { title: { fr: "x" } }, governance: {} },
      ["body", "title"],
    ],
    [
      "a wrong type",
      { body: { title: { en: 42 } }, governance: {} },
      ["body", "title", "en"],
    ],
    [
      "a title over 200 characters",
      { body: { title: { en: "x".repeat(201) } }, governance: {} },
      ["body", "title", "en"],
    ],
    [
      "a NUL character",
      { body: { title: { en: "a\u0000b" } }, governance: {} },
      ["body", "title", "en"],
    ],
    [
      "a lone surrogate",
      { body: { title: { en: "a\ud800b" } }, governance: {} },
      ["body", "title", "en"],
    ],
    [
      "Commercial without ndaSensitive",
      { body: {}, governance: { evidenceLabel: "commercial" } },
      ["governance", "ndaSensitive"],
    ],
    [
      "a duplicate technology",
      { body: { technologies: ["React", "react"] }, governance: {} },
      ["body", "technologies", 1],
    ],
    ["a missing body", { governance: {} }, ["body"]],
    ["a missing governance", { body: {} }, ["governance"]],
    ["a JSON array", [FIRST], []],
    ["JSON null", null, []],
  ];

  it.each(CASES)(
    "rejects %s with 422 field errors, no connection and nothing written",
    async (_name, payload, path) => {
      const { id, etag } = await create();
      const before = await stored(id);
      const connect = spyConnect();
      const response = await save(id, etag, payload);
      const document = expectProblem(response, "validation_failed");
      const errors = fieldErrorSchema.array().min(1).parse(document.errors);
      expect(errors.map((error) => error.path)).toContainEqual(path);
      expect(connect).not.toHaveBeenCalled();
      expect(await stored(id)).toEqual(before);
    },
  );

  it.each<[string, Omit<InjectOptions, "method" | "url">, ProblemCode]>([
    ["broken JSON", { payload: '{"body":' }, "validation_failed"],
    [
      "a text/plain body",
      {
        headers: { "content-type": "text/plain" },
        payload: JSON.stringify(FIRST),
      },
      "unsupported_media_type",
    ],
  ])(
    "rejects %s before the handler, with no connection and nothing written",
    async (_name, options, code) => {
      const { id, etag } = await create();
      const before = await stored(id);
      const connect = spyConnect();
      const response = await save(id, etag, undefined, options);
      expect(response.body).toBe(problemBody(code));
      expect(connect).not.toHaveBeenCalled();
      expect(await stored(id)).toEqual(before);
    },
  );
});

describe("unknown or malformed id", () => {
  it("answers 404 for an unknown id after a lookup", async () => {
    const { etag } = await create();
    const connect = spyConnect();
    expectProblem(await save("999999999", etag, FIRST), "not_found");
    expect(connect).toHaveBeenCalledTimes(1);
  });

  it.each(["abc", "0", "-1", "01", "9223372036854775808"])(
    "answers 404 for the malformed id %j without a connection",
    async (id) => {
      const { etag } = await create();
      const connect = spyConnect();
      expectProblem(await save(id, etag, FIRST), "not_found");
      expect(connect).not.toHaveBeenCalled();
    },
  );
});

describe("lock contention (AC4)", () => {
  it("answers 503 lock_timeout when the row lock is held past lock_timeout, writes nothing, and the same ETag saves later", async () => {
    const { id, etag } = await create();
    const before = await stored(id);
    const holder = await holdRowLock(id);
    let response: LightMyRequestResponse;
    const started = Date.now();
    try {
      response = await save(id, etag, FULL);
    } finally {
      await holder.release();
    }
    const waited = Date.now() - started;
    expect(response.statusCode).toBe(503);
    expect(response.body).toBe(problemBody("lock_timeout"));
    expectProblem(response, "lock_timeout");
    // lock_timeout is 2 s.
    expect(waited).toBeGreaterThanOrEqual(1_900);
    expect(await stored(id)).toEqual(before);

    const retry = await save(id, etag, FULL);
    expect(expectItem(retry, 200).body).toEqual(FULL.body);
    expect((await stored(id)).edit_version).toBe("2");
  });

  it("answers 503 lock_timeout to a deadlock victim and writes nothing", async () => {
    const { id, etag } = await create();
    const before = await stored(id);
    const key = 5_300_001;
    // Test-only: makes this item's UPDATE wait on an advisory lock.
    await admin(
      `CREATE FUNCTION test_save_waits() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN PERFORM pg_advisory_xact_lock(${key}); RETURN NEW; END $$`,
    );
    await admin(
      `CREATE TRIGGER test_save_waits BEFORE UPDATE ON content_item
         FOR EACH ROW WHEN (OLD.id = ${Number(id)}) EXECUTE FUNCTION test_save_waits()`,
    );
    const holder = new pg.Client(db.admin());
    holder.on("error", () => undefined);
    await holder.connect();
    try {
      await holder.query("BEGIN");
      // Save's own deadlock check (1 s) runs first, so Save is the victim.
      await holder.query("SET LOCAL deadlock_timeout = '10s'");
      await holder.query(`SELECT pg_advisory_xact_lock(${key})`);

      const started = Date.now();
      const pending = save(id, etag, FULL);
      // Save holds the row lock and waits on the advisory lock.
      await lockWaiters(1);
      // The holder now waits on Save's row lock: a cycle.
      const holderWait = holder.query(
        "SELECT 1 FROM content_item WHERE id = $1 FOR UPDATE",
        [id],
      );
      const response = await pending;
      const waited = Date.now() - started;
      await holderWait;

      expect(response.statusCode).toBe(503);
      expect(response.body).toBe(problemBody("lock_timeout"));
      // Detected at deadlock_timeout (1 s), before lock_timeout (2 s).
      expect(waited).toBeLessThan(1_900);
      await holder.query("ROLLBACK");
    } finally {
      await holder.end().catch(() => undefined);
      await admin("DROP TRIGGER IF EXISTS test_save_waits ON content_item");
      await admin("DROP FUNCTION IF EXISTS test_save_waits()");
    }
    expect(await stored(id)).toEqual(before);
    expectItem(await save(id, etag, FULL), 200);
  });

  it("stamps saved-at after the lock wait, not at the transaction's start", async () => {
    const { id, etag } = await create();
    const holder = await holdRowLock(id);
    let released: Date;
    let response: LightMyRequestResponse;
    try {
      const pending = save(id, etag, FULL);
      await lockWaiters(1);
      await new Promise((resolve) => setTimeout(resolve, 300));
      released = await dbNow();
      await holder.release();
      response = await pending;
    } finally {
      await holder.release();
    }
    const item = expectItem(response, 200);
    expect(new Date(item.savedAt as string).getTime()).toBeGreaterThanOrEqual(
      released.getTime(),
    );
  });
});

describe("competing Saves with one ETag", () => {
  async function race(count: number) {
    const { id, etag } = await create();
    const holder = await holdRowLock(id);
    let responses: LightMyRequestResponse[];
    try {
      const pending = Array.from({ length: count }, (_, index) =>
        save(id, etag, titled(`racer ${index}`)),
      );
      // Barrier: every Save the pool can run waits on the row lock.
      await lockWaiters(Math.min(count, database.pool.options.max ?? 10));
      await holder.release();
      responses = await Promise.all(pending);
    } finally {
      await holder.release();
    }
    const winners = responses.filter((response) => response.statusCode === 200);
    expect(winners).toHaveLength(1);
    const losers = responses.filter((response) => response.statusCode !== 200);
    expect(losers).toHaveLength(count - 1);
    const winner = expectItem(winners[0], 200);
    for (const loser of losers) {
      expect((await expectStale(loser, "saved_elsewhere", id)).savedAt).toBe(
        winner.savedAt,
      );
    }
    const row = await stored(id);
    expect(row.edit_version).toBe("2");
    expect(JSON.parse(row.working_body)).toEqual(winner.body);
    expect(winners[0].headers.etag).toBe(`"${await dbEpoch()}.2"`);
  }

  it("two Saves released together: exactly one 200, one 412", async () => {
    await race(2);
  });

  it("50 concurrent Saves: exactly one winner, 49 saved_elsewhere, version 2", async () => {
    await race(50);
  });
});

describe("application clock skewed by six hours (AC6)", () => {
  it("returns the database time as saved-at in the 200 and in the later 412", async () => {
    const { id, etag } = await create();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + SIX_HOURS);

    const before = await dbNow();
    const saved = expectItem(await save(id, etag, FULL), 200);
    const after = await dbNow();
    const row = await stored(id);
    expect(saved.savedAt).toBe(row.working_saved_at.toISOString());
    const savedAt = new Date(saved.savedAt as string).getTime();
    expect(savedAt).toBeGreaterThanOrEqual(before.getTime());
    expect(savedAt).toBeLessThanOrEqual(after.getTime());
    // The application clock is hours ahead of the database's.
    expect(Date.now() - savedAt).toBeGreaterThan(SIX_HOURS - 60_000);

    const conflict = await expectStale(
      await save(id, etag, FIRST),
      "saved_elsewhere",
      id,
    );
    expect(conflict.savedAt).toBe(saved.savedAt);
  });
});

// Save of Published, Published-with-Pending-Changes and Unpublished items
// (story 5.6) is covered by project-pending-changes.integration.test.ts.

describe("production wiring", () => {
  it("answers every Save with one identical 401 and no connection, with a Project seeded", async () => {
    const { id, etag } = await create(FULL);
    const production = await buildProductionApp({
      env: productionTestEnv(db.url(API_ROLE)),
      logStream: { write: (line) => void lines.push(line) },
    });
    try {
      const connect = spyConnect();
      const requests: InjectOptions[] = [
        { headers: { ...JSON_HEADERS, "if-match": etag }, payload: FULL },
        { headers: JSON_HEADERS, payload: FULL },
        { headers: { ...JSON_HEADERS, "if-match": "*" }, payload: FULL },
        {
          headers: { ...JSON_HEADERS, "if-match": etag },
          payload: { body: { slug: "x" } },
        },
        { headers: { ...JSON_HEADERS, "if-match": etag }, payload: '{"body":' },
        { headers: { "content-type": "text/plain" }, payload: "x" },
      ].map((request) => ({
        ...request,
        payload:
          typeof request.payload === "string"
            ? request.payload
            : JSON.stringify(request.payload),
      }));
      const shapes = new Set<string>();
      for (const url of [
        `/api/projects/${id}`,
        "/api/projects/999999999",
        "/api/projects/abc",
      ]) {
        for (const request of requests) {
          for (const credentials of [
            {},
            { cookie: "session=bogus", authorization: "Bearer bogus" },
          ]) {
            const response = await production.inject({
              ...request,
              method: "PUT",
              url,
              headers: {
                ...request.headers,
                ...credentials,
                ...TEST_CSRF_HEADERS,
              },
            });
            const headers: Record<string, unknown> = { ...response.headers };
            delete headers.date;
            shapes.add(
              JSON.stringify({
                status: response.statusCode,
                headers,
                body: response.body,
              }),
            );
            expect(response.statusCode).toBe(401);
            expect(response.body).toBe(problemBody("unauthenticated"));
          }
        }
      }
      expect(shapes.size).toBe(1);
      expect(connect).not.toHaveBeenCalled();
      expect((await stored(id)).edit_version).toBe("1");
    } finally {
      await production.close();
    }
  });
});

// Runs last: the tests above saved, rejected, timed out and failed requests
// carrying CONTENT_SENTINEL.
it("never logs request bodies or stored content", () => {
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.join("\n")).not.toContain(CONTENT_SENTINEL);
});
