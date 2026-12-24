import { describe, expect, it } from "vitest";
import {
  contactProfileText,
  isContactEmail,
  isContactProfileUrl,
  mailtoHref,
  PROFILE_LIMITS,
  PROFILE_OWNER_ONLY_KEYS,
  profileAvailableLocales,
  profileBodySchema,
  profileMissingTier1,
  profilePublishSchema,
  profileSaveSchema,
  ANONYMIZED_NAME_MESSAGE,
  type ExperienceEntry,
  type ProfileBody,
  type ProfileSave,
} from "./profile.js";
import { LOCALES } from "./locale.js";
import { richTextHasText, type RichText } from "./rich-text.js";
import { hasVisibleText } from "./text.js";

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
    ["an unknown body key", { ...COMPLETE, readout: [] }, ""],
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

// ------------------------------------------------------------ story 13.3

const ID_A = "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b";
const ID_B = "1c6f9b63-8d2e-4a4f-8b2c-3d4e5f6a7b8c";
/** A synthetic Anonymized employer name (a sentinel, never real). */
const SENTINEL = "Quillfeather Analytics";

const doc = (...texts: string[]): RichText => ({
  type: "doc",
  content: texts.map((text) => ({
    type: "paragraph",
    content: [{ type: "text", text }],
  })),
});

const named = (id = ID_A): ExperienceEntry => ({
  id,
  roleTitle: { en: "Synthetic Lead", uk: "Синтетичний лідер" },
  period: { start: { year: 2022, month: 3 } },
  summary: { en: doc("Led a synthetic team."), uk: doc("Керував командою.") },
  employerDisclosure: "named",
  employerName: "Synthetic Works",
});

const anonymized = (id = ID_B): ExperienceEntry => ({
  id,
  roleTitle: { en: "Synthetic Engineer", uk: "Синтетичний інженер" },
  period: {
    start: { year: 2019, month: 1 },
    end: { year: 2022, month: 2 },
  },
  summary: { en: doc("Built synthetic tools."), uk: doc("Будував.") },
  employerDisclosure: "anonymized",
  employerName: SENTINEL,
  employerDescriptor: {
    en: "A synthetic analytics company",
    uk: "Синтетична аналітична компанія",
  },
});

const FULL: ProfileBody = {
  ...COMPLETE,
  primaryExpertise: { en: "Synthetic systems", uk: "Синтетичні системи" },
  experience: [named(), anonymized()],
  skills: [
    {
      name: { en: "Languages", uk: "Мови" },
      skills: [
        { en: "TypeScript", uk: "TypeScript" },
        { en: "SQL", uk: "SQL" },
      ],
    },
  ],
  education: [
    {
      institution: {
        en: "Synthetic University",
        uk: "Синтетичний університет",
      },
      qualification: { en: "BSc", uk: "Бакалавр" },
      period: {
        start: { year: 2010, month: 9 },
        end: { year: 2014, month: 6 },
      },
    },
  ],
};

const flags = (...ids: string[]) => ({
  experience: Object.fromEntries(
    ids.map((id) => [id, { ndaSensitive: false }]),
  ),
});

