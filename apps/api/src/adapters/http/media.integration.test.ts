// Media over HTTP on real PostgreSQL (stories 15.1 and 15.2; AD-4, AD-9,
// AD-16, AD-24): one real upload from the phone's file to the served bytes, the
// Owner-only boundary, the references through create, Save, Discard and Publish
// for both types, Preview, what the export lists, and the site build's route
// with one test per refusal.
import {
  exportSchema,
  IMAGE_ALT_MESSAGE,
  MEDIA_FILE_NAME_HEADER,
  MEDIA_UNKNOWN_MESSAGE,
  mediaAssetSchema,
  mediaListSchema,
  ownerMediaAssetPath,
  ownerMediaPath,
  problemDocumentSchema,
  profilePreviewSchema,
  projectPreviewSchema,
  type MediaAsset,
  type ProjectGovernance,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import sharp from "sharp";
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
import { phonePhoto, png } from "#api/testing/images.js";
import { seedProject } from "#api/testing/lifecycle-seed.js";
import { MemoryMediaStore } from "#api/testing/media-store.js";
import {
  adminHandle,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerSessionWithCode,
  printedUri,
  recordedEnrolmentCode,
  sameOrigin,
  ScriptedIo,
  unusedCode,
  type AdminHandle,
} from "#api/testing/owner-fixture.js";
import {
  buildTestApp,
  TEST_CSRF_HEADERS,
  TEST_EXPORT_CREDENTIAL,
} from "#api/testing/test-app.js";

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let admin: AdminHandle;
let cookie: string;
const store = new MemoryMediaStore();
const logs: string[] = [];

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "60s",
  });
  database = createDatabase(db.url(API_ROLE));
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line) => logs.push(line) },
    mediaStorage: store,
  });
  admin = adminHandle(db.url(ADMIN_ROLE));
  const used = new Set<string>();
  const io = new ScriptedIo(
    [OWNER_PASSWORD, OWNER_PASSWORD],
    [recordedEnrolmentCode(used)],
  );
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  cookie = await ownerSessionWithCode(
    app,
    unusedCode(printedUri(io.output), used),
  );
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

const upload = (file: Buffer, name = "Photo.png") =>
  app.inject({
    method: "POST",
    url: "/api/media",
    headers: {
      ...sameOrigin(cookie),
      "content-type": "application/octet-stream",
      [MEDIA_FILE_NAME_HEADER]: encodeURIComponent(name),
    },
    payload: file,
  });

const owner = (
  method: "GET" | "POST" | "PUT" | "DELETE",
  url: string,
  options: { etag?: string; body?: unknown } = {},
) =>
  app.inject({
    method,
    url,
    headers: {
      ...TEST_CSRF_HEADERS,
      cookie,
      ...(options.etag === undefined ? {} : { "if-match": options.etag }),
      ...(options.body === undefined
        ? {}
        : { "content-type": "application/json" }),
    },
    ...(options.body === undefined
      ? {}
      : { payload: JSON.stringify(options.body) }),
  });

const problem = (response: LightMyRequestResponse) =>
  problemDocumentSchema.parse(response.json());

const text = (value: string) =>
  ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text: value }] }],
  }) as RichText;
const withImage = (assetId: string, over: Record<string, unknown> = {}) =>
  ({
    type: "doc",
    content: [
      ...text("Synthetic").content,
      {
        type: "image",
        attrs: {
          assetId,
          alt: "A synthetic diagram",
          decorative: false,
          illustrative: false,
          ...over,
        },
      },
    ],
  }) as RichText;

const project = (body: Record<string, unknown> = {}) => ({
  body: {
    title: { en: "Synthetic project" },
    summary: { en: text("Synthetic") },
    role: { en: text("Synthetic") },
    keyOutcomes: { en: text("Synthetic") },
    ...body,
  },
  governance: { evidenceLabel: "personal", ndaSensitive: false },
});

const references = async (itemId: string) =>
  (
    await query<{ slot: string; asset_id: string }>(
      db.as(MIGRATOR_ROLE),
      "SELECT slot, asset_id FROM media_reference WHERE source_item_id = $1 ORDER BY slot, asset_id",
      [itemId],
    )
  ).rows.map(({ slot, asset_id }) => `${slot} ${asset_id}`);

