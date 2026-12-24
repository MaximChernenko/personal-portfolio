// Unpublish and Delete over HTTP on real PostgreSQL (story 12.1; AD-4, AD-5,
// AD-7, AD-8, AD-11). The production handlers run as the test root's public
// twins, as portfolio_api; the removal's status is read through the owner
// route's own reader. The check from outside runs through its production
// handler on the stub site (site-stub.ts), with short pauses between passes.
import {
  exportSchema,
  FEATURED_NOT_PUBLISHED_MESSAGE,
  itemReferencedProblemSchema,
  LOCALES,
  mediaPath,
  pageFilePaths,
  placedAssetIds,
  projectItemSchema,
  projectRichTexts,
  sitePublicationSchema,
  staleWriteProblemSchema,
  type MediaRef,
  type ProfileSave,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import {
  seedMediaAsset,
  seedProject,
  type SeededState,
} from "#api/testing/lifecycle-seed.js";
import {
  readRemovalTarget,
  recordRemovalCheck,
} from "#api/application/removal-check.js";
import { dispatchSite } from "#api/application/site-dispatch.js";
import type { CheckOutcome } from "#api/domain/removal.js";
import { TEST_SITE_ACCESS, type SiteStub } from "#api/testing/site-stub.js";
import {
  buildTestApp,
  siteStubFor,
  TEST_EXPORT_CREDENTIAL,
  TEST_PUBLIC_SITE_ORIGIN,
} from "#api/testing/test-app.js";
import { publicationReader } from "./site.js";

const PROJECTS = "/__test/api/projects";
const PROFILE = "/__test/api/profile";
const JSON_HEADERS = { "content-type": "application/json" };

const asset = (n: number): MediaRef => ({
  assetId: `00000000-0000-4000-8000-00000000000${n}`,
  sha256: String(n).repeat(64),
  width: 1200,
  height: 800,
  variantWidths: [640],
});
const OWN = asset(1);
const SHARED = asset(2);

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let stub: SiteStub;
let count = 0;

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
  stub = siteStubFor(database);
  app = await buildTestApp({
    database,
    lookups: { count: 0 },
    logStream: { write: () => undefined },
    siteStub: stub,
  });
  for (const media of [OWN, SHARED]) {
    await seedMediaAsset(db.as(MIGRATOR_ROLE), media);
  }
});

beforeEach(() => {
  stub.reset();
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

async function sql<Row extends pg.QueryResultRow>(
  text: string,
  values: unknown[] = [],
): Promise<Row[]> {
  return (await query<Row>(db.admin(), text, values)).rows;
}

const doc = (text: string, ...images: MediaRef[]): RichText => ({
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text }] },
    ...images.map((image) => ({
      type: "image" as const,
      attrs: {
        assetId: image.assetId,
        alt: "",
        decorative: true,
        illustrative: false,
      },
    })),
  ],
});

const content = (title: string, ...images: MediaRef[]): ProjectSave => ({
  body: {
    title: { en: title },
    summary: { en: doc(`${title} summary`) },
    role: { en: doc(`${title} role`) },
    keyOutcomes: { en: doc(`${title} outcomes`, ...images) },
  },
  governance: { evidenceLabel: "personal" },
});

/** A seeded Project with its own title and slug. */
async function seed(state: SeededState, ...images: MediaRef[]) {
  const slug = `item-${(count += 1)}`;
  const saved = content(slug, ...images);
  const seeded = await seedProject(db.as(MIGRATOR_ROLE), state, {
    ...saved,
    slug,
  });
  return { ...seeded, slug, content: saved };
}

async function draft(title: string): Promise<string> {
  const created = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(content(title)),
  });
  expect(created.statusCode).toBe(201);
  return (created.json() as { id: string }).id;
}

async function etag(url: string): Promise<string> {
  const response = await app.inject({ url });
  expect(response.statusCode, response.body).toBe(200);
  return response.headers.etag as string;
}

const item = (id: string) => `${PROJECTS}/${id}`;

async function unpublish(
  id: string,
  ifMatch?: string,
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "POST",
    url: `${item(id)}/unpublish`,
    headers: { "if-match": ifMatch ?? (await etag(item(id))) },
  });
}

