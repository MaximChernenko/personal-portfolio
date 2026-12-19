// Public components and compositions. Server Components only: no client
// JavaScript. Every component takes its labels as props; the public site's
// copy and identity, shared with CMS Preview, are in ./site
// (`@portfolio/public-ui/site`, story 8.8).
export {
  MAIN_CONTENT_ID,
  SkipLink,
  type SkipLinkProps,
} from "#components/skip-link";
export {
  SiteHeader,
  type SiteHeaderLanguageSwitch,
  type SiteHeaderNavItem,
  type SiteHeaderProps,
} from "#components/site-header";
export {
  LevelNav,
  type LevelNavAncestor,
  type LevelNavCurrent,
  type LevelNavProps,
  type RouteHref,
  type RouteOpensInNewTab,
} from "#components/level-nav";
export {
  LanguageAvailabilityIndicator,
  type LanguageAvailabilityIndicatorProps,
} from "#components/language-availability-indicator";
export { TickScale, type TickScaleProps } from "#components/tick-scale";
export { TitleBand, type TitleBandProps } from "#components/title-band";
export {
  SiteFooter,
  type SiteFooterAdminLink,
  type SiteFooterContact,
  type SiteFooterLink,
  type SiteFooterProps,
} from "#components/site-footer";
export {
  HomePage,
  type HomeContact,
  type HomeContactRow,
  type HomePageProps,
} from "#components/home-page";
export {
  NotFoundPage,
  type NotFoundPageLink,
  type NotFoundPageProps,
} from "#components/not-found-page";
export {
  ProjectPage,
  type ProjectPageLabels,
  type ProjectPageLanguageNotice,
  type ProjectPageLevelNav,
  type ProjectPagePeriod,
  type ProjectPagePeriodPoint,
  type ProjectPageProps,
} from "#components/project-page";
export {
  EvidenceLabel,
  type EvidenceLabelProps,
} from "#components/evidence-label";
export {
  TechnologyList,
  type TechnologyListProps,
} from "#components/technology-list";
export { ProjectView, type ProjectViewProps } from "#components/project-view";
export {
  ExternalLink,
  type ExternalLinkProps,
} from "#components/external-link";
