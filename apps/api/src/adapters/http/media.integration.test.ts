// Media over HTTP on real PostgreSQL (story 15.1; AD-4, AD-9, AD-16, AD-24):
// one real upload from the phone's file to the served bytes, the Owner-only
// boundary, the references through create, Save, Discard and Publish for both
// types, the publication gate, Preview, and the export that never changes.
import {
  IMAGE_ALT_MESSAGE,
  MEDIA_FILE_NAME_HEADER,
  MEDIA_UNKNOWN_MESSAGE,
  mediaAssetSchema,
  mediaListSchema,
  ownerMediaPath,
  problemDocumentSchema,
  profilePreviewSchema,
  projectPreviewSchema,
  type MediaAsset,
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
import { MemoryMediaStore } from "#api/testing/media-store.js";
import {
  adminHandle,
  enrolmentCode,
  OWNER_EMAIL,
  OWNER_PASSWORD,
  ownerSessionWithCode,
  printedUri,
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
    [
      (output) => {
        const code = enrolmentCode(output);
        used.add(code);
        return code;
      },
    ],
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
  method: "GET" | "POST" | "PUT",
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
    expect(list.items).toEqual([newer, created]);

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

  it("block Publish, leave the live version and the export alone, and go with Discard", async () => {
    const { assetId } = await asset();
    const created = await owner("POST", "/api/projects", { body: project() });
    const { id } = created.json() as { id: string };
    const url = `/api/projects/${id}`;
    const published = await owner("POST", `${url}/publish`, {
      etag: created.headers.etag as string,
    });
    expect(published.statusCode).toBe(200);
    const exported = await readExport();

    const save = async (etag: string, body: unknown) => {
      const response = await owner("PUT", url, { etag, body });
      expect(response.statusCode).toBe(200);
      return response.headers.etag as string;
    };
    // Missing alt text first, on its field; then the gate.
    let etag = await save(
      published.headers.etag as string,
      project({ role: { en: withImage(assetId, { alt: "" }) } }),
    );
    expect(await readExport()).toBe(exported);
    expect(
      problem(await owner("POST", `${url}/publish`, { etag })),
    ).toMatchObject({
      code: "validation_failed",
      errors: [{ path: ["body", "role", "en"], message: IMAGE_ALT_MESSAGE }],
    });
    etag = await save(etag, project({ role: { en: withImage(assetId) } }));
    const refused = await owner("POST", `${url}/publish`, { etag });
    expect(problem(refused).code).toBe("media_publish_blocked");
    // Nothing changed: the draft, its reference, the live version.
    const read = await owner("GET", url);
    expect(read.headers.etag).toBe(etag);
    expect(read.json()).toMatchObject({
      contentState: "published_with_pending_changes",
    });
    expect(await references(id)).toEqual([`working ${assetId}`]);
    expect(await readExport()).toBe(exported);

    const discarded = await owner("POST", `${url}/discard`, { etag });
    expect(discarded.statusCode).toBe(200);
    expect(await references(id)).toEqual([]);

    // Without the image, Publish works again.
    etag = await save(
      discarded.headers.etag as string,
      project({
        role: { en: withImage(assetId, { alt: "", decorative: true }) },
      }),
    );
    expect(problem(await owner("POST", `${url}/publish`, { etag })).code).toBe(
      "media_publish_blocked",
    );
    etag = await save(etag, project({ role: { en: text("Changed") } }));
    const again = await owner("POST", `${url}/publish`, { etag });
    expect(again.statusCode).toBe(200);
    expect(await references(id)).toEqual([]);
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

    const etag = saved.headers.etag as string;
    expect(
      problem(await owner("POST", "/api/profile/publish", { etag })).code,
    ).toBe("media_publish_blocked");
    expect(await readExport()).toBe(exported);
    expect(
      (await owner("POST", "/api/profile/discard", { etag })).statusCode,
    ).toBe(200);
    expect(await references(current.id)).toEqual([]);
  });
});

it("an image that reached a live revision fails the export, never ships", async () => {
  // Out of band, past the gate: the second, independent refusal.
  const { assetId } = await asset();
  const created = await owner("POST", "/api/projects", { body: project() });
  const { id } = created.json() as { id: string };
  await owner("POST", `/api/projects/${id}/publish`, {
    etag: created.headers.etag as string,
  });
  await readExport();
  const migrator = db.as(MIGRATOR_ROLE);
  await query(
    migrator,
    `ALTER TABLE published_revision DISABLE TRIGGER published_revision_immutable;
     UPDATE published_revision SET body = jsonb_set(body, '{summary,en}', '${JSON.stringify(withImage(assetId))}'::jsonb)
      WHERE item_id = ${id};
     ALTER TABLE published_revision ENABLE ALWAYS TRIGGER published_revision_immutable;`,
  );
  const response = await app.inject({
    method: "GET",
    url: "/api/export",
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });
  expect(response.statusCode).toBe(500);
  expect(response.body).not.toContain(assetId);
});
