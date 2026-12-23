// Discard of Pending Changes over HTTP on real PostgreSQL (story 5.7; R4, R8,
// AD-4, AD-5). Items are seeded through `seedProject` as portfolio_migrator;
// the test root serves the production handlers as public routes, connecting
// as portfolio_api. Every Discard, accepted or rejected, is checked against a
// snapshot of all live state: revision rows, live pointers, first-published
// times, content references, slugs and site_state. Every 412 carries the
// item's current ETag, which a Read confirms. Lock contention is staged with a
// superuser session holding the item's row lock, as in
// project-pending-changes.integration.test.ts, whose helpers are copied here.
import {
  problemDocumentSchema,
  projectItemSchema,
  staleWriteProblemSchema,
  type PreconditionReason,
  type ProblemCode,
  type ProjectSave,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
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
import { seedProject, type SeededState } from "#api/testing/lifecycle-seed.js";
import {
  buildTestApp,
  productionTestEnv,
  TEST_CSRF_HEADERS,
} from "#api/testing/test-app.js";
import { PROBLEM_CONTENT_TYPE, problemBody } from "./problem.js";

const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
/** A Published item every seeded item gets an inbound reference from. */
let bystanderId: string;
let slugs = 0;

const migrator = () => db.as(MIGRATOR_ROLE);

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: migrator(),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  database = createDatabase(db.url(API_ROLE));
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: () => undefined },
  });
  // Live state that no Discard may touch, so the snapshots are never empty.
  // These content_reference rows (and the inbound working-slot one `seed`
  // adds to every item, whose source is the bystander, not the item) are
  // synthetic: a v1 Project body cannot produce them.
  const bystander = await seedProject(migrator(), "published", {
    slug: "bystander-live",
  });
  const other = await seedProject(
    migrator(),
    "published_with_pending_changes",
    { slug: "bystander-pending" },
  );
  bystanderId = bystander.id;
  await admin(
    `INSERT INTO content_reference (source_item_id, slot, target_item_id)
     VALUES ($1, 'live', $2), ($2, 'working', $1)`,
    [bystander.id, other.id],
  );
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

const LIVE: ProjectSave = {
  body: { title: { en: "Live title" }, technologies: ["Live"] },
  governance: { evidenceLabel: "personal" },
};

const EDIT: ProjectSave = {
  body: {
    title: { en: "Edited title", uk: "Змінено" },
    technologies: ["TypeScript", "PostgreSQL"],
    period: { start: { year: 2025, month: 1 } },
  },
  governance: { evidenceLabel: "commercial", ndaSensitive: true },
};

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

/**
 * Whether instant `a` is later than `b`, compared in PostgreSQL at microsecond
 * precision: pg's `Date` keeps only milliseconds, so two changes in the same
 * millisecond would compare equal in JavaScript.
 */
async function later(a: string | null, b: string | null): Promise<boolean> {
  const [row] = await admin<{ later: boolean }>(
    "SELECT $1::timestamptz > $2::timestamptz AS later",
    [a, b],
  );
  return row.later;
}

async function dbNow(): Promise<Date> {
  const [row] = await admin<{ now: Date }>("SELECT now() AS now");
  return row.now;
}

/**
 * A Project in `state` with LIVE as revision 1 (and as its re-added Working
 * Copy), a slug, and an inbound working-slot reference from the bystander.
 */
async function seed(state: SeededState) {
  const seeded = await seedProject(migrator(), state, {
    body: LIVE.body,
    governance: LIVE.governance,
    slug: `item-${++slugs}`,
  });
  await admin(
    `INSERT INTO content_reference (source_item_id, slot, target_item_id)
     VALUES ($1, 'working', $2)`,
    [bystanderId, seeded.id],
  );
  return seeded;
}

/**
 * A Published item with Pending Changes whose Working Copy is EDIT, written
 * by an API Save (so saved at the database clock, unlike LIVE), and the
 * ETag that Save returned.
 */
async function pendingItem(): Promise<{ id: string; etag: string }> {
  const { id } = await seed("published");
  const saved = await save(id, await currentEtag(id), EDIT);
  expect(expectItem(saved, 200).contentState).toBe(
    "published_with_pending_changes",
  );
  return { id, etag: saved.headers.etag as string };
}

/** A Draft created through the API, with its ETag. */
async function draftItem(): Promise<{ id: string; etag: string }> {
  const created = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(EDIT),
  });
  const { id } = expectItem(created, 201);
  return { id, etag: created.headers.etag as string };
}

