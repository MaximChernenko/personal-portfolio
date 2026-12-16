// The Project page of one Locale, statically generated from the validated
// site export (story 6.1, AD-12, AD-24) in its complete composition (story
// 6.5), for every Project in both Locales (story 6.6, Owner Decision 2). The
// page shows the render model's pre-resolved `locales[locale]`: on an English
// Fallback the document keeps the route's `lang` and the content carries the
// model's `lang="en"`, under the whole-item English Fallback notice (story
// 6.7, R5). The Language Switch leads to the same Project in the other
// Locale, through the render model's route. Only the export's slugs are
// built; any other slug has no page.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  type Locale,
  type ProjectRenderLocale,
  routePath,
} from "@portfolio/contracts";
import { ProjectPage } from "@portfolio/public-ui";
import { dictionary, documentTitle } from "@/app/dictionaries";
import { otherLocale, routeLocale } from "@/app/route-locale";
import { siteRouteHref } from "@/app/site-addressing";
import { NO_PROJECTS_PARAM, siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";

export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  const { projects } = siteExport();
  if (projects.length === 0) return [{ slug: NO_PROJECTS_PARAM }];
  return projects.map(({ slug }) => ({ slug }));
}

/** The Project's page in `locale`, checked against this route's path. */
function localePage(locale: Locale, slug: string) {
  if (slug === NO_PROJECTS_PARAM) notFound();
  const project = siteExport().projects.find((p) => p.slug === slug);
  if (!project) notFound();
  const page = project.locales[locale];
  const expected = `/${locale}/work/${slug}/`;
  const actual = routePath(page.route);
  if (actual !== expected) {
    throw new Error(
      `Project "${slug}": its "${locale}" route is ${actual}, not ${expected}.`,
    );
  }
  return page;
}

/**
 * The English Fallback notice of a fallback page, from the render model's
 * `fallback`; a fallback page in a Locale without a notice string fails the
 * build.
 */
function languageNotice(
  locale: Locale,
  slug: string,
  page: ProjectRenderLocale,
) {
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

async function pageParams(
  params: PageProps<"/[locale]/work/[slug]">["params"],
) {
  const { locale, slug } = await params;
  return { locale: routeLocale(locale), slug };
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/work/[slug]">): Promise<Metadata> {
  const { locale, slug } = await pageParams(params);
  return { title: documentTitle(locale, localePage(locale, slug).title) };
}

export default async function Page({
  params,
}: PageProps<"/[locale]/work/[slug]">) {
  const { locale, slug } = await pageParams(params);
  const page = localePage(locale, slug);
  const labels = dictionary(locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={localePage(otherLocale(locale), slug).route}
      />
      <ProjectPage
        lang={page.lang}
        title={page.title}
        summary={page.summary}
        role={page.role}
        keyOutcomes={page.keyOutcomes}
        labels={{ ...labels.project, newTab: labels.newTab }}
        levelNav={{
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
        }}
        routeHref={siteRouteHref}
        languageNotice={languageNotice(locale, slug, page)}
      />
    </>
  );
}
