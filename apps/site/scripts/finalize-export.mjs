// Moves the per-locale not-found bodies into place after `next build` (story
// 6.6, R15, AD-12), the shape V1 proved on the host:
// - out/<locale>/404/index.html -> out/<locale>/404.html, then the whole
//   out/<locale>/404/ directory (with its RSC payloads) is deleted, so the
//   /<locale>/404/ route never answers 200;
// - out/en/404.html is copied over out/404.html, the root not-found body for
//   locale-less paths, replacing Next's default one (whose inline styles the
//   CSP blocks: SP-F3 D1); Next's own /404/ and /_not-found/ routes go too.
// The host serves the nearest 404.html with a 404 status; whether the real
// host does so for this build is verified in 4.4, 9.17 and 9.13.
// Then it copies the images (story 15.2, AD-16): exactly the files the export
// lists (`exportMediaFiles`), from SITE_MEDIA_DIR (`<sha256>/<width>.webp`) to
// out/media/, and the Profile's CV (story 20.3), if the export names one, from
// `cv.pdf` there to out/cv.pdf, when its bytes have the export's hash. Anything
// else in that folder stays out. An export without images and without a CV
// needs no SITE_MEDIA_DIR.
// Any failure (a missing file, a failed rename or copy) deletes the whole
// out/ and exits non-zero, so a failed `build:export` never leaves a
// half-finalized export behind (story 6.1 rule).
//
//   SITE_EXPORT_FILE=<export.json> SITE_MEDIA_DIR=<dir> \
//     node scripts/finalize-export.mjs [out dir]   (default: ./out)
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  CV_PATH,
  exportMediaFiles,
  exportSchema,
  LOCALES,
} from "@portfolio/contracts";

const out = path.resolve(process.argv[2] ?? "out");
// NO_PROJECTS_PARAM in app/site-export.ts (this script runs as plain Node and
// cannot import TypeScript); the empty-export build test checks the result.
const NO_PROJECTS_PARAM = "_no-projects";

function must(file) {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error(
      `finalize-export: ${path.relative(process.cwd(), file)} is missing`,
    );
  }
  return file;
}

/** Copies the export's images and CV into the finished export. */
function copyMedia() {
  const exportFile = process.env.SITE_EXPORT_FILE;
  if (!exportFile)
    throw new Error("finalize-export: SITE_EXPORT_FILE is not set");
  // The file `next build` has just validated.
  const data = exportSchema.parse(
    JSON.parse(fs.readFileSync(exportFile, "utf8")),
  );
  const files = exportMediaFiles(data);
  const { cv } = data.profile;
  const target = path.join(out, "media");
  if (fs.existsSync(target)) {
    throw new Error("finalize-export: out/media exists before the copy");
  }
  if (fs.existsSync(path.join(out, CV_PATH))) {
    throw new Error("finalize-export: out/cv.pdf exists before the copy");
  }
  if (files.length === 0 && cv === undefined) return { images: 0, cv: false };
  const source = process.env.SITE_MEDIA_DIR;
  if (!source) {
    throw new Error(
      "finalize-export: SITE_MEDIA_DIR is not set, and the export has files",
    );
  }
  for (const file of files) {
    const from = must(
      path.join(source, path.posix.relative("/media", file.path)),
    );
    const to = path.join(out, file.path);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }
  if (cv !== undefined) {
    const from = must(path.join(source, CV_PATH));
    const hash = createHash("sha256").update(fs.readFileSync(from));
    if (hash.digest("hex") !== cv.sha256) {
      throw new Error("finalize-export: cv.pdf is not the export's file");
    }
    fs.copyFileSync(from, path.join(out, CV_PATH));
  }
  return { images: files.length, cv: cv !== undefined };
}

let copied;
try {
  for (const locale of LOCALES) {
    const routeDir = path.join(out, locale, "404");
    fs.renameSync(
      must(path.join(routeDir, "index.html")),
      path.join(out, locale, "404.html"),
    );
    fs.rmSync(routeDir, { recursive: true });
  }
  fs.copyFileSync(
    must(path.join(out, "en", "404.html")),
    path.join(out, "404.html"),
  );
  for (const nextRoute of ["404", "_not-found"]) {
    fs.rmSync(path.join(out, nextRoute), { recursive: true, force: true });
  }
  // An export with no Project, or with no ADR in any of them, builds one
  // reserved, not-found parameter for that route (NO_PROJECTS_PARAM in
  // app/[locale]/work/[slug]/page.tsx, story 9.15, and its
  // adr/[number]/page.tsx, story 14.2): its output goes, and so does a
  // then-empty work/ directory.
  for (const locale of LOCALES) {
    const work = path.join(out, locale, "work");
    fs.rmSync(path.join(work, NO_PROJECTS_PARAM), {
      recursive: true,
      force: true,
    });
    if (fs.existsSync(work) && fs.readdirSync(work).length === 0) {
      fs.rmSync(work, { recursive: true });
    }
  }
  copied = copyMedia();
} catch (error) {
  fs.rmSync(out, { recursive: true, force: true });
  console.error(error instanceof Error ? error.message : String(error));
  console.error("finalize-export: failed; out/ deleted");
  process.exit(1);
}
console.log(
  `finalize-export: 404.html, en/404.html, uk/404.html, ${copied.images} image files and ${copied.cv ? "the CV" : "no CV"} in place`,
);
