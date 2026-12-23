// The Profile Singleton's routes (story 13.1; AD-4, AD-5, AD-10, AD-13):
// `GET /profile` (read), `PUT /profile` (Save, with `If-Match`),
// `POST /profile/discard`, `POST /profile/publish` and
// `GET /profile/preview`, all `owner` in production and behind the CSRF
// guard when state-changing. The same answers as a Project's routes: the
// item with its Content State and a strong ETag; 428 without a usable
// `If-Match`, 422 with field errors, 412 with a reason and the current
// `ETag`, 409 `conflict`, 409 `nda_publish_blocked` (no content), 503
// `lock_timeout` (root error handler). The Singleton always exists, so
// there is no create and no list, and 404 means only that 0010 has not run.
// After a Publish commits, deploy-site is dispatched once and the attempt
// recorded before answering, as for a Project. Nothing here logs a body or
// stored content.
import { profileSaveSchema, type ProfilePreview } from "@portfolio/contracts";
import type { FastifyPluginAsync, RouteHandlerMethod } from "fastify";
import type { Database } from "#api/adapters/db/client.js";
import type { GitHubPort } from "#api/adapters/github.js";
import {
  discardProfile,
  findProfile,
  publishProfile,
  readProfilePreview,
  saveProfile,
} from "#api/application/profile.js";
import { buildProfilePreview } from "#api/domain/profile-preview.js";
import { parseIfMatch } from "./etag.js";
import {
  sendProblem,
  sendStaleWriteProblem,
  sendValidationProblem,
} from "./problem.js";
import { jsonBodiesOnly, publishConfirmation, sendItem } from "./projects.js";
import { dispatchAfterPublish } from "./site.js";

export interface ProfileDeps {
  readonly database: Database;
  /** PUBLIC_SITE_ORIGIN: where Preview's links that leave the Homepage go. */
  readonly publicSiteOrigin: string;
  /** deploy-site's dispatch, after a committed Publish. */
  readonly github: GitHubPort;
}

export interface ProfileHandlers {
  /** `GET …/profile`: 200 with the Working Copy or the live revision. */
  readonly read: RouteHandlerMethod;
  /** `PUT …/profile` with `If-Match`: 200, 428, 422, 412, 404, 503. */
  readonly save: RouteHandlerMethod;
  /** `POST …/profile/discard` with `If-Match`, no body read. */
  readonly discard: RouteHandlerMethod;
  /**
   * `POST …/profile/publish` with `If-Match` and, when needed, the NDA
   * checklist's confirmation, as for a Project.
   */
  readonly publish: RouteHandlerMethod;
  /**
   * `GET …/profile/preview`: 200 with the saved Working Copy's render model
   * and its featured Projects' live ones (or a closed reason it cannot
   * render), `savedAt` and the public origin;
   * 409 `conflict` when there is no Working Copy. Read-only,
   * `Cache-Control: private, no-store`.
   */
  readonly preview: RouteHandlerMethod;
}

export function profileHandlers({
  database,
  publicSiteOrigin,
  github,
}: ProfileDeps): ProfileHandlers {
  return {
    read: async (_request, reply) => {
      const record = await findProfile(database.db);
      if (record === undefined) return sendProblem(reply, "not_found");
      return sendItem(reply, 200, record);
    },
    // If-Match syntax (428) and the save tier (422) before any connection.
    save: async (request, reply) => {
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const parsed = profileSaveSchema.safeParse(request.body);
      if (!parsed.success) {
        return sendValidationProblem(reply, parsed.error.issues);
      }
      const outcome = await saveProfile(database.db, expected, parsed.data);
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
        // A featured Project that does not exist (story 14.3), or an image
        // whose asset is not ready (story 15.1).
        case "invalid":
          return sendValidationProblem(reply, outcome.issues);
        case "saved":
          return sendItem(reply, 200, outcome.record);
      }
    },
    discard: async (request, reply) => {
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const outcome = await discardProfile(database.db, expected);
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
          return sendItem(reply, 200, outcome.record);
      }
    },
    publish: async (request, reply) => {
      const expected = parseIfMatch(request.headers["if-match"]);
      if (expected === undefined) {
        return sendProblem(reply, "precondition_required");
      }
      const confirmation = publishConfirmation(request.body);
      if (!confirmation.ok) {
        return sendValidationProblem(reply, confirmation.issues);
      }
      const outcome = await publishProfile(
        database.db,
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
          await dispatchAfterPublish(database, github, request.log);
          return sendItem(reply, 200, outcome.record);
      }
    },
    preview: async (_request, reply) => {
      const read = await readProfilePreview(database.db);
      if (read === undefined) return sendProblem(reply, "not_found");
      if (read.workingCopy === null) return sendProblem(reply, "conflict");
      const preview: ProfilePreview = {
        savedAt: read.workingCopy.savedAt,
        publicOrigin: publicSiteOrigin,
        result: buildProfilePreview(read.workingCopy, read.featured),
      };
      return reply
        .code(200)
        .header("cache-control", "private, no-store")
        .send(preview);
    },
  };
}

/**
 * `GET /profile` and `GET /profile/preview` (each with `HEAD`),
 * `PUT /profile`, `POST /profile/discard` and `POST /profile/publish`, as
 * `owner`.
 */
export function profileRoutes(deps: ProfileDeps): FastifyPluginAsync {
  return async (app) => {
    const handlers = profileHandlers(deps);
    jsonBodiesOnly(app);
    app.get("/profile", { config: { policy: "owner" } }, handlers.read);
    app.put("/profile", { config: { policy: "owner" } }, handlers.save);
    app.post(
      "/profile/discard",
      { config: { policy: "owner" } },
      handlers.discard,
    );
    app.post(
      "/profile/publish",
      { config: { policy: "owner" } },
      handlers.publish,
    );
    app.get(
      "/profile/preview",
      { config: { policy: "owner" } },
      handlers.preview,
    );
  };
}
