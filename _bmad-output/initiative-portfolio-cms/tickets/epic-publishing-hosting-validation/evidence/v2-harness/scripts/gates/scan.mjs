// Verify gate 4 of 4: the scan for anonymized names and Owner-only markers.
// Reads the terms the generator kept outside the export (<work>/owner-only.json)
// and scans every text file in out/ for each, case-insensitively. Any hit
// blocks the run before the upload step.
//
//   node gates/scan.mjs --work <dir with owner-only.json> --out <apps/site/out> [--timings <file>]
import fs from "node:fs";
import path from "node:path";
import { walk } from "../../lib/common.mjs";
import { gateArgs, runGate } from "../../lib/gate.mjs";

const TEXT = /\.(?:html|txt|json|js|mjs|css|xml|svg|webmanifest|map)$/i;

const args = gateArgs();
await runGate("scan", args, async () => {
  if (!args.work || !args.out) throw new Error("--work and --out are required");
  const terms = JSON.parse(fs.readFileSync(path.join(args.work, "owner-only.json"), "utf8"));
  const needles = [...terms.anonymizedNames, ...terms.markers].filter(Boolean).map((t) => t.toLowerCase());
  if (needles.length === 0) throw new Error("owner-only.json lists no terms: refusing to pass an empty scan");
  const findings = [];
  let scanned = 0;
  for (const file of walk(args.out).filter((f) => TEXT.test(f))) {
    scanned += 1;
    const text = fs.readFileSync(path.join(args.out, file), "utf8").toLowerCase();
    // The term itself is Owner-only: report the file and the term's index, never the term.
    needles.forEach((needle, index) => {
      if (text.includes(needle)) findings.push(`${file}: Owner-only term #${index} found`);
    });
  }
  console.log(`  scan: ${scanned} text files, ${needles.length} terms`);
  return findings;
});
