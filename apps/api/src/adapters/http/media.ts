// The media routes (story 15.1; AD-16): `POST /media` (upload), `GET /media`
// (every ready asset, newest first), `DELETE /media/:id` and
// `GET /media/:id/:width` (one variant, streamed from the private bucket), all
// `owner`. The only other route that
// serves a media byte is the site build's, under the export credential
// (./export.ts, story 15.2). None makes a URL to the bucket.
//
// Every answer of these routes, the guard's 401 included, is `private,
// no-store`.
//
// An upload is read and refused as ./uploads.ts says; then come the signature,
// the header and the decoder. Its slot covers one raw file and one decoded
// image in memory, and protects this instance's memory only: PostgreSQL keeps
// the data right across instances (application/media.ts). An upload whose
// client has gone, or that timed out, keeps the slot until libvips has really
// stopped.
//
// `DELETE /media/:id` (story 20.3) removes an unused asset: 204, 409
// `media_in_use`, or 404 for one that is gone already.
import {
  MEDIA_DAMAGED_MESSAGE,
  MEDIA_LIMITS,
  MEDIA_TOO_LARGE_MESSAGE,
  MEDIA_TYPE_MESSAGE,
  mediaAssetIdSchema,
  type MediaList,
  type ProblemCode,
} from "@portfolio/contracts";
import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from "fastify";
import type { Database } from "#api/adapters/db/client.js";
import {
  ImageRefusedError,
  type ImageProcessor,
  type ImageRefusal,
} from "#api/adapters/image-processing.js";
import {
  MediaStorageError,
  type MediaStorage,
} from "#api/adapters/media-storage.js";
import {
  deleteAsset,
  findVariant,
  listAssets,
  storeImage,
} from "#api/application/media.js";
import { sendVariant, variantAddress } from "./media-variant.js";
import { sendProblem } from "./problem.js";
import { fileNameOf, registerUpload, UploadAbortedError } from "./uploads.js";

export interface MediaDeps {
  readonly database: Database;
  readonly storage: MediaStorage;
  readonly processImage: ImageProcessor;
}

/** Shown when the file name is missing or unusable. */
export const UNNAMED_FILE = "Unnamed image";

const MEDIA_CACHE_CONTROL = "private, no-store";

const REFUSALS = {
  too_large: ["payload_too_large", MEDIA_TOO_LARGE_MESSAGE],
  unsupported: ["unsupported_media_type", MEDIA_TYPE_MESSAGE],
  damaged: ["validation_failed", MEDIA_DAMAGED_MESSAGE],
} as const satisfies Record<ImageRefusal, readonly [ProblemCode, string]>;

/** Logs a failed clean-up of stored objects; a later upload repeats it. */
const cleanupFailed = (request: FastifyRequest) => (error: unknown) =>
  request.log.error({ err: error }, "media clean-up failed");

/**
 * `POST /media`, `GET /media`, `DELETE /media/:id` and
 * `GET /media/:id/:width`, as `owner`.
 */
export function mediaRoutes({
  database,
  storage,
  processImage,
}: MediaDeps): FastifyPluginAsync {
  async function store(
    request: FastifyRequest,
    reply: FastifyReply,
    read: () => Promise<Buffer>,
  ) {
    const image = await processImage(await read());
    // Nobody is waiting, and nothing has been stored yet.
    if (reply.raw.destroyed) throw new UploadAbortedError();
    return storeImage(
      database.db,
      storage,
      image,
      fileNameOf(request, UNNAMED_FILE),
      { onCleanupFailure: cleanupFailed(request) },
    );
  }

  return async (app) => {
    // Runs for every answer on these routes, the root guard's included.
    app.addHook("onSend", async (_request, reply, payload) => {
      reply.header("cache-control", MEDIA_CACHE_CONTROL);
      return payload;
    });

    await registerUpload(app, {
      url: "/media",
      maxBytes: MEDIA_LIMITS.maxBytes,
      tooLarge: () => new ImageRefusedError("too_large"),
      handle: async (request, reply, read) => {
        try {
          const outcome = await store(request, reply, read);
          if (outcome.kind === "expired") {
            request.log.error("media upload expired before it finished");
            return sendProblem(reply, "upstream_unavailable");
          }
          return reply
            .code(outcome.kind === "created" ? 201 : 200)
            .send(outcome.asset);
        } catch (error) {
          if (error instanceof ImageRefusedError) {
            request.log.info({ err: error }, "media upload refused");
            const [code, detail] = REFUSALS[error.reason];
            return sendProblem(reply, code, detail);
          }
          if (error instanceof MediaStorageError) {
            request.log.error({ err: error }, "media storage failed");
            return sendProblem(reply, "upstream_unavailable");
          }
          throw error;
        }
      },
    });

    app.get("/media", { config: { policy: "owner" } }, async () => {
      const list: MediaList = { items: await listAssets(database.db) };
      return list;
    });

    app.delete(
      "/media/:id",
      { config: { policy: "owner" } },
      async (request, reply) => {
        const { id } = request.params as { id: string };
        if (!mediaAssetIdSchema.safeParse(id).success) {
          return sendProblem(reply, "not_found");
        }
        const outcome = await deleteAsset(
          database.db,
          storage,
          id,
          cleanupFailed(request),
        );
        switch (outcome.kind) {
          case "not_found":
            return sendProblem(reply, "not_found");
          case "in_use":
            return sendProblem(reply, "media_in_use");
          case "deleted":
            return reply.code(204).send();
        }
      },
    );

    app.get(
      "/media/:id/:width",
      { config: { policy: "owner" } },
      async (request, reply) => {
        const address = variantAddress(request);
        if (address === undefined) return sendProblem(reply, "not_found");
        const { id, width } = address;
        const key = await findVariant(database.db, id, width);
        if (key === undefined) return sendProblem(reply, "not_found");
        return sendVariant(request, reply, storage, id, key);
      },
    );
  };
}
