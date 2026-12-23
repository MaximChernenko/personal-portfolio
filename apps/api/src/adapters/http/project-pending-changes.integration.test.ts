// Read and Save of Published, Published-with-Pending-Changes and Unpublished
// Projects over HTTP on real PostgreSQL (story 5.6). Items are seeded through
// `seedProject` as portfolio_migrator; the test root serves the production
// handlers as public routes, connecting as portfolio_api. Every Save, accepted
// or rejected, is checked against a snapshot of all live state (AC5): revision
// rows, live pointers, first-published times, content references, slugs and
// site_state. Lock contention is staged with a superuser session holding the
// item's row lock, as in project-save.integration.test.ts.
import { randomUUID } from "node:crypto";
import {
  problemDocumentSchema,
  projectItemSchema,
  staleWriteProblemSchema,
  type ContentState,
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
  // Live state that no Save may touch, so the snapshots are never empty:
  // references in both slots between two bystanders, and their slugs. These
  // content_reference rows (and the inbound one `seed` adds to every item)
  // are synthetic: they keep the AC5 snapshot non-empty and sensitive to any
  // write, but a v1 Project body cannot produce them (it has no internal
  // reference field), and some, such as a working-slot reference from an item
  // without a Working Copy, are states RI-1 forbids.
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

/** A Working Copy unlike LIVE, written by `rewriteWorkingCopy`. */
const PENDING: ProjectSave = {
  body: { title: { en: "Pending title" }, technologies: ["Pending"] },
  governance: {},
};

function titled(en: string): ProjectSave {
  return { body: { title: { en } }, governance: {} };
}

const STATES: SeededState[] = [
  "published",
  "published_with_pending_changes",
  "unpublished",
];

/** The state a successful Save leaves each seeded state in. */
const AFTER_SAVE: Record<SeededState, ContentState> = {
  published: "published_with_pending_changes",
  published_with_pending_changes: "published_with_pending_changes",
  unpublished: "unpublished",
};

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
 * Replaces a seeded item's Working Copy (which `seedProject` copies from
 * revision 1, saved at nearly the same instant) by PENDING, saved one minute
 * after the item's latest revision was published, so a test can tell which
 * source was read and which saved-at was reported. Returns the new
 * edit_version.
 */
async function rewriteWorkingCopy(id: string): Promise<string> {
  const [row] = await admin<{ edit_version: string }>(
    `UPDATE content_item
        SET working_body = $2, working_governance = $3,
            working_saved_at = (SELECT max(published_at) FROM published_revision
                                 WHERE item_id = $1) + interval '1 minute',
            edit_version = edit_version + 1
      WHERE id = $1 AND working_body IS NOT NULL
      RETURNING edit_version`,
    [id, JSON.stringify(PENDING.body), JSON.stringify(PENDING.governance)],
  );
  return row.edit_version;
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
}

/** The item's Working Copy, version and state, as stored. */
async function stored(id: string): Promise<StoredRow> {
  const [row] = await admin<StoredRow>(
    `SELECT content_state, edit_version, working_body::text AS working_body,
            working_governance::text AS working_governance, working_schema_version,
            working_saved_at::text AS saved_at_text, working_saved_at
       FROM content_item WHERE id = $1`,
    [id],
  );
  return row;
}