const FULL_SAVE: ProfileSave = { body: FULL, governance: flags(ID_A, ID_B) };

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("Experience, Skills and Education (story 13.3)", () => {
  it("saves and publishes a full Profile", () => {
    expect(paths(profileSaveSchema.safeParse(FULL_SAVE))).toEqual([]);
    expect(paths(profilePublishSchema.safeParse(FULL_SAVE))).toEqual([]);
  });

  it("keeps an old body (no new keys) valid", () => {
    expect(
      profilePublishSchema.safeParse({ body: COMPLETE, governance: {} })
        .success,
    ).toBe(true);
    expect(
      profileSaveSchema.safeParse({
        body: { ...COMPLETE, experience: [], skills: [], education: [] },
        governance: { experience: {} },
      }).success,
    ).toBe(true);
  });

  it("saves an incomplete entry: only its id is required", () => {
    const save = {
      body: {
        experience: [{ id: ID_A }],
        skills: [{ skills: [] }],
        education: [{}],
      },
      governance: flags(ID_A),
    };
    expect(paths(profileSaveSchema.safeParse(save))).toEqual([]);
  });

  it.each<[string, (save: ProfileSave) => void, string]>([
    [
      "a duplicate entry id",
      (save) => {
        save.body.experience![1]!.id = ID_A;
        save.governance = flags(ID_A);
      },
      "body.experience.1.id",
    ],
    [
      "an entry without a flag",
      (save) => {
        save.governance = flags(ID_A);
      },
      `governance.experience.${ID_B}`,
    ],
    [
      "a flag without an entry",
      (save) => {
        save.body.experience = [named()];
      },
      `governance.experience.${ID_B}`,
    ],
    [
      "flags without any entries",
      (save) => {
        delete save.body.experience;
      },
      `governance.experience.${ID_A}`,
    ],
    [
      "entries with governance {}",
      (save) => {
        save.governance = {};
      },
      `governance.experience.${ID_A}`,
    ],
  ])("refuses %s at the save tier (the bijection)", (_name, edit, path) => {
    const save = clone(FULL_SAVE);
    edit(save);
    expect(paths(profileSaveSchema.safeParse(save))).toContain(path);
  });

  it.each<[string, unknown]>([
    ["a non-UUID id", { experience: [{ id: "entry-1" }] }],
    ["an uppercase id", { experience: [{ id: ID_A.toUpperCase() }] }],
    [
      "an unknown disclosure",
      { experience: [{ id: ID_A, employerDisclosure: "hidden" }] },
    ],
    ["an unknown entry key", { experience: [{ id: ID_A, rating: 5 }] }],
    [
      "a localized employer name",
      { experience: [{ id: ID_A, employerName: { en: "X" } }] },
    ],
    ["a padded skill", { skills: [{ skills: [{ en: " SQL" }] }] }],
    ["a nested category", { skills: [{ skills: [], groups: [] }] }],
    ["a long primary expertise", { primaryExpertise: { en: "x".repeat(161) } }],
    [
      "too many entries",
      { experience: Array.from({ length: 21 }, () => ({ id: ID_A })) },
    ],
    [
      "too many groups",
      { skills: Array.from({ length: 13 }, () => ({ skills: [] })) },
    ],
    [
      "too many skills",
      { skills: [{ skills: Array.from({ length: 31 }, () => ({ en: "S" })) }] },
    ],
    [
      "too many Education entries",
      { education: Array.from({ length: 11 }, () => ({})) },
    ],
  ])("refuses %s in the body", (_name, body) => {
    expect(profileBodySchema.safeParse(body).success).toBe(false);
  });

  it("refuses a flag that is not exactly { ndaSensitive: boolean }", () => {
    for (const flag of [
      {},
      { ndaSensitive: "no" },
      { ndaSensitive: false, x: 1 },
    ]) {
      expect(
        profileSaveSchema.safeParse({
          body: { experience: [{ id: ID_A }] },
          governance: { experience: { [ID_A]: flag } },
        }).success,
      ).toBe(false);
    }
  });

  it.each<[string, (body: ProfileBody) => void, string]>([
    [
      "a role title",
      (b) => delete b.experience![0]!.roleTitle,
      "body.experience.0.roleTitle.en",
    ],
    [
      "a period",
      (b) => delete b.experience![0]!.period,
      "body.experience.0.period",
    ],
    [
      "a summary",
      (b) => delete b.experience![0]!.summary,
      "body.experience.0.summary.en",
    ],
    [
      "an Employer Disclosure",
      (b) => delete b.experience![0]!.employerDisclosure,
      "body.experience.0.employerDisclosure",
    ],
    [
      "a Named entry's employer name",
      (b) => delete b.experience![0]!.employerName,
      "body.experience.0.employerName",
    ],
    [
      "an Anonymized entry's English descriptor",
      (b) => {
        b.experience![1]!.employerDescriptor = { uk: "Опис" };
      },
      "body.experience.1.employerDescriptor.en",
    ],
    ["a group name", (b) => delete b.skills![0]!.name, "body.skills.0.name.en"],
    [
      "a skill in English",
      (b) => {
        b.skills![0]!.skills[1] = { uk: "SQL" };
      },
      "body.skills.0.skills.1.en",
    ],
    [
      "a group's skills",
      (b) => {
        b.skills![0]!.skills = [];
      },
      "body.skills.0.skills",
    ],
    [
      "an institution",
      (b) => delete b.education![0]!.institution,
      "body.education.0.institution.en",
    ],
    [
      "a qualification",
      (b) => {
        b.education![0]!.qualification = { uk: "Бакалавр" };
      },
      "body.education.0.qualification.en",
    ],
  ])("requires %s for Publish", (_name, edit, path) => {
    const save = clone(FULL_SAVE);
    edit(save.body);
    expect(profileSaveSchema.safeParse(save).success).toBe(true);
    expect(paths(profilePublishSchema.safeParse(save))).toContain(path);
  });

  it("publishes without primary expertise, an Education period or any entries (D2, D3)", () => {
    const save = clone(FULL_SAVE);
    delete save.body.primaryExpertise;
    delete save.body.education![0]!.period;
    expect(paths(profilePublishSchema.safeParse(save))).toEqual([]);
    expect(
      profilePublishSchema.safeParse({
        body: { ...COMPLETE, experience: [], skills: [], education: [] },
        governance: {},
      }).success,
    ).toBe(true);
  });

  it("refuses a period that ends before it starts", () => {
    const save = clone(FULL_SAVE);
    save.body.experience![1]!.period = {
      start: { year: 2020, month: 5 },
      end: { year: 2020, month: 4 },
    };
    save.body.education![0]!.period = {
      start: { year: 2014, month: 1 },
      end: { year: 2013, month: 1 },
    };
    expect(paths(profilePublishSchema.safeParse(save))).toEqual([
      "body.experience.1.period",
      "body.education.0.period",
    ]);
  });

  it("does not require an Anonymized entry's name, nor a Named entry's descriptor", () => {
    const save = clone(FULL_SAVE);
    delete save.body.experience![1]!.employerName;
    expect(paths(profilePublishSchema.safeParse(save))).toEqual([]);
  });
});

