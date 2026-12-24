// The Owner's public identity on the page (story 6.4, Owner Decision 4; the
// Profile, story 13.1). The name, professional title, introduction and
// contacts are CMS content: they come from the Profile's render model in the
// export (the public site) or from the API (CMS Preview), and this module
// only turns them into props. The one static mark left is the monogram, a
// visual identity mark that is not content. Components never hold this
// content; they receive it as props. A contact the Owner did not supply is
// absent from the model and so from every page, never filled with a
// placeholder.
import type { Locale, ProfileContact } from "@portfolio/contracts";
import type { HomeContactRow } from "#components/home-page";
import type { SiteFooterContact } from "#components/site-footer";
import { type Dictionary, dictionary } from "./dictionaries";

/** A visual identity mark, unchanged across Locales. */
export const identity = { monogram: "MC" } as const;

/**
 * The footer's contact group; the header's Contact link jumps to it without
 * JavaScript.
 */
export const CONTACT_ID = "contact";

/** The header's Contact panel (story 13.2): one id on every page. */
export const CONTACT_PANEL_ID = "contact-panel";

/** The compact header's Menu (story 17.2): one id on every page. */
export const HEADER_MENU_ID = "header-menu";

/**
 * The part of the Owner's name the compact header shows (DESIGN.md Header,
 * compact sticky): the last word, or the whole of a one-word name.
 */
export function surnameOf(name: string): string {
  return name.trim().split(/\s+/).at(-1)!;
}

const CHANNELS = ["email", "github", "linkedin"] as const;

/**
 * Everything the pages render from the Profile's contacts, labelled in one
 * Locale. A channel the Profile does not have is absent from the Contact
 * plate, the header's Contact panel and the footer; with no channel at all
 * the header has no Contact control (its target would not exist).
 */
export function contactContent(
  contact: ProfileContact,
  labels: Pick<Dictionary, "contact" | "channels" | "newTab">,
): {
  contactRows: readonly HomeContactRow[];
  footerContact: SiteFooterContact;
} {
  // Supplied contact channels, in display order.
  const contactRows = CHANNELS.flatMap((channel) => {
    const value = contact[channel];
    return value
      ? [{ key: labels.channels[channel], href: value.href, text: value.text }]
      : [];
  });
  return {
    contactRows,
    footerContact: {
      id: CONTACT_ID,
      label: labels.contact,
      links: contactRows.map(({ key, href }) => ({ label: key, href })),
      newTab: labels.newTab,
    },
  };
}

/**
 * The whole-item English Fallback notice of a page whose identity is shown
 * in English (story 13.1, as a Project page's, story 6.7); a fallback in a
 * Locale without a notice string throws.
 */
export function fallbackNotice(
  locale: Locale,
  lang: Locale,
  fallback: boolean,
): { plate: string; text: string } | undefined {
  if (!fallback) return undefined;
  const text = dictionary(locale).englishFallbackNotice;
  if (text === undefined) {
    throw new Error(
      `The "${locale}" page is an English Fallback, but "${locale}" has no englishFallbackNotice.`,
    );
  }
  // The plate names the content's language, as that language's switch token.
  return { plate: dictionary(lang).languageSwitch.token, text };
}
