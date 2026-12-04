// Deterministic synthetic workload for V2 (ticket Approach, "Workload").
//
//   node generate.mjs export   --version <N> --commit <sha40> --work <dir> [--omit <slug>]… [--force-fail scan]
//   node generate.mjs finalize --version <N> --commit <sha40> --out <apps/site/out> [--omit <slug>]…
//
// export: writes <dir>/export.json (exportSchema v1: 10 Projects, both
//   Locales; one fixed page carries the content version, so every version
//   changes it) and <dir>/owner-only.json (the anonymized real names and
//   Owner-only markers the scan gate looks for). The Owner-only data lives in
//   the generator's source model only and never travels in the export: the
//   export is written key by key from the public allowlist. `--force-fail
//   scan` plants one marker in a Project summary, so the scan gate must block.
// finalize (after `build:export`): writes out/media/<slug>.png, one directly
//   accessible media file per included Project (the schema has no media), and
//   out/version.json { contentVersion, commit }.
// Same arguments, same bytes.
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import zlib from "node:zlib";
import { config, isFullSha, isMain, writeJson } from "../lib/common.mjs";

const cfg = config().workload;
const PLANTED = "OWNER-ONLY";

/** Source model: public fields plus Owner-only governance that is never exported. */
export function sourceProjects() {
  return Array.from({ length: cfg.projects }, (_, i) => {
    const n = String(i + 1).padStart(2, "0");
    return {
      slug: `${cfg.slugPrefix}-${n}`,
      n,
      evidenceLabel: i % 3 === 0 ? "personal" : "commercial",
      technologies: [`Synthetic Tech ${String.fromCharCode(65 + (i % 6))}`, `Synthetic Tech ${String.fromCharCode(71 + (i % 5))}`],
      period: { start: { year: 2020 + (i % 6), month: 1 + (i % 12) } },
      ownerOnly: { realClientName: `Real-Client-Name-${n}`, privateNote: `${PLANTED} note ${n}` },
    };
  });
}

export function ownerOnlyTerms(projects = sourceProjects()) {
  return {
    anonymizedNames: projects.map((p) => p.ownerOnly.realClientName),
    markers: [PLANTED],
  };
}

const doc = (...paragraphs) => ({
  type: "doc",
  content: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
});

function localePage(p, locale, version, plant) {
  const en = locale === "en";
  const summary = [
    en ? `Synthetic Project ${p.n} for the V2 publication measurement.` : `Синтетичний проєкт ${p.n} для вимірювання публікації V2.`,
  ];
  if (p.slug === cfg.changedSlug) {
    summary.push(en ? `Synthetic content version ${version}.` : `Синтетична версія вмісту ${version}.`);
  }
  if (plant) summary.push(`${PLANTED}: ${p.ownerOnly.realClientName}`);
  return {
    lang: locale,
    fallback: false,
    route: { kind: "project", locale, slug: p.slug },
    title: en ? `Synthetic Project ${p.n}` : `Синтетичний проєкт ${p.n}`,
    summary: doc(...summary),
    role: doc(en ? "Synthetic role: sole builder." : "Синтетична роль: єдиний розробник."),
    keyOutcomes: doc(en ? "Synthetic outcome: the page is built from the export alone." : "Синтетичний результат: сторінку зібрано лише з експорту."),
  };
}

export function buildExport({ version, commit, omit = [], forceFail = null }) {
  const projects = sourceProjects().filter((p) => !omit.includes(p.slug));
  return {
    exportSchemaVersion: 1,
    contentVersion: version,
    commit,
    projects: projects.map((p, index) => ({
      kind: "project",
      slug: p.slug,
      availableLocales: ["en", "uk"],
      evidenceLabel: p.evidenceLabel,
      technologies: p.technologies,
      period: p.period,
      locales: {
        en: localePage(p, "en", version, forceFail === "scan" && index === 0),
        uk: localePage(p, "uk", version, false),
      },
    })),
  };
}

// A solid-colour 16×16 RGB PNG, colour derived from the slug.
function crcChunk(type, data) {
  const head = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([head, data])) >>> 0);
  return Buffer.concat([len, head, data, crc]);
}
export function png(slug, size = 16) {
  const hash = zlib.crc32(slug);
  const rgb = [hash & 0xff, (hash >>> 8) & 0xff, (hash >>> 16) & 0xff];
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const row = Buffer.from([0, ...Array.from({ length: size }, () => rgb).flat()]);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    crcChunk("IHDR", ihdr),
    crcChunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    crcChunk("IEND", Buffer.alloc(0)),
  ]);
}

function main() {
  const [mode, ...rest] = process.argv.slice(2);
  const { values } = parseArgs({
    args: rest,
    options: {
      version: { type: "string" },
      commit: { type: "string" },
      work: { type: "string" },
      out: { type: "string" },
      omit: { type: "string", multiple: true, default: [] },
      "force-fail": { type: "string" },
    },
  });
  const version = Number(values.version);
  if (!Number.isInteger(version) || version < 0) throw new Error("--version must be a non-negative integer");
  if (!isFullSha(values.commit)) throw new Error("--commit must be a full lowercase SHA-1");
  const forceFail = values["force-fail"] && values["force-fail"] !== "none" ? values["force-fail"] : null;
  if (forceFail && forceFail !== "scan") throw new Error("--force-fail supports only: scan");

  if (mode === "export") {
    if (!values.work) throw new Error("--work is required");
    const data = buildExport({ version, commit: values.commit, omit: values.omit, forceFail });
    writeJson(path.join(values.work, "export.json"), data);
    writeJson(path.join(values.work, "owner-only.json"), ownerOnlyTerms());
    console.log(`generate: export v${version}, ${data.projects.length} Projects${values.omit.length ? `, omitted ${values.omit.join(",")}` : ""}${forceFail ? ", planted scan marker" : ""}`);
  } else if (mode === "finalize") {
    if (!values.out || !fs.existsSync(values.out)) throw new Error("--out must name the built export directory");
    const slugs = sourceProjects().map((p) => p.slug).filter((s) => !values.omit.includes(s));
    fs.mkdirSync(path.join(values.out, "media"), { recursive: true });
    for (const slug of slugs) fs.writeFileSync(path.join(values.out, "media", `${slug}.png`), png(slug));
    writeJson(path.join(values.out, "version.json"), { contentVersion: version, commit: values.commit });
    console.log(`generate: finalize v${version}, ${slugs.length} media files and version.json`);
  } else {
    throw new Error("usage: generate.mjs export|finalize …");
  }
}

if (isMain(import.meta.url)) main();
