import { describe, expect, it } from "vitest";
import { median, samplePages, withinLimits } from "./lighthouse.mjs";

describe("samplePages", () => {
  const at = (path) => `https://site.test${path}`;
  const page = (path, links = []) => ({ url: at(path), links: links.map(at) });
  const complete = ["en", "uk"].flatMap((locale) => [
    page(`/${locale}/`),
    page(`/${locale}/work/`),
    page(`/${locale}/profile/`),
    page(`/${locale}/accessibility/`),
    page(`/${locale}/work/plain/`, [`/${locale}/work/deep/`]),
    page(`/${locale}/work/other/`),
    page(`/${locale}/work/deep/`, [`/${locale}/work/deep/adr/1/`]),
    page(`/${locale}/work/deep/adr/1/`),
    page(`/${locale}/work/deep/adr/2/`),
  ]);

  it("takes the first page of each kind in each Locale, a Case Study apart from a Project", () => {
    const { urls, missing } = samplePages([page("/"), ...complete]);
    expect(missing).toEqual([]);
    expect(urls.filter((url) => url.includes("/en/"))).toEqual(
      [
        "/en/",
        "/en/work/",
        "/en/profile/",
        "/en/accessibility/",
        "/en/work/plain/",
        "/en/work/deep/",
        "/en/work/deep/adr/1/",
      ].map(at),
    );
    expect(urls).toHaveLength(14);
  });

  it("names what a site lacks, so a run without it is no pass", () => {
    const { missing } = samplePages(
      complete.filter(({ url }) => !url.includes("/uk/work/deep/")),
    );
    expect(missing).toEqual(["case study (uk)", "adr (uk)"]);
  });
});

describe("the verdict", () => {
  it("uses the median, so one slow run does not decide", () => {
    expect(median([9_000, 900, 910, 905, 890])).toBe(905);
    expect(median([1, 3])).toBe(2);
  });

  it("holds the three limits of NFR-PERF-1", () => {
    const at = { lcp: 2_500, cls: 0.1, tbt: 200 };
    expect(withinLimits(at)).toBe(true);
    for (const over of [{ lcp: 2_501 }, { cls: 0.101 }, { tbt: 201 }]) {
      expect(withinLimits({ ...at, ...over })).toBe(false);
    }
  });
});
