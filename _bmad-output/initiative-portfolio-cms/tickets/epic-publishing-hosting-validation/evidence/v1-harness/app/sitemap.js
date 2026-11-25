import { LOCALES, siteOrigin, workSlugs } from "../lib/release.mjs";

export const dynamic = "force-static";

export default function sitemap() {
  const origin = siteOrigin();
  return [
    ...LOCALES.map((locale) => ({ url: `${origin}/${locale}/` })),
    ...workSlugs().map((slug) => ({ url: `${origin}/en/work/${slug}/` })),
  ];
}
