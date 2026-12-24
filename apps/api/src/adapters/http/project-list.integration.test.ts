// The Project list over HTTP on real PostgreSQL (story 5.4; R1, FR-24, AD-3).
// The list returns every Project in the database, so each test gets its own
// freshly migrated database. Drafts are created and saved through the test
// root, which serves the production handlers as public routes connecting as
// portfolio_api; Published, Pending and Unpublished items are seeded through
// `seedProject` as portfolio_migrator. Ties and the unreadable row are staged
// with one migrator UPDATE that raises edit_version by 1.
import {
  projectItemSchema,
  projectListSchema,
  type ProjectList,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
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
  seedProject,
  type SeededState,
  type SeedOptions,
} from "#api/testing/lifecycle-seed.js";
import { buildTestApp, productionTestEnv } from "#api/testing/test-app.js";
import { problemBody } from "./problem.js";

const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };

let dir: string;
let db: TestDatabase;
let database: Database;
let app: FastifyInstance;

const migrator = () => db.as(MIGRATOR_ROLE);

beforeAll(async () => {
  dir = await migrationsWith();
});

beforeEach(async () => {
  db = await createTestDatabase();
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
});

afterEach(async () => {
  vi.restoreAllMocks();
  await app?.close();
  await database?.destroy();
  await db?.drop();
});

afterAll(async () => {
  if (dir) await removeDir(dir);
});

function titled(en: string): ProjectSave {
  return { body: { title: { en } }, governance: {} };
}

/** A Draft created through the API; returns its id. */
async function createDraft(save: ProjectSave): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(save),
  });
  expect(response.statusCode).toBe(201);
  return projectItemSchema.parse(response.json()).id;
}

function read(id: string): Promise<LightMyRequestResponse> {
  return app.inject(`${PROJECTS}/${id}`);
}

/** An API Save with the item's current ETag, in any Content State. */
async function saveThrough(id: string, save: ProjectSave): Promise<void> {
  const etag = (await read(id)).headers.etag as string;
  const response = await app.inject({
    method: "PUT",
    url: `${PROJECTS}/${id}`,
    headers: { ...JSON_HEADERS, "if-match": etag },
    payload: JSON.stringify(save),
  });
  expect(response.statusCode).toBe(200);
}

async function seed(
  state: SeededState,
  options: SeedOptions = {},
): Promise<string> {
  return (await seedProject(migrator(), state, options)).id;
}

/** The list response, checked against the strict contract and its headers. */
async function list(): Promise<ProjectList> {
  const response = await app.inject(PROJECTS);
  expect(response.statusCode).toBe(200);
  expect(response.headers["content-type"]).toBe(
    "application/json; charset=utf-8",
  );
  expect(response.headers["cache-control"]).toBe("no-store");
  expect(response.headers.etag).toBeUndefined();
  return projectListSchema.parse(response.json());
}

async function listedIds(): Promise<string[]> {
  return (await list()).items.map((item) => item.id);
}

describe("GET /projects (AC1)", () => {
  it("answers 200 with an empty list when no Project exists", async () => {
    const response = await app.inject(PROJECTS);
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ items: [] });
  });

  it("returns every item's Content State as the database stores it", async () => {
    const ids = [
      await createDraft(titled("Draft")),
      await seed("published"),
      await seed("published_with_pending_changes"),
      await seed("unpublished"),
    ];
    const { rows } = await query<{ id: string; content_state: string }>(
      db.admin(),
      "SELECT id, content_state FROM content_item",
    );
    const stored = Object.fromEntries(
      rows.map((row) => [row.id, row.content_state]),
    );
    const { items } = await list();
    expect(items.map((item) => item.id).sort()).toEqual([...ids].sort());
    for (const item of items) {
      expect(item.contentState, item.id).toBe(stored[item.id]);
    }
    expect(new Set(items.map((item) => item.contentState))).toEqual(
      new Set([
        "draft",
        "published",
        "published_with_pending_changes",
        "unpublished",
      ]),
    );
  });
});

