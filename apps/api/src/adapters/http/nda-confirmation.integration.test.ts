// The NDA checklist at Publish on real PostgreSQL (story 16.1; AD-9, FR-35 to
// FR-37): Publish with a confirmation, the approval it writes, and what the
// export and the build's image route then let through. The refusals without a
// confirmation are in the Publish, Profile, export and media tests of the
// earlier stories. Each refusal is checked against everything Publish could
// write. Nothing here is real: every "Commercial" text is synthetic.
import {
  exportSchema,
  NDA_CHECKLIST,
  problemDocumentSchema,
  profileItemSchema,
  projectItemSchema,
  type NdaConfirmation,
  type ProfileSave,
  type ProjectGovernance,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import {
  afterAll,
  afterEach,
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
import { variantKey } from "#api/application/media.js";
import { seedMediaAsset, seedProject } from "#api/testing/lifecycle-seed.js";
import { MemoryMediaStore } from "#api/testing/media-store.js";
import type { SiteStub } from "#api/testing/site-stub.js";
import {
  buildTestApp,
  siteStubFor,
  TEST_EXPORT_CREDENTIAL,
} from "#api/testing/test-app.js";
import { problemBody } from "./problem.js";

const PROJECTS = "/__test/api/projects";
const PROFILE = "/__test/api/profile";
const ASSET = {
  assetId: "3d1f7a52-6c1d-4f7e-9a34-5d2c8e7f1a01",
  sha256: "ab".repeat(32),
  width: 640,
  height: 400,
  variantWidths: [320, 640],
};

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let stub: SiteStub;
let logs: string[] = [];
let store: MemoryMediaStore;

async function teardown(): Promise<void> {
  await app?.close();
  await database?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
}

// Each test gets its own database: the whole export is the subject.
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
  stub = siteStubFor(database);
  store = new MemoryMediaStore();
  logs = [];
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line: string) => void logs.push(line) },
    siteStub: stub,
    mediaStorage: store,
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(teardown);

async function sql<Row extends pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return (await query<Row>(db.admin(), text, values)).rows;
}

/** Everything a Publish could write, as text. */
async function snapshot(): Promise<unknown> {
  const [row] = await sql(
    `SELECT
       (SELECT array_agg(i::text ORDER BY i.id) FROM content_item i) AS items,
       (SELECT array_agg(r::text ORDER BY r.id) FROM published_revision r) AS revisions,
       (SELECT array_agg(n::text ORDER BY n.revision_id) FROM nda_confirmation n) AS approvals,
       (SELECT array_agg(s::text ORDER BY s.slug) FROM slug_registry s) AS slugs,
       (SELECT array_agg(c::text ORDER BY c::text) FROM content_reference c) AS refs,
       (SELECT array_agg(m::text ORDER BY m::text) FROM media_reference m) AS media,
       (SELECT array_agg(a::text ORDER BY a::text) FROM project_adr_number a) AS adrs,
       (SELECT s::text FROM site_state s) AS site`,
  );
  return row;
}

const approvals = () =>
  sql<{
    revision_id: string;
    checklist_version: number;
    confirmed_at: Date;
    published_at: Date;
    live: boolean;
  }>(
    `SELECT n.revision_id, n.checklist_version, n.confirmed_at, r.published_at,
            EXISTS (SELECT FROM content_item i WHERE i.live_revision_id = r.id) AS live
       FROM nda_confirmation n JOIN published_revision r ON r.id = n.revision_id
      ORDER BY n.revision_id`,
  );

const doc = (text: string): RichText => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const COMMERCIAL: ProjectGovernance = {
  evidenceLabel: "commercial",
  ndaSensitive: true,
};
const PERSONAL: ProjectGovernance = { evidenceLabel: "personal" };

