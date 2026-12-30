import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { afterEach, describe, expect, it } from "vitest";
import { headersFile } from "./release.mjs";
import {
  checkCv,
  checkDenylist,
  checkLimits,
  checkLinks,
  checkMedia,
  checkScripts,
  denylistFrom,
  initialScripts,
  ownerOnlyMarkers,
  pageRequest,
  report,
  scanFiles,
} from "./verify.mjs";

let tmp;
afterEach(() => tmp && fs.rmSync(tmp, { recursive: true, force: true }));

function release(files) {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "site-verify-"));
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
    fs.writeFileSync(path.join(tmp, file), text);
  }
  return tmp;
}

describe("checkLinks", () => {
  it("accepts trailing-slash routes, files, relative and external links", () => {
    const dir = release({
      "index.html":
        '<a href="/en/">x</a><a href="https://example.org/">y</a><a href="#top">z</a>',
      "en/index.html":
        '<link href="/_next/static/a.css"/><a href="work/p/">p</a><img src="/favicon.ico"/>',
      "en/work/p/index.html": '<a href="../../">up</a>',
      "_next/static/a.css": "",
      "favicon.ico": "",
    });
    expect(checkLinks(dir)).toEqual({ checked: 5, findings: [] });
  });

  it("reports a broken link and a release without links", () => {
    expect(
      checkLinks(release({ "index.html": '<a href="/en/gone/">x</a>' }))
        .findings,
    ).toEqual([{ file: "index.html", detail: "broken internal link" }]);
    fs.rmSync(tmp, { recursive: true });
    expect(
      checkLinks(release({ "index.html": "<p>none</p>" })).findings,
    ).toHaveLength(1);
  });
});

describe("the images (story 15.2)", () => {
  const SHA = "a".repeat(64);
  const img = (...widths) =>
    `<img src="/media/${SHA}/${widths.at(-1)}.webp" srcSet="${widths
      .map((width) => `/media/${SHA}/${width}.webp ${width}w`)
      .join(", ")}" alt=""/>`;
  const file = (width) => `media/${SHA}/${width}.webp`;

  it("passes when files and addresses are the same set; other assets are not its business", () => {
    const dir = release({
      "en/index.html": img(320, 640),
      [file(320)]: "xx",
      [file(640)]: "xxx",
      "_next/static/media/font.woff2": "no page names it",
    });
    expect(checkMedia(dir)).toEqual({ files: 2, bytes: 5, findings: [] });
    expect(checkLinks(dir)).toEqual({ checked: 3, findings: [] });
  });

  it("finds an address without its file, in src and in srcset alone", () => {
    const dir = release({
      "en/index.html": img(320, 640),
      [file(640)]: "x",
    });
    expect(checkLinks(dir).findings).toEqual([
      { file: "en/index.html", detail: "broken internal link" },
    ]);
    fs.rmSync(path.join(dir, file(640)));
    expect(checkLinks(dir).findings).toHaveLength(3);
  });

  it("finds a file no page shows, and one that is no variant", () => {
    const dir = release({
      "en/index.html": `${img(320)}<a href="/media/${SHA}/640.webp">x</a>`,
      [file(320)]: "x",
      [file(640)]: "x",
      [`media/${SHA}/master.webp`]: "x",
      "media/photo.png": "x",
    });
    // A link to it is no picture on a page.
    expect(checkMedia(dir).findings).toEqual([
      { file: file(640), detail: "an image no page shows" },
      {
        file: `media/${SHA}/master.webp`,
        detail: "not an image variant's name",
      },
      { file: "media/photo.png", detail: "not an image variant's name" },
    ]);
  });
});

describe("the CV (story 20.3)", () => {
  const link = '<a href="/cv.pdf" download="A-CV.pdf">CV</a>';
  const PDF = "%PDF-1.4 %%EOF";
  const _headers = headersFile({ indexable: true, cvName: "A-CV.pdf" });
  const none = headersFile({ indexable: true });

  it("is a linked PDF with its headers, or nothing at all", () => {
    expect(
      checkCv(release({ "en/index.html": link, "cv.pdf": PDF, _headers })),
    ).toEqual({ bytes: PDF.length, findings: [] });
    fs.rmSync(tmp, { recursive: true });
    expect(
      checkCv(release({ "en/index.html": "<p>x</p>", _headers: none })),
    ).toEqual({ bytes: 0, findings: [] });
  });

  it.each([
    [
      "no page links it",
      { "cv.pdf": PDF, _headers, "en/index.html": "" },
      "no page links",
    ],
    [
      "it has no headers",
      { "cv.pdf": PDF, _headers: none, "en/index.html": link },
      "own response headers",
    ],
    [
      "it is no PDF",
      { "cv.pdf": "x", _headers, "en/index.html": link },
      "not a PDF",
    ],
    ["only its headers are left", { _headers, "en/index.html": "" }, "a rule"],
  ])("fails when %s", (_case, files, detail) => {
    expect(checkCv(release(files)).findings).toEqual([
      expect.objectContaining({ detail: expect.stringContaining(detail) }),
    ]);
  });

  it("is not read by the text scan", () => {
    const dir = release({ "cv.pdf": "%PDF-1.4 Quillfeather %%EOF" });
    expect(scanFiles(dir, { markers: [], denylist: ["quillfeather"] })).toEqual(
      { scanned: 0, findings: [] },
    );
  });
});

