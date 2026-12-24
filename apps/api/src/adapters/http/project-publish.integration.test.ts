// Publish over HTTP on real PostgreSQL (story 9.5; R1, R2, R3, R6, R9; AD-4,
// AD-5, AD-8, AD-9, AD-10). Items are created through the API or seeded
// through `seedProject` as portfolio_migrator; the test root serves the
// production handlers as public routes, connecting as portfolio_api. Every
// rejection is checked against a snapshot of the whole database state that
// Publish could touch (every revision, item, reference and slug row, and
// site_state), so "changes nothing" covers the Working Copy, the live
// pointer, the revisions, the slug registry, edit_version, content_version
// and live_content_version (C4). Lock contention is staged with superuser
// sessions holding the item's row lock or the site_state row lock, and every
// queued request is synchronized on observable lock waits (`lockWaiters`),
// never on a fixed sleep alone (C7). Helpers are copied from
// project-discard.integration.test.ts.
import {
  checkProjectPublishReadiness,
  type ReadinessIssue,
} from "#api/domain/publish-readiness.js";
import {
  fieldErrorSchema,
  problemDocumentSchema,
  projectItemSchema,
  slugify,
  staleWriteProblemSchema,
  type PreconditionReason,
  type ProblemCode,
  type ProjectSave,
  type RichText,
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
import {
  PROBLEM_CONTENT_TYPE,
  problemBody,
  validationProblemBody,
} from "./problem.js";

const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
/** A Published item every seeded item gets an inbound reference from. */
let bystanderId: string;
let counter = 0;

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
  // Live state no rejected Publish may touch, so the snapshots are never
  // empty. The content_reference rows are synthetic: a v1 Project body
  // cannot produce them.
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

function doc(text: string): RichText {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

/** A Personal Working Copy that passes the publish tier, in English. */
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

/** `ready` with every Tier-1 field in Ukrainian too. */
function bilingual(title: string): ProjectSave {
  const save = ready(title);
  return {
    ...save,
    body: {
      ...save.body,
      title: { en: title, uk: `${title} uk` },
      summary: { en: doc("Summary"), uk: doc("Підсумок") },
      role: { en: doc("Role"), uk: doc("Роль") },
      keyOutcomes: { en: doc("Outcomes"), uk: doc("Результати") },
    },
  };
}

/** A title no other test uses, so its slug is free. */
function unique(prefix = "Project"): string {
  counter += 1;
  return `${prefix} ${counter}`;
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

/** Whether instant `a` is later than `b`, at microsecond precision. */
async function later(a: string | null, b: string | null): Promise<boolean> {
  const [row] = await admin<{ later: boolean }>(
    "SELECT $1::timestamptz > $2::timestamptz AS later",
    [a, b],
  );
  return row.later;
}

async function contentVersion(): Promise<number> {
  const [row] = await admin<{ version: string }>(
    "SELECT content_version AS version FROM site_state",
  );
  return Number(row.version);
}

interface StoredRow {
  content_state: string;
  edit_version: string;
  working_body: string | null;
  working_governance: string | null;
  working_saved_at: Date | null;
  discarded_at: Date | null;
  live_revision_id: string | null;
  live_content_version: string | null;
  first_published_at: Date | null;
  first_published_text: string | null;
}

/** The item row as stored, jsonb as text. */
async function stored(id: string): Promise<StoredRow> {
  const [row] = await admin<StoredRow>(
    `SELECT content_state, edit_version, working_body::text AS working_body,
            working_governance::text AS working_governance, working_saved_at,
            discarded_at, live_revision_id, live_content_version,
            first_published_at, first_published_at::text AS first_published_text
       FROM content_item WHERE id = $1`,
    [id],
  );
  return row;
}

interface RevisionRow {
  id: string;
  revision_no: number;
  schema_version: number;
  body: string;
  governance: string;
  available_locales: string[];
  nda_effective_sensitive: boolean;
  slug: string;
  published_at: Date;
  published_text: string;
  hash: string;
}

/** The item's revisions, oldest first, with each whole row's hash. */
async function revisions(id: string): Promise<RevisionRow[]> {
  return admin<RevisionRow>(
    `SELECT id, revision_no, schema_version, body::text AS body,
            governance::text AS governance, available_locales,
            nda_effective_sensitive, slug, published_at,
            published_at::text AS published_text, md5(r::text) AS hash
       FROM published_revision r WHERE item_id = $1 ORDER BY revision_no`,
    [id],
  );
}

/** The item's slug registry rows. */
async function itemSlugs(id: string): Promise<string[]> {
  return (
    await admin<{ slug: string }>(
      "SELECT slug FROM slug_registry WHERE item_id = $1 ORDER BY slug",
      [id],
    )
  ).map((row) => row.slug);
}

/**
 * Everything Publish could write, as text: every published_revision,
 * content_item (Working Copy, edit_version, live pointer,
 * live_content_version, first_published_at, Discard marker),
 * content_reference and slug_registry row, and site_state (db_epoch,
 * content_version).
 */
async function snapshot(): Promise<Record<string, string[]>> {
  const [row] = await admin<Record<string, string[]>>(
    `SELECT
       (SELECT coalesce(array_agg(r::text ORDER BY r.id), '{}')
          FROM published_revision r) AS revisions,
       (SELECT coalesce(array_agg(i::text ORDER BY i.id), '{}')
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

/** Publish, with no request body. */
function publish(
  id: string,
  ifMatch: string | undefined,
): Promise<LightMyRequestResponse> {
  const headers: Record<string, string> = {};
  if (ifMatch !== undefined) headers["if-match"] = ifMatch;
  return app.inject({
    method: "POST",
    url: `${PROJECTS}/${id}/publish`,
    headers,
  });
}

/** A Draft created through the API, with its ETag. */
async function draftItem(
  save: ProjectSave = ready(unique()),
): Promise<{ id: string; etag: string }> {
  const created = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(save),
  });
  const { id } = expectItem(created, 201);
  return { id, etag: created.headers.etag as string };
}

/** A Draft published once through the API: a clean Published item. */
async function publishedItem(
  content: ProjectSave = ready(unique()),
): Promise<{ id: string; etag: string }> {
  const { id, etag } = await draftItem(content);
  const response = await publish(id, etag);
  expectItem(response, 200);
  return { id, etag: response.headers.etag as string };
}

/** A Published item with Pending Changes saved through the API. */
async function pendingItem(
  edit: ProjectSave = ready(unique("Edited")),
): Promise<{ id: string; etag: string }> {
  const { id, etag } = await publishedItem();
  const saved = await save(id, etag, edit);
  expect(expectItem(saved, 200).contentState).toBe(
    "published_with_pending_changes",
  );
  return { id, etag: saved.headers.etag as string };
}

/** A seeded item in `state`, with an inbound working reference from the bystander. */
async function seed(
  state: SeededState,
  content: ProjectSave = ready(unique("Seeded")),
) {
  const seeded = await seedProject(migrator(), state, {
    body: content.body,
    governance: content.governance,
    slug: `seeded-item-${++counter}`,
  });
  await admin(
    `INSERT INTO content_reference (source_item_id, slot, target_item_id)
     VALUES ($1, 'working', $2)`,
    [bystanderId, seeded.id],
  );
  return seeded;
}

/** A synthetic working-slot reference from the item, as the admin. */
async function addWorkingReference(id: string): Promise<void> {
  await admin(
    `INSERT INTO content_reference (source_item_id, slot, target_item_id)
     VALUES ($1, 'working', $2)`,
    [id, bystanderId],
  );
}

/** A superuser session holding a row lock until released. */
async function holdLock(sql: string, values: unknown[] = []) {
  const client = new pg.Client(db.admin());
  client.on("error", () => undefined);
  await client.connect();
  await client.query("BEGIN");
  await client.query(sql, values);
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

const holdRowLock = (id: string) =>
  holdLock("SELECT 1 FROM content_item WHERE id = $1 FOR UPDATE", [id]);

/** The site_state row, which every Publish UPDATEs last. */
const holdSiteLock = () => holdLock("SELECT 1 FROM site_state FOR UPDATE");

/**
 * Waits until `count` portfolio_api sessions are waiting on a lock (a row
 * lock, or another transaction's uncommitted slug reservation). Polls every
 * 10 ms and throws after 5 s, naming the count it saw (C7).
 */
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

/**
 * Waits until `count` portfolio_api sessions wait on a `transactionid` lock
 * held by another portfolio_api session: a Publish waiting on another
 * Publish's uncommitted slug reservation, not on a superuser's row lock.
 * Polls every 10 ms and throws after 5 s (C7).
 */
async function slugWaiters(count: number): Promise<void> {
  const deadline = Date.now() + 5_000;
  for (;;) {
    const [row] = await admin<{ waiting: number }>(
      `SELECT count(*)::int AS waiting FROM pg_stat_activity w
        WHERE w.datname = current_database() AND w.usename = $1
          AND w.wait_event_type = 'Lock' AND w.wait_event = 'transactionid'
          AND EXISTS (SELECT 1 FROM pg_stat_activity h
                       WHERE h.usename = $1 AND h.pid = ANY (pg_blocking_pids(w.pid)))`,
      [API_ROLE],
    );
    if (row.waiting >= count) return;
    if (Date.now() > deadline) {
      throw new Error(
        `only ${row.waiting} of ${count} Publishes wait on another's slug reservation`,
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/** Every statement the pg clients send during `run`, and the control ones. */
async function statementsOf(
  run: () => Promise<LightMyRequestResponse>,
): Promise<{
  response: LightMyRequestResponse;
  statements: string[];
  control: string[];
}> {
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
  return { response, statements, control };
}

/** The write statements among `statements`, by target, in order. */
function writes(statements: string[]): string[] {
  return statements.flatMap((text) => {
    const match = /^\s*(insert into|update)\s+"(\w+)"/i.exec(text);
    return match ? [`${match[1].toLowerCase()} ${match[2]}`] : [];
  });
}

describe("Publish with the current ETag (criterion 1)", () => {
  it("first Publish of a Draft: revision 1 from the Working Copy, slug reserved, versions raised, Working Copy cleared", async () => {
    const title = unique("First Publish");
    const content = ready(title);
    const { id, etag } = await draftItem(content);
    const epoch = await dbEpoch();
    const working = await stored(id);
    const startVersion = await contentVersion();
    const others = (await snapshot()).revisions;

    const before = await dbNow();
    const { response, control, statements } = await statementsOf(() =>
      publish(id, etag),
    );
    const after = await dbNow();
    const item = expectItem(response, 200);
    // One Publish transaction; after its commit, the deploy-site dispatch's
    // two short statements (story 9.12): the attempt, then its outcome.
    expect(control).toEqual([
      "begin",
      "commit",
      "begin",
      "commit",
      "begin",
      "commit",
    ]);
    const commit = statements.findIndex((text) => /^\s*commit\b/i.test(text));
    expect(
      writes(statements.slice(commit + 1)).every(
        (write) => write === "update site_state",
      ),
    ).toBe(true);
    expect(item).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "none", confirmedAt: null },
      adrNumbers: {},
      ...content,
    });
    expect(response.headers.etag).toBe(`"${epoch}.2"`);

    const [revision, ...rest] = await revisions(id);
    expect(rest).toEqual([]);
    expect(revision).toMatchObject({
      revision_no: 1,
      schema_version: 1,
      // Byte-identical to the persisted Working Copy.
      body: working.working_body,
      governance: working.working_governance,
      available_locales: ["en"],
      nda_effective_sensitive: false,
      slug: slugify(title),
    });
    expect(revision.published_at.getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(revision.published_at.getTime()).toBeLessThanOrEqual(
      after.getTime(),
    );
    expect(await itemSlugs(id)).toEqual([slugify(title)]);

    const row = await stored(id);
    expect(row).toMatchObject({
      content_state: "published",
      edit_version: "2",
      working_body: null,
      working_governance: null,
      working_saved_at: null,
      discarded_at: null,
      live_revision_id: revision.id,
      live_content_version: String(startVersion + 1),
    });
    expect(row.first_published_at?.getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(row.first_published_at?.getTime()).toBeLessThanOrEqual(
      after.getTime(),
    );
    expect(await contentVersion()).toBe(startVersion + 1);
    // Every other item's revisions are untouched.
    expect(
      (await snapshot()).revisions.filter(
        (text) => !text.startsWith(`(${revision.id},`),
      ),
    ).toEqual(others);

    // Read returns the same item and ETag.
    const reread = await read(id);
    expect(expectItem(reread, 200)).toEqual(item);
    expect(reread.headers.etag).toBe(response.headers.etag);
  });

  it("records every available Locale from the shared availability function", async () => {
    const { id, etag } = await draftItem(bilingual(unique("Bilingual")));
    expectItem(await publish(id, etag), 200);
    expect((await revisions(id))[0].available_locales).toEqual(["en", "uk"]);
  });

  it("republish of Pending Changes: revision n+1, slug, first_published_at and earlier revisions unchanged", async () => {
    const title = unique("Republish");
    const { id, etag } = await publishedItem(ready(title));
    const [first] = await revisions(id);
    const firstRow = await stored(id);
    const slugRows = await admin(
      "SELECT s::text AS row FROM slug_registry s WHERE item_id = $1",
      [id],
    );

    // The English title changes; the slug must not (criterion 8).
    const edit = ready(unique("Renamed"));
    const saved = await save(id, etag, edit);
    expectItem(saved, 200);
    const working = await stored(id);
    const startVersion = await contentVersion();

    const response = await publish(id, saved.headers.etag as string);
    expect(expectItem(response, 200)).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "none", confirmedAt: null },
      adrNumbers: {},
      ...edit,
    });
    expect(response.headers.etag).toBe(
      `"${await dbEpoch()}.${Number(working.edit_version) + 1}"`,
    );

    const [unchanged, second] = await revisions(id);
    expect(unchanged).toEqual(first);
    expect(second).toMatchObject({
      revision_no: 2,
      body: working.working_body,
      governance: working.working_governance,
      slug: slugify(title),
      nda_effective_sensitive: false,
    });
    expect(await later(second.published_text, first.published_text)).toBe(true);
    expect(
      await admin(
        "SELECT s::text AS row FROM slug_registry s WHERE item_id = $1",
        [id],
      ),
    ).toEqual(slugRows);
    const row = await stored(id);
    expect(row).toMatchObject({
      content_state: "published",
      working_body: null,
      live_revision_id: second.id,
      live_content_version: String(startVersion + 1),
    });
    expect(row.first_published_text).toBe(firstRow.first_published_text);
    expect(await contentVersion()).toBe(startVersion + 1);
  });

  it("republishes a seeded Pending item under its registered slug", async () => {
    const { id, revisionId } = await seed("published_with_pending_changes");
    const [registered] = await itemSlugs(id);
    const [first] = await revisions(id);
    const response = await publish(id, await currentEtag(id));
    expect(expectItem(response, 200).contentState).toBe("published");
    const [unchanged, second] = await revisions(id);
    expect(unchanged).toEqual(first);
    expect(unchanged.id).toBe(revisionId);
    expect(second).toMatchObject({ revision_no: 2, slug: registered });
    expect(await itemSlugs(id)).toEqual([registered]);
  });

  it("publishes an Unpublished item's Working Copy and keeps its first_published_at", async () => {
    const { id } = await seed("unpublished");
    const before = await stored(id);
    const response = await publish(id, await currentEtag(id));
    expect(expectItem(response, 200).contentState).toBe("published");
    const after = await stored(id);
    expect(after.first_published_text).toBe(before.first_published_text);
    expect((await revisions(id)).map((r) => r.revision_no)).toEqual([1, 2]);
  });

  it("publishes a Personal Project whose ndaSensitive is false", async () => {
    const content = ready(unique("Flag false"));
    const { id, etag } = await draftItem({
      ...content,
      governance: { evidenceLabel: "personal", ndaSensitive: false },
    });
    expectItem(await publish(id, etag), 200);
    expect((await revisions(id))[0].nda_effective_sensitive).toBe(false);
  });
});

describe("Publish rejected before the database (criterion 2)", () => {
  it("answers 428 without a usable If-Match, with no connection and nothing changed", async () => {
    const { id, etag } = await draftItem();
    const before = await snapshot();
    const connect = spyConnect();
    for (const ifMatch of [
      undefined,
      "",
      "*",
      `W/${etag}`,
      etag.slice(1, -1),
    ]) {
      expectProblem(await publish(id, ifMatch), "precondition_required");
    }
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await snapshot()).toEqual(before);
  });

  it("answers 404 for a malformed id with no connection, and for an unknown id", async () => {
    const { etag } = await draftItem();
    const connect = spyConnect();
    for (const malformed of ["abc", "0", "01", "1x", "-1"]) {
      expectProblem(await publish(malformed, etag), "not_found");
    }
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    const before = await snapshot();
    expectProblem(await publish("999999999", etag), "not_found");
    expect(await snapshot()).toEqual(before);
  });

  it("is refused by the frame (422) with no connection when it carries a JSON content type and an empty body", async () => {
    const { id, etag } = await draftItem();
    const before = await snapshot();
    const connect = spyConnect();
    const response = await app.inject({
      method: "POST",
      url: `${PROJECTS}/${id}/publish`,
      headers: { ...JSON_HEADERS, "if-match": etag },
    });
    expectProblem(response, "validation_failed");
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await snapshot()).toEqual(before);
  });
});