async function remove(
  id: string,
  ifMatch?: string,
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "DELETE",
    url: item(id),
    headers: { "if-match": ifMatch ?? (await etag(item(id))) },
  });
}

async function publish(url: string): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "POST",
    url: `${url}/publish`,
    headers: { "if-match": await etag(url) },
  });
}

async function put(
  url: string,
  payload: ProjectSave | ProfileSave,
  ifMatch?: string,
): Promise<LightMyRequestResponse> {
  return app.inject({
    method: "PUT",
    url,
    headers: { ...JSON_HEADERS, "if-match": ifMatch ?? (await etag(url)) },
    payload: JSON.stringify(payload),
  });
}

async function ok(response: Promise<LightMyRequestResponse>) {
  const answer = await response;
  expect(answer.statusCode, answer.body).toBe(200);
  return answer;
}

/** Saves the Profile with these featured Projects. */
const feature = (...ids: string[]) =>
  ok(
    put(PROFILE, {
      body: {
        name: { en: "Synthetic Owner" },
        professionalTitle: { en: "Synthetic Engineer" },
        introduction: { en: ["One paragraph."] },
        ...(ids.length === 0 ? {} : { featuredProjects: ids }),
      },
      governance: {},
    }),
  );

const profileId = async () =>
  (
    await sql<{ id: string }>(
      "SELECT id FROM content_item WHERE type = 'profile'",
    )
  )[0]!.id;

/** The content tables and `site_state`'s version, as text. */
async function everything(): Promise<unknown> {
  const [row] = await sql(
    `SELECT
       (SELECT array_agg(i::text ORDER BY i.id) FROM content_item i) AS items,
       (SELECT array_agg(r::text ORDER BY r.id) FROM published_revision r) AS revisions,
       (SELECT array_agg(c::text ORDER BY c::text) FROM content_reference c) AS refs,
       (SELECT array_agg(m::text ORDER BY m::text) FROM media_reference m) AS media,
       (SELECT array_agg(v::text ORDER BY v::text) FROM item_removal v) AS removals,
       (SELECT array_agg(g::text ORDER BY g::text) FROM slug_registry g) AS slugs,
       (SELECT content_version FROM site_state) AS version`,
  );
  return row;
}

async function row(id: string) {
  const [found] = await sql(
    `SELECT i.live_revision_id, i.edit_version::int AS edit_version,
            i.first_published_at, i.working_body, i.working_saved_at,
            i.unpublished_at, i.discarded_at, i.live_content_version,
            (SELECT content_version::int FROM site_state) AS content_version
       FROM content_item i WHERE i.id = $1`,
    [id],
  );
  return found!;
}

async function removalOf(id: string) {
  const reader = publicationReader({
    database,
    github: stub.githubPort(),
    siteVersion: stub.siteVersionPort("https://site.example"),
    publicSiteOrigin: "https://site.example",
    cacheMs: 0,
  });
  return (await reader.read()).removals.find((entry) => entry.id === id);
}

/** The last requested deployment has succeeded. */
const deployed = () =>
  stub.set({
    run: { kind: "run", status: "completed", conclusion: "success" },
  });

const check = (id: string, payload?: unknown) =>
  app.inject({
    method: "POST",
    url: `/__test/api/site/removals/${id}/check`,
    ...(payload === undefined
      ? {}
      : { headers: JSON_HEADERS, payload: JSON.stringify(payload) }),
  });

/** Checks the removal; its status afterwards, as the response has it. */
async function checked(id: string, payload?: unknown) {
  const response = await ok(check(id, payload));
  return sitePublicationSchema
    .parse(response.json())
    .removals.find((entry) => entry.id === id);
}

/** Verified the only way there is: a check that finds every address gone. */
async function verify(id: string): Promise<void> {
  deployed();
  stub.set({ pages: "gone" });
  expect(await checked(id)).toMatchObject({ status: "verified" });
}

/** The site's addresses the stub was asked for since `from`. */
const askedSince = (from: number) =>
  stub.requests
    .slice(from)
    .map(({ url }) => new URL(url))
    .filter(
      ({ hostname, pathname }) =>
        hostname !== "api.github.com" && pathname !== "/version.json",
    );

const mediaSlots = (id: string) =>
  sql<{ slot: string; asset: string }>(
    `SELECT slot, asset_id AS asset FROM media_reference
      WHERE source_item_id = $1 ORDER BY slot, asset_id`,
    [id],
  );

