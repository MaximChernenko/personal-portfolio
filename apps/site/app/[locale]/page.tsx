// The Homepage of one Locale: /en/ and /uk/ (story 6.6), from the export's
// live Profile (story 13.1). Its Language Switch leads to the other Locale's
// Homepage (story 6.7).
import { HomePage } from "@portfolio/public-ui";
import { homePageProps, otherLocale } from "@portfolio/public-ui/site";
import { routeLocale } from "@/app/route-locale";
import { siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";

export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = routeLocale((await params).locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "home", locale: otherLocale(locale) }}
      />
      <HomePage {...homePageProps(siteExport().profile, locale)} />
    </>
  );
}
