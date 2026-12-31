// deploy-site wiring (stories 9.15 and 19.1; AD-10, AD-20, AD-22): whose site a
// run deploys and which commit it builds, the job split and the
// credentials each job can reach, the deploy job's no-repository-code shape,
// the step order, the calls from the main pipeline, and the decision steps,
// run as the exact bash scripts the workflow holds.
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { condition } from "./workflow-expressions.mjs";

const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");
const site = parse(read("../.github/workflows/deploy-site.yml"));
const ci = parse(read("../.github/workflows/ci.yml"));
const { build, deploy } = site.jobs;

/** Every `secrets.NAME` a job's text references. */
function secretsOf(job) {
  return [...JSON.stringify(job).matchAll(/secrets\.([A-Z0-9_]+)/g)]
    .map((m) => m[1])
    .filter((name, i, all) => all.indexOf(name) === i)
    .sort();
}

const stepIndex = (job, name) => job.steps.findIndex((s) => s.name === name);

/** Runs a step's own script as GitHub does, with only `env` and PATH. */
const runStep = (job, name, env = {}) =>
  spawnSync(
    "bash",
    [
      "--noprofile",
      "--norc",
      "-eo",
      "pipefail",
      "-c",
      job.steps[stepIndex(job, name)].run,
    ],
    { env: { PATH: process.env.PATH, ...env }, encoding: "utf8" },
  );

/** A folder with one fake command, for the front of PATH. */
function fakeCommand(name, body) {
  const bin = mkdtempSync(join(tmpdir(), `deploy-site-${name}-`));
  writeFileSync(join(bin, name), body);
  chmodSync(join(bin, name), 0o755);
  return bin;
}

