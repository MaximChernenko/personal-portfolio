// Workflow wiring for the change scope (CI performance initiative,
// 2026-12-02) and for the delivery to staging and production (stories 4.1 and
// 19.1). Evaluates every job and step condition in ci.yml with a small
// model of GitHub's expression rules (workflow-expressions.mjs), and runs the `scope` job's shell with a
// fake `node`, to show which checks run for each scope and that a failed,
// missing or unexpected scope runs everything.
//
// The model follows GitHub's documented rules for what ci.yml uses: a job or
// step `if` without a status function is ANDed with `success()`; a needed job
// that failed makes `success()` false; `!cancelled()` is true unless the run
// was cancelled; `==` compares strings case-insensitively and coerces other
// type mixes to numbers; `&&` and `||` return an operand. It is a model, not
// GitHub: the hosted runs remain the evidence that GitHub agrees.
import { execFileSync, spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  condition,
  envString,
  STATUS_FUNCTIONS,
  truthy,
  unwrap,
  value,
} from "./workflow-expressions.mjs";

const ci = parse(
  readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
);

// --- Scenarios ---------------------------------------------------------------

// The delivery (stories 4.1 and 19.1), in order: one image, then two chains
// that must not need each other.
const STAGING_JOBS = [
  "staging-migrate",
  "staging-deploy",
  "deploy-site",
  "staging-smoke",
];
const PRODUCTION_JOBS = [
  "production-release",
  "deploy-site-production",
  "production-smoke",
];
const DELIVERY_JOBS = ["release-image", ...STAGING_JOBS, ...PRODUCTION_JOBS];
// Every job that checks the commit; the image job needs them all.
const CHECK_JOBS = [
  "checks",
  "integration",
  "secret-scan",
  "supply-chain",
  "tokens",
];

/**
 * The context a job that `needs: scope` sees.
 * @param {object} o event, the scope job's result and output, cancellation
 */
function jobContext({
  event = "pull_request",
  result = "success",
  output,
  cancelled = false,
}) {
  const needsOk = result === "success";
  return {
    github: {
      event_name: event,
      sha: "0123abcd",
      event: { pull_request: { number: 42 } },
    },
    needs: {
      scope: {
        result,
        outputs: output === undefined ? {} : { scope: output },
      },
    },
    $status: {
      success: needsOk && !cancelled,
      failure: result === "failure",
      cancelled,
    },
  };
}

const VERDICTS = ["docs-only", "backend", "frontend", "full"];
// Outputs the scope step never writes; each must run everything.
const UNEXPECTED = [
  "",
  "docs",
  "skip",
  "true",
  "false",
  " docs-only",
  "docs-only ",
];

/** Whether a job runs, given its `if` and the context. */
const runs = (jobId, ctx) => condition(ci.jobs[jobId].if, ctx);

/** The names of the steps that run in a job, given the job context. */
function stepsRun(jobId, ctx) {
  const job = ci.jobs[jobId];
  const env = {};
  for (const [key, text] of Object.entries(job.env ?? {})) {
    env[key] = envString(text, ctx);
  }
  const stepCtx = {
    ...ctx,
    env,
    $status: { ...ctx.$status, success: !ctx.$status.cancelled },
  };
  return job.steps
    .filter((step) => condition(step.if, stepCtx))
    .map((s) => s.name);
}

describe("the jobs", () => {
  it("lets the scope job's result reflect its classify step", () => {
    const scope = ci.jobs.scope;
    expect(scope.outputs).toEqual({
      scope: "${{ steps.classify.outputs.scope }}",
    });
    // continue-on-error would let a failed step leave a success result.
    expect(scope["continue-on-error"]).toBeUndefined();
    for (const step of scope.steps) {
      expect(step["continue-on-error"], step.name).toBeUndefined();
    }
  });

  it("are exactly the ones this test classifies (add a new job here)", () => {
    expect(Object.keys(ci.jobs).sort()).toEqual(
      [
        "checks",
        "integration",
        "scope",
        "secret-scan",
        "supply-chain",
        "tokens",
        ...DELIVERY_JOBS,
      ].sort(),
    );
  });

  it("keeps scope, secret scan, supply chain and tokens unconditional", () => {
    for (const jobId of ["scope", "secret-scan", "supply-chain", "tokens"]) {
      expect(ci.jobs[jobId].needs, jobId).toBeUndefined();
      expect(ci.jobs[jobId].if, jobId).toBeUndefined();
      for (const step of ci.jobs[jobId].steps) {
        // tokens:drift and the bundle check run after a failed earlier step.
        if (step.if !== undefined)
          expect(step.if, step.name).toBe("${{ !cancelled() }}");
      }
    }
  });

  it("makes every other job depend on scope, guarded by !cancelled()", () => {
    for (const jobId of ["checks", "integration"]) {
      expect(ci.jobs[jobId].needs, jobId).toBe("scope");
      expect(unwrap(ci.jobs[jobId].if).trim(), jobId).toMatch(
        /^!cancelled\(\)( && |$)/,
      );
    }
    expect(unwrap(ci.jobs.checks.if).trim()).toBe("!cancelled()");
  });
});

