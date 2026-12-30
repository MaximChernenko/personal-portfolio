// The Profile Singleton on real PostgreSQL (story 13.1; AD-4, AD-5, AD-10,
// AD-13): the 0010 seed (one consistent Published first revision with
// exactly today's identity), re-running 0010 as a no-op that never
// overwrites a changed Profile, the singleton index, and one HTTP-to-database
// path per lifecycle behaviour (Save, Publish, Discard, 412, 428, 422, 409),
// Profile Preview and the live identity in Project Preview, and the
// deployment status of the seed. The shared lock and ETag machinery itself
// is covered by the Project suites.
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  exportSchema,
  type ProfileRenderLocale,
  profileItemSchema,
  profilePreviewSchema,
  profilePublishSchema,
  projectItemSchema,
  projectPreviewSchema,
  sitePublicationSchema,
  staleWriteProblemSchema,
  type ProfileBody,
  type ProfileSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import {
  migrate,
  MIGRATIONS_DIR,
  MIGRATOR_ROLE,
} from "#api/adapters/db/migrator.js";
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
import type { SiteStub } from "#api/testing/site-stub.js";
import {
  buildTestApp,
  siteStubFor,
  TEST_EXPORT_CREDENTIAL,
} from "#api/testing/test-app.js";

const PROFILE = "/__test/api/profile";
const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };
const SEED_SQL = readFileSync(
  path.join(MIGRATIONS_DIR, "0010_profile.sql"),
  "utf8",
);

/** The site fixture's identity: what the site showed before the Profile. */
const FIXTURE = exportSchema.parse(
  JSON.parse(
    readFileSync(
      new URL("../../../../site/fixtures/site-export.json", import.meta.url),
      "utf8",
    ),
  ),
).profile;

/** The seeded body, exactly (Owner D2). */
const SEED_BODY: ProfileBody = {
  name: { en: FIXTURE.locales.en.name, uk: FIXTURE.locales.uk.name },
  professionalTitle: {
    en: FIXTURE.locales.en.professionalTitle,
    uk: FIXTURE.locales.uk.professionalTitle,
  },
  introduction: {
    en: FIXTURE.locales.en.introduction,
    uk: FIXTURE.locales.uk.introduction,
  },
  email: FIXTURE.contact.email!.text,
  githubUrl: FIXTURE.contact.github!.href,
  linkedinUrl: FIXTURE.contact.linkedin!.href,
};

/** The seed's model: the fixture's identity, without the v3 sections. */
function seedPage(page: ProfileRenderLocale): ProfileRenderLocale {
  const identity: ProfileRenderLocale = {
    ...page,
    experience: [],
    skills: [],
    education: [],
  };
  delete identity.primaryExpertise;
  return identity;
}

const SEED_MODEL = {
  ...FIXTURE,
  locales: {
    en: seedPage(FIXTURE.locales.en),
    uk: seedPage(FIXTURE.locales.uk),
  },
  // Its Experience's image goes with it (story 15.2).
  media: undefined,
  // The seed has no CV (story 20.3).
  cv: undefined,
};

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let stub: SiteStub;
let admin: AdminHandle | undefined;
/** Every API log line of the current test's app. */
let logs: string[] = [];

async function fresh(): Promise<void> {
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
  logs = [];
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: (line: string) => void logs.push(line) },
    siteStub: stub,
  });
  admin = undefined;
}

/** The Owner's session, for the `owner`-only routes (Preview, status). */
async function ownerSession(): Promise<string> {
  admin = adminHandle(db.url(ADMIN_ROLE));
  const used = new Set<string>();
  const io = new ScriptedIo(
    [OWNER_PASSWORD, OWNER_PASSWORD],
    [recordedEnrolmentCode(used)],
  );
  await createOwner(admin.deps(io), { email: OWNER_EMAIL, name: "Owner" });
  return ownerSessionWithCode(app, unusedCode(printedUri(io.output), used));
}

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
  await fresh();
});

afterAll(teardown);

/** 0010 again, as the migrator runs it: in one transaction. */
const rerunSeed = () =>
  query(db.as(MIGRATOR_ROLE), `BEGIN;\n${SEED_SQL}\nCOMMIT;`);

async function sql<Row extends Record<string, unknown>>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return (await query<Row>(db.admin(), text, values)).rows;
}