interface StoredRow {
  content_state: string;
  edit_version: string;
  working_body: string | null;
  working_governance: string | null;
  working_schema_version: number | null;
  /** Full microsecond precision, for byte-identical comparisons. */
  saved_at_text: string | null;
  working_saved_at: Date | null;
  discarded_at_text: string | null;
  discarded_at: Date | null;
}

/** The item's Working Copy, Discard marker, version and state, as stored. */
async function stored(id: string): Promise<StoredRow> {
  const [row] = await admin<StoredRow>(
    `SELECT content_state, edit_version, working_body::text AS working_body,
            working_governance::text AS working_governance, working_schema_version,
            working_saved_at::text AS saved_at_text, working_saved_at,
            discarded_at::text AS discarded_at_text, discarded_at
       FROM content_item WHERE id = $1`,
    [id],
  );
  return row;
}

/**
 * All live state in the database, as text: every published_revision row,
 * every item's live pointer and first-published time, every
 * content_reference row, every slug_registry row and site_state.
 */
async function liveSnapshot(): Promise<Record<string, string[]>> {
  const [row] = await admin<Record<string, string[]>>(
    `SELECT
       (SELECT coalesce(array_agg(r::text ORDER BY r.id), '{}')
          FROM published_revision r) AS revisions,
       (SELECT coalesce(array_agg(format('%s|%s|%s', i.id, i.live_revision_id,
                                         i.first_published_at) ORDER BY i.id), '{}')
          FROM content_item i) AS items,
       (SELECT coalesce(array_agg(c::text ORDER BY c.source_item_id, c.slot,
                                  c.target_item_id), '{}')
          FROM content_reference c) AS refs,
       (SELECT coalesce(array_agg(s::text ORDER BY s.type, s.slug), '{}')
          FROM slug_registry s) AS slugs,
       (SELECT array_agg(s::text) FROM site_state s) AS site`,
  );
  return row;
}

/** The item's current live revision: its `published_at` and its row's hash. */
async function liveRevision(
  id: string,
): Promise<{ published_at: Date; hash: string }> {
  const [row] = await admin<{ published_at: Date; hash: string }>(
    `SELECT r.published_at, md5(r::text) AS hash
       FROM content_item i JOIN published_revision r ON r.id = i.live_revision_id
      WHERE i.id = $1`,
    [id],
  );
  return row;
}

/** The item's own references in the working slot. */
async function workingReferences(id: string): Promise<number> {
  const [row] = await admin<{ count: number }>(
    `SELECT count(*)::int AS count FROM content_reference
      WHERE source_item_id = $1 AND slot = 'working'`,
    [id],
  );
  return row.count;
}

/**
 * A synthetic working-slot reference from the item to the bystander, as the
 * admin: a v1 Project body cannot produce one (Owner Decision 3).
 */
async function addWorkingReference(id: string): Promise<void> {
  await admin(
    `INSERT INTO content_reference (source_item_id, slot, target_item_id)
     VALUES ($1, 'working', $2)`,
    [id, bystanderId],
  );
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
  if (code !== "precondition_failed") {
    expect(response.headers.etag).toBeUndefined();
  }
  return document;
}

/**
 * A 412 with `reason`, `savedFrom: null` and an `ETag` header equal to the
 * item's current ETag, as Read returns it.
 */
async function expectStale(
  response: LightMyRequestResponse,
  reason: PreconditionReason,
  id: string,
) {
  expectProblem(response, "precondition_failed");
  const problem = staleWriteProblemSchema.parse(response.json());
  expect(problem.reason).toBe(reason);
  expect(problem.savedFrom).toBeNull();
  expect(response.headers.etag).toBe(await currentEtag(id));
  return problem;
}

function read(id: string): Promise<LightMyRequestResponse> {
  return app.inject(`${PROJECTS}/${id}`);
}

async function currentEtag(id: string): Promise<string> {
  const response = await read(id);
  expect(response.statusCode).toBe(200);
  return response.headers.etag as string;
}

function save(
  id: string,
  ifMatch: string | undefined,
  payload: unknown,
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = { ...JSON_HEADERS };
  if (ifMatch !== undefined) headers["if-match"] = ifMatch;
  return app.inject({
    method: "PUT",
    url: `${PROJECTS}/${id}`,
    headers,
    payload: JSON.stringify(payload),
  });
}

