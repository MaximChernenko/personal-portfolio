import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  checkLinks,
  denylistFrom,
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

describe("scanFiles", () => {
  const markers = ownerOnlyMarkers();

  it("covers the Owner-only governance field and internal names", () => {
    expect(markers).toContain("ndaSensitive");
    expect(markers).toContain("governance");
    expect(markers).not.toContain("evidenceLabel"); // public (FR-9)
    expect(markers).not.toContain("title");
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
