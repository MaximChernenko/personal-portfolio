// The public site's addressing function (AD-24): the only place a `RouteRef`
// becomes an href on a static page. Every kind, `home` included, resolves to
// its canonical AD-8 path through `routePath`, the only path builder. The
// story 6.5 `home → /` interim ended with 6.6, which serves `/en/` and `/uk/`.
import { mediaPath, routePath } from "@portfolio/contracts";
import type { MediaHref, RouteHref } from "@portfolio/public-ui";

export const siteRouteHref: RouteHref = (ref) => routePath(ref);

/**
 * The site's own copy of a media variant (AD-16): a static file that
 * scripts/finalize-export.mjs puts into the build (story 15.2), so a page
 * needs neither the API nor the bucket.
 */
export const siteMediaHref: MediaHref = (ref, width) => mediaPath(ref, width);
