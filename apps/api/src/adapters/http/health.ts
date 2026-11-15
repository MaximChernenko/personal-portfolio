import type { FastifyPluginAsync } from "fastify";

/** `GET /health` (and its `HEAD` twin): liveness only, no database check. */
export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    "/health",
    { config: { policy: "public" } },
    async (_request, reply) => {
      reply.header("cache-control", "no-store");
      return { status: "ok" };
    },
  );
};
