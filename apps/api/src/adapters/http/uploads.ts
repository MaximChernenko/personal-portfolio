// What the routes that take one raw file share (story 15.1; the CV, story
// 20.3): `POST /media` (./media.ts) and `POST /profile/cv` (./cv.ts).
//
// A body is the raw file; its `Content-Type` and its name decide nothing. The
// checks run in this order: CSRF, the Owner session (both in the root guard,
// before anything else), the upload slot, the declared size, the body (counted
// while it is read), and then the route's own. A request refused by the first
// three never has its body read.
//
// The upload slot: one upload at a time for each of these routes on this
// instance, from before the body is read until the upload has ended, so at
// most one raw file of each kind is in memory. A second one is refused at once
// (429 with `Retry-After`); it never waits. An upload whose client has gone
// keeps the slot until its work has really stopped.
import type { Readable } from "node:stream";
import {
  MEDIA_FILE_NAME_HEADER,
  MEDIA_LIMITS,
  safeTextSchema,
} from "@portfolio/contracts";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { sendProblem } from "./problem.js";

/** The 429's `Retry-After`: a typical upload has ended by then. */
export const UPLOAD_RETRY_SECONDS = 10;

/** A held slot; `release` frees it once, whoever calls it again. */
interface Lease {
  release(): void;
}

/** One upload at a time. `take` never waits. */
function createUploadSlot(): { take(): Lease | undefined } {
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
export class UploadAbortedError extends Error {
  constructor() {
    super("upload aborted");
    this.name = "UploadAbortedError";
  }
}

/**
 * The whole body, at most `maxBytes` of it: one byte more is refused with
 * `tooLarge()` while the rest still arrives, and Node discards that rest.
 */
function readBody(
  stream: Readable,
  maxBytes: number,
  tooLarge: () => Error,
): Promise<Buffer> {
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
      if (received > maxBytes) {
        settle(() => reject(tooLarge()));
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

/**
 * The original file name, for the Owner only; `unnamed` when it is missing or
 * unusable, never a reason to refuse.
 */
export function fileNameOf(request: FastifyRequest, unnamed: string): string {
  const header = request.headers[MEDIA_FILE_NAME_HEADER];
  if (typeof header !== "string") return unnamed;
  try {
    const name = Array.from(decodeURIComponent(header).trim())
      .slice(0, MEDIA_LIMITS.fileNameMaxLength)
      .join("");
    return fileNameSchema.safeParse(name).success ? name : unnamed;
  } catch {
    return unnamed;
  }
}

export interface UploadRoute {
  readonly url: string;
  readonly maxBytes: number;
  /** What a file over `maxBytes`, declared or received, is refused with. */
  readonly tooLarge: () => Error;
  /**
   * Answers the request. `read` resolves to the file, or rejects with
   * `tooLarge()` or `UploadAbortedError`; the latter is answered here.
   */
  readonly handle: (
    request: FastifyRequest,
    reply: FastifyReply,
    read: () => Promise<Buffer>,
  ) => Promise<FastifyReply>;
}

/** Registers one `owner` upload route with a slot of its own. */
export async function registerUpload(
  app: FastifyInstance,
  { url, maxBytes, tooLarge, handle }: UploadRoute,
): Promise<void> {
  const slot = createUploadSlot();
  const leases = new WeakMap<FastifyRequest, Lease>();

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
      url,
      { config: { policy: "owner" }, bodyLimit: maxBytes },
      async (request, reply) => {
        const lease = leases.get(request);
        // The handler alone releases it from here on: the response may
        // close, with its client, long before the work ends.
        leases.delete(request);
        const read = async () => {
          if (Number(request.headers["content-length"]) > maxBytes) {
            throw tooLarge();
          }
          // Fastify skips the parser for a request without a body and a type.
          const stream = request.body as Readable | undefined;
          return stream === undefined
            ? Buffer.alloc(0)
            : readBody(stream, maxBytes, tooLarge);
        };
        try {
          return await handle(request, reply, read);
        } catch (error) {
          if (!(error instanceof UploadAbortedError)) throw error;
          request.log.info("upload aborted by its client");
          return sendProblem(reply, "validation_failed");
        } finally {
          lease?.release();
        }
      },
    );
  });
}
