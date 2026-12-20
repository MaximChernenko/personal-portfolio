import { describe, expect, it } from "vitest";
import {
  profileRenderModelSchema,
  type ProfileRenderModel,
} from "./profile-render-model.js";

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
      },
      uk: {
        lang: "uk",
        fallback: false,
        name: "Синтетичний Власник",
        professionalTitle: "Синтетичний інженер",
        introduction: ["Один."],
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
  ])("refuses %s", (_name, edit, path) => {
    expect(paths(edit(bilingual()))).toContain(path);
  });

  it.each([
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
      "kind",
      "locales",
    ]);
  });
});
