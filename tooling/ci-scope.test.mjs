import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  SCOPES,
  areaOf,
  RAW_DIFF_ARGS,
  classify,
  parseRaw,
  scopeOfHead,
} from "./ci-scope.mjs";

const scope = (entries) => classify(entries).scope;
const FILE = "100644";
const NONE = "000000";
const M = (path) => ({ status: "M", path, oldMode: FILE, newMode: FILE });
const A = (path) => ({ status: "A", path, oldMode: NONE, newMode: FILE });
const D = (path) => ({ status: "D", path, oldMode: FILE, newMode: NONE });

// One `git diff --raw -z` record.
const BLOB = "0".repeat(40);
const raw = (status, path, oldMode = FILE, newMode = FILE) =>
  `:${oldMode} ${newMode} ${BLOB} ${BLOB} ${status}\0${path}\0`;

const PLAN = "_bmad-output/initiative-portfolio-cms/tickets/x-plan.md";

describe("classify", () => {
  it("skips a diff of allowlisted .md files only", () => {
    expect(
      scope([M("README.md"), M("docs/contribution-log.md"), A(PLAN)]),
    ).toBe("docs-only");
  });

  it("narrows a diff to one side, docs included", () => {
    expect(scope([M("README.md"), M("apps/site/app/site-export.ts")])).toBe(
      "frontend",
    );
    expect(scope([M("README.md"), M("apps/api/src/server.ts")])).toBe(
      "backend",
    );
  });

  it("runs everything for a diff touching both sides", () => {
    expect(
      scope([M("apps/api/src/server.ts"), M("apps/cms/app/page.tsx")]),
    ).toBe("full");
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

  it("treats an .md file under a code or tooling tree as that tree", () => {
    expect(scope([M("apps/site/app/fonts/README.md")])).toBe("frontend");
    expect(scope([M("packages/public-ui/README.md")])).toBe("frontend");
    expect(scope([M("e2e/README.md")])).toBe("frontend");
    expect(scope([M("apps/api/README.md")])).toBe("backend");
    expect(scope([M("tooling/README.md")])).toBe("full");
    expect(scope([M(".github/pull_request_template.md")])).toBe("full");
    expect(scope([M("packages/contracts/README.md")])).toBe("full");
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
      expect(scope([{ ...M("README.md"), status }]), status).toBe("full");
    }
  });

  it("runs the full job for anything but a regular file on each side", () => {
    const LINK = "120000";
    const GITLINK = "160000";
    const cases = [
      // Symlinks: added, deleted, and changed in place.
      { status: "A", oldMode: NONE, newMode: LINK },
      { status: "D", oldMode: LINK, newMode: NONE },
      { status: "M", oldMode: LINK, newMode: LINK },
      // Submodules (gitlinks): added, deleted, and moved to another commit.
      { status: "A", oldMode: NONE, newMode: GITLINK },
      { status: "D", oldMode: GITLINK, newMode: NONE },
      { status: "M", oldMode: GITLINK, newMode: GITLINK },
      // Other or inconsistent modes.
      { status: "A", oldMode: NONE, newMode: "040000" },
      { status: "A", oldMode: FILE, newMode: FILE },
      { status: "D", oldMode: FILE, newMode: FILE },
      { status: "M", oldMode: NONE, newMode: FILE },
      { status: "M", oldMode: FILE, newMode: NONE },
      { status: "M", oldMode: FILE, newMode: undefined },
      { status: "M", oldMode: undefined, newMode: undefined },
    ];
    for (const modes of cases) {
      const result = classify([M("README.md"), { ...modes, path: "x.md" }]);
      expect(result.scope, JSON.stringify(modes)).toBe("full");
      expect(result.reason).toMatch(/^not a regular file/);
    }
  });

  it("keeps executable and mode-changed regular files narrow", () => {
    const EXEC = "100755";
    expect(
      scope([
        { status: "A", path: "docs/a.md", oldMode: NONE, newMode: EXEC },
        { status: "M", path: "docs/b.md", oldMode: FILE, newMode: EXEC },
        { status: "D", path: "docs/c.md", oldMode: EXEC, newMode: NONE },
      ]),
    ).toBe("docs-only");
    expect(
      scope([
        { status: "M", path: "apps/api/x.sh", oldMode: EXEC, newMode: FILE },
      ]),
    ).toBe("backend");
  });
});

describe("areaOf", () => {
  it("maps each tree to its side", () => {
    const cases = {
      "apps/api/src/adapters/http/export.ts": "backend",
      "apps/api/migrations/0007_x.sql": "backend",
      "apps/api/package.json": "backend",
      "apps/site/app/page.tsx": "frontend",
      "apps/site/build-tests/fixtures/x.json": "frontend",
      "apps/cms/app/page.tsx": "frontend",
      "packages/public-ui/src/components/band/Band.tsx": "frontend",
      "e2e/site/pages.ts": "frontend",
      "playwright.config.ts": "frontend",
      ".browserslistrc": "frontend",
      "docs/contribution-log.md": "docs",
      "README.md": "docs",
    };
    for (const [file, area] of Object.entries(cases)) {
      expect(areaOf(file), file).toBe(area);
    }
  });

  it("runs everything for shared, root, tooling and workflow paths", () => {
    for (const file of [
      // Read by both sides: contracts, and the site fixture export that API
      // tests read (project render model).
      "packages/contracts/src/index.ts",
      "apps/site/fixtures/site-export.json",
      "apps/site/fixtures/new-fixture.json",
      // The API's CMS export loader and its build test on a real CMS build.
      "apps/api/src/adapters/http/cms-static.ts",
      "apps/api/build-tests/cms-export.test.ts",
      // Root and tooling files steer every job.
      "package.json",
      "pnpm-lock.yaml",
      "pnpm-workspace.yaml",
      "tsconfig.json",
      "eslint.config.mjs",
      "vitest.config.mts",
      "vitest.integration.config.mts",
      ".nvmrc",
      "lefthook.yml",
      ".prettierignore",
      "tooling/ci-scope.mjs",
      ".github/workflows/ci.yml",
      // Lookalikes of the frontend files and trees.
      "playwright.config.mts",
      "e2e",
      "apps/apiary/x.ts",
      "apps/sites/x.ts",
      "docs/diagram.svg",
      "",
      // Case-variant lookalikes of a listed root or file.
      "APPS/API/x.md",
      "Apps/api/README.md",
      "apps/API/src/x.ts",
      "apps/site/Fixtures/site-export.json",
      "Packages/contracts/x.md",
      "E2E/README.md",
      "Tooling/notes.md",
      ".GitHub/notes.md",
      "Playwright.config.ts",
    ]) {
      expect(areaOf(file), JSON.stringify(file)).toBe("full");
    }
    expect(areaOf(undefined)).toBe("full");
  });
});

describe("parseRaw", () => {
  it("reads NUL-separated metadata and path pairs with both modes", () => {
    expect(
      parseRaw(raw("M", "README.md") + raw("D", "docs/a b.md", FILE, NONE)),
    ).toEqual([M("README.md"), D("docs/a b.md")]);
    expect(parseRaw(raw("A", "x.md", NONE, "120000"))).toEqual([
      { status: "A", path: "x.md", oldMode: NONE, newMode: "120000" },
    ]);
    expect(parseRaw("")).toEqual([]);
  });

  it("rejects output that is not pairs or not raw metadata", () => {
    expect(() =>
      parseRaw(raw("M", "README.md") + raw("D", "x.md").split("\0")[0]),
    ).toThrow(/pairs/);
    for (const meta of [
      "M",
      `:100644 100644 ${BLOB} ${BLOB} R100`,
      `:100644 100644 ${BLOB}... ${BLOB}... M`,
      `:10064 100644 ${BLOB} ${BLOB} M`,
      `100644 100644 ${BLOB} ${BLOB} M`,
    ]) {
      expect(() => parseRaw(`${meta}\0README.md\0`), meta).toThrow(
        /unexpected git diff line/,
      );
    }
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
    const fake = git({
      diff: raw("M", "README.md") + raw("A", "docs/new.md", NONE, FILE),
    });
    const result = scopeOfHead((args) => (calls.push(args), fake(args)));
    expect(result).toEqual({
      scope: "docs-only",
      reason: "2 allowlisted .md file(s) only",
      paths: ["README.md", "docs/new.md"],
    });
    expect(calls[1]).toEqual(RAW_DIFF_ARGS);
    expect(RAW_DIFF_ARGS).toEqual([
      "diff",
      "--raw",
      "--no-renames",
      "--no-abbrev",
      "-z",
      "HEAD^1",
      "HEAD",
    ]);
  });

  it("runs the full job when HEAD is not a merge commit", () => {
    for (const parents of [[], ["base"], ["a", "b", "c"]]) {
      const result = scopeOfHead(git({ parents, diff: raw("M", "README.md") }));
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
    expect(scopeOfHead(git({ diff: "M\0README.md\0" })).scope).toBe("full");
    expect(
      scopeOfHead(git({ diff: raw("M", "README.md") + "X\0" })).scope,
    ).toBe("full");
  });

  it("narrows a backend or frontend merge and lists its paths", () => {
    const backend = scopeOfHead(
      git({
        diff: raw("M", "apps/api/src/server.ts") + raw("A", "docs/x.md", NONE),
      }),
    );
    expect(backend).toEqual({
      scope: "backend",
      reason: "2 file(s): backend and docs only",
      paths: ["apps/api/src/server.ts", "docs/x.md"],
    });
    const frontend = scopeOfHead(
      git({ diff: raw("D", "e2e/site/old.spec.ts", FILE, NONE) }),
    );
    expect(frontend.scope).toBe("frontend");
  });
});

describe("scopeOfHead on a real merge commit", () => {
  // A throwaway repository with no user or system git config. `change` edits
  // and stages a branch, which is then merged into `main` with --no-ff, so
  // HEAD is a merge commit as on a pull request.
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.invalid",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.invalid",
  };

  function scopeOfMerge(change) {
    const dir = mkdtempSync(path.join(tmpdir(), "ci-scope-"));
    try {
      const git = (args) =>
        execFileSync("git", args, { cwd: dir, encoding: "utf8", env });
      const write = (file, text = "x\n") => {
        mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
        writeFileSync(path.join(dir, file), text);
      };
      const link = (file, target) => symlinkSync(target, path.join(dir, file));
      git(["init", "-q", "-b", "main"]);
      write("README.md", "base\n");
      write("docs/a.md", "a\n");
      link("docs/old-link.md", "a.md");
      git(["add", "-A"]);
      git(["commit", "-q", "-m", "base"]);
      git(["checkout", "-q", "-b", "change"]);
      change({ git, write, link, rm: (file) => rmSync(path.join(dir, file)) });
      git(["commit", "-q", "-m", "change"]);
      git(["checkout", "-q", "main"]);
      git(["merge", "-q", "--no-ff", "-m", "merge", "change"]);
      return scopeOfHead(git);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it("narrows regular files, renames included", () => {
    expect(
      scopeOfMerge(({ git, write }) => {
        write("README.md", "changed\n");
        git(["mv", "docs/a.md", "docs/b.md"]);
        git(["add", "-A"]);
      }),
    ).toMatchObject({
      scope: "docs-only",
      paths: ["README.md", "docs/a.md", "docs/b.md"],
    });
  });

  it("runs everything for a symlink added, deleted or replacing a file", () => {
    const changes = {
      "added symlink": ({ git, link }) => {
        link("link.md", "README.md");
        git(["add", "-A"]);
      },
      "deleted symlink": ({ git }) => git(["rm", "-q", "docs/old-link.md"]),
      "file replaced by a symlink": ({ git, link, rm }) => {
        rm("README.md");
        link("README.md", "docs/a.md");
        git(["add", "-A"]);
      },
    };
    for (const [name, change] of Object.entries(changes)) {
      expect(scopeOfMerge(change).scope, name).toBe("full");
    }
  });

  it("runs everything for a submodule (gitlink)", () => {
    const result = scopeOfMerge(({ git }) => {
      const commit = git(["rev-parse", "HEAD"]).trim();
      git([
        "update-index",
        "--add",
        "--cacheinfo",
        `160000,${commit},docs/sub.md`,
      ]);
    });
    expect(result.scope).toBe("full");
    expect(result.reason).toMatch(
      /^not a regular file \(mode "000000" to "160000"\)/,
    );
  });

  it("runs everything for a case-variant lookalike of a listed root", () => {
    const result = scopeOfMerge(({ git, write }) => {
      write("APPS/API/x.md");
      git(["add", "-A"]);
    });
    expect(result.scope).toBe("full");
    expect(result.reason).toMatch(/"APPS\/API\/x.md"/);
  });
});

describe("the command line", () => {
  // Runs the real script against a throwaway repository.
  const script = fileURLToPath(new URL("./ci-scope.mjs", import.meta.url));

  it("prints one of the four verdicts on its first line", () => {
    const out = execFileSync("node", [script], {
      cwd: path.dirname(script),
      encoding: "utf8",
    });
    expect(SCOPES).toContain(out.split("\n")[0]);
  });
});

// Lightweight tripwires for the dependencies the path rules assume. They catch
// the known patterns only (a config naming the API, a relative file read
// across sides, a workspace dependency); they cannot prove that no other
// indirect dependency exists. Any CMS/API or browser/API integration revisits
// the rules in tooling/ci-scope.mjs in the same PR.
describe("dependency tripwires", () => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const tracked = (...pathspecs) =>
    execFileSync("git", ["ls-files", "-z", "--", ...pathspecs], {
      cwd: root,
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean)
      // A tracked file deleted in the working tree (an uncommitted change).
      .filter((file) => existsSync(path.join(root, file)));
  const read = (file) => readFileSync(path.join(root, file), "utf8");

  it("runs the CMS browser tests for backend changes: they start the API on PostgreSQL (story 8.1)", () => {
    // The CMS specs start apps/api's test server (e2e-server.ts) on a real
    // PostgreSQL, so a backend-only change must still run them: the e2e job
    // skips only docs-only, its Chromium job gets the database, and only the
    // Firefox and WebKit jobs skip their steps on a backend pull request
    // (tooling/ci-workflow-wiring.test.mjs evaluates those conditions).
    const config = read("playwright.config.ts");
    expect(config).toContain("apps/api/e2e-dist/testing/e2e-server.js");
    expect(config).toContain("TEST_DATABASE_ADMIN_URL");
    expect(areaOf("apps/api/src/testing/e2e-server.ts")).toBe("backend");
    const ci = read(".github/workflows/ci.yml");
    const job = ci
      .slice(ci.indexOf("\n  e2e:\n"), ci.indexOf("\n  integration:\n"))
      .split("\n")
      .filter((line) => !/^\s*#/.test(line))
      .join("\n");
    expect(job).toContain("pnpm test:e2e");
    expect(job).toContain("pnpm --filter @portfolio/api build:e2e");
    expect(job).toContain("needs.scope.outputs.scope == 'docs-only'");
    expect(job, "the e2e job never skips on a backend verdict").not.toMatch(
      /needs\.scope\.outputs\.scope == 'backend'\)\) }}/,
    );
    // The site specs stay off the API and PostgreSQL: only the CMS specs and
    // their helper reach it.
    const siteFiles = tracked("e2e/site").filter((file) =>
      /\.(c|m)?[jt]sx?$/.test(file),
    );
    expect(siteFiles.length).toBeGreaterThan(5);
    const api = /apps\/api|@portfolio\/api|postgres|DATABASE_|\bpg\b|kysely/i;
    for (const file of siteFiles) {
      expect(read(file), file).not.toMatch(api);
    }
    const scripts = JSON.parse(read("package.json")).scripts;
    expect(scripts["test:e2e"]).toBe(
      "pnpm --filter @portfolio/api build:e2e && playwright test",
    );
  });

  it("keeps each test suite in the area that runs it", () => {
    // Integration runs only for backend and full; the build regression only
    // for frontend and full. A suite elsewhere would be skipped where its
    // own paths change, so map its area in tooling/ci-scope.mjs first.
    for (const file of tracked("apps", "packages").filter((f) =>
      f.endsWith(".integration.test.ts"),
    )) {
      expect(areaOf(file), file).toBe("backend");
    }
    for (const file of tracked("apps").filter((f) =>
      f.includes("/build-tests/"),
    )) {
      expect(["frontend", "full"], file).toContain(areaOf(file));
    }
  });

  it("runs the CMS export check when either the CMS or the API's loader changes", () => {
    // apps/api/build-tests/cms-export.test.ts builds apps/cms and loads the
    // export with the loader (story 4.1). It runs in the build regression
    // step: frontend scope covers CMS changes, and the loader and the test
    // are shared, so a backend-only change to either runs everything.
    const test = "apps/api/build-tests/cms-export.test.ts";
    expect(read(test)).toContain("loadCmsExport");
    expect(read(test)).toContain('"../../cms"');
    expect(areaOf(test)).toBe("full");
    expect(read(test)).toContain("#api/adapters/http/cms-static.js");
    expect(areaOf("apps/api/src/adapters/http/cms-static.ts")).toBe("full");
    expect(areaOf("apps/cms/next.config.ts")).toBe("frontend");
  });

  it("reads no file across the backend and frontend sides by relative path", () => {
    const sources = tracked("apps", "packages", "e2e").filter(
      (file) =>
        /\.((c|m)?[jt]sx?|json)$/.test(file) &&
        ["backend", "frontend"].includes(areaOf(file)),
    );
    expect(sources.length).toBeGreaterThan(50);
    const literal = /["'`]((?:\.\.\/)+[^"'`\s]+)["'`]/g;
    const crossings = [];
    for (const file of sources) {
      for (const [, rel] of read(file).matchAll(literal)) {
        const target = path.posix.normalize(
          path.posix.join(path.posix.dirname(file), rel),
        );
        const from = areaOf(file);
        const to = areaOf(target);
        if (to !== "full" && to !== "docs" && to !== from) {
          crossings.push(`${file} -> ${target} (${from} -> ${to})`);
        }
      }
    }
    expect(crossings, "add the target to SHARED_ROOTS").toEqual([]);
  });

  it("still classifies the site fixture the API tests read as shared", () => {
    for (const file of [
      "apps/api/src/domain/project-render-model.test.ts",
      "apps/api/src/application/project-render-model.integration.test.ts",
    ]) {
      expect(read(file)).toContain("site/fixtures/site-export.json");
    }
    expect(areaOf("apps/site/fixtures/site-export.json")).toBe("full");
  });

  it("has no workspace dependency between the backend and frontend sides", () => {
    const deps = (dir) => {
      const pkg = JSON.parse(read(`${dir}/package.json`));
      return Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    };
    for (const dir of ["apps/site", "apps/cms", "packages/public-ui"]) {
      expect(deps(dir), dir).not.toContain("@portfolio/api");
    }
    for (const name of [
      "@portfolio/site",
      "@portfolio/cms",
      "@portfolio/public-ui",
    ]) {
      expect(deps("apps/api")).not.toContain(name);
    }
  });
});
