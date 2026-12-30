// The Profile editor's form model (story 13.1): lossless conversion, plain
// paragraphs, contacts, field mapping and the browser-side validation.
import {
  CV_UNKNOWN_MESSAGE,
  ANONYMIZED_NAME_MESSAGE,
  FEATURED_NOT_PUBLISHED_MESSAGE,
  FEATURED_UNKNOWN_MESSAGE,
  type ProfileSave,
} from "@portfolio/contracts";
import { describe, expect, it } from "vitest";
import {
  ANONYMIZED_NAME_FIELD_MESSAGE,
  addEntry,
  addFeatured,
  addSkill,
  entryKey,
  entryOfField,
  FEATURED,
  FEATURED_NOT_PUBLISHED_FIELD_MESSAGE,
  FEATURED_UNKNOWN_FIELD_MESSAGE,
  featuredKey,
  mergeProfileAfterSave,
  moveEntry,
  profileEntrySummary,
  profileEntryTitle,
  profileFieldName,
  profilePublishMessage,
  removeEntry,
  removeFeatured,
  removeSkill,
  skillKey,
  skillOrderKey,
  groupProfileIssues,
  profileChangedText,
  profileFieldOfPath,
  profileFormsEqual,
  profileServerIssues,
  textParagraphs,
  toProfileForm,
  toProfilePayload,
  validateProfile,
  CV,
  resolveProfileField,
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
    expect(profileChangedText(form, loaded.form, String, String)).toBe(
      "Name, Ukrainian: (empty)\n\nEmail: new@example.org",
    );
  });
});

// ------------------------------------------------------------ story 13.3

const ID_A = "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b";
const ID_B = "1c6f9b63-8d2e-4a4f-8b2c-3d4e5f6a7b8c";
const ID_C = "2d7a0c74-9e3f-4b5a-9c3d-4e5f6a7b8c9d";

const doc = (text: string) => ({
  type: "doc" as const,
  content: [
    { type: "paragraph" as const, content: [{ type: "text" as const, text }] },
  ],
});

const entry = (id: string, title: string) => ({
  id,
  roleTitle: { en: title },
  period: { start: { year: 2020, month: 1 } },
  summary: { en: doc(`${title} summary`) },
  employerDisclosure: "named" as const,
  employerName: `${title} Works`,
});

const SECTIONS: ProfileSave = {
  body: {
    ...STORED.body,
    primaryExpertise: { en: "Synthetic systems" },
    experience: [entry(ID_A, "A"), entry(ID_B, "B"), entry(ID_C, "C")],
    skills: [
      {
        name: { en: "Languages" },
        skills: [{ en: "TypeScript" }, { en: "SQL", uk: "SQL" }],
      },
      { name: { en: "Practices" }, skills: [{ en: "Testing" }] },
    ],
    education: [
      {
        institution: { en: "Synthetic University" },
        qualification: { en: "BSc" },
      },
    ],
  },
  governance: {
    experience: {
      [ID_A]: { ndaSensitive: false },
      [ID_B]: { ndaSensitive: true },
      [ID_C]: { ndaSensitive: false },
    },
  },
};

const sections = { content: SECTIONS, form: toProfileForm(SECTIONS) };

