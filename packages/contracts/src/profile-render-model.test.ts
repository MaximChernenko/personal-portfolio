import { describe, expect, it } from "vitest";
import {
  profileExperienceSchema,
  profileRenderLocaleSchema,
  profileRenderModelSchema,
  type ProfileRenderModel,
} from "./profile-render-model.js";

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    { type: "paragraph" as const, content: [{ type: "text" as const, text }] },
  ],
});

const sections = (locale: "en" | "uk") => ({
  primaryExpertise:
    locale === "en" ? "Synthetic systems" : "Синтетичні системи",
  experience: [
    {
      roleTitle: locale === "en" ? "Synthetic Lead" : "Синтетичний лідер",
      employer: "Synthetic Works",
      period: { start: { year: 2024, month: 1 } },
      summary: doc(locale === "en" ? "Led." : "Керував."),
    },
  ],
  skills: [
    {
      name: locale === "en" ? "Languages" : "Мови",
      skills: ["TypeScript"],
    },
  ],
  education: [
    {
      institution:
        locale === "en" ? "Synthetic University" : "Синтетичний університет",
      qualification: locale === "en" ? "BSc" : "Бакалавр",
    },
  ],
});

function bilingual(): ProfileRenderModel {
  return {
    kind: "profile",
    availableLocales: ["en", "uk"],
    contact: {
      email: { href: "mailto:owner@example.org", text: "owner@example.org" },
      github: {
        href: "https://github.com/synthetic",
        text: "github.com/synthetic",
      },
      linkedin: {
        href: "https://www.linkedin.com/in/synthetic/",
        text: "linkedin.com/in/synthetic",
      },
    },
    locales: {
      en: {
        lang: "en",
        fallback: false,
        name: "Synthetic Owner",
        professionalTitle: "Synthetic Engineer",
        introduction: ["One.", "Two."],
        ...sections("en"),
      },
      uk: {
        lang: "uk",
        fallback: false,
        name: "Синтетичний Власник",
        professionalTitle: "Синтетичний інженер",
        introduction: ["Один."],
        ...sections("uk"),
      },
    },
  };
}

function englishOnly(): ProfileRenderModel {
  const model = bilingual();
  model.availableLocales = ["en"];
  model.locales.uk = { ...model.locales.en, fallback: true };
  return model;
}

const paths = (value: unknown) => {
  const result = profileRenderModelSchema.safeParse(value);
  return result.success
    ? []
    : result.error.issues.map((issue) => issue.path.join("."));
};

