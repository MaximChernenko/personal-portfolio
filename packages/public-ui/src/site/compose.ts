// The public page composition's props (story 8.8, Owner D1): the one place
// a render model, a Locale, the site's copy and the Profile's identity (story
// 13.1) become the props of the public header, the Homepage, the Work index,
// the Profile page (story 13.2), the Project page and the footer. The public
// site (static
// pages) and CMS Preview (client-rendered) both build their props here, so
// the two cannot drift; the Preview parity test proves that they do not.
// Pure: the caller supplies the addressing function (AD-24), which is the
// only difference between the two (public paths on the site; the public
// origin, and the Preview route for the previewed item itself, in the CMS).
// Moved from apps/site (site-header.tsx, route-locale.ts and the Project
// page route) with its behaviour unchanged.
import {
  CV_PATH,
  cvFileName,
  LOCALES,
  type Locale,
  type ProfileRenderModel,
  type ProjectAdr,
  type ProjectPeriod,
  type ProjectRenderLocale,
  type ProjectRenderModel,
  type RouteRef,
} from "@portfolio/contracts";
import type { DownloadLinkProps } from "#components/action-link";
import type { AdrPageProps } from "#components/adr-page";
import type { AdrLink } from "#components/adr-port";
import type { AdrSiblingLink } from "#components/adr-sibling-nav";
import type {
  FeaturedProject,
  FeaturedWorkProps,
} from "#components/featured-work";
import type { HomePageProps } from "#components/home-page";
import type {
  LevelNavAncestor,
  RouteHref,
  RouteOpensInNewTab,
} from "#components/level-nav";
import type { MediaHref, RichTextMedia } from "#components/rich-text";
import type { PeriodPoint, PeriodValue } from "#components/period";
import type { ProfilePageProps } from "#components/profile-page";
import type {
  ProjectPageCaseStudy,
  ProjectPageLanguageNotice,
  ProjectPageProps,
} from "#components/project-page";
import {
  READOUT_SCALE,
  type ReadoutBayProps,
  type ReadoutExperienceEntry,
} from "#components/readout-bay";
import type { SiteFooterProps } from "#components/site-footer";
import type {
  SiteHeaderNavItem,
  SiteHeaderProps,
} from "#components/site-header";
import type { StatementPageProps } from "#components/statement-page";
import type { WorkIndexProps } from "#components/work-index";
import { ACCESSIBILITY_STATEMENT, UPDATED } from "./accessibility-statement";
import { type Dictionary, dictionary } from "./dictionaries";
import {
  CONTACT_ID,
  CONTACT_PANEL_ID,
  contactContent,
  fallbackNotice,
  HEADER_MENU_ID,
  identity,
  surnameOf,
} from "./identity";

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

/** A ref's hidden new-tab note when `opensInNewTab` says it leaves. */
function newTabNote(
  ref: RouteRef,
  dict: Dictionary,
  opensInNewTab: RouteOpensInNewTab | undefined,
): string | undefined {
  return opensInNewTab?.(ref) === true ? dict.newTab : undefined;
}

/**
 * The header cell a page belongs to (story 13.2): the Work index is Work's
 * own page and a Project or one of its ADRs is within Work; the
 * Profile page is Profile's. The Homepage, the accessibility statement and
 * a not-found body have none.
 */
function currentSection(
  page: RouteRef,
): { kind: "work_index" | "profile"; current: "page" | "true" } | undefined {
  switch (page.kind) {
    case "work_index":
      return { kind: "work_index", current: "page" };
    case "project":
    case "adr":
      return { kind: "work_index", current: "true" };
    case "profile":
      return { kind: "profile", current: "page" };
    case "home":
    case "accessibility":
      return undefined;
  }
}

