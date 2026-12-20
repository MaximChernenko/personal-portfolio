// Story 6.1 criterion 2 against the real build: `build:export` with an invalid
// export fails, names the problem and leaves no `out/`, so no stale earlier
// export can be published. Runs under `pnpm test:build` only (it deletes
// apps/site/out); `pnpm build` re-creates the export afterwards.
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const SITE_DIR = path.resolve(__dirname, "..");
const OUT_DIR = path.join(SITE_DIR, "out");
const FIXTURE = path.join(SITE_DIR, "fixtures/site-export.json");

const dir = mkdtempSync(path.join(tmpdir(), "site-build-test-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** Runs `build:export` on a changed copy of the fixture. */
function buildWith(
  name: string,
  change: (data: Record<string, unknown>) => void,
) {
  const data = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<
    string,
    unknown
  >;
  change(data);
  const file = path.join(dir, `${name}.json`);
  writeFileSync(file, JSON.stringify(data));

  // A stand-in for an earlier successful export.
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(path.join(OUT_DIR, "index.html"), "<!doctype html>");

  const result = spawnSync("pnpm", ["run", "build:export"], {
    cwd: SITE_DIR,
    // `next build` gets the production setting the real script gets, not
    // Vitest's `test`.
    env: { ...process.env, NODE_ENV: "production", SITE_EXPORT_FILE: file },
    encoding: "utf8",
    // spawnSync blocks the worker, so testTimeout cannot end a hung build.
    timeout: 240_000,
  });
  return {
    status: result.status,
    output: `${result.stdout}\n${result.stderr}`,
    file,
  };
}

describe("build:export with an invalid export", () => {
  it("fails on another export schema version and leaves no out/", () => {
    // A v1 export: an API from before story 13.1, as in the window between
    // the 0010 migration and the API deploy. Nothing is built.
    const { status, output, file } = buildWith("wrong-version", (data) => {
      data.exportSchemaVersion = 1;
    });
    expect(status, output).not.toBe(0);
    expect(output).toContain(file);
    expect(output).toMatch(/exportSchemaVersion: /);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });

  it("fails on a schema violation and leaves no out/", () => {
    const { status, output, file } = buildWith("smuggled-key", (data) => {
      (data.projects as Record<string, unknown>[])[0].ndaSensitive = true;
    });
    expect(status, output).not.toBe(0);
    expect(output).toContain(file);
    expect(output).toMatch(/projects\.0: .*ndaSensitive/);
    expect(existsSync(OUT_DIR), "out/ after a failed build").toBe(false);
  });
});

describe("build:export with a valid empty live set (story 9.15, F6)", () => {
  it("builds the Homepage and the not-found bodies, and no Project output", () => {
    const { status, output } = buildWith("empty", (data) => {
      data.projects = [];
    });
    expect(status, output).toBe(0);
    for (const file of [
      "index.html",
      "404.html",
      "en/index.html",
      "uk/index.html",
      "en/404.html",
      "uk/404.html",
    ]) {
      expect(existsSync(path.join(OUT_DIR, file)), file).toBe(true);
    }
    for (const locale of ["en", "uk"]) {
      expect(existsSync(path.join(OUT_DIR, locale, "work"))).toBe(false);
    }
    // The reserved parameter leaves no trace in any output file.
    const reserved = spawnSync("grep", ["-rl", "_no-projects", OUT_DIR], {
      encoding: "utf8",
    });
    expect(reserved.stdout).toBe("");
    rmSync(OUT_DIR, { recursive: true, force: true });
  });
});

describe("build:export with the v3 fixture (story 13.3)", () => {
  it("builds, and renders none of the Profile's new sections (13.2 renders them)", () => {
    const { status, output } = buildWith("v3", () => undefined);
    expect(status, output).toBe(0);
    expect(readFileSync(path.join(OUT_DIR, "en/index.html"), "utf8")).toContain(
      "Maksym Chernenko",
    );
    // Every new-section string of the fixture, the Named and the Anonymized
    // entry's employer text, and the synthetic Anonymized source name that
    // the CI dry run's denylist carries: none is in any output file.
    for (const needle of [
      "Fixture expertise",
      "Fixture Lead Role",
      "Fixture Engineer Role",
      "Fixture experience",
      "fixture-experience",
      "Fixture anonymized",
      "Fixture Synthetic Works",
      "A fixture analytics company",
      "Fixture Skill",
      "Fixture University",
      "Fixture Degree",
      "Фікстурн",
      "Quillfeather",
      "primaryExpertise",
      "employerName",
    ]) {
      const found = spawnSync("grep", ["-rli", "--", needle, OUT_DIR], {
        encoding: "utf8",
      });
      expect(found.stdout, needle).toBe("");
    }
    rmSync(OUT_DIR, { recursive: true, force: true });
  });
});

describe("finalize-export", () => {
  it("fails on a missing <locale>/404/index.html and leaves no out/", () => {
    // A finished export without the Ukrainian not-found route.
    const out = path.join(dir, "finalize-out");
    mkdirSync(path.join(out, "en", "404"), { recursive: true });
    writeFileSync(path.join(out, "en", "404", "index.html"), "<!doctype html>");
    writeFileSync(path.join(out, "404.html"), "<!doctype html>");

    const result = spawnSync(
      process.execPath,
      [path.join(SITE_DIR, "scripts/finalize-export.mjs"), out],
      { encoding: "utf8" },
    );
    expect(result.status, result.stderr).not.toBe(0);
    expect(result.stderr).toMatch(/uk\/404\/index\.html is missing/);
    expect(existsSync(out), "out/ after a failed finalize").toBe(false);
  });
});
