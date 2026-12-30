// The public export on real PostgreSQL (story 9.6; criteria 1–13; R6, R8,
// R9; AD-5, AD-15, AD-24). Each test gets its own database, migrated by the
// product migrations, and the test root connecting as portfolio_api. The
// export is reached only with the per-process test credential: the test root
// has no `public` twin of it. Lifecycle states are seeded with `seedProject`
// as portfolio_migrator or driven through the test root's public Project
// routes; out-of-band revisions (the malformed, inconsistent and sensitive
// ones the export must refuse) are planted by the admin, the only way to
// write them. Every log line of every app is captured, and after each test
// none may hold the credential, its digest or a sentinel.
//
// Concurrency is synchronized on observable lock waits (`lockWaiters`) and on
// a test-local Kysely plugin that pauses the export after its version read
// (Design Notes), never on a fixed sleep.
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import {
  exportSchema,
  type ProfileRenderLocale,
  problemDocumentSchema,
  type Export,
  type ProblemCode,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import type {
  KyselyPlugin,
  PluginTransformQueryArgs,
  PluginTransformResultArgs,
  QueryResult,
  RootOperationNode,
  UnknownRow,
} from "kysely";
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
import { routePolicyTable } from "./policies.js";
import { readProjectExport } from "#api/application/export.js";
import { publishProject } from "#api/application/projects.js";
import { buildProjectRenderModelFromRevision } from "#api/domain/project-render-model.js";
import { buildProductionApp } from "#api/production.js";
import { seedProject, type SeededState } from "#api/testing/lifecycle-seed.js";
import {
  buildTestApp,
  productionTestEnv,
  TEST_API_COMMIT,
  TEST_CSRF_HEADERS,
  TEST_EXPORT_CREDENTIAL,
  TEST_EXPORT_CREDENTIAL_SHA256,
  type Lookups,
} from "#api/testing/test-app.js";
import { PROBLEM_CONTENT_TYPE, problemBody } from "./problem.js";

const EXPORT = "/api/export";
const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };
const VALID = `Bearer ${TEST_EXPORT_CREDENTIAL}`;
const AUTHORIZED = { authorization: VALID };

/** Sentinels planted where nothing may be exported (criterion 6). */
const SENTINELS = {
  draft: `draft-sentinel-${randomUUID()}`,
  workingCopy: `working-copy-sentinel-${randomUUID()}`,
  bodyKey: `body-key-sentinel-${randomUUID()}`,
  bodyValue: `body-value-sentinel-${randomUUID()}`,
  employer: `employer-sentinel-${randomUUID()}`,
};

/**
 * In the title of a Project that is served: it must appear in the 200 body
 * and never in a log line, so logging the envelope fails (criterion 13).
 */
const EXPORTED_SENTINEL = `exported-sentinel-${randomUUID()}`;

/** Never in any captured log line: the credentials, their digests, the sentinels. */
const NEVER_LOGGED: string[] = [
  TEST_EXPORT_CREDENTIAL,
  TEST_EXPORT_CREDENTIAL_SHA256,
  EXPORTED_SENTINEL,
  ...Object.values(SENTINELS),
];

let dir: string;
const cleanups: (() => Promise<void>)[] = [];
const captured: string[][] = [];

beforeAll(async () => {
  dir = await migrationsWith();
});

afterEach(async () => {
  vi.restoreAllMocks();
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  // Criterion 13, on every path every test exercised.
  const lines = captured.splice(0).flat();
  for (const line of lines) {
    for (const value of NEVER_LOGGED) expect(line).not.toContain(value);
  }
});

afterAll(async () => {
  if (dir) await removeDir(dir);
});

interface Env {
  readonly db: TestDatabase;
  readonly database: Database;
  readonly app: FastifyInstance;
  readonly lines: string[];
  readonly lookups: Lookups;
}

function capture(): { write(line: string): void; lines: string[] } {
  const lines: string[] = [];
  captured.push(lines);
  return { lines, write: (line) => void lines.push(line) };
}

/** A migrated database of its own and the test root on it. */
async function fresh(): Promise<Env> {
  const db = await createTestDatabase();
  cleanups.push(() => db.drop());
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  const database = createDatabase(db.url(API_ROLE));
  cleanups.push(() => database.destroy());
  const log = capture();
  const lookups: Lookups = { count: 0 };
  const app = await buildTestApp({ database, lookups, logStream: log });
  cleanups.push(() => app.close());
  return { db, database, app, lines: log.lines, lookups };
}

async function admin<Row extends pg.QueryResultRow>(
  env: Env,
  sql: string,
  values?: unknown[],
): Promise<Row[]> {
  return (await query<Row>(env.db.admin(), sql, values)).rows;
}

async function contentVersion(env: Env): Promise<number> {
  const [row] = await admin<{ version: string }>(
    env,
    "SELECT content_version AS version FROM site_state",
  );
  return Number(row.version);
}

function doc(text: string): RichText {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

/** A Personal, publish-ready Project in English. */
function ready(title: string): ProjectSave {
  return {
    body: {
      title: { en: title },
      summary: { en: doc(`${title} summary`) },
      role: { en: doc(`${title} role`) },
      keyOutcomes: { en: doc(`${title} outcomes`) },
      technologies: ["TypeScript"],
    },
    governance: { evidenceLabel: "personal" },
  };
}

let counter = 0;
function unique(prefix = "Project"): string {
  counter += 1;
  return `${prefix} ${counter}`;
}

function exportRequest(
  app: FastifyInstance,
  headers: Record<string, string | string[]> = AUTHORIZED,
  method: "GET" | "HEAD" = "GET",
): Promise<LightMyRequestResponse> {
  return app.inject({ method, url: EXPORT, headers });
}

/** A 200 export: JSON, no-store, and a valid envelope (criterion 9). */
function expectExport(response: LightMyRequestResponse): Export {
  expect(response.statusCode).toBe(200);
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.headers["content-type"]).toBe(
    "application/json; charset=utf-8",
  );
  return exportSchema.parse(response.json());
}

