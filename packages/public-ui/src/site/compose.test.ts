// The Project page's public metadata (story 8.8): Evidence Label, period and
// technologies, localized from the dictionaries; nothing else of the model.
import type {
  ProfileRenderModel,
  ProjectRenderModel,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import { projectPageProps, siteHeaderProps } from "./compose";

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    {
      type: "paragraph" as const,
      content: [{ type: "text" as const, text }],
    },
  ],
});
const page = {
  title: "Portfolio CMS",
  summary: doc("Summary."),
  role: doc("Role."),
  keyOutcomes: doc("Outcomes."),
};

function model(
  overrides: Partial<ProjectRenderModel> = {},
): ProjectRenderModel {
  return {
    kind: "project",
    slug: "portfolio-cms",
    availableLocales: ["en"],
    evidenceLabel: "personal",
    technologies: ["TypeScript", "PostgreSQL", "React"],
    period: { start: { year: 2025, month: 4 }, end: { year: 2026, month: 11 } },
    locales: {
      en: {
        lang: "en",
        fallback: false,
        route: { kind: "project", locale: "en", slug: "portfolio-cms" },
        ...page,
      },
      uk: {
        lang: "en",
        fallback: true,
        route: { kind: "project", locale: "uk", slug: "portfolio-cms" },
        ...page,
      },
    },
    ...overrides,
  };
}

const href = () => "/";

describe("projectPageProps: public metadata", () => {
  it("labels the Evidence Label in each Locale, with its hidden prefix", () => {
    expect(projectPageProps(model(), "en", href).evidenceLabel).toEqual({
      kind: "personal",
      text: "Personal",
      prefix: "Evidence label:",
    });
    expect(
      projectPageProps(model({ evidenceLabel: "commercial" }), "uk", href)
        .evidenceLabel,
    ).toEqual({
      kind: "commercial",
      text: "Комерційний",
      prefix: "Тип доказу:",
    });
  });

  it("localizes the period's months and keeps machine-readable dates", () => {
    expect(projectPageProps(model(), "en", href).period).toEqual({
      label: "Period:",
      start: { text: "April 2025", dateTime: "2025-04" },
      end: { text: "November 2026", dateTime: "2026-11" },
      ongoing: "present",
    });
    expect(projectPageProps(model(), "uk", href).period).toMatchObject({
      start: { text: "квітень 2025", dateTime: "2025-04" },
      end: { text: "листопад 2026", dateTime: "2026-11" },
    });
  });

  it("marks an ongoing period, and omits a period never supplied", () => {
    const ongoing = model({ period: { start: { year: 2024, month: 1 } } });
    expect(projectPageProps(ongoing, "uk", href).period).toEqual({
      label: "Період:",
      start: { text: "січень 2024", dateTime: "2024-01" },
      end: undefined,
      ongoing: "дотепер",
    });
    expect(
      projectPageProps(model({ period: undefined }), "en", href).period,
    ).toBeUndefined();
  });

  it("keeps the technologies in the Owner's order, or none", () => {
    expect(projectPageProps(model(), "en", href).technologies).toEqual([
      "TypeScript",
      "PostgreSQL",
      "React",
    ]);
    expect(
      projectPageProps(model({ technologies: [] }), "en", href).technologies,
    ).toEqual([]);
  });

  it("holds no NDA, governance or Owner-only key", () => {
    const props = JSON.stringify(projectPageProps(model(), "en", href));
    expect(props).not.toMatch(/nda|governance|savedAt|sensitive/i);
  });
});

describe("a Profile English Fallback beside a Ukrainian Project (story 13.3)", () => {
  // One skill without Ukrainian text makes the whole Profile an English
  // Fallback (AD-6); the Project keeps its own Locale.
  const identity = {
    name: "Synthetic Owner",
    professionalTitle: "Synthetic Engineer",
    introduction: ["One."],
    experience: [],
    skills: [{ name: "Languages", skills: ["SQL"] }],
    education: [],
  };
  const profile: ProfileRenderModel = {
    kind: "profile",
    availableLocales: ["en"],
    contact: {},
    locales: {
      en: { lang: "en", fallback: false, ...identity },
      uk: { lang: "en", fallback: true, ...identity },
    },
  };
  const ukrainian = model({
    availableLocales: ["en", "uk"],
    locales: {
      en: model().locales.en,
      uk: {
        lang: "uk",
        fallback: false,
        route: { kind: "project", locale: "uk", slug: "portfolio-cms" },
        title: "Портфоліо CMS",
        summary: doc("Підсумок."),
        role: doc("Роль."),
        keyOutcomes: doc("Результати."),
      },
    },
  });

  it("keeps the Ukrainian Project content, with only the header name in English", () => {
    const page = projectPageProps(ukrainian, "uk", href);
    expect(page.lang).toBe("uk");
    expect(page.title).toBe("Портфоліо CMS");
    expect(page.languageNotice).toBeUndefined();
    const header = siteHeaderProps(
      profile,
      "uk",
      { kind: "project", locale: "en", slug: "portfolio-cms" },
      href,
    );
    expect(header.name).toBe("Synthetic Owner");
    expect(header.nameLang).toBe("en");
  });
});