describe("the sections (story 13.3)", () => {
  it("round-trips the stored sections exactly", () => {
    expect(toProfilePayload(sections.form, sections)).toEqual(SECTIONS);
    expect(profileFormsEqual(sections.form, toProfileForm(SECTIONS))).toBe(
      true,
    );
  });

  it("never sends or validates a Named entry's inactive descriptor, and keeps it for the session", () => {
    const at = (unit: string) => entryKey("experience", ID_A, unit);
    const tooLong = "D".repeat(161);
    const typed = {
      ...sections.form,
      [at("employerDisclosure")]: "anonymized",
      [at("employerDescriptor-en")]: tooLong,
    };
    // While Anonymized the descriptor is sent and refused on its field.
    expect(
      validateProfile(typed, toProfilePayload(typed, sections)).map(
        (issue) => issue.field,
      ),
    ).toEqual([at("employerDescriptor-en")]);

    // Switched back to Named: the form keeps it, the payload omits it, and
    // Save is not blocked.
    const named = { ...typed, [at("employerDisclosure")]: "named" };
    expect(named[at("employerDescriptor-en")]).toBe(tooLong);
    const payload = toProfilePayload(named, sections);
    expect(payload).toEqual(SECTIONS);
    expect(validateProfile(named, payload)).toEqual([]);
    expect(profileFormsEqual(named, sections.form)).toBe(true);

    // After that Save the typed descriptor is still in the form, unchanged.
    const stored = toProfileForm(payload);
    const merged = mergeProfileAfterSave(named, named, stored);
    expect(merged[at("employerDescriptor-en")]).toBe(tooLong);
    expect(profileFormsEqual(merged, stored)).toBe(true);
    const back = { ...merged, [at("employerDisclosure")]: "anonymized" };
    expect(
      toProfilePayload(back, { content: payload, form: stored }).body
        .experience![0]!.employerDescriptor,
    ).toEqual({ en: tooLong });

    // A stored Named entry's descriptor is dropped on the next Save.
    const legacy: ProfileSave = {
      ...SECTIONS,
      body: {
        ...SECTIONS.body,
        experience: [
          { ...entry(ID_A, "A"), employerDescriptor: { en: "Old" } },
          entry(ID_B, "B"),
          entry(ID_C, "C"),
        ],
      },
    };
    const loaded = { content: legacy, form: toProfileForm(legacy) };
    expect(
      toProfilePayload(loaded.form, loaded).body.experience![0],
    ).not.toHaveProperty("employerDescriptor");
  });

  it("keeps each flag on its entry through an edit, a reorder and a delete", () => {
    let form = sections.form;
    form = { ...form, [entryKey("experience", ID_C, "roleTitle-en")]: "C2" };
    form = moveEntry(form, "experience", 2, 0); // C first
    form = removeEntry(form, "experience", ID_A);
    const payload = toProfilePayload(form, sections);
    expect(payload.body.experience?.map((e) => e.id)).toEqual([ID_C, ID_B]);
    expect(payload.body.experience?.[0]?.roleTitle).toEqual({ en: "C2" });
    expect(payload.governance).toEqual({
      experience: {
        [ID_C]: { ndaSensitive: false },
        [ID_B]: { ndaSensitive: true },
      },
    });
    // The removed entry's inputs are gone with it.
    expect(Object.keys(form).some((key) => key.includes(ID_A))).toBe(false);
  });

  it("adds an entry with a fresh UUID and its own cleared flag", () => {
    const form = addEntry(EMPTY_FORM(), "experience");
    const payload = toProfilePayload(form, {
      content: STORED,
      form: toProfileForm(STORED),
    });
    const [added] = payload.body.experience ?? [];
    expect(added?.id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(payload.governance).toEqual({
      experience: { [added!.id]: { ndaSensitive: false } },
    });
    expect(validateProfile(form, payload)).toEqual([]);
  });

  it("removing the last entry sends {} governance", () => {
    let form = sections.form;
    for (const id of [ID_A, ID_B, ID_C])
      form = removeEntry(form, "experience", id);
    const payload = toProfilePayload(form, sections);
    expect(payload.body.experience).toEqual([]);
    expect(payload.governance).toEqual({});
  });

  it("reorders, adds and removes skills and groups in the Owner's order", () => {
    let form = moveEntry(sections.form, "skills", 1, 0);
    form = moveEntry(form, skillOrderKey("g0"), 1, 0);
    form = addSkill(form, "g1", "x1");
    form = { ...form, [skillKey("g1", "x1", "en")]: " Go " };
    form = removeSkill(form, "g0", "s0");
    expect(toProfilePayload(form, sections).body.skills).toEqual([
      { name: { en: "Practices" }, skills: [{ en: "Testing" }, { en: "Go" }] },
      { name: { en: "Languages" }, skills: [{ en: "SQL", uk: "SQL" }] },
    ]);
  });

  it("compares Skills and Education by content, not by form-local ids", () => {
    const reordered = moveEntry(
      moveEntry(sections.form, "skills", 1, 0),
      "skills",
      1,
      0,
    );
    expect(profileFormsEqual(reordered, sections.form)).toBe(true);
    const moved = moveEntry(sections.form, "skills", 1, 0);
    expect(profileFormsEqual(moved, sections.form)).toBe(false);
    // A saved reorder reloads with positional ids and equal content.
    const stored = toProfileForm(toProfilePayload(moved, sections));
    expect(profileFormsEqual(moved, stored)).toBe(true);
  });

  it("adds and edits Education with an optional period", () => {
    let form = addEntry(sections.form, "education", "x2");
    form = {
      ...form,
      [entryKey("education", "x2", "institution-en")]: "Second",
      [entryKey("education", "x2", "qualification-uk")]: "Магістр",
      [entryKey("education", "x2", "periodStart")]: { year: 2015, month: 9 },
      [entryKey("education", "x2", "periodOngoing")]: true,
    };
    expect(toProfilePayload(form, sections).body.education?.[1]).toEqual({
      institution: { en: "Second" },
      qualification: { uk: "Магістр" },
      period: { start: { year: 2015, month: 9 } },
    });
  });

  it("maps positional paths to the entry's input in the form", () => {
    const form = moveEntry(sections.form, "experience", 2, 0); // C, A, B
    const issues = profileServerIssues([
      {
        path: ["body", "experience", 0, "summary", "uk"],
        message: ANONYMIZED_NAME_MESSAGE,
      },
      { path: ["body", "skills", 1, "skills", 0, "en"], message: "x" },
      { path: ["body", "education", 0, "period"], message: "x" },
      { path: ["governance", "experience", ID_B], message: "x" },
      { path: ["body", "experience", 9, "roleTitle", "en"], message: "x" },
    ]);
    const grouped = groupProfileIssues(issues, form);
    expect([...grouped.byField.keys()]).toEqual([
      entryKey("experience", ID_C, "summary-uk"),
      entryKey("experience", ID_B, "ndaSensitive"),
      skillKey("g1", "s0", "en"),
      entryKey("education", "e0", "periodStart"),
    ]);
    // An entry the form no longer has: shown for the whole form.
    expect(grouped.general).toHaveLength(1);
    // The D5 message never names the employer.
    expect(
      grouped.byField.get(entryKey("experience", ID_C, "summary-uk")),
    ).toBe(ANONYMIZED_NAME_FIELD_MESSAGE);
  });

  it("names an entry's field by position and English title", () => {
    expect(
      profileFieldName(
        entryKey("experience", ID_B, "summary-uk"),
        sections.form,
      ),
    ).toBe("Experience 2 (B): Summary, Ukrainian");
    expect(profileFieldName(skillKey("g0", "s1", "en"), sections.form)).toBe(
      "Skills group 1 (Languages): Skill 2, English",
    );
    expect(
      profileFieldName(
        entryKey("education", "e0", "periodStart"),
        sections.form,
      ),
    ).toBe("Education 1 (Synthetic University): Start date");
  });

  it("orders an entry's errors as the editor renders its fields", () => {
    const at = (unit: string) => entryKey("experience", ID_A, unit);
    const issues = [
      "ndaSensitive",
      "summary-en",
      "employerDescriptor-uk",
      "employerName",
      "employerDisclosure",
      "periodEnd",
      "periodStart",
      "roleTitle-uk",
      "roleTitle-en",
    ].map((unit) => ({ field: at(unit), message: "x" }));
    const form = {
      ...sections.form,
      [at("employerDescriptor-uk")]: "",
    };
    expect([...groupProfileIssues(issues, form).byField.keys()]).toEqual(
      [
        "roleTitle-en",
        "roleTitle-uk",
        "periodStart",
        "periodEnd",
        "employerDisclosure",
        "employerName",
        "employerDescriptor-uk",
        "summary-en",
        "ndaSensitive",
      ].map(at),
    );
    const edu = (unit: string) => entryKey("education", "e0", unit);
    const eduIssues = ["periodStart", "qualification-en", "institution-uk"].map(
      (unit) => ({ field: edu(unit), message: "x" }),
    );
    expect([
      ...groupProfileIssues(eduIssues, sections.form).byField.keys(),
    ]).toEqual(["institution-uk", "qualification-en", "periodStart"].map(edu));
  });

  it("never names an Anonymized employer in the error summary (D5)", () => {
    const anon = (unit: string) => entryKey("experience", ID_A, unit);
    const form = {
      ...sections.form,
      [anon("employerDisclosure")]: "anonymized",
      [anon("employerName")]: "Quillfeather Analytics",
      [anon("roleTitle-en")]: "Lead at QUILLFEATHER  analytics",
      [entryKey("skills", "g0", "name-en")]:
        "Ｑｕｉｌｌｆｅａｔｈｅｒ Analytics tools",
      [entryKey("education", "e0", "institution-en")]:
        "Quillfeather Analytics Academy",
    };
    const fields = [
      anon("roleTitle-en"),
      anon("summary-uk"),
      entryKey("skills", "g0", "name-en"),
      skillKey("g0", "s1", "en"),
      entryKey("education", "e0", "institution-en"),
    ];
    const names = fields.map((field) => profileFieldName(field, form));
    expect(names).toEqual([
      "Experience 1: Role title, English",
      "Experience 1: Summary, Ukrainian",
      "Skills group 1: Group name, English",
      "Skills group 1: Skill 2, English",
      "Education 1: Institution, English",
    ]);
    for (const name of names)
      expect(name.toLowerCase()).not.toContain("quillfeather");
    // Another entry's title is still shown.
    expect(
      profileFieldName(entryKey("experience", ID_B, "summary-en"), form),
    ).toBe("Experience 2 (B): Summary, English");
  });

  it("keeps an in-flight edit of a section after a Save, and takes the stored one otherwise", () => {
    const sent = moveEntry(sections.form, "skills", 1, 0);
    const stored = toProfileForm(toProfilePayload(sent, sections));
    expect(
      profileFormsEqual(mergeProfileAfterSave(sent, sent, stored), stored),
    ).toBe(true);
    const typed = {
      ...sent,
      [entryKey("skills", "g1", "name-uk")]: "Практики",
    };
    const merged = mergeProfileAfterSave(typed, sent, stored);
    expect(merged[entryKey("skills", "g1", "name-uk")]).toBe("Практики");
    expect(profileFormsEqual(merged, stored)).toBe(false);
  });

  it("copies a changed section in full", () => {
    const form = {
      ...sections.form,
      [entryKey("experience", ID_A, "roleTitle-uk")]: "А",
    };
    const text = profileChangedText(form, sections.form, String, String);
    expect(text).toContain("Experience 1 (A)");
    expect(text).toContain("Role title УКР: А");
    expect(text).not.toContain("Skills group");
  });

  it("refuses a primary expertise over 160 characters on its field", () => {
    const form = { ...loaded.form, "primaryExpertise-en": "x".repeat(161) };
    expect(validateProfile(form, toProfilePayload(form, loaded))).toEqual([
      { field: "primaryExpertise-en", message: "Use at most 160 characters." },
    ]);
  });

  it("words the D5 refusal at Publish without the name", () => {
    expect(profilePublishMessage(ANONYMIZED_NAME_MESSAGE)).toBe(
      ANONYMIZED_NAME_FIELD_MESSAGE,
    );
  });
});

function EMPTY_FORM() {
  return toProfileForm(STORED);
}

describe("collapsed cards (refinement 2026-12-20)", () => {
  it("titles and summarizes each entry, naming what is missing", () => {
    let form = toProfileForm({ body: {}, governance: {} });
    form = addEntry(form, "experience", "x");
    form = addEntry(form, "skills", "g");
    form = addEntry(form, "education", "e");
    expect(profileEntryTitle(form, "experience", "x")).toBe("Untitled role");
    expect(profileEntrySummary(form, "experience", "x")).toBe(
      "No employer · No dates",
    );
    expect(profileEntryTitle(form, "skills", "g")).toBe("Untitled group");
    expect(profileEntrySummary(form, "skills", "g")).toBe("No skills");
    expect(profileEntryTitle(form, "education", "e")).toBe(
      "Untitled institution",
    );
    expect(profileEntrySummary(form, "education", "e")).toBe(
      "No qualification · No dates",
    );

    const at = (unit: string) => entryKey("experience", "x", unit);
    form = {
      ...form,
      [at("roleTitle-uk")]: "Синтетична роль",
      [at("employerDisclosure")]: "named",
      [at("employerName")]: "Synthetic Employer",
      [at("periodStart")]: { year: 2021, month: 3 },
      [at("periodOngoing")]: true,
    };
    // English is preferred; Ukrainian stands in while English is empty.
    expect(profileEntryTitle(form, "experience", "x")).toBe("Синтетична роль");
    expect(profileEntrySummary(form, "experience", "x")).toBe(
      "Synthetic Employer · Mar 2021 – Ongoing",
    );
    // Anonymized: the neutral descriptor, as the public site names it.
    form = {
      ...form,
      [at("roleTitle-en")]: "Synthetic Role",
      [at("employerDisclosure")]: "anonymized",
      [at("employerDescriptor-en")]: "A synthetic company",
      [at("periodOngoing")]: false,
      [at("periodEnd")]: { year: 2023, month: 11 },
    };
    expect(profileEntryTitle(form, "experience", "x")).toBe("Synthetic Role");
    expect(profileEntrySummary(form, "experience", "x")).toBe(
      "A synthetic company · Mar 2021 – Nov 2023",
    );
    form = addSkill(addSkill(form, "g", "s1"), "g", "s2");
    expect(profileEntrySummary(form, "skills", "g")).toBe("2 skills");
    expect(entryOfField(skillKey("g", "s1", "uk"))).toEqual({
      collection: "skills",
      id: "g",
    });
    expect(entryOfField("name-en")).toBeNull();
  });
});

// ------------------------------------------------------------ story 14.3

describe("the featured Projects", () => {
  const withFeatured = (...ids: string[]) => {
    const content: ProfileSave = {
      ...STORED,
      body: { ...STORED.body, featuredProjects: ids },
    };
    return { content, form: toProfileForm(content) };
  };
  const stored = withFeatured("41", "42", "43");
  const payloadOf = (form: typeof stored.form, from = stored) =>
    toProfilePayload(form, from).body.featuredProjects;

  it("are sent as loaded while unchanged, and in the new order once moved", () => {
    expect(toProfilePayload(stored.form, stored)).toEqual(stored.content);
    const moved = moveEntry(stored.form, FEATURED, 2, 0);
    expect(payloadOf(moved)).toEqual(["43", "41", "42"]);
    expect(profileFormsEqual(moved, stored.form)).toBe(false);
    // Moved back, nothing is unsaved.
    expect(
      profileFormsEqual(moveEntry(moved, FEATURED, 0, 2), stored.form),
    ).toBe(true);
  });

  it("are added last, once, and removed by id", () => {
    const none = { content: STORED, form: toProfileForm(STORED) };
    const added = addFeatured(addFeatured(none.form, "7"), "9");
    expect(toProfilePayload(added, none).body.featuredProjects).toEqual([
      "7",
      "9",
    ]);
    expect(addFeatured(added, "7")).toBe(added);
    expect(payloadOf(removeFeatured(stored.form, "42"))).toEqual(["41", "43"]);
  });

  it("leave no key once the last is removed, although one was stored", () => {
    const one = withFeatured("41");
    const payload = toProfilePayload(removeFeatured(one.form, "41"), one);
    expect(payload.body).not.toHaveProperty("featuredProjects");
    expect(validateProfile(one.form, payload)).toEqual([]);
    // Nor in a Profile that never had one.
    expect(toProfilePayload(loaded.form, loaded).body).not.toHaveProperty(
      "featuredProjects",
    );
  });

  it("map an issue by position to its Project's row, which it follows", () => {
    const issues = profileServerIssues([
      {
        path: ["body", "featuredProjects", 1],
        message: FEATURED_UNKNOWN_MESSAGE,
      },
    ]);
    const errors = groupProfileIssues(issues, stored.form);
    expect([...errors.byField]).toEqual([
      [featuredKey("42"), FEATURED_UNKNOWN_FIELD_MESSAGE],
    ]);
    // Grouped again on an edited form, as the editor does on every change:
    // moved, the error stays on its Project; removed, it goes with it.
    const again = [...errors.byField].map(([field, message]) => ({
      field,
      message,
    }));
    const moved = moveEntry(stored.form, FEATURED, 1, 0);
    expect([...groupProfileIssues(again, moved).byField.keys()]).toEqual([
      featuredKey("42"),
    ]);
    expect(profileFieldName(featuredKey("42"), moved)).toBe(
      "Featured project 1",
    );
    expect(
      groupProfileIssues(again, removeFeatured(stored.form, "42")),
    ).toEqual({ byField: new Map(), general: [] });
  });

  it("word the publish refusal and the limit for the Owner", () => {
    expect(profilePublishMessage(FEATURED_NOT_PUBLISHED_MESSAGE)).toBe(
      FEATURED_NOT_PUBLISHED_FIELD_MESSAGE,
    );
    const four = addFeatured(stored.form, "44");
    expect(validateProfile(four, toProfilePayload(four, stored))).toEqual([
      { field: FEATURED, message: "Feature at most 3 projects." },
    ]);
  });

  it("are taken whole after a Save: the stored list, or an edit made meanwhile", () => {
    const sent = moveEntry(stored.form, FEATURED, 0, 1);
    const answer = withFeatured("42", "41", "43");
    expect(
      profileFormsEqual(
        mergeProfileAfterSave(sent, sent, answer.form),
        answer.form,
      ),
    ).toBe(true);
    const typed = removeFeatured(sent, "43");
    expect(mergeProfileAfterSave(typed, sent, answer.form)[FEATURED]).toEqual([
      "42",
      "41",
    ]);
  });

  it("are copied by name, in order, only when they changed", () => {
    const names: Record<string, string> = { "41": "Alpha", "42": "Beta" };
    const name = (id: string) => names[id] ?? "?";
    expect(profileChangedText(stored.form, stored.form, name, String)).toBe("");
    const form = removeFeatured(moveEntry(stored.form, FEATURED, 1, 0), "43");
    expect(profileChangedText(form, stored.form, name, String)).toBe(
      "Featured projects:\n1. Beta\n2. Alpha",
    );
    const none = removeFeatured(removeFeatured(form, "41"), "42");
    expect(profileChangedText(none, stored.form, name, String)).toBe(
      "Featured projects: (empty)",
    );
  });
});

describe("the CV (story 20.3)", () => {
  const [first, second] = ["a".repeat(64), "b".repeat(64)];
  const withCv: ProfileSave = {
    ...STORED,
    body: { ...STORED.body, cv: { sha256: first } },
  };
  const stored = { content: withCv, form: toProfileForm(withCv) };

  it("is one value of the form: its hash, or none", () => {
    expect(loaded.form[CV]).toBe("");
    expect(stored.form[CV]).toBe(first);
    expect(toProfilePayload(stored.form, stored)).toEqual(withCv);

    const added = { ...loaded.form, [CV]: second };
    expect(profileFormsEqual(added, loaded.form)).toBe(false);
    expect(toProfilePayload(added, loaded).body.cv).toEqual({ sha256: second });

    const removed = toProfilePayload({ ...stored.form, [CV]: "" }, stored);
    expect(removed.body).not.toHaveProperty("cv");
  });

  it("keeps a file chosen while a Save was running", () => {
    const sent = { ...stored.form, [CV]: second };
    const answer = { ...stored.form, [CV]: second };
    expect(mergeProfileAfterSave(sent, sent, answer)[CV]).toBe(second);
    const newer = { ...sent, [CV]: "c".repeat(64) };
    expect(mergeProfileAfterSave(newer, sent, answer)[CV]).toBe(newer[CV]);
  });

  it("has its refusal on its field, in words", () => {
    expect(
      profileServerIssues([
        { path: ["body", "cv"], message: CV_UNKNOWN_MESSAGE },
      ]),
    ).toEqual([{ field: CV, message: CV_UNKNOWN_MESSAGE }]);
    expect(profileFieldName(CV, stored.form)).toBe("CV");
    expect(resolveProfileField(CV, stored.form)).toBe(CV);
  });

  it("is copied by its file's name", () => {
    const name = (hash: string) => (hash === second ? "New.pdf" : "?");
    const changed = { ...stored.form, [CV]: second };
    expect(profileChangedText(changed, stored.form, String, name)).toBe(
      "CV: New.pdf",
    );
    const none = { ...stored.form, [CV]: "" };
    expect(profileChangedText(none, stored.form, String, name)).toBe(
      "CV: (empty)",
    );
  });
});
