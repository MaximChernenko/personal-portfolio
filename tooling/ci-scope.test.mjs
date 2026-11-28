import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { classify, parseNameStatus, scopeOfHead } from "./ci-scope.mjs";

const scope = (entries) => classify(entries).scope;
const M = (path) => ({ status: "M", path });
const A = (path) => ({ status: "A", path });
const D = (path) => ({ status: "D", path });

const PLAN = "_bmad-output/initiative-portfolio-cms/tickets/x-plan.md";

describe("classify", () => {
  it("skips a diff of allowlisted .md files only", () => {
    expect(
      scope([M("README.md"), M("docs/contribution-log.md"), A(PLAN)]),
    ).toBe("docs-only");
  });

  it("runs the full job for a mixed diff", () => {
    expect(scope([M("README.md"), M("apps/site/app/site-export.ts")])).toBe(
      "full",
    );
  });

  it("runs the full job for a non-.md file in _bmad-output or docs", () => {
    for (const path of [
      "_bmad-output/initiative-portfolio-cms/evidence/harness/proxy.mjs",
      "_bmad-output/initiative-portfolio-cms/evidence/shot.png",
      "docs/diagram.svg",
      "docs/notes.MD",
    ]) {
      expect(scope([M("README.md"), A(path)]), path).toBe("full");
    }
  });

  it("runs the full job for an .md file under a code or tooling tree", () => {
    for (const path of [
      "apps/site/app/fonts/README.md",
      "packages/public-ui/README.md",
      "e2e/README.md",
      "tooling/README.md",
      ".github/pull_request_template.md",
    ]) {
      expect(scope([M(path)]), path).toBe("full");
    }
  });

  it("skips a deleted .md file and runs for a deleted non-.md file", () => {
    expect(scope([D("docs/old.md")])).toBe("docs-only");
    expect(scope([D("docs/old.md"), D("tooling/ci-scope.mjs")])).toBe("full");
  });

  it("checks both sides of a rename (a delete plus an add)", () => {
    expect(scope([D("docs/a.md"), A("docs/b.md")])).toBe("docs-only");
    // From a non-.md file to .md, and from .md to a non-.md file.
    expect(scope([D("docs/a.txt"), A("docs/a.md")])).toBe("full");
    expect(scope([D("docs/a.md"), A("docs/a.mjs")])).toBe("full");
  });

  it("runs the full job for empty input", () => {
    expect(classify([])).toEqual({
      scope: "full",
      reason: "no changed paths found",
    });
    expect(scope(undefined)).toBe("full");
  });

  it("runs the full job for an unknown or unhandled status", () => {
    for (const status of ["T", "C", "R", "U", "X", ""]) {
      expect(scope([{ status, path: "README.md" }]), status).toBe("full");
    }
  });
});

describe("parseNameStatus", () => {
  it("reads NUL-separated status and path pairs", () => {
    expect(parseNameStatus("M\0README.md\0D\0docs/a b.md\0")).toEqual([
      M("README.md"),
      D("docs/a b.md"),
    ]);
    expect(parseNameStatus("")).toEqual([]);
  });

  it("rejects output that is not pairs", () => {
    expect(() => parseNameStatus("M\0README.md\0D\0")).toThrow(/pairs/);
  });
});

describe("scopeOfHead", () => {
  // A fake git: `rev-list` answers HEAD and its parents, `diff` the diff.
  function git({ parents = ["base", "head"], diff = "", fail } = {}) {
    return (args) => {
      if (fail === args[0]) throw new Error(`fatal: ${args[0]} failed`);
      if (args[0] === "rev-list") return `merge ${parents.join(" ")}\n`;
      if (args[0] === "diff") return diff;
      throw new Error(`unexpected git ${args.join(" ")}`);
    };
  }

  it("classifies the merge commit against its first parent", () => {
    const calls = [];
    const fake = git({ diff: "M\0README.md\0A\0docs/new.md\0" });
    const result = scopeOfHead((args) => (calls.push(args), fake(args)));
    expect(result).toEqual({
      scope: "docs-only",
      reason: "2 allowlisted .md file(s) only",
      paths: ["README.md", "docs/new.md"],
    });
    expect(calls[1]).toEqual([
      "diff",
      "--name-status",
      "--no-renames",
      "-z",
      "HEAD^1",
      "HEAD",
    ]);
  });

  it("runs the full job when HEAD is not a merge commit", () => {
    for (const parents of [[], ["base"], ["a", "b", "c"]]) {
      const result = scopeOfHead(git({ parents, diff: "M\0README.md\0" }));
      expect(result.scope, `${parents.length} parents`).toBe("full");
      expect(result.reason).toMatch(/not a merge commit/);
    }
  });

  it("runs the full job when git fails", () => {
    for (const fail of ["rev-list", "diff"]) {
      const result = scopeOfHead(git({ fail }));
      expect(result.scope, fail).toBe("full");
      expect(result.reason).toMatch(/^detection failed: fatal/);
    }
  });

  it("runs the full job for an empty diff or unparseable output", () => {
    expect(scopeOfHead(git({ diff: "" })).scope).toBe("full");
    expect(scopeOfHead(git({ diff: "M\0README.md\0X\0" })).scope).toBe("full");
  });
});

// The workflow wiring: a push to `main` never consults the classifier, and
// only `run=false` skips a step, so a skipped, failed or empty scope runs all.
describe("the Browser and accessibility job", () => {
  const ci = parse(
    readFileSync(
      new URL("../.github/workflows/ci.yml", import.meta.url),
      "utf8",
    ),
  );
  const steps = ci.jobs["browser-a11y"].steps;
  const at = steps.findIndex((step) => step.id === "scope");

  it("classifies on pull requests only", () => {
    expect(steps[at].if).toBe("github.event_name == 'pull_request'");
    expect(steps[at].run).toContain("node tooling/ci-scope.mjs");
  });

  it("gates every later step on run != 'false'", () => {
    const later = steps.slice(at + 1);
    expect(later.length).toBeGreaterThan(0);
    for (const step of later) {
      expect(step.if, step.name).toBe("steps.scope.outputs.run != 'false'");
    }
    expect(later.at(-1).run).toBe("pnpm test:e2e");
  });
});
