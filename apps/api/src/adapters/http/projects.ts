// Project routes (story 5.2): create and read a Draft Project. Production
// registers them as `owner` under `/api`, so until authentication exists
// (epic 7) the guard answers every request with 401 before any lookup. The
// test root registers the same handlers as `public` under `/__test`.
//
// Validation runs before any database call: a rejected request opens no
// connection. Responses carry the item, its Content State from the database
// and a strong ETag; nothing here logs a body or stored content.
import {
  contentItemIdSchema,
  projectSaveSchema,
  type ProjectItem,
} from "@portfolio/contracts";
import type {
  FastifyInstance,
  FastifyPluginAsync,
  FastifyReply,
  RouteHandlerMethod,
} from "fastify";
import {
  createDraftProject,
  findProject,
  type ProjectRecord,
} from "#api/application/projects.js";
import type { Database } from "#api/adapters/db/client.js";
import { formatEtag } from "./etag.js";
import { sendProblem, sendValidationProblem } from "./problem.js";

export interface ProjectDeps {
  readonly database: Database;
}

export interface ProjectHandlers {
  /** `POST …/projects`: 201 with `Location`, or 422 with field errors. */
  readonly create: RouteHandlerMethod;
  /** `GET …/projects/:id`: 200, or 404 for a missing or malformed id. */
  readonly read: RouteHandlerMethod;
}

function sendItem(
  reply: FastifyReply,
  status: number,
  record: ProjectRecord,
): FastifyReply {
  const item: ProjectItem = {
    id: record.id,
    contentState: record.contentState,
    body: record.body,
    governance: record.governance,
  };
  return reply
    .code(status)
    .header("etag", formatEtag(record.dbEpoch, record.editVersion))
    .header("cache-control", "no-store")
    .send(item);
}

export function projectHandlers({ database }: ProjectDeps): ProjectHandlers {
  return {
    create: async (request, reply) => {
      const parsed = projectSaveSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendValidationProblem(reply, parsed.error.issues);
      }
      const record = await createDraftProject(database.db, parsed.data);
      reply.header("location", `${request.routeOptions.url}/${record.id}`);
      return sendItem(reply, 201, record);
    },
    read: async (request, reply) => {
      const { id } = request.params as { id: string };
      // A malformed or out-of-range id names no item: 404 without a query.
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const record = await findProject(database.db, id);
      if (record === undefined) return sendProblem(reply, "not_found");
      return sendItem(reply, 200, record);
    },
  };
}

/**
 * Accept only JSON request bodies in this scope: Fastify parses `text/plain`
 * by default, which would turn a text body into a 422 instead of a 415.
 */
export function jsonBodiesOnly(app: FastifyInstance): void {
  app.removeContentTypeParser("text/plain");
}

/** `POST /projects` and `GET /projects/:id` (with `HEAD`), as `owner`. */
export function projectRoutes(deps: ProjectDeps): FastifyPluginAsync {
  return async (app) => {
    const handlers = projectHandlers(deps);
    jsonBodiesOnly(app);
    app.post("/projects", { config: { policy: "owner" } }, handlers.create);
    app.get("/projects/:id", { config: { policy: "owner" } }, handlers.read);
  };
}