describe("checkLimits", () => {
  it("names the Pages limit a release is over", () => {
    const dir = release({ "a.html": "x", "b.webp": "xxxx", "c.txt": "x" });
    expect(checkLimits(dir)).toEqual({ files: 3, findings: [] });
    const { findings } = checkLimits(dir, { files: 2, bytes: 3 });
    expect(findings).toEqual([
      {
        file: "b.webp",
        detail: "larger than the Pages limit of 3 bytes per file",
      },
      { file: ".", detail: "3 files, over the Pages limit of 2" },
    ]);
    expect(report("limits", findings, ["a.html", "b.webp"], false)).toEqual([
      "limits: file #1: larger than the Pages limit of 3 bytes per file",
      "limits: .: 3 files, over the Pages limit of 2",
    ]);
  });
});

describe("the JavaScript budget (story 19.2)", () => {
  const PAGE = `<html><head>
    <script src="/_next/a.js" async=""></script>
    <script src="/_next/b.js?v=1" async=""></script>
    <script src="/_next/a.js"></script>
    <script src="/_next/old.js" noModule=""></script>
    <script>inline()</script></head></html>`;

  it("counts each external script once, without the legacy and inline ones", () => {
    expect(initialScripts(PAGE)).toEqual(["/_next/a.js", "/_next/b.js"]);
  });

  it("fails when it finds nothing to measure", () => {
    const dir = release({ "index.html": "<html></html>" });
    expect(checkScripts(dir).findings).toEqual([
      { file: ".", detail: "no script found: nothing measured" },
    ]);
  });

  it("sums gzip sizes and names the page that is over", () => {
    const code = "export const value = 1;\n".repeat(50);
    const dir = release({
      "index.html": PAGE,
      "en/index.html": "<html></html>",
      "_next/a.js": code,
      "_next/b.js": code,
      "_next/old.js": code,
    });
    const both = 2 * gzipSync(code, { level: 6 }).length;
    expect(checkScripts(dir, both)).toEqual({
      pages: 2,
      largest: both,
      findings: [],
    });
    expect(checkScripts(dir, both - 1).findings).toEqual([
      { file: "index.html", detail: expect.stringContaining(`${both} bytes`) },
    ]);
  });
});

