// The public site's UI strings per Locale (story 6.6, Owner Decision 3): one
// typed dictionary for each of `LOCALES`, no i18n library. Moved here from
// apps/site in story 8.8 (Owner D1), so the public site and CMS Preview
// render one copy: pages, layouts and the composition helpers in ./compose
// read a Locale's dictionary and pass the strings to the components as
// props; the components themselves never hold copy. Shared,
// locale-independent identity (monogram, contact destinations) is in
// ./identity.
import type { Locale } from "@portfolio/contracts";
import type { ProjectPageLabels } from "#components/project-page";

export interface Dictionary {
  /** The Owner's display name in this Locale's script. */
  name: string;
  professionalTitle: string;
  /**
   * The Homepage introduction, one string per paragraph (story 8.8, Owner-
   * approved copy); its first paragraph is also the site description.
   */
  introduction: readonly [string, ...string[]];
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
    introduction: [
      "I specialize in building accessible, high-performance web applications with React and TypeScript, with a strong focus on frontend architecture, complex user interfaces, and long-term maintainability.",
      "My approach combines engineering discipline, thoughtful user experience, and measurable improvements in performance and code quality. I take an end-to-end approach to software development, connecting frontend architecture, backend systems, and AI-driven engineering practices.",
    ],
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
    introduction: [
      "Спеціалізуюся на розробці доступних і високопродуктивних вебзастосунків із використанням React та TypeScript, приділяючи особливу увагу frontend-архітектурі, складним користувацьким інтерфейсам і довгостроковій підтримуваності коду.",
      "Мій підхід поєднує інженерну дисципліну, продуманий користувацький досвід і вимірювані покращення продуктивності та якості коду. Застосовую комплексний підхід до розробки програмного забезпечення, поєднуючи frontend-архітектуру, backend-системи та AI-driven інженерні практики.",
    ],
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
