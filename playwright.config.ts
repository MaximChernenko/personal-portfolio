// Browser and accessibility tests (story 1.8, AD-17 NFR-COMPAT-1, AD-20).
// They run locally only, in no workflow (Owner Decision 2026-12-22).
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
// engine plus axe); its real-API suite stays Chromium-only (story 8.1, Owner
// Decision D3).
//
// Engines: E2E_ENGINE selects the projects whose device uses that engine;
// unset means chromium, the regular run (`pnpm test:e2e`). Firefox and WebKit
// run with `pnpm test:e2e:cross-engine`.
// Every project has exactly one engine, so the three runs together cover
// every project once. An empty or unknown value, an engine with no project,
// or a project on another engine stops the run.
//
// The site is served by e2e/support/static-host.mjs (story 6.6, Owner
// Decision 5): an option-B CSP copy of the export with V1's host rules
// (slash 301, nearest-locale 404). That is LOCAL emulation, never host
// verification (4.4, 9.17, 9.13).
//
// The CMS (story 8.1) is served as in deployment: the API serves the built
// export (apps/cms/out) with its CSP, on real PostgreSQL. Two test servers
// (apps/api/src/testing/e2e-server.ts, compiled by `pnpm --filter
// @portfolio/api build:e2e` and run with the `e2e` import condition) each
// create, migrate, seed and on SIGTERM drop their own `pf_test_*` database
// on TEST_DATABASE_ADMIN_URL: `cms` with one Project per Content State,
// `cms-empty` with none, and (story 8.3) `cms-editor`, empty too, whose
// editor specs seed each Project they need and own its backup codes, so
// they never change the seeded server's list. Each origin is its own
// AUTH_ORIGIN; production's
// rate limiter, lockout and TOTP replay claims are on, behind one trusted
// proxy hop, so each test picks its own limiter key with X-Forwarded-For.
import { existsSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const CI = Boolean(process.env.CI);
const SITE_URL = "http://127.0.0.1:3100";
// `localhost`, not 127.0.0.1: each is the server's AUTH_ORIGIN exactly, which
// the CSRF guard and Better Auth compare with the browser's `Origin`.
const CMS_URL = "http://localhost:3101";
const CMS_EMPTY_URL = "http://localhost:3102";
const CMS_EDITOR_URL = "http://localhost:3103";
const SITE_OUT = "apps/site/out";
const CMS_OUT = "apps/cms/out";
const E2E_SERVER = "apps/api/e2e-dist/testing/e2e-server.js";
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

// The tested engines.
const ENGINES = ["chromium", "firefox", "webkit"];
const SELECTED_ENGINE = process.env.E2E_ENGINE ?? "chromium";
if (!ENGINES.includes(SELECTED_ENGINE)) {
  throw new Error(
    `E2E_ENGINE must be one of ${ENGINES.join(", ")}, or unset for chromium; got ${JSON.stringify(SELECTED_ENGINE)}.`,
  );
}

const ALL_PROJECTS = [
  ...SITE_ENGINES.map((engine) => ({
    name: `site-${engine.name}`,
    testDir: "e2e/site",
    grep: engine.grep,
    use: { ...engine.device, baseURL: SITE_URL },
  })),
  // Signs in once with a backup code and saves the shared browser state
  // (e2e/cms/auth.setup.ts); cms-chromium depends on it.
  {
    name: "cms-chromium-setup",
    testDir: "e2e/cms",
    testMatch: "auth.setup.ts",
    use: { ...devices["Desktop Chrome"], baseURL: CMS_URL },
  },
  {
    name: "cms-chromium",
    testDir: "e2e/cms",
    // The editor, Preview, Publish and Profile specs run on the editor
    // server (cms-editor, cms-publish, cms-profile).
    testIgnore: [/(editor|preview|publish|profile)[^/]*\.(spec|setup)\.ts$/],
    dependencies: ["cms-chromium-setup"],
    use: { ...devices["Desktop Chrome"], baseURL: CMS_URL },
  },
  // The editor (story 8.3), on its own server: signs in once with that
  // server's backup code (e2e/cms/editor.setup.ts), then runs editor.spec.ts,
  // the controls of the UX upgrade (editor-controls.spec.ts), the
  // conflicts and Discard (story 8.5, editor-conflict.spec.ts), the themes
  // in the editor and Preview (story 17.1, editor-theme.spec.ts), images
  // (story 15.1, editor-images.spec.ts, the only file that uploads: the
  // server takes one upload at a time), the page behind the modal dialogs
  // (editor-modal.spec.ts), and Preview
  // with its permanent parity test against the static site (story 8.8,
  // preview.spec.ts and preview-parity.spec.ts).
  {
    name: "cms-editor-setup",
    testDir: "e2e/cms",
    testMatch: "editor.setup.ts",
    use: { ...devices["Desktop Chrome"], baseURL: CMS_EDITOR_URL },
  },
  {
    name: "cms-editor",
    testDir: "e2e/cms",
    testMatch: [
      "editor.spec.ts",
      "editor-controls.spec.ts",
      "editor-conflict.spec.ts",
      "editor-theme.spec.ts",
      "editor-images.spec.ts",
      "editor-modal.spec.ts",
      "preview.spec.ts",
      "preview-parity.spec.ts",
    ],
    dependencies: ["cms-editor-setup"],
    use: { ...devices["Desktop Chrome"], baseURL: CMS_EDITOR_URL },
  },
  // After every parallel editor spec: the sessions of their own (backup
  // codes, verified one at a time) and the create reconciliation, which
  // compares the server's whole Project list, so no other test may create
  // a Project meanwhile.
  {
    name: "cms-editor-serial",
    testDir: "e2e/cms",
    testMatch: "editor-serial.spec.ts",
    dependencies: ["cms-editor"],
    use: { ...devices["Desktop Chrome"], baseURL: CMS_EDITOR_URL },
  },
  // Publish and the publication statuses (story 9.12), after the serial
  // specs: GitHub and the site are one stub per server, whose modes these
  // tests set, so nothing else may run on the editor server meanwhile.
  {
    name: "cms-publish",
    testDir: "e2e/cms",
    testMatch: "publish.spec.ts",
    dependencies: ["cms-editor-serial"],
    use: { ...devices["Desktop Chrome"], baseURL: CMS_EDITOR_URL },
  },
  // The Profile Singleton (story 13.1), last on the editor server: it is one
  // item per server, Project Preview renders its live revision and the
  // publication statuses list it, so nothing else may run there meanwhile.
  {
    name: "cms-profile",
    testDir: "e2e/cms",
    testMatch: "profile.spec.ts",
    dependencies: ["cms-publish"],
    use: { ...devices["Desktop Chrome"], baseURL: CMS_EDITOR_URL },
  },
  // Unpublish and Delete (story 12.1), after everything else on the editor
  // server: they set the stub's modes, and one features a Project on the
  // Profile. Their file name matches cms-chromium's testIgnore already.
  {
    name: "cms-withdraw",
    testDir: "e2e/cms",
    testMatch: "unpublish-delete.spec.ts",
    dependencies: ["cms-profile"],
    use: { ...devices["Desktop Chrome"], baseURL: CMS_EDITOR_URL },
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

// A project on another engine would run in neither command, and a branded
// `channel` would need a browser `playwright install` does not bring.
for (const project of ALL_PROJECTS) {
  if (!ENGINES.includes(String(engineOf(project)))) {
    throw new Error(
      `Project ${project.name} runs on ${String(engineOf(project))}, which is not a tested engine.`,
    );
  }
  if ("channel" in project.use) {
    throw new Error(
      `Project ${project.name} sets a browser channel, which is not a tested engine.`,
    );
  }
}

const PROJECTS = ALL_PROJECTS.filter(
  (project) => engineOf(project) === SELECTED_ENGINE,
);
if (PROJECTS.length === 0) {
  throw new Error(`E2E_ENGINE=${SELECTED_ENGINE} selects no project.`);
}
const SERVES_CMS = PROJECTS.some((project) => project.testDir === "e2e/cms");
// As for the site: a missing CMS export, test server build or database fails
// here, with the fix named, not as a timeout.
if (SERVES_CMS) {
  if (!existsSync(path.join(__dirname, CMS_OUT, "index.html"))) {
    throw new Error(
      `${CMS_OUT}/index.html not found: run \`pnpm build\` first.`,
    );
  }
  if (!existsSync(path.join(__dirname, E2E_SERVER))) {
    throw new Error(
      `${E2E_SERVER} not found: run \`pnpm --filter @portfolio/api build:e2e\` first.`,
    );
  }
  if (!process.env.TEST_DATABASE_ADMIN_URL) {
    throw new Error(
      'The CMS projects need TEST_DATABASE_ADMIN_URL: a throwaway loopback PostgreSQL (README, "Integration tests").',
    );
  }
}

/** One CMS test server: the API on its own database, serving the export. */
const cmsServer = (name: string, url: string, seed: "all" | "empty") => {
  const { port } = new URL(url);
  return {
    name,
    // Preview's public origin is the static site host (story 8.8).
    command: `node --conditions=e2e ${E2E_SERVER} --port ${port} --origin ${url} --cms ${CMS_OUT} --seed ${seed} --public-site-origin ${SITE_URL}`,
    port: Number(port),
    reuseExistingServer: false,
    // Migrating and enrolling take a few seconds on a cold runner.
    timeout: 60_000,
    // SIGTERM lets the server drop its database before it exits.
    gracefulShutdown: { signal: "SIGTERM" as const, timeout: 15_000 },
  };
};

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
    // Playwright's default is a light system; the specs' colours are Dark's.
    // A Light test asks for it, and the axe helper checks the other theme.
    colorScheme: "dark",
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  projects: PROJECTS,
  // Every run starts its own servers. `port` (not `url`) makes Playwright
  // refuse any listener on the port, HTTP or not, and name the port, instead
  // of testing whatever else is listening there. The CMS servers start only
  // when a CMS project is selected, so the Firefox and WebKit jobs need no
  // CMS build, API build or PostgreSQL.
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
          cmsServer("cms", CMS_URL, "all"),
          cmsServer("cms-empty", CMS_EMPTY_URL, "empty"),
          cmsServer("cms-editor", CMS_EDITOR_URL, "empty"),
        ]
      : []),
  ],
});
