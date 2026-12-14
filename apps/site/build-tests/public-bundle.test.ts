// Story 1.9 against the real analyzer: `tooling/check-public-bundle.mjs` runs
// `next analyze` on copies of fixtures/public-bundle-app, clean and with planted
// "use client" leaves. Each failing case asserts which mechanism stopped it: a
// Next.js/Turbopack build error ("analysis failed (build rejected)") or our
// policy check ("forbidden" / "not allowed"). A check never counts as exercised
// when the build failed before reaching it. The copies live under
// fixtures/.work/ (gitignored) so `next`, `clsx` and `@portfolio/contracts`
// resolve from apps/site, and are deleted afterwards.
import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const SITE_DIR = path.resolve(__dirname, "..");
const ROOT = path.resolve(SITE_DIR, "../..");
const FIXTURE = path.join(__dirname, "fixtures/public-bundle-app");
const WORK = path.join(__dirname, "fixtures/.work");
const CHECK = path.join(ROOT, "tooling/check-public-bundle.mjs");
const CMS_PAGE = path.join(ROOT, "apps/cms/app/page");

afterAll(() => rmSync(WORK, { recursive: true, force: true }));

/** Copies the fixture, writes `files` into its app/ and runs the check. */
function check(name: string, files: Record<string, string> = {}) {
  const dir = path.join(WORK, name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(WORK, { recursive: true });
  cpSync(FIXTURE, dir, {
    recursive: true,
    filter: (source) => !source.includes(`${path.sep}.next`),
  });
  for (const [file, content] of Object.entries(files)) {
    writeFileSync(path.join(dir, "app", file), content);
  }
  const result = spawnSync(process.execPath, [CHECK, dir], {
    cwd: ROOT,
    env: { ...process.env, NODE_ENV: "production" },
    encoding: "utf8",
    // spawnSync blocks the worker, so testTimeout cannot end a hung build.
    timeout: 240_000,
  });
  return {
    status: result.status,
    output: `${result.stdout}\n${result.stderr}`,
  };
}

const BUILD_REJECTED = /analysis failed \(build rejected\)/;
const POLICY = /is (forbidden|not allowed) in the public bundle/;

describe("check-public-bundle on the real analyzer", () => {
  it("passes the clean fixture, whose client leaf uses clsx", () => {
    const { status, output } = check("clean");
    expect(status, output).toBe(0);
    expect(output).toMatch(/passed: .*clsx/);
  });

  it("our check catches a client leaf reaching @portfolio/contracts and zod", () => {
    const { status, output } = check("contracts", {
      "leaf.jsx": [
        '"use client";',
        'import { LOCALES } from "@portfolio/contracts";',
        "export function Leaf() {",
        "  return <p>{LOCALES.join()}</p>;",
        "}",
      ].join("\n"),
    });
    expect(status, output).toBe(1);
    expect(output).not.toMatch(BUILD_REJECTED);
    expect(output).toContain(
      "packages/contracts/ is not allowed in the public bundle",
    );
    expect(output).toContain("zod is not allowed in the public bundle");
    expect(output).toMatch(/route: \/\n/);
    expect(output).toMatch(
      /imported via: .*app\/leaf\.jsx -> packages\/contracts\/dist\/.*-> node_modules\/zod\//,
    );
  });

  it("our check catches an apps/cms module reached through an intermediate file", () => {
    const bridgeDir = path.join(WORK, "cms", "app");
    const cmsImport = path
      .relative(bridgeDir, CMS_PAGE)
      .split(path.sep)
      .join("/");
    const { status, output } = check("cms", {
      "bridge.jsx": [
        `import CmsHome from "${cmsImport}";`,
        "export function Bridge() {",
        "  return <CmsHome />;",
        "}",
      ].join("\n"),
      "leaf.jsx": [
        '"use client";',
        'import { Bridge } from "./bridge";',
        "export function Leaf() {",
        "  return <Bridge />;",
        "}",
      ].join("\n"),
    });
    expect(status, output).toBe(1);
    expect(output).not.toMatch(BUILD_REJECTED);
    expect(output).toContain("apps/cms/ is forbidden in the public bundle");
    // The first apps/cms module the check names depends on what the page
    // pulls in (since story 8.1, a CSS module); the chain names the page.
    expect(output).toMatch(/module: apps\/cms\//);
    expect(output).toMatch(
      /imported via: .*app\/leaf\.jsx -> .*app\/bridge\.jsx -> apps\/cms\/app\/page\.tsx/,
    );
  });

  // Recorded with Next 16.4.5: Turbopack rejects node:fs in a browser chunk
  // before any graph exists, so our classifier never sees it. If a Next upgrade
  // stops rejecting it, this fails and the case must be re-examined.
  it("node:fs in a client leaf is stopped by the build, not by our check", () => {
    const { status, output } = check("node-fs", {
      "leaf.jsx": [
        '"use client";',
        'import { readFileSync } from "node:fs";',
        "export function Leaf() {",
        "  return <p>{typeof readFileSync}</p>;",
        "}",
      ].join("\n"),
    });
    expect(status, output).toBe(1);
    expect(output).toMatch(BUILD_REJECTED);
    expect(output).toContain("node:fs");
    expect(output).not.toMatch(POLICY);
  });
});
