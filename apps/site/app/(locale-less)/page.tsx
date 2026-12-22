// The locale-less `/`: the English Homepage in place (story 6.6, Owner
// Decision 10); its layout declares `/en/` canonical. Its Language Switch
// leads to the Ukrainian Homepage (story 6.7). From the export's live Profile
// (story 13.1) and its featured Projects (story 14.3).
import { HomePage } from "@portfolio/public-ui";
import { currentMonth, homePageProps } from "@portfolio/public-ui/site";
import { siteRouteHref } from "@/app/site-addressing";
import { featuredModels, siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";

export default function Home() {
  const data = siteExport();
  return (
    <>
      <SitePageHeader locale="en" switchTo={{ kind: "home", locale: "uk" }} />
      <HomePage
        {...homePageProps(
          data.profile,
          featuredModels(data),
          "en",
          siteRouteHref,
          currentMonth(),
        )}
      />
    </>
  );
}
