// What a page says about itself outside its body (story 18.1): title,
// description, canonical and alternate links, and its link preview. One pure
// function from a route and the validated export, used by every page, so a
// page cannot say it differently or forget it. The sitemap and the alternate
// links come from one rule: a page counts for a Locale only when it has
// content of its own there (G2, D2, D3). A Ukrainian address that shows
// English content describes itself in English and names the English page as
// canonical (FR-16).
import type { Metadata } from "next";
import {
  codePointLength,
  type Export,
  hasVisibleText,
  type Locale,
  LOCALES,
  PAGE_IMAGE_FILE,
  type RichText,
  richTextBlockTexts,
  type RouteRef,
  routePath,
} from "@portfolio/contracts";
import {
  adrId,
  dictionary,
  documentTitle,
  otherLocale,
  pageDescription,
  projectAdr,
  siteTitle,
} from "@portfolio/public-ui/site";
import { type CardText, cardWords, drawableCard } from "./card-text";
import type { SiteSettings } from "./site-settings";

/** What one page is about, in the language of the content it shows. */
export interface PageFacts {
  readonly lang: Locale;
  readonly title: string;
  readonly description: string;
  /** Absent when the card shows fixed text: it cannot draw these words. */
  readonly card: CardText | undefined;
}

/** The size every card is drawn at and announced with. */
export const CARD_SIZE = { width: 1200, height: 630 } as const;

const OG_LOCALES: Readonly<Record<Locale, string>> = {
  en: "en_US",
  uk: "uk_UA",
};

const DESCRIPTION_MAX_LENGTH = 160;
/** A cut at a sentence or clause keeps at least this much; else at a word. */
const DESCRIPTION_MIN_LENGTH = 100;

