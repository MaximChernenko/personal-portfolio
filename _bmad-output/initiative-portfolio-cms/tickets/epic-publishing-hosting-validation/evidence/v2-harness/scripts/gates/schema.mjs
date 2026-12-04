// Verify gate 1 of 4: export schema validation (AD-12, AD-24). Validates the
// generated export against the product's own exportSchema (from the built
// @portfolio/contracts dist, so run `pnpm build:contracts` first) and checks
// that out/version.json names the same content version and commit.
//
//   node gates/schema.mjs --work <dir with export.json> --out <apps/site/out> [--timings <file>]
import fs from "node:fs";
import path from "node:path";
import { gateArgs, runGate } from "../../lib/gate.mjs";

const args = gateArgs();
await runGate("schema", args, async () => {
  if (!args.work || !args.out) throw new Error("--work and --out are required");
  const { exportSchema, EXPORT_SCHEMA_VERSION } = await import("@portfolio/contracts");
  const data = JSON.parse(fs.readFileSync(path.join(args.work, "export.json"), "utf8"));
  const findings = [];
  const result = exportSchema.safeParse(data);
  if (!result.success) {
    for (const issue of result.error.issues) findings.push(`${issue.path.join(".") || "(root)"}: ${issue.message}`);
  }
  if (data.exportSchemaVersion !== EXPORT_SCHEMA_VERSION) findings.push(`exportSchemaVersion ${data.exportSchemaVersion} != ${EXPORT_SCHEMA_VERSION}`);
  const versionFile = path.join(args.out, "version.json");
  if (!fs.existsSync(versionFile)) {
    findings.push("out/version.json is missing");
  } else {
    const v = JSON.parse(fs.readFileSync(versionFile, "utf8"));
    if (v.contentVersion !== data.contentVersion) findings.push(`version.json contentVersion ${v.contentVersion} != export ${data.contentVersion}`);
    if (v.commit !== data.commit) findings.push("version.json commit differs from the export commit");
  }
  return findings;
});
