// Which stored CV the Profile names (story 20.3; AD-4, AD-16): the rows of
// `cv_reference`, kept equal to the Working Copy in the transaction that writes
// it, and to the live revision in the Publish that creates it, as
// `media_reference` is (./media-references.ts); and the end of a file that
// nothing names any more.
import { CV_UNKNOWN_MESSAGE } from "@portfolio/contracts";
import { sql, type Transaction } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import type { ReadinessIssue } from "#api/domain/publish-readiness.js";
import type { MediaSlot } from "./media-references.js";

/** How long after its last upload an unreferenced file is kept. */
export const UNREFERENCED_CV_LIFETIME = "24 hours";

/**
 * An issue when the body names a file that is not stored: its upload was never
 * saved within a day. The row is locked, so it cannot go before the reference
 * to it is written.
 */
export async function unknownCvIssues(
  trx: Transaction<DB>,
  hash: string | undefined,
): Promise<ReadinessIssue[]> {
  if (hash === undefined) return [];
  const row = await trx
    .selectFrom("cv_document")
    .select("content_hash")
    .where("content_hash", "=", hash)
    .forKeyShare()
    .executeTakeFirst();
  return row === undefined
    ? [{ path: ["body", "cv"], message: CV_UNKNOWN_MESSAGE }]
    : [];
}

/** Empties these slots of the item. */
export async function clearCv(
  trx: Transaction<DB>,
  itemId: string,
  slots: readonly MediaSlot[],
): Promise<void> {
  await trx
    .deleteFrom("cv_reference")
    .where("source_item_id", "=", itemId)
    .where("slot", "in", slots)
    .execute();
}

/** Writes the file a body names into this empty slot of the item. */
export async function insertCv(
  trx: Transaction<DB>,
  itemId: string,
  slot: MediaSlot,
  hash: string | undefined,
): Promise<void> {
  if (hash === undefined) return;
  await trx
    .insertInto("cv_reference")
    .values({ source_item_id: itemId, slot, content_hash: hash })
    .execute();
}

/**
 * Deletes every file that nothing references and whose last upload is a day
 * old. Called at the end of a Save, Discard or Publish of the Profile, under
 * its row lock, which every writer of a reference holds: none can appear
 * between this statement's check and its delete. An upload of the same bytes
 * at the same moment either renews the time first, and the file stays, or
 * stores it again afterwards.
 */
export async function removeUnreferencedCvs(
  trx: Transaction<DB>,
): Promise<void> {
  await trx
    .deleteFrom("cv_document")
    .where(
      "uploaded_at",
      "<",
      sql<Date>`clock_timestamp() - ${UNREFERENCED_CV_LIFETIME}::interval`,
    )
    .where((eb) =>
      eb.not(
        eb.exists(
          eb
            .selectFrom("cv_reference")
            .select("cv_reference.content_hash")
            .whereRef(
              "cv_reference.content_hash",
              "=",
              "cv_document.content_hash",
            ),
        ),
      ),
    )
    .execute();
}