/** A problem with `no-store` and only the generic body. */
function expectProblem(response: LightMyRequestResponse, code: ProblemCode) {
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.headers["content-type"]).toBe(PROBLEM_CONTENT_TYPE);
  expect(response.body).toBe(problemBody(code));
  expect(problemDocumentSchema.parse(response.json()).code).toBe(code);
}

/** A Draft created through the test root, with its id. */
async function draftItem(env: Env, save: ProjectSave): Promise<string> {
  const created = await env.app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(save),
  });
  expect(created.statusCode).toBe(201);
  return (created.json() as { id: string }).id;
}

async function draftWithEtag(
  env: Env,
  save: ProjectSave = ready(unique()),
): Promise<{ id: string; etag: string }> {
  const created = await env.app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(save),
  });
  expect(created.statusCode).toBe(201);
  return {
    id: (created.json() as { id: string }).id,
    etag: created.headers.etag as string,
  };
}

function publishRequest(env: Env, id: string, etag: string) {
  return env.app.inject({
    method: "POST",
    url: `${PROJECTS}/${id}/publish`,
    headers: { "if-match": etag },
  });
}

/** A seeded item in `state`, with a publish-ready body. */
async function seed(
  env: Env,
  state: SeededState,
  title = unique("Seeded"),
  slug = `seeded-${++counter}`,
) {
  const content = ready(title);
  return seedProject(env.db.as(MIGRATOR_ROLE), state, {
    body: content.body,
    governance: content.governance,
    slug,
  });
}

interface Planted {
  readonly body?: unknown;
  readonly governance?: unknown;
  readonly schemaVersion?: number;
  readonly availableLocales?: readonly string[];
  readonly ndaEffectiveSensitive?: boolean;
  readonly slug?: string;
}

/**
 * A live item whose live revision is planted out of band by the admin: a
 * well-formed Published item, then revision 2 with the given stored values
 * and the live pointer moved to it. Returns the decimal ids.
 */
async function plant(
  env: Env,
  planted: Planted,
): Promise<{ itemId: string; revisionId: string }> {
  const seeded = await seed(env, "published");
  const base = ready(unique("Planted"));
  const [revision] = await admin<{ id: string }>(
    env,
    `INSERT INTO published_revision
       (item_id, revision_no, schema_version, body, governance,
        available_locales, nda_effective_sensitive, slug)
     VALUES ($1, 2, $2, $3, $4, $5::text[], $6, $7)
     RETURNING id`,
    [
      seeded.id,
      planted.schemaVersion ?? 1,
      JSON.stringify(planted.body ?? base.body),
      JSON.stringify(planted.governance ?? base.governance),
      planted.availableLocales ?? ["en"],
      planted.ndaEffectiveSensitive ?? false,
      planted.slug ?? `planted-${counter}`,
    ],
  );
  await admin(
    env,
    `UPDATE content_item
        SET live_revision_id = $2, edit_version = edit_version + 1
      WHERE id = $1`,
    [seeded.id, revision.id],
  );
  return { itemId: seeded.id, revisionId: revision.id };
}

/** The `exportFailure` lines of a log, parsed. */
function failureLines(lines: readonly string[]): Record<string, unknown>[] {
  return lines
    .map((line) => JSON.parse(line) as Record<string, unknown>)
    .filter((line) => Object.hasOwn(line, "exportFailure"));
}

/**
 * Exactly one `exportFailure` line, at `error` level, holding the reason and
 * the given ids and nothing else from the content.
 */
function expectFailureLine(
  lines: readonly string[],
  failure: { reason: string; itemId?: string; revisionId?: string },
): void {
  const found = failureLines(lines);
  expect(found).toHaveLength(1);
  const [line] = found;
  expect(line.exportFailure).toEqual(failure);
  expect(line.level).toBe(50);
  expect(line.msg).toBe("export failed");
  expect(
    Object.keys(line).filter(
      (key) => !["level", "time", "pid", "hostname", "reqId"].includes(key),
    ),
  ).toEqual(["exportFailure", "msg"]);
}

/** Every statement the pg clients send during `run`. */
async function statementsOf<T>(
  run: () => Promise<T>,
): Promise<{ result: T; statements: string[] }> {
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
  try {
    return { result: await run(), statements };
  } finally {
    vi.restoreAllMocks();
  }
}

/** A session holding a lock until released. */
async function holdLock(connection: pg.ClientConfig, sql: string) {
  const client = new pg.Client(connection);
  client.on("error", () => undefined);
  await client.connect();
  await client.query("BEGIN");
  await client.query(sql);
  let released: Promise<void> | undefined;
  return {
    release: () =>
      (released ??= (async () => {
        await client.query("ROLLBACK").catch(() => undefined);
        await client.end();
      })()),
  };
}

/**
 * Waits until `count` portfolio_api sessions wait on a lock. Polls every
 * 10 ms and throws after 5 s, naming the count it saw.
 */