/** Discard, with no request body. */
function discard(
  id: string,
  ifMatch: string | undefined,
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  if (ifMatch !== undefined) headers["if-match"] = ifMatch;
  return app.inject({
    method: "POST",
    url: `${PROJECTS}/${id}/discard`,
    headers,
  });
}

/** The ETag one version before `etag`. */
function previous(etag: string): string {
  const [, epoch, version] = /^"(.+)\.(\d+)"$/.exec(etag) ?? [];
  return `"${epoch}.${Number(version) - 1}"`;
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
      throw new Error(`only ${row.waiting} of ${count} writes wait on a lock`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** The transaction-control statements every pg client sends during `run`. */
async function controlStatements(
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
    .filter((text) =>
      /^\s*(begin|start transaction|commit|rollback)\b/i.test(text),
    )
    .map((text) => text.trim().toLowerCase());
  return { response, control };
}

describe("discard with the current ETag (AC1)", () => {
  it("removes the Working Copy, returns the live revision as Published, and leaves live state byte-identical", async () => {
    const { id, etag } = await pendingItem();
    const epoch = await dbEpoch();
    // The ETag comes from Read, as the editor obtains it.
    expect(await currentEtag(id)).toBe(etag);
    const pending = await stored(id);
    const { hash } = await liveRevision(id);
    const live = await liveSnapshot();

    const before = await dbNow();
    const response = await discard(id, etag);
    const after = await dbNow();
    const item = expectItem(response, 200);
    const next = String(Number(pending.edit_version) + 1);
    expect(item).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "none", confirmedAt: null },
      adrNumbers: {},
      ...LIVE,
    });
    expect(response.headers.etag).toBe(`"${epoch}.${next}"`);

    const row = await stored(id);
    expect(row).toMatchObject({
      content_state: "published",
      edit_version: next,
      working_body: null,
      working_governance: null,
      working_schema_version: null,
      working_saved_at: null,
    });
    const discardedAt = row.discarded_at?.getTime() as number;
    expect(await later(row.discarded_at_text, pending.saved_at_text)).toBe(
      true,
    );
    expect(discardedAt).toBeGreaterThanOrEqual(before.getTime());
    expect(discardedAt).toBeLessThanOrEqual(after.getTime());

    // The live revision row, and all live state, are unchanged; the item's
    // working slot is empty.
    expect((await liveRevision(id)).hash).toBe(hash);
    expect(await liveSnapshot()).toEqual(live);
    expect(await workingReferences(id)).toBe(0);

    // Read returns the same item and ETag.
    const reread = await read(id);
    expect(expectItem(reread, 200)).toEqual(item);
    expect(reread.headers.etag).toBe(response.headers.etag);
  });

  it("discards a seeded Pending item's Working Copy too", async () => {
    const { id, editVersion } = await seed("published_with_pending_changes");
    const live = await liveSnapshot();
    const response = await discard(id, await currentEtag(id));
    expect(expectItem(response, 200)).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "none", confirmedAt: null },
      adrNumbers: {},
      ...LIVE,
    });
    expect(response.headers.etag).toBe(
      `"${await dbEpoch()}.${Number(editVersion) + 1}"`,
    );
    expect(await liveSnapshot()).toEqual(live);
  });

  it("fails closed with 500 when the item's working slot holds a reference, changing nothing", async () => {
    const { id, etag } = await pendingItem();
    await addWorkingReference(id);
    const before = await stored(id);
    const live = await liveSnapshot();
    const { response, control } = await controlStatements(() =>
      discard(id, etag),
    );
    expect(response.statusCode).toBe(500);
    expect(response.body).toBe(problemBody("internal_error"));
    expect(control).toEqual(["begin", "rollback"]);
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);
    expect(await workingReferences(id)).toBe(1);
  });
});

describe("a Discard rejected before the database (AC2, ids)", () => {
  it("answers 428 without a usable If-Match, with no connection and nothing changed", async () => {
    const { id, etag } = await pendingItem();
    const before = await stored(id);
    const live = await liveSnapshot();
    const connect = spyConnect();
    for (const ifMatch of [
      undefined,
      "",
      "*",
      `W/${etag}`,
      etag.slice(1, -1),
    ]) {
      expectProblem(await discard(id, ifMatch), "precondition_required");
    }
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);
  });

  it("answers 404 for a malformed id with no connection, and for an unknown id", async () => {
    const { etag } = await pendingItem();
    const connect = spyConnect();
    for (const malformed of ["abc", "0", "01", "1x"]) {
      expectProblem(await discard(malformed, etag), "not_found");
    }
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    const live = await liveSnapshot();
    expectProblem(await discard("999999999", etag), "not_found");
    expect(await liveSnapshot()).toEqual(live);
  });
});

