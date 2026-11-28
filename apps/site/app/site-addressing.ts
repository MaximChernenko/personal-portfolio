// The public site's addressing function (AD-24): the only place a `RouteRef`
// becomes an href on a static page. Every kind, `home` included, resolves to
// its canonical AD-8 path through `routePath`, the only path builder. The
// story 6.5 `home → /` interim ended with 6.6, which serves `/en/` and `/uk/`.
import { routePath } from "@portfolio/contracts";
import type { RouteHref } from "@portfolio/public-ui";

export const siteRouteHref: RouteHref = (ref) => routePath(ref);
