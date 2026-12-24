import { describe, expect, expectTypeOf, it } from "vitest";
import {
  PROJECT_BODY_SCHEMA_VERSION,
  PROJECT_FIELDS,
  PROJECT_TIER1_FIELDS,
  type ProjectBody,
  type ProjectFieldClassification,
  type ProjectFieldName,
  type ProjectGovernance,
  adrLocale,
  caseStudyDetailLocale,
  projectAvailableLocales,
  projectBodySchema,
  projectHasCaseStudy,
  projectGovernanceSchema,
  projectMissingTier1,
  projectPublishSchema,
  projectSaveSchema,
} from "./project.js";
import { LOCALES } from "./locale.js";
import { richTextHasText, type RichText } from "./rich-text.js";
import { hasVisibleText } from "./text.js";

function doc(...paragraphs: string[]): RichText {
  return {
    type: "doc",
    content: paragraphs.map((text) =>
      text === ""
        ? { type: "paragraph" }
        : { type: "paragraph", content: [{ type: "text", text }] },
    ),
  };
}

function deepFreeze<T>(value: T): T {
  if (typeof value === "object" && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

const completeBody = {
  title: { en: "Portfolio CMS" },
  summary: { en: doc("A headless CMS for this portfolio.") },
  role: { en: doc("Sole developer.") },
  keyOutcomes: { en: doc("Shipped the first accessible release.") },
  technologies: ["TypeScript", "PostgreSQL"],
  period: { start: { year: 2025, month: 9 }, end: { year: 2026, month: 11 } },
} satisfies ProjectBody;

const personal = { evidenceLabel: "personal", ndaSensitive: false } as const;

type Schema = typeof projectSaveSchema | typeof projectPublishSchema;

function check(schema: Schema, value: unknown) {
  const input = deepFreeze(JSON.parse(JSON.stringify(value)) as unknown);
  const result = schema.safeParse(input);
  // Validation never changes its input.
  expect(input).toEqual(value);
  if (result.success) {
    // A passing value comes back unchanged: nothing is converted or defaulted.
    expect(result.data).toEqual(value);
  } else {
    // A failing value is never returned in a corrected form.
    expect(result.data).toBeUndefined();
  }
  return {
    success: result.success,
    issues: result.error?.issues ?? [],
    paths: (result.error?.issues ?? []).map((issue) => issue.path.join(".")),
  };
}

const save = (value: unknown) => check(projectSaveSchema, value);
const publish = (value: unknown) => check(projectPublishSchema, value);

describe("I/O matrix: tiers", () => {
  it("Empty Draft: save passes, publish names each required field", () => {
    const value = { body: {}, governance: { ndaSensitive: false } };
    expect(save(value).success).toBe(true);
    expect(publish(value).paths).toEqual([
      "body.title.en",
      "body.summary.en",
      "body.role.en",
      "body.keyOutcomes.en",
      "governance.evidenceLabel",
    ]);
  });

  it("an empty governance object is a valid Draft", () => {
    expect(save({ body: {}, governance: {} }).success).toBe(true);
  });

  it("Ukrainian missing: save and publish pass", () => {
    const value = { body: completeBody, governance: personal };
    expect(save(value).success).toBe(true);
    expect(publish(value).success).toBe(true);
  });

  it("a partial Ukrainian translation never fails publish", () => {
    const value = {
      body: {
        ...completeBody,
        title: { en: "Portfolio CMS", uk: "Портфоліо CMS" },
        summary: { en: completeBody.summary.en, uk: doc("") },
      },
      governance: personal,
    };
    expect(publish(value).success).toBe(true);
  });

  it("Qualitative outcome: publish passes with no metric", () => {
    const value = {
      body: {
        ...completeBody,
        keyOutcomes: { en: doc("Shipped the first accessible release.") },
      },
      governance: personal,
    };
    expect(publish(value).success).toBe(true);
  });

  it("the minimal publishable Project has no technologies or period", () => {
    const { title, summary, role, keyOutcomes } = completeBody;
    const body = { title, summary, role, keyOutcomes };
    expect(
      publish({ body, governance: { evidenceLabel: "personal" } }).success,
    ).toBe(true);
  });

  it.each<[string, unknown]>([
    ["title", { title: { en: "   " } }],
    ["summary", { summary: { en: doc("  ", "\t") } }],
    ["role", { role: { en: doc("", "   ") } }],
    ["keyOutcomes", { keyOutcomes: { en: doc(" ") } }],
  ])(
    "Whitespace-only required %s: publish fails at that field",
    (field, patch) => {
      const value = {
        body: { ...completeBody, ...(patch as object) },
        governance: personal,
      };
      expect(save(value).success).toBe(true);
      expect(publish(value).paths).toEqual([`body.${field}.en`]);
    },
  );

  it.each<[string, string, unknown]>([
    ["title", "ZWSP only", { title: { en: "\u200b\u200b" } }],
    ["title", "LRM and RLM only", { title: { en: "\u200e\u200f" } }],
    ["title", "isolates only", { title: { en: "\u2066\u2069" } }],
    ["summary", "ZWJ and ZWNJ only", { summary: { en: doc("\u200d\u200c") } }],
    ["role", "combining marks only", { role: { en: doc("\u0301\u0308") } }],
    ["keyOutcomes", "a Hangul filler", { keyOutcomes: { en: doc("\u3164") } }],
    [
      "keyOutcomes",
      "soft hyphen and word joiner",
      { keyOutcomes: { en: doc("\u00ad\u2060", " ") } },
    ],
    ["title", "a blank Braille pattern", { title: { en: "\u2800" } }],
    ["title", "noncharacters only", { title: { en: "\uffff\ufdd0" } }],
    [
      "summary",
      "variation selectors and spaces",
      { summary: { en: doc(" \ufe0f ") } },
    ],
  ])(
    "Invisible-only required %s (%s): save passes, publish fails at that field",
    (field, _name, patch) => {
      const value = {
        body: { ...completeBody, ...(patch as object) },
        governance: personal,
      };
      expect(save(value).success).toBe(true);
      expect(publish(value).paths).toEqual([`body.${field}.en`]);
    },
  );

  it("meaningful text keeps its joiners, marks and direction controls", () => {
    const value = {
      body: {
        ...completeBody,
        title: { en: "\u2066Портфоліо\u2069 CMS\u200e" },
        summary: { en: doc("Розробник 👩🏽‍💻 з 🇺🇦") },
        role: { en: doc("Cafe\u0301 lead") },
        keyOutcomes: { en: doc("1\ufe0f\u20e3 release") },
      },
      governance: personal,
    };
    expect(publish(value).success).toBe(true);
  });

  it("a Ukrainian value never stands in for a missing English one", () => {
    const value = {
      body: { ...completeBody, title: { uk: "Портфоліо CMS" } },
      governance: personal,
    };
    expect(publish(value).paths).toEqual(["body.title.en"]);
  });

  it("a Personal label exempts nothing", () => {
    expect(publish({ body: {}, governance: personal }).paths).toEqual([
      "body.title.en",
      "body.summary.en",
      "body.role.en",
      "body.keyOutcomes.en",
    ]);
  });

  it("Period order: end before start passes save and fails publish", () => {
    for (const end of [
      { year: 2025, month: 8 },
      { year: 2024, month: 12 },
    ]) {
      const value = {
        body: {
          ...completeBody,
          period: { start: { year: 2025, month: 9 }, end },
        },
        governance: personal,
      };
      expect(save(value).success).toBe(true);
      expect(publish(value).paths).toEqual(["body.period"]);
    }
  });

  it("an ongoing period (no end) passes save and publish", () => {
    const value = {
      body: { ...completeBody, period: { start: { year: 2025, month: 9 } } },
      governance: personal,
    };
    expect(save(value).success).toBe(true);
    expect(publish(value).success).toBe(true);
  });

  it("a one-month period passes publish", () => {
    const month = { year: 2026, month: 1 };
    const value = {
      body: { ...completeBody, period: { start: month, end: month } },
      governance: personal,
    };
    expect(publish(value).success).toBe(true);
  });

  it("publish reports save-tier issues too", () => {
    const value = { body: { title: { en: 42 } }, governance: personal };
    expect(publish(value).paths).toContain("body.title.en");
  });

  it("publish reports a continuable save-tier issue with the publish issues", () => {
    const value = {
      body: {},
      governance: { evidenceLabel: "commercial", ndaSensitive: false },
    };
    expect(publish(value).paths).toEqual([
      "governance.ndaSensitive",
      "body.title.en",
      "body.summary.en",
      "body.role.en",
      "body.keyOutcomes.en",
    ]);
  });
});

describe("I/O matrix: governance", () => {
  it("an absent ndaSensitive is never an NDA clearance", () => {
    // Optional at Save, but only `true` satisfies the Commercial lock.
    expect(save({ body: {}, governance: {} }).success).toBe(true);
    expect(
      publish({
        body: completeBody,
        governance: { evidenceLabel: "commercial" },
      }).paths,
    ).toEqual(["governance.ndaSensitive"]);
  });

  it("Commercial lock: save fails at ndaSensitive and nothing is changed", () => {
    for (const governance of [
      { evidenceLabel: "commercial", ndaSensitive: false },
      { evidenceLabel: "commercial" },
    ]) {
      const result = save({ body: {}, governance });
      expect(result.success).toBe(false);
      expect(result.paths).toEqual(["governance.ndaSensitive"]);
    }
  });

  it("Commercial, locked: both tiers pass (the 409 block is story 9.5's)", () => {
    const value = {
      body: completeBody,
      governance: { evidenceLabel: "commercial", ndaSensitive: true },
    };
    expect(save(value).success).toBe(true);
    expect(publish(value).success).toBe(true);
  });

  it("a Personal Project may be NDA-sensitive", () => {
    const value = {
      body: completeBody,
      governance: { evidenceLabel: "personal", ndaSensitive: true },
    };
    expect(publish(value).success).toBe(true);
  });

  it.each<[string, unknown, string]>([
    [
      "an unknown label",
      { evidenceLabel: "client" },
      "governance.evidenceLabel",
    ],
    [
      "a capitalised label",
      { evidenceLabel: "Personal" },
      "governance.evidenceLabel",
    ],
    ["a string NDA flag", { ndaSensitive: "true" }, "governance.ndaSensitive"],
    ["a null label", { evidenceLabel: null }, "governance.evidenceLabel"],
  ])("rejects %s", (_name, governance, path) => {
    expect(save({ body: {}, governance }).paths).toEqual([path]);
  });
});

describe("I/O matrix: wrong type and oversize", () => {
  const draft = (body: unknown) => ({ body, governance: {} });
  const paragraphs = (count: number) => doc(...Array<string>(count).fill("p"));

  it.each<[string, unknown, string, boolean]>([
    ["title 42", { title: { en: 42 } }, "body.title.en", false],
    [
      "title as a string, not a locale map",
      { title: "Portfolio" },
      "body.title",
      false,
    ],
    ["empty title", { title: { en: "" } }, "body.title.en", false],
    [
      "200-code-point title",
      { title: { en: "a".repeat(200) } },
      "body.title.en",
      true,
    ],
    [
      "201-code-point title",
      { title: { en: "a".repeat(201) } },
      "body.title.en",
      false,
    ],
    [
      "200-emoji title (400 UTF-16 units)",
      { title: { en: "😀".repeat(200) } },
      "body.title.en",
      true,
    ],
    [
      "201-emoji title",
      { title: { en: "😀".repeat(201) } },
      "body.title.en",
      false,
    ],
    [
      "Ukrainian 201-emoji title",
      { title: { uk: "😀".repeat(201) } },
      "body.title.uk",
      false,
    ],
    [
      "100 letters with a combining mark (200 code points)",
      { title: { en: "é".repeat(100) } },
      "body.title.en",
      true,
    ],
    [
      "100 letters with a combining mark and one more",
      { title: { en: `${"é".repeat(100)}a` } },
      "body.title.en",
      false,
    ],
    [
      "200 summary paragraphs",
      { summary: { en: paragraphs(200) } },
      "body.summary.en.content",
      true,
    ],
    [
      "201 summary paragraphs",
      { summary: { en: paragraphs(201) } },
      "body.summary.en.content",
      false,
    ],
    [
      "201 role paragraphs in Ukrainian",
      { role: { uk: paragraphs(201) } },
      "body.role.uk.content",
      false,
    ],
    [
      "20,000 summary characters",
      { summary: { en: doc("a".repeat(20_000)) } },
      "body.summary.en",
      true,
    ],
    [
      "20,001 summary characters",
      { summary: { en: doc("a".repeat(20_001)) } },
      "body.summary.en",
      false,
    ],
    [
      "20,001 keyOutcomes characters",
      { keyOutcomes: { en: doc("a".repeat(10_000), "a".repeat(10_001)) } },
      "body.keyOutcomes.en",
      false,
    ],
    [
      "summary as a plain string",
      { summary: { en: "A summary" } },
      "body.summary.en",
      false,
    ],
    [
      "30 technologies",
      { technologies: Array.from({ length: 30 }, (_, i) => `t${i}`) },
      "body.technologies",
      true,
    ],
    [
      "31 technologies",
      { technologies: Array.from({ length: 31 }, (_, i) => `t${i}`) },
      "body.technologies",
      false,
    ],
    [
      "a 60-code-point technology",
      { technologies: ["😀".repeat(60)] },
      "body.technologies.0",
      true,
    ],
    [
      "a 61-code-point technology",
      { technologies: ["😀".repeat(61)] },
      "body.technologies.0",
      false,
    ],
    [
      "an empty technology",
      { technologies: [""] },
      "body.technologies.0",
      false,
    ],
    [
      "a duplicate technology",
      { technologies: ["Go", "Rust", "Go"] },
      "body.technologies.2",
      false,
    ],
    [
      "a duplicate technology in another case",
      { technologies: ["React", "Vue", "react"] },
      "body.technologies.2",
      false,
    ],
    [
      "a Ukrainian duplicate in another case",
      { technologies: ["Ґрафана", "ҐРАФАНА"] },
      "body.technologies.1",
      false,
    ],
    [
      "distinct technologies that only share a prefix",
      { technologies: ["Go", "Golang", "go-zero"] },
      "body.technologies",
      true,
    ],
    [
      "a space-only technology",
      { technologies: [" "] },
      "body.technologies.0",
      false,
    ],
    [
      "a tab-only technology",
      { technologies: ["\t"] },
      "body.technologies.0",
      false,
    ],
    [
      "a technology with a leading space",
      { technologies: [" Go"] },
      "body.technologies.0",
      false,
    ],
    [
      "a technology with a trailing space",
      { technologies: ["Go "] },
      "body.technologies.0",
      false,
    ],
    [
      "a technology with a trailing NBSP",
      { technologies: ["Go\u00a0"] },
      "body.technologies.0",
      false,
    ],
    [
      "an invisible-only technology",
      { technologies: ["\u200b"] },
      "body.technologies.0",
      false,
    ],
    [
      "a combining-mark-only technology",
      { technologies: ["\u0301"] },
      "body.technologies.0",
      false,
    ],
    [
      "a technology with inner spaces",
      { technologies: ["Ruby on Rails", "Node.js"] },
      "body.technologies",
      true,
    ],
    [
      "technologies as a string",
      { technologies: "Go, Rust" },
      "body.technologies",
      false,
    ],
    [
      "an empty technologies list",
      { technologies: [] },
      "body.technologies",
      true,
    ],
    [
      "year 1900..2100",
      {
        period: {
          start: { year: 1900, month: 1 },
          end: { year: 2100, month: 12 },
        },
      },
      "body.period",
      true,
    ],
    [
      "year 1899",
      {
        period: {
          start: { year: 1899, month: 1 },
          end: { year: 2000, month: 1 },
        },
      },
      "body.period.start.year",
      false,
    ],
    [
      "year 2101",
      {
        period: {
          start: { year: 2000, month: 1 },
          end: { year: 2101, month: 1 },
        },
      },
      "body.period.end.year",
      false,
    ],
    [
      "month 0",
      {
        period: {
          start: { year: 2000, month: 0 },
          end: { year: 2000, month: 1 },
        },
      },
      "body.period.start.month",
      false,
    ],
    [
      "month 13",
      {
        period: {
          start: { year: 2000, month: 1 },
          end: { year: 2000, month: 13 },
        },
      },
      "body.period.end.month",
      false,
    ],
    [
      "a fractional month",
      {
        period: {
          start: { year: 2000, month: 1.5 },
          end: { year: 2000, month: 2 },
        },
      },
      "body.period.start.month",
      false,
    ],
    [
      "a string year",
      {
        period: {
          start: { year: "2000", month: 1 },
          end: { year: 2000, month: 2 },
        },
      },
      "body.period.start.year",
      false,
    ],
    [
      "an ongoing period (no end)",
      { period: { start: { year: 2000, month: 1 } } },
      "body.period",
      true,
    ],
    [
      'a "Present" end sentinel',
      { period: { start: { year: 2000, month: 1 }, end: "Present" } },
      "body.period.end",
      false,
    ],
    [
      "an ongoing flag",
      { period: { start: { year: 2000, month: 1 }, ongoing: true } },
      "body.period",
      false,
    ],
    [
      "a period without a start",
      { period: { end: { year: 2000, month: 1 } } },
      "body.period.start",
      false,
    ],
    [
      "a period with a day",
      {
        period: {
          start: { year: 2000, month: 1, day: 3 },
          end: { year: 2000, month: 2 },
        },
      },
      "body.period.start",
      false,
    ],
  ])("%s", (_name, body, path, ok) => {
    const result = save(draft(body));
    expect(result.success).toBe(ok);
    if (!ok) {
      // The field's own issue, plus any for the node inside it that is too long.
      expect(result.paths).toContain(path);
      for (const issuePath of result.paths) {
        expect(issuePath.startsWith(path)).toBe(true);
      }
    }
  });
});

describe("I/O matrix: rich text inside the body", () => {
  const text = (value: string) => ({ type: "text", text: value });

  it.each<[string, unknown]>([
    ["an HTML string", "<p>Hello</p>"],
    [
      "a heading",
      { type: "doc", content: [{ type: "heading", content: [text("H")] }] },
    ],
    [
      "an unsupported mark (underline; D17 adds bold, italic, code, link)",
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [{ ...text("b"), marks: [{ type: "underline" }] }],
          },
        ],
      },
    ],
    [
      "attrs",
      { type: "doc", content: [{ type: "paragraph", attrs: { id: "x" } }] },
    ],
    [
      "a javascript: link",
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              {
                ...text("x"),
                marks: [
                  { type: "link", attrs: { href: "javascript:alert(1)" } },
                ],
              },
            ],
          },
        ],
      },
    ],
    [
      "a paragraph in a paragraph",
      {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "paragraph" }] }],
      },
    ],
    ["a content: [] doc", { type: "doc", content: [] }],
    [
      "a content: [] paragraph",
      { type: "doc", content: [{ type: "paragraph", content: [] }] },
    ],
    [
      "two text nodes",
      {
        type: "doc",
        content: [{ type: "paragraph", content: [text("a"), text("b")] }],
      },
    ],
    [
      "empty text",
      { type: "doc", content: [{ type: "paragraph", content: [text("")] }] },
    ],
    ["LF", doc("a\nb")],
    ["CR", doc("a\rb")],
    ["U+0000", doc("a\u0000b")],
    ["a lone surrogate", doc("a\ud83d")],
  ])("save fails inside the field for %s", (_name, value) => {
    for (const field of ["summary", "role", "keyOutcomes"]) {
      const result = save({ body: { [field]: { en: value } }, governance: {} });
      expect(result.success).toBe(false);
      for (const path of result.paths) {
        expect(path.startsWith(`body.${field}.en`)).toBe(true);
      }
    }
  });
});

