// Media assets: storing a processed image, listing and reading assets (story
// 15.1; AD-16). PostgreSQL decides what exists; an object without a `ready`
// row means nothing. Queries run as portfolio_api, within 0013's grants.
//
// An upload is: clean up at most one abandoned upload, claim the picture's
// hash, write every object, finish. It may stop anywhere, and repeating it
// ends in one `ready` row with one set of objects. Several API instances may
// do any of this at once; row locks, the unique hash and the database clock
// decide everything, and no instance trusts its own memory or clock:
//
// - Two uploads of one picture share one row and write the same bytes to the
//   same keys. The first to finish makes it `ready`; the other finds that and
//   returns the same asset.
// - An upload writes and finishes only within CLAIM_LIFETIME of its own claim,
//   asked of the database before every write. The clean-up touches a row only
//   ABANDONED_AFTER its last claim, so whatever an upload wrote is still there
//   when it finishes, and one that stalled for longer writes nothing more.
// - The clean-up deletes the objects while it holds the row's lock. If it
//   stalls and loses that lock, its remaining deletes still go to the old
//   row's keys. So a row old enough to be cleaned up is never claimed under
//   its old id: the claim gives it a new one, whose keys no clean-up knows.
import type { MediaAsset, MediaRef } from "@portfolio/contracts";
import { sql, type Kysely } from "kysely";
import type { DB } from "#api/adapters/db/database.js";
import type { ProcessedImage } from "#api/adapters/image-processing.js";
import type { MediaStorage } from "#api/adapters/media-storage.js";
import { judgeRevision } from "#api/domain/nda.js";
import { toSavedAt } from "./content-lifecycle.js";
import type { MediaSlot } from "./media-references.js";

/** How long after its claim an upload may still write and finish. */
export const CLAIM_LIFETIME = "5 minutes";
/** How long after its last claim an unfinished upload is abandoned. */
export const ABANDONED_AFTER = "24 hours";
/**
 * How long a claim waits for a clean-up of the same picture to end: longer
 * than the clean-up's own deletes may take. Then 55P03, a 503.
 */
export const CLAIM_LOCK_TIMEOUT = "15s";

/** The part of an asset its object keys are made of. */
interface AssetKeys {
  readonly id: string;
  readonly contentHash: string;
}

/** An asset's object keys (AD-16) hold its id and hash, never a file name. */
export const masterKey = ({ id, contentHash }: AssetKeys) =>
  `masters/${id}-${contentHash}.webp`;
export const variantKey = ({ id, contentHash }: AssetKeys, width: number) =>
  `variants/${id}-${contentHash}/${width}.webp`;

const objectKeys = (asset: AssetKeys, widths: readonly number[]) => [
  masterKey(asset),
  ...widths.map((width) => variantKey(asset, width)),
];

/** Deletes every key, waiting for all; rejects with the first failure. */
async function deleteObjects(
  storage: MediaStorage,
  keys: readonly string[],
): Promise<void> {
  const results = await Promise.allSettled(
    keys.map((key) => storage.delete(key)),
  );
  const failed = results.find((result) => result.status === "rejected");
  if (failed !== undefined) throw failed.reason;
}

/**
 * Removes at most one abandoned upload: one transaction locks its row,
 * deletes its objects, deletes the row and commits. A row another instance
 * has locked is skipped, and PostgreSQL checks the state and the 24 h again
 * on the row it locked. Any failure rolls back and leaves the row for a later
 * upload. Resolves to whether one was removed.
 */
export function removeAbandonedUpload(
  db: Kysely<DB>,
  storage: MediaStorage,
): Promise<boolean> {
  return db.transaction().execute(async (trx) => {
    const row = await trx
      .selectFrom("media_asset")
      .select(["id", "content_hash", "variant_widths"])
      .where("state", "=", "processing")
      .where(
        "claimed_at",
        "<",
        sql<Date>`clock_timestamp() - ${ABANDONED_AFTER}::interval`,
      )
      .orderBy("claimed_at")
      .limit(1)
      .forUpdate()
      .skipLocked()
      .executeTakeFirst();
    if (row === undefined) return false;
    await deleteObjects(
      storage,
      objectKeys(
        { id: row.id, contentHash: row.content_hash },
        row.variant_widths,
      ),
    );
    await trx
      .deleteFrom("media_asset")
      .where("id", "=", row.id)
      .where("state", "=", "processing")
      .execute();
    return true;
  });
}

interface Claim extends AssetKeys {
  /** The claim's instant, by the database clock. */
  readonly claimedAt: Date;
  /** `CLAIM_LIFETIME`, or a test's. */
  readonly lifetime: string;
}

interface ClaimRow {
  id: string;
  claimed_at: Date;
}

/**
 * Claims the picture's hash in one statement: a new `processing` row, or the
 * existing one with its clock reset, under a new id once it is old enough for
 * a clean-up to have begun on it. `undefined` when the picture is `ready`,
 * which is final. The statement waits for a clean-up of the same row; when
 * that removed the row, PostgreSQL inserts a new one.
 *
 * The keys of an id given up are `replaced`: nothing can finish under them.
 * The old id is read just before, because AD-3 keeps `OLD` out of RETURNING;
 * one missed in between leaves private objects that mean nothing.
 */