async function exported() {
  const response = await app.inject({
    url: "/api/export",
    headers: { authorization: `Bearer ${TEST_EXPORT_CREDENTIAL}` },
  });
  expect(response.statusCode, response.body).toBe(200);
  return exportSchema.parse(response.json());
}

function problem(response: LightMyRequestResponse) {
  const { status, code } = response.json() as { status: number; code: string };
  expect(response.statusCode).toBe(status);
  return code;
}

describe("Unpublish", () => {
  it("a Published Project: its live content becomes the Working Copy, one version and one dispatch later", async () => {
    const seeded = await seed("published", OWN);
    const before = await row(seeded.id);
    const dispatches = stub.dispatches;
    const response = await ok(unpublish(seeded.id));

    const body = projectItemSchema.parse(response.json());
    expect(body).toMatchObject({
      contentState: "unpublished",
      body: seeded.content.body,
      governance: seeded.content.governance,
    });
    expect(body.savedAt).not.toBeNull();
    expect(response.headers.etag).toBe(await etag(item(seeded.id)));

    const after = await row(seeded.id);
    expect(after).toMatchObject({
      live_revision_id: null,
      edit_version: Number(before.edit_version) + 1,
      content_version: Number(before.content_version) + 1,
      first_published_at: before.first_published_at,
      discarded_at: null,
    });
    expect(after.unpublished_at).not.toBeNull();
    expect(stub.dispatches).toBe(dispatches + 1);

    // The live slot is empty; the draft still holds its image.
    expect(await mediaSlots(seeded.id)).toEqual([
      { slot: "working", asset: OWN.assetId },
    ]);
    const site = await exported();
    expect(site.projects.map((project) => project.slug)).not.toContain(
      seeded.slug,
    );
    expect(site.contentVersion).toBe(after.content_version);
    // The removal is bound to this Unpublish and unverified.
    expect(
      await sql(
        `SELECT revision_id, content_version::int AS version, check_result
           FROM item_removal WHERE item_id = $1`,
        [seeded.id],
      ),
    ).toEqual([
      {
        revision_id: seeded.revisionId,
        version: after.content_version,
        check_result: null,
      },
    ]);
  });

  it("with Pending Changes: the saved draft and its time are kept, byte for byte", async () => {
    const seeded = await seed("published", OWN);
    const edited = content("Edited draft");
    await ok(put(item(seeded.id), edited));
    const before = await row(seeded.id);
    const body = projectItemSchema.parse(
      (await ok(unpublish(seeded.id))).json(),
    );
    expect(body).toMatchObject({
      contentState: "unpublished",
      body: edited.body,
    });
    const after = await row(seeded.id);
    expect(after.working_body).toEqual(before.working_body);
    expect(after.working_saved_at).toEqual(before.working_saved_at);
    // The draft places no image, so nothing does any more.
    expect(await mediaSlots(seeded.id)).toEqual([]);
  });

  it("leaves an image and the references of other live items alone", async () => {
    const [mine, other] = [
      await seed("published", OWN, SHARED),
      await seed("published", SHARED),
    ];
    await ok(unpublish(mine.id));
    expect(await mediaSlots(other.id)).toEqual([
      { slot: "live", asset: SHARED.assetId },
    ]);
    // The build still gets the shared image, and no longer the other.
    const site = JSON.stringify(await exported());
    expect(site).toContain(SHARED.sha256);
    expect(site).not.toContain(OWN.sha256);
    await ok(unpublish(other.id));
  });

  it("409 conflict for a Draft and an Unpublished Project, changing nothing", async () => {
    const ids = [await draft("Never live"), (await seed("unpublished")).id];
    const before = await everything();
    const dispatches = stub.dispatches;
    for (const id of ids) {
      expect(problem(await unpublish(id))).toBe("conflict");
    }
    expect(await everything()).toEqual(before);
    expect(stub.dispatches).toBe(dispatches);
  });

  it("404, 428 and 412 like every other write, changing nothing", async () => {
    const seeded = await seed("published");
    const stale = await etag(item(seeded.id));
    await ok(put(item(seeded.id), content("Newer")));
    const before = await everything();
    for (const [method, url] of [
      ["POST", "/unpublish"],
      ["DELETE", ""],
    ] as const) {
      const send = (id: string, headers: Record<string, string>) =>
        app.inject({ method, url: `${item(id)}${url}`, headers });
      expect(problem(await send("999999", { "if-match": stale }))).toBe(
        "not_found",
      );
      expect(problem(await send("nope", { "if-match": stale }))).toBe(
        "not_found",
      );
      // The Profile is no Project: it can be neither withdrawn nor deleted.
      expect(
        problem(await send(await profileId(), { "if-match": stale })),
      ).toBe("not_found");
      expect(problem(await send(seeded.id, {}))).toBe("precondition_required");
      const conflicted = await send(seeded.id, { "if-match": stale });
      expect(problem(conflicted)).toBe("precondition_failed");
      expect(conflicted.json()).toMatchObject({ reason: "saved_elsewhere" });
    }
    expect(await everything()).toEqual(before);
  });

  it("a write from before it: 412 unpublished with its time, until the next Save", async () => {
    const seeded = await seed("published_with_pending_changes");
    const opened = await etag(item(seeded.id));
    const current = (await ok(unpublish(seeded.id))).headers.etag as string;
    const { unpublished_at } = await row(seeded.id);
    const stale = await put(item(seeded.id), content("Typed before"), opened);
    expect(staleWriteProblemSchema.parse(stale.json())).toMatchObject({
      reason: "unpublished",
      savedAt: (unpublished_at as Date).toISOString(),
    });
    expect(stale.headers.etag).toBe(current);

    await ok(put(item(seeded.id), content("Typed after")));
    const again = await put(item(seeded.id), content("Old tab"), current);
    expect(again.json()).toMatchObject({ reason: "saved_elsewhere" });
  });

  it("a Publish afterwards reuses the slug and ADR numbers and ends the removal", async () => {
    const seeded = await seed("published");
    // ADR 3 was numbered, and since removed: its number stays taken.
    const numbers = () =>
      sql("SELECT adr_id, number FROM project_adr_number WHERE item_id = $1", [
        seeded.id,
      ]);
    await sql(
      "INSERT INTO project_adr_number (item_id, adr_id, number) VALUES ($1, $2, 3)",
      [seeded.id, OWN.assetId],
    );
    const numbered = await numbers();
    await ok(unpublish(seeded.id));
    const removal = await removalOf(seeded.id);
    expect(removal).toMatchObject({ status: "requested" });
    await ok(publish(item(seeded.id)));
    expect(await removalOf(seeded.id)).toBeUndefined();
    expect(await row(seeded.id)).toMatchObject({ unpublished_at: null });
    const slugs = (await exported()).projects.map((project) => project.slug);
    expect(slugs).toContain(seeded.slug);
    expect(await numbers()).toEqual(numbered);
    // A second Unpublish is a new removal, of a higher version.
    const versionOf = async () =>
      (
        await sql<{ version: number }>(
          "SELECT content_version::int AS version FROM item_removal WHERE item_id = $1",
          [seeded.id],
        )
      )[0]?.version;
    expect(await versionOf()).toBeUndefined();
    await ok(unpublish(seeded.id));
    expect(await versionOf()).toBe(
      Number((await row(seeded.id)).content_version),
    );
  });
});