describe("job conditions", () => {
  // Which scope verdicts each job may skip on a pull request.
  const SKIPS = {
    checks: [],
    integration: ["docs-only", "frontend"],
  };

  for (const [jobId, skips] of Object.entries(SKIPS)) {
    describe(jobId, () => {
      it("skips exactly its verdicts on a pull request with a successful scope", () => {
        for (const output of VERDICTS) {
          expect(runs(jobId, jobContext({ output })), output).toBe(
            !skips.includes(output),
          );
        }
      });

      it("runs for a missing or unexpected scope output", () => {
        expect(runs(jobId, jobContext({ output: undefined }))).toBe(true);
        for (const output of UNEXPECTED) {
          expect(
            runs(jobId, jobContext({ output })),
            JSON.stringify(output),
          ).toBe(true);
        }
      });

      it("runs when the scope job failed, whatever it wrote", () => {
        for (const output of [...VERDICTS, undefined]) {
          for (const result of ["failure", "skipped"]) {
            expect(
              runs(jobId, jobContext({ result, output })),
              `${result} ${output}`,
            ).toBe(true);
          }
        }
      });

      it("runs on a push to main, whatever scope wrote", () => {
        for (const output of [...VERDICTS, undefined]) {
          expect(
            runs(jobId, jobContext({ event: "push", output })),
            output,
          ).toBe(true);
        }
      });

      it("does not run once the run is cancelled", () => {
        for (const output of [...VERDICTS, undefined]) {
          expect(
            runs(
              jobId,
              jobContext({ result: "cancelled", output, cancelled: true }),
            ),
            output,
          ).toBe(false);
        }
      });
    });
  }

  it("would skip silently without !cancelled() (why the guard is there)", () => {
    // The model's default: a job whose needed job failed does not run.
    expect(
      condition(
        "${{ true }}",
        jobContext({ result: "failure", output: "full" }),
      ),
    ).toBe(false);
  });

  it("treats a case variant of a verdict as that verdict (GitHub compares strings case-insensitively)", () => {
    // So the scope step must write only the four lowercase verdicts; the
    // shell tests below check that it does.
    expect(runs("integration", jobContext({ output: "DOCS-ONLY" }))).toBe(
      false,
    );
  });
});

describe("Checks steps", () => {
  const ALL = ci.jobs.checks.steps.map((s) => s.name);
  const ALWAYS = [
    "Check out",
    "Set up Node.js",
    "Install pnpm",
    "Install dependencies",
    "Check for tracked env files",
    "Check workflow hardening",
    "Format check",
  ];
  const FULL = ALL.filter((name) => name !== "Build (API only)");
  const BACKEND = ALL.filter(
    (name) => !["Build regression", "Build", "Release dry run"].includes(name),
  );

  it("runs format and the always-on checks only for docs-only", () => {
    expect(stepsRun("checks", jobContext({ output: "docs-only" }))).toEqual(
      ALWAYS,
    );
  });

  it("runs every code check, with an API-only build, for backend", () => {
    expect(stepsRun("checks", jobContext({ output: "backend" }))).toEqual(
      BACKEND,
    );
    expect(BACKEND).toEqual(
      expect.arrayContaining(["Lint", "Typecheck", "Test", "Build (API only)"]),
    );
  });

  it("runs everything but the API-only build for frontend, full and any fallback", () => {
    for (const ctx of [
      jobContext({ output: "frontend" }),
      jobContext({ output: "full" }),
      jobContext({ output: undefined }),
      ...UNEXPECTED.map((output) => jobContext({ output })),
      jobContext({ result: "failure", output: "docs-only" }),
      jobContext({ result: "failure", output: "backend" }),
      jobContext({ event: "push", output: "docs-only" }),
    ]) {
      expect(stepsRun("checks", ctx)).toEqual(FULL);
    }
    expect(FULL).toEqual(
      expect.arrayContaining([
        "Build regression",
        "Build",
        "Release dry run",
        "Test",
      ]),
    );
  });
});

describe("Checks step gates", () => {
  // Every gate skips only on an exact "true", so an empty or unexpected flag
  // runs the step; only the API-only build is the reverse (it replaces Build).
  const ctx = (env) => ({
    ...jobContext({}),
    env,
    $status: { success: true, failure: false, cancelled: false },
  });

  it("runs each gated step when its flag is empty or unexpected", () => {
    for (const step of ci.jobs.checks.steps) {
      if (step.if === undefined || step.name === "Build (API only)") continue;
      for (const flag of ["", "false", "garbage", "TRUE ", "1"]) {
        const env = { SKIP_CODE: flag, SKIP_FRONTEND: flag };
        expect(
          condition(step.if, ctx(env)),
          `${step.name} with ${JSON.stringify(flag)}`,
        ).toBe(true);
      }
    }
  });

  it("runs the API-only build only when the full build is skipped", () => {
    const step = ci.jobs.checks.steps.find(
      (s) => s.name === "Build (API only)",
    );
    expect(
      condition(step.if, ctx({ SKIP_CODE: "false", SKIP_FRONTEND: "true" })),
    ).toBe(true);
    for (const flag of ["", "false", "garbage"]) {
      expect(
        condition(step.if, ctx({ SKIP_CODE: "false", SKIP_FRONTEND: flag })),
        flag,
      ).toBe(false);
    }
  });
});

describe("the integration job (PostgreSQL 18 only, AD-3 Decision 2026-12-16)", () => {
  it("has no version matrix and runs on PostgreSQL 18", () => {
    const job = ci.jobs.integration;
    expect(job.strategy).toBeUndefined();
    expect(job.name).toBe("Integration (PostgreSQL 18)");
    expect(job.services.postgres.image).toMatch(/^postgres:18\./);
  });
});

