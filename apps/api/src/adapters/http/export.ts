// The export routes (story 9.6; AD-15, AD-24, R6, R8, R9): `GET /export`,
// `GET /export/media/:id/:width` and `GET /export/cv/:sha256` (and their
// `HEAD` twins), registered under
// the `export` policy in every composition root, so the route guard serves
// them only to the holder of the export credential, before any lookup.
//
// The media route (story 15.2; AD-16) gives the site build one WebP variant of
// an image the live set places now: decided again at each request, not when
// the export was read. Anything else, a draft's image included, is a 404
// without bytes. The CV's route (story 20.3) does the same: only the file that
// the live Profile names now, by its hash, so a build whose export is out of
// date gets a 404 and stops.
//
// Every response it gives carries `cache-control: no-store`: 200, the
// guard's 401, the generic 500 of a failed export and the 503 of a lock
// timeout. A failed export answers only the generic `internal_error` problem
// and logs one line with a reason from a closed list and safe ids; no
// content, builder issue, validation text or credential reaches a response
// or a log line. A media object that should exist and does not is logged with
// its asset id. Database errors go to the root error handler.
import type { FastifyPluginAsync } from "fastify";
import type { Database } from "#api/adapters/db/client.js";
import type { MediaStorage } from "#api/adapters/media-storage.js";
import { findLiveCv } from "#api/application/cv.js";
import { readProjectExport } from "#api/application/export.js";
import { findLiveVariant } from "#api/application/media.js";
import { cvAddress, PDF_TYPE } from "./cv.js";
import { sendVariant, variantAddress } from "./media-variant.js";
import { sendProblem } from "./problem.js";

export interface ExportDeps {
  readonly database: Database;
  /** The commit the API runs (`API_COMMIT_SHA`). */
  readonly commit: string;
  /** The private media bucket (story 15.1). */
  readonly storage: MediaStorage;
}

export function exportRoutes({
  database,
  commit,
  storage,
}: ExportDeps): FastifyPluginAsync {
  return async (app) => {
    // Scoped to this plugin: every response of its routes, whichever path
    // produced it.
    app.addHook("onSend", async (_request, reply, payload) => {
      reply.header("cache-control", "no-store");
      return payload;
    });
    app.get(
      "/export",
      { config: { policy: "export" } },
      async (request, reply) => {
        const result = await readProjectExport(database.db, commit);
        if (!result.ok) {
          request.log.error({ exportFailure: result.failure }, "export failed");
          return sendProblem(reply, "internal_error");
        }
        return reply.send(result.export);
      },
    );
    app.get(
      "/export/media/:id/:width",
      { config: { policy: "export" } },
      async (request, reply) => {
        const address = variantAddress(request);
        if (address === undefined) return sendProblem(reply, "not_found");
        const { id, width } = address;
        const key = await findLiveVariant(database.db, id, width);
        if (key === undefined) return sendProblem(reply, "not_found");
        return sendVariant(request, reply, storage, id, key);
      },
    );
    app.get(
      "/export/cv/:sha256",
      { config: { policy: "export" } },
      async (request, reply) => {
        const hash = cvAddress(request);
        const content =
          hash === undefined ? undefined : await findLiveCv(database.db, hash);
        if (content === undefined) return sendProblem(reply, "not_found");
        return reply
          .type(PDF_TYPE)
          .header("content-disposition", "attachment")
          .send(content);
      },
    );
  };
}