describe("Tier-1 availability of the new sections (AD-6)", () => {
  it("is bilingual when every English Tier-1 value has Ukrainian text", () => {
    expect(profileAvailableLocales(FULL)).toEqual(["en", "uk"]);
  });

  it.each<[string, (body: ProfileBody) => void]>([
    ["primary expertise", (b) => (b.primaryExpertise = { en: "X" })],
    ["a role title", (b) => (b.experience![0]!.roleTitle = { en: "X" })],
    ["a summary", (b) => (b.experience![0]!.summary = { en: doc("X") })],
    [
      "a blank Ukrainian summary",
      (b) => (b.experience![0]!.summary = { en: doc("X"), uk: doc(" ") }),
    ],
    [
      "an Anonymized descriptor",
      (b) => (b.experience![1]!.employerDescriptor = { en: "X" }),
    ],
    ["a group name", (b) => (b.skills![0]!.name = { en: "X" })],
    ["one skill", (b) => (b.skills![0]!.skills[0] = { en: "Go" })],
    ["an institution", (b) => (b.education![0]!.institution = { en: "X" })],
    ["a qualification", (b) => (b.education![0]!.qualification = { en: "X" })],
  ])("is English only when %s has no Ukrainian text", (_name, edit) => {
    const body = clone(FULL);
    edit(body);
    expect(profileAvailableLocales(body)).toEqual(["en"]);
  });

  it("ignores a Named entry's descriptor and values absent in English", () => {
    const body = clone(FULL);
    body.experience![0]!.employerDescriptor = { en: "Not shown" };
    body.skills![0]!.skills.push({ uk: "Лише українською" });
    expect(profileAvailableLocales(body)).toEqual(["en", "uk"]);
  });

  it("is available with zero entries, groups and Education entries", () => {
    expect(
      profileAvailableLocales({
        ...COMPLETE,
        experience: [],
        skills: [],
        education: [],
      }),
    ).toEqual(["en", "uk"]);
  });
});