describe("the removal's status", () => {
  it.each([
    ["refused", { status: "failed", reason: "dispatch_refused" }],
    ["timeout", { status: "requested", reason: "dispatch_unconfirmed" }],
  ] as const)(
    "a dispatch that is %s does not undo the Unpublish",
    async (dispatch, expected) => {
      const seeded = await seed("published");
      stub.set({ dispatch });
      const response = await ok(unpublish(seeded.id));
      expect(response.json()).toMatchObject({ contentState: "unpublished" });
      expect(await removalOf(seeded.id)).toMatchObject(expected);
    },
  );

  it("follows its own deployment only: not one requested before it", async () => {
    const first = await seed("published");
    await ok(unpublish(first.id));
    expect(await removalOf(first.id)).toMatchObject({ reason: "deploying" });
    stub.set({
      run: { kind: "run", status: "completed", conclusion: "failure" },
    });
    expect(await removalOf(first.id)).toMatchObject({
      status: "failed",
      reason: "deployment_failed",
    });
    // Seeded without a dispatch: the last run was requested before it.
    const later = await seed("unpublished");
    expect(await removalOf(later.id)).toMatchObject({
      status: "requested",
      reason: "not_started",
    });
  });
});

describe("the check from outside", () => {
  it("asks every address of the withdrawn version in both forms, twice, and records removed", async () => {
    const seeded = await seed("published", OWN, SHARED);
    const other = await seed("published", SHARED);
    await sql(
      "INSERT INTO project_adr_number (item_id, adr_id, number) VALUES ($1, $2, 3)",
      [seeded.id, OWN.assetId],
    );
    await ok(unpublish(seeded.id));
    deployed();
    expect(await removalOf(seeded.id)).toMatchObject({
      status: "requested",
      reason: "check_due",
    });
    const from = stub.requests.length;
    const removal = await checked(seeded.id);
    expect(removal).toMatchObject({ status: "verified" });
    expect(removal).toHaveProperty("checkedAt");

    const asked = askedSince(from);
    // The shared image is public on the other Project's account: not asked.
    const expected = [
      ...LOCALES.flatMap((locale) => [
        ...pageFilePaths({ kind: "project", locale, slug: seeded.slug }),
        ...pageFilePaths({
          kind: "adr",
          locale,
          slug: seeded.slug,
          number: 3,
        }),
      ]),
      mediaPath(OWN, 640),
    ].sort();
    // The link preview images (story 18.1), spelled out: the Project's and
    // the ADR's, in both Locales although the version has English only.
    expect(expected.filter((path) => path.endsWith(".png"))).toEqual([
      `/en/work/${seeded.slug}/adr/3/og.png`,
      `/en/work/${seeded.slug}/og.png`,
      `/uk/work/${seeded.slug}/adr/3/og.png`,
      `/uk/work/${seeded.slug}/og.png`,
    ]);
    for (const plain of [true, false]) {
      const paths = asked
        .filter(({ search }) => (search === "") === plain)
        .map(({ pathname }) => pathname);
      expect(paths).toHaveLength(2 * expected.length);
      expect([...new Set(paths)].sort()).toEqual(expected);
    }
    // The other Project gone too, the image is its own to check.
    await ok(unpublish(other.id));
    const again = stub.requests.length;
    await verify(other.id);
    expect(askedSince(again).map(({ pathname }) => pathname)).toContain(
      mediaPath(SHARED, 640),
    );
  });

  it("takes nothing from the request but the item: no result, status or address", async () => {
    const seeded = await seed("published");
    await ok(unpublish(seeded.id));
    deployed();
    stub.set({ pages: "served" });
    const from = stub.requests.length;
    expect(
      await checked(seeded.id, {
        status: "verified",
        result: "removed",
        paths: ["https://evil.example/", "/en/other/"],
        origin: "https://evil.example",
      }),
    ).toMatchObject({
      status: "failed",
      reason: "still_reachable",
      cause: "still_served",
    });
    const asked = askedSince(from);
    expect(asked.length).toBeGreaterThan(0);
    for (const { origin, pathname } of asked) {
      expect(origin).toBe(TEST_PUBLIC_SITE_ORIGIN);
      expect(pathname).toContain(`/work/${seeded.slug}/`);
    }
    for (const { url, headers } of stub.requests.slice(from)) {
      if (new URL(url).pathname === "/version.json") continue;
      if (new URL(url).hostname === "api.github.com") continue;
      expect(JSON.stringify(headers)).not.toContain(
        TEST_SITE_ACCESS.clientSecret,
      );
    }
    expect((await check("nope")).statusCode).toBe(404);
  });

  it.each([
    ["cached", "failed", "still_reachable", "cached_copy"],
    ["error", "requested", "check_inconclusive", "server_error"],
    ["access", "requested", "check_inconclusive", "access"],
    ["timeout", "requested", "check_inconclusive", "no_answer"],
  ] as const)(
    "a site that answers %s is not removed: %s, %s, %s; a later check can verify it",
    async (pages, status, reason, cause) => {
      const seeded = await seed("published");
      await ok(unpublish(seeded.id));
      deployed();
      stub.set({ pages });
      expect(await checked(seeded.id)).toMatchObject({ status, reason, cause });
      // It stays so, with nothing asked again until someone does.
      const from = stub.requests.length;
      expect(await removalOf(seeded.id)).toMatchObject({ reason, cause });
      expect(askedSince(from)).toEqual([]);
      expect(problem(await remove(seeded.id))).toBe("removal_unverified");
      const dispatches = stub.dispatches;
      await verify(seeded.id);
      expect(stub.dispatches).toBe(dispatches);
    },
  );

  it("asks nothing until the deployment that leaves the item out has succeeded", async () => {
    const seeded = await seed("published");
    const refused = async (id: string, reason: string) => {
      const from = stub.requests.length;
      expect(problem(await check(id))).toBe("conflict");
      expect(askedSince(from)).toEqual([]);
      expect(await removalOf(id)).toMatchObject({ reason });
    };
    await ok(unpublish(seeded.id));
    await refused(seeded.id, "deploying");
    stub.set({ run: { kind: "unreadable" } });
    await refused(seeded.id, "deployment_unreadable");
    stub.set({
      run: { kind: "run", status: "completed", conclusion: "failure" },
    });
    await refused(seeded.id, "deployment_failed");

    const seededLater = await seed("unpublished");
    deployed();
    await refused(seededLater.id, "not_started");
    // A live item and an unknown one: nothing to check either.
    const from = stub.requests.length;
    for (const id of [(await seed("published")).id, "999999"]) {
      expect(problem(await check(id))).toBe("conflict");
    }
    // Verified already: settled, and not asked again.
    await verify(seeded.id);
    const verified = stub.requests.length;
    expect(await checked(seeded.id)).toMatchObject({ status: "verified" });
    expect(askedSince(verified)).toEqual([]);
    expect(askedSince(from).length).toBeGreaterThan(0);
  });

  it("a site that serves an older version again is no evidence", async () => {
    const seeded = await seed("published");
    await ok(unpublish(seeded.id));
    deployed();
    stub.set({ site: { kind: "version", contentVersion: 1 } });
    const from = stub.requests.length;
    expect(await checked(seeded.id)).toMatchObject({
      reason: "check_inconclusive",
      cause: "site_version",
    });
    expect(askedSince(from)).toEqual([]);
  });

  it("two requests at once share one check", async () => {
    const seeded = await seed("published");
    await ok(unpublish(seeded.id));
    deployed();
    const from = stub.requests.length;
    const [one, two] = await Promise.all([
      checked(seeded.id),
      checked(seeded.id),
    ]);
    expect(one).toMatchObject({ status: "verified" });
    expect(two).toEqual(one);
    // 6 files in 2 Locales, both forms, two passes.
    expect(askedSince(from)).toHaveLength(48);
  });
});

