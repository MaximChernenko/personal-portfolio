// The asset lifecycle on real PostgreSQL (story 15.1; AD-16): an upload that
// stops at each step and is repeated, the clean-up, and the races between two
// API instances, each with its own connection pool. The bucket is in memory;
// its gate holds, fails or observes single calls, so every interleaving here
// is forced, not hoped for.
import { createHash } from "node:crypto";
import {
  MEDIA_UNKNOWN_MESSAGE,
  mediaVariantWidths,
  projectRichTexts,
  type ProjectSave,
} from "@portfolio/contracts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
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
import type { ProcessedImage } from "#api/adapters/image-processing.js";
import { MemoryMediaStore } from "#api/testing/media-store.js";
import { insertAssets, unknownAssetIssues } from "./media-references.js";
import {
  deleteAsset,
  findVariant,
  listAssets,
  masterKey,
  removeAbandonedUpload,
  storeImage,
  variantKey,
} from "./media.js";
import { createDraftProject, publishProject, saveProject } from "./projects.js";

let db: TestDatabase;
let dir: string;
/** Two API instances: separate pools on one database. */
let one: Database;
let two: Database;
let store: MemoryMediaStore;

beforeAll(async () => {
  db = await createTestDatabase();
  dir = await migrationsWith();
  await migrate({
    connection: db.as(MIGRATOR_ROLE),
    migrationsDir: dir,
    lockTimeout: "5s",
    statementTimeout: "60s",
  });
  one = createDatabase(db.url(API_ROLE));
  two = createDatabase(db.url(API_ROLE));
});

afterAll(async () => {
  await one?.destroy();
  await two?.destroy();
  await db?.drop();
  if (dir) await removeDir(dir);
});

beforeEach(async () => {
  await query(db.as(MIGRATOR_ROLE), "TRUNCATE media_asset CASCADE");
  store = new MemoryMediaStore();
});

/** A processed picture: its bytes say which object they are. */
function picture(name: string, width = 700): ProcessedImage {
  const master = Buffer.from(`${name} master`);
  return {
    contentHash: createHash("sha256").update(master).digest("hex"),
    width,
    height: 10,
    master,
    variants: mediaVariantWidths(width).map((variant) => ({
      width: variant,
      bytes: Buffer.from(`${name} ${variant}`),
    })),
  };
}

interface Row {
  id: string;
  content_hash: string;
  state: string;
  variant_widths: number[];
}

const rows = async () =>
  (
    await query<Row>(
      db.as(MIGRATOR_ROLE),
      "SELECT id, content_hash, state, variant_widths FROM media_asset ORDER BY content_hash",
    )
  ).rows;

/** Moves the picture's last claim into the past. */
const age = (image: ProcessedImage, interval: string) =>
  query(
    db.as(MIGRATOR_ROLE),
    "UPDATE media_asset SET claimed_at = claimed_at - $2::interval WHERE content_hash = $1",
    [image.contentHash, interval],
  );

/** One ready row for the picture, and exactly its objects under its keys. */
async function expectOneWholeAsset(
  image: ProcessedImage,
  { orphans = [] }: { orphans?: readonly string[] } = {},
): Promise<string> {
  const all = await rows();
  expect(all).toHaveLength(1);
  const [{ id, state, variant_widths }] = all as [Row];
  expect(state).toBe("ready");
  const asset = { id, contentHash: image.contentHash };
  const expected = new Map([
    [masterKey(asset), image.master],
    ...image.variants.map(
      ({ width, bytes }) => [variantKey(asset, width), bytes] as const,
    ),
  ]);
  expect([...store.objects.keys()].sort()).toEqual(
    [...expected.keys(), ...orphans].sort(),
  );
  for (const [key, bytes] of expected) {
    expect(store.objects.get(key)?.equals(bytes), key).toBe(true);
  }
  expect(variant_widths).toEqual(image.variants.map(({ width }) => width));
  expect((await listAssets(one.db)).map(({ assetId }) => assetId)).toEqual([
    id,
  ]);
  return id;
}

/** Holds the `nth` call of a kind until `release`; the others pass. */
function hold(kind: "put" | "delete", nth = 1) {
  const reached = Promise.withResolvers<string>();
  const released = Promise.withResolvers<void>();
  let seen = 0;
  return {
    gate: async (call: string, key: string) => {
      if (call !== kind) return;
      seen += 1;
      if (seen !== nth) return;
      reached.resolve(key);
      await released.promise;
    },
    /** Resolves with the held call's key. */
    reached: reached.promise,
    release: () => released.resolve(),
  };
}

