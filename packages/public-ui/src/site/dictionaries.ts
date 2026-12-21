// The public site's UI strings per Locale (story 6.6, Owner Decision 3): one
// typed dictionary for each of `LOCALES`, no i18n library. Moved here from
// apps/site in story 8.8 (Owner D1), so the public site and CMS Preview
// render one copy: pages, layouts and the composition helpers in ./compose
// read a Locale's dictionary and pass the strings to the components as
// props; the components themselves never hold copy. The Owner's identity
// (name, professional title, introduction, contacts) is CMS content since
// story 13.1: it comes from the export's Profile, never from here; the
// monogram mark is in ./identity.
import type { Locale, ProfileRenderLocale } from "@portfolio/contracts";
import type { ProjectPageLabels } from "#components/project-page";

export interface Dictionary {
  skipLink: string;
  /** Accessible name of the header's main navigation. */
  primaryNav: string;
  /** The Contact plate heading, footer group and header action. */
  contact: string;
  /** Contact channel keys. */
  channels: { email: string; github: string; linkedin: string };
  /** Project page section headings (story 6.1; Technologies, story 8.8). */
  project: Omit<ProjectPageLabels, "newTab">;
  /**
   * The Evidence Label chip (story 8.8, EXPERIENCE.md Draft copy): the
   * visually hidden prefix and each label's text.
   */
  evidenceLabel: { prefix: string; personal: string; commercial: string };
  /**
   * The Project period (story 8.8, Draft copy): its visually hidden key, the
   * word for an ongoing period's end, and the month names, January first.
   */
  period: {
    label: string;
    ongoing: string;
    months: readonly [
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
      string,
    ];
  };
  /** Level nav (story 6.5): landmark name, decorative key, Home cell. */
  levelNav: { label: string; levelKey: string; home: string };
  /**
   * The header's page cells (story 13.2): the Work index and the Profile
   * page; also their level-nav labels.
   */
  nav: { work: string; profile: string };
  /**
   * The header's Contact disclosure (story 13.2, D6): the control that
   * closes its panel.
   */
  close: string;
  /** The Work index (story 13.2): its H1 and the line with no Project. */
  work: { heading: string; empty: string };
  /** The Homepage's single primary action (story 13.2, D1). */
  home: { viewWork: string };
  /**
   * The Homepage readout bay (story 13.2, D3): the bay's name (its tab),
   * its keys and the link to the Profile page (the bay adds its "→",
   * hidden from assistive tech, as "View work" does).
   */
  readout: {
    label: string;
    primaryExpertise: string;
    experience: string;
    fullProfile: string;
  };
  /**
   * The Profile page (story 13.2): the lead keys and the section headings.
   */
  profile: {
    professionalTitle: string;
    primaryExpertise: string;
    experience: string;
    skills: string;
    education: string;
  };
  /** The not-found page: H1, its one line and the links back. */
  notFound: {
    heading: string;
    line: string;
    homeLink: string;
    workLink: string;
  };
  /**
   * How this Locale names itself on the Language Switch of the other Locale
   * (story 6.7, Owner Decision 6): the visible token, and the accessible name,
   * which starts with the token; the rest of the name is visually hidden.
   */
  languageSwitch: { token: string; name: string };
  /** The Theme switch's fixed name (story 17.1); its state is not in it. */
  themeSwitch: string;
  /** The footer's Admin link to the CMS (story 8.1 follow-up). */
  admin: { label: string };
  /**
   * The visually hidden note ending the name of every link that opens in a
   * new tab: other websites (contact links, rich-text links) and Admin.
   */
  newTab: string;
  /**
   * The whole-item English Fallback notice of a Project page (story 6.7, R5)
   * and of the Homepage (story 13.1). Only a Locale whose pages can fall
   * back to English has one; a fallback page in a Locale without it fails
   * the build.
   */
  englishFallbackNotice?: string;
  /**
   * The tag at a link to English-only content (story 13.2, a Work row of an
   * English Fallback Project). Only a Locale with `englishFallbackNotice`
   * has one.
   */
  englishLinkTag?: string;
}

