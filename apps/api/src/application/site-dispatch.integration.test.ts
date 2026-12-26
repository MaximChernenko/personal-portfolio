// The deploy-site dispatch and the publication status on real PostgreSQL
// (story 9.12; AD-10, AD-11; Owner D4–D6; migration 0009). GitHub and the
// public site are the stub of site-stub.ts behind the real adapters, so no
// test calls GitHub or Cloudflare. One HTTP-to-database path per kind of
// behaviour: a Publish that dispatches (public test twin, the production
// handler), the owner status read and the owner Rebuild; the overlapping
// attempts and the pending limit on the application function; the grants
// as portfolio_api.
import {
  projectItemSchema,
  sitePublicationSchema,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance, LightMyRequestResponse } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createDatabase, type Database } from "#api/adapters/db/client.js";
import type { DispatchResult, GitHubPort } from "#api/adapters/github.js";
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
  TEST_GITHUB_REPOSITORY,
  TEST_GITHUB_TOKEN,
  TEST_SITE_ACCESS,
  UPSTREAM_BODY_SENTINEL,
  type SiteStub,
} from "#api/testing/site-stub.js";
import {
  buildTestApp,
  siteStubFor,
  TEST_CSRF_HEADERS,
} from "#api/testing/test-app.js";
import { dispatchSite, readPublicationRecord } from "./site-dispatch.js";

const PROJECTS = "/__test/api/projects";
const JSON_HEADERS = { "content-type": "application/json" };

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let stub: SiteStub;
let admin: AdminHandle;
let session: string;
const logLines: string[] = [];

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
    logStream: { write: (line) => void logLines.push(line) },
    siteStub: stub,
  });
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
});

