// The Profile editor's form model (story 13.1): lossless conversion, plain
// paragraphs, contacts, field mapping and the browser-side validation.
import type { ProfileSave } from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  groupProfileIssues,
  profileChangedText,
  profileFieldOfPath,
  profileFormsEqual,
  profileServerIssues,
  textParagraphs,
  toProfileForm,
  toProfilePayload,
  validateProfile,
} from "./profile-form";

const STORED: ProfileSave = {
  body: {
    name: { en: "Synthetic Owner", uk: "Синтетичний Власник" },
    professionalTitle: { en: "Synthetic Engineer" },
    introduction: { en: ["One.", "Two."] },
    email: "owner@example.org",
    githubUrl: "https://github.com/synthetic",
  },
  governance: {},
};

const loaded = { content: STORED, form: toProfileForm(STORED) };

describe("toProfileForm and toProfilePayload", () => {
  it("shows the stored values, paragraphs separated by a blank line", () => {
    expect(loaded.form).toMatchObject({
      "name-en": "Synthetic Owner",
      "professionalTitle-uk": "",
      "introduction-en": "One.\n\nTwo.",
      email: "owner@example.org",
      linkedinUrl: "",
    });
  });

  it("sends an unchanged form exactly as stored", () => {
    expect(toProfilePayload(loaded.form, loaded)).toEqual(STORED);
  });

  it("converts only the edited units", () => {
    const form = {
      ...loaded.form,
      "introduction-uk": "  Один.\nще рядок \n\n\n Два. ",
      linkedinUrl: " https://www.linkedin.com/in/x/ ",
      email: "  ",
    };
    expect(toProfilePayload(form, loaded)).toEqual({
      body: {
        ...STORED.body,
        introduction: { en: ["One.", "Two."], uk: ["Один. ще рядок", "Два."] },
        linkedinUrl: "https://www.linkedin.com/in/x/",
        email: undefined,
      },
      governance: {},
    });
  });

  it("splits paragraphs at blank lines only, never parsing markup", () => {
    expect(textParagraphs("<b>A</b>\n# B\n\n*C*")).toEqual([
      "<b>A</b> # B",
      "*C*",
    ]);
    expect(textParagraphs(" \n \n")).toEqual([]);
  });

  it("compares forms by value", () => {
    expect(profileFormsEqual(loaded.form, toProfileForm(STORED))).toBe(true);
    expect(
      profileFormsEqual(loaded.form, { ...loaded.form, "name-en": "X" }),
    ).toBe(false);
  });
});

describe("validation and field mapping", () => {
  it("names the field of each body path", () => {
    expect(profileFieldOfPath(["body", "name", "uk"])).toBe("name-uk");
    expect(profileFieldOfPath(["body", "introduction", "en", 1])).toBe(
      "introduction-en",
    );
    expect(profileFieldOfPath(["body", "githubUrl"])).toBe("githubUrl");
    expect(profileFieldOfPath(["governance"])).toBeNull();
  });

  it("refuses an invalid contact on its field, in the Owner's words", () => {
    const form = { ...loaded.form, githubUrl: "http://github.com/x" };
    const issues = validateProfile(form, toProfilePayload(form, loaded));
    expect(issues).toEqual([
      {
        field: "githubUrl",
        message:
          "Enter your GitHub profile link, starting with https://github.com/.",
      },
    ]);
  });

  it("maps a 422 to fields and groups them in form order", () => {
    const issues = profileServerIssues([
      { path: ["body", "email"], message: "x" },
      { path: ["body", "name", "en"], message: "x" },
    ]);
    expect([...groupProfileIssues(issues).byField.keys()]).toEqual([
      "name-en",
      "email",
    ]);
  });
});

describe("[Copy my changes]", () => {
  it("lists only the changed inputs, labelled", () => {
    const form = { ...loaded.form, "name-uk": "", email: "new@example.org" };
    expect(profileChangedText(form, loaded.form)).toBe(
      "Name, Ukrainian: (empty)\n\nEmail: new@example.org",
    );
  });
});