/** Every stored fact of the Profile and site_state, for before/after. */
async function snapshot() {
  return {
    items: await sql(
      `SELECT id, type, edit_version, content_state, live_revision_id,
              live_content_version, first_published_at, working_body,
              working_governance, working_schema_version, working_saved_at,
              discarded_at
         FROM content_item WHERE type = 'profile' ORDER BY id`,
    ),
    revisions: await sql(
      `SELECT r.id, r.revision_no, r.schema_version, r.body::text AS body,
              r.governance::text AS governance, r.available_locales,
              r.nda_effective_sensitive, r.slug, r.published_at
         FROM published_revision r JOIN content_item i ON i.id = r.item_id
        WHERE i.type = 'profile' ORDER BY r.id`,
    ),
    site: await sql("SELECT content_version FROM site_state"),
  };
}

const read = () => app.inject({ url: PROFILE });

async function etag(): Promise<string> {
  const response = await read();
  expect(response.statusCode).toBe(200);
  return response.headers.etag as string;
}

function save(
  payload: unknown,
  ifMatch: string | undefined,
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "PUT",
    url: PROFILE,
    headers: {
      ...JSON_HEADERS,
      ...(ifMatch === undefined ? {} : { "if-match": ifMatch }),
    },
    payload: JSON.stringify(payload),
  });
}

const post = (action: "discard" | "publish", ifMatch?: string) =>
  app.inject({
    method: "POST",
    url: `${PROFILE}/${action}`,
    headers: ifMatch === undefined ? {} : { "if-match": ifMatch },
  });

const EDITED: ProfileSave = {
  body: { ...SEED_BODY, name: { en: "Edited Name", uk: "Змінене ім'я" } },
  governance: {},
};

describe("the 0010 seed (Owner D2)", () => {
  it("is one Published Profile at revision 1 with exactly today's identity, valid under the publish tier", async () => {
    const response = await read();
    expect(response.statusCode).toBe(200);
    const item = profileItemSchema.parse(response.json());
    expect(item).toMatchObject({
      contentState: "published",
      savedAt: null,
      governance: {},
    });
    expect(item.body).toEqual(SEED_BODY);
    expect(
      profilePublishSchema.safeParse({ body: item.body, governance: {} })
        .success,
    ).toBe(true);

    const { items, revisions, site } = await snapshot();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      edit_version: "2",
      content_state: "published",
      live_content_version: "1",
      working_body: null,
      discarded_at: null,
    });
    expect(items[0].first_published_at).toBeInstanceOf(Date);
    expect(revisions).toEqual([
      expect.objectContaining({
        revision_no: 1,
        schema_version: 1,
        governance: "{}",
        available_locales: ["en", "uk"],
        nda_effective_sensitive: false,
        slug: "profile",
      }),
    ]);
    expect(items[0].live_revision_id).toBe(revisions[0].id);
    expect(site).toEqual([{ content_version: "1" }]);
    // The fixed slug never enters the registry.
    expect(await sql("SELECT * FROM slug_registry")).toEqual([]);
  });

  it("re-running 0010 changes nothing, also after the Profile was edited and published", async () => {
    const seeded = await snapshot();
    await rerunSeed();
    expect(await snapshot()).toEqual(seeded);

    expect((await save(EDITED, await etag())).statusCode).toBe(200);
    expect((await post("publish", await etag())).statusCode).toBe(200);
    expect((await save(seedSave(), await etag())).statusCode).toBe(200);
    const changed = await snapshot();
    await rerunSeed();
    expect(await snapshot()).toEqual(changed);
  });

  it("the partial unique index refuses a second Profile, for every role", async () => {
    for (const config of [db.as(MIGRATOR_ROLE), db.as(API_ROLE)]) {
      await expect(
        query(
          config,
          `INSERT INTO content_item
             (type, working_body, working_governance, working_schema_version, working_saved_at)
           VALUES ('profile', '{}', '{}', 1, now())`,
        ),
      ).rejects.toMatchObject({ code: "23505" });
    }
  });

  it("is Not yet deployed until the served version reaches it, then Live, never Deploying without a run", async () => {
    const session = await ownerSession();
    const status = async () => {
      const response = await app.inject({
        url: "/api/site/publication",
        headers: { cookie: session },
      });
      expect(response.statusCode).toBe(200);
      const [item] = sitePublicationSchema.parse(response.json()).items;
      return item;
    };
    stub.set({ site: { kind: "version", contentVersion: 0 } });
    expect(await status()).toMatchObject({
      status: "not_yet_deployed",
      slug: "profile",
    });
    stub.set({ site: { kind: "unreadable" } });
    expect((await status()).status).toBe("status_unavailable");
    stub.set({ site: { kind: "version", contentVersion: 1 } });
    expect((await status()).status).toBe("live");
    expect(stub.dispatches).toBe(0);
  });
});