describe("I/O matrix: references and unknown keys", () => {
  it.each<[string, unknown, string, string]>([
    [
      "a slug reference",
      { body: { relatedProject: "other-slug" }, governance: {} },
      "body",
      "relatedProject",
    ],
    [
      "a URL reference",
      { body: { relatedProject: "/en/work/x/" }, governance: {} },
      "body",
      "relatedProject",
    ],
    [
      "a link field",
      { body: { url: "https://example.com" }, governance: {} },
      "body",
      "url",
    ],
    ["a media field", { body: { media: [] }, governance: {} }, "body", "media"],
    [
      "a body version key",
      { body: { schemaVersion: 1 }, governance: {} },
      "body",
      "schemaVersion",
    ],
    [
      "an unknown locale",
      { body: { title: { en: "A", de: "B" } }, governance: {} },
      "body.title",
      "de",
    ],
    [
      "a governance internal",
      { body: {}, governance: { firstPublishedAt: "2026-01-01" } },
      "governance",
      "firstPublishedAt",
    ],
    [
      "a slug in governance",
      { body: {}, governance: { slug: "x" } },
      "governance",
      "slug",
    ],
    [
      "an extra top-level key",
      { body: {}, governance: {}, slug: "x" },
      "",
      "slug",
    ],
  ])("save rejects %s", (_name, value, path, key) => {
    const result = save(value);
    expect(result.success).toBe(false);
    expect(result.issues).toEqual([
      expect.objectContaining({ code: "unrecognized_keys", keys: [key] }),
    ]);
    expect(result.paths).toEqual([path]);
  });

  it.each([
    ["no body", { governance: {} }, "body"],
    ["no governance", { body: {} }, "governance"],
  ])("save rejects %s", (_name, value, path) => {
    expect(save(value).paths).toEqual([path]);
  });
});

