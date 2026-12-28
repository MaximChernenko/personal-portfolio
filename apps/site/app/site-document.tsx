// The persistent public shell of both root layouts (story 6.6): the
// locale-prefixed `[locale]` root and the locale-less `/` root. Every page
// renders after the skip link and before the footer, inside an <html> whose
// `lang` is the page's Locale. Each page renders the header first through
// ./site-header (story 6.7): a layout cannot know its child route, and the
// Language Switch targets the same item. The locale-choice island records an
// explicit switch; the chunk-reload island reloads once when a release has
// replaced the files an open page needs (story 9.15). The font variables sit
// on <html> because tokens.css resolves its font stacks on :root. Every
// document carries the theme script (story 17.1), which sets `data-theme` on
// <html> before <body> is parsed; the attribute is not in the static markup,
// so React is told not to report it.
import type { ReactNode } from "react";
import { clsx } from "clsx";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import type { Locale } from "@portfolio/contracts";
import { SiteFooter, SkipLink } from "@portfolio/public-ui";
import { dictionary, siteFooterProps } from "@portfolio/public-ui/site";
import { THEME_HEAD_SCRIPT, ThemeSync } from "@portfolio/public-ui/theme";
import { displayFont, monoFont, textFont } from "./brand-fonts";
import { ChunkReload } from "./chunk-reload";
import { FocusInView } from "./focus-in-view";
import { cmsUrl } from "./cms-link";
import { LocaleChoice } from "./locale-choice";
import { siteRouteHref } from "./site-addressing";
import { siteExport } from "./site-export";

export interface SiteDocumentProps {
  locale: Locale;
  /**
   * Extra <head> children. Next places its own tags (metas, font preload,
   * stylesheets, async chunks) before them; on `/` the locale script is
   * still the document's first inline script, before the theme script.
   */
  head?: ReactNode;
  children: ReactNode;
}

export function SiteDocument({ locale, head, children }: SiteDocumentProps) {
  const dict = dictionary(locale);
  return (
    <html
      lang={locale}
      className={clsx(
        displayFont.variable,
        textFont.variable,
        monoFont.variable,
      )}
      suppressHydrationWarning
    >
      <head>
        {head}
        <script
          // eslint-disable-next-line react/no-danger -- the theme script must run inline in <head>, before any <body> content; it is one constant string, hashed by the CSP, with no interpolated value.
          dangerouslySetInnerHTML={{ __html: THEME_HEAD_SCRIPT }}
        />
      </head>
      <body>
        <SkipLink label={dict.skipLink} />
        {children}
        {/* Build time only: the environment's CMS, or no Admin link
            (./cms-link). The same footer closes CMS Preview (story 8.8). */}
        <SiteFooter
          {...siteFooterProps(
            siteExport().profile,
            locale,
            cmsUrl(),
            siteRouteHref,
          )}
        />
        <ThemeSync />
        <LocaleChoice />
        <ChunkReload />
        <FocusInView />
      </body>
    </html>
  );
}
