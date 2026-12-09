// Verify gate 2 of 4: the accessibility baseline. axe through Playwright
// Chromium on the five pages in config.json (gates.a11yPages), served from
// out/ by a minimal static server. Blocks on serious and critical
// violations only, with the product's tags (copied from e2e/support/axe.ts,
// AXE_TAGS and BLOCKING_IMPACTS; not imported, because the harness runs
// plain Node and must not load TypeScript from e2e/). The gate's time
// includes the browser launch.
//
//   node gates/a11y.mjs --out <apps/site/out> [--timings <file>]
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { config } from "../../lib/common.mjs";
import { gateArgs, runGate } from "../../lib/gate.mjs";

// Source: e2e/support/axe.ts (story 1.8, AD-20).
const AXE_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];
const BLOCKING_IMPACTS = new Set(["serious", "critical"]);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".ico": "image/x-icon", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".txt": "text/plain" };

function serve(root) {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let file = path.join(root, url);
    if (!file.startsWith(root)) return res.writeHead(403).end();
    if (url.endsWith("/")) file = path.join(file, "index.html");
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      res.writeHead(404, { "content-type": TYPES[".html"] });
      return res.end(fs.readFileSync(path.join(root, "404.html")));
    }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    res.end(fs.readFileSync(file));
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

const args = gateArgs();
await runGate("a11y", args, async () => {
  if (!args.out) throw new Error("--out is required");
  const { chromium } = await import("@playwright/test");
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  const server = await serve(path.resolve(args.out));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch();
  const findings = [];
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    for (const route of config().gates.a11yPages) {
      const res = await page.goto(origin + route);
      if (!res || res.status() !== 200) {
        findings.push(`${route}: HTTP ${res?.status()}`);
        continue;
      }
      const results = await new AxeBuilder({ page }).withTags(AXE_TAGS).analyze();
      for (const v of results.violations.filter((x) => BLOCKING_IMPACTS.has(x.impact ?? ""))) {
        findings.push(`${route}: [${v.impact}] ${v.id} (${v.nodes.length} node(s))`);
      }
    }
    console.log(`  a11y: ${config().gates.a11yPages.length} pages`);
  } finally {
    await browser.close();
    server.close();
  }
  return findings;
});
