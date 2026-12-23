// Create and read a Draft Project over HTTP on real PostgreSQL (story 5.2,
// AC1-AC3). The test root serves the production handlers as public routes,
// connecting as portfolio_api; production wiring on the same database answers
// the same requests with 401 before any lookup.
import {
  fieldErrorSchema,
  problemDocumentSchema,
  projectItemSchema,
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
const CONTENT_SENTINEL = "content-sentinel-5f2a";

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

function post(payload: unknown): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(payload),
  });
}

async function admin<Row extends pg.QueryResultRow>(
  sql: string,
  values?: unknown[],
): Promise<Row[]> {
  return (await query<Row>(db.admin(), sql, values)).rows;
}

async function itemCount(): Promise<number> {
  // Project items only: 0010 seeds the Profile Singleton, which has no
  // subtype row (story 13.1).
  const [row] = await admin<{ items: number; projects: number }>(
    "SELECT (SELECT count(*)::int FROM content_item WHERE type = 'project') AS items, (SELECT count(*)::int FROM project) AS projects",
  );
  expect(row.projects).toBe(row.items);
  return row.items;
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

/** Spies on every pool's `connect`: Kysely acquires each connection through it. */
function spyConnect() {
  return vi.spyOn(pg.Pool.prototype, "connect");
}

function expectProblem(
  response: LightMyRequestResponse,
  code: "not_found" | "validation_failed" | "unsupported_media_type",
) {
  const document = problemDocumentSchema.parse(response.json());
  expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
  expect(document.code).toBe(code);
  expect(response.statusCode).toBe(document.status);
  return document;
}

function expectItem(response: LightMyRequestResponse, status: number) {
  expect(response.statusCode).toBe(status);
  expect(response.headers["content-type"]).toBe(
    "application/json; charset=utf-8",
  );
  expect(response.headers["cache-control"]).toBe("no-store");
  return projectItemSchema.parse(response.json());
}

describe("create and read (AC1)", () => {
  it.each([
    ["an empty Draft", { body: {}, governance: {} }],
    [
      "a Draft with some fields",
      { body: { title: { en: "Only a title" } }, governance: {} },
    ],
    ["a full Draft", FULL],
  ])(
    "creates %s: 201, the saved fields, draft from the database, the ETag",
    async (_name, input) => {
      const before = await dbNow();
      const response = await post(input);
      const after = await dbNow();
      const item = expectItem(response, 201);
      expect(item).toEqual({
        id: item.id,
        contentState: "draft",
        savedAt: item.savedAt,
        // Without an Evidence Label its NDA status is unknown (story 16.1).
        nda: {
          review:
            input.governance.evidenceLabel === "commercial"
              ? "content"
              : "unverifiable",
          confirmedAt: null,
        },
        adrNumbers: {},
        ...input,
      });
      expect(response.headers.location).toBe(`${PROJECTS}/${item.id}`);
      expect(response.headers.etag).toBe(`"${await dbEpoch()}.1"`);

      const [row] = await admin<Record<string, unknown>>(
        `SELECT ci.type, ci.edit_version, ci.content_state, ci.first_published_at,
                ci.live_revision_id, ci.working_schema_version, ci.working_saved_at,
                ci.working_body, ci.working_governance, p.item_type
           FROM content_item ci JOIN project p ON p.item_id = ci.id
          WHERE ci.id = $1`,
        [item.id],
      );
      expect(row).toMatchObject({
        type: "project",
        edit_version: "1",
        content_state: "draft",
        first_published_at: null,
        live_revision_id: null,
        working_schema_version: 1,
        working_body: input.body,
        working_governance: input.governance,
        item_type: "project",
      });
      const savedAt = row.working_saved_at as Date;
      expect(savedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(savedAt.getTime()).toBeLessThanOrEqual(after.getTime());
      // savedAt (story 5.3) is the stored database time, RFC 3339 UTC.
      expect(item.savedAt).toBe(savedAt.toISOString());

      // Read returns the same item and the same ETag.
      const read = await app.inject(`${PROJECTS}/${item.id}`);
      expect(expectItem(read, 200)).toEqual(item);
      expect(read.headers.etag).toBe(response.headers.etag);

      const head = await app.inject({
        method: "HEAD",
        url: `${PROJECTS}/${item.id}`,
      });
      expect(head.statusCode).toBe(200);
      expect(head.headers.etag).toBe(response.headers.etag);
      expect(head.headers["cache-control"]).toBe("no-store");
      expect(head.body).toBe("");
    },
  );

  it("returns equal values for Ukrainian, emoji and astral text (jsonb may reorder keys)", async () => {
    const body = {
      title: { en: "𝒳 é é ‍👩‍💻", uk: "Ґанок «лапки» ’" },
      technologies: ["C#", "Node.js 🟢"],
    };
    const created = expectItem(await post({ body, governance: {} }), 201);
    const read = expectItem(await app.inject(`${PROJECTS}/${created.id}`), 200);
    expect(read.body).toEqual(body);
  });

  it("takes the ETag's parts from site_state and edit_version at read time", async () => {
    const created = await post({ body: {}, governance: {} });
    const { id } = expectItem(created, 201);
    const url = `${PROJECTS}/${id}`;

    await admin("UPDATE content_item SET edit_version = 2 WHERE id = $1", [id]);
    const bumped = await app.inject(url);
    expect(bumped.headers.etag).toBe(`"${await dbEpoch()}.2"`);
    expect(bumped.headers.etag).not.toBe(created.headers.etag);

    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const restored = await app.inject(url);
    expect(restored.headers.etag).toBe(`"${await dbEpoch()}.2"`);
    expect(restored.headers.etag).not.toBe(bumped.headers.etag);
  });

  it("answers 404 for an unknown id after a lookup", async () => {
    const connect = spyConnect();
    for (const id of ["999999999", "9223372036854775807"]) {
      expectProblem(await app.inject(`${PROJECTS}/${id}`), "not_found");
    }
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it.each([
    "abc",
    "0",
    "-1",
    "01",
    "1.0",
    "1e3",
    "%20",
    "9223372036854775808",
    "99999999999999999999",
  ])("answers 404 for the malformed id %j without a connection", async (id) => {
    const connect = spyConnect();
    expectProblem(await app.inject(`${PROJECTS}/${id}`), "not_found");
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("save-tier validation (AC2)", () => {
  const VALID = { body: {}, governance: {} };
  const CASES: [string, unknown, (string | number)[]][] = [
    ["an unknown top-level key", { ...VALID, slug: "x" }, []],
    ["an unknown body key", { body: { slug: "x" }, governance: {} }, ["body"]],
    [
      "an oversized unknown key (Zod quotes it in the message)",
      { body: { ["k".repeat(20_000)]: "x" }, governance: {} },
      ["body"],
    ],
    [
      "an unknown governance key",
      { body: {}, governance: { visible: true } },
      ["governance"],
    ],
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
    ["a JSON array", [VALID], []],
    ["JSON null", null, []],
    ["a JSON string", "draft", []],
  ];

  it.each(CASES)(
    "rejects %s with 422 field errors, no connection and no row",
    async (_name, payload, path) => {
      const count = await itemCount();
      const connect = spyConnect();
      const response = await post(payload);
      const document = expectProblem(response, "validation_failed");
      const errors = fieldErrorSchema.array().min(1).parse(document.errors);
      expect(errors.map((error) => error.path)).toContainEqual(path);
      expect(connect).not.toHaveBeenCalled();
      expect(await itemCount()).toBe(count);
    },
  );

  it.each<
    [string, InjectOptions, "validation_failed" | "unsupported_media_type"]
  >([
    [
      "broken JSON",
      { headers: JSON_HEADERS, payload: '{"body":' },
      "validation_failed",
    ],
    [
      "an empty JSON body",
      { headers: JSON_HEADERS, payload: "" },
      "validation_failed",
    ],
    [
      "a __proto__ key",
      {
        headers: JSON_HEADERS,
        payload: '{"body":{"__proto__":{"x":1}},"governance":{}}',
      },
      "validation_failed",
    ],
    [
      "a text/plain body",
      {
        headers: { "content-type": "text/plain" },
        payload: JSON.stringify(VALID),
      },
      "unsupported_media_type",
    ],
    [
      "no content type",
      { payload: Buffer.from(JSON.stringify(VALID)) },
      "unsupported_media_type",
    ],
  ])(
    "rejects %s before the handler, without errors, a connection or a row",
    async (_name, options, code) => {
      const count = await itemCount();
      const connect = spyConnect();
      const response = await app.inject({
        method: "POST",
        url: PROJECTS,
        ...options,
      });
      expect(response.body).toBe(problemBody(code));
      expectProblem(response, code);
      expect(connect).not.toHaveBeenCalled();
      expect(await itemCount()).toBe(count);
    },
  );
});

describe("failure mid-create", () => {
  it("rolls the content_item row back when the project insert fails", async () => {
    const count = await itemCount();
    const migrator = db.as(MIGRATOR_ROLE);
    await query(migrator, "REVOKE INSERT ON project FROM portfolio_api");
    try {
      const response = await post(FULL);
      expect(response.statusCode).toBe(500);
      expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
      expect(response.body).toBe(problemBody("internal_error"));
    } finally {
      await query(migrator, "GRANT INSERT ON project TO portfolio_api");
    }
    expect(await itemCount()).toBe(count);
    // The grant is back: the same request now succeeds.
    expectItem(await post(FULL), 201);
  });
});

describe("failure inside PostgreSQL with row data in the error", () => {
  it("answers 500 and leaves no row when a check whose detail holds the content fails", async () => {
    const count = await itemCount();
    const migrator = db.as(MIGRATOR_ROLE);
    // A 23514's detail ("Failing row contains (…)") carries the row's values.
    // NOT VALID: rows earlier tests saved with the sentinel stay.
    await query(
      migrator,
      `ALTER TABLE content_item ADD CONSTRAINT test_no_sentinel
         CHECK (working_body::text NOT LIKE '%${CONTENT_SENTINEL}%') NOT VALID`,
    );
    try {
      const response = await post(FULL);
      expect(response.statusCode).toBe(500);
      expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
      expect(response.body).toBe(problemBody("internal_error"));
    } finally {
      await query(
        migrator,
        "ALTER TABLE content_item DROP CONSTRAINT test_no_sentinel",
      );
    }
    expect(await itemCount()).toBe(count);
  });
});

describe("production wiring (AC3)", () => {
  it("answers every project request with one identical 401 and no connection, with a Project seeded", async () => {
    const seeded = expectItem(await post(FULL), 201);
    const production = await buildProductionApp({
      env: productionTestEnv(db.url(API_ROLE)),
      logStream: { write: (line) => void lines.push(line) },
    });
    try {
      const connect = spyConnect();
      const requests: InjectOptions[] = [
        {
          method: "POST",
          url: "/api/projects",
          headers: JSON_HEADERS,
          payload: JSON.stringify(FULL),
        },
        {
          method: "POST",
          url: "/api/projects",
          headers: JSON_HEADERS,
          payload: JSON.stringify({ body: { slug: "x" } }),
        },
        {
          method: "POST",
          url: "/api/projects",
          headers: JSON_HEADERS,
          payload: '{"body":',
        },
        {
          method: "POST",
          url: "/api/projects",
          headers: { "content-type": "text/plain" },
          payload: "x",
        },
        { method: "GET", url: `/api/projects/${seeded.id}` },
        { method: "GET", url: "/api/projects/999999999" },
        { method: "GET", url: "/api/projects/abc" },
      ];
      const shapes = new Set<string>();
      for (const request of requests) {
        for (const headers of [
          {},
          { cookie: "session=bogus", authorization: "Bearer bogus" },
        ]) {
          const response = await production.inject({
            ...request,
            // The CSRF headers let a mutation reach its policy (story 7.4).
            headers: { ...request.headers, ...headers, ...TEST_CSRF_HEADERS },
          });
          const responseHeaders: Record<string, unknown> = {
            ...response.headers,
          };
          delete responseHeaders.date;
          shapes.add(
            JSON.stringify({
              status: response.statusCode,
              headers: responseHeaders,
              body: response.body,
            }),
          );
          expect(response.statusCode).toBe(401);
          expect(response.body).toBe(problemBody("unauthenticated"));
        }
      }
      expect(shapes.size).toBe(1);

      const head = await production.inject({
        method: "HEAD",
        url: `/api/projects/${seeded.id}`,
      });
      expect(head.statusCode).toBe(401);
      expect(head.body).toBe("");
      expect(connect).not.toHaveBeenCalled();
    } finally {
      await production.close();
    }
  });
});

// Runs last: the tests above created, read, rejected and failed requests
// carrying CONTENT_SENTINEL.
it("never logs request bodies or stored content", () => {
  expect(lines.length).toBeGreaterThan(0);
  expect(lines.join("\n")).not.toContain(CONTENT_SENTINEL);
});
