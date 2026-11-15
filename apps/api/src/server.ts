import { buildProductionApp, startupFailureLine } from "./production.js";

const port = Number(process.env.PORT || 3001);

try {
  const app = await buildProductionApp({ env: process.env });
  await app.listen({ port });
} catch (error) {
  process.stderr.write(`${startupFailureLine(error)}\n`);
  process.exit(1);
}
