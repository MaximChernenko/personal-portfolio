// The public site's UI strings per Locale (story 6.6, Owner Decision 3): one
// typed dictionary for each of `LOCALES`, no i18n library. Moved here from
// apps/site in story 8.8 (Owner D1), so the public site and CMS Preview
// render one copy: pages, layouts and the composition helpers in ./compose
// read a Locale's dictionary and pass the strings to the components as
// props; the components themselves never hold copy. The Owner's identity
// (name, professional title, introduction, contacts) is CMS content since
// story 13.1: it comes from the export's Profile, never from here; the
// monogram mark is in ./identity.
import type {
  EvidenceType,
  Locale,
  ProfileRenderLocale,
} from "@portfolio/contracts";
import type { AdrPageLabels } from "#components/adr-page";
import type {
  CaseStudyLabels,
  ProjectPageLabels,
} from "#components/project-page";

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
   * A case study on a Project page (story 14.2; EXPERIENCE.md Approved
   * strings and Draft copy): its section labels, the Evidence board's types,
   * and the default Commercial statement.
   */
  caseStudy: Omit<CaseStudyLabels, "board"> & {
    board: Omit<CaseStudyLabels["board"], "newTab">;
    evidenceTypes: Readonly<Record<EvidenceType, string>>;
    commercialStatement: string;
  };
  /**
   * Public ADRs (story 14.2): the page's labels, the heading of a Project's
   * ADR list, the sibling nav's landmark, keys and position
   * ("2 of 3"), and the months of a full date (Ukrainian: genitive).
   */
  adr: Omit<AdrPageLabels, "newTab"> & {
    related: string;
    siblings: string;
    back: string;
    previous: string;
    next: string;
    of: string;
    dateMonths: Dictionary["period"]["months"];
  };
  /** A Work row's availability (story 14.2): "Case study · 3 ADRs". */
  availability: { caseStudy: string; adr: string; adrs: string };
  /**
   * The Evidence Label chip (story 8.8, EXPERIENCE.md Draft copy): the
   * visually hidden prefix and each label's text.
   */
  evidenceLabel: {
    prefix: string;
    personal: string;
    commercial: string;
    /** On an image inside the content only (story 15.1). */
    illustrative: string;
  };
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
  /**
   * The compact header's Menu (story 17.2): the button, and what each of the
   * two settings does (the theme's, by the theme it leads to).
   */
  menu: {
    label: string;
    switchLanguage: string;
    switchToLight: string;
    switchToDark: string;
  };
  /**
   * What search engines and link previews say about the pages without a
   * summary of their own (story 18.1): the end of `pageDescription`, after
   * the Owner's name, which therefore stays uninflected.
   */
  descriptions: { work: string; profile: string; accessibility: string };
  /** The fixed text of a link preview card that shows no content (18.1). */
  previewFallback: string;
  /** The Work index (story 13.2): its H1 and the line with no Project. */
  work: { heading: string; empty: string };
  /**
   * The Homepage: "View work" (story 13.2, D1), the heading of the featured
   * Projects and the two links of a platform (story 14.3).
   */
  home: {
    viewWork: string;
    featured: string;
    readCaseStudy: string;
    viewProject: string;
  };
  /**
   * The downloadable CV (story 20.3; Owner, 2026-12-29): the button's label,
   * and the units and decimal mark of its size ("PDF, 240 KB").
   */
  cv: {
    download: string;
    kilobytes: string;
    megabytes: string;
    decimalMark: string;
  };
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
  /** The accessibility statement (FR-43): its H1 and the footer's link. */
  accessibility: { heading: string };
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
  /** The name of the EN / УКР group (story 19.2), in the page's language. */
  language: string;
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
   * The Tier-2 boundary (story 14.2): before a case study's English detail,
   * and at the top of an English ADR. Only a Locale with
   * `englishFallbackNotice` has one.
   */
  englishBoundaryNotice?: string;
  /**
   * The tag at a link to English-only content (story 13.2, a Work row of an
   * English Fallback Project; story 14.2, an English ADR). Only a Locale with `englishFallbackNotice`
   * has one.
   */
  englishLinkTag?: string;
}

