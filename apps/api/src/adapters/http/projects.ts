// Project routes: create a Draft Project and read a Project (story 5.2), Save
// it (story 5.3) in any Content State (story 5.6), Discard its Pending
// Changes (story 5.7), Publish its Working Copy (story 9.5), Unpublish and
// Delete it (story 12.1), list every Project (story 5.4), and Preview its
// Working Copy (story 8.8). After a Publish or an Unpublish commits, the handler dispatches deploy-site once and records the
// attempt (story 9.12, site.ts) before answering; the dispatch's failure or
// ambiguity never changes that write's answer. Production
// registers them as `owner` under `/api`, so until authentication exists
// (epic 7) the guard answers every request with 401 before any lookup. The
// test root registers the same handlers as `public` under `/__test`.
//
// Validation runs before any database call: a rejected request opens no
// connection. Item responses carry the item, its Content State from the
// database and a strong ETag; the list carries no ETag. Nothing here logs a
// body or stored content.
import {
  contentItemIdSchema,
  projectSaveSchema,
  publishRequestSchema,
  type NdaConfirmation,
  type ProjectList,
  type ProjectPreview,
} from "@portfolio/contracts";
import type {
  FastifyInstance,
  FastifyPluginAsync,
  FastifyReply,
  RouteHandlerMethod,
} from "fastify";
import {
  createDraftProject,
  deleteProject,
  discardProject,
  findProject,
  listProjects,
  publishProject,
  readProjectPreview,
  saveProject,
  unpublishProject,
  type ProjectRecord,
} from "#api/application/projects.js";
import type { Database } from "#api/adapters/db/client.js";
import type { GitHubPort } from "#api/adapters/github.js";
import type { ItemRecord } from "#api/application/content-lifecycle.js";
import { readLiveProfile } from "#api/application/profile.js";
import { buildProfileRenderModelFromRevision } from "#api/domain/profile-render-model.js";
import { buildProjectPreview } from "#api/domain/project-preview.js";
import { formatEtag, parseIfMatch } from "./etag.js";
import {
  sendProblem,
  sendReferencedProblem,
  sendStaleWriteProblem,
  sendValidationProblem,
  type ValidationIssue,
} from "./problem.js";
import { dispatchAfterCommit } from "./site.js";

export interface ProjectDeps {
  readonly database: Database;
  /**
   * The public site's origin (`PUBLIC_SITE_ORIGIN`, configuration only, never
   * a request header): where Preview's links that leave the item go.
   */
  readonly publicSiteOrigin: string;
  /** deploy-site's dispatch, after a committed Publish or Unpublish. */
  readonly github: GitHubPort;
}

