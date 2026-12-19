// The one static source of the Owner's public identity (story 6.4, Owner
// Decision 4) that is the same in every Locale: the monogram and the contact
// destinations. The localized strings (name, title, introduction, labels) are in
// ./dictionaries (story 6.6). Moved here from apps/site in story 8.8 (Owner
// D1): the public site and CMS Preview read this one copy, and no app holds
// another. Components never hold this content; they receive it as props.
// Only Owner-supplied facts belong here; anything not supplied is omitted,
// never filled with a placeholder. CMS-managed Profile data replaces it in
// epic 13. Its readers are all in this package (`homePageProps` here,
// `siteHeaderProps` and `siteFooterProps` in ./compose, which `ProjectView`
// uses), so that story changes them here, once, for the site and Preview
// alike; `contactContent` already takes the channels as a value.
import type { Locale } from "@portfolio/contracts";
import type { HomeContactRow, HomePageProps } from "#components/home-page";
import type { SiteFooterContact } from "#components/site-footer";
import type { SiteHeaderNavItem } from "#components/site-header";
import { type Dictionary, dictionary } from "./dictionaries";

interface ContactChannel {
  /** `mailto:` or `https:` destination. */
  href: string;
  /** Visible link text, the same in every Locale. */
  text: string;
}

/** Leave a channel out to remove it from every page. */
export interface ContactChannels {
  email?: ContactChannel;
  github?: ContactChannel;
  linkedin?: ContactChannel;
}

interface SiteIdentity {
  /** A visual identity mark, unchanged across Locales. */
  monogram: string;
  contact: ContactChannels;
}

export const identity: SiteIdentity = {
  monogram: "MC",
  contact: {
    email: {
      href: "mailto:chernenko.maxim.14@gmail.com",
      text: "chernenko.maxim.14@gmail.com",
    },
    github: {
      href: "https://github.com/MaximChernenko",
      text: "github.com/MaximChernenko",
    },
    linkedin: {
      href: "https://www.linkedin.com/in/maksym-chernenko/",
      text: "linkedin.com/in/maksym-chernenko",
    },
  },
};

/** The footer's contact group; the header's Contact link jumps to it. */
export const CONTACT_ID = "contact";

const CHANNELS = ["email", "github", "linkedin"] as const;

/**
 * Everything the pages render from the contact channels, labelled in one
 * Locale. A channel left out of `contact` is absent from the Contact plate
 * and the footer, and with no channel at all the header has no Contact link
 * (its target would not exist).
 */
export function contactContent(
  contact: ContactChannels,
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

/** The Homepage of one Locale (story 6.4), as `HomePage` props. */
export function homePageProps(locale: Locale): HomePageProps {
  const dict = dictionary(locale);
  const { contactRows } = contactContent(identity.contact, dict);
  return {
    name: dict.name,
    professionalTitle: dict.professionalTitle,
    introduction: dict.introduction,
    contact: { heading: dict.contact, rows: contactRows, newTab: dict.newTab },
  };
}
