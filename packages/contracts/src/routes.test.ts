import { describe, expect, it } from "vitest";
import { LOCALES } from "./locale.js";
import {
  type MediaRef,
  type RouteRef,
  mediaPath,
  mediaRefSchema,
  routePath,
  routeRefSchema,
} from "./routes.js";

describe.each(LOCALES)("routePath in %s", (locale) => {
  it.each<[RouteRef, string]>([
    [{ kind: "home", locale }, `/${locale}/`],
    [{ kind: "work_index", locale }, `/${locale}/work/`],
    [
      { kind: "project", locale, slug: "portfolio-cms" },
      `/${locale}/work/portfolio-cms/`,
    ],
    [
      { kind: "case_study", locale, slug: "static-export" },
      `/${locale}/case-studies/static-export/`,
    ],
    [
      { kind: "adr", locale, number: 7, slug: "static-export" },
      `/${locale}/adr/7-static-export/`,
    ],
    [{ kind: "profile", locale }, `/${locale}/profile/`],
  ])("%o -> %s", (ref, path) => {
    expect(routePath(ref)).toBe(path);
    expect(path.endsWith("/")).toBe(true);
    expect(path.endsWith("//")).toBe(false);
  });
});

it("matches the plan's examples", () => {
  expect(
    routePath({ kind: "project", locale: "uk", slug: "portfolio-cms" }),
  ).toBe("/uk/work/portfolio-cms/");
  expect(
    routePath({ kind: "adr", locale: "en", number: 7, slug: "static-export" }),
  ).toBe("/en/adr/7-static-export/");
  expect(routePath({ kind: "adr", locale: "en", number: 12, slug: "a" })).toBe(
    "/en/adr/12-a/",
  );
});

describe("invalid RouteRefs", () => {
  const invalid: Array<[string, unknown]> = [
    ["unknown kind", { kind: "blog", locale: "en" }],
    ["unknown locale", { kind: "home", locale: "de" }],
    ["slug with a space", { kind: "project", locale: "en", slug: "Bad Slug" }],
    ["uppercase slug", { kind: "project", locale: "en", slug: "Bad" }],
    ["double hyphen", { kind: "project", locale: "en", slug: "a--b" }],
    ["leading hyphen", { kind: "case_study", locale: "en", slug: "-a" }],
    ["trailing hyphen", { kind: "case_study", locale: "en", slug: "a-" }],
    ["empty slug", { kind: "project", locale: "en", slug: "" }],
    [
      "slug over 100 characters",
      { kind: "project", locale: "en", slug: "a".repeat(101) },
    ],
    ["missing slug", { kind: "project", locale: "en" }],
    ["ADR number 0", { kind: "adr", locale: "en", number: 0, slug: "a" }],
    ["ADR number 1.5", { kind: "adr", locale: "en", number: 1.5, slug: "a" }],
    [
      "negative ADR number",
      { kind: "adr", locale: "en", number: -1, slug: "a" },
    ],
    [
      "ADR number as string",
      { kind: "adr", locale: "en", number: "7", slug: "a" },
    ],
    ["slug on home", { kind: "home", locale: "en", slug: "a" }],
    [
      "number on project",
      { kind: "project", locale: "en", slug: "a", number: 1 },
    ],
  ];

  it.each(invalid)("rejects %s", (_name, ref) => {
    expect(routeRefSchema.safeParse(ref).success).toBe(false);
    expect(() => routePath(ref as RouteRef)).toThrow();
  });

  it("accepts a 100-character slug", () => {
    const slug = "a".repeat(100);
    expect(routePath({ kind: "project", locale: "en", slug })).toBe(
      `/en/work/${slug}/`,
    );
  });

  it("rejects invalid refs at the type level", () => {
    // @ts-expect-error -- "de" is not a Locale.
    const badLocale: RouteRef = { kind: "home", locale: "de" };
    // @ts-expect-error -- "blog" is not a route kind.
    const badKind: RouteRef = { kind: "blog", locale: "en" };
    // @ts-expect-error -- a project needs a slug.
    const noSlug: RouteRef = { kind: "project", locale: "en" };
    expect([badLocale, badKind, noSlug]).toHaveLength(3);
  });
});

describe("mediaPath", () => {
  const sha256 = "0123456789abcdef".repeat(4);
  const media: MediaRef = {
    assetId: "asset-1",
    sha256,
    width: 1600,
    height: 900,
    variantWidths: [320, 640, 960, 1280],
  };

  it("returns the variant path for a listed width", () => {
    expect(mediaPath(media, 640)).toBe(`/media/${sha256}/640.webp`);
  });

  it("throws for a width outside the variant widths", () => {
    expect(() => mediaPath(media, 1920)).toThrow(RangeError);
  });

  it.each([
    ["uppercase hex", { ...media, sha256: sha256.toUpperCase() }],
    ["non-hex sha256", { ...media, sha256: "z".repeat(64) }],
    ["short sha256", { ...media, sha256: sha256.slice(1) }],
    ["empty variant widths", { ...media, variantWidths: [] }],
    ["fractional width", { ...media, variantWidths: [320.5] }],
    ["zero height", { ...media, height: 0 }],
    ["empty asset ID", { ...media, assetId: "" }],
  ])("rejects a MediaRef with %s", (_name, ref) => {
    expect(mediaRefSchema.safeParse(ref).success).toBe(false);
    expect(() => mediaPath(ref, 320)).toThrow();
  });
});