/** The same bucket, seen by one instance through its own gate. */
function through(gate: MemoryMediaStore["gate"]): MemoryMediaStore {
  const view = new MemoryMediaStore();
  view.put = async (key, bytes) => {
    await gate("put", key);
    view.calls.push(`put ${key}`);
    await store.put(key, bytes);
  };
  view.delete = async (key) => {
    await gate("delete", key);
    view.calls.push(`delete ${key}`);
    await store.delete(key);
  };
  return view;
}

describe("an upload that stops, and is repeated", () => {
  const image = picture("a");
  const objects = image.variants.length + 1;

  it("stores the master and every variant, and the row last", async () => {
    let visible = 0;
    store.gate = async () => {
      visible += (await listAssets(two.db)).length;
    };
    const outcome = await storeImage(one.db, store, image, "Photo 1.jpg");
    expect(visible).toBe(0);
    const id = await expectOneWholeAsset(image);
    expect(outcome).toEqual({
      kind: "created",
      asset: {
        assetId: id,
        sha256: image.contentHash,
        width: 700,
        height: 10,
        variantWidths: [320, 640, 700],
        fileName: "Photo 1.jpg",
        uploadedAt: expect.stringMatching(/^\d{4}-.*Z$/) as string,
      },
    });
    // The name is in no key.
    expect([...store.objects.keys()].join()).not.toContain("Photo");
  });

  it.each(Array.from({ length: objects }, (_, written) => [written]))(
    "after %i written objects",
    async (written) => {
      store.gate = MemoryMediaStore.failing("put", written);
      await expect(
        storeImage(one.db, store, image, "a.png"),
      ).rejects.toMatchObject({ reason: "server_error" });
      const [row] = (await rows()) as [Row];
      expect(row.state).toBe("processing");
      expect(store.objects.size).toBe(written);
      // Invisible, whatever is in the bucket.
      expect(await listAssets(one.db)).toEqual([]);
      expect(await findVariant(one.db, row.id, 320)).toBeUndefined();

      store.gate = () => undefined;
      const outcome = await storeImage(two.db, store, image, "a.png");
      expect(outcome.kind).toBe("created");
      // The same row and keys: nothing is left over.
      expect(await expectOneWholeAsset(image)).toBe(row.id);
    },
  );

  it("after the last object, before the row", async () => {
    // The write takes effect and its answer is lost.
    const lost = through(() => undefined);
    const put = lost.put;
    lost.put = async (key, bytes) => {
      await put(key, bytes);
      if (lost.calls.length === objects) throw new Error("connection lost");
    };
    await expect(storeImage(one.db, lost, image, "a.png")).rejects.toThrow();
    expect(store.objects.size).toBe(objects);
    expect(await listAssets(one.db)).toEqual([]);
    expect((await storeImage(one.db, store, image, "a.png")).kind).toBe(
      "created",
    );
    await expectOneWholeAsset(image);
  });

  it("after the row, when only the answer was lost", async () => {
    const first = await storeImage(one.db, store, image, "a.png");
    store.calls.length = 0;
    const again = await storeImage(two.db, store, image, "Another name.png");
    expect(again).toEqual({ ...first, kind: "existing" });
    // No object is written, or deleted, again.
    expect(store.calls).toEqual([]);
    await expectOneWholeAsset(image);
  });
});

