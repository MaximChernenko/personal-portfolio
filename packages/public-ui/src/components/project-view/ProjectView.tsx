import type {
  Locale,
  ProfileRenderModel,
  ProjectRenderModel,
} from "@portfolio/contracts";
import type { RouteHref, RouteOpensInNewTab } from "#components/level-nav";
import { ProjectPage } from "#components/project-page";
import type { MediaHref } from "#components/rich-text";
import { SiteHeader } from "#components/site-header";
import { otherLocale, projectPageProps, siteHeaderProps } from "#site";

export interface ProjectViewProps {
  /** A built Project render model (AD-24). */
  model: ProjectRenderModel;
  /** The live Profile's render model: the header's identity (story 13.1). */
  profile: ProfileRenderModel;
  /** The page's Locale: the route's, which may differ from the content's. */
  locale: Locale;
  /** The app's addressing function: the only source of internal hrefs. */
  routeHref: RouteHref;
  /** The app's addressing function for media (story 15.1). */
  mediaHref: MediaHref;
  /** The public site's own origin: evidence on it is no external link. */
  siteOrigin: string;
  /**
   * CMS Preview only (story 8.8): the refs whose links leave the previewed
   * item for the live site, which then open in a new tab.
   */
  opensInNewTab?: RouteOpensInNewTab;
}

/**
 * The public Project page composition (story 8.8, Owner D1): the persistent
 * header, with the Language Switch to the same Project in the other Locale,
 * then the Project page, both from one Locale of a render model. The public
 * site renders it on its static Project pages and CMS Preview renders it
 * client-side, so both show the same markup; the site's layout and Preview
 * each add the footer (`siteFooterProps`). No client JavaScript.
 */
export function ProjectView({
  model,
  profile,
  locale,
  routeHref,
  mediaHref,
  siteOrigin,
  opensInNewTab,
}: ProjectViewProps) {
  const switchTo = model.locales[otherLocale(locale)].route;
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
      <ProjectPage
        {...projectPageProps(
          model,
          locale,
          routeHref,
          mediaHref,
          opensInNewTab,
          siteOrigin,
        )}
      />
    </>
  );
}
