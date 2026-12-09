// Verify gate 3 of 4: internal-link validation on the static export. Every
// root-relative or relative href/src in every HTML file must resolve to a
// file in out/ (trailing-slash routes to <dir>/index.html, AD-8). External
// schemes, fragments-only links and data: URIs are out of scope.
//
//   node gates/links.mjs --out <apps/site/out> [--timings <file>]
import fs from "node:fs";
import path from "node:path";
import { walk } from "../../lib/common.mjs";
import { gateArgs, runGate } from "../../lib/gate.mjs";

const ATTR = /\s(?:href|src)="([^"]*)"/g;

export function resolves(out, from, ref) {
  const clean = ref.split("#")[0].split("?")[0];
  if (clean === "") return true; // fragment-only or query-only
  const base = "/" + path.posix.dirname(from.split(path.sep).join("/")) + "/";
  let target;
  try {
    target = decodeURIComponent(new URL(clean, `http://site${base}`).pathname);
  } catch {
    return false;
  }
  const candidates = target.endsWith("/") ? [path.join(out, target, "index.html")] : [path.join(out, target), path.join(out, target, "index.html")];
  return candidates.some((c) => fs.existsSync(c) && fs.statSync(c).isFile());
}

const args = gateArgs();
await runGate("links", args, async () => {
  if (!args.out) throw new Error("--out is required");
  const findings = [];
  let checked = 0;
  for (const file of walk(args.out).filter((f) => f.endsWith(".html"))) {
    const html = fs.readFileSync(path.join(args.out, file), "utf8");
    for (const [, ref] of html.matchAll(ATTR)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(ref)) continue; // external, protocol-relative, fragment
      checked += 1;
      if (!resolves(args.out, file, ref)) findings.push(`${file}: broken internal link ${ref}`);
    }
  }
  if (checked === 0) findings.push("no internal links found: is --out a built export?");
  else console.log(`  links: ${checked} internal references checked`);
  return findings;
});
