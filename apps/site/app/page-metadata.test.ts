import path from "node:path";
import { describe, expect, it } from "vitest";
import { type Export, routePath } from "@portfolio/contracts";
import {
  indexablePages,
  notFoundMetadata,
  pageFacts,
  pageMetadata,
  rootMetadata,
  shortDescription,
} from "./page-metadata";
import { readSiteExport } from "./site-export";

const SITE = "https://site.example.test";
const settings = { origin: SITE, indexable: true };
const data = readSiteExport(
  path.join(__dirname, "../fixtures/site-export.json"),
);

/** The fixture with an English-only Profile. */
function englishProfile(): Export {
  const copy = structuredClone(data);
  copy.profile.availableLocales = ["en"];
  copy.profile.locales.uk = { ...copy.profile.locales.en, fallback: true };
  return copy;
}

/** The fixture with the first Project's title or summary changed. */
function withProject(change: (page: Export["projects"][0]) => void): Export {
  const copy = structuredClone(data);
  change(copy.projects[0]!);
  return copy;
}

const TRACER = "fixture-tracer-project";
const BILINGUAL = "fixture-bilingual-project";
const CASE = "fixture-case-study";
const image = (metadata: ReturnType<typeof pageMetadata>) =>
  (metadata.openGraph!.images as { url: string; alt: string }[])[0]!;

