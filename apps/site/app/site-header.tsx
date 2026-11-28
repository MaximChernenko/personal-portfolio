// The one wrapper around the persistent `SiteHeader` (story 6.7, Owner
// Decision 7). Next layouts never receive a child route's params, so each page
// renders it first, with the one route-specific input: the Language Switch
// target, the same item in the other Locale. Everything else comes from the
// page's Locale, as the shell rendered it before (story 6.6).
import type { Locale, RouteRef } from "@portfolio/contracts";
import { SiteHeader } from "@portfolio/public-ui";
import { dictionary } from "./dictionaries";
import { siteRouteHref } from "./site-addressing";
import { contactContent, identity } from "./site-identity";

export interface SitePageHeaderProps {
  /** The page's Locale. */
  locale: Locale;
  /** The Language Switch target: the same item in the other Locale. */
  switchTo: RouteRef;
}

export function SitePageHeader({ locale, switchTo }: SitePageHeaderProps) {
  if (switchTo.locale === locale) {
    throw new Error(
      `The Language Switch of a "${locale}" page must lead to the other Locale, not ${siteRouteHref(switchTo)}.`,
    );
  }
  const dict = dictionary(locale);
  const { navItems } = contactContent(identity.contact, dict);
  // The target Locale names itself, in its own language (Decision 6).
  const { token, name } = dictionary(switchTo.locale).languageSwitch;
  if (!name.startsWith(token)) {
    throw new Error(
      `The "${switchTo.locale}" switch name must start with "${token}".`,
    );
  }
  return (
    <SiteHeader
      name={dict.name}
      monogram={identity.monogram}
      homeHref={siteRouteHref({ kind: "home", locale })}
      navLabel={dict.primaryNav}
      items={navItems}
      languageSwitch={{
        href: siteRouteHref(switchTo),
        hreflang: switchTo.locale,
        token,
        name,
      }}
    />
  );
}
