// Real-PostgreSQL integration suite (`pnpm test:integration`, story 1.7):
// `*.integration.test.ts` files, kept out of the unit suite. They need
// TEST_DATABASE_ADMIN_URL (README, "Integration tests"); the harness's setup
// fails the run when it is unset or not loopback, so nothing is skipped.
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["{apps,packages}/*/src/**/*.integration.test.ts"],
    exclude: ["**/node_modules/**"],
    globalSetup: ["apps/api/src/adapters/db/test-harness.ts"],
    // One file at a time: the harness preflight test briefly creates a
    // database the harness refuses, which would fail other files' setup.
    fileParallelism: false,
    // Timeout scenarios wait seconds by design; a cold CI runner is slower.
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
