// The Profile render-model builder and Preview (story 13.1): the model from
// a Working Copy and from a revision, whole-item English Fallback, the
// contacts' destinations and derived text, and fail-closed refusals that
// carry no content; the featured Projects of story 14.3.
import { describe, expect, it } from "vitest";
import {
  buildProfilePreview,
  storedFeaturedProjects,
} from "./profile-preview.js";
import {
  buildProfileRenderModelFromRevision,
  buildProfileRenderModelFromWorkingCopy,
} from "./profile-render-model.js";
import type { LiveProjectRow } from "./project-export.js";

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

describe("the CV (story 20.3)", () => {
  const sha256 = "c".repeat(64);
  const body = { ...BODY, cv: { sha256 } };
  const build = (source: Record<string, unknown>) =>
    buildProfileRenderModelFromWorkingCopy(working(source));

  it("is the stored file's hash and size; without one there is no key", () => {
    const result = build({ body, cv: { sha256, bytes: 245_760 } });
    expect(result.ok && result.model.cv).toEqual({ sha256, bytes: 245_760 });
    const none = build({ cv: null });
    expect(none.ok && Object.keys(none.model)).not.toContain("cv");
    // A stored file the body does not name stays out.
    const unnamed = build({ cv: { sha256, bytes: 1 } });
    expect(unnamed.ok && Object.keys(unnamed.model)).not.toContain("cv");
  });

  it.each([
    ["no stored file", null],
    ["nothing read", undefined],
    ["another file", { sha256: "d".repeat(64), bytes: 1 }],
    ["an Owner-only key", { sha256, bytes: 1, fileName: MARKER }],
  ])("is refused with %s", (_name, cv) => {
    const result = build({ body, cv });
    expect(result).toEqual({
      ok: false,
      reason: "invalid_model",
      issues: [{ path: ["cv"], code: "custom" }],
    });
  });
});