export interface ProjectHandlers {
  /** `POST …/projects`: 201 with `Location`, or 422 with field errors. */
  readonly create: RouteHandlerMethod;
  /**
   * `GET …/projects`: 200 with every Project's id, Content State, current
   * title and `savedAt`, last saved first (`savedAt: null` last, then the
   * higher id first); no `ETag`, no query parameters read. 500 when an item's
   * content has an unknown schema version (root error handler).
   */
  readonly list: RouteHandlerMethod;
  /**
   * `GET …/projects/:id`: 200 with the Working Copy, or the live revision
   * with `savedAt: null` when there is none; 404 for a missing or malformed id.
   */
  readonly read: RouteHandlerMethod;
  /**
   * `PUT …/projects/:id` with `If-Match`, in any Content State (a Published
   * item becomes Published with Pending Changes): 200 with the new ETag,
   * 404, 428 without a usable `If-Match`, 422 with field errors, 412 with a
   * reason and the current `ETag` when the item changed, or 503
   * `lock_timeout` (root error handler).
   */
  readonly save: RouteHandlerMethod;
  /**
   * `POST …/projects/:id/discard` with `If-Match`, no request body read: 200
   * with the item's live revision (`savedAt: null`) and the new ETag, 404,
   * 428 without a usable `If-Match`, 412 with a reason and the current `ETag`
   * when the item changed, 409 `conflict` when it has no Pending Changes, 500
   * when its working slot holds references, or 503 `lock_timeout` (root
   * error handler).
   */
  readonly discard: RouteHandlerMethod;
  /**
   * `POST …/projects/:id/publish` with `If-Match` and, for content that needs
   * the NDA checklist, a JSON body with its confirmation (story 16.1): 200
   * with the item as Read returns it (Published, the new revision's content,
   * `savedAt: null`) and the new ETag, 404, 428 without a usable `If-Match`,
   * 412 with a reason and the current `ETag` when the item changed, 409
   * `conflict` when it has no Working Copy, 422 with the publish tier's field
   * errors, or, before any connection, with the confirmation's when it is
   * malformed, 409 `nda_publish_blocked` (no content) when the checklist is
   * needed and not confirmed in full, or the item's NDA status cannot be
   * verified, 500 when its working slot holds
   * references, or 503 `lock_timeout` (root error handler). The 200 comes
   * after the one dispatch attempt that follows the commit (story 9.12),
   * whatever its outcome.
   */
  readonly publish: RouteHandlerMethod;
  /**
   * `POST …/projects/:id/unpublish` with `If-Match`, no request body read
   * (story 12.1): 200 with the item as Read returns it (Unpublished, with its
   * Working Copy) and the new ETag, 404, 428 without a usable `If-Match`, 412
   * with a reason and the current `ETag` when the item changed, 409 `conflict`
   * when it is not published, 409 `item_referenced` with the referring items,
   * or 503 `lock_timeout`. The 200 comes after the one dispatch attempt that
   * follows the commit, whatever its outcome, and says nothing about the
   * public site: `GET …/site/publication` has the removal's status.
   */
  readonly unpublish: RouteHandlerMethod;
  /**
   * `DELETE …/projects/:id` with `If-Match` (story 12.1): 204 once the item is
   * gone for good, 404, 428, 412 as above, 409 `conflict` when it is
   * published, 409 `item_referenced` with the referring items, 409
   * `removal_unverified` when it was published and its removal is not
   * verified, or 503 `lock_timeout`. Nothing public changes: no dispatch.
   */
  readonly remove: RouteHandlerMethod;
  /**
   * `GET …/projects/:id/preview`: 200 with the last saved Working Copy's
   * render model, or with a closed reason it cannot render (never a partial
   * model, issues or content), plus `savedAt` and the public site's origin;
   * 404 for a missing or malformed id; 409 `conflict` when the item has no
   * Working Copy (Published: nothing to preview). The header and footer
   * come from the live Profile (story 13.1), never its Working Copy; without
   * a renderable live Profile the result is `unrenderable`. Read-only, and
   * `Cache-Control: private, no-store`.
   */
  readonly preview: RouteHandlerMethod;
}

/**
 * An item response (a Project's, or the Profile's, story 13.1): the item,
 * its Content State from the database, and a strong ETag; never cached.
 */
export function sendItem<Body, Governance>(
  reply: FastifyReply,
  status: number,
  record: ItemRecord<Body, Governance>,
  /** The type's own keys: a Project's ADR numbers (story 14.2). */
  extra: Readonly<Record<string, unknown>> = {},
): FastifyReply {
  const item = {
    id: record.id,
    contentState: record.contentState,
    body: record.body,
    governance: record.governance,
    savedAt: record.savedAt,
    nda: record.nda,
    ...extra,
  };
  return reply
    .code(status)
    .header("etag", formatEtag(record.dbEpoch, record.editVersion))
    .header("cache-control", "no-store")
    .send(item);
}

/**
 * The NDA confirmation of a Publish request (story 16.1). The body is
 * optional; one that is sent must be a valid `publishRequestSchema`, so a
 * malformed confirmation is a 422 and never read as none.
 */
export function publishConfirmation(
  body: unknown,
):
  | { readonly ok: true; readonly value: NdaConfirmation | undefined }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] } {
  if (body === undefined) return { ok: true, value: undefined };
  const parsed = publishRequestSchema.safeParse(body);
  return parsed.success
    ? { ok: true, value: parsed.data.ndaConfirmation }
    : { ok: false, issues: parsed.error.issues };
}

