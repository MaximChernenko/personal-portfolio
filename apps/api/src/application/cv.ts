// The Profile's downloadable CV (story 20.3; AD-4, AD-16, FR-44): storing an
// uploaded PDF, and the reads. PostgreSQL holds the bytes (Owner, 2026-12-29)
// and checks them (0017). Queries run as portfolio_api, within that
// migration's grants.
//
// An uploaded file is private until a Publish of a Profile that names it
// (./cv-references.ts): only `findLiveCv`, for the site build, gives one to
// anyone but the Owner.
import { createHash } from "node:crypto";
import type { CvDocument, CvRef } from "@portfolio/contracts";
import { sql, type Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import { judgeRevision } from "#api/domain/nda.js";
import { toSavedAt } from "./content-lifecycle.js";
import type { MediaSlot } from "./media-references.js";

const SIZE = sql<number>`octet_length(content)`;

interface DocumentRow {
  content_hash: string;
  file_name: string;
  uploaded_at: Date;
  bytes: number;
}

const toDocument = (row: DocumentRow): CvDocument => ({
  sha256: row.content_hash,
  bytes: row.bytes,
  fileName: row.file_name,
  uploadedAt: toSavedAt(row.uploaded_at),
});

/**
 * Stores the file, or finds it stored already: then it only gets the new file
 * name and time, in the same statement, so no clean-up takes it for abandoned.
 * The caller has checked that it is a PDF within the limit.
 */
export async function storeCv(
  db: Kysely<DB>,
  content: Buffer,
  fileName: string,
): Promise<CvDocument> {
  const row = await db
    .insertInto("cv_document")
    .values({
      content_hash: createHash("sha256").update(content).digest("hex"),
      content,
      file_name: fileName,
    })
    .onConflict((conflict) =>
      conflict.column("content_hash").doUpdateSet((eb) => ({
        file_name: eb.ref("excluded.file_name"),
        uploaded_at: sql<Date>`clock_timestamp()`,
      })),
    )
    .returning([
      "content_hash",
      "file_name",
      "uploaded_at",
      sql<number>`octet_length(cv_document.content)`.as("bytes"),
    ])
    .executeTakeFirstOrThrow();
  return toDocument(row);
}

/** A stored file without its bytes; `undefined` for an unknown hash. */
export async function findCv(
  db: Kysely<DB>,
  hash: string,
): Promise<CvDocument | undefined> {
  const row = await db
    .selectFrom("cv_document")
    .select(["content_hash", "file_name", "uploaded_at", SIZE.as("bytes")])
    .where("content_hash", "=", hash)
    .executeTakeFirst();
  return row === undefined ? undefined : toDocument(row);
}

/** A stored file for the Owner: its bytes and its original name. */
export async function readCv(
  db: Kysely<DB>,
  hash: string,
): Promise<
  { readonly content: Buffer; readonly fileName: string } | undefined
> {
  const row = await db
    .selectFrom("cv_document")
    .select(["content", "file_name"])
    .where("content_hash", "=", hash)
    .executeTakeFirst();
  return row === undefined
    ? undefined
    : { content: row.content, fileName: row.file_name };
}

/**
 * The bytes of the CV for the site build: only while the Profile's current
 * live revision names exactly this file and may be public (`judgeRevision`, as
 * for an image, ./media.ts `findLiveVariant`). Read in one statement, so the
 * answer is one committed state's. Any other hash, a draft's included, is
 * `undefined`.
 */
export async function findLiveCv(
  db: Kysely<DB>,
  hash: string,
): Promise<Buffer | undefined> {
  const row = await db
    .selectFrom("cv_reference")
    .innerJoin(
      "cv_document",
      "cv_document.content_hash",
      "cv_reference.content_hash",
    )
    .innerJoin("content_item", "content_item.id", "cv_reference.source_item_id")
    .innerJoin("published_revision", (join) =>
      join
        .onRef("published_revision.id", "=", "content_item.live_revision_id")
        .onRef("published_revision.item_id", "=", "content_item.id"),
    )
    .leftJoin(
      "nda_confirmation",
      "nda_confirmation.revision_id",
      "published_revision.id",
    )
    .where("cv_reference.slot", "=", "live")
    .where("cv_reference.content_hash", "=", hash)
    .where("content_item.type", "=", "profile")
    .select([
      "cv_document.content",
      "published_revision.schema_version",
      "published_revision.body",
      "published_revision.governance",
      "published_revision.nda_effective_sensitive",
      "nda_confirmation.checklist_version",
    ])
    .executeTakeFirst();
  if (row === undefined) return undefined;
  const standing = judgeRevision("profile", {
    schemaVersion: row.schema_version,
    body: row.body,
    governance: row.governance,
    ndaEffectiveSensitive: row.nda_effective_sensitive,
    approvedChecklistVersion: row.checklist_version,
  });
  return standing.kind === "unverifiable" ? undefined : row.content;
}

/**
 * The file the statement's `content_item` row's Working Copy or live revision
 * names, as the render model carries it, or NULL: a scalar subquery, so it
 * comes from the statement's own snapshot, like the body it belongs to.
 */
export const cvOf = (slot: MediaSlot) => sql<CvRef | null>`(
  SELECT jsonb_build_object(
      'sha256', cv_document.content_hash,
      'bytes', octet_length(cv_document.content)
    )
    FROM cv_reference
    JOIN cv_document ON cv_document.content_hash = cv_reference.content_hash
   WHERE cv_reference.source_item_id = content_item.id
     AND cv_reference.slot = ${slot}
)`;
