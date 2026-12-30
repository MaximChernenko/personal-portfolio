// The Homepage's featured Projects as markup (story 14.3): nothing featured
// leaves the page as it was, one to three platforms in the order given, one
// signal-plate action on the page, and what a platform's link and ports say.
// Built through `homePageProps`, as both Homepages and CMS Preview do.
import { renderToStaticMarkup } from "react-dom/server";
import {
  type Locale,
  type ProfileRenderModel,
  type ProjectRenderModel,
  routePath,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { homePageProps } from "#site";
import { HomePage } from "./HomePage";

const NOW = { year: 2026, month: 12 };
const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    { type: "paragraph" as const, content: [{ type: "text" as const, text }] },
  ],
});

const identity = {
  name: "Synthetic Owner",
  professionalTitle: "Engineer",
  introduction: ["Introduction."],
  experience: [],
  skills: [],
  education: [],
};
const PROFILE: ProfileRenderModel = {
  kind: "profile",
  availableLocales: ["en"],
  contact: {},
  locales: {
    en: { lang: "en", fallback: false, ...identity },
    uk: { lang: "en", fallback: true, ...identity },
  },
};

/** A Project with ADRs 1…`adrs`; bilingual unless `englishOnly`. */
function project(
  slug: string,
  {
    adrs = 0,
    caseStudy = false,
    englishOnly = false,
  }: { adrs?: number; caseStudy?: boolean; englishOnly?: boolean } = {},
): ProjectRenderModel {
  const page = (locale: Locale) => {
    const lang: Locale = englishOnly ? "en" : locale;
    return {
      lang,
      fallback: lang !== locale,
      route: { kind: "project" as const, locale, slug },
      title: `${slug} ${lang}`,
      summary: doc(`${slug} summary ${lang}`),
      role: doc("Role."),
      keyOutcomes: doc("Outcomes."),
      ...(caseStudy ? { caseStudy: { problem: doc("Problem.") } } : {}),
      adrs: Array.from({ length: adrs }, (_, index) => ({
        number: index + 1,
        lang: "en" as const,
        route: { kind: "adr" as const, locale, slug, number: index + 1 },
        title: `Decision ${index + 1}`,
        date: "2026-12-01",
        context: doc("C."),
        decision: doc("D."),
        alternatives: doc("A."),
        consequences: doc("Q."),
      })),
    };
  };
  return {
    kind: "project",
    slug,
    availableLocales: englishOnly ? ["en"] : ["en", "uk"],
    evidenceLabel: "personal",
    technologies: [],
    locales: { en: page("en"), uk: page("uk") },
  };
}

const render = (
  featured: ProjectRenderModel[],
  locale: Locale = "en",
  profile = PROFILE,
) =>
  renderToStaticMarkup(
    <HomePage {...homePageProps(profile, featured, locale, routePath, NOW)} />,
  );

/** The text of every match's first group. */
const all = (html: string, pattern: RegExp) =>
  [...html.matchAll(pattern)].map((match) => match[1]);

/** Every action link: its variant, address and full text. */
const actions = (html: string) =>
  [
    ...html.matchAll(
      /<a class="[^"]*?(primary|secondary)[^"]*" href="([^"]*)"[^>]*>(.*?)<\/a>/g,
    ),
  ].map(([, variant, href, inner]) => ({
    variant,
    href,
    text: inner!.replace(/<[^>]+>/g, ""),
  }));