function seedSave(): ProfileSave {
  return { body: SEED_BODY, governance: {} };
}

describe("Save, Publish, Discard (one HTTP-to-database path each)", () => {
  it("Save: 200 with Pending Changes and a new ETag; the live revision is untouched", async () => {
    const before = await snapshot();
    const current = await etag();
    const response = await save(
      { body: { name: { en: "Partial" } }, governance: {} },
      current,
    );
    expect(response.statusCode).toBe(200);
    const item = profileItemSchema.parse(response.json());
    expect(item.contentState).toBe("published_with_pending_changes");
    expect(item.body).toEqual({ name: { en: "Partial" } });
    expect(response.headers.etag).not.toBe(current);
    expect(response.headers.etag).toBe(await etag());
    const after = await snapshot();
    expect(after.revisions).toEqual(before.revisions);
    expect(after.items[0].edit_version).toBe("3");
    expect(after.site).toEqual(before.site);
  });

  it("Save: 422 with field errors and nothing changed; 428 without If-Match; 412 with its reason", async () => {
    const before = await snapshot();
    const current = await etag();
    const invalid = await save(
      {
        body: { githubUrl: "https://github.com.evil.example/x" },
        governance: {},
      },
      current,
    );
    expect(invalid.statusCode).toBe(422);
    expect(invalid.json().errors).toContainEqual(
      expect.objectContaining({ path: ["body", "githubUrl"] }),
    );
    const governed = await save(
      { body: {}, governance: { ndaSensitive: false } },
      current,
    );
    expect(governed.statusCode).toBe(422);
    expect((await save(EDITED, undefined)).statusCode).toBe(428);
    expect(await snapshot()).toEqual(before);

    expect((await save(EDITED, current)).statusCode).toBe(200);
    const stale = await save(seedSave(), current);
    expect(stale.statusCode).toBe(412);
    expect(staleWriteProblemSchema.parse(stale.json()).reason).toBe(
      "saved_elsewhere",
    );
    expect(stale.headers.etag).toBe(await etag());
  });

  it("Publish: revision 2, content_version + 1, one dispatch, and the export shows it", async () => {
    expect((await save(EDITED, await etag())).statusCode).toBe(200);
    const response = await post("publish", await etag());
    expect(response.statusCode).toBe(200);
    const item = profileItemSchema.parse(response.json());
    expect(item).toMatchObject({ contentState: "published", savedAt: null });
    expect(item.body.name).toEqual(EDITED.body.name);
    const { items, revisions, site } = await snapshot();
    expect(revisions.map((row) => row.revision_no)).toEqual([1, 2]);
    expect(revisions[1]).toMatchObject({
      slug: "profile",
      available_locales: ["en", "uk"],
      nda_effective_sensitive: false,
    });
    expect(site).toEqual([{ content_version: "2" }]);
    expect(items[0]).toMatchObject({
      live_revision_id: revisions[1].id,
      live_content_version: "2",
      working_body: null,
    });
    expect(stub.dispatches).toBe(1);
    expect(await sql("SELECT * FROM slug_registry")).toEqual([]);
  });

  it("Publish: 409 without a Working Copy, 422 with the publish tier's issues, and non-empty governance refused before any write", async () => {
    const nothing = await post("publish", await etag());
    expect(nothing.statusCode).toBe(409);
    expect(nothing.json().code).toBe("conflict");

    expect(
      (
        await save(
          { body: { name: { uk: "Лише" } }, governance: {} },
          await etag(),
        )
      ).statusCode,
    ).toBe(200);
    const invalid = await post("publish", await etag());
    expect(invalid.statusCode).toBe(422);
    expect(
      invalid.json().errors.map((error: { path: unknown }) => error.path),
    ).toEqual([
      ["body", "name", "en"],
      ["body", "professionalTitle", "en"],
      ["body", "introduction", "en"],
    ]);

    // Written outside the API, which refuses it at the save tier: the
    // publish tier (which re-runs the save tier) refuses it first, before the
    // NDA gate (fail-closed either way; the gate's Profile branch is
    // unit-tested in domain/nda.test.ts).
    await sql(
      `UPDATE content_item SET working_body = $1, working_governance = '{"ndaSensitive": false}',
              edit_version = edit_version + 1 WHERE type = 'profile'`,
      [JSON.stringify(SEED_BODY)],
    );
    const governed = await post("publish", await etag());
    expect(governed.statusCode).toBe(422);
    expect(governed.json().errors).toContainEqual(
      expect.objectContaining({ path: ["governance"] }),
    );
    expect((await snapshot()).revisions).toHaveLength(1);
    expect(stub.dispatches).toBe(0);
  });

  it("Discard: the live revision stays byte-identical; 409 when there is nothing to discard", async () => {
    const before = await snapshot();
    expect((await save(EDITED, await etag())).statusCode).toBe(200);
    const response = await post("discard", await etag());
    expect(response.statusCode).toBe(200);
    const item = profileItemSchema.parse(response.json());
    expect(item).toMatchObject({ contentState: "published", savedAt: null });
    expect(item.body).toEqual(SEED_BODY);
    const after = await snapshot();
    expect(after.revisions).toEqual(before.revisions);
    expect(after.site).toEqual(before.site);
    expect(after.items[0].discarded_at).toBeInstanceOf(Date);

    const again = await post("discard", await etag());
    expect(again.statusCode).toBe(409);
    expect((await post("discard")).statusCode).toBe(428);
  });

  it("the Project routes never reach the Profile", async () => {
    const [{ id }] = await sql<{ id: string }>(
      "SELECT id FROM content_item WHERE type = 'profile'",
    );
    expect((await app.inject({ url: `${PROJECTS}/${id}` })).statusCode).toBe(
      404,
    );
    const list = await app.inject({ url: PROJECTS });
    expect(list.json().items).toEqual([]);
  });
});

