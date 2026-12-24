// The locale-less `/`: the English Homepage in place (story 6.6, Owner
// Decision 10), which declares `/en/` canonical. Its Language Switch
// leads to the Ukrainian Homepage (story 6.7). From the export's live Profile
// (story 13.1) and its featured Projects (story 14.3).
import type { Metadata } from "next";
import { HomePage } from "@portfolio/public-ui";
import { currentMonth, homePageProps } from "@portfolio/public-ui/site";
import { JsonLd, personJsonLd } from "@/app/json-ld";
import { rootMetadata } from "@/app/page-metadata";
import { siteRouteHref } from "@/app/site-addressing";
import { featuredModels, siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";
import { siteSettings } from "@/app/site-settings";

export function generateMetadata(): Metadata {
  return rootMetadata(siteExport(), siteSettings());
}

export default function Home() {
  const data = siteExport();
  return (
    <>
      <SitePageHeader locale="en" switchTo={{ kind: "home", locale: "uk" }} />
      <HomePage
        {...homePageProps(
          data.profile,
          featuredModels(data),
          "en",
          siteRouteHref,
          currentMonth(),
        )}
      />
      <JsonLd value={personJsonLd("en", data, siteSettings())} />
    </>
  );
}