describe("PROJECT_FIELDS classification", () => {
  const fieldNames = Object.keys(PROJECT_FIELDS) as ProjectFieldName[];
  const namesIn = (group: ProjectFieldClassification["group"]) =>
    fieldNames.filter((name) => PROJECT_FIELDS[name].group === group).sort();

  it("classifies exactly the body and governance schema keys, by group", () => {
    expect(namesIn("body")).toEqual(
      Object.keys(projectBodySchema.shape).sort(),
    );
    expect(namesIn("governance")).toEqual(
      Object.keys(projectGovernanceSchema.shape).sort(),
    );
  });

  it("matches the schema keys at the type level", () => {
    type InGroup<G> = {
      [K in ProjectFieldName]: (typeof PROJECT_FIELDS)[K]["group"] extends G
        ? K
        : never;
    }[ProjectFieldName];
    expectTypeOf<InGroup<"body">>().toEqualTypeOf<keyof ProjectBody>();
    expectTypeOf<InGroup<"governance">>().toEqualTypeOf<
      keyof ProjectGovernance
    >();
  });

  it("fails typecheck when a field is unclassified", () => {
    const partial: Omit<typeof PROJECT_FIELDS, "ndaSensitive"> = PROJECT_FIELDS;
    // @ts-expect-error -- `ndaSensitive` has no classification.
    const incomplete = partial satisfies Record<
      ProjectFieldName,
      ProjectFieldClassification
    >;
    expectTypeOf(incomplete).not.toHaveProperty("ndaSensitive");
  });

  it("records the plan's attributes", () => {
    const rows = fieldNames.map((name) => {
      const { group, kind, localization, publish, exposure } =
        PROJECT_FIELDS[name];
      return [name, group, kind, localization, publish, exposure];
    });
    expect(rows).toEqual([
      ["title", "body", "plainText", "tier1", "required", "public"],
      ["summary", "body", "richText", "tier1", "required", "public"],
      ["role", "body", "richText", "tier1", "required", "public"],
      ["keyOutcomes", "body", "richText", "tier1", "required", "public"],
      [
        "technologies",
        "body",
        "textList",
        "notLocalized",
        "optional",
        "public",
      ],
      ["period", "body", "period", "notLocalized", "optional", "public"],
      ["problem", "body", "richText", "tier1", "caseStudy", "public"],
      [
        "commercialStatement",
        "body",
        "plainText",
        "tier1",
        "optional",
        "public",
      ],
      ["constraints", "body", "richText", "tier2", "optional", "public"],
      ["architecture", "body", "richText", "tier2", "optional", "public"],
      ["keyDecisions", "body", "decisionList", "tier2", "optional", "public"],
      ["evidence", "body", "evidenceList", "tier2", "optional", "public"],
      ["adrs", "body", "adrList", "tier2", "optional", "public"],
      [
        "evidenceLabel",
        "governance",
        "evidenceLabel",
        "notLocalized",
        "required",
        "public",
      ],
      [
        "ndaSensitive",
        "governance",
        "boolean",
        "notLocalized",
        "none",
        "ownerOnly",
      ],
    ]);
  });

  it("marks only ndaSensitive Owner-only", () => {
    expect(
      fieldNames.filter(
        (name) => PROJECT_FIELDS[name].exposure === "ownerOnly",
      ),
    ).toEqual(["ndaSensitive"]);
  });

  it("gives every field a source", () => {
    for (const name of fieldNames) {
      expect(PROJECT_FIELDS[name].sources.length).toBeGreaterThan(0);
    }
  });

  it("has body schema version 1", () => {
    expect(PROJECT_BODY_SCHEMA_VERSION).toBe(1);
  });
});

