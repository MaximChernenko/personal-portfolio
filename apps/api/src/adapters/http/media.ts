// The media routes (story 15.1; AD-16): `POST /media` (upload), `GET /media`
// (every ready asset, newest first) and `GET /media/:id/:width` (one variant,
// streamed from the private bucket), all `owner`. No other route serves a
// media byte, and none makes a URL to the bucket.
//
// Every answer of these routes, the guard's 401 included, is `private,
// no-store`.
//
// An upload's body is the raw file; its `Content-Type` and its name decide
// nothing. The checks run in this order: CSRF, the Owner session (both in the
// root guard, before anything else), the upload slot, the declared size, the
// body (counted while it is read), the signature, the header, the decoder. A
// request refused by the first three never has its body read.
//
// The upload slot: one upload at a time on this instance, from before the body
// is read until the upload has ended, so at most one raw file and one decoded
// image are in memory. A second one is refused at once (429 with
// `Retry-After`); it never waits. The slot protects this instance's memory
// only: PostgreSQL keeps the data right across instances
// (application/media.ts). An upload whose client has gone, or that timed out,
// keeps the slot until libvips has really stopped.
import type { Readable } from "node:stream";
import {
  MEDIA_DAMAGED_MESSAGE,
  MEDIA_FILE_NAME_HEADER,
  MEDIA_LIMITS,
  MEDIA_TOO_LARGE_MESSAGE,
  MEDIA_TYPE_MESSAGE,
  mediaAssetIdSchema,
  safeTextSchema,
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
import { findVariant, listAssets, storeImage } from "#api/application/media.js";
import { sendProblem } from "./problem.js";

export interface MediaDeps {
  readonly database: Database;
  readonly storage: MediaStorage;
  readonly processImage: ImageProcessor;
}

/** The 429's `Retry-After`: a typical upload has ended by then. */
export const UPLOAD_RETRY_SECONDS = 10;

/** Shown when the file name is missing or unusable. */
export const UNNAMED_FILE = "Unnamed image";

const MEDIA_CACHE_CONTROL = "private, no-store";

/** A held slot; `release` frees it once, whoever calls it again. */
interface Lease {
  release(): void;
}

/** One upload at a time. `take` never waits. */
export function createUploadSlot(): { take(): Lease | undefined } {
  let holder: Lease | undefined;
  return {
    take() {
      if (holder !== undefined) return undefined;
      const lease: Lease = {
        release() {
          if (holder === lease) holder = undefined;
        },
      };
      holder = lease;
      return lease;
    },
  };
}

/** The client went away before the body ended. */
class UploadAbortedError extends Error {
  constructor() {
    super("upload aborted");
    this.name = "UploadAbortedError";
  }
}

/**
 * The whole body, at most `maxBytes` of it: one byte more is refused while
 * the rest still arrives, and Node discards that rest.
 */
function readBody(stream: Readable): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let received = 0;
    const settle = (finish: () => void) => {
      stream.off("data", onData);
      stream.off("end", onEnd);
      stream.off("close", onGone);
      finish();
    };
    const onData = (chunk: Buffer) => {
      received += chunk.length;
      if (received > MEDIA_LIMITS.maxBytes) {
        settle(() => reject(new ImageRefusedError("too_large")));
        stream.resume();
        return;
      }
      chunks.push(chunk);
    };
    const onEnd = () => settle(() => resolve(Buffer.concat(chunks, received)));
    const onGone = () => settle(() => reject(new UploadAbortedError()));
    stream.on("data", onData);
    stream.on("end", onEnd);
    stream.on("close", onGone);
    // Kept: an aborted request may report its error after it closed.
    stream.on("error", onGone);
    // Gone already: none of these events comes any more.
    if (stream.destroyed) onGone();
  });
}

const fileNameSchema = safeTextSchema(1, MEDIA_LIMITS.fileNameMaxLength);

/** The original file name, for the Owner only; never a reason to refuse. */
function fileNameOf(request: FastifyRequest): string {
  const header = request.headers[MEDIA_FILE_NAME_HEADER];
  if (typeof header !== "string") return UNNAMED_FILE;
  try {
    const name = Array.from(decodeURIComponent(header).trim())
      .slice(0, MEDIA_LIMITS.fileNameMaxLength)
      .join("");
    return fileNameSchema.safeParse(name).success ? name : UNNAMED_FILE;
  } catch {
    return UNNAMED_FILE;
  }
}

