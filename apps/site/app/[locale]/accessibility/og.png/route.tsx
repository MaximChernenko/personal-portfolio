// The accessibility statement's link preview image in one Locale:
// /<locale>/accessibility/og.png (story 19.2; as story 18.1, D6). A folder named
// like the file, because Next.js's own image convention exports one without an
// extension, which a static host serves as no image.
import { cardResponse } from "@/app/og-card";
import { localeParams, routeLocale } from "@/app/route-locale";

export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return localeParams();
}

export async function GET(
  _request: Request,
  { params }: RouteContext<"/[locale]/accessibility/og.png">,
): Promise<Response> {
  const locale = routeLocale((await params).locale);
  return cardResponse({ kind: "accessibility", locale });
}
