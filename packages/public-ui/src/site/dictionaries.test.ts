// Story 6.6 Owner Decision 3: both Locales have every UI string, the
// Ukrainian copy is the approved copy, and the English copy is unchanged
// from stories 6.4 and 6.5. Story 6.7 Decision 6: the Language Switch names
// and the English Fallback notice, which only Ukrainian has.
import { describe, expect, it } from "vitest";
import { LOCALES } from "@portfolio/contracts";
import {
  DICTIONARIES,
  type Dictionary,
  dictionary,
  documentTitle,
  siteTitle,
} from "./dictionaries";

/** Every leaf of a dictionary as `path: value`. */
function leaves(value: unknown, path = ""): [string, unknown][] {
  if (value !== null && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) =>
      leaves(child, path ? `${path}.${key}` : key),
    );
  }
  return [[path, value]];
}

describe("DICTIONARIES", () => {
  it("has one dictionary per Locale with the same keys", () => {
    expect(Object.keys(DICTIONARIES).sort()).toEqual([...LOCALES].sort());
    // The English Fallback notice is the one key only some Locales need.
    const keys = (d: Dictionary) =>
      leaves(d)
        .map(([path]) => path)
        .filter((path) => path !== "englishFallbackNotice");
    expect(keys(DICTIONARIES.uk)).toEqual(keys(DICTIONARIES.en));
  });

  it("starts every Language Switch name with its visible token", () => {
    for (const locale of LOCALES) {
      const { token, name } = DICTIONARIES[locale].languageSwitch;
      expect(name.startsWith(`${token} `), locale).toBe(true);
    }
  });

  it("has an English Fallback notice in every Locale but English", () => {
    for (const locale of LOCALES) {
      const notice = dictionary(locale).englishFallbackNotice;
      if (locale === "en") expect(notice).toBeUndefined();
      else expect(notice, locale).toBeDefined();
    }
  });

  it("holds no empty or padded string", () => {
    for (const locale of LOCALES) {
      for (const [path, value] of leaves(DICTIONARIES[locale])) {
        expect(typeof value, `${locale}.${path}`).toBe("string");
        expect(value, `${locale}.${path}`).toBe(String(value).trim());
        expect(String(value).length, `${locale}.${path}`).toBeGreaterThan(0);
      }
    }
  });

  it("keeps the English copy of stories 6.4 and 6.5, with story 8.8's introduction and Project metadata", () => {
    expect(DICTIONARIES.en).toMatchObject({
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
      period: { label: "Period:", ongoing: "present" },
      levelNav: { label: "Breadcrumb", levelKey: "Level", home: "Home" },
      notFound: {
        heading: "Page not found",
        line: "This page does not exist or is not available.",
        homeLink: "Back to homepage",
      },
      languageSwitch: { token: "EN", name: "EN — English version" },
    });
  });

  it("uses the Owner-approved Ukrainian copy (6.6 Decision 3, 6.7 Decision 6)", () => {
    expect(DICTIONARIES.uk).toEqual({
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
      // Story 8.8: EXPERIENCE.md Draft copy, and Draft copy for the period.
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
      // Story 8.1 follow-up: the footer's Admin link (Owner review pending).
      admin: { label: "Адмін" },
      newTab: "(відкривається в новій вкладці)",
      englishFallbackNotice:
        "Український переклад ще не готовий — сторінку показано англійською.",
    });
  });
});

describe("titles", () => {
  it("builds the site titles", () => {
    expect(siteTitle("en")).toBe("Maksym Chernenko — Senior Frontend Engineer");
    expect(siteTitle("uk")).toBe("Максим Черненко — Senior Frontend Engineer");
  });

  it("builds the document titles", () => {
    expect(documentTitle("uk", "Проєкт")).toBe("Проєкт — Максим Черненко");
    expect(documentTitle("uk", DICTIONARIES.uk.notFound.heading)).toBe(
      "Сторінку не знайдено — Максим Черненко",
    );
    expect(documentTitle("en", DICTIONARIES.en.notFound.heading)).toBe(
      "Page not found — Maksym Chernenko",
    );
  });
});
