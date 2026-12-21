// The locale-less `/`: the English Homepage in place (story 6.6, Owner
// Decision 10); its layout declares `/en/` canonical. Its Language Switch
// leads to the Ukrainian Homepage (story 6.7). From the export's live Profile
// (story 13.1).
import { HomePage } from "@portfolio/public-ui";
import { currentMonth, homePageProps } from "@portfolio/public-ui/site";
import { siteRouteHref } from "@/app/site-addressing";
import { siteExport } from "@/app/site-export";
import { SitePageHeader } from "@/app/site-header";

export default function Home() {
  return (
    <>
      <SitePageHeader locale="en" switchTo={{ kind: "home", locale: "uk" }} />
      <HomePage
        {...homePageProps(
          siteExport().profile,
          "en",
          siteRouteHref,
          currentMonth(),
        )}
      />
    </>
  );
}
