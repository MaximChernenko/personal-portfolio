// The not-found body of one Locale (story 6.6, R15, AD-12). Built at
// /<locale>/404/ and moved by scripts/finalize-export.mjs to
// <locale>/404.html (and the English one to the root 404.html), so the host
// serves it with a 404 status for unknown paths; the /<locale>/404/ route
// itself is removed and never answers 200. No inline style (SP-F3 D1). A
// shared not-found body has no "same item", so its Language Switch leads to
// the other Locale's Homepage (story 6.7, Owner Decision 2).
import type { Metadata } from "next";
import { NotFoundPage } from "@portfolio/public-ui";
import {
  dictionary,
  documentTitle,
  otherLocale,
} from "@portfolio/public-ui/site";
import { routeLocale } from "@/app/route-locale";
import { siteRouteHref } from "@/app/site-addressing";
import { siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/404">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  return {
    title: documentTitle(
      siteExport().profile.locales[locale],
      dictionary(locale).notFound.heading,
    ),
  };
}

export default async function NotFound({ params }: PageProps<"/[locale]/404">) {
  const locale = routeLocale((await params).locale);
  const { notFound } = dictionary(locale);
  return (
    <>
      <SitePageHeader
        locale={locale}
        switchTo={{ kind: "home", locale: otherLocale(locale) }}
      />
      <NotFoundPage
        heading={notFound.heading}
        line={notFound.line}
        // The Homepage, then the Work index (story 13.2).
        links={[
          {
            label: notFound.homeLink,
            href: siteRouteHref({ kind: "home", locale }),
          },
          {
            label: notFound.workLink,
            href: siteRouteHref({ kind: "work_index", locale }),
          },
        ]}
      />
    </>
  );
}
