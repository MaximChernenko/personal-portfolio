// The Profile's featured Projects on real PostgreSQL (story 14.3; AD-5,
// AD-7, RI-1, FR-24): `content_reference` after each operation of the plan's
// "Reference lifecycle" (Save, Discard, Publish, a refusal), the 422s only
// the database can decide, one race against a Project that stops being live,
// and one HTTP-to-database path each for the export and Profile Preview, with
// marker text in a Draft and in a Working Copy that must reach neither. The
// shared row lock and ETag machinery is covered by the Project suites, the
// rules on the list itself by the contracts' unit tests.
import {
  exportSchema,
  FEATURED_NOT_PUBLISHED_MESSAGE,
  FEATURED_UNKNOWN_MESSAGE,
  problemDocumentSchema,
  profileItemSchema,
  profilePreviewSchema,
  type ProfileSave,
  type ProjectSave,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import { migrate, MIGRATOR_ROLE } from "#api/adapters/db/migrator.js";
import {
  ADMIN_ROLE,
  API_ROLE,
  createTestDatabase,
  migrationsWith,
  query,
  removeDir,
  type TestDatabase,
} from "#api/adapters/db/test-harness.js";
import { createOwner } from "#api/cli/owner-admin.js";
import { seedProject, type SeededState } from "#api/testing/lifecycle-seed.js";
import {
  adminHandle,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerSessionWithCode,
  printedUri,
  recordedEnrolmentCode,
  ScriptedIo,
  unusedCode,
  type AdminHandle,
} from "#api/testing/owner-fixture.js";
import { buildTestApp, TEST_EXPORT_CREDENTIAL } from "#api/testing/test-app.js";

const PROFILE = "/__test/api/profile";
const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let admin: AdminHandle | undefined;
let logs: string[] = [];

async function teardown(): Promise<void> {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
}

// Each test gets its own database: the Singleton's state is the subject.
beforeEach(async () => {
  await teardown();
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  database = createDatabase(db.url(API_ROLE));
  logs = [];
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line: string) => void logs.push(line) },
  });
  admin = undefined;
});

afterAll(teardown);

async function sql<Row extends pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return (await query<Row>(db.admin(), text, values)).rows;
}

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    { type: "paragraph" as const, content: [{ type: "text" as const, text }] },
  ],
});

/** A Personal Project that passes the publish tier, in English. */
const ready = (title: string): ProjectSave => ({
  body: {
    title: { en: title },
    summary: { en: doc(`${title} summary`) },
    role: { en: doc(`${title} role`) },
    keyOutcomes: { en: doc(`${title} outcomes`) },
  },
  governance: { evidenceLabel: "personal" },
});

/** A seeded Project; its slug is its lower-case title. */
async function project(title: string, state: SeededState = "published") {
  const { id } = await seedProject(db.as(MIGRATOR_ROLE), state, {
    ...ready(title),
    slug: title.toLowerCase(),
  });
  return id;
}

/** A Draft Project through the API. */
async function draft(title: string): Promise<string> {
  const created = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(ready(title)),
  });
  expect(created.statusCode).toBe(201);
  return (created.json() as { id: string }).id;
}

const profileContent = (featured: readonly string[]): ProfileSave => ({
  body: {
    name: { en: "Synthetic Owner" },
    professionalTitle: { en: "Synthetic Engineer" },
    introduction: { en: ["One paragraph."] },
    ...(featured.length === 0 ? {} : { featuredProjects: [...featured] }),
  },
  governance: {},
});

async function etag(url = PROFILE): Promise<string> {
  const response = await app.inject({ url });
  expect(response.statusCode).toBe(200);
  return response.headers.etag as string;
}

async function put(
  url: string,
  content: ProfileSave | ProjectSave,
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "PUT",
    url,
    headers: { ...JSON_HEADERS, "if-match": await etag(url) },
    payload: JSON.stringify(content),
  });
}

const save = (...featured: string[]) => put(PROFILE, profileContent(featured));

async function post(action: "publish" | "discard", url = PROFILE) {
  return app.inject({
    method: "POST",
    url: `${url}/${action}`,
    headers: { "if-match": await etag(url) },
  });
}

