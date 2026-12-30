import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inlineScripts, sha256, withMetaCsp } from "./csp.mjs";
import {
  headersFile,
  prepareRelease,
  releaseSettings,
  versionFile,
} from "./release.mjs";

const COMMIT = "a".repeat(40);
const PAGE =
  '<!DOCTYPE html><html><head><meta charSet="utf-8"/><script>one()</script>' +
  '<script src="/_next/static/a.js"></script></head><body><script>two()</script></body></html>';

let tmp;
afterEach(() => tmp && fs.rmSync(tmp, { recursive: true, force: true }));

/** The Homepage as the build writes it: `PAGE` with its canonical link. */
const home = (origin) =>
  PAGE.replace(
    "</head>",
    `<link rel="canonical" href="${origin}/en/"/></head>`,
  );
const DOMAIN = "https://site.example.test";
const PAGES_DEV = "https://portfolio-site.pages.dev";
const ROBOTS = "User-Agent: *\nAllow: /\n";
/** The files that say what a build was built for (story 18.1). */
const built = (origin, indexable) => ({
  "index.html": home(origin),
  "robots.txt": indexable
    ? `${ROBOTS}\nSitemap: ${origin}/sitemap.xml\n`
    : ROBOTS,
});

function exportDir(files) {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "site-release-"));
  const out = path.join(tmp, "out");
  for (const [file, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.writeFileSync(path.join(out, file), text);
  }
  return out;
}

describe("withMetaCsp", () => {
  it("puts the policy with every inline-script hash before the first script", () => {
    const html = withMetaCsp(PAGE, "page");
    const meta = html.indexOf('http-equiv="Content-Security-Policy"');
    expect(meta).toBeGreaterThan(0);
    expect(meta).toBeLessThan(html.indexOf("<script"));
    for (const script of ["one()", "two()"]) {
      expect(html).toContain(`'${sha256(script)}'`);
    }
    expect(inlineScripts(PAGE)).toEqual(["one()", "two()"]);
    expect(html).not.toContain("unsafe-inline");
  });

  it("refuses a file that already holds a CSP or has no single charset", () => {
    expect(() => withMetaCsp(withMetaCsp(PAGE, "p"), "p")).toThrow(
      /already holds a CSP/,
    );
    expect(() => withMetaCsp("<html><head></head></html>", "p")).toThrow(
      /charset/,
    );
  });
});

describe("headersFile", () => {
  it("sets the security headers, frame-ancestors and the cache policy", () => {
    const text = headersFile({ indexable: false });
    expect(text).toContain("  Strict-Transport-Security: max-age=31536000");
    expect(text).toContain("  X-Content-Type-Options: nosniff");
    expect(text).toContain("  Content-Security-Policy: frame-ancestors 'none'");
    expect(text).toContain("  X-Robots-Tag: noindex, nofollow");
    expect(text).toMatch(
      /\/_next\/static\/\*\n {2}Cache-Control: public, max-age=31536000, immutable/,
    );
    expect(text).toMatch(/\/version\.json\n {2}Cache-Control: no-store/);
  });

  it("never sets one header twice on a path (Pages would join them)", () => {
    const rules = headersFile({ indexable: false })
      .split("\n")
      .filter((line) => !line.startsWith("#") && line !== "");
    const names = (route) => {
      const start = rules.indexOf(route);
      const lines = [];
      for (const line of rules.slice(start + 1)) {
        if (!line.startsWith("  ")) break;
        lines.push(line.trim().split(":")[0].toLowerCase());
      }
      return lines;
    };
    const site = names("/*");
    for (const route of ["/_next/static/*", "/version.json"]) {
      for (const name of names(route)) expect(site).not.toContain(name);
    }
  });

  it("says noindex on the pages.dev addresses only, once the site is indexable (story 18.1)", () => {
    const [site, ...rest] = headersFile({ indexable: true }).split(
      "\nhttps://",
    );
    expect(site).toContain("\n/*\n");
    expect(site).not.toContain("X-Robots-Tag");
    expect(rest).toEqual([
      ":project.pages.dev/*\n  X-Robots-Tag: noindex, nofollow",
      ":version.:project.pages.dev/*\n  X-Robots-Tag: noindex, nofollow\n",
    ]);
  });
});

