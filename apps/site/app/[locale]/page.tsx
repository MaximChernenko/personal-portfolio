// The Homepage of one Locale: /en/ and /uk/ (story 6.6).
import { HomePage } from "@portfolio/public-ui";
import { routeLocale } from "@/app/route-locale";
import { homePageProps } from "@/app/site-identity";

export default async function Home({ params }: PageProps<"/[locale]">) {
  const locale = routeLocale((await params).locale);
  return <HomePage {...homePageProps(locale)} />;
}
