import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RULES, checkWorkflow, checkWorkflowDir } from "./check-workflows.mjs";

const SHA = "3d3c42e5aac5ba805825da76410c181273ba90b1";

// A workflow that passes every rule; each test changes one thing.
function workflow({
  on = "on:\n  pull_request:\n  push:\n    branches: [main]",
  env = 'NEXT_TELEMETRY_DISABLED: "1"',
  steps = `- uses: actions/checkout@${SHA} # v7.0.1`,
} = {}) {
  return [
    "name: CI",
    on,
    "permissions:",
    "  contents: read",
    ...(env === null ? [] : ["env:", `  ${env}`]),
    "jobs:",
    "  checks:",
    "    runs-on: ubuntu-24.04",
    "    steps:",
    ...steps.split("\n").map((line) => `      ${line}`),
  ].join("\n");
}

const rules = (text) => checkWorkflow(text).map((v) => v.rule);

describe("checkWorkflow", () => {
  it("accepts a hardened workflow", () => {
    expect(checkWorkflow(workflow())).toEqual([]);
  });

  it("accepts local actions and setup-node dependency caches", () => {
    const steps = [
      "- uses: ./.github/actions/local",
      `- uses: actions/setup-node@${SHA}`,
      "  with:",
      "    cache: pnpm",
    ].join("\n");
    expect(checkWorkflow(workflow({ steps }))).toEqual([]);
  });

  it("rejects an action pinned by tag", () => {
    const violations = checkWorkflow(
      workflow({ steps: "- uses: actions/checkout@v6" }),
    );
    expect(violations).toEqual([
      {
        rule: RULES.unpinnedAction,
        detail: 'actions/checkout@v6 in job "checks"',
      },
    ]);
  });

  it("rejects an action pinned by a short SHA", () => {
    expect(
      rules(workflow({ steps: "- uses: actions/checkout@3d3c42e" })),
    ).toEqual([RULES.unpinnedAction]);
  });

  it("rejects an unpinned reusable workflow", () => {
    const text = [
      "on: pull_request",
      "env:",
      "  NEXT_TELEMETRY_DISABLED: 1",
      "jobs:",
      "  call:",
      "    uses: someone/repo/.github/workflows/x.yml@main",
    ].join("\n");
    expect(rules(text)).toEqual([RULES.unpinnedAction]);
  });

  it("rejects a Docker action without a digest", () => {
    expect(rules(workflow({ steps: "- uses: docker://alpine:3" }))).toEqual([
      RULES.unpinnedAction,
    ]);
  });

  it.each([
    ["map", "on:\n  pull_request_target:\n    types: [opened]"],
    ["list", "on: [pull_request, pull_request_target]"],
    ["string", "on: pull_request_target"],
  ])("rejects pull_request_target (%s form)", (_form, on) => {
    expect(rules(workflow({ on }))).toEqual([RULES.pullRequestTarget]);
  });

  it("rejects a plain actions/upload-artifact even when pinned", () => {
    const violations = checkWorkflow(
      workflow({ steps: `- uses: actions/upload-artifact@${SHA}` }),
    );
    expect(violations.map((v) => v.rule)).toEqual([RULES.uploadArtifact]);
    expect(violations[0].detail).toContain("actions/upload-artifact@");
  });

  it("allows only one encrypted .gpg file kept for 1 day (story 9.15)", () => {
    const upload = (...lines) =>
      rules(
        workflow({
          steps: [
            `- uses: actions/upload-artifact@${SHA}`,
            "  with:",
            ...lines.map((line) => `    ${line}`),
          ].join("\n"),
        }),
      );
    expect(
      upload("path: ${{ runner.temp }}/site.tar.gpg", "retention-days: 1"),
    ).toEqual([]);
    for (const lines of [
      ["path: ${{ runner.temp }}/site.tar.gpg", "retention-days: 2"],
      ["path: ${{ runner.temp }}/site.tar.gpg"],
      ["path: apps/site/out", "retention-days: 1"],
      ["path: out/*.gpg", "retention-days: 1"],
      ["path: |", "  a.gpg", "  b", "retention-days: 1"],
    ]) {
      expect(upload(...lines), lines.join(" ")).toEqual([RULES.uploadArtifact]);
    }
  });

  it.each(["actions/cache", "actions/cache/save", "actions/cache/restore"])(
    "rejects %s even when pinned",
    (action) => {
      expect(rules(workflow({ steps: `- uses: ${action}@${SHA}` }))).toEqual([
        RULES.cache,
      ]);
    },
  );

  it("rejects a setup-node cache other than npm or pnpm", () => {
    const steps = [
      `- uses: actions/setup-node@${SHA}`,
      "  with:",
      "    cache: yarn",
    ].join("\n");
    const violations = checkWorkflow(workflow({ steps }));
    expect(violations.map((v) => v.rule)).toEqual([RULES.cache]);
    expect(violations[0].detail).toContain("cache: yarn");
  });

  it("rejects a workflow without workflow-level env", () => {
    expect(rules(workflow({ env: null }))).toEqual([RULES.telemetry]);
  });

  it("rejects NEXT_TELEMETRY_DISABLED set to something other than 1", () => {
    expect(rules(workflow({ env: 'NEXT_TELEMETRY_DISABLED: "0"' }))).toEqual([
      RULES.telemetry,
    ]);
  });

  it("accepts NEXT_TELEMETRY_DISABLED written as a number", () => {
    expect(rules(workflow({ env: "NEXT_TELEMETRY_DISABLED: 1" }))).toEqual([]);
  });

  it("reports invalid YAML", () => {
    expect(rules("on: [unclosed")).toEqual(["invalid-yaml"]);
  });
});

