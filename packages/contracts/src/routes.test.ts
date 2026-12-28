import { describe, expect, it } from "vitest";
import { LOCALES } from "./locale.js";
import {
  type MediaRef,
  type RouteRef,
  SLUG_MAX_LENGTH,
  mediaPath,
  mediaRefSchema,
  routePath,
  routeRefSchema,
  slugCandidate,
  slugSchema,
  slugify,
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
      { kind: "adr", locale, slug: "static-export", number: 7 },
      `/${locale}/work/static-export/adr/7/`,
    ],
    [{ kind: "profile", locale }, `/${locale}/profile/`],
    [{ kind: "accessibility", locale }, `/${locale}/accessibility/`],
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
  ).toBe("/en/work/static-export/adr/7/");
  expect(routePath({ kind: "adr", locale: "en", number: 12, slug: "a" })).toBe(
    "/en/work/a/adr/12/",
  );
});

describe("invalid RouteRefs", () => {
  const invalid: Array<[string, unknown]> = [
    ["unknown kind", { kind: "blog", locale: "en" }],
    ["unknown locale", { kind: "home", locale: "de" }],
    ["slug with a space", { kind: "project", locale: "en", slug: "Bad Slug" }],
    ["uppercase slug", { kind: "project", locale: "en", slug: "Bad" }],
    ["double hyphen", { kind: "project", locale: "en", slug: "a--b" }],
    [
      "the removed case_study kind",
      { kind: "case_study", locale: "en", slug: "a" },
    ],
    ["leading hyphen", { kind: "project", locale: "en", slug: "-a" }],
    ["trailing hyphen", { kind: "project", locale: "en", slug: "a-" }],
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

describe("slugify (story 9.5, criterion 7)", () => {
  it.each([
    ["Portfolio CMS", "portfolio-cms"],
    ["Café Crème Brûlée", "cafe-creme-brulee"],
    ["Ångström Ölçer", "angstrom-olcer"],
    ["Straße", "strasse"],
    ["STRAẞE", "strasse"],
    ["Æble og Œuvre", "aeble-og-oeuvre"],
    ["Ørsted Øre", "orsted-ore"],
    ["Łódź", "lodz"],
    ["Đakovo đak", "dakovo-dak"],
    ["Ðor ð", "dor-d"],
    ["Þing þorn", "thing-thorn"],
    ["Iıi", "iii"],
    ["ﬁnal ½", "final-1-2"],
  ])("folds %j to %j", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it.each([
    ["  Hello,   World!  ", "hello-world"],
    ["a__b--c..d", "a-b-c-d"],
    ["--leading and trailing--", "leading-and-trailing"],
    ["Tabs\tand\nnewlines", "tabs-and-newlines"],
    ["React + TypeScript (2025)", "react-typescript-2025"],
    ["Проект Alpha", "alpha"],
    ["emoji 🚀 rocket", "emoji-rocket"],
  ])("turns separators in %j into single hyphens: %j", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it.each([[""], ["   "], ["Проект"], ["🚀"], ["---"], ["日本語"]])(
    "falls back to project for %j",
    (title) => {
      expect(slugify(title)).toBe("project");
    },
  );

  it("cuts a long base at the last hyphen within the limit", () => {
    const title = `${"a".repeat(60)} ${"b".repeat(45)}`;
    expect(slugify(title)).toBe("a".repeat(60));
  });

  it("keeps a whole word that ends exactly at the limit", () => {
    const title = `${"a".repeat(50)} ${"b".repeat(49)} c`;
    expect(slugify(title)).toBe(`${"a".repeat(50)}-${"b".repeat(49)}`);
    expect(slugify(title)).toHaveLength(SLUG_MAX_LENGTH);
  });

  it("cuts a base with no hyphen at the limit", () => {
    expect(slugify("x".repeat(150))).toBe("x".repeat(SLUG_MAX_LENGTH));
  });

  it("is pure: the same title gives the same slug", () => {
    expect(slugify("Same Title")).toBe(slugify("Same Title"));
  });
});

describe("slugCandidate (story 9.5, criterion 7)", () => {
  it("is the base first, then <base>-2, -3, …", () => {
    expect(slugCandidate("portfolio-cms", 1)).toBe("portfolio-cms");
    expect(slugCandidate("portfolio-cms", 2)).toBe("portfolio-cms-2");
    expect(slugCandidate("portfolio-cms", 10)).toBe("portfolio-cms-10");
  });

  it("cuts the base by the same rule so the candidate stays within the limit", () => {
    const words = `${"a".repeat(60)}-${"b".repeat(39)}`;
    expect(words).toHaveLength(100);
    expect(slugCandidate(words, 2)).toBe(`${"a".repeat(60)}-2`);
    const word = "x".repeat(100);
    expect(slugCandidate(word, 2)).toBe(`${"x".repeat(98)}-2`);
    expect(slugCandidate(word, 1000)).toBe(`${"x".repeat(95)}-1000`);
    const exact = `${"a".repeat(50)}-${"b".repeat(47)}`;
    expect(slugCandidate(exact, 2)).toBe(`${exact}-2`);
    expect(slugCandidate(exact, 2)).toHaveLength(100);
  });

  it.each([[0], [-1], [1.5], [Number.NaN]])(
    "refuses candidate number %s",
    (n) => {
      expect(() => slugCandidate("a", n)).toThrow(RangeError);
    },
  );
});

describe("every slugify and slugCandidate output matches slugSchema", () => {
  /** mulberry32: a small seeded PRNG, so a failing run can be replayed. */
  function prng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const ALPHABET = Array.from(
    "abcXYZ019 -_.,!?/\\'\"ßæœøłđðþıÆŒØŁĐÐÞẞéüñçǺПроект日本🚀\t\nﬁ½",
  );

  it("holds for 2,000 random titles and candidates", () => {
    const random = prng(0x5106);
    for (let index = 0; index < 2_000; index += 1) {
      const length = Math.floor(random() * 240);
      let title = "";
      for (let char = 0; char < length; char += 1) {
        title += ALPHABET[Math.floor(random() * ALPHABET.length)];
      }
      const base = slugify(title);
      expect(slugSchema.safeParse(base).success, JSON.stringify(title)).toBe(
        true,
      );
      for (const n of [1, 2, 9, 10, 99, 100, 999, 1000]) {
        const candidate = slugCandidate(base, n);
        expect(
          slugSchema.safeParse(candidate).success,
          `${JSON.stringify(title)} ${n}`,
        ).toBe(true);
      }
    }
  });
});
