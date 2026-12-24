// Checking a removal from outside and recording the result (story 12.1; AD-11;
// Owner decisions D1, D4, D5). The request names an item and nothing else:
// the addresses come from the database, the origin from the configuration and
// the result from the answers. Queries run as portfolio_api, within 0016's
// grants; its trigger refuses a result that does not belong to the removal
// and the attempt it names, and sets the time.
//
// Whether a check may start (the deployment that leaves the item out has
// succeeded, its deletion and purge included) is the caller's to decide
// (adapters/http/site.ts).
import {
  LOCALES,
  mediaPath,
  pageFilePaths,
  placedAssetIds,
  projectRichTexts,
  type MediaRef,
  type ProjectBody,
} from "@portfolio/contracts";
import { sql, type Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import type { CheckOutcome } from "#api/domain/removal.js";
import { WRITE_LOCK_TIMEOUT } from "./content-lifecycle.js";

/** One removal as a check starts on it. */
export interface RemovalTarget {
  readonly contentVersion: string;
  /** Every public path to ask, each once. */
  readonly paths: readonly string[];
}

/**
 * The removal of this item and its addresses now, in one snapshot; `undefined`
 * when the item is live or has none. In both Locales, whether or not the
 * withdrawn version had it: the Project page and the page of every ADR number
 * the Project ever registered, each with its data files. Then every width of
 * the images the withdrawn version placed, without those that any live item
 * places now: they are public on its account. `id` must be a valid decimal
 * `bigint`.
 */
export async function readRemovalTarget(
  db: Kysely<DB>,
  id: string,
): Promise<RemovalTarget | undefined> {
  return db
    .transaction()
    .setIsolationLevel("repeatable read")
    .setAccessMode("read only")
    .execute(async (trx) => {
      await sql`SET LOCAL lock_timeout = ${sql.lit(WRITE_LOCK_TIMEOUT)}`.execute(
        trx,
      );
      const removal = await trx
        .selectFrom("item_removal")
        .innerJoin("content_item", "content_item.id", "item_removal.item_id")
        .innerJoin(
          "published_revision",
          "published_revision.id",
          "item_removal.revision_id",
        )
        .select([
          "item_removal.content_version",
          "published_revision.slug",
          "published_revision.body",
        ])
        .where("item_removal.item_id", "=", id)
        .where("content_item.type", "=", "project")
        .where("content_item.live_revision_id", "is", null)
        .executeTakeFirst();
      if (removal === undefined) return undefined;
      const numbers = await trx
        .selectFrom("project_adr_number")
        .select("number")
        .where("item_id", "=", id)
        .orderBy("number")
        .execute();
      const placed = placedAssetIds(
        projectRichTexts(removal.body as unknown as ProjectBody),
      );
      const assets =
        placed.length === 0
          ? []
          : await trx
              .selectFrom("media_asset")
              .select([
                "id",
                "content_hash",
                "width",
                "height",
                "variant_widths",
              ])
              .where("id", "in", placed)
              .where((eb) =>
                eb.not(
                  eb.exists(
                    eb
                      .selectFrom("media_reference")
                      .select("media_reference.asset_id")
                      .whereRef(
                        "media_reference.asset_id",
                        "=",
                        "media_asset.id",
                      )
                      .where("media_reference.slot", "=", "live"),
                  ),
                ),
              )
              .orderBy("id")
              .execute();
      const { slug } = removal;
      const pages = LOCALES.flatMap((locale) => [
        ...pageFilePaths({ kind: "project", locale, slug }),
        ...numbers.flatMap(({ number }) =>
          pageFilePaths({ kind: "adr", locale, slug, number }),
        ),
      ]);
      const images = assets.flatMap((asset) => {
        const ref: MediaRef = {
          assetId: asset.id,
          sha256: asset.content_hash,
          width: asset.width,
          height: asset.height,
          variantWidths: asset.variant_widths,
        };
        return ref.variantWidths.map((width) => mediaPath(ref, width));
      });
      return {
        contentVersion: removal.content_version,
        paths: [...pages, ...images],
      };
    });
}

/**
 * Records what a check ended in, for the removal it started on and the
 * dispatch attempt it followed; `false`, with nothing written, when either is
 * no longer the current one: the item was published again, unpublished again
 * or verified by another check, a newer deployment was requested, or the
 * database was restored. `site_state` is locked FOR SHARE first, so the
 * attempt and the epoch cannot change between this check and the write; the
 * item's row is not locked: a Publish deletes the removal's row, and this
 * UPDATE waits for that and then finds nothing.
 */
export async function recordRemovalCheck(
  db: Kysely<DB>,
  id: string,
  followed: { readonly contentVersion: string; readonly attempt: string },
  outcome: CheckOutcome,
): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    await sql`SELECT set_config('lock_timeout', ${WRITE_LOCK_TIMEOUT}, true)`.execute(
      trx,
    );
    const site = await trx
      .selectFrom("site_state")
      .select(["dispatch_attempt", "db_epoch", "last_dispatch_db_epoch"])
      .forShare()
      .executeTakeFirstOrThrow();
    if (
      site.dispatch_attempt !== followed.attempt ||
      site.last_dispatch_db_epoch !== site.db_epoch
    ) {
      return false;
    }
    const written = await trx
      .updateTable("item_removal")
      .set({
        check_result: outcome.result,
        check_cause: outcome.result === "removed" ? null : outcome.cause,
        checked_attempt: followed.attempt,
      })
      .where("item_id", "=", id)
      .where("content_version", "=", followed.contentVersion)
      // Verified in this epoch is final.
      .where((eb) =>
        eb.or([
          eb("check_result", "is", null),
          eb("check_result", "!=", "removed"),
          eb("checked_db_epoch", "!=", site.db_epoch),
        ]),
      )
      .executeTakeFirst();
    return written.numUpdatedRows === 1n;
  });
}