describe("projectAvailableLocales", () => {
  it("is English only when Ukrainian is missing", () => {
    expect(projectAvailableLocales(completeBody)).toEqual(["en"]);
  });

  it("includes Ukrainian when every required field has Ukrainian text", () => {
    const body: ProjectBody = {
      ...completeBody,
      title: { en: "Portfolio CMS", uk: "Портфоліо CMS" },
      summary: { en: completeBody.summary.en, uk: doc("Headless CMS.") },
      role: { en: completeBody.role.en, uk: doc("Єдиний розробник.") },
      keyOutcomes: {
        en: completeBody.keyOutcomes.en,
        uk: doc("Перший реліз."),
      },
    };
    expect(projectAvailableLocales(body)).toEqual(["en", "uk"]);
  });

  it("excludes Ukrainian when a required Ukrainian field has only invisible characters", () => {
    const body: ProjectBody = {
      title: { en: "A", uk: "\u200b" },
      summary: { en: doc("S"), uk: doc("S") },
      role: { en: doc("R"), uk: doc("R") },
      keyOutcomes: { en: doc("K"), uk: doc("K") },
    };
    expect(projectAvailableLocales(body)).toEqual(["en"]);
  });

  it("excludes Ukrainian when one required field is whitespace in Ukrainian", () => {
    const body: ProjectBody = {
      title: { en: "A", uk: "А" },
      summary: { en: doc("S"), uk: doc("S") },
      role: { en: doc("R"), uk: doc("R") },
      keyOutcomes: { en: doc("K"), uk: doc(" ") },
    };
    expect(projectAvailableLocales(body)).toEqual(["en"]);
  });

  it("is empty for an empty Draft and ignores optional fields", () => {
    expect(projectAvailableLocales({})).toEqual([]);
    expect(projectAvailableLocales({ technologies: ["Go"] })).toEqual([]);
  });

  it("can list Ukrainian without English (publish still requires English)", () => {
    const body: ProjectBody = {
      title: { uk: "А" },
      summary: { uk: doc("S") },
      role: { uk: doc("R") },
      keyOutcomes: { uk: doc("K") },
    };
    expect(projectAvailableLocales(body)).toEqual(["uk"]);
  });
});