describe("the CV's headers (story 20.3)", () => {
  const cvName = "Maksym-Chernenko-CV.pdf";
  const rule = [
    "/cv.pdf",
    `  Content-Disposition: attachment; filename="${cvName}"`,
    "  Cache-Control: public, max-age=0, must-revalidate",
    "  X-Robots-Tag: noindex, nofollow",
    "",
  ].join("\n");

  it.each([true, false])(
    "make it an attachment that is revalidated and never listed (indexable: %s)",
    (indexable) => {
      expect(headersFile({ indexable, cvName })).toContain(`\n${rule}`);
    },
  );

  it("are not there without one", () => {
    expect(headersFile({ indexable: true })).not.toMatch(/cv|attachment/);
  });
});

describe("releaseSettings (story 18.1, D1, G4)", () => {
  const settings = (origin, indexable, environment) =>
    releaseSettings(exportDir(built(origin, indexable)), environment);

  it("reads the settings back from the build", () => {
    expect(settings(DOMAIN, true, "production")).toEqual({
      origin: DOMAIN,
      indexable: true,
    });
    // Production before the Owner's switch, and staging: not indexable.
    expect(settings(DOMAIN, false, "production").indexable).toBe(false);
    expect(settings(PAGES_DEV, false, "staging")).toEqual({
      origin: PAGES_DEV,
      indexable: false,
    });
  });

  it("refuses the contradictions and an unknown environment", () => {
    expect(() => settings(DOMAIN, true, "staging")).toThrow(/staging never/);
    for (const indexable of [true, false]) {
      expect(() => settings(PAGES_DEV, indexable, "production")).toThrow(
        /pages\.dev/,
      );
    }
    expect(() => settings(DOMAIN, false, "preview")).toThrow(/environment/);
  });

  it("refuses a build that does not say what it is", () => {
    const files = built(DOMAIN, false);
    for (const broken of [
      { "index.html": files["index.html"] },
      { ...files, "index.html": PAGE },
      {
        ...files,
        "index.html": files["index.html"].replace(DOMAIN, ""),
      },
    ]) {
      expect(() => releaseSettings(exportDir(broken), "staging")).toThrow();
    }
  });
});

describe("versionFile", () => {
  it("holds the content version and the full commit", () => {
    expect(JSON.parse(versionFile(7, COMMIT))).toEqual({
      contentVersion: 7,
      commit: COMMIT,
    });
    expect(() => versionFile(-1, COMMIT)).toThrow();
    expect(() => versionFile(1, "abc")).toThrow();
  });
});

