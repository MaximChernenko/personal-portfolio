import type {
  Locale,
  ProfileRenderModel,
  ProjectRenderModel,
} from "@portfolio/contracts";
import { AdrPage } from "#components/adr-page";
import type { RouteHref, RouteOpensInNewTab } from "#components/level-nav";
import type { MediaHref } from "#components/rich-text";
import { SiteHeader } from "#components/site-header";
import { adrPageProps, otherLocale, projectAdr, siteHeaderProps } from "#site";

export interface AdrViewProps {
  /** The render model of the Project the ADR belongs to. */
  model: ProjectRenderModel;
  /** The ADR's number within the Project; it must exist. */
  number: number;
  /** The live Profile's render model: the header's identity. */
  profile: ProfileRenderModel;
  /** The page's Locale. */
  locale: Locale;
  routeHref: RouteHref;
  /** The app's addressing function for media (story 15.1). */
  mediaHref: MediaHref;
  /** CMS Preview only: the refs whose links leave the previewed item. */
  opensInNewTab?: RouteOpensInNewTab;
}

/**
 * The public page of one ADR (story 14.2), as `ProjectView` is a Project's:
 * the persistent header, with the Language Switch to the same ADR in the
 * other Locale, then the ADR page. The public site and CMS Preview both
 * render it.
 */
export function AdrView({
  model,
  number,
  profile,
  locale,
  routeHref,
  mediaHref,
  opensInNewTab,
}: AdrViewProps) {
  const switchTo = projectAdr(model, otherLocale(locale), number).route;
  return (
    <>
      <SiteHeader
        {...siteHeaderProps(
          profile,
          locale,
          switchTo,
          routeHref,
          opensInNewTab,
        )}
      />
      <AdrPage
        {...adrPageProps(
          model,
          locale,
          number,
          routeHref,
          mediaHref,
          opensInNewTab,
        )}
      />
    </>
  );
}
