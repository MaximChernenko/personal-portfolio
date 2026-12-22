// The Project render-model builder over rows the real Publish writes on real
// PostgreSQL (story 8.7, criteria 7 and 10). Items are created, saved,
// discarded and published through the application functions as
// portfolio_api; Working Copies, revisions and registry slugs are read, and
// corrupted revisions INSERTed, as portfolio_migrator. Setup is copied from
// adapters/http/project-publish.integration.test.ts.
import { readFileSync } from "node:fs";
import {
  LOCALES,
  type Locale,
  type ProjectBody,
  type ProjectGovernance,
  type ProjectRenderModel,
  type ProjectSave,
  type RichText,
  exportSchema,
} from "@portfolio/contracts";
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
import {
  buildProjectRenderModelFromRevision,
  buildProjectRenderModelFromWorkingCopy,
  type ProjectRenderModelResult,
} from "#api/domain/project-render-model.js";
import {
  createDraftProject,
  discardProject,
  type ExpectedVersion,
  type ProjectRecord,
  publishProject,
  saveProject,
} from "./projects.js";

let db: TestDatabase;
let dir: string;
let database: Database;

const migrator = () => db.as(MIGRATOR_ROLE);

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: migrator(),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "30s",
  });
  database = createDatabase(db.url(API_ROLE));
});

