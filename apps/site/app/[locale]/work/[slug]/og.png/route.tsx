// A Project page's link preview image in one Locale:
// /<locale>/work/<slug>/og.png (story 18.1, D6; see ../../../og.png). The
// parameters are listed whole, the Locale included: a route handler gets none
// from the layout. Without Projects it draws the reserved parameter's fixed
// card, which finalize-export.mjs deletes.
import { LOCALES } from "@portfolio/contracts";
import { cardResponse, fixedCardResponse } from "@/app/og-card";
import { routeLocale } from "@/app/route-locale";
import { NO_PROJECTS_PARAM, siteExport } from "@/app/site-export";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  const slugs = siteExport().projects.map(({ slug }) => slug);
  return (slugs.length > 0 ? slugs : [NO_PROJECTS_PARAM]).flatMap((slug) =>
    LOCALES.map((locale) => ({ locale, slug })),
  );
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[locale]/work/[slug]/og.png">,
): Promise<Response> {
  const { locale: param, slug } = await params;
  const locale = routeLocale(param);
  if (slug === NO_PROJECTS_PARAM) return fixedCardResponse(locale);
  return cardResponse({ kind: "project", locale, slug });
}
