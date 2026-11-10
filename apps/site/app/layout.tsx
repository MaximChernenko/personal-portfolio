import type { Metadata } from "next";
import { clsx } from "clsx";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import { SiteFooter, SiteHeader, SkipLink } from "@portfolio/public-ui";
import { displayFont, monoFont, textFont } from "./brand-fonts";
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
// footer, after the skip link. The font variables sit on <html> because
// tokens.css resolves its font stacks on :root.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={clsx(
        displayFont.variable,
        textFont.variable,
        monoFont.variable,
      )}
    >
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