async function lockWaiters(env: Env, count: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const [row] = await admin<{ waiting: number }>(
      env,
      `SELECT count(*)::int AS waiting FROM pg_stat_activity
        WHERE datname = current_database() AND usename = $1
          AND wait_event_type = 'Lock'`,
      [API_ROLE],
    );
    if (row.waiting >= count) return;
    if (Date.now() > deadline) {
      throw new Error(
        `only ${row.waiting} of ${count} sessions wait on a lock`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** Every live revision as stored, in the Work order, with its live version. */
async function liveRevisions(env: Env) {
  return admin<{
    item_id: string;
    live_content_version: string;
    schema_version: number;
    body: unknown;
    governance: unknown;
    slug: string;
    available_locales: string[];
  }>(
    env,
    `SELECT i.id AS item_id, i.live_content_version, r.schema_version,
            r.body, r.governance, r.slug, r.available_locales
       FROM content_item i
       JOIN published_revision r
         ON r.id = i.live_revision_id AND r.item_id = i.id
      -- The live Projects; the seeded Profile is exported apart (13.1).
      WHERE i.type = 'project'
      -- The Work order (story 13.2) for Projects without a period, which
      -- every caller seeds: first publish, newest first, then the slug.
      ORDER BY i.first_published_at DESC, r.slug COLLATE "C"`,
  );
}

/** The builder's model for a stored live revision. */
/**
 * The public site fixture's Profile (story 13.1): today's identity exactly
 * as the site rendered it before the Profile existed.
 */
const FIXTURE_PROFILE = exportSchema.parse(
  JSON.parse(
    readFileSync(
      new URL("../../../../site/fixtures/site-export.json", import.meta.url),
      "utf8",
    ),
  ),
).profile;

/**
 * The 0010 seed's Profile model: the fixture's identity (what the site
 * showed before 13.1), with none of the synthetic sections the v3 fixture
 * adds (story 13.3).
 */
function seedPage(page: ProfileRenderLocale): ProfileRenderLocale {
  const identity: ProfileRenderLocale = {
    ...page,
    experience: [],
    skills: [],
    education: [],
  };
  delete identity.primaryExpertise;
  return identity;
}

const SITE_FIXTURE_PROFILE = {
  ...FIXTURE_PROFILE,
  locales: {
    en: seedPage(FIXTURE_PROFILE.locales.en),
    uk: seedPage(FIXTURE_PROFILE.locales.uk),
  },
  // Its Experience's image goes with it (story 15.2).
  media: undefined,
  // The seed has no CV (story 20.3).
  cv: undefined,
};

function builderModel(row: Awaited<ReturnType<typeof liveRevisions>>[number]) {
  const result = buildProjectRenderModelFromRevision({
    schemaVersion: row.schema_version,
    body: row.body,
    governance: row.governance,
    slug: row.slug,
    availableLocales: row.available_locales,
    adrNumbers: {},
  });
  if (!result.ok) throw new Error(`fixture refused: ${result.reason}`);
  return result.model;
}

describe("authorization (criteria 1 and 2)", () => {
  /** Every refusal of criterion 2 the injector can send. */
  const REFUSED: [string, Record<string, string | string[]>][] = [
    ["no Authorization header", {}],
    [
      "two headers, the valid one first",
      { authorization: [VALID, "Bearer x"] },
    ],
    ["two headers, the valid one last", { authorization: ["Bearer x", VALID] }],
    ["two valid headers", { authorization: [VALID, VALID] }],
    ["the wrong credential", { authorization: `Bearer ${"a".repeat(64)}` }],
    ["another scheme", { authorization: `Basic ${TEST_EXPORT_CREDENTIAL}` }],
    [
      "a lower-case scheme",
      { authorization: `bearer ${TEST_EXPORT_CREDENTIAL}` },
    ],
    ["no scheme", { authorization: TEST_EXPORT_CREDENTIAL }],
    [
      "an inner double space",
      { authorization: `Bearer  ${TEST_EXPORT_CREDENTIAL}` },
    ],
    ["an inner tab", { authorization: `Bearer\t${TEST_EXPORT_CREDENTIAL}` }],
    [
      "upper-case hex",
      { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL.toUpperCase()}` },
    ],
    [
      "63 characters",
      { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL.slice(1)}` },
    ],
    ["65 characters", { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}0` }],
    ["a comma list", { authorization: `${VALID}, ${VALID}` }],
    [
      "two credentials",
      { authorization: `${VALID} ${TEST_EXPORT_CREDENTIAL}` },
    ],
    [
      "the digest as the credential",
      { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL_SHA256}` },
    ],
    [
      "a cookie only",
      { cookie: `authorization=${VALID}; export=${TEST_EXPORT_CREDENTIAL}` },
    ],
    [
      "another header only",
      {
        "x-export-credential": TEST_EXPORT_CREDENTIAL,
        "proxy-authorization": VALID,
      },
    ],
  ];

  it("every refusal is the same 401 with no-store, before any lookup or connection", async () => {
    const env = await fresh();
    await seed(env, "published");
    const connect = vi.spyOn(pg.Pool.prototype, "connect");
    const shapes = new Set<string>();
    for (const method of ["GET", "HEAD"] as const) {
      for (const [name, headers] of REFUSED) {
        const response = await exportRequest(env.app, headers, method);
        expect(response.statusCode, name).toBe(401);
        expect(response.headers["cache-control"], name).toBe("no-store");
        const shape: Record<string, unknown> = { ...response.headers };
        delete shape.date;
        shapes.add(JSON.stringify({ method, shape, body: response.body }));
        if (method === "GET") {
          expect(response.body, name).toBe(problemBody("unauthenticated"));
        }
      }
      // The credential only in the query string.
      const query = await env.app.inject({
        method,
        url: `${EXPORT}?authorization=${encodeURIComponent(VALID)}&credential=${TEST_EXPORT_CREDENTIAL}`,
      });
      expect(query.statusCode).toBe(401);
      expect(query.headers["cache-control"]).toBe("no-store");
    }
    // One shape per method: no hint of what failed.
    expect(shapes.size).toBe(2);
    expect(env.lookups.count).toBe(0);
    expect(connect).not.toHaveBeenCalled();
    expect(env.database.pool.totalCount).toBe(0);
  });

  it("the credential is served on GET and HEAD, and refused on every owner route", async () => {
    const env = await fresh();
    await seed(env, "published");
    const get = await exportRequest(env.app);
    const body = expectExport(get);
    expect(body.projects).toHaveLength(1);
    const head = await exportRequest(env.app, AUTHORIZED, "HEAD");
    expect(head.statusCode).toBe(200);
    expect(head.headers["cache-control"]).toBe("no-store");
    expect(head.body).toBe("");

    const connect = vi.spyOn(pg.Pool.prototype, "connect");
    const owner = routePolicyTable(env.app).filter(
      (route) => route.policy === "owner",
    );
    expect(owner.length).toBeGreaterThan(0);
    for (const route of owner) {
      const response = await env.app.inject({
        method: route.method as "GET",
        url: route.url.replace(/:[A-Za-z0-9_]+/g, "1"),
        // The CSRF headers let a mutation reach its policy (story 7.4).
        headers: { ...AUTHORIZED, ...TEST_CSRF_HEADERS },
      });
      expect(response.statusCode, `${route.method} ${route.url}`).toBe(401);
      if (route.method !== "HEAD") {
        expect(response.body).toBe(problemBody("unauthenticated"));
      }
    }
    expect(env.lookups.count).toBe(0);
    expect(connect).not.toHaveBeenCalled();

    // It adds nothing on a public route.
    const health = await env.app.inject({
      url: "/api/health",
      headers: AUTHORIZED,
    });
    const plain = await env.app.inject({ url: "/api/health" });
    expect(health.body).toBe(plain.body);
    expect(health.statusCode).toBe(plain.statusCode);
  });

  it("the test root's export probe is reachable only with the credential", async () => {
    const env = await fresh();
    const refused = await env.app.inject({ url: "/__test/export/items/1" });
    expect(refused.statusCode).toBe(401);
    expect(env.lookups.count).toBe(0);
  });

  it("rotation: after a restart with a new digest, the old credential gets 401 and the new one 200", async () => {
    const env = await fresh();
    await seed(env, "published");
    const next = randomBytes(32).toString("hex");
    const nextDigest = createHash("sha256").update(next).digest("hex");
    NEVER_LOGGED.push(next, nextDigest);
    const url = env.db.url(API_ROLE);

    const start = async (digest: string) => {
      const app = await buildProductionApp({
        env: { ...productionTestEnv(url), EXPORT_CREDENTIAL_SHA256: digest },
        logStream: capture(),
      });
      let closed: Promise<undefined> | undefined;
      const close = () => (closed ??= app.close());
      cleanups.push(close);
      return { app, close };
    };
    const ask = (app: FastifyInstance, credential: string) =>
      app.inject({
        url: EXPORT,
        headers: { authorization: `Bearer ${credential}` },
      });

    const before = await start(TEST_EXPORT_CREDENTIAL_SHA256);
    const served = expectExport(await ask(before.app, TEST_EXPORT_CREDENTIAL));
    expect(served.commit).toBe(TEST_API_COMMIT);
    expect((await ask(before.app, next)).statusCode).toBe(401);
    await before.close();

    const { app: after } = await start(nextDigest);
    const old = await ask(after, TEST_EXPORT_CREDENTIAL);
    expect(old.statusCode).toBe(401);
    expect(old.body).toBe(problemBody("unauthenticated"));
    expect(old.headers["cache-control"]).toBe("no-store");
    expect(expectExport(await ask(after, next))).toEqual(served);
  });

  it("over real HTTP, a duplicated Authorization header is 401 whichever line is valid", async () => {
    const env = await fresh();
    await seed(env, "published");
    await env.app.listen({ host: "127.0.0.1", port: 0 });
    const { port } = env.app.server.address() as AddressInfo;
    const connect = vi.spyOn(pg.Pool.prototype, "connect");

    const send = (authorization: string | string[]) =>
      new Promise<{ status: number; cacheControl: unknown; body: string }>(
        (resolve, reject) => {
          const request = http.request(
            {
              host: "127.0.0.1",
              port,
              path: EXPORT,
              // An array sends one header line per value.
              headers: { authorization } as http.OutgoingHttpHeaders,
              agent: false,
            },
            (response) => {
              const chunks: Buffer[] = [];
              response.on("data", (chunk: Buffer) => chunks.push(chunk));
              response.on("end", () =>
                resolve({
                  status: response.statusCode ?? 0,
                  cacheControl: response.headers["cache-control"],
                  body: Buffer.concat(chunks).toString("utf8"),
                }),
              );
            },
          );
          request.on("error", reject);
          request.end();
        },
      );

    for (const lines of [
      [VALID, "Bearer x"],
      ["Bearer x", VALID],
      [VALID, VALID],
    ]) {
      const response = await send(lines);
      expect(response.status).toBe(401);
      expect(response.cacheControl).toBe("no-store");
      expect(response.body).toBe(problemBody("unauthenticated"));
    }
    expect(connect).not.toHaveBeenCalled();
    // Inner whitespace is refused over the wire too.
    expect((await send(`Bearer  ${TEST_EXPORT_CREDENTIAL}`)).status).toBe(401);
    // The control: one valid line is served. The HTTP parser strips leading
    // and trailing whitespace from a field value (RFC 9110), so that is not
    // "extra whitespace" the credential check ever sees (plan PD2).
    expect((await send(VALID)).status).toBe(200);
    expect((await send(`${VALID} `)).status).toBe(200);
  });
});

describe("the live set (criteria 5, 6 and 8)", () => {
  it("one model per live Project, from its live revision, equal to the builder's output; no Draft or Working Copy", async () => {
    const env = await fresh();
    const published = await seed(
      env,
      "published",
      `Alpha live ${EXPORTED_SENTINEL}`,
      "zeta-live",
    );
    const pending = await seed(
      env,
      "published_with_pending_changes",
      "Beta live",
      "alpha-live",
    );
    await seed(env, "unpublished", "Gamma gone", "gamma-gone");
    await draftItem(env, ready(`Draft ${SENTINELS.draft}`));
    // A Working Copy saved over a live item: never exported.
    const read = await env.app.inject({ url: `${PROJECTS}/${pending.id}` });
    const saved = await env.app.inject({
      method: "PUT",
      url: `${PROJECTS}/${pending.id}`,
      headers: { ...JSON_HEADERS, "if-match": read.headers.etag as string },
      payload: JSON.stringify(ready(`Edited ${SENTINELS.workingCopy}`)),
    });
    expect(saved.statusCode).toBe(200);

    const response = await exportRequest(env.app);
    const body = expectExport(response);
    expect(body.contentVersion).toBe(await contentVersion(env));
    expect(body.commit).toBe(TEST_API_COMMIT);
    const stored = await liveRevisions(env);
    expect(stored.map((row) => row.item_id).sort()).toEqual(
      [published.id, pending.id].sort(),
    );
    // In the Work order (story 13.2): neither has a period, and the later
    // first Publish (alpha-live, seeded second) comes first, which here is
    // also slug order; each the builder's model of its live revision.
    expect(body.projects).toEqual(stored.map(builderModel));
    expect(body.projects.map((project) => project.slug)).toEqual([
      "alpha-live",
      "zeta-live",
    ]);
    for (const value of Object.values(SENTINELS)) {
      expect(response.body).not.toContain(value);
    }
    // The served Project's content is in the body (and, by afterEach, in no log line).
    expect(response.body).toContain(EXPORTED_SENTINEL);
    // No Owner-only field.
    expect(response.body).not.toMatch(/ndaSensitive|governance/);
  });

  it("an empty live set is 200 with projects: [] and the current version", async () => {
    const env = await fresh();
    await seed(env, "unpublished");
    await draftItem(env, ready(unique()));
    const body = expectExport(await exportRequest(env.app));
    expect(body).toEqual({
      exportSchemaVersion: 7,
      contentVersion: await contentVersion(env),
      commit: TEST_API_COMMIT,
      profile: SITE_FIXTURE_PROFILE,
      projects: [],
      featured: [],
    });
    // The 0010 Profile seed's version, then the seeded Project's Publish and
    // Unpublish.
    expect(body.contentVersion).toBe(3);
  });

  it("carries the 0010 seed's Profile: exactly the identity the site showed before (story 13.1)", async () => {
    const env = await fresh();
    const body = expectExport(await exportRequest(env.app));
    expect(body.exportSchemaVersion).toBe(7);
    expect(body.contentVersion).toBe(1);
    expect(body.projects).toEqual([]);
    expect(body.profile).toEqual(SITE_FIXTURE_PROFILE);
  });

  it("repeated exports of unchanged state are byte-identical", async () => {
    const env = await fresh();
    for (const slug of ["b-item", "a-item", "c-item"]) {
      await seed(env, "published", unique(), slug);
    }
    const first = await exportRequest(env.app);
    expectExport(first);
    for (let index = 0; index < 3; index += 1) {
      const again = await exportRequest(env.app);
      expect(again.body).toBe(first.body);
      expect(again.headers["content-length"]).toBe(
        first.headers["content-length"],
      );
    }
  });
});

describe("the Work order (story 13.2)", () => {
  it("dated Projects first; undated ones by first publish, newest first, from the stored date, which is never exported", async () => {
    const env = await fresh();
    const dated = ready(unique());
    await seedProject(env.db.as(MIGRATOR_ROLE), "published", {
      body: {
        ...dated.body,
        period: {
          start: { year: 2019, month: 2 },
          end: { year: 2020, month: 7 },
        },
      },
      governance: dated.governance,
      slug: "z-dated",
    });
    // Each seed is its own transaction, so first_published_at increases in
    // seeding order, which is not slug order.
    for (const slug of ["a-first", "c-second", "b-third"]) {
      await seed(env, "published", unique(), slug);
    }
    const stamps = await admin<{ slug: string; first: Date }>(
      env,
      `SELECT r.slug, i.first_published_at AS first
         FROM content_item i
         JOIN published_revision r ON r.id = i.live_revision_id
        WHERE i.type = 'project'`,
    );
    expect(new Set(stamps.map((row) => row.first.getTime())).size).toBe(4);

    const response = await exportRequest(env.app);
    const body = expectExport(response);
    expect(body.projects.map((project) => project.slug)).toEqual([
      "z-dated",
      "b-third",
      "c-second",
      "a-first",
    ]);
    for (const { first } of stamps) {
      expect(response.body).not.toContain(first.toISOString().slice(0, 19));
    }
    expect(response.body).not.toMatch(/first_?published/i);
  });
});

describe("leakage (criteria 6 and 13)", () => {
  it("no sentinel reaches a response or a log line, served or failed: an unknown body key fails the export", async () => {
    const env = await fresh();
    await seed(env, "published", `Served ${EXPORTED_SENTINEL}`);
    await draftItem(env, ready(`Draft ${SENTINELS.draft}`));
    const pending = await seed(env, "published_with_pending_changes");
    const read = await env.app.inject({ url: `${PROJECTS}/${pending.id}` });
    await env.app.inject({
      method: "PUT",
      url: `${PROJECTS}/${pending.id}`,
      headers: { ...JSON_HEADERS, "if-match": read.headers.etag as string },
      payload: JSON.stringify(ready(`WC ${SENTINELS.workingCopy}`)),
    });
    const served = await exportRequest(env.app);
    expectExport(served);
    expect(served.body).toContain(EXPORTED_SENTINEL);

    const base = ready(unique());
    const planted = await plant(env, {
      body: { ...base.body, [SENTINELS.bodyKey]: SENTINELS.bodyValue },
    });
    const failed = await exportRequest(env.app);
    expect(failed.statusCode).toBe(500);
    expectProblem(failed, "internal_error");
    expectFailureLine(env.lines, {
      reason: "invalid_source",
      itemId: planted.itemId,
      revisionId: planted.revisionId,
    });
    for (const response of [served, failed]) {
      for (const value of Object.values(SENTINELS)) {
        expect(response.body).not.toContain(value);
        expect(JSON.stringify(response.headers)).not.toContain(value);
      }
    }
    for (const line of env.lines) {
      for (const value of NEVER_LOGGED) expect(line).not.toContain(value);
    }
  });

  it("an unknown governance key (an anonymized employer) fails the export without leaking it", async () => {
    const env = await fresh();
    await seed(env, "published");
    const planted = await plant(env, {
      governance: { evidenceLabel: "personal", employer: SENTINELS.employer },
    });
    const response = await exportRequest(env.app);
    expectProblem(response, "internal_error");
    expect(response.body).not.toContain(SENTINELS.employer);
    expectFailureLine(env.lines, {
      reason: "invalid_source",
      itemId: planted.itemId,
      revisionId: planted.revisionId,
    });
  });
});

describe("the live Profile's Experience flags (story 13.3, AD-9)", () => {
  const ENTRY_ID = randomUUID();
  const entry = {
    id: ENTRY_ID,
    roleTitle: { en: "Synthetic Engineer", uk: "Синтетичний інженер" },
    period: { start: { year: 2020, month: 1 } },
    summary: { en: doc("Built."), uk: doc("Будував.") },
    employerDisclosure: "anonymized",
    employerName: SENTINELS.employer,
    employerDescriptor: {
      en: "A synthetic company",
      uk: "Синтетична компанія",
    },
  };

  /**
   * A second live Profile revision, planted as admin (revisions are
   * immutable): the seed's body with `entry`, and `governance`.
   */
  async function plantProfile(env: Env, governance: unknown) {
    const [row] = await admin<{ item_id: string; id: string }>(
      env,
      `INSERT INTO published_revision
         (item_id, revision_no, schema_version, body, governance,
          available_locales, nda_effective_sensitive, slug)
       SELECT r.item_id, 2, 1,
              r.body || jsonb_build_object('experience', $1::jsonb),
              $2::jsonb, r.available_locales, false, r.slug
         FROM published_revision r
         JOIN content_item i ON i.live_revision_id = r.id
        WHERE i.type = 'profile'
       RETURNING item_id, id`,
      [JSON.stringify([entry]), JSON.stringify(governance)],
    );
    await admin(
      env,
      `UPDATE content_item
          SET live_revision_id = $2, edit_version = edit_version + 1
        WHERE id = $1`,
      [row.item_id, row.id],
    );
    return { itemId: row.item_id, revisionId: row.id };
  }

  it("exports a live Anonymized entry with its cleared flag, as its descriptor only", async () => {
    const env = await fresh();
    await plantProfile(env, {
      experience: { [ENTRY_ID]: { ndaSensitive: false } },
    });
    const response = await exportRequest(env.app);
    const body = expectExport(response);
    expect(body.profile.locales.en.experience).toEqual([
      {
        roleTitle: "Synthetic Engineer",
        employer: "A synthetic company",
        period: entry.period,
        summary: entry.summary.en,
      },
    ]);
    for (const value of [
      SENTINELS.employer,
      ENTRY_ID,
      "employerName",
      "ndaSensitive",
    ]) {
      expect(response.body).not.toContain(value);
    }
  });

  it.each([
    ["a flagged entry", { experience: { [ENTRY_ID]: { ndaSensitive: true } } }],
    ["an entry without its flag", {}],
    [
      "a flag without an entry",
      {
        experience: {
          [ENTRY_ID]: { ndaSensitive: false },
          [randomUUID()]: { ndaSensitive: false },
        },
      },
    ],
  ])(
    "%s in the live governance fails the whole export closed",
    async (_name, governance) => {
      const env = await fresh();
      const ids = await plantProfile(env, governance);
      const response = await exportRequest(env.app);
      expect(response.statusCode).toBe(500);
      expectProblem(response, "internal_error");
      expect(response.body).not.toContain(SENTINELS.employer);
      expectFailureLine(env.lines, {
        reason: "nda_effective_sensitive",
        ...ids,
      });
    },
  );
});

describe("integrity failures (criteria 5, 7, 9 and 10)", () => {
  const base = () => ready(unique("Base"));

  it.each([
    [
      "nda_snapshot_sensitive",
      "the stored snapshot true, the governance Personal",
      (): Planted => ({ ndaEffectiveSensitive: true }),
    ],
    [
      "nda_effective_sensitive",
      "the governance Commercial, the snapshot false",
      (): Planted => ({ governance: { evidenceLabel: "commercial" } }),
    ],
    [
      "nda_effective_sensitive",
      "the NDA flag set, the snapshot false",
      (): Planted => ({
        governance: { evidenceLabel: "personal", ndaSensitive: true },
      }),
    ],
    [
      "unsupported_schema_version",
      "schema version 2",
      (): Planted => ({ schemaVersion: 2 }),
    ],
    [
      "invalid_source",
      "an availability without English",
      (): Planted => ({ availableLocales: ["uk"] }),
    ],
    [
      "not_publishable",
      "a body that fails the publish tier",
      (): Planted => ({ body: { title: { en: "Only a title" } } }),
    ],
    [
      "inconsistent_availability",
      "Ukrainian claimed for an English-only body",
      (): Planted => ({ availableLocales: ["en", "uk"], body: base().body }),
    ],
  ])("%s: %s fails the whole export", async (reason, _name, planted) => {
    const env = await fresh();
    await seed(env, "published");
    const ids = await plant(env, planted());
    await seed(env, "published");
    const response = await exportRequest(env.app);
    expect(response.statusCode).toBe(500);
    expectProblem(response, "internal_error");
    expectFailureLine(env.lines, { reason, ...ids });
  });

  it("version_out_of_range: a live_content_version above contentVersion", async () => {
    const env = await fresh();
    const item = await seed(env, "published");
    await admin(
      env,
      `UPDATE content_item
          SET live_content_version = (SELECT content_version + 1 FROM site_state),
              edit_version = edit_version + 1
        WHERE id = $1`,
      [item.id],
    );
    const response = await exportRequest(env.app);
    expectProblem(response, "internal_error");
    expectFailureLine(env.lines, {
      reason: "version_out_of_range",
      itemId: item.id,
      revisionId: item.revisionId,
    });
  });

  it("duplicate_slug: two live revisions with one slug", async () => {
    const env = await fresh();
    await seed(env, "published", unique(), "shared-slug");
    const second = await plant(env, { slug: "shared-slug" });
    const response = await exportRequest(env.app);
    expectProblem(response, "internal_error");
    expectFailureLine(env.lines, { reason: "duplicate_slug", ...second });
  });

  it("live_revision_missing: a live pointer naming no revision of the item fails, never shortens the set", async () => {
    const env = await fresh();
    const other = await seed(env, "published");
    const item = await seed(env, "published");
    // Only out of band: the composite foreign key forbids it, so the admin
    // switches its triggers off for this session.
    const client = new pg.Client(env.db.admin());
    await client.connect();
    try {
      await client.query("SET session_replication_role = replica");
      await client.query(
        `UPDATE content_item
            SET live_revision_id = $2, edit_version = edit_version + 1
          WHERE id = $1`,
        [item.id, other.revisionId],
      );
    } finally {
      await client.end();
    }
    const response = await exportRequest(env.app);
    expectProblem(response, "internal_error");
    expectFailureLine(env.lines, {
      reason: "live_revision_missing",
      itemId: item.id,
    });
  });

  it("site_state_missing: a missing site_state row fails, never an empty site", async () => {
    const env = await fresh();
    await query(env.db.as(MIGRATOR_ROLE), "DELETE FROM site_state");
    const response = await exportRequest(env.app);
    expectProblem(response, "internal_error");
    expectFailureLine(env.lines, { reason: "site_state_missing" });
  });

  it("a database failure answered by the shared error handler is 500 with no-store", async () => {
    const database = createDatabase("postgres://probe@127.0.0.1:9/probe");
    cleanups.push(() => database.destroy());
    const log = capture();
    const app = await buildTestApp({
      database,
      lookups: { count: 0 },
      logStream: log,
    });
    cleanups.push(() => app.close());
    for (const method of ["GET", "HEAD"] as const) {
      const response = await exportRequest(app, AUTHORIZED, method);
      expect(response.statusCode).toBe(500);
      expect(response.headers["cache-control"]).toBe("no-store");
      if (method === "GET") expectProblem(response, "internal_error");
    }
    expect(failureLines(log.lines)).toEqual([]);
  });

  it("HEAD of a failed export is 500 with no-store", async () => {
    const env = await fresh();
    await plant(env, { ndaEffectiveSensitive: true });
    const response = await exportRequest(env.app, AUTHORIZED, "HEAD");
    expect(response.statusCode).toBe(500);
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.body).toBe("");
  });
});