/** The item, its revisions, its references and the site's version, as text. */
const everything = async (itemId: string) =>
  (
    await query<Record<string, unknown>>(
      db.as(MIGRATOR_ROLE),
      `SELECT
         (SELECT i::text FROM content_item i WHERE i.id = $1) AS item,
         (SELECT array_agg(r::text ORDER BY r.id) FROM published_revision r WHERE r.item_id = $1) AS revisions,
         (SELECT array_agg(m::text ORDER BY m::text) FROM media_reference m WHERE m.source_item_id = $1) AS media,
         (SELECT s::text FROM site_state s) AS site`,
      [itemId],
    )
  ).rows[0];

/** The media every Project of an export lists. */
const liveMedia = (exported: string) =>
  exportSchema
    .parse(JSON.parse(exported))
    .projects.flatMap(({ media }) => media ?? []);

/** The site build's request for one variant. */
const buildMedia = (
  assetId: string,
  width: number | string = 30,
  headers: Record<string, string> = {
    authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}`,
  },
) =>
  app.inject({
    method: "GET",
    url: `/api/export/media/${assetId}/${width}`,
    headers,
  });

const readExport = async () => {
  const response = await app.inject({
    method: "GET",
    url: "/api/export",
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });
  expect(response.statusCode).toBe(200);
  return response.body;
};

/** A ready asset of its own picture. */
let seed = 100;
async function asset(): Promise<MediaAsset> {
  seed += 1;
  const response = await upload(await png({ width: 30, height: 20, seed }));
  expect(response.statusCode).toBe(201);
  return mediaAssetSchema.parse(response.json());
}

const UNKNOWN = "0b9f3a52-6c1d-4f7e-9a34-5d2c8e7f1a00";

describe("an upload", () => {
  it("goes from the phone's file to private, clean bytes", async () => {
    const file = await phonePhoto();
    const response = await upload(file, "Київ, my flat.jpg");
    expect(response.statusCode).toBe(201);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const created = mediaAssetSchema.parse(response.json());
    expect(created).toMatchObject({
      width: 400,
      height: 600,
      variantWidths: [320, 400],
      fileName: "Київ, my flat.jpg",
    });

    // Exactly the master and its variants, none of them the raw file.
    const name = `${created.assetId}-${created.sha256}`;
    const prefix = `variants/${name}/`;
    expect([...store.objects.keys()].sort()).toEqual([
      `masters/${name}.webp`,
      `${prefix}320.webp`,
      `${prefix}400.webp`,
    ]);
    for (const bytes of store.objects.values()) {
      expect(bytes.equals(file)).toBe(false);
      expect(bytes.toString("latin1")).not.toContain("Planted");
    }

    // The same file again: the same asset, and no write.
    store.calls.length = 0;
    const again = await upload(file, "Another name.jpg");
    expect(again.statusCode).toBe(200);
    expect(again.json()).toEqual(created);
    expect(store.calls).toEqual([]);

    const newer = await asset();
    const list = mediaListSchema.parse(
      (await owner("GET", "/api/media")).json(),
    );
    expect(list.items).toEqual([
      { ...newer, inUse: false },
      { ...created, inUse: false },
    ]);

    const served = await owner("GET", ownerMediaPath(created.assetId, 320));
    expect(served.statusCode).toBe(200);
    expect(served.headers).toMatchObject({
      "content-type": "image/webp",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    expect(
      served.rawPayload.equals(store.objects.get(`${prefix}320.webp`)!),
    ).toBe(true);
    expect((await sharp(served.rawPayload).metadata()).width).toBe(320);
    expect(logs.join("")).not.toMatch(/my flat|Another name/);
  });

  it("whose storage fails answers 502, and the next one finishes it", async () => {
    const file = await png({ width: 40, height: 40, seed: 7 });
    store.gate = MemoryMediaStore.failing("put", 1);
    const failed = await upload(file);
    store.gate = () => undefined;
    expect(problem(failed).code).toBe("upstream_unavailable");
    expect((await upload(file)).statusCode).toBe(201);
  });

  it("is refused in words", async () => {
    const response = await upload(Buffer.from("GIF89a, or something else"));
    expect(problem(response).code).toBe("unsupported_media_type");
    expect(response.headers["cache-control"]).toBe("private, no-store");
  });
});

describe("only the Owner", () => {
  it("reaches a media address: 401 and no bytes for anyone else", async () => {
    const { assetId } = await asset();
    const reads = store.calls.length;
    for (const url of [
      "/api/media",
      ownerMediaPath(assetId, 30),
      ownerMediaPath(assetId, 31),
      ownerMediaPath(UNKNOWN, 320),
    ]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode, url).toBe(401);
      expect(problem(response).code).toBe("unauthenticated");
      expect(response.headers["cache-control"]).toBe("private, no-store");
    }
    const exportOnly = await app.inject({
      method: "GET",
      url: ownerMediaPath(assetId, 30),
      headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
    });
    expect(exportOnly.statusCode).toBe(401);
    const signedOut = await app.inject({
      method: "POST",
      url: "/api/media",
      headers: TEST_CSRF_HEADERS,
      payload: await png(),
    });
    expect(signedOut.statusCode).toBe(401);
    expect(store.calls.length).toBe(reads);
  });

  it("gets 404 for what is not a ready asset's variant", async () => {
    const { assetId } = await asset();
    for (const url of [
      ownerMediaPath(assetId, 320),
      ownerMediaPath(UNKNOWN, 30),
      `/api/media/${assetId}/030`,
      `/api/media/${assetId}/master`,
      `/api/media/not-an-id/30`,
      `/api/media/${encodeURIComponent("../secret")}/30`,
    ]) {
      const response = await owner("GET", url);
      expect(problem(response).code, url).toBe("not_found");
    }
  });

  it("gets 502 when the bucket cannot give a ready asset's object", async () => {
    const { assetId } = await asset();
    const url = ownerMediaPath(assetId, 30);
    store.gate = MemoryMediaStore.failing("get");
    expect(problem(await owner("GET", url)).code).toBe("upstream_unavailable");
    store.gate = () => undefined;
    for (const key of store.objects.keys()) {
      if (key.includes(assetId)) store.objects.delete(key);
    }
    expect(problem(await owner("GET", url)).code).toBe("upstream_unavailable");
  });
});

describe("a Project's images", () => {
  it("are referenced from its first Save on, and only while they are there", async () => {
    const [first, second] = [await asset(), await asset()];
    const created = await owner("POST", "/api/projects", {
      body: project({ summary: { en: withImage(first.assetId) } }),
    });
    expect(created.statusCode).toBe(201);
    const { id } = created.json() as { id: string };
    expect(await references(id)).toEqual([`working ${first.assetId}`]);

    // One asset placed twice, in two languages, and one more in an ADR.
    const body = project({
      summary: {
        en: withImage(first.assetId),
        uk: withImage(first.assetId, {
          alt: "Синтетична схема",
          illustrative: true,
        }),
      },
      adrs: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          context: { en: withImage(second.assetId) },
        },
      ],
    });
    const saved = await owner("PUT", `/api/projects/${id}`, {
      etag: created.headers.etag as string,
      body,
    });
    expect(saved.statusCode).toBe(200);
    // Everything comes back as it was sent, each placement its own.
    expect((saved.json() as { body: unknown }).body).toEqual(body.body);
    expect(await references(id)).toEqual(
      [`working ${first.assetId}`, `working ${second.assetId}`].sort(),
    );

    const removed = await owner("PUT", `/api/projects/${id}`, {
      etag: saved.headers.etag as string,
      body: project(),
    });
    expect(removed.statusCode).toBe(200);
    expect(await references(id)).toEqual([]);
  });

  it("naming no ready asset are a 422 on their field, and write nothing", async () => {
    const { assetId } = await asset();
    const unfinished = await png({ width: 41, height: 40, seed: 8 });
    store.gate = MemoryMediaStore.failing("put", 1);
    await upload(unfinished);
    store.gate = () => undefined;
    const { rows } = await query<{ id: string }>(
      db.as(MIGRATOR_ROLE),
      "SELECT id FROM media_asset WHERE state = 'processing'",
    );
    expect(rows).toHaveLength(1);

    const bad = project({
      summary: { en: withImage(assetId), uk: withImage(UNKNOWN) },
      role: { en: withImage(rows[0]!.id) },
    });
    const errors = [
      { path: ["body", "summary", "uk"], message: MEDIA_UNKNOWN_MESSAGE },
      { path: ["body", "role", "en"], message: MEDIA_UNKNOWN_MESSAGE },
    ];
    const count = async () =>
      (
        await query<{ count: number }>(
          db.as(MIGRATOR_ROLE),
          "SELECT count(*)::int AS count FROM content_item",
        )
      ).rows[0]!.count;
    const before = await count();
    const refusedCreate = await owner("POST", "/api/projects", { body: bad });
    expect(problem(refusedCreate)).toMatchObject({
      code: "validation_failed",
      errors,
    });
    expect(await count()).toBe(before);

    const created = await owner("POST", "/api/projects", {
      body: project({ summary: { en: withImage(assetId) } }),
    });
    const { id } = created.json() as { id: string };
    const refused = await owner("PUT", `/api/projects/${id}`, {
      etag: created.headers.etag as string,
      body: bad,
    });
    expect(problem(refused)).toMatchObject({ errors });
    expect(await references(id)).toEqual([`working ${assetId}`]);
    const read = await owner("GET", `/api/projects/${id}`);
    expect(read.headers.etag).toBe(created.headers.etag);
  });

  it("go live with Publish; until then no draft change reaches the export", async () => {
    const [first, second] = [await asset(), await asset()];
    const created = await owner("POST", "/api/projects", {
      body: project({ role: { en: withImage(first.assetId) } }),
    });
    const { id } = created.json() as { id: string };
    const url = `/api/projects/${id}`;
    const published = await owner("POST", `${url}/publish`, {
      etag: created.headers.etag as string,
    });
    expect(published.statusCode).toBe(200);
    expect(await references(id)).toEqual([`live ${first.assetId}`]);
    const exported = await readExport();
    const { fileName, uploadedAt, ...ref } = first;
    expect([fileName, typeof uploadedAt]).toEqual(["Photo.png", "string"]);
    expect(liveMedia(exported)).toEqual([ref]);
    expect(exported).not.toMatch(/Photo\.png|fileName|uploadedAt/);

    const save = async (etag: string, body: unknown) => {
      const response = await owner("PUT", url, { etag, body });
      expect(response.statusCode).toBe(200);
      return response.headers.etag as string;
    };
    // The draft swaps, gains and loses images: the live slot and the export
    // stay byte for byte what they were.
    let etag = published.headers.etag as string;
    for (const draft of [
      { role: { en: withImage(second.assetId) } },
      {
        role: { en: withImage(first.assetId) },
        summary: { en: withImage(second.assetId) },
      },
      {},
    ]) {
      etag = await save(etag, project(draft));
      expect(await readExport()).toBe(exported);
      expect(await references(id)).toContain(`live ${first.assetId}`);
    }

    // A refused Publish changes nothing: missing alt text, on its field.
    etag = await save(
      etag,
      project({ role: { en: withImage(second.assetId, { alt: "" }) } }),
    );
    const before = await everything(id);
    expect(
      problem(await owner("POST", `${url}/publish`, { etag })),
    ).toMatchObject({
      code: "validation_failed",
      errors: [{ path: ["body", "role", "en"], message: IMAGE_ALT_MESSAGE }],
    });
    expect(await everything(id)).toEqual(before);
    expect(await readExport()).toBe(exported);

    // Discard empties the working slot only.
    const discarded = await owner("POST", `${url}/discard`, { etag });
    expect(discarded.statusCode).toBe(200);
    expect(await references(id)).toEqual([`live ${first.assetId}`]);

    // The next Publish replaces the live slot; a decorative image needs no
    // alt text.
    etag = await save(
      discarded.headers.etag as string,
      project({
        role: {
          en: withImage(second.assetId, { alt: "", decorative: true }),
        },
      }),
    );
    const again = await owner("POST", `${url}/publish`, { etag });
    expect(again.statusCode).toBe(200);
    expect(await references(id)).toEqual([`live ${second.assetId}`]);
    expect(liveMedia(await readExport())).toMatchObject([
      { assetId: second.assetId },
    ]);

    etag = await save(again.headers.etag as string, project());
    expect((await owner("POST", `${url}/publish`, { etag })).statusCode).toBe(
      200,
    );
    expect(await references(id)).toEqual([]);
    expect(liveMedia(await readExport())).toEqual([]);
  });

  it("reach Preview with what a page needs, and nothing Owner-only", async () => {
    const [shown, hidden] = [await asset(), await asset()];
    const created = await owner("POST", "/api/projects", {
      body: project({
        summary: { en: withImage(shown.assetId, { illustrative: true }) },
        // Without a Ukrainian title the Ukrainian page is the English one.
        role: { en: text("Synthetic"), uk: withImage(hidden.assetId) },
      }),
    });
    const { id } = created.json() as { id: string };
    const response = await owner("GET", `/api/projects/${id}/preview`);
    const { result } = projectPreviewSchema.parse(response.json());
    if (result.status !== "ready") throw new Error(result.reason);
    const { fileName, uploadedAt, ...ref } = shown;
    expect(fileName).toBe("Photo.png");
    expect(uploadedAt).toBeDefined();
    expect(result.model.media).toEqual([ref]);
    expect(response.body).not.toContain("Photo.png");
    expect(response.body).not.toContain(hidden.assetId);
  });
});

describe("the Profile's images", () => {
  it("follow the same rules", async () => {
    const { assetId } = await asset();
    const exported = await readExport();
    const read = await owner("GET", "/api/profile");
    const current = read.json() as {
      id: string;
      body: Record<string, unknown>;
    };
    const entry = "00000000-0000-4000-8000-000000000002";
    const save = (summary: RichText) => ({
      body: {
        ...current.body,
        experience: [
          {
            id: entry,
            roleTitle: { en: "Synthetic Lead" },
            period: { start: { year: 2024, month: 1 } },
            summary: { en: summary },
            employerDisclosure: "named",
            employerName: "Synthetic Works",
          },
        ],
      },
      governance: { experience: { [entry]: { ndaSensitive: false } } },
    });
    const refused = await owner("PUT", "/api/profile", {
      etag: read.headers.etag as string,
      body: save(withImage(UNKNOWN)),
    });
    expect(problem(refused)).toMatchObject({
      errors: [
        {
          path: ["body", "experience", 0, "summary", "en"],
          message: MEDIA_UNKNOWN_MESSAGE,
        },
      ],
    });
    const saved = await owner("PUT", "/api/profile", {
      etag: read.headers.etag as string,
      body: save(withImage(assetId)),
    });
    expect(saved.statusCode).toBe(200);
    expect(await references(current.id)).toEqual([`working ${assetId}`]);

    const preview = profilePreviewSchema.parse(
      (await owner("GET", "/api/profile/preview")).json(),
    );
    expect(preview.result).toMatchObject({
      status: "ready",
      model: { media: [{ assetId }] },
    });

    // A draft's image stays out of the export; Publish brings it in.
    expect(await readExport()).toBe(exported);
    const published = await owner("POST", "/api/profile/publish", {
      etag: saved.headers.etag as string,
    });
    expect(published.statusCode).toBe(200);
    expect(await references(current.id)).toEqual([`live ${assetId}`]);
    const { profile } = exportSchema.parse(JSON.parse(await readExport()));
    expect(profile.media).toMatchObject([{ assetId }]);
    expect((await buildMedia(assetId)).statusCode).toBe(200);
  });

  it("do not stop Preview of a Profile that features a live Project with one", async () => {
    const { assetId } = await asset();
    const created = await owner("POST", "/api/projects", {
      body: project({ summary: { en: withImage(assetId) } }),
    });
    const { id } = created.json() as { id: string };
    await owner("POST", `/api/projects/${id}/publish`, {
      etag: created.headers.etag as string,
    });
    const read = await owner("GET", "/api/profile");
    const { body, governance } = read.json() as {
      body: Record<string, unknown>;
      governance: unknown;
    };
    const saved = await owner("PUT", "/api/profile", {
      etag: read.headers.etag as string,
      body: { body: { ...body, featuredProjects: [id] }, governance },
    });
    expect(saved.statusCode).toBe(200);
    const { result } = profilePreviewSchema.parse(
      (await owner("GET", "/api/profile/preview")).json(),
    );
    expect(result).toMatchObject({
      status: "ready",
      featured: [{ media: [{ assetId }] }],
    });
  });
});

describe("deleting an image (story 20.3)", () => {
  const remove = (assetId: string) =>
    owner("DELETE", ownerMediaAssetPath(assetId));
  const inUse = async (assetId: string) =>
    mediaListSchema
      .parse((await owner("GET", "/api/media")).json())
      .items.find((item) => item.assetId === assetId)?.inUse;
  const keysOf = (assetId: string) =>
    [...store.objects.keys()].filter((key) => key.includes(assetId));
  /** In use: the library says so, and nothing about it changes. */
  const expectKept = async (assetId: string) => {
    expect(await inUse(assetId)).toBe(true);
    const keys = keysOf(assetId);
    const response = await remove(assetId);
    expect(problem(response).code).toBe("media_in_use");
    expect(response.headers["cache-control"]).toBe("private, no-store");
    expect(await inUse(assetId)).toBe(true);
    expect(keysOf(assetId)).toEqual(keys);
    expect(keys.length).toBeGreaterThan(0);
  };

  it("removes an unused one with its objects; the same picture is then new", async () => {
    const file = await png({ width: 30, height: 20, seed: 900 });
    const first = mediaAssetSchema.parse((await upload(file)).json());
    expect(await inUse(first.assetId)).toBe(false);
    const response = await remove(first.assetId);
    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect(await inUse(first.assetId)).toBeUndefined();
    expect(keysOf(first.assetId)).toEqual([]);
    expect(
      problem(await owner("GET", ownerMediaPath(first.assetId, 30))).code,
    ).toBe("not_found");
    // Again, unknown and malformed ids.
    for (const id of [first.assetId, UNKNOWN, "not-an-id"]) {
      expect(problem(await remove(id)).code).toBe("not_found");
    }

    const again = await upload(file);
    expect(again.statusCode).toBe(201);
    const second = mediaAssetSchema.parse(again.json());
    expect(second.sha256).toBe(first.sha256);
    expect(second.assetId).not.toBe(first.assetId);
    expect(
      (await owner("GET", ownerMediaPath(second.assetId, 30))).statusCode,
    ).toBe(200);
  });

  it("is the Owner's alone", async () => {
    const { assetId } = await asset();
    for (const headers of [
      TEST_CSRF_HEADERS,
      {
        ...TEST_CSRF_HEADERS,
        authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}`,
      },
    ]) {
      const response = await app.inject({
        method: "DELETE",
        url: ownerMediaAssetPath(assetId),
        headers,
      });
      expect(problem(response).code).toBe("unauthenticated");
    }
    const crossSite = await app.inject({
      method: "DELETE",
      url: ownerMediaAssetPath(assetId),
      headers: { cookie },
    });
    expect(problem(crossSite).code).toBe("forbidden");
    expect(await inUse(assetId)).toBe(false);
  });

  it("is refused through a draft, a live version and an unpublished Project's last public version, in either language", async () => {
    const [ukrainian, live] = [await asset(), await asset()];
    const created = await owner("POST", "/api/projects", {
      body: project({
        title: { en: "Deletion", uk: "Видалення" },
        summary: {
          en: text("Synthetic"),
          uk: withImage(ukrainian.assetId),
        },
        role: { en: withImage(live.assetId) },
      }),
    });
    const { id } = created.json() as { id: string };
    const url = `/api/projects/${id}`;
    await expectKept(ukrainian.assetId);
    await expectKept(live.assetId);

    const published = await owner("POST", `${url}/publish`, {
      etag: created.headers.etag as string,
    });
    // A draft without them: the live version still places both.
    const saved = await owner("PUT", url, {
      etag: published.headers.etag as string,
      body: project(),
    });
    expect(saved.statusCode).toBe(200);
    await expectKept(ukrainian.assetId);
    await expectKept(live.assetId);

    const unpublished = await owner("POST", `${url}/unpublish`, {
      etag: saved.headers.etag as string,
    });
    expect(unpublished.statusCode).toBe(200);
    // No reference is left, but the removal check needs their addresses.
    expect(await references(id)).toEqual([]);
    await expectKept(ukrainian.assetId);
    await expectKept(live.assetId);

    // Published again without them, nothing needs them any more.
    const again = await owner("POST", `${url}/publish`, {
      etag: unpublished.headers.etag as string,
    });
    expect(again.statusCode).toBe(200);
    expect((await remove(ukrainian.assetId)).statusCode).toBe(204);
    expect((await remove(live.assetId)).statusCode).toBe(204);
  });

  it("leaves another tab's Save a 422 on its field, and the next one works", async () => {
    const { assetId } = await asset();
    const created = await owner("POST", "/api/projects", { body: project() });
    const { id } = created.json() as { id: string };
    expect((await remove(assetId)).statusCode).toBe(204);
    const etag = created.headers.etag as string;
    const refused = await owner("PUT", `/api/projects/${id}`, {
      etag,
      body: project({ role: { en: withImage(assetId) } }),
    });
    expect(problem(refused)).toMatchObject({
      errors: [
        { path: ["body", "role", "en"], message: MEDIA_UNKNOWN_MESSAGE },
      ],
    });
    const saved = await owner("PUT", `/api/projects/${id}`, {
      etag,
      body: project(),
    });
    expect(saved.statusCode).toBe(200);
  });

  it("is done for the Owner when the bucket fails; a later upload removes the objects", async () => {
    const { assetId } = await asset();
    store.gate = MemoryMediaStore.failing("delete");
    logs.length = 0;
    const response = await remove(assetId);
    store.gate = () => undefined;
    expect(response.statusCode).toBe(204);
    expect(logs.join("")).toContain("media clean-up failed");
    expect(await inUse(assetId)).toBeUndefined();
    expect(keysOf(assetId)).not.toEqual([]);
    await asset();
    expect(keysOf(assetId)).toEqual([]);
  });
});

