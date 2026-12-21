// Public components and compositions. Server Components, except two client
// leaves in the header: the Contact disclosure (story 13.2), which takes
// strings and hrefs only, and the Theme switch (story 17.1; its store is in
// ./theme, `@portfolio/public-ui/theme`). Every component takes its labels
// as props; the public site's copy and identity, shared with CMS Preview,
// are in ./site (`@portfolio/public-ui/site`, story 8.8).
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
export { ThemeSwitch, type ThemeSwitchProps } from "#components/theme-switch";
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
  type HomeAction,
  type HomeContact,
  type HomeContactRow,
  type HomePageProps,
} from "#components/home-page";
export {
  ContactDisclosure,
  type ContactDisclosureProps,
  type ContactDisclosureRow,
} from "#components/contact-disclosure";
export {
  ContactPlate,
  type ContactPlateProps,
  type ContactPlateRow,
} from "#components/contact-plate";
export {
  READOUT_SCALE,
  ReadoutBay,
  type ReadoutBayProps,
  type ReadoutExperience,
  type ReadoutExperienceEntry,
  type ReadoutLink,
} from "#components/readout-bay";
export {
  WorkIndex,
  type WorkIndexProps,
  type WorkIndexRow,
} from "#components/work-index";
export {
  ProfilePage,
  type ProfilePageEducation,
  type ProfilePageExperience,
  type ProfilePageProps,
  type ProfilePageSkillGroup,
} from "#components/profile-page";
export {
  Period,
  type PeriodPoint,
  type PeriodProps,
  type PeriodValue,
} from "#components/period";
export { SectionHead, type SectionHeadProps } from "#components/section-head";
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