async function ok(response: Promise<LightMyRequestResponse>) {
  const answer = await response;
  expect(answer.statusCode, answer.body).toBe(200);
  return answer;
}

/** Saves and publishes the Profile featuring these Projects. */
async function publishFeaturing(...ids: string[]): Promise<void> {
  await ok(save(...ids));
  await ok(post("publish"));
}

/** Both slots' target ids, ascending. */
async function slots(): Promise<{ working: string[]; live: string[] }> {
  const rows = await sql<{ slot: "working" | "live"; target: string }>(
    `SELECT slot, target_item_id AS target
       FROM content_reference r JOIN content_item i ON i.id = r.source_item_id
      WHERE i.type = 'profile' ORDER BY target_item_id`,
  );
  const of = (slot: string) =>
    rows.filter((row) => row.slot === slot).map((row) => row.target);
  return { working: of("working"), live: of("live") };
}

/** Everything a refused write must leave as it was, as text. */
async function everything(): Promise<unknown> {
  const [row] = await sql(
    `SELECT
       (SELECT array_agg(i::text ORDER BY i.id) FROM content_item i) AS items,
       (SELECT array_agg(r::text ORDER BY r.id) FROM published_revision r) AS revisions,
       (SELECT array_agg(c::text ORDER BY c::text) FROM content_reference c) AS refs,
       (SELECT array_agg(s::text) FROM site_state s) AS site`,
  );
  return row;
}

const featuredIn = (response: LightMyRequestResponse) =>
  profileItemSchema.parse(response.json()).body.featuredProjects;

function errorsOf(response: LightMyRequestResponse) {
  expect(response.statusCode).toBe(422);
  return (response.json() as { errors: unknown }).errors;
}

const readExport = () =>
  app.inject({
    url: "/api/export",
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });

async function featuredSlugs(): Promise<string[]> {
  const response = await ok(readExport());
  return exportSchema.parse(response.json()).featured;
}

let session = "";
async function preview(): Promise<LightMyRequestResponse> {
  if (admin === undefined) {
    admin = adminHandle(db.url(ADMIN_ROLE));
    const used = new Set<string>();
    const io = new ScriptedIo(
      [OWNER_PASSWORD, OWNER_PASSWORD],
      [recordedEnrolmentCode(used)],
    );
    await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
    session = await ownerSessionWithCode(
      app,
      unusedCode(printedUri(io.output), used),
    );
  }
  return app.inject({
    url: "/api/profile/preview",
    headers: { cookie: session },
  });
}

/** A stand-in for 12.1's Unpublish: it locks the Project, never the Profile. */
async function unpublishing(id: string): Promise<pg.Client> {
  const client = new pg.Client(db.as(MIGRATOR_ROLE));
  client.on("error", () => undefined);
  await client.connect();
  await client.query("BEGIN");
  await client.query("SELECT 1 FROM content_item WHERE id = $1 FOR UPDATE", [
    id,
  ]);
  await client.query(
    `UPDATE content_item i
        SET live_revision_id = NULL, working_body = r.body,
            working_governance = r.governance,
            working_schema_version = r.schema_version,
            working_saved_at = statement_timestamp(),
            edit_version = i.edit_version + 1
       FROM published_revision r
      WHERE i.id = $1 AND r.id = i.live_revision_id`,
    [id],
  );
  return client;
}