describe("prepareRelease", () => {
  it("copies the export with the CSP, _headers and version.json, leaving it unchanged", () => {
    const out = exportDir({
      ...built(PAGES_DEV, false),
      "en/index.html": PAGE,
      "_next/static/a.js": "x",
    });
    const dest = path.join(tmp, "release");
    const pages = prepareRelease({
      out,
      dest,
      contentVersion: 3,
      commit: COMMIT,
      environment: "staging",
      media: [],
    });
    expect(pages).toBe(2);
    expect(fs.readFileSync(path.join(out, "en/index.html"), "utf8")).toBe(PAGE);
    expect(fs.readFileSync(path.join(dest, "en/index.html"), "utf8")).toContain(
      'http-equiv="Content-Security-Policy"',
    );
    expect(fs.readFileSync(path.join(dest, "_headers"), "utf8")).toBe(
      headersFile({ indexable: false }),
    );
    expect(
      JSON.parse(fs.readFileSync(path.join(dest, "version.json"), "utf8")),
    ).toEqual({ contentVersion: 3, commit: COMMIT });
  });

  it.each(["_headers", "_redirects", "_worker.js", "version.json"])(
    "refuses an export that holds %s",
    (name) => {
      const out = exportDir({ ...built(PAGES_DEV, false), [name]: "x" });
      expect(() =>
        prepareRelease({
          out,
          dest: path.join(tmp, "release"),
          contentVersion: 1,
          commit: COMMIT,
          environment: "staging",
          media: [],
        }),
      ).toThrow(name);
    },
  );

  it("releases nothing when the build contradicts the environment", () => {
    const dest = () => path.join(tmp, "release");
    const out = exportDir(built(DOMAIN, true));
    const release = (environment) =>
      prepareRelease({
        out,
        dest: dest(),
        contentVersion: 1,
        commit: COMMIT,
        environment,
        media: [],
      });
    expect(() => release("staging")).toThrow(/staging never/);
    expect(fs.existsSync(dest())).toBe(false);
    release("production");
    expect(fs.readFileSync(path.join(dest(), "_headers"), "utf8")).toBe(
      headersFile({ indexable: true }),
    );
  });

  // Story 20.3.
  describe("the CV is exactly the export's", () => {
    const PDF = "%PDF-1.4 synthetic %%EOF";
    const cv = {
      sha256: createHash("sha256").update(PDF).digest("hex"),
      name: "A-CV.pdf",
    };
    const run = (files, named) => {
      const out = exportDir({ ...built(DOMAIN, true), ...files });
      const dest = path.join(tmp, "release");
      prepareRelease({
        out,
        dest,
        contentVersion: 1,
        commit: COMMIT,
        environment: "production",
        media: [],
        cv: named,
      });
      return dest;
    };

    it("ships it, byte for byte, with its headers", () => {
      const dest = run({ "cv.pdf": PDF }, cv);
      expect(fs.readFileSync(path.join(dest, "cv.pdf"), "utf8")).toBe(PDF);
      expect(fs.readFileSync(path.join(dest, "_headers"), "utf8")).toBe(
        headersFile({ indexable: true, cvName: cv.name }),
      );
    });

    it.each([
      ["it is missing", {}, cv, "the CV is missing"],
      ["it is another file", { "cv.pdf": "%PDF-old" }, cv, "not the export's"],
      ["the export names none", { "cv.pdf": PDF }, undefined, "names no CV"],
    ])("refuses the release when %s", (_case, files, named, message) => {
      expect(() => run(files, named)).toThrow(message);
      expect(fs.existsSync(path.join(tmp, "release"))).toBe(false);
    });
  });

  // Story 15.2: the last gate that still has the export.
  describe("the images are exactly the export's", () => {
    const A = `/media/${"a".repeat(64)}/320.webp`;
    const B = `/media/${"b".repeat(64)}/320.webp`;
    const prepare = (files, media) => {
      const out = exportDir({
        ...built(PAGES_DEV, false),
        // Another static asset, which this check leaves alone.
        "_next/static/media/font.woff2": "x",
        ...Object.fromEntries(files.map((file) => [file.slice(1), "x"])),
      });
      const dest = path.join(tmp, "release");
      const run = () =>
        prepareRelease({
          out,
          dest,
          contentVersion: 1,
          commit: COMMIT,
          environment: "staging",
          media,
        });
      return { run, dest };
    };

    it("ships them", () => {
      const { run, dest } = prepare([A, B], [A, B]);
      run();
      for (const file of [A, B]) {
        expect(fs.existsSync(path.join(dest, file))).toBe(true);
      }
    });

    it.each([
      ["a listed one is missing", [A], [A, B], "1 missing, 0 not listed"],
      ["one is not listed", [A, B], [A], "0 missing, 1 not listed"],
      ["an earlier build left one", [B], [], "0 missing, 1 not listed"],
      [
        "another file lies between them",
        [A, "/media/master.webp"],
        [A],
        "0 missing, 1 not listed",
      ],
    ])("refuses the release when %s", (_case, files, media, message) => {
      const { run, dest } = prepare(files, media);
      expect(run).toThrow(message);
      expect(fs.existsSync(dest)).toBe(false);
    });
  });
});