describe("HomePage: featured Projects", () => {
  it("shows no heading, list or placeholder with none, and View work is primary", () => {
    const html = render([]);
    expect(html).not.toMatch(/Featured work|<ol|<h2|<h3/);
    expect(actions(html)).toEqual([
      { variant: "primary", href: "/en/work/", text: "View work" },
    ]);
  });

  it.each([1, 2, 3])(
    "shows %i equal platforms in the order given, only the first platform's action primary, and View work",
    (count) => {
      const featured = ["zeta", "alpha", "mid"]
        .slice(0, count)
        .map((slug) => project(slug));
      const html = render(featured);
      expect(
        all(html, /<h3[^>]*><a[^>]*><span[^>]* lang="en">(.*?)<\/span>/g),
      ).toEqual(featured.map(({ slug }) => `${slug} en`));
      expect(actions(html)).toEqual([
        ...featured.map(({ slug }, index) => ({
          variant: index === 0 ? "primary" : "secondary",
          href: `/en/work/${slug}/`,
          text: `View project — ${slug} en`,
        })),
        { variant: "primary", href: "/en/work/", text: "View work" },
      ]);
    },
  );

  it("links each title to its own Project page, the action's address", () => {
    const html = render([project("a", { caseStudy: true }), project("b")]);
    expect(all(html, /<h3[^>]*><a [^>]*href="([^"]*)"/g)).toEqual([
      "/en/work/a/",
      "/en/work/b/",
    ]);
    expect(
      actions(html)
        .slice(0, 2)
        .map(({ href }) => href),
    ).toEqual(["/en/work/a/", "/en/work/b/"]);
  });

  it("offers the case study only where there is one", () => {
    const html = render([project("a", { caseStudy: true }), project("b")]);
    expect(actions(html).map(({ text }) => text)).toEqual([
      "Read case study — a en",
      "View project — b en",
      "View work",
    ]);
  });

  it("shows ports for the first three of six ADRs and the total beside the label (D4)", () => {
    const html = render([project("a", { caseStudy: true, adrs: 6 })]);
    expect(html).toContain("Case study · 6 ADRs");
    expect(all(html, /href="(\/en\/work\/a\/adr\/[^"]*)"/g)).toEqual([
      "/en/work/a/adr/1/",
      "/en/work/a/adr/2/",
      "/en/work/a/adr/3/",
    ]);
  });

  it("shows no records label without an ADR", () => {
    expect(render([project("a")])).not.toContain("Decision records");
  });

  it("marks an English-only Project in Ukrainian, whatever the Profile's own Locales", () => {
    const html = render(
      [project("a"), project("b", { englishOnly: true })],
      "uk",
    );
    expect(html).toMatch(
      /<h3[^>]*><a[^>]*><span[^>]* lang="uk">a uk<\/span><\/a><\/h3>/,
    );
    expect(html).toMatch(
      /<h3[^>]*><a[^>]*><span[^>]* lang="en">b en<\/span>.*?англійською<\/span><\/a><\/h3>/,
    );
    expect(actions(html).map(({ text }) => text)).toEqual([
      "Переглянути проєкт — a uk",
      "Переглянути проєкт — b en англійською",
      "Переглянути роботи",
    ]);
  });
});

describe("HomePage: the CV (story 20.3)", () => {
  const cv = { sha256: "c".repeat(64), bytes: 245_760 };

  it("follows View work, always primary, as a secondary action", () => {
    const html = render([], "en", { ...PROFILE, cv });
    expect(actions(html)).toEqual([
      { variant: "primary", href: "/en/work/", text: "View work" },
      {
        variant: "secondary",
        href: "/cv.pdf",
        text: "Download CV PDF, 240\u00a0KB",
      },
    ]);
    expect(html).toContain('download="Synthetic-Owner-CV.pdf"');
    const featured = render([project("a")], "en", { ...PROFILE, cv });
    expect(actions(featured).map(({ variant }) => variant)).toEqual([
      "primary",
      "primary",
      "secondary",
    ]);
  });

  it("has the language tag in Ukrainian", () => {
    const html = render([], "uk", { ...PROFILE, cv });
    expect(actions(html).at(-1)?.text).toBe(
      "Завантажити CV PDF, 240\u00a0КБ англійською",
    );
  });

  it("leaves no trace without one", () => {
    expect(render([])).not.toMatch(/cv\.pdf|Download|download/);
  });
});