/** A Project's item response, with its ADRs' permanent numbers. */
function sendProject(
  reply: FastifyReply,
  status: number,
  record: ProjectRecord,
): FastifyReply {
  return sendItem(reply, status, record, { adrNumbers: record.adrNumbers });
}

export function projectHandlers({
  database,
  publicSiteOrigin,
  github,
}: ProjectDeps): ProjectHandlers {
  return {
    create: async (request, reply) => {
      const parsed = projectSaveSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendValidationProblem(reply, parsed.error.issues);
      }
      const outcome = await createDraftProject(database.db, parsed.data);
      if (outcome.kind === "invalid") {
        return sendValidationProblem(reply, outcome.issues);
      }
      const { record } = outcome;
      reply.header("location", `${request.routeOptions.url}/${record.id}`);
      return sendProject(reply, 201, record);
    },
    list: async (_request, reply) => {
      const list: ProjectList = { items: await listProjects(database.db) };
      return reply.code(200).header("cache-control", "no-store").send(list);
    },
    read: async (request, reply) => {
      const { id } = request.params as { id: string };
      // A malformed or out-of-range id names no item: 404 without a query.
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const record = await findProject(database.db, id);
      if (record === undefined) return sendProblem(reply, "not_found");
      return sendProject(reply, 200, record);
    },
    // Each check below runs before the next and before any connection: id
    // syntax (404), If-Match syntax (428), save-tier validation (422). Only
    // then one transaction compares the ETag with the locked row and writes.
    save: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const parsed = projectSaveSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendValidationProblem(reply, parsed.error.issues);
      }
      const outcome = await saveProject(database.db, id, expected, parsed.data);
      switch (outcome.kind) {
        case "not_found":
          return sendProblem(reply, "not_found");
        case "stale":
          return sendStaleWriteProblem(
            reply,
            outcome.reason,
            outcome.savedAt,
            outcome.current,
          );
        // An image whose asset is not ready (story 15.1).
        case "invalid":
          return sendValidationProblem(reply, outcome.issues);
        case "saved":
          return sendProject(reply, 200, outcome.record);
      }
    },
    // Id syntax (404) and If-Match syntax (428) before any connection; then
    // one transaction: 404, 412, 409, the working-reference check, the write.
    discard: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const outcome = await discardProject(database.db, id, expected);
      switch (outcome.kind) {
        case "not_found":
          return sendProblem(reply, "not_found");
        case "conflict":
          return sendProblem(reply, "conflict");
        case "stale":
          return sendStaleWriteProblem(
            reply,
            outcome.reason,
            outcome.savedAt,
            outcome.current,
          );
        case "discarded":
          return sendProject(reply, 200, outcome.record);
      }
    },
    // Id syntax (404), If-Match syntax (428) and the confirmation's shape (422)
    // before any connection; then one transaction: 404, 412, 409 conflict,
    // 422, 409 nda_publish_blocked,
    // the working-reference check, the writes.
    publish: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const confirmation = publishConfirmation(request.body);
      if (!confirmation.ok) {
        return sendValidationProblem(reply, confirmation.issues);
      }
      const outcome = await publishProject(
        database.db,
        id,
        expected,
        confirmation.value,
      );
      switch (outcome.kind) {
        case "not_found":
          return sendProblem(reply, "not_found");
        case "conflict":
          return sendProblem(reply, "conflict");
        case "stale":
          return sendStaleWriteProblem(
            reply,
            outcome.reason,
            outcome.savedAt,
            outcome.current,
          );
        case "invalid":
          return sendValidationProblem(reply, outcome.issues);
        case "nda_blocked":
          return sendProblem(reply, "nda_publish_blocked");
        case "published":
          // Committed: the dispatch runs outside the transaction, inside
          // the request (Cloud Run throttles the CPU once it is answered).
          await dispatchAfterCommit(database, github, request.log);
          return sendProject(reply, 200, outcome.record);
      }
    },
    // Id syntax (404) and If-Match syntax (428) before any connection; then
    // one transaction: 404, 412, 409, the writes.
    unpublish: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const outcome = await unpublishProject(database.db, id, expected);
      switch (outcome.kind) {
        case "not_found":
          return sendProblem(reply, "not_found");
        case "conflict":
          return sendProblem(reply, "conflict");
        case "referenced":
          return sendReferencedProblem(reply, outcome.referrers);
        case "stale":
          return sendStaleWriteProblem(
            reply,
            outcome.reason,
            outcome.savedAt,
            outcome.current,
          );
        case "unpublished":
          // As after a Publish: committed, so outside the transaction.
          await dispatchAfterCommit(database, github, request.log);
          return sendProject(reply, 200, outcome.record);
      }
    },
    remove: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const outcome = await deleteProject(database.db, id, expected);
      switch (outcome.kind) {
        case "not_found":
          return sendProblem(reply, "not_found");
        case "conflict":
          return sendProblem(reply, "conflict");
        case "referenced":
          return sendReferencedProblem(reply, outcome.referrers);
        case "removal_unverified":
          return sendProblem(reply, "removal_unverified");
        case "stale":
          return sendStaleWriteProblem(
            reply,
            outcome.reason,
            outcome.savedAt,
            outcome.current,
          );
        case "deleted":
          return reply.code(204).header("cache-control", "no-store").send();
      }
    },
    // Id syntax (404) before any connection; then one read-only statement.
    preview: async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!contentItemIdSchema.safeParse(id).success) {
        return sendProblem(reply, "not_found");
      }
      const read = await readProjectPreview(database.db, id);
      if (read === undefined) return sendProblem(reply, "not_found");
      const { workingCopy, registrySlug, registeredAdrNumbers } = read;
      if (workingCopy === null) return sendProblem(reply, "conflict");
      const preview: ProjectPreview = {
        savedAt: workingCopy.savedAt,
        publicOrigin: publicSiteOrigin,
        result: buildProjectPreview(
          { ...workingCopy, registrySlug, registeredAdrNumbers },
          await liveProfileModel(database),
        ),
      };
      return reply
        .code(200)
        .header("cache-control", "private, no-store")
        .send(preview);
    },
  };
}

