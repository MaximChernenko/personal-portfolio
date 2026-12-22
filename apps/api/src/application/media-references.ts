// Which media assets an item places (story 15.1; AD-4, AD-16): the rows of
// `media_reference`, kept equal to the Working Copy in the transaction that
// writes it. The foreign key admits `ready` assets only (0013); the check
// here gives the Owner the field instead of a database error. Only the
// `working` slot is written: an item with an image is not published before
// story 15.2, which writes `live`.
import {
  MEDIA_UNKNOWN_MESSAGE,
  placedAssetIds,
  type LocatedRichText,
} from "@portfolio/contracts";
import type { Kysely, Transaction } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import type { ReadinessIssue } from "#api/domain/publish-readiness.js";

/**
 * One issue per rich-text value that places an asset which does not exist or
 * is not `ready`. An asset never leaves `ready`, so an answer without issues
 * stays true.
 */
export async function unknownAssetIssues(
  db: Kysely<DB>,
  values: readonly LocatedRichText[],
): Promise<ReadinessIssue[]> {
  const ids = placedAssetIds(values);
  if (ids.length === 0) return [];
  const rows = await db
    .selectFrom("media_asset")
    .select("id")
    .where("id", "in", ids)
    .where("state", "=", "ready")
    .execute();
  const known = new Set(rows.map(({ id }) => id));
  return values
    .filter((value) => placedAssetIds([value]).some((id) => !known.has(id)))
    .map(({ path }) => ({
      path: ["body", ...path],
      message: MEDIA_UNKNOWN_MESSAGE,
    }));
}

/** Empties the item's `working` slot. */
export async function clearWorkingAssets(
  trx: Transaction<DB>,
  itemId: string,
): Promise<void> {
  await trx
    .deleteFrom("media_reference")
    .where("source_item_id", "=", itemId)
    .where("slot", "=", "working")
    .execute();
}

/** Writes the assets a body places into the item's empty `working` slot. */
export async function insertWorkingAssets(
  trx: Transaction<DB>,
  itemId: string,
  values: readonly LocatedRichText[],
): Promise<void> {
  const ids = placedAssetIds(values);
  if (ids.length === 0) return;
  await trx
    .insertInto("media_reference")
    .values(
      ids.map((id) => ({
        source_item_id: itemId,
        slot: "working",
        asset_id: id,
      })),
    )
    .execute();
}
