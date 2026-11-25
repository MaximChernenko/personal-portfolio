// V1 Phase 0 CSP run (LOCAL evidence only): every option on Chromium, Firefox
// and WebKit against csp/serve.mjs. Not part of `pnpm test:e2e`;
// @playwright/test resolves from the repository root's node_modules.
// Needs releases/R1 and releases/R1-external (see ../README.md).
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import options from "./options.json";

export default defineConfig({
  testDir: __dirname,
  testMatch: "csp.spec.ts",
  outputDir: path.join(__dirname, "results", "playwright"),
  globalSetup: path.join(__dirname, "setup.mjs"),
  globalTeardown: path.join(__dirname, "report.mjs"),
  workers: 3,
  retries: 0,
  reporter: [["list"]],
  use: { trace: "off", screenshot: "off", video: "off" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
  webServer: Object.entries(options).map(([option, { port }]) => ({
    command: `node serve.mjs --option ${option} --port ${port}`,
    cwd: __dirname,
    url: `http://127.0.0.1:${port}/version.json`,
    reuseExistingServer: false,
    timeout: 60_000,
  })),
});
