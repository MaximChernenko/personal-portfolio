import { readFileSync } from "node:fs";
import path from "node:path";
import {
  expect,
  type Locator,
  type Page,
  type TestDetails,
} from "@playwright/test";
import {
  LOCALES,
  type Locale,
  exportSchema,
  routePath,
} from "@portfolio/contracts";
import { tokens } from "@portfolio/public-ui/tokens";
import { hydrated } from "@e2e/support/page-health";

// The committed fixture export the site is built from (story 6.1), parsed
// with the same schema as the build, so the specs assert its real content.
const SITE_EXPORT_FIXTURE = path.resolve(
  __dirname,
  "../../apps/site/fixtures/site-export.json",
);
export const SITE_EXPORT = exportSchema.parse(
  JSON.parse(readFileSync(SITE_EXPORT_FIXTURE, "utf8")),
);

function fixtureProject(slug: string) {
  const project = SITE_EXPORT.projects.find((p) => p.slug === slug);
  if (!project) throw new Error(`${SITE_EXPORT_FIXTURE} holds no "${slug}".`);
  return project;
}
/** The 6.1 tracer Project: plain content, English only. */
export const PROJECT = fixtureProject("fixture-tracer-project");
/**
 * The 6.5 Project with every field filled: an end-dated period, a title at
 * the length limit with a long word, and hostile rich text. English only.
 */
export const COMPLETE_PROJECT = fixtureProject("fixture-complete-project");
/**
 * The 6.6 Project with its own Ukrainian content (ґ, є, і, ї, ʼ, ₴ and a long
 * word).
 */
export const BILINGUAL_PROJECT = fixtureProject("fixture-bilingual-project");
/**
 * The 14.2 case study: every section, an English detail on its Ukrainian
 * page, and ADRs 1 (both Locales), 2 and 4 (English only; 3 was removed).
 */
export const CASE_STUDY = fixtureProject("fixture-case-study");
/** The plain Projects: the 8.8 composition, without a case study or ADRs. */
export const PROJECTS = [PROJECT, COMPLETE_PROJECT, BILINGUAL_PROJECT] as const;
/** The fixture's live Profile (story 13.1; its sections, 13.3). */
export const PROFILE = SITE_EXPORT.profile;

export interface SitePage {
  path: string;
  /** The page's Locale: its UI strings and its document `lang`. */
  locale: Locale;
}

/** The Homepages: the locale-less `/` (English in place) and one per Locale. */
export const HOMEPAGES: readonly SitePage[] = [
  { path: "/", locale: "en" },
  ...LOCALES.map((locale) => ({
    path: routePath({ kind: "home", locale }),
    locale,
  })),
];

// Every built public page with its Locale; the document `lang` is the
// Locale. The site specs run over this list on Chromium: add each new page
// here. Not-found bodies are listed in NOT_FOUND. A page that adds something
// engine-sensitive (a new layout, script or font use) also goes in
// REPRESENTATIVE_PAGES, so Firefox and WebKit check it (story 6.9).
/** The Work indexes and the Profile pages (story 13.2), one per Locale. */
export const WORK_INDEXES: readonly SitePage[] = LOCALES.map((locale) => ({
  path: routePath({ kind: "work_index", locale }),
  locale,
}));
export const PROFILE_PAGES: readonly SitePage[] = LOCALES.map((locale) => ({
  path: routePath({ kind: "profile", locale }),
  locale,
}));

/** The accessibility statement (FR-43, story 19.2), one per Locale. */
export const STATEMENT_PAGES: readonly SitePage[] = LOCALES.map((locale) => ({
  path: routePath({ kind: "accessibility", locale }),
  locale,
}));

export const PAGES: readonly SitePage[] = [
  ...HOMEPAGES,
  ...WORK_INDEXES,
  ...PROFILE_PAGES,
  ...STATEMENT_PAGES,
  ...LOCALES.flatMap((locale) =>
    PROJECTS.map((project) => ({
      path: routePath(project.locales[locale].route),
      locale,
    })),
  ),
  // The case study in both Locales (the Ukrainian one adds the boundary and
  // its markers), and an ADR of each kind (story 14.2).
  ...LOCALES.map((locale) => ({
    path: routePath(CASE_STUDY.locales[locale].route),
    locale,
  })),
  { path: adrPath("en", 1), locale: "en" },
  { path: adrPath("uk", 2), locale: "uk" },
];

/** The public path of one of the case study's ADRs. */
export function adrPath(locale: Locale, number: number): string {
  return routePath({ kind: "adr", locale, slug: CASE_STUDY.slug, number });
}

/** Unknown URLs and the Locale of the not-found body each one gets. */
export const NOT_FOUND: readonly SitePage[] = [
  { path: "/x", locale: "en" },
  { path: "/en/x", locale: "en" },
  { path: "/uk/x", locale: "uk" },
  { path: "/en/work/not-in-fixture/", locale: "en" },
  { path: "/uk/work/not-in-fixture/", locale: "uk" },
  // A removed ADR's number (story 14.2).
  { path: "/en/work/fixture-case-study/adr/3/", locale: "en" },
];