/**
 * All live state in the database, as text (AC5): every published_revision
 * row, every item's live pointer and first-published time, every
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

/** The item's own references in the working slot (AC4: always none in v1). */
async function workingReferences(id: string): Promise<number> {
  const [row] = await admin<{ count: number }>(
    `SELECT count(*)::int AS count FROM content_reference
      WHERE source_item_id = $1 AND slot = 'working'`,
    [id],
  );
  return row.count;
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
  reason: "saved_elsewhere" | "restored" | "published",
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

function read(id: string): Promise<LightMyRequestResponse> {
  return app.inject(`${PROJECTS}/${id}`);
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
      throw new Error(`only ${row.waiting} of ${count} Saves wait on a lock`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

describe("read", () => {
  it("returns a Published item's live revision with savedAt null and its ETag", async () => {
    const { id, editVersion } = await seed("published");
    expect(editVersion).toBe("2");
    const response = await read(id);
    expect(expectItem(response, 200)).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "none", confirmedAt: null },
      adrNumbers: {},
      ...LIVE,
    });
    expect(response.headers.etag).toBe(`"${await dbEpoch()}.2"`);
  });

  it.each<SeededState>(["published_with_pending_changes", "unpublished"])(
    "returns a seeded %s item's Working Copy, not its revision, and its saved-at",
    async (state) => {
      const { id } = await seed(state);
      const editVersion = await rewriteWorkingCopy(id);
      const row = await stored(id);
      const response = await read(id);
      expect(expectItem(response, 200)).toEqual({
        id,
        contentState: state,
        savedAt: row.working_saved_at?.toISOString(),
        nda: { review: "unverifiable", confirmedAt: null },
        adrNumbers: {},
        ...PENDING,
      });
      expect(response.headers.etag).toBe(`"${await dbEpoch()}.${editVersion}"`);
    },
  );

  it("answers 500 for a live revision with an unknown schema version, writing nothing", async () => {
    const { id, revisionId } = await seed("published");
    // A second revision with a schema version this code does not know, made live.
    const [revision] = (
      await query<{ id: string }>(
        migrator(),
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance,
                                         available_locales, nda_effective_sensitive, slug)
         SELECT item_id, 2, 99, body, governance, available_locales, nda_effective_sensitive, slug
           FROM published_revision WHERE id = $1
         RETURNING id`,
        [revisionId],
      )
    ).rows;
    await query(
      migrator(),
      `UPDATE content_item SET live_revision_id = $2, edit_version = edit_version + 1
        WHERE id = $1`,
      [id, revision.id],
    );
    const before = { item: await stored(id), live: await liveSnapshot() };
    const response = await read(id);
    expect(response.statusCode).toBe(500);
    expect(response.body).toBe(problemBody("internal_error"));
    expect({ item: await stored(id), live: await liveSnapshot() }).toEqual(
      before,
    );
  });

  it("answers 500 for a Working Copy with an unknown schema version, writing nothing", async () => {
    const { id } = await seed("published_with_pending_changes");
    await admin(
      `UPDATE content_item SET working_schema_version = 99, edit_version = edit_version + 1
        WHERE id = $1`,
      [id],
    );
    const before = { item: await stored(id), live: await liveSnapshot() };
    const response = await read(id);
    expect(response.statusCode).toBe(500);
    expect(response.body).toBe(problemBody("internal_error"));
    expect({ item: await stored(id), live: await liveSnapshot() }).toEqual(
      before,
    );
  });
});

describe("save with the current ETag (AC1-AC5)", () => {
  it.each(STATES)(
    "saves a seeded %s item's Working Copy and leaves live state byte-identical",
    async (state) => {
      const { id, editVersion } = await seed(state);
      const epoch = await dbEpoch();
      // The ETag comes from Read, as the editor obtains it.
      const current = await read(id);
      expect(current.headers.etag).toBe(`"${epoch}.${editVersion}"`);
      const live = await liveSnapshot();

      const before = await dbNow();
      const response = await save(id, current.headers.etag as string, EDIT);
      const after = await dbNow();
      const item = expectItem(response, 200);
      const next = String(Number(editVersion) + 1);
      expect(response.headers.etag).toBe(`"${epoch}.${next}"`);

      const row = await stored(id);
      expect(item).toEqual({
        id,
        contentState: AFTER_SAVE[state],
        savedAt: row.working_saved_at?.toISOString(),
        nda: { review: "content", confirmedAt: null },
        adrNumbers: {},
        ...EDIT,
      });
      expect(row).toMatchObject({
        content_state: AFTER_SAVE[state],
        edit_version: next,
        working_schema_version: 1,
      });
      expect(JSON.parse(row.working_body as string)).toEqual(EDIT.body);
      expect(JSON.parse(row.working_governance as string)).toEqual(
        EDIT.governance,
      );
      const savedAt = row.working_saved_at?.getTime() as number;
      expect(savedAt).toBeGreaterThanOrEqual(before.getTime());
      expect(savedAt).toBeLessThanOrEqual(after.getTime());

      // AC5: no live state changed. AC4: the item's working slot stays empty.
      expect(await liveSnapshot()).toEqual(live);
      expect(await workingReferences(id)).toBe(0);

      // Read now returns the Working Copy, with the same ETag.
      const reread = await read(id);
      expect(expectItem(reread, 200)).toEqual(item);
      expect(reread.headers.etag).toBe(response.headers.etag);

      // Saving again replaces it, still without touching live state.
      const again = await save(id, response.headers.etag as string, LIVE);
      expect(expectItem(again, 200)).toMatchObject({
        contentState: AFTER_SAVE[state],
        ...LIVE,
      });
      expect(again.headers.etag).toBe(`"${epoch}.${Number(next) + 1}"`);
      expect(await liveSnapshot()).toEqual(live);
      expect(await workingReferences(id)).toBe(0);
    },
  );

  it("keeps an Unpublished item's pointer NULL and its first-published time", async () => {
    const { id } = await seed("unpublished");
    const [before] = await admin<{ live: string | null; first: string }>(
      `SELECT live_revision_id AS live, first_published_at::text AS first
         FROM content_item WHERE id = $1`,
      [id],
    );
    expect(before.live).toBeNull();
    const etag = (await read(id)).headers.etag as string;
    expectItem(await save(id, etag, EDIT), 200);
    const [after] = await admin<{ live: string | null; first: string }>(
      `SELECT live_revision_id AS live, first_published_at::text AS first
         FROM content_item WHERE id = $1`,
      [id],
    );
    expect(after).toEqual(before);
  });

  it("keeps the live revision row's hash across 20 random Saves on a Published item, each raising the version by 1", async () => {
    const { id } = await seed("published");
    const { hash } = await liveRevision(id);
    const live = await liveSnapshot();
    let etag = (await read(id)).headers.etag as string;
    let version = Number((await stored(id)).edit_version);
    for (let index = 0; index < 20; index += 1) {
      const random = randomUUID();
      const response = await save(id, etag, {
        body: {
          title: { en: `Title ${random}` },
          // Unique by construction: two UUID segments can repeat, and
          // the save tier refuses duplicate names (case-insensitively).
          technologies: random
            .split("-")
            .map((segment, n) => `${n}-${segment}`),
          period: {
            start: { year: 2000 + (index % 27), month: 1 + (index % 12) },
          },
        },
        governance: index % 2 === 0 ? {} : { evidenceLabel: "personal" },
      });
      expectItem(response, 200);
      version += 1;
      expect((await stored(id)).edit_version).toBe(String(version));
      etag = response.headers.etag as string;
    }
    expect((await liveRevision(id)).hash).toBe(hash);
    expect(await liveSnapshot()).toEqual(live);
    expect(await workingReferences(id)).toBe(0);
  });
});

describe("a stale ETag", () => {
  it("reads and reports the revision the live pointer names, not the item's newest revision", async () => {
    const { id, revisionId, editVersion } = await seed("published");
    // A newer revision 2 (PENDING) that is not made live: the pointer stays
    // on revision 1 (LIVE).
    const [newer] = (
      await query<{ published_at: Date }>(
        migrator(),
        `INSERT INTO published_revision (item_id, revision_no, schema_version, body, governance,
                                         available_locales, nda_effective_sensitive, slug)
         SELECT $1, 2, 1, $2, $3, '{en}', false, slug FROM slug_registry WHERE item_id = $1
         RETURNING published_at`,
        [id, JSON.stringify(PENDING.body), JSON.stringify(PENDING.governance)],
      )
    ).rows;
    const [first] = await admin<{ published_at: Date }>(
      "SELECT published_at FROM published_revision WHERE id = $1",
      [revisionId],
    );
    expect(newer.published_at.getTime()).toBeGreaterThan(
      first.published_at.getTime(),
    );
    expect(expectItem(await read(id), 200)).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "unverifiable", confirmedAt: null },
      adrNumbers: {},
      ...LIVE,
    });
    const before = await stored(id);
    const stale = `"${await dbEpoch()}.${Number(editVersion) - 1}"`;
    expect(
      (await expectStale(await save(id, stale, EDIT), "published", id)).savedAt,
    ).toBe(first.published_at.toISOString());
    expect(await stored(id)).toEqual(before);
  });

  it.each(STATES)(
    "answers 412 by the latest change on a seeded %s item with the time its current content was produced, writing nothing",
    async (state) => {
      const seeded = await seed(state);
      const { id } = seeded;
      // Pending and Unpublished hold a Working Copy saved after revision 1.
      const editVersion =
        state === "published"
          ? seeded.editVersion
          : await rewriteWorkingCopy(id);
      const before = await stored(id);
      const live = await liveSnapshot();
      // The previous version's ETag.
      const stale = `"${await dbEpoch()}.${Number(editVersion) - 1}"`;
      // Published has no Working Copy: its latest change was a Publish
      // (story 9.5), and its content dates from its live revision.
      const problem = await expectStale(
        await save(id, stale, EDIT),
        state === "published" ? "published" : "saved_elsewhere",
        id,
      );
      expect(problem.savedAt).toBe(
        state === "published"
          ? (await liveRevision(id)).published_at.toISOString()
          : before.working_saved_at?.toISOString(),
      );
      expect(await stored(id)).toEqual(before);
      expect(await liveSnapshot()).toEqual(live);
    },
  );

  it("answers 412 restored on a Published item with its live revision's published_at, writing nothing", async () => {
    const { id } = await seed("published");
    const etag = (await read(id)).headers.etag as string;
    await admin("UPDATE site_state SET db_epoch = gen_random_uuid()");
    const before = await stored(id);
    const live = await liveSnapshot();
    const problem = await expectStale(
      await save(id, etag, EDIT),
      "restored",
      id,
    );
    expect(problem.savedAt).toBe(
      (await liveRevision(id)).published_at.toISOString(),
    );
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);

    // The current ETag carries the new epoch and saves.
    const current = await read(id);
    expect(current.headers.etag).toBe(`"${await dbEpoch()}.2"`);
    expectItem(await save(id, current.headers.etag as string, EDIT), 200);
  });

  it("rolls the transaction back for a 412 on a Published item", async () => {
    const { id } = await seed("published");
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
    const response = await save(id, `"${await dbEpoch()}.1"`, EDIT);
    vi.restoreAllMocks();
    await expectStale(response, "published", id);
    const control = statements
      .filter((text) =>
        /^\s*(begin|start transaction|commit|rollback)\b/i.test(text),
      )
      .map((text) => text.trim().toLowerCase());
    expect(control).toEqual(["begin", "rollback"]);
  });
});

describe("a live pointer moved while a stale Save waits on the row lock", () => {
  /**
   * A Publish's writes, as the admin in `client`'s open transaction: revision
   * `revisionNo` from the item's Working Copy with the item's registered
   * slug, content_version raised, the pointer moved, first_published_at kept
   * or set, the Working Copy cleared.
   */
  async function publishAsAdmin(
    client: pg.Client,
    id: string,
    revisionNo: number,
  ): Promise<void> {
    const revision = await client.query<{ id: string }>(
      `INSERT INTO published_revision
         (item_id, revision_no, schema_version, body, governance,
          available_locales, nda_effective_sensitive, slug)
       SELECT i.id, $2, i.working_schema_version, i.working_body, i.working_governance,
              '{en}', false, s.slug
         FROM content_item i JOIN slug_registry s ON s.item_id = i.id
        WHERE i.id = $1
       RETURNING id`,
      [id, revisionNo],
    );
    const site = await client.query<{ content_version: string }>(
      `UPDATE site_state SET content_version = content_version + 1
       RETURNING content_version`,
    );
    await client.query(
      `UPDATE content_item
          SET live_revision_id = $2, live_content_version = $3,
              first_published_at = coalesce(first_published_at, statement_timestamp()),
              working_body = NULL, working_governance = NULL,
              working_schema_version = NULL, working_saved_at = NULL,
              edit_version = edit_version + 1
        WHERE id = $1`,
      [id, revision.rows[0].id, site.rows[0].content_version],
    );
  }

  /**
   * Runs `change` in a superuser transaction that keeps the item's row lock,
   * sends a Save with `etag` while it is open, waits until that Save waits on
   * the lock, then commits. Returns the Save's response.
   */
  async function saveDuring(
    id: string,
    etag: string,
    change: (client: pg.Client) => Promise<void>,
  ): Promise<LightMyRequestResponse> {
    const client = new pg.Client(db.admin());
    client.on("error", () => undefined);
    await client.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "SELECT 1 FROM content_item WHERE id = $1 FOR UPDATE",
        [id],
      );
      await change(client);
      const pending = save(id, etag, EDIT);
      await lockWaiters(1);
      await client.query("COMMIT");
      return await pending;
    } finally {
      await client.query("ROLLBACK").catch(() => undefined);
      await client.end();
    }
  }

  it("answers 412 published with the new revision's published_at when a Pending item is republished, writing nothing", async () => {
    const { id, revisionId } = await seed("published_with_pending_changes");
    // Revision 2 (PENDING) then differs from revision 1 (LIVE).
    const editVersion = await rewriteWorkingCopy(id);
    const etag = (await read(id)).headers.etag as string;
    const response = await saveDuring(id, etag, async (client) => {
      // A Publish's writes (story 9.5) as the admin: revision 2 from the
      // Working Copy, made live, Working Copy cleared.
      await publishAsAdmin(client, id, 2);
    });
    const after = await stored(id);
    const live = await liveRevision(id);
    const [first] = await admin<{ published_at: Date }>(
      "SELECT published_at FROM published_revision WHERE id = $1",
      [revisionId],
    );
    expect(live.published_at.getTime()).toBeGreaterThan(
      first.published_at.getTime(),
    );
    expect((await expectStale(response, "published", id)).savedAt).toBe(
      live.published_at.toISOString(),
    );
    // Exactly the admin's commit: republished, no Working Copy, one step up.
    expect(after).toMatchObject({
      content_state: "published",
      working_body: null,
      saved_at_text: null,
    });
    expect(after.edit_version).toBe(String(Number(editVersion) + 1));
    // Read now returns revision 2, the one the pointer names.
    expect(expectItem(await read(id), 200)).toEqual({
      id,
      contentState: "published",
      savedAt: null,
      nda: { review: "unverifiable", confirmedAt: null },
      adrNumbers: {},
      ...PENDING,
    });
  });

  it("answers 412 published with the first revision's published_at when a Draft is first published, writing nothing", async () => {
    const created = await app.inject({
      method: "POST",
      url: PROJECTS,
      headers: JSON_HEADERS,
      payload: JSON.stringify(LIVE),
    });
    const { id } = expectItem(created, 201);
    const etag = created.headers.etag as string;
    expect(etag).toBe(`"${await dbEpoch()}.1"`);
    const response = await saveDuring(id, etag, async (client) => {
      // A first Publish's writes as the admin: revision 1 from the Working
      // Copy, made live, first published, Working Copy cleared.
      await client.query(
        `INSERT INTO slug_registry (type, slug, item_id)
         VALUES ('project', 'first-' || $1::text, $1::bigint)`,
        [id],
      );
      await publishAsAdmin(client, id, 1);
    });
    expect((await expectStale(response, "published", id)).savedAt).toBe(
      (await liveRevision(id)).published_at.toISOString(),
    );
    expect(await stored(id)).toMatchObject({
      content_state: "published",
      edit_version: "2",
      working_body: null,
      saved_at_text: null,
    });
  });
});

describe("rejected before the database", () => {
  it.each(STATES)(
    "answers 428 and 422 on a seeded %s item with no connection and nothing written",
    async (state) => {
      const { id } = await seed(state);
      const etag = (await read(id)).headers.etag as string;
      const before = await stored(id);
      const live = await liveSnapshot();
      const connect = spyConnect();
      expectProblem(await save(id, undefined, EDIT), "precondition_required");
      expectProblem(await save(id, "*", EDIT), "precondition_required");
      expectProblem(
        await save(id, etag, { body: { slug: "x" }, governance: {} }),
        "validation_failed",
      );
      expectProblem(
        await save(id, etag, {
          body: {},
          governance: { evidenceLabel: "commercial" },
        }),
        "validation_failed",
      );
      expect(connect).not.toHaveBeenCalled();
      vi.restoreAllMocks();
      expect(await stored(id)).toEqual(before);
      expect(await liveSnapshot()).toEqual(live);
    },
  );

  it("answers 404 for a malformed id with no connection", async () => {
    const { id } = await seed("published");
    const etag = (await read(id)).headers.etag as string;
    const connect = spyConnect();
    for (const malformed of ["abc", "0", "01", `${id}x`]) {
      expectProblem(await save(malformed, etag, EDIT), "not_found");
    }
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("lock contention on a Published item", () => {
  it("answers 503 lock_timeout while the row lock is held, writes nothing, and the same ETag saves later", async () => {
    const { id } = await seed("published");
    const etag = (await read(id)).headers.etag as string;
    const before = await stored(id);
    const live = await liveSnapshot();
    const holder = await holdRowLock(id);
    let response: LightMyRequestResponse;
    const started = Date.now();
    try {
      response = await save(id, etag, EDIT);
    } finally {
      await holder.release();
    }
    expect(Date.now() - started).toBeGreaterThanOrEqual(1_900);
    expect(response.statusCode).toBe(503);
    expect(response.body).toBe(problemBody("lock_timeout"));
    expect(await stored(id)).toEqual(before);
    expect(await liveSnapshot()).toEqual(live);

    const retry = expectItem(await save(id, etag, EDIT), 200);
    expect(retry.contentState).toBe("published_with_pending_changes");
  });
});

describe("competing Saves on a Published item with one ETag", () => {
  async function race(count: number) {
    const { id } = await seed("published");
    const etag = (await read(id)).headers.etag as string;
    const live = await liveSnapshot();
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
    expect(winner.contentState).toBe("published_with_pending_changes");
    for (const loser of losers) {
      // The winner created the Working Copy: losers see its saved-at.
      expect((await expectStale(loser, "saved_elsewhere", id)).savedAt).toBe(
        winner.savedAt,
      );
    }
    const row = await stored(id);
    expect(row.edit_version).toBe("3");
    expect(JSON.parse(row.working_body as string)).toEqual(winner.body);
    expect(winners[0].headers.etag).toBe(`"${await dbEpoch()}.3"`);
    expect(await liveSnapshot()).toEqual(live);
    expect(await workingReferences(id)).toBe(0);
  }

  it("two Saves released together: exactly one 200, one 412", async () => {
    await race(2);
  });

  it("50 concurrent Saves: exactly one winner, 49 saved_elsewhere, version 3", async () => {
    await race(50);
  });
});

describe("production wiring", () => {
  it("answers Read and Save of a Published item with 401 and no connection", async () => {
    const { id } = await seed("published");
    const etag = (await read(id)).headers.etag as string;
    const before = await stored(id);
    const production = await buildProductionApp({
      env: productionTestEnv(db.url(API_ROLE)),
      logStream: { write: () => undefined },
    });
    try {
      const connect = spyConnect();
      for (const request of [
        { method: "GET" as const },
        { method: "HEAD" as const },
        {
          method: "PUT" as const,
          headers: { ...JSON_HEADERS, "if-match": etag, ...TEST_CSRF_HEADERS },
          payload: JSON.stringify(EDIT),
        },
      ]) {
        const response = await production.inject({
          ...request,
          url: `/api/projects/${id}`,
        });
        expect(response.statusCode).toBe(401);
        if (request.method !== "HEAD") {
          expect(response.body).toBe(problemBody("unauthenticated"));
        }
      }
      expect(connect).not.toHaveBeenCalled();
    } finally {
      await production.close();
    }
    expect(await stored(id)).toEqual(before);
  });
});