describe("the reference lifecycle", () => {
  it("Save rebuilds the working slot only; Publish moves the selection to the live one", async () => {
    const [a, b, c] = [
      await project("A"),
      await project("B"),
      await project("C"),
    ];
    // Owner's order, not id order: the body keeps it, the rows are a set.
    expect(featuredIn(await ok(save(b, a)))).toEqual([b, a]);
    expect(await slots()).toEqual({ working: [a, b], live: [] });
    expect(await featuredSlugs()).toEqual([]);

    expect(featuredIn(await ok(post("publish")))).toEqual([b, a]);
    expect(await slots()).toEqual({ working: [], live: [a, b] });
    expect(await featuredSlugs()).toEqual(["b", "a"]);

    // The draft drops A: A stays published, and so does its live row.
    await ok(save(b, c));
    expect(await slots()).toEqual({ working: [b, c], live: [a, b] });
    expect(await featuredSlugs()).toEqual(["b", "a"]);
    await ok(save(c));
    expect(await slots()).toEqual({ working: [c], live: [a, b] });

    await ok(post("publish"));
    expect(await slots()).toEqual({ working: [], live: [c] });
    expect(await featuredSlugs()).toEqual(["c"]);
  });

  it("Discard empties the working slot and brings the live selection back", async () => {
    const [a, b] = [await project("A"), await project("B")];
    await publishFeaturing(a);
    await ok(save(b));
    expect(featuredIn(await ok(post("discard")))).toEqual([a]);
    expect(await slots()).toEqual({ working: [], live: [a] });
    expect(await featuredSlugs()).toEqual(["a"]);
  });

  it("removing the last Project and publishing empties both slots and restores the body without the key", async () => {
    const a = await project("A");
    await publishFeaturing(a);
    await ok(save());
    expect(await slots()).toEqual({ working: [], live: [a] });
    const published = await ok(post("publish"));
    expect(published.json().body).not.toHaveProperty("featuredProjects");
    expect(await slots()).toEqual({ working: [], live: [] });
    expect(await featuredSlugs()).toEqual([]);
  });

  it("a referenced Project cannot be deleted, from either slot", async () => {
    const [a, b] = [await project("A"), await project("B", "unpublished")];
    // B only in the draft; A withdrawn out of band: a live item's Delete is
    // refused before its references are (0016).
    await publishFeaturing(a);
    await ok(save(b));
    const client = await unpublishing(a);
    await client.query("COMMIT");
    await client.end();
    for (const id of [a, b]) {
      await expect(
        query(db.as(MIGRATOR_ROLE), "DELETE FROM content_item WHERE id = $1", [
          id,
        ]),
      ).rejects.toMatchObject({
        constraint: "content_reference_target_item_id_fkey",
      });
    }
  });
});

describe("refusals change nothing", () => {
  it("Save: 422 on each entry that names no Project, the Profile itself included", async () => {
    const [a, b] = [await project("A"), await project("B")];
    await publishFeaturing(a);
    await ok(save(b));
    const [{ id: profile }] = await sql<{ id: string }>(
      "SELECT id FROM content_item WHERE type = 'profile'",
    );
    const before = await everything();
    expect(errorsOf(await save("999999", a, profile))).toEqual([
      {
        path: ["body", "featuredProjects", 0],
        message: FEATURED_UNKNOWN_MESSAGE,
      },
      {
        path: ["body", "featuredProjects", 2],
        message: FEATURED_UNKNOWN_MESSAGE,
      },
    ]);
    expect(await everything()).toEqual(before);
  });

  it("Publish: 422 on a Draft and an Unpublished Project, which Save accepts; a Project with Pending Changes is live", async () => {
    const live = await project("Live");
    const unpublished = await project("Unpublished", "unpublished");
    const pending = await project("Pending", "published_with_pending_changes");
    const never = await draft("Never");
    await publishFeaturing(live);
    await ok(save(unpublished, pending, never));
    const before = await everything();
    expect(errorsOf(await post("publish"))).toEqual([
      {
        path: ["body", "featuredProjects", 0],
        message: FEATURED_NOT_PUBLISHED_MESSAGE,
      },
      {
        path: ["body", "featuredProjects", 2],
        message: FEATURED_NOT_PUBLISHED_MESSAGE,
      },
    ]);
    expect(await everything()).toEqual(before);
    expect(await featuredSlugs()).toEqual(["live"]);
  });
});