const REFUSALS = {
  too_large: ["payload_too_large", MEDIA_TOO_LARGE_MESSAGE],
  unsupported: ["unsupported_media_type", MEDIA_TYPE_MESSAGE],
  damaged: ["validation_failed", MEDIA_DAMAGED_MESSAGE],
} as const satisfies Record<ImageRefusal, readonly [ProblemCode, string]>;

/** A route-defined width: digits, no leading zero. */
const WIDTH = /^[1-9][0-9]{0,4}$/;

/** `POST /media`, `GET /media` and `GET /media/:id/:width`, as `owner`. */
export function mediaRoutes({
  database,
  storage,
  processImage,
}: MediaDeps): FastifyPluginAsync {
  const slot = createUploadSlot();
  const leases = new WeakMap<FastifyRequest, Lease>();

  async function upload(request: FastifyRequest, reply: FastifyReply) {
    const declared = Number(request.headers["content-length"]);
    if (declared > MEDIA_LIMITS.maxBytes) {
      throw new ImageRefusedError("too_large");
    }
    // Fastify skips the parser for a request without a body and a type.
    const stream = request.body as Readable | undefined;
    const image = await processImage(
      stream === undefined ? Buffer.alloc(0) : await readBody(stream),
    );
    // Nobody is waiting, and nothing has been stored yet.
    if (reply.raw.destroyed) throw new UploadAbortedError();
    return storeImage(database.db, storage, image, fileNameOf(request), {
      onCleanupFailure: (error) =>
        request.log.error({ err: error }, "media clean-up failed"),
    });
  }

  return async (app) => {
    // Runs for every answer on these routes, the root guard's included.
    app.addHook("onSend", async (_request, reply, payload) => {
      reply.header("cache-control", MEDIA_CACHE_CONTROL);
      return payload;
    });

    await app.register(async (uploads) => {
      // The raw stream, whatever type it claims: nothing is read or parsed.
      uploads.removeAllContentTypeParsers();
      uploads.addContentTypeParser("*", (_request, payload, done) =>
        done(null, payload),
      );
      // After the guard's `onRequest`, before the body.
      uploads.addHook("preParsing", async (request, reply, payload) => {
        // The client left during the Owner check: `close` has fired already,
        // so nothing would release a slot taken now.
        if (request.raw.destroyed || reply.raw.destroyed) {
          return sendProblem(reply, "validation_failed");
        }
        const lease = slot.take();
        if (lease === undefined) {
          reply.header("retry-after", String(UPLOAD_RETRY_SECONDS));
          return sendProblem(reply, "rate_limited");
        }
        leases.set(request, lease);
        // A request that ends between here and the handler, answered or not.
        reply.raw.once("close", () => leases.get(request)?.release());
        return payload;
      });
      uploads.post(
        "/media",
        { config: { policy: "owner" }, bodyLimit: MEDIA_LIMITS.maxBytes },
        async (request, reply) => {
          const lease = leases.get(request);
          // The handler alone releases it from here on: the response may
          // close, with its client, long before the work ends.
          leases.delete(request);
          try {
            const outcome = await upload(request, reply);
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
            if (error instanceof UploadAbortedError) {
              request.log.info("media upload aborted by its client");
              return sendProblem(reply, "validation_failed");
            }
            throw error;
          } finally {
            lease?.release();
          }
        },
      );
    });

    app.get("/media", { config: { policy: "owner" } }, async () => {
      const list: MediaList = { items: await listAssets(database.db) };
      return list;
    });

    app.get(
      "/media/:id/:width",
      { config: { policy: "owner" } },
      async (request, reply) => {
        const { id, width } = request.params as { id: string; width: string };
        // A malformed address names no variant: 404 without a query.
        if (!mediaAssetIdSchema.safeParse(id).success || !WIDTH.test(width)) {
          return sendProblem(reply, "not_found");
        }
        const key = await findVariant(database.db, id, Number(width));
        if (key === undefined) return sendProblem(reply, "not_found");
        try {
          const object = await storage.get(key);
          if (object === undefined) {
            // The row is ready, so the object should be there.
            request.log.error("media object missing");
            return sendProblem(reply, "upstream_unavailable");
          }
          if (object.size !== undefined) {
            reply.header("content-length", object.size);
          }
          return reply.type("image/webp").send(object.body);
        } catch (error) {
          if (!(error instanceof MediaStorageError)) throw error;
          request.log.error({ err: error }, "media storage failed");
          return sendProblem(reply, "upstream_unavailable");
        }
      },
    );
  };
}