describe("order (AC2)", () => {
  it("lists the last saved first, and a Save moves an older Draft to the top", async () => {
    const oldest = await createDraft(titled("Oldest"));
    const draft = await createDraft(titled("Draft"));
    const pending = await seed("published_with_pending_changes");
    const unpublished = await seed("unpublished");
    expect(await listedIds()).toEqual([unpublished, pending, draft, oldest]);

    await saveThrough(oldest, titled("Re-saved"));
    const ids = await listedIds();
    expect(ids).toEqual([oldest, unpublished, pending, draft]);
    // Not merely id order.
    expect(ids).not.toEqual(
      [...ids].sort((a, b) => Number(BigInt(b) - BigInt(a))),
    );
  });

  it("puts items without a Working Copy after every saved item, higher id first", async () => {
    const draft = await createDraft(titled("Draft"));
    const firstPublished = await seed("published");
    const unpublished = await seed("unpublished");
    const secondPublished = await seed("published");
    const pending = await seed("published_with_pending_changes");
    const { items } = await list();
    expect(items.map((item) => item.id)).toEqual([
      pending,
      unpublished,
      draft,
      secondPublished,
      firstPublished,
    ]);
    expect(items.map((item) => item.savedAt === null)).toEqual([
      false,
      false,
      false,
      true,
      true,
    ]);
  });

  it("orders items saved at the same instant by higher id first", async () => {
    const lower = await createDraft(titled("Lower"));
    const higher = await createDraft(titled("Higher"));
    const later = await createDraft(titled("Later"));
    // The lower id takes the higher one's exact (microsecond) saved time.
    const { rowCount } = await query(
      migrator(),
      `UPDATE content_item
          SET working_saved_at = (SELECT working_saved_at FROM content_item WHERE id = $2),
              edit_version = edit_version + 1
        WHERE id = $1`,
      [lower, higher],
    );
    expect(rowCount).toBe(1);
    const { items } = await list();
    expect(items.map((item) => item.id)).toEqual([later, higher, lower]);
    expect(items[1].savedAt).toBe(items[2].savedAt);
  });
});

