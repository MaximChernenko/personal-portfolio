import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { headersFile } from "./release.mjs";
import { checkSeo, isPagesDev, pageSeo } from "./seo.mjs";
import { report } from "./verify.mjs";

const SITE = "https://site.example.test";

let tmp;
afterEach(() => tmp && fs.rmSync(tmp, { recursive: true, force: true }));

function page({ canonical, languages = {}, image, noindex = false }) {
  return [
    "<html><head>",
    noindex && '<meta name="robots" content="noindex"/>',
    canonical && `<link rel="canonical" href="${canonical}"/>`,
    ...Object.entries(languages).map(
      ([lang, href]) =>
        `<link rel="alternate" hrefLang="${lang}" href="${href}"/>`,
    ),
    image && `<meta property="og:image" content="${image}"/>`,
    image && `<meta name="twitter:image" content="${image}"/>`,
    // In the body, so no tag of the page's.
    '</head><body><p>rel="canonical"</p></body></html>',
  ]
    .filter(Boolean)
    .join("");
}

const pair = (route) => ({
  en: `${SITE}/en/${route}`,
  uk: `${SITE}/uk/${route}`,
  "x-default": `${SITE}/en/${route}`,
});

/** A release with a bilingual Homepage, one English Project and its fallback. */
function files(indexable = true) {
  const listed = [`${SITE}/en/`, `${SITE}/uk/`, `${SITE}/en/work/p/`];
  const project = (locale) =>
    page({
      canonical: `${SITE}/en/work/p/`,
      image: `${SITE}/${locale}/work/p/og.png`,
    });
  return {
    "index.html": page({
      canonical: `${SITE}/en/`,
      image: `${SITE}/en/og.png`,
    }),
    "en/index.html": page({
      canonical: `${SITE}/en/`,
      languages: pair(""),
      image: `${SITE}/en/og.png`,
    }),
    "uk/index.html": page({
      canonical: `${SITE}/uk/`,
      languages: pair(""),
      image: `${SITE}/uk/og.png`,
    }),
    "en/work/p/index.html": project("en"),
    "uk/work/p/index.html": project("uk"),
    "404.html": page({ noindex: true }),
    "uk/404.html": page({ noindex: true }),
    "en/og.png": "x",
    "uk/og.png": "x",
    "en/work/p/og.png": "x",
    "uk/work/p/og.png": "x",
    "sitemap.xml": `<urlset>${(indexable ? listed : [])
      .map((url) => `<url><loc>${url}</loc></url>`)
      .join("")}</urlset>`,
    "robots.txt": `User-Agent: *\nAllow: /\n${
      indexable ? `\nSitemap: ${SITE}/sitemap.xml\n` : ""
    }`,
    _headers: headersFile({ indexable }),
  };
}

function check(all) {
  if (tmp) fs.rmSync(tmp, { recursive: true, force: true });
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "site-seo-"));
  for (const [file, text] of Object.entries(all)) {
    if (text === undefined) continue;
    fs.mkdirSync(path.dirname(path.join(tmp, file)), { recursive: true });
    fs.writeFileSync(path.join(tmp, file), text);
  }
  return checkSeo(tmp);
}