const EN_MONTHS = [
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
] as const;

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
      onThisPage: "On this page",
    },
    caseStudy: {
      problem: "Problem",
      context: "Context",
      constraints: "Constraints",
      architecture: "Architecture",
      keyDecisions: "Key decisions",
      evidence: "Evidence",
      port: { record: "Record", none: "No ADR" },
      board: {
        evidence: "Evidence",
        type: "Type",
        destination: "Destination",
        external: "External",
        externalSite: "(external site)",
      },
      evidenceTypes: {
        repository: "Repository",
        ci: "CI",
        accessibility: "Accessibility",
        performance: "Performance",
        process: "Process",
      },
      commercialStatement:
        "This case study presents an anonymized account of commercial engineering work. Only information cleared for public disclosure is included.",
    },
    adr: {
      context: "Context",
      decision: "Decision",
      alternatives: "Alternatives considered",
      consequences: "Consequences",
      date: "Date:",
      related: "Related records",
      siblings: "Decision records",
      back: "Back to project",
      previous: "Previous record",
      next: "Next record",
      of: "of",
      dateMonths: EN_MONTHS,
    },
    availability: { caseStudy: "Case study", adr: "ADR", adrs: "ADRs" },
    evidenceLabel: {
      prefix: "Evidence label:",
      personal: "Personal",
      commercial: "Commercial",
      illustrative: "Illustrative",
    },
    period: {
      label: "Period:",
      ongoing: "present",
      months: EN_MONTHS,
    },
    levelNav: { label: "Breadcrumb", levelKey: "Level", home: "Home" },
    nav: { work: "Work", profile: "Profile" },
    close: "Close",
    menu: {
      label: "Menu",
      switchLanguage: "Switch to Ukrainian",
      switchToLight: "Switch to light theme",
      switchToDark: "Switch to dark theme",
    },
    descriptions: {
      work: "projects and case studies, with the role, technologies and key outcomes of each.",
      profile: "primary expertise, work experience, skills and education.",
      accessibility:
        "how accessible this site is, how it was checked and what is still open.",
    },
    previewFallback: "Portfolio",
    work: { heading: "Work", empty: "No projects are published yet." },
    home: {
      viewWork: "View work",
      featured: "Featured work",
      readCaseStudy: "Read case study",
      viewProject: "View project",
    },
    cv: {
      download: "Download CV",
      kilobytes: "KB",
      megabytes: "MB",
      decimalMark: ".",
    },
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
    accessibility: { heading: "Accessibility" },
    notFound: {
      heading: "Page not found",
      line: "This page does not exist or is not available.",
      homeLink: "Back to homepage",
      workLink: "Work",
    },
    languageSwitch: { token: "EN", name: "EN — English version" },
    language: "Language",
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
      onThisPage: "На цій сторінці",
    },
    caseStudy: {
      problem: "Проблема",
      context: "Контекст",
      constraints: "Обмеження",
      architecture: "Архітектура",
      keyDecisions: "Ключові рішення",
      evidence: "Докази",
      port: { record: "Запис", none: "Без ADR" },
      board: {
        evidence: "Докази",
        type: "Тип",
        destination: "Адреса",
        external: "Зовнішній",
        externalSite: "(зовнішній сайт)",
      },
      evidenceTypes: {
        repository: "Репозиторій",
        ci: "CI",
        accessibility: "Доступність",
        performance: "Продуктивність",
        process: "Процес",
      },
      commercialStatement:
        "Цей кейс описує комерційну інженерну роботу в анонімізованому вигляді. Опубліковано лише інформацію, дозволену до публічного розкриття.",
    },
    adr: {
      context: "Контекст",
      decision: "Рішення",
      alternatives: "Розглянуті альтернативи",
      consequences: "Наслідки",
      date: "Дата:",
      related: "Пов’язані записи",
      siblings: "Записи про рішення",
      back: "До проєкту",
      previous: "Попередній запис",
      next: "Наступний запис",
      of: "з",
      // A full date takes the genitive: "21 грудня 2026".
      dateMonths: [
        "січня",
        "лютого",
        "березня",
        "квітня",
        "травня",
        "червня",
        "липня",
        "серпня",
        "вересня",
        "жовтня",
        "листопада",
        "грудня",
      ],
    },
    availability: { caseStudy: "Кейс", adr: "ADR", adrs: "ADR" },
    evidenceLabel: {
      prefix: "Тип доказу:",
      personal: "Особистий",
      commercial: "Комерційний",
      illustrative: "Ілюстративний",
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
    menu: {
      label: "Меню",
      switchLanguage: "Перейти на англійську",
      switchToLight: "Перейти на світлу тему",
      switchToDark: "Перейти на темну тему",
    },
    descriptions: {
      work: "проєкти та кейси з описом ролі, технологій і ключових результатів.",
      profile: "основна експертиза, досвід роботи, навички та освіта.",
      accessibility:
        "наскільки доступний цей сайт, як це перевірено і що ще не завершено.",
    },
    previewFallback: "Портфоліо",
    work: { heading: "Роботи", empty: "Ще немає опублікованих проєктів." },
    home: {
      viewWork: "Переглянути роботи",
      featured: "Обрані проєкти",
      readCaseStudy: "Читати кейс",
      viewProject: "Переглянути проєкт",
    },
    cv: {
      download: "Завантажити CV",
      kilobytes: "КБ",
      megabytes: "МБ",
      decimalMark: ",",
    },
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
    accessibility: { heading: "Доступність" },
    notFound: {
      heading: "Сторінку не знайдено",
      line: "Такої сторінки немає або вона недоступна.",
      homeLink: "На головну",
      workLink: "Роботи",
    },
    languageSwitch: { token: "УКР", name: "УКР — Українська версія" },
    language: "Мова",
    themeSwitch: "Темна тема",
    admin: { label: "Адмін" },
    newTab: "(відкривається в новій вкладці)",
    englishFallbackNotice:
      "Український переклад ще не готовий — сторінку показано англійською.",
    englishBoundaryNotice: "Далі текст англійською",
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

/** The description of a page without a summary: "‹name›, ‹title›: ‹text›". */
export function pageDescription(
  identity: Pick<ProfileRenderLocale, "name" | "professionalTitle">,
  text: string,
): string {
  return `${identity.name}, ${identity.professionalTitle}: ${text}`;
}
