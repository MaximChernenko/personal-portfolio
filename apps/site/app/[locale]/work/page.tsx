// The Work index of one Locale: /en/work/ and /uk/work/ (story 13.2), from
// the export's live Projects in the export's order, which is the Work order
// the API applies (FR-24): the site never re-sorts. Built also when no
// Project is live: one plain line and no list. Its Language Switch leads to
// the other Locale's Work index.
import type { Metadata } from "next";
import { WorkIndex } from "@portfolio/public-ui";
import { otherLocale, workIndexProps } from "@portfolio/public-ui/site";
import { pageMetadata } from "@/app/page-metadata";
import { routeLocale } from "@/app/route-locale";
import { siteRouteHref } from "@/app/site-addressing";
import { siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";
import { siteSettings } from "@/app/site-settings";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/work">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  return pageMetadata(
    { kind: "work_index", locale },
    siteExport(),
    siteSettings(),
  );
}

export default async function Work({ params }: PageProps<"/[locale]/work">) {
  const locale = routeLocale((await params).locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "work_index", locale: otherLocale(locale) }}
      />
      <WorkIndex
        {...workIndexProps(siteExport().projects, locale, siteRouteHref)}
      />
    </>
  );
}
