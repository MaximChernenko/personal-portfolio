// The public site's addressing function (AD-24): the only place a `RouteRef`
// becomes an href on a static page. Every kind, `home` included, resolves to
// its canonical AD-8 path through `routePath`, the only path builder. The
// story 6.5 `home → /` interim ended with 6.6, which serves `/en/` and `/uk/`.
import { mediaPath, routePath } from "@portfolio/contracts";
import type { MediaHref, RouteHref } from "@portfolio/public-ui";

export const siteRouteHref: RouteHref = (ref) => routePath(ref);

/**
 * The site's own copy of a media variant (AD-16). The build makes no copy
 * before story 15.2, and the export refuses every image until then, so no
 * page asks for one yet.
 */
export const siteMediaHref: MediaHref = (ref, width) => mediaPath(ref, width);