describe("profileRenderModelSchema", () => {
  it("accepts a bilingual model, an English-only one and no contacts", () => {
    expect(paths(bilingual())).toEqual([]);
    expect(paths(englishOnly())).toEqual([]);
    expect(paths({ ...bilingual(), contact: {} })).toEqual([]);
  });

  it("accepts empty sections and no primary expertise", () => {
    const model = englishOnly();
    for (const page of [model.locales.en, model.locales.uk]) {
      delete page.primaryExpertise;
      page.experience = [];
      page.skills = [];
      page.education = [];
    }
    expect(paths(model)).toEqual([]);
  });

  it.each<[string, (model: ProfileRenderModel) => unknown, string]>([
    [
      "no English",
      (m) => ({ ...m, availableLocales: ["uk"] }),
      "availableLocales",
    ],
    [
      "a duplicate Locale",
      (m) => ({ ...m, availableLocales: ["en", "en", "uk"] }),
      "availableLocales",
    ],
    [
      "a missing fallback flag",
      (m) => ({ ...m, availableLocales: ["en"] }),
      "locales.uk.fallback",
    ],
    [
      "a fallback page in its own language",
      () => {
        const model = englishOnly();
        model.locales.uk.lang = "uk";
        return model;
      },
      "locales.uk.lang",
    ],
    [
      "a fallback page with other content",
      () => {
        const model = englishOnly();
        model.locales.uk.name = "Інше";
        return model;
      },
      "locales.uk.name",
    ],
    [
      "a mailto: of another address",
      (m) => ({
        ...m,
        contact: {
          email: { href: "mailto:x@example.org", text: "owner@example.org" },
        },
      }),
      "contact.email",
    ],
    [
      "a javascript: contact",
      (m) => ({
        ...m,
        contact: {
          github: { href: "javascript:alert(1)", text: "github.com/x" },
        },
      }),
      "contact.github",
    ],
    [
      "contact text that is not derived from the URL",
      (m) => ({
        ...m,
        contact: {
          github: { href: "https://github.com/synthetic", text: "Click here" },
        },
      }),
      "contact.github",
    ],
    [
      "a GitHub URL on the LinkedIn channel",
      (m) => ({
        ...m,
        contact: {
          linkedin: {
            href: "https://github.com/synthetic",
            text: "github.com/synthetic",
          },
        },
      }),
      "contact.linkedin",
    ],
    [
      "an empty introduction",
      (m) => ({
        ...m,
        locales: { ...m.locales, en: { ...m.locales.en, introduction: [] } },
      }),
      "locales.en.introduction",
    ],
    [
      "a fallback page with its own Experience",
      () => {
        const model = englishOnly();
        model.locales.uk.experience = [];
        return model;
      },
      "locales.uk.experience",
    ],
    [
      "a fallback page with its own primary expertise",
      () => {
        const model = englishOnly();
        model.locales.uk.primaryExpertise = "Інше";
        return model;
      },
      "locales.uk.primaryExpertise",
    ],
    [
      "an Experience period that ends before it starts",
      (m) => {
        m.locales.en.experience[0]!.period = {
          start: { year: 2024, month: 5 },
          end: { year: 2024, month: 4 },
        };
        return m;
      },
      "locales.en.experience.0.period",
    ],
    [
      "an empty Experience summary",
      (m) => {
        m.locales.en.experience[0]!.summary = {
          type: "doc",
          content: [{ type: "paragraph" }],
        };
        return m;
      },
      "locales.en.experience.0.summary",
    ],
    [
      "a group without skills",
      (m) => {
        m.locales.en.skills[0]!.skills = [];
        return m;
      },
      "locales.en.skills.0.skills",
    ],
    [
      "a primary expertise over 160 characters",
      (m) => {
        m.locales.en.primaryExpertise = "x".repeat(161);
        return m;
      },
      "locales.en.primaryExpertise",
    ],
  ])("refuses %s", (_name, edit, path) => {
    expect(paths(edit(bilingual()))).toContain(path);
  });

  it.each<[string, (m: ProfileRenderModel) => unknown]>([
    [
      "a top-level Owner-only key",
      (m: ProfileRenderModel) => ({ ...m, ndaSensitive: false }),
    ],
    ["a governance key", (m: ProfileRenderModel) => ({ ...m, governance: {} })],
    [
      "a raw contact field",
      (m: ProfileRenderModel) => ({
        ...m,
        contact: { ...m.contact, phone: { href: "tel:1", text: "1" } },
      }),
    ],
    [
      "a page key",
      (m: ProfileRenderModel) => ({
        ...m,
        locales: { ...m.locales, en: { ...m.locales.en, savedAt: "x" } },
      }),
    ],
    [
      "an Experience entry's id",
      (m: ProfileRenderModel) => {
        const entry = m.locales.en.experience[0]!;
        m.locales.en.experience[0] = { ...entry, id: "x" } as typeof entry;
        return m;
      },
    ],
    ...(
      [
        "employerName",
        "employerDisclosure",
        "employerDescriptor",
        "ndaSensitive",
      ] as const
    ).map((key): [string, (m: ProfileRenderModel) => unknown] => [
      `an entry's ${key}`,
      (m: ProfileRenderModel) => {
        const entry = m.locales.en.experience[0]!;
        m.locales.en.experience[0] = { ...entry, [key]: "x" } as typeof entry;
        return m;
      },
    ]),
    [
      "a skill group key",
      (m: ProfileRenderModel) => {
        const group = m.locales.en.skills[0]!;
        m.locales.en.skills[0] = { ...group, rating: 5 } as typeof group;
        return m;
      },
    ],
    [
      "a link key",
      (m: ProfileRenderModel) => ({
        ...m,
        contact: { email: { ...m.contact.email!, label: "x" } },
      }),
    ],
  ])("refuses %s (strict allowlist)", (_name, edit) => {
    expect(profileRenderModelSchema.safeParse(edit(bilingual())).success).toBe(
      false,
    );
  });

  it("allowlists exactly these keys", () => {
    expect(Object.keys(profileRenderModelSchema.shape).sort()).toEqual([
      "availableLocales",
      "contact",
      "cv",
      "kind",
      "locales",
      "media",
    ]);
    expect(Object.keys(profileRenderLocaleSchema.shape).sort()).toEqual([
      "education",
      "experience",
      "fallback",
      "introduction",
      "lang",
      "name",
      "primaryExpertise",
      "professionalTitle",
      "skills",
    ]);
    expect(Object.keys(profileExperienceSchema.shape).sort()).toEqual([
      "employer",
      "period",
      "roleTitle",
      "summary",
    ]);
  });
});