describe("a Discard carrying a content type", () => {
  it("is refused by the frame (422) with no connection when it has a JSON content type and an empty body", async () => {
    const { id, etag } = await pendingItem();
    const before = await stored(id);
    const connect = spyConnect();
    const response = await app.inject({
      method: "POST",
      url: `${PROJECTS}/${id}/discard`,
      headers: { ...JSON_HEADERS, "if-match": etag },
    });
    expectProblem(response, "validation_failed");
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await stored(id)).toEqual(before);
  });
});

describe("a Discard with a stale ETag (AC2)", () => {
  it("answers 412 saved_elsewhere after another tab's Save, with that Save's time and the current ETag, keeping its Working Copy", async () => {
    const { id, etag } = await pendingItem();
    // Tab B saves first.
    const other = await save(id, etag, titled("Tab B"));
    const saved = expectItem(other, 200);
    const before = await stored(id);
    const live = await liveSnapshot();
    const { response, control } = await controlStatements(() =>
      discard(id, etag),
    );
    const problem = await expectStale(response, "saved_elsewhere", id);
    expect(problem.savedAt).toBe(saved.savedAt);
    expect(response.headers.etag).toBe(other.headers.etag);
    expect(control).toEqual(["begin", "rollback"]);
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);
  });

  it("answers 412 restored for an ETag from another db_epoch, with the current ETag, changing nothing", async () => {
    const { id, etag } = await pendingItem();
    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const before = await stored(id);
    const live = await liveSnapshot();
    const response = await discard(id, etag);
    const problem = await expectStale(response, "restored", id);
    expect(problem.savedAt).toBe(before.working_saved_at?.toISOString());
    expect(response.headers.etag).toBe(
      `"${await dbEpoch()}.${before.edit_version}"`,
    );
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);
  });
});

describe("a Discard without Pending Changes (AC3)", () => {
  it.each<["draft" | SeededState]>([["draft"], ["published"], ["unpublished"]])(
    "answers 409 conflict on a %s item, changing nothing, edit_version included",
    async (state) => {
      const { id } = state === "draft" ? await draftItem() : await seed(state);
      const etag = await currentEtag(id);
      const before = await stored(id);
      const live = await liveSnapshot();
      const { response, control } = await controlStatements(() =>
        discard(id, etag),
      );
      expectProblem(response, "conflict");
      expect(response.body).toBe(problemBody("conflict"));
      expect(control).toEqual(["begin", "rollback"]);
      expect(await stored(id)).toEqual(before);
      expect(await liveSnapshot()).toEqual(live);
    },
  );
});

describe("check order", () => {
  it("answers 412, not 409, for a stale ETag on a Draft", async () => {
    const { id, etag } = await draftItem();
    const saved = expectItem(await save(id, etag, titled("again")), 200);
    const before = await stored(id);
    const problem = await expectStale(
      await discard(id, etag),
      "saved_elsewhere",
      id,
    );
    expect(problem.savedAt).toBe(saved.savedAt);
    expect(await stored(id)).toEqual(before);
  });

  it("answers 412, not 500, for a stale ETag on a Pending item with a working reference", async () => {
    const { id, etag } = await pendingItem();
    await addWorkingReference(id);
    const before = await stored(id);
    const problem = await expectStale(
      await discard(id, previous(etag)),
      "saved_elsewhere",
      id,
    );
    expect(problem.savedAt).toBe(before.working_saved_at?.toISOString());
    expect(await stored(id)).toEqual(before);
  });
});

