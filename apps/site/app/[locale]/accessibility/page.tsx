// The accessibility statement of one Locale (FR-43, story 19.2):
// /en/accessibility/ and /uk/accessibility/. Its words are the site's own
// (public-ui's site/accessibility-statement.ts), its contacts the Profile's.
import type { Metadata } from "next";
import { StatementPage } from "@portfolio/public-ui";
import { accessibilityPageProps, otherLocale } from "@portfolio/public-ui/site";
import { pageMetadata } from "@/app/page-metadata";
import { routeLocale } from "@/app/route-locale";
import { siteRouteHref } from "@/app/site-addressing";
import { siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";
import { siteSettings } from "@/app/site-settings";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/accessibility">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  return pageMetadata(
    { kind: "accessibility", locale },
    siteExport(),
    siteSettings(),
  );
}

export default async function Accessibility({
  params,
}: PageProps<"/[locale]/accessibility">) {
  const locale = routeLocale((await params).locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "accessibility", locale: otherLocale(locale) }}
      />
      <StatementPage
        {...accessibilityPageProps(siteExport().profile, locale, siteRouteHref)}
      />
    </>
  );
}
