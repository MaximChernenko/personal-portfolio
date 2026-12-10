// A throwaway static CMS export for tests (story 4.1): written to a fresh
// temporary directory, shaped like `next build` output with `output: "export"`
// and `trailingSlash: true`. Test-only, like the rest of src/testing/.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** The default fixture: relative path to content. */
export const CMS_FIXTURE_FILES: Readonly<Record<string, string>> = {
  "index.html": "<!doctype html><title>CMS</title><main>CMS</main>",
  "index.txt": "rsc payload",
  "404.html": "<!doctype html><title>Not found</title>",
  "projects/index.html": "<!doctype html><title>Projects</title>",
  "_next/static/build-id/_buildManifest.js": "self.__BUILD_MANIFEST={};",
  "_next/static/chunks/app-0a1b.js": "console.log(1);",
};

/** The public routes the default fixture adds, GET and HEAD. */
export const CMS_FIXTURE_ROUTES = [
  "/",
  "/404.html",
  "/_next/static/build-id/_buildManifest.js",
  "/_next/static/chunks/app-0a1b.js",
  "/index.txt",
  "/projects/",
].flatMap((url) => [`GET ${url}`, `HEAD ${url}`]);

export interface CmsFixture {
  readonly dir: string;
  remove(): void;
}

/** Writes `files` (relative path to content) into a new temporary directory. */
export function writeCmsFixture(
  files: Readonly<Record<string, string | Buffer>> = CMS_FIXTURE_FILES,
): CmsFixture {
  const dir = mkdtempSync(path.join(tmpdir(), "cms-export-"));
  for (const [name, content] of Object.entries(files)) {
    const file = path.join(dir, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}
