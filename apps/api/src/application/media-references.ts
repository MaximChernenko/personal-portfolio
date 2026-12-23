// Which media assets an item places (story 15.1; AD-4, AD-16): the rows of
// `media_reference`, kept equal to the Working Copy in the transaction that
// writes it, and to the live revision in the Publish that creates it (story
// 15.2). The foreign key admits `ready` assets only (0013); the check here
// gives the Owner the field instead of a database error.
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

/** `working`: the Working Copy's assets; `live`: the live revision's. */
export type MediaSlot = "working" | "live";

/** Empties these slots of the item. */
export async function clearAssets(
  trx: Transaction<DB>,
  itemId: string,
  slots: readonly MediaSlot[],
): Promise<void> {
  await trx
    .deleteFrom("media_reference")
    .where("source_item_id", "=", itemId)
    .where("slot", "in", slots)
    .execute();
}

/** Writes the assets a body places into this empty slot of the item. */
export async function insertAssets(
  trx: Transaction<DB>,
  itemId: string,
  slot: MediaSlot,
  values: readonly LocatedRichText[],
): Promise<void> {
  const ids = placedAssetIds(values);
  if (ids.length === 0) return;
  await trx
    .insertInto("media_reference")
    .values(
      ids.map((id) => ({
        source_item_id: itemId,
        slot,
        asset_id: id,
      })),
    )
    .execute();
}
