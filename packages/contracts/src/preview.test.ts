import { describe, expect, it } from "vitest";
import {
  isWebOrigin,
  profilePreviewSchema,
  projectPreviewSchema,
  webOriginSchema,
} from "./preview.js";
import type { ProfileRenderModel } from "./profile-render-model.js";
import type { ProjectRenderModel } from "./project-render-model.js";

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    {
      type: "paragraph" as const,
      content: [{ type: "text" as const, text }],
    },
  ],
});
const english = {
  title: "Portfolio CMS",
  summary: doc("A headless CMS."),
  role: doc("Sole developer."),
  keyOutcomes: doc("Shipped."),
};
/** A valid render model: English only, its `uk` page an English Fallback. */
const MODEL: ProjectRenderModel = {
  kind: "project",
  slug: "portfolio-cms",
  availableLocales: ["en"],
  evidenceLabel: "personal",
  technologies: [],
  locales: {
    en: {
      lang: "en",
      fallback: false,
      route: { kind: "project", locale: "en", slug: "portfolio-cms" },
      ...english,
      adrs: [],
    },
    uk: {
      lang: "en",
      fallback: true,
      route: { kind: "project", locale: "uk", slug: "portfolio-cms" },
      ...english,
      adrs: [],
    },
  },
};
/** A valid Profile model: English only, its `uk` page an English Fallback. */
const identity = {
  name: "Synthetic Owner",
  professionalTitle: "Synthetic Engineer",
  introduction: ["One paragraph."],
  experience: [],
  skills: [],
  education: [],
};
const PROFILE: ProfileRenderModel = {
  kind: "profile",
  availableLocales: ["en"],
  contact: {},
  locales: {
    en: { lang: "en", fallback: false, ...identity },
    uk: { lang: "en", fallback: true, ...identity },
  },
};
const SAVED_AT = "2026-12-19T10:15:00.000Z";
const ORIGIN = "https://site.example.test";

describe("isWebOrigin", () => {
  it.each([
    "https://site.example.test",
    "https://site.example.test:8443",
    "http://localhost:3100",
    "http://127.0.0.1:3100",
    "http://[::1]:3100",
  ])("accepts %s", (value) => {
    expect(isWebOrigin(value)).toBe(true);
    expect(webOriginSchema.safeParse(value).success).toBe(true);
  });

  it.each([
    "",
    "site.example.test",
    "http://site.example.test",
    "https://site.example.test/",
    "https://site.example.test/en/",
    "https://site.example.test?x=1",
    "https://site.example.test#x",
    "https://user:pass@site.example.test",
    "HTTPS://SITE.EXAMPLE.TEST",
    "ftp://site.example.test",
    "https://site.example.test:65536",
    "https://site.example.test:0",
    "https://site.example.test:443",
    "http://localhost:80",
    "https://ünï.example.test",
    "https://-site.example.test",
    "https://site..example.test",
    "http://localhost.example.test",
    "javascript:alert(1)",
  ])("refuses %j", (value) => {
    expect(isWebOrigin(value)).toBe(false);
    expect(webOriginSchema.safeParse(value).success).toBe(false);
  });
});

describe("projectPreviewSchema", () => {
  it("accepts a ready preview with a render model and the live Profile", () => {
    const preview = {
      savedAt: SAVED_AT,
      publicOrigin: ORIGIN,
      result: { status: "ready", model: MODEL, profile: PROFILE },
    };
    expect(projectPreviewSchema.parse(preview)).toEqual(preview);
  });

  it.each(["not_publishable", "unrenderable"])(
    "accepts an unavailable preview with the reason %s",
    (reason) => {
      const preview = {
        savedAt: SAVED_AT,
        publicOrigin: ORIGIN,
        result: { status: "unavailable", reason },
      };
      expect(projectPreviewSchema.parse(preview)).toEqual(preview);
    },
  );

  it.each([
    ["an unknown reason", { status: "unavailable", reason: "invalid_source" }],
    [
      "the Profile's own reason",
      { status: "unavailable", reason: "featured_not_published" },
    ],
    [
      "issues on a refusal",
      { status: "unavailable", reason: "not_publishable", issues: [] },
    ],
    [
      "a model on a refusal",
      { status: "unavailable", reason: "unrenderable", model: MODEL },
    ],
    ["a ready result without a model", { status: "ready", profile: PROFILE }],
    ["a ready result without the Profile", { status: "ready", model: MODEL }],
    [
      "an invalid model",
      { status: "ready", model: { kind: "project" }, profile: PROFILE },
    ],
    [
      "an invalid Profile",
      { status: "ready", model: MODEL, profile: { kind: "profile" } },
    ],
    ["an unknown status", { status: "partial", model: MODEL }],
  ])("refuses %s", (_name, result) => {
    expect(
      projectPreviewSchema.safeParse({
        savedAt: SAVED_AT,
        publicOrigin: ORIGIN,
        result,
      }).success,
    ).toBe(false);
  });

  it("refuses a missing or malformed savedAt, a bad origin and extra keys", () => {
    const ready = { status: "ready", model: MODEL, profile: PROFILE };
    for (const preview of [
      { publicOrigin: ORIGIN, result: ready },
      { savedAt: null, publicOrigin: ORIGIN, result: ready },
      { savedAt: "2026-12-19", publicOrigin: ORIGIN, result: ready },
      { savedAt: SAVED_AT, publicOrigin: `${ORIGIN}/`, result: ready },
      { savedAt: SAVED_AT, publicOrigin: ORIGIN, result: ready, slug: "x" },
    ]) {
      expect(projectPreviewSchema.safeParse(preview).success).toBe(false);
    }
  });
});

describe("profilePreviewSchema", () => {
  it("accepts a ready preview with a Profile model", () => {
    const preview = {
      savedAt: SAVED_AT,
      publicOrigin: ORIGIN,
      result: { status: "ready", model: PROFILE, featured: [] },
    };
    expect(profilePreviewSchema.parse(preview)).toEqual(preview);
  });

  it("carries the featured Projects' render models (story 14.3)", () => {
    const preview = {
      savedAt: SAVED_AT,
      publicOrigin: ORIGIN,
      result: { status: "ready", model: PROFILE, featured: [MODEL] },
    };
    expect(profilePreviewSchema.parse(preview)).toEqual(preview);
  });

  it.each(["not_publishable", "unrenderable", "featured_not_published"])(
    "accepts an unavailable preview with the reason %s",
    (reason) => {
      const preview = {
        savedAt: SAVED_AT,
        publicOrigin: ORIGIN,
        result: { status: "unavailable", reason },
      };
      expect(profilePreviewSchema.parse(preview)).toEqual(preview);
    },
  );

  it.each([
    ["a Project model", { status: "ready", model: MODEL, featured: [] }],
    ["a ready result without featured", { status: "ready", model: PROFILE }],
    [
      "featured slugs in place of models",
      { status: "ready", model: PROFILE, featured: ["portfolio-cms"] },
    ],
    [
      "more than three featured Projects",
      {
        status: "ready",
        model: PROFILE,
        featured: [MODEL, MODEL, MODEL, MODEL],
      },
    ],
    [
      "a model on a refusal",
      { status: "unavailable", reason: "unrenderable", model: PROFILE },
    ],
    [
      "an extra key",
      { status: "ready", model: PROFILE, featured: [], profile: PROFILE },
    ],
  ])("refuses %s", (_name, result) => {
    expect(
      profilePreviewSchema.safeParse({
        savedAt: SAVED_AT,
        publicOrigin: ORIGIN,
        result,
      }).success,
    ).toBe(false);
  });
});
