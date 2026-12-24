// The Work index's link preview image in one Locale: /<locale>/work/og.png
// (story 18.1, D6). A folder named like the file, because Next.js's own image
// convention exports one without an extension, which a static host serves as
// no image.
import { cardResponse } from "@/app/og-card";
import { localeParams, routeLocale } from "@/app/route-locale";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return localeParams();
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[locale]/work/og.png">,
): Promise<Response> {
  const locale = routeLocale((await params).locale);
  return cardResponse({ kind: "work_index", locale });
}
