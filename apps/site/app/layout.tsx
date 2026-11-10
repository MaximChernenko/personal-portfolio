import type { Metadata } from "next";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import { SiteFooter, SiteHeader, SkipLink } from "@portfolio/public-ui";
import {
  HOME_HREF,
  footerContact,
  identity,
  labels,
  navItems,
  siteDescription,
  siteTitle,
} from "./site-identity";

export const metadata: Metadata = {
  title: siteTitle,
  description: siteDescription,
};

// The persistent public shell: every page renders between the header and the
// footer, after the skip link.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>
        <SkipLink label={labels.skipLink} />
        <SiteHeader
          name={identity.name}
          monogram={identity.monogram}
          homeHref={HOME_HREF}
          navLabel={labels.primaryNav}
          items={navItems}
        />
        {children}
        <SiteFooter contact={footerContact} />
      </body>
    </html>
  );
}