describe("checkSeo (story 18.1, D9)", () => {
  it("passes a consistent site, indexable or not", () => {
    expect(check(files(true))).toEqual({
      pages: 5,
      listed: 3,
      indexable: true,
      findings: [],
    });
    expect(check(files(false))).toEqual({
      pages: 5,
      listed: 0,
      indexable: false,
      findings: [],
    });
  });

  it.each([true, false])(
    "wants the CV's own noindex, exactly while there is one (story 20.3, indexable: %s)",
    (indexable) => {
      const headers = headersFile({ indexable, cvName: "A-CV.pdf" });
      const findings = (over) =>
        check({ ...files(indexable), ...over }).findings;
      const wrong = [
        {
          file: "_headers",
          detail: "a CV without its own noindex, or that rule without a CV",
        },
      ];
      expect(findings({ "cv.pdf": "x", _headers: headers })).toEqual([]);
      expect(findings({ "cv.pdf": "x" })).toEqual(wrong);
      expect(findings({ _headers: headers })).toEqual(wrong);
    },
  );

  const EN = `${SITE}/en/og.png`;
  const PROJECT = "en/work/p/index.html";
  it.each([
    [
      "a page without a canonical",
      { [PROJECT]: page({ image: `${SITE}/en/work/p/og.png` }) },
      [PROJECT, "not exactly one canonical address"],
    ],
    [
      "a relative canonical",
      {
        [PROJECT]: page({
          canonical: "/en/work/p/",
          image: `${SITE}/en/work/p/og.png`,
        }),
      },
      [PROJECT, "a canonical address that is no page of this site's own"],
    ],
    [
      "a canonical on another origin",
      {
        [PROJECT]: page({
          canonical: "https://other.example/en/work/p/",
          image: `${SITE}/en/work/p/og.png`,
        }),
      },
      [PROJECT, "a canonical address that is no page of this site's own"],
    ],
    [
      "a canonical that is another page",
      {
        [PROJECT]: page({
          canonical: `${SITE}/en/`,
          image: `${SITE}/en/work/p/og.png`,
        }),
      },
      [PROJECT, "a canonical address that is another page"],
    ],
    [
      "a page in both languages without alternates",
      {
        "en/index.html": page({ canonical: `${SITE}/en/`, image: EN }),
        "uk/index.html": page({
          canonical: `${SITE}/uk/`,
          image: `${SITE}/uk/og.png`,
        }),
      },
      [
        "en/index.html",
        "no alternates on a page that exists in both languages",
      ],
    ],
    [
      "an alternate that is an English Fallback (G2)",
      {
        [PROJECT]: page({
          canonical: `${SITE}/en/work/p/`,
          languages: pair("work/p/"),
          image: `${SITE}/en/work/p/og.png`,
        }),
      },
      [PROJECT, "an alternate that is no page of its own"],
    ],
    [
      "alternates on a fallback itself",
      {
        "uk/work/p/index.html": page({
          canonical: `${SITE}/en/work/p/`,
          languages: pair("work/p/"),
          image: `${SITE}/uk/work/p/og.png`,
        }),
      },
      ["uk/work/p/index.html", "alternates on a page that is not its own"],
    ],
    [
      "an alternate that does not answer",
      {
        "uk/index.html": page({
          canonical: `${SITE}/uk/`,
          image: `${SITE}/uk/og.png`,
        }),
      },
      ["en/index.html", "an alternate that does not name the page back"],
    ],
    [
      "alternates that leave the page itself out",
      {
        "en/index.html": page({
          canonical: `${SITE}/en/`,
          languages: { ...pair(""), en: `${SITE}/uk/` },
          image: EN,
        }),
      },
      ["en/index.html", "alternates that do not name the page itself"],
    ],
    [
      "alternates without x-default",
      {
        "en/index.html": page({
          canonical: `${SITE}/en/`,
          languages: { en: `${SITE}/en/`, uk: `${SITE}/uk/` },
          image: EN,
        }),
      },
      ["en/index.html", "alternates that are incomplete or repeated"],
    ],
    [
      "a not-found body that may be indexed (D5)",
      { "404.html": page({}) },
      ["404.html", "a not-found body without noindex"],
    ],
    [
      "a not-found body with a preview",
      { "404.html": page({ noindex: true, image: EN }) },
      ["404.html", "a not-found body with a canonical, alternate or preview"],
    ],
    [
      "a page that says noindex itself",
      {
        [PROJECT]: page({
          canonical: `${SITE}/en/work/p/`,
          image: `${SITE}/en/work/p/og.png`,
          noindex: true,
        }),
      },
      [PROJECT, "a page with its own noindex"],
    ],
    [
      "a page without a preview",
      { [PROJECT]: page({ canonical: `${SITE}/en/work/p/` }) },
      [PROJECT, "no link preview image"],
    ],
    [
      "a preview without its file",
      { "uk/og.png": undefined },
      ["uk/index.html", "a link preview image without its file"],
    ],
    [
      "an image without its page",
      { "en/work/gone/og.png": "x" },
      ["en/work/gone/og.png", "a link preview image without its page"],
    ],
    [
      "an address missing from the sitemap",
      { "sitemap.xml": `<loc>${SITE}/en/</loc>` },
      ["sitemap.xml", "not exactly the pages that are their own canonical"],
    ],
    [
      "a fallback in the sitemap",
      {
        "sitemap.xml": files()["sitemap.xml"].replace(
          "</urlset>",
          `<loc>${SITE}/uk/work/p/</loc></urlset>`,
        ),
      },
      ["sitemap.xml", "not exactly the pages that are their own canonical"],
    ],
    ["no sitemap", { "sitemap.xml": undefined }, [".", "no sitemap.xml"]],
    [
      "another site's sitemap",
      { "robots.txt": "Sitemap: https://other.example/sitemap.xml\n" },
      ["robots.txt", "not this site's sitemap"],
    ],
    [
      "a page crawlers may not fetch",
      {
        "robots.txt": `User-Agent: *\nDisallow: /uk/\nSitemap: ${SITE}/sitemap.xml\n`,
      },
      ["robots.txt", "a page crawlers may not fetch: its noindex is unseen"],
    ],
    [
      "noindex on the domain of an indexable site",
      { _headers: headersFile({ indexable: false }) },
      [
        "_headers",
        "noindex on the domain of an indexable site, or missing on pages.dev",
      ],
    ],
  ])("finds %s", (_case, change, [file, detail]) => {
    expect(check({ ...files(), ...change }).findings).toContainEqual({
      file,
      detail,
    });
  });

  it("finds a site that is not indexable but offers itself (G4)", () => {
    const site = files(false);
    expect(
      check({ ...site, "sitemap.xml": files(true)["sitemap.xml"] }).findings,
    ).toEqual([
      {
        file: "sitemap.xml",
        detail: "addresses on a site that is not indexable",
      },
    ]);
    for (const _headers of [undefined, headersFile({ indexable: true })]) {
      expect(check({ ...site, _headers }).findings).toEqual([
        {
          file: "_headers",
          detail: "no noindex on a site that is not indexable",
        },
      ]);
    }
  });

  it("names a file by its number, as the other gates do", () => {
    const { findings } = check({ ...files(), "404.html": page({}) });
    const lines = report("seo", findings, ["404.html"], false);
    expect(lines).toEqual(["seo: file #0: a not-found body without noindex"]);
  });
});

describe("pageSeo", () => {
  it("reads the head's tags whatever their attribute case and escapes", () => {
    expect(
      pageSeo(
        '<head><link hrefLang="en" rel="alternate" href="https://x.test/?a&amp;b"/></head>',
      ).alternates,
    ).toEqual([["en", "https://x.test/?a&b"]]);
  });
});

it("isPagesDev knows Cloudflare's domain from one that ends like it", () => {
  expect(isPagesDev("https://a.b.pages.dev")).toBe(true);
  expect(isPagesDev("https://my-pages.dev")).toBe(false);
});
