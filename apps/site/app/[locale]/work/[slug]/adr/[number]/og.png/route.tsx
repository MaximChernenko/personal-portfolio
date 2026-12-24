// A Public ADR's link preview image in one Locale:
// /<locale>/work/<slug>/adr/<number>/og.png (story 18.1, D6). As the
// Project's (../../../og.png), with the ADR route's reserved parameter.
import { LOCALES } from "@portfolio/contracts";
import { cardResponse, fixedCardResponse } from "@/app/og-card";
import { routeLocale } from "@/app/route-locale";
import { NO_PROJECTS_PARAM, siteExport } from "@/app/site-export";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  const adrs = siteExport().projects.flatMap(({ slug, locales }) =>
    locales.en.adrs.map(({ number }) => ({ slug, number: String(number) })),
  );
  return (
    adrs.length > 0 ? adrs : [{ slug: NO_PROJECTS_PARAM, number: "1" }]
  ).flatMap((adr) => LOCALES.map((locale) => ({ locale, ...adr })));
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[locale]/work/[slug]/adr/[number]/og.png">,
): Promise<Response> {
  const { locale: param, slug, number } = await params;
  const locale = routeLocale(param);
  if (slug === NO_PROJECTS_PARAM) return fixedCardResponse(locale);
  return cardResponse({ kind: "adr", locale, slug, number: Number(number) });
}
