// Story 6.6 Owner Decision 3: both Locales have every UI string, the
// Ukrainian copy is the approved copy, and the English copy is unchanged
// from stories 6.4 and 6.5. Story 6.7 Decision 6: the Language Switch names
// and the English Fallback notice, which only Ukrainian has. Story 13.1: the
// identity is no longer copy; it comes from the Profile.
import { describe, expect, it } from "vitest";
import { LOCALES } from "@portfolio/contracts";
import {
  DICTIONARIES,
  type Dictionary,
  dictionary,
  documentTitle,
  pageDescription,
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
    // The English-content notices are the only keys only some Locales need.
    const keys = (d: Dictionary) =>
      leaves(d)
        .map(([path]) => path)
        .filter(
          (path) =>
            path !== "englishFallbackNotice" &&
            path !== "englishBoundaryNotice" &&
            path !== "englishLinkTag",
        );
    expect(keys(DICTIONARIES.uk)).toEqual(keys(DICTIONARIES.en));
  });

  it("starts every Language Switch name with its visible token", () => {
    for (const locale of LOCALES) {
      const { token, name } = DICTIONARIES[locale].languageSwitch;
      expect(name.startsWith(`${token} `), locale).toBe(true);
    }
  });

  it("has an English Fallback notice and link tag in every Locale but English", () => {
    for (const locale of LOCALES) {
      const { englishFallbackNotice, englishBoundaryNotice, englishLinkTag } =
        dictionary(locale);
      expect(englishBoundaryNotice === undefined, locale).toBe(locale === "en");
      if (locale === "en") {
        expect(englishFallbackNotice).toBeUndefined();
        expect(englishLinkTag).toBeUndefined();
      } else {
        expect(englishFallbackNotice, locale).toBeDefined();
        expect(englishLinkTag, locale).toBeDefined();
      }
    }
  });

  it("carries the story 13.2 copy of EXPERIENCE.md (Owner-approved, 2026-12-21)", () => {
    expect(DICTIONARIES.en.work.empty).toBe("No projects are published yet.");
    expect(DICTIONARIES.uk.work.empty).toBe("Ще немає опублікованих проєктів.");
    expect(DICTIONARIES.en.readout.fullProfile).toBe("Full profile");
    expect(DICTIONARIES.uk.readout.fullProfile).toBe("Повний профіль");
    expect(DICTIONARIES.uk.englishLinkTag).toBe("англійською");
    expect(DICTIONARIES.en.close).toBe("Close");
    expect(DICTIONARIES.uk.close).toBe("Закрити");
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

  it("keeps the English copy of stories 6.4 and 6.5, with story 8.8's Project metadata", () => {
    expect(DICTIONARIES.en).toMatchObject({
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
      language: "Language",
      themeSwitch: "Dark theme",
    });
  });

  it("carries the approved strings of case studies and ADRs (EXPERIENCE.md, story 14.2)", () => {
    const { en, uk } = DICTIONARIES;
    expect(uk.englishBoundaryNotice).toBe("Далі текст англійською");
    expect(en.caseStudy.commercialStatement).toBe(
      "This case study presents an anonymized account of commercial engineering work. Only information cleared for public disclosure is included.",
    );
    expect(uk.caseStudy.commercialStatement).toBe(
      "Цей кейс описує комерційну інженерну роботу в анонімізованому вигляді. Опубліковано лише інформацію, дозволену до публічного розкриття.",
    );
    expect(en.caseStudy.port.none).toBe("No ADR");
    expect(en.caseStudy.board.external).toBe("External");
    expect(en.caseStudy.board.externalSite).toBe("(external site)");
    expect(uk.adr.dateMonths).toHaveLength(12);
    expect(uk.adr.dateMonths[11]).toBe("грудня");
  });

  it("uses the Owner-approved Ukrainian copy (6.6 Decision 3, 6.7 Decision 6)", () => {
    // Story 14.2's copy has its own test above; story 18.1's under
    // "titles".
    const approved: Partial<Dictionary> = { ...DICTIONARIES.uk };
    delete approved.descriptions;
    delete approved.previewFallback;
    delete approved.caseStudy;
    delete approved.adr;
    delete approved.availability;
    delete approved.englishBoundaryNotice;
    // The CV's copy, approved with story 20.3.
    expect(approved.cv).toEqual({
      download: "Завантажити CV",
      kilobytes: "КБ",
      megabytes: "МБ",
      decimalMark: ",",
    });
    delete approved.cv;
    expect(approved).toEqual({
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
        // Story 14.2.
        onThisPage: "На цій сторінці",
      },
      // Story 8.8: EXPERIENCE.md Draft copy, and Draft copy for the period.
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
      // Story 13.2: Owner-approved copy (EXPERIENCE.md, 2026-12-21).
      nav: { work: "Роботи", profile: "Профіль" },
      close: "Закрити",
      // Story 17.2: draft copy (the Owner's visual review).
      menu: {
        label: "Меню",
        switchLanguage: "Перейти на англійську",
        switchToLight: "Перейти на світлу тему",
        switchToDark: "Перейти на темну тему",
      },
      work: { heading: "Роботи", empty: "Ще немає опублікованих проєктів." },
      // Story 14.3: the featured copy (Owner approval at the visual review).
      home: {
        viewWork: "Переглянути роботи",
        featured: "Обрані проєкти",
        readCaseStudy: "Читати кейс",
        viewProject: "Переглянути проєкт",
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
      // Story 19.2 (Owner, 2026-12-28).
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
      // Story 8.1 follow-up: the footer's Admin link (Owner review pending).
      admin: { label: "Адмін" },
      newTab: "(відкривається в новій вкладці)",
      englishFallbackNotice:
        "Український переклад ще не готовий — сторінку показано англійською.",
      englishLinkTag: "англійською",
    });
  });
});