describe("scanFiles", () => {
  const markers = ownerOnlyMarkers();

  it("covers the Owner-only governance field and internal names", () => {
    expect(markers).toContain("ndaSensitive");
    expect(markers).toContain("governance");
    expect(markers).not.toContain("evidenceLabel"); // public (FR-9)
    expect(markers).not.toContain("title");
  });

  it("covers an item's NDA approval and its time (story 16.1)", () => {
    expect(markers).toEqual(
      expect.arrayContaining(["nda", "checklistVersion", "confirmedAt"]),
    );
  });

  it("covers the Profile's Owner-only keys (story 13.3)", () => {
    for (const key of [
      "employerName",
      "employerDisclosure",
      "employerDescriptor",
      "ndaSensitive",
    ]) {
      expect(markers).toContain(key);
    }
    // A media asset's (story 15.2).
    for (const key of ["fileName", "uploadedAt"]) {
      expect(markers).toContain(key);
    }
    // The public model's resolved employer text is no marker.
    expect(markers).not.toContain("employer");
  });

  it("fails on a planted employer name key or a sentinel Anonymized name", () => {
    const dir = release({
      "en/index.html":
        '<script>self.__next_f.push([1,"{\\"employerName\\":\\"x\\"}"])</script>',
      "uk/index.html": "<p>Працював у QUILLFEATHER Analytics</p>",
      "en/work/index.html":
        '<p>"employer": "A synthetic analytics company"</p>',
    });
    const { findings } = scanFiles(dir, {
      markers,
      denylist: denylistFrom("Quillfeather Analytics\n"),
    });
    expect(findings).toEqual([
      {
        file: "en/index.html",
        detail: `Owner-only marker #${markers.indexOf("employerName")}`,
      },
      { file: "uk/index.html", detail: "denylist entry #0" },
    ]);
  });

  it("finds serialized markers in HTML, JSON and escaped RSC data", () => {
    const dir = release({
      "a.html":
        '<script>self.__next_f.push([1,"{\\"ndaSensitive\\":true}"])</script>',
      "b.txt": '{"governance": {}}',
      "c.html": "<p>Data governance and ndaSensitive prose are fine</p>",
      "d.png": '"ndaSensitive":',
    });
    const { scanned, findings } = scanFiles(dir, { markers, denylist: [] });
    expect(scanned).toBe(3);
    expect(findings.map((f) => f.file)).toEqual(["a.html", "b.txt"]);
  });

  it("finds denylist entries case-insensitively and never names the term", () => {
    const dir = release({ "en/index.html": "<p>Worked at ACME Corp</p>" });
    const { findings } = scanFiles(dir, {
      markers: [],
      denylist: denylistFrom("\n  acme corp \n\nOther\n"),
    });
    expect(findings).toEqual([
      { file: "en/index.html", detail: "denylist entry #0" },
    ]);
    const lines = report("scan", findings, ["en/index.html"], false);
    expect(lines).toEqual(["scan: file #0: denylist entry #0"]);
    expect(lines.join()).not.toMatch(/acme|en\/index/i);
  });
});

describe("a deployment needs a denylist", () => {
  const blank = [
    ["missing", undefined],
    ["empty", ""],
    ["blank lines only", " \n\t\r\n\n"],
  ];

  it.each(blank)("refuses one that is %s", (_, value) => {
    const findings = checkDenylist(denylistFrom(value), "production");
    expect(findings).toHaveLength(1);
    expect(report("scan", findings, [], false)[0]).toMatch(
      /^scan: \.: SITE_SCAN_DENYLIST has no entry/,
    );
  });

  it.each(blank)("lets a local run or CI go without (%s)", (_, value) => {
    expect(checkDenylist(denylistFrom(value), undefined)).toEqual([]);
  });

  it("accepts any number of entries", () => {
    for (const value of ["one", "\n one \n\n two \n"]) {
      expect(checkDenylist(denylistFrom(value), "production")).toEqual([]);
    }
  });

  // The command itself, as deploy-site.yml runs it. The tiny release fails
  // other gates too, so only the scan's lines are compared.
  it.each([
    ["production", undefined, true],
    ["production", " \n ", true],
    ["production", "Zyxwv Holdings", false],
    [undefined, undefined, false],
  ])("environment %s, denylist %j: refused %s", (environment, value, no) => {
    const dir = release({
      "index.html":
        '<link rel="canonical" href="https://site.example/en/"/><a href="/">x</a><p>Zyxwv Holdings</p>',
      "robots.txt": "User-Agent: *\nAllow: /\n",
      "sitemap.xml": "<urlset></urlset>",
      _headers: headersFile({ indexable: false }),
    });
    const env = { ...process.env };
    delete env.SITE_SCAN_DENYLIST;
    delete env.DEPLOY_ENVIRONMENT;
    if (value !== undefined) env.SITE_SCAN_DENYLIST = value;
    if (environment !== undefined) env.DEPLOY_ENVIRONMENT = environment;
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [
        new URL("./verify.mjs", import.meta.url).pathname,
        "--dir",
        dir,
        "--static",
      ],
      { env, encoding: "utf8" },
    );
    expect(stdout).toMatch(/^scan: \d+ text files, /m);
    expect(status).toBe(1);
    expect(stderr.includes("SITE_SCAN_DENYLIST has no entry")).toBe(no);
    // The log is public: an entry that was found stays a number.
    expect(stderr.includes("denylist entry #0")).toBe(
      value === "Zyxwv Holdings",
    );
    expect(stdout + stderr).not.toContain("Zyxwv");
  });
});

describe("pageRequest", () => {
  it.each([
    ["index.html", "/", 200],
    ["en/index.html", "/en/", 200],
    ["en/work/p/index.html", "/en/work/p/", 200],
    ["404.html", "/__release-verify-unknown/", 404],
    ["uk/404.html", "/uk/__release-verify-unknown/", 404],
  ])("%s -> %s (%i)", (file, route, status) => {
    expect(pageRequest(file)).toEqual({ route, status });
  });
});
