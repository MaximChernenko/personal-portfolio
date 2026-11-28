// Story 6.6 Owner Decision 3: both Locales have every UI string, the
// Ukrainian copy is the approved copy, and the English copy is unchanged
// from stories 6.4 and 6.5.
import { describe, expect, it } from "vitest";
import { LOCALES } from "@portfolio/contracts";
import {
  DICTIONARIES,
  type Dictionary,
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
    const keys = (d: Dictionary) => leaves(d).map(([path]) => path);
    expect(keys(DICTIONARIES.uk)).toEqual(keys(DICTIONARIES.en));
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

  it("keeps the English copy of stories 6.4 and 6.5", () => {
    expect(DICTIONARIES.en).toMatchObject({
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
    });
  });

  it("uses the Owner-approved Ukrainian copy (Decision 3)", () => {
    expect(DICTIONARIES.uk).toEqual({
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
