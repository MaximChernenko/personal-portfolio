// The Profile page of one Locale: /en/profile/ and /uk/profile/ (story
// 13.2), from the export's live Profile: its pre-resolved page, so a
// Ukrainian English Fallback shows the English Profile with `lang="en"`
// under the notice. Its Language Switch leads to the other Locale's
// Profile page.
import type { Metadata } from "next";
import { ProfilePage } from "@portfolio/public-ui";
import { otherLocale, profilePageProps } from "@portfolio/public-ui/site";
import { pageMetadata } from "@/app/page-metadata";
import { routeLocale } from "@/app/route-locale";
import { siteMediaHref, siteRouteHref } from "@/app/site-addressing";
import { siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";
import { siteSettings } from "@/app/site-settings";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/profile">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  return pageMetadata(
    { kind: "profile", locale },
    siteExport(),
    siteSettings(),
  );
}

export default async function Profile({
  params,
}: PageProps<"/[locale]/profile">) {
  const locale = routeLocale((await params).locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "profile", locale: otherLocale(locale) }}
      />
      <ProfilePage
        {...profilePageProps(
          siteExport().profile,
          locale,
          siteRouteHref,
          siteMediaHref,
        )}
      />
    </>
  );
}
