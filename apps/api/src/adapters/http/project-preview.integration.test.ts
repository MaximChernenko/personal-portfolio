// Project Preview over HTTP on real PostgreSQL (story 8.8; AD-13, AD-15,
// AD-24, 8.7 Owner D1 and D2). Preview is reachable only as `owner` (the test
// root has no public twin), so every request here carries a real Owner
// session with its MFA stamp, or proves the refusal without one. Items are
// created and saved through the test root's public Project routes and seeded
// in later states through `seedProject`.
import {
  type ProjectSave,
  projectItemSchema,
  projectPreviewSchema,
  slugify,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
import { seedProject } from "#api/testing/lifecycle-seed.js";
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
import {
  buildTestApp,
  TEST_PUBLIC_SITE_ORIGIN,
} from "#api/testing/test-app.js";
import { problemBody } from "./problem.js";

const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };
const MARKER = "previewLeakMarker";

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let admin: AdminHandle;
let session: string;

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
    logStream: { write: () => undefined },
  });
  admin = adminHandle(db.url(ADMIN_ROLE));
  // The enrolment claims its code; sign in with one it did not use.
  const used = new Set<string>();
  const io = new ScriptedIo(
    [OWNER_PASSWORD, OWNER_PASSWORD],
    [recordedEnrolmentCode(used)],
  );
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  const uri = printedUri(io.output);
  session = await ownerSessionWithCode(app, unusedCode(uri, used));
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

function doc(text: string) {
  return {
    type: "doc" as const,
    content: [
      {
        type: "paragraph" as const,
        content: [{ type: "text" as const, text }],
      },
    ],
  };
}

/** Publish-ready, English only, Personal. */
function ready(title: string): ProjectSave {
  return {
    body: {
      title: { en: title },
      summary: { en: doc(`${title} summary.`) },
      role: { en: doc("Sole developer.") },
      keyOutcomes: { en: doc("Shipped.") },
    },
    governance: { evidenceLabel: "personal" },
  };
}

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

async function saveThrough(id: string, save: ProjectSave): Promise<void> {
  const etag = (await app.inject(`${PROJECTS}/${id}`)).headers.etag as string;
  const response = await app.inject({
    method: "PUT",
    url: `${PROJECTS}/${id}`,
    headers: { ...JSON_HEADERS, "if-match": etag },
    payload: JSON.stringify(save),
  });
  expect(response.statusCode).toBe(200);
}

/** GET Preview with the Owner's session, or with no cookie at all (`null`). */
function preview(
  id: string,
  cookie: string | null = session,
): Promise<LightMyRequestResponse> {
  return app.inject({
    url: `/api/projects/${id}/preview`,
    headers: cookie === null ? {} : { cookie },
  });
}

/** Everything a Preview could change, for a before/after comparison. */
async function liveState(id: string) {
  const { rows } = await query(
    db.admin(),
    `SELECT item.edit_version, item.live_revision_id, item.working_saved_at,
            (SELECT count(*)::int FROM published_revision) AS revisions,
            (SELECT count(*)::int FROM slug_registry) AS slugs,
            (SELECT array_agg(slug ORDER BY slug) FROM slug_registry
              WHERE item_id = item.id) AS item_slugs,
            (SELECT content_version FROM site_state) AS content_version
       FROM content_item AS item WHERE item.id = $1`,
    [id],
  );
  return rows[0];
}

describe("Owner-only (AD-15)", () => {
  it("without a session: 401 before any lookup, identical for an existing and a missing item", async () => {
    const id = await createDraft(ready("Secret draft"));
    const existing = await preview(id, null);
    const missing = await preview("999999999", null);
    for (const response of [existing, missing]) {
      expect(response.statusCode).toBe(401);
      expect(response.body).toBe(problemBody("unauthenticated"));
    }
    expect(existing.headers["content-type"]).toBe(
      missing.headers["content-type"],
    );
  });

  it("with a session whose MFA stamp is gone: refused exactly like the list, with no content", async () => {
    const id = await createDraft(ready(MARKER));
    const stamped = await preview(id);
    expect(stamped.statusCode).toBe(200);
    await query(db.admin(), "DELETE FROM session_mfa");
    try {
      const list = await app.inject({
        url: "/api/projects",
        headers: { cookie: session },
      });
      const refused = await preview(id);
      expect(list.statusCode).toBeGreaterThanOrEqual(400);
      expect(refused.statusCode).toBe(list.statusCode);
      expect(refused.body).toBe(list.body);
      expect(refused.body).not.toContain(MARKER);
    } finally {
      // Restore a stamped session for the other tests.
      await query(
        db.admin(),
        `INSERT INTO session_mfa (session_id, method, verified_at)
           SELECT id, 'totp', now() FROM "session"`,
      );
    }
    expect((await preview(id)).statusCode).toBe(200);
  });
});