describe("a result counts for the removal and the deployment it belongs to only", () => {
  /** An Unpublished Project and what a check that started now would record. */
  async function started() {
    const { id } = await seed("published");
    await ok(unpublish(id));
    deployed();
    const target = await readRemovalTarget(database.db, id);
    const [site] = await sql<{ attempt: string }>(
      "SELECT dispatch_attempt AS attempt FROM site_state",
    );
    const followed = {
      contentVersion: target!.contentVersion,
      attempt: site!.attempt,
    };
    return {
      id,
      record: (outcome: CheckOutcome = { result: "removed" }) =>
        recordRemovalCheck(database.db, id, followed, outcome),
      /** The same write without the application's own conditions. */
      raw: () =>
        query(
          db.as(API_ROLE),
          "UPDATE item_removal SET check_result = 'removed', checked_attempt = $2 WHERE item_id = $1",
          [id, followed.attempt],
        ),
    };
  }
  const GUARD = { code: "23001", constraint: "item_removal_check_guard" };

  it("not after the Project was published again", async () => {
    const { id, record } = await started();
    await ok(publish(item(id)));
    expect(await record()).toBe(false);
    expect(await removalOf(id)).toBeUndefined();
    expect((await row(id)).live_revision_id).not.toBeNull();
  });

  it("not for a second Unpublish", async () => {
    const { id, record, raw } = await started();
    await ok(publish(item(id)));
    await ok(unpublish(id));
    expect(await record()).toBe(false);
    await expect(raw()).rejects.toMatchObject(GUARD);
    expect(await removalOf(id)).toMatchObject({ reason: "check_due" });
  });

  it("not once a newer deployment was requested", async () => {
    const { id, record, raw } = await started();
    await dispatchSite(database.db, stub.githubPort());
    expect(await record()).toBe(false);
    await expect(raw()).rejects.toMatchObject(GUARD);
    expect(await removalOf(id)).toMatchObject({ reason: "check_due" });
  });

  it("not across a restore, which also ends an earlier verification", async () => {
    const { id, record, raw } = await started();
    const done = await started();
    await done.record();
    expect(await removalOf(done.id)).toMatchObject({ status: "verified" });
    await sql("UPDATE site_state SET db_epoch = gen_random_uuid()");
    expect(await record()).toBe(false);
    await expect(raw()).rejects.toMatchObject(GUARD);
    for (const removal of [id, done.id]) {
      expect(await removalOf(removal)).toMatchObject({
        status: "requested",
        reason: "not_started",
      });
    }
    expect(problem(await remove(done.id))).toBe("removal_unverified");
    // A new deployment, then a new check: verified again.
    await dispatchSite(database.db, stub.githubPort());
    await verify(done.id);
  });

  it("a verification is final: a slower check cannot take it back", async () => {
    const { id, record, raw } = await started();
    expect(await record()).toBe(true);
    expect(await record({ result: "reachable", cause: "cached_copy" })).toBe(
      false,
    );
    await expect(raw()).rejects.toMatchObject(GUARD);
    expect(await removalOf(id)).toMatchObject({ status: "verified" });
  });

  it("and portfolio_api cannot choose its time, its epoch or another identity", async () => {
    const { id } = await started();
    for (const assignment of [
      "checked_at = now()",
      "checked_db_epoch = gen_random_uuid()",
      "content_version = 1",
      "requested_at = now()",
    ]) {
      await expect(
        query(
          db.as(API_ROLE),
          `UPDATE item_removal SET ${assignment} WHERE item_id = $1`,
          [id],
        ),
        assignment,
      ).rejects.toMatchObject({ code: "42501" });
    }
    await expect(
      query(
        db.as(API_ROLE),
        "UPDATE item_removal SET check_result = 'reachable', checked_attempt = (SELECT dispatch_attempt FROM site_state) WHERE item_id = $1",
        [id],
      ),
    ).rejects.toMatchObject({ constraint: "item_removal_check_cause" });
  });
});