describe("titles", () => {
  const en = {
    name: "Maksym Chernenko",
    professionalTitle: "Senior Frontend Engineer",
  };
  const uk = {
    name: "Максим Черненко",
    professionalTitle: "Senior Frontend Engineer",
  };

  it("builds the site titles from the Profile's page (story 13.1)", () => {
    expect(siteTitle(en)).toBe("Maksym Chernenko — Senior Frontend Engineer");
    expect(siteTitle(uk)).toBe("Максим Черненко — Senior Frontend Engineer");
  });

  it("builds the document titles", () => {
    expect(documentTitle(uk, "Проєкт")).toBe("Проєкт — Максим Черненко");
    expect(documentTitle(uk, DICTIONARIES.uk.notFound.heading)).toBe(
      "Сторінку не знайдено — Максим Черненко",
    );
    expect(documentTitle(en, DICTIONARIES.en.notFound.heading)).toBe(
      "Page not found — Maksym Chernenko",
    );
  });

  it("has the Owner-approved words of search results and preview cards (18.1, 2026-12-24)", () => {
    const { en: english, uk: ukrainian } = DICTIONARIES;
    expect(english.descriptions.profile).toBe(
      "primary expertise, work experience, skills and education.",
    );
    expect(ukrainian.descriptions.work).toBe(
      "проєкти та кейси з описом ролі, технологій і ключових результатів.",
    );
    expect([english.previewFallback, ukrainian.previewFallback]).toEqual([
      "Portfolio",
      "Портфоліо",
    ]);
  });

  it("builds a description around the uninflected name (story 18.1)", () => {
    expect(pageDescription(en, DICTIONARIES.en.descriptions.work)).toBe(
      "Maksym Chernenko, Senior Frontend Engineer: projects and case studies, with the role, technologies and key outcomes of each.",
    );
    expect(pageDescription(uk, DICTIONARIES.uk.descriptions.profile)).toBe(
      "Максим Черненко, Senior Frontend Engineer: основна експертиза, досвід роботи, навички та освіта.",
    );
  });
});