afterAll(async () => {
  await database?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

async function asMigrator<Row extends pg.QueryResultRow>(
  sql: string,
  values?: unknown[],
): Promise<Row[]> {
  return (await query<Row>(migrator(), sql, values)).rows;
}

function doc(...paragraphs: string[]): RichText {
  return {
    type: "doc",
    content: paragraphs.map((text) =>
      text === ""
        ? { type: "paragraph" }
        : { type: "paragraph", content: [{ type: "text", text }] },
    ),
  };
}

/** A Personal Working Copy that passes the publish tier, in English. */
function ready(title: string): ProjectSave {
  return {
    body: {
      title: { en: title },
      summary: { en: doc(`${title} summary`, "", "Second paragraph.") },
      role: { en: doc(`${title} role`) },
      keyOutcomes: { en: doc(`${title} outcomes`) },
      technologies: ["TypeScript", "PostgreSQL"],
      period: { start: { year: 2025, month: 1 } },
    },
    governance: { evidenceLabel: "personal" },
  };
}

/** `ready` with every Tier-1 field in Ukrainian too. */
function bilingual(title: string): ProjectSave {
  const save = ready(title);
  return {
    body: {
      ...save.body,
      title: { en: title, uk: `${title} uk` },
      summary: { en: doc("Summary"), uk: doc("Підсумок", "") },
      role: { en: doc("Role"), uk: doc("Роль") },
      keyOutcomes: { en: doc("Outcomes"), uk: doc("Результати") },
    },
    governance: save.governance,
  };
}

function version(record: ProjectRecord): ExpectedVersion {
  return { dbEpoch: record.dbEpoch, editVersion: record.editVersion };
}

interface WorkingCopyRow {
  working_schema_version: number | null;
  working_body: unknown;
  working_governance: unknown;
}

interface RevisionRow {
  id: string;
  schema_version: number;
  body: unknown;
  governance: unknown;
  available_locales: unknown;
  slug: string;
}

const REVISION_COLUMNS =
  "r.id, r.schema_version, r.body, r.governance, r.available_locales, r.slug";

/** The Working Copy exactly as stored. */
async function workingCopy(id: string): Promise<WorkingCopyRow> {
  const [row] = await asMigrator<WorkingCopyRow>(
    `SELECT working_schema_version, working_body, working_governance
       FROM content_item WHERE id = $1`,
    [id],
  );
  expect(row.working_body).not.toBeNull();
  return row;
}

/** The item's current live revision exactly as stored. */
async function liveRevision(id: string): Promise<RevisionRow> {
  const [row] = await asMigrator<RevisionRow>(
    `SELECT ${REVISION_COLUMNS}
       FROM content_item i JOIN published_revision r ON r.id = i.live_revision_id
      WHERE i.id = $1`,
    [id],
  );
  return row;
}

/** The item's registered slug (exactly one row). */
async function registrySlug(id: string): Promise<string> {
  const rows = await asMigrator<{ slug: string }>(
    "SELECT slug FROM slug_registry WHERE type = 'project' AND item_id = $1",
    [id],
  );
  expect(rows).toHaveLength(1);
  return rows[0].slug;
}

function fromWorkingCopy(
  row: WorkingCopyRow,
  slug: string,
): ProjectRenderModelResult {
  return buildProjectRenderModelFromWorkingCopy({
    schemaVersion: row.working_schema_version,
    body: row.working_body,
    governance: row.working_governance,
    slug,
    adrNumbers: {},
  });
}

function fromRevision(
  row: RevisionRow,
  slug: string = row.slug,
): ProjectRenderModelResult {
  return buildProjectRenderModelFromRevision({
    schemaVersion: row.schema_version,
    body: row.body,
    governance: row.governance,
    slug,
    availableLocales: row.available_locales,
    adrNumbers: {},
  });
}

function expectModel(result: ProjectRenderModelResult): ProjectRenderModel {
  if (!result.ok) {
    throw new Error(
      `expected a model, got ${result.reason} ${JSON.stringify(result.issues)}`,
    );
  }
  return result.model;
}

async function create(save: ProjectSave): Promise<ProjectRecord> {
  const outcome = await createDraftProject(database.db, save);
  if (outcome.kind !== "created") throw new Error("not created");
  return outcome.record;
}

async function publish(record: ProjectRecord): Promise<ProjectRecord> {
  const outcome = await publishProject(database.db, record.id, version(record));
  if (outcome.kind !== "published") {
    throw new Error(`expected published, got ${outcome.kind}`);
  }
  return outcome.record;
}

/**
 * Publishes the item's saved Working Copy and returns the models built from
 * that Working Copy (as stored just before Publish) and from the resulting
 * revision, both with the item's registered slug.
 */
async function publishAndBuild(record: ProjectRecord) {
  const before = await workingCopy(record.id);
  const published = await publish(record);
  const slug = await registrySlug(record.id);
  const revision = await liveRevision(record.id);
  expect(revision.slug).toBe(slug);
  return {
    published,
    slug,
    revision,
    fromWorkingCopy: expectModel(fromWorkingCopy(before, slug)),
    fromRevision: expectModel(fromRevision(revision, slug)),
  };
}

describe("criterion 7: a Working Copy and its revision give the same model", () => {
  it.each([
    ["English only", ready("Render parity English")],
    ["bilingual", bilingual("Render parity bilingual")],
  ])("%s, at first Publish", async (_name, save) => {
    const {
      fromWorkingCopy: wc,
      fromRevision: rev,
      slug,
    } = await publishAndBuild(await create(save));
    expect(rev).toEqual(wc);
    expect(rev.slug).toBe(slug);
    expect(rev.availableLocales).toEqual(
      save.body.title?.uk === undefined ? ["en"] : ["en", "uk"],
    );
  });

  it("after Pending Changes were added and Discarded, and at the next Publish", async () => {
    const first = await publishAndBuild(
      await create(bilingual("Render parity pending")),
    );
    expect(first.fromRevision).toEqual(first.fromWorkingCopy);

    // Pending Changes, then Discard: the live revision's model is unchanged.
    const saved = await saveProject(
      database.db,
      first.published.id,
      version(first.published),
      ready("Render parity pending changed"),
    );
    if (saved.kind !== "saved") throw new Error(`save: ${saved.kind}`);
    const discarded = await discardProject(
      database.db,
      saved.record.id,
      version(saved.record),
    );
    if (discarded.kind !== "discarded") {
      throw new Error(`discard: ${discarded.kind}`);
    }
    const afterDiscard = await liveRevision(first.published.id);
    expect(afterDiscard.id).toBe(first.revision.id);
    expect(expectModel(fromRevision(afterDiscard))).toEqual(first.fromRevision);

    // New Pending Changes, then Publish: revision 2 matches its Working Copy
    // and keeps the registered slug.
    const resaved = await saveProject(
      database.db,
      discarded.record.id,
      version(discarded.record),
      ready("Render parity pending republished"),
    );
    if (resaved.kind !== "saved") throw new Error(`save: ${resaved.kind}`);
    const second = await publishAndBuild(resaved.record);
    expect(second.revision.id).not.toBe(first.revision.id);
    expect(second.fromRevision).toEqual(second.fromWorkingCopy);
    expect(second.slug).toBe(first.slug);
    expect(second.fromRevision.availableLocales).toEqual(["en"]);
    expect(second.fromRevision).not.toEqual(first.fromRevision);
  });
});

describe("fixture-equivalent content round-trips through Publish", () => {
  const fixture = exportSchema.parse(
    JSON.parse(
      readFileSync(
        new URL("../../../site/fixtures/site-export.json", import.meta.url),
        "utf8",
      ),
    ),
  );

  function sourceOf(project: ProjectRenderModel): ProjectSave {
    const body: ProjectBody = {
      title: {},
      summary: {},
      role: {},
      keyOutcomes: {},
      technologies: [...project.technologies],
    };
    if (project.period !== undefined) body.period = project.period;
    for (const locale of LOCALES) {
      const page = project.locales[locale];
      if (page.fallback) continue;
      for (const field of [
        "title",
        "summary",
        "role",
        "keyOutcomes",
      ] as const) {
        (body[field] as Record<Locale, unknown>)[locale] = page[field];
      }
    }
    const governance: ProjectGovernance = {
      evidenceLabel: project.evidenceLabel,
    };
    return structuredClone({ body, governance });
  }

  /** The fixture model under the slug the registry assigned. */
  function withSlug(
    project: ProjectRenderModel,
    slug: string,
  ): ProjectRenderModel {
    const page = (locale: Locale) => ({
      ...project.locales[locale],
      route: { kind: "project" as const, locale, slug },
    });
    return { ...project, slug, locales: { en: page("en"), uk: page("uk") } };
  }

  // The Commercial fixture cannot be published (the NDA/Commercial block);
  // its parity is proven by the unit tests, as is the case study's: a model
  // holds no entry ids, so it has no equivalent stored body.
  it.each(
    fixture.projects
      .filter(
        (project) =>
          project.evidenceLabel === "personal" &&
          project.locales.en.caseStudy === undefined,
      )
      .map((project) => [project.slug, project] as const),
  )("%s", async (_slug, project) => {
    const {
      fromWorkingCopy: wc,
      fromRevision: rev,
      slug,
    } = await publishAndBuild(await create(sourceOf(project)));
    expect(rev).toEqual(wc);
    expect(rev).toEqual(withSlug(project, slug));
  });

  it("includes the bilingual fixture", () => {
    expect(
      fixture.projects.some(
        (project) =>
          project.evidenceLabel === "personal" &&
          project.availableLocales.includes("uk"),
      ),
    ).toBe(true);
  });
});

describe("criterion 10: revisions corrupted outside the API are refused", () => {
  let itemId: string;

  beforeAll(async () => {
    const published = await publish(await create(ready("Render corrupted")));
    itemId = published.id;
  });

  /** INSERTs a revision as the migrator, bypassing every API check. */
  async function corrupted(values: {
    schemaVersion?: number;
    body?: unknown;
    governance?: unknown;
    availableLocales?: string[];
  }): Promise<RevisionRow> {
    const save = ready("Render corrupted");
    const [row] = await asMigrator<RevisionRow>(
      `INSERT INTO published_revision AS r (item_id, revision_no, schema_version, body,
                                           governance, available_locales,
                                           nda_effective_sensitive, slug)
       SELECT $1::bigint, max(revision_no) + 1, $2::int, $3::jsonb, $4::jsonb, $5::text[], false,
              'render-corrupted'
         FROM published_revision WHERE item_id = $1::bigint
       RETURNING ${REVISION_COLUMNS}`,
      [
        itemId,
        values.schemaVersion ?? 1,
        JSON.stringify(values.body ?? save.body),
        JSON.stringify(values.governance ?? save.governance),
        values.availableLocales ?? ["en"],
      ],
    );
    return row;
  }

  it("the uncorrupted control row builds", async () => {
    expectModel(fromRevision(await corrupted({})));
  });

  it.each<[string, Parameters<typeof corrupted>[0], string]>([
    ["schema_version 2", { schemaVersion: 2 }, "unsupported_schema_version"],
    [
      "{en,uk} with uk missing",
      { availableLocales: ["en", "uk"] },
      "inconsistent_availability",
    ],
    ["{uk}", { availableLocales: ["uk"] }, "invalid_source"],
    [
      "an unknown body key",
      { body: { ...ready("x").body, secretNote: "corruptmarker" } },
      "invalid_source",
    ],
    [
      "an unknown governance key",
      {
        governance: { evidenceLabel: "personal", internal: "corruptmarker" },
      },
      "invalid_source",
    ],
    [
      "a wrong type",
      { body: { ...ready("x").body, title: { en: 5 } } },
      "invalid_source",
    ],
    [
      "a non-boolean NDA flag",
      {
        governance: {
          evidenceLabel: "personal",
          ndaSensitive: "corruptmarker",
        },
      },
      "invalid_source",
    ],
    [
      "a not-publishable body",
      { body: { title: { en: "Only a title" } } },
      "not_publishable",
    ],
  ])("%s: %s", async (_name, values, reason) => {
    const row = await corrupted(values);
    const result = fromRevision(row);
    expect(result).toMatchObject({ ok: false, reason });
    expect(JSON.stringify(result)).not.toContain("corruptmarker");
    expect(JSON.stringify(result)).not.toMatch(/secretNote|internal/);
  });

  it("a body __proto__ key read back through pg is refused, not stripped", async () => {
    const [row] = await asMigrator<RevisionRow>(
      `INSERT INTO published_revision AS r (item_id, revision_no, schema_version, body,
                                           governance, available_locales,
                                           nda_effective_sensitive, slug)
       SELECT $1::bigint, max(revision_no) + 1, 1,
              $2::jsonb || '{"__proto__": {"polluted": "corruptmarker"}}'::jsonb,
              '{"evidenceLabel": "personal"}', '{en}', false, 'render-corrupted'
         FROM published_revision WHERE item_id = $1::bigint
       RETURNING ${REVISION_COLUMNS}`,
      [itemId, JSON.stringify(ready("Render corrupted").body)],
    );
    const result = fromRevision(row);
    expect(result).toEqual({
      ok: false,
      reason: "invalid_source",
      issues: [{ path: ["body"], code: "unrecognized_keys" }],
    });
  });
});
