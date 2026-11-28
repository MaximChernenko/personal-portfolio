// Browser and accessibility gates (story 1.8, AD-17 NFR-COMPAT-1, AD-20).
// Serves the built site and CMS, then runs each app's page specs on the
// Chromium, Firefox and WebKit builds bundled with @playwright/test. These are
// the tested engines; .browserslistrc declares the supported browsers.
// Run `pnpm build` first.
//
// The site is served by e2e/support/static-host.mjs (story 6.6, Owner
// Decision 5): an option-B CSP copy of the export with V1's host rules
// (slash 301, nearest-locale 404). That is LOCAL emulation, never host
// verification (4.4, 9.17, 9.13).
import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const CI = Boolean(process.env.CI);
const SITE_URL = "http://127.0.0.1:3100";
const CMS_URL = "http://127.0.0.1:3101";
const SITE_OUT = "apps/site/out";
// Gitignored: the option-B copy the static host serves.
const SITE_HOST_DIR = "e2e/.static-host/site";

// The static server would answer 404 for a missing export and the run would
// time out, so a missing build fails here with the fix named.
for (const file of ["index.html", "en/404.html", "uk/404.html"]) {
  if (!existsSync(path.join(__dirname, SITE_OUT, file))) {
    throw new Error(`${SITE_OUT}/${file} not found: run \`pnpm build\` first.`);
  }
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
      // Node's listen backlog (511) holds every parallel worker's requests.
      command: `node e2e/support/static-host.mjs --src ${SITE_OUT} --dir ${SITE_HOST_DIR} --port 3100`,
      port: 3100,
      reuseExistingServer: false,
    },
    {
      name: "cms",
      command: "pnpm --dir apps/cms exec next start -p 3101 -H 127.0.0.1",
      port: 3101,
      reuseExistingServer: false,
    },
  ],
});
