// The root layout of every locale-prefixed page (story 6.6, AD-19): one
// static tree per Locale, each document with its own `lang`. No locale
// script: an explicit locale URL never redirects. No metadata either: each
// page has its own (./page-metadata), so none can inherit another's.
import { localeParams, routeLocale } from "@/app/route-locale";
import { SiteDocument } from "@/app/site-document";

export const dynamicParams = false;

export function generateStaticParams() {
  return localeParams();
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const locale = routeLocale((await params).locale);
  return <SiteDocument locale={locale}>{children}</SiteDocument>;
}
