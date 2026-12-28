// The links of a running site (story 19.2; NFR-CI-2, LR-3): walks every page
// it links to from its Homepages, then asks every address on other websites
// once. By hand only: another website's outage must never stop a Publish.
// Internal links of a release are a gate of their own
// (tooling/site-release/verify.mjs), without a network.
//
//   node tooling/check-links.mjs https://maksymchernenko.com
//
// Exit code 1 when an address is broken. "unclear" is no pass: some websites
// refuse scripts (LinkedIn answers 999), so open those by hand.
import { fileURLToPath } from "node:url";

const TIMEOUT_MS = 15_000;
const HREF = /<a\b[^>]*\shref="([^"]*)"/gi;

/** The absolute `http(s)` addresses a page's links lead to, without `#…`. */
export function linksOf(html, base) {
  const found = new Set();
  for (const [, raw] of html.matchAll(HREF)) {
    let url;
    try {
      url = new URL(raw.replaceAll("&amp;", "&"), base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(url.protocol)) continue;
    url.hash = "";
    found.add(url.href);
  }
  return [...found];
}

/** What a status (`null`: no answer; `"unknown host"`) says about a link. */
export function verdict(status) {
  if (status === "unknown host" || status === 404 || status === 410) {
    return "broken";
  }
  return typeof status === "number" && status >= 200 && status < 300
    ? "good"
    : "unclear";
}

async function get(url) {
  try {
    const response = await fetch(url, {
      headers: { accept: "text/html,*/*" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return { status: response.status, body: await response.text() };
  } catch (error) {
    const unknown = error?.cause?.code === "ENOTFOUND";
    return { status: unknown ? "unknown host" : null, body: "" };
  }
}

/** Every page of the site at `origin`: [{ url, status, links }]. */
export async function crawl(origin, fetchPage = get) {
  const pages = new Map();
  let next = ["/", "/en/", "/uk/"].map((path) => new URL(path, origin).href);
  while (next.length > 0) {
    const found = await Promise.all(
      next.map(async (url) => {
        const { status, body } = await fetchPage(url);
        return { url, status, links: linksOf(body, url) };
      }),
    );
    for (const page of found) pages.set(page.url, page);
    next = [...new Set(found.flatMap(({ links }) => links))].filter(
      (url) => new URL(url).origin === origin && !pages.has(url),
    );
  }
  return [...pages.values()];
}

async function main() {
  const origin = new URL(process.argv[2]).origin;
  const pages = await crawl(origin);
  const outside = [...new Set(pages.flatMap(({ links }) => links))].filter(
    (url) => new URL(url).origin !== origin,
  );
  const results = [
    ...pages.map(({ url, status }) => ({ url, status })),
    ...(await Promise.all(
      outside.map(async (url) => ({ url, status: (await get(url)).status })),
    )),
  ].map((result) => ({ ...result, verdict: verdict(result.status) }));
  for (const { url, status, verdict: says } of results) {
    if (says !== "good")
      console.log(`${says}: ${status ?? "no answer"} ${url}`);
  }
  const count = (says) => results.filter((r) => r.verdict === says).length;
  console.log(
    `${pages.length} pages, ${outside.length} addresses on other websites: ${count("good")} good, ${count("unclear")} unclear, ${count("broken")} broken`,
  );
  process.exitCode = count("broken") > 0 ? 1 : 0;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
