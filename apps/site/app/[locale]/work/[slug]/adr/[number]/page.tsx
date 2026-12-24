// The page of one Public ADR in one Locale (story 14.2; AD-8, AD-24): static,
// from the export's render models, for every live ADR of every Project in
// both Locales. The number is the ADR's permanent one within its Project, so
// a removed ADR's address has no page. The shared composition (`AdrView`)
// renders it, as CMS Preview does.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { type Locale, LOCALES, routePath } from "@portfolio/contracts";
import { AdrView } from "@portfolio/public-ui";
import { adrId, projectAdr } from "@portfolio/public-ui/site";
import { pageMetadata } from "@/app/page-metadata";
import { routeLocale } from "@/app/route-locale";
import { siteMediaHref, siteRouteHref } from "@/app/site-addressing";
import { NO_PROJECTS_PARAM, siteExport } from "@/app/site-export";
import { siteSettings } from "@/app/site-settings";

export const dynamicParams = false;

type Route = "/[locale]/work/[slug]/adr/[number]";

/**
 * Every ADR's address. With none on the whole site it is the one reserved
 * parameter, under the slug finalize-export.mjs deletes: `output: "export"`
 * fails a route that generates nothing.
 */
export function generateStaticParams(): { slug: string; number: string }[] {
  const params = siteExport().projects.flatMap(({ slug, locales }) =>
    locales.en.adrs.map(({ number }) => ({ slug, number: String(number) })),
  );
  return params.length > 0
    ? params
    : [{ slug: NO_PROJECTS_PARAM, number: "1" }];
}

/** The Project and ADR of the route, its addresses checked against it. */
function exportedAdr(slug: string, param: string) {
  const project = siteExport().projects.find((p) => p.slug === slug);
  const number = Number(param);
  if (!project?.locales.en.adrs.some((adr) => adr.number === number)) {
    notFound();
  }
  for (const locale of LOCALES) {
    const expected = `/${locale}/work/${slug}/adr/${param}/`;
    const actual = routePath(projectAdr(project, locale, number).route);
    if (actual !== expected) {
      throw new Error(
        `Project "${slug}": ${adrId(number)}'s "${locale}" route is ${actual}, not ${expected}.`,
      );
    }
  }
  return { project, number };
}

async function pageParams(
  params: PageProps<Route>["params"],
): Promise<{ locale: Locale; slug: string; number: string }> {
  const { locale, slug, number } = await params;
  return { locale: routeLocale(locale), slug, number };
}

export async function generateMetadata({
  params,
}: PageProps<Route>): Promise<Metadata> {
  const { locale, slug, number: param } = await pageParams(params);
  const { number } = exportedAdr(slug, param);
  return pageMetadata(
    { kind: "adr", locale, slug, number },
    siteExport(),
    siteSettings(),
  );
}

export default async function Page({ params }: PageProps<Route>) {
  const { locale, slug, number: param } = await pageParams(params);
  const { project, number } = exportedAdr(slug, param);
  return (
    <AdrView
      model={project}
      number={number}
      profile={siteExport().profile}
      locale={locale}
      routeHref={siteRouteHref}
      mediaHref={siteMediaHref}
    />
  );
}