/**
 * The persistent header of a page in `locale` (story 6.7, Owner Decision 7):
 * the one route-specific input is the Language Switch target, the same item
 * in the other Locale, which also names the page's header cell (story 13.2:
 * `aria-current`). The name and the Contact disclosure come from `profile`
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
  const { contactRows } = contactContent(profile.contact, dict);
  const section = currentSection(switchTo);
  const cell = (
    kind: "work_index" | "profile",
    label: string,
  ): SiteHeaderNavItem => {
    const ref: RouteRef = { kind, locale };
    return {
      label,
      href: routeHref(ref),
      current: section?.kind === kind ? section.current : undefined,
      newTab: newTabNote(ref, dict, opensInNewTab),
    };
  };
  // The target Locale names itself, in its own language (Decision 6).
  const language = (of: Locale) => {
    const { token, name } = dictionary(of).languageSwitch;
    if (!name.startsWith(token)) {
      throw new Error(`The "${of}" switch name must start with "${token}".`);
    }
    return { hreflang: of, token, name };
  };
  return {
    name: page.name.trim(),
    surname: surnameOf(page.name),
    // An English Fallback names the Owner in English (story 13.1).
    nameLang: page.fallback ? page.lang : undefined,
    monogram: identity.monogram,
    homeHref: routeHref({ kind: "home", locale }),
    homeNewTab:
      opensInNewTab?.({ kind: "home", locale }) === true
        ? dict.newTab
        : undefined,
    navLabel: dict.primaryNav,
    // Work, then Profile (story 13.2): both pages always exist.
    cells: [
      cell("work_index", dict.nav.work),
      cell("profile", dict.nav.profile),
    ],
    // No channel, no Contact control: its panel and target would be empty.
    contact:
      contactRows.length === 0
        ? undefined
        : {
            label: dict.contact,
            fallbackHref: `#${CONTACT_ID}`,
            panelId: CONTACT_PANEL_ID,
            name: page.name,
            professionalTitle: page.professionalTitle,
            lang: page.fallback ? page.lang : undefined,
            rows: contactRows,
            newTab: dict.newTab,
            closeLabel: dict.close,
          },
    languageSwitch: {
      href: routeHref(switchTo),
      ...language(switchTo.locale),
      label: dict.language,
      current: language(locale),
    },
    themeSwitch: dict.themeSwitch,
    menu: { ...dict.menu, id: HEADER_MENU_ID, lang: locale },
  };
}

/**
 * The footer of a page in `locale`: the contact group, from `profile`'s
 * contacts (story 13.1), the link to the accessibility statement (FR-43),
 * and, when the environment has a CMS (`adminHref`, its absolute URL), the
 * Admin link.
 */