describe("profileMissingTier1 (story 18.2)", () => {
  it("names nothing for a complete Profile", () => {
    expect(profileMissingTier1(FULL, "uk")).toEqual([]);
  });

  it("names every value without Ukrainian text by its path", () => {
    const body = clone(FULL);
    body.name = { en: "X" };
    body.introduction = { en: ["X"], uk: ["Так", " "] };
    body.primaryExpertise = { en: "X", uk: " " };
    body.experience![0]!.summary = { en: doc("X"), uk: doc("") };
    body.experience![1]!.employerDescriptor = { en: "X" };
    body.skills![0]!.name = { en: "X" };
    body.skills![0]!.skills[1] = { en: "SQL" };
    body.education![0]!.qualification = { en: "X" };
    expect(profileMissingTier1(body, "uk")).toEqual([
      ["name"],
      ["introduction"],
      ["primaryExpertise"],
      ["experience", 0, "summary"],
      ["experience", 1, "employerDescriptor"],
      ["skills", 0, "name"],
      ["skills", 0, "skills", 1],
      ["education", 0, "qualification"],
    ]);
  });

  it("ignores a value empty in both languages, and a Named descriptor", () => {
    const body = clone(FULL);
    delete body.primaryExpertise;
    body.experience![0]!.employerDescriptor = { en: "Not shown" };
    expect(profileMissingTier1(body, "uk")).toEqual([]);
    expect(profileMissingTier1({}, "uk")).toEqual([
      ["name"],
      ["professionalTitle"],
      ["introduction"],
    ]);
  });

  type Text = string | RichText | string[];
  type Texts = Partial<Record<"en" | "uk", Text>>;

  /** The availability rule as it stood before story 18.2, copied. */
  function availableBefore(body: ProfileBody) {
    const has = (map: Texts | undefined, locale: "en" | "uk") => {
      const value = map?.[locale];
      if (value === undefined) return false;
      if (Array.isArray(value))
        return value.length > 0 && value.every(hasVisibleText);
      return typeof value === "string"
        ? hasVisibleText(value)
        : richTextHasText(value);
    };
    const values: (Texts | undefined)[] = [
      body.primaryExpertise,
      ...(body.experience ?? []).flatMap((entry) => [
        entry.roleTitle,
        entry.summary,
        entry.employerDisclosure === "anonymized"
          ? entry.employerDescriptor
          : undefined,
      ]),
      ...(body.skills ?? []).flatMap((group) => [group.name, ...group.skills]),
      ...(body.education ?? []).flatMap((entry) => [
        entry.institution,
        entry.qualification,
      ]),
    ];
    return LOCALES.filter(
      (locale) =>
        [body.name, body.professionalTitle, body.introduction].every((map) =>
          has(map, locale),
        ) &&
        (locale === "en" ||
          values.every((map) => !has(map, "en") || has(map, locale))),
    );
  }

  /** `base`-4 digit `index` of `code` as a text's present Locales. */
  const texts = (code: number, index: number, value: Text): Texts => {
    const state = Math.floor(code / 4 ** index) % 4;
    return {
      ...(state === 1 || state === 3 ? { en: value } : {}),
      ...(state === 2 || state === 3 ? { uk: value } : {}),
    };
  };

  const differs = (body: ProfileBody) => {
    const now = profileAvailableLocales(body);
    return (
      now.join() !== availableBefore(body).join() ||
      now.includes("uk") !== (profileMissingTier1(body, "uk").length === 0)
    );
  };

  // The identity texts and the other values are independent parts of the
  // rule: each part in every combination, the other in its extremes.
  it("leaves availability as it was for every combination of present and missing texts", () => {
    const summary = doc("T");
    const identity = (code: number) => ({
      name: texts(code, 0, "T"),
      professionalTitle: texts(code, 1, "T"),
      introduction: texts(code, 2, ["T"]),
    });
    const rest = (code: number, disclosure: "named" | "anonymized") => ({
      primaryExpertise: texts(code, 0, "T"),
      experience: [
        {
          id: "00000000-0000-4000-8000-000000000001",
          employerDisclosure: disclosure,
          roleTitle: texts(code, 1, "T"),
          summary: texts(code, 2, summary),
          employerDescriptor: texts(code, 3, "T"),
        },
      ],
      skills: [{ name: texts(code, 4, "T"), skills: [texts(code, 5, "T")] }],
      education: [
        {
          institution: texts(code, 6, "T"),
          qualification: texts(code, 7, "T"),
        },
      ],
    });
    const different: string[] = [];
    const compare = (body: unknown) => {
      if (differs(body as ProfileBody)) different.push(JSON.stringify(body));
    };
    const all = 4 ** 8;
    for (const disclosure of ["named", "anonymized"] as const) {
      for (let code = 0; code < all; code += 1) {
        compare({ ...identity(4 ** 3 - 1), ...rest(code, disclosure) });
      }
      for (let code = 0; code < 4 ** 3; code += 1) {
        // Nothing, English only everywhere, and both everywhere.
        for (const others of [0, (all - 1) / 3, all - 1]) {
          compare({ ...identity(code), ...rest(others, disclosure) });
        }
      }
    }
    expect(different).toEqual([]);
  });
});

