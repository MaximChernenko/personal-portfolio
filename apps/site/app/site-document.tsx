// The persistent public shell of both root layouts (story 6.6): the
// locale-prefixed `[locale]` root and the locale-less `/` root. Every page
// renders after the skip link and before the footer, inside an <html> whose
// `lang` is the page's Locale. Each page renders the header first through
// ./site-header (story 6.7): a layout cannot know its child route, and the
// Language Switch targets the same item. The locale-choice island records an
// explicit switch; the chunk-reload island reloads once when a release has
// replaced the files an open page needs (story 9.15). The font variables sit
// on <html> because tokens.css resolves its font stacks on :root.
import type { ReactNode } from "react";
import { clsx } from "clsx";
import "@portfolio/public-ui/tokens.css";
import "@portfolio/public-ui/base.css";
import type { Locale } from "@portfolio/contracts";
import { SiteFooter, SkipLink } from "@portfolio/public-ui";
import { displayFont, monoFont, textFont } from "./brand-fonts";
import { ChunkReload } from "./chunk-reload";
import { cmsUrl } from "./cms-link";
import { dictionary } from "./dictionaries";
import { LocaleChoice } from "./locale-choice";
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
  const { footerContact } = contactContent(identity.contact, dict);
  // Build time only: the environment's CMS, or no Admin link (./cms-link).
  const cms = cmsUrl();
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
        {children}
        <SiteFooter
          contact={footerContact}
          admin={
            cms === undefined
              ? undefined
              : {
                  href: cms,
                  label: dict.admin.label,
                  newTab: dict.admin.newTab,
                }
          }
        />
        <LocaleChoice />
        <ChunkReload />
      </body>
    </html>
  );
}