describe("checkWorkflowDir", () => {
  let dir;

  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  it("prints `<file>: <rule>` for each violation in each workflow file", () => {
    dir = mkdtempSync(path.join(tmpdir(), "check-workflows-"));
    const workflows = path.join(dir, ".github", "workflows");
    mkdirSync(workflows, { recursive: true });
    writeFileSync(path.join(workflows, "ok.yml"), workflow());
    writeFileSync(
      path.join(workflows, "bad.yaml"),
      workflow({ env: null, steps: "- uses: actions/checkout@v6" }),
    );
    writeFileSync(path.join(workflows, "notes.txt"), "not a workflow");

    expect(checkWorkflowDir(workflows, dir)).toEqual([
      ".github/workflows/bad.yaml: next-telemetry-not-disabled (workflow-level env NEXT_TELEMETRY_DISABLED must be 1)",
      '.github/workflows/bad.yaml: action-not-pinned-to-commit-sha (actions/checkout@v6 in job "checks")',
    ]);
  });

  it("passes when there is no workflow directory", () => {
    dir = mkdtempSync(path.join(tmpdir(), "check-workflows-"));
    expect(checkWorkflowDir(path.join(dir, "missing"), dir)).toEqual([]);
  });
});

describe("cloud-credential rules (story 4.1)", () => {
  const AUTH = `google-github-actions/auth@${SHA}`;
  const CHECKOUT = `actions/checkout@${SHA}`;

  // One job; `head` holds its keys, `steps` its steps, one YAML line each.
  function job({ head = [], steps = [], permissions = "" } = {}) {
    return [
      "on:\n  push:\n    branches: [main]",
      "permissions:",
      "  contents: read",
      permissions,
      "env:",
      '  NEXT_TELEMETRY_DISABLED: "1"',
      "jobs:",
      "  deploy:",
      "    runs-on: ubuntu-24.04",
      ...head.map((line) => `    ${line}`),
      "    steps:",
      ...steps.map((line) => `      ${line}`),
    ].join("\n");
  }
  const ID_TOKEN = ["permissions:", "  contents: read", "  id-token: write"];

  it("accepts a build job that checks out and builds before authenticating", () => {
    const text = job({
      head: ID_TOKEN,
      steps: [
        `- uses: ${CHECKOUT}`,
        "- run: docker build -t x .",
        `- uses: ${AUTH}`,
        "- run: docker push x",
      ],
    });
    expect(checkWorkflow(text)).toEqual([]);
  });

  it("accepts an environment job that runs an image after authenticating", () => {
    const text = job({
      head: ["environment: staging", ...ID_TOKEN],
      steps: [
        `- uses: ${AUTH}`,
        "- run: docker pull x && docker run --rm x node dist/migrate.js",
      ],
    });
    expect(checkWorkflow(text)).toEqual([]);
  });

  it("rejects id-token: write at the workflow level", () => {
    expect(rules(job({ permissions: "  id-token: write" }))).toEqual([
      RULES.idTokenWorkflowLevel,
    ]);
  });

  it("rejects write-all at the workflow level", () => {
    const text = job().replace(
      "permissions:\n  contents: read",
      "permissions: write-all",
    );
    expect(rules(text)).toEqual([RULES.idTokenWorkflowLevel]);
  });

  it("rejects a checkout after the cloud credential", () => {
    const violations = checkWorkflow(
      job({
        head: ID_TOKEN,
        steps: [
          `- uses: ${AUTH}`,
          `- name: Late checkout`,
          `  uses: ${CHECKOUT}`,
        ],
      }),
    );
    expect(violations).toEqual([
      {
        rule: RULES.checkoutAfterCredential,
        detail: 'step "Late checkout" in job "deploy"',
      },
    ]);
  });

  it.each([
    "pnpm install --frozen-lockfile",
    "npm ci",
    "npx something",
    "yarn",
    "corepack enable",
    "cd app && pnpm build",
    "docker build -t x .",
    "docker buildx build .",
  ])("rejects `%s` after the cloud credential", (command) => {
    expect(
      rules(
        job({
          head: ID_TOKEN,
          steps: [`- uses: ${AUTH}`, `- run: ${command}`],
        }),
      ),
    ).toEqual([RULES.codeAfterCredential]);
  });

  it("does not flag words that merely contain a package manager's name", () => {
    expect(
      rules(
        job({
          head: ID_TOKEN,
          steps: [`- uses: ${AUTH}`, "- run: echo pnpm-free; ls snpm/"],
        }),
      ),
    ).toEqual([]);
  });

  it("rejects any checkout in an environment job that can get a cloud credential", () => {
    expect(
      rules(
        job({
          head: ["environment: staging", ...ID_TOKEN],
          steps: [`- uses: ${CHECKOUT}`, `- uses: ${AUTH}`],
        }),
      ),
    ).toEqual([RULES.environmentJobChecksOut]);
  });

  it("allows a checkout in an environment job without id-token: write", () => {
    expect(
      rules(
        job({ head: ["environment: staging"], steps: [`- uses: ${CHECKOUT}`] }),
      ),
    ).toEqual([]);
  });
});