describe("Publish with a stale ETag (criterion 2)", () => {
  it("answers 412 saved_elsewhere after another tab's Save, rolled back, changing nothing", async () => {
    const { id, etag } = await draftItem();
    const other = await save(id, etag, ready(unique("Tab B")));
    const saved = expectItem(other, 200);
    const before = await snapshot();
    const { response, control } = await statementsOf(() => publish(id, etag));
    const problem = await expectStale(response, "saved_elsewhere", id);
    expect(problem.savedAt).toBe(saved.savedAt);
    expect(response.headers.etag).toBe(other.headers.etag);
    expect(control).toEqual(["begin", "rollback"]);
    expect(await snapshot()).toEqual(before);
  });

  it("answers 412 discarded after another tab's Discard, with the Discard's time", async () => {
    const { id, etag } = await pendingItem();
    const discarded = await discard(id, etag);
    expectItem(discarded, 200);
    const before = await snapshot();
    const row = await stored(id);
    const problem = await expectStale(await publish(id, etag), "discarded", id);
    expect(problem.savedAt).toBe(row.discarded_at?.toISOString());
    expect(await snapshot()).toEqual(before);
  });

  it("answers 412 restored for an ETag from another db_epoch, changing nothing", async () => {
    const { id, etag } = await draftItem();
    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const row = await stored(id);
    const before = await snapshot();
    const response = await publish(id, etag);
    const problem = await expectStale(response, "restored", id);
    expect(problem.savedAt).toBe(row.working_saved_at?.toISOString());
    expect(response.headers.etag).toBe(`"${await dbEpoch()}.1"`);
    expect(await snapshot()).toEqual(before);
  });
});