async function claimUpload(
  db: Kysely<DB>,
  image: ProcessedImage,
  fileName: string,
  lifetime: string,
): Promise<
  { readonly claim: Claim; readonly replaced: readonly string[] } | undefined
> {
  const widths = image.variants.map(({ width }) => width);
  const { contentHash } = image;
  const before = await db
    .selectFrom("media_asset")
    .select(["id", "variant_widths"])
    .where("content_hash", "=", contentHash)
    .where("state", "=", "processing")
    .executeTakeFirst();
  const row = await db.transaction().execute(async (trx) => {
    await sql`SELECT set_config('lock_timeout', ${CLAIM_LOCK_TIMEOUT}, true)`.execute(
      trx,
    );
    const { rows } = await sql<ClaimRow>`
      INSERT INTO media_asset (content_hash, file_name, width, height, variant_widths)
      VALUES (${contentHash}, ${fileName}, ${image.width}, ${image.height}, ${widths}::integer[])
      ON CONFLICT (content_hash) DO UPDATE SET
        id = CASE
          WHEN media_asset.claimed_at < clock_timestamp() - ${ABANDONED_AFTER}::interval
          THEN gen_random_uuid() ELSE media_asset.id END,
        file_name = excluded.file_name,
        width = excluded.width,
        height = excluded.height,
        variant_widths = excluded.variant_widths,
        claimed_at = clock_timestamp()
      WHERE media_asset.state = 'processing'
      RETURNING id, claimed_at
    `.execute(trx);
    return rows[0];
  });
  if (row === undefined) return undefined;
  return {
    claim: { id: row.id, contentHash, claimedAt: row.claimed_at, lifetime },
    // Another id now: the earlier one is gone from the database for good.
    replaced:
      before === undefined || before.id === row.id
        ? []
        : objectKeys({ id: before.id, contentHash }, before.variant_widths),
  };
}

/** SQL: still within the claim's lifetime, now, by the database clock. */
const claimIsLive = ({ claimedAt, lifetime }: Claim) =>
  sql<boolean>`clock_timestamp() < ${claimedAt}::timestamptz + ${lifetime}::interval`;

/** Whether the claim's row still exists and the claim may still write. */
async function mayWrite(db: Kysely<DB>, claim: Claim): Promise<boolean> {
  const row = await db
    .selectFrom("media_asset")
    .select(claimIsLive(claim).as("live"))
    .where("id", "=", claim.id)
    .executeTakeFirst();
  return row?.live === true;
}

const ASSET_COLUMNS = [
  "id",
  "content_hash",
  "file_name",
  "width",
  "height",
  "variant_widths",
  "ready_at",
] as const;

interface AssetRow {
  id: string;
  content_hash: string;
  file_name: string;
  width: number;
  height: number;
  variant_widths: number[];
  ready_at: Date | null;
}

function toAsset(row: AssetRow): MediaAsset {
  // media_asset_ready_at: a ready row has its time.
  if (row.ready_at === null) throw new Error("media asset is not ready");
  return {
    assetId: row.id,
    sha256: row.content_hash,
    width: row.width,
    height: row.height,
    variantWidths: row.variant_widths,
    fileName: row.file_name,
    uploadedAt: toSavedAt(row.ready_at),
  };
}

async function readyByHash(
  db: Kysely<DB>,
  contentHash: string,
): Promise<MediaAsset | undefined> {
  const row = await db
    .selectFrom("media_asset")
    .select(ASSET_COLUMNS)
    .where("content_hash", "=", contentHash)
    .where("state", "=", "ready")
    .executeTakeFirst();
  return row === undefined ? undefined : toAsset(row);
}

/**
 * `processing` → `ready`, with what this upload wrote, if its claim is still
 * live. `undefined` when it is not, or when the row is gone or already
 * `ready`.
 */
async function finishUpload(
  db: Kysely<DB>,
  claim: Claim,
  image: ProcessedImage,
): Promise<MediaAsset | undefined> {
  const row = await db
    .updateTable("media_asset")
    .set({
      state: "ready",
      ready_at: sql<Date>`clock_timestamp()`,
      width: image.width,
      height: image.height,
      variant_widths: image.variants.map(({ width }) => width),
    })
    .where("id", "=", claim.id)
    .where("state", "=", "processing")
    .where(claimIsLive(claim))
    .returning(ASSET_COLUMNS)
    .executeTakeFirst();
  return row === undefined ? undefined : toAsset(row);
}

export type StoreOutcome =
  | { readonly kind: "created"; readonly asset: MediaAsset }
  /** The picture was uploaded before, or by another upload meanwhile. */
  | { readonly kind: "existing"; readonly asset: MediaAsset }
  /** The claim ran out before the last write; the upload can be repeated. */
  | { readonly kind: "expired" };

export interface StoreImageOptions {
  /**
   * Hears a failed clean-up, of an abandoned upload or of the objects of an
   * id this claim gave up. It never fails the upload.
   */
  readonly onCleanupFailure?: (error: unknown) => void;
  /** For tests: a shorter `CLAIM_LIFETIME`. */
  readonly claimLifetime?: string;
}

