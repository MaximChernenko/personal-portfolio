import { describe, expect, it } from "vitest";
import { siteSettings } from "./site-settings";

const SITE = "https://site.example.test";

describe("siteSettings (story 18.1, D1)", () => {
  it("is not indexable unless the switch says so", () => {
    for (const SITE_INDEXABLE of [undefined, ""]) {
      expect(siteSettings({ SITE_ORIGIN: SITE, SITE_INDEXABLE })).toEqual({
        origin: SITE,
        indexable: false,
      });
    }
    expect(siteSettings({ SITE_ORIGIN: SITE, SITE_INDEXABLE: "true" })).toEqual(
      { origin: SITE, indexable: true },
    );
  });

  it.each([
    "https://portfolio-site-staging.pages.dev",
    "http://localhost:3000",
    "http://127.0.0.1:3100",
  ])("builds a site that is not indexable for %s", (origin) => {
    expect(siteSettings({ SITE_ORIGIN: origin }).indexable).toBe(false);
  });

  it.each([
    undefined,
    "",
    "site.example.test",
    "http://site.example.test",
    "https://site.example.test/",
    "https://site.example.test/en/",
    "https://site.example.test?x=1",
    "https://site.example.test#x",
    "https://user:pass@site.example.test",
    "https://Site.example.test",
    "https://site.example.test.",
    "javascript:alert(1)",
  ])("fails the build on SITE_ORIGIN %s", (origin) => {
    expect(() => siteSettings({ SITE_ORIGIN: origin })).toThrow(
      /^SITE_ORIGIN must be/,
    );
  });

  it.each(["false", "TRUE", "1", "yes", " true"])(
    "fails the build on SITE_INDEXABLE %j",
    (value) => {
      expect(() =>
        siteSettings({ SITE_ORIGIN: SITE, SITE_INDEXABLE: value }),
      ).toThrow(/^SITE_INDEXABLE must be/);
    },
  );

  it.each([
    "https://portfolio-site.pages.dev",
    "https://abc123.portfolio-site.pages.dev",
    "https://pages.dev",
    "https://portfolio-site.pages.dev:8443",
    "http://localhost:3000",
    "https://localhost",
    "https://site.localhost",
    "https://127.0.0.1",
    "http://[::1]:3000",
    "https://intranet",
  ])("refuses an indexable site at %s", (origin) => {
    expect(() =>
      siteSettings({ SITE_ORIGIN: origin, SITE_INDEXABLE: "true" }),
    ).toThrow(/^SITE_INDEXABLE is refused/);
  });

  it("knows a domain that only looks like a refused one", () => {
    for (const origin of ["https://my-pages.dev", "https://localhost.dev"]) {
      expect(
        siteSettings({ SITE_ORIGIN: origin, SITE_INDEXABLE: "true" }).indexable,
      ).toBe(true);
    }
  });
});