describe("nothing to publish (criterion 3)", () => {
  it.each<["api" | "seeded"]>([["api"], ["seeded"]])(
    "answers 409 conflict on a clean Published item (%s), rolled back, changing nothing",
    async (source) => {
      const id =
        source === "api"
          ? (await publishedItem()).id
          : (await seed("published")).id;
      const etag = await currentEtag(id);
      const before = await snapshot();
      const { response, control } = await statementsOf(() => publish(id, etag));
      expectProblem(response, "conflict");
      expect(response.body).toBe(problemBody("conflict"));
      expect(control).toEqual(["begin", "rollback"]);
      expect(await snapshot()).toEqual(before);
    },
  );
});

describe("publish-tier readiness (criterion 4)", () => {
  it("answers 422 with the readiness check's field errors, rolled back, changing nothing", async () => {
    const content: ProjectSave = {
      body: {
        title: { en: unique("Not ready") },
        summary: { uk: doc("Лише українською") },
        period: {
          start: { year: 2025, month: 6 },
          end: { year: 2025, month: 1 },
        },
      },
      governance: {},
    };
    const { id, etag } = await draftItem(content);
    const before = await snapshot();
    const { response, control } = await statementsOf(() => publish(id, etag));
    expectProblem(response, "validation_failed");
    const readiness = checkProjectPublishReadiness(content);
    expect(readiness.ready).toBe(false);
    const issues = (readiness as { issues: readonly ReadinessIssue[] }).issues;
    // Exactly the existing check's errors: no rule of Publish's own.
    expect(response.body).toBe(validationProblemBody(issues));
    const { errors } = response.json() as { errors: unknown[] };
    expect(errors.map((error) => fieldErrorSchema.parse(error).path)).toEqual([
      ["body", "summary", "en"],
      ["body", "role", "en"],
      ["body", "keyOutcomes", "en"],
      ["governance", "evidenceLabel"],
      ["body", "period"],
    ]);
    expect(control).toEqual(["begin", "rollback"]);
    expect(await snapshot()).toEqual(before);
    expect(await itemSlugs(id)).toEqual([]);
  });
});

