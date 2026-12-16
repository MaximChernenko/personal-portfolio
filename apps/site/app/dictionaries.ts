// The site's UI strings per Locale (story 6.6, Owner Decision 3): one typed
// dictionary for each of `LOCALES`, no i18n library. Pages and layouts read
// their Locale's dictionary and pass the strings to public-ui as props;
// components never hold copy. Shared, locale-independent identity (monogram,
// contact destinations) stays in ./site-identity.
import type { Locale } from "@portfolio/contracts";
import type { ProjectPageLabels } from "@portfolio/public-ui";

export interface Dictionary {
  /** The Owner's display name in this Locale's script. */
  name: string;
  professionalTitle: string;
  /** One-line introduction on the Homepage; also the site description. */
  lede: string;
  skipLink: string;
  /** Accessible name of the header's main navigation. */
  primaryNav: string;
  /** The Contact plate heading, footer group and header action. */
  contact: string;
  /** Contact channel keys. */
  channels: { email: string; github: string; linkedin: string };
  /** Project page section headings (story 6.1). */
  project: Omit<ProjectPageLabels, "newTab">;
  /** Level nav (story 6.5): landmark name, decorative key, Home cell. */
  levelNav: { label: string; levelKey: string; home: string };
  /** The not-found page: H1, its one line and the back link. */
  notFound: { heading: string; line: string; homeLink: string };
  /**
   * How this Locale names itself on the Language Switch of the other Locale
   * (story 6.7, Owner Decision 6): the visible token, and the accessible name,
   * which starts with the token; the rest of the name is visually hidden.
   */
  languageSwitch: { token: string; name: string };
  /** The footer's Admin link to the CMS (story 8.1 follow-up). */
  admin: { label: string };
  /**
   * The visually hidden note ending the name of every link that opens in a
   * new tab: other websites (contact links, rich-text links) and Admin.
   */
  newTab: string;
  /**
   * The whole-item English Fallback notice of a Project page (story 6.7, R5).
   * Only a Locale whose pages can fall back to English has one; a fallback
   * page in a Locale without it fails the build.
   */
  englishFallbackNotice?: string;
}

export const DICTIONARIES = {
  en: {
    name: "Maksym Chernenko",
    professionalTitle: "Senior Frontend Engineer",
    lede: "I engineer accessible, high-performance interfaces for complex products.",
    skipLink: "Skip to content",
    primaryNav: "Primary",
    contact: "Contact",
    channels: { email: "Email", github: "GitHub", linkedin: "LinkedIn" },
    project: {
      summary: "Summary",
      role: "Role",
      keyOutcomes: "Key outcomes",
    },
    levelNav: { label: "Breadcrumb", levelKey: "Level", home: "Home" },
    notFound: {
      heading: "Page not found",
      line: "This page does not exist or is not available.",
      homeLink: "Back to homepage",
    },
    languageSwitch: { token: "EN", name: "EN — English version" },
    admin: { label: "Admin" },
    newTab: "(opens in a new tab)",
  },
  uk: {
    name: "Максим Черненко",
    professionalTitle: "Senior Frontend Engineer",
    lede: "Розробляю доступні та високопродуктивні інтерфейси для складних продуктів.",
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
    },
    levelNav: {
      label: "Навігаційний ланцюжок",
      levelKey: "Рівень",
      home: "Головна",
    },
    notFound: {
      heading: "Сторінку не знайдено",
      line: "Такої сторінки немає або вона недоступна.",
      homeLink: "На головну",
    },
    languageSwitch: { token: "УКР", name: "УКР — Українська версія" },
    admin: { label: "Адмін" },
    newTab: "(відкривається в новій вкладці)",
    englishFallbackNotice:
      "Український переклад ще не готовий — сторінку показано англійською.",
  },
} as const satisfies Record<Locale, Dictionary>;

export function dictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}

/** The site title: "‹name› — ‹professional title›". */
export function siteTitle(locale: Locale): string {
  const { name, professionalTitle } = dictionary(locale);
  return `${name} — ${professionalTitle}`;
}

/** A page's document title: "‹page› — ‹name›". */
export function documentTitle(locale: Locale, page: string): string {
  return `${page} — ${dictionary(locale).name}`;
}
