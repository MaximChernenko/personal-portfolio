// Public ADR numbers on real PostgreSQL (story 14.2; AD-4, AD-5, AD-8): the
// registry's grants and guards, the numbers Publish assigns under the item's
// row lock, and what Read, Preview and the export show of them. The rule
// itself is unit-tested (domain/adr-numbers.test.ts).
import {
  exportSchema,
  projectItemSchema,
  type ProjectSave,
  type RichText,
} from "@portfolio/contracts";
import type { FastifyInstance } from "fastify";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
import { readProjectExport } from "#api/application/export.js";
import { readLiveProfile } from "#api/application/profile.js";
import { readProjectPreview } from "#api/application/projects.js";
import { buildProfileRenderModelFromRevision } from "#api/domain/profile-render-model.js";
import { buildProjectPreview } from "#api/domain/project-preview.js";
import { buildTestApp } from "#api/testing/test-app.js";

const PROJECTS = "/__test/api/projects";
const COMMIT = "0123456789abcdef0123456789abcdef01234567";
const id = (n: number) => `aaaaaaaa-0000-4000-8000-00000000000${n}`;

let db: TestDatabase;
let dir: string;
let database: Database;
let app: FastifyInstance;
let counter = 0;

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
});

afterAll(async () => {
  await app?.close();
  await database?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

function doc(text: string): RichText {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

const adr = (n: number) => ({
  id: id(n),
  title: { en: `Decision ${n}` },
  date: "2026-12-21",
  context: { en: doc("Context.") },
  decision: { en: doc("Decision.") },
  alternatives: { en: doc("Alternatives.") },
  consequences: { en: doc("Consequences.") },
});

/** A publishable Personal Project holding these ADRs, in this order. */
function withAdrs(...numbers: number[]): ProjectSave {
  counter += 1;
  return {
    body: {
      title: { en: `Numbered ${counter}` },
      summary: { en: doc("Summary.") },
      role: { en: doc("Role.") },
      keyOutcomes: { en: doc("Outcomes.") },
      adrs: numbers.map(adr),
    },
    governance: { evidenceLabel: "personal" },
  };
}

interface Item {
  readonly id: string;
  readonly etag: string;
  readonly adrNumbers: Record<string, number>;
}

async function send(
  method: "POST" | "PUT",
  url: string,
  etag?: string,
  payload?: unknown,
) {
  return app.inject({
    method,
    url,
    headers: {
      ...(payload === undefined ? {} : { "content-type": "application/json" }),
      ...(etag === undefined ? {} : { "if-match": etag }),
    },
    ...(payload === undefined ? {} : { payload: JSON.stringify(payload) }),
  });
}

function itemOf(response: Awaited<ReturnType<typeof send>>): Item {
  if (response.statusCode >= 300) throw new Error(response.body);
  const item = projectItemSchema.parse(response.json());
  return {
    id: item.id,
    etag: response.headers.etag as string,
    adrNumbers: item.adrNumbers,
  };
}

const create = async (save: ProjectSave) =>
  itemOf(await send("POST", PROJECTS, undefined, save));
const save = async (item: Item, content: ProjectSave) =>
  itemOf(await send("PUT", `${PROJECTS}/${item.id}`, item.etag, content));
const publishing = (item: Item) =>
  send("POST", `${PROJECTS}/${item.id}/publish`, item.etag);
const publish = async (item: Item) => itemOf(await publishing(item));

async function rows(itemId: string): Promise<[string, number][]> {
  const { rows: found } = await query<{ adr_id: string; number: number }>(
    db.admin(),
    "SELECT adr_id, number FROM project_adr_number WHERE item_id = $1 ORDER BY number",
    [itemId],
  );
  return found.map((row) => [row.adr_id, row.number]);
}

describe("the registry", () => {
  it("lets portfolio_api select and insert only", async () => {
    const item = await publish(await create(withAdrs(1)));
    const api = db.as(API_ROLE);
    const { rows: grants } = await query(
      db.admin(),
      `SELECT has_table_privilege($1, 'project_adr_number', 'SELECT') AS "select",
              has_table_privilege($1, 'project_adr_number', 'UPDATE') AS "update",
              has_any_column_privilege($1, 'project_adr_number', 'UPDATE') AS "updateColumn",
              has_table_privilege($1, 'project_adr_number', 'DELETE') AS "delete",
              has_table_privilege($1, 'project_adr_number', 'TRUNCATE') AS "truncate",
              has_function_privilege($1, 'project_adr_number_immutable()', 'EXECUTE') AS "execute"`,
      [API_ROLE],
    );
    expect(grants).toEqual([
      {
        select: true,
        update: false,
        updateColumn: false,
        delete: false,
        truncate: false,
        execute: false,
      },
    ]);
    for (const statement of [
      "UPDATE project_adr_number SET number = 9 WHERE item_id = $1",
      "DELETE FROM project_adr_number WHERE item_id = $1",
    ]) {
      await expect(query(api, statement, [item.id])).rejects.toMatchObject({
        code: "42501",
      });
    }
  });

  it("refuses a duplicate number, a second number for an ADR and any change, for every role", async () => {
    const item = await publish(await create(withAdrs(1)));
    const insert =
      "INSERT INTO project_adr_number (item_id, adr_id, number) VALUES ($1, $2, $3)";
    for (const connection of [db.as(API_ROLE), db.as(MIGRATOR_ROLE)]) {
      await expect(
        query(connection, insert, [item.id, id(2), 1]),
      ).rejects.toMatchObject({ code: "23505" });
      await expect(
        query(connection, insert, [item.id, id(1), 2]),
      ).rejects.toMatchObject({ code: "23505" });
      await expect(
        query(connection, insert, [item.id, id(2), 0]),
      ).rejects.toMatchObject({ code: "23514" });
    }
    await expect(
      query(
        db.admin(),
        "UPDATE project_adr_number SET number = number WHERE item_id = $1",
        [item.id],
      ),
    ).rejects.toMatchObject({ code: "23001" });
    expect(await rows(item.id)).toEqual([[id(1), 1]]);
  });
});

describe("Publish", () => {
  it("numbers 1, 2, 3 in authored order, and Save never carries or changes a number", async () => {
    const draft = await create(withAdrs(2, 1, 3));
    expect(draft.adrNumbers).toEqual({});
    const published = await publish(draft);
    expect(published.adrNumbers).toEqual({
      [id(2)]: 1,
      [id(1)]: 2,
      [id(3)]: 3,
    });
    const saved = await save(published, withAdrs(1, 2));
    expect(saved.adrNumbers).toEqual(published.adrNumbers);

    const refused = await send("PUT", `${PROJECTS}/${saved.id}`, saved.etag, {
      ...withAdrs(1),
      adrNumbers: { [id(1)]: 7 },
    });
    expect(refused.statusCode).toBe(422);
  });

  it("keeps numbers through a reorder, appends, and never reuses a removed one", async () => {
    const first = await publish(await create(withAdrs(1, 2, 3)));
    // Reordered, one added: the new one is 4.
    const second = await publish(await save(first, withAdrs(4, 3, 1, 2)));
    expect(await rows(second.id)).toEqual([
      [id(1), 1],
      [id(2), 2],
      [id(3), 3],
      [id(4), 4],
    ]);
    // 4 (the highest) removed and published away, then a new one: 5.
    const third = await publish(await save(second, withAdrs(1, 2, 3)));
    const fourth = await publish(await save(third, withAdrs(1, 2, 3, 5)));
    expect(fourth.adrNumbers[id(5)]).toBe(5);
    // The removed one returns under its own number.
    const fifth = await publish(await save(fourth, withAdrs(4, 5)));
    expect(fifth.adrNumbers[id(4)]).toBe(4);
  });

  it("copies the Working Copy unchanged: the revision holds no number", async () => {
    const content = withAdrs(1);
    const item = await publish(await create(content));
    const { rows: revisions } = await query<{ body: unknown }>(
      db.admin(),
      "SELECT body FROM published_revision WHERE item_id = $1",
      [item.id],
    );
    expect(revisions).toEqual([{ body: content.body }]);
  });

  it("assigns nothing when it is rejected (422, 409, 412) or fails", async () => {
    const incomplete = withAdrs(1);
    incomplete.body.adrs![0].consequences = undefined;
    const unfinished = await create(incomplete);
    const response = await publishing(unfinished);
    expect(response.statusCode).toBe(422);
    expect(response.json()).toMatchObject({
      errors: [{ path: ["body", "adrs", 0, "consequences", "en"] }],
    });
    expect(await rows(unfinished.id)).toEqual([]);

    const sensitive = await create({
      ...withAdrs(1),
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    });
    expect((await publishing(sensitive)).statusCode).toBe(409);
    expect(await rows(sensitive.id)).toEqual([]);

    const stale = await create(withAdrs(1));
    await save(stale, withAdrs(1, 2));
    expect((await publishing(stale)).statusCode).toBe(412);
    expect(await rows(stale.id)).toEqual([]);

    // A failure after the numbers were written rolls them back.
    const failing = await create(withAdrs(1));
    await query(
      db.admin(),
      `CREATE FUNCTION test_fails() RETURNS trigger LANGUAGE plpgsql AS $$
       BEGIN RAISE EXCEPTION 'test-forced failure'; END $$`,
    );
    await query(
      db.admin(),
      `CREATE TRIGGER test_fails BEFORE UPDATE ON site_state
         FOR EACH ROW EXECUTE FUNCTION test_fails()`,
    );
    try {
      expect((await publishing(failing)).statusCode).toBe(500);
    } finally {
      await query(db.admin(), "DROP TRIGGER test_fails ON site_state");
      await query(db.admin(), "DROP FUNCTION test_fails()");
    }
    expect(await rows(failing.id)).toEqual([]);
    expect((await publish(failing)).adrNumbers).toEqual({ [id(1)]: 1 });
  });

  it("two queued Publishes with one ETag: one wins, no gap and no duplicate", async () => {
    const item = await create(withAdrs(1, 2, 3));
    const holder = new pg.Client(db.admin());
    holder.on("error", () => undefined);
    await holder.connect();
    try {
      await holder.query("BEGIN");
      await holder.query(
        "SELECT 1 FROM content_item WHERE id = $1 FOR UPDATE",
        [item.id],
      );
      const pending = [publishing(item), publishing(item)];
      const deadline = Date.now() + 5_000;
      for (;;) {
        const { rows: waiting } = await query<{ count: number }>(
          db.admin(),
          `SELECT count(*)::int AS count FROM pg_stat_activity
            WHERE datname = current_database() AND usename = $1
              AND wait_event_type = 'Lock'`,
          [API_ROLE],
        );
        if (waiting[0].count >= 2) break;
        if (Date.now() > deadline)
          throw new Error("the Publishes never queued");
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      await holder.query("ROLLBACK");
      const answers = await Promise.all(pending);
      expect(answers.map((answer) => answer.statusCode).sort()).toEqual([
        200, 412,
      ]);
    } finally {
      await holder.end();
    }
    expect((await rows(item.id)).map(([, number]) => number)).toEqual([
      1, 2, 3,
    ]);
  });
});

describe("Preview and the export", () => {
  /** The Preview's ADRs, as its route builds them (story 8.8). */
  const preview = async (itemId: string) => {
    const read = await readProjectPreview(database.db, itemId);
    const live = await readLiveProfile(database.db);
    const profile = buildProfileRenderModelFromRevision(live!);
    if (!read?.workingCopy || !profile.ok) throw new Error("no preview");
    const { workingCopy, registrySlug, registeredAdrNumbers } = read;
    const result = buildProjectPreview(
      { ...workingCopy, registrySlug, registeredAdrNumbers },
      profile.model,
    );
    if (result.status !== "ready") throw new Error(result.reason);
    return result.model.locales.en.adrs.map(({ number, title }) => [
      number,
      title,
    ]);
  };

  it("previews provisional numbers and writes nothing, then the real ones", async () => {
    const draft = await create(withAdrs(2, 1));
    const provisional = [
      [1, "Decision 2"],
      [2, "Decision 1"],
    ];
    expect(await preview(draft.id)).toEqual(provisional);
    expect(await rows(draft.id)).toEqual([]);
    const published = await publish(draft);
    const pending = await save(published, withAdrs(3, 1, 2));
    expect(await preview(pending.id)).toEqual([
      ...provisional,
      [3, "Decision 3"],
    ]);
    expect(await rows(pending.id)).toHaveLength(2);
  });

  it("exports each live ADR under its number, without ids, and fails closed on a missing one", async () => {
    const item = await publish(await create(withAdrs(2, 1)));
    const result = await readProjectExport(database.db, COMMIT);
    if (!result.ok) throw new Error(result.failure.reason);
    exportSchema.parse(result.export);
    const { rows: slugs } = await query<{ slug: string }>(
      db.admin(),
      "SELECT slug FROM slug_registry WHERE item_id = $1",
      [item.id],
    );
    const model = result.export.projects.find(
      (project) => project.slug === slugs[0].slug,
    );
    expect(
      model?.locales.uk.adrs.map(({ route, title }) => [route, title]),
    ).toEqual([
      [
        { kind: "adr", locale: "uk", slug: slugs[0].slug, number: 1 },
        "Decision 2",
      ],
      [
        { kind: "adr", locale: "uk", slug: slugs[0].slug, number: 2 },
        "Decision 1",
      ],
    ]);
    expect(JSON.stringify(result.export)).not.toContain("aaaaaaaa-0000");

    // Out-of-band only: a live ADR without its number has no address.
    await query(
      db.admin(),
      "DELETE FROM project_adr_number WHERE item_id = $1 AND number = 2",
      [item.id],
    );
    expect(await readProjectExport(database.db, COMMIT)).toMatchObject({
      ok: false,
      failure: { reason: "invalid_source", itemId: item.id },
    });
  });
});