describe("item content", () => {
  it("takes the title from the Working Copy when present, else the live revision", async () => {
    const pending = await seed("published", {
      body: { title: { en: "Pending live" } },
    });
    await saveThrough(pending, titled("Pending working"));
    const published = await seed("published", {
      body: { title: { en: "Published live", uk: "Опубліковано" } },
    });
    const unpublished = await seed("unpublished", {
      body: { title: { en: "Unpublished revision" } },
    });
    await saveThrough(unpublished, titled("Unpublished working"));
    const untitled = await createDraft({ body: {}, governance: {} });

    const items = new Map((await list()).items.map((item) => [item.id, item]));
    expect(items.get(pending)?.contentState).toBe(
      "published_with_pending_changes",
    );
    expect(items.get(pending)?.title).toEqual({ en: "Pending working" });
    expect(items.get(published)?.title).toEqual({
      en: "Published live",
      uk: "Опубліковано",
    });
    expect(items.get(unpublished)?.contentState).toBe("unpublished");
    expect(items.get(unpublished)?.title).toEqual({
      en: "Unpublished working",
    });
    expect(items.get(untitled)?.contentState).toBe("draft");
    expect(items.get(untitled)).not.toHaveProperty("title");
  });

  it("names the Tier-1 fields the current content lacks in Ukrainian (story 18.2)", async () => {
    const doc = (text: string): RichText => ({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text }] }],
    });
    const both = (text: string) => ({ en: doc(text), uk: doc(text) });
    const complete: ProjectSave["body"] = {
      title: { en: "Complete", uk: "Повний" },
      summary: both("S"),
      role: both("R"),
      keyOutcomes: both("K"),
      constraints: { en: doc("Tier-2 in English only") },
      problem: both("P"),
    };
    const gaps: ProjectSave["body"] = {
      ...complete,
      summary: { en: doc("S") },
      problem: { en: doc("P") },
    };
    const save = (body: ProjectSave["body"]) => ({ body, governance: {} });
    const draft = await createDraft(save(gaps));
    const whole = await createDraft(save(complete));
    const empty = await createDraft(save({}));
    // Each pending row describes its Pending Changes, not its live revision.
    const nowComplete = await seed("published", { body: gaps });
    await saveThrough(nowComplete, save(complete));
    const nowMissing = await seed("published", { body: complete });
    await saveThrough(nowMissing, save(gaps));
    const published = await seed("published", { body: gaps });

    const response = await app.inject(PROJECTS);
    expect(response.body).not.toContain("Tier-2 in English only");
    const items = new Map(
      projectListSchema
        .parse(response.json())
        .items.map((item) => [item.id, item.missingUkrainian]),
    );
    expect(items.get(draft)).toEqual(["summary", "problem"]);
    expect(items.get(whole)).toEqual([]);
    expect(items.get(empty)).toEqual([
      "title",
      "summary",
      "role",
      "keyOutcomes",
    ]);
    expect(items.get(nowComplete)).toEqual([]);
    expect(items.get(nowMissing)).toEqual(["summary", "problem"]);
    expect(items.get(published)).toEqual(["summary", "problem"]);
  });

  it("sends exactly the contract's keys, each savedAt and state as a Read returns them", async () => {
    await createDraft({
      body: {
        title: { en: "Full draft" },
        technologies: ["TypeScript"],
        period: { start: { year: 2025, month: 1 } },
      },
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    await seed("published", { slug: "published-item" });
    await seed("published_with_pending_changes", { slug: "pending-item" });
    await seed("unpublished");
    await createDraft({ body: {}, governance: {} });

    const response = await app.inject(PROJECTS);
    const body = response.json() as { items: Record<string, unknown>[] };
    expect(Object.keys(body)).toEqual(["items"]);
    expect(body.items).toHaveLength(5);
    for (const item of projectListSchema.parse(body).items) {
      const raw = body.items.find((entry) => entry.id === item.id);
      expect(Object.keys(raw ?? {}).sort()).toEqual(
        item.title === undefined
          ? ["contentState", "id", "missingUkrainian", "savedAt"]
          : ["contentState", "id", "missingUkrainian", "savedAt", "title"],
      );
      const stored = projectItemSchema.parse((await read(item.id)).json());
      expect(item.savedAt).toBe(stored.savedAt);
      expect(item.contentState).toBe(stored.contentState);
      expect(item.title).toEqual(stored.body.title);
    }
  });

  it("answers 500 naming no content when one item has an unknown schema version", async () => {
    await createDraft(titled("Readable draft"));
    const broken = await seed("published_with_pending_changes", {
      body: { title: { en: "Unreadable item" } },
    });
    await query(
      migrator(),
      `UPDATE content_item
          SET working_schema_version = 99, edit_version = edit_version + 1
        WHERE id = $1`,
      [broken],
    );
    const response = await app.inject(PROJECTS);
    expect(response.statusCode).toBe(500);
    expect(response.body).toBe(problemBody("internal_error"));
    expect(response.body).not.toContain("Unreadable");
    expect(response.body).not.toContain("Readable draft");
  });
});

describe("production wiring", () => {
  it.each(["GET", "HEAD"] as const)(
    "answers %s /api/projects with 401 and no connection",
    async (method) => {
      await createDraft(titled("Hidden"));
      const production = await buildProductionApp({
        env: productionTestEnv(db.url(API_ROLE)),
        logStream: { write: () => undefined },
      });
      try {
        const connect = vi.spyOn(pg.Pool.prototype, "connect");
        const response = await production.inject({
          method,
          url: "/api/projects",
        });
        expect(response.statusCode).toBe(401);
        expect(response.body).toBe(
          method === "HEAD" ? "" : problemBody("unauthenticated"),
        );
        expect(connect).not.toHaveBeenCalled();
      } finally {
        await production.close();
      }
    },
  );
});
