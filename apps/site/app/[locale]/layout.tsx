// The root layout of every locale-prefixed page (story 6.6, AD-19): one
// static tree per Locale, each document with its own `lang`. No locale
// script: an explicit locale URL never redirects.
import type { Metadata } from "next";
import { siteTitle } from "@portfolio/public-ui/site";
import { localeParams, routeLocale } from "@/app/route-locale";
import { SiteDocument } from "@/app/site-document";
import { siteExport } from "@/app/site-export";

export const dynamicParams = false;

export function generateStaticParams() {
  return localeParams();
}

export async function generateMetadata({
  params,
}: LayoutProps<"/[locale]">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  // The Profile's page in the Locale (story 13.1); its introduction's first
  // paragraph describes the site (story 8.8).
  const identity = siteExport().profile.locales[locale];
  return {
    title: siteTitle(identity),
    description: identity.introduction[0],
  };
}

export default async function LocaleLayout({
  children,
  params,
}: LayoutProps<"/[locale]">) {
  const locale = routeLocale((await params).locale);
  return <SiteDocument locale={locale}>{children}</SiteDocument>;
}