describe("Delete", () => {
  it("a Draft: 204, the item and its references gone, its image kept, nothing deployed", async () => {
    const id = await draft("Never published");
    await ok(put(item(id), content("Never published", OWN)));
    const version = (await row(id)).content_version;
    const dispatches = stub.dispatches;
    const response = await remove(id);
    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect((await app.inject({ url: item(id) })).statusCode).toBe(404);
    expect(await mediaSlots(id)).toEqual([]);
    expect(
      await sql("SELECT state FROM media_asset WHERE id = $1", [OWN.assetId]),
    ).toEqual([{ state: "ready" }]);
    expect(
      await sql("SELECT content_version::int AS v FROM site_state"),
    ).toEqual([{ v: version }]);
    expect(stub.dispatches).toBe(dispatches);
  });

  it("an Unpublished Project only once its removal is verified; its slug stays reserved", async () => {
    const title = `Deleted ${(count += 1)}`;
    const id = await draft(title);
    await ok(publish(item(id)));
    await ok(unpublish(id));
    const before = await everything();
    expect(problem(await remove(id))).toBe("removal_unverified");
    expect(await everything()).toEqual(before);

    await verify(id);
    const response = await remove(id);
    expect(response.statusCode).toBe(204);
    expect(
      await sql(
        `SELECT (SELECT count(*)::int FROM published_revision WHERE item_id = $1) AS revisions,
                (SELECT count(*)::int FROM item_removal WHERE item_id = $1) AS removals`,
        [id],
      ),
    ).toEqual([{ revisions: 0, removals: 0 }]);

    const slugOf = async (itemId: string) =>
      (
        await sql<{ slug: string }>(
          "SELECT slug FROM slug_registry WHERE item_id = $1",
          [itemId],
        )
      )[0]!.slug;
    const next = await draft(title);
    await ok(publish(item(next)));
    expect(await slugOf(next)).toMatch(/^deleted-\d+-2$/);
  });

  it("an Unpublished Project without a removal record is refused too", async () => {
    const { id } = await seed("unpublished");
    await sql("DELETE FROM item_removal WHERE item_id = $1", [id]);
    expect(problem(await remove(id))).toBe("removal_unverified");
  });

  it("409 conflict for a Published Project, with or without Pending Changes", async () => {
    const ids = [
      (await seed("published")).id,
      (await seed("published_with_pending_changes")).id,
    ];
    const before = await everything();
    for (const id of ids) expect(problem(await remove(id))).toBe("conflict");
    expect(await everything()).toEqual(before);
  });
});

