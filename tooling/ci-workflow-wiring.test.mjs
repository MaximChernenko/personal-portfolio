// Workflow wiring for the change scope (CI performance initiative,
// 2026-12-02). Evaluates every job and step condition in ci.yml with a small
// model of GitHub's expression rules, and runs the `scope` job's shell with a
// fake `node`, to show which checks run for each scope and that a failed,
// missing or unexpected scope runs everything.
//
// The model follows GitHub's documented rules for what ci.yml uses: a job or
// step `if` without a status function is ANDed with `success()`; a needed job
// that failed makes `success()` false; `!cancelled()` is true unless the run
// was cancelled; `==` compares strings case-insensitively and coerces other
// type mixes to numbers; `&&` and `||` return an operand. It is a model, not
// GitHub: the hosted runs remain the evidence that GitHub agrees.
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { parse } from "yaml";

const ci = parse(
  readFileSync(new URL("../.github/workflows/ci.yml", import.meta.url), "utf8"),
);

// --- A minimal GitHub Actions expression evaluator --------------------------

const STATUS_FUNCTIONS = ["success", "failure", "cancelled", "always"];

function tokenize(text) {
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    const c = text[i];
    if (/\s/.test(c)) {
      i += 1;
    } else if (c === "'") {
      let value = "";
      i += 1;
      for (;;) {
        if (i >= text.length) throw new Error(`unterminated string: ${text}`);
        if (text[i] === "'" && text[i + 1] === "'") {
          value += "'";
          i += 2;
        } else if (text[i] === "'") {
          i += 1;
          break;
        } else {
          value += text[i];
          i += 1;
        }
      }
      tokens.push({ type: "string", value });
    } else if (["==", "!=", "&&", "||"].includes(text.slice(i, i + 2))) {
      tokens.push({ type: "op", value: text.slice(i, i + 2) });
      i += 2;
    } else if ("!(),".includes(c)) {
      tokens.push({ type: "op", value: c });
      i += 1;
    } else {
      const match = /^[A-Za-z_][A-Za-z0-9_.-]*/.exec(text.slice(i));
      if (!match) throw new Error(`unsupported expression syntax: ${text}`);
      tokens.push({ type: "name", value: match[0] });
      i += match[0].length;
    }
  }
  return tokens;
}

function parseExpression(text) {
  const tokens = tokenize(text);
  let at = 0;
  const peek = () => tokens[at];
  const take = (value) => {
    const token = tokens[at];
    if (value !== undefined && token?.value !== value) {
      throw new Error(`expected ${value} in: ${text}`);
    }
    at += 1;
    return token;
  };
  const binary = (next, ops) => () => {
    let node = next();
    while (peek()?.type === "op" && ops.includes(peek().value)) {
      const op = take().value;
      node = { op, left: node, right: next() };
    }
    return node;
  };
  const primary = () => {
    const token = take();
    if (!token) throw new Error(`unexpected end of: ${text}`);
    if (token.value === "(" && token.type === "op") {
      const node = or();
      take(")");
      return node;
    }
    if (token.value === "!" && token.type === "op") {
      return { op: "!", operand: primary() };
    }
    if (token.type === "string") return { literal: token.value };
    if (token.type !== "name") throw new Error(`unexpected ${token.value}`);
    if (token.value === "true") return { literal: true };
    if (token.value === "false") return { literal: false };
    if (token.value === "null") return { literal: null };
    if (peek()?.value === "(") {
      take("(");
      const args = [];
      while (peek()?.value !== ")") {
        args.push(or());
        if (peek()?.value === ",") take(",");
      }
      take(")");
      return { call: token.value, args };
    }
    return { path: token.value.split(".") };
  };
  const equality = binary(primary, ["==", "!="]);
  const and = binary(equality, ["&&"]);
  const or = binary(and, ["||"]);
  const tree = or();
  if (at !== tokens.length) throw new Error(`trailing tokens in: ${text}`);
  return tree;
}

const truthy = (v) =>
  !(v === false || v === 0 || v === "" || v === null || Number.isNaN(v));

function toNumber(v) {
  if (v === null) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "string") return v.trim() === "" ? 0 : Number(v);
  return typeof v === "number" ? v : Number.NaN;
}

function looseEqual(a, b) {
  if (typeof a === "string" && typeof b === "string") {
    return a.toLowerCase() === b.toLowerCase();
  }
  if (typeof a === typeof b && a !== null && b !== null) return a === b;
  if (a === null && b === null) return true;
  const x = toNumber(a);
  const y = toNumber(b);
  return !Number.isNaN(x) && !Number.isNaN(y) && x === y;
}

