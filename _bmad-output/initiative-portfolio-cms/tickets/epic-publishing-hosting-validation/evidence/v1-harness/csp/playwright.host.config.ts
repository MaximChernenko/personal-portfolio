// V1 Phase 2 host-delivered CSP run: the same spec against a real provider URL
// (V1_HOST_BASE, V1_HOST_OPTION, V1_HOST_LABEL; see csp.spec.ts). No local
// servers, and no global setup or teardown, so the Phase 0 LOCAL rows and
// results.json are left untouched. Run once per deployed option.
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: __dirname,
  testMatch: "csp.spec.ts",
  outputDir: path.join(__dirname, "results", "playwright-host"),
  workers: 3,
  retries: 0,
  reporter: [["list"]],
  use: { trace: "off", screenshot: "off", video: "off" },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] } },
  ],
});