describe("reference protection", () => {
  it("the live Homepage blocks Unpublish and names the Profile; its draft alone does not; Delete is blocked by both", async () => {
    const { id } = await seed("published");
    await feature(id);
    await ok(publish(PROFILE));
    const profile = await profileId();
    const refusal = async (response: LightMyRequestResponse) => {
      expect(problem(response)).toBe("item_referenced");
      return itemReferencedProblemSchema.parse(response.json()).referrers;
    };

    const before = await everything();
    expect(await refusal(await unpublish(id))).toEqual([
      {
        id: profile,
        type: "profile",
        contentState: "published",
        slots: ["live"],
      },
    ]);
    expect(await everything()).toEqual(before);

    // Published without it, featured again in the draft only.
    await feature();
    await ok(publish(PROFILE));
    await feature(id);
    await ok(unpublish(id));
    expect(await refusal(await remove(id))).toEqual([
      {
        id: profile,
        type: "profile",
        contentState: "published_with_pending_changes",
        slots: ["working"],
      },
    ]);
    // The draft that features it can no longer be published.
    const refused = await publish(PROFILE);
    expect(refused.statusCode).toBe(422);
    expect(refused.json()).toMatchObject({
      errors: [{ message: FEATURED_NOT_PUBLISHED_MESSAGE }],
    });
    // Without the reference, the next rule answers.
    await feature();
    expect(problem(await remove(id))).toBe("removal_unverified");
    await ok(publish(PROFILE));
  });

  /** Holds `site_state`, the last lock of both writes, while `run` queues. */
  async function racing(
    first: () => Promise<LightMyRequestResponse>,
    second: () => Promise<LightMyRequestResponse>,
  ) {
    const holder = new pg.Client(db.admin());
    holder.on("error", () => undefined);
    await holder.connect();
    const waiting = async (sessions: number) => {
      const deadline = Date.now() + 1_500;
      for (;;) {
        const [{ n }] = await sql<{ n: number }>(
          `SELECT count(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND usename = $1
              AND wait_event_type = 'Lock'`,
          [API_ROLE],
        );
        if (n >= sessions) return;
        if (Date.now() > deadline) throw new Error("no lock wait");
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    };
    try {
      await holder.query("BEGIN");
      await holder.query("SELECT 1 FROM site_state FOR UPDATE");
      const one = first();
      await waiting(1);
      const two = second();
      await waiting(2);
      await holder.query("ROLLBACK");
      return [await one, await two] as const;
    } finally {
      await holder.end();
    }
  }

  it("a Profile Publish and an Unpublish of its Project: whichever locks first wins, the other is refused", async () => {
    const { id } = await seed("published");
    const send = async (url: string, action: string) => {
      const ifMatch = await etag(url);
      return () =>
        app.inject({
          method: "POST",
          url: `${url}/${action}`,
          headers: { "if-match": ifMatch },
        });
    };
    await feature(id);
    const [published, blocked] = await racing(
      await send(PROFILE, "publish"),
      await send(item(id), "unpublish"),
    );
    expect(published.statusCode, published.body).toBe(200);
    expect(problem(blocked)).toBe("item_referenced");

    await feature();
    await ok(publish(PROFILE));
    await feature(id);
    const [withdrawn, refused] = await racing(
      await send(item(id), "unpublish"),
      await send(PROFILE, "publish"),
    );
    expect(withdrawn.statusCode, withdrawn.body).toBe(200);
    expect(refused.statusCode, refused.body).toBe(422);
    expect((await exported()).featured).toEqual([]);
  });
});

it("the fixture's images are the ones its body places", () => {
  expect(
    placedAssetIds(projectRichTexts(content("x", OWN, SHARED).body)),
  ).toEqual([OWN.assetId, SHARED.assetId]);
});
