// The locale-less `/`: the English Homepage in place (story 6.6, Owner
// Decision 10); its layout declares `/en/` canonical.
import { HomePage } from "@portfolio/public-ui";
import { homePageProps } from "@/app/site-identity";

export default function Home() {
  return <HomePage {...homePageProps("en")} />;
}