describe("deploy-site triggers and serialization", () => {
  it("runs only by dispatch (with the fail_build drill) or as a called workflow", () => {
    expect(Object.keys(site.on).sort()).toEqual([
      "workflow_call",
      "workflow_dispatch",
    ]);
    expect(site.on.workflow_dispatch.inputs).toEqual({
      environment: expect.objectContaining({
        type: "choice",
        options: ["production"],
        // Never by omission.
        required: true,
      }),
      fail_build: expect.objectContaining({ type: "boolean", default: false }),
    });
    expect(site.on.workflow_dispatch.inputs.environment).not.toHaveProperty(
      "default",
    );
    expect(site.on.workflow_call.inputs).toEqual({
      environment: { type: "string", required: true },
    });
  });

  it("does nothing for production until PRODUCTION_ENABLED is true, and nothing for another name", () => {
    const runs = (environment, enabled) =>
      condition(build.if, {
        inputs: { environment },
        vars: enabled === undefined ? {} : { PRODUCTION_ENABLED: enabled },
        $status: { success: true, failure: false, cancelled: false },
      });
    for (const enabled of [undefined, "", "false", "1", "yes"]) {
      expect(runs("production", enabled), String(enabled)).toBe(false);
    }
    expect(runs("production", "true")).toBe(true);
    for (const other of ["", "staging", "preview", "production-site"]) {
      expect(runs(other, "true"), other).toBe(false);
    }
  });

  it("puts every run of an environment in one never-cancelling group with read-only permissions", () => {
    // queue: max keeps up to 100 pending runs FIFO (GitHub, 2026-05-07);
    // it is only valid with cancel-in-progress false.
    expect(site.concurrency).toEqual({
      group: "deploy-site-${{ inputs.environment }}",
      "cancel-in-progress": false,
      queue: "max",
    });
    expect(site.permissions).toEqual({ contents: "read" });
    expect(build.permissions).toEqual({ contents: "read" });
    expect(deploy.permissions).toEqual({ contents: "read" });
  });

  it("has exactly a build and a deploy job, the deploy needing a successful build", () => {
    expect(Object.keys(site.jobs).sort()).toEqual(["build", "deploy"]);
    expect(deploy.needs).toBe("build");
    expect(deploy.if).toBeUndefined();
    for (const job of [build, deploy]) {
      expect(job["continue-on-error"]).toBeUndefined();
      for (const step of job.steps) {
        expect(step["continue-on-error"], step.name).toBeUndefined();
        expect(String(step.if ?? ""), step.name).not.toMatch(
          /\b(always|failure|cancelled|success)\s*\(/,
        );
      }
    }
  });
});

describe("credentials per job (AD-22)", () => {
  it("gives the build job the export credential, denylist and artifact key only", () => {
    expect(build.environment).toBe("${{ inputs.environment }}-site-build");
    expect(secretsOf(build)).toEqual([
      "SITE_ARTIFACT_KEY",
      "SITE_EXPORT_CREDENTIAL",
      "SITE_SCAN_DENYLIST",
    ]);
  });

  it("scans a deployment with the denylist and names its environment, so an empty list is refused", () => {
    const verify = build.steps.filter((step) =>
      String(step.run ?? "").includes("site-release/verify.mjs"),
    );
    expect(verify).toHaveLength(1);
    expect(verify[0].env).toEqual({
      SITE_SCAN_DENYLIST: "${{ secrets.SITE_SCAN_DENYLIST }}",
    });
    expect(build.env.DEPLOY_ENVIRONMENT).toBe("${{ inputs.environment }}");
  });

  it("gives the deploy job host credentials and the artifact key, never the export credential", () => {
    expect(deploy.environment).toBe("${{ inputs.environment }}-site-deploy");
    expect(secretsOf(deploy)).toEqual([
      "CF_ACCESS_CLIENT_ID",
      "CF_ACCESS_CLIENT_SECRET",
      "CLOUDFLARE_API_TOKEN",
      "CLOUDFLARE_PURGE_TOKEN",
      "SITE_ARTIFACT_KEY",
    ]);
  });

  it("passes secrets only to the steps that use them, never job-wide", () => {
    for (const job of [build, deploy]) {
      expect(JSON.stringify(job.env ?? {})).not.toContain("secrets.");
      for (const step of job.steps) {
        expect(String(step.run ?? ""), step.name).not.toContain("secrets.");
      }
    }
  });

  it("puts a credential on no command line: curl reads it from stdin", () => {
    for (const job of [build, deploy]) {
      for (const step of job.steps.filter((s) => s.run)) {
        for (const name of Object.keys(step.env ?? {})) {
          if (!/TOKEN|CREDENTIAL|SECRET|CLIENT_ID|KEY/.test(name)) continue;
          if (name === "GH_TOKEN") continue; // read by gh from its environment
          for (const line of step.run.split("\n")) {
            if (!line.includes(`$${name}`)) continue;
            // A format check, a printf piped into `curl --config -`, or
            // a here-string on gpg's passphrase descriptor.
            expect(line, `${step.name}: ${name}`).toMatch(
              /^\s*\[\[ |printf '[^']*'[^|]*\|\s*$|3<<<"\$[A-Z_]+"( \|)?\s*$/,
            );
          }
        }
      }
    }
  });
});

describe("the build job", () => {
  it("fetches, builds, prepares and verifies before it encrypts and uploads", () => {
    const order = [
      "Check the configuration",
      "Fetch the export",
      "Read the commit to build",
      "Check out that commit",
      "Check the export schema version",
      "Fetch the images",
      "Build the site",
      "Prepare the release",
      "Verify gates (links, images, SEO, public-safety scan)",
      "Forced build failure (drill)",
      "Encrypt the release",
      "Upload the encrypted release",
    ].map((name) => stepIndex(build, name));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(order.at(-1)).toBe(build.steps.length - 1);
  });

  it("uploads only the encrypted file, kept for 1 day", () => {
    const upload = build.steps.at(-1);
    expect(upload.with).toEqual({
      // The deploy job downloads it by the same name.
      name: "site-${{ inputs.environment }}",
      path: "${{ runner.temp }}/site.tar.gpg",
      "retention-days": 1,
      "if-no-files-found": "error",
    });
    const download = deploy.steps.find((s) =>
      String(s.uses).startsWith("actions/download-artifact@"),
    );
    expect(download.with.name).toBe(upload.with.name);
  });

  it("withholds the build output and the export body", () => {
    const fetch = build.steps[stepIndex(build, "Fetch the export")].run;
    expect(fetch).toContain('--output "$export_file"');
    expect(fetch).not.toMatch(/\bcat\b|--verbose|-v\b|--fail-with-body/);
    const site = build.steps[stepIndex(build, "Build the site")].run;
    expect(site).toContain('>"$RUNNER_TEMP/build.log" 2>&1');
  });

  it("fetches the images with the export credential and builds from that folder only (story 15.2)", () => {
    const fetch = build.steps[stepIndex(build, "Fetch the images")];
    // The export route's own credential: no new secret, no bucket access.
    expect(fetch.env).toEqual({
      SITE_EXPORT_CREDENTIAL: "${{ secrets.SITE_EXPORT_CREDENTIAL }}",
    });
    expect(fetch.run).toContain(
      "node tooling/site-release/fetch-media.mjs --export",
    );
    expect(fetch.run).toContain('--url "$SITE_EXPORT_URL"');
    expect(fetch.run).toContain('--dest "$RUNNER_TEMP/media"');
    // Its failure ends the job.
    expect(fetch.run).toContain("exit 1");
    const site = build.steps[stepIndex(build, "Build the site")].run;
    expect(site).toContain('SITE_MEDIA_DIR="$RUNNER_TEMP/media"');
    expect(JSON.stringify(build)).not.toMatch(/googleapis|gcloud|id-token/);
  });

  it("links the footer's Admin link to this environment's CMS: the export's origin (story 8.1 follow-up)", () => {
    const site = build.steps[stepIndex(build, "Build the site")].run;
    expect(site).toContain('SITE_CMS_URL="${SITE_EXPORT_URL%/api/export}/"');
    // The origin it is cut from is the checked SITE_EXPORT_URL of the job.
    expect(build.env.SITE_EXPORT_URL).toBe("${{ vars.SITE_EXPORT_URL }}");
  });

  it("builds for this environment's own origin, checked first (story 18.1, D10)", () => {
    expect(build.env.SITE_ORIGIN).toBe("${{ vars.SITE_ORIGIN }}");
    const site = build.steps[stepIndex(build, "Build the site")].run;
    expect(site).toContain('SITE_ORIGIN="$SITE_ORIGIN"');
    expect(build.steps[0].name).toBe("Check the configuration");
    const check = (job, DEPLOY_ENVIRONMENT, SITE_ORIGIN, extra = {}) =>
      runStep(job, "Check the configuration", {
        GITHUB_OUTPUT: "/dev/null",
        SITE_EXPORT_URL: "https://api.example.test/api/export",
        SITE_INDEXABLE: "",
        CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
        PAGES_PROJECT: "portfolio-site",
        CLOUDFLARE_ZONE_ID: "b".repeat(32),
        DEPLOY_ENVIRONMENT,
        SITE_ORIGIN,
        ...extra,
      }).status;
    for (const job of [build, deploy]) {
      expect(job.env.DEPLOY_ENVIRONMENT).toBe("${{ inputs.environment }}");
      for (const other of ["", "staging", "preview"]) {
        expect(check(job, other, "https://example.test"), other).toBe(1);
      }
      for (const domain of ["https://example.test", "https://a.example.test"]) {
        expect(check(job, "production", domain), domain).toBe(0);
      }
      for (const origin of [
        "",
        "http://example.test",
        "https://example.test/",
        "https://localhost",
        "https://portfolio-site.pages.dev",
      ]) {
        expect(check(job, "production", origin), origin).toBe(1);
      }
    }
    // Production cannot be deployed without its cache purge.
    const noZone = { CLOUDFLARE_ZONE_ID: "" };
    expect(check(deploy, "production", "https://example.test", noZone)).toBe(1);
  });

  it("releases for its own environment, and only the Owner's variable can make production indexable (stories 18.1 G4, 19.1)", () => {
    const release = build.steps[stepIndex(build, "Prepare the release")].run;
    expect(release).toContain('--environment "$DEPLOY_ENVIRONMENT"');
    const passed =
      "${{ inputs.environment == 'production' && vars.SITE_INDEXABLE || '' }}";
    expect(build.env.SITE_INDEXABLE).toBe(passed);
    // The only place that gives it a value, comments apart: no workflow sets
    // one of its own, and the scripts do not know the name.
    const giving = readdirSync(
      new URL("../.github/workflows/", import.meta.url),
    ).flatMap((file) =>
      read(`../.github/workflows/${file}`)
        .split("\n")
        .map((line) => line.trim())
        .filter((line) => /SITE_INDEXABLE["']?\s*[:=]/.test(line))
        .filter((line) => !line.startsWith("#")),
    );
    expect(giving).toEqual([`SITE_INDEXABLE: ${passed}`]);
    for (const file of [
      "./site-release/provision.sh",
      "./staging/provision.sh",
      "./check-image.sh",
      "../Dockerfile",
    ]) {
      expect(read(file), file).not.toContain("SITE_INDEXABLE");
    }
    // The fixture build on its made-up domain is the only one that sets it;
    // the script every deployment builds with does not.
    const { scripts } = JSON.parse(read("../apps/site/package.json"));
    const setting = Object.keys(scripts).filter((name) =>
      scripts[name].includes("SITE_INDEXABLE"),
    );
    expect(setting).toEqual(["build"]);
    expect(scripts.build).toContain("SITE_ORIGIN=https://site.example.test ");
    expect(scripts.build).toContain(
      "SITE_EXPORT_FILE=fixtures/site-export.json ",
    );
  });

  it("tells the deploy job whether the Owner's switch is set, and refuses any other value before anything is built (story 20.2)", () => {
    expect(build.steps[0].name).toBe("Check the configuration");
    const check = (SITE_INDEXABLE) => {
      const output = join(
        mkdtempSync(join(tmpdir(), "deploy-site-output-")),
        "output",
      );
      writeFileSync(output, "");
      const { status, stdout } = runStep(build, "Check the configuration", {
        GITHUB_OUTPUT: output,
        DEPLOY_ENVIRONMENT: "production",
        SITE_ORIGIN: "https://example.test",
        SITE_EXPORT_URL: "https://api.example.test/api/export",
        SITE_INDEXABLE,
      });
      return { status, stdout, output: readFileSync(output, "utf8") };
    };
    expect(check("")).toMatchObject({ status: 0, output: "indexable=false\n" });
    expect(check("true")).toMatchObject({
      status: 0,
      output: "indexable=true\n",
    });
    for (const value of ["false", "True", "1", " "]) {
      const { status, stdout, output } = check(value);
      expect(status, value).toBe(1);
      expect(stdout).toContain('SITE_INDEXABLE must be "true" or absent');
      expect(output).toBe("");
    }
    expect(build.outputs.indexable).toBe(
      "${{ steps.configuration.outputs.indexable }}",
    );
    expect(
      deploy.steps[stepIndex(deploy, "Check the stable origin's exposure")].env,
    ).toEqual({ INDEXABLE: "${{ needs.build.outputs.indexable }}" });
  });

  it("prepares a production release of the fixture only to verify it, in a job that can deploy nothing (story 18.1, Owner 2026-12-24)", () => {
    const holders = Object.values(ci.jobs).filter((job) =>
      JSON.stringify(job).includes("--environment production"),
    );
    expect(holders).toEqual([ci.jobs.checks]);
    const { checks } = ci.jobs;
    expect(secretsOf(checks)).toEqual([]);
    expect(checks.environment).toBeUndefined();
    expect(checks.permissions ?? ci.permissions).toEqual({ contents: "read" });
    expect(JSON.stringify(checks)).not.toMatch(
      /upload-artifact|wrangler|id-token/,
    );
    const { run } = checks.steps[stepIndex(checks, "Release dry run")];
    expect(run.match(/^\s*\w+ .*\.mjs/gm).map((line) => line.trim())).toEqual([
      "node tooling/site-release/release.mjs",
      "node tooling/site-release/verify.mjs",
    ]);
  });

  it("fails the drill only when dispatched with fail_build", () => {
    const drill = build.steps[stepIndex(build, "Forced build failure (drill)")];
    expect(drill.if).toBe("${{ inputs.fail_build == true }}");
  });
});

describe("the deploy job", () => {
  it("checks out only the wrangler lockfile and installs only the locked wrangler", () => {
    const checkouts = deploy.steps.filter((s) =>
      String(s.uses).startsWith("actions/checkout@"),
    );
    expect(checkouts).toHaveLength(1);
    expect(checkouts[0].with).toEqual({
      ref: "${{ needs.build.outputs.commit }}",
      "persist-credentials": false,
      "sparse-checkout-cone-mode": false,
      "sparse-checkout":
        "/.nvmrc\n/tooling/site-release/wrangler/package.json\n/tooling/site-release/wrangler/package-lock.json\n",
    });
    const runs = deploy.steps.map((s) => s.run ?? "").join("\n");
    expect(runs).not.toMatch(/(^|[\s;&|(])(pnpm|npx|yarn|corepack|bun)\s/m);
    expect(runs).not.toMatch(/\bnode\s/);
    expect(runs.match(/\bnpm\s.*/g)).toEqual([
      "npm ci --ignore-scripts --no-audit --no-fund --prefix tooling/site-release/wrangler",
    ]);
  });

  it("pins wrangler exactly, with its whole tree in the lockfile", () => {
    const pkg = JSON.parse(read("./site-release/wrangler/package.json"));
    const lock = JSON.parse(read("./site-release/wrangler/package-lock.json"));
    expect(pkg.dependencies).toEqual({ wrangler: "4.171.0" });
    expect(lock.packages["node_modules/wrangler"].version).toBe("4.171.0");
    expect(lock.packages["node_modules/wrangler"].integrity).toMatch(
      /^sha512-/,
    );
  });

  it("checks Access, the version and ancestry before deploying, then verifies, cleans up and purges", () => {
    const order = [
      "Decrypt the release",
      "Check that Access refuses unauthenticated version.json reads",
      "Read the deployed version",
      "Check that Access refuses the pages.dev address",
      "Compare commits",
      "Refuse a stale release",
      "Deploy to Pages",
      "Read the new deployment",
      "Check that Access refuses the new deployment's URL",
      "Verify the served version",
      "Check the stable origin's exposure",
      "Wait before deleting superseded deployments",
      "Delete superseded deployments",
      "Purge the cache",
      "Check that the domain serves the release unchanged",
      "Record the deployment",
    ].map((name) => stepIndex(deploy, name));
    expect(order.every((i) => i >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it("compares deployed...release, so a descendant release reads `ahead`", () => {
    const run = deploy.steps[stepIndex(deploy, "Compare commits")].run;
    expect(run).toContain(
      '"repos/$GITHUB_REPOSITORY/compare/$DEPLOYED_COMMIT...$ARTIFACT_COMMIT"',
    );
  });

  it("never treats an unreadable project as nothing deployed", () => {
    const run =
      deploy.steps[stepIndex(deploy, "Read the deployed version")].run;
    expect(run).toContain('has("canonical_deployment")');
    // The "none" branch comes only after the success check exits on failure.
    expect(run.indexOf("exit 1")).toBeLessThan(run.indexOf("state=none"));
  });

  it("runs wrangler by path from its own directory, adding nothing to PATH", () => {
    const step = deploy.steps[stepIndex(deploy, "Deploy to Pages")];
    expect(step["working-directory"]).toBe("tooling/site-release/wrangler");
    expect(step.run).toContain("node_modules/.bin/wrangler pages deploy");
    const runs = deploy.steps.map((s) => s.run ?? "").join("\n");
    expect(runs).not.toContain("GITHUB_PATH");
  });

  // The edge can still serve the old deployment after the switch (AD-12).
  it("waits 180 s after the served checks, directly before the deletion", () => {
    const wait = stepIndex(
      deploy,
      "Wait before deleting superseded deployments",
    );
    expect(deploy.steps[wait]).toEqual({
      name: "Wait before deleting superseded deployments",
      run: "sleep 180",
    });
    expect(deploy.steps[wait - 1].name).toBe(
      "Check the stable origin's exposure",
    );
    expect(deploy.steps[wait + 1].name).toBe("Delete superseded deployments");
  });

  it("deletes superseded deployments only while the serving one is unchanged", () => {
    const run =
      deploy.steps[stepIndex(deploy, "Delete superseded deployments")].run;
    expect(run.indexOf("canonical_deployment.id == $id")).toBeLessThan(
      run.indexOf("--request DELETE"),
    );
    expect(run).toContain('[ "${#found[@]}" -eq 0 ] && break');
  });

  it("deploys to the production branch with explicit commit metadata", () => {
    const run = deploy.steps[stepIndex(deploy, "Deploy to Pages")].run;
    for (const flag of [
      '--branch main --commit-hash "$ARTIFACT_COMMIT"',
      '--commit-message "cv=$ARTIFACT_VERSION"',
      '>"$RUNNER_TEMP/wrangler.log" 2>&1',
    ]) {
      expect(run).toContain(flag);
    }
  });
});

describe("the version and ancestry decision (AD-10)", () => {
  const script = deploy.steps.find((s) => s.id === "decide").run;
  const A = "a".repeat(40);
  const B = "b".repeat(40);
  const decide = (env) =>
    spawnSync(
      "bash",
      ["--noprofile", "--norc", "-eo", "pipefail", "-c", script],
      {
        env: {
          PATH: process.env.PATH,
          DEPLOYED_STATE: "known",
          DEPLOYED_VERSION: "5",
          DEPLOYED_COMMIT: A,
          ARTIFACT_VERSION: "5",
          ARTIFACT_COMMIT: A,
          COMPARE_STATUS: "",
          ...env,
        },
        encoding: "utf8",
      },
    );

  it.each([
    [
      "the first deployment",
      { DEPLOYED_STATE: "none", DEPLOYED_VERSION: "", DEPLOYED_COMMIT: "" },
    ],
    ["a rebuild of the same version and commit", {}],
    ["newer content at the same commit", { ARTIFACT_VERSION: "6" }],
    ["a descendant commit", { ARTIFACT_COMMIT: B, COMPARE_STATUS: "ahead" }],
    [
      "newer content at a descendant commit",
      { ARTIFACT_VERSION: "9", ARTIFACT_COMMIT: B, COMPARE_STATUS: "ahead" },
    ],
    [
      "versions compared as numbers",
      { DEPLOYED_VERSION: "9", ARTIFACT_VERSION: "10" },
    ],
  ])("deploys %s", (_case, env) => {
    const result = decide(env);
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it.each([
    ["older content", { ARTIFACT_VERSION: "4" }],
    [
      "older content even at a descendant commit",
      { ARTIFACT_VERSION: "4", ARTIFACT_COMMIT: B, COMPARE_STATUS: "ahead" },
    ],
    [
      "an ancestor commit (a re-run of an older run)",
      { ARTIFACT_COMMIT: B, COMPARE_STATUS: "behind" },
    ],
    ["a diverged commit", { ARTIFACT_COMMIT: B, COMPARE_STATUS: "diverged" }],
    ["unknown ancestry", { ARTIFACT_COMMIT: B, COMPARE_STATUS: "unknown" }],
    ["missing ancestry", { ARTIFACT_COMMIT: B, COMPARE_STATUS: "" }],
    ["an unknown deployed state", { DEPLOYED_STATE: "" }],
    ["an invalid deployed version", { DEPLOYED_VERSION: "five" }],
    ["an invalid release version", { ARTIFACT_VERSION: "-1" }],
    ["an invalid release commit", { ARTIFACT_COMMIT: "abc" }],
  ])("refuses %s", (_case, env) => {
    const result = decide(env);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/^::error title=Refused::/m);
  });
});

describe("the commit a site is built from (AD-10, story 19.1)", () => {
  const A = "a".repeat(40);
  // A stand-in gh: `compare/<commit>...main` answers STUB_STATUS.
  const bin = fakeCommand(
    "gh",
    [
      "#!/usr/bin/env bash",
      'echo "$*" >"$STUB_LOG"',
      '[ "$STUB_STATUS" = fail ] && exit 1',
      'echo "$STUB_STATUS"',
      "",
    ].join("\n"),
  );
  const pin = (exported, status) => {
    writeFileSync(join(bin, "export.json"), exported);
    writeFileSync(join(bin, "output"), "");
    const result = runStep(build, "Read the commit to build", {
      PATH: `${bin}:${process.env.PATH}`,
      RUNNER_TEMP: bin,
      GITHUB_OUTPUT: join(bin, "output"),
      GITHUB_REPOSITORY: "owner/repo",
      // The commit of the run, which must play no part.
      GITHUB_SHA: "b".repeat(40),
      DEPLOY_ENVIRONMENT: "production",
      STUB_LOG: join(bin, "log"),
      STUB_STATUS: status,
    });
    return { ...result, output: readFileSync(join(bin, "output"), "utf8") };
  };

  it.each(["ahead", "identical"])(
    "builds the commit the export names, not the run's, while main is %s",
    (status) => {
      const result = pin(JSON.stringify({ commit: A }), status);
      expect(result.status, result.stdout + result.stderr).toBe(0);
      expect(result.output).toBe(`commit=${A}\n`);
      expect(readFileSync(join(bin, "log"), "utf8")).toContain(
        `repos/owner/repo/compare/${A}...main`,
      );
    },
  );

  it.each(["behind", "diverged", "fail", ""])(
    "refuses a commit that is not on main (%s)",
    (status) => {
      const result = pin(JSON.stringify({ commit: A }), status);
      expect(result.status).toBe(1);
      expect(result.output).toBe("");
      expect(result.stdout).toMatch(/^::error title=Refused::/m);
    },
  );

  it.each([
    ["no commit", "{}"],
    ["a short commit", JSON.stringify({ commit: "abc" })],
    ["a commit with a command", JSON.stringify({ commit: `${A}\n$(id)` })],
    ["a number", JSON.stringify({ commit: 1 })],
    ["no JSON", "<html>private</html>"],
  ])("refuses an export with %s and prints none of it", (_case, exported) => {
    const result = pin(exported, "identical");
    expect(result.status).toBe(1);
    expect(result.output).toBe("");
    expect(result.stdout + result.stderr).not.toContain("private");
  });

  it("checks out, releases and deploys that commit; nothing uses the run's own", () => {
    const checkouts = build.steps.filter((s) =>
      String(s.uses).startsWith("actions/checkout@"),
    );
    expect(checkouts.map((s) => s.with)).toEqual([
      {
        ref: "${{ steps.commit.outputs.commit }}",
        "persist-credentials": false,
      },
    ]);
    expect(build.outputs).toEqual({
      commit: "${{ steps.commit.outputs.commit }}",
      indexable: "${{ steps.configuration.outputs.indexable }}",
    });
    const release = build.steps[stepIndex(build, "Prepare the release")];
    expect(release.env).toEqual({
      RELEASE_COMMIT: "${{ steps.commit.outputs.commit }}",
    });
    expect(release.run).toContain('--commit "$RELEASE_COMMIT"');
    expect(JSON.stringify(site.jobs)).not.toMatch(/GITHUB_SHA|github\.sha/);
  });
});

describe("the access checks (FR-42)", () => {
  // A stand-in curl on PATH: it writes STUB_HEADERS to the --dump-header
  // file and prints "<status> <redirect>" as the --write-out answer.
  const bin = mkdtempSync(join(tmpdir(), "deploy-site-curl-"));
  writeFileSync(
    join(bin, "curl"),
    [
      "#!/usr/bin/env bash",
      'while [ "$#" -gt 0 ]; do',
      '  if [ "$1" = "--dump-header" ]; then printf "%b" "$STUB_HEADERS" >"$2"; shift; fi',
      "  shift",
      "done",
      '[ "$STUB_STATUS" = "fail" ] && exit 7',
      'printf "%s %s\\n" "$STUB_STATUS" "${STUB_LOCATION:--}"',
      "",
    ].join("\n"),
  );
  chmodSync(join(bin, "curl"), 0o755);
  const run = (name, env) =>
    spawnSync(
      "bash",
      [
        "--noprofile",
        "--norc",
        "-eo",
        "pipefail",
        "-c",
        deploy.steps[stepIndex(deploy, name)].run,
      ],
      {
        env: {
          PATH: `${bin}:${process.env.PATH}`,
          RUNNER_TEMP: bin,
          SITE_ORIGIN: "https://site.pages.dev",
          GITHUB_RUN_ID: "1",
          GITHUB_RUN_ATTEMPT: "1",
          STUB_HEADERS: "",
          INDEXABLE: "false",
          ...env,
        },
        encoding: "utf8",
      },
    );
  const login = "https://team.cloudflareaccess.com/cdn-cgi/access/login/x";
  const noindex = "HTTP/2 200\r\nx-robots-tag: noindex, nofollow\r\n\r\n";
  const plain = "HTTP/2 200\r\n\r\n";

  it.each([
    ["public with noindex", { STUB_STATUS: "200", STUB_HEADERS: noindex }],
    [
      "restricted by Access (a redirect to its login)",
      { STUB_STATUS: "302", STUB_LOCATION: login },
    ],
    ["restricted by Access (403)", { STUB_STATUS: "403" }],
    [
      "public without noindex when the switch is set",
      { STUB_STATUS: "200", STUB_HEADERS: plain, INDEXABLE: "true" },
    ],
    [
      "restricted by Access when the switch is set",
      { STUB_STATUS: "403", INDEXABLE: "true" },
    ],
  ])("accepts a stable origin that is %s", (_case, env) => {
    const result = run("Check the stable origin's exposure", env);
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it.each([
    ["public without noindex", { STUB_STATUS: "200", STUB_HEADERS: plain }],
    [
      "public without noindex when the build did not say",
      { STUB_STATUS: "200", STUB_HEADERS: plain, INDEXABLE: "" },
    ],
    [
      "public with noindex when the switch is set",
      { STUB_STATUS: "200", STUB_HEADERS: noindex, INDEXABLE: "true" },
    ],
    [
      "missing when the switch is set",
      { STUB_STATUS: "404", STUB_HEADERS: plain, INDEXABLE: "true" },
    ],
    [
      "redirected elsewhere",
      { STUB_STATUS: "302", STUB_LOCATION: "https://example.com/" },
    ],
    ["missing", { STUB_STATUS: "404", STUB_HEADERS: noindex }],
    ["unreachable", { STUB_STATUS: "fail" }],
  ])("fails a stable origin that is %s", (_case, env) => {
    const result = run("Check the stable origin's exposure", env);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/^::error::/m);
  });

  it.each([
    [
      "a redirect to the Access login",
      { STUB_STATUS: "302", STUB_LOCATION: login },
    ],
    ["403", { STUB_STATUS: "403" }],
  ])("deploys when version.json answers %s", (_case, env) => {
    const result = run(
      "Check that Access refuses unauthenticated version.json reads",
      env,
    );
    expect(result.status, result.stdout + result.stderr).toBe(0);
  });

  it.each([
    ["200 (public)", { STUB_STATUS: "200" }],
    ["404", { STUB_STATUS: "404" }],
    ["an error", { STUB_STATUS: "fail" }],
  ])("deploys nothing when version.json answers %s", (_case, env) => {
    const result = run(
      "Check that Access refuses unauthenticated version.json reads",
      env,
    );
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/^::error::/m);
  });
});

describe("production's own checks (story 19.1)", () => {
  const only = "${{ inputs.environment == 'production' }}";
  const PAGES = "Check that Access refuses the pages.dev address";
  const SAME = "Check that the domain serves the release unchanged";
  // A stand-in curl: STUB_STATUS and STUB_LOCATION, and as the body the
  // release's own file for the path, with STUB_ADDED behind it.
  const bin = fakeCommand(
    "curl",
    [
      "#!/usr/bin/env bash",
      'out=/dev/null url="${@: -1}"',
      'while [ "$#" -gt 0 ]; do [ "$1" = "--output" ] && out="$2"; shift; done',
      'path="${url#https://*/}"; path="${path%%\\?*}"',
      'case "$path" in "" | */) path="${path}index.html" ;; esac',
      '[ "$out" = /dev/null ] || { cat "$RUNNER_TEMP/release/$path"; printf "%s" "$STUB_ADDED"; } >"$out"',
      'printf "%s %s\\n" "$STUB_STATUS" "${STUB_LOCATION:--}"',
      "",
    ].join("\n"),
  );
  writeFileSync(join(bin, "sleep"), "#!/bin/sh\n");
  chmodSync(join(bin, "sleep"), 0o755);
  for (const folder of ["", "en", "uk"]) {
    mkdirSync(join(bin, "release", folder), { recursive: true });
    writeFileSync(join(bin, "release", folder, "index.html"), `p ${folder}`);
  }
  writeFileSync(join(bin, "release/robots.txt"), "User-Agent: *\n");
  const run = (name, env) =>
    runStep(deploy, name, {
      PATH: `${bin}:${process.env.PATH}`,
      RUNNER_TEMP: bin,
      SITE_ORIGIN: "https://example.test",
      SUBDOMAIN: "portfolio-site.pages.dev",
      GITHUB_RUN_ID: "1",
      GITHUB_RUN_ATTEMPT: "1",
      STUB_STATUS: "200",
      STUB_ADDED: "",
      ...env,
    });
  const login = "https://team.cloudflareaccess.com/cdn-cgi/access/login/x";

  it("run on production, and no other step depends on the environment", () => {
    const limited = [...build.steps, ...deploy.steps].filter((s) =>
      String(s.if).includes("inputs.environment"),
    );
    expect(limited.map((s) => [s.name, s.if])).toEqual([
      [PAGES, only],
      [SAME, only],
    ]);
  });

  it.each([
    ["the Access login", { STUB_STATUS: "302", STUB_LOCATION: login }, 0],
    ["403", { STUB_STATUS: "403" }, 0],
    ["the site itself", {}, 1],
    ["a missing page", { STUB_STATUS: "404" }, 1],
    [
      "a redirect elsewhere",
      { STUB_STATUS: "302", STUB_LOCATION: "https://example.test/" },
      1,
    ],
    ["nothing, for the address is unknown", { SUBDOMAIN: "" }, 1],
  ])("a pages.dev address that answers %s", (_case, env, status) => {
    expect(run(PAGES, env).status).toBe(status);
  });

  it("accept a domain that serves the release's own bytes", () => {
    const result = run(SAME, {});
    expect(result.status, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain("serves the release unchanged");
  });

  it.each([
    ["adds a script", { STUB_ADDED: "<script></script>" }],
    ["answers with an error", { STUB_STATUS: "500" }],
  ])("fail when the domain %s, without printing a page", (_case, env) => {
    const result = run(SAME, env);
    expect(result.status).toBe(1);
    expect(result.stdout).toMatch(/^::error::/m);
    expect(result.stdout + result.stderr).not.toContain("<script>");
  });

  it("let a restricted site be deployed, as in a takedown (AD-11)", () => {
    const env = { STUB_STATUS: "302", STUB_LOCATION: login };
    const result = run(SAME, env);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("::notice title=Restricted::");
  });
});

describe("the calls from the main pipeline (AD-20)", () => {
  it.each([
    [
      "production",
      "deploy-site-production",
      "production-release",
      "production-smoke",
    ],
  ])("deploy %s's site after its API, then smoke", (name, id, api, smoke) => {
    const job = ci.jobs[id];
    expect(job.uses).toBe("./.github/workflows/deploy-site.yml");
    expect(job.with).toEqual({ environment: name });
    expect(job.needs).toBe(api);
    expect(job.if).toBe(ci.jobs[smoke].if);
    expect(job.permissions).toEqual({ contents: "read" });
    // Environment secrets reach a called job only when the caller passes
    // them (main run 48627309075 failed without this): every name either job
    // references, passed by name, and declared by the called workflow.
    const used = [
      ...new Set([...secretsOf(build), ...secretsOf(deploy)]),
    ].sort();
    expect(Object.keys(job.secrets).sort()).toEqual(used);
    for (const name of used) {
      expect(job.secrets[name]).toBe(`\${{ secrets.${name} }}`);
    }
    expect(Object.keys(site.on.workflow_call.secrets).sort()).toEqual(used);
    expect(job.environment).toBeUndefined();
    expect(ci.jobs[smoke].needs).toEqual([api, id]);
  });

  it("uses a group that differs from the caller's, so a called run cannot deadlock", () => {
    expect(ci.concurrency.group).not.toContain("deploy-site");
  });
});
