import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: [
      "tooling/**/*.test.mjs",
      "{apps,packages}/*/src/**/*.test.{ts,tsx}",
      "apps/*/app/**/*.test.{ts,tsx}",
    ],
    exclude: ["**/node_modules/**", "tooling/fixtures/**"],
    // The import-boundary tests run ESLint with the TypeScript import resolver.
    testTimeout: 60_000,
  },
});
