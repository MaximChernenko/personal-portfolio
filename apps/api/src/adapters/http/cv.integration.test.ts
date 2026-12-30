// The downloadable CV over HTTP on real PostgreSQL (story 20.3; AD-4, AD-9,
// AD-16, FR-44): a PDF from its upload to the site build's download, who may
// read it and when, the references through Save, Discard and Publish, the end
// of a file nothing names, and what the database itself refuses.
import { createHash } from "node:crypto";
import {
  CV_DAMAGED_MESSAGE,
  CV_LIMITS,
  CV_TOO_LARGE_MESSAGE,
  CV_TYPE_MESSAGE,
  CV_UNKNOWN_MESSAGE,
  cvDocumentSchema,
  exportSchema,
  MEDIA_FILE_NAME_HEADER,
  NDA_CHECKLIST,
  NDA_CHECKLIST_VERSION,
  ownerCvPath,
  ownerCvPreviewPath,
  problemDocumentSchema,
  profilePreviewSchema,
  type CvDocument,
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
import {
  FRAMED_PDF_HEADERS,
  SECURITY_HEADERS,
} from "#api/adapters/http/security-headers.js";
import { createOwner } from "#api/cli/owner-admin.js";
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
import { testPdf } from "#api/testing/pdf.js";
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

const upload = (file: Buffer, name = "CV.pdf") =>
  app.inject({
    method: "POST",
    url: "/api/profile/cv",
    headers: {
      ...sameOrigin(cookie),
      "content-type": "application/octet-stream",
      [MEDIA_FILE_NAME_HEADER]: encodeURIComponent(name),
    },
    payload: file,
  });

async function stored(text: string): Promise<CvDocument> {
  const response = await upload(testPdf(text));
  expect(response.statusCode).toBe(200);
  return cvDocumentSchema.parse(response.json());
}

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

const asBuild = (url: string) =>
  app.inject({
    method: "GET",
    url,
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });
const pickFrameHeaders = (headers: Readonly<Record<string, string>>) => ({
  "x-frame-options": headers["x-frame-options"],
  "content-security-policy": headers["content-security-policy"],
});
const buildCv = (sha256: string) => asBuild(`/api/export/cv/${sha256}`);

const problem = (response: LightMyRequestResponse) =>
  problemDocumentSchema.parse(response.json());

/** Saves the Profile with this CV, or without one; answers the response. */
async function save(cv?: { sha256: string }) {
  const read = await owner("GET", "/api/profile");
  const { body, governance } = read.json() as {
    body: Record<string, unknown>;
    governance: unknown;
  };
  const rest = { ...body };
  delete rest.cv;
  return owner("PUT", "/api/profile", {
    etag: read.headers.etag as string,
    body: {
      body: cv === undefined ? rest : { ...rest, cv: { sha256: cv.sha256 } },
      governance,
    },
  });
}

async function act(action: "publish" | "discard") {
  const read = await owner("GET", "/api/profile");
  const response = await owner("POST", `/api/profile/${action}`, {
    etag: read.headers.etag as string,
  });
  expect(response.statusCode).toBe(200);
}

async function publish(cv?: { sha256: string }) {
  expect((await save(cv)).statusCode).toBe(200);
  await act("publish");
}

const liveCv = async () => {
  const response = await asBuild("/api/export");
  expect(response.statusCode).toBe(200);
  return {
    cv: exportSchema.parse(response.json()).profile.cv,
    text: response.body,
  };
};

const rows = async (sql: string, values: unknown[] = []) =>
  (await query<Record<string, unknown>>(db.as(MIGRATOR_ROLE), sql, values))
    .rows;
const references = async () =>
  (await rows("SELECT slot, content_hash FROM cv_reference ORDER BY slot")).map(
    (row) => `${String(row.slot)} ${String(row.content_hash)}`,
  );
const documents = async () =>
  (await rows("SELECT content_hash FROM cv_document")).map((row) =>
    String(row.content_hash),
  );
const age = (sha256: string, interval = "25 hours") =>
  rows(
    "UPDATE cv_document SET uploaded_at = uploaded_at - $2::interval WHERE content_hash = $1",
    [sha256, interval],
  );

describe("an upload", () => {
  it("stores the file byte for byte, for the Owner only", async () => {
    const file = testPdf("Uploaded");
    const response = await upload(file, "Резюме, private.pdf");
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const document = cvDocumentSchema.parse(response.json());
    expect(document).toMatchObject({
      sha256: createHash("sha256").update(file).digest("hex"),
      bytes: file.length,
      fileName: "Резюме, private.pdf",
    });

    const read = await owner("GET", `/api/profile/cv/${document.sha256}`);
    expect(read.json()).toEqual(document);
    const served = await owner("GET", ownerCvPath(document.sha256));
    expect(served.statusCode).toBe(200);
    expect(served.rawPayload.equals(file)).toBe(true);
    expect(served.headers).toMatchObject({
      "content-type": "application/pdf",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    });
    expect(served.headers["content-disposition"]).toMatch(/^attachment; /);
    expect(served.headers).toMatchObject(pickFrameHeaders(SECURITY_HEADERS));

    // The CMS's own frame gets the same bytes, and only they may be framed.
    const framed = await owner("GET", ownerCvPreviewPath(document.sha256));
    expect(framed.statusCode).toBe(200);
    expect(framed.rawPayload.equals(file)).toBe(true);
    expect(framed.headers).toMatchObject({
      ...SECURITY_HEADERS,
      ...FRAMED_PDF_HEADERS,
      "content-type": "application/pdf",
      "content-disposition": "inline",
      "cache-control": "private, no-store",
    });
    const absent = await owner("GET", ownerCvPreviewPath("0".repeat(64)));
    expect(problem(absent).code).toBe("not_found");
    expect(absent.headers).toMatchObject(pickFrameHeaders(SECURITY_HEADERS));

    // The same bytes again are the same file, under the new name.
    const again = cvDocumentSchema.parse(
      (await upload(file, "Second.pdf")).json(),
    );
    expect(again).toMatchObject({
      sha256: document.sha256,
      fileName: "Second.pdf",
    });
    expect(await documents()).toEqual([document.sha256]);
    expect(logs.join("")).not.toMatch(/private\.pdf|Second\.pdf/);
  });

  it("is refused in words, and stores nothing", async () => {
    const before = await documents();
    const big = Buffer.concat([
      testPdf(),
      Buffer.alloc(CV_LIMITS.maxBytes),
      Buffer.from("%%EOF"),
    ]);
    for (const [file, code, detail] of [
      [Buffer.from("GIF89a"), "unsupported_media_type", CV_TYPE_MESSAGE],
      [testPdf().subarray(0, -10), "validation_failed", CV_DAMAGED_MESSAGE],
      [big, "payload_too_large", CV_TOO_LARGE_MESSAGE],
    ] as const) {
      const response = await upload(file);
      expect(problem(response)).toMatchObject({ code, detail });
      expect(response.headers["cache-control"]).toBe("private, no-store");
    }
    expect(await documents()).toEqual(before);
  });

  it("may be exactly 5 MB", async () => {
    const start = testPdf("Exactly");
    const file = Buffer.concat([
      start,
      Buffer.alloc(CV_LIMITS.maxBytes - start.length - 5, 0x20),
      Buffer.from("%%EOF"),
    ]);
    const response = await upload(file);
    expect(response.json()).toMatchObject({ bytes: CV_LIMITS.maxBytes });
  });
});

describe("the CV of the Profile", () => {
  it("is private until Publish, by its hash too, and gone after a Publish without it", async () => {
    const first = await stored("First");
    const { text: before } = await liveCv();

    /** 401 for anyone but the Owner, and 404 on the build's route. */
    const expectPrivate = async (sha256: string) => {
      for (const headers of [
        {},
        { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
      ] as Record<string, string>[]) {
        for (const url of [
          `/api/profile/cv/${sha256}`,
          ownerCvPath(sha256),
          ownerCvPreviewPath(sha256),
        ]) {
          const response = await app.inject({ method: "GET", url, headers });
          expect(response.statusCode, url).toBe(401);
          expect(response.headers["cache-control"]).toBe("private, no-store");
          expect(response.headers).toMatchObject(
            pickFrameHeaders(SECURITY_HEADERS),
          );
        }
      }
      const build = await buildCv(sha256);
      expect(problem(build).code).toBe("not_found");
      expect(build.headers["cache-control"]).toBe("no-store");
    };
    await expectPrivate(first.sha256);

    expect((await save(first)).statusCode).toBe(200);
    expect(await references()).toEqual([`working ${first.sha256}`]);
    await expectPrivate(first.sha256);
    expect((await liveCv()).text).toBe(before);

    // Preview has it, with its size and without its name.
    const preview = await owner("GET", "/api/profile/preview");
    expect(profilePreviewSchema.parse(preview.json()).result).toMatchObject({
      status: "ready",
      model: { cv: { sha256: first.sha256, bytes: first.bytes } },
    });
    expect(preview.body).not.toContain("CV.pdf");

    await act("publish");
    expect(await references()).toEqual([`live ${first.sha256}`]);
    const live = await liveCv();
    expect(live.cv).toEqual({ sha256: first.sha256, bytes: first.bytes });
    expect(live.text).not.toMatch(/CV\.pdf|fileName/);
    const served = await buildCv(first.sha256);
    expect(served.statusCode).toBe(200);
    expect(served.headers).toMatchObject({
      "content-type": "application/pdf",
      "cache-control": "no-store",
      "content-disposition": "attachment",
      "x-content-type-options": "nosniff",
    });
    expect(served.rawPayload.equals(testPdf("First"))).toBe(true);

    // The build's credential opens nothing for the Owner's session, and the
    // reverse.
    const asOwner = await owner("GET", `/api/export/cv/${first.sha256}`);
    expect(asOwner.statusCode).toBe(401);

    // A saved replacement changes nothing public; Discard drops it.
    const second = await stored("Second");
    expect((await save(second)).statusCode).toBe(200);
    expect(await references()).toEqual([
      `live ${first.sha256}`,
      `working ${second.sha256}`,
    ]);
    await expectPrivate(second.sha256);
    expect((await liveCv()).text).toBe(live.text);
    await act("discard");
    expect(await references()).toEqual([`live ${first.sha256}`]);

    // Published, the new one replaces it, on the build's route at once.
    await publish(second);
    expect((await liveCv()).cv).toMatchObject({ sha256: second.sha256 });
    expect((await buildCv(second.sha256)).statusCode).toBe(200);
    await expectPrivate(first.sha256);

    await publish();
    expect(await references()).toEqual([]);
    expect((await liveCv()).cv).toBeUndefined();
    await expectPrivate(second.sha256);
  });

  it("that is not stored is a 422 on its field, and changes nothing", async () => {
    const before = (await owner("GET", "/api/profile")).headers.etag;
    const refused = await save({ sha256: "0".repeat(64) });
    expect(problem(refused)).toMatchObject({
      code: "validation_failed",
      errors: [{ path: ["body", "cv"], message: CV_UNKNOWN_MESSAGE }],
    });
    expect((await owner("GET", "/api/profile")).headers.etag).toBe(before);
  });
});

describe("a file nothing names", () => {
  it("goes a day after its last upload, with a Save, Discard or Publish", async () => {
    const live = await stored("Live");
    await publish(live);
    await age(live.sha256);

    for (const action of ["save", "discard", "publish"] as const) {
      const old = await stored(`Old ${action}`);
      const recent = await stored(`Recent ${action}`);
      const renewed = await stored(`Renewed ${action}`);
      if (action !== "save") expect((await save(live)).statusCode).toBe(200);
      await age(old.sha256);
      await age(recent.sha256, "23 hours");
      await age(renewed.sha256);
      await stored(`Renewed ${action}`);
      if (action === "save") expect((await save(live)).statusCode).toBe(200);
      else await act(action);
      const left = await documents();
      expect(left).not.toContain(old.sha256);
      expect(left).toEqual(
        expect.arrayContaining([live.sha256, recent.sha256, renewed.sha256]),
      );
    }
  });

  it("a replaced CV leaves the database with the Publish that replaces it", async () => {
    const old = await stored("Replaced");
    await publish(old);
    await age(old.sha256);
    await publish(await stored("Replacement"));
    expect(await documents()).not.toContain(old.sha256);
  });
});

describe("the database", () => {
  const insert = (role: string, content: Buffer, hash?: string) =>
    query(
      db.as(role),
      "INSERT INTO cv_document (content_hash, content, file_name) VALUES ($1, $2, 'a')",
      [hash ?? createHash("sha256").update(content).digest("hex"), content],
    );

  it("refuses a wrong hash, no PDF and more than 5 MB, for every role", async () => {
    const big = Buffer.concat([testPdf(), Buffer.alloc(CV_LIMITS.maxBytes)]);
    for (const role of [API_ROLE, MIGRATOR_ROLE]) {
      for (const [content, hash] of [
        [testPdf("Hash"), "a".repeat(64)],
        [Buffer.from("PK\x03\x04")],
        [big],
      ] as [Buffer, string?][]) {
        await expect(insert(role, content, hash)).rejects.toMatchObject({
          code: "23514",
        });
      }
    }
  });

  it("keeps a referenced file, and gives portfolio_api only what it uses", async () => {
    const cv = await stored("Kept");
    await publish(cv);
    await expect(
      query(
        db.as(MIGRATOR_ROLE),
        "DELETE FROM cv_document WHERE content_hash = $1",
        [cv.sha256],
      ),
    ).rejects.toMatchObject({ code: "23503" });
    for (const statement of [
      "UPDATE cv_document SET content = content",
      "UPDATE cv_document SET content_hash = content_hash",
      "INSERT INTO cv_document (content_hash, content, file_name, uploaded_at) VALUES ('a', 'a', 'a', now())",
      "UPDATE cv_reference SET slot = 'working'",
      "TRUNCATE cv_reference",
    ]) {
      await expect(
        query(db.as(API_ROLE), statement),
        statement,
      ).rejects.toMatchObject({ code: "42501" });
    }
  });
});

// Last: afterwards every Publish of the Profile needs the checklist.
describe("the NDA rule", () => {
  it("withholds the CV from the build while the live Profile may not be public", async () => {
    const cv = await stored("Sensitive");
    const read = await owner("GET", "/api/profile");
    const { body } = read.json() as { body: Record<string, unknown> };
    const entry = "00000000-0000-4000-8000-000000000003";
    const saved = await owner("PUT", "/api/profile", {
      etag: read.headers.etag as string,
      body: {
        body: {
          ...body,
          cv: { sha256: cv.sha256 },
          experience: [
            {
              id: entry,
              roleTitle: { en: "Synthetic Lead" },
              period: { start: { year: 2024, month: 1 } },
              summary: {
                en: {
                  type: "doc",
                  content: [
                    {
                      type: "paragraph",
                      content: [{ type: "text", text: "Synthetic" }],
                    },
                  ],
                },
              },
              employerDisclosure: "named",
              employerName: "Synthetic Works",
            },
          ],
        },
        governance: { experience: { [entry]: { ndaSensitive: true } } },
      },
    });
    expect(saved.statusCode).toBe(200);
    const published = await owner("POST", "/api/profile/publish", {
      etag: saved.headers.etag as string,
      body: {
        ndaConfirmation: {
          checklistVersion: NDA_CHECKLIST_VERSION,
          confirmedItems: NDA_CHECKLIST.map(({ id }) => id),
        },
      },
    });
    expect(published.statusCode).toBe(200);
    expect((await buildCv(cv.sha256)).statusCode).toBe(200);
    // Out of band: the approval of exactly this version is gone.
    await rows("DELETE FROM nda_confirmation");
    expect(await references()).toEqual([`live ${cv.sha256}`]);
    expect(problem(await buildCv(cv.sha256)).code).toBe("not_found");
  });
});