describe("case-study and ADR sections (story 14.2)", () => {
  const ID = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
  const governance = personal;
  const both = (en: string, uk?: string) =>
    uk === undefined ? { en } : { en, uk };
  const rich = (en: string, uk?: string) =>
    uk === undefined ? { en: doc(en) } : { en: doc(en), uk: doc(uk) };
  const adr = (n: number, uk = false) => ({
    id: ID(n),
    title: both(`ADR ${n}`, uk ? `ADR ${n} укр` : undefined),
    date: "2026-12-21",
    context: rich("Context.", uk ? "Контекст." : undefined),
    decision: rich("Decision.", uk ? "Рішення." : undefined),
    alternatives: rich("Alternatives.", uk ? "Альтернативи." : undefined),
    consequences: rich("Consequences.", uk ? "Наслідки." : undefined),
  });
  const full = {
    ...completeBody,
    problem: rich("Problem.", "Проблема."),
    constraints: rich("Two weeks.", "Два тижні."),
    keyDecisions: [
      {
        id: ID(1),
        title: both("Static", "Статика"),
        rationale: both("Simple.", "Просто."),
        adrId: ID(1),
      },
    ],
    evidence: [
      {
        id: ID(1),
        type: "ci" as const,
        label: both("Pipeline", "Конвеєр"),
        url: "https://example.org/ci",
      },
    ],
    adrs: [adr(1), adr(2, true)],
  } satisfies ProjectBody;
  const issues = (body: unknown) => publish({ body, governance }).paths;

  it("publishes a complete case study with ADRs", () => {
    expect(issues(full)).toEqual([]);
  });

  it("publishes ADRs without a case study", () => {
    const body = { ...completeBody, adrs: [adr(1)] };
    expect(issues(body)).toEqual([]);
    expect(projectHasCaseStudy(body)).toBe(false);
  });

  it.each<[string, Partial<ProjectBody>, boolean]>([
    ["nothing", {}, false],
    ["empty lists", { keyDecisions: [], evidence: [], adrs: [] }, false],
    ["a problem without text", { problem: { en: doc("") } }, false],
    ["a Ukrainian architecture", { architecture: { uk: doc("А.") } }, true],
    ["a statement", { commercialStatement: { en: "S." } }, true],
    ["a listed decision", { keyDecisions: [{ id: ID(1) }] }, true],
    ["a listed evidence row", { evidence: [{ id: ID(1) }] }, true],
  ])("a case study exists with %s: %s", (_name, body, expected) => {
    expect(projectHasCaseStudy(body)).toBe(expected);
  });

  it.each([
    ["constraints", { constraints: rich("Two weeks.") }],
    ["architecture", { architecture: rich("Static.") }],
    ["a statement", { commercialStatement: { en: "Cleared." } }],
    ["evidence", { evidence: full.evidence }],
  ])("requires the English problem once there is %s", (_name, fields) => {
    expect(issues({ ...completeBody, ...fields })).toEqual(["body.problem.en"]);
  });

  it.each(["commercialStatement", "constraints", "architecture"] as const)(
    "refuses %s in Ukrainian only",
    (field) => {
      const uk = field === "commercialStatement" ? "Текст." : doc("Текст.");
      expect(issues({ ...full, [field]: { uk } })).toEqual([
        `body.${field}.en`,
      ]);
    },
  );

  it("names every missing part of a listed entry, and Save keeps it", () => {
    const body = {
      ...full,
      keyDecisions: [{ id: ID(1), title: { uk: "Лише українською" } }],
      evidence: [{ id: ID(1) }],
      adrs: [{ id: ID(1) }],
    };
    expect(save({ body, governance }).success).toBe(true);
    expect(issues(body)).toEqual([
      "body.keyDecisions.0.title.en",
      "body.keyDecisions.0.rationale.en",
      "body.evidence.0.type",
      "body.evidence.0.label.en",
      "body.evidence.0.url",
      "body.adrs.0.title.en",
      "body.adrs.0.date",
      "body.adrs.0.context.en",
      "body.adrs.0.decision.en",
      "body.adrs.0.alternatives.en",
      "body.adrs.0.consequences.en",
    ]);
  });

  it("refuses a decision naming an ADR that is not in the body", () => {
    const body = { ...full, adrs: [adr(2)] };
    expect(save({ body, governance }).success).toBe(true);
    expect(issues(body)).toEqual(["body.keyDecisions.0.adrId"]);
  });

  it.each([
    ["a number in an ADR", { adrs: [{ ...adr(1), number: 1 }] }],
    ["adrNumbers in the body", { adrNumbers: { [ID(1)]: 1 } }],
    ["a duplicate id", { adrs: [adr(1), adr(1)] }],
    ["an id that is no UUID", { evidence: [{ id: "e0" }] }],
    ["an unknown evidence type", { evidence: [{ id: ID(1), type: "blog" }] }],
    ["an http link", { evidence: [{ id: ID(1), url: "http://example.org/" }] }],
    [
      "a mailto link",
      { evidence: [{ id: ID(1), url: "mailto:owner@example.org" }] },
    ],
    [
      "a link with credentials",
      { evidence: [{ id: ID(1), url: "https://a:b@example.org/" }] },
    ],
    [
      "a day that does not exist",
      { adrs: [{ id: ID(1), date: "2026-02-30" }] },
    ],
    ["a year out of range", { adrs: [{ id: ID(1), date: "1899-12-31" }] }],
    ["a padded title", { adrs: [{ id: ID(1), title: { en: " A" } }] }],
    [
      "too many ADRs",
      {
        adrs: Array.from({ length: 21 }, (_, n) => ({
          id: `00000000-0000-4000-8000-0000000000${String(n + 10)}`,
        })),
      },
    ],
  ])("Save refuses %s", (_name, body) => {
    expect(save({ body, governance }).success).toBe(false);
  });

  it.each([
    "https://999.999.999.999/",
    "https://1.2.3.4.5/",
    "https://example.123/x",
    "https://[::::]/",
  ])("Save refuses an evidence link that is no URL: %s", (url) => {
    const { issues } = save({
      body: { evidence: [{ id: ID(1), url }] },
      governance,
    });
    expect(issues).toMatchObject([
      {
        path: ["body", "evidence", 0, "url"],
        message: "Must be an https:// link.",
      },
    ]);
  });

  describe("localization", () => {
    const ukIdentity = {
      title: both("Portfolio CMS", "Портфоліо CMS"),
      summary: rich("S.", "П."),
      role: rich("R.", "Р."),
      keyOutcomes: rich("K.", "К."),
    };

    it("is Ukrainian only when the problem is, whatever Tier-2 holds", () => {
      const body = { ...full, ...ukIdentity, constraints: rich("Two weeks.") };
      expect(projectAvailableLocales(body)).toEqual(["en", "uk"]);
      expect(
        projectAvailableLocales({ ...body, problem: rich("Problem.") }),
      ).toEqual(["en"]);
    });

    it("needs a customized statement in Ukrainian too", () => {
      const body = { ...full, ...ukIdentity };
      expect(
        projectAvailableLocales({ ...body, commercialStatement: { en: "S." } }),
      ).toEqual(["en"]);
      expect(
        projectAvailableLocales({
          ...body,
          commercialStatement: both("S.", "Т."),
        }),
      ).toEqual(["en", "uk"]);
    });

    it("shows the detail in Ukrainian when every English part has it", () => {
      // No architecture at all: not a missing translation.
      expect(caseStudyDetailLocale(full, "uk")).toBe("uk");
      expect(caseStudyDetailLocale(full, "en")).toBe("en");
    });

    it.each<[string, Partial<ProjectBody>]>([
      ["architecture", { architecture: rich("Static.") }],
      [
        "one rationale",
        {
          keyDecisions: [{ ...full.keyDecisions[0], rationale: { en: "S." } }],
        },
      ],
      [
        "one evidence label",
        { evidence: [{ ...full.evidence[0], label: { en: "Pipeline" } }] },
      ],
    ])("shows the whole detail in English when only %s is", (_name, part) => {
      expect(caseStudyDetailLocale({ ...full, ...part }, "uk")).toBe("en");
    });

    it("resolves each ADR on its own", () => {
      expect(full.adrs.map((item) => adrLocale(item, "uk"))).toEqual([
        "en",
        "uk",
      ]);
      expect(
        adrLocale({ ...adr(2, true), consequences: rich("C.") }, "uk"),
      ).toBe("en");
    });
  });
});