describe("pageMetadata (story 18.1)", () => {
  it("gives a bilingual page its own words, canonical and the same alternates in both Locales", () => {
    const languages = {
      en: `${SITE}/en/work/${BILINGUAL}/`,
      uk: `${SITE}/uk/work/${BILINGUAL}/`,
      "x-default": `${SITE}/en/work/${BILINGUAL}/`,
    };
    const en = pageMetadata(
      { kind: "project", locale: "en", slug: BILINGUAL },
      data,
      settings,
    );
    const uk = pageMetadata(
      { kind: "project", locale: "uk", slug: BILINGUAL },
      data,
      settings,
    );
    expect(en.alternates).toEqual({ canonical: languages.en, languages });
    expect(uk.alternates).toEqual({ canonical: languages.uk, languages });
    expect(en.title).toBe(
      "Fixture Bilingual Project with its own Ukrainian page — Maksym Chernenko",
    );
    expect(uk.title).toBe(
      "Двомовний тестовий проєкт про дихлордифенілтрихлорметилметан — Максим Черненко",
    );
    expect(uk.description).not.toBe(en.description);
    expect(uk.openGraph).toMatchObject({
      title: uk.title,
      description: uk.description,
      url: languages.uk,
      locale: "uk_UA",
      siteName: "Максим Черненко",
    });
    expect(image(uk)).toMatchObject({
      url: `${languages.uk}og.png`,
      width: 1200,
      height: 630,
      alt: "Роботи — Двомовний тестовий проєкт про дихлордифенілтрихлорметилметан — Максим Черненко — Senior Frontend Engineer",
    });
  });

  it("describes an English Fallback in English and names the English page, with no alternates (D2)", () => {
    const uk = pageMetadata(
      { kind: "project", locale: "uk", slug: TRACER },
      data,
      settings,
    );
    const english = `${SITE}/en/work/${TRACER}/`;
    expect(uk.alternates).toEqual({ canonical: english });
    expect(uk.title).toBe("Fixture Tracer Project — Maksym Chernenko");
    expect(uk.openGraph).toMatchObject({
      url: english,
      locale: "en_US",
      siteName: "Maksym Chernenko",
    });
    // The image beside the page itself, drawn in English.
    expect(image(uk)).toMatchObject({
      url: `${SITE}/uk/work/${TRACER}/og.png`,
      alt: "Work — Fixture Tracer Project — Maksym Chernenko — Senior Frontend Engineer",
    });
    // The English page has no Ukrainian one to name either (G2).
    expect(
      pageMetadata(
        { kind: "project", locale: "en", slug: TRACER },
        data,
        settings,
      ).alternates,
    ).toEqual({ canonical: english });
  });

  it("judges each ADR by its own language, not its Project's", () => {
    const adr = (number: number) =>
      pageMetadata(
        { kind: "adr", locale: "uk", slug: CASE, number },
        data,
        settings,
      );
    expect(adr(1).title).toBe(
      "ADR-001: Публікувати статичний експорт — Максим Черненко",
    );
    expect(adr(1).alternates!.canonical).toBe(`${SITE}/uk/work/${CASE}/adr/1/`);
    expect(adr(1).alternates!.languages).toHaveProperty("x-default");
    expect(adr(2).title).toBe(
      "ADR-002: Keep content and revisions in one relational database — Maksym Chernenko",
    );
    expect(adr(2).alternates).toEqual({
      canonical: `${SITE}/en/work/${CASE}/adr/2/`,
    });
  });

  it("counts the Work index in both Locales also with an English-only Profile (D3)", () => {
    const english = englishProfile();
    const work = pageMetadata(
      { kind: "work_index", locale: "uk" },
      english,
      settings,
    );
    expect(work.alternates!.canonical).toBe(`${SITE}/uk/work/`);
    expect(work.openGraph).toMatchObject({ locale: "uk_UA" });
    for (const kind of ["home", "profile"] as const) {
      const page = pageMetadata({ kind, locale: "uk" }, english, settings);
      expect(page.alternates!.languages, kind).toBeUndefined();
      expect(page.openGraph, kind).toMatchObject({ locale: "en_US" });
    }
  });

  it("gives every page its own description of at most 160 characters", () => {
    const pages = indexablePages(data).map(
      (ref) => pageMetadata(ref, data, settings).description!,
    );
    for (const description of pages) {
      expect(description).not.toBe("");
      expect([...description].length).toBeLessThanOrEqual(160);
    }
    expect(new Set(pages).size).toBe(pages.length);
  });

  it("takes the summary's first block with text, never an image's alt", () => {
    const { description } = pageFacts(
      { kind: "project", locale: "en", slug: TRACER },
      withProject((project) => {
        const { summary } = project.locales.en;
        summary.content = [
          {
            type: "image",
            attrs: {
              assetId: "f1a7e000-0000-4000-8000-000000000002",
              alt: "An image's alt",
              decorative: false,
              illustrative: false,
            },
          },
          { type: "paragraph" },
          {
            type: "paragraph",
            content: [
              { type: "text", text: "Ac" },
              { type: "text", text: "me  text", marks: [{ type: "bold" }] },
            ],
          },
          { type: "paragraph", content: [{ type: "text", text: "Second" }] },
        ] as typeof summary.content;
      }),
    );
    expect(description).toBe("Acme text");
  });

  it.each([
    [
      "Rocket 🚀",
      "Work — Rocket — Maksym Chernenko — Senior Frontend Engineer",
    ],
    ["日本語 🚀", "Portfolio"],
  ])(
    "announces the words the card shows for %s, and keeps the page's title (D6)",
    (title, alt) => {
      const changed = withProject((project) => {
        project.locales.en.title = title;
      });
      const page = pageMetadata(
        { kind: "project", locale: "en", slug: TRACER },
        changed,
        settings,
      );
      expect(image(page).alt).toBe(alt);
      expect(page.title).toBe(`${title} — Maksym Chernenko`);
    },
  );

  it("draws a decomposed letter as its composed one", () => {
    const changed = withProject((project) => {
      project.locales.en.title = "Мій".normalize("NFD");
    });
    const { card } = pageFacts(
      { kind: "project", locale: "en", slug: TRACER },
      changed,
    );
    expect(card!.title).toBe("Мій");
    // The Owner's name and title too: they are on every card.
    changed.profile.locales.en.name = "Мій".normalize("NFD");
    changed.profile.locales.en.professionalTitle = "Мій".normalize("NFD");
    expect(pageFacts({ kind: "home", locale: "en" }, changed).card).toEqual({
      title: "Мій",
      professionalTitle: "Мій",
    });
    expect(
      pageFacts({ kind: "work_index", locale: "en" }, changed).card!.name,
    ).toBe("Мій");
  });
});