describe("buildProfileRenderModelFromWorkingCopy", () => {
  it("maps every field, bilingual, with the contacts as the site shows them", () => {
    const result = buildProfileRenderModelFromWorkingCopy(working());
    expect(result).toEqual({
      ok: true,
      featured: [],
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
            experience: [],
            skills: [],
            education: [],
          },
          uk: {
            lang: "uk",
            fallback: false,
            name: "Максим Черненко",
            professionalTitle: "Senior Frontend Engineer",
            introduction: ["Перший.", "Другий."],
            experience: [],
            skills: [],
            education: [],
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
      experience: [],
      skills: [],
      education: [],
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

// ------------------------------------------------------------ story 13.3

/** Synthetic sentinels: none may reach any model or issue. */
const SENTINEL_NAME = "Quillfeather Analytics";
const ID = {
  old: "0b5e8a52-7c1d-4f3e-9a1b-2c3d4e5f6a7b",
  ongoing: "1c6f9b63-8d2e-4a4f-8b2c-3d4e5f6a7b8c",
  recent: "2d7a0c74-9e3f-4b5a-9c3d-4e5f6a7b8c9d",
  ongoingOlder: "3e8b1d85-af4a-4c6b-ad4e-5f6a7b8c9dae",
};

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const entry = (
  id: string,
  title: string,
  period: Record<string, unknown>,
  employer: Record<string, unknown>,
) => ({
  id,
  roleTitle: { en: title, uk: `${title} УКР` },
  period,
  summary: { en: doc(`${title} summary`), uk: doc(`${title} підсумок`) },
  ...employer,
});

const NAMED = { employerDisclosure: "named", employerName: "Synthetic Works" };
const ANONYMIZED = {
  employerDisclosure: "anonymized",
  employerName: SENTINEL_NAME,
  employerDescriptor: {
    en: "A synthetic analytics company",
    uk: "Синтетична аналітична компанія",
  },
};

const SECTIONS_BODY = {
  ...BODY,
  primaryExpertise: { en: "Synthetic systems", uk: "Синтетичні системи" },
  experience: [
    entry(
      ID.old,
      "Old",
      { start: { year: 2015, month: 1 }, end: { year: 2018, month: 6 } },
      NAMED,
    ),
    entry(
      ID.ongoingOlder,
      "Ongoing older",
      { start: { year: 2020, month: 1 } },
      NAMED,
    ),
    entry(
      ID.recent,
      "Recent",
      { start: { year: 2019, month: 1 }, end: { year: 2023, month: 2 } },
      ANONYMIZED,
    ),
    entry(
      ID.ongoing,
      "Ongoing",
      { start: { year: 2024, month: 3 } },
      ANONYMIZED,
    ),
  ],
  skills: [
    {
      name: { en: "Languages", uk: "Мови" },
      skills: [
        { en: "TypeScript", uk: "TypeScript" },
        { en: "SQL", uk: "SQL" },
      ],
    },
    {
      name: { en: "Practices", uk: "Практики" },
      skills: [{ en: "Testing", uk: "Тестування" }],
    },
  ],
  education: [
    {
      institution: {
        en: "Synthetic University",
        uk: "Синтетичний університет",
      },
      qualification: { en: "BSc", uk: "Бакалавр" },
    },
  ],
};

const GOVERNANCE = {
  experience: Object.fromEntries(
    Object.values(ID).map((id) => [id, { ndaSensitive: false }]),
  ),
};

const sectionsSource = (body: unknown = SECTIONS_BODY) => ({
  schemaVersion: 1,
  body,
  governance: GOVERNANCE,
});

/** Every Owner-only value of the sections, as it would appear serialized. */
const OWNER_ONLY = [
  SENTINEL_NAME,
  ...Object.values(ID),
  "employerName",
  "employerDisclosure",
  "employerDescriptor",
  "ndaSensitive",
  "anonymized",
];

describe("the sections (story 13.3)", () => {
  it("projects primary expertise, Experience, Skills and Education per Locale", () => {
    const result = buildProfileRenderModelFromWorkingCopy(sectionsSource());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { en, uk } = result.model.locales;
    expect(en.primaryExpertise).toBe("Synthetic systems");
    expect(uk.primaryExpertise).toBe("Синтетичні системи");
    expect(en.skills).toEqual([
      { name: "Languages", skills: ["TypeScript", "SQL"] },
      { name: "Practices", skills: ["Testing"] },
    ]);
    expect(uk.education).toEqual([
      { institution: "Синтетичний університет", qualification: "Бакалавр" },
    ]);
    expect(en.experience[0]).toEqual({
      roleTitle: "Ongoing",
      employer: "A synthetic analytics company",
      period: { start: { year: 2024, month: 3 } },
      summary: doc("Ongoing summary"),
    });
    expect(uk.experience[0]!.employer).toBe("Синтетична аналітична компанія");
  });

  it("sorts Experience ongoing first, then by end and start, newest first", () => {
    const result = buildProfileRenderModelFromWorkingCopy(sectionsSource());
    expect(
      result.ok && result.model.locales.en.experience.map((e) => e.roleTitle),
    ).toEqual(["Ongoing", "Ongoing older", "Recent", "Old"]);
  });

  it("keeps the authored order on a tie", () => {
    const period = {
      start: { year: 2020, month: 1 },
      end: { year: 2021, month: 1 },
    };
    const body = {
      ...SECTIONS_BODY,
      experience: [
        entry(ID.old, "First", period, NAMED),
        entry(ID.ongoing, "Second", period, NAMED),
        entry(ID.recent, "Third", period, NAMED),
        entry(ID.ongoingOlder, "Fourth", period, NAMED),
      ],
    };
    const result = buildProfileRenderModelFromWorkingCopy(sectionsSource(body));
    expect(
      result.ok && result.model.locales.en.experience.map((e) => e.roleTitle),
    ).toEqual(["First", "Second", "Third", "Fourth"]);
  });

  it("names a Named employer and never an Anonymized one, ids, disclosure or flags", () => {
    const result = buildProfileRenderModelFromWorkingCopy(sectionsSource());
    expect(result.ok).toBe(true);
    const text = JSON.stringify(result);
    expect(text).toContain("Synthetic Works");
    for (const value of OWNER_ONLY) expect(text).not.toContain(value);
  });

  it("is an English Fallback when one skill has no Ukrainian text", () => {
    const body = structuredClone(SECTIONS_BODY);
    body.skills[0]!.skills[1] = { en: "SQL" } as { en: string; uk: string };
    const result = buildProfileRenderModelFromWorkingCopy(sectionsSource(body));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.model.availableLocales).toEqual(["en"]);
    expect(result.model.locales.uk).toEqual({
      ...result.model.locales.en,
      fallback: true,
    });
  });

  it.each([
    [
      "a flag without an entry",
      {
        experience: {
          ...GOVERNANCE.experience,
          "4f9c2e96-b05b-4d7c-be5f-6a7b8c9daebf": { ndaSensitive: false },
        },
      },
    ],
    [
      "an entry without a flag",
      { experience: { [ID.old]: { ndaSensitive: false } } },
    ],
  ])("refuses %s, carrying no id or name", (_name, governance) => {
    const result = buildProfileRenderModelFromWorkingCopy({
      ...sectionsSource(),
      governance,
    });
    expect(!result.ok && result.reason).toBe("invalid_source");
    const text = JSON.stringify(result);
    for (const value of [...Object.values(ID), SENTINEL_NAME]) {
      expect(text).not.toContain(value);
    }
  });

  it("refuses an Anonymized name in public text (D5), carrying no name", () => {
    const body = structuredClone(SECTIONS_BODY);
    body.experience[0]!.summary.uk = doc(`Для ${SENTINEL_NAME}`);
    const result = buildProfileRenderModelFromWorkingCopy(sectionsSource(body));
    expect(!result.ok && result.reason).toBe("not_publishable");
    expect(!result.ok && result.issues).toEqual([
      { path: ["body", "experience", 0, "summary", "uk"], code: "custom" },
    ]);
    expect(JSON.stringify(result)).not.toContain("Quillfeather");
  });

  it("builds the seeded body (no new keys) with empty lists", () => {
    const result = buildProfileRenderModelFromWorkingCopy(working());
    expect(result.ok && result.model.locales.en).toMatchObject({
      experience: [],
      skills: [],
      education: [],
    });
    expect(
      result.ok && "primaryExpertise" in result.model.locales.en
        ? result.model.locales.en.primaryExpertise
        : undefined,
    ).toBeUndefined();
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
    expect(buildProfilePreview(working(), []).status).toBe("ready");
  });

  it("maps a publish-tier refusal to not_publishable and others to unrenderable", () => {
    expect(buildProfilePreview(working({ body: {} }), [])).toEqual({
      status: "unavailable",
      reason: "not_publishable",
    });
    expect(buildProfilePreview(working({ schemaVersion: 9 }), [])).toEqual({
      status: "unavailable",
      reason: "unrenderable",
    });
  });

  // ------------------------------------------------- story 14.3

  const doc = (text: string) => ({
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  });
  const liveRow = (
    itemId: string,
    overrides: Partial<LiveProjectRow> = {},
  ): LiveProjectRow => ({
    itemId,
    liveContentVersion: "1",
    revisionId: `1${itemId}`,
    schemaVersion: 1,
    body: {
      title: { en: `Project ${itemId}` },
      summary: { en: doc("Summary.") },
      role: { en: doc("Role.") },
      keyOutcomes: { en: doc("Outcomes.") },
    },
    governance: { evidenceLabel: "personal" },
    slug: `project-${itemId}`,
    availableLocales: ["en"],
    ndaEffectiveSensitive: false,
    firstPublishedAt: null,
    adrNumbers: {},
    media: [],
    ...overrides,
  });
  const featuring = (...ids: string[]) =>
    working({ body: { ...BODY, featuredProjects: ids } });

  it("carries the featured Projects' models in the Owner's order, whatever the rows' order", () => {
    const result = buildProfilePreview(featuring("42", "41"), [
      liveRow("41"),
      liveRow("42"),
    ]);
    expect(
      result.status === "ready" && result.featured.map(({ slug }) => slug),
    ).toEqual(["project-42", "project-41"]);
  });

  it("is unavailable as a whole when any featured Project is not published", () => {
    const refused = {
      status: "unavailable",
      reason: "featured_not_published",
    };
    expect(buildProfilePreview(featuring("41"), [])).toEqual(refused);
    // Also after one that cannot be built: this reason has a way to fix it.
    expect(
      buildProfilePreview(featuring("41", "42"), [
        liveRow("41", { schemaVersion: 9 }),
      ]),
    ).toEqual(refused);
  });

  it("names the publish tier first, as Publish does", () => {
    expect(
      buildProfilePreview(working({ body: { featuredProjects: ["41"] } }), []),
    ).toEqual({ status: "unavailable", reason: "not_publishable" });
  });

  it.each<[string, Partial<LiveProjectRow>]>([
    ["cannot be built", { schemaVersion: 9 }],
    ["is NDA-sensitive", { ndaEffectiveSensitive: true }],
    ["has no revision", { revisionId: null }],
  ])("is unrenderable when a live Project %s", (_name, overrides) => {
    expect(
      buildProfilePreview(featuring("41"), [liveRow("41", overrides)]),
    ).toEqual({ status: "unavailable", reason: "unrenderable" });
  });

  it("reads the stored ids without trusting the body", () => {
    expect(storedFeaturedProjects({ featuredProjects: ["41", "7"] })).toEqual([
      "41",
      "7",
    ]);
    for (const body of [
      null,
      "x",
      {},
      { featuredProjects: "41" },
      { featuredProjects: ["41", "x"] },
      { featuredProjects: ["1", "2", "3", "4"] },
    ]) {
      expect(storedFeaturedProjects(body)).toEqual([]);
    }
  });
});

describe("the featured Projects' ids (story 14.3)", () => {
  it("leave the builder beside the model, never in it", () => {
    const result = buildProfileRenderModelFromWorkingCopy(
      working({ body: { ...BODY, featuredProjects: ["7654321"] } }),
    );
    expect(result.ok && result.featured).toEqual(["7654321"]);
    expect(result.ok && JSON.stringify(result.model)).not.toMatch(
      /7654321|featured/,
    );
  });

  it("a malformed list is refused by its field name", () => {
    expect(
      buildProfileRenderModelFromWorkingCopy(
        working({ body: { ...BODY, featuredProjects: [] } }),
      ),
    ).toMatchObject({
      ok: false,
      reason: "invalid_source",
      issues: [{ path: ["body", "featuredProjects"], code: "too_small" }],
    });
  });
});