describe("browser and accessibility tests (Owner Decision 2026-12-22, AD-20)", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  const commands = readdirSync(dir).flatMap((file) =>
    Object.values(parse(readFileSync(new URL(file, dir), "utf8")).jobs).flatMap(
      (job) => (job.steps ?? []).map((step) => ({ file, run: step.run ?? "" })),
    ),
  );

  it("run in no workflow", () => {
    expect(commands.length).toBeGreaterThan(20);
    for (const { file, run } of commands) {
      expect(run, file).not.toMatch(/playwright|test:e2e|\baxe\b|--browser/i);
    }
  });

  it("leave the release's link and public-safety gates in CI and in the deployment", () => {
    const verify = commands.filter(({ run }) => run.includes("verify.mjs"));
    expect(verify.map(({ file }) => file).sort()).toEqual([
      "ci.yml",
      "deploy-site.yml",
    ]);
    for (const { file, run } of verify) {
      expect(run, file).toMatch(/verify\.mjs --dir "[^"]+" --static$/m);
    }
  });

  it("keep their local commands", () => {
    const { scripts } = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    );
    expect(scripts["test:e2e"]).toBe(
      "pnpm --filter @portfolio/api build:e2e && playwright test",
    );
    expect(scripts["test:e2e:cross-engine"]).toBe(
      "E2E_ENGINE=firefox playwright test && E2E_ENGINE=webkit playwright test",
    );
  });
});

describe("concurrency", () => {
  const group = (ctx) => value(ci.concurrency.group, ctx);
  const cancel = (ctx) =>
    truthy(value(ci.concurrency["cancel-in-progress"], ctx));

  it("cancels an older run of the same pull request", () => {
    const ctx = jobContext({});
    expect(group(ctx)).toBe("ci-pr-42");
    expect(cancel(ctx)).toBe(true);
  });

  it("gives each push to main its own group and never cancels it", () => {
    const ctx = jobContext({ event: "push" });
    expect(group(ctx)).toBe("ci-push-0123abcd");
    expect(cancel(ctx)).toBe(false);
  });
});

describe("the scope job's shell", () => {
  const step = ci.jobs.scope.steps.find((s) => s.id === "classify");
  const dir = mkdtempSync(path.join(tmpdir(), "ci-scope-step-"));
  const bin = path.join(dir, "bin");
  execFileSync("mkdir", [bin]);
  // A fake `node` that prints FAKE_OUT and exits with FAKE_CODE.
  writeFileSync(
    path.join(bin, "node"),
    '#!/bin/sh\nprintf "%s" "$FAKE_OUT"\nexit "${FAKE_CODE:-0}"\n',
  );
  chmodSync(path.join(bin, "node"), 0o755);
  // A fake `git` whose `diff --quiet` exits with FAKE_GIT_CODE: 0 when the
  // classifier and workflow are unchanged, 1 when changed, 128 on an error.
  writeFileSync(
    path.join(bin, "git"),
    '#!/bin/sh\nexit "${FAKE_GIT_CODE:-0}"\n',
  );
  chmodSync(path.join(bin, "git"), 0o755);
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  /** Runs the step as GitHub does (`bash -e`) and returns what it wrote. */
  function run({ event = "pull_request", out = "", code = 0, gitCode = 0 }) {
    const output = path.join(dir, "output");
    const summary = path.join(dir, "summary");
    writeFileSync(output, "");
    writeFileSync(summary, "");
    execFileSync("bash", ["-e", "-c", step.run], {
      env: {
        PATH: `${bin}:${process.env.PATH}`,
        GITHUB_EVENT_NAME: event,
        GITHUB_OUTPUT: output,
        GITHUB_STEP_SUMMARY: summary,
        FAKE_OUT: out,
        FAKE_CODE: String(code),
        FAKE_GIT_CODE: String(gitCode),
      },
      stdio: "pipe",
    });
    return readFileSync(output, "utf8");
  }

  it("runs everything when the PR changes the classifier or the workflow, or git fails", () => {
    for (const gitCode of [1, 128]) {
      expect(
        run({ out: "docs-only\nreason\n", gitCode }),
        String(gitCode),
      ).toBe("scope=full\n");
    }
  });

  it("passes each known verdict through", () => {
    for (const verdict of VERDICTS) {
      expect(run({ out: `${verdict}\nreason\n` })).toBe(`scope=${verdict}\n`);
    }
  });

  it("writes full for a crash, empty, unknown or case-variant output", () => {
    for (const fake of [
      { out: "docs-only\nreason\n", code: 1 },
      { out: "" },
      { out: "docs\n" },
      { out: "DOCS-ONLY\n" },
      { out: " docs-only\n" },
      { out: "docs-only backend\n" },
      { out: "\ndocs-only\n" },
    ]) {
      expect(run(fake), JSON.stringify(fake)).toBe("scope=full\n");
    }
  });

  it("writes full on a push without running the classifier", () => {
    expect(run({ event: "push", out: "docs-only\n" })).toBe("scope=full\n");
  });
});

const needsOf = (jobId) => [ci.jobs[jobId].needs ?? []].flat();
const stepOf = (jobId, name) => {
  const step = ci.jobs[jobId].steps.find((s) => s.name === name);
  if (!step) throw new Error(`${jobId} has no step ${name}`);
  return step;
};