// Firefox and WebKit run only tests tagged CROSS_ENGINE (their projects grep
// it, story 6.9); Chromium runs everything. Untagged tests are Chromium-only.
export const CROSS_ENGINE = { tag: "@cross-engine" } satisfies TestDetails;

/** CROSS_ENGINE when `crossEngine` holds; Chromium only otherwise. */
export function onEngines(crossEngine: boolean): TestDetails {
  return crossEngine ? CROSS_ENGINE : {};
}

function pick(list: readonly SitePage[], paths: readonly string[]) {
  return paths.map((path) => {
    const page = list.find((p) => p.path === path);
    if (!page) throw new Error(`${path} is not a listed page.`);
    return page;
  });
}

/**
 * The pages the per-page checks run on in every engine: the locale-less
 * Homepage, the Ukrainian Homepage, the English Fallback page with the long
 * title and hostile text, the Cyrillic Project page, and the Ukrainian case
 * study (the sticky rail, the board and the decision grid, story 14.2).
 */
export const REPRESENTATIVE_PAGES = pick(PAGES, [
  "/",
  "/uk/",
  routePath(COMPLETE_PROJECT.locales.uk.route),
  routePath(BILINGUAL_PROJECT.locales.uk.route),
  routePath(CASE_STUDY.locales.uk.route),
]);

/** One URL per not-found body: the root, `en/` and `uk/` 404.html. */
export const REPRESENTATIVE_NOT_FOUND = pick(NOT_FOUND, [
  "/x",
  "/en/work/not-in-fixture/",
  "/uk/work/not-in-fixture/",
]);

/** Whether `path` is in the given representative list. */
export function isRepresentative(
  path: string,
  list: readonly SitePage[] = REPRESENTATIVE_PAGES,
): boolean {
  return list.some((page) => page.path === path);
}

// The shipped UI strings per Locale (story 6.6, Owner Decision 3), written
// out here so the specs assert the real copy rather than reuse the app's.

/**
 * A contact link's accessible name: an `https:` link to another website
 * opens in a new tab and says so; `mailto:` does not (2026-12-16).
 */
export const linkName = (name: string, href: string, newTab: string) =>
  href.startsWith("https://") ? `${name} ${newTab}` : name;

/** A link to another website opens in a new tab; `mailto:` does not. */
export async function expectLinkTarget(
  link: Locator,
  href: string,
): Promise<void> {
  if (href.startsWith("https://")) {
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  } else {
    await expect(link).not.toHaveAttribute("target", /./);
  }
}
export const UI = {
  en: {
    name: "Maksym Chernenko",
    skipLink: "Skip to content",
    primaryNav: "Primary",
    contact: "Contact",
    // Story 13.2: the header's cells, the Contact panel's Close control,
    // the Work index, the readout and the Profile page.
    work: "Work",
    profile: "Profile",
    close: "Close",
    workEmpty: "No projects are published yet.",
    viewWork: "View work",
    // Story 14.3: the featured Projects.
    featured: "Featured work",
    readCaseStudy: "Read case study",
    viewProject: "View project",
    readout: "Profile readout",
    readoutKeys: ["Primary expertise", "Experience"],
    // The link's name; a decorative "→" follows it, hidden.
    fullProfile: "Full profile",
    profileKeys: ["Professional title", "Primary expertise"],
    profileSections: ["Experience", "Skills", "Education"],
    linkTag: undefined,
    channels: ["Email", "GitHub", "LinkedIn"],
    // The hidden note on links to other websites (new tab, 2026-12-16).
    newTab: "(opens in a new tab)",
    breadcrumb: "Breadcrumb",
    home: "Home",
    sections: ["Summary", "Role", "Key outcomes"],
    // Story 8.8: the Project metadata (Evidence Label, period, technologies).
    technologies: "Technologies",
    // Story 14.2: the case study and the ADR pages.
    availability: "Case study · 3 ADRs",
    onThisPage: "On this page",
    problem: "Problem",
    caseStudySections: [
      "Summary",
      "Key outcomes",
      "Context",
      "Key decisions",
      "Evidence",
      "Technologies",
    ],
    noAdr: "No ADR",
    externalSite: "(external site)",
    relatedRecords: "Related records",
    adrSections: [
      "Context",
      "Decision",
      "Alternatives considered",
      "Consequences",
    ],
    adrNav: "Decision records",
    adrPosition: "2 of 3",
    evidenceLabel: {
      prefix: "Evidence label:",
      personal: "Personal",
      commercial: "Commercial",
    },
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
    notFound: {
      heading: "Page not found",
      line: "This page does not exist or is not available.",
      homeLink: "Back to homepage",
      workLink: "Work",
      title: "Page not found — Maksym Chernenko",
    },
    // How the Locale names itself on the other Locale's switch (6.7).
    languageSwitch: { token: "EN", name: "EN — English version" },
    language: "Language",
    // The Theme switch's fixed name (story 17.1).
    themeSwitch: "Dark theme",
    // Story 19.2: the footer's link and the statement's H1.
    accessibility: "Accessibility",
  },
  uk: {
    name: "Максим Черненко",
    skipLink: "Перейти до основного вмісту",
    primaryNav: "Основна навігація",
    contact: "Контакти",
    work: "Роботи",
    profile: "Профіль",
    close: "Закрити",
    workEmpty: "Ще немає опублікованих проєктів.",
    viewWork: "Переглянути роботи",
    featured: "Обрані проєкти",
    readCaseStudy: "Читати кейс",
    viewProject: "Переглянути проєкт",
    readout: "Показники профілю",
    readoutKeys: ["Основна експертиза", "Досвід"],
    fullProfile: "Повний профіль",
    profileKeys: ["Професійна роль", "Основна експертиза"],
    profileSections: ["Досвід", "Навички", "Освіта"],
    linkTag: "англійською",
    channels: ["Електронна пошта", "GitHub", "LinkedIn"],
    newTab: "(відкривається в новій вкладці)",
    breadcrumb: "Навігаційний ланцюжок",
    home: "Головна",
    sections: ["Огляд", "Роль", "Ключові результати"],
    technologies: "Технології",
    availability: "Кейс · 3 ADR",
    onThisPage: "На цій сторінці",
    problem: "Проблема",
    caseStudySections: [
      "Огляд",
      "Ключові результати",
      "Контекст",
      "Ключові рішення",
      "Докази",
      "Технології",
    ],
    noAdr: "Без ADR",
    externalSite: "(зовнішній сайт)",
    relatedRecords: "Пов’язані записи",
    adrSections: ["Контекст", "Рішення", "Розглянуті альтернативи", "Наслідки"],
    adrNav: "Записи про рішення",
    adrPosition: "2 з 3",
    evidenceLabel: {
      prefix: "Тип доказу:",
      personal: "Особистий",
      commercial: "Комерційний",
    },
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
    notFound: {
      heading: "Сторінку не знайдено",
      line: "Такої сторінки немає або вона недоступна.",
      homeLink: "На головну",
      workLink: "Роботи",
      title: "Сторінку не знайдено — Максим Черненко",
    },
    languageSwitch: { token: "УКР", name: "УКР — Українська версія" },
    language: "Мова",
    themeSwitch: "Темна тема",
    accessibility: "Доступність",
  },
} as const satisfies Record<Locale, unknown>;

