// Test-root isolation (story 5.1, DoD). `tsc --listFilesOnly` on the build
// config lists every file the production program reaches by static or literal
// dynamic import, and that program is exactly what `pnpm build` emits to
// dist/. So a test file missing from it is missing at runtime too. A computed
// import() is invisible here; it is forbidden and checked in review.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const API_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const SRC = path.join(API_ROOT, "src") + path.sep;
const TSC = createRequire(import.meta.url).resolve("typescript/bin/tsc");

it("the production build program holds no test-only file", () => {
  const result = spawnSync(
    process.execPath,
    [TSC, "-p", path.join(API_ROOT, "tsconfig.build.json"), "--listFilesOnly"],
    { encoding: "utf8" },
  );
  expect(result.status, result.stderr + result.stdout).toBe(0);
  const files = result.stdout
    .split("\n")
    .map((line) => path.resolve(line.trim()))
    .filter((file) => file.startsWith(SRC))
    .map((file) => path.relative(SRC, file).split(path.sep).join("/"));

  expect(files).toContain("server.ts");
  expect(files).toContain("production.ts");
  expect(files).toContain("adapters/http/policies.ts");
  const testOnly = files.filter(
    (file) =>
      file.startsWith("testing/") ||
      file.endsWith(".test.ts") ||
      file.endsWith("test-harness.ts") ||
      file.includes("fixtures/"),
  );
  expect(testOnly).toEqual([]);

  // Story 5.5: the lifecycle seeding helper exists and stays out of the
  // program, so the check above is not vacuous for it.
  expect(existsSync(path.join(SRC, "testing", "lifecycle-seed.ts"))).toBe(true);
  expect(files).not.toContain("testing/lifecycle-seed.ts");
});
