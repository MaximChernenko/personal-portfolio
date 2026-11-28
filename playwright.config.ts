// Browser and accessibility gates (story 1.8, AD-17 NFR-COMPAT-1, AD-20).
// Serves the built site and CMS, then runs the site specs on the Chromium,
// Firefox and WebKit builds bundled with @playwright/test (Firefox and WebKit
// grep the `@cross-engine` tag, below) and the CMS specs on Chromium. These
// are the tested engines; .browserslistrc declares the supported browsers.
// Run `pnpm build` first.
//
// Coverage matrix (story 6.9, Owner Decision D1, DoD item 2): site-chromium
// runs every site test; site-firefox and site-webkit run only tests tagged
// `@cross-engine` (CROSS_ENGINE in e2e/site/pages.ts): the whole SP-7 suite,
// the hostile-text DOM check, and the engine-sensitive, security and axe
// checks on the representative pages. The CMS screens run on Chromium (one
// engine plus axe) until a critical CMS flow exists.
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

// Firefox and WebKit re-run only the tagged tests (see the header).
const CROSS_ENGINE = /@cross-engine/;
const SITE_ENGINES = [
  { name: "chromium", device: devices["Desktop Chrome"] },
  { name: "firefox", device: devices["Desktop Firefox"], grep: CROSS_ENGINE },
  { name: "webkit", device: devices["Desktop Safari"], grep: CROSS_ENGINE },
];

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: CI,
  // Static pages are deterministic; a retry would hide an engine flake.
  retries: 0,
  // The 2-vCPU CI runner (Owner Decision D2): a concurrency failure is
  // investigated as isolation or shared state, never retried. Locally,
  // Playwright's default (half the cores).
  workers: CI ? 2 : undefined,
  // Failures are reported in the CI log and GitHub annotations only; nothing
  // is written for upload (no HTML report, traces, screenshots or videos).
  reporter: CI ? [["github"], ["list"]] : [["list"]],
  use: {
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: [
    ...SITE_ENGINES.map((engine) => ({
      name: `site-${engine.name}`,
      testDir: "e2e/site",
      grep: engine.grep,
      use: { ...engine.device, baseURL: SITE_URL },
    })),
    {
      name: "cms-chromium",
      testDir: "e2e/cms",
      use: { ...devices["Desktop Chrome"], baseURL: CMS_URL },
    },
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
