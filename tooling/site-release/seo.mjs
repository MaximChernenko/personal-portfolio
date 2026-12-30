// What a built site says to search engines and link previews (story 18.1; D1
// to D6, D9, G2), read from its files alone: the settings the release's
// `_headers` follow (./release.mjs) and Verify's SEO gate (./verify.mjs).
import fs from "node:fs";
import path from "node:path";
import { CV_PATH } from "@portfolio/contracts";
import { htmlFiles } from "./csp.mjs";

/** The header that keeps a response out of search results. */
export const NOINDEX = "X-Robots-Tag: noindex, nofollow";

/**
 * Pages' `_headers` rules for the addresses an indexable site must not be
 * listed under: the project's own pages.dev host and every deployment's.
 */
export const PAGES_DEV_RULES = [
  "https://:project.pages.dev/*",
  "https://:version.:project.pages.dev/*",
];

/** Whether `origin` is Cloudflare's shared domain, not the site's own. */
export const isPagesDev = (origin) =>
  /(?:^|\.)pages\.dev$/.test(new URL(origin).hostname);

const ENTITIES = { amp: "&", quot: '"', "#x27": "'", lt: "<", gt: ">" };
const unescapeHtml = (text) =>
  text.replace(/&(amp|quot|#x27|lt|gt);/g, (_, name) => ENTITIES[name]);

/** The attributes of every `<tag …>` in the page's <head>, in lowercase. */
function headTags(html, tag) {
  const head = html.slice(0, html.indexOf("</head>"));
  return [...head.matchAll(new RegExp(`<${tag}\\s([^>]*)>`, "g"))].map(
    ([, attributes]) =>
      Object.fromEntries(
        [...attributes.matchAll(/([\w:-]+)="([^"]*)"/g)].map(
          ([, name, value]) => [name.toLowerCase(), unescapeHtml(value)],
        ),
      ),
  );
}

/** One HTML file's canonical and alternate links, previews and robots tag. */
export function pageSeo(html) {
  const links = headTags(html, "link");
  const metas = headTags(html, "meta");
  const contents = (key, names) =>
    metas.filter((meta) => names.includes(meta[key])).map((m) => m.content);
  return {
    canonicals: links
      .filter((link) => link.rel === "canonical")
      .map((link) => link.href),
    alternates: links
      .filter((link) => link.rel === "alternate" && link.hreflang)
      .map((link) => [link.hreflang, link.href]),
    images: [
      ...contents("property", ["og:image"]),
      ...contents("name", ["twitter:image"]),
    ],
    noindex: contents("name", ["robots"]).some((c) => /\bnoindex\b/.test(c)),
  };
}

const read = (dir, file) => fs.readFileSync(path.join(dir, file), "utf8");

/** The sitemap addresses `robots.txt` names. */
const robotsSitemaps = (text) =>
  [...text.matchAll(/^sitemap:\s*(\S+)\s*$/gim)].map(([, url]) => url);

/** `value` as an absolute URL, or `null`. */
function absolute(value) {
  try {
    const url = new URL(value);
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

/**
 * The two settings a finished export was built with: its origin, from the
 * Homepage's canonical link, and whether it is indexable, which is when
 * `robots.txt` names a sitemap. Throws when the export does not say.
 */
export function builtSettings(dir) {
  const { canonicals } = pageSeo(read(dir, "index.html"));
  const canonical = canonicals.length === 1 ? absolute(canonicals[0]) : null;
  if (canonical === null) {
    throw new Error("the Homepage has no single absolute canonical address");
  }
  if (!fs.existsSync(path.join(dir, "robots.txt"))) {
    throw new Error("the export has no robots.txt");
  }
  return {
    origin: canonical.origin,
    indexable: robotsSitemaps(read(dir, "robots.txt")).length > 0,
  };
}

const NOT_FOUND = /^(?:[a-z]{2}\/)?404\.html$/;

/** The address path of an HTML file: `en/index.html` is `/en/`. */
const pagePath = (file) => `/${file.replace(/(?:^|(?<=\/))index\.html$/, "")}`;

/** The rules of a `_headers` file, by route, as their header lines. */
function headerRules(text) {
  const rules = new Map();
  let lines;
  for (const line of text.split("\n")) {
    if (line === "" || line.startsWith("#")) continue;
    if (/^\s/.test(line)) lines?.push(line.trim());
    else rules.set(line.trim(), (lines = []));
  }
  return rules;
}

/**
 * The SEO gate on a release: one absolute canonical per page on one origin;
 * alternates reciprocal, and only between pages that are their own canonical
 * (G2); not-found bodies with `noindex` and nothing else (D5); every preview
 * address a file and every `og.png` a page's own; and the sitemap,
 * `robots.txt` and the `noindex` header saying one thing. The CV has its own
 * `noindex` rule, exactly when there is one, in both states (story 20.3).
 * Returns
 * { pages, listed, indexable, findings }; no detail names a path.
 */
export function checkSeo(dir) {
  const findings = [];
  const add = (file, detail) => findings.push({ file, detail });
  const { origin, indexable } = builtSettings(dir);
  const files = htmlFiles(dir);
  const pages = new Map();

  for (const file of files) {
    const seo = pageSeo(read(dir, file));
    if (NOT_FOUND.test(file)) {
      if (!seo.noindex) add(file, "a not-found body without noindex");
      if (
        seo.canonicals.length + seo.alternates.length + seo.images.length >
        0
      ) {
        add(file, "a not-found body with a canonical, alternate or preview");
      }
      continue;
    }
    if (seo.noindex) add(file, "a page with its own noindex");
    pages.set(`${origin}${pagePath(file)}`, { file, ...seo });
  }

  /** The same page in `lang`; `/` counts as the Homepage. */
  const inLanguage = (url, lang) =>
    `${origin}${new URL(url).pathname.replace(/^\/(?:[a-z]{2}\/)?/, `/${lang}/`)}`;
  /** Whether the page at `url` exists and is its own canonical. */
  const isOwn = (url) => pages.get(url)?.canonicals[0] === url;
  const images = new Set();
  for (const [url, page] of pages) {
    const { file, canonicals, alternates } = page;
    if (canonicals.length !== 1) {
      add(file, "not exactly one canonical address");
    } else if (!isOwn(canonicals[0])) {
      // Also a relative one, or one on another origin.
      add(file, "a canonical address that is no page of this site's own");
    } else if (![url, inLanguage(url, "en")].includes(canonicals[0])) {
      add(file, "a canonical address that is another page");
    }
    if (
      alternates.length === 0 &&
      isOwn(url) &&
      ["en", "uk"].every((lang) => isOwn(inLanguage(url, lang)))
    ) {
      add(file, "no alternates on a page that exists in both languages");
    }
    if (alternates.length > 0) {
      const languages = new Map(alternates);
      if (!isOwn(url)) add(file, "alternates on a page that is not its own");
      if (languages.size !== alternates.length || languages.size < 3) {
        add(file, "alternates that are incomplete or repeated");
      }
      if (languages.get("x-default") !== languages.get("en")) {
        add(file, "an x-default that is not the English page");
      }
      const lang = /^\/([a-z]{2})\//.exec(new URL(url).pathname)?.[1];
      if (languages.get(lang) !== url) {
        add(file, "alternates that do not name the page itself");
      }
      for (const target of new Set(languages.values())) {
        if (!isOwn(target)) {
          add(file, "an alternate that is no page of its own");
        } else if (
          JSON.stringify(pages.get(target).alternates) !==
          JSON.stringify(alternates)
        ) {
          add(file, "an alternate that does not name the page back");
        }
      }
    }
    if (page.images.length === 0) add(file, "no link preview image");
    for (const image of page.images) {
      const target = absolute(image);
      if (
        target?.origin !== origin ||
        !fs.existsSync(path.join(dir, target.pathname))
      ) {
        add(file, "a link preview image without its file");
      }
      images.add(image);
    }
  }

  for (const file of pngFiles(dir)) {
    const page = `${origin}/${path.posix.dirname(file)}/`;
    if (!pages.has(page) || !images.has(`${origin}/${file}`)) {
      add(file, "a link preview image without its page");
    }
  }

  // What the site offers search engines, in one of two consistent states.
  const own = [...pages.keys()].filter(isOwn).sort();
  const listed = fs.existsSync(path.join(dir, "sitemap.xml"))
    ? [...read(dir, "sitemap.xml").matchAll(/<loc>([^<]*)<\/loc>/g)]
        .map(([, url]) => unescapeHtml(url))
        .sort()
    : undefined;
  if (listed === undefined) {
    add(".", "no sitemap.xml");
  } else if (!indexable && listed.length > 0) {
    add("sitemap.xml", "addresses on a site that is not indexable");
  } else if (indexable && JSON.stringify(listed) !== JSON.stringify(own)) {
    add("sitemap.xml", "not exactly the pages that are their own canonical");
  }
  const robots = read(dir, "robots.txt");
  if (/^disallow:\s*\S/im.test(robots)) {
    add("robots.txt", "a page crawlers may not fetch: its noindex is unseen");
  }
  if (indexable && robotsSitemaps(robots).join() !== `${origin}/sitemap.xml`) {
    add("robots.txt", "not this site's sitemap");
  }
  const rules = fs.existsSync(path.join(dir, "_headers"))
    ? headerRules(read(dir, "_headers"))
    : new Map();
  const noindexRoutes = [...rules]
    .filter(([, lines]) => lines.some((line) => /^x-robots-tag:/i.test(line)))
    .map(([route]) => route);
  const expected = indexable ? PAGES_DEV_RULES : ["/*"];
  const saysNoindex = (route) => rules.get(route)?.includes(NOINDEX) === true;
  if (
    noindexRoutes
      .filter((route) => route !== CV_PATH)
      .sort()
      .join() !== [...expected].sort().join() ||
    !expected.every(saysNoindex)
  ) {
    add(
      "_headers",
      indexable
        ? "noindex on the domain of an indexable site, or missing on pages.dev"
        : "no noindex on a site that is not indexable",
    );
  }
  if (saysNoindex(CV_PATH) !== fs.existsSync(path.join(dir, CV_PATH))) {
    add("_headers", "a CV without its own noindex, or that rule without a CV");
  }
  return {
    pages: pages.size,
    listed: listed?.length ?? 0,
    indexable,
    findings,
  };
}

/** Every `og.png` under `dir`, relative, sorted. */
function pngFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true })
    .map((file) => file.split(path.sep).join("/"))
    .filter((file) => path.posix.basename(file) === "og.png")
    .sort();
}