describe("projectMissingTier1 (story 18.2)", () => {
  const both = (text: string) => ({ en: doc(text), uk: doc(text) });
  const complete: ProjectBody = {
    title: { en: "A", uk: "А" },
    summary: both("S"),
    role: both("R"),
    keyOutcomes: both("K"),
  };

  it("lists the Tier-1 fields in the classification's order", () => {
    expect(PROJECT_TIER1_FIELDS).toEqual([
      "title",
      "summary",
      "role",
      "keyOutcomes",
      "problem",
      "commercialStatement",
    ]);
  });

  it("names nothing for a complete body", () => {
    expect(projectMissingTier1(complete, "uk")).toEqual([]);
  });

  it("names every required field without visible Ukrainian text", () => {
    expect(
      projectMissingTier1(
        {
          ...complete,
          summary: { en: doc("S") },
          role: { en: doc("R"), uk: doc(" ") },
          keyOutcomes: { en: doc("K"), uk: doc("") },
        },
        "uk",
      ),
    ).toEqual(["summary", "role", "keyOutcomes"]);
    expect(projectMissingTier1({}, "uk")).toEqual([
      "title",
      "summary",
      "role",
      "keyOutcomes",
    ]);
  });

  it("counts the problem only with a case study", () => {
    expect(
      projectMissingTier1({ ...complete, problem: { en: doc("P") } }, "uk"),
    ).toEqual(["problem"]);
    // A Tier-2 part alone makes a case study, whose problem then counts.
    expect(
      projectMissingTier1({ ...complete, constraints: { en: doc("C") } }, "uk"),
    ).toEqual(["problem"]);
    expect(
      projectMissingTier1({ ...complete, problem: { en: doc(" ") } }, "uk"),
    ).toEqual([]);
  });

  it("counts a customized Commercial statement, not an empty one", () => {
    const study = { ...complete, problem: both("P") };
    expect(
      projectMissingTier1({ ...study, commercialStatement: { en: "X" } }, "uk"),
    ).toEqual(["commercialStatement"]);
    expect(
      projectMissingTier1({ ...study, commercialStatement: {} }, "uk"),
    ).toEqual([]);
  });

  it("never counts Tier-2 content", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(
      projectMissingTier1(
        {
          ...complete,
          problem: both("P"),
          constraints: { en: doc("C") },
          architecture: { en: doc("A") },
          keyDecisions: [{ id, title: { en: "D" }, rationale: { en: "R" } }],
          evidence: [{ id, label: { en: "E" } }],
          adrs: [{ id, title: { en: "ADR" }, context: { en: doc("C") } }],
        },
        "uk",
      ),
    ).toEqual([]);
  });

  /** The availability rule as it stood before story 18.2, copied. */
  function availableBefore(body: ProjectBody) {
    type Text = Partial<Record<"en" | "uk", string | RichText>> | undefined;
    const has = (map: Text, locale: "en" | "uk") => {
      const value = map?.[locale];
      if (value === undefined) return false;
      return typeof value === "string"
        ? hasVisibleText(value)
        : richTextHasText(value);
    };
    const caseStudy = projectHasCaseStudy(body);
    return LOCALES.filter(
      (locale) =>
        (
          [body.title, body.summary, body.role, body.keyOutcomes] as const
        ).every((map) => has(map, locale)) &&
        (!caseStudy ||
          (has(body.problem, locale) &&
            (!has(body.commercialStatement, "en") ||
              has(body.commercialStatement, locale)))),
    );
  }

  it("leaves availability as it was for every combination of present and missing texts", () => {
    const states = [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ] as const;
    const id = "00000000-0000-4000-8000-000000000001";
    const fields = [...PROJECT_TIER1_FIELDS, "constraints"] as const;
    const plain = new Set<string>(["title", "commercialStatement"]);
    const text = doc("T");
    const different: string[] = [];
    let compared = 0;
    for (let code = 0; code < states.length ** fields.length; code += 1) {
      const maps = fields.map((field, index) => {
        const [en, uk] = states[Math.floor(code / 4 ** index) % 4]!;
        const value = plain.has(field) ? "T" : text;
        return [
          field,
          { ...(en ? { en: value } : {}), ...(uk ? { uk: value } : {}) },
        ];
      });
      for (const extra of [{}, { keyDecisions: [{ id }] }]) {
        const body = { ...Object.fromEntries(maps), ...extra } as ProjectBody;
        const now = projectAvailableLocales(body);
        compared += 1;
        if (
          now.join() !== availableBefore(body).join() ||
          now.includes("uk") !== (projectMissingTier1(body, "uk").length === 0)
        ) {
          different.push(JSON.stringify(body));
        }
      }
    }
    expect(compared).toBe(2 * 4 ** 7);
    expect(different).toEqual([]);
  });
});