function evaluate(node, ctx) {
  if ("literal" in node) return node.literal;
  if (node.path) {
    let value = ctx;
    for (const key of node.path) {
      value =
        value !== null && typeof value === "object" ? value[key] : undefined;
      if (value === undefined) return null;
    }
    return value;
  }
  if (node.call) {
    const args = node.args.map((arg) => evaluate(arg, ctx));
    switch (node.call) {
      case "success":
        return ctx.$status.success;
      case "failure":
        return ctx.$status.failure;
      case "cancelled":
        return ctx.$status.cancelled;
      case "always":
        return true;
      case "format":
        return String(args[0]).replace(/\{(\d+)\}/g, (_, n) =>
          String(args[Number(n) + 1] ?? ""),
        );
      default:
        throw new Error(`unsupported function ${node.call}`);
    }
  }
  switch (node.op) {
    case "!":
      return !truthy(evaluate(node.operand, ctx));
    case "&&": {
      const left = evaluate(node.left, ctx);
      return truthy(left) ? evaluate(node.right, ctx) : left;
    }
    case "||": {
      const left = evaluate(node.left, ctx);
      return truthy(left) ? left : evaluate(node.right, ctx);
    }
    case "==":
      return looseEqual(evaluate(node.left, ctx), evaluate(node.right, ctx));
    case "!=":
      return !looseEqual(evaluate(node.left, ctx), evaluate(node.right, ctx));
    default:
      throw new Error(`unsupported operator ${node.op}`);
  }
}

const unwrap = (text) => {
  const match = /^\s*\$\{\{([\s\S]*)\}\}\s*$/.exec(String(text));
  return match ? match[1] : String(text);
};

/** A value written as `${{ expr }}`, evaluated as GitHub would. */
const value = (text, ctx) => evaluate(parseExpression(unwrap(text)), ctx);

/** An `if:`; without a status function GitHub adds `success() &&`. */
function condition(text, ctx) {
  if (text === undefined) return ctx.$status.success;
  const source = unwrap(text);
  const explicit = STATUS_FUNCTIONS.some((name) =>
    new RegExp(`\\b${name}\\s*\\(`).test(source),
  );
  const result = truthy(evaluate(parseExpression(source), ctx));
  return explicit ? result : ctx.$status.success && result;
}

/** An env value: GitHub stores the expression's result as a string; a
 * value without `${{ }}` is a literal. */