describe("Preview", () => {
  const ownerGet = (url: string, cookie: string | null) =>
    app.inject({ url, headers: cookie === null ? {} : { cookie } });

  it("Profile Preview renders the saved Working Copy, Owner-only and uncached; 409 without one", async () => {
    expect((await ownerGet("/api/profile/preview", null)).statusCode).toBe(401);
    const session = await ownerSession();
    const nothing = await ownerGet("/api/profile/preview", session);
    expect(nothing.statusCode).toBe(409);

    expect((await save(EDITED, await etag())).statusCode).toBe(200);
    const response = await ownerGet("/api/profile/preview", session);
    expect(response.statusCode).toBe(200);
    expect(response.headers["cache-control"]).toBe("private, no-store");
    const preview = profilePreviewSchema.parse(response.json());
    expect(preview.result.status).toBe("ready");
    if (preview.result.status !== "ready") return;
    expect(preview.result.model.locales.en.name).toBe("Edited Name");
    expect(preview.result.model.contact).toEqual(FIXTURE.contact);
  });

  it("Project Preview shows the live Profile, never its Working Copy", async () => {
    expect((await save(EDITED, await etag())).statusCode).toBe(200);
    const created = await app.inject({
      method: "POST",
      url: PROJECTS,
      headers: JSON_HEADERS,
      payload: JSON.stringify({
        body: {
          title: { en: "Synthetic project" },
          summary: {
            en: {
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "S." }] },
              ],
            },
          },
          role: {
            en: {
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "R." }] },
              ],
            },
          },
          keyOutcomes: {
            en: {
              type: "doc",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "K." }] },
              ],
            },
          },
        },
        governance: { evidenceLabel: "personal" },
      }),
    });
    const { id } = projectItemSchema.parse(created.json());
    const response = await ownerGet(
      `/api/projects/${id}/preview`,
      await ownerSession(),
    );
    expect(response.statusCode).toBe(200);
    const preview = projectPreviewSchema.parse(response.json());
    expect(preview.result.status).toBe("ready");
    if (preview.result.status !== "ready") return;
    expect(preview.result.profile).toEqual(SEED_MODEL);
    expect(JSON.stringify(preview)).not.toContain("Edited Name");
  });
});

