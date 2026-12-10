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
// Engine jobs (CI performance initiative, 2026-12-02): CI runs one job per
// engine with E2E_ENGINE=chromium, firefox or webkit, which keeps only the
// projects whose device uses that engine. Every project has exactly one
// engine, so the three jobs together run every project once. An empty or
// unknown value, an engine with no project, or a project on another engine
// stops the run. Unset (the local default) runs every project.
//
// The site is served by e2e/support/static-host.mjs (story 6.6, Owner
// Decision 5): an option-B CSP copy of the export with V1's host rules
// (slash 301, nearest-locale 404). That is LOCAL emulation, never host
// verification (4.4, 9.17, 9.13).
//
// The CMS is a static export (story 4.1) that the API serves in deployment;
// here e2e/support/static-dir.mjs serves apps/cms/out directly, so the
// browser tests never start the API or need its database.
import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const CI = Boolean(process.env.CI);
const SITE_URL = "http://127.0.0.1:3100";
const CMS_URL = "http://127.0.0.1:3101";
const SITE_OUT = "apps/site/out";
const CMS_OUT = "apps/cms/out";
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

// The engines CI runs, one job each (.github/workflows/ci.yml matrix).
const ENGINES = ["chromium", "firefox", "webkit"];
const SELECTED_ENGINE = process.env.E2E_ENGINE;
if (SELECTED_ENGINE !== undefined && !ENGINES.includes(SELECTED_ENGINE)) {
  throw new Error(
    `E2E_ENGINE must be one of ${ENGINES.join(", ")}, or unset for every engine; got ${JSON.stringify(SELECTED_ENGINE)}.`,
  );
}

const ALL_PROJECTS = [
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
];

// The engine a project runs on: `browserName` overrides the device default.
const engineOf = (project: (typeof ALL_PROJECTS)[number]) => {
  const use: { browserName?: string; defaultBrowserType?: string } =
    project.use;
  return use.browserName ?? use.defaultBrowserType;
};

// A project on an engine CI has no job for would never run in CI, and a
// branded `channel` would need a browser the CI jobs do not install.
for (const project of ALL_PROJECTS) {
  if (!ENGINES.includes(String(engineOf(project)))) {
    throw new Error(
      `Project ${project.name} runs on ${String(engineOf(project))}, which has no CI engine job.`,
    );
  }
  if ("channel" in project.use) {
    throw new Error(
      `Project ${project.name} sets a browser channel, which the CI engine jobs do not install.`,
    );
  }
}

const PROJECTS =
  SELECTED_ENGINE === undefined
    ? ALL_PROJECTS
    : ALL_PROJECTS.filter((project) => engineOf(project) === SELECTED_ENGINE);
if (PROJECTS.length === 0) {
  throw new Error(`E2E_ENGINE=${SELECTED_ENGINE} selects no project.`);
}
const SERVES_CMS = PROJECTS.some((project) => project.testDir === "e2e/cms");
// As for the site: a missing CMS export fails here, not as a timeout.
if (SERVES_CMS && !existsSync(path.join(__dirname, CMS_OUT, "index.html"))) {
  throw new Error(`${CMS_OUT}/index.html not found: run \`pnpm build\` first.`);
}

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
  projects: PROJECTS,
  // Every run starts its own servers. `port` (not `url`) makes Playwright
  // refuse any listener on the port, HTTP or not, and name the port, instead
  // of testing whatever else is listening there. The CMS server starts only
  // when a CMS project is selected, so the Firefox and WebKit jobs need no
  // CMS build.
  webServer: [
    {
      name: "site",
      // Node's listen backlog (511) holds every parallel worker's requests.
      command: `node e2e/support/static-host.mjs --src ${SITE_OUT} --dir ${SITE_HOST_DIR} --port 3100`,
      port: 3100,
      reuseExistingServer: false,
    },
    ...(SERVES_CMS
      ? [
          {
            name: "cms",
            command: `node e2e/support/static-dir.mjs --dir ${CMS_OUT} --port 3101`,
            port: 3101,
            reuseExistingServer: false,
          },
        ]
      : []),
  ],
});
