import { readFileSync } from "node:fs";
import path from "node:path";
import type { Page } from "@playwright/test";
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
export const PROJECTS = [PROJECT, COMPLETE_PROJECT, BILINGUAL_PROJECT] as const;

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
// Locale. The site specs (pages, header, fonts, motion) run over this list:
// add each new page here. Not-found bodies are listed in NOT_FOUND.
export const PAGES: readonly SitePage[] = [
  ...HOMEPAGES,
  ...LOCALES.flatMap((locale) =>
    PROJECTS.map((project) => ({
      path: routePath(project.locales[locale].route),
      locale,
    })),
  ),
];

/** Unknown URLs and the Locale of the not-found body each one gets. */
export const NOT_FOUND: readonly SitePage[] = [
  { path: "/x", locale: "en" },
  { path: "/en/x", locale: "en" },
  { path: "/uk/x", locale: "uk" },
  { path: "/en/work/not-in-fixture/", locale: "en" },
  { path: "/uk/work/not-in-fixture/", locale: "uk" },
];

// The shipped UI strings per Locale (story 6.6, Owner Decision 3), written
// out here so the specs assert the real copy rather than reuse the app's.
export const UI = {
  en: {
    name: "Maksym Chernenko",
    skipLink: "Skip to content",
    primaryNav: "Primary",
    contact: "Contact",
    channels: ["Email", "GitHub", "LinkedIn"],
    breadcrumb: "Breadcrumb",
    home: "Home",
    sections: ["Summary", "Role", "Key outcomes"],
    notFound: {
      heading: "Page not found",
      line: "This page does not exist or is not available.",
      homeLink: "Back to homepage",
      title: "Page not found — Maksym Chernenko",
    },
    // How the Locale names itself on the other Locale's switch (6.7).
    languageSwitch: { token: "EN", name: "EN — English version" },
  },
  uk: {
    name: "Максим Черненко",
    skipLink: "Перейти до основного вмісту",
    primaryNav: "Основна навігація",
    contact: "Контакти",
    channels: ["Електронна пошта", "GitHub", "LinkedIn"],
    breadcrumb: "Навігаційний ланцюжок",
    home: "Головна",
    sections: ["Огляд", "Роль", "Ключові результати"],
    notFound: {
      heading: "Сторінку не знайдено",
      line: "Такої сторінки немає або вона недоступна.",
      homeLink: "На головну",
      title: "Сторінку не знайдено — Максим Черненко",
    },
    languageSwitch: { token: "УКР", name: "УКР — Українська версія" },
  },
} as const satisfies Record<Locale, unknown>;

/** The whole-item English Fallback notice on a `uk` page (6.7, Decision 6). */
export const ENGLISH_FALLBACK_NOTICE = {
  plate: "EN",
  text: "Український переклад ще не готовий — сторінку показано англійською.",
} as const;

/** The Language Switch: the header link with the app's `data-` hook. */
export const LANGUAGE_SWITCH = "header a[data-language-switch]";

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