/** The whole-item English Fallback notice on a `uk` page (6.7, Decision 6). */
export const ENGLISH_FALLBACK_NOTICE = {
  plate: "EN",
  text: "Український переклад ще не готовий — сторінку показано англійською.",
} as const;

/** The boundary before English content on a `uk` page (story 14.2). */
export const ENGLISH_BOUNDARY = "Далі текст англійською";

/**
 * The header's Contact disclosure trigger once hydrated (story 13.2): a
 * button; before hydration and without JavaScript, a link to `#contact`.
 */
export function contactButton(page: Page, locale: Locale): Locator {
  return page
    .getByRole("banner")
    .getByRole("button", { name: UI[locale].contact });
}

/** The header's Theme switch (story 17.1); pressed while Dark is shown. */
export function themeSwitch(page: Page, locale: Locale): Locator {
  return page
    .getByRole("banner")
    .getByRole("button", { name: UI[locale].themeSwitch, exact: true });
}

/** The Language Switch: the header link with the app's `data-` hook. */
export const LANGUAGE_SWITCH = "header a[data-language-switch]";

/** The whole EN / УКР control: the current language and that link. */
export const LANGUAGE_GROUP =
  "header [role=group]:has(> [data-language-switch])";

/**
 * Resolves once the page has hydrated and its locale-choice island records
 * a switch: a probe click, its navigation cancelled after the island has run,
 * stores the link's `hreflang`. The stored value is then restored.
 */
export async function switchListening(page: Page): Promise<void> {
  await hydrated(page);
  await page.waitForFunction((selector) => {
    const link = document.querySelector(selector);
    if (!link) return false;
    const before = localStorage.getItem("locale");
    const cancel = (event: Event) => event.preventDefault();
    window.addEventListener("click", cancel);
    localStorage.setItem("locale", "probe");
    link.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    );
    window.removeEventListener("click", cancel);
    const recorded =
      localStorage.getItem("locale") === link.getAttribute("hreflang");
    if (before === null) localStorage.removeItem("locale");
    else localStorage.setItem("locale", before);
    return recorded;
  }, LANGUAGE_SWITCH);
}

/** The stored Locale preference of the page's origin. */
export function storedLocale(page: Page): Promise<string | null> {
  return page.evaluate(() => localStorage.getItem("locale"));
}

// The Owner's public identity as shipped (story 6.4, Owner Decision 4); the
// specs assert this real content, not scaffold text.
export const OWNER = {
  name: "Maksym Chernenko",
  professionalTitle: "Senior Frontend Engineer",
  email: "mailto:chernenko.maxim.14@gmail.com",
  github: "https://github.com/MaximChernenko",
  linkedin: "https://www.linkedin.com/in/maksym-chernenko/",
} as const;

function rgb(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}
/** The focus ring colour as computed styles report it. */
export const FOCUS_COLOR = rgb(tokens.colors["dark-focus"]);