// ------------------------------------------------------------ story 13.3

/** Synthetic sentinels: an Anonymized employer name and the entry ids. */
const SENTINEL_NAME = "Quillfeather Analytics";
const ANON_ID = "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b";
const NAMED_ID = "1c6f9b63-8d2e-4a4f-8b2c-3d4e5f6a7b8c";

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    { type: "paragraph" as const, content: [{ type: "text" as const, text }] },
  ],
});

/** A full, bilingual, publishable Profile with both disclosures. */
function sectionsSave(
  flags: Record<string, boolean> = {},
  summary: RichText = doc("Built synthetic tools."),
): ProfileSave {
  return {
    body: {
      ...SEED_BODY,
      primaryExpertise: { en: "Synthetic systems", uk: "Синтетичні системи" },
      experience: [
        {
          id: ANON_ID,
          roleTitle: { en: "Synthetic Engineer", uk: "Синтетичний інженер" },
          period: {
            start: { year: 2019, month: 1 },
            end: { year: 2022, month: 2 },
          },
          summary: { en: summary, uk: doc("Будував.") },
          employerDisclosure: "anonymized",
          employerName: SENTINEL_NAME,
          employerDescriptor: {
            en: "A synthetic analytics company",
            uk: "Синтетична аналітична компанія",
          },
        },
        {
          id: NAMED_ID,
          roleTitle: { en: "Synthetic Lead", uk: "Синтетичний лідер" },
          period: { start: { year: 2022, month: 3 } },
          summary: { en: doc("Led."), uk: doc("Керував.") },
          employerDisclosure: "named",
          employerName: "Synthetic Works",
        },
      ],
      skills: [
        {
          name: { en: "Languages", uk: "Мови" },
          skills: [{ en: "TypeScript", uk: "TypeScript" }],
        },
      ],
      education: [
        {
          institution: { en: "Synthetic University", uk: "Університет" },
          qualification: { en: "BSc", uk: "Бакалавр" },
        },
      ],
    },
    governance: {
      experience: {
        [ANON_ID]: { ndaSensitive: flags[ANON_ID] ?? false },
        [NAMED_ID]: { ndaSensitive: flags[NAMED_ID] ?? false },
      },
    },
  };
}

/** No Owner-only value of the sections in `text`. */
function expectNoPrivateValue(text: string) {
  for (const value of [
    SENTINEL_NAME,
    ANON_ID,
    NAMED_ID,
    "employerName",
    "employerDisclosure",
    "employerDescriptor",
    "ndaSensitive",
  ]) {
    expect(text).not.toContain(value);
  }
}