describe("the site build", () => {
  /** A live Project that places a new asset. */
  async function live(options: { governance?: ProjectGovernance } = {}) {
    const placed = await asset();
    const seeded = await seedProject(db.as(MIGRATOR_ROLE), "published", {
      body: project({ role: { en: withImage(placed.assetId) } }).body,
      ...options,
    });
    return { ...placed, itemId: seeded.id };
  }

  /** 404, `no-store`, and not one read of the bucket. */
  async function expectNotFound(assetId: string, width?: number | string) {
    const reads = store.calls.length;
    const response = await buildMedia(assetId, width);
    expect(problem(response).code).toBe("not_found");
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(store.calls).toHaveLength(reads);
  }

  it("gets a live image's variant, never cached", async () => {
    const { assetId, sha256 } = await live();
    const response = await buildMedia(assetId);
    expect(response.statusCode).toBe(200);
    expect(response.headers).toMatchObject({
      "content-type": "image/webp",
      "cache-control": "no-store",
    });
    expect(
      response.rawPayload.equals(
        store.objects.get(`variants/${assetId}-${sha256}/30.webp`)!,
      ),
    ).toBe(true);
  });

  it("gets 401 without its credential, an Owner session included", async () => {
    const { assetId } = await live();
    const reads = store.calls.length;
    for (const headers of [
      {},
      { cookie, ...TEST_CSRF_HEADERS },
      { authorization: `Bearer ${"0".repeat(64)}` },
    ] as Record<string, string>[]) {
      const response = await buildMedia(assetId, 30, headers);
      expect(problem(response).code).toBe("unauthenticated");
      expect(response.headers["cache-control"]).toBe("no-store");
    }
    expect(store.calls).toHaveLength(reads);
  });

  it("gets 404 for a width the asset does not have, and for no address", async () => {
    const { assetId } = await live();
    await expectNotFound(assetId, 320);
    await expectNotFound(assetId, "030");
    await expectNotFound(UNKNOWN);
    await expectNotFound("master");
  });

  it("gets 404 for an asset nothing places", async () => {
    await expectNotFound((await asset()).assetId);
  });

  it("gets 404 for an asset only a draft places, also beside a live version", async () => {
    const draftOnly = await asset();
    await owner("POST", "/api/projects", {
      body: project({ role: { en: withImage(draftOnly.assetId) } }),
    });
    await expectNotFound(draftOnly.assetId);

    const { itemId } = await live();
    const pending = await asset();
    const read = await owner("GET", `/api/projects/${itemId}`);
    const saved = await owner("PUT", `/api/projects/${itemId}`, {
      etag: read.headers.etag as string,
      body: project({ role: { en: withImage(pending.assetId) } }),
    });
    expect(saved.statusCode).toBe(200);
    await expectNotFound(pending.assetId);
  });

  it("gets 404 once a newer Publish withdraws the image", async () => {
    const { assetId, itemId } = await live();
    const url = `/api/projects/${itemId}`;
    const read = await owner("GET", url);
    const saved = await owner("PUT", url, {
      etag: read.headers.etag as string,
      body: project(),
    });
    expect((await buildMedia(assetId)).statusCode).toBe(200);
    const published = await owner("POST", `${url}/publish`, {
      etag: saved.headers.etag as string,
    });
    expect(published.statusCode).toBe(200);
    await expectNotFound(assetId);
  });

  it("still gets an image that another live item places, or a newer Publish keeps", async () => {
    const { assetId, itemId } = await live();
    const kept = await seedProject(db.as(MIGRATOR_ROLE), "published", {
      body: project({ summary: { en: withImage(assetId) } }).body,
    });
    /** Publishes the item with this content. */
    const publish = async (id: string, content: unknown) => {
      const url = `/api/projects/${id}`;
      const read = await owner("GET", url);
      const saved = await owner("PUT", url, {
        etag: read.headers.etag as string,
        body: content,
      });
      const published = await owner("POST", `${url}/publish`, {
        etag: saved.headers.etag as string,
      });
      expect(published.statusCode).toBe(200);
    };
    await publish(itemId, project());
    expect((await buildMedia(assetId)).statusCode).toBe(200);
    await publish(kept.id, project({ role: { en: withImage(assetId) } }));
    expect((await buildMedia(assetId)).statusCode).toBe(200);
    await publish(kept.id, project());
    await expectNotFound(assetId);
  });

  it("gets 404 for an unpublished item, a leftover live reference included", async () => {
    const { assetId } = await asset();
    const { id } = await seedProject(db.as(MIGRATOR_ROLE), "unpublished", {
      body: project({ role: { en: withImage(assetId) } }).body,
    });
    await expectNotFound(assetId);
    await query(
      db.as(MIGRATOR_ROLE),
      "INSERT INTO media_reference (source_item_id, slot, asset_id) VALUES ($1, 'live', $2)",
      [id, assetId],
    );
    await expectNotFound(assetId);
  });

  it("gets 404 while the live revision is NDA-sensitive", async () => {
    const { assetId, itemId } = await live({
      governance: { evidenceLabel: "personal", ndaSensitive: true },
    });
    expect(await references(itemId)).toEqual([`live ${assetId}`]);
    await expectNotFound(assetId);
    // It would fail the export of the tests after this one.
    await query(
      db.as(MIGRATOR_ROLE),
      "UPDATE content_item SET live_revision_id = NULL, edit_version = edit_version + 1, working_body = '{}', working_governance = '{}', working_schema_version = 1, working_saved_at = now() WHERE id = $1",
      [itemId],
    );
  });

  it("gets 502 for a missing object; the private log names the asset, the answer does not", async () => {
    const { assetId, sha256 } = await live();
    store.objects.delete(`variants/${assetId}-${sha256}/30.webp`);
    logs.length = 0;
    const response = await buildMedia(assetId);
    expect(problem(response).code).toBe("upstream_unavailable");
    expect(response.body).not.toContain(assetId);
    expect(
      logs.some(
        (line) =>
          line.includes("media object missing") &&
          line.includes(`"assetId":"${assetId}"`),
      ),
    ).toBe(true);
  });
});

it("an image without its live reference fails the export, never ships", async () => {
  // Out of band: a live revision whose image Publish did not record.
  const { assetId } = await asset();
  const { id } = await seedProject(db.as(MIGRATOR_ROLE), "published", {
    body: project({ summary: { en: withImage(assetId) } }).body,
  });
  await readExport();
  await query(
    db.as(MIGRATOR_ROLE),
    "DELETE FROM media_reference WHERE source_item_id = $1",
    [id],
  );
  const response = await app.inject({
    method: "GET",
    url: "/api/export",
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });
  expect(response.statusCode).toBe(500);
  expect(response.body).not.toContain(assetId);
});
