// Draft Project create and read (story 5.2; AD-3, AD-4, AD-5). Queries run as
// portfolio_api. Content State is only ever read from the generated
// `content_state` column, and stored content is returned as stored, never
// re-validated: a rule tightened later must not make an existing Draft
// unreadable.
import {
  PROJECT_BODY_SCHEMA_VERSION,
  contentStateSchema,
  type ContentState,
  type ProjectBody,
  type ProjectGovernance,
  type ProjectSave,
} from "@portfolio/contracts";
import { sql, type Kysely } from "kysely";
import type { DB, Json } from "#api/adapters/db/database.js";

/** A Project item with the two halves of its ETag, read in one snapshot. */
export interface ProjectRecord {
  /** The `bigint` id as its decimal string. */
  readonly id: string;
  readonly contentState: ContentState;
  readonly body: ProjectBody;
  readonly governance: ProjectGovernance;
  /** `site_state.db_epoch`. */
  readonly dbEpoch: string;
  /** The `bigint` edit_version as its decimal string. */
  readonly editVersion: string;
}

interface ProjectRow {
  id: string;
  content_state: string;
  edit_version: string;
  working_body: Json | null;
  working_governance: Json | null;
  working_schema_version: number | null;
  db_epoch: string;
}

/**
 * Raised for a row this code cannot read yet: one without a Working Copy (a
 * published item, which only a later story can create) or with a schema
 * version it does not know. The message names no content.
 */
export class UnreadableProjectError extends Error {
  constructor(reason: string) {
    super(`project cannot be read: ${reason}`);
    this.name = "UnreadableProjectError";
  }
}

function toRecord(row: ProjectRow): ProjectRecord {
  if (row.working_body === null || row.working_governance === null) {
    throw new UnreadableProjectError("no Working Copy");
  }
  if (row.working_schema_version !== PROJECT_BODY_SCHEMA_VERSION) {
    throw new UnreadableProjectError("unknown schema version");
  }
  return {
    id: row.id,
    contentState: contentStateSchema.parse(row.content_state),
    // Stored as validated at save time; deliberately not re-validated.
    body: row.working_body as ProjectBody,
    governance: row.working_governance as ProjectGovernance,
    dbEpoch: row.db_epoch,
    editVersion: row.edit_version,
  };
}

const ITEM_COLUMNS = [
  "id",
  "content_state",
  "edit_version",
  "working_body",
  "working_governance",
  "working_schema_version",
] as const;

/**
 * Creates a Draft Project in one transaction: the `content_item` row with its
 * Working Copy (saved at the database's `now()`, edit_version 1) and the
 * `db_epoch`, read in the same statement, then its `project` row. Either both
 * rows exist or neither does. `save` must already have passed `projectSaveSchema`.
 */
export function createDraftProject(
  db: Kysely<DB>,
  save: ProjectSave,
): Promise<ProjectRecord> {
  return db.transaction().execute(async (trx) => {
    const item = await trx
      .insertInto("content_item")
      .values({
        type: "project",
        // Sent as JSON text: pg would turn a JS array into a PostgreSQL array.
        working_body: JSON.stringify(save.body),
        working_governance: JSON.stringify(save.governance),
        working_schema_version: PROJECT_BODY_SCHEMA_VERSION,
        working_saved_at: sql<Date>`now()`,
      })
      // The epoch in the INSERT's own snapshot, so both ETag halves agree.
      .returning((eb) => [
        ...ITEM_COLUMNS,
        eb
          .selectFrom("site_state")
          .select("db_epoch")
          .$asScalar()
          .$notNull()
          .as("db_epoch"),
      ])
      .executeTakeFirstOrThrow();
    await trx.insertInto("project").values({ item_id: item.id }).execute();
    return toRecord(item);
  });
}

/**
 * The Project with this id and the current `db_epoch`, in one statement, or
 * `undefined`. `id` must be a valid decimal `bigint`.
 */
export async function findProject(
  db: Kysely<DB>,
  id: string,
): Promise<ProjectRecord | undefined> {
  const row = await db
    .selectFrom("content_item")
    .innerJoin("project", "project.item_id", "content_item.id")
    .crossJoin("site_state")
    .select(ITEM_COLUMNS.map((column) => `content_item.${column}` as const))
    .select("site_state.db_epoch")
    .where("content_item.id", "=", id)
    .executeTakeFirst();
  return row === undefined ? undefined : toRecord(row);
}
