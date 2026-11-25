// Disposable V1 fixture. Mirrors apps/site/next.config.ts (output export,
// trailing slash) and adds a deterministic build id per release so the
// partial-deploy probe can compare the HTML with version.json.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { release } from "./lib/release.mjs";

const root = path.dirname(fileURLToPath(import.meta.url));

export default {
  output: "export",
  trailingSlash: true,
  generateBuildId: async () => `v1-${release()}`,
  // The harness sits inside the monorepo with its own lockfile; pin the root.
  turbopack: { root },
};
