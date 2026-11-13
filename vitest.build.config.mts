// Real-build regression suite (`pnpm test:build`, story 6.1): runs `next build`
// on invalid inputs, so it is slower than the unit suite and kept out of it.
// It deletes apps/site/out: run it before `pnpm build`, never while Playwright
// serves the export.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["apps/*/build-tests/**/*.test.ts"],
    exclude: ["**/node_modules/**"],
    // One real build takes seconds locally and longer on a cold CI runner.
    testTimeout: 300_000,
  },
});