function project(
  title: string,
  governance: ProjectGovernance = COMMERCIAL,
  body: Partial<ProjectSave["body"]> = {},
): ProjectSave {
  return {
    body: {
      title: { en: title },
      summary: { en: doc("Synthetic summary") },
      role: { en: doc("Synthetic role") },
      keyOutcomes: { en: doc("Synthetic outcomes") },
      ...body,
    },
    governance,
  };
}

const withImage = (text: string): RichText => ({
  type: "doc",
  content: [
    ...doc(text).content,
    {
      type: "image",
      attrs: {
        assetId: ASSET.assetId,
        alt: "A synthetic diagram",
        decorative: false,
        illustrative: false,
      },
    },
  ],
});

const ALL: NdaConfirmation = {
  checklistVersion: 1,
  confirmedItems: NDA_CHECKLIST.map(({ id }) => id),
};

interface Item {
  readonly id: string;
  readonly etag: string;
}

function send(
  method: "POST" | "PUT",
  url: string,
  etag?: string,
  body?: unknown,
): Promise<LightMyRequestResponse> {
  return app.inject({
    method,
    url,
    headers: {
      ...(etag === undefined ? {} : { "if-match": etag }),
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
    ...(body === undefined ? {} : { payload: JSON.stringify(body) }),
  });
}

async function draft(save: ProjectSave): Promise<Item> {
  const response = await send("POST", PROJECTS, undefined, save);
  expect(response.statusCode).toBe(201);
  const { id } = projectItemSchema.parse(response.json());
  return { id, etag: response.headers.etag as string };
}

async function resave({ id, etag }: Item, save: ProjectSave): Promise<Item> {
  const response = await send("PUT", `${PROJECTS}/${id}`, etag, save);
  expect(response.statusCode).toBe(200);
  return { id, etag: response.headers.etag as string };
}

const publish = ({ id, etag }: Item, ndaConfirmation?: unknown) =>
  send(
    "POST",
    `${PROJECTS}/${id}/publish`,
    etag,
    ndaConfirmation === undefined ? undefined : { ndaConfirmation },
  );

async function published(item: Item, confirmation?: unknown): Promise<Item> {
  const response = await publish(item, confirmation);
  expect(response.statusCode).toBe(200);
  return { id: item.id, etag: response.headers.etag as string };
}

const readItem = async (id: string) => {
  const response = await app.inject(`${PROJECTS}/${id}`);
  expect(response.statusCode).toBe(200);
  return projectItemSchema.parse(response.json());
};

const readExport = () =>
  app.inject({
    url: "/api/export",
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });

const readImage = () =>
  app.inject({
    url: `/api/export/media/${ASSET.assetId}/320`,
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });

const exportedTitles = async () => {
  const response = await readExport();
  expect(response.statusCode).toBe(200);
  return exportSchema
    .parse(response.json())
    .projects.map(({ locales }) => locales.en.title)
    .sort();
};

async function seedAsset(): Promise<void> {
  await seedMediaAsset(db.as(MIGRATOR_ROLE), ASSET);
  await store.put(
    variantKey({ id: ASSET.assetId, contentHash: ASSET.sha256 }, 320),
    Buffer.from("variant"),
  );
}

/** A refused Publish: the bare 409, and nothing written or dispatched. */
async function expectBlocked(item: Item, confirmation?: unknown) {
  const before = await snapshot();
  const dispatches = stub.dispatches;
  const response = await publish(item, confirmation);
  expect(response.statusCode).toBe(409);
  expect(response.body).toBe(problemBody("nda_publish_blocked"));
  expect(await snapshot()).toEqual(before);
  expect(stub.dispatches).toBe(dispatches);
}

describe("a confirmed Publish", () => {
  it("publishes a Commercial Project with a Case Study, an ADR and an image, with one approval of exactly that revision", async () => {
    await seedAsset();
    const item = await draft(
      project("Synthetic Commercial", COMMERCIAL, {
        role: { en: withImage("Synthetic role") },
        problem: { en: doc("Synthetic problem") },
        adrs: [
          {
            id: "7a6f9b63-8d2e-4a4f-8b2c-3d4e5f6a7b8c",
            title: { en: "A synthetic decision" },
            date: "2026-12-01",
            context: { en: doc("Context") },
            decision: { en: doc("Decision") },
            alternatives: { en: doc("Alternatives") },
            consequences: { en: doc("Consequences") },
          },
        ],
      }),
    );
    expect((await readItem(item.id)).nda).toEqual({
      review: "content",
      confirmedAt: null,
    });
    const [{ before }] = await sql<{ before: Date }>(
      "SELECT clock_timestamp() AS before",
    );
    const response = await publish(item, ALL);
    expect(response.statusCode).toBe(200);
    expect(stub.dispatches).toBe(1);

    const [approval, ...others] = await approvals();
    expect(others).toEqual([]);
    expect(approval).toMatchObject({ checklist_version: 1, live: true });
    // The database's clock, inside the same transaction as the revision.
    expect(approval.confirmed_at.getTime()).toBeGreaterThanOrEqual(
      before.getTime(),
    );
    expect(approval.confirmed_at.getTime()).toBeGreaterThanOrEqual(
      approval.published_at.getTime(),
    );
    expect(projectItemSchema.parse(response.json()).nda).toEqual({
      review: "content",
      confirmedAt: approval.confirmed_at.toISOString(),
    });

    const exported = await readExport();
    expect(exported.statusCode).toBe(200);
    const [model] = exportSchema.parse(exported.json()).projects;
    expect(model.locales.en.title).toBe("Synthetic Commercial");
    expect(model.media).toHaveLength(1);
    expect(model.locales.en.adrs).toHaveLength(1);
    // The mark, the approval and its time stay Owner-only.
    for (const value of [
      "nda",
      "checklist",
      "confirm",
      approval.confirmed_at.toISOString(),
    ]) {
      expect(exported.body.toLowerCase()).not.toContain(value.toLowerCase());
    }
    const image = await readImage();
    expect(image.statusCode).toBe(200);
    expect(image.body).toBe("variant");
    expect(logs.join("")).not.toContain("confirmedItems");
  });

  it("publishes a Personal Project marked NDA-sensitive the same way", async () => {
    const item = await draft(
      project("Marked", { evidenceLabel: "personal", ndaSensitive: true }),
    );
    await expectBlocked(item);
    await published(item, ALL);
    expect(await approvals()).toHaveLength(1);
    expect(await exportedTitles()).toEqual(["Marked"]);
  });

  it("ordinary Personal content needs none and records none, also when one is sent", async () => {
    const plain = await draft(project("Plain", PERSONAL));
    expect((await readItem(plain.id)).nda.review).toBe("none");
    await published(plain);
    const sent = await draft(project("Sent anyway", PERSONAL));
    await published(sent, ALL);
    expect(await approvals()).toEqual([]);
  });

  it("two at once: one revision with one approval, the other is stale", async () => {
    const item = await draft(project("Twice"));
    const responses = await Promise.all([
      publish(item, ALL),
      publish(item, ALL),
    ]);
    expect(responses.map(({ statusCode }) => statusCode).sort()).toEqual([
      200, 412,
    ]);
    expect(await approvals()).toHaveLength(1);
    const [{ count }] = await sql<{ count: number }>(
      "SELECT count(*)::int AS count FROM published_revision WHERE item_id = $1",
      [item.id],
    );
    expect(count).toBe(1);
  });
});

describe("a refused Publish changes nothing", () => {
  const ids = [...ALL.confirmedItems];

  it.each<[string, unknown]>([
    ["no confirmation", undefined],
    ["seven of eight", { ...ALL, confirmedItems: ids.slice(0, 7) }],
    [
      "an unknown item in place of one",
      { ...ALL, confirmedItems: [...ids.slice(0, 7), "other"] },
    ],
    [
      "one item twice",
      { ...ALL, confirmedItems: [...ids.slice(0, 7), ids[0]] },
    ],
    ["another checklist version", { ...ALL, checklistVersion: 2 }],
  ])("409 with %s", async (_name, confirmation) => {
    await expectBlocked(await draft(project("Refused")), confirmation);
  });

  it.each<[string, unknown]>([
    ["JSON null", null],
    ["a flag in place of a confirmation", { ndaConfirmation: true }],
    [
      "a confirmation without items",
      { ndaConfirmation: { checklistVersion: 1 } },
    ],
    ["another key", { ndaConfirmation: ALL, force: true }],
  ])("422 before any connection for %s", async (_name, body) => {
    const item = await draft(project("Malformed"));
    const before = await snapshot();
    const connect = vi.spyOn(pg.Pool.prototype, "connect");
    for (const url of [
      `${PROJECTS}/${item.id}/publish`,
      `${PROFILE}/publish`,
    ]) {
      const response = await send("POST", url, item.etag, body);
      expect(problemDocumentSchema.parse(response.json()).code).toBe(
        "validation_failed",
      );
    }
    expect(connect).not.toHaveBeenCalled();
    vi.restoreAllMocks();
    expect(await snapshot()).toEqual(before);
  });

  it("412 when the item was saved after the review, however complete the checklist", async () => {
    const reviewed = await draft(project("Reviewed"));
    const newer = await resave(reviewed, project("Not reviewed"));
    const before = await snapshot();
    const response = await publish(reviewed, ALL);
    expect(response.json()).toMatchObject({
      code: "precondition_failed",
      reason: "saved_elsewhere",
    });
    expect(await snapshot()).toEqual(before);
    await published(newer, ALL);
  });

  it("422 before the checklist for content that is not ready", async () => {
    const item = await draft({ body: {}, governance: COMMERCIAL });
    const response = await publish(item, ALL);
    expect(response.statusCode).toBe(422);
    expect(response.json().code).toBe("validation_failed");
    expect(await approvals()).toEqual([]);
  });

  it("an error after the approval is written leaves neither the revision nor the approval", async () => {
    const item = await draft(project("Rolled back"));
    // Test-only: refuses the write that follows the approval.
    await sql(
      `CREATE FUNCTION test_fails() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN
         IF NOT EXISTS (SELECT FROM nda_confirmation) THEN
           RAISE EXCEPTION 'the approval must be written by now';
         END IF;
         RAISE EXCEPTION 'test-forced failure' USING ERRCODE = 'PF161';
       END $$`,
    );
    await sql(
      `CREATE TRIGGER test_fails BEFORE UPDATE OF content_version ON site_state
         FOR EACH ROW EXECUTE FUNCTION test_fails()`,
    );
    const before = await snapshot();
    const response = await publish(item, ALL);
    expect(response.statusCode).toBe(500);
    // The log keeps an error's code, never its text: ours, so it was there.
    expect(logs.join("")).toContain('"code":"PF161"');
    expect(await snapshot()).toEqual(before);
    expect(stub.dispatches).toBe(0);
  });
});

describe("the previous version counts (FR-35, D1)", () => {
  it("relabelling as Personal needs one more review, the Publish after it none", async () => {
    let item = await published(await draft(project("Commercial")), ALL);
    item = await resave(item, project("Now Personal", PERSONAL));
    expect((await readItem(item.id)).nda).toMatchObject({
      review: "previous_version",
      confirmedAt: expect.any(String),
    });
    await expectBlocked(item);
    item = await published(item, ALL);
    expect(await approvals()).toHaveLength(2);
    expect(await exportedTitles()).toEqual(["Now Personal"]);

    item = await resave(item, project("Still Personal", PERSONAL));
    expect((await readItem(item.id)).nda.review).toBe("none");
    await published(item);
    expect(await approvals()).toHaveLength(2);
    // The live revision has no approval: it needed none.
    expect((await readItem(item.id)).nda).toEqual({
      review: "none",
      confirmedAt: null,
    });
  });

  it("also after an Unpublish, with no live version", async () => {
    const item = await published(await draft(project("Withdrawn")), ALL);
    const withdrawn = await send(
      "POST",
      `${PROJECTS}/${item.id}/unpublish`,
      item.etag,
    );
    expect(withdrawn.statusCode).toBe(200);
    const unpublished = await resave(
      { id: item.id, etag: withdrawn.headers.etag as string },
      project("Withdrawn", PERSONAL),
    );
    expect(await readItem(item.id)).toMatchObject({
      contentState: "unpublished",
      nda: { review: "previous_version", confirmedAt: null },
    });
    await expectBlocked(unpublished);
    await published(unpublished, ALL);
  });
});

describe("what cannot be verified is never settled by the checklist", () => {
  /** A live revision seeded out of band, with this approval if any. */
  async function live(
    governance: unknown,
    {
      approval,
      snapshot: stored,
    }: { approval?: number; snapshot?: boolean } = {},
  ): Promise<Item> {
    await seedAsset();
    const body = project("Out of band", PERSONAL, {
      role: { en: withImage("Synthetic role") },
    }).body;
    const seeded = await seedProject(db.as(MIGRATOR_ROLE), "published", {
      body,
      governance: governance as ProjectGovernance,
    });
    let revisionId = seeded.revisionId;
    if (stored !== undefined) {
      const [row] = await sql<{ id: string }>(
        `INSERT INTO published_revision
           (item_id, revision_no, schema_version, body, governance,
            available_locales, nda_effective_sensitive, slug)
         SELECT item_id, 2, schema_version, body, governance, available_locales, $2, slug
           FROM published_revision WHERE item_id = $1 RETURNING id`,
        [seeded.id, stored],
      );
      revisionId = row.id;
      await sql(
        `UPDATE content_item SET live_revision_id = $2, edit_version = edit_version + 1 WHERE id = $1`,
        [seeded.id, revisionId],
      );
    }
    if (approval !== undefined) {
      await sql(
        "INSERT INTO nda_confirmation (revision_id, checklist_version) VALUES ($1, $2)",
        [revisionId, approval],
      );
    }
    const read = await app.inject(`${PROJECTS}/${seeded.id}`);
    return { id: seeded.id, etag: read.headers.etag as string };
  }

  it("a sensitive live revision with a valid approval is let through (the control)", async () => {
    await live(COMMERCIAL, { approval: 1 });
    expect((await readExport()).statusCode).toBe(200);
    expect((await readImage()).statusCode).toBe(200);
  });

  it.each<[string, Parameters<typeof live>]>([
    ["no approval", [COMMERCIAL]],
    [
      "an approval of an unknown checklist version",
      [COMMERCIAL, { approval: 2 }],
    ],
    [
      "an approval, but a snapshot that says not sensitive",
      [COMMERCIAL, { approval: 1, snapshot: false }],
    ],
    [
      "an approval, but governance that is not sensitive",
      [PERSONAL, { approval: 1, snapshot: true }],
    ],
    [
      "an approval, but an unknown label",
      [{ evidenceLabel: "client", ndaSensitive: true }, { approval: 1 }],
    ],
    [
      "an approval, but Commercial without the mark",
      [{ evidenceLabel: "commercial" }, { approval: 1 }],
    ],
    [
      "an approval, but a stray key",
      [{ ...COMMERCIAL, employer: "x" }, { approval: 1 }],
    ],
  ])(
    "a live revision with %s: export 500, image 404, Publish 409 with all eight",
    async (_name, args) => {
      const item = await live(...args);
      expect((await readExport()).statusCode).toBe(500);
      expect((await readImage()).statusCode).toBe(404);
      for (const governance of [PERSONAL, COMMERCIAL]) {
        const read = await app.inject(`${PROJECTS}/${item.id}`);
        const pending = await resave(
          { id: item.id, etag: read.headers.etag as string },
          project("Repair attempt", governance),
        );
        expect((await readItem(item.id)).nda).toEqual({
          review: "unverifiable",
          confirmedAt: null,
        });
        await expectBlocked(pending, ALL);
      }
    },
  );

  it("a last published revision that is not live blocks Publish too", async () => {
    const item = await published(await draft(project("Live", PERSONAL)));
    await sql(
      `INSERT INTO published_revision
         (item_id, revision_no, schema_version, body, governance,
          available_locales, nda_effective_sensitive, slug)
       SELECT item_id, 2, 99, body, governance, available_locales, false, slug
         FROM published_revision WHERE item_id = $1`,
      [item.id],
    );
    const pending = await resave(item, project("Next", PERSONAL));
    await expectBlocked(pending, ALL);
    // The live one is fine, so the site keeps building.
    expect(await exportedTitles()).toEqual(["Live"]);
  });

  it("an image is judged by each item that places it", async () => {
    const blocked = await live(COMMERCIAL);
    const other = await draft(
      project("Other", PERSONAL, { summary: { en: withImage("Summary") } }),
    );
    expect((await readImage()).statusCode).toBe(404);
    await published(other);
    expect((await readImage()).statusCode).toBe(200);
    // Which says nothing about the blocked item.
    expect((await readExport()).statusCode).toBe(500);
    expect((await readItem(blocked.id)).nda.review).toBe("unverifiable");
  });
});

describe("an approval lasts as long as its revision", () => {
  it("a Save, a Discard, a Publish of another item and a restore leave the approved live version exported", async () => {
    await seedAsset();
    let item = await published(
      await draft(
        project("Approved", COMMERCIAL, {
          role: { en: withImage("Synthetic role") },
        }),
      ),
      ALL,
    );
    const [approved] = await approvals();
    const unchanged = async (titles = ["Approved"]) => {
      expect(await exportedTitles()).toEqual(titles);
      expect((await readImage()).statusCode).toBe(200);
      expect(await approvals()).toEqual([approved]);
      expect((await readItem(item.id)).nda.confirmedAt).toBe(
        approved.confirmed_at.toISOString(),
      );
    };
    await unchanged();
    item = await resave(item, project("Draft of it"));
    await unchanged();
    const discarded = await send(
      "POST",
      `${PROJECTS}/${item.id}/discard`,
      item.etag,
    );
    expect(discarded.statusCode).toBe(200);
    item = { ...item, etag: discarded.headers.etag as string };
    await unchanged();
    await published(await draft(project("Other", PERSONAL)));
    await unchanged(["Approved", "Other"]);

    // As `post-restore` does: every ETag from before is another epoch's.
    item = await resave(item, project("Reviewed before the restore"));
    await sql(
      "UPDATE site_state SET db_epoch = gen_random_uuid(), content_version = content_version + 5",
    );
    const before = await snapshot();
    const response = await publish(item, ALL);
    expect(response.json()).toMatchObject({
      code: "precondition_failed",
      reason: "restored",
    });
    expect(await snapshot()).toEqual(before);
    await unchanged(["Approved", "Other"]);
  });

  it("a new version needs its own", async () => {
    let item = await published(await draft(project("One")), ALL);
    item = await resave(item, project("Two"));
    expect((await readItem(item.id)).nda.review).toBe("content");
    await expectBlocked(item);
    await published(item, ALL);
    const rows = await approvals();
    expect(rows.map(({ live }) => live)).toEqual([false, true]);
  });
});

describe("the Profile", () => {
  const ENTRY_ID = "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b";

  it("one marked Experience entry needs the checklist for the whole Profile", async () => {
    const read = await app.inject(PROFILE);
    const { body } = profileItemSchema.parse(read.json());
    const save = (ndaSensitive: boolean): ProfileSave => ({
      body: {
        ...body,
        experience: [
          {
            id: ENTRY_ID,
            roleTitle: { en: "Synthetic Engineer", uk: "Інженер" },
            period: { start: { year: 2020, month: 1 } },
            summary: { en: doc("Built."), uk: doc("Будував.") },
            employerDisclosure: "named",
            employerName: "Synthetic Works",
          },
        ],
      },
      governance: { experience: { [ENTRY_ID]: { ndaSensitive } } },
    });
    const saveIt = async (etag: string, marked: boolean) => {
      const response = await send("PUT", PROFILE, etag, save(marked));
      expect(response.statusCode).toBe(200);
      return {
        etag: response.headers.etag as string,
        nda: profileItemSchema.parse(response.json()).nda,
      };
    };
    const marked = await saveIt(read.headers.etag as string, true);
    expect(marked.nda.review).toBe("content");
    const before = await snapshot();
    const refused = await send("POST", `${PROFILE}/publish`, marked.etag);
    expect(refused.statusCode).toBe(409);
    expect(await snapshot()).toEqual(before);

    const response = await send("POST", `${PROFILE}/publish`, marked.etag, {
      ndaConfirmation: ALL,
    });
    expect(response.statusCode).toBe(200);
    const [approval] = await approvals();
    expect(profileItemSchema.parse(response.json()).nda).toEqual({
      review: "content",
      confirmedAt: approval.confirmed_at.toISOString(),
    });
    const exported = await readExport();
    expect(exported.statusCode).toBe(200);
    expect(
      exportSchema.parse(exported.json()).profile.locales.en.experience,
    ).toHaveLength(1);
    expect(exported.body).not.toContain("ndaSensitive");

    // Clearing the mark is a change that is reviewed too.
    const cleared = await saveIt(response.headers.etag as string, false);
    expect(cleared.nda.review).toBe("previous_version");
  });
});

describe("the approvals table (0015)", () => {
  it("portfolio_api adds an approval and can neither date, change nor delete one", async () => {
    await published(await draft(project("Granted")), ALL);
    const [{ revision_id }] = await approvals();
    const api = db.as(API_ROLE);
    for (const statement of [
      "UPDATE nda_confirmation SET checklist_version = 2",
      "UPDATE nda_confirmation SET confirmed_at = now()",
      "DELETE FROM nda_confirmation",
      "TRUNCATE nda_confirmation",
      `INSERT INTO nda_confirmation (revision_id, checklist_version, confirmed_at)
       VALUES (${revision_id}, 1, now())`,
    ]) {
      await expect(query(api, statement), statement).rejects.toMatchObject({
        code: "42501",
      });
    }
    // One per revision, for an existing revision only.
    await expect(
      query(
        api,
        "INSERT INTO nda_confirmation (revision_id, checklist_version) VALUES ($1, 1)",
        [revision_id],
      ),
    ).rejects.toMatchObject({ code: "23505" });
    await expect(
      query(
        api,
        "INSERT INTO nda_confirmation (revision_id, checklist_version) VALUES (999999, 1)",
      ),
    ).rejects.toMatchObject({ code: "23503" });
  });

  it("an approval goes with its item, and only with it", async () => {
    const item = await published(await draft(project("Deleted")), ALL);
    await sql("DELETE FROM media_reference WHERE source_item_id = $1", [
      item.id,
    ]);
    // Withdrawn first: nothing can delete a live item (0016).
    await sql(
      `UPDATE content_item SET live_revision_id = NULL,
              working_body = '{}', working_governance = '{}',
              working_schema_version = 1, working_saved_at = now(),
              edit_version = edit_version + 1
        WHERE id = $1`,
      [item.id],
    );
    await sql("DELETE FROM content_item WHERE id = $1", [item.id]);
    expect(await approvals()).toEqual([]);
  });
});
