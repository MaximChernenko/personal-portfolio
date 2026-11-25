// Builds one fixture release: RELEASE=R1|R2|R3 [HEAD_SCRIPTS=inline|external].
// Output: out/ (Next's export) copied to releases/<RELEASE>[-external]/.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { localeScript, themeScript } from "../lib/head-scripts.mjs";
import { solidPng } from "../lib/png.mjs";
import { LOCALES, headScripts, release, releaseColour, workSlugs } from "../lib/release.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...parts) => path.join(root, ...parts);
const rm = (p) => fs.rmSync(p, { recursive: true, force: true });

const rel = release();
const mode = headScripts();

// 1. Generated public files: the media variant (absent in R3) and, for the
//    external option, the head scripts as files.
rm(at("out"));
rm(at("public"));
fs.mkdirSync(at("public"), { recursive: true });
if (workSlugs().includes("b")) {
  fs.mkdirSync(at("public/media"), { recursive: true });
  fs.writeFileSync(at("public/media/project-b-640.png"), solidPng(64, 32, releaseColour()));
}
if (mode === "external") {
  fs.mkdirSync(at("public/v1-head"), { recursive: true });
  fs.writeFileSync(at("public/v1-head/theme.js"), themeScript);
  fs.writeFileSync(at("public/v1-head/locale.js"), localeScript);
}

// 2. Next build (static export).
const next = spawnSync(process.execPath, [at("node_modules/next/dist/bin/next"), "build"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1" },
});
if (next.status !== 0) process.exit(next.status ?? 1);

// 3. Per-locale 404 files: out/<locale>/404/index.html -> out/<locale>/404.html.
//    The /<locale>/404/ route itself is removed so it never answers 200.
for (const locale of LOCALES) {
  fs.renameSync(at("out", locale, "404", "index.html"), at("out", locale, "404.html"));
  rm(at("out", locale, "404"));
}

// 4. Keep the tree for comparison and deployment.
const name = mode === "external" ? `${rel}-external` : rel;
rm(at("releases", name));
fs.mkdirSync(at("releases"), { recursive: true });
fs.cpSync(at("out"), at("releases", name), { recursive: true });

// 5. Self-check of the release-specific outputs.
const has = (p) => fs.existsSync(at("releases", name, p));
const version = JSON.parse(fs.readFileSync(at("releases", name, "version.json"), "utf8"));
const summary = {
  release: name,
  version,
  workB: has("en/work/b/index.html"),
  media: has("media/project-b-640.png"),
  og: has("og/project-a.png"),
  notFound: ["404.html", "en/404.html", "uk/404.html"].filter(has),
  sitemap: has("sitemap.xml"),
  robots: has("robots.txt"),
  rsc: has("en/work/a/index.txt"),
};
const expectB = rel !== "R3";
if (summary.workB !== expectB || summary.media !== expectB || version.release !== rel) {
  console.error("Release self-check failed", summary);
  process.exit(1);
}
console.log(JSON.stringify(summary));