/**
 * The live Profile's render model for a Project's Preview (story 13.1), or
 * `null` when there is none or the builder refuses it. Read-only.
 */
async function liveProfileModel(database: Database) {
  const live = await readLiveProfile(database.db);
  if (live === null || live.revisionId === null) return null;
  const built = buildProfileRenderModelFromRevision(live);
  return built.ok ? built.model : null;
}

/**
 * Accept only JSON request bodies in this scope: Fastify parses `text/plain`
 * by default, which would turn a text body into a 422 instead of a 415.
 */
export function jsonBodiesOnly(app: FastifyInstance): void {
  app.removeContentTypeParser("text/plain");
}

/**
 * `POST /projects`, `GET /projects` and `GET /projects/:id` (each with
 * `HEAD`), `PUT` and `DELETE /projects/:id`, `POST /projects/:id/discard`,
 * `POST /projects/:id/publish`, `POST /projects/:id/unpublish` and `GET /projects/:id/preview` (with `HEAD`),
 * as `owner`.
 */
export function projectRoutes(deps: ProjectDeps): FastifyPluginAsync {
  return async (app) => {
    const handlers = projectHandlers(deps);
    jsonBodiesOnly(app);
    app.post("/projects", { config: { policy: "owner" } }, handlers.create);
    app.get("/projects", { config: { policy: "owner" } }, handlers.list);
    app.get("/projects/:id", { config: { policy: "owner" } }, handlers.read);
    app.put("/projects/:id", { config: { policy: "owner" } }, handlers.save);
    app.post(
      "/projects/:id/discard",
      { config: { policy: "owner" } },
      handlers.discard,
    );
    app.post(
      "/projects/:id/publish",
      { config: { policy: "owner" } },
      handlers.publish,
    );
    app.post(
      "/projects/:id/unpublish",
      { config: { policy: "owner" } },
      handlers.unpublish,
    );
    app.delete(
      "/projects/:id",
      { config: { policy: "owner" } },
      handlers.remove,
    );
    app.get(
      "/projects/:id/preview",
      { config: { policy: "owner" } },
      handlers.preview,
    );
  };
}
