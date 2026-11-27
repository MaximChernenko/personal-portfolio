// Story 6.5 criterion 3: the site's addressing function returns the canonical
// AD-8 path for every route kind, except the recorded `home` interim
// (Owner Decision 1), which 6.6 removes.
import { describe, expect, it } from "vitest";
import {
  LOCALES,
  ROUTE_KINDS,
  type RouteKind,
  type RouteRef,
  routePath,
} from "@portfolio/contracts";
import { siteRouteHref } from "./site-addressing";

type RefOf<K extends RouteKind> = Extract<RouteRef, { kind: K }>;

// One ref per kind; the mapped type fails to compile if a kind is missing.
function sampleRefs(locale: RouteRef["locale"]): {
  [K in RouteKind]: RefOf<K>;
} {
  return {
    home: { kind: "home", locale },
    work_index: { kind: "work_index", locale },
    project: { kind: "project", locale, slug: "fixture-project" },
    case_study: { kind: "case_study", locale, slug: "fixture-case-study" },
    adr: { kind: "adr", locale, number: 7, slug: "fixture-decision" },
    profile: { kind: "profile", locale },
  };
}

describe("siteRouteHref", () => {
  for (const locale of LOCALES) {
    const refs = sampleRefs(locale);

    for (const kind of ROUTE_KINDS.filter((k) => k !== "home")) {
      it(`returns routePath for a ${locale} ${kind} ref`, () => {
        expect(siteRouteHref(refs[kind])).toBe(routePath(refs[kind]));
      });
    }

    it(`resolves ${locale} home to the Homepage at / (Decision 1 interim)`, () => {
      expect(siteRouteHref(refs.home)).toBe("/");
    });
  }

  it("returns the canonical paths for English", () => {
    const refs = sampleRefs("en");
    expect(ROUTE_KINDS.map((kind) => siteRouteHref(refs[kind]))).toEqual([
      "/",
      "/en/work/",
      "/en/work/fixture-project/",
      "/en/case-studies/fixture-case-study/",
      "/en/adr/7-fixture-decision/",
      "/en/profile/",
    ]);
  });

  it("refuses an invalid ref, the interim kind included", () => {
    expect(() =>
      siteRouteHref({ kind: "home", locale: "de" } as unknown as RouteRef),
    ).toThrow();
    expect(() =>
      siteRouteHref({
        kind: "project",
        locale: "en",
        slug: "Not A Slug",
      } as RouteRef),
    ).toThrow();
  });
});
