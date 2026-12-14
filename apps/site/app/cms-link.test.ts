import { describe, expect, it } from "vitest";
import { cmsUrl } from "./cms-link";

describe("cmsUrl (story 8.1 follow-up: the footer's Admin link)", () => {
  it("is undefined when SITE_CMS_URL is unset or empty: no link", () => {
    expect(cmsUrl({})).toBeUndefined();
    expect(cmsUrl({ SITE_CMS_URL: "" })).toBeUndefined();
  });

  it("is the origin with a trailing slash", () => {
    expect(
      cmsUrl({ SITE_CMS_URL: "https://portfolio-api.example.run.app" }),
    ).toBe("https://portfolio-api.example.run.app/");
    expect(cmsUrl({ SITE_CMS_URL: "https://cms.example.test/" })).toBe(
      "https://cms.example.test/",
    );
    expect(cmsUrl({ SITE_CMS_URL: "http://localhost:3300/" })).toBe(
      "http://localhost:3300/",
    );
  });

  it.each([
    "cms.example.test",
    "http://cms.example.test/",
    "javascript:alert(1)",
    "https://cms.example.test/projects/",
    "https://cms.example.test/?x=1",
    "https://cms.example.test/#x",
    "https://user:pass@cms.example.test/",
  ])("fails the build on %s", (value) => {
    expect(() => cmsUrl({ SITE_CMS_URL: value })).toThrow(
      "SITE_CMS_URL must be an https:// origin",
    );
  });
});
