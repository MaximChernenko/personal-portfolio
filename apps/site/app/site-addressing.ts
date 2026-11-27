// The public site's addressing function (AD-24): the only place a `RouteRef`
// becomes an href on a static page. Every kind resolves to its canonical AD-8
// path through `routePath`, the only path builder, with one recorded interim
// exception (story 6.5, Owner Decision 1): `home` resolves to today's Homepage
// at `/` until 6.6 serves `/en/`, which removes the exception.
import { type RouteRef, routePath } from "@portfolio/contracts";
import type { RouteHref } from "@portfolio/public-ui";
import { HOME_HREF } from "./site-identity";

export const siteRouteHref: RouteHref = (ref: RouteRef) => {
  // Validates every ref, the interim one included.
  const path = routePath(ref);
  return ref.kind === "home" ? HOME_HREF : path;
};
