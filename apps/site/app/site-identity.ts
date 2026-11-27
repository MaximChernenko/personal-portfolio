// The one static source of the Owner's public identity and the site's English
// UI strings (story 6.4, Owner Decision 4). Components never hold this content:
// update it here, without touching public-ui. Only Owner-supplied facts belong
// here; anything not supplied is omitted, never filled with a placeholder.
// CMS-managed Profile data replaces it in epic 13; 6.6 moves the strings into
// typed per-locale dictionaries.
import type {
  HomeContactRow,
  SiteFooterContact,
  SiteHeaderNavItem,
} from "@portfolio/public-ui";

interface ContactChannel {
  /** `mailto:` or `https:` destination. */
  href: string;
  /** Visible link text. */
  text: string;
}

interface SiteIdentity {
  name: string;
  monogram: string;
  professionalTitle: string;
  lede?: string;
  /** Leave a channel out to remove it from every page. */
  contact: {
    email?: ContactChannel;
    github?: ContactChannel;
    linkedin?: ContactChannel;
  };
}

export const identity: SiteIdentity = {
  name: "Maksym Chernenko",
  monogram: "MC",
  professionalTitle: "Senior Frontend Engineer",
  lede: "I engineer accessible, high-performance interfaces for complex products.",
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

/** English UI strings, in one place. */
export const labels = {
  skipLink: "Skip to content",
  primaryNav: "Primary",
  contact: "Contact",
  email: "Email",
  github: "GitHub",
  linkedin: "LinkedIn",
  /** Project page section headings (story 6.1). */
  project: {
    summary: "Summary",
    role: "Role",
    keyOutcomes: "Key outcomes",
  },
  /** Level nav (story 6.5): landmark name, decorative key, Home cell. */
  levelNav: {
    label: "Breadcrumb",
    levelKey: "Level",
    home: "Home",
  },
} as const;

export const HOME_HREF = "/";
/** The footer's contact group; the header's Contact link jumps to it. */
export const CONTACT_ID = "contact";

const CHANNELS = [
  ["email", labels.email],
  ["github", labels.github],
  ["linkedin", labels.linkedin],
] as const;

/**
 * Everything the pages render from the contact channels. A channel left out
 * of `contact` is absent from the Contact plate and the footer, and with no
 * channel at all the header has no Contact link (its target would not exist).
 */
export function contactContent(contact: SiteIdentity["contact"]): {
  contactRows: readonly HomeContactRow[];
  footerContact: SiteFooterContact;
  navItems: readonly SiteHeaderNavItem[];
} {
  // Supplied contact channels, in display order.
  const contactRows = CHANNELS.flatMap(([channel, key]) => {
    const value = contact[channel];
    return value ? [{ key, href: value.href, text: value.text }] : [];
  });
  return {
    contactRows,
    footerContact: {
      id: CONTACT_ID,
      label: labels.contact,
      links: contactRows.map(({ key, href }) => ({ label: key, href })),
    },
    // Header navigation: only items with real, working destinations. In 6.4
    // that is Contact alone; the Work cell arrives with the Work index story.
    navItems:
      contactRows.length > 0
        ? [{ kind: "action", label: labels.contact, href: `#${CONTACT_ID}` }]
        : [],
  };
}

export const { contactRows, footerContact, navItems } = contactContent(
  identity.contact,
);

export const siteTitle = `${identity.name} — ${identity.professionalTitle}`;
export const siteDescription = identity.lede ?? siteTitle;