describe("the last saved Working Copy (AD-13, 8.7 D1)", () => {
  it("a Draft: 200, private no-store and noindex, the model with a provisional slug that is never registered, nothing written", async () => {
    const title = "Never Published Ünïcode Project";
    const id = await createDraft(ready(title));
    const before = await liveState(id);
    const response = await preview(id);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.headers["x-robots-tag"]).toBe("noindex, nofollow");
    const body = projectPreviewSchema.parse(response.json());
    expect(body.publicOrigin).toBe(TEST_PUBLIC_SITE_ORIGIN);
    const item = projectItemSchema.parse(
      (await app.inject(`${PROJECTS}/${id}`)).json(),
    );
    expect(body.savedAt).toBe(item.savedAt);
    expect(body.result.status).toBe("ready");
    if (body.result.status !== "ready") return;
    expect(body.result.model.slug).toBe(slugify(title));
    expect(body.result.model.locales.en.title).toBe(title);
    expect(await liveState(id)).toEqual(before);
    expect(before.item_slugs).toBeNull();
  });

  it("Pending Changes: the Working Copy, not the live revision, with the registry slug", async () => {
    const seeded = await seedProject(
      db.as(MIGRATOR_ROLE),
      "published_with_pending_changes",
      {
        slug: "frozen-registry-slug",
        ...ready("Live revision title"),
      },
    );
    await saveThrough(seeded.id, ready("Pending working copy title"));
    const before = await liveState(seeded.id);
    const body = projectPreviewSchema.parse((await preview(seeded.id)).json());
    expect(body.result.status === "ready" && body.result.model.slug).toBe(
      "frozen-registry-slug",
    );
    expect(
      body.result.status === "ready" && body.result.model.locales.en.title,
    ).toBe("Pending working copy title");
    expect(await liveState(seeded.id)).toEqual(before);
  });

  it("Unpublished: its Working Copy, with the slug it keeps", async () => {
    const seeded = await seedProject(db.as(MIGRATOR_ROLE), "unpublished", {
      slug: "kept-after-unpublish",
      ...ready("Withdrawn project"),
    });
    const before = await liveState(seeded.id);
    const body = projectPreviewSchema.parse((await preview(seeded.id)).json());
    expect(await liveState(seeded.id)).toEqual(before);
    expect(body.result.status === "ready" && body.result.model.slug).toBe(
      "kept-after-unpublish",
    );
  });

  it("Commercial and NDA-sensitive content previews for the Owner, with no NDA field in the model", async () => {
    const save = ready("Sensitive draft");
    const id = await createDraft({
      body: save.body,
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    const response = await preview(id);
    const body = projectPreviewSchema.parse(response.json());
    expect(body.result.status).toBe("ready");
    expect(response.body).not.toContain("ndaSensitive");
  });
});

describe("refusals (UX-H8, 8.7 D2)", () => {
  it("Published with no Working Copy: 409 conflict, no content", async () => {
    const seeded = await seedProject(
      db.as(MIGRATOR_ROLE),
      "published",
      ready(MARKER),
    );
    const before = await liveState(seeded.id);
    const response = await preview(seeded.id);
    expect(await liveState(seeded.id)).toEqual(before);
    expect(response.statusCode).toBe(409);
    expect(response.body).toBe(problemBody("conflict"));
  });

  it.each([["999999999"], ["0"], ["abc"], ["1e3"]])(
    "id %s: 404 not_found",
    async (id) => {
      const response = await preview(id);
      expect(response.statusCode).toBe(404);
      expect(response.body).toBe(problemBody("not_found"));
    },
  );

  it("a Draft that fails the publish tier: 200 with only the reason, none of its content", async () => {
    const id = await createDraft({
      body: { title: { en: MARKER }, summary: { en: doc(MARKER) } },
      governance: {},
    });
    const before = await liveState(id);
    const response = await preview(id);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const body = projectPreviewSchema.parse(response.json());
    expect(body.result).toEqual({
      status: "unavailable",
      reason: "not_publishable",
    });
    expect(Object.keys(response.json() as object).sort()).toEqual([
      "publicOrigin",
      "result",
      "savedAt",
    ]);
    expect(response.body).not.toContain(MARKER);
    expect(await liveState(id)).toEqual(before);
  });

  it("a stored Working Copy the builder refuses: unrenderable, with no key name or value", async () => {
    const id = await createDraft(ready("Will be corrupted"));
    // Outside the API, as the migrator: an unknown body key (edit_version +1).
    await query(
      db.as(MIGRATOR_ROLE),
      `UPDATE content_item
          SET working_body = working_body || jsonb_build_object($2::text, $2::text),
              edit_version = edit_version + 1
        WHERE id = $1`,
      [id, MARKER],
    );
    const before = await liveState(id);
    const response = await preview(id);
    expect(await liveState(id)).toEqual(before);
    expect(response.statusCode).toBe(200);
    expect(projectPreviewSchema.parse(response.json()).result).toEqual({
      status: "unavailable",
      reason: "unrenderable",
    });
    expect(response.body).not.toContain(MARKER);
  });
});

describe("HEAD", () => {
  it("answers like GET, with no body", async () => {
    const id = await createDraft(ready("Head probe"));
    const response = await app.inject({
      method: "HEAD",
      url: `/api/projects/${id}/preview`,
      headers: { cookie: session },
    });
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(response.body).toBe("");
  });
});