describe("the clean-up", () => {
  const abandoned = picture("abandoned");
  const image = picture("b", 320);

  /** An upload that stopped after two objects. */
  async function abandon(age_: string): Promise<Row> {
    store.gate = MemoryMediaStore.failing("put", 2);
    await expect(
      storeImage(one.db, store, abandoned, "a.png"),
    ).rejects.toThrow();
    store.gate = () => undefined;
    await age(abandoned, age_);
    return (await rows())[0]!;
  }

  it("removes one upload abandoned for 24 h, objects first", async () => {
    await abandon("24 hours 1 second");
    await storeImage(one.db, store, image, "b.png");
    await expectOneWholeAsset(image);
  });

  it("leaves one that is younger, and every ready asset", async () => {
    await abandon("23 hours 59 minutes");
    await storeImage(one.db, store, image, "b.png");
    await age(image, "10 days");
    expect(await removeAbandonedUpload(one.db, store)).toBe(false);
    expect((await rows()).map(({ state }) => state).sort()).toEqual([
      "processing",
      "ready",
    ]);
    expect(store.calls.filter((call) => call.startsWith("delete"))).toEqual([]);
  });

  it("that fails keeps the row for later and never fails the upload", async () => {
    const old = await abandon("25 hours");
    store.gate = MemoryMediaStore.failing("delete");
    const failures: unknown[] = [];
    const outcome = await storeImage(one.db, store, image, "b.png", {
      onCleanupFailure: (error) => failures.push(error),
    });
    expect(outcome.kind).toBe("created");
    expect(failures).toMatchObject([{ reason: "server_error" }]);
    expect((await rows()).map(({ id }) => id)).toContain(old.id);
    store.gate = () => undefined;
    expect(await removeAbandonedUpload(one.db, store)).toBe(true);
    await expectOneWholeAsset(image);
  });

  it("runs once when two instances start it at the same time", async () => {
    await abandon("25 hours");
    const held = hold("delete");
    const first = removeAbandonedUpload(one.db, through(held.gate));
    await held.reached;
    // The row is locked: the second instance passes over it, without waiting.
    expect(await removeAbandonedUpload(two.db, store)).toBe(false);
    held.release();
    expect(await first).toBe(true);
    expect(await rows()).toEqual([]);
    expect(store.objects.size).toBe(0);
  });
});

describe("two instances with the same picture", () => {
  const image = picture("same");

  it("claim one row and finish as one asset", async () => {
    // Both have claimed, and neither has finished, when they go on.
    const last = image.variants.length + 1;
    const first = hold("put", last);
    const second = hold("put", last);
    const uploads = [
      storeImage(one.db, through(first.gate), image, "a.png"),
      storeImage(two.db, through(second.gate), image, "a.png"),
    ];
    // The same last key: one row, one set of keys.
    expect(await first.reached).toBe(await second.reached);
    expect(await rows()).toHaveLength(1);
    first.release();
    second.release();
    const outcomes = await Promise.all(uploads);
    expect(outcomes.map(({ kind }) => kind).sort()).toEqual([
      "created",
      "existing",
    ]);
    const id = await expectOneWholeAsset(image);
    for (const outcome of outcomes) {
      expect(outcome).toMatchObject({ asset: { assetId: id } });
    }
  });

  it("a second one that starts late and overwrites changes nothing", async () => {
    const held = hold("put");
    const slow = storeImage(one.db, through(held.gate), image, "a.png");
    await held.reached;
    expect((await storeImage(two.db, store, image, "a.png")).kind).toBe(
      "created",
    );
    held.release();
    expect((await slow).kind).toBe("existing");
    await expectOneWholeAsset(image);
  });
});

