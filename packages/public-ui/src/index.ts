// Public components and compositions. Server Components only: no client
// JavaScript. Every label is a prop; the apps hold the strings.
export { tokens, type Tokens } from "#tokens";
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
} from "#components/level-nav";
export {
  LanguageAvailabilityIndicator,
  type LanguageAvailabilityIndicatorProps,
} from "#components/language-availability-indicator";
export { TickScale, type TickScaleProps } from "#components/tick-scale";
export { TitleBand, type TitleBandProps } from "#components/title-band";
export {
  SiteFooter,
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
  type ProjectPageProps,
} from "#components/project-page";
