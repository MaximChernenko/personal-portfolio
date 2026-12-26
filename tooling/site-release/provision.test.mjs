// The site's provisioning for both environments (stories 9.15 and 19.1): runs
// provision.sh against stand-ins for Cloudflare and GitHub
// (../testing/fake-providers.mjs), and checks what it leaves
// behind. That Cloudflare itself behaves so is checked on the real zone
// (docs/staging-checklist.md) and by deploy-site on every run.
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  installCommands,
  runScript,
  startProviders,
} from "../testing/fake-providers.mjs";

const SCRIPT = fileURLToPath(new URL("./provision.sh", import.meta.url));
const ZONE = "f".repeat(32);
const DOMAIN = "example.test";

let dir;
let providers;
beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "pf-site-provision-"));
  mkdirSync(path.join(dir, "bin"));
  installCommands(path.join(dir, "bin"), ["gh", "curl"]);
  // Secret Manager: takes what it is given and records the name.
  writeFileSync(
    path.join(dir, "bin/gcloud"),
    '#!/bin/sh\necho "$*" >>"$GCLOUD_LOG"\ncase "$*" in *"versions add"*) cat >/dev/null ;; esac\n',
  );
  chmodSync(path.join(dir, "bin/gcloud"), 0o755);
  providers = await startProviders();
});
afterAll(async () => {
  await providers.close();
  rmSync(dir, { recursive: true, force: true });
});

/** A Cloudflare account as a new domain leaves it, defaults included. */
let worlds = 0;
function start(cloudflare = {}, github = {}) {
  const world = providers.world({
    github,
    cloudflare: {
      zones: [{ id: ZONE, name: DOMAIN, status: "active" }],
      domains: [],
      domainStatus: "active",
      tokens: [],
      apps: [],
      records: [],
      rum: [],
      stuck: [],
      settings: { email_obfuscation: "on", browser_cache_ttl: 14400 },
      bots: { fight_mode: true, enable_js: true, is_robots_txt_managed: false },
      ...cloudflare,
    },
  });
  world.gcloud = path.join(dir, `gcloud-${(worlds += 1)}`);
  writeFileSync(world.gcloud, "");
  return world;
}

const provision = (world, environment, step, env = {}) =>
  runScript(SCRIPT, [step], {
    PATH: `${path.join(dir, "bin")}:${process.env.PATH}`,
    FAKE_URL: world.url,
    GCLOUD_LOG: world.gcloud,
    ...(environment === undefined
      ? {}
      : { PROVISION_ENVIRONMENT: environment }),
    // Never the developer's own file.
    PROVISION_ENV_FILE: path.join(dir, "none"),
    CLOUDFLARE_PROVISION_TOKEN: "provisioning-token",
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    ACCESS_OWNER_EMAIL: "owner@example.org",
    GITHUB_REPOSITORY: "owner/repo",
    GCP_PROJECT_ID: "p",
    ...(environment === "production" ? { SITE_DOMAIN: DOMAIN } : {}),
    ...env,
  });

/** The purge token as a first run stored it: it is typed at a terminal. */
const STORED = {
  secrets: { "production-site-deploy": { CLOUDFLARE_PURGE_TOKEN: "x" } },
};
const covered = (world, name) =>
  world.cloudflare.apps
    .find((app) => app.name === name)
    .destinations.map(({ uri }) => uri);

