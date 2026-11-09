// Proves both Next apps compile for the root .browserslistrc (story 1.8 R2).
// Uses Next's own resolver, loaded from each app, so the test sees exactly what
// `next build` sees. Next swallows a missing or invalid config and falls back
// to MODERN_BROWSERSLIST_TARGET, so that fallback is what this test rejects.
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APPS = ["apps/site", "apps/cms"];
const TWO_MAJORS = ["chrome", "edge", "firefox", "safari", "ios_saf"];

function nextTargets(app) {
  const appDir = path.join(ROOT, app);
  const require = createRequire(path.join(appDir, "package.json"));
  const {
    getSupportedBrowsers,
  } = require("next/dist/build/get-supported-browsers");
  const {
    MODERN_BROWSERSLIST_TARGET,
  } = require("next/dist/shared/lib/constants");
  return {
    targets: getSupportedBrowsers(appDir, false),
    // The root file resolved by the same Next resolver. loadConfig stops at
    // the first config walking up, so an app-level config would differ.
    rootTargets: getSupportedBrowsers(ROOT, false),
    fallback: MODERN_BROWSERSLIST_TARGET,
  };
}

function majorsByFamily(targets) {
  const majors = new Map();
  for (const target of targets) {
    const [family, version] = target.split(" ");
    if (!majors.has(family)) majors.set(family, new Set());
    majors.get(family).add(version.split(".")[0]);
  }
  return majors;
}

describe.each(APPS)("browserslist for %s", (app) => {
  it("resolves the root .browserslistrc, not Next's fallback", () => {
    const { targets, fallback } = nextTargets(app);
    expect(targets).not.toEqual(fallback);
  });

  it("uses the root config, not an app-level one", () => {
    const { targets, rootTargets } = nextTargets(app);
    expect(targets).toEqual(rootTargets);
  });

  it("covers the declared browsers", () => {
    const majors = majorsByFamily(nextTargets(app).targets);
    for (const family of TWO_MAJORS) {
      expect(majors.get(family)?.size, family).toBe(2);
    }
    expect(majors.has("and_chr"), "and_chr").toBe(true);
  });
});
