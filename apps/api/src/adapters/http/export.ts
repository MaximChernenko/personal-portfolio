// The export route (story 9.6; AD-15, AD-24, R6, R8, R9):
// `GET /export` (and its `HEAD` twin), registered under the `export` policy
// in every composition root, so the route guard serves it only to the holder
// of the export credential, before any lookup.
//
// Every response it gives carries `cache-control: no-store`: 200, the
// guard's 401, the generic 500 of a failed export and the 503 of a lock
// timeout. A failed export answers only the generic `internal_error` problem
// and logs one line with a reason from a closed list and safe ids; no
// content, builder issue, validation text or credential reaches a response
// or a log line. Database errors go to the root error handler.
import type { FastifyPluginAsync } from "fastify";
import type { Database } from "#api/adapters/db/client.js";
import { readProjectExport } from "#api/application/export.js";
import { sendProblem } from "./problem.js";

export interface ExportDeps {
  readonly database: Database;
  /** The commit the API runs (`API_COMMIT_SHA`). */
  readonly commit: string;
}

export function exportRoutes({
  database,
  commit,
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
  };
}
