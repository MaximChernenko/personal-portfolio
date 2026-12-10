// The CMS export and the API's loader agree (story 4.1): a fresh `next build`
// of apps/cms produces an export that `loadCmsExport` accepts, so a CMS
// change the image could not start with (a new file type, an `api/` path, a
// dotfile) fails here, in the build regression step, instead of at the
// Cloud Run revision's startup. Runs under `pnpm test:build` only; it
// rebuilds apps/cms/out in place, which `pnpm build` re-creates anyway.
// tooling/ci-scope.mjs treats this file and the loader as shared, so a
// change on either side runs it.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { expect, it } from "vitest";
import { loadCmsExport } from "#api/adapters/http/cms-static.js";

const CMS_DIR = path.resolve(__dirname, "../../cms");

it("loadCmsExport accepts a fresh apps/cms export", async () => {
  const build = spawnSync("pnpm", ["run", "build"], {
    cwd: CMS_DIR,
    // `next build` gets the production setting the real build gets.
    env: { ...process.env, NODE_ENV: "production" },
    encoding: "utf8",
    // spawnSync blocks the worker, so testTimeout cannot end a hung build.
    timeout: 240_000,
  });
  expect(build.status, `${build.stdout}\n${build.stderr}`).toBe(0);

  const files = await loadCmsExport(path.join(CMS_DIR, "out"));
  const urls = files.map((file) => file.url);
  expect(urls).toContain("/");
  expect(urls.some((url) => url.startsWith("/_next/static/"))).toBe(true);
});