describe.concurrent("the environment", () => {
  it.each([undefined, "", "prod"])("has no default (%j)", async (name) => {
    const world = start();
    expect((await provision(world, name, "cloudflare")).status).toBe(2);
    expect(world.calls).toEqual([]);
  });

  it.each([
    ["production", "portfolio-site-staging"],
    ["staging", "portfolio-site-production"],
  ])(
    "%s refuses the project %s, and changes nothing",
    async (name, project) => {
      const world = start({}, STORED);
      const { status, stderr } = await provision(world, name, "cloudflare", {
        PAGES_PROJECT: project,
      });
      expect(status).toBe(1);
      expect(stderr).toContain("PAGES_PROJECT");
      expect(world.calls).toEqual([]);
    },
  );

  it("gives each its own GitHub environments, address and credential", async () => {
    for (const name of ["staging", "production"]) {
      const url = `${name.toUpperCase()}_URL`;
      const world = start(
        {},
        { variables: { [name]: { [url]: "https://api.run.app" } } },
      );
      const { status, output } = await provision(world, name, "github");
      expect(status, output).toBe(0);
      const { environments, variables, secrets } = world.github;
      expect(Object.keys(environments)).toEqual([
        `${name}-site-build`,
        `${name}-site-deploy`,
      ]);
      for (const environment of Object.values(environments)) {
        // main only, and no approval: a Publish uses them.
        expect(environment.branches).toEqual(["main"]);
        expect(environment.protection_rules).toEqual([]);
      }
      expect(variables[`${name}-site-build`].SITE_EXPORT_URL).toBe(
        "https://api.run.app/api/export",
      );
      expect(variables[name].EXPORT_CREDENTIAL_SHA256).toMatch(
        /^[0-9a-f]{64}$/,
      );
      expect(Object.keys(secrets).sort()).toEqual([
        `${name}-site-build`,
        `${name}-site-deploy`,
      ]);
    }
  });
});

describe.concurrent("staging", () => {
  it("keeps its access model, and no zone is touched", async () => {
    const world = start();
    const { status, output } = await provision(world, "staging", "cloudflare");
    expect(status, output).toBe(0);
    const host = "portfolio-site-staging.pages.dev";
    expect(covered(world, "portfolio-site-staging")).toEqual([`*.${host}`]);
    expect(covered(world, "portfolio-site-staging-version")).toEqual([
      `${host}/version.json`,
    ]);
    expect(world.calls.join("\n")).not.toMatch(/\/zones|\/domains|\/rum/);
    const { variables } = world.github;
    for (const name of [
      "staging",
      "staging-site-build",
      "staging-site-deploy",
    ]) {
      expect(variables[name].SITE_ORIGIN).toBe(`https://${host}`);
    }
    expect(variables["staging-site-deploy"].CLOUDFLARE_ZONE_ID).toBeUndefined();
    expect(readFileSync(world.gcloud, "utf8")).not.toContain("production");
  });
});

