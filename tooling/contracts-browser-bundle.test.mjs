// Proves packages/contracts, with every dependency it pulls in, bundles for the
// browser without a Node built-in (story 1.4). It bundles rather than lints so
// transitive dependencies count too. Public-bundle composition is story 1.9's.
import { builtinModules } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTRACTS_ENTRY = path.join(ROOT, "packages/contracts/src/index.ts");
const NODE_FS_ENTRY = path.join(ROOT, "tooling/virtual-node-fs-entry.js");
const BUILTINS = new Set(builtinModules);

function isNodeBuiltin(specifier) {
  return specifier.startsWith("node:") || BUILTINS.has(specifier);
}

function rejectNodeBuiltins() {
  return {
    name: "reject-node-builtins",
    enforce: "pre",
    resolveId(source, importer) {
      if (isNodeBuiltin(source)) {
        this.error(`Node built-in "${source}" imported by ${importer}`);
      }
      return null;
    },
  };
}

// Serves a virtual entry that imports node:fs, so the check cannot pass vacuously.
function nodeFsEntry() {
  return {
    name: "virtual-node-fs-entry",
    enforce: "pre",
    resolveId(source) {
      return source === NODE_FS_ENTRY ? NODE_FS_ENTRY : null;
    },
    load(id) {
      return id === NODE_FS_ENTRY
        ? 'import { readFileSync } from "node:fs";\nexport const read = readFileSync;\n'
        : null;
    },
  };
}

function bundle(entry, plugins = []) {
  return build({
    configFile: false,
    root: ROOT,
    logLevel: "silent",
    plugins: [...plugins, rejectNodeBuiltins()],
    build: {
      write: false,
      minify: false,
      lib: { entry, formats: ["es"], fileName: "bundle" },
    },
  });
}

describe("contracts browser bundle", () => {
  it("bundles packages/contracts without a Node built-in", async () => {
    const outputs = [await bundle(CONTRACTS_ENTRY)].flat();
    const code = outputs
      .flatMap((output) => output.output)
      .filter((chunk) => chunk.type === "chunk")
      .map((chunk) => chunk.code)
      .join("\n");
    // The bundle includes zod and the contracts exports, not an empty shell.
    expect(code).toContain("routePath");
    expect(code).toContain("ZodError");
  });

  it("fails when an entry imports node:fs", async () => {
    await expect(bundle(NODE_FS_ENTRY, [nodeFsEntry()])).rejects.toThrow(
      /Node built-in "node:fs"/,
    );
  });
});
