import Fastify from "fastify";

const port = Number(process.env.PORT || 3001);

const server = Fastify({ logger: true });

try {
  await server.listen({ port });
} catch (error) {
  server.log.error(error);
  process.exit(1);
}
