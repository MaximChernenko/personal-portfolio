// Import-boundary tests (AD-2, story R1). Each case lints one import in a virtual
// file inside a unit and asserts the lint error names the violating import.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const eslint = new ESLint({ cwd: root, ignore: false });
// import/no-cycle crashes on a file that is not on disk, so the boundary cases
// (virtual files) run without it; the cycle case lints real fixture files.
const boundaryEslint = new ESLint({
  cwd: root,
  ignore: false,
  overrideConfig: { rules: { "import/no-cycle": "off" } },
});

const BOUNDARY_RULES = new Set([
  "no-restricted-imports",
  "import/no-restricted-paths",
  "no-restricted-syntax",
]);

// The virtual file each unit's import is linted from.
const FROM = {
  site: "apps/site/app/boundary-check.tsx",
  cms: "apps/cms/app/boundary-check.tsx",
  api: "apps/api/src/boundary-check.ts",
  contracts: "packages/contracts/src/boundary-check.ts",
  publicUi: "packages/public-ui/src/boundary-check.ts",
};

async function lintBoundaries(unit, code) {
  const filePath = path.join(root, FROM[unit]);
  const [result] = await boundaryEslint.lintText(code, { filePath });
  return result.messages.filter((m) => BOUNDARY_RULES.has(m.ruleId));
}

const boundaryErrors = (unit, specifier) =>
  lintBoundaries(
    unit,
    `import * as target from "${specifier}";\nexport { target };\n`,
  );

// [unit, import] pairs outside the AD-2 dependency-direction diagram.
const FORBIDDEN = [
  // site and public-ui never import cms, api, the editor or the auth client
  ["site", "@portfolio/cms"],
  ["site", "../../cms/app/page"],
  ["site", "@portfolio/api"],
  ["site", "../../api/src/server"],
  ["site", "@tiptap/react"],
  ["site", "better-auth/react"],
  ["site", "@better-auth/passkey"],
  ["publicUi", "@portfolio/cms"],
  ["publicUi", "../../../apps/cms/app/page"],
  ["publicUi", "@portfolio/api"],
  ["publicUi", "../../../apps/api/src/server"],
  ["publicUi", "@tiptap/core"],
  ["publicUi", "better-auth/client"],
  ["publicUi", "@portfolio/site"],
  ["publicUi", "../../../apps/site/app/site-document"],
  // cms never imports api (it talks to it over HTTP) or site
  ["cms", "@portfolio/api"],
  ["cms", "../../api/src/server"],
  ["cms", "@portfolio/site"],
  ["cms", "../../site/app/site-document"],
  // api imports nothing but contracts
  ["api", "@portfolio/site"],
  ["api", "../../site/app/site-document"],
  ["api", "@portfolio/cms"],
  ["api", "../../cms/app/page"],
  ["api", "@portfolio/public-ui"],
  ["api", "../../../packages/public-ui/src/index"],
  // contracts imports no unit
  ["contracts", "@portfolio/site"],
  ["contracts", "../../../apps/site/app/site-document"],
  ["contracts", "@portfolio/cms"],
  ["contracts", "../../../apps/cms/app/page"],
  ["contracts", "@portfolio/api"],
  ["contracts", "../../../apps/api/src/server"],
  ["contracts", "@portfolio/public-ui"],
  ["contracts", "../../public-ui/src/index"],
];

// [unit, import] pairs the diagram allows.
const ALLOWED = [
  ["site", "@portfolio/public-ui"],
  ["site", "@portfolio/contracts"],
  ["site", "../../../packages/contracts/src/index"],
  ["cms", "@portfolio/public-ui"],
  ["cms", "@portfolio/contracts"],
  ["cms", "@tiptap/react"],
  ["cms", "better-auth/react"],
  ["api", "@portfolio/contracts"],
  ["api", "../../../packages/contracts/src/index"],
  ["publicUi", "@portfolio/contracts"],
  ["publicUi", "../../contracts/src/index"],
];

describe("import boundaries", () => {
  it.each(FORBIDDEN)("%s must not import %s", async (unit, specifier) => {
    const errors = await boundaryErrors(unit, specifier);
    expect(errors.length).toBeGreaterThan(0);
    for (const error of errors) {
      expect(error.severity).toBe(2);
      expect(error.message).toContain(specifier);
    }
  });

  it.each(ALLOWED)("%s may import %s", async (unit, specifier) => {
    expect(await boundaryErrors(unit, specifier)).toEqual([]);
  });
});

// [unit, expression, name the error must contain]: dynamic import() and require().
const FORBIDDEN_DYNAMIC = [
  ["site", 'import("@tiptap/react")', "@tiptap/*"],
  ["site", 'import("better-auth/react")', "better-auth*"],
  ["site", 'require("@better-auth/passkey")', "@better-auth/*"],
  ["site", 'import("@portfolio/api")', "@portfolio/api"],
  ["publicUi", 'require("@portfolio/cms/app/page")', "@portfolio/cms"],
  ["api", 'import("@portfolio/public-ui")', "@portfolio/public-ui"],
  ["site", 'import("../../cms/app/page")', "../../cms/app/page"],
  ["cms", 'require("../../api/src/server")', "../../api/src/server"],
  [
    "contracts",
    'import("../../public-ui/src/index")',
    "../../public-ui/src/index",
  ],
];

const ALLOWED_DYNAMIC = [
  ["cms", 'import("@tiptap/react")'],
  ["cms", 'require("better-auth/react")'],
  ["site", 'import("@portfolio/public-ui")'],
  ["site", 'import("@portfolio/contracts")'],
  ["api", 'import("../../../packages/contracts/src/index")'],
];

const dynamicCode = (expression) =>
  `export const load = () => ${expression};\n`;

describe("dynamic import boundaries", () => {
  it.each(FORBIDDEN_DYNAMIC)(
    "%s must not load %s",
    async (unit, expression, name) => {
      const errors = await lintBoundaries(unit, dynamicCode(expression));
      expect(errors.length).toBeGreaterThan(0);
      for (const error of errors) {
        expect(error.severity).toBe(2);
        expect(error.message).toContain(name);
      }
    },
  );

  it.each(ALLOWED_DYNAMIC)("%s may load %s", async (unit, expression) => {
    expect(await lintBoundaries(unit, dynamicCode(expression))).toEqual([]);
  });
});

describe("import cycles", () => {
  it("reports two modules that import each other", async () => {
    const file = path.join(root, "tooling/fixtures/cycle/a.ts");
    const [result] = await eslint.lintFiles([file]);
    const cycles = result.messages.filter(
      (m) => m.ruleId === "import/no-cycle",
    );

    expect(cycles).toHaveLength(1);
    expect(cycles[0].severity).toBe(2);
    // import/no-cycle's message does not quote the import, so check that the
    // error's location (printed by ESLint as file:line:column) is the import.
    const lines = readFileSync(file, "utf8").split("\n");
    expect(lines[cycles[0].line - 1]).toContain('from "./b"');
  });
});