describe("a bounded lock wait (criterion 11)", () => {
  it("a migration's ACCESS EXCLUSIVE lock on site_state past lock_timeout is 503 with no-store", async () => {
    const env = await fresh();
    await seed(env, "published");
    const before = await contentVersion(env);
    const holder = await holdLock(
      env.db.as(MIGRATOR_ROLE),
      "LOCK TABLE site_state IN ACCESS EXCLUSIVE MODE",
    );
    let response: LightMyRequestResponse;
    try {
      const pending = exportRequest(env.app);
      await lockWaiters(env, 1);
      response = await pending;
    } finally {
      await holder.release();
    }
    expect(response.statusCode).toBe(503);
    expectProblem(response, "lock_timeout");
    expect(failureLines(env.lines)).toEqual([]);
    expect(await contentVersion(env)).toBe(before);
    // The export works again once the lock is gone.
    expectExport(await exportRequest(env.app));
  });
});

describe("one snapshot (criterion 4)", () => {
  it("runs one REPEATABLE READ, READ ONLY transaction: lock_timeout, the version read, the live-set read", async () => {
    const env = await fresh();
    await seed(env, "published");
    const { result, statements } = await statementsOf(() =>
      exportRequest(env.app),
    );
    expectExport(result);
    expect(
      statements.map((text) =>
        text.trim().split(/\s+/).slice(0, 3).join(" ").toLowerCase(),
      ),
    ).toEqual([
      "start transaction isolation",
      "set local lock_timeout",
      'select "content_version" from',
      'select "content_item"."id" as',
      'select "content_item"."id" as',
      "commit",
    ]);
    expect(statements[0].trim().toLowerCase()).toBe(
      "start transaction isolation level repeatable read read only",
    );
    expect(statements[1]).toBe("SET LOCAL lock_timeout = '2s'");
    expect(statements[2]).toMatch(/from "site_state"/);
    expect(statements[3]).toMatch(
      /from "content_item" left join "published_revision"/,
    );
    // Only the pointer and revision columns: no Working Copy, epoch or marker.
    expect(statements[3]).not.toMatch(/working_|db_epoch|discarded_at/);
    // The live Profile, in the same snapshot (story 13.1), likewise.
    expect(statements[4]).toMatch(
      /from "content_item" left join "published_revision"/,
    );
    expect(statements[4]).not.toMatch(/working_|db_epoch|discarded_at/);
  });

  it("a Publish committed between the version read and the live-set read is invisible to both", async () => {
    const env = await fresh();
    await seed(env, "published", unique(), "before-publish");
    const draft = await draftWithEtag(env);
    const version = await contentVersion(env);

    let markReached!: () => void;
    const reached = new Promise<void>((resolve) => {
      markReached = resolve;
    });
    let releaseExport!: () => void;
    const released = new Promise<void>((resolve) => {
      releaseExport = resolve;
    });
    const paused = new WeakSet<object>();
    // Test-only: pauses the export after its site_state read returns, inside
    // its transaction, until the test releases it.
    const pause: KyselyPlugin = {
      transformQuery({
        node,
        queryId,
      }: PluginTransformQueryArgs): RootOperationNode {
        if (
          node.kind === "SelectQueryNode" &&
          JSON.stringify(node).includes('"name":"site_state"')
        ) {
          paused.add(queryId);
        }
        return node;
      },
      async transformResult({
        queryId,
        result,
      }: PluginTransformResultArgs): Promise<QueryResult<UnknownRow>> {
        if (paused.has(queryId)) {
          markReached();
          await released;
        }
        return result;
      },
    };

    const exporting = readProjectExport(
      env.database.db.withPlugin(pause),
      TEST_API_COMMIT,
    );
    await reached;
    // A real Publish on a second pool, committed while the export waits.
    const second = createDatabase(env.db.url(API_ROLE));
    cleanups.push(() => second.destroy());
    const [current] = await admin<{ epoch: string; edit_version: string }>(
      env,
      `SELECT (SELECT db_epoch::text FROM site_state) AS epoch, edit_version
         FROM content_item WHERE id = $1`,
      [draft.id],
    );
    const outcome = await publishProject(second.db, draft.id, {
      dbEpoch: current.epoch,
      editVersion: current.edit_version,
    });
    expect(outcome.kind).toBe("published");
    expect(await contentVersion(env)).toBe(version + 1);

    releaseExport();
    const result = await exporting;
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.export.contentVersion).toBe(version);
    expect(result.export.projects.map((project) => project.slug)).toEqual([
      "before-publish",
    ]);

    // A new export sees the Publish.
    const after = expectExport(await exportRequest(env.app));
    expect(after.contentVersion).toBe(version + 1);
    expect(after.projects).toHaveLength(2);
  });

  it("exports interleaved with N queued Publishes each show exactly the items live at their version", async () => {
    const env = await fresh();
    await seed(env, "published", unique(), "baseline");
    const count = 4;
    const drafts = [];
    for (let index = 0; index < count; index += 1) {
      drafts.push(await draftWithEtag(env));
    }
    const holder = await holdLock(
      env.db.admin(),
      "SELECT 1 FROM site_state FOR UPDATE",
    );
    const responses: LightMyRequestResponse[] = [];
    let publishes: LightMyRequestResponse[];
    try {
      const pending = drafts.map(({ id, etag }) =>
        publishRequest(env, id, etag),
      );
      await lockWaiters(env, count);
      // Plain reads take no row lock: the export is served while they queue.
      responses.push(await exportRequest(env.app));
      await holder.release();
      let settled = false;
      const all = Promise.all(pending).finally(() => {
        settled = true;
      });
      while (!settled) responses.push(await exportRequest(env.app));
      publishes = await all;
    } finally {
      await holder.release();
    }
    for (const response of publishes) expect(response.statusCode).toBe(200);
    responses.push(await exportRequest(env.app));

    const live = await liveRevisions(env);
    expect(live).toHaveLength(count + 1);
    const versions = new Set<number>();
    for (const response of responses) {
      const body = expectExport(response);
      versions.add(body.contentVersion);
      const expected = live
        .filter(
          (row) =>
            BigInt(row.live_content_version) <= BigInt(body.contentVersion),
        )
        .map(builderModel);
      expect(body.projects).toEqual(expected);
    }
    // From the Profile seed's version 1 and the baseline's 2.
    expect(Math.min(...versions)).toBe(2);
    expect(Math.max(...versions)).toBe(count + 2);
  });
});
