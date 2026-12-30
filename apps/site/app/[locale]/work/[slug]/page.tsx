// The Project page of one Locale, statically generated from the validated
// site export (story 6.1, AD-12, AD-24) in its complete composition (story
// 6.5), for every Project in both Locales (story 6.6, Owner Decision 2). The
// page shows the render model's pre-resolved `locales[locale]`: on an English
// Fallback the document keeps the route's `lang` and the content carries the
// model's `lang="en"`, under the whole-item English Fallback notice (story
// 6.7, R5). The Language Switch leads to the same Project in the other
// Locale, through the render model's route. Only the export's slugs are
// built; any other slug has no page. The header and the Project page come
// from the shared composition (`ProjectView`, story 8.8), which CMS Preview
// renders too, with the export's live Profile (story 13.1).
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type Locale, routePath } from "@portfolio/contracts";
import { ProjectView } from "@portfolio/public-ui";
import { pageMetadata } from "@/app/page-metadata";
import { routeLocale } from "@/app/route-locale";
import { siteMediaHref, siteRouteHref } from "@/app/site-addressing";
import { NO_PROJECTS_PARAM, siteExport } from "@/app/site-export";
import { siteSettings } from "@/app/site-settings";

export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  const { projects } = siteExport();
  if (projects.length === 0) return [{ slug: NO_PROJECTS_PARAM }];
  return projects.map(({ slug }) => ({ slug }));
}

/** The Project, with its pages' routes checked against this route's paths. */
function exportedProject(slug: string) {
  if (slug === NO_PROJECTS_PARAM) notFound();
  const project = siteExport().projects.find((p) => p.slug === slug);
  if (!project) notFound();
  for (const [locale, page] of Object.entries(project.locales)) {
    const expected = `/${locale}/work/${slug}/`;
    const actual = routePath(page.route);
    if (actual !== expected) {
      throw new Error(
        `Project "${slug}": its "${locale}" route is ${actual}, not ${expected}.`,
      );
    }
  }
  return project;
}

async function pageParams(
  params: PageProps<"/[locale]/work/[slug]">["params"],
): Promise<{ locale: Locale; slug: string }> {
  const { locale, slug } = await params;
  return { locale: routeLocale(locale), slug };
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/work/[slug]">): Promise<Metadata> {
  const { locale, slug } = await pageParams(params);
  exportedProject(slug);
  return pageMetadata(
    { kind: "project", locale, slug },
    siteExport(),
    siteSettings(),
  );
}

export default async function Page({
  params,
}: PageProps<"/[locale]/work/[slug]">) {
  const { locale, slug } = await pageParams(params);
  return (
    <ProjectView
      model={exportedProject(slug)}
      profile={siteExport().profile}
      locale={locale}
      routeHref={siteRouteHref}
      mediaHref={siteMediaHref}
      siteOrigin={siteSettings().origin}
    />
  );
}