describe("the MVP NDA/Commercial block (criterion 5)", () => {
  async function expectBlocked(id: string, etag: string) {
    const before = await snapshot();
    const { response, control } = await statementsOf(() => publish(id, etag));
    expectProblem(response, "nda_publish_blocked");
    expect(response.statusCode).toBe(409);
    // The response holds no content: exactly the bare problem.
    expect(response.body).toBe(problemBody("nda_publish_blocked"));
    expect(control).toEqual(["begin", "rollback"]);
    expect(await snapshot()).toEqual(before);
  }

  it("blocks a Commercial Working Copy", async () => {
    const content = ready(unique("Commercial"));
    const { id, etag } = await draftItem({
      ...content,
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    await expectBlocked(id, etag);
    expect(await itemSlugs(id)).toEqual([]);
  });

  it("blocks a Personal Working Copy marked NDA-sensitive", async () => {
    const content = ready(unique("Personal NDA"));
    const { id, etag } = await draftItem({
      ...content,
      governance: { evidenceLabel: "personal", ndaSensitive: true },
    });
    await expectBlocked(id, etag);
  });

  it("blocks a Personal Working Copy when the current live revision is Commercial", async () => {
    const content = ready(unique("Live Commercial"));
    const { id } = await seed("published", {
      ...content,
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    const saved = await save(
      id,
      await currentEtag(id),
      ready(unique("Now Personal")),
    );
    expectItem(saved, 200);
    await expectBlocked(id, saved.headers.etag as string);
    // The live revision stays live and unchanged (D7).
    expect(expectItem(await read(id), 200).contentState).toBe(
      "published_with_pending_changes",
    );
  });

  it("blocks a Personal Working Copy when the current live revision is NDA-sensitive", async () => {
    const content = ready(unique("Live NDA"));
    const { id } = await seed("published", {
      ...content,
      governance: { evidenceLabel: "personal", ndaSensitive: true },
    });
    const saved = await save(
      id,
      await currentEtag(id),
      ready(unique("Cleared")),
    );
    await expectBlocked(id, saved.headers.etag as string);
  });

  it("blocks when the live revision's stored Evidence Label is one the save tier refuses", async () => {
    // Seeded outside the API: "Commercial" is not a known label, and the
    // stored live governance is never re-validated.
    const { id } = await seed("published_with_pending_changes", {
      ...ready(unique("Unknown label")),
      governance: {
        evidenceLabel: "Commercial",
      } as unknown as ProjectSave["governance"],
    });
    const [live] = await revisions(id);
    expect(JSON.parse(live.governance)).toEqual({
      evidenceLabel: "Commercial",
    });
    // A Personal Working Copy, so only the live revision can block.
    const saved = await save(
      id,
      await currentEtag(id),
      ready(unique("Personal over unknown")),
    );
    expectItem(saved, 200);
    await expectBlocked(id, saved.headers.etag as string);
  });

  it("blocks when the live revision's stored governance has no Evidence Label", async () => {
    // Seeded outside the API: Publish always writes a label, so a live
    // revision without one is out-of-band data, and it fails closed (Owner
    // review 2026-11-29).
    const { id } = await seed("published_with_pending_changes", {
      ...ready(unique("No label")),
      governance: {},
    });
    const [live] = await revisions(id);
    expect(JSON.parse(live.governance)).toEqual({});
    // A Personal Working Copy, so only the live revision can block.
    const saved = await save(
      id,
      await currentEtag(id),
      ready(unique("Personal over no label")),
    );
    expectItem(saved, 200);
    await expectBlocked(id, saved.headers.etag as string);
    expect(expectItem(await read(id), 200).contentState).toBe(
      "published_with_pending_changes",
    );
  });

  it("blocks after a sensitive last published revision that is not the live one (story 16.1, D1)", async () => {
    // Revision 1 Personal is live; a sensitive revision 2 exists but is not.
    const { id } = await seed("published_with_pending_changes");
    await admin(
      `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance,
                                       available_locales, nda_effective_sensitive, slug)
       SELECT item_id, 2, schema_version, body, '{"evidenceLabel":"commercial","ndaSensitive":true}',
              available_locales, true, slug
         FROM published_revision WHERE item_id = $1`,
      [id],
    );
    await expectBlocked(id, await currentEtag(id));
    expect((await revisions(id)).map((r) => r.revision_no)).toEqual([1, 2]);
  });
});

describe("check order (criterion 6)", () => {
  it("malformed id 404 before 428; 428 before an unknown id's 404", async () => {
    expectProblem(await publish("abc", undefined), "not_found");
    expectProblem(
      await publish("999999999", undefined),
      "precondition_required",
    );
  });

  it("412 before 409 conflict: a stale ETag on a clean Published item", async () => {
    const { id, etag } = await draftItem();
    const published = await publish(id, etag);
    expectItem(published, 200);
    const before = await snapshot();
    await expectStale(await publish(id, etag), "published", id);
    expect(await snapshot()).toEqual(before);
  });

  it("412 before 422 and the NDA block: a stale ETag on a not-ready Commercial Draft", async () => {
    const { id, etag } = await draftItem({
      body: { title: { en: unique("Stale NDA") } },
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    const resaved = await save(id, etag, {
      body: { title: { en: unique("Still NDA") } },
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    expectItem(resaved, 200);
    const before = await snapshot();
    await expectStale(await publish(id, etag), "saved_elsewhere", id);
    expect(await snapshot()).toEqual(before);
  });

  it("409 conflict before the NDA block: a clean Published item whose live revision is Commercial", async () => {
    const { id } = await seed("published", {
      ...ready(unique("Clean Commercial")),
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    const etag = await currentEtag(id);
    const before = await snapshot();
    expectProblem(await publish(id, etag), "conflict");
    expect(await snapshot()).toEqual(before);
  });

  it("422 before the NDA block: a not-ready Commercial Working Copy", async () => {
    const { id, etag } = await draftItem({
      body: { title: { en: unique("Unready Commercial") } },
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    const before = await snapshot();
    expectProblem(await publish(id, etag), "validation_failed");
    expect(await snapshot()).toEqual(before);
  });

  it("422, not the NDA block, for a Working Copy whose only gap is a missing Evidence Label", async () => {
    // No label is not explicitly Personal, so the NDA rule would block it;
    // the publish tier runs first and answers 422 (Owner review 2026-11-29).
    const { id, etag } = await draftItem({
      ...ready(unique("Missing label")),
      governance: {},
    });
    const before = await snapshot();
    const response = await publish(id, etag);
    expectProblem(response, "validation_failed");
    const { errors } = response.json() as { errors: unknown[] };
    expect(errors.map((error) => fieldErrorSchema.parse(error).path)).toEqual([
      ["governance", "evidenceLabel"],
    ]);
    expect(await snapshot()).toEqual(before);
  });

  it("the NDA block before the working-reference 500", async () => {
    const { id, etag } = await draftItem({
      ...ready(unique("NDA with reference")),
      governance: { evidenceLabel: "personal", ndaSensitive: true },
    });
    await addWorkingReference(id);
    const before = await snapshot();
    expectProblem(await publish(id, etag), "nda_publish_blocked");
    expect(await snapshot()).toEqual(before);
  });
});

describe("the slug (criteria 7 and 8)", () => {
  it("comes from the English title by slugify, folds included", async () => {
    const title = `Café Ørsted Straße Łódź Þing ${unique("Æble")}`;
    const { id, etag } = await draftItem(ready(title));
    expectItem(await publish(id, etag), 200);
    const slug = slugify(title);
    expect(slug).toMatch(/^cafe-orsted-strasse-lodz-thing-aeble-\d+$/);
    expect(await itemSlugs(id)).toEqual([slug]);
    expect((await revisions(id))[0].slug).toBe(slug);
  });

  it("takes the smallest free suffix past live, unpublished and tombstoned slugs", async () => {
    const base = slugify(unique("Collide"));
    await seedProject(migrator(), "published", { slug: base });
    const gone = await seedProject(migrator(), "unpublished", {
      slug: `${base}-2`,
    });
    await admin("DELETE FROM content_item WHERE id = $1", [gone.id]);
    await seedProject(migrator(), "unpublished", { slug: `${base}-3` });
    await seedProject(migrator(), "published", { slug: `${base}-5` });
    expect(
      await admin("SELECT item_id FROM slug_registry WHERE slug = $1", [
        `${base}-2`,
      ]),
    ).toEqual([{ item_id: null }]);

    // The seeds carry other titles: only the registry decides the suffix.
    const { id, etag } = await draftItem(
      ready(base.replace(/-/g, " ").toUpperCase()),
    );
    expectItem(await publish(id, etag), 200);
    expect(await itemSlugs(id)).toEqual([`${base}-4`]);
    expect((await revisions(id))[0].slug).toBe(`${base}-4`);
  });

  it("falls back to project for a title with no Latin letters or digits", async () => {
    const { id, etag } = await draftItem(ready("Проєкт без латиниці"));
    expectItem(await publish(id, etag), 200);
    const [slug] = await itemSlugs(id);
    expect(slug).toMatch(/^project(-\d+)?$/);
  });

  it("cuts a long base at a hyphen and keeps a suffixed candidate within 100 characters", async () => {
    const word = `long${++counter}`;
    const title = `${word} ${"x".repeat(60)} ${"y".repeat(40)}`;
    const base = slugify(title);
    expect(base).toBe(`${word}-${"x".repeat(60)}`);
    const first = await draftItem(ready(title));
    expectItem(await publish(first.id, first.etag), 200);
    const second = await draftItem(ready(title));
    expectItem(await publish(second.id, second.etag), 200);
    expect(await itemSlugs(first.id)).toEqual([base]);
    expect(await itemSlugs(second.id)).toEqual([`${base}-2`]);

    const hard = "z".repeat(100) + String(++counter);
    const a = await draftItem(ready(hard));
    expectItem(await publish(a.id, a.etag), 200);
    const b = await draftItem(ready(hard));
    expectItem(await publish(b.id, b.etag), 200);
    const [slugA] = await itemSlugs(a.id);
    const [slugB] = await itemSlugs(b.id);
    expect(slugA).toHaveLength(100);
    expect(slugB).toBe(`${"z".repeat(98)}-2`);
  });

  it("is never held by the Working Copy, and a later Publish neither adds nor changes a registry row", async () => {
    const { id, etag } = await publishedItem();
    const rows = await admin(
      "SELECT s::text AS row FROM slug_registry s WHERE item_id = $1",
      [id],
    );
    let current = etag;
    for (let round = 0; round < 3; round += 1) {
      const saved = await save(id, current, ready(unique("Round")));
      expectItem(saved, 200);
      expect((await stored(id)).working_body).not.toContain("slug");
      const response = await publish(id, saved.headers.etag as string);
      expectItem(response, 200);
      current = response.headers.etag as string;
    }
    expect(
      await admin(
        "SELECT s::text AS row FROM slug_registry s WHERE item_id = $1",
        [id],
      ),
    ).toEqual(rows);
    const slugs = new Set((await revisions(id)).map((r) => r.slug));
    expect(slugs.size).toBe(1);
  });

  it("fails closed with 500, rolled back, for an item holding two slug rows (out-of-band data)", async () => {
    const { id } = await seed("published_with_pending_changes");
    await admin(
      "INSERT INTO slug_registry (type, slug, item_id) VALUES ('project', $1, $2)",
      [`second-slug-${++counter}`, id],
    );
    const before = await snapshot();
    const response = await publish(id, await currentEtag(id));
    expect(response.statusCode).toBe(500);
    expect(response.body).toBe(problemBody("internal_error"));
    expect(await snapshot()).toEqual(before);
  });
});

describe("concurrent first Publishes of one title (criterion 9)", () => {
  it("two Publishes: the base and -2 in commit order, the second having waited on the first's reservation", async () => {
    const title = unique("Same title");
    const base = slugify(title);
    const a = await draftItem(ready(title));
    const b = await draftItem(ready(title));
    const holder = await holdSiteLock();
    let responses: LightMyRequestResponse[];
    try {
      // A reserves the base and waits on site_state.
      const first = publish(a.id, a.etag);
      await lockWaiters(1);
      // B waits on A's uncommitted reservation of the base.
      const second = publish(b.id, b.etag);
      await lockWaiters(2);
      await slugWaiters(1);
      await holder.release();
      responses = await Promise.all([first, second]);
    } finally {
      await holder.release();
    }
    for (const response of responses) expectItem(response, 200);
    expect(await itemSlugs(a.id)).toEqual([base]);
    expect(await itemSlugs(b.id)).toEqual([`${base}-2`]);
    expect((await revisions(a.id))[0].slug).toBe(base);
    expect((await revisions(b.id))[0].slug).toBe(`${base}-2`);
    const [rowA, rowB] = [await stored(a.id), await stored(b.id)];
    expect(Number(rowB.live_content_version)).toBe(
      Number(rowA.live_content_version) + 1,
    );
  });

  it("a reservation whose transaction rolls back frees the slug for the waiting Publish", async () => {
    const title = unique("Rolled back reservation");
    const base = slugify(title);
    const a = await draftItem(ready(title));
    const b = await draftItem(ready(title));
    // Test-only: A fails at its live-pointer UPDATE, after reserving the base.
    await admin(
      `CREATE FUNCTION test_publish_a_fails() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN RAISE EXCEPTION 'test-forced publish failure'; END $$`,
    );
    await admin(
      `CREATE TRIGGER test_publish_a_fails BEFORE UPDATE ON content_item
         FOR EACH ROW WHEN (OLD.id = ${Number(a.id)}
                            AND NEW.live_revision_id IS DISTINCT FROM OLD.live_revision_id)
         EXECUTE FUNCTION test_publish_a_fails()`,
    );
    const holder = await holdSiteLock();
    let responses: LightMyRequestResponse[];
    try {
      // A reserves the base and waits on site_state.
      const first = publish(a.id, a.etag);
      await lockWaiters(1);
      // B waits on A's uncommitted reservation of the base.
      const second = publish(b.id, b.etag);
      await lockWaiters(2);
      await slugWaiters(1);
      await holder.release();
      responses = await Promise.all([first, second]);
    } finally {
      await holder.release();
      await admin(
        "DROP TRIGGER IF EXISTS test_publish_a_fails ON content_item",
      );
      await admin("DROP FUNCTION IF EXISTS test_publish_a_fails()");
    }
    // A rolled back, so B's insert of the base succeeded.
    expect(responses[0].statusCode).toBe(500);
    expectItem(responses[1], 200);
    expect(await itemSlugs(a.id)).toEqual([]);
    expect((await stored(a.id)).content_state).toBe("draft");
    expect(await itemSlugs(b.id)).toEqual([base]);
  });

  it("many concurrent Publishes: each succeeds with a distinct slug or answers 503, never 500 or a duplicate", async () => {
    const title = unique("Burst");
    const base = slugify(title);
    const items = [];
    for (let index = 0; index < 6; index += 1) {
      items.push(await draftItem(ready(title)));
    }
    const holder = await holdSiteLock();
    let responses: LightMyRequestResponse[];
    try {
      // One reserves the base and waits on site_state; the others wait on
      // its reservation.
      const pending = items.map(({ id, etag }) => publish(id, etag));
      await lockWaiters(items.length);
      await holder.release();
      responses = await Promise.all(pending);
    } finally {
      await holder.release();
    }
    const slugs: string[] = [];
    for (const [index, response] of responses.entries()) {
      expect([200, 503]).toContain(response.statusCode);
      const { id } = items[index];
      if (response.statusCode === 200) {
        const [slug] = await itemSlugs(id);
        expect((await revisions(id))[0].slug).toBe(slug);
        slugs.push(slug);
      } else {
        expect(response.body).toBe(problemBody("lock_timeout"));
        expect(await itemSlugs(id)).toEqual([]);
        expect(await revisions(id)).toEqual([]);
        expect((await stored(id)).content_state).toBe("draft");
      }
    }
    expect(new Set(slugs).size).toBe(slugs.length);
    const allowed = new Set([
      base,
      ...[2, 3, 4, 5, 6].map((n) => `${base}-${n}`),
    ]);
    for (const slug of slugs) expect(allowed.has(slug)).toBe(true);
    expect(slugs.length).toBeGreaterThan(0);
  });
});

describe("content_version under concurrency (C1, C5)", () => {
  it("N Publishes of different items queued on site_state get distinct, gap-free versions matching their items", async () => {
    const count = 4;
    const items = [];
    for (let index = 0; index < count; index += 1) {
      items.push(await draftItem());
    }
    const start = await contentVersion();
    const holder = await holdSiteLock();
    let responses: LightMyRequestResponse[];
    try {
      const pending = items.map(({ id, etag }) => publish(id, etag));
      await lockWaiters(count);
      await holder.release();
      responses = await Promise.all(pending);
    } finally {
      await holder.release();
    }
    for (const response of responses) expectItem(response, 200);
    const versions = [];
    for (const { id } of items) {
      versions.push(Number((await stored(id)).live_content_version));
    }
    expect([...versions].sort((x, y) => x - y)).toEqual(
      Array.from({ length: count }, (_, index) => start + index + 1),
    );
    expect(await contentVersion()).toBe(start + count);
  });
});

describe("after a Publish, a stale editor (criterion 10)", () => {
  it("gets 412 published with the new revision's published_at on Save, Discard and Publish, writing nothing", async () => {
    const { id, etag } = await pendingItem();
    const published = await publish(id, etag);
    expectItem(published, 200);
    const live = (await revisions(id)).at(-1) as RevisionRow;
    const before = await snapshot();
    for (const response of [
      await save(id, etag, ready(unique("Stale tab"))),
      await discard(id, etag),
      await publish(id, etag),
    ]) {
      const problem = await expectStale(response, "published", id);
      expect(problem.savedAt).toBe(live.published_at.toISOString());
      expect(response.headers.etag).toBe(published.headers.etag);
    }
    expect(await snapshot()).toEqual(before);
  });

  it("after Discard → Save → Publish, a tab holding the pre-Publish ETag gets 412 published", async () => {
    const { id, etag } = await pendingItem();
    const discarded = await discard(id, etag);
    expectItem(discarded, 200);
    const saved = await save(
      id,
      discarded.headers.etag as string,
      ready(unique("After discard")),
    );
    expectItem(saved, 200);
    const tab = saved.headers.etag as string;
    const published = await publish(id, tab);
    expectItem(published, 200);
    // Publish never sets the Discard marker.
    expect((await stored(id)).discarded_at).toBeNull();
    const live = (await revisions(id)).at(-1) as RevisionRow;
    for (const response of [
      await save(id, tab, ready(unique("Late"))),
      await discard(id, tab),
      await publish(id, tab),
    ]) {
      const problem = await expectStale(response, "published", id);
      expect(problem.savedAt).toBe(live.published_at.toISOString());
    }
  });
});

describe("races on one item (criterion 11)", () => {
  type Racer = "publish" | "save" | "discard";

  async function race(order: Racer[]) {
    const { id, etag } = await pendingItem();
    const reviewed = await stored(id);
    const version = Number(reviewed.edit_version);
    const revisionCount = (await revisions(id)).length;
    const slugRows = await itemSlugs(id);
    const holder = await holdRowLock(id);
    let responses: LightMyRequestResponse[];
    try {
      const pending: Promise<LightMyRequestResponse>[] = [];
      for (const [index, racer] of order.entries()) {
        pending.push(
          racer === "publish"
            ? publish(id, etag)
            : racer === "save"
              ? save(id, etag, ready(unique(`Racer ${index}`)))
              : discard(id, etag),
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
    const winner = order[winnerIndex];
    const row = await stored(id);
    expect(row.edit_version).toBe(String(version + 1));
    const all = await revisions(id);
    let reason: PreconditionReason;
    let savedAt: string | undefined;
    if (winner === "publish") {
      // The revision is exactly the Working Copy the ETag named.
      expect(all).toHaveLength(revisionCount + 1);
      const last = all.at(-1) as RevisionRow;
      expect(last.body).toBe(reviewed.working_body);
      expect(last.governance).toBe(reviewed.working_governance);
      reason = "published";
      savedAt = last.published_at.toISOString();
    } else {
      expect(all).toHaveLength(revisionCount);
      if (winner === "save") {
        reason = "saved_elsewhere";
        savedAt = expectItem(winners[0], 200).savedAt ?? undefined;
      } else {
        reason = "discarded";
        savedAt = row.discarded_at?.toISOString();
      }
    }
    expect(await itemSlugs(id)).toEqual(slugRows);
    for (const loser of responses.filter((r) => r !== winners[0])) {
      const problem = await expectStale(loser, reason, id);
      expect(problem.savedAt).toBe(savedAt);
      expect(loser.headers.etag).toBe(winners[0].headers.etag);
    }
    return winner;
  }

  it.each<[string, Racer[]]>([
    ["Publish queued first", ["publish", "save", "discard", "publish"]],
    ["a Save queued first", ["save", "publish", "discard", "publish"]],
    ["a Discard queued first", ["discard", "publish", "save", "publish"]],
  ])(
    "%s: exactly one write, the others 412 naming it",
    async (_name, order) => {
      await race(order);
    },
  );

  it("two queued Publishes of one never-published item insert one slug row (C2)", async () => {
    const { id, etag } = await draftItem();
    const holder = await holdRowLock(id);
    let responses: LightMyRequestResponse[];
    try {
      const first = publish(id, etag);
      await lockWaiters(1);
      const second = publish(id, etag);
      await lockWaiters(2);
      await holder.release();
      responses = await Promise.all([first, second]);
    } finally {
      await holder.release();
    }
    expect(responses.map((r) => r.statusCode).sort()).toEqual([200, 412]);
    expect(await itemSlugs(id)).toHaveLength(1);
    expect(await revisions(id)).toHaveLength(1);
  });
});

describe("failures inside the transaction (criterion 12)", () => {
  it("a failure at the live-pointer UPDATE, after the slug, revision and content_version writes, rolls everything back (C4)", async () => {
    const { id, etag } = await draftItem();
    // Test-only: refuses the live-pointer UPDATE of this item.
    await admin(
      `CREATE FUNCTION test_publish_fails() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN RAISE EXCEPTION 'test-forced publish failure'; END $$`,
    );
    await admin(
      `CREATE TRIGGER test_publish_fails BEFORE UPDATE ON content_item
         FOR EACH ROW WHEN (OLD.id = ${Number(id)}
                            AND NEW.live_revision_id IS DISTINCT FROM OLD.live_revision_id)
         EXECUTE FUNCTION test_publish_fails()`,
    );
    try {
      const before = await snapshot();
      const row = await stored(id);
      const version = await contentVersion();
      const { response, statements, control } = await statementsOf(() =>
        publish(id, etag),
      );
      expect(response.statusCode).toBe(500);
      expect(response.body).toBe(problemBody("internal_error"));
      // Every earlier write ran, in the lock order, before the failure.
      expect(writes(statements)).toEqual([
        "insert into slug_registry",
        "insert into published_revision",
        "update site_state",
        "update content_item",
      ]);
      expect(control).toEqual(["begin", "rollback"]);
      // C4: revisions, slug registry, content_version, live pointer,
      // Working Copy, edit_version and live_content_version as before.
      expect(await snapshot()).toEqual(before);
      expect(await stored(id)).toEqual(row);
      expect(await contentVersion()).toBe(version);
      expect(await revisions(id)).toEqual([]);
      expect(await itemSlugs(id)).toEqual([]);
    } finally {
      await admin("DROP TRIGGER IF EXISTS test_publish_fails ON content_item");
      await admin("DROP FUNCTION IF EXISTS test_publish_fails()");
    }
    // The same ETag publishes once the failure is gone.
    expectItem(await publish(id, etag), 200);
  });

  it("fails closed with 500 when the working slot holds a reference, changing nothing", async () => {
    const { id, etag } = await draftItem();
    await addWorkingReference(id);
    const before = await snapshot();
    const { response, control } = await statementsOf(() => publish(id, etag));
    expect(response.statusCode).toBe(500);
    expect(response.body).toBe(problemBody("internal_error"));
    expect(control).toEqual(["begin", "rollback"]);
    expect(await snapshot()).toEqual(before);
  });

  it("fails with 500 on a Working Copy with an unknown schema version, changing nothing", async () => {
    const { id } = await seed("published_with_pending_changes");
    await admin(
      `UPDATE content_item SET working_schema_version = 99, edit_version = edit_version + 1
        WHERE id = $1`,
      [id],
    );
    const etag = `"${await dbEpoch()}.${(await stored(id)).edit_version}"`;
    const before = await snapshot();
    const response = await publish(id, etag);
    expect(response.statusCode).toBe(500);
    expect(await snapshot()).toEqual(before);
  });

  it("answers 503 lock_timeout while the item row lock is held, changing nothing", async () => {
    const { id, etag } = await draftItem();
    const before = await snapshot();
    const holder = await holdRowLock(id);
    let response: LightMyRequestResponse;
    const started = Date.now();
    try {
      response = await publish(id, etag);
    } finally {
      await holder.release();
    }
    expect(Date.now() - started).toBeGreaterThanOrEqual(1_900);
    expect(response.statusCode).toBe(503);
    expect(response.body).toBe(problemBody("lock_timeout"));
    expect(await snapshot()).toEqual(before);
  });

  it("answers 503 lock_timeout while site_state is held, rolling back its slug reservation and revision", async () => {
    const { id, etag } = await draftItem();
    const before = await snapshot();
    const holder = await holdSiteLock();
    let response: LightMyRequestResponse;
    try {
      response = await publish(id, etag);
    } finally {
      await holder.release();
    }
    expect(response.statusCode).toBe(503);
    expect(response.body).toBe(problemBody("lock_timeout"));
    expect(await snapshot()).toEqual(before);
    expectItem(await publish(id, etag), 200);
  });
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

describe("check beyond: random Save, Discard, Publish, Read and reload in two tabs", () => {
  type Op = "save" | "discard" | "publish" | "read" | "reload";
  const OPS: Op[] = [
    "save",
    "save",
    "discard",
    "publish",
    "publish",
    "read",
    "reload",
  ];
  const STEPS = 40;

  /**
   * Sequential model check: every response matches what a model of the item
   * predicts (status, reason, ETag, `savedAt`). At the end every revision
   * equals a Working Copy that existed at the ETag it was published with,
   * and content_version rose by the number of successful Publishes.
   */
  it.each([[0x9b5e0001], [0x9b5e0002], [0x9b5e0003], [0x9b5e0004]])(
    "seed %i: every response matches the model",
    async (seedValue) => {
      const random = prng(seedValue);
      const initial = ready(`Model ${seedValue} ${++counter}`);
      const { id, etag } = await draftItem(initial);
      const epoch = await dbEpoch();
      const startVersion = await contentVersion();
      const etagOf = (version: number) => `"${epoch}.${version}"`;
      const model = {
        version: 1,
        working: initial as ProjectSave | null,
        workingText: (await stored(id)).working_body as string | null,
        live: null as ProjectSave | null,
        latest: { kind: "save" as "save" | "discard" | "publish", at: "" },
        publishes: 0,
        published: [] as string[],
      };
      model.latest.at = expectItem(await read(id), 200).savedAt as string;
      const tabs: Record<"A" | "B", string> = { A: etag, B: etag };

      for (let step = 0; step < STEPS; step += 1) {
        const tab = random() < 0.5 ? "A" : "B";
        const op = OPS[Math.floor(random() * OPS.length)];
        const where = `seed ${seedValue}, step ${step}, tab ${tab}, ${op}`;
        try {
          const tabVersion = Number(/\.(\d+)"$/.exec(tabs[tab])?.[1]);
          const current = model.version === tabVersion;
          const expectStaleModel = async (response: LightMyRequestResponse) => {
            const reason =
              model.latest.kind === "save"
                ? "saved_elsewhere"
                : model.latest.kind === "discard"
                  ? "discarded"
                  : "published";
            const problem = await expectStale(response, reason, id);
            expect(problem.savedAt).toBe(model.latest.at);
            expect(response.headers.etag).toBe(etagOf(model.version));
          };
          const state = () =>
            model.working === null
              ? "published"
              : model.live === null
                ? "draft"
                : "published_with_pending_changes";
          if (op === "read" || op === "reload") {
            const response = await read(id);
            expect(expectItem(response, 200)).toEqual({
              id,
              contentState: state(),
              savedAt: model.working === null ? null : model.latest.at,
              nda: { review: "none", confirmedAt: null },
              adrNumbers: {},
              ...(model.working ?? model.live),
            });
            expect(response.headers.etag).toBe(etagOf(model.version));
            if (op === "reload") tabs[tab] = response.headers.etag as string;
          } else if (op === "save") {
            const input = ready(`Model ${seedValue} save ${step}`);
            const response = await save(id, tabs[tab], input);
            if (!current) {
              await expectStaleModel(response);
            } else {
              const item = expectItem(response, 200);
              model.version += 1;
              model.working = input;
              model.workingText = (await stored(id)).working_body;
              model.latest = { kind: "save", at: item.savedAt as string };
              tabs[tab] = response.headers.etag as string;
            }
          } else if (op === "discard") {
            const response = await discard(id, tabs[tab]);
            if (!current) {
              await expectStaleModel(response);
            } else if (model.working === null || model.live === null) {
              expectProblem(response, "conflict");
            } else {
              expectItem(response, 200);
              model.version += 1;
              model.working = null;
              model.workingText = null;
              model.latest = {
                kind: "discard",
                at: (await stored(id)).discarded_at?.toISOString() as string,
              };
              tabs[tab] = response.headers.etag as string;
            }
          } else {
            const response = await publish(id, tabs[tab]);
            if (!current) {
              await expectStaleModel(response);
            } else if (model.working === null) {
              expectProblem(response, "conflict");
            } else {
              expect(expectItem(response, 200)).toEqual({
                id,
                contentState: "published",
                savedAt: null,
                nda: { review: "none", confirmedAt: null },
                adrNumbers: {},
                ...model.working,
              });
              model.version += 1;
              model.live = model.working;
              model.published.push(model.workingText as string);
              model.working = null;
              model.workingText = null;
              model.publishes += 1;
              const last = (await revisions(id)).at(-1) as RevisionRow;
              model.latest = {
                kind: "publish",
                at: last.published_at.toISOString(),
              };
              tabs[tab] = response.headers.etag as string;
            }
          }
          const row = await stored(id);
          expect(row.edit_version).toBe(String(model.version));
          expect(row.working_body).toBe(model.workingText);
        } catch (error) {
          throw new Error(
            `${where}: ${error instanceof Error ? error.message : String(error)}`,
            { cause: error },
          );
        }
      }
      const all = await revisions(id);
      expect(all.map((revision) => revision.body)).toEqual(model.published);
      expect(all.map((revision) => revision.revision_no)).toEqual(
        model.published.map((_, index) => index + 1),
      );
      expect(
        new Set(all.map((revision) => revision.slug)).size,
      ).toBeLessThanOrEqual(1);
      expect(await contentVersion()).toBe(startVersion + model.publishes);
    },
  );
});

describe("production wiring (criterion 15)", () => {
  it("answers Publish with 401 and no connection", async () => {
    const { id, etag } = await draftItem();
    const before = await snapshot();
    const production = await buildProductionApp({
      env: productionTestEnv(db.url(API_ROLE)),
      logStream: { write: () => undefined },
    });
    try {
      const connect = spyConnect();
      const response = await production.inject({
        method: "POST",
        url: `/api/projects/${id}/publish`,
        headers: { "if-match": etag, ...TEST_CSRF_HEADERS },
      });
      expect(response.statusCode).toBe(401);
      expect(response.body).toBe(problemBody("unauthenticated"));
      expect(connect).not.toHaveBeenCalled();
    } finally {
      await production.close();
    }
    expect(await snapshot()).toEqual(before);
  });
});
