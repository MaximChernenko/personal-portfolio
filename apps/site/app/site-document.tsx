// The persistent public shell of both root layouts (story 6.6): the
// locale-prefixed `[locale]` root and the locale-less `/` root. Every page
// renders between the header and the footer, after the skip link, inside an
// <html> whose `lang` is the page's Locale. The font variables sit on <html>
// because tokens.css resolves its font stacks on :root.
import type { ReactNode } from "react";
import { clsx } from "clsx";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import type { Locale } from "@portfolio/contracts";
import { SiteFooter, SiteHeader, SkipLink } from "@portfolio/public-ui";
import { displayFont, monoFont, textFont } from "./brand-fonts";
import { dictionary } from "./dictionaries";
import { siteRouteHref } from "./site-addressing";
import { contactContent, identity } from "./site-identity";

export interface SiteDocumentProps {
  locale: Locale;
  /**
   * Extra <head> children. Next places its own tags (metas, font preload,
   * stylesheets, async chunks) before them; on `/` the locale script is
   * still the document's first inline script.
   */
  head?: ReactNode;
  children: ReactNode;
}

export function SiteDocument({ locale, head, children }: SiteDocumentProps) {
  const dict = dictionary(locale);
  const { footerContact, navItems } = contactContent(identity.contact, dict);
  return (
    <html
      lang={locale}
      className={clsx(
        displayFont.variable,
        textFont.variable,
        monoFont.variable,
      )}
    >
      {head !== undefined && <head>{head}</head>}
      <body>
        <SkipLink label={dict.skipLink} />
        <SiteHeader
          name={dict.name}
          monogram={identity.monogram}
          homeHref={siteRouteHref({ kind: "home", locale })}
          navLabel={dict.primaryNav}
          items={navItems}
        />
        {children}
        <SiteFooter contact={footerContact} />
      </body>
    </html>
  );
}