describe("after a Discard (AC4)", () => {
  it("a Save with the pre-Discard ETag answers 412 discarded with the Discard's time and the current ETag, writing nothing", async () => {
    const { id, etag } = await pendingItem();
    // Tab A discards; Tab B still holds `etag`.
    const discarded = await discard(id, etag);
    expectItem(discarded, 200);
    const before = await stored(id);
    const live = await liveSnapshot();
    const response = await save(id, etag, titled("Tab B"));
    const problem = await expectStale(response, "discarded", id);
    expect(problem.savedAt).toBe(before.discarded_at?.toISOString());
    // Not the live revision's older published_at.
    expect(problem.savedAt).not.toBe(
      (await liveRevision(id)).published_at.toISOString(),
    );
    expect(response.headers.etag).toBe(discarded.headers.etag);
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);
    expect(expectItem(await read(id), 200)).toMatchObject({
      contentState: "published",
      savedAt: null,
      nda: { review: "none", confirmedAt: null },
      adrNumbers: {},
      ...LIVE,
    });
  });

  it("a second Discard with the same ETag answers 412 discarded with the first Discard's time", async () => {
    const { id, etag } = await pendingItem();
    expectItem(await discard(id, etag), 200);
    const before = await stored(id);
    const problem = await expectStale(await discard(id, etag), "discarded", id);
    expect(problem.savedAt).toBe(before.discarded_at?.toISOString());
    expect(await stored(id)).toEqual(before);
  });

  it("Saves with the pre-Discard ETag in either order both answer 412 discarded", async () => {
    for (const order of [
      ["B", "C"],
      ["C", "B"],
    ]) {
      const { id, etag } = await pendingItem();
      expectItem(await discard(id, etag), 200);
      const before = await stored(id);
      for (const tab of order) {
        const problem = await expectStale(
          await save(id, etag, titled(`Tab ${tab}`)),
          "discarded",
          id,
        );
        expect(problem.savedAt).toBe(before.discarded_at?.toISOString());
      }
      expect(await stored(id)).toEqual(before);
    }
  });

  it("follows the marker's lifecycle: Discard, fresh Save, older-ETag Save, Discard again", async () => {
    const { id, etag } = await pendingItem();
    const live = await liveSnapshot();
    const first = await discard(id, etag);
    expectItem(first, 200);
    const firstMarker = (await stored(id)).discarded_at_text;
    expect(firstMarker).not.toBeNull();

    // A Save with the fresh ETag: Pending again, only the new body, marker cleared.
    const fresh = await save(id, first.headers.etag as string, titled("Fresh"));
    const freshItem = expectItem(fresh, 200);
    expect(freshItem).toMatchObject({
      contentState: "published_with_pending_changes",
      ...titled("Fresh"),
    });
    const afterSave = await stored(id);
    expect(afterSave.discarded_at).toBeNull();
    expect(JSON.parse(afterSave.working_body as string)).toEqual(
      titled("Fresh").body,
    );

    // A Save with an older ETag sees the fresh Save, not the Discard.
    const older = await expectStale(
      await save(id, first.headers.etag as string, titled("Older")),
      "saved_elsewhere",
      id,
    );
    expect(older.savedAt).toBe(freshItem.savedAt);
    expect(await stored(id)).toEqual(afterSave);

    // Discarding again stamps a new, later marker.
    const second = await discard(id, fresh.headers.etag as string);
    expectItem(second, 200);
    const secondMarker = (await stored(id)).discarded_at_text;
    expect(await later(secondMarker, firstMarker)).toBe(true);
    expect(await later(secondMarker, afterSave.saved_at_text)).toBe(true);
    expect(await liveSnapshot()).toEqual(live);
  });

  it("a Discard after another tab's Save answers 412 saved_elsewhere, keeping that Working Copy and a NULL marker", async () => {
    const { id, etag } = await pendingItem();
    expectItem(await discard(id, etag), 200);
    const current = await currentEtag(id);
    // Tab A saves with the current ETag; Tab B discards with the same one.
    const saved = expectItem(await save(id, current, titled("Tab A")), 200);
    const before = await stored(id);
    expect(before.discarded_at).toBeNull();
    const problem = await expectStale(
      await discard(id, current),
      "saved_elsewhere",
      id,
    );
    expect(problem.savedAt).toBe(saved.savedAt);
    expect(await stored(id)).toEqual(before);
  });
});

describe("412 ETag", () => {
  it("a stale Save on a Draft carries the item's current ETag", async () => {
    const { id, etag } = await draftItem();
    const saved = await save(id, etag, titled("first"));
    expectItem(saved, 200);
    const response = await save(id, etag, titled("second"));
    await expectStale(response, "saved_elsewhere", id);
    expect(response.headers.etag).toBe(saved.headers.etag);
  });
});