describe("a Project that stops being live during a Profile Publish", () => {
  /** Waits until one API session waits for a lock. */
  async function lockWaiter(): Promise<void> {
    const deadline = Date.now() + 5_000;
    for (;;) {
      const [row] = await sql<{ waiting: number }>(
        `SELECT count(*)::int AS waiting FROM pg_stat_activity
          WHERE datname = current_database() AND usename = $1
            AND wait_event_type = 'Lock'`,
        [API_ROLE],
      );
      if (row.waiting >= 1) return;
      if (Date.now() > deadline) throw new Error("Publish waits for no lock");
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  it("Publish waits for it, then refuses on what it committed: 422", async () => {
    const [a, b] = [await project("A"), await project("B")];
    await ok(save(a, b));
    const other = await unpublishing(b);
    try {
      const publishing = post("publish");
      await lockWaiter();
      await other.query("COMMIT");
      expect(errorsOf(await publishing)).toEqual([
        {
          path: ["body", "featuredProjects", 1],
          message: FEATURED_NOT_PUBLISHED_MESSAGE,
        },
      ]);
    } finally {
      await other.end();
    }
    expect(await slots()).toEqual({ working: [a, b], live: [] });
  });

  it("503 lock_timeout when it does not end in time, with both slots as they were", async () => {
    const [a, b] = [await project("A"), await project("B")];
    await publishFeaturing(a);
    await ok(save(b));
    const before = await everything();
    const other = await unpublishing(b);
    try {
      const refused = await post("publish");
      expect(refused.statusCode).toBe(503);
      expect(problemDocumentSchema.parse(refused.json()).code).toBe(
        "lock_timeout",
      );
      await other.query("ROLLBACK");
    } finally {
      await other.end();
    }
    expect(await everything()).toEqual(before);
  });
});

describe("the export and Profile Preview", () => {
  const DRAFT_MARKER = "Draft-only-marker";
  const PENDING_MARKER = "Pending-only-marker";

  it("show a featured Project's published revision, never a Draft or a Working Copy, and never an id", async () => {
    const first = await project("First");
    const second = await project("Second");
    await draft(DRAFT_MARKER);
    await publishFeaturing(second, first);
    // Second gets Pending Changes; the Profile is saved again for Preview.
    await ok(put(`${PROJECTS}/${second}`, ready(PENDING_MARKER)));
    await ok(save(second, first));

    const exported = await ok(readExport());
    const previewed = await ok(preview());
    const result = profilePreviewSchema.parse(previewed.json()).result;
    expect(result.status).toBe("ready");
    if (result.status !== "ready") return;
    const site = exportSchema.parse(exported.json());
    expect(site.featured).toEqual(["second", "first"]);
    // Preview's models are the export's, in the same order.
    expect(result.featured).toEqual(
      site.featured.map((slug) => site.projects.find((p) => p.slug === slug)),
    );
    expect(result.featured[0]?.locales.en.title).toBe("Second");
    for (const body of [exported.body, previewed.body]) {
      expect(body).not.toContain(DRAFT_MARKER);
      expect(body).not.toContain(PENDING_MARKER);
      expect(body).not.toContain("featuredProjects");
      expect(body).not.toMatch(/item_?id/i);
    }

    // A new version of the Project shows without a Profile Publish.
    await ok(post("publish", `${PROJECTS}/${second}`));
    const next = exportSchema.parse((await ok(readExport())).json());
    expect(next.featured).toEqual(["second", "first"]);
    expect(
      next.projects.find((p) => p.slug === "second")?.locales.en.title,
    ).toBe(PENDING_MARKER);
  });

  it("Preview is unavailable as a whole for a selection Publish would refuse", async () => {
    const live = await project("Live");
    await ok(save(live, await draft(DRAFT_MARKER)));
    const response = await ok(preview());
    expect(profilePreviewSchema.parse(response.json()).result).toEqual({
      status: "unavailable",
      reason: "featured_not_published",
    });
    expect(response.body).not.toContain(DRAFT_MARKER);
  });

  it("a dangling live reference fails the export: 500, logging ids only", async () => {
    const [a, b] = [await project("Alpha-marker"), await project("B")];
    await publishFeaturing(a, b);
    // Out of band: nothing in the product can do this before 12.1.
    const other = await unpublishing(a);
    await other.query("COMMIT");
    await other.end();
    logs.length = 0;
    const refused = await readExport();
    expect(refused.statusCode).toBe(500);
    expect(problemDocumentSchema.parse(refused.json()).code).toBe(
      "internal_error",
    );
    const failures = logs
      .map((line) => JSON.parse(line) as { exportFailure?: unknown })
      .flatMap(({ exportFailure }) => exportFailure ?? []);
    expect(failures).toEqual([
      {
        reason: "featured_project_missing",
        itemId: expect.stringMatching(/^\d+$/),
        revisionId: expect.stringMatching(/^\d+$/),
        targetItemId: a,
      },
    ]);
    expect(logs.join("\n")).not.toContain("Alpha-marker");
  });
});