const envString = (text, ctx) => {
  if (!/^\s*\$\{\{/.test(String(text))) return String(text);
  const v = value(text, ctx);
  return v === null ? "" : String(v);
};

// --- Scenarios ---------------------------------------------------------------

// The staging delivery chain (story 4.1), in order.
const STAGING_JOBS = [
  "staging-image",
  "staging-migrate",
  "staging-deploy",
  "deploy-site",
  "staging-smoke",
];
// Every job that checks the commit; the image job needs them all.
const CHECK_JOBS = [
  "checks",
  "e2e",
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
        "e2e",
        "integration",
        "scope",
        "secret-scan",
        "supply-chain",
        "tokens",
        ...STAGING_JOBS,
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
    for (const jobId of ["checks", "e2e", "integration"]) {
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
    // Backend runs too: the Chromium job runs the CMS specs on the API
    // (story 8.1); its Firefox and WebKit jobs skip their steps.
    e2e: ["docs-only"],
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
    expect(runs("e2e", jobContext({ output: "DOCS-ONLY" }))).toBe(false);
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
    (name) => !["Build regression", "Build"].includes(name),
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
      expect.arrayContaining(["Build regression", "Build", "Test"]),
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

describe("the e2e job (Chromium only, CI simplification 2026-12-16)", () => {
  const job = ci.jobs.e2e;
  const PG18 = /^postgres:18\.[0-9.]+@sha256:[0-9a-f]{64}$/;

  it("runs Chromium only, with no engine matrix", () => {
    expect(job.strategy).toBeUndefined();
    expect(job.name).toBe("Browser and accessibility (chromium)");
    expect(job.env.E2E_ENGINE).toBe("chromium");
    const install = job.steps.find(
      (s) => s.name === "Install Playwright browser",
    ).run;
    expect(install).toBe(
      "pnpm exec playwright install --with-deps --only-shell chromium",
    );
  });

  it("builds the site, the CMS and the API's test server", () => {
    const build = job.steps.find((s) => s.name === "Build").run;
    expect(build).toContain('--filter "@portfolio/site..."');
    expect(build).toContain('--filter "@portfolio/cms..."');
    expect(build).toContain("pnpm --filter @portfolio/api build:e2e");
  });

  it("starts the integration job's PostgreSQL 18 on loopback with trust auth", () => {
    const image = ci.jobs.integration.services.postgres.image;
    expect(image).toMatch(PG18);
    expect(job.services.postgres.image).toBe(image);
    expect(job.services.postgres.ports).toEqual(["127.0.0.1:5432:5432"]);
    expect(job.services.postgres.env).toEqual({
      POSTGRES_HOST_AUTH_METHOD: "trust",
    });
    expect(job.env.TEST_DATABASE_ADMIN_URL).toBe(
      "postgres://postgres@127.0.0.1:5432/postgres",
    );
  });

  it("runs every step whenever the job runs, backend pull requests included", () => {
    const ALL = job.steps.map((step) => step.name);
    expect(job.steps.at(-1).run).toBe("pnpm test:e2e");
    for (const ctx of [
      jobContext({ output: "backend" }),
      jobContext({ output: "frontend" }),
      jobContext({ output: "full" }),
      jobContext({ output: undefined }),
      jobContext({ event: "push", output: "backend" }),
    ]) {
      expect(stepsRun("e2e", ctx)).toEqual(ALL);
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

describe("the cross-engine workflow (browsers.yml)", () => {
  const browsers = parse(
    readFileSync(
      new URL("../.github/workflows/browsers.yml", import.meta.url),
      "utf8",
    ),
  );
  const job = browsers.jobs.e2e;

  it("runs on request only: dispatch, or a labelled pull request", () => {
    expect(Object.keys(browsers.on).sort()).toEqual(
      ["pull_request", "workflow_dispatch"].sort(),
    );
    expect(browsers.on.pull_request.types).toEqual([
      "labeled",
      "synchronize",
      "reopened",
    ]);
    expect(unwrap(job.if).trim()).toBe(
      "github.event_name == 'workflow_dispatch' || contains(github.event.pull_request.labels.*.name, 'cross-engine')",
    );
  });

  it("covers Firefox and WebKit, the engines ci.yml does not run", () => {
    expect(job.strategy.matrix.engine).toEqual(["firefox", "webkit"]);
    expect(job.strategy["fail-fast"]).toBe(false);
    expect(job.env.E2E_ENGINE).toBe("${{ matrix.engine }}");
    const config = readFileSync(
      new URL("../playwright.config.ts", import.meta.url),
      "utf8",
    );
    const match = /const ENGINES = (\[[^\]]*\]);/.exec(config);
    expect(match).not.toBeNull();
    expect(["chromium", ...job.strategy.matrix.engine]).toEqual(
      JSON.parse(match[1]),
    );
    expect(job.steps.at(-1).run).toBe("pnpm test:e2e");
  });

  it("reads the repository only and deploys nothing", () => {
    expect(browsers.permissions).toEqual({ contents: "read" });
    expect(job.permissions).toBeUndefined();
    expect(job.environment).toBeUndefined();
    expect(JSON.stringify(browsers)).not.toMatch(/secrets\./);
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

describe("the staging delivery chain (story 4.1)", () => {
  const needsOf = (jobId) => [ci.jobs[jobId].needs ?? []].flat();

  /**
   * Walks the chain as GitHub would: each check job ends with `checks`
   * (default success), each staging job runs when its `if` holds given its
   * needed jobs' results and outputs, and then ends with `results[jobId]`
   * (default success) and `outputs[jobId]`. A job that does not run is
   * skipped, which makes `success()` false for the jobs that need it.
   */
  function simulate({
    event = "push",
    ref = "refs/heads/main",
    checks = {},
    results = {},
    outputs = {},
  } = {}) {
    const final = {};
    for (const jobId of CHECK_JOBS) {
      final[jobId] = { result: checks[jobId] ?? "success", outputs: {} };
    }
    for (const jobId of STAGING_JOBS) {
      const needs = Object.fromEntries(
        needsOf(jobId).map((id) => [id, final[id]]),
      );
      const ctx = {
        github: { event_name: event, ref, sha: "0123abcd" },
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
            outputs: outputs[jobId] ?? {},
          }
        : { result: "skipped", outputs: {} };
    }
    return Object.fromEntries(
      STAGING_JOBS.map((jobId) => [jobId, final[jobId].result]),
    );
  }

  // What each job reports when it ran and found its commit current.
  const CURRENT = {
    "staging-migrate": { current: "true" },
    "staging-deploy": { deployed: "true", url: "https://x.run.app" },
  };
  const ALL_RUN = Object.fromEntries(STAGING_JOBS.map((j) => [j, "success"]));
  const NONE_RUN = Object.fromEntries(STAGING_JOBS.map((j) => [j, "skipped"]));

  it("chains image, migrate, deploy, deploy-site and smoke, after every check job", () => {
    expect(needsOf("staging-image").sort()).toEqual([...CHECK_JOBS].sort());
    expect(needsOf("staging-migrate")).toEqual(["staging-image"]);
    expect(needsOf("staging-deploy").sort()).toEqual([
      "staging-image",
      "staging-migrate",
    ]);
    expect(needsOf("deploy-site")).toEqual(["staging-deploy"]);
    expect(needsOf("staging-smoke")).toEqual(["staging-deploy", "deploy-site"]);
  });

  it("runs the whole chain on a push to main when every check passes", () => {
    expect(simulate({ outputs: CURRENT })).toEqual(ALL_RUN);
  });

  it("never runs on a pull request, or on a push to another ref", () => {
    for (const scenario of [
      { event: "pull_request", ref: "refs/pull/42/merge" },
      { event: "pull_request", ref: "refs/heads/main" },
      { event: "push", ref: "refs/heads/feature" },
      { event: "workflow_dispatch", ref: "refs/heads/main" },
    ]) {
      expect(
        simulate({ ...scenario, outputs: CURRENT }),
        JSON.stringify(scenario),
      ).toEqual(NONE_RUN);
    }
  });

  it("builds nothing when any check job fails, is skipped or is cancelled", () => {
    for (const jobId of CHECK_JOBS) {
      for (const result of ["failure", "skipped", "cancelled"]) {
        expect(
          simulate({ checks: { [jobId]: result }, outputs: CURRENT }),
          `${jobId} ${result}`,
        ).toEqual(NONE_RUN);
      }
    }
  });

  it("skips migrate, deploy and smoke when the image job fails", () => {
    expect(
      simulate({ results: { "staging-image": "failure" }, outputs: CURRENT }),
    ).toEqual({ ...NONE_RUN, "staging-image": "failure" });
  });

  it("skips deploy and smoke when the migration fails, whatever it reported", () => {
    for (const current of ["true", "false", undefined]) {
      expect(
        simulate({
          results: { "staging-migrate": "failure" },
          outputs: { ...CURRENT, "staging-migrate": { current } },
        }),
        String(current),
      ).toEqual({
        ...NONE_RUN,
        "staging-image": "success",
        "staging-migrate": "failure",
      });
    }
  });

  it("skips deploy and smoke when migrate found the run superseded", () => {
    for (const current of ["false", "", undefined, "TRUE "]) {
      expect(
        simulate({ outputs: { ...CURRENT, "staging-migrate": { current } } }),
        String(current),
      ).toEqual({
        ...NONE_RUN,
        "staging-image": "success",
        "staging-migrate": "success",
      });
    }
  });

  it("skips deploy-site and smoke when the deploy fails or did not deploy", () => {
    expect(
      simulate({ results: { "staging-deploy": "failure" }, outputs: CURRENT }),
    ).toEqual({
      ...ALL_RUN,
      "staging-deploy": "failure",
      "deploy-site": "skipped",
      "staging-smoke": "skipped",
    });
    expect(
      simulate({
        outputs: { ...CURRENT, "staging-deploy": { deployed: "false" } },
      }),
    ).toEqual({
      ...ALL_RUN,
      "deploy-site": "skipped",
      "staging-smoke": "skipped",
    });
  });

  it("skips smoke when deploy-site fails (AD-20 order)", () => {
    expect(
      simulate({ results: { "deploy-site": "failure" }, outputs: CURRENT }),
    ).toEqual({
      ...ALL_RUN,
      "deploy-site": "failure",
      "staging-smoke": "skipped",
    });
  });

  it("uses no status function or continue-on-error anywhere in the chain", () => {
    const statusCall = new RegExp(`\\b(${STATUS_FUNCTIONS.join("|")})\\s*\\(`);
    for (const jobId of STAGING_JOBS) {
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

  it("grants id-token: write only to the image, migrate and deploy jobs", () => {
    for (const [jobId, job] of Object.entries(ci.jobs)) {
      const expected = [
        "staging-image",
        "staging-migrate",
        "staging-deploy",
      ].includes(jobId)
        ? { contents: "read", "id-token": "write" }
        : jobId === "deploy-site"
          ? { contents: "read" }
          : undefined;
      expect(job.permissions, jobId).toEqual(expected);
    }
    expect(ci.permissions).toEqual({ contents: "read" });
  });

  it("puts only migrate and deploy in the staging environment, each in its own non-cancelling group", () => {
    for (const jobId of STAGING_JOBS) {
      const inEnvironment = ["staging-migrate", "staging-deploy"].includes(
        jobId,
      );
      expect(ci.jobs[jobId].environment, jobId).toBe(
        inEnvironment ? "staging" : undefined,
      );
      expect(ci.jobs[jobId].concurrency, jobId).toEqual(
        inEnvironment
          ? { group: jobId, "cancel-in-progress": false }
          : undefined,
      );
    }
  });

  it("checks the head of main before migrate's and deploy's credentialed steps", () => {
    for (const jobId of ["staging-migrate", "staging-deploy"]) {
      const [first, ...rest] = ci.jobs[jobId].steps;
      expect(first.id, jobId).toBe("head");
      expect(first.run, jobId).toContain(
        '"repos/$GITHUB_REPOSITORY/commits/main"',
      );
      for (const step of rest) {
        expect(step.if, `${jobId}: ${step.name}`).toBe(
          "steps.head.outputs.current == 'true'",
        );
      }
    }
  });

  it("deploys the image job's digest and verifies the serving revision runs it", () => {
    const deploy = ci.jobs["staging-deploy"];
    expect(deploy.env.IMAGE).toBe("${{ needs.staging-image.outputs.image }}");
    expect(ci.jobs["staging-migrate"].env.IMAGE).toBe(
      "${{ needs.staging-image.outputs.image }}",
    );
    const run = deploy.steps.find((s) => s.name === "Deploy by digest").run;
    for (const flag of [
      '--image "$IMAGE"',
      "--cpu 1 --memory 512Mi",
      "--min-instances 0 --max-instances 1",
      "--concurrency 80 --timeout 30 --cpu-throttling",
      '--set-secrets "DATABASE_URL=staging-database-url:latest,BETTER_AUTH_SECRET=staging-auth-secret:latest,GITHUB_DISPATCH_TOKEN=staging-github-dispatch-token:latest,SITE_ACCESS_CLIENT_ID=staging-site-access-client-id:latest,SITE_ACCESS_CLIENT_SECRET=staging-site-access-client-secret:latest"',
      ',AUTH_ORIGIN=$STAGING_URL,PUBLIC_SITE_ORIGIN=$SITE_ORIGIN,GITHUB_REPOSITORY=$GITHUB_REPOSITORY"',
    ]) {
      expect(run, flag).toContain(flag);
    }
    // The auth secret reaches the service from Secret Manager only, never as
    // a plain environment variable or a workflow value (story 7.1).
    expect(run).not.toMatch(/BETTER_AUTH_SECRET=\$/);
    expect(run).not.toContain("secrets.BETTER_AUTH_SECRET");
    // Story 9.12: the dispatch token and the Access pair likewise, from
    // Secret Manager only; no workflow secret or plain value carries them.
    for (const name of [
      "GITHUB_DISPATCH_TOKEN",
      "SITE_ACCESS_CLIENT_ID",
      "SITE_ACCESS_CLIENT_SECRET",
    ]) {
      expect(run).not.toMatch(new RegExp(`${name}=\\$`));
      expect(JSON.stringify(deploy)).not.toContain(`secrets.${name}`);
    }
    expect(deploy.env.STAGING_URL).toBe("${{ vars.STAGING_URL }}");
    // Preview's public origin (story 8.8): a variable of the staging
    // environment, checked before the deploy, never a request header.
    expect(deploy.env.SITE_ORIGIN).toBe("${{ vars.SITE_ORIGIN }}");
    const check = deploy.steps.find(
      (s) => s.name === "Check the configuration",
    ).run;
    expect(check).toContain("STAGING_URL SITE_ORIGIN");
    expect(check).toContain('[[ "$SITE_ORIGIN" =~ ^https://[a-z0-9.-]+$ ]]');
    expect(run).not.toContain("allow-unauthenticated");
    const verify = deploy.steps.find((s) => s.id === "verify").run;
    expect(verify).toContain('[ "$image" = "$IMAGE" ]');
    expect(verify).toContain(".percent == 100");
  });
});
