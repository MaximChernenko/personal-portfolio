// The CV's routes for the Owner (story 20.3; AD-16, FR-44): `POST /profile/cv`
// (upload), `GET /profile/cv/:sha256` (name, size and time),
// `GET /profile/cv/:sha256/file` (the PDF, to download) and `…/preview` (the
// same, for the frame in the CMS that shows its first page), all `owner`. An
// upload only stores the file: a Save of the Profile names it, and its Publish makes it public.
// The site build has a route of its own (./export.ts). Nothing here reads the
// PDF beyond its first and last bytes, and nothing logs its name.
//
// Every answer of these routes, the guard's 401 included, is `private,
// no-store`; `nosniff` is on every answer of the API.
import {
  CV_DAMAGED_MESSAGE,
  CV_LIMITS,
  CV_TOO_LARGE_MESSAGE,
  CV_TYPE_MESSAGE,
  cvHashSchema,
  type ProblemCode,
} from "@portfolio/contracts";
import type {
  FastifyPluginAsync,
  FastifyRequest,
  RouteHandlerMethod,
} from "fastify";
import type { Database } from "#api/adapters/db/client.js";
import { findCv, readCv, storeCv } from "#api/application/cv.js";
import { sendProblem } from "./problem.js";
import { fileNameOf, registerUpload, UploadAbortedError } from "./uploads.js";

export interface CvDeps {
  readonly database: Database;
}

/** Shown when the file name is missing or unusable. */
export const UNNAMED_CV = "Unnamed file.pdf";

export const PDF_TYPE = "application/pdf";

/** How far from the end `%%EOF` may be: some writers add a few bytes. */
const END_WINDOW = 1_024;

const REFUSALS = {
  too_large: ["payload_too_large", CV_TOO_LARGE_MESSAGE],
  unsupported: ["unsupported_media_type", CV_TYPE_MESSAGE],
  damaged: ["validation_failed", CV_DAMAGED_MESSAGE],
} as const satisfies Record<string, readonly [ProblemCode, string]>;

class CvRefusedError extends Error {
  constructor(readonly reason: keyof typeof REFUSALS) {
    super(`cv refused: ${reason}`);
    this.name = "CvRefusedError";
  }
}

/** A PDF from its first byte that was not cut off, or a refusal. */
export function checkPdf(bytes: Buffer): void {
  if (bytes.toString("latin1", 0, 5) !== "%PDF-") {
    throw new CvRefusedError("unsupported");
  }
  if (!bytes.subarray(-END_WINDOW).includes("%%EOF")) {
    throw new CvRefusedError("damaged");
  }
}

/** An attachment under the file's own name (RFC 6266). */
export function attachment(fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7e]|["\\%]/g, "_");
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

/** The hash a route names, or `undefined` for a malformed one: 404. */
export function cvAddress(request: FastifyRequest): string | undefined {
  const { sha256 } = request.params as { sha256: string };
  return cvHashSchema.safeParse(sha256).data;
}

export function cvRoutes({ database }: CvDeps): FastifyPluginAsync {
  return async (app) => {
    // Runs for every answer on these routes, the root guard's included.
    app.addHook("onSend", async (_request, reply, payload) => {
      reply.header("cache-control", "private, no-store");
      return payload;
    });

    await registerUpload(app, {
      url: "/profile/cv",
      maxBytes: CV_LIMITS.maxBytes,
      tooLarge: () => new CvRefusedError("too_large"),
      handle: async (request, reply, read) => {
        try {
          const bytes = await read();
          checkPdf(bytes);
          // Nobody is waiting, and nothing has been stored yet.
          if (reply.raw.destroyed) throw new UploadAbortedError();
          const document = await storeCv(
            database.db,
            bytes,
            fileNameOf(request, UNNAMED_CV),
          );
          return reply.code(200).send(document);
        } catch (error) {
          if (!(error instanceof CvRefusedError)) throw error;
          request.log.info({ err: error }, "cv upload refused");
          const [code, detail] = REFUSALS[error.reason];
          return sendProblem(reply, code, detail);
        }
      },
    });

    app.get(
      "/profile/cv/:sha256",
      { config: { policy: "owner" } },
      async (request, reply) => {
        const hash = cvAddress(request);
        const document =
          hash === undefined ? undefined : await findCv(database.db, hash);
        if (document === undefined) return sendProblem(reply, "not_found");
        return reply.send(document);
      },
    );

    const sendFile =
      (disposition: (fileName: string) => string): RouteHandlerMethod =>
      async (request, reply) => {
        const hash = cvAddress(request);
        const file =
          hash === undefined ? undefined : await readCv(database.db, hash);
        if (file === undefined) return sendProblem(reply, "not_found");
        return reply
          .type(PDF_TYPE)
          .header("content-disposition", disposition(file.fileName))
          .send(file.content);
      };
    app.get(
      "/profile/cv/:sha256/file",
      { config: { policy: "owner" } },
      sendFile(attachment),
    );
    app.get(
      "/profile/cv/:sha256/preview",
      { config: { policy: "owner", framedPdf: true } },
      sendFile(() => "inline"),
    );
  };
}