/**
 * Stores a processed image as one asset. A failing object write throws the
 * storage's error and leaves the row `processing`: invisible, until the
 * upload is repeated or cleaned up.
 */
export async function storeImage(
  db: Kysely<DB>,
  storage: MediaStorage,
  image: ProcessedImage,
  fileName: string,
  {
    onCleanupFailure = () => undefined,
    claimLifetime = CLAIM_LIFETIME,
  }: StoreImageOptions = {},
): Promise<StoreOutcome> {
  await removeAbandonedUpload(db, storage).catch(onCleanupFailure);

  const existing = async (): Promise<StoreOutcome> => {
    const asset = await readyByHash(db, image.contentHash);
    return asset === undefined
      ? { kind: "expired" }
      : { kind: "existing", asset };
  };

  const claimed = await claimUpload(db, image, fileName, claimLifetime);
  if (claimed === undefined) return existing();
  const { claim, replaced } = claimed;
  await deleteObjects(storage, replaced).catch(onCleanupFailure);

  // Every object, whatever an earlier attempt may have left.
  const objects = [
    { key: masterKey(claim), bytes: image.master },
    ...image.variants.map(({ width, bytes }) => ({
      key: variantKey(claim, width),
      bytes,
    })),
  ];
  for (const { key, bytes } of objects) {
    if (!(await mayWrite(db, claim))) return existing();
    await storage.put(key, bytes);
  }
  const asset = await finishUpload(db, claim, image);
  return asset === undefined ? existing() : { kind: "created", asset };
}

/** Every `ready` asset, newest first. */
export async function listAssets(db: Kysely<DB>): Promise<MediaAsset[]> {
  const rows = await db
    .selectFrom("media_asset")
    .select(ASSET_COLUMNS)
    .where("state", "=", "ready")
    .orderBy("ready_at", "desc")
    .orderBy("id")
    .execute();
  return rows.map(toAsset);
}

/** A `ready` asset that has a variant of this width. */
const variantRow = (db: Kysely<DB>, id: string, width: number) =>
  db
    .selectFrom("media_asset")
    .select(["media_asset.id", "media_asset.content_hash"])
    .where("media_asset.id", "=", id)
    .where("media_asset.state", "=", "ready")
    .where(sql<boolean>`${width}::integer = ANY (media_asset.variant_widths)`);

/** The key of a `ready` asset's variant, or `undefined` without one. */
export async function findVariant(
  db: Kysely<DB>,
  id: string,
  width: number,
): Promise<string | undefined> {
  const row = await variantRow(db, id, width).executeTakeFirst();
  return row === undefined
    ? undefined
    : variantKey({ id: row.id, contentHash: row.content_hash }, width);
}

/**
 * As `findVariant`, for the site build (story 15.2): only while the current
 * live revision of some item places the asset and may be public
 * (`judgeRevision`, as in the export: clear, or NDA-sensitive with an approval
 * of exactly that revision, story 16.1). The `live` reference alone is not
 * enough: an item without a live revision, or with one that may not be public,
 * gives nothing, and an image that two items place is judged by each. Read in
 * one statement, so the answer is one committed state's.
 */
export async function findLiveVariant(
  db: Kysely<DB>,
  id: string,
  width: number,
): Promise<string | undefined> {
  const rows = await variantRow(db, id, width)
    .innerJoin("media_reference", "media_reference.asset_id", "media_asset.id")
    .innerJoin(
      "content_item",
      "content_item.id",
      "media_reference.source_item_id",
    )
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
    .where("media_reference.slot", "=", "live")
    .select([
      "content_item.type",
      "published_revision.schema_version",
      "published_revision.body",
      "published_revision.governance",
      "published_revision.nda_effective_sensitive",
      "nda_confirmation.checklist_version",
    ])
    .execute();
  const row = rows.find(
    (each) =>
      judgeRevision(each.type === "profile" ? "profile" : "project", {
        schemaVersion: each.schema_version,
        body: each.body,
        governance: each.governance,
        ndaEffectiveSensitive: each.nda_effective_sensitive,
        approvedChecklistVersion: each.checklist_version,
      }).kind !== "unverifiable",
  );
  return row === undefined
    ? undefined
    : variantKey({ id: row.id, contentHash: row.content_hash }, width);
}

/**
 * The assets the statement's `content_item` row's Working Copy or live
 * revision places, as the render model carries them: a scalar subquery, so
 * they come from the statement's own snapshot, like the body they belong to.
 */
export const mediaOf = (slot: MediaSlot) => sql<MediaRef[]>`(
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'assetId', asset.id,
      'sha256', asset.content_hash,
      'width', asset.width,
      'height', asset.height,
      'variantWidths', asset.variant_widths
    ) ORDER BY asset.id), '[]'::jsonb)
    FROM media_reference
    JOIN media_asset AS asset ON asset.id = media_reference.asset_id
   WHERE media_reference.source_item_id = content_item.id
     AND media_reference.slot = ${slot}
)`;
