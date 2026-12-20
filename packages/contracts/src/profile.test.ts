import { describe, expect, it } from "vitest";
import {
  contactProfileText,
  isContactEmail,
  isContactProfileUrl,
  mailtoHref,
  PROFILE_LIMITS,
  profileAvailableLocales,
  profileBodySchema,
  profilePublishSchema,
  profileSaveSchema,
  type ProfileBody,
} from "./profile.js";

const COMPLETE: ProfileBody = {
  name: { en: "Synthetic Owner", uk: "Синтетичний Власник" },
  professionalTitle: { en: "Synthetic Engineer", uk: "Синтетичний інженер" },
  introduction: { en: ["One.", "Two."], uk: ["Один.", "Два."] },
  email: "owner@example.org",
  githubUrl: "https://github.com/synthetic",
  linkedinUrl: "https://www.linkedin.com/in/synthetic/",
};

const paths = (result: { error?: { issues: { path: PropertyKey[] }[] } }) =>
  (result.error?.issues ?? []).map((issue) => issue.path.join("."));

describe("the save tier", () => {
  it("accepts a complete Profile and an empty one", () => {
    expect(
      profileSaveSchema.safeParse({ body: COMPLETE, governance: {} }).success,
    ).toBe(true);
    expect(
      profileSaveSchema.safeParse({ body: {}, governance: {} }).success,
    ).toBe(true);
  });

  it.each<[string, unknown, string]>([
    ["an unknown body key", { ...COMPLETE, experience: [] }, ""],
    ["an unknown locale", { name: { en: "A", de: "B" } }, "name"],
    ["a blank name", { name: { en: "   " } }, "name.en"],
    [
      "a padded title",
      { professionalTitle: { en: " Engineer" } },
      "professionalTitle.en",
    ],
    ["a name with a line feed", { name: { en: "A\nB" } }, "name.en"],
    [
      "a name over the limit",
      { name: { en: "x".repeat(PROFILE_LIMITS.nameMaxLength + 1) } },
      "name.en",
    ],
    ["an empty introduction", { introduction: { en: [] } }, "introduction.en"],
    [
      "a blank paragraph",
      { introduction: { en: ["One.", " "] } },
      "introduction.en.1",
    ],
    [
      "a paragraph with a line feed",
      { introduction: { en: ["One.\nTwo."] } },
      "introduction.en.0",
    ],
    [
      "too many paragraphs",
      {
        introduction: {
          en: Array.from(
            { length: PROFILE_LIMITS.introductionMaxParagraphs + 1 },
            () => "P.",
          ),
        },
      },
      "introduction.en",
    ],
    [
      "a rich-text introduction",
      { introduction: { en: { type: "doc" } } },
      "introduction.en",
    ],
  ])("refuses %s", (_name, body, path) => {
    const result = profileBodySchema.safeParse(body);
    expect(result.success).toBe(false);
    expect(paths(result)).toContain(path);
  });

  it("refuses any governance but {} (fail-closed, AD-9)", () => {
    for (const governance of [
      { ndaSensitive: false },
      { evidenceLabel: "personal" },
    ]) {
      expect(
        profileSaveSchema.safeParse({ body: {}, governance }).success,
      ).toBe(false);
    }
  });
});

