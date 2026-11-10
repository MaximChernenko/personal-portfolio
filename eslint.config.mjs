// ESLint flat config for the whole workspace.
// Import boundaries follow the AD-2 dependency-direction diagram: solid arrows are
// the only permitted import edges, so every other edge between units is forbidden.
import { defineConfig, globalIgnores } from "eslint/config";
import nextCoreWebVitals from "eslint-config-next/core-web-vitals";
import prettier from "eslint-config-prettier/flat";
import importPlugin from "eslint-plugin-import";
import tseslint from "typescript-eslint";

// Anchors zones and resolver globs to this file, whatever the cwd of ESLint.
const ROOT = import.meta.dirname;
const SOURCE_FILES = "**/*.{js,jsx,mjs,cjs,ts,tsx,mts,cts}";
const NEXT_UNITS = ["apps/site", "apps/cms", "packages/public-ui"];

// Every workspace unit, keyed by directory, with its package name.
const UNITS = {
  "apps/site": "@portfolio/site",
  "apps/cms": "@portfolio/cms",
  "apps/api": "@portfolio/api",
  "packages/contracts": "@portfolio/contracts",
  "packages/public-ui": "@portfolio/public-ui",
};

// Permitted unit-to-unit import edges (AD-2). Anything else is a violation.
const ALLOWED_EDGES = {
  "apps/site": ["packages/public-ui", "packages/contracts"],
  "apps/cms": ["packages/public-ui", "packages/contracts"],
  "apps/api": ["packages/contracts"],
  "packages/contracts": [],
  "packages/public-ui": ["packages/contracts"],
};

// CMS-only modules the public surface must never import (AD-2).
// `regex` mirrors `group` for dynamic import() and require(); "/" is written as
// \x2F because esquery selector regexes cannot contain a slash.
const CMS_ONLY_PACKAGES = [
  {
    group: ["@tiptap/*"],
    regex: "^@tiptap\\x2F",
    message: "The editor is CMS-only (AD-2).",
  },
  {
    group: ["better-auth*"],
    regex: "^better-auth",
    message: "The auth client is CMS-only (AD-2).",
  },
  {
    group: ["@better-auth/*"],
    regex: "^@better-auth\\x2F",
    message: "The auth client is CMS-only (AD-2).",
  },
];
const PUBLIC_UNITS = ["apps/site", "packages/public-ui"];

function forbiddenUnits(unit) {
  return Object.keys(UNITS).filter(
    (other) => other !== unit && !ALLOWED_EDGES[unit].includes(other),
  );
}

function boundaryMessage(unit, other) {
  return `${unit} must not import ${other} (AD-2 dependency direction).`;
}

// no-restricted-imports only sees static import/export declarations, so dynamic
// import() and require() of the same packages are caught by selector.
function dynamicImportSelectors({ group, regex, message }) {
  const text = `Dynamic import or require() of "${group[0]}" is restricted. ${message}`;
  return [
    { selector: `ImportExpression[source.value=/${regex}/]`, message: text },
    {
      selector: `CallExpression[callee.name="require"][arguments.0.value=/${regex}/]`,
      message: text,
    },
  ];
}

function boundaryConfig(unit) {
  const forbidden = forbiddenUnits(unit);
  const patterns = forbidden.map((other) => ({
    group: [UNITS[other], `${UNITS[other]}/*`],
    regex: `^${UNITS[other].replace("/", "\\x2F")}(\\x2F|$)`,
    message: boundaryMessage(unit, other),
  }));
  if (PUBLIC_UNITS.includes(unit)) patterns.push(...CMS_ONLY_PACKAGES);

  return {
    name: `boundaries/${unit}`,
    files: [`${unit}/${SOURCE_FILES}`],
    rules: {
      // Package-name imports; does not need the import to resolve.
      "no-restricted-imports": [
        "error",
        {
          patterns: patterns.map(({ group, message }) => ({ group, message })),
        },
      ],
      "no-restricted-syntax": [
        "error",
        ...patterns.flatMap(dynamicImportSelectors),
      ],
      // Relative-path (and resolved package) imports into another unit, including
      // dynamic import() and require().
      "import/no-restricted-paths": [
        "error",
        {
          basePath: ROOT,
          zones: forbidden.map((other) => ({
            target: `./${unit}`,
            from: `./${other}`,
            message: boundaryMessage(unit, other),
          })),
        },
      ],
    },
  };
}

// eslint-config-next is scoped to the units that hold Next.js or React code.
const nextConfigs = nextCoreWebVitals.map((config) =>
  config.files
    ? {
        ...config,
        files: NEXT_UNITS.flatMap((unit) =>
          config.files.map((pattern) => `${unit}/${pattern}`),
        ),
      }
    : config,
);

export default defineConfig([
  globalIgnores([
    "**/node_modules/",
    "apps/*/.next/",
    "apps/*/out/",
    "**/dist/",
    "apps/*/next-env.d.ts",
    "_bmad/",
    "_bmad-output/",
    ".claude/",
    "tooling/fixtures/",
    "test-results/",
    "playwright-report/",
  ]),
  tseslint.configs.recommended,
  ...nextConfigs,
  {
    name: "next/settings",
    settings: {
      next: { rootDir: [`${ROOT}/apps/site/`, `${ROOT}/apps/cms/`] },
    },
  },
  {
    name: "imports",
    files: [SOURCE_FILES],
    plugins: { import: importPlugin },
    settings: {
      "import/parsers": {
        "@typescript-eslint/parser": [".ts", ".tsx", ".mts", ".cts"],
      },
      "import/resolver": {
        typescript: {
          alwaysTryTypes: true,
          project: [
            `${ROOT}/apps/*/tsconfig.json`,
            `${ROOT}/packages/*/tsconfig.json`,
            `${ROOT}/e2e/tsconfig.json`,
          ],
        },
      },
    },
    rules: {
      "import/no-cycle": "error",
    },
  },
  ...Object.keys(UNITS).map(boundaryConfig),
  prettier,
]);