describe("lock contention", () => {
  it("answers 503 lock_timeout while the row lock is held, and writes nothing", async () => {
    const { id, etag } = await pendingItem();
    const before = await stored(id);
    const live = await liveSnapshot();
    const holder = await holdRowLock(id);
    let response: LightMyRequestResponse;
    const started = Date.now();
    try {
      response = await discard(id, etag);
    } finally {
      await holder.release();
    }
    expect(Date.now() - started).toBeGreaterThanOrEqual(1_900);
    expect(response.statusCode).toBe(503);
    expect(response.body).toBe(problemBody("lock_timeout"));
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);
  });
});

describe("a Discard and two Saves with one ETag, queued on the row lock (AC5)", () => {
  type Racer = "discard" | "save";

  async function race(order: Racer[]) {
    const { id, etag } = await pendingItem();
    const version = Number((await stored(id)).edit_version);
    const live = await liveSnapshot();
    const holder = await holdRowLock(id);
    let responses: LightMyRequestResponse[];
    try {
      const pending: Promise<LightMyRequestResponse>[] = [];
      for (const [index, racer] of order.entries()) {
        pending.push(
          racer === "discard"
            ? discard(id, etag)
            : save(id, etag, titled(`racer ${index}`)),
        );
        // Queued in this order behind the held lock.
        await lockWaiters(index + 1);
      }
      await holder.release();
      responses = await Promise.all(pending);
    } finally {
      await holder.release();
    }
    const winners = responses.filter((response) => response.statusCode === 200);
    expect(winners).toHaveLength(1);
    const winnerIndex = responses.indexOf(winners[0]);
    const winner = expectItem(winners[0], 200);
    const row = await stored(id);
    expect(row.edit_version).toBe(String(version + 1));
    // The losers' reason and time name the winner's change.
    const [reason, savedAt] =
      order[winnerIndex] === "discard"
        ? (["discarded", row.discarded_at?.toISOString()] as const)
        : (["saved_elsewhere", winner.savedAt] as const);
    if (order[winnerIndex] === "discard") {
      expect(winner.contentState).toBe("published");
      expect(row.working_body).toBeNull();
    } else {
      expect(row.discarded_at).toBeNull();
      expect(JSON.parse(row.working_body as string)).toEqual(winner.body);
    }
    for (const loser of responses.filter((r) => r !== winners[0])) {
      const problem = await expectStale(loser, reason, id);
      expect(problem.savedAt).toBe(savedAt);
      expect(loser.headers.etag).toBe(winners[0].headers.etag);
    }
    expect(await liveSnapshot()).toEqual(live);
    expect(await workingReferences(id)).toBe(0);
  }

  it.each<[string, Racer[]]>([
    ["Discard queued first", ["discard", "save", "save"]],
    ["a Save queued first", ["save", "discard", "save"]],
  ])(
    "%s: exactly one 200, the others 412 naming the winner",
    async (_name, order) => {
      await race(order);
    },
  );
});