describe("contacts (Owner clarification, 2026-12-19)", () => {
  it.each([
    "https://github.com/synthetic",
    "https://github.com/synthetic/repo",
  ])("accepts the GitHub profile %s", (value) => {
    expect(isContactProfileUrl("githubUrl", value)).toBe(true);
  });

  it.each([
    "https://linkedin.com/in/synthetic",
    "https://www.linkedin.com/in/synthetic/",
  ])("accepts the LinkedIn profile %s", (value) => {
    expect(isContactProfileUrl("linkedinUrl", value)).toBe(true);
  });

  it.each([
    ["an http: URL", "http://github.com/synthetic"],
    ["a foreign host", "https://gitlab.com/synthetic"],
    ["a look-alike host", "https://github.com.evil.example/x"],
    ["a subdomain", "https://gist.github.com/x"],
    ["credentials", "https://user@github.com/x"],
    ["a password", "https://user:pass@github.com/x"],
    ["a port", "https://github.com:444/x"],
    ["the default port written out", "https://github.com:443/x"],
    ["no path", "https://github.com"],
    ["a bare slash", "https://github.com/"],
    ["a query", "https://github.com/x?tab=repositories"],
    ["a fragment", "https://github.com/x#top"],
    ["an uppercase host", "https://GitHub.com/x"],
    ["a backslash", "https:\\\\github.com\\x"],
    ["whitespace", " https://github.com/x"],
    ["a javascript: URL", "javascript:alert(1)"],
    ["no scheme", "github.com/x"],
    ["the other profile's host", "https://www.linkedin.com/in/x"],
  ])("refuses %s as a GitHub profile", (_name, value) => {
    expect(isContactProfileUrl("githubUrl", value)).toBe(false);
    expect(profileBodySchema.safeParse({ githubUrl: value }).success).toBe(
      false,
    );
  });

  it("refuses a URL over the length limit", () => {
    const value = `https://github.com/${"x".repeat(PROFILE_LIMITS.urlMaxLength)}`;
    expect(isContactProfileUrl("githubUrl", value)).toBe(false);
  });

  it("derives the visible text exactly as the site always showed it", () => {
    expect(contactProfileText("https://github.com/MaximChernenko")).toBe(
      "github.com/MaximChernenko",
    );
    expect(
      contactProfileText("https://www.linkedin.com/in/maksym-chernenko/"),
    ).toBe("linkedin.com/in/maksym-chernenko");
  });

  it.each(["owner@example.org", "first.last+tag@sub.example.co"])(
    "accepts the e-mail address %s",
    (value) => {
      expect(isContactEmail(value)).toBe(true);
      expect(mailtoHref(value)).toBe(`mailto:${value}`);
    },
  );

  it.each([
    "owner",
    "owner@",
    "@example.org",
    "owner@example",
    "owner@@example.org",
    "own er@example.org",
    ".owner@example.org",
    "owner.@example.org",
    "own..er@example.org",
    "owner@-example.org",
    "mailto:owner@example.org",
    "owner@example.org?subject=x",
    "ówner@example.org",
    "owner?cc=x@example.org",
    "owner#x@example.org",
    "owner%0Abcc@example.org",
    "a/b@example.org",
    "a&b=c@example.org",
    `${"x".repeat(65)}@example.org`,
  ])("refuses the malformed e-mail address %j", (value) => {
    expect(isContactEmail(value)).toBe(false);
    expect(profileBodySchema.safeParse({ email: value }).success).toBe(false);
  });
});

describe("availability and the publish tier", () => {
  it("is available in both Locales when name, title and introduction are", () => {
    expect(profileAvailableLocales(COMPLETE)).toEqual(["en", "uk"]);
  });

  it("is English only when one Ukrainian identity field is missing", () => {
    for (const field of [
      "name",
      "professionalTitle",
      "introduction",
    ] as const) {
      const body = { ...COMPLETE, [field]: { en: COMPLETE[field]!.en } };
      expect(profileAvailableLocales(body)).toEqual(["en"]);
    }
  });

  it("publishes a complete Profile, and one without contacts or Ukrainian", () => {
    expect(
      profilePublishSchema.safeParse({ body: COMPLETE, governance: {} })
        .success,
    ).toBe(true);
    const minimal: ProfileBody = {
      name: { en: "A" },
      professionalTitle: { en: "B" },
      introduction: { en: ["C."] },
    };
    expect(
      profilePublishSchema.safeParse({ body: minimal, governance: {} }).success,
    ).toBe(true);
  });

  it("requires the name, title and introduction in English", () => {
    const result = profilePublishSchema.safeParse({
      body: { name: { uk: "А" } },
      governance: {},
    });
    expect(paths(result)).toEqual([
      "body.name.en",
      "body.professionalTitle.en",
      "body.introduction.en",
    ]);
  });
});