describe("an upload while the same picture is cleaned up", () => {
  const image = picture("taken over");

  async function abandon(): Promise<Row> {
    store.gate = MemoryMediaStore.failing("put", 2);
    await expect(storeImage(one.db, store, image, "a.png")).rejects.toThrow();
    store.gate = () => undefined;
    await age(image, "25 hours");
    return (await rows())[0]!;
  }

  it("waits for it and starts a new row with new keys", async () => {
    const old = await abandon();
    const held = hold("delete");
    const cleaning = removeAbandonedUpload(one.db, through(held.gate));
    await held.reached;
    let settled = false;
    const upload = storeImage(two.db, store, image, "a.png").finally(() => {
      settled = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(settled).toBe(false);
    held.release();
    expect(await cleaning).toBe(true);
    expect((await upload).kind).toBe("created");
    expect(await expectOneWholeAsset(image)).not.toBe(old.id);
  });

  it("is out of reach of a clean-up that stalled and lost its lock", async () => {
    const old = await abandon();
    // The clean-up has the lock and is about to delete every object.
    const reached = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    const stalledStore = through(async (call) => {
      if (call !== "delete") return;
      reached.resolve();
      await released.promise;
    });
    const stalled = removeAbandonedUpload(one.db, stalledStore).then(
      () => "removed",
      () => "failed",
    );
    await reached.promise;
    // Its connection dies; PostgreSQL frees the row.
    await query(
      db.admin(),
      `SELECT pg_terminate_backend(pid) FROM pg_stat_activity
        WHERE datname = current_database() AND state = 'idle in transaction'`,
    );
    // The other instance cannot delete now either, so the old row is still
    // there to be claimed.
    const blind = through((call) => {
      if (call === "delete") throw new Error("storage down");
    });
    const failures: unknown[] = [];
    const outcome = await storeImage(two.db, blind, image, "a.png", {
      onCleanupFailure: (error) => failures.push(error),
    });
    expect(outcome.kind).toBe("created");
    expect(failures).toHaveLength(2);
    // The old objects remain, under keys that mean nothing any more.
    const orphans = [
      masterKey({ id: old.id, contentHash: image.contentHash }),
      variantKey({ id: old.id, contentHash: image.contentHash }, 320),
    ];
    const id = await expectOneWholeAsset(image, { orphans });
    expect(id).not.toBe(old.id);

    // The stalled clean-up wakes up and deletes everything it knows.
    released.resolve();
    expect(await stalled).toBe("failed");
    expect(stalledStore.calls).toHaveLength(image.variants.length + 1);
    expect(stalledStore.calls.join()).not.toContain(id);
    expect(await expectOneWholeAsset(image)).toBe(id);
  });

  it("removes the objects of the id it gave up", async () => {
    await abandon();
    // The row's clean-up fails, the deletes after the claim do not.
    let deletes = 0;
    const flaky = through((call) => {
      if (call !== "delete") return;
      deletes += 1;
      if (deletes <= image.variants.length + 1) throw new Error("down");
    });
    expect((await storeImage(two.db, flaky, image, "a.png")).kind).toBe(
      "created",
    );
    await expectOneWholeAsset(image);
  });
});

describe("an upload that stalls past its claim", () => {
  const image = picture("stalled");
  const LIFETIME = "300 milliseconds";
  const pastLifetime = () => new Promise((resolve) => setTimeout(resolve, 350));

  it("writes nothing more and does not finish", async () => {
    const held = hold("put", 2);
    const view = through(held.gate);
    const stalled = storeImage(one.db, view, image, "a.png", {
      claimLifetime: LIFETIME,
    });
    await held.reached;
    await pastLifetime();
    held.release();
    expect(await stalled).toEqual({ kind: "expired" });
    // Only the write that was already under way.
    expect(view.calls).toHaveLength(2);
    expect(await rows()).toMatchObject([{ state: "processing" }]);
    // It can simply be repeated.
    await storeImage(two.db, store, image, "a.png");
    await expectOneWholeAsset(image);
  });

  it("cannot touch the asset that replaced it, nor its objects", async () => {
    const held = hold("put", 2);
    const view = through(held.gate);
    const stalled = storeImage(one.db, view, image, "a.png", {
      claimLifetime: LIFETIME,
    });
    const inFlight = await held.reached;
    const [old] = (await rows()) as [Row];
    await age(image, "25 hours");
    // The other instance cleans the stalled upload up and stores the picture.
    expect((await storeImage(two.db, store, image, "a.png")).kind).toBe(
      "created",
    );
    const id = await expectOneWholeAsset(image);
    expect(id).not.toBe(old.id);

    await pastLifetime();
    held.release();
    // It answers with the asset that exists, and has written under its own,
    // dead id only: the one call that was under way.
    expect(await stalled).toMatchObject({
      kind: "existing",
      asset: { assetId: id },
    });
    expect(view.calls.join()).not.toContain(id);
    expect(view.calls).toHaveLength(2);
    expect(await expectOneWholeAsset(image, { orphans: [inFlight] })).toBe(id);
  });

  it("cannot finish a row whose objects a failed clean-up removed", async () => {
    // Every object is written; the last answer is still on its way.
    const last = image.variants.length + 1;
    const written = Promise.withResolvers<void>();
    const released = Promise.withResolvers<void>();
    const view = through(() => undefined);
    const put = view.put;
    view.put = async (key, bytes) => {
      await put(key, bytes);
      if (view.calls.length < last) return;
      written.resolve();
      await released.promise;
    };
    const stalled = storeImage(one.db, view, image, "a.png", {
      claimLifetime: LIFETIME,
    });
    await written.promise;
    await age(image, "25 hours");
    // The clean-up deletes some objects, then fails and rolls back.
    let deletes = 0;
    const failing = through((call) => {
      if (call !== "delete") return;
      deletes += 1;
      if (deletes > 1) throw new Error("storage down");
    });
    await expect(removeAbandonedUpload(two.db, failing)).rejects.toThrow();
    expect(store.objects.size).toBe(last - 1);
    await pastLifetime();
    released.resolve();
    expect(await stalled).toEqual({ kind: "expired" });
    expect(await listAssets(one.db)).toEqual([]);
  });
});

describe("deleting against writing the same image (story 20.3)", () => {
  const save = (assetId?: string) =>
    ({
      body: {
        title: { en: "Race" },
        ...(assetId === undefined
          ? {}
          : {
              summary: {
                en: {
                  type: "doc",
                  content: [
                    {
                      type: "image",
                      attrs: {
                        assetId,
                        alt: "",
                        decorative: true,
                        illustrative: false,
                      },
                    },
                  ],
                },
              },
            }),
      },
      governance: { evidenceLabel: "personal", ndaSensitive: false },
    }) as unknown as ProjectSave;

  async function ready(name: string): Promise<string> {
    const outcome = await storeImage(one.db, store, picture(name), "a.png");
    if (outcome.kind === "expired") throw new Error("expired");
    return outcome.asset.assetId;
  }

  /** A Draft of the first instance, as the next Save expects it. */
  async function draft() {
    const created = await createDraftProject(one.db, save());
    if (created.kind !== "created") throw new Error(created.kind);
    const { id, dbEpoch, editVersion } = created.record;
    return { id, expected: { dbEpoch, editVersion } };
  }

  /** Resolves once a statement of the API waits for a lock. */
  async function untilBlocked(): Promise<void> {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const { rows: waiting } = await query(
        db.admin(),
        "SELECT 1 FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock'",
      );
      if (waiting.length > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error("nothing waited for a lock");
  }

  it("the Save first: the deletion waits, and is refused", async () => {
    const assetId = await ready("save first");
    const { id } = await draft();
    const locked = Promise.withResolvers<void>();
    const go = Promise.withResolvers<void>();
    // The Save's own steps, held open after its lock and reference.
    const saving = one.db.transaction().execute(async (trx) => {
      const values = projectRichTexts(save(assetId).body);
      expect(await unknownAssetIssues(trx, values)).toEqual([]);
      await insertAssets(trx, id, "working", values);
      locked.resolve();
      await go.promise;
    });
    await locked.promise;
    const deleting = deleteAsset(two.db, store, assetId);
    await untilBlocked();
    go.resolve();
    await saving;
    expect(await deleting).toEqual({ kind: "in_use" });
    expect((await rows())[0]).toMatchObject({ id: assetId, state: "ready" });
  });

  it("the deletion first: the Save waits, and is refused on its field", async () => {
    const assetId = await ready("delete first");
    const { id, expected } = await draft();
    const withdrawn = Promise.withResolvers<void>();
    const go = Promise.withResolvers<void>();
    const deleting = two.db.transaction().execute(async (trx) => {
      await trx
        .updateTable("media_asset")
        .set({ state: "processing", ready_at: null })
        .where("id", "=", assetId)
        .execute();
      withdrawn.resolve();
      await go.promise;
    });
    await withdrawn.promise;
    const saving = saveProject(one.db, id, expected, save(assetId));
    await untilBlocked();
    go.resolve();
    await deleting;
    expect(await saving).toEqual({
      kind: "invalid",
      issues: [
        { path: ["body", "summary", "en"], message: MEDIA_UNKNOWN_MESSAGE },
      ],
    });
  });

  it("at once, many times: exactly one wins, and no error escapes", async () => {
    for (let round = 0; round < 12; round += 1) {
      const assetId = await ready(`round ${round}`);
      const { id, expected } = await draft();
      const [saved, deleted] = await Promise.all([
        saveProject(one.db, id, expected, save(assetId)),
        deleteAsset(two.db, store, assetId),
      ]);
      expect([
        ["saved", "in_use"],
        ["invalid", "deleted"],
      ]).toContainEqual([saved.kind, deleted.kind]);
    }
  });

  it("a Publish at the same moment keeps its image", async () => {
    for (let round = 0; round < 6; round += 1) {
      const assetId = await ready(`publish ${round}`);
      const text = {
        en: {
          type: "doc",
          content: [
            { type: "paragraph", content: [{ type: "text", text: "a" }] },
          ],
        },
      };
      const { body, governance } = save(assetId);
      const created = await createDraftProject(one.db, {
        body: {
          ...body,
          summary: {
            en: {
              type: "doc",
              content: [
                ...text.en.content,
                ...(body.summary!.en!.content as unknown[]),
              ],
            },
          },
          role: text,
          keyOutcomes: text,
        },
        governance,
      } as unknown as ProjectSave);
      if (created.kind !== "created") throw new Error(created.kind);
      const { id, dbEpoch, editVersion } = created.record;
      const [published, deleted] = await Promise.all([
        publishProject(one.db, id, { dbEpoch, editVersion }),
        deleteAsset(two.db, store, assetId),
      ]);
      expect([published.kind, deleted.kind]).toEqual(["published", "in_use"]);
    }
  });
});

describe("the database", () => {
  const image = picture("schema");

  it("refuses a reference to an asset that is not ready, for every role", async () => {
    store.gate = MemoryMediaStore.failing("put");
    await expect(storeImage(one.db, store, image, "a.png")).rejects.toThrow();
    const [row] = (await rows()) as [Row];
    const { rows: items } = await query<{ id: string }>(
      db.as(MIGRATOR_ROLE),
      "SELECT id FROM content_item WHERE type = 'profile'",
    );
    const refer = (role: string) =>
      query(
        db.as(role),
        "INSERT INTO media_reference (source_item_id, slot, asset_id) VALUES ($1, 'working', $2)",
        [items[0]!.id, row.id],
      );
    for (const role of [API_ROLE, MIGRATOR_ROLE]) {
      await expect(refer(role)).rejects.toMatchObject({ code: "23503" });
    }
    store.gate = () => undefined;
    await storeImage(one.db, store, image, "a.png");
    await refer(API_ROLE);
    // In use, it can neither go back nor go away.
    for (const statement of [
      "UPDATE media_asset SET state = 'processing', ready_at = NULL",
      "UPDATE media_asset SET id = gen_random_uuid()",
      "DELETE FROM media_asset",
    ]) {
      await expect(query(db.as(API_ROLE), statement)).rejects.toMatchObject({
        code: "23503",
      });
    }
    await query(db.as(API_ROLE), "DELETE FROM media_reference");
  });

  it("gives portfolio_api only what the lifecycle uses", async () => {
    const refused = [
      "INSERT INTO media_asset (id, content_hash, file_name, width, height, variant_widths) VALUES (gen_random_uuid(), repeat('a', 64), 'a', 1, 1, '{1}')",
      "INSERT INTO media_asset (content_hash, state, file_name, width, height, variant_widths) VALUES (repeat('a', 64), 'ready', 'a', 1, 1, '{1}')",
      "UPDATE media_asset SET content_hash = repeat('b', 64)",
      "UPDATE media_reference SET slot = 'live'",
      "INSERT INTO media_reference (source_item_id, slot, asset_id, asset_state) VALUES (1, 'working', gen_random_uuid(), 'processing')",
      "TRUNCATE media_reference",
    ];
    for (const statement of refused) {
      await expect(
        query(db.as(API_ROLE), statement),
        statement,
      ).rejects.toMatchObject({ code: "42501" });
    }
  });

  it("holds the rules of a row", async () => {
    const insert = (columns: Record<string, string>) => {
      const all = {
        content_hash: "repeat('c', 64)",
        file_name: "'a'",
        width: "1",
        height: "1",
        variant_widths: "'{1}'",
        ...columns,
      };
      return query(
        db.as(MIGRATOR_ROLE),
        `INSERT INTO media_asset (${Object.keys(all).join()}) VALUES (${Object.values(all).join()})`,
      );
    };
    const broken: Record<string, string>[] = [
      { content_hash: "'ABC'" },
      { file_name: "''" },
      { width: "0" },
      { variant_widths: "'{}'" },
      { variant_widths: "'{1,NULL}'" },
      { state: "'gone'" },
      { state: "'ready'" },
      { ready_at: "now()" },
    ];
    for (const columns of broken) {
      await expect(
        insert(columns),
        JSON.stringify(columns),
      ).rejects.toMatchObject({ code: "23514" });
    }
    await insert({});
    await expect(insert({})).rejects.toMatchObject({ code: "23505" });
  });
});