export function siteFooterProps(
  profile: ProfileRenderModel,
  locale: Locale,
  adminHref: string | undefined,
  routeHref: RouteHref,
  opensInNewTab?: RouteOpensInNewTab,
): SiteFooterProps {
  const dict = dictionary(locale);
  const statementRef: RouteRef = { kind: "accessibility", locale };
  const { footerContact } = contactContent(profile.contact, dict);
  return {
    contact: footerContact,
    accessibility: {
      href: routeHref(statementRef),
      label: dict.accessibility.heading,
      newTab: newTabNote(statementRef, dict, opensInNewTab),
    },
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

/** The tag at a link to English content on `locale`'s page, if it has one. */
function englishTag(
  locale: Locale,
  lang: Locale,
  what: string,
): string | undefined {
  if (lang === locale) return undefined;
  const tag = dictionary(locale).englishLinkTag;
  if (tag === undefined) {
    throw new Error(
      `${what} is shown in "${lang}" on "${locale}" pages, but "${locale}" has no englishLinkTag.`,
    );
  }
  return tag;
}

/** The boundary notice before English content on `locale`'s page (14.2). */
function boundaryNotice(
  locale: Locale,
  lang: Locale,
  what: string,
): ProjectPageLanguageNotice | undefined {
  if (lang === locale) return undefined;
  const text = dictionary(locale).englishBoundaryNotice;
  if (text === undefined) {
    throw new Error(
      `${what} is shown in "${lang}" on "${locale}" pages, but "${locale}" has no englishBoundaryNotice.`,
    );
  }
  return { plate: dictionary(lang).languageSwitch.token, text };
}

/** "ADR-001": an ADR's visible id, the same in every Locale. */
export function adrId(number: number): string {
  return `ADR-${String(number).padStart(3, "0")}`;
}

/** The Project's ADR `number` on `locale`'s pages; an unknown one throws. */
export function projectAdr(
  model: ProjectRenderModel,
  locale: Locale,
  number: number,
): ProjectAdr {
  const adr = model.locales[locale].adrs.find((item) => item.number === number);
  if (adr === undefined) {
    throw new Error(`Project "${model.slug}" has no ${adrId(number)}.`);
  }
  return adr;
}

/** A link to an ADR from `locale`'s page (story 14.2). */
function adrLink(
  adr: ProjectAdr,
  locale: Locale,
  routeHref: RouteHref,
  opensInNewTab: RouteOpensInNewTab | undefined,
): AdrLink {
  return {
    id: adrId(adr.number),
    href: routeHref(adr.route),
    title: adr.title,
    lang: adr.lang,
    tag: englishTag(locale, adr.lang, adrId(adr.number)),
    newTab: newTabNote(adr.route, dictionary(locale), opensInNewTab),
  };
}

/**
 * The case study of `model` in `locale` (story 14.2), or `undefined`: only a
 * Commercial one has a statement, customized (in the page's language) or the
 * Locale's default. The detail shows its boundary notice when it is in
 * English on a page that is not; under the whole-item notice, which covers
 * the page, it shows none. Evidence on `siteOrigin` is a page of this site:
 * no external link, and in a new tab only from Preview, which it leaves.
 */
function caseStudyProps(
  model: ProjectRenderModel,
  locale: Locale,
  routeHref: RouteHref,
  opensInNewTab: RouteOpensInNewTab | undefined,
  siteOrigin: string | undefined,
): ProjectPageCaseStudy | undefined {
  const page = model.locales[locale];
  if (page.caseStudy === undefined) return undefined;
  const dict = dictionary(locale);
  const { evidenceTypes, commercialStatement, board, ...labels } =
    dict.caseStudy;
  const { problem, statement, detail } = page.caseStudy;
  return {
    labels: { ...labels, board: { ...board, newTab: dict.newTab } },
    problem,
    statement:
      model.evidenceLabel !== "commercial"
        ? undefined
        : statement === undefined
          ? { text: commercialStatement }
          : { text: statement, lang: page.lang },
    detail: detail && {
      lang: detail.lang,
      boundary: page.fallback
        ? undefined
        : boundaryNotice(locale, detail.lang, `"${model.slug}"'s detail`),
      constraints: detail.constraints,
      architecture: detail.architecture,
      keyDecisions: detail.keyDecisions.map(({ title, rationale, adr }) => ({
        title,
        rationale,
        adr:
          adr === undefined
            ? undefined
            : adrLink(
                projectAdr(model, locale, adr),
                locale,
                routeHref,
                opensInNewTab,
              ),
      })),
      evidence: detail.evidence.map(({ type, label, url }) => ({
        type: evidenceTypes[type],
        label,
        href: url,
        destination: new URL(url).host,
        ownPage:
          new URL(url).origin === siteOrigin
            ? { newTab: opensInNewTab !== undefined }
            : undefined,
      })),
    },
  };
}

/**
 * A Project period in `locale` (story 8.8): each end as the Locale's month
 * name and the year, from the dictionary rather than `Intl`, so the static
 * build (Node) and Preview (the browser) print the same words; an omitted
 * end is ongoing.
 */
function periodProps(period: ProjectPeriod, locale: Locale): PeriodValue {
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
 * no NDA field (8.7 D4), so none can appear here. `siteOrigin` is the public
 * site's own origin, which tells evidence on it from an external link.
 */
export function projectPageProps(
  model: ProjectRenderModel,
  locale: Locale,
  routeHref: RouteHref,
  mediaHref: MediaHref,
  opensInNewTab?: RouteOpensInNewTab,
  siteOrigin?: string,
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
      // Home (L0) › Work (L1) (story 13.2; deferred entry 6.5).
      ancestors: [
        homeAncestor(locale),
        {
          ref: { kind: "work_index", locale },
          label: labels.nav.work,
          level: 1,
        },
      ],
    },
    routeHref,
    opensInNewTab,
    media: mediaProps(model, locale, mediaHref),
    languageNotice: languageNotice(locale, model.slug, page),
    caseStudy: caseStudyProps(
      model,
      locale,
      routeHref,
      opensInNewTab,
      siteOrigin,
    ),
    records:
      page.adrs.length === 0
        ? undefined
        : {
            heading: labels.adr.related,
            adrs: page.adrs.map((adr) =>
              adrLink(adr, locale, routeHref, opensInNewTab),
            ),
          },
  };
}

/** What a page of `model` needs to show its images (story 15.1). */
function mediaProps(
  model: ProjectRenderModel | ProfileRenderModel,
  locale: Locale,
  href: MediaHref,
): RichTextMedia {
  const { illustrative: text, prefix } = dictionary(locale).evidenceLabel;
  return { refs: model.media ?? [], href, illustrative: { text, prefix } };
}

/** A calendar day in `locale`, from the dictionary: "21 December 2026". */
function dayProps(date: string, locale: Locale): PeriodPoint {
  const [year, month, day] = date.split("-").map(Number) as [
    number,
    number,
    number,
  ];
  const { dateMonths } = dictionary(locale).adr;
  return { text: `${day} ${dateMonths[month - 1]} ${year}`, dateTime: date };
}

/**
 * The page of one Public ADR in `locale` (story 14.2; FR-11): the record as
 * the model resolved it, whole in the page's language or, under the notice,
 * in English; the level nav down to its Project; and the sibling nav: back
 * to the Project, the neighbours by number, and its place among the ADRs
 * (which is not its number once one was removed).
 */
export function adrPageProps(
  model: ProjectRenderModel,
  locale: Locale,
  number: number,
  routeHref: RouteHref,
  mediaHref: MediaHref,
  opensInNewTab?: RouteOpensInNewTab,
): AdrPageProps {
  const dict = dictionary(locale);
  const page = model.locales[locale];
  const adr = projectAdr(model, locale, number);
  const at = page.adrs.indexOf(adr);
  const { siblings, back, previous, next, of } = dict.adr;
  // Without a record the slot stays, without a link.
  const sibling = (
    key: string,
    record: ProjectAdr | undefined,
  ): AdrSiblingLink => ({
    key,
    link: record && adrLink(record, locale, routeHref, opensInNewTab),
  });
  return {
    id: adrId(number),
    lang: adr.lang,
    title: adr.title,
    date: dayProps(adr.date, locale),
    context: adr.context,
    decision: adr.decision,
    alternatives: adr.alternatives,
    consequences: adr.consequences,
    labels: {
      context: dict.adr.context,
      decision: dict.adr.decision,
      alternatives: dict.adr.alternatives,
      consequences: dict.adr.consequences,
      date: dict.adr.date,
      newTab: dict.newTab,
    },
    levelNav: {
      label: dict.levelNav.label,
      levelKey: dict.levelNav.levelKey,
      ancestors: [
        homeAncestor(locale),
        {
          ref: { kind: "work_index", locale },
          label: dict.nav.work,
          level: 1,
        },
        { ref: page.route, label: page.title, lang: page.lang, level: 2 },
      ],
    },
    siblings: {
      label: siblings,
      position: `${at + 1} ${of} ${page.adrs.length}`,
      links: [
        {
          key: back,
          link: {
            href: routeHref(page.route),
            title: page.title,
            lang: page.lang,
            // A Project in English on a page that is not (story 18.2).
            tag: englishTag(locale, page.lang, `"${model.slug}"`),
            newTab: newTabNote(page.route, dict, opensInNewTab),
          },
        },
        sibling(previous, page.adrs[at - 1]),
        sibling(next, page.adrs[at + 1]),
      ],
    },
    routeHref,
    opensInNewTab,
    media: mediaProps(model, locale, mediaHref),
    languageNotice: boundaryNotice(locale, adr.lang, adrId(number)),
  };
}

/** The level nav's Home cell (L0) of a page in `locale`. */
function homeAncestor(locale: Locale): LevelNavAncestor {
  return {
    ref: { kind: "home", locale },
    label: dictionary(locale).levelNav.home,
    level: 0,
  };
}

/** A month as one comparable number. */
function monthIndex({ year, month }: { year: number; month: number }): number {
  return year * 12 + (month - 1);
}

/** The calendar month of `date` (UTC): the readout's "now". */
export function currentMonth(date: Date = new Date()): {
  year: number;
  month: number;
} {
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

/** The readout lists the newest entries only (story 13.2). */
export const READOUT_ENTRIES = 4;

/** "2019 – 2024", "2024 – present" or "2024": a period in years. */
function yearsText(period: ProjectPeriod, locale: Locale): string {
  const { start, end } = period;
  if (end === undefined) {
    return `${start.year} – ${dictionary(locale).period.ongoing}`;
  }
  return end.year === start.year
    ? String(start.year)
    : `${start.year} – ${end.year}`;
}

/**
 * The Homepage readout bay of one Locale (story 13.2, D3; EXPERIENCE.md
 * Readout bay): only the Profile's published facts, primary expertise and
 * the newest four Experience entries ("role · employer · years", the
 * employer as the model resolved it, so an Anonymized entry shows its
 * descriptor). With two or more entries, each gets its span on one scale
 * from the earliest start to the end of `now`'s month (later if an entry
 * ends after it), for the decorative bar. With neither fact, no bay.
 */
export function readoutProps(
  profile: ProfileRenderModel,
  locale: Locale,
  routeHref: RouteHref,
  now: { year: number; month: number },
  opensInNewTab?: RouteOpensInNewTab,
): ReadoutBayProps | undefined {
  const dict = dictionary(locale);
  const page = profile.locales[locale];
  const latest = page.experience.slice(0, READOUT_ENTRIES);
  if (page.primaryExpertise === undefined && latest.length === 0) {
    return undefined;
  }

  let experience: ReadoutBayProps["experience"];
  if (latest.length > 0) {
    const drawn = latest.length >= 2;
    const nowEnd = monthIndex(now) + 1;
    const from = Math.min(...latest.map((e) => monthIndex(e.period.start)));
    const to = Math.max(
      nowEnd,
      ...latest.map((e) =>
        e.period.end === undefined ? nowEnd : monthIndex(e.period.end) + 1,
      ),
    );
    const span = Math.max(to - from, 1);
    const at = (index: number) =>
      Math.round(
        (Math.min(Math.max(index - from, 0), span) / span) * READOUT_SCALE * 10,
      ) / 10;
    const entries = latest.map((entry): ReadoutExperienceEntry => {
      const { start, end } = entry.period;
      return {
        role: entry.roleTitle,
        employer: entry.employer,
        years: yearsText(entry.period, locale),
        bar: drawn
          ? {
              from: at(monthIndex(start)),
              to: at(end === undefined ? nowEnd : monthIndex(end) + 1),
              ongoing: end === undefined,
            }
          : undefined,
      };
    });
    experience = {
      key: dict.readout.experience,
      entries,
      scale: drawn
        ? {
            start: String(Math.floor(from / 12)),
            end:
              to === nowEnd
                ? dict.period.ongoing
                : String(Math.floor((to - 1) / 12)),
          }
        : undefined,
    };
  }

  const profileRef: RouteRef = { kind: "profile", locale };
  return {
    label: dict.readout.label,
    lang: page.fallback ? page.lang : undefined,
    primaryExpertise:
      page.primaryExpertise === undefined
        ? undefined
        : { key: dict.readout.primaryExpertise, value: page.primaryExpertise },
    experience,
    fullProfile: {
      href: routeHref(profileRef),
      label: dict.readout.fullProfile,
      newTab: newTabNote(profileRef, dict, opensInNewTab),
    },
  };
}

/** The accessibility statement of one Locale (FR-43, story 19.2). */
export function accessibilityPageProps(
  profile: ProfileRenderModel,
  locale: Locale,
  routeHref: RouteHref,
): StatementPageProps {
  const dict = dictionary(locale);
  const { updated, intro, sections } = ACCESSIBILITY_STATEMENT[locale];
  const { contactRows } = contactContent(profile.contact, dict);
  const [year, month, day] = UPDATED;
  return {
    title: dict.accessibility.heading,
    updated: `${updated} ${day} ${dict.adr.dateMonths[month - 1]} ${year}`,
    intro,
    sections,
    contact: { heading: dict.contact, rows: contactRows },
    newTab: dict.newTab,
    levelNav: {
      label: dict.levelNav.label,
      levelKey: dict.levelNav.levelKey,
      ancestors: [
        { ref: { kind: "home", locale }, label: dict.levelNav.home, level: 0 },
      ],
    },
    routeHref,
  };
}

/** A featured platform shows at most this many ADR ports (story 14.3, D4). */
export const FEATURED_PORTS = 3;

/**
 * The Homepage's featured platforms (story 14.3), one per model in the order
 * given, or `undefined` without any (LR-3). Each is its own Project's page in
 * the Locale, so an English-only one is in English with the link tag whatever
 * the Profile's own Locales. The ports are the first ADRs by number; the
 * total is in the availability line.
 */
function featuredProps(
  featured: readonly ProjectRenderModel[],
  locale: Locale,
  routeHref: RouteHref,
  opensInNewTab: RouteOpensInNewTab | undefined,
): FeaturedWorkProps | undefined {
  if (featured.length === 0) return undefined;
  const dict = dictionary(locale);
  return {
    heading: dict.home.featured,
    recordsLabel: dict.adr.siblings,
    portLabels: dict.caseStudy.port,
    newTab: dict.newTab,
    projects: featured.map((model): FeaturedProject => {
      const page = model.locales[locale];
      return {
        slug: model.slug,
        lang: page.lang,
        title: page.title,
        summary: page.summary,
        evidenceLabel: {
          kind: model.evidenceLabel,
          text: dict.evidenceLabel[model.evidenceLabel],
          prefix: dict.evidenceLabel.prefix,
        },
        availability: availability(page, dict),
        linkTag: englishTag(locale, page.lang, `Project "${model.slug}"`),
        adrs: page.adrs
          .slice(0, FEATURED_PORTS)
          .map((adr) => adrLink(adr, locale, routeHref, opensInNewTab)),
        action: {
          href: routeHref(page.route),
          label:
            page.caseStudy === undefined
              ? dict.home.viewProject
              : dict.home.readCaseStudy,
          newTab: newTabNote(page.route, dict, opensInNewTab),
        },
      };
    }),
  };
}

/** Where a CV is downloaded from, by its hash (story 20.3). */
export type CvHref = (sha256: string) => string;

/** The published CV's address, the same whatever file it is. */
const publicCvHref: CvHref = () => CV_PATH;

const KILOBYTE = 1_024;

/** "PDF, 240 KB" or "PDF, 1.2 MB": a file's type and size in words. */
export function pdfSize(bytes: number, locale: Locale): string {
  const { kilobytes, megabytes, decimalMark } = dictionary(locale).cv;
  const whole = Math.max(1, Math.round(bytes / KILOBYTE));
  const size =
    whole < KILOBYTE
      ? `${whole}\u00a0${kilobytes}`
      : `${(bytes / KILOBYTE ** 2).toFixed(1).replace(".", decimalMark)}\u00a0${megabytes}`;
  return `PDF, ${size}`;
}

/**
 * The CV of the Homepage and the Profile page, or `undefined` without one.
 * There is one file, in English (Owner, 2026-12-29), so every other Locale's
 * link has the language tag, whatever the Profile's own Locales. It is saved
 * under the Owner's English name.
 */
function cvProps(
  profile: ProfileRenderModel,
  locale: Locale,
  cvHref: CvHref,
): DownloadLinkProps | undefined {
  const { cv } = profile;
  if (cv === undefined) return undefined;
  return {
    href: cvHref(cv.sha256),
    label: dictionary(locale).cv.download,
    detail: pdfSize(cv.bytes, locale),
    fileName: cvFileName(profile.locales.en.name),
    linkTag: englishTag(locale, "en", "The CV"),
  };
}

/**
 * The Homepage of one Locale (story 6.4; the Profile, story 13.1; the
 * Launch composition, story 13.2), as `HomePage` props: the Profile's
 * pre-resolved page for the Locale, its readout bay and contacts, the
 * `featured` Projects in the Owner's order (story 14.3), "View work" and the
 * CV (story 20.3). On an English Fallback the identity carries `lang="en"`
 * under the notice.
 */
export function homePageProps(
  profile: ProfileRenderModel,
  featured: readonly ProjectRenderModel[],
  locale: Locale,
  routeHref: RouteHref,
  now: { year: number; month: number },
  opensInNewTab?: RouteOpensInNewTab,
  cvHref: CvHref = publicCvHref,
): HomePageProps {
  const dict = dictionary(locale);
  const page = profile.locales[locale];
  const { contactRows } = contactContent(profile.contact, dict);
  const workRef: RouteRef = { kind: "work_index", locale };
  return {
    name: page.name,
    professionalTitle: page.professionalTitle,
    introduction: page.introduction,
    lang: page.fallback ? page.lang : undefined,
    languageNotice: fallbackNotice(locale, page.lang, page.fallback),
    readout: readoutProps(profile, locale, routeHref, now, opensInNewTab),
    contact: { heading: dict.contact, rows: contactRows, newTab: dict.newTab },
    featured: featuredProps(featured, locale, routeHref, opensInNewTab),
    viewWork: {
      href: routeHref(workRef),
      label: dict.home.viewWork,
      newTab: newTabNote(workRef, dict, opensInNewTab),
    },
    cv: cvProps(profile, locale, cvHref),
  };
}

/** "Case study · 3 ADRs", or `undefined` with neither (story 14.2). */
function availability(
  page: ProjectRenderLocale,
  dict: Dictionary,
): string | undefined {
  const { caseStudy, adr, adrs } = dict.availability;
  const parts = [
    ...(page.caseStudy === undefined ? [] : [caseStudy]),
    ...(page.adrs.length === 0
      ? []
      : [`${page.adrs.length} ${page.adrs.length === 1 ? adr : adrs}`]),
  ];
  return parts.length === 0 ? undefined : parts.join(" · ");
}

/**
 * The Work index of one Locale (story 13.2): the export's Projects in their
 * order (the Work order, applied by the API), each from its pre-resolved
 * `locales[locale]`. A row of an English Fallback Project carries the
 * content's `lang` and, in a Locale that has one, the "англійською" tag; a
 * fallback in a Locale without a tag throws.
 */
export function workIndexProps(
  projects: readonly ProjectRenderModel[],
  locale: Locale,
  routeHref: RouteHref,
  opensInNewTab?: RouteOpensInNewTab,
): WorkIndexProps {
  const dict = dictionary(locale);
  return {
    heading: dict.work.heading,
    empty: dict.work.empty,
    newTab: dict.newTab,
    rows: projects.map((model) => {
      const page = model.locales[locale];
      let linkTag: string | undefined;
      if (page.fallback) {
        linkTag = dict.englishLinkTag;
        if (linkTag === undefined) {
          throw new Error(
            `Project "${model.slug}": its "${locale}" page is an English Fallback, but "${locale}" has no englishLinkTag.`,
          );
        }
      }
      return {
        slug: model.slug,
        href: routeHref(page.route),
        newTab: newTabNote(page.route, dict, opensInNewTab),
        lang: page.lang,
        title: page.title,
        summary: page.summary,
        evidenceLabel: {
          kind: model.evidenceLabel,
          text: dict.evidenceLabel[model.evidenceLabel],
          prefix: dict.evidenceLabel.prefix,
        },
        period:
          model.period === undefined
            ? undefined
            : periodProps(model.period, locale),
        linkTag,
        availability: availability(page, dict),
      };
    }),
    levelNav: {
      label: dict.levelNav.label,
      levelKey: dict.levelNav.levelKey,
      ancestors: [homeAncestor(locale)],
    },
    routeHref,
    opensInNewTab,
  };
}

/**
 * The Profile page of one Locale (story 13.2): the Profile's pre-resolved
 * page, so an English Fallback shows every section in English with
 * `lang="en"` under the notice; each section only when it has entries
 * (LR-3, FR-7). Only render-model fields reach it.
 */
export function profilePageProps(
  profile: ProfileRenderModel,
  locale: Locale,
  routeHref: RouteHref,
  mediaHref: MediaHref,
  opensInNewTab?: RouteOpensInNewTab,
  cvHref: CvHref = publicCvHref,
): ProfilePageProps {
  const dict = dictionary(locale);
  const page = profile.locales[locale];
  const { contactRows } = contactContent(profile.contact, dict);
  const labels = dict.profile;
  return {
    lang: page.lang,
    name: page.name,
    professionalTitle: {
      key: labels.professionalTitle,
      value: page.professionalTitle,
    },
    primaryExpertise:
      page.primaryExpertise === undefined
        ? undefined
        : { key: labels.primaryExpertise, value: page.primaryExpertise },
    cv: cvProps(profile, locale, cvHref),
    experience:
      page.experience.length === 0
        ? undefined
        : {
            heading: labels.experience,
            entries: page.experience.map((entry) => ({
              role: entry.roleTitle,
              employer: entry.employer,
              period: periodProps(entry.period, locale),
              summary: entry.summary,
            })),
          },
    skills:
      page.skills.length === 0
        ? undefined
        : { heading: labels.skills, groups: page.skills },
    education:
      page.education.length === 0
        ? undefined
        : {
            heading: labels.education,
            entries: page.education.map((entry) => ({
              institution: entry.institution,
              qualification: entry.qualification,
              period:
                entry.period === undefined
                  ? undefined
                  : periodProps(entry.period, locale),
            })),
          },
    contact:
      contactRows.length === 0
        ? undefined
        : { heading: dict.contact, rows: contactRows },
    languageNotice: fallbackNotice(locale, page.lang, page.fallback),
    newTab: dict.newTab,
    levelNav: {
      label: dict.levelNav.label,
      levelKey: dict.levelNav.levelKey,
      ancestors: [homeAncestor(locale)],
      current: dict.nav.profile,
    },
    routeHref,
    opensInNewTab,
    media: mediaProps(profile, locale, mediaHref),
  };
}
