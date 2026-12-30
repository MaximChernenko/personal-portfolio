// Public components and compositions. Server Components, except three client
// leaves: in the header the Contact disclosure (story 13.2) and the Theme
// switch (story 17.1; its store is in ./theme,
// `@portfolio/public-ui/theme`), and the Project page's section rail (story
// 14.2). The disclosure and the rail take strings and hrefs only. Every
// component takes its labels as props; the public site's copy and identity,
// shared with CMS Preview, are in ./site (`@portfolio/public-ui/site`,
// story 8.8).
export {
  MAIN_CONTENT_ID,
  SkipLink,
  type SkipLinkProps,
} from "#components/skip-link";
export {
  SiteHeader,
  type SiteHeaderLanguageSwitch,
  type SiteHeaderMenu,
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
  LanguageTag,
  type LanguageTagProps,
} from "#components/language-availability-indicator";
export { TickScale, type TickScaleProps } from "#components/tick-scale";
export { TitleBand, type TitleBandProps } from "#components/title-band";
export {
  SiteFooter,
  type SiteFooterAdminLink,
  type SiteFooterContact,
  type SiteFooterLink,
  type SiteFooterProps,
  type SiteFooterStatementLink,
} from "#components/site-footer";
export {
  StatementPage,
  type StatementEntry,
  type StatementPageProps,
  type StatementSection,
} from "#components/statement-page";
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
export type { MediaHref } from "#components/rich-text";
export { SectionHead, type SectionHeadProps } from "#components/section-head";
export {
  NotFoundPage,
  type NotFoundPageLink,
  type NotFoundPageProps,
} from "#components/not-found-page";
export {
  type CaseStudyLabels,
  ProjectPage,
  type ProjectPageCaseStudy,
  type ProjectPageCaseStudyDetail,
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
  currentStation,
  type ReadingPosition,
  SectionRail,
  type SectionRailProps,
  type SectionStation,
} from "#components/section-rail";
export {
  CommercialStatement,
  type CommercialStatementProps,
} from "#components/commercial-statement";
export {
  RoleProblemPairs,
  type RoleProblemPairsProps,
} from "#components/role-problem-pairs";
export {
  FeaturedWork,
  type FeaturedProject,
  type FeaturedWorkProps,
} from "#components/featured-work";
export { AdrPort, type AdrLink, type AdrPortProps } from "#components/adr-port";
export {
  DecisionList,
  type DecisionListItem,
  type DecisionListProps,
} from "#components/decision-list";
export {
  EvidenceBoard,
  type EvidenceBoardLabels,
  type EvidenceBoardProps,
  type EvidenceBoardRow,
} from "#components/evidence-board";
export {
  ExternalMarker,
  type ExternalMarkerProps,
} from "#components/external-marker";
export {
  RelatedRecords,
  type RelatedRecordsProps,
} from "#components/related-records";
export {
  AdrSiblingNav,
  type AdrSiblingLink,
  type AdrSiblingNavProps,
} from "#components/adr-sibling-nav";
export {
  AdrPage,
  type AdrPageLabels,
  type AdrPageProps,
} from "#components/adr-page";
export { AdrView, type AdrViewProps } from "#components/adr-view";
export {
  ExternalLink,
  type ExternalLinkProps,
} from "#components/external-link";