describe("the delivery (stories 4.1 and 19.1)", () => {
  /**
   * Walks both chains as GitHub would: each check job ends with `checks`
   * (default success), each delivery job runs when its `if` holds given its
   * needed jobs' results and outputs, and then ends with `results[jobId]`
   * (default success) and `outputs[jobId]`. A job that does not run is
   * skipped, which makes `success()` false for the jobs that need it.
   */
  function simulate({
    event = "push",
    ref = "refs/heads/main",
    enabled = "true",
    checks = {},
    results = {},
    outputs = {},
  } = {}) {
    const final = {};
    for (const jobId of CHECK_JOBS) {
      final[jobId] = { result: checks[jobId] ?? "success", outputs: {} };
    }
    for (const jobId of DELIVERY_JOBS) {
      const needs = Object.fromEntries(
        needsOf(jobId).map((id) => [id, final[id]]),
      );
      const ctx = {
        github: { event_name: event, ref, sha: "0123abcd" },
        vars: enabled === null ? {} : { PRODUCTION_ENABLED: enabled },
        needs,
        $status: {
          success: Object.values(needs).every((n) => n.result === "success"),
          failure: Object.values(needs).some((n) => n.result === "failure"),
          cancelled: false,
        },
      };
      final[jobId] = condition(ci.jobs[jobId].if, ctx)
        ? {
            result: results[jobId] ?? "success",
            outputs: { ...CURRENT[jobId], ...outputs[jobId] },
          }
        : { result: "skipped", outputs: {} };
    }
    return Object.fromEntries(
      DELIVERY_JOBS.map((jobId) => [jobId, final[jobId].result]),
    );
  }

  // What each job reports when it ran and found its commit current.
  const CURRENT = {
    "staging-migrate": { current: "true" },
    "staging-deploy": { deployed: "true", url: "https://s.run.app" },
    "production-release": { deployed: "true", url: "https://p.run.app" },
  };
  const all = (jobs, result) =>
    Object.fromEntries(jobs.map((j) => [j, result]));
  const ALL_RUN = all(DELIVERY_JOBS, "success");
  const NONE_RUN = all(DELIVERY_JOBS, "skipped");
  const NO_PRODUCTION = { ...ALL_RUN, ...all(PRODUCTION_JOBS, "skipped") };

  it("builds one image after every check job, and gives it to two chains", () => {
    expect(needsOf("release-image").sort()).toEqual([...CHECK_JOBS].sort());
    expect(needsOf("staging-migrate")).toEqual(["release-image"]);
    expect(needsOf("staging-deploy")).toEqual([
      "release-image",
      "staging-migrate",
    ]);
    expect(needsOf("deploy-site")).toEqual(["staging-deploy"]);
    expect(needsOf("staging-smoke")).toEqual(["staging-deploy", "deploy-site"]);
    expect(needsOf("production-release")).toEqual(["release-image"]);
    expect(needsOf("deploy-site-production")).toEqual(["production-release"]);
    expect(needsOf("production-smoke")).toEqual([
      "production-release",
      "deploy-site-production",
    ]);
  });

  it("runs both chains on a push to main when every check passes", () => {
    expect(simulate()).toEqual(ALL_RUN);
  });

  it("skips production, and nothing else, unless PRODUCTION_ENABLED is true", () => {
    for (const enabled of [null, "", "false", "0", "yes"]) {
      expect(simulate({ enabled }), String(enabled)).toEqual(NO_PRODUCTION);
    }
  });

  it("releases production whatever happens to staging", () => {
    for (const jobId of STAGING_JOBS) {
      for (const result of ["failure", "cancelled", "skipped"]) {
        expect(
          simulate({ results: { [jobId]: result } }),
          `${jobId} ${result}`,
        ).toMatchObject(all(PRODUCTION_JOBS, "success"));
      }
    }
    // Not even indirectly.
    const reaches = (jobId) =>
      needsOf(jobId).flatMap((id) => [id, ...reaches(id)]);
    for (const jobId of PRODUCTION_JOBS) {
      for (const other of STAGING_JOBS) {
        expect(reaches(jobId), jobId).not.toContain(other);
      }
    }
  });

  it("deploys staging whatever happens to production", () => {
    for (const jobId of PRODUCTION_JOBS) {
      expect(
        simulate({ results: { [jobId]: "failure" } }),
        jobId,
      ).toMatchObject(all(STAGING_JOBS, "success"));
    }
  });

  it("never runs on a pull request, on a push to another ref or by a dispatch", () => {
    expect(ci.on).toEqual({ pull_request: null, push: { branches: ["main"] } });
    for (const scenario of [
      { event: "pull_request", ref: "refs/pull/42/merge" },
      { event: "pull_request", ref: "refs/heads/main" },
      { event: "push", ref: "refs/heads/feature" },
      { event: "workflow_dispatch", ref: "refs/heads/main" },
    ]) {
      expect(simulate(scenario), JSON.stringify(scenario)).toEqual(NONE_RUN);
    }
  });

  it("builds nothing when any check job fails, is skipped or is cancelled", () => {
    for (const jobId of CHECK_JOBS) {
      for (const result of ["failure", "skipped", "cancelled"]) {
        expect(
          simulate({ checks: { [jobId]: result } }),
          `${jobId} ${result}`,
        ).toEqual(NONE_RUN);
      }
    }
  });

  it("delivers nothing when the image job fails", () => {
    expect(simulate({ results: { "release-image": "failure" } })).toEqual({
      ...NONE_RUN,
      "release-image": "failure",
    });
  });

  it("stops staging when the migration fails, whatever it reported", () => {
    for (const current of ["true", "false", undefined]) {
      expect(
        simulate({
          enabled: "",
          results: { "staging-migrate": "failure" },
          outputs: { "staging-migrate": { current } },
        }),
        String(current),
      ).toEqual({
        ...NONE_RUN,
        "release-image": "success",
        "staging-migrate": "failure",
      });
    }
  });

  it("stops staging when migrate found the run superseded", () => {
    for (const current of ["false", "", undefined, "TRUE "]) {
      expect(
        simulate({ enabled: "", outputs: { "staging-migrate": { current } } }),
        String(current),
      ).toEqual({
        ...NONE_RUN,
        "release-image": "success",
        "staging-migrate": "success",
      });
    }
  });

  it.each([
    ["staging-deploy", "deploy-site", "staging-smoke"],
    ["production-release", "deploy-site-production", "production-smoke"],
  ])(
    "skips the site and smoke when %s fails or did not deploy",
    (api, site, smoke) => {
      const stopped = { ...ALL_RUN, [site]: "skipped", [smoke]: "skipped" };
      expect(simulate({ results: { [api]: "failure" } })).toEqual({
        ...stopped,
        [api]: "failure",
      });
      for (const deployed of ["false", "", undefined]) {
        expect(simulate({ outputs: { [api]: { deployed } } })).toEqual(stopped);
      }
      // AD-20 order: no smoke after a failed site.
      expect(simulate({ results: { [site]: "failure" } })).toEqual({
        ...ALL_RUN,
        [site]: "failure",
        [smoke]: "skipped",
      });
    },
  );

  it("uses no status function or continue-on-error anywhere", () => {
    const statusCall = new RegExp(`\\b(${STATUS_FUNCTIONS.join("|")})\\s*\\(`);
    for (const jobId of DELIVERY_JOBS) {
      const job = ci.jobs[jobId];
      expect(String(job.if), jobId).not.toMatch(statusCall);
      expect(job["continue-on-error"], jobId).toBeUndefined();
      for (const step of job.steps ?? []) {
        expect(String(step.if ?? ""), `${jobId}: ${step.name}`).not.toMatch(
          statusCall,
        );
        expect(
          step["continue-on-error"],
          `${jobId}: ${step.name}`,
        ).toBeUndefined();
      }
    }
  });

  it("grants id-token: write only to the image, migrate, deploy and release jobs", () => {
    const token = { contents: "read", "id-token": "write" };
    const expected = {
      "release-image": { ...token, deployments: "read" },
      "staging-migrate": token,
      "staging-deploy": token,
      "production-release": token,
      "deploy-site": { contents: "read" },
      "deploy-site-production": { contents: "read" },
    };
    for (const [jobId, job] of Object.entries(ci.jobs)) {
      expect(job.permissions, jobId).toEqual(expected[jobId]);
    }
    expect(ci.permissions).toEqual({ contents: "read" });
  });

  it("puts each API job in its environment, in its own non-cancelling group", () => {
    const environments = {
      "staging-migrate": "staging",
      "staging-deploy": "staging",
      "production-release": {
        name: "production",
        url: "${{ steps.verify.outputs.url }}",
      },
    };
    for (const jobId of DELIVERY_JOBS) {
      const environment = environments[jobId];
      expect(ci.jobs[jobId].environment, jobId).toEqual(environment);
      expect(ci.jobs[jobId].concurrency, jobId).toEqual(
        environment && { group: jobId, "cancel-in-progress": false },
      );
    }
  });

  it.each(["staging-migrate", "staging-deploy", "production-release"])(
    "%s checks the head of main first, and does nothing more once main has moved on",
    (jobId) => {
      const [first, ...rest] = ci.jobs[jobId].steps;
      expect(first.id).toBe("head");
      expect(first.if).toBeUndefined();
      for (const step of rest) {
        expect(step.if, step.name).toBe("steps.head.outputs.current == 'true'");
      }
      const dir = mkdtempSync(path.join(tmpdir(), "ci-head-"));
      try {
        writeFileSync(
          path.join(dir, "gh"),
          '#!/bin/sh\n[ "$2" = "repos/owner/repo/commits/main" ] || exit 1\n[ -n "$FAKE_HEAD" ] || exit 1\necho "$FAKE_HEAD"\n',
        );
        chmodSync(path.join(dir, "gh"), 0o755);
        const check = (head) => {
          writeFileSync(path.join(dir, "output"), "");
          const { status, stdout } = spawnSync(
            "bash",
            ["-e", "-c", first.run],
            {
              env: {
                PATH: `${dir}:${process.env.PATH}`,
                FAKE_HEAD: head,
                GITHUB_OUTPUT: path.join(dir, "output"),
                GITHUB_REPOSITORY: "owner/repo",
                GITHUB_SHA: "aaa",
              },
              encoding: "utf8",
            },
          );
          const output = readFileSync(path.join(dir, "output"), "utf8");
          return { status, stdout, output };
        };
        expect(check("aaa")).toMatchObject({
          status: 0,
          output: "current=true\n",
        });
        const late = check("bbb");
        expect(late).toMatchObject({ status: 0, output: "current=false\n" });
        expect(late.stdout).toContain("::notice title=Superseded::");
        // GitHub does not answer: the job fails and changes nothing.
        expect(check("").status).not.toBe(0);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  );

  it("CI uses Cloud Run only on the API's service, all that gha-deploy may reach (story 11.7)", () => {
    const commands = Object.entries(ci.jobs).flatMap(([jobId, job]) =>
      (job.steps ?? []).flatMap(({ run = "" }) =>
        [...run.matchAll(/\bgcloud ((?:[a-z-]+ )+)(\S+)/g)].map(
          ([, command, target]) => [jobId, command.trim(), target],
        ),
      ),
    );
    // A new command here needs a permission: provision.sh, limit_deploy_access.
    expect(commands).toEqual([
      ...["staging-deploy", "production-release"].flatMap((jobId) => [
        [jobId, "run deploy", '"$CLOUD_RUN_SERVICE"'],
        [jobId, "run services describe", '"$CLOUD_RUN_SERVICE"'],
        // The service's own latest ready revision.
        [jobId, "run revisions describe", '"$revision"'],
      ]),
    ]);
  });

  // The settings of each deployment that differ between the environments.
  const DEPLOYMENTS = [
    ["staging", "staging-deploy", "staging-migrate", "STAGING_URL"],
    [
      "production",
      "production-release",
      "production-release",
      "PRODUCTION_URL",
    ],
  ];

  it.each(DEPLOYMENTS)(
    "deploys the image job's digest to %s and verifies the serving revision runs it",
    (name, deployJob, migrateJob, url) => {
      const deploy = ci.jobs[deployJob];
      for (const jobId of [deployJob, migrateJob]) {
        expect(ci.jobs[jobId].env.IMAGE, jobId).toBe(
          "${{ needs.release-image.outputs.image }}",
        );
      }
      const { run } = stepOf(deployJob, "Deploy by digest");
      for (const flag of [
        '--image "$IMAGE"',
        `--service-account "api-${name}@$GCP_PROJECT_ID.iam.gserviceaccount.com"`,
        "--cpu 1 --memory 1Gi",
        "--min-instances 0 --max-instances 1",
        "--concurrency 80 --timeout 120 --cpu-throttling",
        `--set-secrets "DATABASE_URL=${name}-database-url:latest,BETTER_AUTH_SECRET=${name}-auth-secret:latest,GITHUB_DISPATCH_TOKEN=${name}-github-dispatch-token:latest,SITE_ACCESS_CLIENT_ID=${name}-site-access-client-id:latest,SITE_ACCESS_CLIENT_SECRET=${name}-site-access-client-secret:latest"`,
        `,AUTH_ORIGIN=$${url},PUBLIC_SITE_ORIGIN=$SITE_ORIGIN,DEPLOY_ENVIRONMENT=${name},GITHUB_REPOSITORY=$GITHUB_REPOSITORY,MEDIA_BUCKET=$MEDIA_BUCKET"`,
      ]) {
        expect(run, flag).toContain(flag);
      }
      // Secrets reach the service from Secret Manager only, never as a plain
      // variable or a workflow secret (stories 7.1 and 9.12).
      for (const secret of [
        "BETTER_AUTH_SECRET",
        "GITHUB_DISPATCH_TOKEN",
        "SITE_ACCESS_CLIENT_ID",
        "SITE_ACCESS_CLIENT_SECRET",
      ]) {
        expect(run).not.toMatch(new RegExp(`${secret}=\\$`));
        expect(JSON.stringify(deploy)).not.toContain(`secrets.${secret}`);
      }
      // Variables of the job's environment, checked before the deploy.
      const { run: check } = stepOf(deployJob, "Check the configuration");
      for (const variable of [url, "SITE_ORIGIN", "MEDIA_BUCKET"]) {
        expect(deploy.env[variable]).toBe(`\${{ vars.${variable} }}`);
        expect(check).toContain(` ${variable} `);
      }
      expect(run).not.toContain("allow-unauthenticated");
      const { run: verify } = stepOf(deployJob, "Verify the serving revision");
      expect(verify).toContain('[ "$image" = "$IMAGE" ]');
      expect(verify).toContain(".percent == 100");
      const { run: migrate, env } = stepOf(migrateJob, `Migrate ${name}`);
      expect(env).toEqual({
        MIGRATION_DATABASE_URL: `\${{ secrets.${name.toUpperCase()}_MIGRATION_DATABASE_URL }}`,
      });
      expect(migrate).toContain('"$IMAGE" node dist/adapters/db/migrate.js');
    },
  );

  it("migrates and deploys production as staging, the names apart", () => {
    const script = (jobId, step) =>
      stepOf(jobId, step)
        .run.replaceAll("PRODUCTION", "STAGING")
        .replaceAll("production", "staging");
    for (const step of ["Deploy by digest", "Verify the serving revision"]) {
      expect(script("production-release", step), step).toBe(
        script("staging-deploy", step),
      );
    }
    expect(script("production-release", "Migrate production")).toBe(
      script("staging-migrate", "Migrate staging"),
    );
  });
});

describe("the image check (story 19.1)", () => {
  const { steps } = ci.jobs["release-image"];
  const at = (name) => steps.indexOf(stepOf("release-image", name));

  it("runs the built image before any credential exists, and pushes that image", () => {
    const check = at("Run the image on a throwaway database");
    expect(at("Build the image")).toBeLessThan(check);
    const auth = at("Authenticate to Google Cloud (image push)");
    expect(check).toBeLessThan(auth);
    expect(auth).toBeLessThan(at("Push the image"));
    expect(
      steps.findIndex((s) => String(s.uses).includes("google-github-actions")),
    ).toBe(auth);
    expect(steps[check].if).toBeUndefined();
    expect(steps[check].env).toBeUndefined();
    // The same tag is built, checked and pushed; no later step builds.
    expect(steps[check].run).toContain('tooling/check-image.sh "$TAG"');
    expect(steps[check].run).toContain("-u ACTIONS_ID_TOKEN_REQUEST_TOKEN");
    expect(stepOf("release-image", "Push the image").run).toContain(
      'docker push "$TAG"',
    );
    expect(JSON.stringify(steps).match(/docker build /g)).toHaveLength(1);
  });

  it("uses the real roles, the release's own migration command and the pinned PostgreSQL 18", () => {
    const script = readFileSync(
      new URL("./check-image.sh", import.meta.url),
      "utf8",
    );
    expect(script).toContain(ci.jobs.integration.services.postgres.image);
    expect(script).toContain("neon-roles neon-admin-role neon-backup-role");
    expect(script).toContain('"$IMAGE" node dist/adapters/db/migrate.js');
    expect(script).toContain("staging-smoke.mjs");
    expect(script).toMatch(/^set -euo pipefail$/m);
  });
});

describe("the list of new migrations (story 19.1)", () => {
  const step = stepOf("release-image", "List the migrations new to production");
  const dir = mkdtempSync(path.join(tmpdir(), "ci-migrations-"));
  afterAll(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "apps/api/migrations"), { recursive: true });
  for (const name of ["0001_a.sql", "0002_b.sql", "0003_c.sql"]) {
    writeFileSync(path.join(dir, "apps/api/migrations", name), "");
  }
  // A stand-in gh: $FAKE_GH maps a path to its JSON, read with the real jq.
  writeFileSync(
    path.join(dir, "gh"),
    `#!/bin/sh
body="$(jq -c --arg path "\${2#repos/owner/repo/}" '.[$path]' "$FAKE_GH")"
[ "$body" != null ] || exit 1
printf '%s' "$body" | jq -r "$4"
`,
  );
  chmodSync(path.join(dir, "gh"), 0o755);
  const LIST = "deployments?environment=production&per_page=100";
  const statuses = (id) => `deployments/${id}/statuses?per_page=100`;
  const contents = (sha) => `contents/apps/api/migrations?ref=${sha}`;
  const released = [
    { state: "inactive", environment_url: "https://p.run.app" },
    { state: "success", environment_url: "https://p.run.app" },
  ];
  function list(answers) {
    const summary = path.join(dir, "summary");
    writeFileSync(summary, "");
    writeFileSync(path.join(dir, "gh.json"), JSON.stringify(answers));
    execFileSync("bash", ["-e", "-c", step.run], {
      cwd: dir,
      env: {
        PATH: `${dir}:${process.env.PATH}`,
        FAKE_GH: path.join(dir, "gh.json"),
        GITHUB_REPOSITORY: "owner/repo",
        GITHUB_STEP_SUMMARY: summary,
      },
      stdio: "pipe",
    });
    return readFileSync(summary, "utf8");
  }
  const ALL = "- 0001_a.sql\n- 0002_b.sql\n- 0003_c.sql\n";

  it("names what the last real release did not have, passing over waiting and superseded runs", () => {
    const text = list({
      [LIST]: [
        { id: 9, sha: "waiting" },
        { id: 8, sha: "superseded" },
        { id: 7, sha: "live" },
        { id: 6, sha: "older" },
      ],
      [statuses(9)]: [{ state: "waiting", environment_url: "" }],
      [statuses(8)]: [{ state: "success", environment_url: "" }],
      [statuses(7)]: released,
      [contents("live")]: [{ name: "0001_a.sql" }, { name: "0002_b.sql" }],
    });
    expect(text).toContain("make a backup before you approve");
    expect(text).toContain("`live`");
    expect(text).toMatch(/:\n- 0003_c\.sql\n$/);
  });

  it("says none only when it has compared", () => {
    const names = ["0001_a.sql", "0002_b.sql", "0003_c.sql"];
    const text = list({
      [LIST]: [{ id: 7, sha: "live" }],
      [statuses(7)]: released,
      [contents("live")]: names.map((name) => ({ name })),
    });
    expect(text).toContain("None since the last release (`live`).");
    expect(text).not.toContain("- 0");
  });

  it("lists every migration before the first release", () => {
    const text = list({ [LIST]: [] });
    expect(text).toContain("No production release yet");
    expect(text).toContain(ALL);
  });

  it.each([
    ["the deployments", {}],
    ["a deployment's state", { [LIST]: [{ id: 7, sha: "live" }] }],
    [
      "the released migrations",
      { [LIST]: [{ id: 7, sha: "live" }], [statuses(7)]: released },
    ],
  ])(
    "lists every migration as unknown when GitHub does not give %s",
    (_case, answers) => {
      const text = list(answers);
      expect(text).toContain("**Unknown:");
      expect(text).toContain(ALL);
    },
  );

  it("never stops the delivery to staging, which has no production to compare with", () => {
    expect(step.if).toBe("vars.PRODUCTION_ENABLED == 'true'");
  });
});

describe("the authorization of a production release (story 19.1)", () => {
  const dir = new URL("../.github/workflows/", import.meta.url);
  const workflows = Object.fromEntries(
    readdirSync(dir).map((file) => [
      file,
      parse(readFileSync(new URL(file, dir), "utf8")),
    ]),
  );
  const jobs = Object.entries(workflows).flatMap(([file, { jobs }]) =>
    Object.entries(jobs).map(([jobId, job]) => ({ file, jobId, job })),
  );

  it("exists in one job only: no other job can reach the production environment", () => {
    // The names a job can run in. An expression must end in a fixed suffix,
    // so no input can turn it into `production`.
    const inProduction = jobs.filter(({ job }) => {
      const name = job.environment?.name ?? job.environment;
      if (name === undefined) return false;
      if (!name.includes("${{")) return name === "production";
      expect(name).toMatch(
        /^\$\{\{ inputs\.environment \}\}-site-(build|deploy)$/,
      );
      return false;
    });
    expect(inProduction.map(({ file, jobId }) => [file, jobId])).toEqual([
      ["ci.yml", "production-release"],
    ]);
  });

  it("cannot be started by the CMS's token: only deploy-site can be dispatched", () => {
    const dispatchable = Object.entries(workflows).filter(([, workflow]) =>
      Object.keys(workflow.on).some((event) =>
        ["workflow_dispatch", "repository_dispatch"].includes(event),
      ),
    );
    expect(dispatchable.map(([file]) => file)).toEqual(["deploy-site.yml"]);
    // And what it can start holds neither the API nor the database.
    const text = JSON.stringify(workflows["deploy-site.yml"].jobs);
    expect(text).not.toMatch(
      /MIGRATION_DATABASE_URL|gcloud|google-github-actions|id-token/,
    );
  });

  it("is never given by a workflow", () => {
    for (const { file, jobId, job } of jobs) {
      expect(JSON.stringify(job), `${file} ${jobId}`).not.toMatch(
        /pending_deployments|deployment_protection_rule/,
      );
      expect(job.permissions?.deployments, jobId).not.toBe("write");
      expect(job.permissions?.actions, jobId).toBeUndefined();
    }
  });

  it("covers the migration and the deployment, in this order, in the one job", () => {
    const names = ci.jobs["production-release"].steps.map((s) => s.name);
    expect(names).toEqual([
      "Check that this commit is still the head of main",
      "Check the configuration",
      "Authenticate to Google Cloud (image pull)",
      "Pull the image",
      "Migrate production",
      "Authenticate to Google Cloud (deploy)",
      "Set up gcloud",
      "Deploy by digest",
      "Verify the serving revision",
    ]);
  });

  it("names nothing of staging in a production job", () => {
    for (const jobId of PRODUCTION_JOBS) {
      const text = JSON.stringify(ci.jobs[jobId])
        // The smoke script serves both (its name is older than production).
        .replaceAll("tooling/staging-smoke.mjs", "");
      expect(text, jobId).not.toMatch(/staging/i);
    }
  });

  const DIGEST = "c".repeat(64);
  const OWN = "europe-west3-docker.pkg.dev/prod/portfolio/api";
  const configured = (overrides) =>
    spawnSync(
      "bash",
      ["-e", "-c", stepOf("production-release", "Check the configuration").run],
      {
        env: {
          PATH: process.env.PATH,
          IMAGE: `${OWN}@sha256:${DIGEST}`,
          GCP_PROJECT_ID: "prod",
          GCP_REGION: "europe-west3",
          GCP_AR_REPOSITORY: "portfolio",
          CLOUD_RUN_SERVICE: "portfolio-api-production",
          PRODUCTION_URL: "https://p.run.app",
          SITE_ORIGIN: "https://example.test",
          MEDIA_BUCKET: "media",
          TRUST_PROXY_HOPS: "1",
          EXPORT_CREDENTIAL_SHA256: "d".repeat(64),
          ...overrides,
        },
        encoding: "utf8",
      },
    ).status;

  it("releases only a digest in production's own registry", () => {
    expect(configured({})).toBe(0);
    for (const IMAGE of [
      "",
      `${OWN}:latest`,
      `${OWN}@sha256:${DIGEST}0`,
      `${OWN}@sha256:abc`,
      `europe-west3-docker.pkg.dev/staging/portfolio/api@sha256:${DIGEST}`,
      `europe-west3-docker.pkg.dev/prod/portfolio-backup/backup@sha256:${DIGEST}`,
      `evil.example/${OWN}@sha256:${DIGEST}`,
    ]) {
      expect(configured({ IMAGE }), IMAGE).toBe(1);
    }
  });

  it("refuses a missing setting or a pages.dev address before the migration", () => {
    for (const overrides of [
      { GCP_PROJECT_ID: "" },
      { PRODUCTION_URL: "" },
      { SITE_ORIGIN: "https://x.pages.dev" },
      { SITE_ORIGIN: "http://example.test" },
      { TRUST_PROXY_HOPS: "" },
    ]) {
      expect(configured(overrides), JSON.stringify(overrides)).toBe(1);
    }
  });
});

describe("the image registry (story 19.1)", () => {
  it("comes from variables only, so the switch and the way back change no code", () => {
    const image = ci.jobs["release-image"];
    // No environment: the repository variables decide where the image goes.
    expect(image.environment).toBeUndefined();
    for (const name of [
      "GCP_PROJECT_ID",
      "GCP_REGION",
      "GCP_AR_REPOSITORY",
      "GCP_WIF_PROVIDER",
    ]) {
      expect(image.env[name]).toBe(`\${{ vars.${name} }}`);
    }
    // Staging pulls whatever registry the digest names, as its own account.
    const pull = stepOf("staging-migrate", "Pull the image").run;
    expect(pull).toContain('registry="${IMAGE%%/*}"');
    expect(pull).toContain('docker pull "$IMAGE"');
    for (const jobId of ["staging-migrate", "staging-deploy"]) {
      for (const step of ci.jobs[jobId].steps) {
        if (!String(step.uses).includes("google-github-actions/auth")) continue;
        expect(step.with.service_account).toMatch(
          /^gha-[a-z-]+@\$\{\{ vars\.GCP_PROJECT_ID \}\}\.iam\.gserviceaccount\.com$/,
        );
      }
    }
    expect(JSON.stringify(ci)).not.toMatch(/personal-portfolio-staging/);
  });
});