/** A sentence's end before another one; an initial's full stop is none. */
const SENTENCE_END = /(?<!(?:^|[\s.])\p{Lu})[.!?…]["»”)]*(?=\s\p{Lu})/gu;
/** The end of a clause: before its comma, colon, semicolon or dash. */
const CLAUSE_END = /(?=[,;:]\s|\s[–—]\s)/gu;

/**
 * `text` on one line, at most `DESCRIPTION_MAX_LENGTH` characters, whatever
 * its author wrote. A longer one ends after its last whole sentence that
 * fits, else after a clause, else after a word, both with "…"; inside a word
 * only when it is one unbroken word.
 */
export function shortDescription(text: string): string {
  const line = text.replace(/\s+/gu, " ").trim();
  if (codePointLength(line) <= DESCRIPTION_MAX_LENGTH) return line;
  /** The longest part that ends at a match of `end` and has a fair length. */
  const upTo = (end: RegExp, max: number) =>
    [...line.matchAll(end)]
      .map((match) => line.slice(0, match.index + match[0].length))
      .filter((part) => {
        const length = codePointLength(part);
        return length >= DESCRIPTION_MIN_LENGTH && length <= max;
      })
      .at(-1);
  const sentence = upTo(SENTENCE_END, DESCRIPTION_MAX_LENGTH);
  if (sentence !== undefined) return sentence;
  // One place is the ellipsis's own.
  const max = DESCRIPTION_MAX_LENGTH - 1;
  const clause = upTo(CLAUSE_END, max);
  if (clause !== undefined) return `${clause}…`;
  const kept = [...line].slice(0, max + 1);
  const space = kept.lastIndexOf(" ");
  const cut = kept.slice(0, space > 0 ? space : max);
  return `${cut.join("").replace(/[\s\p{Pd}.,:;]+$/u, "")}…`;
}

/** A rich text's first block with text; an image's alt is not its text. */
function firstText(doc: RichText): string {
  const blocks = richTextBlockTexts({
    ...doc,
    content: doc.content.filter((block) => block.type !== "image"),
  });
  return blocks.find(hasVisibleText) ?? "";
}

function exportedProject(data: Export, slug: string) {
  const project = data.projects.find((item) => item.slug === slug);
  if (project === undefined) {
    throw new Error(`Project "${slug}" is not in the export.`);
  }
  return project;
}

/** The language of the content a page shows: its Locale's, or English. */
function contentLang(ref: RouteRef, data: Export): Locale {
  switch (ref.kind) {
    case "home":
    case "profile":
      return data.profile.locales[ref.locale].lang;
    // The site's own words, so available in every Locale (D3).
    case "work_index":
    case "accessibility":
      return ref.locale;
    case "project":
      return exportedProject(data, ref.slug).locales[ref.locale].lang;
    case "adr":
      return projectAdr(exportedProject(data, ref.slug), ref.locale, ref.number)
        .lang;
  }
}

/** Whether the page has content of its own in its address's language. */
const isOwn = (ref: RouteRef, data: Export) =>
  contentLang(ref, data) === ref.locale;

export function pageFacts(ref: RouteRef, data: Export): PageFacts {
  const lang = contentLang(ref, data);
  const dict = dictionary(lang);
  const identity = data.profile.locales[lang];
  const { name, professionalTitle } = identity;
  const page = (
    title: string,
    description: string,
    card: Pick<CardText, "section" | "title">,
  ): PageFacts => ({
    lang,
    title: documentTitle(identity, title),
    description: shortDescription(description),
    card: drawableCard({ ...card, name, professionalTitle }),
  });
  switch (ref.kind) {
    case "home":
      return {
        lang,
        title: siteTitle(identity),
        description: shortDescription(identity.introduction[0]!),
        card: drawableCard({ title: name, professionalTitle }),
      };
    case "work_index":
      return page(
        dict.work.heading,
        pageDescription(identity, dict.descriptions.work),
        { title: dict.work.heading },
      );
    case "profile":
      return page(
        dict.nav.profile,
        pageDescription(identity, dict.descriptions.profile),
        { title: dict.nav.profile },
      );
    case "accessibility":
      return page(
        dict.accessibility.heading,
        pageDescription(identity, dict.descriptions.accessibility),
        { title: dict.accessibility.heading },
      );
    case "project": {
      const { title, summary } = exportedProject(data, ref.slug).locales[
        ref.locale
      ];
      return page(title, firstText(summary), {
        section: dict.nav.work,
        title,
      });
    }
    case "adr": {
      const project = exportedProject(data, ref.slug);
      const adr = projectAdr(project, ref.locale, ref.number);
      const id = adrId(adr.number);
      return page(`${id}: ${adr.title}`, firstText(adr.decision), {
        section: id,
        title: adr.title,
      });
    }
  }
}

/** A card's words as its image's alternative text: those it really shows. */
const cardAlt = (card: CardText | undefined, lang: Locale) =>
  card ? cardWords(card) : dictionary(lang).previewFallback;

/** The same page in `locale`. */
const inLocale = (ref: RouteRef, locale: Locale): RouteRef => ({
  ...ref,
  locale,
});

/** The metadata of the page at `ref`. */
export function pageMetadata(
  ref: RouteRef,
  data: Export,
  { origin }: SiteSettings,
): Metadata {
  const { lang, title, description, card } = pageFacts(ref, data);
  const address = (locale: Locale) =>
    `${origin}${routePath(inLocale(ref, locale))}`;
  // A page without content of its own is the English page at another address.
  const canonical = address(lang);
  const bilingual = LOCALES.every((locale) =>
    isOwn(inLocale(ref, locale), data),
  );
  return {
    title,
    description,
    alternates: {
      canonical,
      ...(bilingual && {
        languages: {
          en: address("en"),
          uk: address("uk"),
          "x-default": address("en"),
        },
      }),
    },
    openGraph: {
      type: "website",
      siteName: data.profile.locales[lang].name,
      title,
      description,
      url: canonical,
      locale: OG_LOCALES[lang],
      images: [
        {
          url: `${address(ref.locale)}${PAGE_IMAGE_FILE}`,
          type: "image/png",
          ...CARD_SIZE,
          alt: cardAlt(card, lang),
        },
      ],
    },
    twitter: { card: "summary_large_image" },
  };
}

/**
 * The metadata of the locale-less `/`: the English Homepage's, which it names
 * as canonical. It is not a page of its own, so it names no alternates (G2).
 */
export function rootMetadata(data: Export, settings: SiteSettings): Metadata {
  const home = pageMetadata({ kind: "home", locale: "en" }, data, settings);
  return {
    ...home,
    alternates: { canonical: home.alternates!.canonical! },
  };
}

/**
 * The metadata of a not-found body (D5): a title and `noindex`. The host can
 * answer `/en/404` with 200, and this keeps that address out of an index too.
 */
export function notFoundMetadata(locale: Locale, data: Export): Metadata {
  return {
    title: documentTitle(
      data.profile.locales[locale],
      dictionary(locale).notFound.heading,
    ),
    robots: { index: false },
  };
}

/**
 * Every page with content of its own, each once per Locale: the sitemap's
 * list. `/`, English Fallbacks and not-found bodies are none.
 */
export function indexablePages(data: Export): RouteRef[] {
  const locale = "en";
  const english: RouteRef[] = [
    { kind: "home", locale },
    { kind: "work_index", locale },
    { kind: "profile", locale },
    { kind: "accessibility", locale },
    ...data.projects.flatMap(({ slug, locales }): RouteRef[] => [
      { kind: "project", locale, slug },
      ...locales.en.adrs.map(({ number }): RouteRef => ({
        kind: "adr",
        locale,
        slug,
        number,
      })),
    ]),
  ];
  return english.flatMap((ref) =>
    [ref, inLocale(ref, otherLocale(locale))].filter((page) =>
      isOwn(page, data),
    ),
  );
}
