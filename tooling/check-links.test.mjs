import { describe, expect, it } from "vitest";
import { crawl, linksOf, verdict } from "./check-links.mjs";

const ORIGIN = "https://site.test";

describe("linksOf", () => {
  it("resolves links, drops fragments and repeats, and leaves mailto alone", () => {
    const html = `<a href="/en/#contact">a</a><a class="x" href="../work/">b</a>
      <a href="/en/">c</a><a href="mailto:a@b.test">d</a>
      <a href="https://other.test/?a=1&amp;b=2">e</a><link href="/style.css">`;
    expect(linksOf(html, `${ORIGIN}/en/profile/`)).toEqual([
      `${ORIGIN}/en/`,
      `${ORIGIN}/en/work/`,
      "https://other.test/?a=1&b=2",
    ]);
  });
});

describe("verdict", () => {
  it("calls only a 2xx good, and only a certain absence broken", () => {
    expect([200, 204].map(verdict)).toEqual(["good", "good"]);
    expect([404, 410, "unknown host"].map(verdict)).toEqual(
      Array(3).fill("broken"),
    );
    expect([403, 429, 500, 503, 999, null].map(verdict)).toEqual(
      Array(6).fill("unclear"),
    );
  });
});

describe("crawl", () => {
  it("visits every page of the site once and never leaves it", async () => {
    const site = {
      "/": '<a href="/en/">en</a>',
      "/en/": '<a href="/en/work/">w</a><a href="https://other.test/">o</a>',
      "/uk/": "",
      "/en/work/": '<a href="/en/gone/">g</a><a href="/">home</a>',
    };
    const asked = [];
    const pages = await crawl(ORIGIN, async (url) => {
      asked.push(url);
      const body = site[new URL(url).pathname];
      return { status: body === undefined ? 404 : 200, body: body ?? "" };
    });
    expect(asked).toHaveLength(new Set(asked).size);
    expect(pages.map(({ url, status }) => [url, status])).toEqual([
      [`${ORIGIN}/`, 200],
      [`${ORIGIN}/en/`, 200],
      [`${ORIGIN}/uk/`, 200],
      [`${ORIGIN}/en/work/`, 200],
      [`${ORIGIN}/en/gone/`, 404],
    ]);
  });
});
