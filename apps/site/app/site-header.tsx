// The one wrapper around the persistent `SiteHeader` (story 6.7, Owner
// Decision 7). Next layouts never receive a child route's params, so each page
// renders it first, with the one route-specific input: the Language Switch
// target, the same item in the other Locale. The props come from the shared
// composition (`siteHeaderProps`, story 8.8), with the export's live Profile
// (story 13.1); Project pages render the header through `ProjectView`
// instead.
import type { Locale, RouteRef } from "@portfolio/contracts";
import { SiteHeader } from "@portfolio/public-ui";
import { siteHeaderProps } from "@portfolio/public-ui/site";
import { siteRouteHref } from "./site-addressing";
import { siteExport } from "./site-export";

export interface SitePageHeaderProps {
  /** The page's Locale. */
  locale: Locale;
  /** The Language Switch target: the same item in the other Locale. */
  switchTo: RouteRef;
}

export function SitePageHeader({ locale, switchTo }: SitePageHeaderProps) {
  return (
    <SiteHeader
      {...siteHeaderProps(
        siteExport().profile,
        locale,
        switchTo,
        siteRouteHref,
      )}
    />
  );
}
