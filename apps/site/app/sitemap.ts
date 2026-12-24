// /sitemap.xml (story 18.1): every page with content of its own, and nothing
// on a site that is not indexable (D4). No `lastmod`: the export has no
// per-item date, and a build date would be false (D8).
import type { MetadataRoute } from "next";
import { routePath } from "@portfolio/contracts";
import { indexablePages } from "./page-metadata";
import { siteExport } from "./site-export";
import { siteSettings } from "./site-settings";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const { origin, indexable } = siteSettings();
  if (!indexable) return [];
  return indexablePages(siteExport()).map((ref) => ({
    url: `${origin}${routePath(ref)}`,
  }));
}
