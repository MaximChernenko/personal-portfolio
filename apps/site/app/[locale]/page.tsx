// The Homepage of one Locale: /en/ and /uk/ (story 6.6), from the export's
// live Profile (story 13.1), in the Launch composition with its readout bay
// (story 13.2; "now" is the build's month) and the featured Projects (story
// 14.3). Its Language Switch leads to the
// other Locale's Homepage (story 6.7).
import type { Metadata } from "next";
import { HomePage } from "@portfolio/public-ui";
import {
  currentMonth,
  homePageProps,
  otherLocale,
} from "@portfolio/public-ui/site";
import { JsonLd, personJsonLd } from "@/app/json-ld";
import { pageMetadata } from "@/app/page-metadata";
import { routeLocale } from "@/app/route-locale";
import { siteRouteHref } from "@/app/site-addressing";
import { featuredModels, siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";
import { siteSettings } from "@/app/site-settings";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  return pageMetadata({ kind: "home", locale }, siteExport(), siteSettings());
}

export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = routeLocale((await params).locale);
  const data = siteExport();
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "home", locale: otherLocale(locale) }}
      />
      <HomePage
        {...homePageProps(
          data.profile,
          featuredModels(data),
          locale,
          siteRouteHref,
          currentMonth(),
        )}
      />
      {/* Here and not in the shared page: CMS Preview shows none (18.1). */}
      <JsonLd value={personJsonLd(locale, data, siteSettings())} />
    </>
  );
}
