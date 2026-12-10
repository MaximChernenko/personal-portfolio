// The site specs' static host (story 6.6, Owner Decision 5): LOCAL and
// test-only, never host verification. Copies the built export to a gitignored
// directory, inserts the option-B meta CSP into every HTML file and serves the
// copy on 127.0.0.1 with V1's host rules. Both the CSP and the rules come from
// tooling/site-release (story 9.15), the code that prepares every deployed
// release, so the specs run against the policy the host delivers. The export
// itself never carries a CSP: a source file that already holds one is refused.
//
//   node e2e/support/static-host.mjs --src <export> --dir <copy> --port <n>
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { applyOptionB } from "../../tooling/site-release/csp.mjs";
import { createStaticHost } from "../../tooling/site-release/static-host.mjs";

const { values } = parseArgs({
  options: {
    src: { type: "string" },
    dir: { type: "string" },
    port: { type: "string" },
  },
});
if (!values.src || !values.dir || !values.port) {
  throw new Error("--src, --dir and --port are required");
}
const src = path.resolve(values.src);
const dir = path.resolve(values.dir);
if (!fs.existsSync(path.join(src, "index.html"))) {
  throw new Error(`No export at ${src}: run \`pnpm build\` first.`);
}
fs.rmSync(dir, { recursive: true, force: true });
fs.cpSync(src, dir, { recursive: true });
applyOptionB(dir);

createStaticHost(dir).listen(Number(values.port), "127.0.0.1", () => {
  console.log(`static host: ${values.dir} on http://127.0.0.1:${values.port}`);
});
