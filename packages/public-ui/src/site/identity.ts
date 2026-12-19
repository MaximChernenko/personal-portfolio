// The Owner's public identity on the page (story 6.4, Owner Decision 4; the
// Profile, story 13.1). The name, professional title, introduction and
// contacts are CMS content: they come from the Profile's render model in the
// export (the public site) or from the API (CMS Preview), and this module
// only turns them into props. The one static mark left is the monogram, a
// visual identity mark that is not content. Components never hold this
// content; they receive it as props. A contact the Owner did not supply is
// absent from the model and so from every page, never filled with a
// placeholder.
import type {
  Locale,
  ProfileContact,
  ProfileRenderModel,
} from "@portfolio/contracts";
import type { HomeContactRow, HomePageProps } from "#components/home-page";
import type { SiteFooterContact } from "#components/site-footer";
import type { SiteHeaderNavItem } from "#components/site-header";
import { type Dictionary, dictionary } from "./dictionaries";

/** A visual identity mark, unchanged across Locales. */
export const identity = { monogram: "MC" } as const;

/** The footer's contact group; the header's Contact link jumps to it. */
export const CONTACT_ID = "contact";

const CHANNELS = ["email", "github", "linkedin"] as const;

/**
 * Everything the pages render from the Profile's contacts, labelled in one
 * Locale. A channel the Profile does not have is absent from the Contact
 * plate and the footer, and with no channel at all the header has no
 * Contact link (its target would not exist).
 */
export function contactContent(
  contact: ProfileContact,
  labels: Pick<Dictionary, "contact" | "channels" | "newTab">,
): {
  contactRows: readonly HomeContactRow[];
  footerContact: SiteFooterContact;
  navItems: readonly SiteHeaderNavItem[];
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
    // Header navigation: only items with real, working destinations. That is
    // Contact alone; the Work cell arrives with the Work index story.
    navItems:
      contactRows.length > 0
        ? [{ kind: "action", label: labels.contact, href: `#${CONTACT_ID}` }]
        : [],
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

/**
 * The Homepage of one Locale (story 6.4; the Profile, story 13.1), as
 * `HomePage` props: the Profile's pre-resolved page for the Locale and its
 * contacts. On an English Fallback the identity carries `lang="en"` under
 * the notice; otherwise neither appears, so the markup is as before.
 */
export function homePageProps(
  profile: ProfileRenderModel,
  locale: Locale,
): HomePageProps {
  const dict = dictionary(locale);
  const page = profile.locales[locale];
  const { contactRows } = contactContent(profile.contact, dict);
  return {
    name: page.name,
    professionalTitle: page.professionalTitle,
    introduction: page.introduction,
    lang: page.fallback ? page.lang : undefined,
    languageNotice: fallbackNotice(locale, page.lang, page.fallback),
    contact: { heading: dict.contact, rows: contactRows, newTab: dict.newTab },
  };
}