describe("Experience, Skills and Education (story 13.3)", () => {
  it("Anonymized Publish: the export and both Previews carry the descriptor, never the name, ids or flags", async () => {
    expect((await save(sectionsSave(), await etag())).statusCode).toBe(200);
    const published = await post("publish", await etag());
    expect(published.statusCode).toBe(200);
    const { revisions } = await snapshot();
    expect(revisions[1]).toMatchObject({
      available_locales: ["en", "uk"],
      nda_effective_sensitive: false,
    });

    const exported = await app.inject({
      url: "/api/export",
      headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
    });
    expect(exported.statusCode).toBe(200);
    expectNoPrivateValue(exported.body);
    const model = exportSchema.parse(exported.json()).profile;
    expect(model.locales.en.experience.map((entry) => entry.employer)).toEqual([
      "Synthetic Works",
      "A synthetic analytics company",
    ]);
    expect(model.locales.uk.skills).toEqual([
      { name: "Мови", skills: ["TypeScript"] },
    ]);

    // Profile Preview of the same content saved again.
    expect((await save(sectionsSave(), await etag())).statusCode).toBe(200);
    const session = await ownerSession();
    const profilePreview = await app.inject({
      url: "/api/profile/preview",
      headers: { cookie: session },
    });
    expect(profilePreview.statusCode).toBe(200);
    expect(
      profilePreviewSchema.parse(profilePreview.json()).result.status,
    ).toBe("ready");
    expectNoPrivateValue(profilePreview.body);

    // Project Preview renders the live Profile.
    const created = await app.inject({
      method: "POST",
      url: PROJECTS,
      headers: JSON_HEADERS,
      payload: JSON.stringify({
        body: {
          title: { en: "Synthetic project" },
          summary: { en: doc("S.") },
          role: { en: doc("R.") },
          keyOutcomes: { en: doc("K.") },
        },
        governance: { evidenceLabel: "personal" },
      }),
    });
    const { id } = projectItemSchema.parse(created.json());
    const projectPreview = await app.inject({
      url: `/api/projects/${id}/preview`,
      headers: { cookie: session },
    });
    expect(projectPreview.statusCode).toBe(200);
    const parsed = projectPreviewSchema.parse(projectPreview.json());
    expect(
      parsed.result.status === "ready" &&
        parsed.result.profile.locales.en.experience.length,
    ).toBe(2);
    expectNoPrivateValue(projectPreview.body);
    for (const line of logs) expectNoPrivateValue(line);
  });

  it("the Anonymized-name check answers 422 naming only the field; Save keeps the content; no name in the body or the log", async () => {
    const leaking = sectionsSave(
      {},
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Worked at Quill" },
              {
                type: "text",
                text: "feather Analytics",
                marks: [{ type: "bold" }],
              },
            ],
          },
        ],
      },
    );
    expect((await save(leaking, await etag())).statusCode).toBe(200);
    const before = await snapshot();
    const refused = await post("publish", await etag());
    expect(refused.statusCode).toBe(422);
    expect(refused.json().errors).toEqual([
      {
        path: ["body", "experience", 0, "summary", "en"],
        message: "Contains an Anonymized employer name",
      },
    ]);
    expect(refused.body.toLowerCase()).not.toContain("quillfeather");
    for (const line of logs)
      expect(line.toLowerCase()).not.toContain("quillfeather");
    expect(await snapshot()).toEqual(before);
    expect(stub.dispatches).toBe(0);
    // Nothing is redacted: the Working Copy holds what was entered.
    const item = profileItemSchema.parse((await read()).json());
    expect(JSON.stringify(item.body.experience?.[0]?.summary)).toContain(
      "feather Analytics",
    );
  });

  it("an NDA-flagged entry: Publish answers 409 nda_publish_blocked and changes nothing", async () => {
    expect(
      (await save(sectionsSave({ [NAMED_ID]: true }), await etag())).statusCode,
    ).toBe(200);
    const before = await snapshot();
    const refused = await post("publish", await etag());
    expect(refused.statusCode).toBe(409);
    expect(refused.json().code).toBe("nda_publish_blocked");
    expect(refused.body).not.toContain(SENTINEL_NAME);
    expect(await snapshot()).toEqual(before);
    expect(before.items[0].working_body).not.toBeNull();
    expect(stub.dispatches).toBe(0);
  });

  it.each<[string, (save: ProfileSave) => void, unknown[]]>([
    [
      "an entry without a flag",
      (s) => {
        s.governance = { experience: { [ANON_ID]: { ndaSensitive: false } } };
      },
      ["governance", "experience", NAMED_ID],
    ],
    [
      "a flag without an entry",
      (s) => {
        s.body.experience = s.body.experience!.slice(0, 1);
      },
      ["governance", "experience", NAMED_ID],
    ],
    [
      "duplicate ids",
      (s) => {
        s.body.experience![1]!.id = ANON_ID;
        s.governance = { experience: { [ANON_ID]: { ndaSensitive: false } } };
      },
      ["body", "experience", 1, "id"],
    ],
  ])(
    "the save tier refuses %s with 422 and changes nothing",
    async (_name, edit, path) => {
      const payload = sectionsSave();
      edit(payload);
      const before = await snapshot();
      const refused = await save(payload, await etag());
      expect(refused.statusCode).toBe(422);
      expect(refused.json().errors).toContainEqual(
        expect.objectContaining({ path }),
      );
      expect(await snapshot()).toEqual(before);
    },
  );

  it("an English-only skill makes the Profile an English Fallback in Ukrainian", async () => {
    const payload = sectionsSave();
    payload.body.skills![0]!.skills.push({ en: "SQL" });
    expect((await save(payload, await etag())).statusCode).toBe(200);
    expect((await post("publish", await etag())).statusCode).toBe(200);
    const { revisions } = await snapshot();
    expect(revisions[1]!.available_locales).toEqual(["en"]);
  });
});
