// The Homepage of one Locale: /en/ and /uk/ (story 6.6). Its Language Switch
// leads to the other Locale's Homepage (story 6.7).
import { HomePage } from "@portfolio/public-ui";
import { otherLocale, routeLocale } from "@/app/route-locale";
import { SitePageHeader } from "@/app/site-header";
import { homePageProps } from "@/app/site-identity";

export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = routeLocale((await params).locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "home", locale: otherLocale(locale) }}
      />
      <HomePage {...homePageProps(locale)} />
    </>
  );
}
