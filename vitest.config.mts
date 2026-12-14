import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tooling/**/*.test.mjs",
      "{apps,packages}/*/src/**/*.test.{ts,tsx}",
      "apps/*/app/**/*.test.{ts,tsx}",
      "apps/cms/lib/**/*.test.{ts,tsx}",
    ],
    // Real-PostgreSQL tests run in `pnpm test:integration` only.
    exclude: [
      "**/node_modules/**",
      "tooling/fixtures/**",
      "**/*.integration.test.ts",
    ],
    // The import-boundary tests run ESLint with the TypeScript import resolver.
    testTimeout: 60_000,
  },
});