beforeEach(() => {
  stub.reset();
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await admin?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

function doc(text: string): RichText {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function ready(title: string): ProjectSave {
  return {
    body: {
      title: { en: title },
      summary: { en: doc(`${title} summary`) },
      role: { en: doc(`${title} role`) },
      keyOutcomes: { en: doc(`${title} outcomes`) },
    },
    governance: { evidenceLabel: "personal" },
  };
}

let counter = 0;

/** A publish-ready Draft: its id and ETag. */
async function draft(): Promise<{ id: string; etag: string }> {
  counter += 1;
  const response = await app.inject({
    method: "POST",
    url: PROJECTS,
    headers: JSON_HEADERS,
    payload: JSON.stringify(ready(`Dispatch project ${counter}`)),
  });
  expect(response.statusCode).toBe(201);
  return {
    id: projectItemSchema.parse(response.json()).id,
    etag: String(response.headers.etag),
  };
}

function publish(id: string, etag: string) {
  return app.inject({
    method: "POST",
    url: `${PROJECTS}/${id}/publish`,
    headers: { "if-match": etag },
  });
}

interface SiteRow {
  content_version: string;
  dispatch_attempt: string;
  last_dispatch_content_version: string | null;
  last_dispatch_outcome: string | null;
  last_dispatch_run_id: string | null;
}

async function site(): Promise<SiteRow> {
  const { rows } = await query<SiteRow & pg.QueryResultRow>(
    db.admin(),
    `SELECT content_version, dispatch_attempt, last_dispatch_content_version,
            last_dispatch_outcome, last_dispatch_run_id FROM site_state`,
  );
  const [row] = rows;
  if (row === undefined) throw new Error("no site_state row");
  return row;
}

function owner(method: "GET" | "POST", url: string) {
  return app.inject({
    method,
    url,
    headers:
      method === "GET"
        ? { cookie: session }
        : { ...TEST_CSRF_HEADERS, cookie: session },
  });
}

async function publication() {
  const response = await owner("GET", "/api/site/publication");
  expect(response.statusCode).toBe(200);
  expect(response.headers["cache-control"]).toBe("private, no-store");
  return sitePublicationSchema.parse(response.json());
}

async function statusOf(id: string) {
  const item = (await publication()).items.find((entry) => entry.id === id);
  if (item === undefined) throw new Error(`item ${id} is not live`);
  return item;
}

/** No response or log line may carry a credential or an upstream body. */
function expectNothingSecret(responses: readonly LightMyRequestResponse[]) {
  const text = [...responses.map((r) => r.body), ...logLines].join("\n");
  for (const secret of [
    TEST_GITHUB_TOKEN,
    TEST_SITE_ACCESS.clientId,
    TEST_SITE_ACCESS.clientSecret,
    UPSTREAM_BODY_SENTINEL,
  ]) {
    expect(text).not.toContain(secret);
  }
}

describe("Publish, then one dispatch", () => {
  it("dispatches once after the commit with the pinned request, and reports Deploying until the site serves L", async () => {
    const before = stub.dispatches;
    const { id, etag } = await draft();
    stub.set({ site: { kind: "version", contentVersion: 0 } });
    const response = await publish(id, etag);
    expect(response.statusCode).toBe(200);
    expect(projectItemSchema.parse(response.json()).contentState).toBe(
      "published",
    );
    expect(stub.dispatches).toBe(before + 1);
    const request = stub.requests.findLast((entry) => entry.method === "POST");
    expect(request?.url).toBe(
      `https://api.github.com/repos/${TEST_GITHUB_REPOSITORY}/actions/workflows/deploy-site.yml/dispatches`,
    );
    expect(JSON.parse(String(request?.body))).toEqual({
      ref: "main",
      inputs: { environment: "staging" },
    });
    expect(request?.headers["x-github-api-version"]).toBe("2026-03-10");
    expect(request?.headers.accept).toBe("application/vnd.github+json");

    const state = await site();
    expect(state.last_dispatch_outcome).toBe("dispatched");
    expect(state.last_dispatch_content_version).toBe(state.content_version);
    expect(state.last_dispatch_run_id).toMatch(/^[1-9][0-9]*$/);

    expect(await statusOf(id)).toMatchObject({ status: "deploying" });
    // A run conclusion is never proof of visibility (D4).
    stub.set({
      run: { kind: "run", status: "completed", conclusion: "success" },
    });
    expect(await statusOf(id)).toMatchObject({ status: "status_unavailable" });
    stub.set({
      run: { kind: "run", status: "completed", conclusion: "failure" },
    });
    expect(await statusOf(id)).toEqual(
      expect.objectContaining({
        status: "deployment_failed",
        runUrl: `https://github.com/${TEST_GITHUB_REPOSITORY}/actions/runs/${state.last_dispatch_run_id}`,
      }),
    );
    // The served version wins, whatever GitHub says or fails to say.
    stub.set({
      site: { kind: "follow" },
      run: { kind: "unreadable" },
    });
    expect(await statusOf(id)).toMatchObject({ status: "live" });
    expect(await statusOf(id)).toMatchObject({ status: "live" });
    // The status read wrote nothing and dispatched nothing.
    expect(await site()).toEqual(state);
    expect(stub.dispatches).toBe(before + 1);
    expectNothingSecret([response]);
  });

  it.each([
    ["a 4xx refusal", "refused", "failed", { status: "not_yet_deployed" }],
    [
      "a timeout",
      "timeout",
      "unknown",
      { status: "status_unavailable", reason: "dispatch_unconfirmed" },
    ],
    [
      "an unexpected 204",
      "no_content",
      "unknown",
      { status: "status_unavailable", reason: "dispatch_unconfirmed" },
    ],
    [
      "a 200 with an invalid body",
      "invalid_body",
      "unknown",
      { status: "status_unavailable", reason: "dispatch_unconfirmed" },
    ],
    [
      "a 5xx",
      "server_error",
      "unknown",
      { status: "status_unavailable", reason: "dispatch_unconfirmed" },
    ],
  ] as const)(
    "%s leaves the Publish committed and records the outcome; Rebuild dispatches once",
    async (_name, mode, outcome, status) => {
      const { id, etag } = await draft();
      const before = await site();
      const dispatches = stub.dispatches;
      stub.set({
        dispatch: mode,
        site: { kind: "version", contentVersion: 0 },
      });
      const response = await publish(id, etag);
      expect(response.statusCode).toBe(200);
      expect(projectItemSchema.parse(response.json()).contentState).toBe(
        "published",
      );
      expect(stub.dispatches).toBe(dispatches + 1);
      const after = await site();
      expect(BigInt(after.content_version)).toBe(
        BigInt(before.content_version) + 1n,
      );
      expect(after.last_dispatch_outcome).toBe(outcome);
      expect(after.last_dispatch_run_id).toBeNull();
      expect(await statusOf(id)).toEqual(expect.objectContaining(status));

      // [Rebuild site] with a working GitHub: one dispatch, Deploying.
      stub.set({ dispatch: "ok" });
      const rebuild = await owner("POST", "/api/site/rebuild");
      expect(rebuild.statusCode).toBe(200);
      const body = sitePublicationSchema.parse(rebuild.json());
      expect(body.items.find((item) => item.id === id)).toMatchObject({
        status: "deploying",
      });
      expect(stub.dispatches).toBe(dispatches + 2);
      expect((await site()).last_dispatch_outcome).toBe("dispatched");
      expectNothingSecret([response, rebuild]);
    },
  );

  it("refuses the routes without an Owner session or the CSRF header", async () => {
    const unauthenticated = await app.inject({
      method: "GET",
      url: "/api/site/publication",
    });
    expect(unauthenticated.statusCode).toBe(401);
    const dispatches = stub.dispatches;
    const crossSite = await app.inject({
      method: "POST",
      url: "/api/site/rebuild",
      headers: { cookie: session },
    });
    expect(crossSite.statusCode).toBe(403);
    expect(stub.dispatches).toBe(dispatches);
  });
});

describe("the attempt record", () => {
  /** A GitHub port whose dispatches resolve when the test says. */
  function controlled() {
    const pending: ((result: DispatchResult) => void)[] = [];
    const github: GitHubPort = {
      dispatch: () =>
        new Promise<DispatchResult>((resolve) => pending.push(resolve)),
      readRun: async () => ({ kind: "unavailable", cause: "network" }),
      runUrl: (id) => `https://github.com/o/r/actions/runs/${id}`,
      takedownUrl: () => "https://github.com/o/r",
    };
    return { github, pending };
  }

  async function until(condition: () => boolean) {
    for (let i = 0; i < 200 && !condition(); i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(condition()).toBe(true);
  }

  it("keeps the newer attempt's outcome when an older response arrives last", async () => {
    const { github, pending } = controlled();
    const first = dispatchSite(database.db, github);
    await until(() => pending.length === 1);
    const second = dispatchSite(database.db, github);
    await until(() => pending.length === 2);
    pending[1]!({ kind: "dispatched", runId: "900" });
    const newer = await second;
    pending[0]!({ kind: "failed", status: 422 });
    const older = await first;
    expect(BigInt(newer.attempt)).toBe(BigInt(older.attempt) + 1n);
    expect(newer.recorded).toBe(true);
    expect(older.recorded).toBe(false);
    const state = await site();
    expect(state.dispatch_attempt).toBe(newer.attempt);
    expect(state.last_dispatch_outcome).toBe("dispatched");
    expect(state.last_dispatch_run_id).toBe("900");
  });

  it("reads a pending attempt as running for 30 s, then as unconfirmed", async () => {
    const { github, pending } = controlled();
    const attempt = dispatchSite(database.db, github);
    await until(() => pending.length === 1);
    expect((await readPublicationRecord(database.db)).attempt).toMatchObject({
      outcome: "pending",
      pendingExpired: false,
    });
    await query(
      db.admin(),
      `UPDATE site_state SET last_dispatch_at = statement_timestamp() - interval '31 seconds'`,
    );
    expect((await readPublicationRecord(database.db)).attempt).toMatchObject({
      outcome: "pending",
      pendingExpired: true,
    });
    pending[0]!({ kind: "unknown", cause: "timeout" });
    await attempt;
  });
});

describe("0009 grants", () => {
  it("let portfolio_api write the attempt columns and nothing else of site_state", async () => {
    const client = new pg.Client(db.as(API_ROLE));
    await client.connect();
    try {
      await client.query(
        `UPDATE site_state SET last_dispatch_outcome = last_dispatch_outcome`,
      );
      for (const statement of [
        "UPDATE site_state SET db_epoch = gen_random_uuid()",
        "UPDATE site_state SET singleton = true",
        "INSERT INTO site_state DEFAULT VALUES",
        "DELETE FROM site_state",
      ]) {
        await expect(client.query(statement), statement).rejects.toMatchObject({
          code: "42501",
        });
      }
    } finally {
      await client.end();
    }
  });

  it("refuse an attempt record of the wrong shape, for every role", async () => {
    for (const statement of [
      // dispatched without its run id
      `UPDATE site_state SET dispatch_attempt = dispatch_attempt + 1,
         last_dispatch_at = now(), last_dispatch_content_version = 0,
         last_dispatch_outcome = 'dispatched', last_dispatch_run_id = NULL`,
      // a run id on another outcome
      `UPDATE site_state SET dispatch_attempt = dispatch_attempt + 1,
         last_dispatch_at = now(), last_dispatch_content_version = 0,
         last_dispatch_outcome = 'failed', last_dispatch_run_id = 5`,
      // an unknown outcome
      `UPDATE site_state SET last_dispatch_outcome = 'started'`,
      // no time
      `UPDATE site_state SET last_dispatch_at = NULL`,
    ]) {
      await expect(
        query(db.admin(), statement),
        statement,
      ).rejects.toMatchObject({ code: "23514" });
    }
  });
});
