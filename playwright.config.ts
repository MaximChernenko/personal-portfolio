// Browser and accessibility gates (story 1.8, AD-17 NFR-COMPAT-1, AD-20).
// Serves the built site and CMS, then runs each app's page specs on the
// Chromium, Firefox and WebKit builds bundled with @playwright/test. These are
// the tested engines; .browserslistrc declares the supported browsers.
// Run `pnpm build` first.
import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const CI = Boolean(process.env.CI);
const SITE_URL = "http://127.0.0.1:3100";
const CMS_URL = "http://127.0.0.1:3101";
const SITE_OUT = "apps/site/out";

// The static server would answer 404 for a missing export and the run would
// time out, so a missing build fails here with the fix named.
if (!existsSync(path.join(__dirname, SITE_OUT, "index.html"))) {
  throw new Error(
    `${SITE_OUT}/index.html not found: run \`pnpm build\` first.`,
  );
}

const ENGINES = [
  { name: "chromium", device: devices["Desktop Chrome"] },
  { name: "firefox", device: devices["Desktop Firefox"] },
  { name: "webkit", device: devices["Desktop Safari"] },
];

const APPS = [
  { name: "site", baseURL: SITE_URL },
  { name: "cms", baseURL: CMS_URL },
];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: CI,
  // Static pages are deterministic; a retry would hide an engine flake.
  retries: 0,
  // Failures are reported in the CI log and GitHub annotations only; nothing
  // is written for upload (no HTML report, traces, screenshots or videos).
  reporter: CI ? [["github"], ["list"]] : [["list"]],
  use: {
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    ...APPS.flatMap((app) =>
      ENGINES.map((engine) => ({
        name: `${app.name}-${engine.name}`,
        testDir: `e2e/${app.name}`,
        use: { ...engine.device, baseURL: app.baseURL },
      })),
    ),
    {
      name: "axe-gate",
      testDir: "e2e/support",
      testMatch: "axe.spec.ts",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  // Every run starts its own servers. `port` (not `url`) makes Playwright
  // refuse any listener on the port, HTTP or not, and name the port, instead
  // of testing whatever else is listening there.
  webServer: [
    {
      name: "site",
      // Python's standard-library server, as `python3 -m http.server` but with
      // a listen backlog of 128 instead of 5: parallel workers overflowed the
      // backlog, and macOS resets the overflow, so a page could load without
      // its stylesheet.
      command: `python3 -c "import functools, http.server as h; h.ThreadingHTTPServer.request_queue_size = 128; h.ThreadingHTTPServer(('127.0.0.1', 3100), functools.partial(h.SimpleHTTPRequestHandler, directory='${SITE_OUT}')).serve_forever()"`,
      port: 3100,
      reuseExistingServer: false,
      // Python logs every request to stderr; keep the test log readable.
      stderr: "ignore",
    },
    {
      name: "cms",
      command: "pnpm --dir apps/cms exec next start -p 3101 -H 127.0.0.1",
      port: 3101,
      reuseExistingServer: false,
    },
  ],
});
