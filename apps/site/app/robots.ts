// /robots.txt (story 18.1, D4). Crawling is allowed either way: a crawler
// that may not fetch a page never sees its `noindex`, and link previews would
// fail. Only an indexable site names its sitemap.
import type { MetadataRoute } from "next";
import { siteSettings } from "./site-settings";

export const dynamic = "force-static";

export default function robots(): MetadataRoute.Robots {
  const { origin, indexable } = siteSettings();
  return {
    rules: { userAgent: "*", allow: "/" },
    ...(indexable && { sitemap: `${origin}/sitemap.xml` }),
  };
}