describe("shortDescription", () => {
  it("keeps a short text whole and on one line", () => {
    expect(shortDescription("  a\n b\t c ")).toBe("a b c");
    expect(shortDescription("x".repeat(160))).toBe("x".repeat(160));
  });

  it("ends after the last whole sentence that fits, without an ellipsis", () => {
    const first = `${"word ".repeat(23)}end.`;
    expect(shortDescription(`${first} ${"More ".repeat(20)}`)).toBe(first);
    expect(
      shortDescription(`${first.slice(0, -1)}?» ${"Ще ".repeat(30)}`),
    ).toBe(`${first.slice(0, -1)}?»`);
    // A full stop that ends no sentence: an abbreviation, a name, an initial.
    for (const text of ["e.g. next", "Node.js next", "J. Smith next"]) {
      const short = shortDescription(
        `${"word ".repeat(23)}${text} ${"more ".repeat(20)}`,
      );
      expect(short, text).toContain(text);
      expect(short.endsWith("more…"), text).toBe(true);
    }
    // One too short to say much is not the whole description.
    expect(shortDescription(`Short. ${"Word ".repeat(40)}`)).toMatch(/Word…$/);
  });

  it("otherwise ends after a clause, as the Homepage's introductions do", () => {
    const home = (locale: "en" | "uk") =>
      shortDescription(data.profile.locales[locale].introduction[0]!);
    expect(home("en")).toBe(
      "I specialize in building accessible, high-performance web applications with React and TypeScript, with a strong focus on frontend architecture…",
    );
    expect(home("uk")).toBe(
      "Спеціалізуюся на розробці доступних і високопродуктивних вебзастосунків із використанням React та TypeScript, приділяючи особливу увагу frontend-архітектурі…",
    );
    const words = "word ".repeat(23);
    expect(shortDescription(`${words}end — ${"more ".repeat(20)}`)).toBe(
      `${words}end…`,
    );
  });

  it("cuts a long one after a word, without its punctuation", () => {
    const text = `${"word ".repeat(31)}end, and more words follow`;
    const short = shortDescription(text);
    expect(short).toBe(`${"word ".repeat(31)}end…`);
    expect(shortDescription("я".repeat(161))).toBe(`${"я".repeat(159)}…`);
    // Never half of a character outside the BMP.
    expect(shortDescription("🚀".repeat(200))).toBe(`${"🚀".repeat(159)}…`);
  });
});

describe("the addresses that are no page of their own", () => {
  it("`/` is the English Homepage: /en/ canonical, no alternates (D3)", () => {
    const root = rootMetadata(data, settings);
    const home = pageMetadata({ kind: "home", locale: "en" }, data, settings);
    expect(root).toEqual({
      ...home,
      alternates: { canonical: `${SITE}/en/` },
    });
    expect(home.alternates!.languages).toBeDefined();
  });

  it("a not-found body has a title and noindex, and nothing else (D5)", () => {
    expect(notFoundMetadata("uk", data)).toEqual({
      title: "Сторінку не знайдено — Максим Черненко",
      robots: { index: false },
    });
  });
});

describe("indexablePages", () => {
  it("lists every page with content of its own, and no fallback", () => {
    expect(indexablePages(data).map(routePath)).toEqual([
      "/en/",
      "/uk/",
      "/en/work/",
      "/uk/work/",
      "/en/profile/",
      "/uk/profile/",
      "/en/accessibility/",
      "/uk/accessibility/",
      `/en/work/${TRACER}/`,
      `/en/work/${BILINGUAL}/`,
      `/uk/work/${BILINGUAL}/`,
      "/en/work/fixture-complete-project/",
      `/en/work/${CASE}/`,
      `/uk/work/${CASE}/`,
      `/en/work/${CASE}/adr/1/`,
      `/uk/work/${CASE}/adr/1/`,
      `/en/work/${CASE}/adr/2/`,
      `/en/work/${CASE}/adr/4/`,
    ]);
  });

  it("is the eight fixed pages without Projects", () => {
    const empty = { ...data, projects: [], featured: [] };
    expect(indexablePages(empty)).toHaveLength(8);
    expect(
      indexablePages({ ...englishProfile(), projects: [], featured: [] }).map(
        routePath,
      ),
    ).toEqual([
      "/en/",
      "/en/work/",
      "/uk/work/",
      "/en/profile/",
      "/en/accessibility/",
      "/uk/accessibility/",
    ]);
  });

  it("agrees with every page's canonical and alternates (G2)", () => {
    const listed = new Set(indexablePages(data).map(routePath));
    for (const ref of indexablePages(data)) {
      const { alternates } = pageMetadata(ref, data, settings);
      expect(alternates!.canonical).toBe(`${SITE}${routePath(ref)}`);
      for (const url of Object.values(alternates!.languages ?? {})) {
        expect(listed.has(String(url).slice(SITE.length))).toBe(true);
      }
    }
  });
});
