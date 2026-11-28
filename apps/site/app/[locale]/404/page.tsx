// The not-found body of one Locale (story 6.6, R15, AD-12). Built at
// /<locale>/404/ and moved by scripts/finalize-export.mjs to
// <locale>/404.html (and the English one to the root 404.html), so the host
// serves it with a 404 status for unknown paths; the /<locale>/404/ route
// itself is removed and never answers 200. No inline style (SP-F3 D1).
import type { Metadata } from "next";
import { NotFoundPage } from "@portfolio/public-ui";
import { dictionary, documentTitle } from "@/app/dictionaries";
import { routeLocale } from "@/app/route-locale";
import { siteRouteHref } from "@/app/site-addressing";

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/404">): Promise<Metadata> {
  const locale = routeLocale((await params).locale);
  return {
    title: documentTitle(locale, dictionary(locale).notFound.heading),
  };
}

export default async function NotFound({ params }: PageProps<"/[locale]/404">) {
  const locale = routeLocale((await params).locale);
  const { notFound } = dictionary(locale);
  return (
    <NotFoundPage
      heading={notFound.heading}
      line={notFound.line}
      // The Homepage only: the Work index does not exist yet.
      homeLink={{
        label: notFound.homeLink,
        href: siteRouteHref({ kind: "home", locale }),
      }}
    />
  );
}
