// The locale-less `/`: the English Homepage in place (story 6.6, Owner
// Decision 10); its layout declares `/en/` canonical. Its Language Switch
// leads to the Ukrainian Homepage (story 6.7).
import { HomePage } from "@portfolio/public-ui";
import { SitePageHeader } from "@/app/site-header";
import { homePageProps } from "@portfolio/public-ui/site";

export default function Home() {
  return (
    <>
      <SitePageHeader locale="en" switchTo={{ kind: "home", locale: "uk" }} />
      <HomePage {...homePageProps("en")} />
    </>
  );
}
