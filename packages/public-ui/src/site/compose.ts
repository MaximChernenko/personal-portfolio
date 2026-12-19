// The public page composition's props (story 8.8, Owner D1): the one place
// a render model, a Locale, the site's copy and the Profile's identity (story
// 13.1) become the props of the public header, Project page and footer. The public site (static
// pages) and CMS Preview (client-rendered) both build their props here, so
// the two cannot drift; the Preview parity test proves that they do not.
// Pure: the caller supplies the addressing function (AD-24), which is the
// only difference between the two (public paths on the site; the public
// origin, and the Preview route for the previewed item itself, in the CMS).
// Moved from apps/site (site-header.tsx, route-locale.ts and the Project
// page route) with its behaviour unchanged.
import {
  LOCALES,
  type Locale,
  type ProfileRenderModel,
  type ProjectPeriod,
  type ProjectRenderLocale,
  type ProjectRenderModel,
  type RouteRef,
} from "@portfolio/contracts";
import type { RouteHref, RouteOpensInNewTab } from "#components/level-nav";
import type {
  ProjectPageLanguageNotice,
  ProjectPagePeriod,
  ProjectPageProps,
} from "#components/project-page";
import type { SiteFooterProps } from "#components/site-footer";
import type { SiteHeaderProps } from "#components/site-header";
import { dictionary } from "./dictionaries";
import { contactContent, identity } from "./identity";

/**
 * The Locale the Language Switch leads to (story 6.7): the one Locale that is
 * not `locale`. The switch is a single link, so it needs exactly two Locales.
 */
export function otherLocale(locale: Locale): Locale {
  const [other, ...rest] = LOCALES.filter((l) => l !== locale);
  if (other === undefined || rest.length > 0) {
    throw new Error(
      `The Language Switch needs exactly two Locales, not ${LOCALES.length}.`,
    );
  }
  return other;
}

/**
 * The persistent header of a page in `locale` (story 6.7, Owner Decision 7):
 * the one route-specific input is the Language Switch target, the same item
 * in the other Locale. The name and the Contact action come from `profile`
 * (story 13.1): the live Profile, or in Profile Preview its Working Copy.
 */
export function siteHeaderProps(
  profile: ProfileRenderModel,
  locale: Locale,
  switchTo: RouteRef,
  routeHref: RouteHref,
  opensInNewTab?: RouteOpensInNewTab,
): SiteHeaderProps {
  if (switchTo.locale === locale) {
    throw new Error(
      `The Language Switch of a "${locale}" page must lead to the other Locale, not ${routeHref(switchTo)}.`,
    );
  }
  const dict = dictionary(locale);
  const page = profile.locales[locale];
  const { navItems } = contactContent(profile.contact, dict);
  // The target Locale names itself, in its own language (Decision 6).
  const { token, name } = dictionary(switchTo.locale).languageSwitch;
  if (!name.startsWith(token)) {
    throw new Error(
      `The "${switchTo.locale}" switch name must start with "${token}".`,
    );
  }
  return {
    name: page.name,
    // An English Fallback names the Owner in English (story 13.1).
    nameLang: page.fallback ? page.lang : undefined,
    monogram: identity.monogram,
    homeHref: routeHref({ kind: "home", locale }),
    homeNewTab:
      opensInNewTab?.({ kind: "home", locale }) === true
        ? dict.newTab
        : undefined,
    navLabel: dict.primaryNav,
    items: navItems,
    languageSwitch: {
      href: routeHref(switchTo),
      hreflang: switchTo.locale,
      token,
      name,
    },
  };
}

/**
 * The footer of a page in `locale`: the contact group, from `profile`'s
 * contacts (story 13.1), and, when the environment has a CMS (`adminHref`,
 * its absolute URL), the Admin link.
 */
export function siteFooterProps(
  profile: ProfileRenderModel,
  locale: Locale,
  adminHref: string | undefined,
): SiteFooterProps {
  const dict = dictionary(locale);
  const { footerContact } = contactContent(profile.contact, dict);
  return {
    contact: footerContact,
    admin:
      adminHref === undefined
        ? undefined
        : { href: adminHref, label: dict.admin.label, newTab: dict.newTab },
  };
}

/**
 * The English Fallback notice of a fallback page, from the render model's
 * `fallback`; a fallback page in a Locale without a notice string throws.
 */
function languageNotice(
  locale: Locale,
  slug: string,
  page: ProjectRenderLocale,
): ProjectPageLanguageNotice | undefined {
  if (!page.fallback) return undefined;
  const text = dictionary(locale).englishFallbackNotice;
  if (text === undefined) {
    throw new Error(
      `Project "${slug}": its "${locale}" page is an English Fallback, but "${locale}" has no englishFallbackNotice.`,
    );
  }
  // The plate names the content's language, as that language's switch token.
  return { plate: dictionary(page.lang).languageSwitch.token, text };
}

/**
 * A Project period in `locale` (story 8.8): each end as the Locale's month
 * name and the year, from the dictionary rather than `Intl`, so the static
 * build (Node) and Preview (the browser) print the same words; an omitted
 * end is ongoing.
 */
function periodProps(period: ProjectPeriod, locale: Locale): ProjectPagePeriod {
  const { label, ongoing, months } = dictionary(locale).period;
  const point = ({ year, month }: { year: number; month: number }) => ({
    text: `${months[month - 1]} ${year}`,
    dateTime: `${year}-${String(month).padStart(2, "0")}`,
  });
  return {
    label,
    start: point(period.start),
    end: period.end === undefined ? undefined : point(period.end),
    ongoing,
  };
}

/**
 * The Project page of `model` in `locale`: the render model's pre-resolved
 * `locales[locale]` (on an English Fallback the content carries `lang="en"`
 * under the notice, story 6.7), with the Locale's labels and the level nav,
 * and the public metadata (story 8.8): the Evidence Label chip, the period
 * when supplied and the technologies in the Owner's order. The model carries
 * no NDA field (8.7 D4), so none can appear here.
 */
export function projectPageProps(
  model: ProjectRenderModel,
  locale: Locale,
  routeHref: RouteHref,
  opensInNewTab?: RouteOpensInNewTab,
): ProjectPageProps {
  const page = model.locales[locale];
  const labels = dictionary(locale);
  return {
    lang: page.lang,
    title: page.title,
    summary: page.summary,
    role: page.role,
    keyOutcomes: page.keyOutcomes,
    evidenceLabel: {
      kind: model.evidenceLabel,
      text: labels.evidenceLabel[model.evidenceLabel],
      prefix: labels.evidenceLabel.prefix,
    },
    period:
      model.period === undefined
        ? undefined
        : periodProps(model.period, locale),
    technologies: model.technologies,
    labels: { ...labels.project, newTab: labels.newTab },
    levelNav: {
      label: labels.levelNav.label,
      levelKey: labels.levelNav.levelKey,
      // Home (L0) only: the Work cell (L1) arrives with the Work index
      // story (story 6.5, Owner Decision 1).
      ancestors: [
        {
          ref: { kind: "home", locale },
          label: labels.levelNav.home,
          level: 0,
        },
      ],
    },
    routeHref,
    opensInNewTab,
    languageNotice: languageNotice(locale, model.slug, page),
  };
}