describe.concurrent("production (story 19.1)", () => {
  const PAGES = "portfolio-site-production.pages.dev";

  it("makes the domain the one public address, and Cloudflare leave its pages alone", async () => {
    const world = start({}, STORED);
    const { status, output } = await provision(
      world,
      "production",
      "cloudflare",
    );
    expect(status, output).toBe(0);
    const { settings, bots, records, redirects, domains } = world.cloudflare;
    expect(covered(world, "portfolio-site-production")).toEqual([
      `*.${PAGES}`,
      PAGES,
    ]);
    expect(covered(world, "portfolio-site-production-version")).toEqual([
      `${DOMAIN}/version.json`,
    ]);
    expect(domains).toEqual([{ name: DOMAIN, status: "active" }]);
    expect(settings).toEqual({
      email_obfuscation: "off",
      rocket_loader: "off",
      automatic_https_rewrites: "off",
      always_online: "off",
      browser_cache_ttl: 0,
      always_use_https: "on",
      min_tls_version: "1.2",
      ssl: "strict",
    });
    expect(bots).toMatchObject({ fight_mode: false, enable_js: false });
    expect(
      records.map(({ type, name, content, proxied }) => [
        type,
        name,
        content,
        proxied,
      ]),
    ).toEqual([
      ["CNAME", DOMAIN, PAGES, true],
      ["CNAME", `www.${DOMAIN}`, DOMAIN, true],
      ["TXT", DOMAIN, '"v=spf1 -all"', false],
      [
        "TXT",
        `_dmarc.${DOMAIN}`,
        '"v=DMARC1; p=reject; sp=reject; adkim=s; aspf=s"',
        false,
      ],
    ]);
    expect(redirects.rules).toHaveLength(1);
    expect(redirects.rules[0]).toMatchObject({
      expression: `(http.host eq "www.${DOMAIN}")`,
      action_parameters: {
        from_value: {
          status_code: 301,
          target_url: {
            expression: `concat("https://${DOMAIN}", http.request.uri.path)`,
          },
        },
      },
    });
    const { variables } = world.github;
    expect(variables["production-site-deploy"]).toMatchObject({
      CLOUDFLARE_ZONE_ID: ZONE,
      PAGES_PROJECT: "portfolio-site-production",
      SITE_ORIGIN: `https://${DOMAIN}`,
    });
    for (const name of ["production", "production-site-build"]) {
      expect(variables[name].SITE_ORIGIN).toBe(`https://${DOMAIN}`);
    }
    // Nothing of staging, and no word on search engines.
    const all =
      world.calls.join("\n") +
      readFileSync(world.gcloud, "utf8") +
      JSON.stringify(world.github);
    expect(all).not.toMatch(/staging|INDEXABLE/i);
  });

  it("covers the pages.dev address with Access before the domain exists", async () => {
    const world = start({}, STORED);
    await provision(world, "production", "cloudflare");
    const calls = world.calls;
    const first = (text) => calls.findIndex((line) => line.includes(text));
    expect(first("/access/apps {")).toBeGreaterThan(0);
    expect(first("/access/apps {")).toBeLessThan(first("/domains {"));
  });

  it("can be repeated without adding anything", async () => {
    const world = start({}, STORED);
    await provision(world, "production", "cloudflare");
    const before = structuredClone(world.cloudflare);
    const { status, output } = await provision(
      world,
      "production",
      "cloudflare",
    );
    expect(status, output).toBe(0);
    expect(world.cloudflare).toEqual(before);
  });

  it.each([
    [
      "a setting that did not change",
      { stuck: ["email_obfuscation"] },
      "zone setting email_obfuscation",
    ],
    [
      "a setting Cloudflare refuses",
      { refuse: "PATCH /zones/" + ZONE + "/settings/ssl" },
      "zone setting ssl",
    ],
    [
      "bot scripts that stay on",
      { refuse: "PUT /zones/" + ZONE + "/bot_management" },
      "Bot Fight Mode",
    ],
    [
      "automatic analytics",
      { rum: [{ ruleset: { zone_tag: ZONE }, auto_install: true }] },
      "Web Analytics",
    ],
    ["a domain that is not active yet", { domainStatus: "pending" }, "pending"],
    [
      "a record somebody else made",
      {
        records: [
          { type: "CNAME", name: DOMAIN, content: "other.test", proxied: true },
        ],
      },
      "other.test",
    ],
    [
      "redirects somebody else made",
      { redirects: { rules: [{ description: "mine" }] } },
      "other redirects",
    ],
  ])(
    "does not say Done with %s, and names it",
    async (_case, cloudflare, text) => {
      const world = start(cloudflare, STORED);
      const { status, stderr } = await provision(
        world,
        "production",
        "cloudflare",
      );
      expect(status).toBe(1);
      expect(stderr).toContain("Not finished:");
      expect(stderr).toContain(text);
      if (cloudflare.records) {
        expect(world.cloudflare.records[0]).toEqual(cloudflare.records[0]);
      }
      if (cloudflare.redirects) {
        expect(world.cloudflare.redirects).toEqual(cloudflare.redirects);
      }
    },
  );

  it.each([
    ["no domain", { SITE_DOMAIN: "" }, {}],
    ["a pages.dev address", { SITE_DOMAIN: "x.pages.dev" }, {}],
    ["www", { SITE_DOMAIN: `www.${DOMAIN}` }, {}],
    ["a domain that is not in the account", {}, { zones: [] }],
    [
      "a zone that is not active",
      {},
      { zones: [{ id: ZONE, name: DOMAIN, status: "pending" }] },
    ],
  ])("stops before any change with %s", async (_case, env, cloudflare) => {
    const world = start(cloudflare, STORED);
    expect(
      (await provision(world, "production", "cloudflare", env)).status,
    ).toBe(1);
    expect(world.calls.join("\n")).not.toMatch(/^(POST|PUT|PATCH|DELETE)/m);
  });

  it("fails when another application covers the domain", async () => {
    const other = {
      id: "9",
      name: "other",
      destinations: [{ uri: DOMAIN }],
      policies: [],
    };
    const world = start({ apps: [other] }, STORED);
    const { status, stderr } = await provision(
      world,
      "production",
      "cloudflare",
    );
    expect(status).toBe(1);
    expect(stderr).toContain("do not match the access model");
  });

  it("takes the purge token from a terminal only", async () => {
    const world = start();
    const { status, stderr } = await provision(
      world,
      "production",
      "cloudflare",
    );
    expect(status).toBe(1);
    expect(stderr).toContain("read from a terminal only");
  });
});