export const DICTIONARIES = {
  en: {
    skipLink: "Skip to content",
    primaryNav: "Primary",
    contact: "Contact",
    channels: { email: "Email", github: "GitHub", linkedin: "LinkedIn" },
    project: {
      summary: "Summary",
      role: "Role",
      keyOutcomes: "Key outcomes",
      technologies: "Technologies",
    },
    evidenceLabel: {
      prefix: "Evidence label:",
      personal: "Personal",
      commercial: "Commercial",
    },
    period: {
      label: "Period:",
      ongoing: "present",
      months: [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
      ],
    },
    levelNav: { label: "Breadcrumb", levelKey: "Level", home: "Home" },
    nav: { work: "Work", profile: "Profile" },
    close: "Close",
    work: { heading: "Work", empty: "No projects are published yet." },
    home: { viewWork: "View work" },
    readout: {
      label: "Profile readout",
      primaryExpertise: "Primary expertise",
      experience: "Experience",
      fullProfile: "Full profile",
    },
    profile: {
      professionalTitle: "Professional title",
      primaryExpertise: "Primary expertise",
      experience: "Experience",
      skills: "Skills",
      education: "Education",
    },
    notFound: {
      heading: "Page not found",
      line: "This page does not exist or is not available.",
      homeLink: "Back to homepage",
      workLink: "Work",
    },
    languageSwitch: { token: "EN", name: "EN — English version" },
    themeSwitch: "Dark theme",
    admin: { label: "Admin" },
    newTab: "(opens in a new tab)",
  },
  uk: {
    skipLink: "Перейти до основного вмісту",
    primaryNav: "Основна навігація",
    contact: "Контакти",
    channels: {
      email: "Електронна пошта",
      github: "GitHub",
      linkedin: "LinkedIn",
    },
    project: {
      summary: "Огляд",
      role: "Роль",
      keyOutcomes: "Ключові результати",
      technologies: "Технології",
    },
    evidenceLabel: {
      prefix: "Тип доказу:",
      personal: "Особистий",
      commercial: "Комерційний",
    },
    period: {
      label: "Період:",
      ongoing: "дотепер",
      months: [
        "січень",
        "лютий",
        "березень",
        "квітень",
        "травень",
        "червень",
        "липень",
        "серпень",
        "вересень",
        "жовтень",
        "листопад",
        "грудень",
      ],
    },
    levelNav: {
      label: "Навігаційний ланцюжок",
      levelKey: "Рівень",
      home: "Головна",
    },
    nav: { work: "Роботи", profile: "Профіль" },
    close: "Закрити",
    work: { heading: "Роботи", empty: "Ще немає опублікованих проєктів." },
    home: { viewWork: "Переглянути роботи" },
    readout: {
      label: "Показники профілю",
      primaryExpertise: "Основна експертиза",
      experience: "Досвід",
      fullProfile: "Повний профіль",
    },
    profile: {
      professionalTitle: "Професійна роль",
      primaryExpertise: "Основна експертиза",
      experience: "Досвід",
      skills: "Навички",
      education: "Освіта",
    },
    notFound: {
      heading: "Сторінку не знайдено",
      line: "Такої сторінки немає або вона недоступна.",
      homeLink: "На головну",
      workLink: "Роботи",
    },
    languageSwitch: { token: "УКР", name: "УКР — Українська версія" },
    themeSwitch: "Темна тема",
    admin: { label: "Адмін" },
    newTab: "(відкривається в новій вкладці)",
    englishFallbackNotice:
      "Український переклад ще не готовий — сторінку показано англійською.",
    englishLinkTag: "англійською",
  },
} as const satisfies Record<Locale, Dictionary>;

export function dictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}

/**
 * The site title, from the Profile's page in the Locale: "‹name› —
 * ‹professional title›".
 */
export function siteTitle(
  identity: Pick<ProfileRenderLocale, "name" | "professionalTitle">,
): string {
  return `${identity.name} — ${identity.professionalTitle}`;
}

/** A page's document title: "‹page› — ‹name›". */
export function documentTitle(
  identity: Pick<ProfileRenderLocale, "name">,
  page: string,
): string {
  return `${page} — ${identity.name}`;
}