describe("the Anonymized-name Publish check (D5)", () => {
  const leakPaths = (save: ProfileSave) => {
    const result = profilePublishSchema.safeParse(save);
    const issues = result.error?.issues ?? [];
    for (const issue of issues) {
      // No issue carries the name: not its message, not its path.
      expect(JSON.stringify(issue).toLowerCase()).not.toContain("quillfeather");
    }
    return issues
      .filter((issue) => issue.message === ANONYMIZED_NAME_MESSAGE)
      .map((issue) => issue.path.join("."));
  };

  it.each<[string, (body: ProfileBody) => void, string]>([
    [
      "a summary",
      (b) =>
        (b.experience![0]!.summary!.en = doc(
          "Worked with Quillfeather Analytics.",
        )),
      "body.experience.0.summary.en",
    ],
    [
      "a summary split across marks",
      (b) =>
        (b.experience![0]!.summary!.uk = {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Для Quill" },
                { type: "text", text: "feather", marks: [{ type: "bold" }] },
                {
                  type: "text",
                  text: " Analytics",
                  marks: [{ type: "italic" }],
                },
              ],
            },
          ],
        }),
      "body.experience.0.summary.uk",
    ],
    [
      "a list item inside a summary",
      (b) =>
        (b.experience![0]!.summary!.en = {
          type: "doc",
          content: [
            {
              type: "bulletList",
              content: [
                {
                  type: "listItem",
                  content: [
                    {
                      type: "paragraph",
                      content: [
                        { type: "text", text: "QUILLFEATHER   analytics" },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        }),
      "body.experience.0.summary.en",
    ],
    [
      "a link href",
      (b) =>
        (b.experience![0]!.summary!.en = {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "a site",
                  marks: [
                    {
                      type: "link",
                      attrs: {
                        href: "https://example.org/Quillfeather%20Analytics",
                      },
                    },
                  ],
                },
              ],
            },
          ],
        }),
      "body.experience.0.summary.en",
    ],
    [
      "another entry's role title",
      (b) =>
        (b.experience![0]!.roleTitle!.en = "Lead at Quillfeather Analytics"),
      "body.experience.0.roleTitle.en",
    ],
    [
      "its own descriptor in Ukrainian",
      (b) =>
        (b.experience![1]!.employerDescriptor!.uk = "Quillfeather Analytics"),
      "body.experience.1.employerDescriptor.uk",
    ],
    [
      "a Named entry's employer name",
      (b) => (b.experience![0]!.employerName = "Quillfeather Analytics Ltd"),
      "body.experience.0.employerName",
    ],
    [
      "a fullwidth spelling (NFKC)",
      (b) => (b.primaryExpertise!.en = "Ｑｕｉｌｌｆｅａｔｈｅｒ Analytics"),
      "body.primaryExpertise.en",
    ],
    [
      "the introduction",
      (b) => (b.introduction!.uk = ["Один.", "Quillfeather Analytics."]),
      "body.introduction.uk",
    ],
    [
      "a skill",
      (b) => (b.skills![0]!.skills[0]!.uk = "Quillfeather Analytics"),
      "body.skills.0.skills.0.uk",
    ],
    [
      "an institution",
      (b) =>
        (b.education![0]!.institution!.en = "Quillfeather Analytics Academy"),
      "body.education.0.institution.en",
    ],
  ])("refuses the name in %s", (_name, edit, path) => {
    const save = clone(FULL_SAVE);
    edit(save.body);
    expect(profileSaveSchema.safeParse(save).success).toBe(true);
    const found = leakPaths(save);
    expect(found).toEqual([path]);
  });

  it("matches an href exactly or percent-decoded, never fuzzily", () => {
    const save = clone(FULL_SAVE);
    const linked = (href: string): RichText => ({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "сайт",
              marks: [{ type: "link", attrs: { href } }],
            },
          ],
        },
      ],
    });
    save.body.experience![1]!.summary!.uk = linked(
      "https://quillfeather-analytics.example/",
    );
    expect(leakPaths(save)).toEqual([]);
    save.body.experience![1]!.summary!.uk = linked(
      "mailto:team@example.org?subject=Quillfeather%20Analytics",
    );
    expect(leakPaths(save)).toEqual(["body.experience.1.summary.uk"]);
  });

  it("matches a contact URL as written and percent-decoded, like a link", () => {
    const save = clone(FULL_SAVE);
    save.body.githubUrl = "https://github.com/Quillfeather%20Analytics";
    save.body.linkedinUrl =
      "https://www.linkedin.com/in/quillfeather-analytics/";
    expect(leakPaths(save)).toEqual(["body.githubUrl"]);
  });

  it("allows the name where it is Owner-only, and allows Save", () => {
    expect(leakPaths(FULL_SAVE)).toEqual([]);
    const save = clone(FULL_SAVE);
    save.body.experience![0]!.summary!.en = doc("Quillfeather Analytics");
    expect(profileSaveSchema.safeParse(save).success).toBe(true);
  });

  it("checks only Anonymized names, not a Named employer's", () => {
    const save = clone(FULL_SAVE);
    save.body.experience![1]!.summary!.en = doc("Synthetic Works again.");
    expect(leakPaths(save)).toEqual([]);
  });

  it("uses the fixed message only", () => {
    expect(ANONYMIZED_NAME_MESSAGE).toBe(
      "Contains an Anonymized employer name",
    );
  });
});