/** mulberry32: a small seeded PRNG, so a failing run can be replayed. */
function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe("check beyond: random Save, Discard, Read and reload in two tabs", () => {
  type Op = "save" | "discard" | "read" | "reload";
  const OPS: Op[] = ["save", "save", "discard", "discard", "read", "reload"];
  const STEPS = 40;

  /**
   * Sequential model check: every response must equal what a reference model
   * of the item predicts (status, reason, ETag, `savedAt` source). Concurrency
   * is covered by the race tests above.
   */
  it.each([[0x5eed0001], [0x5eed0002], [0x5eed0003], [0x5eed0004]])(
    "seed %i: every response matches the model and live state never changes",
    async (seedValue) => {
      const random = prng(seedValue);
      const { id, editVersion } = await seed("published");
      const epoch = await dbEpoch();
      const { hash, published_at } = await liveRevision(id);
      const live = await liveSnapshot();
      const etagOf = (version: number) => `"${epoch}.${version}"`;
      const model = {
        version: Number(editVersion),
        pending: false,
        latest: {
          kind: "live" as "live" | "save" | "discard",
          /** RFC 3339 with milliseconds, as the API reports it. */
          at: published_at.toISOString(),
          /** The same instant at microsecond precision, as stored. */
          exact: (
            await admin<{ exact: string }>(
              `SELECT r.published_at::text AS exact
                 FROM content_item i JOIN published_revision r ON r.id = i.live_revision_id
                WHERE i.id = $1`,
              [id],
            )
          )[0].exact,
        },
        body: LIVE,
      };
      const initial = await currentEtag(id);
      const tabs: Record<"A" | "B", string> = { A: initial, B: initial };

      for (let step = 0; step < STEPS; step += 1) {
        const tab = random() < 0.5 ? "A" : "B";
        const op = OPS[Math.floor(random() * OPS.length)];
        const where = `seed ${seedValue}, step ${step}, tab ${tab}, ${op}`;
        try {
          const tabVersion = Number(/\.(\d+)"$/.exec(tabs[tab])?.[1]);
          const current = model.version === tabVersion;
          const expectStaleModel = async (response: LightMyRequestResponse) => {
            const problem = await expectStale(
              response,
              model.latest.kind === "discard" ? "discarded" : "saved_elsewhere",
              id,
            );
            expect(problem.savedAt).toBe(model.latest.at);
            expect(response.headers.etag).toBe(etagOf(model.version));
          };
          if (op === "read" || op === "reload") {
            const response = await read(id);
            expect(expectItem(response, 200)).toEqual({
              id,
              contentState: model.pending
                ? "published_with_pending_changes"
                : "published",
              savedAt: model.pending ? model.latest.at : null,
              nda: {
                // A saved edit has no Evidence Label (story 16.1).
                review: model.pending ? "unverifiable" : "none",
                confirmedAt: null,
              },
              adrNumbers: {},
              ...model.body,
            });
            expect(response.headers.etag).toBe(etagOf(model.version));
            if (op === "reload") tabs[tab] = response.headers.etag as string;
          } else if (op === "save") {
            const input = titled(`${where} ${random()}`);
            const response = await save(id, tabs[tab], input);
            if (current) {
              const item = expectItem(response, 200);
              expect(item).toMatchObject({
                contentState: "published_with_pending_changes",
                ...input,
              });
              model.version += 1;
              model.pending = true;
              model.latest = {
                kind: "save",
                at: item.savedAt as string,
                exact: (await stored(id)).saved_at_text as string,
              };
              model.body = input;
              expect(response.headers.etag).toBe(etagOf(model.version));
              tabs[tab] = response.headers.etag as string;
            } else {
              await expectStaleModel(response);
            }
          } else {
            const response = await discard(id, tabs[tab]);
            if (!current) {
              await expectStaleModel(response);
            } else if (!model.pending) {
              expectProblem(response, "conflict");
            } else {
              expect(expectItem(response, 200)).toEqual({
                id,
                contentState: "published",
                savedAt: null,
                nda: { review: "none", confirmedAt: null },
                adrNumbers: {},
                ...LIVE,
              });
              model.version += 1;
              model.pending = false;
              const marker = await stored(id);
              expect(
                await later(marker.discarded_at_text, model.latest.exact),
              ).toBe(true);
              model.latest = {
                kind: "discard",
                at: (marker.discarded_at as Date).toISOString(),
                exact: marker.discarded_at_text as string,
              };
              model.body = LIVE;
              expect(response.headers.etag).toBe(etagOf(model.version));
              tabs[tab] = response.headers.etag as string;
            }
          }
          // The stored row agrees with the model after every step.
          const row = await stored(id);
          expect(row.edit_version).toBe(String(model.version));
          expect(row.working_body !== null).toBe(model.pending);
          expect(row.discarded_at?.toISOString() ?? null).toBe(
            model.latest.kind === "discard" ? model.latest.at : null,
          );
        } catch (error) {
          throw new Error(
            `${where}: ${error instanceof Error ? error.message : String(error)}`,
            { cause: error },
          );
        }
      }
      expect((await liveRevision(id)).hash).toBe(hash);
      expect(await liveSnapshot()).toEqual(live);
      expect(await workingReferences(id)).toBe(0);
    },
  );
});

describe("production wiring", () => {
  it("answers Discard with 401 and no connection", async () => {
    const { id, etag } = await pendingItem();
    const before = await stored(id);
    const production = await buildProductionApp({
      env: productionTestEnv(db.url(API_ROLE)),
      logStream: { write: () => undefined },
    });
    try {
      const connect = spyConnect();
      const response = await production.inject({
        method: "POST",
        url: `/api/projects/${id}/discard`,
        headers: { "if-match": etag, ...TEST_CSRF_HEADERS },
      });
      expect(response.statusCode).toBe(401);
      expect(response.body).toBe(problemBody("unauthenticated"));
      expect(connect).not.toHaveBeenCalled();
    } finally {
      await production.close();
    }
    expect(await stored(id)).toEqual(before);
  });
});
