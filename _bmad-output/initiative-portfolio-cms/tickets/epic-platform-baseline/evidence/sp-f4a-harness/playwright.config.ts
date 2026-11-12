// SP-F4a disposable harness: Chromium only, served by Vite from this folder.
// Not part of `pnpm test:e2e`. @playwright/test and vite resolve from the
// repository root's node_modules.
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const PORT = 3190;
const viteBin = path.join(
  path.dirname(require.resolve("vite/package.json")),
  "bin/vite.js",
);

export default defineConfig({
  testDir: __dirname,
  testMatch: "spike.spec.ts",
  outputDir: path.join(__dirname, "test-results"),
  workers: 1,
  retries: 0,
  timeout: 300_000,
  reporter: [["list"]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: `node ${JSON.stringify(viteBin)} --host 127.0.0.1 --port ${PORT} --strictPort`,
    cwd: __dirname,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