describe("featured Projects (story 14.3)", () => {
  const save = (featuredProjects: unknown) =>
    profileSaveSchema.safeParse({ body: { featuredProjects }, governance: {} });
  const paths = (value: unknown) => {
    const parsed = save(value);
    return parsed.success
      ? []
      : parsed.error.issues.map((issue) => issue.path.join("."));
  };

  it("keeps one to three item ids in the Owner's order", () => {
    for (const ids of [["7"], ["9", "7"], ["9", "7", "12"]]) {
      const parsed = save(ids);
      expect(parsed.data?.body.featuredProjects).toEqual(ids);
    }
  });

  it("is absent for none: an empty list is refused", () => {
    expect(
      profileSaveSchema.safeParse({ body: {}, governance: {} }).success,
    ).toBe(true);
    expect(paths([])).toEqual(["body.featuredProjects"]);
  });

  it.each<[string, unknown, string]>([
    ["a fourth id", ["1", "2", "3", "4"], "body.featuredProjects"],
    ["a duplicate id", ["7", "8", "7"], "body.featuredProjects.2"],
    ["a number", [7], "body.featuredProjects.0"],
    ["a slug", ["portfolio-cms"], "body.featuredProjects.0"],
    ["a leading zero", ["07"], "body.featuredProjects.0"],
    ["an id out of range", ["9223372036854775808"], "body.featuredProjects.0"],
    ["a string", "7", "body.featuredProjects"],
    ["null", null, "body.featuredProjects"],
  ])("refuses %s, naming it", (_name, value, path) => {
    expect(paths(value)).toEqual([path]);
  });

  it("changes neither what Publish requires nor the available Locales", () => {
    const save = clone(FULL_SAVE);
    const locales = profileAvailableLocales(save.body);
    save.body.featuredProjects = ["7"];
    expect(profilePublishSchema.safeParse(save).success).toBe(true);
    expect(profileAvailableLocales(save.body)).toEqual(locales);
  });

  it("is an Owner-only key, a marker of the build scan", () => {
    expect(PROFILE_OWNER_ONLY_KEYS).toContain("featuredProjects");
  });
});
