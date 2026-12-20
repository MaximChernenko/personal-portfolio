// The Profile render-model builder and Preview (story 13.1): the model from
// a Working Copy and from a revision, whole-item English Fallback, the
// contacts' destinations and derived text, and fail-closed refusals that
// carry no content.
import { describe, expect, it } from "vitest";
import { buildProfilePreview } from "./profile-preview.js";
import {
  buildProfileRenderModelFromRevision,
  buildProfileRenderModelFromWorkingCopy,
} from "./profile-render-model.js";

const MARKER = "profileSecretMarker";

const BODY = {
  name: { en: "Maksym Chernenko", uk: "Максим Черненко" },
  professionalTitle: {
    en: "Senior Frontend Engineer",
    uk: "Senior Frontend Engineer",
  },
  introduction: { en: ["First.", "Second."], uk: ["Перший.", "Другий."] },
  email: "owner@example.org",
  githubUrl: "https://github.com/MaximChernenko",
  linkedinUrl: "https://www.linkedin.com/in/maksym-chernenko/",
};

const working = (overrides: Record<string, unknown> = {}) => ({
  schemaVersion: 1,
  body: BODY,
  governance: {},
  ...overrides,
});

describe("buildProfileRenderModelFromWorkingCopy", () => {
  it("maps every field, bilingual, with the contacts as the site shows them", () => {
    const result = buildProfileRenderModelFromWorkingCopy(working());
    expect(result).toEqual({
      ok: true,
      model: {
        kind: "profile",
        availableLocales: ["en", "uk"],
        contact: {
          email: {
            href: "mailto:owner@example.org",
            text: "owner@example.org",
          },
          github: {
            href: "https://github.com/MaximChernenko",
            text: "github.com/MaximChernenko",
          },
          linkedin: {
            href: "https://www.linkedin.com/in/maksym-chernenko/",
            text: "linkedin.com/in/maksym-chernenko",
          },
        },
        locales: {
          en: {
            lang: "en",
            fallback: false,
            name: "Maksym Chernenko",
            professionalTitle: "Senior Frontend Engineer",
            introduction: ["First.", "Second."],
          },
          uk: {
            lang: "uk",
            fallback: false,
            name: "Максим Черненко",
            professionalTitle: "Senior Frontend Engineer",
            introduction: ["Перший.", "Другий."],
          },
        },
      },
    });
  });

  it("is a whole-item English Fallback in Ukrainian when the Ukrainian introduction is missing", () => {
    const body = { ...BODY, introduction: { en: ["First."] } };
    const result = buildProfileRenderModelFromWorkingCopy(working({ body }));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.model.availableLocales).toEqual(["en"]);
    expect(result.model.locales.uk).toEqual({
      lang: "en",
      fallback: true,
      name: "Maksym Chernenko",
      professionalTitle: "Senior Frontend Engineer",
      introduction: ["First."],
    });
  });

  it("omits the contacts the Owner did not supply", () => {
    const body = {
      name: BODY.name,
      professionalTitle: BODY.professionalTitle,
      introduction: BODY.introduction,
    };
    const result = buildProfileRenderModelFromWorkingCopy(working({ body }));
    expect(result.ok && result.model.contact).toEqual({});
  });

  it.each([
    [
      "an unknown schema version",
      { schemaVersion: 2 },
      "unsupported_schema_version",
    ],
    [
      "an unknown key",
      { body: { ...BODY, [MARKER]: MARKER } },
      "invalid_source",
    ],
    [
      "governance with a key",
      { governance: { [MARKER]: true } },
      "invalid_source",
    ],
    [
      "an http: contact",
      { body: { ...BODY, githubUrl: `http://github.com/${MARKER}` } },
      "invalid_source",
    ],
    [
      "no English name",
      { body: { ...BODY, name: { uk: MARKER } } },
      "not_publishable",
    ],
  ])("refuses %s, carrying no content", (_name, overrides, reason) => {
    const result = buildProfileRenderModelFromWorkingCopy(working(overrides));
    expect(result.ok).toBe(false);
    expect(!result.ok && result.reason).toBe(reason);
    expect(JSON.stringify(result)).not.toContain(MARKER);
  });
});

describe("buildProfileRenderModelFromRevision", () => {
  it("uses the persisted Locales when they agree with the body", () => {
    const result = buildProfileRenderModelFromRevision({
      ...working(),
      availableLocales: ["en", "uk"],
    });
    expect(result.ok && result.model.availableLocales).toEqual(["en", "uk"]);
  });

  it.each([
    [["uk", "en"], "invalid_source"],
    [["en", "en"], "invalid_source"],
    ["en", "invalid_source"],
    [["en"], "inconsistent_availability"],
  ])("refuses the persisted Locales %j (%s)", (availableLocales, reason) => {
    const result = buildProfileRenderModelFromRevision({
      ...working(),
      availableLocales,
    });
    expect(!result.ok && result.reason).toBe(reason);
  });
});

describe("buildProfilePreview", () => {
  it("is ready with the Working Copy's model", () => {
    expect(buildProfilePreview(working()).status).toBe("ready");
  });

  it("maps a publish-tier refusal to not_publishable and others to unrenderable", () => {
    expect(buildProfilePreview(working({ body: {} }))).toEqual({
      status: "unavailable",
      reason: "not_publishable",
    });
    expect(buildProfilePreview(working({ schemaVersion: 9 }))).toEqual({
      status: "unavailable",
      reason: "unrenderable",
    });
  });
});
