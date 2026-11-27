// SP-F3 run (LOCAL evidence only): the patched apps/site export under the
// no-CSP control and option B, on Chromium, Firefox and WebKit, served by V1's
// csp/serve.mjs (unchanged). Not part of `pnpm test:e2e`; @playwright/test
// resolves from the repository root. Run `node prepare.mjs` first.
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const V1_SERVE = path.join(
  __dirname,
  "../../../epic-publishing-hosting-validation/evidence/v1-harness/csp/serve.mjs",
);
const PORTS = { none: 3301, B: 3302 } as const;

export default defineConfig({
  testDir: __dirname,
  testMatch: "head-scripts.spec.ts",
  outputDir: path.join(__dirname, "results", "playwright"),
  // Clears the per-engine rows, then (as its returned teardown) merges them
  // into results.json.
  globalSetup: path.join(__dirname, "report.mjs"),
  workers: 3,
  retries: 0,
  reporter: [["list"]],
  use: { trace: "off", screenshot: "off", video: "off" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: Object.entries(PORTS).map(([variant, port]) => ({
    command: `node "${V1_SERVE}" --dir "${path.join(__dirname, "variants", variant)}" --port ${port}`,
    url: `http://127.0.0.1:${port}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  })),
});
